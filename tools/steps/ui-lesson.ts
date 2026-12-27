// Обучение щелчками: на каждом шаге сверяет, что видно на столе и какая подсказка говорит, и снимает кадр .shots/lesson-<шаг>-<ширина>.png.
//   npm run shot -- --size 1366x768 --steps tools/steps/ui-lesson.ts --wait 0        весь урок, около двух минут
//   PART=path только путь новичка, PART=cases только редкие случаи: они короче и помещаются в heavy --quick
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { TUTORIAL, TUTORIAL_RUN } from '../../src/content/tutorial.ts'
import { core } from '../../src/core/index.ts'
import type { Command, RunState } from '../../src/core/types.ts'
import { anyRun } from '../../tests/play.ts'

/** Бросок, в котором Портретист перерисует доехавший кубик. Ищем среди случайных забегов: числа баланса меняются, запись устарела бы. */
function painted(): RunState | null {
  let found: RunState | null = null
  for (let i = 0; i < 160 && !found; i++) anyRun(`face-${i}`, (before, command) => {
    if (found || command.type !== 'launch' || before.round > 4 || before.tray.length > 6 || core.rulesOf(before).hideForecast) return
    const f = core.forecast(before), hit = f.events.find((e) => e.e === 'face' && e.source.by === 'building' && f.runners.find((r) => r.runner === e.runner)?.fate === 'arrived')
    if (hit?.e === 'face' && hit.source.by === 'building') { const id = hit.source.id; if (before.board.buildings.find((b) => b.id === id)?.def === 'portraitist') found = before }
  })
  return found
}

/** Обучение после второй взятой карты: строит ядро, поэтому редкие случаи не ждут, пока урок до них дойдёт. */
function middle(): RunState {
  let s = core.newRun({ land: TUTORIAL_RUN.land, step: 0, guilds: [TUTORIAL_RUN.guilds[0], TUTORIAL_RUN.guilds[1]], seed: TUTORIAL_RUN.seed, tutorial: true, unlocked: ['lampSquare'] }).state
  const go = (c: Command) => { const r = core.apply(s, c); if (!r.ok) throw new Error(`Ядро отказало: ${r.refusal}`); s = r.state }
  go({ type: 'roll' }); go({ type: 'reroll', dice: s.tray.slice(2).map((t) => t.die) }); go({ type: 'launch' }); go({ type: 'take', offer: 0, at: [3, 2] })
  go({ type: 'roll' }); go({ type: 'launch' }); go({ type: 'take', offer: 2 })
  return s
}

type G = { run: import('../../src/core/types.ts').RunState; busy: boolean; hand: { kind: string }; preview(c: object): { ok: boolean; after: number } }
const THINGS: Record<string, string> = {
  доска: '.dock.in, .knob[aria-label=Комбинации]', раунды: '.rounds', коробка: '.box.in', отказ: '.box.in .box-tools .patch', булыжники: '.res-stone', отмена: '.knob[aria-label=Отменить]',
  скорость: '.knob[aria-label=Скорость]', пауза: '.knob[aria-label=Пауза]', ход: '.res-boot', монеты: '.res-coin', крючки: '.hooks', испытание: '.trial',
}

export default async (p: Page) => {
  const width = p.viewportSize()!.width, bad: string[] = [], t0 = Date.now()
  let count = 0
  p.setDefaultTimeout(9000)
  const check = (what: string, ok: unknown, more: unknown = '') => { count++; if (!ok) { bad.push(what); console.log('НЕТ', what, more) } }
  const game = <T,>(f: (g: G) => T) => p.evaluate(`(${f.toString()})(window.game)`) as Promise<T>
  const idle = () => p.waitForFunction('!window.game.busy', undefined, { timeout: 20000 })
  const seen = () => p.evaluate((things) => Object.entries(things).filter(([, q]) => [...document.querySelectorAll(q)].some((e) => e.checkVisibility({ visibilityProperty: true }))).map(([name]) => name), THINGS)
  const hint = () => p.locator('.hint.on p').textContent({ timeout: 300 }).catch(() => null)
  const wait = (text: string) => p.locator('.hint.on', { hasText: text }).waitFor({ timeout: 9000 }).then(() => true, () => false)
  /** Дождаться, пока подсказка встанет: прошлый экран ещё закрывается, и её место меняется вместе с ним. */
  const still = async () => { let last = '', same = 0; for (let i = 0; i < 30 && same < 4; i++) { await p.waitForTimeout(250); const now = JSON.stringify(await p.locator('.hint.on').boundingBox().catch(() => null)); same = now === last && now !== 'null' ? same + 1 : 0; last = now } }
  // Подсказка показывает ту клетку, за которую сцена советует потянуть. Выгодного изгиба нет: стоит у середины улицы.
  const pulls = async (where: string, must = false) => {
    const ask = () => p.evaluate(() => (window as unknown as { scene: { place(what: string): { x: number; y: number; w: number; h: number } | null } }).scene.place('bend'))
    let pull = await ask(); for (let i = 0; i < 25 && !pull; i++) { await p.waitForTimeout(200); pull = await ask() }
    await p.waitForTimeout(400); const ring = await p.locator('.spot.on').boundingBox(); if (!pull) console.log(`${where}: выгодного изгиба сцена не нашла`)
    check(`${where}: рамка стоит у клетки, за которую тянуть`, !!ring && (pull ? Math.hypot(ring.x + ring.width / 2 - pull.x - pull.w / 2, ring.y + ring.height / 2 - pull.y - pull.h / 2) < 8 : !must), [pull, ring])
  }
  const frame = async (name: string) => { await p.waitForTimeout(520); await p.screenshot({ path: `.shots/lesson-${name}-${width}.png` }) }
  /** Шаг урока: подсказка, что на столе, кадр. */
  const step = async (name: string, says: string | null, expect: string[]) => {
    // Мышь в сторону: на кадре видно стол, а не всплывшее описание карты.
    await p.mouse.move(width * 0.36, width * 0.073)
    if (says) check(`${name}: подсказка «${says}»`, await wait(says), await hint())
    await p.waitForTimeout(480)
    // Подсказка стоит у своего предмета, а не через полстола от него.
    if (says) { const gap = await p.evaluate(() => { const b = document.querySelector('.hint.on')?.getBoundingClientRect(), r = document.querySelector('.spot.on')?.getBoundingClientRect(); return b && r ? Math.round(Math.max(r.left - b.right, b.left - r.right, r.top - b.bottom, b.top - r.bottom)) : null }); check(`${name}: подсказка рядом с предметом`, gap !== null && gap < width * 0.075, gap) }
    const now = await seen()
    check(`${name}: на столе ${expect.join(', ') || 'только лоток, счёты и меню'}`, now.join() === Object.keys(THINGS).filter((x) => expect.includes(x)).join(), now)
    await frame(name)
    return now
  }
  /** Перезагрузка посреди урока показывает тот же стол и ту же подсказку. */
  const reload = async (name: string) => {
    const was = await seen(), said = await hint()
    await p.reload(); await p.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
    await p.getByRole('button', { name: 'Продолжить забег' }).click(); await p.waitForTimeout(900)
    check(`${name}: после перезагрузки стол тот же`, (await seen()).join() === was.join(), [was, await seen()])
    check(`${name}: после перезагрузки подсказка та же`, (await hint()) === said, [said, await hint()])
  }
  /** Имена, цены и товары, которые закрывает подсказка. В лавке таких быть не должно. */
  const hidden = () => p.evaluate(() => { const b = document.querySelector('.hint.on')?.getBoundingClientRect(); if (!b) return []; return [...document.querySelectorAll('.smith .smith-tag, .ware-tag, .shop-side>*')].filter((e) => { const r = e.getBoundingClientRect(); return b.right > r.left + 3 && b.left < r.right - 3 && b.bottom > r.top + 3 && b.top < r.bottom - 3 }).map((e) => e.textContent!.slice(0, 24)) })
  const places = () => p.evaluate(() => [...document.querySelectorAll('.counter>*')].map((e) => Math.round(e.getBoundingClientRect().x)).join())
  const spot = (cell: readonly number[]) => p.evaluate((c) => { const r = (window as unknown as { scene: { place(w: object): { x: number; y: number; w: number; h: number } } }).scene.place({ cell: c }); return { x: r.x + r.w / 2, y: r.y + r.h - 3 } }, cell)
  /** Взять карту i: здание встаёт туда, где прогноз лучше. */
  const take = async (i: number, at?: readonly number[]) => {
    const kind = await p.evaluate((n) => (window as unknown as { game: G }).game.run.offers![n]!.kind, i)
    if (kind !== 'building') { await p.locator('.card').nth(i).click(); await p.waitForTimeout(500); return }
    const cell = at ?? await p.evaluate((n) => { const g = (window as unknown as { game: G }).game; let best = [0, 0], top = -1; for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) { const v = g.preview({ type: 'take', offer: n, at: [x, y] }); if (v.ok && v.after > top) { top = v.after; best = [x, y] } } return best }, i)
    await p.locator('.card').nth(i).click(); const s = await spot(cell)
    for (const dy of [0, 22, -20]) { await p.mouse.move(s.x - 25, s.y + dy); await p.mouse.move(s.x, s.y + dy, { steps: 3 }); await p.waitForTimeout(160); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(420); if ((await game((g) => g.hand.kind)) === 'empty') return }
  }
  const launch = async () => { await p.keyboard.press('Space'); await p.waitForTimeout(700); await p.keyboard.press('Space'); await idle(); await p.waitForTimeout(450) }
  const ok = async () => { await p.locator('.hint.on .hint-ok').click(); await p.waitForTimeout(420) }
  const promise = () => p.evaluate(() => (window as unknown as { game: { forecast(): { total: number } | null } }).game.forecast()?.total ?? 0)
  /** Послушаться подсказки о порядке: взять светящийся кубик и отнести его к золотой метке. Возвращает, во сколько раз вырос запуск. */
  let ordered = 0
  const reorder = async () => {
    const from = (await p.locator('.seat.lead').boundingBox())!, goal = (await p.locator('.tray-goal.on').boundingBox())!, was = await promise()
    const x = goal.x + goal.width / 2, y = from.y + from.height * 0.6
    await p.mouse.move(from.x + from.width / 2, y); await p.mouse.down(); await p.mouse.move((from.x + from.width / 2 + x) / 2, y - 8, { steps: 6 }); await p.mouse.move(x, y, { steps: 6 }); await p.waitForTimeout(120); await p.mouse.up(); await p.waitForTimeout(700)
    ordered = (await promise()) / Math.max(1, was)
    return ordered
  }
  /** Доиграть раунд до лавки: лучшая карта, бросок, запуск. */
  const finish = async () => {
    for (let i = 0; i < 24; i++) {
      await idle()
      const s = await game((g) => ({ phase: g.run.phase, offers: !!g.run.offers, rewards: g.run.rewards.length }))
      if (s.phase === 'shop' || s.phase === 'won' || s.phase === 'lost' || s.rewards) return s.phase
      const okay = p.locator('.hint.on .hint-ok')
      if (await okay.count()) { await okay.click({ timeout: 900 }).catch(() => {}); await p.waitForTimeout(350) }
      if (s.offers) await take(await p.evaluate(() => { const g = (window as unknown as { game: G }).game; let best = 0, top = -1; g.run.offers!.forEach((o, n) => { if (o.kind !== 'building') return; for (let y = 0; y < 6; y++) for (let x = 0; x < 9; x++) { const v = g.preview({ type: 'take', offer: n, at: [x, y] }); if (v.ok && v.after > top) { top = v.after; best = n } } }); return best }))
      else if (s.phase === 'tray') { await p.waitForTimeout(500); if ((await hint())?.startsWith('Порядок решает')) { await frame('15-порядок'); await reorder() } await launch() }
      else { await p.keyboard.press('Space'); await p.waitForTimeout(300); await idle() }
    }
    console.log('Застрял:', await game((g) => ({ phase: g.run.phase, round: g.run.round, launch: g.run.launch, offers: g.run.offers, hand: g.hand, houses: g.run.board.buildings.map((b) => b.def + b.cell.join()) })) , await hint()); await frame('застрял')
    return 'долго'
  }

  await p.waitForFunction('window.ready === true', undefined, { timeout: 30000 }); await p.evaluate(() => localStorage.clear()); await p.reload(); await p.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  await p.getByRole('button', { name: 'Начать игру' }).click(); await p.waitForTimeout(700)
  if (process.env.PART !== 'cases') await path()
  if (process.env.PART !== 'path') await cases()
  console.log(`${bad.length ? `Не сошлось: ${bad.length} из` : 'Урок сошёлся:'} ${count}, ${Math.round((Date.now() - t0) / 1000)} с`)
  if (bad.length) throw new Error(bad.join('; '))

  /** Путь новичка: от первого броска до третьего раунда. */
  async function path() {
    await step('01-начало', 'Брось кубики', [])
    await p.keyboard.press('Space'); await idle()
    await step('02-бросок', 'Две шестёрки', ['доска'])
    check('на доске нет строк с замком', (await p.locator('.dock .shut').count()) === 0 && (await p.locator('.dock .combo-row').count()) === 10 && await p.locator('.dock .combo-note').isVisible())
    for (const n of [2, 3, 4]) await p.locator('.seat').nth(n).click()
    await p.keyboard.press('KeyR'); await idle(); check('подсказка о запуске', await wait('Запусти кубики'))
    await launch()
    await step('03-казна', 'Казна складывает', ['доска'])
    check('одно приглашение за раз: пробел написан на «Понятно», большой кнопки нет', !(await p.locator('.go').isVisible()) && await p.locator('.hint-ok kbd').isVisible())
    await reload('03-казна')
    await p.keyboard.press('Space'); await step('04-раунды', 'За три запуска собери дань', ['доска', 'раунды'])
    await reload('04-раунды')
    await p.keyboard.press('Space'); await step('05-кузница', 'Возьми Кузницу', ['доска', 'раунды', 'коробка', 'булыжники'])
    await reload('05-кузница')
    // Первую карту ведём мышью прямо на улицу, как в любой карточной игре.
    const card = (await p.locator('.card').first().boundingBox())!, street = await spot([3, 2])
    await p.mouse.move(card.x + card.width / 2, card.y + card.height / 2); await p.mouse.down(); await p.mouse.move(card.x + card.width / 2 - 40, card.y - 60, { steps: 5 }); await p.mouse.move(street.x, street.y, { steps: 8 }); await p.waitForTimeout(200); await p.mouse.up(); await p.waitForTimeout(500)
    check('карту можно перетащить на улицу', (await game((g) => g.run.board.buildings.length)) === 1 && (await game((g) => g.hand.kind)) === 'empty'); if (await game((g) => !!g.run.offers)) await take(0, [3, 2])
    await step('06-отмена', 'Улица касается Кузницы', ['доска', 'раунды', 'булыжники', 'отмена'])
    await reload('06-отмена')
    await p.keyboard.press('Space'); await idle(); await step('07-скорость', null, ['доска', 'раунды', 'булыжники', 'отмена', 'скорость', 'пауза'])
    await reload('07-скорость')
    // Дань собрана: на счётах печать, стол молчит около секунды, карты приезжают после.
    await p.keyboard.press('Space'); await p.waitForTimeout(700); await p.keyboard.press('Space'); await idle(); await p.waitForTimeout(330)
    check('миг победы: печать на счётах', (await p.locator('.abacus-stamp.on').textContent().catch(() => '')) === 'Дань собрана'); check('миг победы: карты ещё едут', !(await seen()).includes('коробка')); await p.waitForTimeout(260); await p.screenshot({ path: `.shots/lesson-07-дань-собрана-${width}.png` })
    await step('08-вторые-карты', 'Наведи курсор на табличку казны', ['доска', 'раунды', 'коробка', 'булыжники', 'отмена', 'скорость', 'пауза'])
    // Разбор: наведение разворачивает свиток, числа в нём сходятся с запуском, подсказка о нём уходит.
    // Табличка весов уходит через три секунды, и бирка встаёт на своё место: ждём её, чтобы не целиться в движущуюся вещь.
    await p.waitForFunction(() => !document.querySelector('.scales:not([data-mode=off])')); await p.waitForTimeout(250)
    const tally = (await p.locator('.tally').boundingBox())!
    await p.mouse.move(tally.x + tally.width / 2 - 20, tally.y + tally.height / 2); await p.mouse.move(tally.x + tally.width / 2, tally.y + tally.height / 2, { steps: 3 }); await p.waitForTimeout(900)
    const total = await game((g) => g.run.stats.bestLaunch), text = ((await p.locator('.ledger').textContent()) ?? '').replace(/\s/g, '')
    check('наведение на казну разворачивает свиток', await p.locator('.ledger.open').isVisible())
    check('в свитке итог запуска, Кузница и комбинация', text.includes(String(total)) && text.includes('Кузница') && text.includes('Множитель'), [total, text.slice(0, 160)])
    check('строки свитка складываются в сумму кубиков', await p.evaluate(() => { const n = (e: Element) => Number(e.textContent!.replace(/\D/g, '')); return [...document.querySelectorAll('.ledger-help:not(.ledger-aid) li:not(.cap)>b')].reduce((s, e) => s + n(e), 0) === n(document.querySelector('.ledger header b')!) }))
    check('подсказка о свитке ушла', !(await hint())?.includes('Наведи курсор')); await frame('08-разбор')
    await p.mouse.move(width * 0.3, p.viewportSize()!.height * 0.62, { steps: 4 }); await p.waitForTimeout(700); check('свиток свернулся, когда мышь ушла', !(await p.locator('.ledger.open').count()))
    await p.keyboard.press('KeyE'); await p.waitForTimeout(700); check('E разворачивает свиток', await p.locator('.ledger.open').isVisible())
    await p.keyboard.press('Escape'); await p.waitForTimeout(350); check('Esc сворачивает свиток и не открывает паузу', !(await p.locator('.ledger.open').count()) && !(await p.locator('.menu').count()))
    // Мешок булыжников берётся одним щелчком: это вторая карта, после неё очередь изгиба.
    await take(2)
    const cards = await game((g) => !!g.run.offers)
    await step('09-изгиб', 'Потяни улицу', ['доска', 'раунды', ...(cards ? ['коробка'] : []), 'булыжники', 'отмена', 'скорость', 'пауза', 'ход'])
    await reload('09-изгиб')
    await pulls('в уроке')
    const a = await spot([1, 2]), b = await spot([1, 1])
    await p.mouse.move(a.x, a.y); await p.waitForTimeout(150); await p.mouse.down(); await p.mouse.move((a.x + b.x) / 2, (a.y + b.y) / 2, { steps: 5 }); await p.mouse.move(b.x, b.y, { steps: 5 }); await p.waitForTimeout(250); await p.mouse.up(); await p.waitForTimeout(700)
    check('улица изогнулась', await game((g) => g.run.board.streets[0]!.cells.some((c) => c[1] !== 2)))
    check('после изгиба подсказка ушла', !(await hint())?.includes('Потяни улицу') && (await p.evaluate(() => (window as unknown as { game: { profile: { hints: string[] } } }).game.profile.hints.includes('bend'))))
    check('разбор ждёт до следующего броска', await p.locator('.tally').isVisible())
    const first = await finish(); check('первый раунд пройден', first === 'shop', first)
    if (first === 'shop') {
      await step('10-лавка', 'Зодчий поднимает', ['доска', 'булыжники', 'отмена', 'скорость', 'пауза', 'ход', 'монеты', 'крючки'].filter((x) => x !== 'раунды'))
      check('за прилавком один Зодчий', (await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.smith')].map((e) => e.dataset.id).join())) === 'architect')
      await ok(); check('подсказка о покупке', await wait('Купи амулет')); await frame('11-полка')
      const ware = p.locator('.ware:not(.dear):not(:disabled)').first(); if (await ware.count()) { await ware.click(); await p.waitForTimeout(900); check('при одном амулете о порядке молчим', !(await hint())?.includes('Казна читает'), await hint()); await frame('12-амулет') }
      await p.keyboard.press('Space'); await p.waitForTimeout(600)
      const second = await finish(); check('второй раунд пройден', second === 'shop', second)
      if (second === 'shop') {
        await step('13-вторая-лавка', 'Каждый третий раунд', ['доска', 'булыжники', 'отмена', 'скорость', 'пауза', 'ход', 'монеты', 'крючки', 'испытание'])
        const who = () => p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.smith')].map((e) => e.dataset.id).join())
        check('правило испытания видно без наведения', (await p.locator('.trial-note p').textContent())!.includes('Запас хода'))
        check('пока вышел один Каменотёс', (await who()) === 'architect,mason', await who())
        await ok(); check('он говорит о себе', await wait('Каменотёс')); check('совет о нём не закрывает имён, цен и товаров', !(await hidden()).length, await hidden()); const stood = await places(); check('мест за прилавком шесть', stood.split(',').length === 6, stood); await frame('13-каменотёс'); await ok(); check('второй мастер ждал первого', await wait('Гравёр')); check('и вышел после него', (await who()) === 'architect,engraver,mason', await who()); check('никто не сдвинулся', (await places()) === stood, [stood, await places()]); check('совет о втором тоже ничего не закрывает', !(await hidden()).length, await hidden()); await frame('13-гравёр'); await ok()
        await p.keyboard.press('Space'); await p.waitForTimeout(700)
        await step('14-испытание', null, ['доска', 'раунды', ...((await game((g) => !!g.run.offers)) ? ['коробка', 'отказ'] : []), 'булыжники', 'отмена', 'скорость', 'пауза', 'ход', 'монеты', 'крючки', 'испытание'])
      }
  }
  console.log(ordered ? `подсказка о порядке пришла прямо в обучении, запуск вырос в ${ordered.toFixed(2)} раза` : 'в этом обучении переставлять было незачем')
  }

  /** Второй забег и редкие случаи: состояния подставляем сами. */
  async function cases() {
    const mid = middle()
    // Второй забег: за прилавком прибавляется по одному мастеру, и каждый говорит о себе. Лавку берём из записи состояний, профиль подменяем.
    const shop = JSON.parse(readFileSync('tests/fixtures/states.json', 'utf8')).shop, told = TUTORIAL.filter((s) => s.run === 1).map((s) => s.id)
    for (const [round, id, says] of [[1, 'wax', 'Мастер по воску'], [2, 'joiner', 'Краснодеревщик'], [3, 'buyer', 'Скупщик']] as const) {
      await p.evaluate(([run, hints]) => {
        const g = (window as unknown as { game: { profile: object; run: object; setProfile(x: object): void; emit(e: string, v: unknown): void } }).game
        g.setProfile({ ...g.profile, tutorial: 'done', runs: 1, hints }); g.run = run; g.emit('state', { run, events: [{ e: 'shopOpened' }] })
      }, [{ ...shop, round, tutorial: false }, [...told, 'offRoad', ...(round > 1 ? ['wax'] : []), ...(round > 2 ? ['joiner'] : [])]] as [object, string[]])
      check(`второй забег, лавка ${round}: подсказка о новом мастере`, await wait(says), await hint())
      const here = await p.evaluate(() => [...document.querySelectorAll<HTMLElement>('.smith')].map((e) => e.dataset.id)); check(`второй забег, лавка ${round}: пришёл только ${says}`, here.length === round + 3 && here.includes(id), here); await p.waitForTimeout(500); check(`второй забег, лавка ${round}: совет не на имени и цене`, !(await hidden()).length, await hidden())
      await frame(`${14 + round}-${says.split(' ').at(-1)!.toLowerCase()}`)
  }
  // Дальше состояния подставляем сами: редкие случаи, которых в уроке может не выпасть.
  const put = (run: unknown, except: string[], more: object = {}) => p.evaluate(([r, hints, x]) => {
    const w = window as unknown as { game: { profile: object; run: unknown; setProfile(x: object): void; emit(e: string, v: unknown): void }; scene: { show(r: unknown): void } }
    w.game.setProfile({ ...w.game.profile, hints, ...(x as object) }); w.game.run = r; w.scene.show(r); w.game.emit('state', { run: r, events: [{ e: 'test' }] })
  }, [run, TUTORIAL.map((s) => s.id).filter((id) => !except.includes(id)), more] as [unknown, string[], object])
  await put({ ...mid, stones: 0 }, ['bend'], { tutorial: 'new', runs: 0 }); await p.waitForTimeout(900); check('булыжников нет: об изгибе молчим', !(await hint())?.includes('Потяни улицу'), await hint())
  await put({ ...mid, stones: 1 }, ['bend'], { tutorial: 'new', runs: 0 }); check('есть один: подсказка об изгибе пришла', await wait('Потяни улицу'))
  // Прямая улица идёт мимо Кузницы: сцена знает, за что тянуть, и рамка стоит там, даже пока улица в руке.
    await put({ ...mid, stones: 5, offers: null, picksLeft: 0, board: { ...mid.board, streets: [{ id: 'main', cells: [0, 1, 2, 3, 4, 5, 6].map((x) => [x, 2]) }], buildings: mid.board.buildings.map((b) => ({ ...b, cell: [3, 1] })) } }, ['bend'], { tutorial: 'new', runs: 0 })
    await wait('Потяни улицу'); await pulls('Кузница в стороне', true); await frame('24-изгиб')
    const clear = await p.evaluate(() => { const w = window as unknown as { scene: { parts: { build: { shown: { to: [number, number] } } }; place(what: object): { x: number; y: number; w: number; h: number } } }, t = w.scene.place({ cell: w.scene.parts.build.shown.to }), b = document.querySelector('.hint.on')!.getBoundingClientRect(); return t.x + t.w < b.left || t.x > b.right || t.y + t.h < b.top || t.y > b.bottom }); check('подсказка не закрывает клетку, куда тянуть', clear)
    const grab = (await p.locator('.spot.on').boundingBox())!, to = await p.evaluate(() => { const w = window as unknown as { scene: { parts: { build: { shown: { to: [number, number] } } }; place(what: object): { x: number; y: number; w: number; h: number } } }, t = w.scene.place({ cell: w.scene.parts.build.shown.to }); return [t.x + t.w / 2, t.y + t.h] as const })
    await p.mouse.move(grab.x + grab.width / 2, grab.y + grab.height / 2, { steps: 4 }); await p.mouse.down(); await p.mouse.move(...to, { steps: 12 }); await p.waitForTimeout(350)
    const held = await p.locator('.spot.on').boundingBox(); check('улица в руке: рамка не убежала', !!held && Math.hypot(held.x - grab.x, held.y - grab.y) < 8, [grab, held]); await p.mouse.up(); await p.waitForTimeout(900); check('улицу потянули за указанную клетку: подсказка ушла', !(await hint())?.includes('Потяни улицу'), await hint())
  await put({ ...shop, amulets: shop.amulets.slice(0, 2), tutorial: false }, ['hooks'], { tutorial: 'done', runs: 4 }); check('при двух амулетах говорим о порядке и зачем он', await wait('Ставь левее те, что прибавляют'), await hint())
    // Опасный щелчок: мышь идёт к «Понятно», дом под подсказкой открывает своё пояснение, а подсказка стоит на месте. Щелчок закрывает её и дома не касается.
    await put({ ...mid, tutorial: false, stones: 3, offers: null, amulets: shop.amulets.slice(0, 2) }, ['hooks'], { tutorial: 'done', runs: 4 }); await wait('Ставь левее'); await still()
    const button = (await p.locator('.hint-ok').boundingBox())!, was = (await p.locator('.hint.on').boundingBox())!; await p.mouse.move(button.x - 90, button.y + 40); await p.mouse.move(button.x + button.width / 2, button.y + button.height / 2, { steps: 8 }); await p.waitForTimeout(900)
    const now = (await p.locator('.hint.on').boundingBox())!; check('подсказка не уходит из-под мыши', Math.hypot(now.x - was.x, now.y - was.y) < 3, [was, now]); await p.mouse.down(); await p.mouse.up(); await p.waitForTimeout(400); check('щелчок закрыл её и не открыл окно дома', !(await hint())?.includes('Ставь левее') && !(await p.locator('.slip').count()))
  // Порядок кубиков: подсказка называет ход, перетаскивание его делает и поднимает запуск хотя бы на четверть.
  await put(JSON.parse(readFileSync('tests/fixtures/launch-rich.json', 'utf8')).before, ['order'], { tutorial: 'done', runs: 4 }); check('подсказка называет перенос', await wait('Порядок решает. Перетащи'), await hint()); await p.waitForTimeout(1500); await frame('18-порядок')
  check('перенос поднял запуск на четверть', (await reorder()) >= 1.25, ordered); check('подсказка о порядке ушла насовсем', !(await hint())?.includes('Порядок') && (await p.evaluate(() => (window as unknown as { game: { profile: { hints: string[] } } }).game.profile.hints.includes('order'))))
  // Бирка «было → стало»: Портретист перерисует кубик, бирка называет его, а сам он светится в городе.
  const face = painted(); check('нашёлся бросок с Портретистом', face)
  if (face) {
    await put(face, []); await p.waitForTimeout(1100)
    // Грани меняют и зеркальные кубики: ищем бирку, о которой скажет именно Портретист.
    let says = ''
    for (let n = 0; n < (await p.locator('.tag.turned').count()) && !says.includes('Портретист'); n++) {
      const tag = (await p.locator('.tag.turned').nth(n).boundingBox())!
      await p.mouse.move(tag.x + 4, tag.y + 4); await p.mouse.move(tag.x + tag.width / 2, tag.y + tag.height / 2, { steps: 3 }); await p.waitForTimeout(700); says = (await p.locator('.tips.on').textContent().catch(() => '')) ?? ''
    }
    check('бирка называет, кто перерисует кубик', /Портретист перерисует .+ в .+\./.test(says), says); await frame('19-бирка')
  }
  // Свиток с амулетами, гравировкой и особыми кубиками: строки сходятся с суммой.
  await p.mouse.move(width * 0.36, width * 0.073); await put(JSON.parse(readFileSync('tests/fixtures/launch-rich.json', 'utf8')).before, []); await p.waitForTimeout(700); await launch()
  await p.waitForFunction(() => !document.querySelector('.scales:not([data-mode=off])'), undefined, { timeout: 9000 }); await p.keyboard.press('KeyE'); await p.waitForTimeout(800)
  check('большой свиток тоже сходится', await p.evaluate(() => { const n = (e: Element) => Number(e.textContent!.replace(/\D/g, '')); return [...document.querySelectorAll('.ledger-help:not(.ledger-aid) li:not(.cap)>b')].reduce((s, e) => s + n(e), 0) === n(document.querySelector('.ledger header b')!) })); await frame('20-свиток')
  // Развилка: на каждой вывеске сама дань.
  await put(JSON.parse(readFileSync('tests/fixtures/states.json', 'utf8')).roads, []); await p.waitForTimeout(1300); check('вывески называют дань числом', (await p.locator('.sign-tribute b').allTextContents()).every((t) => /\d/.test(t)) && (await p.locator('.sign-tribute').count()) > 1); check('развилка называет силу города и сколько нужно запусков', /принёс бы \d/.test((await p.locator('.roads .lead').textContent())!) && (await p.locator('.sign-need').count()) === (await p.locator('.sign').count())); await frame('21-развилка')
  }
}
