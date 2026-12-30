// Проверка интерфейса на настоящих состояниях: мышь, перетаскивание, клавиши. Печатает «да» или «НЕТ» на каждое ожидание.
//   PART=tray npm run quick -- --steps tools/steps/ui-check.ts --wait 0
// Части: numbers (без браузера), tray, places, toss, cut, combos, jackpot, copies, charms, cells, count, build, swap, cards, news, tips, path, goal, feast, lesson, shop, roads, again, anew, doors, codex, setup, lands, fair, capital, hush, art, around. Без PART идут все подряд, это уже для обычной очереди.
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { AMULETS, BUILDINGS, COMBOS, DICE, GUILDS, LESSONS, NEWS as CARDS, OLD_CITY, PIECES, TERMS, TRIALS } from '../../src/content/index.ts'
import { core } from '../../src/core/index.ts'
import type { RunState } from '../../src/core/types.ts'
import { accountOf, type Account } from '../../src/ui/account.ts'
import { demoOf } from '../../src/ui/demoplan.ts'
import { anyRun } from '../../tests/play.ts'

/** Сумма строк свитка вместе с остатком. */
const rowsOf = (a: Account) => a.shares.reduce((n, x) => n + x.amount, 0) + (a.rest?.amount ?? 0)
const digits = (text: string | null | undefined) => Number((text ?? '').replace(/[^\d,-]/g, '').replace(',', '.'))
/** Карточки «Новое», которые в этих проверках только мешали бы. */
const NEWS = [...CARDS.map((x) => `news:${x.id}`), ...GUILDS.map((g) => `news:guild:${g.id}`), 'land:fair', 'land:capital']
const ALL_LESSONS = LESSONS.map((l) => l.id)

export default async (p: Page) => {
  /** Размер окна, с которым запустили проверку: часть, которая его меняла, возвращает этот. */
  const home = p.viewportSize()!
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
  /** Не первая игра: на столе всё, в том числе «Обновить» и «Пропустить». */
  const veteran = async () => { await run("(g.setProfile({ ...g.profile, runs: 3 }), g.emit('state', { run: g.run, events: [] }))"); await pause(260) }
  /** Бесконечная анимация CSS заставляет браузер собирать страницу без остановки и отнимает кадр у сцены. Мерцанием на столе ведает src/ui/pulse.ts. */
  const endless = () => p.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity).map((a) => (a as CSSAnimation).animationName))
  const free = () => p.waitForFunction('!window.game.busy', undefined, { timeout: 9000 })
  const text = async (sel: string, n = 0) => ((await p.locator(sel).nth(n).textContent().catch(() => '')) ?? '').replace(/\s+/g, ' ')
  const seen = (sel: string) => p.locator(sel).first().isVisible()
  const many = (sel: string) => p.locator(sel).count()
  const innerH = () => p.viewportSize()!.height
  const at = async (sel: string, n = 0) => { const b = (await p.locator(sel).nth(n).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
  /** Ждём, пока вещи встанут на места: под нагрузкой переход длится дольше. */
  const still = async (sel: string) => { let was = ''; for (let i = 0; i < 40; i++) { const now = await p.evaluate((q) => [...document.querySelectorAll(q)].map((e) => Math.round(e.getBoundingClientRect().x)).join(), sel); if (now === was && now && new Set(now.split(',')).size === now.split(',').length) return; was = now; await pause(90) } }
  const drag = async (from: { x: number; y: number }, to: { x: number; y: number }) => { await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move((from.x + to.x) / 2, from.y - 8, { steps: 4 }); await p.mouse.move(to.x, to.y, { steps: 4 }); await pause(80); await p.mouse.up(); await pause(260) }
  const fast = () => p.evaluate("localStorage.setItem('kosti.settings', JSON.stringify({ speed: 2, music: 0, sfx: 0, calm: false, hints: true }))")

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

  /** Сколько золотых точек рамки видно у каждого кубика в лотке. Рамку рисует холст, и в разметке её нет. */
  const golden = async () => {
    const box = (await p.locator('.seats').boundingBox())!, shot = (await p.screenshot({ clip: box })).toString('base64')
    return p.evaluate(async ({ shot, left, top }) => {
      const img = new Image(); img.src = `data:image/png;base64,${shot}`; await img.decode()
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }), g = c.getContext('2d', { willReadFrequently: true })!
      g.drawImage(img, 0, 0)
      return Object.fromEntries([...document.querySelectorAll<HTMLElement>('.seat')].map((el) => {
        const b = el.getBoundingClientRect(), tag = b.height * 0.24, d = g.getImageData(b.left - left, b.top - top + tag, b.width, b.height - tag).data
        let n = 0
        for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i]! - 255) < 14 && Math.abs(d[i + 1]! - 207) < 20 && Math.abs(d[i + 2]! - 77) < 34) n++
        return [el.dataset.die!, n]
      })) as Record<string, number>
    }, { shot, left: box.x, top: box.y })
  }
  const innerWidthOf = (page: Page) => page.viewportSize()!.width
  /** Сколько точек вещь заняла бы на экране 1920×1080: предел игрок назвал для него, а на других окнах та же доля. Анимации доигрываем, иначе меряли бы вещь в полёте. */
  const share = (sel: string) => p.evaluate((q) => {
    for (const a of document.getAnimations()) try { a.finish() } catch { /* бесконечную не закончить */ }
    const all = [...document.querySelectorAll(`${q}, ${q} *`)].map((e) => e.getBoundingClientRect()).filter((b) => b.width && b.height), side = (k: 'left' | 'right' | 'top' | 'bottom', of: typeof Math.max) => of(...all.map((b) => b[k]))
    return all.length ? { w: Math.round(((side('right', Math.max) - side('left', Math.min)) / innerWidth) * 1920), h: Math.round(((side('bottom', Math.max) - side('top', Math.min)) / innerHeight) * 1080) } : { w: 0, h: 0 }
  }, sel)
  /** Сколько точек такого цвета в месте каждого кубика: рамку рисует холст. */
  const inked = async ([r, g, b]: readonly [number, number, number]) => {
    const box = (await p.locator('.seats').boundingBox())!, shot = (await p.screenshot({ clip: box })).toString('base64')
    return p.evaluate(async ({ shot, box, r, g, b }) => {
      const img = new Image(); img.src = `data:image/png;base64,${shot}`; await img.decode()
      const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d', { willReadFrequently: true })!
      c.drawImage(img, 0, 0)
      return Object.fromEntries([...document.querySelectorAll<HTMLElement>('.seat')].map((el) => { const q = el.getBoundingClientRect(), d = c.getImageData(q.left - box.x, q.top - box.y, q.width, q.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (Math.abs(d[i]! - r) < 16 && Math.abs(d[i + 1]! - g) < 24 && Math.abs(d[i + 2]! - b) < 30) n++; return [el.dataset.die!, n] })) as Record<string, number>
    }, { shot, box, r, g, b })
  }
  /** Показать карточку «Новое» поверх стола. */
  const announce = (id: string) => p.evaluate((n) => { void (window as unknown as { ui: { announce(n: unknown): Promise<void> } }).ui.announce(n) }, CARDS.find((n) => n.id === id)!)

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
      check('выбрал кубики: доска бледнеет, большим становится переброс', (await seen('.score.pale')) && (await seen('.again.plate')) && (await text('.again')) === 'Перебросить')
      await p.mouse.click(...(Object.values(await mid(ids[0]!)) as [number, number]), { button: 'right' }); await pause(150)
      check('правая кнопка снимает выбор', !(await many('.seat.chosen')) && !(await many('.score.pale')))
      const left = await run<number>('r.rerollsLeft'), rolls = async () => [await many('.again-left .on'), await many('.again-left .off'), await p.locator('.again').getAttribute('aria-disabled')].join()
      check('перебросы лежат на самой кнопке, отдельной надписи нет', (await rolls()) === `${left},${(await run<number>('g.rules().rerolls')) - left},false` && (await text('.tray-bar')) === 'Перебросить', [await rolls(), await text('.tray-bar')])
      await p.keyboard.press('KeyR'); await pause(120); check('R без выбора подсказывает', await seen('.oops.on'))
      await seat(ids[1]!).click(); await p.keyboard.press('Space'); await pause(100)
      check('пробел перебрасывает выбранное, а не запускает', (await run('g.busy')) && (await run('r.phase')) === 'tray')
      check('пока кубики летят, итог не открыт', (await many('.score.blank')) === 1); await free(); await pause(600)
      check('переброс потрачен, выбор пуст', (await run<number>('r.rerollsLeft')) === left - 1 && !(await many('.seat.chosen'))); await formula('после переброса')
      await patch('{ rerollsLeft: 0 }'); check('перебросы кончились: кнопка на месте и погашена, все кубики на ней тёмные', (await seen('.again')) && (await rolls()) === `0,${await run<number>('g.rules().rerolls')},true`, await rolls()); await p.locator('.again').click({ force: true }); await pause(150); check('щелчок по погашенной кнопке называет причину', (await text('.oops.on')).includes('Перебросы кончились'))
      await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter'); await pause(120); check('без перебросов кубик не выбирается, причина названа', !(await many('.seat.chosen')) && (await seen('.oops.on')))
      await patch('{ rerollsLeft: 1 }'); await p.keyboard.press('Enter'); await pause(120); check('стрелка и Enter выбирают кубик', (await many('.seat.chosen')) === 1); await p.keyboard.press('Escape'); await pause(120); check('Esc снимает выбор', !(await many('.seat.chosen')) && !(await many('.menu')))
      await p.keyboard.press('Tab'); await pause(300); check('Tab открывает комбинации', await seen('.big')); await p.keyboard.press('Tab'); await pause(400); check('Tab закрывает комбинации', !(await many('.big')))
      await p.keyboard.press('Escape'); await pause(300); check('Esc ставит паузу и открывает меню', (await seen('.menu')) && (await run('g.paused'))); await p.keyboard.press('Escape'); await pause(400); check('Esc закрывает меню и снимает паузу', !(await many('.menu')) && !(await run('g.paused')))
      { const fast = () => p.locator('.knob[aria-label=Скорость]').getAttribute('aria-pressed'), kept = () => p.evaluate(() => JSON.parse(localStorage.getItem('kosti.settings')!).speed), a = await fast(); await p.keyboard.press('KeyF'); const b = [await fast(), await kept()]; await p.locator('.knob[aria-label=Скорость]').click(); const c = [await fast(), await kept()]; check('скоростей две: клавиша включает быструю, щелчок возвращает обычную', a === 'false' && b.join() === 'true,2' && c.join() === 'false,1', [a, b, c]) }
      check('кнопки паузы на столе нет', !(await many('.knob[aria-label=Пауза]'))); await p.keyboard.press('KeyP'); await pause(250); check('P показывает знак паузы', await seen('.frozen.on')); await p.locator('.frozen').click(); await pause(250); check('щелчок по знаку снимает паузу', !(await run('g.paused')) && !(await many('.frozen.on')))
      const total = await run<number>('g.forecast().total'); await p.keyboard.press('Space'); await pause(150)
      check('пробел запускает', await run('g.busy')); check('кубик выехал из лотка', await p.waitForFunction(() => !!document.querySelector('.seat.away'), undefined, { timeout: 2500 }).then(() => true, () => false)); await p.keyboard.press('Space'); await free(); await pause(300)
      check('сыгранный ход стал золотой пластиной с итогом', digits(await text('.path-turn.done b')) === total, [total, await text('.path-turn.done b')])
      check('рамка фокуса ушла с кубиков', !(await p.evaluate(() => !!document.activeElement?.closest('.seat')))); check('кубики вернулись в лоток', !(await many('.seat.away')) && (await many('.seat')) > 0)
      await pause(1200); await p.locator('.path-turn.done').first().hover(); await pause(700)
      check('наведение на ход раскрывает его свиток', (await seen('.ledger.open')) && digits(await text('.ledger-top .whole')) === total, await text('.ledger-top')); await p.mouse.move(150, 520, { steps: 3 }); await pause(700); check('свиток сворачивается сам', !(await many('.ledger.open')))

      // Вишни подняли Сет: таблица показывает настоящий множитель, а прежний стоит рядом бледным.
      await open('?fixture=launch-simple'); await patch("{ amulets: [{ id: 'cherries', charge: 0 }], comboLevels: { shortRun: 1 } }")
      { const row = (name: string) => p.evaluate((q) => { const r = [...document.querySelectorAll('.dock .combo-row')].find((e) => e.querySelector('.combo-name')!.textContent === q)!; return [r.querySelector('.combo-mult b')!.textContent, r.querySelector('.combo-mult i')?.textContent ?? ''] }, name), set = await row('Сет'), run4 = await row('Малый стрит'), real = await run<Record<string, number>>('g.mults()')
        check('Вишни: Сет показывает настоящий множитель и бледный прежний', set[0] === `×${real.three}` && set[1] === '×2' && real.three! > 2, [set, real.three]); check('улучшение без амулета: одно число', run4[0] === `×${real.shortRun}` && !run4[1], [run4, real.shortRun]) }
      await p.locator('.dock .combo-row', { hasText: 'Сет' }).hover(); await pause(450); check('наведение называет амулет, который поднял множитель', (await many('.tips.on .combo-help .sp')) === 1 && (await text('.tips.on .combo-help')).includes(`+${(await run<Record<string, number>>('g.mults()')).three! - 2}`), await text('.tips.on'))

      // Забег открыт с середины раунда: разбора первого хода нет, но сыгранный сейчас раскрывается, и пластины дают всю сумму.
      await open('?fixture=launch-rich'); await p.keyboard.press('KeyF'); await p.keyboard.press('Space'); await pause(250); await p.keyboard.press('Space'); await free(); await pause(400)
      { const plates = await p.evaluate(() => [...document.querySelectorAll('.path-turn.done b')].map((e) => Number(e.textContent!.replace(/\D/g, '')))); check('пластины ходов складываются в собранное', plates.length === 2 && plates.reduce((a, b) => a + b, 0) === (await run<number>('r.gathered')), plates) }
      await p.locator('button.path-turn').last().hover(); await pause(600); check('у нового хода разбор есть', await seen('.ledger.open'))

      // Одна или две пары множителя не дают, и доска говорит это прямо. Нет и пары: как обычно.
      { const lay = async (...faces: number[]) => { await patch(`{ tray: r.tray.map((x, i) => ({ ...x, face: ${JSON.stringify(faces)}[i] })) }`); return text('.score-combo') }
        await open('?fixture=launch-simple'); const one = await lay(5, 5, 3, 2, 0), two = await lay(5, 5, 3, 3, 0), none = await lay(5, 4, 2, 1, 0), three = await lay(5, 5, 5, 1, 0)
        check('доска называет комбинацию по имени, Пара и Две пары тоже', one === 'Пара' && two === 'Две пары' && none === 'Нет комбинации' && three === 'Сет', [one, two, none, three]) }
      /** Наведение на бирку: рисунки домов и прибавки складываются в число на ней. */
      { const parts = async (tag: string) => { await p.locator(tag).first().hover(); await pause(450); return p.evaluate((q) => ({ row: [...document.querySelectorAll('.tips.on .part b')].map((e) => Number(e.textContent!.replace('−', '-').replace(/[^\d-]/g, ''))), says: document.querySelector('.tips.on .tip-title')?.textContent ?? '', tag: Number(document.querySelector(q)!.querySelector('b')!.textContent!.replace(/\D/g, '')), pics: document.querySelectorAll('.tips.on .part .fig, .tips.on .part .pip').length }), tag) }
        const a = await parts('.seat .tag'); check('число над кубиком раскладывается: точки и каждый дом', a.row.length === 4 && a.row.reduce((x, y) => x + y, 0) === a.tag && a.pics === 4 && a.says.startsWith('Кубик привезёт'), a) }

      // Звезда на дороге: у неё своё имя и свой рисунок и над кубиком, и в разборе хода.
      await open('?fixture=launch-simple'); await patch("{ board: { ...r.board, pieces: [...r.board.pieces, { def: 'star', cell: r.board.streets[0].cells[2], fixed: true, worth: 15 }] } }")
      await p.locator('.seat .tag').first().hover(); await pause(450); check('в числе над кубиком видна звезда', (await many('.tips.on .part[aria-label="Звезда: 15"] .fig-star>svg')) === 1, await p.evaluate(() => [...document.querySelectorAll('.tips.on .part')].map((e) => e.getAttribute('aria-label'))))
      { const n = await run<number>('r.tray.length'); await p.mouse.move(700, 300); await p.keyboard.press('Space'); await pause(300); await p.keyboard.press('Space'); await free(); await pause(900); await p.locator('button.path-turn').last().hover(); await pause(700); const row = p.locator('.ledger.open li', { hasText: 'Звезда' }); check('в разборе хода она зовётся «Звезда» и названо, сколько кубиков через неё проехало', (await row.count()) === 1 && (await row.locator('.fig-star').count()) === 1 && (await row.textContent())!.replace(/\s+/g, ' ') === `Звезда${n} раз${15 * n}` && !(await text('.ledger.open')).includes('Деталь'), await text('.ledger.open')) }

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

    /** Лоток показывает, сколько кубиков в него влезет: пустое место видно углублением, купленное подписано, а на карте кубика нарисован тот же лоток. */
    async places() {
      const few = (n: number, max: number) => `{ dice: r.dice.slice(0, ${n}), sample: r.sample.filter((t) => r.dice.slice(0, ${n}).some((d) => d.id === t.die)), extraRules: { ...r.extraRules, trayMax: ${max - 6} } }`
      const look = () => p.evaluate(() => {
        const box = (e: Element) => { const r = e.getBoundingClientRect(); return { l: r.left, r: r.right, w: r.width } }, tray = box(document.querySelector('.tray')!), seats = [...document.querySelectorAll('.seat')].map(box).sort((a, b) => a.l - b.l), holes = [...document.querySelectorAll('.hole')].map(box).sort((a, b) => a.l - b.l), all = [...seats, ...holes]
        return { seats: seats.length, holes: holes.length, seat: seats[0]!.w, hole: holes[0]?.w ?? 0, apart: all.every((b, i) => !i || b.l >= all[i - 1]!.r - 1.5), inside: all[0]!.l > tray.l && all.at(-1)!.r < tray.r, fresh: [...document.querySelectorAll('.hole.fresh .rib')].map((e) => e.textContent).join() }
      })
      await open('?state=build'); await patch(few(6, 6)); const full = await look(); check('полный лоток: пустых мест нет', full.seats === 6 && !full.holes, full)
      for (const [n, max] of [[5, 6], [6, 7], [7, 8], [5, 8], [3, 8]] as const) {
        await open('?state=build'); if (n === 7) await patch('{ dice: [...r.dice, { ...r.dice[0], id: 900 }] }'); await patch(few(n, max)); await pause(1600); const now = await look()
        check(`${n} из ${max}: видно ровно столько пустых мест, все в ряд и внутри лотка`, now.seats === n && now.holes === max - n && now.apart && now.inside, now)
        if (max - n === 1) check(`${n} из ${max}: от одного пустого места кубики почти не уменьшились`, now.seat >= Math.min(full.seat, (home.width / 120) * 43.9 / n) * 0.93, [now.seat, full.seat])
      }
      // Углубление рисует холст: вокруг него светлый шов, какого на сукне больше нигде нет.
      { await open('?state=build'); await patch(few(5, 6)); await pause(500); await p.mouse.move(700, 200); const b = (await p.locator('.hole').boundingBox())!, shot = (await p.screenshot({ clip: b })).toString('base64')
        const seam = await p.evaluate(async (src) => { const img = new Image(); img.src = `data:image/png;base64,${src}`; await img.decode(); const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d', { willReadFrequently: true })!; c.drawImage(img, 0, 0); const d = c.getImageData(0, 0, img.width, img.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i]! > 105 && d[i]! < 225 && d[i + 1]! > 55 && d[i]! > d[i + 2]! * 1.2) n++; return n }, shot)
        check('пустое место обведено швом', seam > 60, seam); await p.locator('.hole').hover(); await pause(400); check('наведение говорит, зачем оно', (await text('.tips.on')) === 'Свободное местоСюда ляжет ещё один кубик.', await text('.tips.on')) }
      // Место купили в лавке: дальше на столе оно подписано, пока не кончится ход.
      await open('?state=shop'); await patch(`{ ...${few(5, 6)}, coins: 30, shop: { ...r.shop, services: ['joiner', 'mason'] } }`); check('Краснодеревщик показывает лоток и место, которое добавит', (await many('.smith[data-id=joiner] .berth')) === 7 && (await many('.smith[data-id=joiner] .berth.more')) === 1)
      await p.locator('.smith[data-id=joiner]').click(); await pause(300); await p.keyboard.press('Space'); await pause(700); if ((await run('r.phase')) === 'roads') { await p.keyboard.press('Digit1'); await pause(600) } await pause(1500)
      { const now = await look(); check('после лавки в лотке новое место, и оно подписано', now.holes === 2 && now.fresh === 'Новое место' && now.inside, now) }
      await run("g.send({ type: 'skipOffer' })"); await pause(300); await p.keyboard.press('Space'); await free(); await pause(300); check('во время броска ленты нет: там стоят бирки', (await many('.hole.fresh')) === 1 && !(await seen('.hole.fresh .rib')))
      await p.keyboard.press('Space'); await pause(300); await p.keyboard.press('Space'); await free(); await pause(500); check('ход кончился: место уже обычное', (await many('.hole')) === 2 && !(await many('.hole.fresh')))
      // Награда говорит то же картинкой и словами. В самом начале игры она ложится вместо костяного, хотя место ещё есть.
      { await open('?state=shop'); const gift = async (code: string) => { await patch(code); await pause(700); return p.evaluate(() => { const b = document.querySelector('.gift .berths')!, all = [...b.querySelectorAll('.berth')], g = (window as unknown as { game: { run: { dice: { id: number; kind: string }[]; sample: { die: number }[] } } }).game.run; return { lead: document.querySelector('.reward .lead')!.textContent, here: all.findIndex((e) => e.classList.contains('here')), bone: g.sample.findIndex((t) => g.dice.find((d) => d.kind === 'bone')!.id === t.die), swap: b.querySelectorAll('.berth-swap').length } }) }, three = "rewards: [{ kind: 'die', options: ['jade', 'gold', 'ice'] }]"
        const a = await gift(`{ ...${few(5, 6)}, ${three} }`), b = await gift(`{ extraRules: { ...r.extraRules, trayMax: -1 }, ${three} }`), c = await gift(`{ extraRules: { ...r.extraRules, trayMax: 0 }, stats: { ...r.stats, launches: 0 }, ${three} }`)
        check('награда с местом, в полный лоток и в начале игры', a.lead === 'Он ляжет в лоток шестым и останется до конца игры.' && a.here === 5 && !a.swap && b.lead === 'Лоток полон: он ляжет вместо одного из твоих.' && b.swap === 1 && c.lead === 'Он ляжет вместо одного костяного и останется до конца игры.' && c.here === c.bone && !c.swap, [a, b, c]) }
      // В уроке кубиков не прибавляется: пустое место только задало бы вопрос.
      await open(''); await profile({ lessons: [] }); await run("g.startLesson('throw')"); await pause(900); check('в уроке пустых мест нет', (await many('.seat')) === 5 && !(await many('.hole')))
    },

    /** Переброшенный кубик взлетает всегда: и когда выпала та же грань, и когда система просит меньше движения. */
    async toss() {
      /** Какая доля места под каждым кубиком изменилась, пока он в воздухе. Самый заметный из трёх кадров. */
      const flight = async (thrown: number) => {
        const box = (await p.locator('.seats').boundingBox())!, clip = { x: box.x, y: box.y + box.height * 0.34, width: box.width, height: box.height * 0.5 }, look = async () => (await p.screenshot({ clip })).toString('base64')
        await p.mouse.move(700, 200); await pause(500); const was = await look()
        await p.evaluate((die) => { const g = (window as unknown as { game: { run: { tray: object[] }; emit(e: string, v: unknown): void } }).game; g.emit('state', { run: g.run, events: [{ e: 'rolled', dice: g.run.tray, rerolled: [die] }] }) }, thrown)
        const shots: string[] = []; for (let i = 0; i < 3; i++) { await pause(70); shots.push(await look()) }
        await free(); await pause(500)
        return p.evaluate(async ({ was, shots, left }) => {
          const read = async (src: string) => { const img = new Image(); img.src = `data:image/png;base64,${src}`; await img.decode(); const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d', { willReadFrequently: true })!; c.drawImage(img, 0, 0); return c }, a = await read(was), all = await Promise.all(shots.map(read))
          return Object.fromEntries([...document.querySelectorAll<HTMLElement>('.seat')].map((el) => { const q = el.getBoundingClientRect(), of = (c: CanvasRenderingContext2D) => c.getImageData(q.left - left, 0, q.width, c.canvas.height).data, x = of(a); return [el.dataset.die!, Math.max(...all.map((c) => { const y = of(c); let n = 0; for (let i = 0; i < x.length; i += 4) if (Math.abs(x[i]! - y[i]!) + Math.abs(x[i + 1]! - y[i + 1]!) + Math.abs(x[i + 2]! - y[i + 2]!) > 60) n++; return Math.round((n / (x.length / 4)) * 100) }))] })) as Record<string, number>
        }, { was, shots, left: box.x })
      }
      try {
        for (const calm of [false, true]) {
          await p.emulateMedia({ reducedMotion: calm ? 'reduce' : 'no-preference' }); await open('?fixture=launch-simple'); await patch('{ tray: r.tray.map((x, i) => ({ ...x, face: [5, 4, 2, 1, 0][i] })) }')
          const faces = () => run<string>('r.tray.map((t) => t.face).join()'), was = await faces(), last = await run<number>('r.tray.at(-1).die'), first = await run<number>('r.tray[0].die'), moved = await flight(last)
          check(`${calm ? 'спокойный вид' : 'обычный вид'}: грань та же, а кубик взлетел, остальные лежат`, (await faces()) === was && moved[last]! > 25 && moved[first]! < 12, moved)
        }
      } finally { await p.emulateMedia({ reducedMotion: 'no-preference' }) }
    },

    /** Переделанная грань: кубик падает прежней, резец меняет её на глазах, а бирка до запуска говорит, что было и что стало. */
    async cut() {
      // Единицу двух кубиков переделали в шестёрку. Вместе с третьим они собирают Сет, и вспыхнуть он должен после резца.
      const six = "dice: r.dice.map((d, i) => (i < 2 ? { ...d, faces: d.faces.map((f, k) => (k === 0 ? { ...f, pips: 6 } : f)) } : d)), tray: r.tray.map((t, i) => ({ ...t, face: [0, 0, 5, 3, 1][i] })), rerollsLeft: 5"
      const plates = () => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.seat')].map((s) => [Number(s.dataset.die), s.querySelector('.recut.on') ? [...s.querySelectorAll('.recut .pip')].map((e) => e.getAttribute('aria-label')).join('>') : ''] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]).join())
      /** Бросок с секундомером: когда легла бирка, когда вспыхнула комбинация и когда лоток освободился. Время в миллисекундах от броска. */
      const throwAll = async (again: number[] = []) => {
        await p.evaluate((again) => { const w = window as unknown as { game: { busy: boolean; run: { tray: { die: number }[] }; emit(e: string, v: unknown): void }; cutLog: Record<string, number> }, g = w.game, t = performance.now(), log: Record<string, number> = (w.cutLog = {}), at = (k: string, on: boolean) => { if (on) log[k] ??= Math.round(performance.now() - t) }
          g.emit('state', { run: g.run, events: [{ e: 'rolled', dice: g.run.tray, rerolled: again }] })
          log.early = document.querySelectorAll('.recut.on').length
          const look = () => { at('plate', document.querySelectorAll('.recut.on').length > log.early!); at('gold', !!document.querySelector('.seat.gold')); at('free', !g.busy); if (performance.now() - t < 3200 && !(log.free && log.gold)) requestAnimationFrame(look) }; requestAnimationFrame(look) }, again)
        await free(); await pause(400); return p.evaluate<Record<string, number>>('window.cutLog')
      }
      await open('?fixture=launch-simple'); await patch(`{ ${six} }`); check('бирка стоит у переделанных и только у них', (await plates()) === '1>6,1>6,,,', await plates())
      { const t = await throwAll(); check('пока кубик летит, бирки нет: он падает прежней гранью', t.early === 0 && t.plate! > 1000, t); check('комбинация вспыхивает после резца, а не до', t.gold! >= t.plate! && t.free! >= t.plate!, t); check('весь показ короче секунды', t.free! < 880 + 1000, t); check('после броска бирки на месте', (await plates()) === '1>6,1>6,,,', await plates()) }
      { const second = await run<number>('r.dice[1].id'), t = await throwAll([second]); check('перебросил один: у другого бирка не пропадала', t.early === 1 && t.plate! > 700, t) }
      // Пластина латунная: на костяном соседе такого цвета нет.
      { await p.mouse.move(700, 200); await patch(`{ tray: r.tray.map((t, i) => ({ ...t, face: [0, 1, 4, 3, 2][i] })) }`); await pause(900); const box = (await p.locator('.seats').boundingBox())!, shot = (await p.screenshot({ clip: box })).toString('base64')
        const brass = await p.evaluate(async ({ shot, left }) => { const img = new Image(); img.src = `data:image/png;base64,${shot}`; await img.decode(); const c = Object.assign(document.createElement('canvas'), { width: img.width, height: img.height }).getContext('2d', { willReadFrequently: true })!; c.drawImage(img, 0, 0); return [...document.querySelectorAll<HTMLElement>('.seat')].map((s) => { const b = s.getBoundingClientRect(), d = c.getImageData(b.left - left, b.height * 0.3, b.width, b.height * 0.36).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i]! > 190 && d[i + 1]! > 120 && d[i + 1]! < 205 && d[i + 2]! < 120) n++; return [Number(s.dataset.die), Math.round((n / (d.length / 4)) * 100)] as const }).sort((a, b) => a[0] - b[0]).map((x) => x[1]) }, { shot, left: box.x })
        check('переделанная грань латунная', brass[0]! > 14 && brass.slice(1).every((n) => n < 5), brass) }
      await p.locator('.seat').first().hover({ position: { x: 24, y: innerH() * 0.1 } }); await pause(900); check('подсказка кубика показывает, какую грань меняли и какой она была', (await many('.tips.on .faces .pip.cut')) === 1 && (await many('.tips.on .faces .was')) === 1 && (await text('.tips.on .faces-cut')) === 'Переделано навсегда:' && (await many('.tips.on .faces-cut .pip')) === 2, await text('.tips.on'))
      await p.mouse.move(700, 200); await pause(200); await p.locator('.recut.on').first().hover(); await pause(400); check('бирка говорит то же словами', (await text('.tips.on')) === 'Переделанная граньВыпала единица, а кубик показывает шестёрку. Так будет до конца игры.', await text('.tips.on')); await p.mouse.move(700, 200)
      await p.keyboard.press('Space'); await p.waitForFunction('window.game.busy'); await pause(250); check('запустил: бирки ушли', !(await many('.recut.on'))); await p.keyboard.press('Space'); await free()
      // Меньше движения: резца нет, а пластина и бирка есть.
      try { await p.emulateMedia({ reducedMotion: 'reduce' }); await open('?fixture=launch-simple'); await patch(`{ ${six} }`); const t = await throwAll(); check('спокойный вид: без резца, бирки на месте', t.free! < 900 && (await plates()) === '1>6,1>6,,,', [t, await plates()]) } finally { await p.emulateMedia({ reducedMotion: 'no-preference' }) }
      // Гравёр: переделанные грани латунные, у каждой прежняя. Фраза называет ту, что выпадает.
      await open('?state=shop'); await patch("{ coins: 30, dice: r.dice.map((d, i) => (i === 1 ? { ...d, kind: 'bone', faces: [6, 2, 3, 4, 5, 6].map((pips) => ({ pips, engraved: 0 })) } : d)), shop: { ...r.shop, services: ['engraver'] } }"); await p.locator('.smith[data-id=engraver]').click(); await pause(400); await p.locator('.pick-die').nth(1).click(); await pause(100)
      check('у Гравёра переделанная грань отличается, и видно, какой она была', (await many('.pick-face .cut')) === 1 && (await p.locator('.pick-face').first().locator('.was').getAttribute('aria-label')) === '1' && (await p.locator('.pick-die').nth(1).locator('.mini .cut').count()) === 1)
      { const says = async (label: string) => { await p.locator(`.pick-work[aria-label="${label}"]`).click(); return [(await text('.pick-sum')).trim(), await p.evaluate(() => [...document.querySelectorAll('.pick-sum .pip')].map((e) => e.getAttribute('aria-label')).join())] }; await p.locator('.pick-face').first().click(); const more = await says('Грань 3'), back = await says('Грань 1')
        check('фраза называет прежнюю грань, а возврат к ней звучит иначе', more[0] === 'Выпадет , а кубик покажет . Навсегда.' && more[1] === '1,3' && back[0] === 'Грань снова станет . Навсегда.' && back[1] === '1', [more, back]) }
    },

    /** Комбинация: рамка у каждого её кубика, строка в таблице и большое окно, где видно и то, что ещё закрыто. */
    async combos() {
      await open('?fixture=launch-simple'); const lay = (...faces: number[]) => patch(`{ tray: r.tray.map((x, i) => ({ ...x, face: ${JSON.stringify(faces)}[i] })) }`)
      // Каждый кубик комбинации обведён своей рамкой, она едет за ним. Пара и Две пары обведены тонко и без золота.
      const framed = async () => { await p.mouse.move(700, 200); await pause(1300); const gold = await golden(), lit = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.seat.gold')].map((e) => e.dataset.die!)); return { gold, lit, fair: Object.entries(gold).every(([die, n]) => (lit.includes(die) ? n > 500 : n < 90)) } }
      await lay(5, 0, 5, 1, 5); const set = await framed(); check('у Сета три золотые рамки, у остальных кубиков их нет', set.lit.length === 3 && set.fair, set)
      const order = await run<number[]>('r.tray.map((t) => t.die)'); await drag(await mid(order[4]!), await mid(order[1]!)); await still('.seat')
      const moved = await framed(); check('переставил кубик, и рамка уехала с ним', moved.fair && [...moved.lit].sort().join() === [...set.lit].sort().join() && (await run<number[]>('r.tray.map((t) => t.die)')).indexOf(order[4]!) === 1, moved)
      await lay(5, 5, 3, 1, 0); const pair = await framed(); check('Пара без золота и праздника', !pair.lit.length && pair.fair && (await many('.seat.pale')) === 2 && !(await many('.score-combo.made')) && (await many('.score-combo.plain')) === 1 && (await many('.dock .combo-row.weak.now')) === 1, pair)

      // Восемь строк в столбец: ни одна не наползает на соседку, и числа не сужены. Прочтёт и тот, у кого маленький экран.
      { await open('?fixture=launch-simple'); await patch('{ unlocked: [], amulets: [], comboLevels: {} }')
        const t = await p.evaluate(() => { const box = document.querySelector('.dock')!.getBoundingClientRect(), rows = [...document.querySelectorAll<HTMLElement>('.dock .combo-row')], size = (q: string) => Math.min(...rows.map((r) => parseFloat(getComputedStyle(r.querySelector(q)!).fontSize))), at = rows.map((r) => r.getBoundingClientRect()); return { rows: rows.length, cols: document.querySelectorAll('.dock .combo-col').length, name: size('.combo-name'), mult: size('.combo-mult'), low: Math.min(...at.map((r) => r.height)), inside: at.every((r, i) => r.bottom <= box.bottom && (!i || r.top >= at[i - 1]!.bottom - 1)), words: rows.map((r) => r.textContent), wide: rows.filter((r) => r.scrollWidth > r.clientWidth + 1).length } })
        check('в таблице у лотка восемь строк, они читаются и не сужены', t.rows === 8 && t.cols === 1 && t.name >= 15 && t.mult >= 15.9 && t.low >= t.mult + 2 && t.inside && !t.wide, t); check('Пара ×1,2 и Две пары ×1,5 первые', t.words[0] === 'Пара×1,2' && t.words[1] === 'Две пары×1,5', t.words)
        // Больше восьми: столбцов два, и всё ещё ничего не вылезает.
        await open('?fixture=launch-crowd'); await patch(`{ unlocked: ${JSON.stringify(OLD_CITY.map((n) => n.id))} }`); const two = await p.evaluate(() => { const box = document.querySelector('.dock')!.getBoundingClientRect(), rows = [...document.querySelectorAll<HTMLElement>('.dock .combo-row')]; return { rows: rows.length, cols: document.querySelectorAll('.dock .combo-col').length, out: rows.filter((r) => r.getBoundingClientRect().bottom > box.bottom || r.scrollWidth > r.clientWidth + 1 || [...r.children].some((c) => c.getBoundingClientRect().bottom > r.getBoundingClientRect().bottom + 2)).map((r) => r.textContent) } }); check('тринадцать комбинаций встают в два столбца', two.rows === 13 && two.cols === 2 && !two.out.length, two) }

      // Ревизор: запрещённая строка говорит, кто её запретил, а та, которую собрали бы эти кубики, обведена.
      { await open('?fixture=launch-crowd'); const eight = "tray: r.tray.map((x) => ({ ...x, face: 5 })), launch: 2, launchesLeft: 2, gathered: 0, tribute: 9e6"
        const list = (where: string) => p.evaluate((q) => { const box = document.querySelector(q)!.getBoundingClientRect(); return [...document.querySelectorAll<HTMLElement>(`${q} .combo-row.spent`)].map((r) => { const one = r.getBoundingClientRect(); return { says: r.textContent!, seal: r.querySelectorAll('.sp').length, mult: r.querySelectorAll('.combo-mult, .pip').length, lost: r.classList.contains('lost'), out: one.bottom > box.bottom || r.scrollWidth > r.clientWidth + 1 || [...r.children].some((c) => c.getBoundingClientRect().bottom > one.bottom + 2) } }) }, where)
        await patch(`{ ${eight}, trials: ['auditor'], usedCombos: ['eight', 'house', 'twoPairs'] }`); await pause(300); const rows = await list('.dock')
        check('Ревизор: у каждой запрещённой комбинации сказано почему, множителя нет', rows.map((r) => r.says).join() === 'Две парыРевизор запретил,Фулл-хаусРевизор запретил,ДжекпотРевизор запретил' && rows.every((r) => r.seal === 1 && !r.mult && !r.out), rows)
        check('кубики сложились в запрещённый Джекпот: обведён он, а горит Королевский покер', rows.filter((r) => r.lost).map((r) => r.says).join() === 'ДжекпотРевизор запретил' && (await text('.dock .combo-row.now')).startsWith('Королевский покер'), [rows, await text('.dock .combo-row.now')])
        await p.keyboard.press('Tab'); await pause(400); const big = await list('.big'); check('в большом окне то же самое', big.length === 3 && big.every((r) => r.says.endsWith('Ревизор запретил') && r.seal === 1 && !r.mult && !r.out), big); await p.keyboard.press('Tab'); await pause(300)
        await patch(`{ tray: r.tray.map((x, i) => ({ ...x, face: [0, 1, 2, 3, 0, 1, 2, 3][i] })), usedCombos: ${JSON.stringify(COMBOS.map((c) => c.id).filter((id) => id !== 'scatter'))} }`); check('запрещено всё: красным обведена собранная, золотом ничего', (await many('.dock .combo-row.lost')) === 1 && !(await many('.dock .combo-row.now')), await text('.dock .combo-row.lost'))
        await patch(`{ ${eight}, usedCombos: ['three'] }`); check('запрещён только Сет: ничего не отнято, рамки нет', (await many('.dock .combo-row.spent')) === 1 && !(await many('.combo-row.lost'))); await patch("{ trials: [], usedCombos: ['eight'] }"); check('без Ревизора никто ничего не запрещает', !(await many('.combo-row.spent')) && !(await many('.combo-row.lost'))) }

      // Большое окно: чего не хватает, сказано словами, закрытое размыто, под замком и без имени даже в разметке.
      { await open('?fixture=launch-simple'); await patch('{ unlocked: [] }'); await p.keyboard.press('Tab'); await pause(400)
        const html = await p.evaluate(() => document.querySelector('.big')!.innerHTML), secret = COMBOS.filter((c) => c.hidden)
        check('в окне комбинаций закрытые стоят размытыми строками под замком', (await many('.combo-shut .combo-row')) === secret.length && (await many('.combo-lock .sp')) === 1 && (await text('.combo-lock')) === 'Откроются в старом городе', await text('.combo-lock')); check('имён закрытых комбинаций нет и в разметке', !secret.some((c) => html.includes(c.name)))
        check('на Большой покер не хватает кубика, и это сказано', (await text('.big .combo-row.lacks')).startsWith('Большой покерНужно 6 кубиков') && (await many('.big .combo-row.lacks')) === 3 && !(await text('.dock')).includes('Нужно'), await text('.big .combo-row.lacks'))
        check('окно комбинаций помещается на экране', await p.evaluate(() => { const r = document.querySelector('.big')!.getBoundingClientRect(); return r.top >= 0 && r.bottom <= innerHeight })); await p.keyboard.press('Tab'); await pause(350) }
    },

    /** Редкая комбинация: радость в лотке, праздник на весь экран с призом, монеты в запас и только потом выбор амулета. */
    async jackpot() {
      /** Город без зданий и восемь кубиков, из которых `same` лежат шестёркой: что выпало, то и посчитает казна. */
      const eight = (same: number, more = '') => `{ tribute: 9e8, coins: 14, extraRules: { trayMax: 2 }, amulets: [], rerollsLeft: 0, dice: Array.from({ length: 8 }, (_, i) => ({ id: 500 + i, kind: ['jade', 'wood', 'bone', 'bone', 'iron', 'lead', 'bone', 'jade'][i], kept: 0, faces: [1, 2, 3, 4, 5, 6].map((pips) => ({ pips, engraved: 0 })) })), tray: Array.from({ length: 8 }, (_, i) => ({ die: 500 + i, face: i < ${same} ? 5 : 2, freeRerollsLeft: 0 })), board: { ...r.board, buildings: [], pieces: [] }${more} }`
      interface Log { from: number; to: number; says: string; word: string; dice: number; coins: number; charms: number; early: boolean; held: number; most: number; ribbon: number; reward: number; cursor: string }
      /** Запустить, доиграть ход и записать праздник: когда начался и кончился, что на нём, что открылось после. */
      const play = async (during?: () => Promise<unknown>) => {
        await p.evaluate(`(() => { const log = (window.pomp = { from: 0, to: 0, says: '', word: '', dice: 0, coins: 0, charms: 0, early: false, held: 0, most: 0, ribbon: 0, reward: 0, cursor: '' }), t = performance.now(), num = () => Number(document.querySelector('.res-coin b').textContent.replace(/\\D/g, ''))
          const look = () => { const now = performance.now() - t, el = document.querySelector('.jackpot:not(.is-off)'); if (el) { if (!log.from) { log.from = now; log.held = num(); log.says = el.getAttribute('aria-label'); log.word = el.querySelector('.jackpot-word').textContent; log.dice = el.querySelectorAll('.jackpot-flat .pip').length; log.canvas = el.querySelectorAll('canvas').length; log.coins = el.querySelectorAll('.jackpot-pile .glyph').length; log.charms = el.querySelectorAll('.jackpot-charms .sp').length; log.cursor = getComputedStyle(el).cursor } log.most = Math.max(log.most, num()); if (document.querySelector('.reward.on, .shop.on, .path.cheer')) log.early = true } else if (log.from && !log.to) log.to = now
            if (log.to && !log.ribbon && document.querySelector('.path.cheer')) log.ribbon = now; if (log.to && !log.reward && document.querySelector('.reward.on')) log.reward = now; if (now < 14000) requestAnimationFrame(look) }; requestAnimationFrame(look) })()`)
        await p.keyboard.press('Space'); await p.waitForFunction('window.game.busy', undefined, { timeout: 4000 }); await pause(150); await p.keyboard.press('Space'); await p.waitForFunction(() => !!document.querySelector('.jackpot'), undefined, { timeout: 6000 }).catch(() => {}); await during?.(); await p.waitForFunction(() => !document.querySelector('.jackpot'), undefined, { timeout: 8000 }); await pause(500)
        return p.evaluate<Log & { canvas: number }>('window.pomp')
      }
      const purse = async () => digits(await text('.res-coin b')), clean = async () => !(await many('.jackpot-coin')) && !(await many('.res.held')), sleeps = () => p.evaluate(() => { const c = document.querySelector<HTMLCanvasElement>('.jackpot-home canvas'); return !!c && c.width <= 8 && c.height <= 8 })

      await open('?fixture=launch-simple'); await patch(eight(8)); await pause(700)
      check('в лотке уже радость: имя комбинации над ним', (await text('.tray-cry')) === 'Джекпот!' && (await many('.tray.rare')) === 1, await text('.tray-cry')); await pause(1500)
      { const first = await play(), long = first.to - first.from; check('праздник назвал комбинацию и приз', first.word === 'Джекпот!' && first.says === 'Джекпот! Приз: 8 монет и амулет на выбор.' && first.canvas === 1 && first.coins === 8 && first.charms === 3 && first.cursor === 'pointer', first)
        check('в первый раз он длится две-три секунды', long > 2000 && long < 3200, long); check('монеты прибывают на празднике: было 14, стало 22', first.held === 14 && first.most === 22 && (await purse()) === 22 && (await run<number>('r.coins')) === 22, [first, await purse()]); check('ни лавки, ни награды, ни ленты поверх праздника', !first.early, first)
        check('потом открылся выбор амулета, и это приз за Джекпот', first.reward > first.to - 50 && (await text('.reward.on .prize-for')) === 'Приз за Джекпот' && (await many('.reward.on .prize-for .pip')) === 8 && (await text('.reward.on h1')) === 'Выбери амулет' && (await many('.reward.on .gift')) === 3, [first, await text('.reward.on .headline')]); check('после праздника чисто, холст спит', (await clean()) && (await sleeps())) }
      { const list = await endless(); check('бесконечных анимаций нет', !list.length, list) }

      // Второй раз в той же игре: вспышка до секунды, а приз тот же.
      await patch(eight(8, ", phase: 'tray', rewards: [], offers: null, picksLeft: 0, launchesLeft: 3, launch: 1")); await pause(2300)
      { const again = await play(), long = again.to - again.from; check('второй раз короче секунды с хвостиком', long > 600 && long < 1250, long); check('и приз виден так же', again.coins === 8 && again.charms === 3 && (await purse()) === 22, again) }
      // Пробел и щелчок пропускают: монеты на месте сразу.
      for (const how of ['пробел', 'щелчок'] as const) { await open('?fixture=launch-simple'); await p.evaluate("localStorage.removeItem('kosti.jackpot')"); await patch(eight(8)); await pause(2200); const cut = await play(async () => { await pause(480); if (how === 'пробел') await p.keyboard.press('Space'); else await p.mouse.click(home.width / 2, home.height / 2) }); check(`${how} пропускает праздник, монеты и амулет на месте`, cut.to - cut.from < 1000 && (await purse()) === 22 && (await many('.reward.on .gift')) === 3 && (await clean()), [cut.to - cut.from, await purse()]) }

      // Мест для амулета нет: приз улучшает свой, и праздник так и говорит.
      await open('?fixture=launch-simple'); await p.evaluate("localStorage.removeItem('kosti.jackpot')"); await patch(eight(8, ", unlocked: r.unlocked.filter((n) => n !== 'forgedRack'), amulets: ['purse', 'luckyCoin', 'acorn', 'feather', 'compass'].map((id) => ({ id, charge: 0 }))")); await pause(2200)
      { const full = await play(); check('мест нет: праздник обещает улучшение амулета', full.says === 'Джекпот! Приз: 8 монет и улучшение амулета.' && full.charms === 5, full); await pause(400); check('и открывается улучшение', (await text('.reward.on h1')) === 'Улучши один амулет' && (await many('.reward.on .pick-charm')) === 5, await text('.reward.on .headline')) }

      // Семь одинаковых: тот же язык, но короче, и приз это три монеты.
      await open('?fixture=launch-simple'); await patch(eight(7)); await pause(2200); { const seven = await play(), long = seven.to - seven.from; check('Королевский покер: скромнее и короче, три монеты, выбирать нечего', seven.word.replace('\u00a0', ' ') === 'Королевский покер!' && seven.says === 'Королевский покер! Приз: 3 монеты.' && long < 2000 && seven.coins === 3 && !seven.charms && (await purse()) === 17 && !(await many('.reward.on')), [seven, long, await purse()]) }
      // Шесть одинаковых это обычная радость.
      await open('?fixture=launch-simple'); await patch(eight(6)); await pause(900); check('Большой покер без имени над лотком', !(await many('.tray-cry.rare'))); await p.keyboard.press('Space'); await pause(200); await p.keyboard.press('Space'); await free(); await pause(300); check('и без праздника', !(await many('.jackpot')))
      // Раунд пройден тем же ходом: сначала Джекпот, потом лента, потом амулет.
      await open('?fixture=launch-simple'); await patch(eight(8, ', tribute: 500')); await pause(2200); { const won = await play(); await p.waitForFunction(() => !!document.querySelector('.reward.on'), undefined, { timeout: 5000 }).catch(() => {}); const end = await p.evaluate<Log>('window.pomp'); check('Джекпот, за ним лента «Раунд пройден!», за ней выбор амулета', !won.early && end.ribbon >= end.to - 50 && end.reward > end.ribbon + 500, end) }

      // Меньше движения: всё стоит, а приз виден.
      try { await p.emulateMedia({ reducedMotion: 'reduce' }); await open('?fixture=launch-simple'); await patch(eight(8)); await pause(500); const calm = await play(); check('спокойный вид: кубики плоские, приз на месте, запас уже полон', calm.canvas === 0 && calm.dice === 8 && calm.coins === 8 && calm.charms === 3 && calm.most === 22 && (await purse()) === 22 && (await many('.reward.on .gift')) === 3, calm) } finally { await p.emulateMedia({ reducedMotion: 'no-preference' }) }
    },

    /** Копия видна в лотке до запуска: она стоит за тем кубиком, который скопирует дом, и её очки входят в сумму. */
    async copies() {
      await open('?fixture=launch-simple'); await patch("{ rerollsLeft: 2, board: { ...r.board, buildings: [...r.board.buildings, { id: 99, def: 'mirrorshop', cell: [1, 1], level: 1, counters: [] }] } }"); await pause(500)
      { const owner = () => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.twin.on')].map((e) => Number(e.dataset.die))), first = () => run<number>('r.tray[0].die'), was = await owner()
        check('копия стоит за первым кубиком', was.length === 1 && was[0] === (await first()), was); await formula('с копией')
        await drag(await mid(await run<number>('r.tray.at(-1).die')), await mid(await first())); await still('.seat'); await pause(400); const now = await owner()
        check('переставил кубики, и копия сменила хозяина', now.length === 1 && now[0] === (await first()) && now[0] !== was[0], [was, now]); await formula('копия у нового хозяина')
        await p.locator('.twin.on').hover(); await pause(450); check('копия говорит, сколько она привезёт и кто её сделает', /Копия привезёт \d.*Зеркальная мастерская копирует/.test(await text('.tips.on')), await text('.tips.on'))
        { const n = await p.evaluate(() => ({ row: [...document.querySelectorAll('.tips.on .part b')].map((e) => Number(e.textContent!.replace(/\D/g, ''))), tag: Number(document.querySelector('.twin.on .tag b')!.textContent!.replace(/\D/g, '')) })); check('у копии видно, с чем она появилась и что собрала', n.row.length > 1 && n.row.reduce((a, b) => a + b, 0) === n.tag, n) }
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
      await p.setViewportSize(home)
    },

    async charms() {
      const five = "['horseshoe', 'whistle', 'cherries', 'compass', 'needle'].map((id) => ({ id, charge: 0 }))", names = () => run<string[]>('r.amulets.map((a) => a.id + (a.level ?? ""))')
      const shelf = (more: string) => patch(`{ coins: 30, unlocked: r.unlocked.filter((n) => n !== 'forgedRack' && n !== 'bigShop'), rewards: [], shop: { ...r.shop, hung: undefined, refreshPrice: 1, items: [{ kind: 'amulet', def: 'dominoes', price: 6, sold: false }, { kind: 'amulet', def: 'handbell', price: 6, sold: false }, { kind: 'die', def: 'snowball', price: 4, sold: false }] }, ${more} }`)
      // Один амулет за посещение.
      await open('?state=shop'); await veteran(); await shelf(`amulets: ${five}.slice(0, 2)`); check('под амулетами видно, сколько прибавит ход, у кубика нет', (await many('.ware .pick-gain')) >= 1 && !(await p.locator('.ware').nth(2).locator('.pick-gain').count())); check('место есть: ленты «Обмен» нет', !(await p.locator('.ware .rib', { hasText: 'Обмен' }).count())); check('между амулетами стоит «или», у кубика нет', (await many('.ware-or')) === 1 && (await p.locator('.ware').nth(1).locator('.ware-or').count()) === 1)
      await p.locator('.ware').nth(0).click(); await pause(900); check('купленный амулет повис, второй погас', (await names()).join() === 'horseshoe,whistle,dominoes' && (await p.locator('.ware.closed').count()) === 1 && (await text('.ware.closed .over')) === 'Можно купить один амулет за раз' && (await seen('.ware.closed .ware-lock')) && !(await many('.ware-or')), await names())
      await p.locator('.ware').nth(1).hover(); await pause(250); check('погашенный под мышью не загорается', (await p.evaluate(() => getComputedStyle(document.querySelector('.ware.closed .ware-tag')!).filter)).includes('brightness(0.66)'))
      await p.locator('.ware').nth(1).click({ force: true }); await pause(250); check('второй не продаётся, и сказано почему', (await run('r.amulets.length')) === 3 && (await run('r.coins')) === 24 && (await text('.oops.on')).includes('один амулет'), await text('.oops.on'))
      await p.getByRole('button', { name: /Обновить/ }).click(); await pause(600); check('на новой полке амулетов нет: кубик и улучшение', (await run<string[]>('r.shop.items.map((x) => x.kind).sort()')).join() === 'decree,die'); check('место амулета осталось, на нём замок и причина', (await many('.ware.spent')) === 1 && (await seen('.ware.spent .ware-lock')) && (await text('.ware.spent')).includes('Можно купить один амулет за раз') && (await many('.ware')) === 3 && !(await many('button.ware.spent')), await text('.ware.spent'))
      // Обмен, когда места заняты.
      await open('?state=shop'); await shelf(`amulets: ${five}.map((a, i) => (i === 2 ? { ...a, level: 2 } : a))`); check('мест нет: на амулете лента «Обмен»', (await p.locator('.ware .rib', { hasText: 'Обмен' }).count()) === 2)
      await p.locator('.ware').nth(0).click(); await pause(700); check('окно спрашивает, какой снять, и подсказка его не закрывает', (await text('.chooser h2')) === 'Какой амулет снять?' && (await many('.pick-charm')) === 5 && !(await seen('.tips.on')))
      { const box = await p.evaluate(() => { const b = document.querySelector('.chooser')!.getBoundingClientRect(); return { fits: b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight, wide: [...document.querySelectorAll<HTMLElement>('.pick-charm .card-text, .pick-charm .card-row')].filter((e) => e.scrollWidth > e.clientWidth + 1).length } }); check('окно помещается, текст не вылезает', box.fits && !box.wide, box) }
      check('под амулетами стоит, что изменит обмен', (await many('.pick-charm .pick-gain')) >= 3)
      await p.locator('.chooser .patch').last().click(); await pause(300); check('передумал: всё на месте', (await names()).join() === 'horseshoe,whistle,cherries2,compass,needle' && (await run('r.coins')) === 30)
      await p.locator('.ware').nth(0).click(); await pause(600); await p.locator('.pick-charm').nth(1).click(); await pause(1100); check('новый занял место снятого', (await names()).join() === 'horseshoe,dominoes,cherries2,compass,needle' && (await run('r.coins')) === 24, await names())
      check('улучшенный на рейке отмечен', (await many('.charm-up')) === 1); await p.keyboard.press('KeyZ'); await pause(300); check('Z возвращает прежний', (await names()).join() === 'horseshoe,whistle,cherries2,compass,needle')
      // Награда улучшает свой.
      const gift = "{ kind: 'amulet', options: ['raven', 'skull', 'shovel'], why: 'trial' }"
      await open('?state=shop'); await shelf(`amulets: ${five}`); await patch(`{ trials: ['fog'], rewards: [${gift}] }`); await pause(500)
      check('места нет: вместо выбора улучшение своего', (await text('.reward h1')) === 'Улучши один амулет' && (await many('.reward .pick-charm')) === 5 && (await many('.gifts .gift')) === 0 && (await text('.reward .lead')).includes('Туман'), await text('.reward .lead'))
      check('видно, что станет лучше, и вся фраза на месте', (await many('.reward .pick-charm .sheet.grow')) === 5 && (await text('.reward .pick-charm .card-text')).startsWith('Увеличивает множитель') && (await many('.reward .pick-gain')) >= 3)
      await p.locator('.reward .pick-charm').nth(0).click(); await pause(800); check('амулет улучшен, награда закрылась', (await names())[0] === 'horseshoe2' && !(await run('r.rewards.length')) && (await many('.charm-up')) === 1, await names())
      await p.locator('.charm').nth(0).hover(); await pause(700); check('подсказка улучшенного называет его числа', (await text('.tips.on .tip-face')).includes('Улучшен'), await text('.tips.on .tip-face')); await p.mouse.move(5, 5)
      await patch(`{ rewards: [${gift}], amulets: r.amulets.map((a, i) => (i ? { ...a, level: 2 } : a)) }`); await pause(400); check('уже улучшенные не нажать', (await p.locator('.reward .pick-charm:disabled').count()) === 0 || (await p.locator('.reward .pick-charm:not(:disabled)').count()) <= 5)
      // Место есть: три новых амулета, и под каждым прибавка. Огарок меряют третьим ходом.
      await open('?state=shop'); await patch(`{ rewards: [{ kind: 'amulet', options: ['horseshoe', 'cherries', 'candleEnd'], why: 'trial' }], amulets: [{ id: 'whistle', charge: 0 }] }`); await pause(500)
      { const feet = await p.evaluate(() => [...document.querySelectorAll('.gifts .gift')].map((g) => g.querySelector('.gift-foot')?.textContent ?? '')), fits = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.gifts .sheet')].every((e) => e.scrollHeight <= e.clientHeight + 1 && e.getBoundingClientRect().bottom <= innerHeight)); check('под новыми амулетами видно, сколько они прибавят', /^\+\d/.test(feet[0]!) && /^\+[\d\s]+в третьем ходу$/.test(feet[2]!) && fits && (await text('.reward .lead')).includes('Зелёным написано'), [feet, fits]); const under = await p.evaluate(() => { const r = document.createRange(); r.selectNodeContents(document.querySelector('.reward .lead')!); const a = r.getBoundingClientRect(), b = document.querySelector('.charm')!.getBoundingClientRect(); return Math.round(b.left - a.right) }); check('строка над выбором не заходит под амулеты', under > 0, under) }
      // Развилка обещает то, что будет на самом деле.
      await open('?state=roads'); await patch(`{ unlocked: r.unlocked.filter((n) => n !== 'forgedRack'), amulets: ${five}, roads: ['quiet', 'fair', 'jewellers'] }`); await pause(400); check('мест нет: награда за сложную цель улучшает амулет', (await text('.sign-gift', 2)).includes('ты улучшишь один амулет'), await text('.sign-gift', 2))
      await patch('{ amulets: r.amulets.map((a) => ({ ...a, level: 2 })) }'); await pause(300); check('улучшены все: награда монетами', (await text('.sign-gift', 2)).includes('ты получишь 9 монет'), await text('.sign-gift', 2))
      await patch(`{ amulets: ${five}.slice(0, 3) }`); await pause(300); check('место есть: выбор из трёх, как раньше', (await text('.sign-gift', 2)).includes('ты выберешь амулет из трёх'), await text('.sign-gift', 2))
    },

    /** Клетки: Конюшня и Горка прибавляют их всем и сразу, а указатель «По кругу» говорит, скольких не хватает. */
    async cells() {
      const boot = async () => digits((await text('.res-boot')).split('/')[1]), begin = (more: string) => p.evaluate(`(() => { const g = window.game, r = g.run; g.hold({ kind: 'empty' }); g.start(window.scene, { ...r, ...(${more}) }) })()`)
      await open('?state=build'); await begin("{ offers: [{ kind: 'building', def: 'stable', level: 1 }, { kind: 'building', def: 'mill', level: 1 }, { kind: 'die', def: 'jade' }], picksLeft: 0, gathered: 0, launchesLeft: 3, launch: 1 }"); await pause(900)
      const had = await run<number>('g.rules().range'), spot = await run<{ x: number; y: number; at: number[] }>(`(() => { const all = []; for (let x = 0; x < 8; x++) for (let y = 0; y < 6; y++) { const c = g.preview({ type: 'take', offer: 0, at: [x, y] }); if (c.ok && JSON.stringify(c.board.streets) === JSON.stringify(r.board.streets)) all.push([x, y]) } const at = all.at(-1), q = window.scene.place({ cell: at }); return { at, x: q.x + q.w / 2, y: q.y + q.h / 2 } })()`)
      await p.keyboard.press('Digit1'); await pause(400); await p.mouse.move(spot.x - 5, spot.y); await p.mouse.move(spot.x, spot.y, { steps: 4 }); await pause(700)
      check('листок обещает клетки, а не «прибавки не будет»', (await text('.plan-gain')).startsWith('+3') && !(await text('.plan')).includes('Прибавки не будет'), await text('.plan'))
      await p.mouse.click(spot.x, spot.y); await pause(1400); check('Конюшня стоит, и клеток прибавилось сразу', (await run<number>('g.rules().range')) === had + 3 && (await boot()) === had + 3, [had, await boot()])
      await p.locator('.res-boot').hover(); await pause(500); check('в счёте клеток есть её строка', (await text('.cells-from')).includes('Конюшня+3'), await text('.cells-from')); await p.mouse.move(5, 5)
      // Круг: дорога назад лежит, а клеток на неё не хватает.
      const loop = "{ land: 'river', offers: null, picksLeft: 0, amulets: [], board: { streets: [{ id: 'main', cells: [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2], [6, 3], [6, 4], [7, 4]] }, { id: 's1', from: [6, 3], cells: [[5, 3], [5, 2]], into: [5, 1] }], pieces: [{ def: 'bridge', cell: [4, 1], fixed: true }, { def: 'signLoop', cell: [6, 3], street: 's1' }], buildings: BUILT }, extraRules: { range: RANGE - 0 } }"
      const lay = async (range: number, built: string) => { await begin(loop.replace('BUILT', built).replace('RANGE', String(range))); await pause(900) }
      await lay(0, '[]'); const short = digits(await text('.own.lack')); check('над указателем написано, скольких клеток не хватает', short > 0 && (await seen('.own.lack .house-badge')), await text('.own.lack')); await p.locator('.res-boot').hover(); await pause(400); check('и сапог говорит то же', (await text('.cells-from')).includes(`На круг не хватает ${short}`), await text('.cells-from')); await p.mouse.move(5, 5)
      await lay(short, '[]'); check('клеток ровно столько: табличка ушла', !(await many('.own.lack')))
      await lay(short - 3, "[{ id: 9, def: 'stable', cell: [0, 5], level: 1, counters: [] }]"); check('Конюшня в стороне добавила недостающие', !(await many('.own.lack')) && (await run<number>('g.rules().range')) > 0)
    },

    async build() {
      await open('?state=build'); await veteran()
      check('на стройке доски с формулой нет', !(await seen('.score'))); check('бросок ждёт карту: большой кнопки нет', !(await seen('.go')))
      const charms = await run<string[]>('r.amulets.map((a) => a.id)')
      await drag(await at('.charm', 0), await at('.charm', 2)); check('амулет переехал', (await run<string[]>('r.amulets.map((a) => a.id)')).join() === [charms[1], charms[2], charms[0], ...charms.slice(3)].join())
      { const purse = await run<number>('r.coins'); await p.locator('.charm').nth(0).click(); await pause(250); check('щелчок по амулету ничего не продаёт', !(await seen('.slip')) && (await run<number>('r.amulets.length')) === charms.length && (await run<number>('r.coins')) === purse) }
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
      await open('?state=start'); await veteran(); check('могил, которые никто не считает, не видно', !(await seen('.res-grave')))
      // Вывеска, на которую ссылаются подсказки, и слова о том, сколько карт можно взять. В начале забега их две.
      const says = () => text('.box-left'); check('на коробке вывеска «Карты», и сказано, что карт две', (await seen('.box-sign')) && (await text('.box-sign')) === 'Карты' && (await says()) === 'Можно взять 2 карты, по одной из трёх', await says())
      await p.evaluate(() => (window as unknown as { game: { send(c: object): boolean } }).game.send({ type: 'skipOffer' })); await pause(350); check('взял одну: можно взять ещё 1', (await says()) === 'Можно взять ещё 1', await says())
      await patch('{ round: 2, launch: 2, gathered: 0, picksLeft: 0, stats: { ...r.stats, launches: 4 } }'); check('обычный ход: выбери одну карту', (await says()) === 'Выбери одну карту', await says())
      await patch('{ gathered: r.tribute + 5, launchesLeft: 3, picksLeft: 2, coins: 9 }'); const row = await p.evaluate(() => [...document.querySelectorAll('.box-sign, .box-left, .box-tools .patch')].map((e) => e.getBoundingClientRect()).map((r) => [Math.round(r.left), Math.round(r.right)] as const)); check('самая длинная фраза не упирается ни в вывеску, ни в кнопки', (await says()) === 'За лишние ходы можно взять 3 карты, по одной из трёх' && row.length === 4 && row.every((r, i) => !i || r[0] >= row[i - 1]![1] - (i === 1 ? home.width / 120 : 0)) && row.at(-1)![1] <= home.width, [await says(), row])
      check('между надписью и кнопками мышь достаётся городу, а не коробке', await p.evaluate(() => { const a = document.querySelector('.box-left')!.getBoundingClientRect(), b = document.querySelector('.box-tools .patch')!.getBoundingClientRect(); return !document.elementFromPoint((a.right + b.left) / 2, b.top + b.height / 2)?.closest('.box') }))
      // Карта улучшения зовёт к зданию, обычная на клетку.
      const call = async (n: number) => { await p.keyboard.press(`Digit${n}`); await pause(250); const t = await text('.aim-note.on'); await p.keyboard.press('Escape'); await pause(150); return t }
      await patch("{ gathered: 0, board: { ...r.board, buildings: [{ id: 77, def: 'forge', cell: [1, 3], level: 1, counters: [] }] }, offers: [{ kind: 'building', def: 'forge', level: 1 }, { kind: 'building', def: 'bakery', level: 1 }, { kind: 'building', def: 'mill', level: 1 }] }")
      { const [up, plain] = [await call(1), await call(2)]; check('карта улучшения просит улучшить здание, обычная выбрать клетку', up.startsWith('Улучши здание.') && plain.startsWith('Выбери клетку.'), [up, plain]) }
    },

    /** Карту кубика везут мышью: на свободное место он ложится сразу, в полном лотке заменяет того, над кем отпустили. */
    async swap() {
      const RED = [255, 59, 34] as const, deck = "offers: [{ kind: 'building', def: 'bakery', level: 1 }, { kind: 'piece', def: 'ramp' }, { kind: 'die', def: 'jade' }], picksLeft: 1", few = 'dice: r.dice.slice(0, 5), sample: r.sample.filter((t) => r.dice.slice(0, 5).some((d) => d.id === t.die))'
      const kinds = () => run<string[]>('r.sample.map((t) => r.dice.find((d) => d.id === t.die).kind).concat(r.dice.filter((d) => !r.sample.some((t) => t.die === d.id)).map((d) => d.kind))'), strip = () => p.evaluate(() => { const b = document.querySelectorAll('.card')[2]!.querySelector('.berths')!, all = [...b.querySelectorAll('.berth')]; return { places: all.length, dice: all.filter((e) => e.querySelector('.pip') && !e.classList.contains('here')).length, here: all.findIndex((e) => e.classList.contains('here')), swap: b.querySelectorAll('.berth-swap').length, plus: b.querySelector('.berth-plus')?.textContent ?? '', says: b.getAttribute('aria-label') } }), order = () => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.seat')].map((e) => [e.getBoundingClientRect().x, Number(e.dataset.die)] as const).sort((a, b) => a[0] - b[0]).map((x) => x[1]))
      /** Взять кубик с карты и довести до этого места, не отпуская. */
      const carry = async (to: { x: number; y: number }) => { const c = await at('.card .fig-die'); await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(c.x - 30, c.y - 24, { steps: 3 }); await p.mouse.move(to.x, to.y, { steps: 5 }); await pause(420) }
      const under = async (to: { x: number; y: number }) => { const b = (await p.locator('.carried').boundingBox())!; return Math.abs(b.x + b.width / 2 - to.x) < 20 && b.y < to.y && b.y + b.height > to.y - b.height * 0.6 }

      await open('?state=build'); await patch(`{ ${deck}, ${few} }`); { const s = await strip(); check('место есть: на карте тот же лоток, новый кубик ложится в пустое место', s.places === 6 && s.dice === 5 && s.here === 5 && !s.swap && s.plus === '+1' && s.says === 'Он ляжет в лоток шестым.', s) }
      { const was = await kinds(), tray = await at('.tray-body'), row = await order(), x = (await seat(row[0]!).boundingBox())!.x; await carry(tray)
        check('кубик едет под мышью, а на карте его нет', (await under(tray)) && (await many('.card.held')) === 1); check('ряд раздвинулся, и место для него очерчено', (await many('.tray-goal.on')) === 1 && (await seat(row[0]!).boundingBox())!.x < x - 4 && !(await many('.tray-ask.on')))
        await p.mouse.up(); await pause(400); const now = await kinds(); check('отпустил над лотком: кубик лёг последним, рука пуста', now.join() === [...was, 'jade'].join() && !(await many('.carried')) && !(await many('.tray-goal.on')) && (await order()).length === 6, [was, now]); check('взял одну: можно взять ещё 1', (await text('.box-left')) === 'Можно взять ещё 1', await text('.box-left')) }

      await open('?state=build'); await patch(`{ ${deck} }`); { const s = await strip(); check('лоток полон: новый кубик стоит снаружи, между ними стрелки обмена', s.places === 6 && s.dice === 6 && s.here === -1 && s.swap === 1 && !s.plus && s.says === 'Лоток полон: он ляжет вместо одного из твоих.', s) }
      { const was = await kinds(), row = await order(), third = await mid(row[2]!); await carry(third); const red = await inked(RED), n = red[row[2]!]!
        check('краснеет только тот, кто уступит место, и лоток об этом спрашивает', n > 250 && row.every((id, i) => i === 2 || red[id]! < n * 0.1) && (await text('.tray-ask.on')) === 'Лоток полон. Какой кубик заменить?', red); check('новый кубик приподнят и не закрывает того, кого заменит', await p.evaluate((id) => document.querySelector('.carried')!.getBoundingClientRect().bottom < document.querySelector(`.seat[data-die="${id}"]`)!.getBoundingClientRect().bottom - 30, row[2]!))
        await p.mouse.up(); await pause(400); const now = await kinds(); check('отпустил над третьим: новый лёг на его место', now.join() === was.map((k, i) => (i === 2 ? 'jade' : k)).join() && !(await many('.carried')) && !(await many('.tray-ask.on')), [was, now]) }

      await open('?state=build'); await patch(`{ ${deck} }`)
      { const was = await kinds(), away = { x: home.width * 0.45, y: home.height * 0.3 }; await carry(away); await p.mouse.up(); await pause(450); check('отпустил в стороне: кубик вернулся на карту, ничего не изменилось', (await kinds()).join() === was.join() && !(await many('.carried')) && !(await many('.card.held')) && (await many('.card')) === 3 && !(await many('.tray-ask.on')))
        await carry(await at('.tray-body')); await p.keyboard.press('Escape'); await pause(300); check('Esc отпускает кубик, а не открывает меню', !(await many('.carried')) && !(await many('.menu')) && (await kinds()).join() === was.join()); await p.mouse.up(); await pause(300); check('после Esc отпущенная кнопка ничего не берёт', (await kinds()).join() === was.join() && !(await many('.tray-ask.on')))
        const gate = await at('.tray-gate'); await carry(gate); check('между кубиками никто не краснеет', Object.values(await inked(RED)).every((n) => n < 40)); await p.mouse.up(); await pause(450); check('отпустил мимо кубика: лоток спрашивает, кого заменить', (await many('.tray.asking')) === 1 && (await text('.tray-ask.on')) === 'Лоток полон. Какой кубик заменить?' && (await kinds()).join() === was.join())
        const row = await order(), spot = await mid(row[4]!); await p.mouse.move(spot.x, spot.y, { steps: 4 }); await pause(450); const red = await inked(RED); check('навёл на кубик: он краснеет', red[row[4]!]! > 250 && red[row[0]!]! < 40, red); await p.mouse.click(spot.x, spot.y); await pause(700); const now = await kinds(); check('щелчок по нему заменяет', now.join() === was.map((k, i) => (i === 4 ? 'jade' : k)).join() && !(await many('.tray.asking')), [was, now]) }

      // Карту здания потянули и передумали: следующий щелчок по другой карте настоящий.
      await open('?state=build'); await patch(`{ ${deck} }`); { const c = await at('.card .fig'); await p.mouse.move(c.x, c.y); await p.mouse.down(); await p.mouse.move(home.width * 0.4, home.height * 0.12, { steps: 4 }); await p.keyboard.press('Escape'); await p.mouse.up(); await pause(250); const had = await run<number>('r.pieceBox.length'); await p.locator('.card').nth(1).click(); await pause(400); check('после отменённого переноса карта берётся с первого щелчка', (await run<number>('r.pieceBox.length')) === had + 1) }
    },

    /** Новый дом и улучшение не спутать с обычной картой, и узнать об этом можно без слов. */
    async cards() {
      await open('?state=build'); await patch("{ offers: [{ kind: 'building', def: 'belfry', level: 1, fresh: true }, { kind: 'building', def: r.board.buildings.find((b) => b.def === 'mirrorshop' && b.level < 3).def, level: 1 }, { kind: 'building', def: 'bakery', level: 1 }] }")
      const card = (n: number) => p.locator('.card').nth(n), kinds = await p.evaluate(() => [...document.querySelectorAll('.card')].map((e) => [e.classList.contains('new'), e.classList.contains('grow'), !!e.querySelector('.card-lift'), !!e.querySelector('.stand')].map(Number).join('')))
      check('новая сияет, у улучшения вместо подставки стрелки, обычная стоит как прежде', kinds.join() === '1001,0110,0001', kinds)
      { const ground = await p.evaluate(() => [...document.querySelectorAll('.card .sheet')].map((e) => getComputedStyle(e).color)); check('улучшение лежит не на бумаге: буквы светлые', ground[1] !== ground[2] && ground[0] === ground[2], ground) }
      check('на улучшении лента, было и стало, и что станет лучше', (await text('.card.grow .ribs')) === 'Улучшение' && (await many('.card.grow .g-was')) === 1 && (await text('.card.grow .card-text')) === 'Сделает больше копий.', await text('.card.grow'))
      // Карта второго уровня поднимает здание сразу на два: об этом говорят лента и вторая стрелка. Зданию второго уровня до предела остаётся один.
      { const up = async (stands: number) => { await patch(`{ board: { ...r.board, buildings: [{ id: 71, def: 'forge', cell: [1, 3], level: ${stands}, counters: [] }] }, offers: [{ kind: 'building', def: 'forge', level: 2 }, { kind: 'building', def: 'forge', level: 1 }, { kind: 'building', def: 'bakery', level: 1 }] }`); return p.evaluate(() => [...document.querySelectorAll('.card')].map((e) => { const r = e.getBoundingClientRect(); return [[...e.querySelectorAll('.rib')].map((x) => x.textContent).join('|'), e.querySelectorAll('.card-lift path').length, [...e.querySelectorAll('.rib')].every((x) => x.getBoundingClientRect().right <= r.right)].join() })) }, low = await up(1), high = await up(2)
        check('на два уровня: лента «+2 уровня» и две стрелки, на один одна', low.join(' ') === 'Улучшение|+2 уровня,2,true Улучшение,1,true ,0,true' && high.join(' ') === 'Улучшение,1,true Улучшение,1,true ,0,true', [low, high]); await open('?state=build'); await patch("{ offers: [{ kind: 'building', def: 'belfry', level: 1, fresh: true }, { kind: 'building', def: r.board.buildings.find((b) => b.def === 'mirrorshop' && b.level < 3).def, level: 1 }, { kind: 'building', def: 'bakery', level: 1 }] }") }
      /** Открыта ли подсказка через столько миллисекунд после наведения. */
      const after = async (n: number, ms: number) => { await p.mouse.move(400, 300); await pause(500); const b = (await card(n).boundingBox())!; await p.mouse.move(b.x + b.width / 2, b.y + b.height * 0.7, { steps: 3 }); await pause(ms); return seen('.tips.on') }
      { const fresh = await after(0, 520), known = await after(2, 520); await pause(700); check('о новом доме сценка приходит быстро, о знакомом ждёт', fresh && !known && (await seen('.tips.on')), [fresh, known]) }
      await after(1, 1200); check('описание дома осталось в подсказке улучшения', /Копирует/.test(await text('.tips.on .tip-lead')) && (await many('.tips.on canvas')) === 1, await text('.tips.on'))
      { const list = await endless(); check('сияние стоит ровно, без бесконечных анимаций', !list.length, list) }
      // Дом, который поднимет карта, стоит прямо над ней: подсказка отступает в сторону. На маленьком экране места меньше всего.
      await p.setViewportSize({ width: 1366, height: 768 }); await pause(500); await patch("{ offers: [{ kind: 'building', def: 'bakery', level: 1 }, { kind: 'building', def: 'twinhouse', level: 1 }, { kind: 'building', def: 'mill', level: 1 }] }"); await after(1, 1300)
      { const hidden = await p.evaluate(() => { const tip = document.querySelector('.tips.on .tip-demo')!.getBoundingClientRect(), up = [...document.querySelectorAll('.house-sign[data-up] .house-body')].map((e) => e.getBoundingClientRect()); return { up: up.length, under: up.filter((b) => Math.min(tip.right, b.right) - Math.max(tip.left, b.left) > 6 && Math.min(tip.bottom, b.bottom) - Math.max(tip.top, b.top) > 6).length } }); check('подсказка улучшения не закрывает дома, которые оно поднимет', hidden.up === 2 && !hidden.under, hidden) }
      await p.setViewportSize(home)

      // Сценка сравнивает плохое с хорошим. Кто сейчас играет, видно трижды: рамка на его половине, вторая притушена, подпись на самом поле.
      { await patch("{ offers: [{ kind: 'building', def: 'bakery', level: 1 }, { kind: 'building', def: 'mill', level: 1 }, { kind: 'building', def: 'forge', level: 1 }] }"); await after(0, 1500); await p.locator('.tips.on .demo').waitFor()
        const film = () => p.evaluate(() => { const d = document.querySelector<HTMLElement>('.tips.on .demo')!, el = (q: string) => d.querySelector<HTMLElement>(q)!, shows = (q: string) => Number(getComputedStyle(el(q)).opacity) > 0.9, y = (q: string) => el(q).getBoundingClientRect().top; return { frame: Math.abs(y('.demo-frame') - y('.demo-try.bad')) < 3 ? 'bad' : Math.abs(y('.demo-frame') - y('.demo-try.good')) < 3 ? 'good' : 'летит', rows: el('.demo-try.good').getBoundingClientRect().top >= el('.demo-try.bad').getBoundingClientRect().bottom, bright: ['bad', 'good'].filter((k) => shows(`.demo-try.${k}`)).join(), said: ['bad', 'good'].filter((k) => shows(`.demo-now.${k}`)).join(), words: [el('.demo-now.bad').textContent, el('.demo-try.bad .demo-say').textContent, el('.demo-now.good').textContent, el('.demo-try.good .demo-say').textContent], tint: ['bad', 'good'].map((k) => getComputedStyle(el(`.demo-try.${k} .demo-worth`)).color.match(/\d+/g)!.map(Number)) } })
        const a = await film(); check('варианты стоят строками, играет плохой: он обведён, ярче, и на поле его подпись', a.rows && [a.frame, a.bright, a.said].join() === 'bad,bad,bad' && a.words.join() === 'Нечётные грани,Нечётные грани,Чётные грани,Чётные грани', a); check('число плохого красное, хорошего зелёное', a.tint[0]![0]! > a.tint[0]![1]! * 1.8 && a.tint[1]![1]! > a.tint[1]![0]! * 1.8, a.tint)
        await p.waitForFunction(() => document.querySelector<HTMLElement>('.tips.on .demo')?.dataset.turn === '1', undefined, { timeout: 9000 }); await pause(900); const b = await film(); check('сменился вариант: рамка перелетела на хороший', [b.frame, b.bright, b.said].join() === 'good,good,good', b)
        // Подпись любой сценки помещается в половину подсказки: она самое узкое место, где сценку показывают.
        const list = [...new Set([...BUILDINGS, ...DICE, ...PIECES, ...AMULETS].flatMap((x) => { const d = demoOf(x.id); return d ? [d.plain.say, d.smart.say] : [] }))]
        const wide = await p.evaluate((all) => { const box = document.querySelector<HTMLElement>('.tips.on .demo-try')!, say = box.querySelector<HTMLElement>('.demo-say')!, node = say.lastChild as Text, was = node.data, out = all.filter((w) => { node.data = w; return say.scrollWidth > say.clientWidth || say.getBoundingClientRect().width > box.clientWidth - 6 }); node.data = was; return out }, list); check(`подписи сценок помещаются, их ${list.length}`, list.length > 60 && !wide.length, wide) }

      // Карточки «Новое»: у здания рядом с именем его рисунок, а не значок, лента в одну строку.
      { const card = async (id: string) => { await open('?state=tray'); await announce(id); await pause(2300); return p.evaluate(() => { const q = (x: string) => document.querySelectorAll(`.news.on ${x}`).length, b = document.querySelector<HTMLElement>('.news.on .news-ribbon b')!; return { ribbon: b.textContent, lines: Math.round(b.getBoundingClientRect().height / parseFloat(getComputedStyle(b).fontSize)), figure: q('h2 .fig'), glyph: q('h2 .glyph'), title: document.querySelector<HTMLElement>('.news.on h2 span')!.getClientRects().length, demo: q('.demo'), cards: q('.fan-card'), up: q('.fan-card.up'), hand: q('.fan-hand'), dice: q('.copying-die'), twin: q('.twin-die'), shop: q('.copying-shop .fig') } }) }
        const cards = await card('cards'); check('карточка «Карты»: три карты, рука поднимает одну, сценки нет', cards.cards === 3 && cards.up === 1 && cards.hand === 1 && !cards.demo, cards)
        const copy = await card('copy'); check('Зеркальная мастерская: первый кубик, здание, тот же кубик и копия', copy.dice === 3 && copy.twin === 1 && copy.shop === 1 && !copy.demo && copy.figure === 1 && !copy.glyph, copy); check('лента «Новое здание» в одну строку', copy.ribbon === 'Новое здание' && copy.lines === 1, copy)
        const order = await card('order'); check('Дом близнецов: рисунок у имени и сценка', order.figure === 1 && !order.glyph && order.demo === 1, order) }

      // Любая карта помещается в коробку целиком: фраза Горна уходила за нижний край экрана.
      await open('?state=build'); await p.addStyleTag({ content: '*{animation:none!important;transition:none!important}' })
      { const all = [...BUILDINGS.map((b) => ({ kind: 'building', def: b.id, level: 1 })), ...DICE.map((d) => ({ kind: 'die', def: d.id })), ...PIECES.map((d) => ({ kind: 'piece', def: d.id }))], tight: unknown[] = []
        for (let i = 0; i < all.length; i += 3) {
          const three = all.slice(i, i + 3); await p.evaluate((offers) => { const g = (window as unknown as { game: { run: Record<string, unknown>; emit(e: string, v: unknown): void } }).game; g.run = { ...g.run, offers, picksLeft: 0, gathered: 0, launch: 1, launchesLeft: 3, board: { ...(g.run.board as object), buildings: [] } }; g.emit('state', { run: g.run, events: [] }) }, three); await pause(40)
          const room = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.box .card')].map((c) => Math.round(Math.min(innerHeight, c.querySelector('.sheet')!.getBoundingClientRect().bottom) - c.querySelector('.card-text')!.getBoundingClientRect().bottom)))
          room.forEach((n, k) => { if (n < 4) tight.push([three[k]!.def, n]) })
        }
        check(`все карты помещаются в коробку, их ${all.length}`, all.length > 90 && !tight.length, tight) }
      // Карта сейчас ничего не даст нигде: об этом сказано, а не просто нет чисел. Звёзд, снежного кубика и амулетов нет: им прибавил бы и сам объезд. Конюшня очков не даёт, но она не бесполезна.
      await open('?state=build'); await patch("{ offers: [{ kind: 'building', def: 'coalyard', level: 1 }, { kind: 'building', def: 'stable', level: 1 }, { kind: 'building', def: 'forge', level: 1 }], picksLeft: 0, gathered: 0, launch: 1, launchesLeft: 3, board: { ...r.board, buildings: [], pieces: r.board.pieces.filter((x) => x.def !== 'star') }, amulets: [], dice: r.dice.map((d) => ({ ...d, kind: 'bone' })) }")
      for (const [k, says] of [[1, 'Сейчас она ничего не прибавит.'], [2, 'Выбери клетку.'], [3, 'Выбери клетку.']] as const) { await p.keyboard.press(`Digit${k}`); await pause(1500); check(`карта ${k}: подсказка сверху`, (await text('.aim-note')).startsWith(says), await text('.aim-note')); await p.keyboard.press('Escape'); await pause(250) }
    },

    /** Прибавки считаются долго: числа встают на клетки по одному, а не молчат до конца. И щелчок, начатый до карт, их не хватает. */
    async count() {
      await open('?state=build'); await patch("{ offers: [{ kind: 'building', def: 'forge', level: 1 }, { kind: 'building', def: 'bakery', level: 1 }, { kind: 'building', def: 'mill', level: 1 }], picksLeft: 0, gathered: 0, launch: 1, launchesLeft: 3, board: { ...r.board, buildings: [] } }")
      await p.evaluate(() => { const g = (window as unknown as { game: { preview(...a: unknown[]): unknown } }).game, old = g.preview.bind(g); g.preview = (...a: unknown[]) => { const t = performance.now(); while (performance.now() - t < 24); return old(...a) } })
      const field = () => p.evaluate(() => { const b = (window as unknown as { scene: { parts: { build: { numbers: { best: boolean; label: { text: string } }[]; heat: { ready: object | null } } } } }).scene.parts.build; return { n: b.numbers.length, best: b.numbers.filter((x) => x.best).length, ready: !!b.heat.ready } }), done = () => p.waitForFunction('!!window.scene.parts.build.heat.ready', undefined, { timeout: 9000 })
      await p.keyboard.press('Digit1'); await p.waitForFunction('window.scene.parts.build.numbers.length > 0', undefined, { timeout: 5000 }); const first = await field(); check('счёт ещё идёт, а числа уже встают', !first.ready && first.n > 0 && !first.best, first)
      await p.keyboard.press('Digit2'); await pause(140); const other = await field(); check('взял другую карту: прежние числа ушли', !other.ready && !other.n, other)
      await done(); await pause(60); const all = await field(); check('всё посчитано: лучшие выделены', all.best > 0 && all.n > first.n, all)
      await p.keyboard.press('Escape'); await pause(150); check('рука пуста: чисел нет', (await field()).n === 0)
      // Коробка въезжает туда, где стояла кнопка «Дальше».
      await p.evaluate("(() => { const g = window.game; window.kept = g.run; g.run = { ...g.run, offers: null }; g.emit('state', { run: g.run, events: [] }) })()"); await pause(600)
      const quick = await p.evaluate(() => { const w = window as unknown as { game: { run: object; hand: { kind: string }; emit(e: string, v: unknown): void }; kept: object }; w.game.run = w.kept; w.game.emit('state', { run: w.game.run, events: [] }); document.querySelector<HTMLElement>('.box .card')!.click(); return w.game.hand.kind })
      await pause(700); await p.locator('.box .card').first().click(); await pause(120); check('поспешный щелчок карту не берёт, а обычный берёт', quick === 'empty' && (await run<string>('g.hand.kind')) === 'offer', quick)
    },

    /** Карточка «Новое» лежит на боку и вместе с лентой не больше 800×540, что бы она ни показывала. Имя крупное, ничего не срезано. */
    async news() {
      const plain = (t: string | readonly string[]) => String(t).replace(/\{[abc](?::[^|}]*\|[^|}]*\|([^}]*))?\}/g, '10 $1').replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, a: string, b: string) => b || a), by = (id: string) => CARDS.find((n) => n.id === id)!, as = (id: string, x: { id: string; name: string; text: string | readonly string[] }, more = {}) => ({ ...by(id), title: x.name, demo: x.id, text: plain(x.text), ...more })
      const list = [...CARDS.filter((n) => !['die', 'piece', 'trial', 'gifts', 'guild', 'land'].includes(n.id)), ...DICE.map((d) => as('die', d)), ...PIECES.map((d) => as('piece', d)), ...TRIALS.map((d) => as('trial', d, { ribbon: 'Испытание', demo: undefined })), { ...by('gifts'), guilds: ['smith', 'cheat'] }, { ...by('gifts'), guilds: ['road', 'glass'] }, ...GUILDS.map((g) => ({ ...by('guild'), title: g.name, text: g.motto, guilds: [g.id] }))]
      await open('?state=tray'); const large: unknown[] = [], cut: unknown[] = [], tangled: unknown[] = []; let most = { w: 0, h: 0 }, name = 99
      for (const n of list) {
        await p.evaluate((x) => { void (window as unknown as { ui: { announce(n: unknown): Promise<void> } }).ui.announce(x) }, n); await p.locator('.news.on .news-card').waitFor(); await pause(40); const s = await share('.news.on .news-card'); most = { w: Math.max(most.w, s.w), h: Math.max(most.h, s.h) }
        if (s.w > 800 || s.h > 540) large.push([n.title, s])
        const q = await p.evaluate(() => { const card = document.querySelector('.news.on .news-card')!, box = (sel: string) => card.querySelector(sel)!.getBoundingClientRect(), out = card.getBoundingClientRect(), show = card.firstElementChild!.getBoundingClientRect(), side = [...card.querySelectorAll('.news-side>:not(.news-ribbon)')].map((e) => e.getBoundingClientRect())
          const r = { cut: [...card.querySelectorAll<HTMLElement>('.demo-say, .demo-worth, .news-side .plate, .news-side p, h2 span, .banner-name, .gift-say, .copying-die small, .crew-card, .crew-card b, .crew-card .formula')].filter((e) => e.scrollWidth > e.clientWidth + 1 || e.getBoundingClientRect().right > out.right - 12 || e.getBoundingClientRect().left < out.left + 12).map((e) => e.textContent), apart: side.every((r, i) => r.left > show.right && (!i || r.top >= side[i - 1]!.bottom - 1)) && box('.news-ribbon').bottom <= side[0]!.top + 14 && show.bottom < out.bottom && show.top > out.top, under: (() => { const fig = card.querySelector('h2.pictured>.fig'), inside = (r: DOMRect) => r.top >= show.bottom - 24 && r.bottom <= out.bottom + 1; if (!fig) return side.every((r, i) => inside(r) && (!i || r.left >= side[i - 1]!.right - 1)); const [pic, title, say, go] = [fig.getBoundingClientRect(), ...['h2 span', '.news-side p', '.news-side .plate'].map(box)] as [DOMRect, DOMRect, DOMRect, DOMRect]; return inside(title) && inside(say) && inside(go) && pic.right <= title.left + 1 && title.bottom <= say.top + 4 && say.right <= go.left + 1 && title.right <= go.left + 1 })(), name: parseFloat(getComputedStyle(card.querySelector('h2 span')!).fontSize) / parseFloat(getComputedStyle(card.querySelector('.news-side p')!).fontSize) }
          for (const e of document.querySelectorAll<HTMLElement>('.news.on')) { e.classList.remove('on', 'news'); e.style.display = 'none' }
          return r })
        if (q.cut.length) cut.push([n.title, q.cut])
        // Где сценка без сравнения, карточка широкая: картинка сверху, под ней рисунок, имя с фразой и кнопка. Новую землю смотрит своя часть.
        if (n.id !== 'land' && !(n.film ? q.under : q.apart)) tangled.push(n.title); name = Math.min(name, q.name)
      }
      check(`карточка не шире 800 и не выше 540, их ${list.length}`, list.length > 45 && !large.length, [large, most]); check('слова на карточках не срезаны', !cut.length, cut); check('картинка слева или сверху, а лента, рисунок, фраза и кнопка на своих местах', !tangled.length, tangled); check('имя в полтора раза крупнее фразы', name > 1.35, name)
      // Карточка звёзд: сценка с двумя противоположными условиями, рядом с именем та же плита, что лежит на поле.
      await announce('star'); await pause(500); check('звёзды: живая сценка и сама звезда у имени', (await many('.news.on .demo')) === 1 && (await many('.news.on h2 .fig-star>svg')) === 1 && (await text('.news.on .demo-try.bad .demo-say')) === 'Мимо звезды' && (await text('.news.on .demo-try.good .demo-say')) === 'Через звезду', await text('.news.on .demo'))
      { const [bad, good] = [demoOf('star')!.plain, demoOf('star')!.smart], through = (t: typeof bad) => (t.street ?? []).some((c) => t.stars!.some((s) => s[0] === c[0] && s[1] === c[1])); check('звезда в обеих попытках на одном месте, дорога приходит к ней во второй', JSON.stringify(bad.stars) === JSON.stringify(good.stars) && !through(bad) && through(good)) }
    },

    /** Подсказка при наведении не шире 430 точек, чья бы она ни была: у карт, амулета, здания, бирки, вещи в лавке и дома старого города. */
    async tips() {
      const wide: unknown[] = []; let count = 0
      const look = async (what: string, n = 1) => { await p.waitForFunction(() => !!document.querySelector('.tips.on'), undefined, { timeout: 4000 }).catch(() => {}); await pause(120); const s = await share('.tips.on'), torn = await p.evaluate(() => { const l = [...document.querySelectorAll('.tips.on>*')].map((e) => e.getBoundingClientRect()).sort((a, b) => a.top - b.top); return l.some((r, i) => Math.abs(r.width - l[0]!.width) > 1 || (i > 0 && (r.top < l[i - 1]!.bottom || r.top - l[i - 1]!.bottom > 12))) || l.some((r) => r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth) }), sheets = await many('.tips.on>*'); count++; if (!s.w || s.w > 430 || torn || sheets < n) wide.push([what, s, torn, sheets]) }, rest = async () => { await p.mouse.move(home.width * 0.36, home.height * 0.06); await pause(220) }
      await open('?state=build'); await patch("{ offers: [{ kind: 'building', def: r.board.buildings.find((b) => b.def === 'mirrorshop' && b.level < 3).def, level: 1 }, { kind: 'building', def: 'belfry', level: 1, fresh: true }, { kind: 'die', def: 'mirror' }] }")
      for (const [i, sheets] of [[0, 2], [1, 1], [2, 2]] as const) { await rest(); const b = (await p.locator('.card').nth(i).boundingBox())!; await p.mouse.move(b.x + b.width / 2, b.y + b.height * 0.7, { steps: 3 }); await pause(900); await look(`карта ${i}`, sheets) }
      await rest(); await p.locator('.charm').first().hover(); await look('амулет')
      { await rest(); const h = await run<{ x: number; y: number }>('(() => { const b = r.board.buildings.find((x) => x.def === "mirrorshop"), q = window.scene.place({ building: b.id }); return { x: q.x + (q.w ?? 0) / 2, y: q.y + (q.h ?? 0) * 0.6 } })()'); await p.mouse.move(h.x - 6, h.y); await p.mouse.move(h.x, h.y, { steps: 3 }); await pause(1300); await look('здание', 3) }
      await open('?fixture=launch-rich'); for (const n of [0, 1, 5]) { await rest(); await p.locator('.seat .tag').nth(n).hover(); await look(`бирка ${n}`) }
      await open('?state=shop'); for (const n of [0, 1, 2]) { await rest(); await p.locator('.ware').nth(n).hover(); await pause(350); await look(`вещь ${n}`) }
      await open(''); await profile({ candles: 9, wins: { suburb: 0, river: 1, hill: 1 }, lit: OLD_CITY.slice(0, 20).map((n) => n.id) }); await pause(200); await p.getByRole('button', { name: 'Старый город' }).click(); await pause(600)
      for (let n = 0, all = await many('.home.open, .home.lit'); n < all; n++) { await rest(); await p.locator('.home.open, .home.lit').nth(n).hover(); await look(`дом старого города ${n}`) }
      check(`подсказки не шире 430, листки одной ширины и без дыр, их ${count}`, count > 30 && !wide.length, wide)
    },

    /** Цель говорит, чем грозит провал, а на последнем ходу видно, хватает ли. */
    async goal() {
      const short = async () => ((await p.evaluate(() => document.querySelector('.path')!.classList.contains('short'))) ? text('.path-short') : ''), gold = () => p.evaluate(() => document.querySelector('.path')!.classList.contains('enough'))
      const says = async () => { await p.mouse.move(150, 520); await pause(250); await p.locator('.path-goal').hover(); await pause(400); return (await p.evaluate(() => (document.querySelector('.tips.on') as HTMLElement | null)?.innerText ?? '')).replace(/\s+/g, ' ') }
      await open('?state=build'); await patch('{ gathered: 0, launch: 1, launchesLeft: 3, tribute: 800 }'); check('цель говорит, что сделать и чем грозит провал', (await says()).includes('Собери 800 за 3 хода. Не соберёшь: раунд проигран.'), await says()); check('до последнего хода нехватку не пишем', !(await short()))
      await patch('{ gathered: 480, launch: 3, launchesLeft: 1 }'); check('последний ход: видно, сколько он должен принести', (await short()) === 'ещё 320' && (await says()).includes('Собери ещё 320 за этот ход.'), [await short(), await says()])
      await open('?state=tray'); const total = await run<number>('g.forecast().total')
      await patch(`{ launch: 3, launchesLeft: 1, gathered: 100, tribute: ${total + 140} }`); check('прогноза мало: красным стоит, сколько ещё не хватает, и подсказка называет то же число', (await short()) === 'ещё 40' && !(await gold()) && (await says()).includes('Этому броску не хватает 40.'), [await short(), await says()])
      { const box = await p.evaluate(() => { const a = document.querySelector('.path-short')!.getBoundingClientRect(), b = document.querySelector('.path-sum')!.getBoundingClientRect(), c = document.querySelector('.path')!.getBoundingClientRect(); return { under: a.top >= b.top + b.height * 0.6, near: Math.abs(a.right - b.right) < 24, inside: a.bottom <= c.bottom && a.right <= c.right } }); check('табличка стоит под целью и не вылезает с полосы', box.under && box.near && box.inside, box) }
      await patch(`{ tribute: ${total + 100} }`); check('хватает: цель золотая, таблички нет', !(await short()) && (await gold()) && (await says()).includes('Этого броска хватит.'))
      await patch(`{ tribute: ${total + 140}, launchesLeft: 2, launch: 2 }`); check('ход не последний: таблички нет', !(await short())); await patch("{ launch: 3, launchesLeft: 1, trials: ['fog'] }"); check('в тумане молчит', !(await short()))
      await patch('{ trials: [] }'); await p.keyboard.press('Space'); await pause(500); check('кубики едут: таблички нет', !(await short())); await p.keyboard.press('Space'); await free(); await pause(1100); check('проиграл: на поле написано, сколько не хватило', (await short()) === 'не хватило 40', await short())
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
      await patch('{ gathered: r.tribute + 5, launch: 1, launchesLeft: 2, picksLeft: 1, stats: { ...r.stats, launches: r.stats.launches + 1 } }')
      check('лишний ход обещает монеты и карту', (await many('.path-turn.spare .coins')) === 2 && (await many('.path-turn.spare .path-card:not(.taken)')) === 2); check('на полосе написано, что раунд пройден', (await text('.path-name')) === `Раунд ${await run<number>('r.round')} пройден`, await text('.path-name')); { await patch("{ trials: ['fog'] }"); check('цель собрана: туман больше ничего не прячет', !(await run<number>('g.rules().hideForecast')) && !(await seen('.trial'))); await patch('{ trials: [] }') } check('у карт написано, за что они', (await text('.box-left')) === 'За лишние ходы можно взять 2 карты, по одной из трёх' && !(await seen('.go')), await text('.box-left'))
      await p.evaluate(() => document.querySelector('.path')!.classList.add('feast'))
      await p.locator('.box-tools .patch').last().click(); await pause(400); check('взял карту, и праздник не начинается заново', !(await many('.path.feast'))); check('одна карта взята: одна побледнела', (await many('.path-card.taken')) === 1 && (await text('.box-left')) === 'Можно взять ещё 1', [await many('.path-card.taken'), await text('.box-left')])
      await p.locator('.box-tools .patch').last().click(); await pause(120); check('карты разобраны: дальше лавка', (await text('.go')).startsWith('В лавку') && (await many('.path-card.taken')) === 2); await p.locator('.shop.on, .reward.on').first().waitFor({ timeout: 4000 }); check('от последней карты отказался, и лавка открылась сама', (await run('r.phase')) === 'shop')
      { const look = () => p.evaluate(() => { const e = document.querySelector<HTMLElement>('.go')!, s = getComputedStyle(e); return { says: e.textContent, sign: !!e.querySelector('.sp'), face: s.borderImageSource, awning: getComputedStyle(e, '::before').content !== 'none' } }); await town('?state=build'); await patch('{ offers: null, picksLeft: 0 }'); const door = await look(); await patch('{ gathered: 0 }'); const dice = await look(); check('«В лавку» не похожа на «Бросить»: другой материал, навес и палатка', door.says === 'В лавку' && door.sign && door.awning && dice.says === 'Бросить' && !dice.sign && !dice.awning && door.face !== dice.face, [door, dice]) }
      { await town('?state=build'); await patch('{ gathered: 0, coins: 9 }'); const hit = await p.evaluate(() => { const box = (e: Element) => e.getBoundingClientRect(), knobs = [...document.querySelectorAll('.tools .knob')].map(box); return [...document.querySelectorAll('.box-tools .patch')].map(box).filter((a) => knobs.some((b) => Math.min(a.right, b.right) > Math.max(a.left, b.left) && Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top))).length }); check('кнопки у карт не лежат на круглых кнопках справа', (await many('.box-tools .patch')) === 2 && !hit, hit) }
      await town('?state=build'); await patch('{ offers: null, picksLeft: 0 }'); check('лишние ходы обещают монеты', (await many('.path-turn.spare .coins')) === (await run<number>('r.launchesLeft')))
      const before = { coins: digits(await text('.res-coin b')), t: Date.now() }; await p.keyboard.press('Space'); await pause(200)
      check('пока награды летят, лавка ждёт', (await many('.loot')) > 0 && !(await many('.shop.on'))); await p.waitForFunction(() => !!document.querySelector('.shop.on, .reward.on'), undefined, { timeout: 4000 }); const took = Date.now() - before.t
      check('награды долетели за полторы секунды', took < 1750, took); await pause(500); check('в запасе все монеты раунда', digits(await text('.res-coin b')) === (await run<number>('r.coins')) && (await run<number>('r.coins')) > before.coins)
      { const left = await run<number>('r.launchesLeft'), chips = await p.evaluate(() => [...document.querySelectorAll('.income[aria-label="Монеты за раунд"] .income-chip b')].map((e) => Number(e.textContent!.replace('+', '')))); check('рядом с сапогом видно, что клетка пришла за раунд', (await text('.income[aria-label="Клетки за раунд"]')) === '+1', await text('.income[aria-label="Клетки за раунд"]')); check('рядом с монетами видно, откуда они', chips.length >= 1 + left && chips.reduce((a, b) => a + b, 0) === (await run<number>('r.coins')) - before.coins, [chips, before.coins, await run<number>('r.coins')]) }
      await town('?state=build'); await patch('{ offers: null, picksLeft: 0 }'); await p.keyboard.press('Space'); await pause(150); await p.keyboard.press('Space'); await pause(250); check('пробел обрывает полёт наград', (await seen('.shop.on')) && digits(await text('.res-coin b')) > 0 && !(await many('.loot')))
      await p.keyboard.press('Space'); await pause(900); if ((await run('r.phase')) === 'roads') { await p.keyboard.press('Digit1'); await pause(500) }
      check('новый раунд начинается с карты: кнопки «Бросить» ещё нет, надпись говорит про одну', (await run('r.phase')) === 'build' && (await run<boolean>('!!r.offers')) && !(await seen('.go')) && (await text('.box-left')) === 'Выбери одну карту' && !(await many('.income-chip')), await text('.box-left'))
      await patch("{ phase: 'won', offers: null, picksLeft: 0, gathered: r.tribute + 5, launch: 1, launchesLeft: 2 }"); check('последняя цель собрана: лишние ходы ничего не обещают', !(await many('.path-turn.spare .coins')) && !(await many('.path-card')))
    },

    /** Раунд пройден: лента под полосой, золотой флаг, монеты лишних ходов вылетают из своих мест. Держится до полутора секунд. */
    async feast() {
      /** Запустить кубики, доиграть ход сразу и дождаться праздника. С этого мига страница сама записывает, когда лента ушла и откуда вылетали монеты. */
      const win = async () => {
        await p.evaluate(`(() => { const w = window; w.fest = null; const off = w.game.on('state', ({ events }) => { if (!events.some((e) => e.e === 'roundWon')) return; off(); const t = performance.now(), loot = [], places = [], known = new Set(); w.fest = { t, gone: 0, loot, places }
          const look = () => { const on = document.querySelector('.path').classList.contains('cheer'); if (on) w.fest.shown ??= performance.now() - t; for (const e of document.querySelectorAll('.loot')) if (!known.has(e)) { known.add(e); loot.push(Math.round(parseFloat(e.style.left))); const s = [...document.querySelectorAll('.path-turn.spare')].map((x) => { const r = x.getBoundingClientRect(); return Math.round(r.x + r.width / 2) }); places.push(s) } if (!on && w.fest.shown !== undefined && !w.fest.gone) w.fest.gone = performance.now() - t; if (performance.now() - t < 2600) requestAnimationFrame(look) }; requestAnimationFrame(look) }) })()`)
        await p.keyboard.press('Space'); await p.waitForFunction('window.game.busy', undefined, { timeout: 4000 }); await pause(250); await p.keyboard.press('Space'); await p.waitForFunction('window.fest', undefined, { timeout: 9000 })
      }
      const since = () => p.evaluate<number>('performance.now() - window.fest.t'), until = async (ms: number) => { const left = ms - (await since()); if (left > 0) await pause(left) }, cheer = () => p.evaluate(() => document.querySelector('.path')!.classList.contains('cheer'))
      const ribbon = () => p.evaluate(() => { const a = document.querySelector('.path-win')!.getBoundingClientRect(), b = document.querySelector('.path')!.getBoundingClientRect(), flag = (q: string) => getComputedStyle(document.querySelector(`.path-goal>${q}`)!).opacity, cell = (window as unknown as { scene: { place(x: object): { y: number; h: number } | null } }).scene.place({ cell: [3, 0] }); return { text: document.querySelector('.path-win b')!.textContent, inside: a.left >= b.left - 1 && a.right <= b.right + 1, tall: a.height, below: a.top > b.top + b.height / 2, free: !cell || a.bottom < cell.y + cell.h * 0.6, go: !!document.querySelector('.go:not(.hide)'), box: !!document.querySelector('.box.in'), gold: flag('.gold'), red: flag('.red') } })
      const tray = async () => { await open('?state=tray'); await patch('{ tribute: 300, coins: 5 }') }, coins = async () => digits(await text('.res-coin b')), fest = () => p.evaluate<{ shown: number; gone: number; loot: number[]; places: number[][] }>('window.fest')

      await tray(); await win(); await until(1050); const round = await ribbon()
      check('раунд пройден: лента говорит об этом, не шире полосы и не закрывает клеток', round.text === 'Раунд пройден!' && round.inside && round.below && round.free, round)
      check('флаг стал золотым', round.gold === '1' && round.red === '0', round); check('пока идёт праздник, нет ни большой кнопки, ни карт', !round.go && !round.box, round)
      await until(2300); { const f = await fest(); check('лента держится не дольше полутора секунд', f.gone > 1200 && f.gone < 1700, f); check('монеты вылетают из мест лишних ходов', f.loot.length === 2 && f.loot.every((x, i) => Math.abs(x - f.places[i]![i]!) < 12), f) }
      check('после праздника монеты в кошельке, на своих местах побледнели, вышли карты', (await coins()) === (await run<number>('r.coins')) && (await run<number>('r.coins')) > 8 && (await many('.path-turn.spare.paid')) === 2 && (await many('.box.in')) === 1 && !(await many('.loot')), [await coins(), await run<number>('r.coins')])
      // Второй раз за те же ходы лавка не платит, а бирки помнят обе выплаты.
      { const had = await run<number>('r.coins'); await patch('{ offers: null, picksLeft: 0 }'); await p.keyboard.press('Space'); await p.waitForFunction(() => !!document.querySelector('.shop.on, .reward.on'), undefined, { timeout: 5000 }); await pause(500); const chips = await p.evaluate(() => [...document.querySelectorAll('.income[aria-label="Монеты за раунд"] .income-chip b')].map((e) => Number(e.textContent!.replace('+', '')))); check('в лавке у монет бирки за раунд и за каждый лишний ход', chips.slice(0, 3).join() === `${await run<number>('g.rules().roundCoins')},2,2` && (await run<number>('r.coins')) - had === chips.reduce((a, b) => a + b, 0) - 4, [chips, had, await run<number>('r.coins')]) }

      // Торопливый пробел ленту не съедает, следующий пропускает. Щелчок по столу тоже.
      await tray(); await win(); await p.keyboard.press('Space'); await pause(60); check('пробел, которым торопили кубики, ленту не гасит', (await since()) > 340 || (await cheer())); await until(520); await p.keyboard.press('Space'); await pause(260)
      check('пробел пропускает праздник: монеты на месте, карты вышли', !(await cheer()) && (await coins()) === (await run<number>('r.coins')) && (await many('.box.in')) === 1 && !(await many('.loot')) && (await run('r.phase')) === 'build', [await coins(), await run<number>('r.coins')])
      await tray(); await win(); await until(520); await p.mouse.click(innerWidthOf(p) * 0.3, 60); await pause(260); check('щелчок пропускает праздник', !(await cheer()) && (await coins()) === (await run<number>('r.coins')) && (await many('.box.in')) === 1)
      await tray(); await win(); await until(500); await run("g.send({ type: 'skipOffer' })"); await pause(300); check('игрок уже делает своё: лента не остаётся висеть', !(await cheer()) && !(await many('.loot')))

      // В этом ходу ещё и Джекпот: сначала его праздник, потом лента, потом экран победы.
      await open('?fixture=launch-crowd'); await win(); const joy = await many('.jackpot'); await p.waitForFunction(() => document.querySelector('.path')!.classList.contains('cheer'), undefined, { timeout: 7000 }); check('Джекпот празднуют раньше ленты', joy === 1 && !(await many('.jackpot:not(.is-off)')), joy); await pause(700); const last = await ribbon(); check('последний раунд: «Город построен!», лента крупнее и тоже не шире полосы', last.text === 'Город построен!' && last.tall > round.tall * 1.12 && last.inside, [last, round.tall])
      check('за последний раунд монет не сулят', !(await fest()).loot.length); check('пока висит лента, экрана победы ещё нет', (await cheer()) && !(await many('.end.on'))); await p.locator('.end.on.won').waitFor({ timeout: 4000 }); check('потом он приходит сам', !(await cheer()))

      const learn = async (id: string, more = '') => { await open(''); await p.evaluate(([lesson, hints]) => { const g = (window as unknown as { game: { profile: object; setProfile(x: object): void; startLesson(x: string): void } }).game; g.setProfile({ ...g.profile, hints }); g.startLesson(lesson as string) }, [id, NEWS] as const); await pause(700); await patch(`{ offers: null, picksLeft: 0, tribute: 15${more} }`); await p.keyboard.press('Space'); await free(); await pause(300) }
      await learn('cards'); await win(); await until(900); { const r = await ribbon(); check('урок «Карты»: между раундами та же лента', r.text === 'Раунд пройден!' && r.inside && (await cheer()), r) } await until(2100); check('дальше сам начинается второй раунд, и лента говорит, что город другой', (await run('r.round')) === 2 && (await ribbon()).text === 'Новый город', await ribbon()); await pause(2400); check('лента уходит сама', !(await cheer()))
      await learn('shop'); await win(); await until(1420); { const f = await fest(); check('урок «Лавка»: лента и монеты за лишние ходы', f.shown < 400 && f.loot.length >= 2 && f.loot.slice(0, 2).every((x, i) => Math.abs(x - f.places[i]![i]!) < 12), [f, await coins()]) } await p.locator('.shop.on').waitFor({ timeout: 4000 }); check('дальше сама открывается лавка', (await run('r.phase')) === 'shop')
      await learn('throw', ', round: 2'); await win(); await pause(700); check('последний раунд урока без ленты: за ним «Готово!»', !(await cheer())); await p.locator('.lesson-end.on.won').waitFor({ timeout: 4000 })

      // Раунд выигран до обновления игры: за лишние ходы платит лавка, и монеты летят оттуда же.
      await open('?state=build'); await patch('{ offers: null, picksLeft: 0 }'); await p.evaluate(() => { const w = window as unknown as { old: number[][] }; w.old = []; const known = new Set(), look = () => { for (const e of document.querySelectorAll<HTMLElement>('.loot')) if (!known.has(e)) { known.add(e); const s = document.querySelector('.path')!.getBoundingClientRect(); w.old.push([parseFloat(e.style.left), s.left, s.right]) } requestAnimationFrame(look) }; look() })
      await p.keyboard.press('Space'); await p.waitForFunction(() => !!document.querySelector('.shop.on, .reward.on'), undefined, { timeout: 5000 }); { const old = await p.evaluate<number[][]>('window.old'); check('старое сохранение: награды вылетают с полосы пути, а не из угла', old.length >= 4 && old.slice(0, 3).every(([x, a, b]) => x! > a! && x! < b!), old) }
    },

    /** Новый игрок: одна кнопка, урок, праздник, следующий урок, неудача, пропуск. */
    async lesson() {
      // Прошлая часть могла оставить начатую игру: здесь садится тот, кто не играл ни разу.
      await open(''); await p.evaluate("localStorage.clear()"); await fast(); await p.reload(); await ready(); await pause(500)
      check('новичок видит одну большую кнопку', (await many('.title-menu .plate')) === 1 && !(await many('.title-menu .patch')) && (await text('.title-menu .plate')) === 'Играть')
      await p.getByRole('button', { name: 'Играть' }).click(); await pause(700)
      check('она открывает первый урок', (await run('r.lesson')) === 'throw'); check('на полосе написан урок', (await text('.path-lesson')) === 'Урок 1')
      check('на столе только нужное уроку', !(await seen('.res')) && !(await seen('.hooks')) && !(await seen('.trial')) && !(await seen('.knob[aria-label=Отменить]')))
      const clear = () => p.evaluate(() => { const a = document.querySelector('.hint.on')?.getBoundingClientRect(); return !!a && [...document.querySelectorAll('.seat')].every((el) => { const b = el.getBoundingClientRect(), w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom - 14) - Math.max(a.top, b.top); return w <= 0 || h <= 0 || (w * h) / (b.width * b.height) < 0.03 }) })
      let hints = 0; const hint = async (words: string) => { await p.locator('.hint.on', { hasText: words }).waitFor({ timeout: 6000 }); await pause(260); hints = Math.max(hints, (await share('.hint.on')).w) }, fits = async (what: string) => { const s = await share('.lesson-end.on .news-card'); check(`${what}: карточка не больше 800×540`, s.w > 600 && s.w <= 800 && s.h <= 540, s) }, hand = () => p.waitForFunction(() => document.querySelector<HTMLElement>('.guide-hand')?.dataset.step === 'press', undefined, { timeout: 5000 }).then(() => true, () => false)
      await hint('Брось'); check('подсказка о броске не закрывает кубики', await clear()); check('рука нажимает на кнопку', await hand())
      { const list = await endless(), pulse = new Set<string>(); for (let i = 0; i < 7; i++) { pulse.add(await p.evaluate(() => document.querySelector<HTMLElement>('.spot.on')?.style.getPropertyValue('--pulse') ?? '')); await pause(110) } check('рамка подсказки мерцает по часам, а не бесконечной анимацией', !list.length && pulse.size > 3 && !pulse.has(''), [list, ...pulse]) }
      await p.keyboard.press('Space'); await free(); await hint('Запусти'); await pause(500)
      check('первый ход: ни переброса, ни таблицы комбинаций, на доске одни очки', !(await seen('.again')) && !(await seen('.dock.in')) && (await text('.score .score-total')) === '17' && !(await seen('.score .score-mult')) && !(await seen('.score .score-combo')))
      const turn = async () => { await p.keyboard.press('Space'); await pause(300); await p.keyboard.press('Space'); await free(); await pause(300); await p.keyboard.press('Space'); await free() }
      await turn(); await hint('Сет'); await pause(500); check('второй ход: комбинация и множитель, а переброса и таблицы ещё нет', (await seen('.score .score-mult')) && (await seen('.score .score-combo')) && !(await seen('.again')) && !(await seen('.dock.in')))
      await turn(); await hint('Выбери'); check('третий ход: переброс, таблицы ещё нет', (await seen('.again')) && !(await seen('.dock.in'))); check('подсказка о перебросе не закрывает кубики', await clear()); check('рука щёлкает по лишнему кубику', await hand())
      // Задача решена: проверяем конец урока, а не удачу.
      await patch('{ round: 2, launch: 1, launchesLeft: 1, gathered: 0, tribute: 15 }'); await p.keyboard.press('Space'); await pause(300); await p.keyboard.press('Space'); await free()
      await p.locator('.lesson-end.on.won').waitFor({ timeout: 4000 }); await pause(800); check('урок пройден: «Готово!» и карточка следующего', (await text('.finish h1')) === 'Готово!' && (await text('.lesson-end h2')).includes('Кузница') && (await text('.lesson-end .news-ribbon')) === 'Новое здание' && (await many('.lesson-end h2 .fig')) === 1 && (await text('.lesson-end .plate')).startsWith('Дальше')); await fits('конец урока')
      await p.keyboard.press('Space'); await pause(700); check('пробел начинает следующий урок', (await run('r.lesson')) === 'house' && !(await many('.lesson-end.on'))); check('карточка не повторилась', !(await many('.news.on')))
      check('урок записан в профиль', (await run<string[]>('g.profile.lessons')).join() === 'throw')
      // Без Кузницы до цели не дойти. Поле остаётся открытым, совета нет, большая кнопка там же, где была «Запустить».
      const miss = async () => { await p.keyboard.press('Space'); await free(); await p.keyboard.press('Space'); await pause(250); await p.keyboard.press('Space'); await free(); await p.locator('.lesson-end.on:not(.won)').waitFor({ timeout: 4000 }); await pause(800) }, board = () => p.evaluate(() => { const r = document.querySelector('.lesson-end.on')!.getBoundingClientRect(), t = document.querySelector('.tray')!.getBoundingClientRect(); return { free: document.elementFromPoint(innerWidth / 2, innerHeight * 0.4)?.tagName, inside: r.left >= t.right - 24 && r.right <= innerWidth && r.bottom <= innerHeight + 1, buttons: [...document.querySelectorAll('.lesson-end.on button')].map((b) => b.textContent!) } })
      await patch('{ offers: null }'); await miss(); { const b = await board(); check('не хватило: доска у лотка, поле открыто, одна кнопка', b.free === 'CANVAS' && b.inside && b.buttons.join() === 'Ещё раз' && (await text('.miss-page h1')) === `Не хватило ${await run<number>('r.tribute - r.gathered')}`, b) }
      check('на полосе то же число не повторяется', !(await seen('.path-short')))
      await p.locator('.lesson-end .plate').click(); await pause(700); check('раунд начинается сразу, с той же картой', (await run('r.lesson')) === 'house' && (await run<number>('r.stats.launches')) === 0 && (await run('r.offers[0].def')) === 'forge')
      // Задача: в первый раз подсказку не предлагаем, во второй она рядом, и тогда рука ведёт.
      const put = async (at: string) => { await run(`g.send({ type: 'take', offer: 0, at: ${at} })`); await free() }
      await put('[3, 1]'); await p.keyboard.press('Space'); await free(); await p.keyboard.press('Space'); await pause(250); await p.keyboard.press('Space'); await free(); await p.waitForFunction("window.game.run.round === 2 && !window.game.busy && !document.querySelector('.path.cheer')", undefined, { timeout: 9000 }); await pause(900)
      check('в задаче руки нет', !(await many('.hint.on'))); await put('[3, 0]'); await miss(); { const b = await board(); check('первая неудача: подсказка не навязана', b.buttons.join() === 'Ещё раз', b) }
      await p.keyboard.press('Space'); await pause(900); await put('[3, 0]'); await miss(); { const b = await board(); check('вторая неудача: рядом стоит «Подсказка»', b.inside && b.buttons.join() === 'Ещё раз,Подсказка', b) }
      await p.getByRole('button', { name: 'Подсказка' }).click(); await hint('Поставь Кузницу сюда'); check('попросил подсказку, и рука ведёт', await hand())
      await p.reload(); await ready(); await pause(400); await p.getByRole('button', { name: 'Играть' }).click(); await pause(900); check('после перезагрузки та же задача', (await run('r.lesson + r.round')) === 'house2' && (await run('r.offers.length')) === 1)
      await p.keyboard.press('Escape'); await pause(300); await p.getByRole('button', { name: 'Пропустить уроки' }).click(); await pause(300); await p.getByRole('button', { name: 'Пропустить', exact: true }).click(); await pause(900)
      check('пропуск уроков сразу начинает Предместье', (await run('r.land')) === 'suburb' && !(await run('r.lesson')) && !(await many('.setup.on')))
      { const news = p.locator('.news.on'); await news.waitFor({ timeout: 4000 }); const was = await news.textContent(); await pause(800); await p.keyboard.press('Space'); await pause(500); check('карточка «Новое» закрывается пробелом', !!was && !(await many('.news.on'))) }
      check('испытание не видно до своего раунда', !(await seen('.trial')))

      // Урок «Лавка»: на столе монеты, места для амулетов приезжают вместе с лавкой, скорость и пауза не мешают.
      const learn = async (id: string) => { await p.evaluate(([lesson, hints]) => { const g = (window as unknown as { game: { profile: object; setProfile(x: object): void; startLesson(x: string): void } }).game; g.setProfile({ ...g.profile, hints }); g.startLesson(lesson as string) }, [id, NEWS] as const); await pause(900) }
      await learn('shop'); check('до лавки видны монеты, а мест для амулетов нет', (await seen('.res-coin')) && !(await seen('.hooks')))
      check('ворота и казна подписаны', (await many('.posts.on .post')) === 2 && (await p.evaluate(() => { const [a, b] = [...document.querySelectorAll('.post')].map((e) => e.getBoundingClientRect()); return a!.right < innerWidth * 0.3 && b!.left > innerWidth * 0.7 && a!.top > 60 })))
      await patch('{ gathered: r.tribute, launch: 2, launchesLeft: 1, offers: null, picksLeft: 0, stats: { ...r.stats, launches: 1 } }'); check('урок карт за лишний ход не даёт', (await many('.path-turn.spare .coins')) === 1 && !(await many('.path-card'))); await p.keyboard.press('Space'); await p.locator('.shop.on').waitFor(); await pause(500); check('лавка открылась: места для амулетов приехали', await seen('.hooks'))
      /** Рука нажимает на рисунок, а имя, значки и фраза карты остаются на виду. */
      // Ладонь лежит вправо от пальца и не толще четырёх rem, остальное в её рамке прозрачно.
      const grips = async (card: string) => (await hand()) && p.evaluate((q) => { const el = document.querySelector<HTMLElement>('.guide-hand')!, y = parseFloat(el.style.getPropertyValue('--hy')), rem = parseFloat(getComputedStyle(document.documentElement).fontSize); return el.classList.contains('grip') && y + rem * 2.1 <= document.querySelector(q)!.getBoundingClientRect().top }, card)
      check('в лавке урока рука сама ничего не советует', !(await many('.hint.on'))); await run('g.help()'); await patch('{}'); check('попросил подсказку: рука берёт амулет за рисунок и не закрывает слов', await grips('.ware .ware-tag')); await learn('house'); await hint('Кузницу'); check('рука берёт карту за рисунок и не закрывает слов', await grips('.card .card-tag')); check('подсказки урока не шире 430', hints > 200 && hints <= 430, hints)
    },

    async shop() {
      await open('?state=shop'); await p.evaluate('window.shopRun0 = window.game.run')
      check('лавка первой строкой говорит, что раунд пройден', (await text('.shop-worth')).startsWith(`Раунд ${await run<number>('r.round')} пройден.`), await text('.shop-worth'))
      const had = await run<{ coins: number }>('({ coins: r.coins })'); check('товаров столько же, сколько в лавке', (await many('.ware')) === (await run<number>('r.shop.items.length')))
      check('в лавке на полосе раскрыт следующий раунд с его целью', (await seen('.path.between')) && (await text('.path-name')) === `Раунд ${(await run<number>('r.round')) + 1}` && digits(await text('.path-sum')) === (await run<number>('g.tribute(r.round + 1)')), await text('.path'))
      const cheap = await run<number>('r.shop.items.findIndex((x, i) => x.kind === "decree" && g.price({ item: i }) <= r.coins)')
      if (cheap >= 0) { const row = () => text(`.ware >> nth=${cheap} >> .card-row`), offered = await row(); await p.locator('.ware').nth(cheap).click(); await pause(300); check('улучшение куплено', (await run<number>('r.coins')) < had.coins && (await many('.ware.sold')) >= 1); check('проданное улучшение показывает то, что куплено', offered.includes('→') && (await row()) === offered, [offered, await row()]); await p.keyboard.press('KeyZ'); await pause(200); check('Z отменяет покупку', (await run<number>('r.coins')) === had.coins) }
      { const range = await run<number>('g.rules().range'); await p.locator('.smith[data-id=mason]').click(); await pause(150); check('клетки от Каменотёса прилетают, лавка на месте', (await many('.loot')) === 1 && (await seen('.shop.on'))); await pause(1200); check('в запасе уже новое число', digits(await text('.res-boot .way ~ b')) === range + 2, await text('.res-boot')) }
      await p.locator('.smith').nth(0).click(); await pause(350); check('Зодчий просит дом, выросшие до предела не показаны', (await many('.pick-house')) === (await run<number>('r.board.buildings.filter((b) => b.level < 3).length')) && (await text('.chooser .lead')).includes('до предела') === (await run<boolean>('r.board.buildings.some((b) => b.level > 2)')), await text('.chooser .lead')); await p.keyboard.press('Escape'); await pause(350)
      await patch("{ round: 5, nextTrials: ['fog'], trials: [] }"); check('карточки испытания в лавке нет, о нём говорит череп на полосе', !(await seen('.trial')) && (await p.evaluate(() => !!document.querySelector('.path.between .path-goal .sp')))); await patch('window.shopRun0')
      await p.keyboard.press('Space'); await pause(500); check('пробел уводит из лавки', (await run('r.phase')) !== 'shop')
      // За прилавком те, кого позвало ядро. Лента у того, кого игрок видит впервые, и держится она до конца этой лавки.
      const smiths = () => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.smith')].map((e) => `${e.dataset.id}${e.querySelector('.rib') ? '+' : ''}`).join())
      const serve = async (services: string, more = '{}') => { await p.evaluate(`(() => { const g = window.game; g.setProfile({ ...g.profile, ...(${more}) }); g.run = { ...window.shopRun, coins: 30, shop: { ...window.shopRun.shop, items: [0, 1, 3].map((i) => window.shopRun.shop.items[i]), services: ${services} } }; g.emit('state', { run: g.run, events: [{ e: 'shopOpened' }] }) })()`); await pause(1300) }
      await open('?state=shop'); await p.evaluate('window.shopRun = window.game.run'); await serve("['mason', 'architect']", "{ runs: 1, hints: ['master:architect'] }")
      check('двое мастеров, лента «Новое» только у незнакомого', (await smiths()) === 'architect,mason+', await smiths()); check('на полке три вещи', (await many('.ware')) === 3)
      { const s = await p.evaluate(() => { const box = (q: string) => [...document.querySelectorAll(q)].map((e) => e.getBoundingClientRect()), hit = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2, rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
          const tags = box('.ware-tag'), faces = box('.smith > .sp'), notes = box('.smith-tag'), side = box('.shop-side button, .tools .knob'), all = [...tags, ...faces, ...notes]
          return { hidden: [...tags.flatMap((a) => [...faces, ...notes].filter((b) => hit(a, b))), ...notes.flatMap((a) => side.filter((b) => hit(a, b)))].length, out: all.filter((b) => b.left < 0 || b.right > innerWidth || b.top < 0 || b.bottom > innerHeight + 1).length, face: faces[0]!.width / rem, ware: tags[0]!.width / rem } })
        check('вещи и мастера крупные, ничего друг друга не закрывает и не вылезает', !s.hidden && !s.out && s.face > 20 && s.ware > 22, s) }
      check('экран подписан: «Лавка»', (await seen('.shop-title')) && (await text('.shop-title')) === 'Лавка'); await p.getByRole('button', { name: 'Обновить' }).click(); await pause(200); check('сменил товары: мастера стоят, как стояли, и лента на месте', !(await many('.smith.comes')) && (await smiths()) === 'architect,mason+', await smiths())
      await p.keyboard.press('Space'); await pause(400); check('ушёл из лавки: с обоими знаком', (await run<string[]>("g.profile.hints.filter((x) => x.startsWith('master:'))")).sort().join() === 'master:architect,master:mason')
      await serve("['mason', 'joiner']"); check('знакомый во второй раз без ленты', (await smiths()) === 'mason,joiner+', await smiths())
      await serve("['engraver', 'buyer']", '{ runs: 5, hints: [] }'); check('кто играл по прежним правилам, видел всех: лент нет', (await smiths()) === 'engraver,buyer', await smiths()); await p.keyboard.press('Space'); await pause(400); check('и отмечены все четверо, кто ещё приходит', (await run<string[]>("g.profile.hints.filter((x) => x.startsWith('master:'))")).sort().join() === 'master:architect,master:engraver,master:joiner,master:mason')
      await serve("['mason', 'buyer']", "{ runs: 1, hints: ['master:architect'] }"); check('Скупщик из старого сохранения стоит как раньше, но новостью его не называют', (await smiths()) === 'mason+,buyer' && (await text('.smith[data-id=buyer] .card-name')) === 'Скупщик', await smiths()); await p.keyboard.press('Space'); await pause(400); check('и отметки о нём не остаётся', !(await run<boolean>("g.profile.hints.includes('master:buyer')")))
      // Гравёр: три шага с вопросами, внизу фразой то, что выйдет. Гравировка ложится ровно на выбранную грань.
      await run("(g.run = { ...window.shopRun, coins: 30, unlocked: [...window.shopRun.unlocked, 'chaser'], dice: [...window.shopRun.dice, ...window.shopRun.dice.slice(0, 2).map((d, i) => ({ ...d, id: 900 + i }))], shop: { ...window.shopRun.shop, services: ['engraver'] } }, g.emit('state', { run: g.run, events: [] }))"); await pause(300); await p.locator('.smith[data-id=engraver]').click(); await pause(450)
      const cut = async () => ({ says: (await text('.pick-sum')).trim(), pips: await p.evaluate(() => [...document.querySelectorAll('.pick-sum .pip')].map((e) => e.getAttribute('aria-label')).join()) }), stepsOf = () => p.evaluate(() => [...document.querySelectorAll('.cut-steps h3')].map((e) => e.textContent).join())
      check('Гравёр спрашивает по шагам', (await text('.chooser h2')) === 'Изменить грань кубика' && (await stepsOf()) === '1Какой кубик?,2Какую грань изменить?,3Что будет вместо неё?', await stepsOf()); { const n = await run<number>('Math.max(...r.dice.flatMap((d) => d.faces.map((f) => f.engraved)))'), now = await cut(); check('с прибавкой фраза говорит, сколько очков принесёт грань', n > 0 || now.says === 'Выпадет : +20 очков. Навсегда.', now) }
      await p.locator('.pick-die').nth(1).click(); await p.locator('.pick-face').nth(0).click(); await p.locator('.pick-work[aria-label="Грань 6"]').click(); { const now = await cut(); check('другая грань: что выпадет и что кубик покажет', now.says === 'Выпадет , а кубик покажет . Навсегда.' && now.pips === '1,6' && !(await many('.pick-work[aria-label="Грань 1"]')), now) }
      await p.locator('.pick-work[aria-label="Та же грань и монета"]').click(); check('золото: одна монета', (await cut()).says === 'Выпадет : +1 монета. Навсегда.', await cut()); await p.locator('.pick-work[aria-label="Грань 6"]').click(); { const id = await run<number>('r.dice.length'), box = await p.evaluate(() => { const b = document.querySelector('.chooser')!.getBoundingClientRect(), dice = [...document.querySelectorAll('.pick-die')].map((e) => e.getBoundingClientRect()); return b.left >= 0 && b.right <= innerWidth && b.top >= 0 && b.bottom <= innerHeight && dice.length === 8 && dice.at(-1)!.right < b.right - 20 && dice.every((d) => Math.abs(d.top - dice[0]!.top) < 4) }); await p.getByRole('button', { name: 'Изменить' }).click(); await pause(400); check('кнопка меняет эту грань, восемь кубиков помещались в один ряд', box && id === 8 && (await run<number>('r.dice.filter((d) => d.faces[0].pips === 6).length')) === 1 && !(await many('.chooser')), box) }
      await serve('undefined'); check('сохранение старше правила о двоих: за прилавком все', (await many('.smith')) === 5 && (await many('.counter.crowd')) === 1)
      await open('?state=reward'); await p.keyboard.press('Space'); await pause(200); check('пробел не уводит мимо награды', (await run<number>('r.rewards.length')) === 1 && (await seen('.reward.on'))); await p.locator('.gift').first().click(); await pause(500); check('награда взята, открылась лавка', (await run<number>('r.rewards.length')) === 0 && (await seen('.shop.on')))
      check('лавка говорит, что приносит ход с Сетом', / Ход с Сетом приносит \d/.test(await text('.shop-worth')), await text('.shop-worth'))
      await open('?state=shop'); await patch("{ rewards: [{ kind: 'upgrade' }] }"); await pause(500); check('награда «уровень дому» сразу показывает дома', (await many('.reward.on .pick-house')) === (await run<number>('r.board.buildings.filter((b) => b.level < 3).length')) && !(await many('.reward.on .plate')) && (await many('.pick-gain')) > 0)
      { const id = await run<number[]>('r.board.buildings.map((b) => b.level)'); await p.locator('.pick-house:not(:disabled)').first().click(); await pause(500); const now = await run<number[]>('r.board.buildings.map((b) => b.level)'); check('щелчок поднял один дом, лавка открыта', now.reduce((a, b) => a + b, 0) === id.reduce((a, b) => a + b, 0) + 1 && (await seen('.shop.on')) && !(await many('.reward.on')), [id, now]) }
      await open('?state=roads'); await p.keyboard.press('Digit2'); await pause(500); check('2 выбирает путь', (await run('r.phase')) === 'build' && (await run('r.road')) !== null)
    },

    /** Развилка: под каждым путём сказано, с какой комбинацией трёх ходов хватит на его цель. */
    async roads() {
      const tags = () => p.evaluate(() => [...document.querySelectorAll('.sign')].map((s) => { const tag = s.querySelector('.sign-need')!, box = s.querySelector('.sign-tag')!.getBoundingClientRect(), own = tag.getBoundingClientRect(); return { goal: Number(s.querySelector('.sign-goal')!.textContent!.replace(/\D/g, '')), says: tag.querySelector('b')!.textContent!, lit: tag.querySelectorAll('.on').length, all: tag.querySelectorAll('.sp').length, fits: own.left > box.left + 4 && own.right < box.right - 4 && [...s.querySelectorAll('.sign-tag > *')].every((e) => e.getBoundingClientRect().bottom < box.bottom - 4) } }))
      await open('?state=roads'); const worth = await run<number>('g.worth()'), city = await tags()
      check('развилка: у каждого пути места ходов и слова, с чем их хватит', city.length === 3 && city.every((t) => t.all === 3 && t.fits && (t.goal <= worth * 3 ? t.says === 'с Сетом' && t.lit === Math.ceil(t.goal / worth) : t.lit === 3 && t.says !== 'с Сетом')), [worth, city]); check('слов «не хватит» на развилке нет', !(await text('.roads.on')).includes('не хватит'))
      // Простой город: Сет приезжает Сетом, и комбинации посильнее дают ровно свой множитель. Цели ставим сами.
      await p.evaluate(`(() => { const g = window.game, r = g.run; window.goals = [1, 1]; g.tribute = (n, road) => window.goals[road === 'quiet' ? 0 : 1]; g.run = { ...r, round: 1, trials: [], amulets: [], comboLevels: {}, unlocked: ['lampSquare', 'treasurer', 'snakePit'], roads: ['quiet', 'fair'], dice: r.dice.slice(0, 5).map((d) => ({ ...d, kind: 'bone', faces: [1, 2, 3, 4, 5, 6].map((pips) => ({ pips, engraved: 0 })) })), sample: r.sample.slice(0, 5), board: { ...r.board, buildings: r.board.buildings.slice(0, 1).map((b) => ({ ...b, def: 'forge', level: 1 })) } } })()`)
      const ask = async (a: number, b: number) => { await p.evaluate(`(() => { const g = window.game, w = g.worth() * 3; window.goals = [Math.floor(w * ${a}), Math.floor(w * ${b})]; g.emit('state', { run: g.run, events: [] }) })()`); await pause(200); return tags() }, said: string[] = [], lit: number[] = []
      for (const [a, b] of [[0.3, 0.6], [1, 1.4], [1.9, 2.9], [3.9, 5.9], [6.2, 40]] as const) { const now = await ask(a, b); said.push(...now.map((t) => t.says)); lit.push(...now.map((t) => t.lit)); check(`развилка ${a} и ${b}: бирка помещается`, now.every((t) => t.fits), now) }
      check('чем больше цель, тем сильнее комбинация, а тайных среди них нет', said.join() === 'с Сетом,с Сетом,с Сетом,с Малым стритом,с Фулл-хаусом,с Каре,с Большим стритом,с Покером,усиль город,усиль город' && lit.join() === '1,2,3,3,3,3,3,3,3,3', [said, lit])
      await ask(2.9, 40); await p.locator('.sign-need').first().hover(); await pause(400); check('наведение на бирку говорит то же словами', (await text('.tips.on')).startsWith('3 хода с Каре'), await text('.tips.on')); await p.locator('.sign-need').last().hover(); await pause(400); check('и о слабом городе тоже', (await text('.tips.on')).startsWith('Усиль город'), await text('.tips.on'))
    },

    /** Проигранный раунд: город возвращается к его началу, и так сколько угодно раз. Свечи дают, когда игрок закончил. */
    async again() {
      const doors = () => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.end.on .end-note button')].map((e) => [e.className, e.textContent!.replace(/\s+/g, ' ')])), ledger = () => p.evaluate(() => JSON.parse(localStorage.getItem('kosti.ledger') ?? '{}').data) as Promise<{ list: unknown[]; helped: Record<string, number>; base: Record<string, number> }>
      /** Последний ход, которого не хватит. */
      const lose = async () => { await patch('{ launchesLeft: 1, launch: 3, tribute: 9999999 }'); await p.keyboard.press('Space'); await pause(400); await p.keyboard.press('Space'); await free() }
      // Лоток задом наперёд: порядок заведомо не лучший, и совету есть что показать.
      await open('?state=tray'); await patch("{ tray: [...r.tray].reverse(), start: { ...r, phase: 'build', tray: [], launch: 1, launchesLeft: 3, gathered: 0, coins: 11, picksLeft: 0 } }"); await lose()
      check('проигран: сначала видно город и сколько не хватило', (await run('r.phase')) === 'lost' && !(await many('.end.on')) && !(await seen('.go')) && /^не хватило \d/.test(await text('.path-short')), await text('.path-short')); { const t = Date.now(); await p.locator('.end.on').waitFor({ timeout: 4000 }); const took = Date.now() - t; check('экран поражения приходит сам меньше чем за две секунды', took < 2100, took) }
      await p.keyboard.press('Space'); await pause(150); check('лишний пробел экран не закрывает', await seen('.end.on')); await pause(700)
      { const [main, quiet, ...rest] = await doors(); check('большая «Переиграть раунд», рядом тихая «Закончить»', main?.[0] === 'plate' && main[1]!.startsWith('Переиграть раунд') && quiet?.[0] === 'patch' && quiet[1]!.startsWith('Закончить'), [main, quiet]); check('под ними «Начать с первого раунда»', rest.length === 1 && rest[0]![0] === 'patch second' && rest[0]![1] === 'Начать с первого раунда' && (await text('.end-door.over small')) === 'Земля и гильдии останутся, свечи ты тоже получишь.', [rest, await text('.end-door.over small')]) }
      check('сказано, сколько не хватило и что изменить', /^Не хватило \d/.test(await text('.end h1')) && /^Как лучше: [а-яё].+\.$/.test(await text('.end-advice')) && (await p.evaluate(() => document.querySelector('.end-advice')!.getBoundingClientRect().bottom < document.querySelector('.end-doors')!.getBoundingClientRect().top)), await text('.end-advice'))
      { const parts = await p.evaluate(() => [...document.querySelectorAll('.candle-why b')].map((e) => Number(e.textContent!.replace('+', '')))), all = await run<number>('g.candles()'); check('у «Закончить» видно, сколько свечей и за что', parts.reduce((a, b) => a + b, 0) === all && all > 0 && (await doors())[1]![1]!.includes(`+${all}`), [parts, all]) }
      { const swing = await p.evaluate(() => { const e = document.querySelector('.end-swing'); return e && { pips: e.querySelectorAll('.pip').length, moved: e.querySelectorAll('.moved').length, was: Number(e.querySelector('span')!.textContent!.replace(/\D/g, '')), could: Number(e.querySelector('b')!.textContent!.replace(/\D/g, '')) } }); check('пример перестановки: тот же бросок, один кубик переехал, вышло бы больше', !swing || (swing.pips === (await run<number>('r.dice.length')) && swing.moved === 1 && swing.could > swing.was), swing) }
      const was = await run<number>('g.profile.candles'); await p.keyboard.press('Space'); await pause(500)
      check('пробел возвращает к началу раунда', (await run('r.phase')) === 'build' && !(await many('.end.on')) && (await run<number>('r.again')) === 1 && !(await many('.path-turn.done')) && (await run<number>('g.profile.candles')) === was)
      check('монеты прежние и не прилетают', !(await many('.loot')) && digits(await text('.res-coin b')) === 11, await text('.res-coin b')); { const l = await ledger(); check('ходы проигранного раунда в счёт домов не идут', !l.list.length && JSON.stringify(l.helped) === JSON.stringify(l.base), l) }
      await patch('{ offers: null }'); await p.keyboard.press('Space'); await free(); await lose(); await p.locator('.end.on').waitFor({ timeout: 4000 }); await pause(700); check('второй раз тоже можно', (await doors())[0]?.[1]?.startsWith('Переиграть раунд'))
      const gain = await run<number>('g.candles()'); await p.getByRole('button', { name: 'Закончить' }).click(); await pause(700); check('«Закончить» отдаёт свечи и ведёт в старый город', (await seen('.oldcity.on')) && (await run<number>('g.profile.candles')) === was + gain, [was, gain])
      // Сдался сам: он уже решил уйти, поэтому кнопки меняются местами.
      await open('?state=build'); await patch('{ start: { ...r } }'); await p.keyboard.press('Escape'); await pause(300); await p.getByRole('button', { name: 'Сдаться' }).click(); await pause(300); await p.getByRole('button', { name: 'Сдаться' }).last().click(); await pause(1100)
      { const [a, b] = await doors(); check('сдался: большая «Закончить», а переиграть всё ещё можно', a?.[0] === 'patch' && a[1]!.startsWith('Переиграть') && b?.[0] === 'plate' && b[1]!.startsWith('Закончить'), [a, b]) } await p.keyboard.press('Space'); await pause(700); check('пробел заканчивает', await seen('.oldcity.on'))
    },

    /** «Начать с первого хода» и «Начать с первого раунда»: из паузы, с экрана итогов и посреди хода. */
    async anew() {
      const doors = () => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.end.on .end-note button')].map((e) => [e.className, e.textContent!.replace(/\s+/g, ' ')]))
      // С первого раунда: та же земля и те же гильдии, свечи за прошлую игру получены. Из паузы, с экрана итогов и посреди хода.
      { const now = () => run<{ phase: string; round: number; setup: string; launches: number; candles: number; runs: number; seed: string }>("({ phase: r?.phase, round: r?.round, setup: [r?.land, r?.guilds].join(), launches: r?.stats.launches, candles: g.profile.candles, runs: g.profile.runs, seed: r?.seed })"), fromPause = async (name: string) => { await p.keyboard.press('Escape'); await pause(300); await p.getByRole('button', { name }).click(); await pause(300); const says = await text('.menu .lead'); await p.locator('.slip-row .plate').last().click(); return says }
        const fresh = (a: Awaited<ReturnType<typeof now>>, b: typeof a, gain: number) => b.phase === 'build' && b.round === 1 && !b.launches && b.setup === a.setup && b.seed !== a.seed && b.candles === a.candles + gain && b.runs === a.runs + 1
        await open('?state=build'); await profile({}); await open('?state=build'); const was = await now(), gain = await run<number>('g.candles()'), says = await fromPause('Начать с первого раунда'); await pause(900); const is = await now()
        check('пауза: «Начать с первого раунда» говорит, что останется и сколько свечей придёт', gain > 0 && says.startsWith('Земля и гильдии останутся, а здания и кубики придут другие. Ты получишь ') && says.includes(String(gain)), [says, gain]); check('игра начата заново, свечи получены, меню закрыто', fresh(was, is, gain) && !(await many('.menu')) && !(await many('.end.on')) && !(await run('g.paused')), [was, is, gain])
        await p.keyboard.press('Escape'); await pause(300); check('в самом начале игры возвращаться некуда', (await seen('.menu')) && !(await p.getByRole('button', { name: 'Начать с первого раунда' }).count())); await p.keyboard.press('Escape'); await pause(300)
        await open('?state=build'); await p.keyboard.press('Escape'); await pause(300); { const [main, second, ...rest] = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.pause button')].map((e) => ({ says: e.textContent!, look: e.className, w: e.offsetWidth, h: e.offsetHeight, mark: !!e.querySelector('.glyph svg'), cut: (() => { const words = document.createRange(), box = e.getBoundingClientRect(); words.selectNodeContents(e); const at = words.getBoundingClientRect(); return at.left < box.left + 4 || at.right > box.right - 4 })() })))
          check('пауза: главная «Продолжить», под ней «Начать с первого раунда» со значком, остальные мельче', main?.says === 'Продолжить' && main.look === 'plate' && second?.says === 'Начать с первого раунда' && second.look === 'patch second' && second.mark && second.h < main.h && rest.length === 6 && rest.every((b) => b.look === 'patch' && !b.mark && b.h < second.h && b.w < second.w) && ![main, second, ...rest].some((b) => b.cut), [main, second, rest]) } await p.keyboard.press('Escape'); await pause(300)
        // С первого хода: раунд начинается заново без вопроса, купленное остаётся. Посреди хода тоже. В первом раунде и после победы такой кнопки нет.
        { const retry = p.getByRole('button', { name: 'Начать с первого хода' }), start = "{ ...r, round: 4, phase: 'build', tray: [], offers: null, picksLeft: 0, launch: 1, launchesLeft: 3, gathered: 0, coins: 7 }", begin = async () => { await open('?state=tray'); await patch(`{ round: 4, launch: 2, launchesLeft: 2, first: ${start} }`) }
          await begin(); await p.keyboard.press('Escape'); await pause(300); const names = await p.evaluate(() => [...document.querySelectorAll('.pause>button')].map((e) => [e.textContent, e.className].join())); check('пауза посреди раунда: под «Продолжить» две зелёные', names.join('|') === 'Продолжить,plate|Начать с первого хода,patch second|Начать с первого раунда,patch second', names)
          await retry.click(); await pause(700); check('раунд с первого хода, вопроса нет', (await run<string>("[r.phase, r.round, r.launch, r.gathered, r.coins, r.again].join()")) === 'build,4,1,0,7,1' && !(await many('.menu')) && !(await many('.path-turn.done')) && (await seen('.go')), await run("[r.phase, r.round, r.launch, r.gathered, r.coins, r.again].join()"))
          await begin(); await patch('{ tribute: 9e8 }'); await p.keyboard.press('Space'); await pause(900); const busy = await run<boolean>('g.busy'); await p.keyboard.press('Escape'); await pause(300); await retry.click(); await pause(1500); check('посреди хода тоже: он доезжает, и раунд начинается заново', busy && (await run<string>('[r.phase, r.launch, r.gathered].join()')) === 'build,1,0' && !(await run('g.busy')) && !(await run('g.paused')), await run('[r.phase, r.launch, r.gathered].join()'))
          await begin(); await patch('{ round: 1 }'); await p.keyboard.press('Escape'); await pause(300); const early = await retry.count(); await p.keyboard.press('Escape'); await open('?state=build'); await p.keyboard.press('Escape'); await pause(300); check('в первом раунде она тоже есть, а в пройденном нет', early === 1 && !(await retry.count()), early); await p.keyboard.press('Escape'); await pause(300) }
        await open('?state=build'); await patch('{ start: { ...r } }'); const before = await now(); await run("g.send({ type: 'giveUp' })"); await pause(1300); const due = await run<number>('g.candles()'); await p.locator('.end-door.over button').click(); await pause(900); check('с экрана итогов тоже', fresh(before, await now(), due) && !(await many('.end.on')), [before, await now(), due])
        await patch('{ start: { ...r } }'); await run("g.send({ type: 'giveUp' })"); await pause(1300); check('проигран первый раунд: третьей двери нет', (await doors()).length === 2, await doors())
        // Кубики едут: ход мгновенно доезжает, и новая игра не затирается прежней, а сдача не теряется.
        await open('?fixture=launch-rich'); const ride = await now(); await p.keyboard.press('Space'); await pause(900); const busy = await run<boolean>('g.busy'); await fromPause('Начать с первого раунда'); await pause(1200); const soon = await now(); await pause(2600); const late = await now(); check('посреди хода: новая игра начата и такой осталась', busy && soon.round === 1 && !soon.launches && soon.setup === ride.setup && soon.seed !== ride.seed && JSON.stringify(late) === JSON.stringify(soon) && !(await run('g.busy')) && !(await run('g.paused')), [busy, ride, soon, late])
        await open('?fixture=launch-rich'); await p.keyboard.press('Space'); await pause(900); await fromPause('Сдаться'); await pause(2600); check('посреди хода «Сдаться» тоже слышно', (await run<string>('r.phase')) === 'lost', await now()) }
    },

    /** Куда ведут двери экрана поражения: в лавку перед раундом, в старый город, на сборы или в главное меню. */
    async doors() {
      const doors = () => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.end.on .end-note button')].map((e) => [e.className, e.textContent!.replace(/\s+/g, ' ')]))
      // Раунд начинался с лавки: «Переиграть раунд» возвращает в неё, и подпись это говорит.
      await open('?state=shop'); await p.evaluate('window.shopRun = window.game.run'); const wares = () => p.evaluate(() => [...document.querySelectorAll('.ware .card-name')].map((e) => e.textContent).join()), shelf = await wares()
      const surrender = async () => { await p.keyboard.press('Escape'); await pause(300); await p.getByRole('button', { name: 'Сдаться' }).click(); await pause(300); await p.getByRole('button', { name: 'Сдаться' }).last().click(); await pause(1100) }, door = () => text('.end-door small')
      await p.keyboard.press('Space'); await pause(500); if ((await run('r.phase')) === 'roads') { await p.keyboard.press('Digit1'); await pause(500) }
      await patch('{ start: window.shopRun, offers: null, picksLeft: 0 }'); await surrender(); check('подпись говорит о лавке', (await door()) === 'Начнёшь с лавки перед раундом.', await door())
      await p.getByRole('button', { name: 'Переиграть раунд' }).click(); await pause(900); check('раунд начинается с той же лавки', (await run('r.phase')) === 'shop' && (await seen('.shop.on')) && (await wares()) === shelf && (await run<number>('r.again')) === 1, [await run('r.phase'), await wares(), shelf])
      // Закончил с пустыми руками: в старом городе делать нечего. Есть из чего выбирать, тогда сборы, иначе заставка.
      const finish = async (profile: string) => { await open('?state=build'); await run(`g.setProfile({ ...g.profile, hints: ${JSON.stringify(NEWS)}, lessons: ${JSON.stringify(ALL_LESSONS)}, runs: 3, ...(${profile}) })`); await patch('{ start: { ...r }, gathered: 0, stats: { ...r.stats, roundsWon: 0 } }'); await surrender(); const says = await door(), title = await text('.end h1'); await p.getByRole('button', { name: 'Закончить' }).click(); await pause(800); return [says, title, await p.evaluate(() => document.querySelector('.place-screen.on')!.getAttribute('aria-label')), await run<number>('g.profile.candles')] as const }
      { const [says, , where, candles] = await finish("{ candles: 1, wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate'] }"); check('свечей не хватит ни на один дом, земель две: сборы', where === 'Сборы' && candles === 1 && says === 'Город вернётся к началу раунда.', [says, where, candles]); await p.keyboard.press('Escape'); await pause(500); check('«Назад» со сборов ведёт на заставку, а не в старый город', await seen('.title.on')) }
      { const [, , where] = await finish("{ candles: 1, wins: {}, lit: ['lampSquare'] }"); check('выбирать не из чего: заставка', where === 'Город на костях', where) }
      { const [, , where] = await finish("{ candles: 4, wins: {}, lit: ['lampSquare'] }"); check('хватает на дом: старый город', where === 'Старый город', where) }
      await open('?state=build'); await patch('{ start: { ...r }, gathered: r.tribute + 40 }'); await surrender(); check('сдался с собранной целью: «Игра закончена», без совета', (await text('.end h1')) === 'Игра закончена' && !(await many('.end-advice')), await text('.end h1'))
      // Забег из прошлой версии: начала раунда в нём нет, и экран прежний.
      await open('?state=lost'); await pause(900); check('без начала раунда одна кнопка «Дальше»', (await doors()).length === 1 && (await text('.end .plate')).startsWith('Дальше')); await open('?state=won'); await pause(900); check('победу не переигрывают', (await doors()).length === 1 && (await text('.end h1')) === 'Город построен!')
    },

    /** В справочнике есть всё: чего игрок не встречал, лежит размытым рисунком без имени, на щелчок не отвечает, и поиск по странице его не находит. */
    async codex() {
      await open('?state=tray'); await p.evaluate(() => { const g = (window as unknown as { game: { profile: object; setProfile(x: object): void } }).game; g.setProfile({ ...g.profile, runs: 1, seen: ['forge', 'bakery', 'horseshoe'], lit: ['lampSquare'] }) })
      await p.keyboard.press('Escape'); await pause(300); await p.getByRole('button', { name: 'Справочник' }).click(); await pause(700)
      const total: Record<string, number> = { Здания: BUILDINGS.length, Кубики: DICE.length, Амулеты: AMULETS.length, Детали: PIECES.length, Испытания: TRIALS.length, Слова: TERMS.length }, names = [...BUILDINGS, ...DICE, ...AMULETS, ...PIECES, ...TRIALS].map((x) => x.name)
      for (const [name, all] of Object.entries(total)) {
        await p.locator('.codex-tab', { hasText: name }).click(); await pause(180)
        const page = await p.evaluate(() => { const box = document.querySelector('.codex')!; return { open: document.querySelectorAll('button.codex-item').length, shut: document.querySelectorAll('.codex-item.shut').length, labels: [...document.querySelectorAll('.codex-item.shut, .codex-item.shut *')].filter((e) => e.hasAttribute('aria-label') || e.hasAttribute('title') || (e.getAttribute('alt') ?? '') !== '' || (e.childElementCount === 0 && e.textContent!.trim())).length, tab: document.querySelector('.codex-tab.on small')!.textContent, html: box.innerHTML } })
        check(`${name}: на странице все, у главы счёт`, page.open + page.shut === all && page.tab === `${page.open} из ${all}`, [page.open, page.shut, all, page.tab]); check(`${name}: у закрытых нет имён`, !page.labels, page.labels); check(`${name}: на каждом закрытом замок`, (await many('.codex-item.shut > .codex-lock')) === page.shut)
        const met = await p.evaluate(() => [...document.querySelectorAll('button.codex-item')].map((e) => e.getAttribute('aria-label')!)), told = await text('.page-right'); if (name !== 'Слова') { const leak = names.filter((n) => !met.includes(n) && page.html.includes(`>${n}<`) && !told.includes(n)); check(`${name}: закрытых имён нет и в разметке`, !leak.length, leak) }
      }
      await p.locator('.codex-tab', { hasText: 'Здания' }).click(); await pause(200); { const was = await text('.page-right h2'), b = (await p.locator('.codex-item.shut').first().boundingBox())!; await p.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await pause(200); check('щелчок по закрытому ничего не меняет', (await text('.page-right h2')) === was && (await many('.codex-item.on')) === 1) }
      // Знаток видел всё: ни одна страница не упирается в край книги, а у каждой главы счёт полный.
      await p.keyboard.press('Escape'); await pause(200); await p.evaluate((seen) => { const g = (window as unknown as { game: { profile: object; setProfile(x: object): void } }).game; g.setProfile({ ...g.profile, seen }) }, [...BUILDINGS, ...DICE, ...AMULETS, ...PIECES, ...TRIALS, { id: 'star' }].map((x) => x.id))
      if (!(await p.getByRole('button', { name: 'Справочник' }).count())) await p.keyboard.press('Escape')
      await pause(250); await p.getByRole('button', { name: 'Справочник' }).click(); await pause(600)
      for (const [name, all] of Object.entries(total)) {
        await p.locator('.codex-tab', { hasText: name }).click(); await pause(120)
        const tight = await p.evaluate(async () => { const out: string[] = []; for (const b of document.querySelectorAll<HTMLElement>('button.codex-item')) { b.click(); await new Promise((r) => requestAnimationFrame(r)); const page = document.querySelector('.page-right')!, room = page.getBoundingClientRect().bottom - page.lastElementChild!.getBoundingClientRect().bottom; if (room < 12) out.push(`${b.getAttribute('aria-label')} ${Math.round(room)}`) } return out })
        check(`${name}: рассказ помещается на странице`, !tight.length, tight); check(`${name}: знаток видит всё`, (await text('.codex-tab.on')).includes(`${all} из ${all}`), await text('.codex-tab.on'))
      }
      await p.evaluate(() => { const g = (window as unknown as { game: { profile: object; setProfile(x: object): void } }).game; g.setProfile({ ...g.profile, seen: ['forge', 'bakery', 'horseshoe'] }) }); await p.keyboard.press('Escape'); await pause(200)
      if (!(await p.getByRole('button', { name: 'Справочник' }).count())) await p.keyboard.press('Escape')
      await pause(250); await p.getByRole('button', { name: 'Справочник' }).click(); await pause(500)
      check('чужие гильдии лежат вместе и без имени', (await text('.codex-scroll')).includes('Другие гильдии') && !/Монахи|Стеклодувы|Могильщики/.test(await text('.codex-scroll')), await text('.codex-scroll'))
    },

    /** Сборы: какая земля выбрана, видно по размеру, пройденная с печатью, закрытые гильдии под замком и без имён. */
    async setup() {
      const camp = async (more: object) => { await open(''); await profile(more); await pause(200); await p.getByRole('button', { name: 'Играть' }).click(); await pause(1100) }
      const lands = () => p.evaluate(() => [...document.querySelectorAll('button.land')].map((e) => ({ on: e.classList.contains('on'), w: Math.round(e.getBoundingClientRect().width), done: !!e.querySelector('.land-done'), name: e.querySelector('.land-name')!.textContent! })))
      const hidden = (open: readonly string[]) => p.evaluate((names) => names.filter((n) => document.querySelector('.setup')!.outerHTML.includes(n)), GUILDS.filter((g) => !open.includes(g.id)).map((g) => g.name))
      /** Ничего не налезает на соседа и не вылезает за край. */
      const neat = () => p.evaluate(() => { const box = (q: string) => [...document.querySelectorAll(q)].filter((e) => (e as HTMLElement).offsetParent).map((e) => e.getBoundingClientRect()), hit = (a: DOMRect, b: DOMRect) => Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
        const rows = [box('.setup > h1'), box('.land.on .land-frame, .land-tag'), box('.setup > h2'), box('.banner, .banners-shut'), box('.setup-bar > *')], all = rows.flat()
        return { over: rows.flatMap((a, i) => rows.slice(i + 1).flatMap((b) => a.flatMap((x) => b.filter((y) => hit(x, y))))).length, out: all.filter((b) => b.left < -2 || b.right > innerWidth + 2 || b.bottom > innerHeight + 1).length + box('.setup .banner, .banners-shut, .banners-shut p').filter((b) => b.left < 20 || b.right > innerWidth - 20).length } })
      await camp({ wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate'] })
      { const [a, b] = await lands(); check('сверху вопрос, выбранная земля крупнее в полтора раза', (await text('.setup h1')) === 'Где строить?' && b!.on && !a!.on && b!.w > a!.w * 1.4, [a, b]); check('печать только на пройденной', a!.done && !b!.done, [a, b]) }
      check('гильдий две, остальные под замком', (await text('.setup h2')) === 'Твои гильдии' && (await many('.setup .banner')) === 2 && (await many('.banner-shut')) === 6 && (await text('.banners-shut')) === 'Ещё 6 откроются в старом городе', await text('.banners-shut')); { const leak = await hidden(['smith', 'mirror']); check('имён закрытых гильдий в разметке нет', !leak.length, leak) }
      { const s = await neat(); check('сборы: ничего не налезает', !s.over && !s.out, s) }
      await p.locator('button.land').first().click(); await pause(60); const moving = await p.evaluate(() => document.querySelector('.land.on')!.getAnimations().length); await pause(700)
      { const [a, b] = await lands(); check('щелчок меняет землю с движением', moving > 0 && a!.on && a!.w > b!.w * 1.4, [moving, a, b]); check('общей сложности на сборах нет', !/Сложност|Обычные правила/.test(await text('.setup'))); const s = await neat(); check('пройденная земля выбрана: ничего не налезает', !s.over && !s.out, s) }
      await camp({ wins: { suburb: 3, river: 2, hill: 1 }, lit: ['lampSquare', 'riverGate', 'hillGate', 'harborGate', 'cheatHouse', 'roadHouse', 'painterHouse', 'monkHouse', 'glassHouse'] })
      { const all = await lands(); check('пройденные три с печатью, новая без неё', all.map((l) => l.done).join() === 'true,true,true,false', all); check('семь гильдий: ни одна не выбрана, последняя под замком', (await text('.setup h2')) === 'Выбери две гильдии' && !(await many('.setup .banner.on')) && (await text('.banners-shut')) === 'Ещё 1 откроется в старом городе', await text('.banners-shut')); const s = await neat(); check('четыре земли и семь гильдий помещаются', !s.over && !s.out, s) }
      { const go = p.getByRole('button', { name: 'Начать' }), off = () => go.getAttribute('aria-disabled'), flag = (i: number) => p.locator('.setup .banner').nth(i).click(), dim = (i: number) => p.evaluate((n) => Number(/brightness\(([\d.]+)\)/.exec(getComputedStyle(document.querySelectorAll('.setup .banner')[n]!).filter)?.[1] ?? 1), i)
        const dull = await dim(0); await go.click({ force: true }); await pause(250); check('пара не выбрана: «Начать» погашена, щелчок говорит, чего не хватает', (await off()) === 'true' && (await run('!g.run')) && (await text('.oops.on')) === 'Сначала выбери две гильдии.', [await off(), await text('.oops')])
        await flag(0); await pause(400); check('одна выбрана: она горит, просят ещё одну', (await text('.setup h2')) === 'Выбери ещё одну гильдию' && (await off()) === 'true' && (await dim(0)) > 1 && (await many('.setup .banner.on')) === 1, [await text('.setup h2'), await dim(0)])
        await flag(1); await pause(400); check('две выбраны: начать можно, остальные темнее прежнего', (await text('.setup h2')) === 'Они построят город' && (await off()) === 'false' && (await dim(3)) < dull * 0.7, [await text('.setup h2'), await dim(3), dull])
        await flag(3); await pause(400); check('третья гильдия вытесняет первую, и это сказано', (await text('.setup h2')) === 'Кузнецы уступили место' && (await many('.setup .banner.on')) === 2, await text('.setup h2')); const s = await neat(); check('с выбранными тоже ничего не налезает', !s.over && !s.out, s) }

      // Пройдено всё: шесть земель и восемь гильдий. Окно поменьше тоже вмещает.
      await camp({ wins: { suburb: 0, river: 0, hill: 0, harbor: 0, fair: 0, capital: 0 }, lit: OLD_CITY.map((n) => n.id) })
      for (const [w, h] of [[home.width, home.height], [1366, 768]] as const) { await p.setViewportSize({ width: w, height: h }); await pause(500); const s = await neat(), all = await lands(); check(`${w}×${h}: шесть земель и восемь гильдий помещаются`, all.length === 6 && !(await many('.land.shut')) && (await many('.setup .banner')) === 8 && !s.over && !s.out, [s, all.length]) }
      await p.setViewportSize(home)

      // Новая гильдия: на первых же сборах карточка говорит, чем она занята, какие здания и подарок принесла. За раз не больше двух, последняя открытая первой.
      const card = () => p.evaluate(() => { const e = document.querySelector('.news.on'); return e && { rib: e.querySelector('.news-ribbon')!.textContent, title: e.querySelector('h2')!.textContent, crest: e.querySelectorAll('h2>.sp').length, says: e.querySelector('.news-side p')!.textContent, gift: e.querySelectorAll('.guild-gift .gift-pic>*').length, houses: [...e.querySelectorAll('.crew-card')].map((c) => [c.querySelector('b')!.textContent, c.querySelectorAll('.fig').length, c.querySelectorAll('.formula').length]) } }), next = async () => { await pause(500); await p.locator('.news.on .plate').click(); await pause(900) }
      await camp({ wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate', 'cheatHouse', 'roadHouse', 'monkHouse'], hints: NEWS.filter((x) => !x.startsWith('news:guild:')) })
      { const c = await card(); check('карточка новой гильдии: герб, дело, шесть зданий со значками и подарок', c?.rib === 'Новая гильдия' && c.title === 'Монахи' && c.crest === 1 && c.says === 'Поднимают грани до шестёрок.' && c.gift === 1 && c.houses.length === 6 && c.houses.every((x) => x[0] && x[1] === 1 && x[2] === 1), c) }
      { await p.mouse.move(40, 40); const a = await at('.crew-card', 3); await p.mouse.move(a.x, a.y, { steps: 4 }); await pause(1100); const t = await p.evaluate(() => { const e = document.querySelector('.tips.on'), r = e?.getBoundingClientRect(), c = document.querySelector('.news.on .news-card')!.getBoundingClientRect(); return e && r ? { says: (e as HTMLElement).innerText, demo: e.querySelectorAll('.demo').length, aside: r.left >= c.right || r.right <= c.left, inside: r.top >= 0 && r.bottom <= innerHeight && r.right <= innerWidth && r.left >= 0 } : null }); check('навёл на её здание: рассказ со сценкой встал сбоку от карточки', !!t && t.says.includes((await card())!.houses[3]![0] as string) && t.demo === 1 && t.aside && t.inside, t) }
      await next(); check('следом вторая гильдия', (await card())?.title === 'Дорожники', await card()); await next(); check('третьей в тот же раз нет, а новизну видно на знамёнах', !(await card()) && (await p.evaluate(() => [...document.querySelectorAll('.banner-new')].map((e) => e.textContent).join())) === 'Новая гильдия,Новая гильдия,Новая гильдия'); { const s = await neat(); check('пять знамён с лентами помещаются', !s.over && !s.out, s) }
      await p.getByRole('button', { name: 'Назад' }).click(); await pause(600); await p.getByRole('button', { name: 'Играть' }).click(); await pause(1100); check('третья приходит в следующий раз', (await card())?.title === 'Шулеры', await card()); await next(); await p.getByRole('button', { name: 'Назад' }).click(); await pause(600); await p.getByRole('button', { name: 'Играть' }).click(); await pause(1100); check('каждую показывают один раз', !(await card()), await card())
    },

    /** Новая земля: ворота после старой победы, сборы, карточка со сценкой. Посреди сценки её закрывают, посреди неё же страницу перезагружают. */
    async lands() {
      const old = OLD_CITY.map((n) => n.id).filter((id) => !['fairGate', 'capitalGate'].includes(id)), won = { suburb: 0, river: 0, hill: 0, harbor: 0 }, seenAll = [...NEWS.filter((x) => !x.includes('land')), ...GUILDS.map((g) => `gift:${g.id}`)]
      const names = () => p.evaluate(() => [...document.querySelectorAll('button.land')].map((e) => e.querySelector('.land-name')!.textContent!)), camp = async () => { await p.getByRole('button', { name: 'Играть' }).click(); await pause(1100) }
      // Кто победил в Гавани до обновления, уже заслужил Ярмарку: ворота зажигаются, как только игра открылась.
      await open(''); await profile({ wins: won, lit: old, hints: seenAll }); await open(''); await camp()
      check('победа в Гавани до обновления: Ярмарка открыта, следующая земля одна и без имени', (await names()).join() === 'Предместье,Речной город,Холм,Гавань,Ярмарка' && (await many('.land.shut')) === 1 && (await text('.land.shut')) === 'Победи на Ярмарке', [await names(), await text('.land.shut')])
      check('выбрана самая дальняя земля, открытка у неё своя', (await text('.land.on .land-name')) === 'Ярмарка' && (await p.evaluate(() => document.querySelector<HTMLImageElement>('.land.on img')?.src ?? '')).includes('land-fair.webp'))
      for (const n of [0, 1]) { await p.locator('.setup .banner').nth(n).click(); await pause(120) }
      await p.getByRole('button', { name: 'Начать' }).click(); await p.waitForFunction('window.game.run && window.game.run.land === "fair"', undefined, { timeout: 5000 })
      const gifts = async () => { for (let i = 0; i < 6 && (await run<number>('r.rewards.length')); i++) { await run("g.send({ type: 'takeReward', option: 0 })"); await pause(120) } }
      check('пока выбирают здания гильдий, карточки нет', (await run<number>('r.rewards.length')) > 0 && !(await many('.news.on'))); await gifts()
      const card = async (land: string, says: string, tries: readonly string[], worth: readonly string[]) => {
        await p.locator('.news.on .news-card.wide').waitFor({ timeout: 6000 }); await pause(500)
        const c = await p.evaluate(() => { const e = document.querySelector('.news.on .news-card')!, q = (sel: string) => [...e.querySelectorAll<HTMLElement>(sel)].map((x) => x.innerText.replace(/\s+/g, ' ').trim()), b = e.getBoundingClientRect(); return { rib: q('.news-ribbon').join(), title: q('h2').join(), says: q('.news-side p').join('|'), tries: q('.demo-say'), worth: q('.demo-try').map((x) => x.replace(/\D+$/, '').split(/[^\d\s]/).at(-1)!.trim()), demos: e.querySelectorAll('.demo').length, cut: [...e.querySelectorAll<HTMLElement>('.demo-say, .demo-worth, .plate, h2 span, p')].filter((x) => x.scrollWidth > x.clientWidth + 1 || x.getBoundingClientRect().right > b.right - 8).map((x) => x.textContent) } })
        check(`${land}: одна сценка, одна фраза, два случая и их очки`, c.rib === 'Новая земля' && c.title === land && c.says === says && c.demos === 1 && c.tries.slice(0, 2).join() === tries.join() && c.worth.slice(0, 2).join() === worth.join() && !c.cut.length, c)
        const s = await share('.news.on .news-card'); check(`${land}: карточка не шире 800 и не выше 540`, s.w > 0 && s.w <= 800 && s.h <= 540, s)
      }
      await card('Ярмарка', 'Кубики проезжают кольцо три раза.', ['Вдали от кольца', 'У кольца'], ['22', '46'])
      // Посреди сценки: перезагрузка не теряет игру, а правило можно пересмотреть на самой карусели.
      const before = await run<string>('JSON.stringify([r.land, r.round, r.launch, r.coins, r.board.buildings.length])'); await p.reload(); await ready(); await pause(400); await p.getByRole('button', { name: 'Продолжить' }).click(); await pause(900)
      check('перезагрузка посреди сценки: игра та же, карточка второй раз не приходит', (await run<string>('JSON.stringify([r.land, r.round, r.launch, r.coins, r.board.buildings.length])')) === before && !(await many('.news.on')))
      { const spot = await p.evaluate('(() => { const q = window.scene.stage.project(window.scene.parts.world.ground.at([4, 3], 0.5)); return { x: q.x, y: q.y } })()') as { x: number; y: number }; await p.mouse.move(spot.x - 60, spot.y - 40); await p.mouse.move(spot.x, spot.y, { steps: 5 }); await pause(900); check('карусель показывает ту же сценку', (await many('.tips.on .demo')) === 1 && (await text('.tips.on')).includes('Кубики проезжают кольцо три раза.'), await text('.tips.on')) }
      // Столица: карточку закрывают пробелом посреди показа. Следом приходит подарок новой гильдии, а больше в этот ход ничего.
      await profile({ wins: { ...won, fair: 0 }, lit: OLD_CITY.map((n) => n.id), hints: seenAll.filter((x) => x !== 'gift:mirror') }); await run("g.startRun({ land: 'capital', guilds: ['smith', 'mirror'], seed: 'земли' })"); await pause(900); await gifts()
      await card('Столица', 'Собери одинаковые и стрит: их множители перемножатся.', ['Без стрита', 'Со стритом'], ['234', '1 824']); await pause(1500); await p.keyboard.press('Space'); await p.locator('.news.on .guilds').waitFor({ timeout: 5000 }).catch(() => {})
      check('карточка закрылась посреди показа, следом подарок гильдии', (await text('.news.on h2')) === CARDS.find((n) => n.id === 'gifts')!.title, await text('.news.on h2')); await pause(800); await p.keyboard.press('Space'); await pause(1700); check('больше карточек в этот ход нет', !(await many('.news.on')), await text('.news.on h2'))
    },

    /** Ярмарка мышью: начало кольца держится, остальное тянется, здание у кольца помечено, а перезагрузка посреди хода его не теряет. */
    async fair() {
      const spot = async (x: number, y: number, up = 0) => (await p.evaluate(`(() => { const q = window.scene.stage.project(window.scene.parts.world.ground.at([${x}, ${y}], ${up})); return { x: q.x, y: q.y } })()`)) as { x: number; y: number }, road = () => run<string>("r.board.streets.map((s) => s.cells.join(' ')).join(' | ')")
      const over = async (x: number, y: number, up = 0) => { const a = await spot(x, y, up); await p.mouse.move(a.x - 50, a.y - 50); await p.mouse.move(a.x, a.y, { steps: 5 }); await pause(850) }
      await open(''); await profile({ wins: { suburb: 0, river: 0, hill: 0, harbor: 0 }, lit: OLD_CITY.map((n) => n.id), hints: [...NEWS, ...GUILDS.map((g) => `gift:${g.id}`)] }); await run("g.startRun({ land: 'fair', guilds: ['smith', 'mirror'], seed: 'кольцо' })"); await pause(900)
      for (let i = 0; i < 6 && (await run<number>('r.rewards.length')); i++) { await run("g.send({ type: 'takeReward', option: 0 })"); await pause(120) }
      await pause(700); const start = await road()
      await over(4, 4); check('знак кольца говорит, что начало закреплено', (await text('.tips.on')).includes('Начало кольца закреплено') && (await many('.tips.on .demo')) === 1, await text('.tips.on'))
      { const [a, b] = [await spot(3, 4), await spot(3, 5)]; await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(b.x, b.y, { steps: 8 }); await pause(200); const says = await text('.plan'); await p.mouse.up(); await pause(300); check('въезд потянуть нельзя, и сказано почему', (await road()) === start && says.includes('Начало кольца закреплено'), says) }
      { const [a, b] = [await spot(4, 2), await spot(4, 1)]; await p.mouse.move(a.x, a.y); await p.mouse.down(); await p.mouse.move(b.x, b.y, { steps: 8 }); await pause(200); await p.mouse.up(); await pause(400); const now = await road(); check('верх кольца тянется, карусель остаётся внутри', now !== start && now.includes('4,1') && !now.includes('4,3'), now); await p.keyboard.press('KeyZ'); await pause(300); check('Z возвращает кольцо', (await road()) === start) }
      // Первая карта на клетку у кольца: на табличке здания тот же знак, что над каруселью.
      const card = await run<number>("r.offers.findIndex((o) => o.kind === 'building')"); const clear = () => p.evaluate(() => Number(getComputedStyle(document.querySelector('.own.ring')!).opacity)); await p.mouse.move(40, 400); await p.keyboard.press(`Digit${card + 1}`); await pause(1300); check('карта в руке: табличка карусели уступает числу самой выгодной клетки', (await clear()) === 0, await clear()); { const a = await spot(2, 2); await p.mouse.move(a.x, a.y, { steps: 6 }); await pause(300); await p.mouse.click(a.x, a.y); await pause(700) }
      check('рука пуста: табличка карусели на месте', (await clear()) === 1, await clear()); check('здание встало у кольца, и на нём «↻ 3»', (await run<number>('r.board.buildings.length')) === 1 && (await many('.ringed')) === 1, [await run('r.board.buildings'), await many('.ringed')])
      while (await run<boolean>('!!r.offers')) { await run("g.send({ type: 'skipOffer' })"); await pause(150) }
      await p.keyboard.press('Space'); await pause(500); await free(); await still('.seat'); await pause(700)
      const plan = await run<{ total: number; laps: number; dice: number }>("(() => { const f = g.forecast(); return { total: f.total, laps: f.events.filter((e) => e.e === 'sign' && e.turned).length, dice: r.tray.length } })()"); check('каждый кубик дважды уходит на новый круг', plan.laps === plan.dice * 2, plan); check('на доске прогноз ядра', digits(await text('.score-total')) === plan.total, [await text('.score-total'), plan.total])
      await p.keyboard.press('Space'); await pause(1900); check('ход идёт, и таблички у кольца не спорят с числами', (await run<boolean>('g.busy')) && (await clear()) === 0 && (await p.evaluate(() => [...document.querySelectorAll('.house-sign:not(.star) .house-badge')].every((e) => getComputedStyle(e).opacity === '0'))), await clear()); await p.reload(); await ready(); await pause(400); await p.getByRole('button', { name: 'Продолжить' }).click(); await pause(900)
      check('перезагрузка посреди хода: очки хода на месте', (await run<number>('r.stats.launches')) === 1 && (await run<number>('r.gathered')) === plan.total, [await run('r.gathered'), plan.total])
    },

    /** Столица мышью: две комбинации в формуле, в таблице и в свитке, щелчки посреди хода и перезагрузка. */
    async capital() {
      const spot = async (x: number, y: number, up = 0) => (await p.evaluate(`(() => { const q = window.scene.stage.project(window.scene.parts.world.ground.at([${x}, ${y}], ${up})); return { x: q.x, y: q.y } })()`)) as { x: number; y: number }
      await fast(); await open('?fixture=land-capital'); await patch('{ tribute: 90000000 }'); await pause(500)
      const plan = await run<{ total: number; small: string; combo: string }>('(() => { const f = g.forecast(); return { total: f.total, small: f.small ?? "", combo: f.combo } })()'), name = (id: string) => COMBOS.find((c) => c.id === id)?.name ?? ''
      check('в лотке собраны обе комбинации, и доска называет обе', !!plan.small && (await text('.score-combo')).startsWith(`${name(plan.small)} и ${name(plan.combo)}`), [plan, await text('.score-combo')])
      check('в таблице горят две строки', (await p.evaluate(() => [...document.querySelectorAll('.dock .combo-row.now')].length)) === 2); check('итог на доске и на полосе пути один', digits(await text('.score-total')) === plan.total && digits(await text('.path-turn.now b')) === plan.total, [await text('.score-total'), await text('.path-turn.now b'), plan.total])
      // У каждой строки таблицы свой множитель: от того, что сейчас в другой казне, он не прыгает.
      { const list = () => p.evaluate(() => [...document.querySelectorAll('.dock .combo-row .combo-mult b')].map((e) => e.textContent).join()), was = await list(); await patch('{ tray: r.tray.map((q, i) => ({ ...q, face: i % 6 })) }'); const now = await list(); await patch('{ tray: r.tray.map((q, i) => ({ ...q, face: 0 })) }'); const same = await list(); check('в таблице у комбинации свой множитель, после переброса он прежний', was === now && now === same && was.includes('×6,') && was.includes('×8,'), [was, now, same]); await open('?fixture=land-capital'); await patch('{ tribute: 90000000 }'); await pause(500) }
      { const f = await p.evaluate(() => ({ small: document.querySelectorAll('.own.small:not(.big) .pip.row, .own.small:not(.big) .row').length, big: document.querySelectorAll('.own.big .row').length })); check('казны на поле показывают свои грани', f.small >= 2 && f.big >= 4, f) }
      { const a = await spot(4, 3, 0.4); await p.mouse.move(a.x - 60, a.y - 60); await p.mouse.move(a.x, a.y, { steps: 5 }); await pause(900); check('малая казна рассказывает о себе и показывает сценку', (await text('.tips.on')).includes('Малая казна') && (await many('.tips.on .demo')) === 1, await text('.tips.on')) }
      // Посреди хода игрок щёлкает по полю, лотку и казне, потом пропускает показ. Счёт от этого не меняется.
      await p.mouse.move(40, 400); await p.keyboard.press('Space'); await pause(900); for (const [x, y] of [[4, 3], [6, 2], [8, 2]] as const) { const a = await spot(x, y, 0.3); await p.mouse.click(a.x, a.y); await pause(120) }
      { const a = await at('.seat', 1); await p.mouse.click(a.x, a.y) } check('посреди хода щелчки ничего не меняют', (await run<boolean>('g.busy')) && !(await many('.slip'))); await p.keyboard.press('Space'); await free(); await pause(900)
      check('ход принёс столько, сколько обещал прогноз', (await run<number>('r.gathered - (r.turns ?? []).slice(0, -1).reduce((n, t) => n + t, 0)')) >= plan.total && digits(await text('.path-turn.done b')) > 0, [await run('r.gathered'), plan.total])
      { const a = await at('.path-turn.done', (await many('.path-turn.done')) - 1); await p.mouse.move(a.x, a.y, { steps: 4 }); await pause(900); const rows = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.ledger.open .ledger-mult > li')].map((e) => e.innerText.replace(/\s+/g, ' ').trim())), n = (t = '') => Number(/×\s*([\d,]+)/.exec(t)?.[1]?.replace(',', '.') ?? 0)
        check('в свитке обе казны и то, что вышло вместе', /малая казна/.test(rows[0] ?? '') && /большая казна/.test(rows[1] ?? '') && /^Перемножились/.test(rows[2] ?? '') && Math.abs(n(rows[0]) * n(rows[1]) - n(rows[2])) < 0.11, rows) }
      // Настоящая игра, а не запись: ход, посреди него перезагрузка.
      await open(''); await profile({ wins: { suburb: 0, river: 0, hill: 0, harbor: 0, fair: 0 }, lit: OLD_CITY.map((n) => n.id), hints: [...NEWS, ...GUILDS.map((g) => `gift:${g.id}`)] }); await run("g.startRun({ land: 'capital', guilds: ['smith', 'mirror'], seed: 'казны' })"); await pause(700)
      await run("(() => { for (let i = 0; i < 6 && g.run.rewards.length; i++) g.send({ type: 'takeReward', option: 0 }); while (g.run.offers) g.send({ type: 'skipOffer' }) })()"); await pause(500); { const t = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.own.small')].map((e) => e.innerText.replace(/\s+/g, ' ').trim())); check('до броска на дощечках имена казён и что они собирают, пустого крестика нет', t.join('|') === 'Малая казна одинаковые|Большая казна стрит', t) } check('кубиков сразу восемь', (await run<number>('r.dice.length')) === 8 || (await run<number>('r.dice.length')) === 9, await run('r.dice.length'))
      await p.keyboard.press('Space'); await pause(500); await free(); await pause(200); const total = await run<number>('g.forecast().total'); await p.keyboard.press('Space'); await pause(800); check('ход в Столице идёт', await run<boolean>('g.busy')); await p.reload(); await ready(); await pause(400); await p.getByRole('button', { name: 'Продолжить' }).click(); await pause(800)
      check('перезагрузка посреди хода в Столице: очки на месте', (await run<number>('r.gathered')) === total, [await run('r.gathered'), total])
    },

    /** Карточка ушла, экран сменился, меню закрылось: под неподвижной мышью подсказка не выскакивает, пока игрок её не тронет. */
    async hush() {
      const says = () => p.evaluate(() => (document.querySelector('.tips.on') as HTMLElement | null)?.innerText.replace(/\s+/g, ' ') ?? ''), nudge = async (dx: number) => { const was = await p.evaluate<{ x: number; y: number }>('window.mouseAt'); await p.mouse.move(was.x + dx, was.y) }
      const over = async (sel: string, n = 0) => { const a = await at(sel, n); await p.mouse.move(a.x, a.y); await p.evaluate((q) => { (window as unknown as { mouseAt: object }).mouseAt = q }, a) }
      /** Мышь лежит на вещи, её накрывает карточка, карточка уходит. */
      const silent = async (what: string, name: string) => { await pause(900); const quiet = await says(); await nudge(3); await pause(400); const still = await says(); await nudge(14); await pause(500); check(`${what}: подсказки нет, пока мышь не тронута`, !quiet && !still, [quiet, still]); check(`${what}: тронул мышь, и подсказка есть`, (await says()).includes(name), await says()) }
      // Сборы: карточка «Гильдии» закрыла знамёна, под мышью остался дом гильдии.
      await open(''); await profile({ wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate'], hints: NEWS.filter((x) => x !== 'news:guilds') }); await pause(200); const camp = async () => { await p.getByRole('button', { name: 'Играть' }).press('Enter'); await p.locator('.news.on').waitFor({ timeout: 5000 }) }
      await camp(); await over('.setup .banner-houses > span', 1); await pause(800); await p.keyboard.press('Space'); await silent('карточка «Гильдии» закрыта', 'Горн')
      { const t = await p.evaluate(() => { const e = document.querySelector('.tips.on')!; return { face: e.querySelectorAll('.tip-face').length, demo: e.querySelectorAll('.demo').length, best: e.querySelectorAll('.tip-best').length, words: e.querySelectorAll('.tip-term').length } }); check('у здания на сборах бирка и сценка, без совета и слов', t.face === 1 && t.demo === 1 && !t.best && !t.words, t) }
      // Меню над столом: закрыли клавишей, мышь лежит на раунде впереди.
      await open('?state=build'); await over('.path-node', 0); await pause(400); check('на раунд впереди наводится подсказка', (await says()).includes('Раунд')); await p.keyboard.press('Escape'); await pause(450); check('меню прячет её', !(await says())); await p.keyboard.press('Escape'); await silent('меню закрыто', 'Раунд')
      // Старый город: экран сменился, а мышь не двигалась. Потом то же после «Зажечь».
      await open(''); await profile({ candles: 9, wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate', 'changers'] }); await pause(200); await p.getByRole('button', { name: 'Старый город' }).press('Enter'); await pause(500); const spot = await at('.home[aria-label^="Ювелир"]'); await p.keyboard.press('Escape'); await pause(500)
      await p.mouse.move(spot.x, spot.y); await p.evaluate((q) => { (window as unknown as { mouseAt: object }).mouseAt = q }, spot); await p.getByRole('button', { name: 'Старый город' }).press('Enter'); await silent('открылся старый город', 'Ювелир')
    },

    /** Медленная сеть: на месте рисунков силуэты, слова читаются, а едет первым то, что понадобится следующим. */
    async art() {
      let late = 2500; const asked: string[] = [], name = (url: string) => url.split('/ui/')[1]!.replace('.webp', '')
      await p.route('**/ui/**/*.webp', async (r) => { asked.push(name(r.request().url())); await new Promise((ok) => setTimeout(ok, late)); await r.continue().catch(() => {}) })
      const first = (...list: string[]) => list.map((x) => asked.indexOf(x)), rising = (list: number[]) => list.every((x, i) => x >= 0 && (!i || x > list[i - 1]!))
      try {
        await p.goto(`${base}/?state=shop`, { timeout: 30000, waitUntil: 'commit' }); await p.locator('.shop.on .smith').first().waitFor({ state: 'attached', timeout: 20000 }); await pause(500)
        const s = await p.evaluate(() => ({ faces: document.querySelectorAll('.smith > .ghost').length, all: document.querySelectorAll('.smith').length, wares: document.querySelectorAll('.ware .ghost').length, paper: getComputedStyle(document.querySelector('.smith-tag')!).backgroundColor }))
        check('рисунки ещё едут: на их месте силуэты, под словами светлая бумага', s.faces === s.all && s.wares > 0 && s.paper === 'rgb(236, 214, 168)', s); { const list = (await endless()).filter((x) => x !== 'boot'); check('блик не бесконечный: крутится только кубик экрана загрузки', !list.length, list) }
        await p.waitForFunction(() => !document.querySelector('.ghost'), undefined, { timeout: 15000 }); check('приехали: силуэтов нет, рисунки на месте', await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.smith > .sp')].every((e) => getComputedStyle(e).maskImage === 'none' && getComputedStyle(e).backgroundImage.includes('masters.webp'))))
        // Новичок: лавка и амулеты раньше мастеров. Свой город: мастера раньше развилки, сборов и старого города.
        late = 200; const until = async (what: string) => { for (let i = 0; i < 160 && !asked.includes(what); i++) await pause(150) }
        await p.evaluate('localStorage.clear()'); asked.length = 0; await open(''); await until('oldcity'); check('на уроках сначала едут лавка и амулеты', rising(first('path', 'thumbs/forge', 'shop', 'amulets-1', 'masters', 'oldcity')), first('path', 'thumbs/forge', 'shop', 'amulets-1', 'masters', 'oldcity'))
        await profile({}); await run("g.startRun({ land: 'suburb', guilds: ['smith', 'mirror'] })"); asked.length = 0; await open(''); await until('oldcity'); check('в своём городе сначала мастера, потом развилка, сборы и старый город', rising(first('path', 'masters', 'roads', 'guilds', 'land-river', 'oldcity')), first('path', 'masters', 'roads', 'guilds', 'land-river', 'oldcity'))
      } finally { await p.unroute('**/ui/**/*.webp') }
    },

    /** Экраны вокруг: старый город, сборы, настройки. */
    async around() {
      // Первая покупка у всех одна: ведёт рука, остальное ждёт. Вторую игрок выбирает сам.
      await open(''); await profile({ candles: 12, wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate'] }); await pause(200); await p.getByRole('button', { name: 'Старый город' }).press('Enter'); await pause(1100)
      const first = async () => ({ wait: await many('.home.open.wait'), free: await many('.home.open:not(.wait)'), play: await p.getByRole('button', { name: 'Играть' }).isEnabled(), says: await text('.hint.on') })
      { const was = await first(); check('старый город впервые: зажечь можно только Меняльный ряд', was.wait === 4 && was.free === 1 && !was.play && was.says === 'У тебя 12 свечей. Зажги Меняльный ряд: он обновляет карты.', was) }
      await p.locator('.home[aria-label^="Меняльный ряд"]').click(); await pause(300); check('листок говорит об обновлении карт и рисует его значком: ничего похожего на кнопку, кроме «Зажечь», на нём нет', (await text('.slip')).includes('Обновляет все три карты') && (await many('.slip .swap .fig')) === 6 && (await many('.slip .swap .g-renew')) === 1 && (await many('.slip .patch, .slip .plate, .slip button')) === 1 && !(await seen('.hint.on'))); await p.locator('.slip .plate').click(); await pause(5600)
      { const now = await first(); check('потом выбирает сам из четырёх домов', now.wait === 0 && now.free === 4 && now.play && now.says === 'Осталось 9 свечей. Выбери ещё один дом.', now) }
      await p.locator('.home[aria-label^="Ювелир"]').click(); await pause(300); await p.locator('.slip .plate').click(); await pause(600); check('зажёг второй дом: подсказок больше нет', !(await seen('.hint.on')))
      // Кто зажигал другие дома, а Меняльный ряд пропустил, получает ту же подсказку, но выбирать ему не мешают. И в начатой игре кнопка появляется сразу.
      await open('?state=build'); await run("g.setProfile({ ...g.profile, candles: 9, wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate', 'cheatHouse', 'jeweller'], hints: [] })"); await patch("{ unlocked: ['lampSquare', 'riverGate', 'cheatHouse', 'jeweller'], coins: 9 }"); const again = () => p.locator('.box-tools').getByRole('button', { name: 'Обновить' }).count()
      check('Меняльный ряд не горит: кнопки у карт нет', (await again()) === 0); await run("g.sendProfile({ type: 'lightNode', node: 'changers' })"); await pause(300); check('зажёг посреди игры: кнопка у карт появилась', (await again()) === 1)
      await open(''); await profile({ candles: 9, wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate', 'cheatHouse', 'jeweller'], hints: NEWS }); await pause(200); await p.getByRole('button', { name: 'Старый город' }).press('Enter'); await pause(1100)
      { const now = await first(); check('пропустил Меняльный ряд: подсказка зовёт, остальное не ждёт', now.wait === 0 && now.play && now.says.startsWith('У тебя 9 свечей. Зажги Меняльный ряд: он обновляет карты.'), now) } await p.locator('.hint-ok').click(); await pause(400); check('«Понятно» убирает её насовсем', !(await seen('.hint.on')) && (await run<string[]>('g.profile.hints')).includes('oldCity:renew'))
      await profile({ candles: 9, wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate', 'changers'] }); await open(''); await profile({ candles: 9, wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate', 'changers'] }); await pause(200)
      await p.getByRole('button', { name: 'Старый город' }).click(); await pause(500)
      { const dark = await p.evaluate(() => [...document.querySelectorAll('.home.dark')].filter((e) => { const m = e.querySelector('.home-mark'); return m && getComputedStyle(m).display !== 'none' }).length), names = await many('.home-name'), lit = await many('.home:not(.dark)'); check('у тёмных домов нет ни имени, ни значка', !dark && names === lit, [dark, names, lit]) }
      const can = await many('.home.open:not(.poor)'), was = await run<number>('g.profile.lit.length'); check('свечей хватает хотя бы на один дом', can > 0)
      // Наведения хватает: гильдия показывает знамя, у вещей свои значки и фраза.
      await p.locator('.home[aria-label^="Дом шулеров"]').hover(); await pause(350); check('гильдия: герб, дело, шесть зданий, подарок и девиз', (await many('.tips.on .banner .formula')) === 1 && (await many('.tips.on .banner-houses .fig')) === 6 && (await many('.tips.on .guild-gift .fig')) === 1 && (await text('.tips.on')).includes('единицы'), await text('.tips.on'))
      // Мышь переходит на саму подсказку: та ждёт её, а здание под мышью рассказывает о себе вторым листком.
      { const onto = async (sel: string, n = 0) => { const a = await at(sel, n); await p.mouse.move(a.x, a.y, { steps: 16 }); await pause(900) }, open = () => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.tips.on')].map((e) => { const r = e.getBoundingClientRect(); return { says: e.innerText.replace(/\s+/g, ' '), l: r.left, r: r.right, demo: e.querySelectorAll('.demo').length } })), two = (all: Awaited<ReturnType<typeof open>>, name: string) => all.length === 2 && all[0]!.says.includes('Шулеры') && all[1]!.says.includes(name) && (all[1]!.l >= all[0]!.r || all[1]!.r <= all[0]!.l)
        await onto('.tips.on .banner-houses > span', 1); const house = await open(); check('навёл на здание в подсказке: она осталась, рядом рассказ о нём со сценкой', two(house, 'Дом кувырка') && house[1]!.demo === 1, house); await onto('.tips.on .guild-gift'); const gift = await open(); check('навёл на подарок: рассказ о кубике', two(gift, 'Подпиленный кубик'), gift)
        await onto('.tips.on .tip-title'); check('ушёл со здания, но не с подсказки: второй листок закрылся', (await open()).length === 1); await p.mouse.move(12, innerH() - 12, { steps: 8 }); await pause(700); check('ушёл с подсказки: всё закрылось', !(await open()).length, await open())
        await p.locator('.home[aria-label^="Дом шулеров"]').hover(); await pause(300); await p.locator('.home[aria-label^="Ювелир"]').hover(); await pause(350); check('перешёл на другой дом: говорит уже он', (await open()).length === 1 && (await open())[0]!.says.startsWith('Ювелир'), await open()) }
      await p.locator('.home[aria-label^="Дом шулеров"]').click(); await pause(300); { const a = await at('.slip .banner-houses > span', 4); await p.mouse.move(a.x, a.y, { steps: 6 }); await pause(700); const t = await p.evaluate(() => { const e = document.querySelector<HTMLElement>('.tips.on'), r = e?.getBoundingClientRect(), s = document.querySelector('.slip')!.getBoundingClientRect(); return e && r ? { says: e.innerText, aside: r.left >= s.right || r.right <= s.left } : null }); check('в листке с кнопкой здания рассказывают о себе так же, сбоку', !!t?.says.includes('Игорный дом') && t.aside, t) } await p.keyboard.press('Escape'); await pause(300)
      await p.locator('.home[aria-label^="Ювелир"]').hover(); await pause(350); check('амулеты: у каждого значки и фраза', (await many('.tips.on .gain .formula')) === 5 && (await many('.tips.on .gain .card-text')) === 5 && !(await many('.tips.on .tip-foot')) && !/продаёт|приходят|Горит|Не хватает/.test(await text('.tips.on')), await text('.tips.on'))
      await p.locator('.home[aria-label^="Ювелир"]').click(); await pause(250); check('щелчок оставляет рассказ и даёт кнопку', (await many('.slip .gain')) === 5 && (await many('.slip .plate')) === 1); await p.locator('.slip .plate').click(); await pause(700); check('дом зажжён', (await run<number>('g.profile.lit.length')) === was + 1)
      const told = () => p.evaluate(() => { const e = document.querySelector<HTMLElement>('.city-told.on'), r = e?.getBoundingClientRect(); return e && r ? { says: e.querySelector('b')!.textContent, pics: e.querySelectorAll('.told-pics > *').length, inside: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight, mouse: getComputedStyle(e).pointerEvents } : null })
      await pause(700); { const t = await told(); check('дом коротко говорит, что открыл, и показывает это', t?.says === 'Открыто 5 амулетов' && t.pics === 5 && t.inside && t.mouse === 'none', t) }
      await p.locator('.home[aria-label^="Дом шулеров"]').click(); await pause(250); check('щелчок по другому дому убирает листок', !(await told())); await p.locator('.slip .plate').click(); await pause(1400); { const t = await told(); check('новая гильдия названа сразу, её герб рядом', t?.says === 'Открыта гильдия Шулеры' && t.pics === 1 && t.inside, t) } await pause(3700); check('листок уходит сам', !(await told()))
      await p.locator('.city-bar .plate').click(); await pause(600); check('две земли: есть из чего выбирать, сборы открыты', await seen('.setup.on')); check('закрытая земля одна и без имени', (await many('.land.shut')) === 1 && /^Победи/.test(await text('.land.shut .land-tag')))
      check('показаны только открытые гильдии', (await many('.banner')) === (await run<number>("2 + g.profile.lit.filter((x) => /House$/.test(x) && !['iceHouse'].includes(x)).length"))); for (const i of [0, 1]) await p.locator('.setup .banner').nth(i).click(); await p.getByRole('button', { name: 'Начать' }).click(); await pause(700); check('забег начался', (await run('r && r.round')) === 1 && !(await many('.setup.on')))
      // Через секунду приходит карточка о подарках гильдий, и Esc закрыл бы её, а не открыл меню.
      await p.locator('.news.on .plate').waitFor({ timeout: 3000 }).then(async () => { await pause(750); await p.locator('.news.on .plate').click(); await pause(500) }, () => {})
      await p.keyboard.press('Escape'); await pause(300); await p.getByRole('button', { name: 'Клавиши' }).click(); await pause(400); { const rows = await p.evaluate(() => [...document.querySelectorAll('.keys dt')].map((e) => e.textContent)), says = await p.evaluate(() => [...document.querySelectorAll('.keys dd')].map((e) => e.textContent!)); check('строка «Клавиши» в паузе открывает всю таблицу', rows.join() === 'Пробел,R,123,Z,Tab,E,F,P,Esc' && says.every((x) => /^[А-ЯЁ][а-яё]+(ет|ит|ют|ают) /.test(x)), [rows, says]) } await p.keyboard.press('Escape'); await pause(300); await p.keyboard.press('Escape'); await pause(300)
      await open(''); await profile({ wins: {}, lit: ['lampSquare'], runs: 1 }); await pause(150); await p.getByRole('button', { name: 'Играть' }).click(); await pause(700); check('выбирать не из чего: забег начинается сразу', (await run('r && r.land')) === 'suburb' && !(await many('.setup.on')))
      await p.keyboard.press('Escape'); await pause(300); await p.getByRole('button', { name: 'Настройки' }).click(); await pause(300); await p.getByRole('button', { name: 'Пройти уроки заново' }).click(); await pause(300); await p.getByRole('button', { name: 'Начать уроки' }).click(); await pause(700); check('уроки начинаются заново, меню закрыто, игра не на паузе', (await run('r.lesson')) === 'throw' && !(await many('.menu')) && !(await run('g.paused')))
      await p.keyboard.press('Escape'); await pause(300); await p.getByRole('button', { name: 'Настройки' }).click(); await pause(300); check('клавиши: в уроке только те, что уже что-то делают', await (async () => { await p.getByRole('button', { name: 'Показать' }).click(); await pause(350); const caps = await p.evaluate(() => [...document.querySelectorAll('.keys dt')].map((e) => e.textContent).join()); await p.keyboard.press('Escape'); await pause(350); return caps === 'Пробел,R,E,Esc' })()); check('строки «Меньше движения» нет', !(await text('.settings')).includes('движения')); check('в настройках две скорости', (await p.evaluate(() => [...document.querySelectorAll('.speeds button')].map((e) => e.textContent).join())) === 'Обычная,Быстрая'); await p.getByRole('button', { name: 'Начать с чистого листа' }).click(); await pause(300); check('чистый лист спрашивает', await p.getByRole('button', { name: 'Стереть всё' }).isVisible())
      // Скорость чистый лист не стирает, а часть с уроками могла включить быструю.
      await p.evaluate("localStorage.setItem('kosti.settings', JSON.stringify({ speed: 1, music: 0, sfx: 0 }))"); await p.getByRole('button', { name: 'Стереть всё' }).click(); await p.waitForLoadState('load'); await ready(); await pause(300); check('профиль и забег стёрты', (await run('!r && !g.profile.runs && !g.profile.lessons.length')) && (await many('.title-menu .plate')) === 1)
      await p.getByRole('button', { name: 'Настройки' }).click(); await pause(300); check('новичку настройки о скорости не говорят', (await seen('.settings')) && !(await many('.speeds'))); await p.keyboard.press('Escape'); await pause(300)
      // Кнопка скорости приезжает в задаче урока «Порядок». К первому своему городу игрок её знает, и на столе там ничего нового нет, а «Пропустить» ждёт второй игры.
      await profile({ wins: {}, lit: ['lampSquare'], runs: 0 }); await run("g.startLesson('house')"); await pause(500); check('в первых уроках кнопки скорости нет', !(await seen('.knob[aria-label=Скорость]'))); await run("g.startRun({ land: 'suburb', guilds: ['smith', 'mirror'] })"); await pause(900)
      { const tickets = await p.evaluate(() => [...document.querySelectorAll('.desk .ticket')].map((e) => e.textContent).join()); check('первый город: кнопка скорости на месте, и на столе ничего нового', (await seen('.knob[aria-label=Скорость]')) && tickets === '', tickets) }
      { const speed = () => p.evaluate(() => JSON.parse(localStorage.getItem('kosti.settings') ?? '{}').speed); await p.keyboard.press('KeyF'); const fast = await speed(); await p.keyboard.press('KeyF'); check('клавиша F уже работает', fast === 2 && (await speed()) === 1, fast) } check('«Пропустить» в первом раунде ещё нет', (await many('.box.in')) === 1 && !(await text('.box')).includes('Пропустить'))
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
