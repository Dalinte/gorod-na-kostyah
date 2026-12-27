// Город читается без слов: таблички над домами, прибавки на клетках, предел дороги, казна и копии. Судит сам, кончается ошибкой, если что-то не сошлось.
//   npm run quick -- --query "?fixture=launch-simple" --steps tools/steps/scene-clear.ts --wait 0        и ещё раз с --size 1366x768
//   PART=city,hand,road,lesson,ride выбирает части, без PART идут все. Снимки ложатся в .shots/clear-*.png
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { core } from '../../src/core/index.ts'
import { BUILDINGS } from '../../src/content/index.ts'
import type { Board, Cell, RunState } from '../../src/core/types.ts'
import { touchesOf } from '../../src/scene/path.ts'
import { reachOf } from '../../src/scene/reach.ts'

const read = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, 'utf8')) as { before: RunState; after: RunState }
const simple = read('launch-simple'), rich = read('launch-rich'), wave2 = read('launch-wave2')
const house = (id: number, def: string, cell: Cell, level: 1 | 2 = 1) => ({ id, def, cell, level, counters: [] })
const board = (cells: Cell[], buildings: Board['buildings']): Board => ({ streets: [{ id: 'main', cells }], pieces: [], buildings })
const straight: Cell[] = [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]]
const winding: Cell[] = [[0, 2], [1, 2], [1, 1], [2, 1], [3, 1], [3, 2], [3, 3], [4, 3], [4, 2], [5, 2], [6, 2]]
/** Пять домов Предместья: Кузницу дорога обходит с трёх сторон, Рынок стоит вдали и молчит, Угольному двору дорога не нужна. */
const five = board(winding, [house(1, 'forge', [2, 2], 2), house(2, 'bakery', [2, 0]), house(3, 'mirrorshop', [1, 3]), house(4, 'market', [5, 0]), house(5, 'coalyard', [4, 1])])
const build: RunState = { ...simple.after, nextId: 50, picksLeft: 1, board: five, offers: [{ kind: 'building', def: 'hammer', level: 1 }, { kind: 'building', def: 'forge', level: 1 }, { kind: 'building', def: 'mill', level: 1 }] }
const aside: RunState = { ...simple.after, offers: null, picksLeft: 0, board: board(straight, [house(1, 'forge', [3, 1])]) }
/** Пятнадцать клеток, а обычный кубик проедет одиннадцать. */
const long: RunState = { ...simple.after, offers: null, picksLeft: 0, board: board([[0, 2], [1, 2], [1, 1], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [5, 1], [4, 1], [3, 1], [3, 2], [4, 2], [5, 2], [6, 2]], [house(1, 'forge', [2, 1]), house(2, 'mill', [4, 3])]) }
const ride: RunState = { ...simple.before, launch: 2, launchesLeft: 2, gathered: 160, stats: { ...simple.before.stats, launches: 1 }, board: build.board }

interface Rect { x: number; y: number; w: number; h: number }
interface Seen { id: number; def: string; text: string; lit: number; add: number; lost: number; dark: number; pale: boolean; rect: Rect }

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const run = <T>(code: string) => page.evaluate(code) as Promise<T>, pause = (ms: number) => page.waitForTimeout(ms), wide = page.viewportSize()!.width
  const parts = (process.env.PART ?? 'city,hand,road,lesson,ride').split(',')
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
  /** Все таблички города: что написано, сколько огоньков, где стоят. */
  const signs = () => run<Seen[]>(`[...scene.parts.signs.signs.values()].map((s) => { const r = s.body.getBoundingClientRect(), n = (c) => s.dots.querySelectorAll('.' + c).length; return { id: s.id, def: s.def, text: s.body.innerText.replace(/\\s+/g, ' ').trim(), lit: n('lit'), add: n('add'), lost: n('lost'), dark: n('dark'), pale: Number(getComputedStyle(s.el).opacity) < 0.9, rect: { x: r.x, y: r.y, w: r.width, h: r.height } } })`)
  const numbers = () => run<{ cell: string; text: string }[]>('scene.parts.build.numbers.filter((n) => n.label.on).map((n) => ({ cell: n.cell.join(), text: n.label.text }))')
  const leaf = (which = '.plan.on:not(.stay)') => run<string>(`document.querySelector(${JSON.stringify(which)})?.innerText.replace(/\\s+/g, ' ').trim() ?? 'листка нет'`)
  const over = (a: Rect, b: Rect) => Math.min(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  const needs = (def: string) => BUILDINGS.find((b) => b.id === def)!.effects.some((e) => e.on === 'pass' || e.on === 'stall')

  if (parts.includes('city')) {
    for (const [name, state] of [['один дом', aside], ['Предместье, 5 домов', build], ['Холм, 15 домов', rich.after], ['Гавань, 17 домов', wave2.after]] as const) {
      await put(state, 700)
      const list = await signs(), treasury = await run<Rect>('scene.place("treasury")')
      const wrong = list.filter((s) => { const b = state.board.buildings.find((x) => x.id === s.id)!, n = touchesOf(state.board, b.cell).length; return needs(s.def) ? s.lit !== n || s.dark !== (n ? 0 : 1) : s.lit + s.dark > 0 })
      check(`1. ${name}: таблички и огоньки`, `${list.length} из ${state.board.buildings.length}, с огоньками ${list.filter((s) => s.lit).length}, молчат ${list.filter((s) => s.dark).length}, без дороги ${list.filter((s) => !needs(s.def)).length}`, list.length === state.board.buildings.length && !wrong.length)
      const clash = Math.max(0, ...list.flatMap((a, i) => list.slice(i + 1).map((b) => over(a.rect, b.rect)))), onTreasury = Math.max(0, ...list.map((s) => over(s.rect, treasury)))
      check(`1. ${name}: ничего не накрыто`, `друг на друга ${clash.toFixed(0)} точек, на казну ${onTreasury.toFixed(0)}, размер ${await run('scene.parts.signs.size')}`, clash <= 5 && onTreasury <= 5)
      await shot(`clear-city-${state.board.buildings.length}-${wide}`)
    }
  }

  if (parts.includes('hand')) {
    await put(build); await page.mouse.move(wide * 0.2, 5)
    await run('game.hold({ kind: "offer", offer: 0 })'); await counted(); await pause(200)
    const gains = await run<(number | null)[]>('scene.parts.build.heat.ready.gains'), marked = await numbers(), best = Math.max(...gains.map((g) => g ?? 0)), value = (t: string) => Number(t.replace(/[^\d]/g, ''))
    check('2. на лучших клетках прибавка', marked.map((m) => `${m.cell} ${m.text}`).join(', '), marked.length > 0 && marked.length <= 6 && value(marked[0]!.text) === Math.round(best) && gains.filter((g) => Math.round(g ?? 0) === Math.round(best)).length === marked.filter((m) => value(m.text) === Math.round(best)).length)
    check('2. таблички бледнеют', (await signs()).map((s) => (s.pale ? 'бледная' : 'яркая')).join(' '), (await signs()).every((s) => s.pale))
    await shot(`clear-card-${wide}`)
    const goal = marked[0]!.cell.split(',').map(Number) as unknown as Cell
    await move(goal); const own = await leaf()
    check('2. листок: прибавка, и только', own, new RegExp(`^\\+${marked[0]!.text.slice(1)}( \\d+ / \\d+)?$`).test(own) && !(await numbers()).some((m) => m.cell === goal.join()))
    await move([0, 0]); const no = await leaf()
    check('2. отказ одной фразой', no, /^[А-ЯЁ][^.]+\.$/.test(no))
    // Дом встаёт на дорогу: она обходит его, и у соседей меняются огоньки. Клетку, где это удаётся, находит ядро.
    const count = (b: Board) => b.buildings.filter((x) => x.id < 50).map((x) => touchesOf(b, x.cell).length).join()
    const bends = winding.find((c) => (['left', 'right'] as const).some((side) => { const p = core.previewBuild(build, { type: 'take', offer: 0, at: c, side }); return p.ok && count(p.board!) !== count(build.board) }))!
    await move(bends); const drift = (await signs()).filter((s) => s.add || s.lost)
    check('2. огоньки соседей меняются на глазах', drift.map((s) => `${s.def} +${s.add} −${s.lost}`).join(', ') + ` | листок ${await leaf()}`, drift.length > 0 && drift.every((s) => !s.pale) && /^[+−]\d+ \d+ \/ \d+$/.test(await leaf()))
    await shot(`clear-card-road-${wide}`)
    // Такая же карта: дом зовёт к себе, под мышью видно, каким он станет.
    await page.mouse.move(wide * 0.2, 5); await run('game.hold({ kind: "empty" }); game.hold({ kind: "offer", offer: 1 })'); await counted(); await pause(200)
    const call = (await signs()).find((s) => s.def === 'forge')!, was = call.text
    await move([2, 2]); const grown = (await signs()).find((s) => s.def === 'forge')!.text
    check('2. такая же карта: дом зовёт и показывает новый уровень', `${was} | под мышью ${grown}`, /\+\d+/.test(was) && !call.pale && grown.includes('+18')); await shot(`clear-same-${wide}`)
    // Туман: ни одного числа.
    await put({ ...build, trials: ['fog'] }); await run('game.hold({ kind: "offer", offer: 0 })'); await counted(); await move([2, 3])
    check('2. в тумане чисел нет', `${(await numbers()).length} на клетках, листок «${await leaf()}»`, !(await numbers()).length && !/[+−]\d/.test(await leaf()))
  }

  if (parts.includes('road')) {
    await put(aside); await move([3, 2]); await counted(); await pause(150)
    const light = await numbers(), goal = light[0]!.cell.split(',').map(Number) as unknown as Cell
    check('2. над дорогой видно, куда тянуть', light.map((m) => `${m.cell} ${m.text}`).join(', '), light.length > 0 && light.length <= 6)
    await page.mouse.down(); await move(goal, 8); await pause(150)
    const drag = (await signs())[0]!, during = await leaf()
    check('2. тянем: огоньков стало три', `горит ${drag.lit}, новых ${drag.add}, листок ${during}`, drag.lit === 3 && drag.add === 2 && /^\+\d+ 11 \/ 11$/.test(during)); await shot(`clear-drag-${wide}`)
    await page.mouse.up(); await pause(500)
    check('2. отпустили: листок ещё стоит, огоньки остались', `${await leaf('.plan.stay')} | горит ${(await signs())[0]!.lit}`, await leaf('.plan.stay') === during && (await signs())[0]!.lit === 3)

    await page.mouse.move(wide * 0.2, 5); await put(long)
    const want = reachOf(long), red = () => run<string[]>('(() => { const out = []; for (const g of [scene.parts.city.paving, scene.parts.build.same]) if (g.group.visible && g.group.parent.visible) for (const { meshes, slabs } of g.stacks.values()) slabs.forEach((s, i) => { if (meshes[0].instanceColor.getX(i) > 0.4 && meshes[0].instanceColor.getY(i) < 0.3) out.push(s.cell.join()) }); for (const { slabs } of scene.parts.build.far.stacks.values()) if (scene.parts.build.far.group.visible) out.push(...slabs.map((s) => s.cell.join())); return [...new Set(out)].sort() })()')
    const boots = () => run<number>('scene.parts.build.boots.length'), rest = await red()
    check('3. дальние клетки красные, на границе сапог', `${rest.join(' ')} | сапогов ${await boots()}`, rest.join() === [...want.beyond].sort().join() && rest.length === 4 && await boots() === 1); await shot(`clear-long-${wide}`)
    await move([3, 1]); await page.mouse.down(); await move([2, 2], 8)
    check('3. потянули короче: красного нет', `${(await red()).length} клеток, листок ${await leaf()}`, !(await red()).length && !(await boots()) && /7 \/ 11$/.test(await leaf()))
    await page.mouse.up(); await pause(300)
    // Дорога уже длинная: ядро находит, за какую клетку её потянуть, чтобы кубики перестали доезжать.
    const edge: RunState = { ...aside, board: board(winding, [house(1, 'forge', [2, 2])]) }
    const pulls = winding.slice(1, -1).flatMap((grab) => Array.from({ length: 35 }, (_, i): [Cell, Cell] => [grab, [i % 7, Math.floor(i / 7)]]))
    const [grab, to] = pulls.find(([g, t]) => { const cells = core.bendStreet(edge, 'main', g, t), p = cells && core.previewBuild(edge, { type: 'pave', street: 'main', cells }); return !!p?.ok && reachOf(edge, p.board!).beyond.size > 1 })!
    await put(edge); await move(grab); await page.mouse.down(); await move(to, 8)
    check('3. потянули длиннее: видно ещё в руке', `${(await red()).join(' ')} | листок ${await leaf()}`, (await red()).length > 1 && await boots() === 1); await shot(`clear-long-drag-${wide}`)
    await page.mouse.move(wide * 0.2, 5); await page.mouse.up(); await pause(200)
  }

  if (parts.includes('lesson')) {
    const start = async (id: string) => { await run(`(() => { game.hold({ kind: 'empty' }); game.startLesson('${id}') })()`); await page.waitForFunction('!!scene.place("gate")', undefined, { timeout: 15000 }); await run('document.head.append(Object.assign(document.createElement("style"), { textContent: ".hint, .spot { display: none !important }" }))'); await pause(500); for (let i = 0; i < 8 && await page.locator('.news.on .plate').count(); i++) { await page.locator('.news.on .plate').last().click(); await pause(350) } }
    await start('house'); await move([3, 2]); await pause(250)
    const still = await run<string>('document.querySelector("#scene").style.cursor + "|" + (scene.parts.build.heat.now?.spots.length ?? 0)')
    await page.mouse.down(); await move([3, 1]); const held = await run<boolean>('scene.parts.build.drag !== null'); await page.mouse.up(); await run('game.hold({ kind: "empty" })')
    check('5. в уроке «Дом» дорога не отвечает на мышь', `курсор и свет «${still}», тянется ${held}`, still === '|0' && !held)
    await page.mouse.move(wide * 0.2, 5); await run('game.hold({ kind: "offer", offer: 0 })'); await counted(); await pause(150)
    const gains = await run<(number | null)[]>('scene.parts.build.heat.ready.gains'), marked = await numbers()
    check('2. в уроке подписаны все клетки с прибавкой', `${marked.length} из ${gains.filter((g) => (g ?? 0) > 0).length}`, marked.length === gains.filter((g) => (g ?? 0) > 0).length && marked.length > 6); await shot(`clear-lesson-house-${wide}`)
    await start('bend')
    await run('(() => { window.asking = true; const ask = () => { window.ends = [scene.place("bend"), scene.place("bendTo")]; if (asking) requestAnimationFrame(ask) }; ask() })()')
    await page.waitForFunction('!!window.ends?.[0] && !!window.ends?.[1]', undefined, { timeout: 12000 }); await counted(); await pause(200); await shot(`clear-lesson-bend-${wide}`)
    const [from, to] = await run<[Rect, Rect]>('ends'), mid = (r: Rect) => [r.x + r.w / 2, r.y + r.h / 2] as const
    await run('window.asking = false'); await page.mouse.move(...mid(from), { steps: 3 }); await page.mouse.down(); await page.mouse.move(...mid(to), { steps: 8 }); await pause(150); await page.mouse.up(); await pause(400)
    check('5. рука урока огибает дом тремя касаниями', `горит ${(await signs())[0]!.lit}, дорога ${await run('game.run.board.streets[0].cells.length')}`, (await signs())[0]!.lit === 3)
  }

  if (parts.includes('ride')) {
    await put(ride, 700)
    // Искра вспыхивает ровно на огоньке того касания, где сейчас кубик.
    const off = await run<number[]>(`(() => { const S = scene.parts.signs, s = S.signs.get(1), mid = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2] }; return ${JSON.stringify(touchesOf(ride.board, [2, 2]))}.map((cell, i) => { S.hit(1, cell); const [x, y] = mid(s.spark), [u, v] = mid(s.dots.children[i]); return Math.hypot(x - u, y - v) }) })()`)
    check('1. искра встаёт на свой огонёк', off.map((d) => d.toFixed(1)).join(', ') + ' точек мимо', off.length === 3 && off.every((d) => d <= 2)); await pause(450)
    const before = core.totalOf(ride), loss = (id: number) => before - core.totalOf({ ...ride, board: { ...ride.board, buildings: ride.board.buildings.filter((b) => b.id !== id) } })
    const mode = () => run<string>('document.querySelector(".scales").dataset.mode')
    check('4. до хода таблички казны нет', await mode(), await mode() === 'off')
    await run(`(() => { window.seen = []; window.said = new Set(); window.jumps = new Set(); game.on('beat', ({ event }) => seen.push(event)); const { labels, signs } = scene.parts, pop = labels.pop.bind(labels), hit = signs.hit.bind(signs); labels.pop = (t, ...a) => { said.add(t); return pop(t, ...a) }; signs.hit = (id, ...a) => { jumps.add(id); hit(id, ...a) }; scene.stage.manual = true; window.go = (done, more = 0) => { for (let i = 0; i < 700 && !done(); i++) scene.stage.step(1 / 60, false); for (let k = 0; k < more; k++) scene.stage.step(1 / 60, false); scene.stage.renderNow() }; game.send({ type: 'launch' }) })()`)
    await pause(60)
    const go = async (done: string, more: number) => { await run(`go(() => ${done}, ${more})`); await pause(40) }, plate = () => run<string>('document.querySelector(".scales-board").innerText.replace(/\\s+/g, " ").trim()')
    await go('seen.some((e) => e.e === "twin")', 9); await shot(`clear-ride-copy-${wide}`)
    const copy = await run<string>('(() => { const r = [...scene.parts.ride.riders.values()].find((x) => x.twin), m = r.view.object.children[0].material; return [m.transparent, m.opacity, m.emissive.b > m.emissive.r * 2].join() })()')
    check('5. копия голубая и прозрачная', copy, copy === 'true,0.68,true')
    await go('seen.filter((e) => e.e === "arrive").length > 1', 8); check('4. кубики едут: копятся звёзды', `${await mode()}: ${await plate()}`, await mode() === 'live' && /^[\d ]+$/.test(await plate())); await shot(`clear-ride-treasury-${wide}`)
    await go('seen.some((e) => e.e === "combo")', 9); check('4. комбинация: «106 ★ × 2»', await plate(), /^.+ [\d ]+ × \d+$/.test(await plate()))
    await go('seen.some((e) => e.e === "total")', 3); const total = await run<number>('seen.find((e) => e.e === "total").total')
    check('4. множитель ударил: итог', `${await mode()}: ${await plate()}`, await mode() === 'done' && Number((await plate()).split(' ').at(-1)) === total); await shot(`clear-ride-total-${wide}`)
    await go('true', 30); check('4. итог летит, табличка погасла', `${await mode()}, летит ${await run('document.querySelector(".total-fly")?.textContent ?? "ничего"')}`, await mode() === 'off' && Number(await run('document.querySelector(".total-fly")?.textContent.replace(/\\D/g, "")')) === total); await shot(`clear-ride-fly-${wide}`)
    await go('!document.querySelector(".total-fly")', 0); const spot = await run<string>('[...document.querySelectorAll(".path-turn.done b")].at(-1)?.textContent ?? "пусто"')
    check('4. итог лёг на место хода', spot, Number(spot.replace(/\D/g, '')) === total)
    await go('!game.busy', 1); await pause(80); await go('true', 25); await pause(320)
    const paid = await signs(), said = await run<string[]>('[...said]'), jumped = await run<number[]>('[...jumps]')
    check('1. после хода видно, кто сколько принёс', paid.map((s) => s.text).join(' | '), paid.every((s) => { const n = Math.round(loss(s.id)); return n === 0 || s.text.replace(/[^\d−]/g, ' ').trim().split(/ +/).at(-1) === String(n) }))
    check('1. подпрыгнули все, кто сработал', jumped.join(), jumped.length >= 3)
    check('5. слова над кубиками: числа и значки', said.length + ' разных', said.length > 3 && said.every((t) => !/[а-яё]/i.test(t) && /[\ue000-\uf8ff]/.test(t))); await shot(`clear-ride-numbers-${wide}`)
    await run('scene.stage.manual = false')
    await put({ ...ride, phase: 'tray' }); check('1. новый бросок: числа ушли', (await signs()).map((s) => s.text).join(' | '), !(await run('[...document.querySelectorAll(".house-gain")].some((e) => e.textContent)')))
  }
  if (bad) throw new Error(`Не сошлось: ${bad}`)
}
