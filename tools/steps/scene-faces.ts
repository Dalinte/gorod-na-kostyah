// Лицо каждого события крупным планом: город собран так, чтобы случилось почти всё. По четыре кадра на событие.
//   FACES="jump wild engrave" npm run shot -- --steps tools/steps/scene-faces.ts --wait 0
import { readFileSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { core } from '../../src/core/index.ts'
import type { Cell, LaunchEvent, RunState } from '../../src/core/types.ts'
import { score } from '../../src/scene/score.ts'

const base = JSON.parse(readFileSync('tests/fixtures/launch-rich.json', 'utf8')).before as RunState
const face = (pips: number, engraved = 0) => ({ pips: pips as 1, engraved }), usual = [1, 2, 3, 4, 5, 6].map((p) => face(p))
const kinds = ['bone', 'wood', 'glass', 'gold', 'bone', 'jade', 'lead']
/** Главная дорога без колец, вдоль неё дома, у каждого из которых своё действие. */
export const zoo: RunState = {
  ...base, amulets: [], tribute: 900, gathered: 0, round: 1,
  dice: kinds.map((kind, i) => ({ id: 100 + i, kind, faces: usual, kept: 0 })), tray: [1, 5, 6, 4, 1, 3, 2].map((pips, i) => ({ die: 100 + i, face: pips - 1, freeRerollsLeft: 0 })),
  board: {
    streets: [base.board.streets[0]!], pieces: [],
    buildings: ([['engraver', [1, 0]], ['jester', [2, 0]], ['mirrorshop', [1, 2]], ['forge', [4, 1]], ['tumbler', [2, 2]], ['hammer', [5, 2]], ['turntable', [6, 2]], ['mint', [5, 4]], ['inn', [7, 2]], ['mill', [6, 4]], ['brander', [4, 4]]] as [string, Cell][])
      .map(([def, cell], i) => ({ id: 200 + i, def, cell, level: 2, counters: [] })),
  },
}

export default async (page: Page) => {
  const want = (process.env.FACES ?? 'depart twin face jump wild engrave burn break stall arrive').split(' '), url = new URL(page.url()).origin
  const run = (code: string) => page.evaluate(code) as Promise<unknown>
  const result = core.apply(zoo, { type: 'launch' })
  if (!result.ok) { console.log('ядро отказало:', result.refusal); return }
  const events = result.events.filter((e): e is LaunchEvent => 't' in e), plan = score(events), seen: Record<string, number> = {}
  for (const e of events) seen[e.e] = (seen[e.e] ?? 0) + 1
  console.log(JSON.stringify(seen))
  await page.goto(`${url}/?fixture=launch-rich`)
  await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 })
  await page.evaluate((state) => { const w = window as unknown as { game: { run: unknown }; scene: { show(r: unknown): void } }; w.game.run = state; w.scene.show(state) }, zoo as unknown)
  await page.waitForTimeout(500)
  await run(`scene.stage.manual = true; let clock = 0; window.go = (to) => { while (clock < to - 1e-6) { const d = Math.min(1 / 60, to - clock); clock += d; scene.stage.step(d, false) } scene.stage.renderNow() }; game.send({ type: 'launch' })`)
  await page.waitForTimeout(60)
  // Где в этот миг кубик события: по последнему переезду перед ним.
  const cells = new Map<number, Cell>(), shots: { name: string; time: number; cell: Cell }[] = []
  for (const e of events) {
    if (e.e === 'move' || e.e === 'jump') cells.set(e.runner, e.to)
    if (e.e === 'twin') cells.set(e.runner, e.cell)
    const i = want.indexOf(e.e)
    if (i < 0 || !('runner' in e)) continue
    want.splice(i, 1)
    const cue = plan.cues.find((c) => c.event === e)!
    shots.push({ name: e.e, time: cue.time, cell: cells.get(e.runner) ?? zoo.board.streets[0]!.cells[0]! })
  }
  const frames = shots.flatMap((s) => [0.05, 0.14, 0.24, 0.4].map((d, i) => ({ ...s, i, at: s.time + d }))).sort((a, b) => a.at - b.at)
  for (const f of frames) {
    await run(`go(${f.at})`)
    const p = (await run(`(() => { const p = scene.place({ cell: ${JSON.stringify(f.cell)} }); return [p.x + p.w / 2, p.y + p.h] })()`)) as [number, number]
    const x = Math.max(0, Math.min(1920 - 420, p[0] - 210)), y = Math.max(0, Math.min(1080 - 340, p[1] - 220))
    await page.screenshot({ path: `.shots/face-${f.name}-${f.i}.png`, clip: { x, y, width: 420, height: 340 } })
  }
  console.log(shots.map((s) => `${s.name} ${s.time.toFixed(2)}`).join(', '))
}
