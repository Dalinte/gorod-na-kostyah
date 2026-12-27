import * as THREE from 'three'
import type { Board, Cell, LandDef, Street, StreetId } from '../core/types.ts'

/** Договор о размерах с моделями: высота террасы и верх мостовой. */
export const STEP = 0.3
export const ROAD = 0.05

export type Dir = readonly [dx: number, dy: number]
export const NORTH: Dir = [0, -1], EAST: Dir = [1, 0], SOUTH: Dir = [0, 1], WEST: Dir = [-1, 0]
export const key = (c: Cell) => c[0] + ',' + c[1]
export const step = (c: Cell, d: Dir, n = 1): Cell => [c[0] + d[0] * n, c[1] + d[1] * n]
export const between = (a: Cell, b: Cell): Dir => [b[0] - a[0], b[1] - a[1]]
export const same = (a: Dir | Cell, b: Dir | Cell) => a[0] === b[0] && a[1] === b[1]
export const flip = (d: Dir): Dir => [-d[0], -d[1]]

/** Касания: клетки дороги вплотную к этой клетке, по ходу движения. На мосту дорог две, и касания тоже два. */
export const touchesOf = (board: Pick<Board, 'streets'>, cell: Cell): Cell[] =>
  board.streets.flatMap((s) => s.cells.filter((c) => Math.abs(c[0] - cell[0]) + Math.abs(c[1] - cell[1]) === 1))

/** Земля: где в сцене лежит клетка. Столбец идёт по X, строка по Z, высота террасы по Y. */
export class Ground {
  readonly land: LandDef
  constructor(land: LandDef) { this.land = land }
  level(c: Cell): number {
    const [w, h] = this.land.size
    const x = Math.min(w - 1, Math.max(0, c[0])), y = Math.min(h - 1, Math.max(0, c[1]))
    return Number(this.land.heights?.[y]?.[x] ?? 0)
  }
  inside(c: Cell) { return c[0] >= 0 && c[1] >= 0 && c[0] < this.land.size[0] && c[1] < this.land.size[1] }
  at(c: Cell, lift = 0) { return new THREE.Vector3(c[0], this.level(c) * STEP + lift, c[1]) }
}

/** Клетка мостовой: в какие стороны из неё выходит дорога. */
export interface Tile { cell: Cell; arms: Dir[]; street: StreetId }

/** Вся линия дороги: у боковой вместе с клеткой указателя и клеткой слияния. */
export const lineOf = (s: Street): Cell[] => [...(s.from ? [s.from] : []), ...s.cells, ...(s.into ? [s.into] : [])]

/** Второй проход через мост попадает в `over`: он рисуется поверх нижней дороги. */
export function tilesOf(board: Pick<Board, 'streets'>): { tiles: Map<string, Tile>; over: Map<string, Tile> } {
  const tiles = new Map<string, Tile>(), over = new Map<string, Tile>()
  const add = (map: Map<string, Tile>, cell: Cell, street: StreetId, arms: Dir[]) => {
    const tile = map.get(key(cell)) ?? { cell, arms: [], street }
    for (const a of arms) if (!tile.arms.some((b) => same(a, b))) tile.arms.push(a)
    map.set(key(cell), tile)
  }
  for (const s of board.streets) {
    const line = lineOf(s), seen = new Set<string>()
    line.forEach((cell, i) => {
      const arms: Dir[] = []
      if (i > 0) arms.push(between(cell, line[i - 1]!))
      else if (!s.from) arms.push(WEST)
      if (i < line.length - 1) arms.push(between(cell, line[i + 1]!))
      else if (!s.into) arms.push(EAST)
      const own = !(s.from && i === 0) && !(s.into && i === line.length - 1)
      const crossing = own && (seen.has(key(cell)) || (tiles.has(key(cell)) && tiles.get(key(cell))!.street !== s.id))
      seen.add(key(cell))
      add(crossing ? over : tiles, cell, s.id, arms)
    })
  }
  return { tiles, over }
}

/** Поворот вокруг Y, который переводит юг в сторону `d`. Модели смотрят на юг, к зрителю. */
export const yawTo = (d: Dir) => Math.atan2(d[0], d[1])

/** Какая модель мостовой нужна клетке и как её повернуть. */
export function tileModel(arms: readonly Dir[]): { name: string; yaw: number } {
  const has = (d: Dir) => arms.some((a) => same(a, d))
  if (arms.length >= 4) return { name: 'road_cross', yaw: 0 }
  if (arms.length === 3) {
    const missing = [NORTH, EAST, SOUTH, WEST].find((d) => !has(d))!
    // В модели нет западной стороны.
    return { name: 'road_join', yaw: yawTo(missing) - yawTo(WEST) }
  }
  if (arms.length === 2 && !same(arms[0]!, flip(arms[1]!))) {
    // Модель соединяет юг и восток; четверть оборота переводит юг в восток, восток в север.
    const yaw = has(SOUTH) && has(EAST) ? 0 : has(EAST) && has(NORTH) ? 1 : has(NORTH) && has(WEST) ? 2 : 3
    return { name: 'road_turn', yaw: (yaw * Math.PI) / 2 }
  }
  return { name: 'road_straight', yaw: yawTo(arms[0] ?? SOUTH) }
}

/**
 * Где кубик стоит на клетке: в середине, а на повороте на дуге, ближе к внутреннему углу.
 * `from` это сторона, откуда приехал, `to` сторона, куда поедет.
 */
export function standing(ground: Ground, cell: Cell, from: Dir, to: Dir): THREE.Vector3 {
  const p = ground.at(cell, ROAD)
  if (!same(from, flip(to))) { p.x += (from[0] + to[0]) * 0.146; p.z += (from[1] + to[1]) * 0.146 }
  // Склон занимает всю нижнюю клетку: в её середине дорога на половине высоты.
  if (higher(ground, cell, from) !== higher(ground, cell, to)) p.y += STEP / 2
  return p
}

/** Соседняя клетка в этой стороне стоит на террасе выше. */
export const higher = (ground: Ground, cell: Cell, d: Dir) => ground.inside(step(cell, d)) && ground.level(step(cell, d)) > ground.level(cell)
/** Четверть оборота, как её делает поворот модели: юг, восток, север, запад. */
export const quarter = (d: Dir): Dir => [d[1], -d[0]]

/** Середина стороны между соседними клетками. Высота берётся у верхней: склон лежит на нижней клетке. */
export function edge(ground: Ground, a: Cell, b: Cell): THREE.Vector3 {
  const p = ground.at(a, ROAD).add(ground.at(b, ROAD)).multiplyScalar(0.5)
  p.y = Math.max(ground.level(a), ground.level(b)) * STEP + ROAD
  return p
}
