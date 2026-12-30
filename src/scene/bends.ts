import type { App } from '../app/contract.ts'
import { landDef } from '../core/defs.ts'
import { core } from '../core/index.ts'
import { isStar } from '../core/stars.ts'
import type { Board, Cell, RunState, StreetId } from '../core/types.ts'
import { needsRoad, touching } from './here.ts'
import { key, same } from './path.ts'
import { compare, gainOf, worthOf, type Worth } from './worth.ts'

/** Изгиб: какую клетку дороги куда потянуть и что это прибавит обычному ходу. */
export interface Bend { street: StreetId; grab: Cell; to: Cell; gain: Worth }
/**
 * Почему от этой клетки ничего не выиграть. `other`: выгоднее потянуть за другую, вот она. `houses`: дорогу есть куда вести, но путь закрыли эти дома.
 * `empty`: дорогу пока некуда вести, домов у неё нет. `best`: лучше уже не станет.
 */
export interface Stuck { why: 'other' | 'houses' | 'empty' | 'best'; cells: readonly Cell[] }

/**
 * Дорога меняется: о чьих касаниях говорить. `now` и `was` это касания того, у кого прибавилось больше всех, `add` прибавка всех вместе.
 * null: ни у кого не прибавится. Лишние касания не в счёт: дому они ничего не дают.
 */
export function gainer(run: RunState, next: Board): { now: number; was: number; add: number; many: boolean } | null {
  const up = next.buildings.flatMap((b) => {
    const old = run.board.buildings.find((x) => x.id === b.id), from = old ? touching(run, run.board, old).length : 0, now = touching(run, next, b).length
    return old && needsRoad(b.def) && now > from ? [{ now, was: from }] : []
  }).sort((a, b) => b.now - b.was - (a.now - a.was) || b.now - a.now)
  return up[0] ? { ...up[0], add: up.reduce((n, x) => n + x.now - x.was, 0), many: up.length > 1 } : null
}

/** Сколько миллисекунд подряд можно считать между кадрами. Дорога в это время лежит спокойно, а игрок ждёт ответа. */
const SLICE = 8, BREATH = 3
/** Прибавка меньше этой доли хода не стоит ни подсказки, ни упрёка домам. */
const WORTHY = 0.03
/** С такой прибавки о нём говорит подсказка забега. */
const LOUD = 0.15
/** Дома, что встали на пути, ищем рядом с дорогой: до каждой клетки земли не дальше стольких шагов и от стольких ближних клеток дороги. */
const NEAR = 4, GRABS = 3
/** Въезд на кольцо Ярмарки и поворот на новый круг: эти две клетки дорога не покидает. */
export const onRing = (run: RunState, cell: Cell): boolean => { const { ring } = landDef(run.land); return !!ring && (same(ring.from, cell) || same(ring.into, cell)) }
const steps = (a: Cell, b: Cell) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])

/**
 * Изгибы нынешнего города. Одну и ту же дорогу дают многие движения мыши, поэтому каждая линия примеряется один раз.
 * Для клетки под мышью прибавки спрашивает подсветка, а лучший изгиб всего города считается между кадрами,
 * когда о нём спросила подсказка обучения.
 */
export class Bends {
  private readonly app: App
  private of: RunState | null = null
  private readonly lines = new Map<string, Worth | null>()
  /** Движения мыши, за которыми дорога пошла: «клетка дороги, клетка земли». */
  private readonly paths = new Set<string>()
  /** Ответ один на всю дорогу: иначе соседние её клетки спорили бы друг с другом. */
  private readonly reasons = new Map<StreetId, Stuck>()
  private queue: { street: StreetId; grab: Cell; to: Cell }[] | null = null
  private top: Bend | null = null
  /** Клетки, к которым дорогу ведут нарочно: чем их ещё пробовать и что вышло лучше всего. */
  private readonly aims = new Map<string, { todo: { street: StreetId; grab: Cell }[]; best: Bend | null }>()
  private aiming = 0
  /** Досчитали лучший изгиб к клетке, о которой спрашивали. */
  onAimed: (() => void) | null = null
  /** Дорога, для которой сейчас ищем дома, вставшие на пути. */
  private hunt: { street: StreetId; todo: { grab: Cell; to: Cell }[]; tried: Set<string>; houses: readonly Cell[]; gain: number } | null = null
  /** Прибавка, с которой изгиб стоит разговора. Считается один раз на город: это шесть бросков, а подсказка спрашивает каждый кадр. */
  private floor: number | null = null
  private timer = 0
  /** Досчитали: причина, о которой спрашивали, готова. */
  onReady: (() => void) | null = null

  constructor(app: App) { this.app = app }

  /** Клетки, которые можно потянуть: концы дороги закреплены, въезд на кольцо и поворот тоже. */
  private grabs(run: RunState) { return run.board.streets.flatMap((s) => s.cells.slice(s.from ? 0 : 1, s.into ? undefined : -1).filter((c) => !onRing(run, c)).map((grab) => ({ street: s.id, grab }))) }

  /** Другой город: всё, что посчитано, уже неправда. */
  private fresh(): RunState | null {
    const run = this.app.run
    if (run !== this.of) { this.of = run; this.lines.clear(); this.paths.clear(); this.reasons.clear(); this.aims.clear(); this.queue = null; this.top = null; this.hunt = null; this.floor = null; clearTimeout(this.timer); clearTimeout(this.aiming) }
    return run
  }

  /** Что прибавится, если потянуть `grab` к `to`. null: дорога туда не дойдёт или останется прежней. */
  gain(street: StreetId, grab: Cell, to: Cell): Worth | null {
    const run = this.fresh(), old = run?.board.streets.find((s) => s.id === street)?.cells, cells = old && this.app.bend(street, grab, to)
    if (!cells) return null
    this.paths.add(key(grab) + ' ' + key(to))
    if (cells.length === old.length && cells.every((c, i) => same(c, old[i]!))) return null
    const line = street + ':' + cells.map(key).join(' '), known = this.lines.get(line)
    if (known !== undefined) return known
    const p = this.app.preview({ type: 'pave', street, cells }), worth = worthOf(p), gain = worth && p.board ? { ...worth, touches: gainer(run!, p.board)?.now ?? 0 } : worth
    this.lines.set(line, gain)
    return gain
  }

  /** Самый выгодный изгиб города, о котором стоит говорить. null: такого нет или он ещё считается. Урок просит о любом, в забеге ради мелочи игрока не отвлекаем. */
  best(cells: readonly Cell[]): Bend | null { return this.search(cells) && this.top && this.top.gain.stars > (this.of?.lesson ? this.least : this.app.worth() * LOUD) ? this.top : null }
  private get least() { return (this.floor ??= this.app.worth() * WORTHY) }

  /** Как лучше всего дотянуть дорогу до этой клетки, даже если это ничего не прибавит. undefined: ещё считаем, null: никак. */
  toward(to: Cell): Bend | null | undefined {
    const run = this.fresh(), id = key(to)
    if (!run) return null
    let aim = this.aims.get(id)
    if (!aim) {
      // Последней в списке стоит ближняя клетка дороги: с неё начинаем, и из равных изгибов остаётся короткий.
      this.aims.set(id, (aim = { todo: this.grabs(run).sort((a, b) => steps(b.grab, to) - steps(a.grab, to)), best: null }))
      const own = aim, count = () => {
        if (run !== this.app.run) return
        for (const until = performance.now() + SLICE; own.todo.length && performance.now() < until;) {
          const { street, grab } = own.todo.pop()!, gain = this.gain(street, grab, to)
          if (gain && (!own.best || compare(gain, own.best.gain) > 0)) own.best = { street, grab, to, gain }
        }
        if (own.todo.length) this.aiming = window.setTimeout(count, BREATH)
        else this.onAimed?.()
      }
      clearTimeout(this.aiming)
      this.aiming = window.setTimeout(count)
    }
    return aim.todo.length ? undefined : aim.best
  }

  /** Примерены ли все изгибы города. Первый вопрос запускает счёт. */
  private search(cells: readonly Cell[]): boolean {
    const run = this.fresh()
    if (!run) return false
    if (!this.queue) {
      this.queue = this.grabs(run).flatMap(({ street, grab }) => cells.filter((to) => !same(to, grab)).map((to) => ({ street, grab, to })))
      // Сначала короткие движения: из равных изгибов нужен тот, что проще показать.
      this.queue.sort((a, b) => steps(b.grab, b.to) - steps(a.grab, a.to))
      this.timer = window.setTimeout(() => this.count())
    }
    return !this.queue.length
  }

  private count() {
    const until = performance.now() + SLICE, run = this.of
    if (run !== this.app.run || !this.queue) return
    while (this.queue.length && performance.now() < until) {
      const x = this.queue.pop()!, gain = this.gain(x.street, x.grab, x.to)
      if (gain && gainOf(gain) > 0 && (!this.top || compare(gain, this.top.gain) > 0)) this.top = { ...x, gain }
    }
    this.timer = window.setTimeout(() => (this.queue?.length ? this.count() : this.onReady?.()), BREATH)
  }

  /** Почему эту дорогу тянуть незачем. null: ещё считаем. `cells` свободные клетки города. */
  stuck(street: StreetId, cells: readonly Cell[]): Stuck | null {
    const run = this.fresh(), known = this.reasons.get(street)
    if (known || !run) return known ?? null
    if (!run.board.buildings.some((b) => needsRoad(b.def)) && !run.board.pieces.some(isStar)) return { why: 'empty', cells: [] }
    if (!this.search(cells)) return null
    if (this.top) return { why: 'other', cells: [this.top.grab] }
    if (this.hunt?.street !== street) {
      const own = this.grabs(run).filter((g) => g.street === street).map((g) => g.grab)
      const todo = cells.flatMap((to) => own.filter((grab) => steps(grab, to) <= NEAR).sort((a, b) => steps(a, to) - steps(b, to)).slice(0, GRABS).filter((grab) => !this.paths.has(key(grab) + ' ' + key(to))).map((grab) => ({ grab, to })))
      this.hunt = { street, todo, tried: new Set(), houses: [], gain: this.least }
      clearTimeout(this.timer)
      this.timer = window.setTimeout(() => this.seek())
    }
    return null
  }

  private seek() {
    const until = performance.now() + SLICE, run = this.of, { hunt } = this
    if (!run || run !== this.app.run || !hunt) return
    const bare: RunState = { ...run, board: { ...run.board, buildings: [] } }
    while (hunt.todo.length && performance.now() < until) this.probe(run, bare, hunt, hunt.todo.pop()!)
    if (hunt.todo.length) { this.timer = window.setTimeout(() => this.seek(), BREATH); return }
    this.reasons.set(hunt.street, hunt.houses.length ? { why: 'houses', cells: hunt.houses } : { why: 'best', cells: [] })
    this.hunt = null
    this.timer = window.setTimeout(() => this.onReady?.(), BREATH)
  }

  /**
   * Мешают ли дома дотянуть дорогу до этой клетки. Ведём её так, будто домов нет, и сравниваем город без тех, что встали на пути:
   * стало бы лучше, значит, мешают они. Один дом подвинуть проще, чем три, поэтому прибавку делим на их число.
   */
  private probe(run: RunState, bare: RunState, hunt: NonNullable<Bends['hunt']>, { grab, to }: { grab: Cell; to: Cell }) {
    const { street, tried } = hunt, { board } = run, line = core.bendStreet(bare, street, grab, to), print = line?.map(key).join(' ') ?? ''
    if (!line || tried.has(print)) return
    tried.add(print)
    const inWay = board.buildings.filter((b) => line.some((c) => same(c, b.cell)))
    if (!inWay.length || inWay.length > 3) return
    const open: RunState = { ...run, board: { ...board, buildings: board.buildings.filter((b) => !inWay.includes(b)) } }
    const gain = (worthOf(core.previewBuild(open, { type: 'pave', street, cells: line }))?.stars ?? 0) / inWay.length
    if (gain > hunt.gain) Object.assign(hunt, { houses: inWay.map((b) => b.cell), gain })
  }
}
