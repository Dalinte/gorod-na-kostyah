// Проверка интерфейса на настоящих состояниях: мышь, перетаскивание, клавиши. Печатает «да» или «НЕТ» на каждое ожидание.
//   PART=tray npm run quick -- --steps tools/steps/ui-check.ts --wait 0
// Части: numbers (без браузера), tray, copies, build, path, lesson, shop, around. Без PART идут все подряд, это уже для обычной очереди.
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { LESSONS, NEWS as CARDS } from '../../src/content/index.ts'
import { core } from '../../src/core/index.ts'
import type { RunState } from '../../src/core/types.ts'
import { accountOf, type Account } from '../../src/ui/account.ts'
import { anyRun } from '../../tests/play.ts'

/** Сумма строк свитка вместе с остатком. */
const rowsOf = (a: Account) => a.shares.reduce((n, x) => n + x.amount, 0) + (a.rest?.amount ?? 0)
const digits = (text: string | null | undefined) => Number((text ?? '').replace(/[^\d,-]/g, '').replace(',', '.'))
/** Карточки «Новое», которые в этих проверках только мешали бы. */
const NEWS = CARDS.map((x) => `news:${x.id}`)
const ALL_LESSONS = LESSONS.map((l) => l.id)

export default async (p: Page) => {
  const base = new URL(p.url()).origin, bad: string[] = [], only = (process.env.PART ?? '').split(',').filter(Boolean)
  let count = 0
  p.setDefaultTimeout(9000)
  const check = (what: string, ok: unknown, more: unknown = '') => { count++; if (!ok) { bad.push(what); console.log('НЕТ', what, more) } }
  const pause = (ms: number) => p.waitForTimeout(ms)
  const ready = () => p.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  const open = async (query: string) => { await p.goto(`${base}/${query}`, { timeout: 30000 }); await ready(); await pause(450) }
  const run = <T,>(code: string) => p.evaluate(`(() => { const g = window.game, r = g.run; return ${code} })()`) as Promise<T>
  /** Подменить забег: числа и вещи, до которых по-настоящему долго играть. */
  const patch = async (code: string) => { await p.evaluate(`(() => { const g = window.game, r = g.run; g.run = { ...r, ...(${code}) }; g.emit('state', { run: g.run, events: [] }) })()`); await pause(260) }
  const profile = (more: object) => p.evaluate((x) => { const g = (window as unknown as { game: { profile: object; run: object | null; setProfile(x: object): void; emit(e: string, v: unknown): void } }).game; g.run = null; g.setProfile({ ...g.profile, ...x }); g.emit('state', { run: null, events: [] }) }, { hints: NEWS, lessons: ALL_LESSONS, runs: 3, ...more })
  /** Бесконечная анимация CSS заставляет браузер собирать страницу без остановки и отнимает кадр у сцены. Мерцанием на столе ведает src/ui/pulse.ts. */
  const endless = () => p.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity).map((a) => (a as CSSAnimation).animationName))
  const free = () => p.waitForFunction('!window.game.busy', undefined, { timeout: 9000 })
  const text = async (sel: string, n = 0) => ((await p.locator(sel).nth(n).textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ')
  const seen = (sel: string) => p.locator(sel).first().isVisible()
  const many = (sel: string) => p.locator(sel).count()
  const at = async (sel: string, n = 0) => { const b = (await p.locator(sel).nth(n).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
  /** Ждём, пока вещи встанут на места: под нагрузкой переход длится дольше. */
  const still = async (sel: string) => { let was = ''; for (let i = 0; i < 40; i++) { const now = await p.evaluate((q) => [...document.querySelectorAll(q)].map((e) => Math.round(e.getBoundingClientRect().x)).join(), sel); if (now === was && now && new Set(now.split(',')).size === now.split(',').length) return; was = now; await pause(90) } }
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => { await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move((from.x + to.x) / 2, from.y - 8, { steps: 4 }); await p.mouse.move(to.x, to.y, { steps: 4 }); await pause(80); await p.mouse.up(); await pause(260) }
  const fast = () => p.evaluate("localStorage.setItem('kosti.settings', JSON.stringify({ speed: 4, music: 0, sfx: 0, calm: false, hints: true }))")

  /** Кубик в лотке по номеру и его середина. */
  const seat = (id: number) => p.locator(`.seat[data-die="${id}"]`), mid = async (id: number) => { const b = (await seat(id).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
  /** Формула у лотка складывается глазами: бирки, копии и подарки дают сумму, сумма на множитель даёт итог. */
  const formula = async (where: string) => {
    const f = await p.evaluate(() => {
      const n = (e: Element | null | undefined) => Number((e?.textContent ?? '0').replace(/[^\d,-]/g, '').replace(',', '.')), g = (window as unknown as { game: { forecast(): { total: number; sum: number; mult: number; combo: string } } }).game.forecast()
      return { tags: [...document.querySelectorAll('.tag:not(.lost,.none) b')].map(n), help: [...document.querySelectorAll('.helper.points b')].map(n), more: document.querySelectorAll('.helper.more').length, plus: document.querySelectorAll('.seat.plus, .twin.on.plus').length, row: n(document.querySelector('.dock .combo-row.now .combo-mult b')), sum: n(document.querySelector('.score-sum')), mult: n(document.querySelector('.score-mult')), total: n(document.querySelector('.score-total')), plate: n(document.querySelector('.path-turn.now b')), lit: document.querySelectorAll('.dock .combo-row.now').length, forecast: g }
    })
    const all = [...f.tags, ...f.help].reduce((a, b) => a + b, 0)
    check(`${where}: бирки кубиков, копий и помощники складываются в сумму`, f.more || all === f.sum, f)
    check(`${where}: отдельной плашки у копий нет`, !(await p.locator('.helper .g-copy').count()))
    check(`${where}: между бирками стоят плюсы`, f.plus === Math.max(0, f.tags.length - 1), f)
    check(`${where}: на доске прогноз ядра`, f.sum === f.forecast.sum && Math.abs(f.mult - f.forecast.mult) < 0.01 && f.total === f.forecast.total, f)
    check(`${where}: тот же итог стоит на месте хода`, f.plate === f.forecast.total, f)
    check(`${where}: в таблице горит нынешняя комбинация, и множитель у неё тот же, что в формуле`, f.forecast.combo === 'scatter' ? !f.lit : f.lit === 1 && Math.abs(f.row - f.forecast.mult) < 0.01, f)
    check(`${where}: у казны прогноза нет`, !(await p.locator('.scales:not([data-mode=off])').count()))
  }

  const PARTS: Record<string, () => Promise<void>> = {
    /** Разбор хода складывается ровно в те числа, которые посчитала казна. Браузер для этого не нужен. */
    async numbers() {
      for (const name of ['simple', 'rich', 'crowd', 'rare', 'wave2']) {
        const tape = JSON.parse(readFileSync(`tests/fixtures/launch-${name}.json`, 'utf8')), a = accountOf(tape.before, tape.events), sum = a ? rowsOf(a) : 0
        const dice = a ? a.loads.reduce((n, d) => n + d.pays, 0) + a.twins.points + a.direct : 0, mult = a ? a.steps.reduce((m, s) => (s.how === 'mul' ? Math.floor(m * s.amount) : m + s.amount), a.combo.mult) : 0
        check(`разбор ${name}: очки и множитель сходятся с казной`, a && sum === a.sum && dice === a.sum && Math.abs(mult - a.mult) < 0.02, a && [sum, dice, a.sum, mult, a.mult])
      }
      // То же на случайных забегах, и разбор прогноза не расходится с разбором сыгранного хода.
      let turns = 0, wrong = 0, other = 0
      for (let i = 0; i < 80; i++) anyRun(`свиток-${i}`, (before: RunState, command) => {
        const done = command.type === 'launch' ? core.apply(before, command) : null, a = done?.ok ? accountOf(before, done.events) : null
        if (!a) return
        turns++
        if (rowsOf(a) !== a.sum) wrong++
        const soon = accountOf(before, core.forecast(before).events)
        if (soon?.total !== a.total || soon.steps.length !== a.steps.length) other++
      }, i % 2 ? 6 : 0)
      check(`свиток сходится в случайных забегах, ходов ${turns}`, turns > 200 && !wrong, wrong); check('помощники прогноза те же, что у хода', !other, other)
    },

    async tray() {
      await open('?state=tray'); await still('.seat')
      { const list = await endless(); check('на столе нет бесконечных анимаций', !list.length, list) }
      const ids = await run<number[]>('r.tray.map((t) => t.die)')
      await formula('шесть кубиков')
      { const rows = await many('.dock .combo-row'), can = await run<number>('r.dice.length'); check('в таблице только то, что собирается из кубиков в лотке', rows > 0 && !(await text('.dock')).includes('Королевский покер') && can === 6, [rows, can]) }
      // Дважды подряд последний кубик едет в начало: порядок каждый раз сдвигается по кругу.
      for (let turn = 1; turn <= 2; turn++) {
        const was = await run<number[]>('r.tray.map((t) => t.die)'), last = was.at(-1)!
        await drag(await mid(last), await mid(was[0]!)); await still('.seat')
        const now = await run<number[]>('r.tray.map((t) => t.die)')
        check(`перетаскивание ${turn}: последний стал первым, остальные сдвинулись`, now.join() === [last, ...was.slice(0, -1)].join(), [was, now])
      }
      await pause(500); await formula('после перестановки')
      await seat(ids[1]!).click(); await seat(ids[2]!).click(); await pause(200)
      check('щелчок после перетаскивания выбирает кубик', (await many('.seat.chosen')) === 2)
      check('выбрал кубики: доска бледнеет, большим становится переброс', (await seen('.score.pale')) && (await seen('.again.plate')) && (await text('.again')).includes('Пробел'))
      await p.mouse.click(...(Object.values(await mid(ids[0]!)) as [number, number]), { button: 'right' }); await pause(150)
      check('правая кнопка снимает выбор', !(await many('.seat.chosen')) && !(await many('.score.pale')))
      const left = await run<number>('r.rerollsLeft')
      await p.keyboard.press('KeyR'); await pause(120); check('R без выбора подсказывает', await seen('.oops.on'))
      await seat(ids[1]!).click(); await p.keyboard.press('Space'); await pause(100)
      check('пробел перебрасывает выбранное, а не запускает', (await run('g.busy')) && (await run('r.phase')) === 'tray')
      check('пока кубики летят, итог не открыт', (await many('.score.blank')) === 1); await free(); await pause(600)
      check('переброс потрачен, выбор пуст', (await run<number>('r.rerollsLeft')) === left - 1 && !(await many('.seat.chosen'))); await formula('после переброса')
      await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await pause(120); check('без перебросов кубик не выбирается, причина названа', !(await many('.seat.chosen')) && (await seen('.oops.on')))
      await patch('{ rerollsLeft: 1 }'); await p.keyboard.press('Enter'); await pause(120); check('стрелка и Enter выбирают кубик', (await many('.seat.chosen')) === 1); await p.keyboard.press('Escape'); await pause(120); check('Esc снимает выбор', !(await many('.seat.chosen')) && !(await many('.menu')))
      await p.keyboard.press('Tab'); await pause(300); check('Tab открывает комбинации', await seen('.big')); await p.keyboard.press('Tab'); await pause(400); check('Tab закрывает комбинации', !(await many('.big')))
      await p.keyboard.press('Escape'); await pause(300); check('Esc ставит паузу и открывает меню', (await seen('.menu')) && (await run('g.paused'))); await p.keyboard.press('Escape'); await pause(400); check('Esc закрывает меню и снимает паузу', !(await many('.menu')) && !(await run('g.paused')))
      check('кнопки паузы на столе нет', !(await many('.knob[aria-label=Пауза]'))); await p.keyboard.press('KeyP'); await pause(250); check('P показывает знак паузы', await seen('.frozen.on')); await p.locator('.frozen').click(); await pause(250); check('щелчок по знаку снимает паузу', !(await run('g.paused')) && !(await many('.frozen.on')))
      const total = await run<number>('g.forecast().total'); await p.keyboard.press('Space'); await pause(150)
      check('пробел запускает', await run('g.busy')); check('кубик выехал из лотка', await p.waitForFunction(() => !!document.querySelector('.seat.away'), undefined, { timeout: 2500 }).then(() => true, () => false)); await p.keyboard.press('Space'); await free(); await pause(300)
      check('сыгранный ход стал золотой пластиной с итогом', digits(await text('.path-turn.done b')) === total, [total, await text('.path-turn.done b')])
      check('рамка фокуса ушла с кубиков', !(await p.evaluate(() => !!document.activeElement?.closest('.seat')))); check('кубики вернулись в лоток', !(await many('.seat.away')) && (await many('.seat')) > 0)
      await pause(1200); await p.locator('.path-turn.done').first().hover(); await pause(700)
      check('наведение на ход раскрывает его свиток', (await seen('.ledger.open')) && digits(await text('.ledger-top .whole')) === total, await text('.ledger-top')); await p.mouse.move(150, 520, { steps: 3 }); await pause(700); check('свиток сворачивается сам', !(await many('.ledger.open')))

      // Вишни подняли Сет: таблица показывает настоящий множитель, а прежний стоит рядом бледным.
      await open('?fixture=launch-simple'); await patch("{ amulets: [{ id: 'cherries', charge: 0 }], comboLevels: { four: 1 } }")
      { const row = (name: string) => p.evaluate((q) => { const r = [...document.querySelectorAll('.dock .combo-row')].find((e) => e.querySelector('.combo-name')!.textContent === q)!; return [r.querySelector('.combo-mult b')!.textContent, r.querySelector('.combo-mult i')?.textContent ?? ''] }, name), set = await row('Сет'), four = await row('Каре'), real = await run<Record<string, number>>('g.mults()')
        check('Вишни: Сет показывает настоящий множитель и бледный прежний', set[0] === `×${real.three}` && set[1] === '×2' && real.three! > 2, [set, real.three]); check('улучшение без амулета: одно число', four[0] === `×${real.four}` && !four[1], [four, real.four]) }
      await p.locator('.dock .combo-row').first().hover(); await pause(450); check('наведение называет амулет, который поднял множитель', (await many('.tips.on .combo-help .sp')) === 1 && (await text('.tips.on .combo-help')).includes(`+${(await run<Record<string, number>>('g.mults()')).three! - 2}`), await text('.tips.on'))

      // Забег открыт с середины раунда: разбора первого хода нет, но сыгранный сейчас раскрывается, и пластины дают всю сумму.
      await open('?fixture=launch-rich'); await p.keyboard.press('KeyF'); await p.keyboard.press('KeyF'); await p.keyboard.press('Space'); await pause(250); await p.keyboard.press('Space'); await free(); await pause(400)
      { const plates = await p.evaluate(() => [...document.querySelectorAll('.path-turn.done b')].map((e) => Number(e.textContent!.replace(/\D/g, '')))); check('пластины ходов складываются в собранное', plates.length === 2 && plates.reduce((a, b) => a + b, 0) === (await run<number>('r.gathered')), plates) }
      await p.locator('button.path-turn').last().hover(); await pause(600); check('у нового хода разбор есть', await seen('.ledger.open'))

      // Метки очереди, постоянная прибавка и дорога длиннее предела.
      await open('?fixture=launch-crowd'); check('восемь кубиков и длинное имя: ничего не вылезает из доски', await p.evaluate(() => { const box = document.querySelector('.score')!.getBoundingClientRect(); return [...document.querySelectorAll('.score-combo, .score-row, .score-help')].every((e) => { const r = e.getBoundingClientRect(); return r.left >= box.left && r.right <= box.right }) }))
      check('восемь кубиков: бирки не вылезают из своих мест', await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.tag')].every((e) => e.scrollWidth <= e.clientWidth + 1))); await formula('восемь кубиков')
      await open('?fixture=launch-rich'); await patch("{ amulets: [{ id: 'whistle', charge: 0 }, { id: 'needle', charge: 0 }] }"); await pause(400); await formula('Холм')
      const marked = await p.evaluate(() => [...document.querySelectorAll('.seat')].sort((a, b) => a.getBoundingClientRect().x - b.getBoundingClientRect().x).map((s) => s.querySelectorAll('.order-mark').length))
      check('метки стоят только под первым и последним, кому помогают', marked[0]! > 0 && marked.at(-1)! > 0 && marked.slice(1, -1).every((n) => !n), marked)
      check('постоянная прибавка стоит на грани', (await text('.forever-chip')).includes('+')); await p.locator('.forever-chip').first().hover(); await pause(350); check('наведение говорит, откуда прибавка', (await many('.tips.on .givers li')) > 0, await text('.tips'))
      { const turned = p.locator('.tag.turned').first(); check('на бирке видно, какой грань была и какой станет', (await turned.locator('.pip').count()) === 2); await turned.hover(); await pause(400); check('наведение называет, кто её меняет', /преврат(ит|ят) .+ в .+/.test(await text('.tips.on')), await text('.tips')) }
      await patch('{ amulets: [] }'); await pause(300); check('некому помочь первому: метки нет', !(await many('.order-mark')) || (await run<boolean>("r.board.buildings.some((b) => ['gatehouse', 'barn', 'engraver'].includes(b.def))")))
      await patch('{ extraRules: { range: -8 } }'); await pause(300)
      check('дорога длиннее: число красное, сапог перечёркнут', await seen('.res-boot.long')); check('кубик не доедет: на бирке перечёркнутый сапог без слов', (await many('.tag.lost .cross')) > 0 && !(await text('.tag.lost')).trim())
      await patch("{ trials: ['fog'] }"); await pause(300); check('в тумане доска молчит', (await seen('.score.fog')) && !(await many('.path-turn.guess')) && !/\d/.test(await text('.score-row')))
    },

    /** Копия видна в лотке до запуска: она стоит за тем кубиком, который скопирует дом, и её очки входят в сумму. */
    async copies() {
      await open('?fixture=launch-simple'); await patch("{ rerollsLeft: 2, board: { ...r.board, buildings: [...r.board.buildings, { id: 99, def: 'mirrorshop', cell: [1, 1], level: 1, counters: [] }] } }"); await pause(500)
      { const owner = () => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.twin.on')].map((e) => Number(e.dataset.die))), first = () => run<number>('r.tray[0].die'), was = await owner()
        check('копия стоит за первым кубиком', was.length === 1 && was[0] === (await first()), was); await formula('с копией')
        await drag(await mid(await run<number>('r.tray.at(-1).die')), await mid(await first())); await still('.seat'); await pause(400); const now = await owner()
        check('переставил кубики, и копия сменила хозяина', now.length === 1 && now[0] === (await first()) && now[0] !== was[0], [was, now]); await formula('копия у нового хозяина')
        await p.locator('.twin.on').hover(); await pause(450); check('копия говорит, кто её сделает и сколько она привезёт', /Зеркальная мастерская копирует.*привезёт \d/.test(await text('.tips.on')), await text('.tips.on'))
        await seat(now[0]!).click(); await p.keyboard.press('KeyR'); await pause(250); check('кубики летят: чья копия, ещё не известно', !(await many('.twin.on'))); await free(); await pause(700); check('после переброса копия снова за первым', (await owner()).join() === String(await first())); await formula('с копией после переброса')
        await patch("{ trials: ['fog'] }"); await pause(300); check('в тумане копий не видно', !(await many('.twin.on'))) }
      // Восемь кубиков, у пяти из них копии, и всё это на маленьком экране.
      await p.setViewportSize({ width: 1366, height: 768 }); await open('?fixture=launch-crowd'); await formula('полный лоток с копиями')
      { const s = await p.evaluate(() => {
          const box = (e: Element) => e.getBoundingClientRect(), hit = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1
          const tags = [...document.querySelectorAll<HTMLElement>('.tag:not(.none)')], numbers = tags.map((e) => box(e.querySelector('b') ?? e)), tray = box(document.querySelector('.tray')!)
          return { twins: document.querySelectorAll('.twin.on').length, count: document.querySelector('.twin-count')!.textContent, seat: box(document.querySelector('.seat')!).width, wide: tags.filter((e) => e.scrollWidth > e.clientWidth + 1).length,
            out: tags.filter((e) => box(e).left < tray.left || box(e).right > tray.right).length, hidden: numbers.filter((a, i) => tags.some((e, k) => k !== i && hit(a, box(e)))).length }
        })
        check('восемь кубиков и пять хозяев копий помещаются на 1366×768', s.twins === 5 && s.count === '×34' && s.seat >= 50 && !s.wide && !s.out && !s.hidden, s) }
      await p.setViewportSize({ width: 1920, height: 1080 })
    },

    async build() {
      await open('?state=build')
      check('на стройке доски с формулой нет', !(await seen('.score'))); check('бросок ждёт карту: большой кнопки нет', !(await seen('.go')))
      const charms = await run<string[]>('r.amulets.map((a) => a.id)')
      await drag(await at('.charm', 0), await at('.charm', 2)); check('амулет переехал', (await run<string[]>('r.amulets.map((a) => a.id)')).join() === [charms[1], charms[2], charms[0], ...charms.slice(3)].join())
      await p.locator('.charm').nth(0).click(); await pause(200); check('щелчок по амулету предлагает продажу', await seen('.slip'))
      const purse = await run<number>('r.coins'); await p.locator('.slip .patch').click(); await pause(200); check('амулет продан', (await run<number>('r.amulets.length')) === charms.length - 1 && (await run<number>('r.coins')) > purse)
      await p.keyboard.press('KeyZ'); await pause(200); check('Z возвращает амулет', (await run<number>('r.amulets.length')) === charms.length)
      await p.keyboard.press('Space'); await pause(120); check('пробел просит взять карту', (await run('r.phase')) === 'build' && (await seen('.oops.on')))
      await p.keyboard.press('Digit1'); await pause(370); check('1 берёт дом в руку', (await run('g.hand.kind')) === 'offer')
      check('надпись о месте висит наверху и не закрывает нижний ряд клеток', (await p.evaluate(() => document.querySelector('.aim-note')!.getBoundingClientRect().bottom < innerHeight * 0.2)) && (await seen('.aim-note.on')))
      await p.keyboard.press('Escape'); await pause(120); check('Esc возвращает карту', (await run('g.hand.kind')) === 'empty' && !(await many('.menu')))
      const house = await run<{ id: number; x: number; y: number }>('(() => { const b = r.board.buildings[0], q = window.scene.place({ building: b.id }); return { id: b.id, x: q.x + (q.w ?? 0) / 2, y: q.y + (q.h ?? 0) * 0.6 } })()')
      await p.mouse.move(house.x - 6, house.y); await p.mouse.move(house.x, house.y, { steps: 3 }); await pause(750); check('наведение на дом показывает подсказку', await seen('.tips.on'))
      await p.mouse.click(house.x, house.y); await pause(250); check('щелчок по дому предлагает перенести и снести', (await many('.slip .patch')) === 2)
      if (await many('.slip .patch')) { await p.locator('.slip .patch').nth(1).click(); await pause(250); check('дом снесён', !(await run<number[]>('r.board.buildings.map((b) => b.id)')).includes(house.id)) }
      const had = await run<number>('r.coins'); await p.locator('.box-tools .patch').last().click(); await pause(500); check('отказ от карт приносит монету', (await run<number>('r.coins')) > had)
      await patch('{ offers: null, picksLeft: 0, gathered: 0, launchesLeft: 2 }'); await pause(300); check('карты разобраны: «Бросить» стоит на лотке', (await seen('.tray .go')) && (await text('.go')).startsWith('Бросить'))
      await open('?state=start'); check('могил, которые никто не считает, не видно', !(await seen('.res-grave')))
    },

    /** Полоса пути: ширина, раунды впереди, цель собрана, награды летят в запас. */
    async path() {
      // В первом своём городе испытание заранее не показывают, поэтому за столом бывалый игрок.
      const town = async (query: string) => { await open(query); await run("(g.setProfile({ ...g.profile, runs: 3 }), g.emit('state', { run: g.run, events: [] }))"); await pause(260) }
      await p.setViewportSize({ width: 1920, height: 1080 }); await town('?state=tray')
      const look = () => p.evaluate(() => { const e = document.querySelector('.path')!.getBoundingClientRect(), h = document.querySelector('.hooks')!.getBoundingClientRect(); return { w: Math.round(e.width), apart: e.right <= h.left + 24, nodes: document.querySelectorAll('.path-node').length, gap: document.querySelectorAll('.path-gap').length, past: document.querySelectorAll('.path-past').length, turns: document.querySelectorAll('.path-turn').length } })
      for (const [land, round, nodes] of [['suburb', 1, 2], ['suburb', 3, 0], ['river', 1, 3], ['river', 4, 2], ['hill', 1, 3], ['hill', 5, 3], ['hill', 9, 0]] as const) {
        await patch(`{ land: '${land}', round: ${round}, launch: 1, launchesLeft: 3, gathered: 0, tribute: g.core.tributeOf({ ...r, land: '${land}' }, ${round}, null), trials: [], nextTrials: [] }`)
        const s = await look(); check(`${land}, раунд ${round}: полоса до 700 пикселей, не лежит на амулетах, три хода`, s.w <= 702 && s.apart && s.turns === 3, s); check(`${land}, раунд ${round}: впереди ${nodes}`, s.nodes === nodes && s.past === Number(round > 1), s)
      }
      await patch("{ land: 'hill', round: 7, launch: 3, launchesLeft: 1, gathered: 386400, tribute: 510000 }")
      check('шестизначные числа помещаются в пластины', await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.path-turn')].every((e) => e.scrollWidth <= e.clientWidth + 2)))
      await town('?state=build'); await p.locator('.path-node.hard').first().hover(); await pause(350); check('у раунда с испытанием видно цель, награду и правило', (await many('.tips.on .path-rule')) === 1 && /Цель .*\d/.test(await text('.tips.on')), await text('.tips.on'))
      await p.locator('.res-boot').hover(); await pause(350); { const n = await p.evaluate(() => [...document.querySelectorAll('.tips.on .cells-from li b')].map((e) => Number(e.textContent!.replace('−', '-').replace('+', '')))); check('клетки разложены на прибавки, и сумма сходится', n.length > 1 && n.reduce((a, b) => a + b, 0) === (await run<number>('g.rules().range')), n) }
      // Раунд закрыт: награды летят по одной не дольше полутора секунд, потом открывается лавка.
      // Лишний ход: две монеты и карта. Взял карту, и она бледнеет. Начало раунда говорит о себе само.
      await patch('{ gathered: r.tribute + 5, launch: 1, launchesLeft: 2, picksLeft: 1 }')
      check('лишний ход обещает монеты и карту', (await many('.path-turn.spare .coins')) === 2 && (await many('.path-turn.spare .path-card:not(.taken)')) === 2); check('у карт написано, за что они', (await text('.box-left')) === 'За лишний ход возьми карту, потом ещё 1' && !(await seen('.go')), await text('.box-left'))
      await p.evaluate(() => document.querySelector('.path')!.classList.add('feast'))
      await p.locator('.box-tools .patch').last().click(); await pause(400); check('взял карту, и праздник не начинается заново', !(await many('.path.feast'))); check('одна карта взята: одна побледнела', (await many('.path-card.taken')) === 1 && (await text('.box-left')) === 'За лишний ход возьми карту', [await many('.path-card.taken'), await text('.box-left')])
      await p.locator('.box-tools .patch').last().click(); await pause(400); check('карты разобраны: дальше лавка', (await text('.go')).startsWith('В лавку') && (await many('.path-card.taken')) === 2)
      await town('?state=build'); await patch('{ offers: null, picksLeft: 0 }'); check('лишние ходы обещают монеты', (await many('.path-turn.spare .coins')) === (await run<number>('r.launchesLeft')))
      const before = { coins: digits(await text('.res-coin b')), t: Date.now() }; await p.keyboard.press('Space'); await pause(200)
      check('пока награды летят, лавка ждёт', (await many('.loot')) > 0 && !(await many('.shop.on'))); await p.waitForFunction(() => !!document.querySelector('.shop.on, .reward.on'), undefined, { timeout: 4000 }); const took = Date.now() - before.t
      check('награды долетели за полторы секунды', took < 1750, took); await pause(500); check('в запасе все монеты раунда', digits(await text('.res-coin b')) === (await run<number>('r.coins')) && (await run<number>('r.coins')) > before.coins)
      { const left = await run<number>('r.launchesLeft'), chips = await p.evaluate(() => [...document.querySelectorAll('.income-chip b')].map((e) => Number(e.textContent!.replace('+', '')))); check('рядом с монетами видно, откуда они', chips.length >= 1 + left && chips.reduce((a, b) => a + b, 0) === (await run<number>('r.coins')) - before.coins, [chips, before.coins, await run<number>('r.coins')]) }
      await town('?state=build'); await patch('{ offers: null, picksLeft: 0 }'); await p.keyboard.press('Space'); await pause(150); await p.keyboard.press('Space'); await pause(250); check('пробел обрывает полёт наград', (await seen('.shop.on')) && digits(await text('.res-coin b')) > 0 && !(await many('.loot')))
      await p.keyboard.press('Space'); await pause(900); if ((await run('r.phase')) === 'roads') { await p.keyboard.press('Digit1'); await pause(500) }
      check('новый раунд начинается с карты: кнопки «Бросить» ещё нет, надпись говорит про одну', (await run('r.phase')) === 'build' && (await run<boolean>('!!r.offers')) && !(await seen('.go')) && (await text('.box-left')) === 'Возьми одну' && !(await many('.income-chip')), await text('.box-left'))
      await patch("{ phase: 'won', offers: null, picksLeft: 0, gathered: r.tribute + 5, launch: 1, launchesLeft: 2 }"); check('последняя цель собрана: лишние ходы ничего не обещают', !(await many('.path-turn.spare .coins')) && !(await many('.path-card')))
    },

    /** Новый игрок: одна кнопка, урок, праздник, следующий урок, неудача, пропуск. */
    async lesson() {
      await open(''); await fast(); await p.reload(); await ready(); await pause(500)
      check('новичок видит одну большую кнопку', (await many('.title-menu .plate')) === 1 && !(await many('.title-menu .patch')) && (await text('.title-menu .plate')) === 'Играть')
      await p.getByRole('button', { name: 'Играть' }).click(); await pause(700)
      check('она открывает первый урок', (await run('r.lesson')) === 'throw'); check('на полосе написан урок', (await text('.path-lesson')) === 'Урок 1')
      check('на столе только нужное уроку', !(await seen('.res')) && !(await seen('.hooks')) && !(await seen('.trial')) && !(await seen('.knob[aria-label=Отменить]')))
      const clear = () => p.evaluate(() => { const a = document.querySelector('.hint.on')?.getBoundingClientRect(); return !!a && [...document.querySelectorAll('.seat')].every((el) => { const b = el.getBoundingClientRect(), w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom - 14) - Math.max(a.top, b.top); return w <= 0 || h <= 0 || (w * h) / (b.width * b.height) < 0.03 }) })
      const hint = async (words: string) => { await p.locator('.hint.on', { hasText: words }).waitFor({ timeout: 6000 }); await pause(260) }, hand = () => p.waitForFunction(() => document.querySelector<HTMLElement>('.guide-hand')?.dataset.step === 'press', undefined, { timeout: 5000 }).then(() => true, () => false)
      await hint('Брось'); check('подсказка о броске не закрывает кубики', await clear()); check('рука нажимает на кнопку', await hand())
      { const list = await endless(), pulse = new Set<string>(); for (let i = 0; i < 7; i++) { pulse.add(await p.evaluate(() => document.querySelector<HTMLElement>('.spot.on')?.style.getPropertyValue('--pulse') ?? '')); await pause(110) } check('рамка подсказки мерцает по часам, а не бесконечной анимацией', !list.length && pulse.size > 3 && !pulse.has(''), [list, ...pulse]) }
      await p.keyboard.press('Space'); await free(); await hint('Выбери'); check('подсказка о перебросе не закрывает кубики', await clear()); check('рука щёлкает по лишнему кубику', await hand())
      // Цель занижена: проверяем конец урока, а не удачу.
      await patch('{ tribute: 15 }'); await p.keyboard.press('Space'); await pause(300); await p.keyboard.press('Space'); await free()
      await p.locator('.lesson-end.on.won').waitFor({ timeout: 4000 }); await pause(800); check('урок пройден: «Готово!» и карточка следующего', (await text('.finish h1')) === 'Готово!' && (await text('.lesson-end h2')).includes('Дом') && (await text('.lesson-end .plate')).startsWith('Дальше'))
      await p.keyboard.press('Space'); await pause(700); check('пробел начинает следующий урок', (await run('r.lesson')) === 'house' && !(await many('.lesson-end.on'))); check('карточка не повторилась', !(await many('.news.on')))
      check('урок записан в профиль', (await run<string[]>('g.profile.lessons')).join() === 'throw')
      await patch('{ offers: null, launch: 3, launchesLeft: 1 }'); await p.keyboard.press('Space'); await free(); await p.keyboard.press('Space'); await pause(250); await p.keyboard.press('Space'); await free()
      await p.locator('.lesson-end.on:not(.won)').waitFor({ timeout: 4000 }); await pause(800); check('не пройден: одна фраза и «Ещё раз»', (await text('.lesson-end .plate')).startsWith('Ещё раз') && (await text('.news-card p')) === LESSONS[1]!.retry)
      await p.locator('.lesson-end .plate').click(); await pause(700); check('тот же урок начинается сразу', (await run('r.lesson')) === 'house' && (await run<number>('r.stats.launches')) === 0)
      await p.keyboard.press('Escape'); await pause(300); await p.getByRole('button', { name: 'Пропустить уроки' }).click(); await pause(300); await p.getByRole('button', { name: 'Пропустить', exact: true }).click(); await pause(900)
      check('пропуск уроков сразу начинает Предместье', (await run('r.land')) === 'suburb' && !(await run('r.lesson')) && !(await many('.setup.on')))
      { const news = p.locator('.news.on'); await news.waitFor({ timeout: 4000 }); const was = await news.textContent(); await pause(800); await p.keyboard.press('Space'); await pause(500); check('карточка «Новое» закрывается пробелом', !!was && !(await many('.news.on'))) }
      check('испытание не видно до своего раунда', !(await seen('.trial')))

      // Урок «Лавка»: на столе монеты, места для амулетов приезжают вместе с лавкой, скорость и пауза не мешают.
      const learn = async (id: string) => { await p.evaluate(([lesson, hints]) => { const g = (window as unknown as { game: { profile: object; setProfile(x: object): void; startLesson(x: string): void } }).game; g.setProfile({ ...g.profile, hints }); g.startLesson(lesson as string) }, [id, NEWS] as const); await pause(900) }
      await learn('shop'); check('до лавки видны монеты, а места для амулетов и скорости нет', (await seen('.res-coin')) && !(await seen('.hooks')) && !(await seen('.knob[aria-label=Скорость]')))
      check('ворота и казна подписаны', (await many('.posts.on .post')) === 2 && (await p.evaluate(() => { const [a, b] = [...document.querySelectorAll('.post')].map((e) => e.getBoundingClientRect()); return a!.right < innerWidth * 0.3 && b!.left > innerWidth * 0.7 && a!.top > 60 })))
      await patch('{ gathered: r.tribute, launch: 2, launchesLeft: 1, offers: null, picksLeft: 0, stats: { ...r.stats, launches: 1 } }'); check('урок карт за лишний ход не даёт', (await many('.path-turn.spare .coins')) === 1 && !(await many('.path-card'))); await p.keyboard.press('Space'); await p.locator('.shop.on').waitFor(); await pause(500); check('лавка открылась: места для амулетов приехали', await seen('.hooks'))
      /** Рука нажимает на рисунок, а имя, значки и фраза карты остаются на виду. */
      // Ладонь лежит вправо от пальца и не толще четырёх rem, остальное в её рамке прозрачно.
      const grips = async (card: string) => (await hand()) && p.evaluate((q) => { const el = document.querySelector<HTMLElement>('.guide-hand')!, y = parseFloat(el.style.getPropertyValue('--hy')), rem = parseFloat(getComputedStyle(document.documentElement).fontSize); return el.classList.contains('grip') && y + rem * 2.1 <= document.querySelector(q)!.getBoundingClientRect().top }, card)
      check('рука берёт амулет за рисунок и не закрывает слов', await grips('.ware .ware-tag')); await learn('house'); await hint('Кузницу'); check('рука берёт карту за рисунок и не закрывает слов', await grips('.card .card-tag'))
    },

    async shop() {
      await open('?state=shop')
      const had = await run<{ coins: number }>('({ coins: r.coins })'); check('товаров столько же, сколько в лавке', (await many('.ware')) === (await run<number>('r.shop.items.length')))
      check('в лавке на полосе раскрыт следующий раунд с его целью', (await seen('.path.between')) && (await text('.path-name')) === `Раунд ${(await run<number>('r.round')) + 1}` && digits(await text('.path-sum')) === (await run<number>('g.tribute(r.round + 1)')), await text('.path'))
      const cheap = await run<number>('r.shop.items.findIndex((x, i) => x.kind === "decree" && g.price({ item: i }) <= r.coins)')
      if (cheap >= 0) { const row = () => text(`.ware >> nth=${cheap} >> .card-row`), offered = await row(); await p.locator('.ware').nth(cheap).click(); await pause(300); check('улучшение куплено', (await run<number>('r.coins')) < had.coins && (await many('.ware.sold')) >= 1); check('проданное улучшение показывает то, что куплено', offered.includes('→') && (await row()) === offered, [offered, await row()]); await p.keyboard.press('KeyZ'); await pause(200); check('Z отменяет покупку', (await run<number>('r.coins')) === had.coins) }
      { const range = await run<number>('g.rules().range'); await p.locator('.smith[data-id=mason]').click(); await pause(150); check('клетки от Каменотёса прилетают, лавка на месте', (await many('.loot')) === 1 && (await seen('.shop.on'))); await pause(1200); check('в запасе уже новое число', digits(await text('.res-boot .way ~ b')) === range + 2, await text('.res-boot')) }
      await p.locator('.smith').nth(0).click(); await pause(350); check('Зодчий просит дом', (await many('.pick-house')) === (await run<number>('r.board.buildings.length'))); await p.keyboard.press('Escape'); await pause(350)
      check('испытание видно в лавке перед ним и только там', (await seen('.trial')) === ((await run<number>('r.round')) % 3 === 2))
      await p.keyboard.press('Space'); await pause(500); check('пробел уводит из лавки', (await run('r.phase')) !== 'shop')
      // Мастера выходят по одному: первый свободный забег Зодчий и Каменотёс, во втором остальные, с третьего все на месте.
      const counter = async (runs: number, round: number) => { await p.evaluate(([n, r]) => { const g = (window as unknown as { game: { profile: object; run: object; setProfile(x: object): void; emit(e: string, v: unknown): void } }).game; g.setProfile({ ...g.profile, runs: n }); g.run = { ...g.run, round: r }; g.emit('state', { run: g.run, events: [{ e: 'shopOpened' }] }) }, [runs, round]); await pause(120); return p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.smith')].map((e) => e.dataset.id).sort().join()) }
      await open('?state=shop')
      for (const [runs, round, who] of [[0, 1, 'architect'], [0, 2, 'architect,mason'], [1, 1, 'architect,engraver,mason'], [1, 2, 'architect,engraver,joiner,mason'], [1, 3, 'architect,buyer,engraver,joiner,mason'], [2, 1, 'architect,buyer,engraver,joiner,mason']] as const) { const now = await counter(runs, round); check(`забег ${runs + 1}, лавка ${round}: ${who}`, now === who, now) }
      await open('?state=reward'); await p.keyboard.press('Space'); await pause(200); check('пробел не уводит мимо награды', (await run<number>('r.rewards.length')) === 1 && (await seen('.reward.on'))); await p.locator('.gift').first().click(); await pause(500); check('награда взята, открылась лавка', (await run<number>('r.rewards.length')) === 0 && (await seen('.shop.on')))
      check('лавка говорит, что приносит ход с Сетом', /^Ход с Сетом приносит \d/.test(await text('.shop-worth')), await text('.shop-worth'))
      await open('?state=shop'); await patch("{ rewards: [{ kind: 'upgrade' }] }"); await pause(500); check('награда «уровень дому» сразу показывает дома', (await many('.reward.on .pick-house')) === (await run<number>('r.board.buildings.length')) && !(await many('.reward.on .plate')) && (await many('.pick-gain')) > 0)
      { const id = await run<number[]>('r.board.buildings.map((b) => b.level)'); await p.locator('.pick-house:not(:disabled)').first().click(); await pause(500); const now = await run<number[]>('r.board.buildings.map((b) => b.level)'); check('щелчок поднял один дом, лавка открыта', now.reduce((a, b) => a + b, 0) === id.reduce((a, b) => a + b, 0) + 1 && (await seen('.shop.on')) && !(await many('.reward.on')), [id, now]) }
      await open('?state=roads'); await p.keyboard.press('Digit2'); await pause(500); check('2 выбирает путь', (await run('r.phase')) === 'build' && (await run('r.road')) !== null)
    },

    /** Экраны вокруг: итог, старый город, сборы, настройки. */
    async around() {
      await open('?state=tray'); await patch('{ launchesLeft: 1, launch: 3, tribute: 9999999 }'); await p.keyboard.press('Space'); await pause(400); await p.keyboard.press('Space'); await free(); await pause(1200)
      check('после проигранного хода итоги ждут кнопки', (await run('r.phase')) === 'lost' && !(await many('.end.on')) && (await text('.go')).startsWith('К итогам')); await p.keyboard.press('Space'); await pause(500); check('кнопка «К итогам» открывает их', await seen('.end.on'))
      { const parts = await p.evaluate(() => [...document.querySelectorAll('.candle-why b')].map((e) => Number(e.textContent!.replace('+', '')))), all = await run<number>('g.candles()'); check('у свечей видно, за что они', parts.reduce((a, b) => a + b, 0) === all && (parts.length > 0 || !all), [parts, all]) }
      check('в итоге одна большая кнопка', (await many('.end-note button')) === 1 && /^Не хватило \d/.test(await text('.end h1'))); await p.locator('.end .plate').click(); await pause(700); check('после итога открыт старый город', await seen('.oldcity.on'))
      await profile({ candles: 9, wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate'] }); await open(''); await profile({ candles: 9, wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate'] }); await pause(200)
      await p.getByRole('button', { name: 'Старый город' }).click(); await pause(500)
      { const dark = await p.evaluate(() => [...document.querySelectorAll('.home.dark')].filter((e) => { const m = e.querySelector('.home-mark'); return m && getComputedStyle(m).display !== 'none' }).length), names = await many('.home-name'), lit = await many('.home:not(.dark)'); check('у тёмных домов нет ни имени, ни значка', !dark && names === lit, [dark, names, lit]) }
      const can = await many('.home.open:not(.poor)'), was = await run<number>('g.profile.lit.length'); check('свечей хватает хотя бы на один дом', can > 0)
      // Наведения хватает: гильдия показывает знамя, у вещей свои значки и фраза.
      await p.locator('.home[aria-label^="Дом шулеров"]').hover(); await pause(350); check('гильдия: герб, дело, три дома и девиз', (await many('.tips.on .banner .formula')) === 1 && (await many('.tips.on .banner-houses .fig')) === 3 && (await text('.tips.on')).includes('единицы'), await text('.tips.on'))
      await p.locator('.home[aria-label^="Ювелир"]').hover(); await pause(350); check('амулеты: у каждого значки и фраза', (await many('.tips.on .gain .formula')) === 5 && (await many('.tips.on .gain .card-text')) === 5 && (await text('.tips.on')).includes('лавка'), await text('.tips.on'))
      await p.locator('.home[aria-label^="Ювелир"]').click(); await pause(250); check('щелчок оставляет рассказ и даёт кнопку', (await many('.slip .gain')) === 5 && (await many('.slip .plate')) === 1); await p.locator('.slip .plate').click(); await pause(700); check('дом зажжён', (await run<number>('g.profile.lit.length')) === was + 1)
      await p.locator('.city-bar .plate').click(); await pause(600); check('две земли: есть из чего выбирать, сборы открыты', await seen('.setup.on')); check('закрытая земля одна и без имени', (await many('.land.shut')) === 1 && /^Победи/.test(await text('.land.shut .land-tag')))
      check('показаны только открытые гильдии', (await many('.banner')) === (await run<number>("2 + g.profile.lit.filter((x) => /House$/.test(x) && !['iceHouse'].includes(x)).length"))); await p.getByRole('button', { name: 'Начать' }).click(); await pause(700); check('забег начался', (await run('r && r.round')) === 1 && !(await many('.setup.on')))
      await open(''); await profile({ wins: {}, lit: ['lampSquare'], runs: 1 }); await pause(150); await p.getByRole('button', { name: 'Играть' }).click(); await pause(700); check('выбирать не из чего: забег начинается сразу', (await run('r && r.land')) === 'suburb' && !(await many('.setup.on')))
      await p.keyboard.press('Escape'); await pause(300); await p.getByRole('button', { name: 'Настройки' }).click(); await pause(300); await p.getByRole('button', { name: 'Пройти уроки заново' }).click(); await pause(300); await p.getByRole('button', { name: 'Начать уроки' }).click(); await pause(700); check('уроки начинаются заново, меню закрыто, игра не на паузе', (await run('r.lesson')) === 'throw' && !(await many('.menu')) && !(await run('g.paused')))
      await p.keyboard.press('Escape'); await pause(300); await p.getByRole('button', { name: 'Настройки' }).click(); await pause(300); await p.getByRole('button', { name: 'Начать с чистого листа' }).click(); await pause(300); check('чистый лист спрашивает', await p.getByRole('button', { name: 'Стереть всё' }).isVisible())
      await p.getByRole('button', { name: 'Стереть всё' }).click(); await p.waitForLoadState('load'); await ready(); await pause(300); check('профиль и забег стёрты', (await run('!r && !g.profile.runs && !g.profile.lessons.length')) && (await many('.title-menu .plate')) === 1)
    },
  }
  for (const [name, part] of Object.entries(PARTS)) {
    if (only.length && !only.includes(name)) continue
    const t = Date.now()
    try { await part() } catch (e) { bad.push(name); console.log('НЕТ', name, String(e).split('\n').slice(0, 4).join(' ')); await p.screenshot({ path: `.shots/ui-check-${name}.png` }) }
    console.log(`${name}: ${((Date.now() - t) / 1000).toFixed(1)} с`)
  }
  console.log(bad.length ? `Не сошлось: ${bad.length} из ${count}` : `Всё сошлось: ${count}`)
  if (bad.length) throw new Error(bad.join('; '))
}
