// Поле и улицы как граф: по нему едут кубики и считаются расстояния до казны.
import { landDef, compiled, pieceDef } from './defs.ts'
import type { Board, Cell, LandId, Terrain } from './types.ts'

/** Слева, справа, сверху, снизу не важно: порядок соседей везде один. */
export const SIDES: readonly (readonly [number, number])[] = [[0, -1], [1, 0], [0, 1], [-1, 0]]
const GROUND: Record<string, Terrain> = { '.': 'grass', '~': 'water', t: 'grove', '^': 'rock', o: 'rock', s: 'rock' }

export interface Land {
  id: LandId
  w: number
  h: number
  ground: readonly Terrain[]
  height: readonly number[]
  /** Соседние клетки каждой клетки, -1 за краем поля. */
  near: readonly (readonly number[])[]
  cells: readonly Cell[]
  /** Клетка малой казны или -1. */
  small: number
}
const lands = new Map<LandId, Land>()
export function landOf(id: LandId): Land {
  let land = lands.get(id)
  if (!land) {
    const def = landDef(id)
    const [w, h] = def.size
    const cells: Cell[] = []
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) cells.push([x, y])
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= w || y >= h ? -1 : x + y * w)
    land = {
      id, w, h, cells,
      ground: cells.map(([x, y]) => GROUND[def.map[y]![x]!]!),
      height: cells.map(([x, y]) => (def.heights ? Number(def.heights[y]![x]) : 0)),
      near: cells.map(([x, y]) => SIDES.map(([dx, dy]) => at(x + dx, y + dy))),
      small: def.small ? at(...def.small) : -1,
    }
    lands.set(id, land)
  }
  return land
}
/** Номер клетки или -1, если она за краем поля. */
export const idx = (land: Land, c: Cell): number =>
  Number.isInteger(c[0]) && Number.isInteger(c[1]) && c[0] >= 0 && c[1] >= 0 && c[0] < land.w && c[1] < land.h ? c[0] + c[1] * land.w : -1
export const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1]
export const adjacent = (a: Cell, b: Cell) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1
/** Сколько ходов стоит въезд: в гору 2, с горы 0. */
export const climb = (land: Land, from: number, to: number) => {
  const d = land.height[to]! - land.height[from]!
  return d > 0 ? 2 : d < 0 ? 0 : 1
}

/** Узел графа это клетка конкретной улицы: под мостом в одной клетке два узла. */
export interface Graph {
  land: Land
  /** Клетка узла. */
  cell: readonly number[]
  street: readonly number[]
  /** Следующий узел той же улицы (у боковой в конце узел слияния), -1 у казны. */
  next: readonly number[]
  /** Первый узел боковой улицы от указателя в этой клетке, -1 нет. */
  side: readonly number[]
  /** Первые узлы улиц от ворот: у Гавани их двое. */
  gates: readonly number[]
  end: number
  /** Самая короткая дорога от узла до казны в ходах. */
  dist: readonly number[]
  /** Для указателя: проехать боковую улицу, въехать на слияние и доехать до казны. */
  sideCost: readonly number[]
  /** Номер детали на клетке, -1 нет. */
  pieceAt: Int16Array
  /** Номер здания на клетке, -1 нет. */
  buildingAt: Int16Array
  /** Кольцо земли: узел, с которого кубик уходит на новый круг, узел въезда, сколько в кольце клеток и сколько кругов. null: кольца нет. */
  ring: { node: number; into: number; lap: number; laps: number } | null
  /** Клетка занята улицей. */
  paved: Uint8Array
  /** Сколько разных клеток занято улицами. */
  size: number
}

const graphs = new WeakMap<Board, Graph>()
export function graphOf(landId: LandId, board: Board): Graph {
  let g = graphs.get(board)
  if (!g) graphs.set(board, (g = build(landOf(landId), board)))
  return g
}

function build(land: Land, board: Board): Graph {
  const n = land.w * land.h
  const cell: number[] = [], street: number[] = [], next: number[] = [], start: number[] = []
  const first = new Int16Array(n).fill(-1)
  const paved = new Uint8Array(n)
  let size = 0
  board.streets.forEach((s, si) => {
    start.push(cell.length)
    s.cells.forEach((c, i) => {
      const at = idx(land, c)
      if (first[at] === -1) first[at] = cell.length
      if (!paved[at]) { paved[at] = 1; size++ }
      next.push(i + 1 < s.cells.length ? cell.length + 1 : -1)
      cell.push(at)
      street.push(si)
    })
  })
  board.streets.forEach((s, si) => {
    if (s.into && s.cells.length) next[start[si]! + s.cells.length - 1] = first[idx(land, s.into)]!
  })
  const side = cell.map(() => -1)
  /** Сколько клеток в боковой улице указателя. */
  const sideLength = cell.map(() => 0)
  const pieceAt = new Int16Array(n).fill(-1)
  const toll = new Uint8Array(n)
  board.pieces.forEach((p, pi) => {
    const at = idx(land, p.cell), def = pieceDef(p.def)
    pieceAt[at] = pi
    // Ухаб отнимает ход каждый раз: дорога через него дороже.
    for (const e of compiled(def).on.pass ?? []) {
      if (!e.once && !e.cond) for (const a of e.actions) if (a.op === 'range' && (a.amount as number) < 0) toll[at]! -= a.amount as number
    }
    if (def.sign && p.street !== undefined) {
      const si = board.streets.findIndex((s) => s.id === p.street)
      const s = board.streets[si]
      if (!s) return
      const to = s.cells.length ? start[si]! : first[idx(land, s.into!)]!
      cell.forEach((c, node) => { if (c === at) { side[node] = to; sideLength[node] = s.cells.length } })
    }
  })
  const buildingAt = new Int16Array(n).fill(-1)
  board.buildings.forEach((b, i) => { buildingAt[idx(land, b.cell)] = i })

  const end = board.streets[0]!.cells.length - 1
  const step = (a: number, b: number) => climb(land, cell[a]!, cell[b]!) + toll[cell[b]!]!
  const dist = cell.map(() => Infinity)
  dist[end] = 0
  for (let again = true; again;) {
    again = false
    for (let i = cell.length - 1; i >= 0; i--) {
      if (i === end) continue
      for (const to of [next[i]!, side[i]!]) if (to >= 0) {
        const d = dist[to]! + step(i, to)
        if (d < dist[i]!) { dist[i] = d; again = true }
      }
    }
  }
  const sideCost = side.map((to, i) => {
    if (to < 0) return Infinity
    let cost = step(i, to), node = to
    for (let k = 0; k < sideLength[i]!; k++) {
      cost += step(node, next[node]!)
      node = next[node]!
    }
    return cost + dist[node]!
  })
  const gates = board.streets.flatMap((s, si) => (s.from ? [] : [start[si]!]))
  const turn = board.pieces.find((p) => p.def === RING), node = turn ? first[idx(land, turn.cell)]! : -1
  const ring = node >= 0 && side[node]! >= 0 ? { node, into: side[node]!, lap: sideCost[node]! - dist[node]!, laps: landDef(land.id).ring!.laps } : null
  return { land, cell, street, next, side, gates, end, dist, sideCost, pieceAt, buildingAt, ring, paved, size }
}

/** Клетки кольца по порядку, от въезда до поворота. Пусто: у земли кольца нет. */
export function ringCells(g: Graph): Cell[] {
  const out: Cell[] = []
  if (g.ring) for (let node = g.ring.into; ; node = g.next[node]!) { out.push(g.land.cells[g.cell[node]!]!); if (node === g.ring.node) break }
  return out
}

/** Код детали, которая сворачивает кубики на новый круг. */
export const RING = 'ring'
/** Карусель внутри кольца: луч от неё вверх пересекает кольцо нечётное число раз. */
export function encircles(line: readonly Cell[], from: Cell, into: Cell, around: Cell): boolean {
  const a = line.findIndex((c) => same(c, into)), b = line.findIndex((c) => same(c, from))
  if (a < 0 || b < a) return false
  const loop = line.slice(a, b + 1), [x, y] = around
  let inside = false
  loop.forEach((p, i) => {
    const q = loop[(i + 1) % loop.length]!
    // Сторона кольца лежит между столбцами x и x+1 и выше карусели.
    if (p[1] === q[1] && p[1] < y && Math.min(p[0], q[0]) === x) inside = !inside
  })
  return inside
}
