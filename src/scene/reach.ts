import type { Board, Cell, Die, Pips, RunState } from '../core/types.ts'
import { graphOf } from '../core/board.ts'
import { core } from '../core/index.ts'
import { PIECES } from '../content/index.ts'

// Здесь нет ничего от картинки: этот же ответ нужен запасу клеток слева. Спрашивать так: `reachOf(run).beyond.size > 0`, значит, доедут не все.

const key = (c: Cell) => c[0] + ',' + c[1]

/** Докуда доедет обычный кубик. */
export interface Reach {
  /** Клетки дороги, до которых он не доберётся. */
  beyond: ReadonlySet<string>
  /** Где он встанет: последняя клетка, куда он въехал, и первая, куда уже нет. */
  stops: readonly (readonly [last: Cell, next: Cell])[]
}
export const EVERYWHERE: Reach = { beyond: new Set(), stops: [] }

const FACES: readonly Pips[] = [1, 2, 3, 4, 5, 6]
/** Дважды каждая грань: из двух ворот кубики выезжают по очереди, и каждая грань проедет от обоих. */
const TEST: readonly Pips[] = FACES.flatMap((p) => [p, p])

const known = new WeakMap<RunState, Reach>()
/**
 * Предел дороги, которая лежит сейчас, или дороги города `board`, который игрок примеряет. Ответ о нынешней дороге помним: его спрашивают многие.
 * Считает ядро: по городу проезжают костяные кубики со всеми гранями, и видно, куда не попал ни один.
 * Поэтому Горка, Конюшня и амулеты учтены сами. Первый и последний в очереди не в счёт: им помогают отдельно.
 */
export function reachOf(run: RunState, board: Board = run.board): Reach {
  if (board !== run.board) return measure(run, board)
  let reach = known.get(run)
  if (!reach) known.set(run, (reach = measure(run, board)))
  return reach
}
function measure(run: RunState, board: Board): Reach {
  // Короткая дорога без указателей: считать нечего, доедут все.
  if (!board.streets.some((s) => s.from)) { const { gates, dist } = graphOf(run.land, board), { range } = core.rulesOf({ ...run, board }); if (gates.every((g) => dist[g]! < range)) return EVERYWHERE }
  const dice: Die[] = [FACES[0]!, ...TEST, FACES[0]!].map((_, id) => ({ id, kind: 'bone', kept: 0, faces: FACES.map((pips) => ({ pips, engraved: 0 })) }))
  const tray = dice.map((d) => ({ die: d.id, face: (TEST[d.id - 1] ?? 1) - 1, freeRerollsLeft: 0 }))
  // Узкие ворота выпускают не всех, а нам нужны все.
  const { runners, events } = core.forecast({ ...run, board, phase: 'tray', dice, tray, extraRules: { ...run.extraRules, departMax: 99 } })
  const tested = new Set(runners.filter((r) => r.die !== null && r.die > 0 && r.die < dice.length - 1).map((r) => r.runner))
  const seen = new Set<string>(), stops: [Cell, Cell][] = [], beyond = new Set<string>()
  for (const e of events) if (e.e === 'move' && tested.has(e.runner)) seen.add(key(e.to))
  for (const s of board.streets) {
    let last = -1
    s.cells.forEach((c, i) => { if (seen.has(key(c))) last = i })
    // На боковую дорогу не свернули. Дело в длине, только если указатель сам её меряет.
    if (last < 0 && s.from && !loops(board, s.from)) continue
    const rest = s.cells.slice(last + 1)
    for (const c of rest) beyond.add(key(c))
    if (last >= 0 && rest.length) stops.push([s.cells[last]!, rest[0]!])
  }
  return beyond.size ? { beyond, stops } : EVERYWHERE
}

/** Дороже этого круга не бывает: столько клеток дальше и не проверяем. */
const FARTHEST = 40
const lacks = new WeakMap<RunState, number>()
/**
 * Скольких клеток не хватает обычному кубику, чтобы свернуть на круг. Ноль: он сворачивает, круга нет или дело не в клетках.
 * Указатель «По кругу» отправляет назад, только если потом хватит и на круг, и на остаток дороги. Считает ядро: прибавляем по клетке, пока кубик не свернёт.
 */
export function lackOf(run: RunState, board: Board = run.board): number {
  const known = board === run.board ? lacks.get(run) : undefined
  if (known !== undefined) return known
  const round = board.streets.find((s) => s.from && s.cells.length && loops(board, s.from)), first = round && key(round.cells[0]!)
  let lack = 0
  if (first && reachOf(run, board).beyond.has(first)) for (let more = 1; more <= FARTHEST && !lack; more++) {
    if (!measure({ ...run, extraRules: { ...run.extraRules, range: (run.extraRules.range ?? 0) + more } }, board).beyond.has(first)) lack = more
  }
  if (board === run.board) lacks.set(run, lack)
  return lack
}
const loops = (board: Board, at: Cell) => { const sign = PIECES.find((p) => p.id === board.pieces.find((x) => key(x.cell) === key(at))?.def)?.sign; return !!sign && 'loop' in sign }
