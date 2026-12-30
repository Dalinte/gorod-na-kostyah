// Город читается без слов: таблички над домами, прибавки на клетках, предел дороги, казна и копии. Судит сам, кончается ошибкой, если что-то не сошлось.
//   npm run quick -- --query "?fixture=launch-simple" --steps tools/steps/scene-clear.ts --wait 0        и ещё раз с --size 1366x768
//   PART=city,place,may,peek,hand,grow,dense,column,bridge,side,road,why,tip,lesson,ride,combo выбирает части. Быстрая дорожка снимает через 45 секунд, поэтому по две-три за раз. Снимки ложатся в .shots/clear-*.png
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { core } from '../../src/core/index.ts'
import type { Board, Cell, RunState } from '../../src/core/types.ts'
import { touchesOf } from '../../src/scene/path.ts'
import { needsRoad, touching } from '../../src/scene/here.ts'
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
/** Река новичка: Мельница, Угольный двор и Шулерский стол стоят друг за другом, и таблички легли стопкой. */
const column: RunState = { ...(JSON.parse(readFileSync('tests/fixtures/states.json', 'utf8')) as Record<string, RunState>).build!, nextId: 50, gathered: 0, offers: null, picksLeft: 0, board: {
  streets: [{ id: 'main', cells: [[0, 1], [1, 1], [1, 0], [2, 0], [3, 0], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2], [6, 3], [6, 4], [7, 4]] }], pieces: [{ def: 'bridge', cell: [4, 1], fixed: true }],
  buildings: [house(1, 'garden', [1, 2]), house(2, 'cardtable', [2, 1], 2), house(3, 'engraver', [3, 2]), house(4, 'mill', [5, 2], 2), house(5, 'coalyard', [5, 3], 2), house(6, 'cardtable', [5, 4], 2), house(7, 'quench', [7, 3], 2)],
} }
/** Река: мост игрока ещё в ящике. И снимок игрока: здание встало сразу за рекой, и дорога поворачивает на двух мостах подряд. */
const river: RunState = { ...column, board: { streets: [{ id: 'main', cells: [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [7, 2], [7, 3], [7, 4]] }], pieces: [{ def: 'bridge', cell: [4, 1], fixed: true }], buildings: [house(1, 'forge', [3, 2])] }, pieceBox: ['bridge'] }
const bent: RunState = { ...river, pieceBox: [], board: { streets: [{ id: 'main', cells: [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [4, 2], [5, 2], [6, 2], [7, 2], [7, 3], [7, 4]] }], pieces: [...river.board.pieces, { def: 'bridge', cell: [4, 2] }], buildings: [house(1, 'forge', [5, 1])] } }
const ride: RunState = { ...simple.before, launch: 2, launchesLeft: 2, gathered: 160, stats: { ...simple.before.stats, launches: 1 }, board: build.board }

interface Rect { x: number; y: number; w: number; h: number }
interface Seen { id: number; def: string; text: string; lit: number; add: number; lost: number; dark: number; pale: boolean; gone: boolean; rect: Rect }
interface Mark { cell: string; text: string; size: number; best: boolean; rect: Rect }

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const run = <T>(code: string) => page.evaluate(code) as Promise<T>, pause = (ms: number) => page.waitForTimeout(ms), wide = page.viewportSize()!.width
  const parts = (process.env.PART ?? 'city,place,may,peek,hand,grow,dense,column,bridge,side,road,why,tip,lesson,ride,combo').split(',')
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
  const leaf = (which = '.plan.on:not(.stay)') => run<string>(`document.querySelector(${JSON.stringify(which)})?.innerText.replace(/\\s+/g, ' ').replace(' в среднем за ход', '').trim() ?? 'листка нет'`)
  const over = (a: Rect, b: Rect) => Math.min(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

  if (parts.includes('city')) {
    for (const [name, state] of [['один дом', aside], ['Предместье, 5 домов', build], ['Холм, 15 домов', rich.after], ['Гавань, 17 домов', wave2.after]] as const) {
      await put(state, 700)
      const list = await signs(), treasury = await run<Rect>('scene.place("treasury")')
      const wrong = list.filter((s) => { const b = state.board.buildings.find((x) => x.id === s.id)!, n = touching(state, state.board, b).length; return needsRoad(s.def) ? s.lit !== n || s.dark !== (n ? 0 : 1) : s.lit + s.dark > 0 })
      check(`1. ${name}: таблички и камни`, `${list.length} из ${state.board.buildings.length}, с камнями ${list.filter((s) => s.lit).length}, молчат ${list.filter((s) => s.dark).length}, без дороги ${list.filter((s) => !needsRoad(s.def)).length}`, list.length === state.board.buildings.length && !wrong.length)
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
        const line = (name: string, house: boolean) => { const w = bestOf(all.filter((_, k) => houses[k] === house)); return w ? [`${name}: ${signed(w[giftsOf(w)[0]!]).replace(/\s/g, ' ')}`] : [] }, grows = houses.includes(true), wants = (grows ? [...line('Улучшение', true), ...line('Второе здание', false)] : line('Лучшее место', false)).join(' ')
        if (def === 'hammer') await shot(`clear-peek-${wide}`)
        await run('takes = 0'); await page.mouse.down(); await page.mouse.up(); await pause(350)
        const held = await run<string>('game.hand.kind + game.hand.offer'), again = await run<number>('takes'), same = await field()
        // Карта улучшения молчит о клетках. С нею в руке ядро спрашивают только раз: призрак уже стоит на здании.
        check(`9. ${name}, ${def}: числа те же, что в руке`, `${grows ? 'клетки молчат' : seen.split(', ').length + ' чисел'}, взяли ${held}, пересчитано ${again}`, (grows ? seen === '' : seen.length > 3) && seen === same && held === 'offer' + i && again === Number(grows))
        check(`9. ${name}, ${def}: лучшее место в подсказке`, said, said === wants && more === 'false,false,false,empty')
        await run("game.hold({ kind: 'empty' })"); await away(); await pause(260)
        check(`9. ${name}, ${def}: увёл мышь, поле чистое`, `${await bare()}, строка: ${await foot()}`, await bare() === '0,false,false,false' && await foot() === 'строки нет')
      }
    }
    // Город отвечает о последнем, что сделал игрок: взял карту клавишей, навёлся на другую, вернулся с первой на поле.
    await put({ ...build, offers: ['hammer', 'market', 'mill'].map((def) => ({ kind: 'building' as const, def, level: 1 as const })), board: { ...build.board, buildings: build.board.buildings.filter((b) => b.def !== 'market') } }, 1200); await away(); await pause(300)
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
    // Листок объясняет число: сколько в среднем за ход и сколько касаний.
    await away(); await hold(2); const mill = (await numbers()).find((m) => m.best)!; await move(mill.cell.split(',').map(Number) as unknown as Cell)
    const says = await run<string>('document.querySelector(".plan.on").innerText.replace(/\\s+/g, " ").trim()'), n = await run<number>('document.querySelectorAll(".plan.on .house-dots .lit").length'), ghost = await run<number>('document.querySelectorAll(".house-sign.ghost .lit").length')
    check('8. листок говорит, что это за число', says, new RegExp(`^${clean(mill.text).replace('+', '\\+')} в среднем за ход ${n} касани[ея]`).test(says) && n === ghost && n > 0)
    // Звёзд дом не даёт: клетка пишет монеты или очки навсегда со своим значком.
    await put({ ...build, offers: [{ kind: 'building', def: 'market', level: 1 }, { kind: 'building', def: 'brander', level: 1 }], board: { ...five, buildings: five.buildings.filter((b) => b.def !== 'market') } }); await away()
    for (const [offer, gift] of [[0, 'coins'], [1, 'forever']] as const) {
      await hold(offer); const all = await good(), mark = (await numbers()).find((m) => giftsOf(all.get(m.cell)!)[0] === gift)
      check(`1. ${gift === 'coins' ? 'монеты' : 'очки навсегда'} там, где нет звёзд`, mark ? `${mark.cell} ${clean(mark.text)}` : 'такой клетки нет', !!mark && clean(mark.text) === signed(all.get(mark.cell)![gift])); await shot(`clear-${gift}-${wide}`)
    }
    // Туман: ни одного числа.
    await put({ ...build, trials: ['fog'] }); await hold(0); await move([2, 3])
    check('2. в тумане чисел нет', `${(await numbers()).length} на клетках, листок «${await leaf()}»`, !(await numbers()).length && !/[+−]\d/.test(await leaf()))
  }

  if (parts.includes('grow')) {
    // Карта поднимет здание, которое уже стоит: горит оно само, а пустые клетки молчат. Игрок не ищет ей новое место.
    interface Call { cell: string; text: string; best: boolean; size: number; rect: Rect }
    const calls = () => run<Call[]>('[...scene.parts.signs.signs.values()].filter((s) => s.el.dataset.up !== undefined).map((s) => { const el = s.body.querySelector(".house-up"), r = el.getBoundingClientRect(); return { cell: s.cell.join(), text: el.innerText.replace(/\\s+/g, " ").trim(), best: s.el.dataset.best !== undefined, size: parseFloat(getComputedStyle(el).fontSize), rect: { x: r.x, y: r.y, w: r.width, h: r.height } } })')
    /** Самый яркий свет пустой клетки и свет здания. */
    const light = () => run<[number, number]>('(() => { const h = scene.parts.build.heat, show = (i) => h.data[i * 8 + 6] * (0.5 + h.data[i * 8 + 4] / 2), all = h.now.spots.map((s, i) => [!!s.house, show(i)]); return [false, true].map((x) => Math.max(0, ...all.filter((a) => a[0] === x).map((a) => a[1]))) })()')
    const phantom = () => run<string>('(() => { const p = scene.parts.build.phantom; return p.group.visible ? [Math.round(p.to.x), Math.round(p.to.z)].join() : "призрака нет" })()'), aim = () => run<string>('scene.parts.build.aim?.cell.join() ?? "мимо"')
    const point = async (x: number, y: number) => { await page.mouse.move(x, y, { steps: 3 }); await pause(180) }, onto = (name: string) => page.locator('.card', { hasText: name }).first()
    const town = (cells: Cell[]): RunState => ({ ...build, board: board(winding, [...cells.map((c, i) => house(i + 1, 'forge', c, i ? 1 : 2)), house(9, 'bakery', [4, 1])]) })
    await put(town([[2, 2]]), 700); const gain = (at: Cell) => worthOf(core.previewBuild(town([[2, 2]]), { type: 'take', offer: 1, at, side: 'left' }))!.stars
    await onto('Кузница').hover(); await pause(250); await counted(); const early = await calls()
    check('16. мышь на карте: здание зовёт, клетки молчат', `${early.map((c) => c.text)}, чисел ${(await numbers()).length}`, early.length === 1 && early[0]!.text === `Улучшить ${signed(gain([2, 2]))}` && !(await numbers()).length)
    await page.mouse.down(); await page.mouse.up(); await pause(450); const [cells, own] = await light(), badge = (await signs()).find((s) => s.def === 'forge')!.text
    check('16. взял карту: призрак уже на здании', `${await phantom()} | ${badge} | листок: ${await leaf()}`, await phantom() === '2,2' && badge.includes('+18') && badge.includes('Улучшить') && await leaf() === 'листка нет')
    check('16. пустые клетки почти без света', `клетки ${cells.toFixed(2)}, здание ${own.toFixed(2)}`, cells > 0 && cells < 0.12 && own === 1 && !(await numbers()).length); await shot(`clear-grow-${wide}`)
    await move([5, 1]); await pause(150); const second = await leaf()
    check('16. пустая клетка: второе здание', `${second} | призрак ${await phantom()}`, second.startsWith(`Второе здание ${signed(gain([5, 1]))}`) && await phantom() === '5,1' && (await calls()).length === 1); await shot(`clear-grow-second-${wide}`)
    // Карту отпускают на само здание: на крышу, на стену, на слово над ним. Рука подсказки целит в тот же прямоугольник.
    const r = await run<Rect>('scene.place({ building: 1 })'), [tag] = (await calls()).map((c) => c.rect), hits: string[] = []
    const roof = await run<[number, number]>('(() => { const h = scene.parts.city.houses.get(1), p = scene.stage.project(h.group.position.clone().setY(h.group.position.y + h.top * 0.92)); return [p.x, p.y] })()')
    for (const [x, y] of [[r.x + r.w * 0.52, r.y + r.h * 0.55], roof, [r.x + r.w * 0.2, r.y + r.h * 0.9], [r.x + r.w * 0.8, r.y + r.h * 0.9], [tag!.x + tag!.w * 0.5, tag!.y + tag!.h * 0.5]] as const) { await point(x, y); hits.push(await aim()); await move([5, 1]) }
    check('10. палец, крыша, края и слово: всё это здание', hits.join(' '), hits.every((c) => c === '2,2'))
    // Мышь дрожит над словом: выбор не прыгает на клетку позади и обратно.
    const still: string[] = []; for (let k = 0; k < 8; k++) { await page.mouse.move(tag!.x + tag!.w * 0.5 + (k % 3), tag!.y + tag!.h * 0.4 + (k % 2)); await pause(60); still.push(await aim()) }
    check('10. мышь на слове: выбор не прыгает', still.join(' '), still.every((c) => c === '2,2'))
    await point(r.x + r.w * 0.52, r.y + r.h * 0.55); const over = await leaf(); check('16. над зданием: листок «Улучшение»', over, over === `Улучшение ${signed(gain([2, 2]))}`); await shot(`clear-grow-over-${wide}`)
    const was = await run<number>('game.worth()'); await page.mouse.down(); await page.mouse.up(); await pause(300)
    check('16. поднял: прибавилось ровно обещанное', `уровень ${await run('game.run.board.buildings[0].level')}, ${await run<number>('game.worth()') - was}`, await run('game.run.board.buildings[0].level') === 3 && await run<number>('game.worth()') - was === gain([2, 2]))
    // Таких зданий несколько: горят все, слово у лучшего, и оно крупнее. Призрак ждёт, куда поведут мышь.
    await put(town([[2, 2], [2, 0], [5, 1]]), 700); await onto('Кузница').click(); await pause(200); await counted(); await pause(200); const many = await calls(), best = many.find((c) => c.best)
    check('16. зданий несколько: лучшее крупнее', many.map((c) => c.text).join(' | '), many.length === 3 && many.filter((c) => c.best).length === 1 && best!.cell === '2,2' && best!.text.startsWith('Улучшить') && many.every((c) => c === best || (c.size < best!.size && /^\+\d+$/.test(c.text))) && await phantom() === 'призрака нет'); await shot(`clear-grow-many-${wide}`)
    await move([0, 3]); const third = await leaf(); check('16. таких уже несколько: «Ещё одно здание»', third, third.startsWith('Ещё одно здание')); await run("game.hold({ kind: 'empty' })")
    await put({ ...town([[2, 2]]), trials: ['fog'] }, 700); await onto('Кузница').click(); await pause(600); const fog = await calls(); check('16. в тумане здание зовёт без числа', fog.map((c) => c.text).join(), fog.length === 1 && fog[0]!.text === 'Улучшить'); await run("game.hold({ kind: 'empty' })")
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
        const grows = state.board.buildings.some((b) => b.def === def && b.level < 3)
        check(`1. ${name}, ${def}: ${grows ? 'клетки молчат' : 'числа видны'}`, `подписано ${marks.length}, накладка ${deep.map((d) => d.toFixed(0)).join('/')}, под листком лучших ${under.length}`, Math.max(...deep) <= 3 && under.length <= 1 && marks.length > 0 === !grows)
      }
      await shot(`clear-dense-${state.board.buildings.length}-${wide}`)
    }
  }

  if (parts.includes('column')) {
    // Три здания друг за другом: таблички идут ровным шагом, и каждое здание видно. Доля здания, которую не закрыли таблички: точка его, если луч мыши попал в него первым.
    const seen = () => run<Record<string, number>>(`(() => {
      const { city, signs, build } = scene.parts, houses = [...city.houses.values()], groups = houses.map((h) => h.group), plates = [...signs.signs.values(), ...signs.stars.values()].filter((s) => Number(getComputedStyle(s.el).opacity) > 0.5).map((s) => s.body.getBoundingClientRect()), out = {}
      const hits = houses.map(() => [0, 0]), step = innerWidth / 200
      for (const h of houses) { const p = scene.place({ building: h.id }); h.box = p }
      const x0 = Math.min(...houses.map((h) => h.box.x)) - 20, x1 = Math.max(...houses.map((h) => h.box.x + h.box.w)) + 20, y0 = Math.min(...houses.map((h) => h.box.y)) - 60, y1 = Math.max(...houses.map((h) => h.box.y + h.box.h)) + 60
      for (let x = x0; x < x1; x += step) for (let y = y0; y < y1; y += step) { let o = build.picker.at({ clientX: x, clientY: y }, groups)?.object; while (o && !groups.includes(o)) o = o.parent; const i = o ? groups.indexOf(o) : -1; if (i < 0) continue; hits[i][0]++; if (!plates.some((r) => x > r.left && x < r.right && y > r.top && y < r.bottom)) hits[i][1]++ }
      houses.forEach((h, i) => { out[h.def + ' ' + h.cell.join()] = hits[i][1] / hits[i][0] }); return out
    })()`)
    const tell = (all: Record<string, number>) => Object.entries(all).map(([k, v]) => `${k}: ${Math.round(v * 100)}%`).join(', '), stack = async () => { const list = (await signs()).filter((s) => !s.gone); return Math.max(0, ...list.flatMap((a, i) => list.slice(i + 1).map((b) => over(a.rect, b.rect)))) }
    await put(column, 700); await away(); await pause(250)
    // Как было: табличка всегда над крышей.
    await run('(() => { const S = scene.parts.signs; S.stands = () => false; S.stale = true; scene.stage.invalidate() })()'); await pause(400); const old = await seen(); await shot(`clear-column-old-${wide}`)
    await run('(() => { const S = scene.parts.signs; delete S.stands; S.stale = true; scene.stage.invalidate() })()'); await pause(400); const now = await seen(), deep = await stack(); await shot(`clear-column-${wide}`)
    check('5. в колонке видно каждое здание', tell(now), Math.min(...Object.values(now)) >= 0.5); console.log('    было', tell(old))
    check('5. таблички колонки не касаются друг друга', `${deep.toFixed(0)} точек, размер ${await run('scene.parts.signs.size')}`, deep <= 2 && await run<number>('scene.parts.signs.size') >= 0.86)
    const rows = (await signs()).filter((s) => [4, 5, 6].includes(s.id)).map((s) => s.rect.y + s.rect.h / 2), pitch = rows.slice(1).map((y, i) => y - rows[i]!)
    check('5. шаг между ними ровный', pitch.map((x) => x.toFixed(0)).join(', '), Math.min(...pitch) > 0.055 * wide)
    // Карта в руке: числа на клетках таблички по-прежнему не закрывают.
    await put({ ...column, picksLeft: 1, offers: [{ kind: 'building', def: 'forge', level: 1 }] }, 700); await away(); await hold(0); check('5. с картой в руке числа видны', `${(await numbers()).length} чисел, накладка ${(await hidden()).toFixed(0)}`, (await numbers()).length > 3 && await hidden() <= 3); await shot(`clear-column-card-${wide}`); await run("game.hold({ kind: 'empty' })")
    // Ход: одно здание отвечает сразу нескольким кубикам, прибавки выходят по очереди и не ложатся друг на друга.
    const rolled = core.apply(column, { type: 'roll' }); if (!rolled.ok) throw new Error(rolled.refusal)
    await put({ ...rolled.state, tribute: 1e9 }, 600)
    await run(`(() => { const { ride } = scene.parts, give = ride.give.bind(ride); window.answers = []; ride.give = (cue) => { const n = ride.gifts.length; give(cue); for (const g of ride.gifts.slice(n)) answers.push({ house: cue.event.building, t: cue.event.t, at: ride.now }) }; scene.stage.manual = true; game.send({ type: 'launch' }) })()`); await pause(60)
    const lap = await run<{ worst: number; crowd: number }>('(() => { const { ride, labels } = scene.parts; let worst = 0, crowd = 0; for (let i = 0; i < 1500 && ride.finish; i++) { scene.stage.step(1 / 60, false); const g = ride.gifts.filter((x) => x.label.on && x.label.ink > 0.3).map((x) => labels.box(x.label)); if (g.length > crowd) { crowd = g.length; window.peak = i } g.forEach((a, n) => g.slice(n + 1).forEach((b) => { worst = Math.max(worst, Math.min((a.w + b.w) / 2 - Math.abs(a.x - b.x), (a.h + b.h) / 2 - Math.abs(a.y - b.y))) })) } return { worst, crowd } })()')
    const beats = await run<{ house: number; t: number; at: number }[]>('window.answers'), gaps = beats.flatMap((a, i) => { const b = beats[i + 1]; return b && b.house === a.house && b.t === a.t ? [b.at - a.at] : [] })
    check('5. прибавки не ложатся друг на друга', `накладка ${lap.worst.toFixed(1)}, разом до ${lap.crowd}`, lap.worst <= 4 && lap.crowd > 2)
    check('5. одно здание отвечает кубикам по очереди', `${gaps.length} раз, от ${Math.min(...gaps).toFixed(3)} с`, gaps.length > 3 && Math.min(...gaps) > 0.015)
    await page.waitForTimeout(50); await run('scene.stage.manual = false')
  }

  if (parts.includes('bridge')) {
    /** Куски моста на поле: модель, клетка и вдоль какой оси он стоит. */
    const spans = () => run<string[]>("scene.parts.city.paving.slabs.filter((s) => /bridge|deck/.test(s.name)).map((s) => s.name + ' ' + s.cell.join() + ' ' + (Math.abs(Math.sin(s.yaw)) > 0.7 ? 'поперёк' : 'вдоль')).sort()"), said = () => run<string>('document.querySelector(".oops.on")?.innerText ?? "молчит"')
    const under = (what: string) => run<string>(`(() => { const r = ui.place('${what}'); if (!r) return 'места нет'; const B = scene.parts.build, a = B.under.call(B, (B.at({ clientX: r.x + r.w / 2, clientY: r.y + r.h - 6 }), B.ground)); return a ? a.join() : 'мимо' })()`)
    await put(river, 600); await away(); await run("game.hold({ kind: 'piece', piece: 'bridge' })"); await counted(); await pause(250)
    const cells = await run<string[]>('scene.parts.build.heat.ready.spots.map((s) => s.cell.join())'), wet = ['4,0', '3,4', '3,5']
    check('17. мост в руке: светится вода с берегами и своя прямая дорога', cells.join(' '), wet.every((c) => cells.includes(c)) && !['4,1', '4,2', '3,3', '4,3', '7,1', '0,1', '7,4'].some((c) => cells.includes(c))); await shot(`clear-bridge-hand-${wide}`)
    const goal = await under('bridgeTo'); check('17. рука подсказки ведёт на свободную воду', goal, wet.includes(goal))
    await move(goal.split(',').map(Number) as unknown as Cell); check('17. листок говорит, что будет дальше', await leaf(), (await leaf()).endsWith('Потом протяни через него дорогу.')); await page.mouse.down(); await page.mouse.up(); await away(); await pause(700)
    check('17. мост на воде без дороги виден и стоит поперёк', (await spans()).join(', '), (await spans()).includes(`bridge ${goal} поперёк`)); await shot(`clear-bridge-idle-${wide}`)
    // Дорога через мост ещё не идёт: подсказка зовёт протянуть её, и к мосту лежит пунктир.
    await run('(() => { window.asking = true; const ask = () => { window.pull = ui.place("bridgePull"); if (asking) requestAnimationFrame(ask) }; ask() })()'); await page.waitForFunction('!!window.pull && !!scene.parts.build.bent', undefined, { timeout: 9000 }); await pause(250)
    check('17. пунктир ведёт к мосту', `${await run('scene.parts.build.bent.to.join()')}, мост на ${await under('bridge')}`, await run('scene.parts.build.bent.to.join()') === goal && await run<boolean>('scene.parts.build.dashes.mesh.visible')); await shot(`clear-bridge-call-${wide}`); await run('window.asking = false'); await pause(400)
    // Щелчок по нему берёт его обратно. Отпустил где нельзя: мост в ящике, причина словами.
    for (const [cell, want] of [[[4, 1], 'Здесь уже стоит мост.'], [[1, 3], 'Поставь мост на воду или на дорогу.'], [[3, 3], 'Мосту нужна трава с двух сторон.'], [[3, 2], 'Эта клетка занята.']] as const) {
      await put(river, 350); await run("game.hold({ kind: 'piece', piece: 'bridge' })"); await move(cell as unknown as Cell); await page.mouse.down(); await page.mouse.up(); await pause(200)
      const word = await said(); check(`17. отпустил мост на ${cell}`, `${word} | в руке ${await run('game.hand.kind')}, в ящике ${await run('game.run.pieceBox.join()')}`, word === want && await run('game.hand.kind') === 'empty' && await run('game.run.pieceBox.join()') === 'bridge')
    }
    await put(bent, 700); await away(); await pause(200); const corner = await spans(); check('17. поворот на мосту: площадка, а не кривой мост', corner.join(', '), corner.filter((s) => s.startsWith('deck_turn')).length === 2 && !corner.some((s) => s.startsWith('bridge'))); await shot(`clear-bridge-turn-${wide}`)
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
    check('2. тянем: камней стало три', `горит ${drag.lit}, новых ${drag.add}, листок ${during}`, drag.lit === 3 && drag.add === 2 && /^\+\d+ 3 касания 11 \/ 11$/.test(during)); await shot(`clear-drag-${wide}`)
    await page.mouse.up(); await pause(500)
    check('2. отпустили: листок ещё стоит, камни остались', `${await leaf('.plan.stay')} | горит ${(await signs())[0]!.lit}`, await leaf('.plan.stay') === during && (await signs())[0]!.lit === 3)

    await page.mouse.move(wide * 0.2, 5); await put(long)
    const want = reachOf(long), red = () => run<string[]>('(() => { const out = []; for (const g of [scene.parts.city.paving, scene.parts.build.same]) if (g.group.visible && g.group.parent.visible) for (const { meshes, slabs } of g.stacks.values()) slabs.forEach((s, i) => { if (meshes[0].instanceColor.getX(i) > 0.4 && meshes[0].instanceColor.getY(i) < 0.3) out.push(s.cell.join()) }); for (const { slabs } of scene.parts.build.far.stacks.values()) if (scene.parts.build.far.group.visible) out.push(...slabs.map((s) => s.cell.join())); return [...new Set(out)].sort() })()')
    const boots = () => run<number>('scene.parts.build.boots.length'), rest = await red()
    check('3. дальние клетки красные, на границе сапог', `${rest.join(' ')} | сапогов ${await boots()}`, rest.join() === [...want.beyond].sort().join() && rest.length === 4 && await boots() === 1); await shot(`clear-long-${wide}`)
    await move([3, 1]); await page.mouse.down(); await move([2, 2], 8)
    check('3. потянули короче: красного нет', `${(await red()).length} клеток, листок ${await leaf()}`, !(await red()).length && !(await boots()) && /7 \/ 11( \S+ потеряет (2 касания|касание)\.)?$/.test(await leaf()))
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
    const houses = await why(crowd.after, [6, 2]); check('5. мешают здания, и они краснеют', `${houses} красных ${await red()}`, houses === 'Мешают здания.' && await red() > 0); await shot(`clear-why-houses-${wide}`)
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
    check('5. в уроке «Здание» дорога не отвечает на мышь', `курсор и свет «${still}», тянется ${held}`, still === '|0' && !held)
    // Дорога с карманом, и карта стоит у неё одно, два или три раза: столько камней и лежит на клетке. В самом показе дорога прямая, карман прокладываем здесь.
    await start('cards'); await run("(() => { const r = game.run; game.run = { ...r, board: { ...r.board, streets: [{ ...r.board.streets[0], cells: [[0, 2], [1, 2], [2, 2], [2, 1], [3, 1], [4, 1], [4, 2], [5, 2], [6, 2]] }] } }; scene.show(game.run); game.emit('state', { run: game.run, events: [] }) })()"); await pause(500); await away(); await hold(0)
    const able = (await gains()).filter((g) => gainOf(g) > 0).length, marked = await numbers()
    check('1. в показе подписаны все клетки с прибавкой', `${marked.length} из ${able}`, marked.length === able && marked.length > 6); await shot(`clear-lesson-cards-${wide}`)
    const street = await run<Board>('game.run.board'), rocks = (m: Mark) => (/^(.)\1*$/u.test(m.text) && m.text !== clean(m.text) ? m.text.length : 0), true_ = (m: Mark) => touchesOf(street, m.cell.split(',').map(Number) as unknown as Cell).length
    check('8. на клетках касания, а не звёзды', marked.map((m) => `${m.cell} ${rocks(m)}`).join(', '), marked.every((m) => rocks(m) === true_(m)) && new Set(marked.map(rocks)).size === 3)
    const warm = await run<Record<string, number>>('(() => { const h = scene.parts.build.heat; return Object.fromEntries(h.now.spots.map((s, i) => [s.cell.join(), h.data[i * 8 + 4] * h.data[i * 8 + 6]])) })()'), glow = (n: number) => marked.filter((m) => rocks(m) === n).map((m) => warm[m.cell]!)
    check('8. где касаний больше, там ярче', [3, 2, 1].map((n) => Math.min(...glow(n)).toFixed(2)).join(' > '), Math.min(...glow(3)) > Math.max(...glow(2)) + 0.2 && Math.min(...glow(2)) > Math.max(...glow(1)) + 0.1 && marked.every((m) => m.best === (rocks(m) === 3)))
    const stars = () => run<number>('document.querySelectorAll(".plan.on .g-points, .tips.on .tip-foot .g-points").length')
    await move([1, 1]); const two = await leaf(); check('8. листок: «2 касания», звёзд нет', two, two === '2 касания' && !(await stars())); await shot(`clear-lesson-cards-aim-${wide}`)
    await move([3, 3]); const far = await leaf(); check('8. дорога не доходит: листок говорит словами', far, far === 'Дорога сюда не доходит.')
    // Наведение на карту отвечает так же, а подсказка карты в уроке не показывает сценку «плохо» и «хорошо» и мест не советует.
    await run("game.hold({ kind: 'empty' })"); await pause(200); const card = (await page.locator('.card').first().boundingBox())!; await page.mouse.move(card.x + card.width / 2, card.y + card.height * 0.6, { steps: 3 }); await pause(700)
    check('9. карта под мышью показывает камни', `${(await numbers()).length} из ${able}`, (await numbers()).length === able && (await numbers()).every((m) => rocks(m) > 0)); await pause(700)
    check('9. подсказка карты в уроке молчит о приёме', 'сценка и совет', !(await run<boolean>('!!document.querySelector(".tips.on .tip-demo")'))); await away(); await pause(260)
    // Задача: клетки горят ровно, чисел нет ни у карты в руке, ни под мышью. О клетке, куда целятся, листок говорит касания.
    await run("game.send({ type: 'take', offer: 0, at: [3, 2] })"); await pause(500)
    await run("(() => { const g = game; for (const c of [{ type: 'roll' }]) g.send(c) })()"); await page.waitForFunction('!game.busy'); await run("(() => { game.run = { ...game.run, tribute: 1 }; game.send({ type: 'launch' }) })()"); await pause(300); await run('window.scene.skip()'); await page.waitForFunction('!game.busy && game.run.round === 2 && !document.querySelector(".path.cheer")', undefined, { timeout: 12000 }); await pause(900)
    await away(); await hold(1); await pause(500); const lit = await run<number[]>('(() => { const h = scene.parts.build.heat; return h.now.spots.map((s, i) => h.data[i * 8 + 6]).filter((x) => x > 0) })()')
    check('9. в задаче клетки горят ровно и без чисел', `чисел ${(await numbers()).length}, клеток ${lit.length}`, !(await numbers()).length && lit.length > 12 && new Set(lit.map((x) => x.toFixed(2))).size === 1); await shot(`clear-lesson-puzzle-${wide}`)
    await move([1, 1]); const aim = await leaf(); check('9. листок в задаче говорит касания', aim, aim === '2 касания'); await away(); await hold(2); await pause(500)
    check('9. карта улучшения в задаче зовёт к зданию без числа', await run<string>('[...document.querySelectorAll(".house-up")].map((e) => e.innerText).join("|")'), (await run<string>('[...document.querySelectorAll(".house-up")].map((e) => e.innerText).join("|")')) === 'Улучшить'); await run("game.hold({ kind: 'empty' })")
    await start('bend')
    await run('(() => { window.asking = true; const ask = () => { window.ends = [scene.place("bend"), scene.place("bendTo")]; if (asking) requestAnimationFrame(ask) }; ask() })()')
    await page.waitForFunction('!!window.ends?.[0] && !!window.ends?.[1]', undefined, { timeout: 12000 }); await page.waitForFunction('!!scene.parts.build.bent && scene.parts.build.dashes.mesh.visible', undefined, { timeout: 9000 }); await pause(200); await shot(`clear-lesson-bend-${wide}`)
    const [from, to] = await run<[Rect, Rect]>('ends'), mid = (r: Rect) => [r.x + r.w / 2, r.y + r.h / 2] as const
    await run('window.asking = false'); await page.mouse.move(...mid(from), { steps: 3 }); await counted(); await pause(150); const pulls = await numbers()
    check('8. над дорогой тоже камни', pulls.map((m) => `${m.cell} ${rocks(m)}`).join(', '), pulls.length > 4 && pulls.every((m) => rocks(m) === (m.best ? 3 : 2)))
    await page.mouse.down(); await page.mouse.move(...mid(to), { steps: 8 }); await pause(200); const drag = await leaf()
    check('8. тянем дорогу: одни касания, о длине ещё не говорили', drag, drag === '3 касания' && !(await stars())); await shot(`clear-lesson-bend-drag-${wide}`)
    await page.mouse.up(); await pause(400)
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
    await go('seen.some((e) => e.e === "combo")', 9); check('4. комбинация: «106 ★ × 2»', await plate(), /^.+ [\d ]+ × [\d,]+$/.test(await plate()))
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
  if (parts.includes('combo')) {
    // Пара выпадает почти всегда: казна её называет, а празднует настоящие комбинации.
    await run(`(() => { const { fx, world, scales } = scene.parts, burst = fx.burst.bind(fx), shake = world.shake.bind(world), count = scales.count.bind(scales); window.joy = null; let on = false; fx.burst = (b, n, ...a) => { if (on) joy.sparks += n; return burst(b, n, ...a) }; world.shake = (p) => { if (window.joy && !window.joy.done) joy.shake += p; return shake(p) }; scales.count = (e, s) => { if (e.e !== 'combo') { if (window.joy) joy.done = true; return count(e, s) } window.joy = { name: e.combo, sparks: 0, shake: 0 }; on = true; count(e, s); on = false }; scene.stage.manual = true; window.go = (done, more) => { for (let i = 0; i < 1500 && !done(); i++) scene.stage.step(1 / 60, false); for (let k = 0; k < more; k++) scene.stage.step(1 / 60, false); scene.stage.renderNow() } })()`)
    const joys: { sparks: number; shake: number }[] = []
    for (const [name, pips] of [['Нет комбинации', [1, 2, 4, 6, 3]], ['Пара', [6, 6, 4, 3, 1]], ['Две пары', [6, 6, 4, 4, 1]], ['Сет', [6, 6, 6, 3, 1]], ['Каре', [6, 6, 6, 6, 1]]] as const) {
      // Без стрита: четвёртый кубик ничего не собирает.
      const tray = ride.tray.map((t, i) => ({ ...t, face: (name === 'Нет комбинации' ? [1, 2, 4, 6, 6][i]! : pips[i]!) - 1 })).slice(0, name === 'Нет комбинации' ? 4 : 5), state: RunState = { ...ride, amulets: [], tray, sample: tray, dice: ride.dice.slice(0, tray.length), board: board(straight, []) }
      await run('scene.stage.manual = false'); await put(state, 300); await run("scene.stage.manual = true; window.joy = null; game.send({ type: 'launch' })"); await pause(50); await run('go(() => window.joy, 5)')
      const got = await run<{ sparks: number; shake: number }>('({ ...joy })'), text = await run<string>('document.querySelector(".scales-board").innerText.replace(/\\s+/g, " ").trim()'); joys.push(got)
      check(`1. казна: ${name}`, `${text}, искр ${got.sparks}, толчок ${got.shake.toFixed(2)}`, text.startsWith(name)); await shot(`clear-combo-${joys.length}-${wide}`)
      await run('scene.skip(); scene.stage.manual = false'); await page.waitForFunction('!game.busy', undefined, { timeout: 9000 })
    }
    const [none, pair, pairs, set, four] = joys as [(typeof joys)[0], (typeof joys)[0], (typeof joys)[0], (typeof joys)[0], (typeof joys)[0]]
    check('1. пара не празднует, Каре празднует громче Сета', joys.map((j) => j.sparks).join(' < '), [none, pair, pairs].every((j) => !j.sparks && !j.shake) && set.sparks > 0 && four.sparks > 2 * set.sparks && four.shake > set.shake)
  }
  if (bad) throw new Error(`Не сошлось: ${bad}`)
}
