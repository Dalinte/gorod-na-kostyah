// Проверка интерфейса на настоящих состояниях: мышь, перетаскивание, клавиши. Печатает «да» или «НЕТ» на каждое ожидание.
//   npm run shot -- --steps tools/steps/ui-check.ts --wait 0
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { BUILDINGS } from '../../src/content/index.ts'
import { core } from '../../src/core/index.ts'
import { accountOf, type Account } from '../../src/ui/account.ts'
import { anyRun } from '../../tests/play.ts'

/** Сумма строк свитка вместе с остатком. */
const rowsOf = (a: Account) => a.shares.reduce((n, x) => n + x.amount, 0) + (a.rest?.amount ?? 0)

export default async (first: Page) => {
  const base = new URL(first.url()).origin, bad: string[] = []
  let count = 0
  const check = (what: string, ok: unknown, more: unknown = '') => { count++; if (!ok) { bad.push(what); console.log('НЕТ', what, more) } }
  const open = async (p: Page, state: string) => { p.setDefaultTimeout(12000); await p.goto(`${base}/?state=${state}`, { timeout: 30000 }); await p.waitForFunction('window.ready === true', undefined, { timeout: 30000 }); await p.waitForTimeout(600) }
  const run = <T,>(p: Page, code: string) => p.evaluate(`(() => { const g = window.game, r = g.run; return ${code} })()`) as Promise<T>
  /** Бесконечная анимация CSS заставляет браузер собирать страницу без остановки и отнимает кадр у сцены. Мерцанием на столе ведает src/ui/pulse.ts. */
  const endless = (p: Page) => p.evaluate(() => document.getAnimations().filter((a) => a.effect?.getTiming().iterations === Infinity).map((a) => (a as CSSAnimation).animationName))
  const free = (p: Page) => p.waitForFunction('!window.game.busy', undefined, { timeout: 9000 })
  const at = async (p: Page, sel: string, n = 0) => { const b = (await p.locator(sel).nth(n).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
  /** Ждём, пока вещи встанут на места: под нагрузкой переход длится дольше. */
  const still = async (p: Page, sel: string) => { let was = ''; for (let i = 0; i < 40; i++) { const now = await p.evaluate((q) => [...document.querySelectorAll(q)].map((e) => Math.round(e.getBoundingClientRect().x)).join(), sel); if (now === was && now && new Set(now.split(',')).size === now.split(',').length) return; was = now; await p.waitForTimeout(90) } }
  const drag = async (p: Page, from: { x: number; y: number }, to: { x: number; y: number }) => { await p.mouse.move(from.x, from.y); await p.mouse.down(); await p.mouse.move((from.x + to.x) / 2, from.y - 8, { steps: 4 }); await p.mouse.move(to.x, to.y, { steps: 4 }); await p.waitForTimeout(80); await p.mouse.up(); await p.waitForTimeout(260) }

  const tray = async (p: Page) => {
    await open(p, 'tray')
    await still(p, '.seat')
    { const list = await endless(p); check('на столе нет бесконечных анимаций', !list.length, list) }
    const ids = await run<number[]>(p, 'r.tray.map((t) => t.die)')
    const seat = (id: number) => p.locator(`.seat[data-die="${id}"]`), mid = async (id: number) => { const b = (await seat(id).boundingBox())!; return { x: b.x + b.width / 2, y: b.y + b.height / 2 } }
    // Трижды подряд последний кубик едет в начало: порядок каждый раз сдвигается по кругу.
    for (let turn = 1; turn <= 3; turn++) {
      const was = await run<number[]>(p, 'r.tray.map((t) => t.die)'), last = was.at(-1)!
      const a = await mid(last), b = await mid(was[0]!)
      await drag(p, a, b); await still(p, '.seat')
      const now = await run<number[]>(p, 'r.tray.map((t) => t.die)')
      check(`перетаскивание ${turn}: последний стал первым, остальные сдвинулись`, now.join() === [last, ...was.slice(0, -1)].join(), [was, now, Math.round(a.x), Math.round(b.x)])
    }
    await seat(ids[1]!).click(); await seat(ids[2]!).click()
    check('щелчок после перетаскивания выбирает кубик', (await p.locator('.seat.chosen').count()) === 2)
    await p.mouse.click(...(Object.values(await mid(ids[0]!)) as [number, number]), { button: 'right' })
    check('правая кнопка снимает выбор', (await p.locator('.seat.chosen').count()) === 0)
    const left = await run<number>(p, 'r.rerollsLeft')
    await p.keyboard.press('KeyR'); await p.waitForTimeout(120)
    check('R без выбора подсказывает', await p.locator('.oops.on').isVisible())
    await seat(ids[1]!).click(); await p.keyboard.press('KeyR'); await p.waitForTimeout(100)
    check('бросок занимает игру', await run(p, 'g.busy')); await free(p)
    check('переброс потрачен', (await run<number>(p, 'r.rerollsLeft')) === left - 1)
    check('после переброса выбор пуст', (await p.locator('.seat.chosen').count()) === 0)
    await p.keyboard.press('ArrowRight'); await p.keyboard.press('Enter')
    check('стрелка и Enter выбирают кубик', (await p.locator('.seat.chosen').count()) === 1)
    await p.keyboard.press('Escape'); check('Esc снимает выбор', (await p.locator('.seat.chosen').count()) === 0 && (await p.locator('.menu').count()) === 0)
    await p.keyboard.press('Tab'); await p.waitForTimeout(300); check('Tab открывает доску', await p.locator('.big').isVisible())
    await p.keyboard.press('Tab'); await p.waitForTimeout(400); check('Tab закрывает доску', (await p.locator('.big').count()) === 0)
    await p.keyboard.press('Escape'); await p.waitForTimeout(300); check('Esc ставит паузу и открывает меню', (await p.locator('.menu').isVisible()) && (await run(p, 'g.paused')))
    await p.keyboard.press('Escape'); await p.waitForTimeout(400); check('Esc закрывает меню и снимает паузу', (await p.locator('.menu').count()) === 0 && !(await run(p, 'g.paused')))
    await p.keyboard.press('KeyP'); await p.waitForTimeout(250); check('P показывает знак паузы', await p.locator('.frozen.on').isVisible()); await p.keyboard.press('KeyP')
    const speed = await p.locator('.speed').textContent(); await p.keyboard.press('KeyF'); check('F меняет скорость', (await p.locator('.speed').textContent()) !== speed); await p.keyboard.press('KeyF')
    const forecast = await run<number>(p, 'g.forecast().total'), had = await run<number>(p, 'r.gathered')
    await p.keyboard.press('Space'); await p.waitForTimeout(300); check('пробел запускает', await run(p, 'g.busy')); check('кубик выехал из лотка', (await p.locator('.seat.away').count()) > 0)
    await p.keyboard.press('Space'); await free(p)
    const got = async () => Number((await p.locator('.got').textContent())!.replace(/\D/g, ''))
    for (let i = 0; i < 30 && (await got()) !== had + forecast; i++) await p.waitForTimeout(100)
    check('счёты показали прогноз запуска', (await got()) === had + forecast, [had, forecast, await got()])
    check('рамка фокуса ушла с кубиков', !(await p.evaluate(() => !!document.activeElement?.closest('.seat'))))
    check('кубики вернулись в лоток', (await p.locator('.seat.away').count()) === 0 && (await p.locator('.seat').count()) > 0)
  }
  const build = async (p: Page) => {
    await open(p, 'build')
    const charms = await run<string[]>(p, 'r.amulets.map((a) => a.id)')
    await drag(p, await at(p, '.charm', 0), await at(p, '.charm', 2))
    check('амулет переехал', (await run<string[]>(p, 'r.amulets.map((a) => a.id)')).join() === [charms[1], charms[2], charms[0], ...charms.slice(3)].join())
    await p.locator('.charm').nth(0).click(); await p.waitForTimeout(200); check('щелчок по амулету предлагает продажу', await p.locator('.slip').isVisible())
    const purse = await run<number>(p, 'r.coins'); await p.locator('.slip .patch').click(); await p.waitForTimeout(200)
    check('амулет продан', (await run<number>(p, 'r.amulets.length')) === charms.length - 1 && (await run<number>(p, 'r.coins')) > purse)
    await p.keyboard.press('KeyZ'); await p.waitForTimeout(200); check('Z возвращает амулет', (await run<number>(p, 'r.amulets.length')) === charms.length)
    await p.keyboard.press('Space'); await p.waitForTimeout(120); check('бросок ждёт карту', (await run(p, 'r.phase')) === 'build' && (await p.locator('.oops.on').isVisible()))
    await p.keyboard.press('Digit1'); await p.waitForTimeout(120); check('1 берёт здание в руку', (await run(p, 'g.hand.kind')) === 'offer')
    await p.waitForTimeout(250)
    const over = await p.evaluate(() => document.querySelector('.aim-note')!.getBoundingClientRect().bottom < innerHeight * 0.2)
    check('надпись о месте висит наверху и не закрывает нижний ряд клеток', over && (await p.locator('.aim-note.on').isVisible()) && !(await p.locator('.box-tools.away').evaluate((e) => Number(getComputedStyle(e).opacity) > 0.1)))
    await p.keyboard.press('Escape'); await p.waitForTimeout(120); check('Esc возвращает карту', (await run(p, 'g.hand.kind')) === 'empty' && (await p.locator('.menu').count()) === 0)
    const house = await run<{ id: number; x: number; y: number }>(p, '(() => { const b = r.board.buildings[0], q = window.scene.place({ building: b.id }); return { id: b.id, x: q.x + (q.w ?? 0) / 2, y: q.y + (q.h ?? 0) * 0.6 } })()')
    await p.mouse.move(house.x - 6, house.y); await p.mouse.move(house.x, house.y, { steps: 3 }); await p.waitForTimeout(350); check('наведение на здание показывает подсказку', await p.locator('.tips.on').isVisible())
    await p.mouse.click(house.x, house.y); await p.waitForTimeout(250); check('щелчок по зданию предлагает перенести и снести', (await p.locator('.slip .patch').count()) === 2)
    if (await p.locator('.slip .patch').count()) { await p.locator('.slip .patch').nth(1).click(); await p.waitForTimeout(250); check('здание снесено', !(await run<number[]>(p, 'r.board.buildings.map((b) => b.id)')).includes(house.id)) }
    await p.locator('.box-tools .patch').last().click(); await p.waitForTimeout(500); check('отказ закрывает коробку', !(await p.locator('.box.in').count()))
    // Начало забега: редкое здание предупреждает, что бывает одно, а могил, которые никто не считает, не видно.
    await open(p, 'start'); await p.waitForTimeout(500)
    const cards = await run<{ kind: string; def: string; level: number }[]>(p, 'r.offers'), notes = await p.locator('.card').evaluateAll((l) => l.map((e) => e.textContent!)), lone = cards.map((c, i) => [c, notes[i]!] as const).filter(([c]) => c.kind === 'building' && c.level === 1 && BUILDINGS.find((b) => b.id === c.def)!.rarity !== 'common')
    check('редкое здание предупреждает, что бывает одно', lone.length > 0 && lone.every(([, text]) => text.includes('В городе бывает одно')), notes); check('могил, которые никто не считает, не видно', !(await p.locator('.res-grave').isVisible()))
  }
  const shop = async (p: Page) => {
    await open(p, 'shop')
    const had = await run<{ coins: number; amulets: number }>(p, '({ coins: r.coins, amulets: r.amulets.length })')
    check('товаров столько же, сколько в лавке', (await p.locator('.ware').count()) === (await run<number>(p, 'r.shop.items.length')))
    const cheap = await run<number>(p, 'r.shop.items.findIndex((x, i) => x.kind === "decree" && g.price({ item: i }) <= r.coins)')
    if (cheap >= 0) { await p.locator('.ware').nth(cheap).click(); await p.waitForTimeout(300); check('указ куплен', (await run<number>(p, 'r.coins')) < had.coins && (await p.locator('.ware.sold').count()) >= 1); await p.keyboard.press('KeyZ'); await p.waitForTimeout(200); check('Z отменяет покупку', (await run<number>(p, 'r.coins')) === had.coins) }
    await p.locator('.smith').nth(1).click(); await p.waitForTimeout(350); check('Гравёр просит кубик', (await p.locator('.pick-die').count()) === (await run<number>(p, 'r.dice.length')))
    await p.locator('.pick-die').nth(1).click(); await p.locator('.pick-face').nth(0).click(); await p.locator('.chooser .plate').click(); await p.waitForTimeout(400)
    check('грань вырезана', (await run<number>(p, 'r.shop.servicesUsed.length')) > 0, await run(p, 'r.shop.servicesUsed'))
    await p.locator('.smith').nth(0).click(); await p.waitForTimeout(350); { const gains = await p.evaluate(() => [...document.querySelectorAll('.pick-house')].map((e) => { const m = e.querySelector('.pick-gain b')?.textContent?.replace(/\s/g, '').split('→').map(Number); return m ? m[1]! - m[0]! : e.querySelector('.pick-gain') ? 0 : -1 })); check('Зодчий показывает примерку, лучшие первыми', gains.some((g) => g > 0) && gains.every((g, i) => !i || gains[i - 1]! >= g), gains) }
    check('Зодчий просит здание', (await p.locator('.pick-house').count()) === (await run<number>(p, 'r.board.buildings.length'))); await p.keyboard.press('Escape'); await p.waitForTimeout(350)
    await p.keyboard.press('Space'); await p.waitForTimeout(500); check('пробел уводит из лавки', (await run(p, 'r.phase')) !== 'shop')
    // Второй забег: мастера приходят по одному, с третьего все на месте. Профиль и номер раунда подменяем.
    const counter = async (runs: number, round: number) => {
      await p.evaluate(([n, r]) => { const g = (window as unknown as { game: { profile: object; run: object; setProfile(x: object): void; emit(e: string, v: unknown): void } }).game; g.setProfile({ ...g.profile, tutorial: 'done', runs: n, hints: ['architect', 'mason', 'engraver', ...['wax', 'joiner', 'buyer'].slice(0, (r as number) - 1)] }); g.run = { ...g.run, round: r }; g.emit('state', { run: g.run, events: [{ e: 'shopOpened' }] }) }, [runs, round])
      return p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.smith')].map((e) => e.dataset.id + (e.classList.contains('comes') ? '+' : '')).join())
    }
    await open(p, 'shop')
    for (const [runs, round, who] of [[1, 1, 'architect,engraver,mason,wax+'], [1, 2, 'architect,engraver,mason,wax,joiner+'], [1, 3, 'architect,engraver,mason,wax,joiner,buyer+'], [1, 4, 'architect,engraver,mason,wax,joiner,buyer'], [2, 1, 'architect,engraver,mason,wax,joiner,buyer']] as const) { const now = await counter(runs, round); check(`забег ${runs + 1}, лавка ${round}: ${who}`, now === who, now) }
    await open(p, 'reward'); await p.keyboard.press('Space'); await p.waitForTimeout(200); check('пробел не уводит мимо награды', (await run<number>(p, 'r.rewards.length')) === 1 && (await p.locator('.reward.on').isVisible())); await p.locator('.gift').first().click(); await p.waitForTimeout(400); check('награда взята, открылась лавка', (await run<number>(p, 'r.rewards.length')) === 0 && (await p.locator('.shop.on').isVisible()))
    await open(p, 'roads'); check('вывески называют саму дань', await p.evaluate(() => { const g = (window as unknown as { game: { run: { round: number; roads: string[] }; tribute(n: number, r: string): number } }).game; return [...document.querySelectorAll('.sign-tribute b')].map((e) => Number(e.textContent!.replace(/\D/g, ''))).join() === g.run.roads.map((r) => g.tribute(g.run.round + 1, r)).join() }))
    await p.keyboard.press('Digit2'); await p.waitForTimeout(400); check('2 выбирает дорогу', (await run(p, 'r.phase')) === 'build' && (await run(p, 'r.road')) !== null)
    await p.goto(`${base}/?fixture=launch-rich`, { timeout: 30000 }); await p.waitForFunction('window.ready === true', undefined, { timeout: 30000 }); await p.waitForTimeout(700)
    const turned = p.locator('.tag.turned').first(); check('на бирке видно, какой грань была и какой станет', (await turned.locator('.pip').count()) === 2)
    const spot = (await turned.boundingBox())!; await p.mouse.move(spot.x + 4, spot.y + 4); await p.mouse.move(spot.x + spot.width / 2, spot.y + spot.height / 2, { steps: 3 }); await p.waitForTimeout(500); check('наведение называет, кто её перерисует', /перерису(ет|ют) .+ в .+/.test((await p.locator('.tips.on').textContent().catch(() => '')) ?? '')); await p.screenshot({ path: '.shots/ui-turned.png' })
    await p.keyboard.press('KeyR'); await p.waitForTimeout(250); check('пояснение уходит, когда игрок что-то сделал', !(await p.locator('.tips.on').count()))
    // Последний запуск проигран: итоги ждут большой кнопки, а на счётах видно, сколько не хватило.
    await open(p, 'tray'); await p.evaluate(() => { const g = (window as unknown as { game: { run: object; emit(e: string, v: unknown): void; send(c: object): void } }).game; g.run = { ...g.run, launchesLeft: 1, tribute: 9_999_999 }; g.emit('state', { run: g.run, events: [] }); g.send({ type: 'launch' }) }); await p.waitForTimeout(500); await p.keyboard.press('Space'); await free(p); await p.waitForTimeout(500)
    check('после проигранного запуска итоги ждут', (await run(p, 'r.phase')) === 'lost' && !(await p.locator('.end.on').count()) && (await p.locator('.go').textContent())!.startsWith('К итогам')); check('на счётах видно, сколько не хватило', /^Не хватило \d/.test((await p.locator('.abacus-stamp.on').textContent()) ?? '')); await p.screenshot({ path: '.shots/ui-lost-last.png' })
    await p.keyboard.press('Space'); await p.waitForTimeout(500); check('кнопка «К итогам» открывает их', await p.locator('.end.on').isVisible())
    await open(p, 'lost'); check('итог назван', (await p.locator('.end h1').textContent()) === 'Дань не собрана'); await p.getByRole('button', { name: 'В старый город' }).click(); await p.waitForTimeout(600); check('после итога открыт старый город', await p.locator('.oldcity.on').isVisible())
    const can = await p.locator('.home.open:not(.poor)').count(); check('свечей хватает хотя бы на один дом', can > 0)
    if (can) { const lit = await run<number>(p, 'g.profile.lit.length'); await p.locator('.home.open:not(.poor)').first().click(); await p.locator('.slip .plate').click(); await p.waitForTimeout(700); await p.screenshot({ path: '.shots/ui-lighting.png' }); check('дом зажжён', (await run<number>(p, 'g.profile.lit.length')) === lit + 1) }
    await p.getByRole('button', { name: 'Собраться в забег' }).click(); await p.waitForTimeout(400); check('сборы открыты', await p.locator('.setup.on').isVisible())
    { const won = await run<boolean>(p, 'Object.keys(g.profile.wins).length > 0'), crests = await p.locator('.crest-pick:not(.shut)').count(), why = (await p.locator('.guild-why').textContent())!; check('ступени видны только после победы', won || !(await p.locator('.stairs').isVisible())); check('сборы говорят, кто откроет третью гильдию', crests > 2 || why.includes('Третью гильдию откроет'), [crests, why]) }
    await p.getByRole('button', { name: 'Начать забег' }).click(); await p.waitForTimeout(700); check('забег начался', (await run(p, 'r && r.round')) === 1 && !(await p.locator('.setup.on').count()))
  }
  /** Первый забег: подсказка обучения не закрывает ни кубики, ни плашку над картами. */
  const lesson = async (p: Page) => {
    p.setDefaultTimeout(12000)
    await p.goto(`${base}/`, { timeout: 30000 }); await p.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
    await p.getByRole('button', { name: 'Начать игру' }).click(); await p.waitForTimeout(500)
    const apart = (a: string, b: string) => p.evaluate(([x, y]) => { const p = document.querySelector(x!)?.getBoundingClientRect(), q = document.querySelector(y!)?.getBoundingClientRect(); return !!p && !!q && (p.right <= q.left || q.right <= p.left || p.bottom <= q.top || q.bottom <= p.top) }, [a, b])
    // Сам кубик занимает место над нижней кромкой своего места: касание кромки ещё не закрывает его.
    const clear = () => p.evaluate(() => { const a = document.querySelector('.hint')!.getBoundingClientRect(); return [...document.querySelectorAll('.seat')].every((el) => { const b = el.getBoundingClientRect(), w = Math.min(a.right, b.right) - Math.max(a.left, b.left), h = Math.min(a.bottom, b.bottom - 14) - Math.max(a.top, b.top); return w <= 0 || h <= 0 || (w * h) / (b.width * b.height) < 0.03 }) })
    const hint = async (text: string) => { await p.locator('.hint.on', { hasText: text }).waitFor({ timeout: 9000 }); await p.waitForTimeout(260) }
    await hint('Брось кубики'); check('подсказка о броске не закрывает кубики', await clear())
    { const list = await endless(p), seen = new Set<string>(); for (let i = 0; i < 8; i++) { seen.add(await p.evaluate(() => document.querySelector<HTMLElement>('.spot.on')?.style.getPropertyValue('--pulse') ?? '')); await p.waitForTimeout(120) } check('рамка подсказки мерцает по часам, а не бесконечной анимацией', !list.length && seen.size > 3 && !seen.has(''), [list, ...seen]) }
    await p.keyboard.press('Space'); await free(p); await hint('Выбери остальные'); check('подсказка о перебросе не закрывает кубики и комбинацию', (await clear()) && (await apart('.hint', '.tray-combo')))
    for (const n of [2, 3, 4]) await p.locator('.seat').nth(n).click()
    await p.keyboard.press('KeyR'); await free(p); await hint('Запусти'); check('подсказка о запуске не закрывает кубики', await clear())
    await p.keyboard.press('Space'); await p.waitForTimeout(400); await p.keyboard.press('Space'); await free(p)
    check('рамка фокуса ушла с кубиков после запуска', !(await p.evaluate(() => !!document.activeElement?.closest('.seat'))))
    // Рассказы без действия закрываем по одному, пока очередь не дойдёт до карт.
    for (let i = 0; i < 8 && !(await p.locator('.hint.on', { hasText: 'Возьми Кузницу' }).count()); i++) { const ok = p.locator('.hint.on .hint-ok'); if (await ok.count()) await ok.click(); await p.waitForTimeout(600) }
    await hint('Возьми Кузницу'); check('подсказка о картах не закрывает плашку', await apart('.hint', '.box-tools')); await p.screenshot({ path: '.shots/ui-lesson-offers.png' })
    await p.keyboard.press('Digit1'); await p.waitForTimeout(350); check('и с картой в руке не закрывает', (await apart('.hint', '.aim-note')) && (await p.locator('.aim-note.on').isVisible())); await p.screenshot({ path: '.shots/ui-lesson-hand.png' })
  }
  // Разбор запуска складывается ровно в те числа, которые посчитала казна. Браузер для этого не нужен.
  for (const name of ['simple', 'rich', 'crowd', 'rare', 'wave2']) {
    const tape = JSON.parse(readFileSync(`tests/fixtures/launch-${name}.json`, 'utf8')), a = accountOf(tape.before, tape.events, tape.after)
    const sum = a ? rowsOf(a) : 0, dice = a ? a.loads.reduce((n, d) => n + d.pays, 0) + a.twins.points + a.direct : 0
    const mult = a ? a.steps.reduce((m, s) => (s.how === 'mul' ? Math.floor(m * s.amount) : m + s.amount), a.combo.mult) : 0
    check(`разбор ${name}: очки и множитель сходятся с казной`, a && sum === a.sum && dice === a.sum && Math.abs(mult - a.mult) < 0.02, a && [sum, dice, a.sum, mult, a.mult])
  }
  // То же на случайных забегах: строки свитка складываются ровно в сумму казны, что бы ни случилось по дороге.
  let launches = 0, wrong = 0
  for (let i = 0; i < 120; i++) anyRun(`свиток-${i}`, (before, command) => {
    const done = command.type === 'launch' ? core.apply(before, command) : null, a = done?.ok ? accountOf(before, done.events, done.state) : null
    if (a) { launches++; if (rowsOf(a) !== a.sum) wrong++ }
  }, i % 2 ? 6 : 0)
  check(`свиток сходится в случайных забегах, запусков ${launches}`, launches > 300 && !wrong, wrong)
  // Прогрев не отнимает сеть у заставки: картины игры едут, только когда она уже открылась.
  const fresh = await first.context().browser()!.newPage({ viewport: { width: 1366, height: 768 } })
  await fresh.goto(base + '/', { timeout: 30000 }); await fresh.waitForFunction('window.opened === true', undefined, { timeout: 30000 }); await fresh.waitForTimeout(3200)
  const came = await fresh.evaluate(() => { const at = (name: string) => performance.getEntriesByType('resource').find((e) => e.name.includes(name)) as PerformanceResourceTiming | undefined; return { title: Math.round(at('/ui/title')?.responseEnd ?? -1), props: Math.round(at('/ui/props')?.startTime ?? -1), box: Math.round(at('/ui/offerbox')?.startTime ?? -1) } })
  check('прогрев ждёт, пока откроется заставка', came.title > 0 && came.box > came.title && came.props > came.title, came); await fresh.close()
  // Две вкладки разом: больше сцен на одной видеокарте только мешают друг другу.
  const second = await first.context().browser()!.newPage({ viewport: { width: 1920, height: 1080 } })
  second.on('pageerror', (e) => bad.push('Ошибка: ' + e.message)); second.on('console', (m) => { if (m.type() === 'error') bad.push(m.text()) })
  const safe = async (name: string, job: Promise<void>, p: Page) => { try { await job } catch (e) { bad.push(name); console.log('НЕТ', name, String(e).split('\n').slice(0, 4).join(' ')); await p.screenshot({ path: `.shots/ui-check-${name}.png` }) } }
  await Promise.all([safe('tray', tray(first), first), safe('build', build(second), second)])
  await Promise.all([safe('shop', shop(first), first), safe('lesson', lesson(second), second)])
  console.log(bad.length ? `Не сошлось: ${bad.length} из ${count}` : `Всё сошлось: ${count}`)
  if (bad.length) throw new Error(bad.join('; '))
}
