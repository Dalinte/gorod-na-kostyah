// Изгиб дороги: свет и числа показывают, куда тянуть, подсказка знает лучшее место, а после отпускания видно, что вышло.
//   npm run shot -- --query "?fixture=launch-simple" --steps tools/steps/scene-bend.ts --wait 0   (и ещё раз с --size 1366x768)
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import type { Cell, RunState } from '../../src/core/types.ts'

const base = JSON.parse(readFileSync('tests/fixtures/launch-simple.json', 'utf8')).after as RunState
const house = (id: number, def: string, cell: Cell) => ({ id, def, cell, level: 1 as const, counters: [] })
const city = (cells: Cell[], buildings: ReturnType<typeof house>[]): RunState => ({ ...base, nextId: 50, offers: null, picksLeft: 0, board: { streets: [{ id: 'main', cells }], pieces: [], buildings } })
/** Кузница стоит в стороне: дорогу выгодно обернуть вокруг неё. */
const aside = city([[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]], [house(1, 'forge', [3, 1])])
/** Город новичка: дорога уже обошла оба дома, лучше не сделать. */
const wrapped = city([[0, 2], [1, 2], [2, 2], [2, 1], [3, 1], [3, 0], [4, 0], [5, 0], [5, 1], [5, 2], [6, 2]], [house(1, 'forge', [3, 2]), house(2, 'hammer', [4, 1])])

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const run = <T>(code: string) => page.evaluate(code) as Promise<T>, pause = (ms: number) => page.waitForTimeout(ms), m = page.mouse
  await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 })
  const put = async (state: RunState) => { await page.evaluate((s) => { const w = window as unknown as { game: { start(scene: unknown, run: unknown): void; hold(h: object): void }; scene: unknown }; w.game.hold({ kind: 'empty' }); w.game.start(w.scene, s) }, state as unknown); await pause(500) }
  const at = async ([x, y]: Cell) => { const p = await run<[number, number]>(`(() => { const p = scene.place({ cell: [${x}, ${y}] }); return [p.x + p.w / 2, p.y + p.h] })()`); return [p[0], p[1] + 4] as const }
  let bad = 0
  const check = (what: string, value: unknown, good: boolean) => { if (!good) bad++; console.log((good ? 'да ' : 'НЕТ') + ' ' + what.padEnd(52), value) }
  const counted = () => page.waitForFunction('(() => { const h = scene.parts.build.heat, n = h.now; return n && n.gains.length === n.spots.length && h.mix.value === 1 })()', undefined, { timeout: 12000 })
  /** Светлые клетки: место, прибавка, тепло и яркость. */
  const light = () => run<{ cell: string; gain: number | null; heat: number; show: number }[]>('(() => { const h = scene.parts.build.heat, n = h.now; return h.mesh.visible && n ? n.spots.map((s, i) => ({ cell: s.cell.join(), gain: n.gains[i]?.stars ?? null, heat: h.data[i * 8 + 4], show: h.data[i * 8 + 6] })) : [] })()')
  const plan = (which: string) => run<string>(`document.querySelector(${JSON.stringify(which)})?.innerText.replace(/\\s+/g, ' ').replace(' в среднем за ход', '') ?? 'листка нет'`)

  /** Камни касаний у домов: горят, новые, потерянные. */
  const lamps = () => run<string>(`[...document.querySelectorAll('.house-sign')].map((s) => ['lit', 'add', 'lost'].map((c) => s.querySelectorAll('.' + c).length).join('/')).join(' ')`)

  // 1. Мышь над дорогой: светится, куда её потянуть, сильнее всего там, где прибавка больше.
  await put(aside); await m.move(...await at([3, 2]), { steps: 4 }); await counted()
  const hover = (await light()).filter((x) => x.show > 0), top = Math.max(...hover.map((x) => x.gain!)), hot = hover.filter((x) => x.heat > 0.69)
  check('1. над дорогой светятся места', `${hover.length}, лучшая прибавка ${top}: ${hot.map((x) => x.cell).join(' ')}`, hover.length > 5 && top > 0 && hot.some((x) => x.gain === top) && hot.every((x) => x.gain! > 0))
  await shot('bend-1-hover')
  const goal = hot.find((x) => x.gain === top)!.cell.split(',').map(Number) as [number, number]
  await m.down(); await m.move(...await at(goal), { steps: 14 }); await pause(250)
  const during = await plan('.plan.on:not(.stay)'), lit3 = await lamps()
  check('3. листок во время перетаскивания', `${during} | камни ${lit3}`, /^\+\d+ 3 касания \d+ \/ \d+$/.test(during) && lit3 === '3/2/0'); await shot('bend-2-drag')
  await m.up(); await pause(1300)
  const after = await plan('.plan.stay'), left = await lamps()
  check('3. через 1,3 с после отпускания', `${after} | камни ${left}`, after === during && left === '3/0/0'); await shot('bend-3-after')
  await pause(1500); check('3. потом уходит', await plan('.plan.stay'), await plan('.plan.stay') === 'листка нет' && await run('scene.parts.build.stays === null'))

  // 2. Подсказка спрашивает место каждый кадр: сцена отвечает клеткой и светит, куда тянуть.
  await put(aside); await m.move(20, 20)
  await run('(() => { window.asking = true; window.bend = null; const ask = () => { window.bend = scene.place("bend"); if (asking) requestAnimationFrame(ask) }; ask() })()')
  await page.waitForFunction('!!window.bend && !!scene.parts.build.bent', undefined, { timeout: 12000 }); await pause(300)
  const lead = await run<string>('JSON.stringify(scene.parts.build.bent)'), dashed = () => run<string>('(() => { const B = scene.parts.build; return B.dashes.mesh.visible ? (B.goal?.label.text ?? "").replace(/[\\ue000-\\uf8ff]/g, "") : "пусто" })()')
  check('2. место лучшего изгиба, пунктир и число без мыши', `${lead} ${await dashed()}`, await dashed() === '+' + JSON.parse(lead).gain.stars); await shot('bend-4-lesson')
  await run('window.asking = false'); await pause(700); check('2. подсказка ушла, пунктира нет', await dashed(), await dashed() === 'пусто')

  // Новичок: дорога уже лежит лучшим образом. Свет ровный, места для подсказки нет, а потеря видна.
  await put(wrapped); await m.move(...await at([3, 0]), { steps: 4 }); await counted()
  const calm = (await light()).filter((x) => x.show > 0)
  check('1. прибавок нет: свет ровный', `${calm.length} мест, тёплых ${calm.filter((x) => x.heat > 0).length}`, calm.length > 3 && calm.every((x) => x.heat === 0)); await shot('bend-5-calm')
  await run('(() => { window.asking = true; const ask = () => { window.bend = scene.place("bend"); if (asking) requestAnimationFrame(ask) }; ask() })()'); await pause(2500)
  check('2. выгодного изгиба нет: места нет', await run('JSON.stringify([bend, scene.parts.build.bends.queue?.length])'), await run('bend === null && scene.parts.build.bends.queue?.length === 0')); await run('window.asking = false')
  await m.down(); await m.move(...await at([2, 0]), { steps: 14 }); await pause(120); const less = await lamps(); await m.up(); await pause(1000)
  const loss = await plan('.plan.stay')
  check('3. потеря видна через секунду', `${loss} | камни ${less}`, /^−\d+/.test(loss) && less.split(' ').some((x) => !x.endsWith('/0'))); await shot('bend-6-loss')
  if (bad) throw new Error(`Не сошлось: ${bad}`)
}
