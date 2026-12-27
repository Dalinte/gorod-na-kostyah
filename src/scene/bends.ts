import type { App } from '../app/contract.ts'
import type { Cell, RunState, StreetId } from '../core/types.ts'
import { key, same } from './path.ts'

/** Изгиб: какую клетку дороги куда потянуть и сколько это прибавит к прошлому броску. */
export interface Bend { street: StreetId; grab: Cell; to: Cell; gain: number }

/** Сколько миллисекунд подряд можно считать между кадрами. */
const SLICE = 5
/** Прибавка меньше этой доли броска не стоит подсказки. */
const WORTHY = 0.03

/**
 * Изгибы нынешнего города. Одну и ту же дорогу дают многие движения мыши, поэтому каждая линия примеряется один раз.
 * Для клетки под мышью прибавки спрашивает подсветка, а лучший изгиб всего города считается между кадрами,
 * когда о нём спросила подсказка обучения.
 */
export class Bends {
  private readonly app: App
  private of: RunState | null = null
  private readonly lines = new Map<string, number | null>()
  private queue: { street: StreetId; grab: Cell; to: Cell }[] | null = null
  private top: Bend | null = null
  /** Прибавка, с которой изгиб стоит показывать. */
  private least = 0
  private timer = 0

  constructor(app: App) { this.app = app }

  /** Клетки, которые можно потянуть: концы дороги закреплены. */
  private grabs(run: RunState) { return run.board.streets.flatMap((s) => s.cells.slice(s.from ? 0 : 1, s.into ? undefined : -1).map((grab) => ({ street: s.id, grab }))) }

  /** Другой город: всё, что посчитано, уже неправда. */
  private fresh(): RunState | null {
    const run = this.app.run
    if (run !== this.of) { this.of = run; this.lines.clear(); this.queue = null; this.top = null; clearTimeout(this.timer) }
    return run
  }

  /** Прибавка к прошлому броску, если потянуть `grab` к `to`. null: дорога туда не дойдёт или останется прежней. */
  gain(street: StreetId, grab: Cell, to: Cell): number | null {
    const run = this.fresh(), old = run?.board.streets.find((s) => s.id === street)?.cells, cells = old && this.app.bend(street, grab, to)
    if (!cells || (cells.length === old.length && cells.every((c, i) => same(c, old[i]!)))) return null
    const line = street + ':' + cells.map(key).join(' '), known = this.lines.get(line)
    if (known !== undefined) return known
    const p = this.app.preview({ type: 'pave', street, cells }), gain = p.ok ? p.after - p.before : null
    this.lines.set(line, gain)
    return gain
  }

  /** Самый выгодный изгиб города. null: такого нет или он ещё считается. */
  best(cells: readonly Cell[]): Bend | null {
    const run = this.fresh()
    if (!run) return null
    if (!this.queue) {
      this.queue = this.grabs(run).flatMap(({ street, grab }) => cells.filter((to) => !same(to, grab)).map((to) => ({ street, grab, to })))
      // Сначала короткие движения: из равных изгибов нужен тот, что проще показать.
      const far = (x: { grab: Cell; to: Cell }) => Math.abs(x.grab[0] - x.to[0]) + Math.abs(x.grab[1] - x.to[1])
      this.queue.sort((a, b) => far(b) - far(a))
      this.least = Math.max(0, this.app.worth() * WORTHY)
      this.count()
    }
    return this.queue.length ? null : this.top
  }

  private count() {
    const until = performance.now() + SLICE, run = this.of
    if (run !== this.app.run || !this.queue) return
    while (this.queue.length && performance.now() < until) {
      const x = this.queue.pop()!, gain = this.gain(x.street, x.grab, x.to)
      if (gain !== null && gain > (this.top?.gain ?? this.least)) this.top = { ...x, gain }
    }
    if (this.queue.length) this.timer = window.setTimeout(() => this.count(), 12)
  }
}
