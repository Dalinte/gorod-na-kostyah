// Город читается без слов: таблички над домами, прибавки на клетках, предел дороги, казна и копии. Судит сам, кончается ошибкой, если что-то не сошлось.
//   npm run quick -- --query "?fixture=launch-simple" --steps tools/steps/scene-clear.ts --wait 0        и ещё раз с --size 1366x768
//   PART=city,place,may,peek,hand,dense,side,road,why,tip,lesson,ride выбирает части. Быстрая дорожка снимает через 45 секунд, поэтому по две-три за раз. Снимки ложатся в .shots/clear-*.png
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { core } from '../../src/core/index.ts'
import { BUILDINGS } from '../../src/content/index.ts'
import type { Board, Cell, RunState } from '../../src/core/types.ts'
import { touchesOf } from '../../src/scene/path.ts'
import { reachOf } from '../../src/scene/reach.ts'
import { bestOf, compare, gainOf, giftsOf, signed, worthOf, type Worth } from '../../src/scene/worth.ts'

const read = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, 'utf8')) as { before: RunState; after: RunState }
const simple = read('launch-simple'), rich = read('launch-rich'), wave2 = read('launch-wave2'), crowd = read('launch-crowd')
const house = (id: number, def: string, cell: Cell, level: 1 | 2 = 1) => ({ id, def, cell, level, counters: [] })
const board = (cells: Cell[], buildings: Board['buildings']): Board => ({ streets: [{ id: 'main', cells }], pieces: [], buildings })
const straight: Cell[] = [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]]
const winding: Cell[] = [[0, 2], [1, 2], [1, 1], [2, 1], [3, 1], [3, 2], [3, 3], [4, 3], [4, 2], [5, 2], [6, 2]]
/** Пять домов Предместья: Кузницу дорога обходит с трёх сторон, Рынок стоит вдали и молчит, Угольному двору дорога не нужна. */
const five = board(winding, [house(1, 'forge', [2, 2], 2), house(2, 'bakery', [2, 0]), house(3, 'mirrorshop', [1, 3]), house(4, 'market', [5, 0]), house(5, 'coalyard', [4, 1])])
const build: RunState = { ...simple.after, nextId: 50, picksLeft: 1, board: five, offers: [{ kind: 'building', def: 'hammer', level: 1 }, { kind: 'building', def: 'forge', level: 1 }, { kind: 'building', def: 'mill', level: 1 }] }
/** Кубик проедет ровно столько клеток: баланс земли проверкам не мешает. */
const reach = (state: RunState, cells: number): RunState => ({ ...state, extraRules: { ...state.extraRules, range: (state.extraRules.range ?? 0) + cells - core.rulesOf(state).range } })
const aside: RunState = { ...reach(simple.after, 11), offers: null, picksLeft: 0, board: board(straight, [house(1, 'forge', [3, 1])]) }
/** Пятнадцать клеток, а обычный кубик проедет одиннадцать. */
const long: RunState = { ...reach(simple.after, 11), offers: null, picksLeft: 0, board: board([[0, 2], [1, 2], [1, 1], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [5, 1], [4, 1], [3, 1], [3, 2], [4, 2], [5, 2], [6, 2]], [house(1, 'forge', [2, 1]), house(2, 'mill', [4, 3])]) }
/** Дом у воды, сад с тремя пустыми клетками, Ратуша в городе из пяти домов: число зависит от места. */
const places: RunState = { ...build, board: board(winding, [house(1, 'forge', [2, 2], 2), house(2, 'bakery', [2, 0]), house(3, 'garden', [1, 3]), house(4, 'townhall', [4, 1]), house(5, 'mill', [5, 3])]) }
const ride: RunState = { ...simple.before, launch: 2, launchesLeft: 2, gathered: 160, stats: { ...simple.before.stats, launches: 1 }, board: build.board }

interface Rect { x: number; y: number; w: number; h: number }
interface Seen { id: number; def: string; text: string; lit: number; add: number; lost: number; dark: number; pale: boolean; gone: boolean; rect: Rect }
interface Mark { cell: string; text: string; size: number; best: boolean; rect: Rect }

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const run = <T>(code: string) => page.evaluate(code) as Promise<T>, pause = (ms: number) => page.waitForTimeout(ms), wide = page.viewportSize()!.width
  const parts = (process.env.PART ?? 'city,place,may,peek,hand,dense,side,road,why,tip,lesson,ride').split(',')
  let bad = 0
  const check = (what: string, value: unknown, good: boolean) => { if (!good) bad++; console.log(`${good ? 'да ' : 'НЕТ'} ${what.padEnd(58)}`, value) }
  await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 })
  const put = async (state: RunState, ms = 420) => {
    await page.evaluate((s) => { const w = window as unknown as { game: { start(scene: unknown, run: unknown): void; hold(h: object): void }; scene: unknown }; w.game.hold({ kind: 'empty' }); w.game.start(w.scene, s) }, state as unknown)
    await page.waitForFunction('!!scene.place("gate")', undefined, { timeout: 15000 }); await pause(ms)
  }
  const at = async ([x, y]: Cell) => run<[number, number]>(`(() => { const p = scene.place({ cell: [${x}, ${y}] }); return [p.x + p.w / 2, p.y + p.h + 3] })()`)
  const move = async (cell: Cell, steps = 4) => { await page.mouse.move(...await at(cell), { steps }); await pause(170) }
  const counted = () => page.waitForFunction('(() => { const h = scene.parts.build.heat; return !!h.ready && h.mix.value === 1 })()', undefined, { timeout: 12000 })
  const away = () => page.mouse.move(wide * 0.2, 5), clean = (t: string) => t.replace(/[\ue000-\uf8ff]/g, '')
  const hold = async (offer: number) => { await run(`game.hold({ kind: 'empty' }); game.hold({ kind: 'offer', offer: ${offer} })`); await counted(); await pause(300) }
  /** Все таблички города: что написано, сколько камней, где стоят. */
  const signs = () => run<Seen[]>(`[...scene.parts.signs.signs.values()].map((s) => { const r = s.body.getBoundingClientRect(), n = (c) => s.dots.querySelectorAll('.' + c).length; return { id: s.id, def: s.def, text: s.body.innerText.replace(/\\s+/g, ' ').trim(), lit: n('lit'), add: n('add'), lost: n('lost'), dark: n('dark'), pale: Number(getComputedStyle(s.el).opacity) < 0.9, gone: Number(getComputedStyle(s.el).opacity) < 0.05, rect: { x: r.x, y: r.y, w: r.width, h: r.height } } })`)
  const numbers = () => run<Mark[]>('(() => { const B = scene.parts.build, seen = B.numbers.filter((n) => n.label.on); return B.notes().map((n, i) => { const p = scene.stage.project(n.at); return { cell: seen[i].cell.join(), text: seen[i].label.text, size: seen[i].label.size, best: n.best, rect: { x: p.x - n.w / 2, y: p.y - n.up - n.h / 2, w: n.w, h: n.h } } }) })()')
  /** Прибавки всех клеток по мнению сцены. */
  const gains = () => run<(Worth | null)[]>('scene.parts.build.heat.ready.gains'), spots = () => run<string[]>('scene.parts.build.heat.ready.spots.map((s) => (s.house ? "" : s.cell.join()))')
  /** Самая глубокая накладка таблички на число клетки, в точках. */
  const hidden = async () => {
    const ghost = await run<Rect | null>('(() => { const r = document.querySelector(".house-sign.ghost .house-body")?.getBoundingClientRect(); return r ? { x: r.x, y: r.y, w: r.width, h: r.height } : null })()')
    const plates = [...(await signs()).filter((s) => !s.gone).map((s) => s.rect), ...(ghost ? [ghost] : [])]
    return Math.max(0, ...(await numbers()).flatMap((n) => plates.map((r) => over(n.rect, r))))
  }
  const leaf = (which = '.plan.on:not(.stay)') => run<string>(`document.querySelector(${JSON.stringify(which)})?.innerText.replace(/\\s+/g, ' ').replace(' за ход, если выпадет Сет', '').trim() ?? 'листка нет'`)
  const over = (a: Rect, b: Rect) => Math.min(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  const needs = (def: string) => BUILDINGS.find((b) => b.id === def)!.effects.some((e) => e.on === 'pass' || e.on === 'stall')

  if (parts.includes('city')) {
    for (const [name, state] of [['один дом', aside], ['Предместье, 5 домов', build], ['Холм, 15 домов', rich.after], ['Гавань, 17 домов', wave2.after]] as const) {
      await put(state, 700)
      const list = await signs(), treasury = await run<Rect>('scene.place("treasury")')
      const wrong = list.filter((s) => { const b = state.board.buildings.find((x) => x.id === s.id)!, n = touchesOf(state.board, b.cell).length; return needs(s.def) ? s.lit !== n || s.dark !== (n ? 0 : 1) : s.lit + s.dark > 0 })
      check(`1. ${name}: таблички и камни`, `${list.length} из ${state.board.buildings.length}, с камнями ${list.filter((s) => s.lit).length}, молчат ${list.filter((s) => s.dark).length}, без дороги ${list.filter((s) => !needs(s.def)).length}`, list.length === state.board.buildings.length && !wrong.length)
      const clash = Math.max(0, ...list.flatMap((a, i) => list.slice(i + 1).map((b) => over(a.rect, b.rect)))), onTreasury = Math.max(0, ...list.map((s) => over(s.rect, treasury)))
      check(`1. ${name}: ничего не накрыто`, `друг на друга ${clash.toFixed(0)} точек, на казну ${onTreasury.toFixed(0)}, размер ${await run('scene.parts.signs.size')}`, clash <= 5 && onTreasury <= 5)
      await shot(`clear-city-${state.board.buildings.length}-${wide}`)
    }
  }

  if (parts.includes('place')) {
    await put(places); const say = async (def: string) => clean((await signs()).find((s) => s.def === def)!.text)
    const said = [await say('mill'), await say('garden'), await say('townhall')]
    check('6. Мельница у воды, Сад и Ратуша пишут своё число', said.join(' | '), said.join() === '+9,+12,+2'); await shot(`clear-place-${wide}`)
    // Новый дом рядом занимает пустую клетку Сада: число меняется, пока карта ещё в руке. И домов в городе становится шесть.
    await hold(0); await move([0, 3]); const now = [await say('garden'), await say('townhall')], live = (await signs()).filter((s) => ['garden', 'townhall'].includes(s.def))
    check('6. примерка пересчитывает соседей', now.join(' | '), now.join() === '+8,+3' && live.every((s) => !s.pale)); await shot(`clear-place-trial-${wide}`)
  }

  if (parts.includes('may')) {
    // Среди карт лежит улучшение: дом спокойно светится. Навёлся на эту карту или взял её: зовёт громко. Навёлся на другую: молчит, сейчас речь не о нём.
    const cards = (...defs: string[]) => defs.map((def) => ({ kind: 'building' as const, def, level: 1 as const })), lit = () => run<string>('[[...scene.parts.city.ready].join("+"), [...scene.parts.signs.signs.values()].filter((s) => s.el.dataset.may !== undefined).map((s) => s.def).join("+"), [...scene.parts.signs.signs.values()].filter((s) => s.el.dataset.up !== undefined).map((s) => s.def).join("+")].join(" | ")')
    const onto = async (i: number) => { const b = (await page.locator('.card').nth(i).boundingBox())!; await page.mouse.move(b.x + b.width / 2, b.y + b.height * 0.6, { steps: 3 }); await pause(600) }
    await put({ ...build, offers: cards('hammer', 'forge', 'bakery') }, 1200); await away(); await pause(300)
    const calm = await lit(); check('10. карты лежат: Кузница и Пекарня светятся', calm, calm === '1+2 | forge+bakery | '); await shot(`clear-may-${wide}`)
    const top = await run<number[]>('(() => { const bar = document.querySelector(".path").getBoundingClientRect().bottom; return [...document.querySelectorAll(".house-may")].map((e) => e.getBoundingClientRect().top - bar) })()')
    check('10. шеврон не уходит под полосу пути', top.map((x) => x.toFixed(0)).join(', ') + ' точек ниже полосы', top.length === 2 && top.every((x) => x >= -2))
    check('10. ничего не мигает', await run('document.getAnimations().filter((a) => a.effect?.target?.closest?.(".house-signs") && a.effect.getTiming().iterations === Infinity).length'), await run('document.getAnimations().every((a) => !a.effect?.target?.closest?.(".house-signs") || a.effect.getTiming().iterations !== Infinity)'))
    await onto(1); const loud = await lit(); await onto(0); const other = await lit(); await away(); await pause(300); const back = await lit()
    check('10. мышь на карте Кузницы: зовёт только она', loud, loud === ' |  | forge'); check('10. мышь на Молотобойне: никто не зовёт', other, other === ' |  | '); check('10. мышь ушла: снова светятся', back, back === calm)
    // Дом поставили, и такая же карта пришла снова: новый дом светится сразу, а третьему уровню расти некуда.
    await put({ ...build, offers: cards('forge', 'mill', 'market'), board: { ...build.board, buildings: build.board.buildings.map((b) => (b.def === 'forge' ? { ...b, level: 3 as const } : b)) } }, 1200)
    check('10. третьему уровню расти некуда', await lit(), await lit() === '4 | market | ')
    await put({ ...build, offers: null, picksLeft: 0 }, 700); check('10. карт нет: все спокойны', await lit(), await lit() === ' |  | ')
  }

  if (parts.includes('peek')) {
    // Навёл на карту: те же числа, что с картой в руке, а больше ничего. Увёл: поле чистое.
    const spot = async (i: number) => { const b = (await page.locator('.card').nth(i).boundingBox())!; return [b.x + b.width / 2, b.y + b.height * 0.6] as const }
    const onto = async (i: number, steps = 3) => page.mouse.move(...await spot(i), { steps })
    const foot = () => run<string>('document.querySelector(".tips.on .tip-foot")?.innerText.replace(/\\s+/g, " ").trim() ?? "строки нет"')
    const field = async () => (await numbers()).map((m) => m.cell + ' ' + clean(m.text) + (m.best ? '!' : '')).sort().join(', ')
    const bare = () => run<string>('[scene.parts.build.numbers.length, scene.parts.build.heat.mesh.visible, scene.parts.signs.root.classList.contains("pale"), !!document.querySelector(".house-sign[data-up]")].join()')
    const extras = () => run<string>('[scene.parts.build.phantom.group.visible, !!document.querySelector(".plan.on"), !!document.querySelector(".aim-note.on"), game.hand.kind].join()')
    await run('(() => { window.takes = 0; const p = game.preview.bind(game); game.preview = (c) => { if (c.type === "take") takes++; return p(c) } })()')
    for (const [name, state, defs] of [['Предместье, 5 домов', build, ['hammer', 'forge', 'market']], ['Гавань, 17 домов', wave2.after, ['bakery', 'mill', 'garden']]] as const) {
      await put({ ...state, phase: 'build', picksLeft: 1, offers: defs.map((def) => ({ kind: 'building' as const, def, level: 1 as const })) }, 1200); await away(); await pause(300)
      // Проезд мимо карт ничего не зажигает и ничего не считает.
      await run('takes = 0'); for (const i of [0, 1, 2]) { await onto(i, 1); await pause(25) } await away(); await pause(300)
      check(`9. ${name}: мышь проехала мимо`, `примерок ${await run('takes')}, на поле ${await bare()}`, await run('takes') === 0 && await bare() === '0,false,false,false')
      for (const [i, def] of defs.entries()) {
        await onto(i); await counted(); await page.waitForFunction('document.querySelector(".tips.on .peek")?.innerText', undefined, { timeout: 4000 }); await pause(150)
        const seen = await field(), more = await extras(), said = await foot(), houses = await run<boolean[]>('scene.parts.build.heat.ready.spots.map((s) => !!s.house)'), all = await gains()
        // Карта поднимет дом, который уже стоит: подсказка говорит и о подъёме, и о втором таком же.
        const line = (name: string, house: boolean) => { const w = bestOf(all.filter((_, k) => houses[k] === house)); return w ? [`${name}: ${signed(w[giftsOf(w)[0]!]).replace(/\s/g, ' ')}`] : [] }, grows = houses.includes(true), wants = (grows ? [...line('Улучшение', true), ...line('Второй дом', false)] : line('Лучшее место', false)).join(' ')
        if (def === 'hammer') await shot(`clear-peek-${wide}`)
        await run('takes = 0'); await page.mouse.down(); await page.mouse.up(); await pause(350)
        const held = await run<string>('game.hand.kind + game.hand.offer'), again = await run<number>('takes'), same = await field()
        check(`9. ${name}, ${def}: числа те же, что в руке`, `${seen.split(', ').length} чисел, взяли ${held}, пересчитано ${again}`, seen.length > 3 && seen === same && held === 'offer' + i && again === 0)
        check(`9. ${name}, ${def}: лучшее место в подсказке`, said, said === wants && more === 'false,false,false,empty')
        await run("game.hold({ kind: 'empty' })"); await away(); await pause(260)
        check(`9. ${name}, ${def}: увёл мышь, поле чистое`, `${await bare()}, строка: ${await foot()}`, await bare() === '0,false,false,false' && await foot() === 'строки нет')
      }
    }
    // Город отвечает о последнем, что сделал игрок: взял карту клавишей, навёлся на другую, вернулся с первой на поле.
    await onto(0); await counted(); const first = await field(); await onto(1); await pause(250); await counted(); const second = await field()
    await page.keyboard.press('Digit1'); await pause(250); await counted(); const taken = await field()
    await onto(2); await onto(1); await pause(250); await counted(); const other = await field(); await move([2, 3]); await pause(150); const back = await field(); await run("game.hold({ kind: 'empty' })"); await away(); await pause(260)
    check('9. взял клавишей, навёлся на другую, вернулся', `${taken === first}, ${other === second}, ${back !== second}`, first !== second && taken === first && other === second && back !== second)
    // Кубик и деталь чисел не показывают. В тумане молчит и дом.
    await put({ ...build, offers: [{ kind: 'die', def: 'wood' }, { kind: 'piece', def: 'ramp' }, { kind: 'building', def: 'hammer', level: 1 }] }, 1200); await away()
    for (const [i, what] of ['кубик', 'деталь'].entries()) { await onto(i); await pause(700); check(`9. ${what}: чисел нет`, `${await bare()}, строка: ${await foot()}`, await bare() === '0,false,false,false' && !/место/.test(await foot())) }
    await put({ ...build, trials: ['fog'] }, 1200); await away(); await onto(0); await pause(900); check('9. в тумане чисел нет', `${await bare()}, строка: ${await foot()}`, await bare() === '0,false,false,false' && await foot() === 'строки нет'); await away()
  }

  if (parts.includes('hand')) {
    await put(build); await away(); await hold(0)
    const good = async () => { const names = await spots(); return new Map((await gains()).flatMap((g, i) => (names[i] && gainOf(g) > 0 ? [[names[i]!, g!] as const] : []))) }
    const list = await good(), marked = await numbers(), top = Math.max(...[...list.values()].map((g) => g.stars))
    check('1. подписано всё выгодное', `${marked.length} из ${list.size}: ` + marked.map((m) => `${m.cell} ${clean(m.text)}`).join(', '), marked.length === list.size && marked.length > 6 && marked.every((m) => clean(m.text) === signed(list.get(m.cell)!.stars) && m.text !== clean(m.text)))
    const big = marked.filter((m) => m.best), small = marked.filter((m) => !m.best)
    check('1. лучшие крупнее остальных', `${big.length} крупных, ${small.length} мелких`, big.length > 0 && big.every((m) => small.every((x) => x.size < m.size)) && big.some((m) => list.get(m.cell)!.stars === top))
    check('1. числа ничем не накрыты', `${(await hidden()).toFixed(0)} точек`, await hidden() <= 3)
    check('2. таблички бледнеют', (await signs()).map((s) => (s.pale ? 'бледная' : 'яркая')).join(' '), (await signs()).every((s) => s.pale))
    await shot(`clear-card-${wide}`)
    const goal = big[0]!.cell.split(',').map(Number) as unknown as Cell
    await move(goal); const own = await leaf()
    check('1. листок повторяет число клетки', own, own.startsWith(clean(big[0]!.text)) && !(await numbers()).some((m) => m.cell === goal.join()))
    check('1. табличка призрака чисел не закрыла', `${(await hidden()).toFixed(0)} точек`, await hidden() <= 3); await shot(`clear-card-aim-${wide}`)
    await move([0, 0]); const no = await leaf()
    check('2. отказ одной фразой', no, /^[А-ЯЁ][^.]+\.$/.test(no))
    // Пусто: клетка молчит и не желтеет, листок говорит словами.
    const names = await spots(), idle = (await gains()).findIndex((g, i) => g !== null && gainOf(g) === 0 && !giftsOf(g).length && !!names[i])
    if (idle >= 0) { await move(names[idle]!.split(',').map(Number) as unknown as Cell); const nil = await leaf(); check('1. нуля не бывает', `${names[idle]}: ${nil}`, /^[А-ЯЁ][^.\d]+\.( \d+ \/ \d+)?$/.test(nil)) }
    // Такая же карта: дом зовёт к себе, под мышью видно, каким он станет.
    await away(); await hold(1)
    const call = (await signs()).find((s) => s.def === 'forge')!, was = call.text
    await move([2, 2]); const grown = (await signs()).find((s) => s.def === 'forge')!.text
    check('2. такая же карта: дом зовёт и показывает новый уровень', `${was} | под мышью ${grown}`, /\+\d+/.test(was) && !call.pale && grown.includes('+18')); await shot(`clear-same-${wide}`)
    // Звёзд дом не даёт: клетка пишет монеты или очки навсегда со своим значком.
    await put({ ...build, offers: [{ kind: 'building', def: 'market', level: 1 }, { kind: 'building', def: 'brander', level: 1 }] }); await away()
    for (const [offer, gift] of [[0, 'coins'], [1, 'forever']] as const) {
      await hold(offer); const all = await good(), mark = (await numbers()).find((m) => giftsOf(all.get(m.cell)!)[0] === gift)
      check(`1. ${gift === 'coins' ? 'монеты' : 'очки навсегда'} там, где нет звёзд`, mark ? `${mark.cell} ${clean(mark.text)}` : 'такой клетки нет', !!mark && clean(mark.text) === signed(all.get(mark.cell)![gift])); await shot(`clear-${gift}-${wide}`)
    }
    // Туман: ни одного числа.
    await put({ ...build, trials: ['fog'] }); await hold(0); await move([2, 3])
    check('2. в тумане чисел нет', `${(await numbers()).length} на клетках, листок «${await leaf()}»`, !(await numbers()).length && !/[+−]\d/.test(await leaf()))
  }

  if (parts.includes('dense')) {
    // Тесные города: ни одно число не прячется под табличкой, под табличкой призрака и под листком лежит самое большее пара мелких.
    for (const [name, state, defs] of [['Холм, 15 домов', rich.after, ['mill', 'forge']], ['Гавань, 17 домов', wave2.after, ['garden', 'hammer']], ['Река, 13 домов', crowd.after, ['forge', 'tavern']]] as const) {
      await put({ ...state, phase: 'build', picksLeft: 1, offers: defs.map((def) => ({ kind: 'building' as const, def, level: 1 as const })) })
      for (const [offer, def] of defs.entries()) {
        await away(); await hold(offer); const marks = await numbers(), deep: number[] = [await hidden()], under: string[] = []
        for (const m of [marks[0], marks.find((x) => x.best), marks.at(-1)]) if (m) {
          await move(m.cell.split(',').map(Number) as unknown as Cell); await pause(230); deep.push(await hidden())
          const leafAt = await run<Rect>('(() => { const r = document.querySelector(".plan.on").getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } })()')
          under.push(...(await numbers()).filter((n) => n.best && over(n.rect, leafAt) > 4).map((n) => n.cell))
        }
        check(`1. ${name}, ${def}: числа видны`, `подписано ${marks.length}, накладка ${deep.map((d) => d.toFixed(0)).join('/')}, под листком лучших ${under.length}`, Math.max(...deep) <= 3 && under.length <= 1)
      }
      await shot(`clear-dense-${state.board.buildings.length}-${wide}`)
    }
  }

  if (parts.includes('side')) {
    // Дом на дороге: обещание клетки, листок под мышью в любом углу клетки и настоящий итог сходятся. Город такой, где стороны дают разное.
    const town: RunState = { ...build, board: board(straight, [house(1, 'forge', [2, 1], 2), house(2, 'bakery', [4, 3]), house(3, 'mill', [4, 1])]) }
    const take = (at: Cell, side: 'left' | 'right') => worthOf(core.previewBuild(town, { type: 'take', offer: 0, at, side }))
    const split = straight.slice(1, -1).flatMap((c) => { const l = take(c, 'left'), r = take(c, 'right'); return l && r && compare(l, r) ? [{ c, best: compare(l, r) > 0 ? l : r, worse: compare(l, r) > 0 ? r : l }] : [] })
    await put(town); await away(); await hold(0)
    const told = await gains(), names = await spots()
    check('4. стороны дают разное, клетка обещает лучшую', split.map((x) => `${x.c} ${x.best.stars} и ${x.worse.stars}`).join(', '), split.length > 1 && split.every((x) => told[names.indexOf(x.c.join())]!.stars === x.best.stars))
    const { c, best } = split.sort((a, b) => b.best.stars - b.worse.stars - (a.best.stars - a.worse.stars))[0]!, [x, y] = await at(c), seen = new Set<string>()
    for (const [dx, dy] of [[-0.3, -0.3], [0.3, 0.3], [0, 0]] as const) { await page.mouse.move(x + dx * wide / 14, y + dy * wide / 20, { steps: 3 }); await pause(170); seen.add((await leaf()).split(' ')[0]!) }
    check('4. сторону мышью не выбирают', [...seen].join(), seen.size === 1 && [...seen][0] === signed(best.stars)); await shot(`clear-side-${wide}`)
    await page.mouse.down(); await page.mouse.up(); await pause(300)
    const got = await run<number>('game.worth()') - core.totalOf(town)
    check('4. поставили: прибавилось ровно обещанное', got, got === best.stars)
  }

  if (parts.includes('road')) {
    await put(aside); await move([3, 2]); await counted(); await pause(150)
    const light = await numbers(), goal = light.find((m) => m.best)!.cell.split(',').map(Number) as unknown as Cell, able = (await gains()).filter((g) => gainOf(g) > 0).length
    check('2. над дорогой видно, куда тянуть', light.map((m) => `${m.cell} ${clean(m.text)}`).join(', '), light.length > 0 && light.length === able)
    await page.mouse.down(); await move(goal, 8); await pause(150)
    const drag = (await signs())[0]!, during = await leaf()
    check('2. тянем: камней стало три', `горит ${drag.lit}, новых ${drag.add}, листок ${during}`, drag.lit === 3 && drag.add === 2 && /^\+\d+ 11 \/ 11$/.test(during)); await shot(`clear-drag-${wide}`)
    await page.mouse.up(); await pause(500)
    check('2. отпустили: листок ещё стоит, камни остались', `${await leaf('.plan.stay')} | горит ${(await signs())[0]!.lit}`, await leaf('.plan.stay') === during && (await signs())[0]!.lit === 3)

    await page.mouse.move(wide * 0.2, 5); await put(long)
    const want = reachOf(long), red = () => run<string[]>('(() => { const out = []; for (const g of [scene.parts.city.paving, scene.parts.build.same]) if (g.group.visible && g.group.parent.visible) for (const { meshes, slabs } of g.stacks.values()) slabs.forEach((s, i) => { if (meshes[0].instanceColor.getX(i) > 0.4 && meshes[0].instanceColor.getY(i) < 0.3) out.push(s.cell.join()) }); for (const { slabs } of scene.parts.build.far.stacks.values()) if (scene.parts.build.far.group.visible) out.push(...slabs.map((s) => s.cell.join())); return [...new Set(out)].sort() })()')
    const boots = () => run<number>('scene.parts.build.boots.length'), rest = await red()
    check('3. дальние клетки красные, на границе сапог', `${rest.join(' ')} | сапогов ${await boots()}`, rest.join() === [...want.beyond].sort().join() && rest.length === 4 && await boots() === 1); await shot(`clear-long-${wide}`)
    await move([3, 1]); await page.mouse.down(); await move([2, 2], 8)
    check('3. потянули короче: красного нет', `${(await red()).length} клеток, листок ${await leaf()}`, !(await red()).length && !(await boots()) && /7 \/ 11( \S+ потеряет касание\.)?$/.test(await leaf()))
    await page.mouse.up(); await pause(300)
    // Дорога уже длинная: ядро находит, за какую клетку её потянуть, чтобы кубики перестали доезжать.
    const edge: RunState = { ...aside, board: board(winding, [house(1, 'forge', [2, 2])]) }
    const pulls = winding.slice(1, -1).flatMap((grab) => Array.from({ length: 35 }, (_, i): [Cell, Cell] => [grab, [i % 7, Math.floor(i / 7)]]))
    const [grab, to] = pulls.find(([g, t]) => { const cells = core.bendStreet(edge, 'main', g, t), p = cells && core.previewBuild(edge, { type: 'pave', street: 'main', cells }); return !!p?.ok && reachOf(edge, p.board!).beyond.size > 1 })!
    await put(edge); await move(grab); await page.mouse.down(); await move(to, 8)
    check('3. потянули длиннее: видно ещё в руке', `${(await red()).join(' ')} | листок ${await leaf()}`, (await red()).length > 1 && await boots() === 1); await shot(`clear-long-drag-${wide}`)
    await page.mouse.move(wide * 0.2, 5); await page.mouse.up(); await pause(200)
  }

  if (parts.includes('why')) {
    const why = async (state: RunState, cell: Cell) => { await away(); await put({ ...state, phase: 'build', offers: null, picksLeft: 0 }, 300); await move(cell); await page.waitForFunction('document.querySelector(".plan.on:not(.stay)")', undefined, { timeout: 8000 }); return leaf() }
    const red = () => run<number>('document.querySelectorAll(".house-sign.wall").length')
    const end = await why(aside, [0, 2]); check('5. конец дороги', end, end === 'Концы дороги закреплены.')
    const none = await why({ ...aside, board: board(straight, []) }, [3, 2]); check('5. домов ещё нет', none, none === 'Дороге пока нечего огибать.')
    const best = await why({ ...aside, board: board([[0, 2], [1, 2], [2, 2], [2, 1], [2, 0], [3, 0], [4, 0], [4, 1], [4, 2], [5, 2], [6, 2]], [house(1, 'forge', [3, 1])]) }, [3, 0]); check('5. лучше не станет', best, best === 'Дорога уже лучшая.'); await shot(`clear-why-best-${wide}`)
    const houses = await why(crowd.after, [6, 2]); check('5. мешают дома, и они краснеют', `${houses} красных ${await red()}`, houses === 'Мешают дома.' && await red() > 0); await shot(`clear-why-houses-${wide}`)
    // Взял дорогу и ещё не повёл: причина на месте. Отпустил и увёл мышь: ничего не осталось.
    await page.mouse.down(); await pause(250); const held = await leaf(); await page.mouse.up(); await away(); await pause(250)
    check('5. взял дорогу: листок говорит то же', `${held} | потом ${await leaf()}, красных ${await red()}`, held === houses && await leaf() === 'листка нет' && !(await red()))
    // Провёл мышью мимо: листок не мелькает.
    await page.mouse.move(...await at([6, 2])); await pause(120); check('5. мышь прошла мимо: листок молчит', await leaf(), await leaf() === 'листка нет'); await away()
  }

  if (parts.includes('tip')) {
    // Дом рассказывает о себе, только если на нём задержались. Дорога за крышей берётся мышью.
    await put({ ...crowd.after, phase: 'build', offers: null, picksLeft: 0 }); const tip = () => run<boolean>('!!document.querySelector(".tips.on")')
    const [hx, hy] = await run<[number, number]>('(() => { const p = scene.place({ building: game.run.board.buildings.find((b) => b.cell.join() === "2,2").id }); return [p.x + p.w / 2, p.y + p.h * 0.8] })()')
    await page.mouse.move(hx, hy, { steps: 3 }); await pause(220); const early = await tip(); await pause(420)
    check('8. подсказка дома ждёт 0,4 секунды', `сразу ${early}, потом ${await tip()}`, !early && await tip())
    const caught: number[] = []
    for (const c of crowd.after.board.streets[0]!.cells.slice(1, -1)) caught.push(await run<number>(`(() => { const B = scene.parts.build, p = B.ground.at([${c.join()}], 0.05); let own = 0; for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) { const q = scene.stage.project(p.clone().add({ x: i * 0.105, y: 0, z: j * 0.105 })), a = B.at({ clientX: q.x, clientY: q.y }); if (a && a.building === null && a.cell.join() === '${c.join()}') own++ } return own / 81 })()`))
    await away(); await pause(100)
    check('8. за клетку дороги легко взяться', caught.map((x) => Math.round(x * 100) + '%').join(' '), Math.min(...caught) > 0.85 && !(await tip()))
  }

  if (parts.includes('lesson')) {
    const start = async (id: string) => { await run(`(() => { game.hold({ kind: 'empty' }); game.startLesson('${id}') })()`); await page.waitForFunction('!!scene.place("gate")', undefined, { timeout: 15000 }); await run('document.head.append(Object.assign(document.createElement("style"), { textContent: ".hint, .spot { display: none !important }" }))'); await pause(500); for (let i = 0; i < 8 && await page.locator('.news.on .plate').count(); i++) { await page.locator('.news.on .plate').last().click(); await pause(350) } }
    await start('house'); await move([3, 2]); await pause(250)
    const still = await run<string>('document.querySelector("#scene").style.cursor + "|" + (scene.parts.build.heat.now?.spots.length ?? 0)')
    await page.mouse.down(); await move([3, 1]); const held = await run<boolean>('scene.parts.build.drag !== null'); await page.mouse.up(); await run('game.hold({ kind: "empty" })')
    check('5. в уроке «Дом» дорога не отвечает на мышь', `курсор и свет «${still}», тянется ${held}`, still === '|0' && !held)
    await away(); await hold(0)
    const able = (await gains()).filter((g) => gainOf(g) > 0).length, marked = await numbers()
    check('1. в уроке подписаны все клетки с прибавкой', `${marked.length} из ${able}`, marked.length === able && marked.length > 6); await shot(`clear-lesson-house-${wide}`)
    // В уроке карта одна, и наведение на неё отвечает так же.
    await run("game.hold({ kind: 'empty' })"); await pause(200); const card = (await page.locator('.card').first().boundingBox())!; await page.mouse.move(card.x + card.width / 2, card.y + card.height * 0.6, { steps: 3 }); await pause(700)
    check('9. в уроке карта под мышью показывает числа', `${(await numbers()).length} из ${able}`, (await numbers()).length === able); await away(); await pause(260)
    await start('bend')
    await run('(() => { window.asking = true; const ask = () => { window.ends = [scene.place("bend"), scene.place("bendTo")]; if (asking) requestAnimationFrame(ask) }; ask() })()')
    await page.waitForFunction('!!window.ends?.[0] && !!window.ends?.[1]', undefined, { timeout: 12000 }); await counted(); await pause(200); await shot(`clear-lesson-bend-${wide}`)
    const [from, to] = await run<[Rect, Rect]>('ends'), mid = (r: Rect) => [r.x + r.w / 2, r.y + r.h / 2] as const
    await run('window.asking = false'); await page.mouse.move(...mid(from), { steps: 3 }); await page.mouse.down(); await page.mouse.move(...mid(to), { steps: 8 }); await pause(150); await page.mouse.up(); await pause(400)
    check('5. рука урока огибает дом тремя касаниями', `горит ${(await signs())[0]!.lit}, дорога ${await run('game.run.board.streets[0].cells.length')}`, (await signs())[0]!.lit === 3)
  }

  if (parts.includes('ride')) {
    await put(ride, 700)
    // Искра вспыхивает ровно на камне того касания, где сейчас кубик.
    const off = await run<number[]>(`(() => { const S = scene.parts.signs, s = S.signs.get(1), mid = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }; return ${JSON.stringify(touchesOf(ride.board, [2, 2]))}.map((cell, i) => { S.hit(1, cell); const [x, y] = mid(s.spark), [u, v] = mid(s.dots.children[i]); return Math.hypot(x - u, y - v) }) })()`)
    check('1. искра встаёт на свой камень', off.map((d) => d.toFixed(1)).join(', ') + ' точек мимо', off.length === 3 && off.every((d) => d <= 2)); await pause(450)
    const alone = core.totalOf({ ...ride, board: { ...ride.board, buildings: [] } }), shares = new Map(await page.evaluate((s) => [...(window as unknown as { game: { shares(run: unknown): Map<number, number> } }).game.shares(s)], ride as unknown))
    const mode = () => run<string>('document.querySelector(".scales").dataset.mode')
    check('4. до хода таблички казны нет', await mode(), await mode() === 'off')
    await run(`(() => { window.seen = []; window.said = new Set(); window.jumps = new Set(); game.on('beat', ({ event }) => seen.push(event)); const { labels, signs } = scene.parts, pop = labels.pop.bind(labels), hit = signs.hit.bind(signs); labels.pop = (t, ...a) => { said.add(t); return pop(t, ...a) }; const { ride } = scene.parts, carry = ride.carry.bind(ride); window.gifts = new Set(); ride.carry = (g) => { said.add(g.label.text); gifts.add(g); return carry(g) }; signs.hit = (id, ...a) => { jumps.add(id); hit(id, ...a) }; scene.stage.manual = true; window.go = (done, more = 0) => { for (let i = 0; i < 700 && !done(); i++) scene.stage.step(1 / 60, false); for (let k = 0; k < more; k++) scene.stage.step(1 / 60, false); scene.stage.renderNow() }; game.send({ type: 'launch' }) })()`)
    await pause(60)
    const go = async (done: string, more: number) => { await run(`go(() => ${done}, ${more})`); await pause(40) }, plate = () => run<string>('document.querySelector(".scales-board").innerText.replace(/\\s+/g, " ").trim()')
    await go('seen.some((e) => e.e === "twin")', 9); await shot(`clear-ride-copy-${wide}`)
    const copy = await run<string>('(() => { const r = [...scene.parts.ride.riders.values()].find((x) => x.twin), m = r.view.object.children[0].material; return [m.transparent, m.opacity, m.emissive.b > m.emissive.r * 2].join() })()')
    check('5. копия голубая и прозрачная', copy, copy === 'true,0.68,true')
    await go('seen.filter((e) => e.e === "arrive").length > 1', 8); check('4. кубики едут: копятся звёзды', `${await mode()}: ${await plate()}`, await mode() === 'live' && /^[\d ]+$/.test(await plate())); await shot(`clear-ride-treasury-${wide}`)
    await go('seen.some((e) => e.e === "combo")', 9); check('4. комбинация: «106 ★ × 2»', await plate(), /^.+ [\d ]+ × \d+$/.test(await plate()))
    await go('seen.some((e) => e.e === "total")', 3); const total = await run<number>('seen.find((e) => e.e === "total").total')
    check('4. множитель ударил: итог', `${await mode()}: ${await plate()}`, await mode() === 'done' && Number((await plate()).split(' ').at(-1)) === total); await shot(`clear-ride-total-${wide}`)
    await go('!!document.querySelector(".total-fly")', 9); check('4. итог летит, табличка погасла', `${await mode()}, летит ${await run('document.querySelector(".total-fly")?.textContent ?? "ничего"')}`, await mode() === 'off' && Number(await run('document.querySelector(".total-fly")?.textContent.replace(/\\D/g, "")')) === total); await shot(`clear-ride-fly-${wide}`)
    await go('!document.querySelector(".total-fly")', 0); const spot = await run<string>('[...document.querySelectorAll(".path-turn.done b")].at(-1)?.textContent ?? "пусто"')
    check('4. итог лёг на место хода', spot, Number(spot.replace(/\D/g, '')) === total)
    await go('!game.busy', 1); await pause(80); await go('true', 25); await pause(320)
    const paid = await signs(), said = await run<string[]>('[...said]'), jumped = await run<number[]>('[...jumps]')
    const earned = await run<[number, string, boolean][]>('[...scene.parts.signs.signs.values()].map((s) => [s.id, s.gain.textContent.replace(/\\s/g, ""), !!s.gain.querySelector(".g-points")])')
    check('2. после хода видно, кто сколько звёзд принёс', paid.map((s) => s.text).join(' | '), earned.every(([id, text, star]) => (shares.get(id) ? Number(text) === shares.get(id) && star : !text || text === '0')) && earned.filter((e) => e[1]).length >= 2)
    check('2. доли домов складываются в итог', `${alone} + ${earned.map((e) => e[1] || 0).join(' + ')} = ${total}`, alone + earned.reduce((n, e) => n + Number(e[1]), 0) === total)
    check('1. подпрыгнули все, кто сработал', jumped.join(), jumped.length >= 3)
    // Каждая прибавка дома вылетела из него и села на кубик, и дома говорили по очереди.
    const flown = await run<number>('gifts.size'), answers = await run<number>('seen.filter((e) => e.e === "act").length'); check('11. подарок каждого ответа долетел до кубика', `${flown} из ${answers}`, flown === answers && answers > 9)
    check('5. слова над кубиками: числа и значки', said.length + ' разных', said.length >= 3 && said.every((t) => !/[а-яё]/i.test(t) && /[\ue000-\uf8ff]/.test(t))); await shot(`clear-ride-numbers-${wide}`)
    await run('scene.stage.manual = false')
    await put({ ...ride, phase: 'tray' }); check('1. новый бросок: числа ушли', (await signs()).map((s) => s.text).join(' | '), !(await run('[...document.querySelectorAll(".house-gain")].some((e) => e.textContent)')))
  }
  if (bad) throw new Error(`Не сошлось: ${bad}`)
}
