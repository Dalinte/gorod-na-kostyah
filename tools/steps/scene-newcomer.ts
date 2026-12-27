// На чём споткнулся новичок: вторая такая же карта, дорога после броска, дом, который дорога бросила, низ экрана, отпущенная дорога.
//   npm run shot -- --query "?fixture=launch-simple" --steps tools/steps/scene-newcomer.ts --wait 0   (и ещё раз с --size 1366x768)
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { REFUSALS } from '../../src/content/refusals.ts'
import type { Cell, RunState } from '../../src/core/types.ts'

const base = JSON.parse(readFileSync('tests/fixtures/launch-simple.json', 'utf8')).after as RunState
const house = (id: number, def: string, cell: Cell, level: 1 | 2 = 1) => ({ id, def, cell, level, counters: [] })
/** Город новичка: Кузница второго уровня, Молотобойня, дорога огибает обе. */
const town: RunState = {
  ...base, nextId: 50, picksLeft: 1,
  board: { streets: [{ id: 'main', cells: [[0, 2], [1, 2], [2, 2], [2, 1], [3, 1], [3, 0], [4, 0], [5, 0], [5, 1], [5, 2], [6, 2]] }], pieces: [], buildings: [house(1, 'forge', [3, 2], 2), house(2, 'hammer', [4, 1])] },
  offers: [{ kind: 'building', def: 'portraitist', level: 1 }, { kind: 'building', def: 'forge', level: 1 }, { kind: 'building', def: 'mill', level: 1 }],
}
/** Тесный город: между двумя рядами домов дороге не обойти почти ни одно место. */
const tight: RunState = {
  ...town,
  board: { streets: [{ id: 'main', cells: [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]] }], pieces: [], buildings: [house(1, 'forge', [1, 1]), house(2, 'hammer', [2, 1]), house(3, 'market', [3, 1]), house(4, 'bakery', [1, 3]), house(5, 'market', [2, 3]), house(6, 'bakery', [3, 3])] },
}

/** Дорога идёт по нижнему ряду: листок открывается у самой надписи о месте. */
const low: RunState = { ...town, board: { streets: [{ id: 'main', cells: [[0, 2], [1, 2], [1, 3], [2, 3], [3, 3], [4, 3], [4, 2], [5, 2], [6, 2]] }], pieces: [], buildings: [house(1, 'forge', [2, 2], 2), house(2, 'hammer', [3, 2])] } }

/** Дорога идёт по верхнему ряду: листок открывается под полосой пути и надписью о месте. */
const high: RunState = { ...town, board: { streets: [{ id: 'main', cells: [[0, 2], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2]] }], pieces: [], buildings: [house(1, 'forge', [2, 2], 2), house(2, 'hammer', [4, 0])] } }

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const run = <T>(code: string) => page.evaluate(code) as Promise<T>, pause = (ms: number) => page.waitForTimeout(ms)
  await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 })
  const { width, height } = page.viewportSize()!
  /** Точка экрана, записанная для 1920×1080. */
  const move = (x: number, y: number, steps = 1) => page.mouse.move((x * width) / 1920, (y * height) / 1080, { steps })
  const put = async (state: RunState) => { await page.evaluate((s) => { const w = window as unknown as { game: { start(scene: unknown, run: unknown): void; hold(h: object): void }; scene: unknown }; w.game.hold({ kind: 'empty' }); w.game.start(w.scene, s) }, state as unknown); await pause(700) }
  /** Счёт мест идёт порциями по кадрам, на занятой машине дольше: ждём его конца, а не время. */
  const counted = async () => { await page.waitForFunction('(() => { const h = scene.parts.build.heat, n = h.now; return n && n.gains.length === n.spots.length && h.mix.value === 1 })()', undefined, { timeout: 20000 }); await pause(150) }
  const hold = (offer: number) => run(`game.hold({ kind: 'offer', offer: ${offer} })`)
  const spot = async (x: number, y: number, dx = 0, dy = 8) => {
    const p = await run<[number, number]>(`(() => { const p = scene.place({ cell: [${x}, ${y}] }); return [p.x + p.w / 2, p.y + p.h] })()`)
    await page.mouse.move(p[0] + (dx * height) / 1080, p[1] + (dy * height) / 1080, { steps: 6 }); await pause(320)
  }
  let bad = 0
  const check = (what: string, value: unknown, good: boolean) => { if (!good) bad++; console.log((good ? 'да ' : 'НЕТ') + ' ' + what.padEnd(46), value) }
  const plan = (which = '.plan.on:not(.stay)') => run<string>(`document.querySelector(${JSON.stringify(which)})?.innerText.replace(/\\s+/g, ' ').replace(' в среднем за ход', '') ?? 'листка нет'`)
  /** Сколько точек яркой таблички закрыл листок. */
  const covered = () => run<number>(`(() => { const r = document.querySelector('.plan.on')?.getBoundingClientRect(); return r ? Math.max(0, ...[...document.querySelectorAll('.house-sign.live .house-body, .house-sign[data-up] .house-body')].map((el) => { const b = el.getBoundingClientRect(); return Math.min(Math.min(r.right, b.right) - Math.max(r.left, b.left), Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top)) })) : 0 })()`)
  const lamps = () => run<string>(`[...document.querySelectorAll('.house-sign:not(.ghost)')].map((s) => ['lit', 'add', 'lost'].map((c) => s.querySelectorAll('.' + c).length).join('/')).join(' ')`)

  await put(town)
  await hold(1); await move(330, 775); await counted()
  const calls = await run<string>('document.querySelector(".house-sign[data-up]")?.dataset.up ?? "никто не зовёт"')
  check('1. Кузница зовёт: уровень и прибавка', calls, /^3 \+\d+$/.test(calls))
  const strong = await run<string>(`(() => { const h = scene.parts.build.heat, at = (i, k) => h.data[i * 8 + k], all = h.now.spots.map((s, i) => [!!s.house, at(i, 4) * at(i, 6)]); return all.filter((x) => x[0]).map((x) => x[1].toFixed(2)) + ' против ' + Math.max(...all.filter((x) => !x[0]).map((x) => x[1])).toFixed(2) })()`)
  check('1. дом светит сильнее самой сильной клетки', strong, parseFloat(strong) > parseFloat(strong.split('против ')[1]!))
  await shot('new-1-upgrade')
  await spot(3, 2); const grown = await run<string>('document.querySelector(".house-sign.grown .house-badge")?.innerText ?? ""'); check('1. под мышью видно, каким дом станет', `${await plan()} | табличка ${grown}`, /^Улучшение \+\d+$/.test(await plan()) && grown.includes('+18')); await shot('new-1-over')

  await hold(0); await spot(2, 1, -16, -14)
  const text = await plan(), lost = await lamps()
  check('3. листок говорит прибавку и дорогу', text, /^[+−]\d+( \d касани[ея])?( \d+ \/ \d+)?( .+ касани[ея]\.)?$/.test(text))
  check('4. дорога отходит от дома: его камни гаснут', lost, lost.split(' ').some((x) => /\/[1-9]$/.test(x)))
  check('4. таблички, где что-то меняется, не закрыты', `${(await covered()).toFixed(0)} точек`, (await covered()) <= 16)
  await shot('new-4-orphan')
  await put(low); await hold(2)
  /** Что из интерфейса закрыл листок или что закрыло его. */
  const under = () => run<string>(`(() => { const a = document.querySelector('.plan.on')?.getBoundingClientRect(); if (!a) return 'листка нет'; return ['.aim-note.on', '.box-tools:not(.away)', '.box.in', '.tray', '.trial', '.path'].filter((s) => { const b = document.querySelector(s)?.getBoundingClientRect(); return b && b.width && a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top }).join() || 'ничего' })()`)
  await spot(3, 4); const deep = await under(); check('6. у нижнего ряда листок ни на что не лёг', deep, deep === 'ничего')
  await shot('new-6-bottom')
  await put(high); await hold(2); await spot(3, 0)
  const top = await under(); check('6. у верхнего ряда листок ни на что не лёг', top, top === 'ничего'); await shot('new-6-top')

  // Дорога зажата домами: клетка, где отказ, не горит.
  await put(tight); await hold(2); await move(330, 775); await counted()
  const dark = await run<string>(`(() => { const h = scene.parts.build.heat; return h.now.spots.map((s, i) => [s.cell.join(), h.now.gains[i], h.data[i * 8 + 5], h.data[i * 8 + 6]]).filter((x) => x[1] === null).map((x) => x[0] + ': ' + x[2] + ' → ' + x[3]).join('; ') })()`)
  check('5. клетки с отказом не загораются', dark, dark.includes('0 → 0') && !/[^ ] → [^0]|: [^0]/.test(dark))
  await shot('new-5-refused')
  await spot(2, 2); const wall = await run<number>('scene.parts.build.frames.mesh.count - 1')
  check('5. видно, что мешает обойти место', `${await plan()} Красных клеток вокруг ${wall}`, wall === 2 && await plan() === REFUSALS.streetBroken); await shot('new-5-wall')

  // Дорогу тянем и отпускаем: листок остаётся ещё на секунду.
  await put({ ...town, offers: null, picksLeft: 0 })
  await spot(3, 0); await page.mouse.down(); await spot(3, 1); await spot(4, 2)
  const before = await plan()
  await page.mouse.up(); await pause(500); await move(330, 775)
  const after = await plan('.plan.stay')
  check('7. листок стоит и после отпускания', after, before === after && /^[+−]\d+/.test(after)); await shot('new-7-stay')
  await pause(2300); check('7. потом уходит', await plan('.plan.stay'), (await plan('.plan.stay')) === 'листка нет')

  // Отпустил дорогу там, куда она не дойдёт: причина остаётся у мыши.
  const oops = async (what: string, want: string) => { const said = await run<string>('document.querySelector(".oops.on")?.innerText ?? "молчит"'); check(what, said, said === want) }
  await put({ ...town, offers: null, picksLeft: 0 })
  for (const [cell, want] of [[[5, 3], REFUSALS.needsBridge], [[4, 1], REFUSALS.cellTaken]] as const) {
    await spot(3, 0); await page.mouse.down(); await spot(3, 1); await spot(cell[0], cell[1]); await page.mouse.up(); await pause(200)
    await oops('060. отпустил дорогу на ' + (cell[1] === 3 ? 'воде' : 'доме'), want)
  }

  // Кубики брошены: дорога, дом и деталь отвечают словами.
  await put({ ...town, offers: null, picksLeft: 0, phase: 'tray', board: { ...town.board, pieces: [{ def: 'ramp', cell: [1, 2] }] } })
  await spot(5, 0); await page.mouse.down(); await move(900, 300, 4); await pause(200); await oops('2. тянем дорогу после броска', 'Дорогу меняют до броска.'); await shot('new-2-late'); await page.mouse.up()
  await spot(4, 1, 0, -20); await page.mouse.down(); await page.mouse.up(); await pause(200); await oops('2. щёлкаем по дому', 'Здания меняют до броска.')
  await spot(1, 2); await page.mouse.down(); await page.mouse.up(); await pause(200); await oops('2. щёлкаем по детали', 'Детали меняют до броска.')
  if (bad) throw new Error(`Не сошлось: ${bad}`)
}
