// Звёзды на поле: плита в траве и в дороге, число над ней, рука ведёт дорогу к звезде, звезда платит кубику, а в конце раунда залп. Судит сам, кончается ошибкой, если что-то не сошлось.
//   npm run quick -- --query "?fixture=launch-simple" --steps tools/steps/scene-stars.ts --wait 0        и ещё раз с --size 1366x768
//   PART=field,guide,round,ride,win выбирает части. Снимки ложатся в .shots/stars-*.png
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { STAR } from '../../src/content/index.ts'
import { core } from '../../src/core/index.ts'
import type { Board, Cell, LaunchEvent, RunState } from '../../src/core/types.ts'

const simple = JSON.parse(readFileSync('tests/fixtures/launch-simple.json', 'utf8')) as { before: RunState; after: RunState }
/** Развилка перед пятым раундом Реки. */
const fork = (JSON.parse(readFileSync('tests/fixtures/states.json', 'utf8')) as Record<string, RunState>).roads!
const house = (id: number, def: string, cell: Cell, level: 1 | 2 = 1) => ({ id, def, cell, level, counters: [] })
const star = (cell: Cell, worth = 15) => ({ def: 'star', cell, fixed: true as const, worth })
const straight: Cell[] = [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]]
const winding: Cell[] = [[0, 2], [1, 2], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2], [6, 2]]
const board = (cells: Cell[], buildings: Board['buildings'], ...stars: Board['pieces']): Board => ({ streets: [{ id: 'main', cells }], pieces: stars, buildings })
/** Стройка второго раунда: Кузница у дороги, одна звезда рядом с дорогой, другая подальше. */
const field: RunState = { ...simple.after, round: 2, seed: 'звёзды', nextId: 50, picksLeft: 1, board: board(straight, [house(1, 'forge', [2, 1])], star([4, 1]), star([2, 4])), offers: [{ kind: 'building', def: 'mill', level: 1 }, { kind: 'building', def: 'mirrorshop', level: 1 }, { kind: 'building', def: 'bakery', level: 1 }] }
/** Дорога уже прошла через звезду, кубики брошены. */
const ride: RunState = { ...simple.before, seed: 'звёзды-ход', round: 2, launch: 2, launchesLeft: 2, gathered: 160, tribute: 99999, stats: { ...simple.before.stats, launches: 1 }, board: board(winding, [house(1, 'forge', [2, 2]), house(2, 'bakery', [4, 3])], star([2, 1]), star([5, 0])) }

interface Rect { x: number; y: number; w: number; h: number }
interface Tag { cell: string; text: string; lit: boolean; seen: boolean; dim: number; font: number; rect: Rect }

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const run = <T>(code: string) => page.evaluate(code) as Promise<T>, pause = (ms: number) => page.waitForTimeout(ms), wide = page.viewportSize()!.width
  const parts = (process.env.PART ?? 'field,guide,round,ride,win').split(',')
  let bad = 0
  const check = (what: string, value: unknown, good: boolean) => { if (!good) bad++; console.log(`${good ? 'да ' : 'НЕТ'} ${what.padEnd(58)}`, value) }
  await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 })
  const put = async (state: RunState, ms = 420) => {
    await page.evaluate((s) => { const w = window as unknown as { game: { start(scene: unknown, run: unknown): void; hold(h: object): void }; scene: unknown }; w.game.hold({ kind: 'empty' }); w.game.start(w.scene, s) }, state as unknown)
    await page.waitForFunction('!!scene.place("gate")', undefined, { timeout: 15000 }); await pause(ms)
  }
  const place = ([x, y]: Cell) => run<Rect>(`scene.place({ cell: [${x}, ${y}] })`)
  const at = async (c: Cell) => { const p = await place(c); return [p.x + p.w / 2, p.y + p.h + 3] as const }
  const move = async (cell: Cell, steps = 4) => { await page.mouse.move(...await at(cell), { steps }); await pause(170) }
  const away = () => page.mouse.move(wide * 0.2, 5)
  const counted = () => page.waitForFunction('(() => { const h = scene.parts.build.heat; return !!h.ready && h.mix.value === 1 })()', undefined, { timeout: 12000 })
  /** Крупный план клетки. */
  const zoom = async (name: string, c: Cell) => { const p = await place(c), u = wide / 1366; await page.screenshot({ path: `.shots/${name}-${wide}.png`, clip: { x: Math.max(0, p.x + p.w / 2 - 150 * u), y: Math.max(0, p.y + p.h - 130 * u), width: 300 * u, height: 220 * u } }) }
  /** Таблички звёзд. */
  const tags = () => run<Tag[]>(`[...scene.parts.signs.stars.values()].map((t) => { const r = t.body.getBoundingClientRect(); return { cell: t.cell.join(), text: t.body.innerText.trim(), lit: t.el.classList.contains('lit'), seen: t.placed, dim: Number(getComputedStyle(t.el).opacity), font: parseFloat(getComputedStyle(t.body.firstElementChild).fontSize), rect: { x: r.x, y: r.y, w: r.width, h: r.height } } })`)
  /** Сами плиты: накал, вспышка, темнота и высота над полем. */
  const plates = () => run<{ cell: string; glow: number; flash: number; dark: number; age: number; leaving: number }[]>('scene.parts.city.stars.list.map((s) => ({ cell: s.cell.join(), glow: s.glow, flash: s.flash, dark: s.dark, age: s.age, leaving: s.leaving }))')
  const leaf = (which = '.plan.on:not(.stay)') => run<string>(`document.querySelector(${JSON.stringify(which)})?.innerText.replace(/\\s+/g, ' ').replace(' в среднем за ход', '').trim() ?? 'листка нет'`)
  const over = (a: Rect, b: Rect) => Math.min(Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x), Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))
  /** Сцена идёт по шагам, а не по часам: снимок экрана её не сбивает. */
  const byHand = () => run('scene.stage.manual = true; window.go = (done, more = 0) => { let n = 0; for (; n < 1500 && !done(); n++) scene.stage.step(1 / 60, false); for (let k = 0; k < more; k++) scene.stage.step(1 / 60, false); scene.stage.renderNow(); return n }')
  const go = async (done: string, more = 0) => { const n = await run<number>(`go(() => ${done}, ${more})`); await pause(40); return n }

  if (parts.includes('field')) {
    await put(field); await away(); await pause(300)
    const lies = await tags(), house = await run<number>('parseFloat(getComputedStyle(document.querySelector(".house-sign:not(.star) .house-badge")).fontSize)')
    check('1. над каждой звездой её число', lies.map((t) => `${t.cell} ${t.text}`).join(', '), lies.length === 2 && lies.every((t) => t.text === '+15' && t.seen && !t.lit))
    check('1. табличка меньше, чем у здания, но читается', `${lies[0]!.font.toFixed(1)} против ${house.toFixed(1)}`, lies.every((t) => t.font < house * 0.92 && t.font >= 13.5))
    // Табличка стоит за плитой, звезда под ней открыта.
    const open = await Promise.all(lies.map(async (t) => { const [x, y] = await run<[number, number]>(`(() => { const p = scene.stage.project(scene.parts.build.ground.at([${t.cell}], 0.1)); return [p.x, p.y] })()`), r = 0.3 * wide / 14; return over(t.rect, { x: x - r, y: y - r * 0.7, w: 2 * r, h: 1.4 * r }) }))
    check('1. табличка не закрывает звезду', open.map((x) => x.toFixed(0)).join(', '), open.every((x) => x <= 1))
    await shot(`stars-grass-${wide}`); await zoom('stars-grass-zoom', [4, 1])
    // Потянули дорогу к звезде: она разгорается ещё в руке, отпустили: остаётся в дороге.
    await move([4, 2]); await page.mouse.down(); await move([4, 1], 8); await pause(350)
    const held = (await plates()).find((p) => p.cell === '4,1')!, sign = (await tags()).find((t) => t.cell === '4,1')!
    check('1. дорога в руке прошла через звезду: горит', `накал ${held.glow.toFixed(2)}, табличка ${sign.lit ? 'горит' : 'молчит'}, видна ${sign.dim}`, held.glow === 1 && sign.lit && sign.dim > 0.95); await shot(`stars-drag-${wide}`)
    await move([4, 3], 6); await pause(350); check('1. увёл дорогу в другую сторону: гаснет', (await plates()).find((p) => p.cell === '4,1')!.glow, (await plates()).find((p) => p.cell === '4,1')!.glow === 0)
    await move([4, 1], 6); await page.mouse.up(); await away(); await pause(900)
    const laid = (await tags()).find((t) => t.cell === '4,1')!; check('1. дорога легла: звезда горит', `${laid.text}, ${laid.lit}`, laid.lit); await shot(`stars-road-${wide}`); await zoom('stars-road-zoom', [4, 1])
    await run('game.undo()'); await pause(500); check('1. отменил: снова лежит в траве', (await tags()).map((t) => t.lit).join(), (await tags()).every((t) => !t.lit))
    // Здание на звезде: листок предупреждает, плита темнеет, а потом её нет.
    await run('game.hold({ kind: "offer", offer: 0 })'); await counted(); await move([4, 1]); await pause(350)
    const warn = await leaf(), dark = (await plates()).find((p) => p.cell === '4,1')!
    check('1. здание на звезду: листок предупреждает', `${warn} | темнота ${dark.dark.toFixed(2)}`, warn.endsWith('Звезда погаснет.') && dark.dark === 1); await shot(`stars-cover-${wide}`)
    await page.mouse.down(); await page.mouse.up(); await away(); await pause(900)
    check('1. здание встало: звезды под ним нет', (await tags()).map((t) => t.cell).join(), (await tags()).map((t) => t.cell).join() === '2,4' && (await plates()).length === 1)
    await move([2, 3]); await run("game.hold({ kind: 'empty' })")
  }

  if (parts.includes('guide')) {
    const bare: RunState = { ...field, offers: null, picksLeft: 0 }, clean = (t: string) => t.replace(/[\ue000-\uf8ff]/g, '')
    const gain = (grab: Cell, to: Cell) => { const cells = core.bendStreet(bare, 'main', grab, to), p = cells && core.previewBuild(bare, { type: 'pave', street: 'main', cells }); return p?.ok ? Math.round(p.after - p.before) : -Infinity }
    const best = (to: Cell) => Math.max(...straight.slice(1, -1).map((grab) => gain(grab, to))), sign = (n: number) => (n < 0 ? '−' : '+') + Math.abs(n).toLocaleString('ru-RU').replace(/\s/g, ' ')
    const marks = () => run<{ cell: string; text: string }[]>('scene.parts.build.numbers.filter((n) => n.label.on).map((n) => ({ cell: n.cell.join(), text: n.label.text }))')
    /** Что лежит пунктиром: цель, число на ней и виден ли сам пунктир. */
    const lure = () => run<{ to: string; text: string; on: boolean; rings: number } | null>('(() => { const B = scene.parts.build; return B.bent && { to: B.bent.to.join(), text: B.goal?.label.text ?? "", on: B.dashes.mesh.visible, rings: B.rings.mesh.count } })()')
    await put(bare); await move([3, 2]); await counted(); await pause(200)
    const near = (await marks()).find((m) => m.cell === '4,1'), rings = await run<number>('scene.parts.build.rings.mesh.count')
    check('2. над дорогой звезда обведена, число как у всех', `${near && clean(near.text)}, колец ${rings}`, !!near && clean(near.text) === sign(gain([3, 2], [4, 1])) && rings >= 1); await shot(`stars-hover-road-${wide}`)
    // Мышь на самой звезде: слова, пунктир лучшего изгиба и его прибавка. Щелчок дорогу не ведёт.
    await away(); await pause(200); await move([2, 4]); await page.waitForFunction('document.querySelector(".tips.on .tip-title")', undefined, { timeout: 6000 }); await pause(250)
    const words = await run<string>('document.querySelector(".tips.on").innerText.replace(/\\s+/g, " ")'), line = await lure()
    check('2. звезда рассказывает о себе', words, words.includes(STAR.text) && words.toLowerCase().includes(STAR.tip.toLowerCase()))
    check('2. к ней лёг пунктир лучшего изгиба', `${line?.to} ${clean(line?.text ?? '')}, лучшее ${best([2, 4])}`, !!line && line.on && line.to === '2,4' && clean(line.text) === sign(best([2, 4])))
    const [tx, ty] = await run<[number, number]>('(() => { const r = document.querySelector(".tips.on").getBoundingClientRect(), hid = scene.parts.build.dashes.path.filter((p) => { const q = scene.stage.project(p); return q.x > r.left && q.x < r.right && q.y > r.top && q.y < r.bottom }).length; return [hid, scene.parts.build.dashes.path.length] })()')
    check('2. подсказка не легла на пунктир', `${tx} точек из ${ty}`, tx === 0 && ty > 4); await shot(`stars-hover-star-${wide}`)
    await page.mouse.down(); await page.mouse.up(); await pause(300); check('2. щелчок по звезде дорогу не ведёт', await run('game.run.board.streets[0].cells.length'), await run('JSON.stringify(game.run.board.streets[0].cells)') === JSON.stringify(straight))
    await away(); await pause(250); check('2. мышь ушла: пунктира нет', await lure(), await lure() === null)
    // Подсказка об изгибе спрашивает место каждый кадр: пунктир и цель на месте, где бы ни была мышь.
    await run('(() => { window.asking = true; const ask = () => { window.ends = [scene.place("bend"), scene.place("bendTo")]; if (asking) requestAnimationFrame(ask) }; ask() })()')
    await page.waitForFunction('!!window.ends?.[1] && scene.parts.build.bent', undefined, { timeout: 12000 }); await pause(300); const hint = await lure(), stars = bare.board.pieces.map((p) => p.cell.join())
    check('3. подсказка: пунктир ведёт к звезде, цель подписана', `${hint?.to} ${clean(hint?.text ?? '')}`, !!hint && hint.on && hint.rings === 1 && stars.includes(hint.to) && /^\+\d/.test(hint.text)); await shot(`stars-hint-${wide}`)
    const kept: string[] = []
    for (const spot of [[2, 1], [1, 2], [5, 3], [2, 4]] as Cell[]) { await move(spot); await pause(200); const l = await lure(); kept.push(l?.on ? l.to : 'нет') }
    check('3. мышь на здании, дороге, траве и звезде: лежит', kept.join(' '), kept.every((k) => k === hint!.to)); await away(); await pause(200)
    const [from, to] = await run<[Rect, Rect]>('window.ends'), mid = (r: Rect) => [r.x + r.w / 2, r.y + r.h / 2] as const
    await page.mouse.move(...mid(from), { steps: 3 }); await page.mouse.down(); await page.mouse.move(...mid(to), { steps: 8 }); await pause(250); const done = await lure(), text = await leaf(); await page.mouse.up(); await run('window.asking = false'); await pause(500)
    check('3. довёл дорогу до цели: прибавка та же', `${text} | пунктир ${done === null ? 'ушёл' : 'лежит'}`, done === null && text.startsWith(clean(hint!.text)) && (await tags()).some((t) => t.lit && t.cell === hint!.to)); await away()
  }

  if (parts.includes('round')) {
    // Новый раунд: прежние звёзды гаснут, новые падают по одной. Раунд начинается с карты пути.
    const taken = new Set([...fork.board.streets.flatMap((s) => s.cells), ...fork.board.buildings.map((b) => b.cell)].map(String)), grass = ([[0, 0], [1, 3], [6, 0], [5, 4], [0, 4], [2, 4]] as Cell[]).filter((c) => !taken.has(String(c)))
    await put({ ...fork, board: { ...fork.board, pieces: [...fork.board.pieces, star(grass[0]!, 33), star(grass[1]!, 33)] } }, 500); await byHand()
    const was = (await plates()).map((p) => p.cell); await run("game.send({ type: 'chooseRoad', index: 0 })"); await pause(60)
    const now = await run<string[]>("game.run.board.pieces.filter((p) => p.def === 'star').map((p) => p.cell.join())")
    await go('scene.parts.city.stars.list.some((s) => s.leaving > 0.2)'); const out = await plates()
    check('1. новый раунд: прежние гаснут', `${was.join(' ')} → ${now.join(' ')}`, now.length === 2 && now.every((c) => !was.includes(c)) && out.filter((p) => p.leaving > 0).map((p) => p.cell).join() === was.join())
    const first = await go("scene.parts.city.stars.list.filter((s) => !s.leaving && s.age >= 0.36).length === 1", 0); await shot(`stars-fall-${wide}`)
    const second = await go("scene.parts.city.stars.list.filter((s) => !s.leaving && s.age >= 0.36).length === 2", 2)
    check('1. новые падают по одной', `первая через ${(first / 60).toFixed(2)} с, вторая ещё через ${(second / 60).toFixed(2)} с`, first > 4 && second >= 12 && first + second < 84)
    check('1. табличка приходит, когда звезда упала', (await tags()).map((t) => `${t.cell} ${t.text}`).join(', '), (await tags()).length === 2 && (await tags()).every((t) => t.seen && now.includes(t.cell))); await shot(`stars-fallen-${wide}`)
    await run('scene.stage.manual = false')
  }

  if (parts.includes('ride')) {
    await put(ride, 700)
    await run(`(() => { window.beats = []; game.on('beat', ({ event }) => beats.push(event)); const { ride, city } = scene.parts, give = ride.give.bind(ride), strike = city.stars.strike.bind(city.stars); window.given = []; window.struck = []; ride.give = (cue) => { const had = ride.gifts.length; give(cue); given.push(...ride.gifts.slice(had).map((g) => ({ star: cue.event.e === 'points', text: g.label.text, to: g.to.id, start: g.start, land: g.land }))) }; city.stars.strike = (c, k) => { struck.push(c.join()); strike(c, k) } })()`)
    await byHand(); await run("game.send({ type: 'launch' })"); await pause(60)
    const paid = core.forecast(ride).events.filter((e): e is Extract<LaunchEvent, { e: 'points' }> => e.e === 'points' && e.source.by === 'piece')
    await go('window.struck.length > 0', 5); const flash = (await plates()).find((p) => p.cell === '2,1')!
    check('1. кубик проехал: звезда вспыхнула', `вспышка ${flash.flash.toFixed(2)}, подарок ${await run('window.given.find((g) => g.star)?.text')}`, flash.flash > 0.4 && await run<boolean>('window.given.some((g) => g.star)')); await shot(`stars-ride-${wide}`); await zoom('stars-ride-zoom', [2, 1])
    // Число садится на кубик, и его очки прибавляются в тот же миг, а не раньше.
    const early = await run<[number, number]>('(() => { const g = window.given.find((x) => x.star), r = scene.parts.ride.riders.get(g.to); return [r.points, scene.parts.ride.now - g.land] })()')
    await go('scene.parts.ride.now >= window.given.find((x) => x.star).land', 1); const late = await run<number>('scene.parts.ride.riders.get(window.given.find((x) => x.star).to).points')
    check('1. очки прибавились, когда число долетело', `${early[0]} → ${late}`, early[1] < 0 && late === early[0] + 15); await shot(`stars-ride-land-${wide}`)
    // Самая глубокая накладка подарков одного дома за весь ход, в точках.
    const clash = await run<{ worst: number; seen: number }>('(() => { let worst = 0, seen = 0; const { ride, labels } = scene.parts; for (let i = 0; i < 1500 && game.busy && !beats.some((e) => e.e === "combo"); i++) { scene.stage.step(1 / 60, false); const g = ride.gifts.filter((x) => x.label.on && x.label.ink > 0.3).map((x) => labels.box(x.label)); seen = Math.max(seen, g.length); g.forEach((a, n) => g.slice(n + 1).forEach((b) => { worst = Math.max(worst, Math.min((a.w + b.w) / 2 - Math.abs(a.x - b.x), (a.h + b.h) / 2 - Math.abs(a.y - b.y))) })) } return { worst, seen } })()')
    check('5. прибавки не ложатся друг на друга', `накладка ${clash.worst.toFixed(1)}, разом до ${clash.seen}`, clash.worst <= 4 && clash.seen > 1)
    const got = await run<number>('window.given.filter((g) => g.star).length'); check('1. заплатила каждому кубику', `${got} из ${paid.length}`, got === paid.length && got >= 5)
    await go('!game.busy', 2); await run('scene.stage.manual = false')
  }

  if (parts.includes('win')) {
    const wins: number[] = []
    await run(`(() => { const { fx, scales } = scene.parts, burst = fx.burst.bind(fx), volley = scales.volley.bind(scales), land = scales.land.bind(scales); window.shots = null; window.landed = 0; let on = false; fx.burst = (b, n, ...a) => { if (on) { shots.n += Math.max(1, Math.round(n)); shots.till = Math.max(shots.till, (a[4] ?? 0) + b.life * 1.2) } return burst(b, n, ...a) }; scales.land = (...a) => { landed++; return land(...a) }; scales.volley = (...a) => { window.shots = { n: 0, till: 0, after: landed }; on = true; volley(...a); on = false } })()`)
    for (const [name, big] of [['раунд', false], ['последний раунд города', true]] as const) {
      // Не хватает совсем немного: цель добирает один из первых кубиков, а не последний.
      const won: RunState = { ...ride, seed: 'залп-' + big, round: big ? 3 : 2, gathered: 0, tribute: 0 }, f = core.forecast(won), sums = f.runners.filter((r) => r.fate === 'arrived').map((r) => r.pays)
      won.tribute = Math.floor((sums[0]! + sums[1]!) * f.mult) - 3
      await put(won, 600)
      await run('window.shots = null; window.landed = 0'); await byHand(); await run("game.send({ type: 'launch' })"); await pause(60); await go('window.shots', 9)
      const s = await run<{ n: number; till: number; after: number }>('window.shots'); await shot(`stars-win-${big ? 'city' : 'round'}-${wide}`)
      check(`6. ${name}: залп с приездом кубика, который добрал цель`, `после ${s.after}-го из ${sums.length}, искр ${s.n}, до ${s.till.toFixed(2)} с`, s.after === 2 && s.n > 40 && s.till <= 1.05)
      if (big) { await go('scene.parts.halos.power.value > 2', 6); const lit = await run<number[]>('[...scene.parts.city.houses.values()].map((h) => h.panes[0]?.color.r ?? 1.9)'); check('6. последний раунд: окна разгорелись', lit.join(' '), lit.every((x) => x > 1.8)); await shot(`stars-win-windows-${wide}`) }
      wins.push(s.n)
      await run('scene.skip(); scene.stage.manual = false'); await page.waitForFunction('!game.busy', undefined, { timeout: 9000 }); await pause(300)
    }
    check('6. у последнего раунда залп вдвое богаче', wins.join(' и '), wins[1]! >= wins[0]! * 1.8)
    await put(field, 500); check('6. новый город: окна снова спокойные', await run('scene.parts.halos.power.value'), await run<number>('scene.parts.halos.power.value') === 1)
  }
  if (bad) throw new Error(`Не сошлось: ${bad}`)
}
