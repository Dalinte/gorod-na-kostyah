import type { App } from '../app/contract.ts'
import type { Cell, RunState } from '../core/types.ts'
import { warmth } from '../scene/heat.ts'
import { land } from './look.ts'

let seen: { run: RunState; offer: number; cell: Cell | null } | null = null

/** Самая тёплая клетка для карты, которую держит игрок. В уроке рука показывает её и для первой карты в коробке. null: карты нет или все места одинаковы. */
export function warmestCell(app: App): Cell | null {
  const run = app.run, hand = app.hand, offer = hand.kind === 'offer' ? hand.offer : hand.kind === 'empty' && run?.lesson ? 0 : -1
  if (!run || app.busy || run.offers?.[offer]?.kind !== 'building' || app.rules().hideForecast) return null
  if (seen?.run === run && seen.offer === offer) return seen.cell
  const [w, h] = land(run.land).size, cells = Array.from({ length: w * h }, (_, i): Cell => [i % w, Math.floor(i / w)])
  const heat = warmth(cells.map((at) => { const p = app.preview({ type: 'take', offer, at }); return p.ok ? p.after - p.before : null })), top = heat.indexOf(Math.max(...heat))
  seen = { run, offer, cell: heat[top]! >= 0.7 ? cells[top]! : null }
  return seen.cell
}
