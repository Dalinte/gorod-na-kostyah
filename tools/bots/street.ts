// Улицы глазами бота: все простые изгибы и кольца, прикинутые по касаниям зданий. Законность проверяет ядро.
import { climb, encircles, graphOf } from '../../src/core/board.ts'
import { landDef } from '../../src/core/defs.ts'
import { core } from '../../src/core/index.ts'
import { detour } from '../../src/core/street.ts'
import { int, type RngState } from '../../src/core/rng.ts'
import type { Cell, Command, PieceId, RunState } from '../../src/core/types.ts'
import { ringIn, timesOf } from './eye.ts'
import { Rule } from './sense.ts'

export interface Bend { command: Command; gain: number; more: number }

/** Очки за звезду на каждой клетке. Её получает каждый кубик, копии тоже. */
function starsOf(s: RunState): number[] {
  const { land } = graphOf(s.land, s.board), out = land.cells.map(() => 0)
  for (const p of s.board.pieces) if (p.worth) out[p.cell[0] + p.cell[1] * land.w] = p.worth * s.dice.length * 1.2
  return out
}

/** Сколько стоит въезд на клетку: очки всех зданий, которых она касается, и звезды, если она здесь лежит. */
export function cellValues(s: RunState, w: readonly number[]): number[] {
  const g = graphOf(s.land, s.board), stars = starsOf(s)
  return g.land.near.map((near, at) => {
    let v = stars[at]!
    for (const c of near) if (c >= 0 && g.buildingAt[c]! >= 0) v += w[g.buildingAt[c]!]!
    return v
  })
}

/**
 * Сдвинуть прямой отрезок улицы на клетку вбок. Из таких сдвигов складывается любой изгиб:
 * отрезок может удлинить улицу на две клетки, сократить на две или перейти, не меняя длины.
 */
export function bends(s: RunState, value: readonly number[], lengthPrice: number): Bend[] {
  const g = graphOf(s.land, s.board), { land } = g, { w, h } = land, out: Bend[] = []
  const at = (c: Cell) => c[0] + c[1] * w
  const free = (i: number) => land.ground[i] === 'grass' && !g.paved[i] && g.buildingAt[i]! < 0
  for (const street of s.board.streets) {
    const cells = street.cells.map(at), head = street.from ? [at(street.from)] : [], tail = street.into ? [at(street.into)] : []
    const L = [...head, ...cells, ...tail], n = L.length, ring = ringIn(s, L), laps = ring ? Math.max(...timesOf(s)) : 1
    const times = (k: number) => (ring && k >= ring[0] && k <= ring[1] ? laps : 1)
    for (let i = 0; i < n - 1; i++) {
      const step = L[i + 1]! - L[i]!
      for (let j = i + 1; j < n && L[j]! - L[j - 1]! === step; j++) for (const d of Math.abs(step) === 1 ? [w, -w] : [1, -1]) {
        const x = L[i]! % w, y = Math.floor(L[i]! / w)
        if (d === 1 ? x === w - 1 : d === -1 ? x === 0 : d === w ? y === h - 1 : y === 0) continue
        const dropLeft = i > 0 && L[i - 1] === L[i]! + d, dropRight = j < n - 1 && L[j + 1] === L[j]! + d
        const from = dropLeft ? i + 1 : i, to = dropRight ? j - 1 : j
        let ok = true, gain = 0
        for (let k = from; k <= to && ok; k++) {
          const c = L[k]! + d
          if (free(c)) gain += value[c]! * times(k)
          else ok = false
        }
        if (!ok) continue
        // Клетки, с которых улица ушла: середина отрезка и концы, которые срезаны.
        for (let k = dropLeft ? i : i + 1; k <= (dropRight ? j : j - 1); k++) gain -= value[L[k]!]! * times(k)
        const line = [...L.slice(0, dropLeft ? i : i + 1), ...L.slice(from, to + 1).map((c) => c + d), ...L.slice(dropRight ? j + 1 : j)]
        const more = line.length - n
        if (ring && !rings(s, line)) continue
        out.push({
          command: { type: 'pave', street: street.id, cells: line.slice(head.length, line.length - tail.length).map((c) => land.cells[c]!) },
          gain: gain - more * lengthPrice, more,
        })
      }
    }
  }
  return out.sort((a, b) => b.gain - a.gain)
}

/** Кольцо на месте: карусель внутри, въезд и поворот не тронуты. */
function rings(s: RunState, line: readonly number[]): boolean {
  const { ring } = landDef(s.land), { cells } = graphOf(s.land, s.board).land
  return !ring || encircles(line.map((c) => cells[c]!), ring.from, ring.into, ring.around)
}

/** Потянуть улицу мышью так, чтобы она стала короче: простые сдвиги не снимают её с дальней стороны здания. */
export function shorter(s: RunState, r: RngState, tries: number): Command[] {
  const { land } = graphOf(s.land, s.board), out: { c: Command; n: number }[] = []
  for (let i = 0; i < tries; i++) {
    const street = s.board.streets[int(r, 0, s.board.streets.length - 1)]!
    if (street.cells.length < 3) continue
    const grab = street.cells[int(r, 1, street.cells.length - 2)]!, cells = core.bendStreet(s, street.id, grab, land.cells[int(r, 0, land.cells.length - 1)]!)
    if (cells && cells.length < street.cells.length) out.push({ c: { type: 'pave', street: street.id, cells }, n: cells.length - street.cells.length })
  }
  return out.sort((a, b) => a.n - b.n).map((x) => x.c)
}

/** Цена касаний: первое и каждое следующее. Зданию, которое действует однажды, второе не нужно. */
export interface Worth { first: readonly number[]; next: readonly number[] }

/**
 * Змейка: улица ищет дорогу мимо зданий, которая даёт больше касаний. Считает прикидку, а не запуски, поэтому перебирает тысячи линий.
 * Возвращает несколько лучших находок: настоящую проверку на бросках делает бот.
 */
export function snakes(s: RunState, streetId: string, worth: Worth, slack: number, r: RngState, tries: number, keep: number): Command[] {
  const g = graphOf(s.land, s.board), { land } = g, w = land.w, street = s.board.streets.find((x) => x.id === streetId)!
  const at = (c: Cell) => c[0] + c[1] * w
  const head = street.from ? [at(street.from)] : [], tail = street.into ? [at(street.into)] : []
  const start = [...head, ...street.cells.map(at), ...tail]
  // Чужие улицы и клетки, с которых уходить нельзя: указатели, слияния, мосты.
  const wall = new Uint8Array(land.cells.length), pinned = new Uint8Array(land.cells.length)
  land.ground.forEach((x, i) => { if (x !== 'grass' || g.buildingAt[i]! >= 0) wall[i] = 1 })
  for (const x of s.board.streets) {
    if (x !== street) for (const c of x.cells) wall[at(c)] = 1
    for (const c of [x.from, x.into]) if (c) { pinned[at(c)] = 1; if (x === street) wall[at(c)] = 1 }
  }
  for (const p of s.board.pieces) if (p.street || p.def === 'bridge') pinned[at(p.cell)] = 1
  const near = land.near.map((list) => list.filter((c) => c >= 0 && g.buildingAt[c]! >= 0).map((c) => g.buildingAt[c]!))
  // Касания остальных улиц уже есть.
  const base = s.board.buildings.map(() => 0)
  for (const x of s.board.streets) if (x !== street) for (const c of x.cells) for (const b of near[at(c)]!) base[b]!++
  const climbs = (path: readonly number[]) => { let n = 0; for (let i = 1; i < path.length; i++) n += climb(land, path[i - 1]!, path[i]!); return n }
  const count = new Int16Array(base.length), stars = starsOf(s), ring = ringIn(s, start), laps = g.ring && !Rule.old ? g.ring.laps : 1
  const value = (path: readonly number[]) => {
    count.fill(0)
    let v = 0
    // На Ярмарке клетка кольца стоит столько, сколько кругов.
    const loop = laps > 1 ? ringIn(s, path) : null
    path.forEach((c, i) => { const n = loop && i >= loop[0] && i <= loop[1] ? laps : 1; v += stars[c]! * n; for (const b of near[c]!) count[b]! += n })
    for (let b = 0; b < base.length; b++) if (count[b]) v += (base[b] ? count[b]! : count[b]! - 1) * worth.next[b]! + (base[b] ? 0 : worth.first[b]!)
    return v
  }
  const maxCost = climbs(start) + Math.max(0, slack)
  const mark = new Uint8Array(wall.length), back = new Int16Array(wall.length)
  /** Кратчайшая дорога мимо занятых клеток, без первой клетки. Стороны каждый раз в другом порядке. */
  const route = (a: number, b: number, limit: number): number[] | null => {
    back.fill(-1)
    back[a] = a
    let now = [a]
    const turn = int(r, 0, 3)
    for (let d = 0; d < limit && now.length; d++) {
      const next: number[] = []
      for (const c of now) for (let k = 0; k < 4; k++) {
        const n = land.near[c]![(k + turn) & 3]!
        if (n < 0 || back[n] !== -1) continue
        if (n === b) {
          const path = [b]
          for (let x = c; x !== a; x = back[x]!) path.push(x)
          return path.reverse()
        }
        if (wall[n] || mark[n]) continue
        back[n] = c
        next.push(n)
      }
      now = next
    }
    return null
  }
  const price = 0.02 * value(start) / Math.max(1, start.length)
  let path = start, best = value(start) - price * start.length
  const found: { path: number[]; v: number }[] = []
  const free = land.cells.map((_, i) => i).filter((i) => !wall[i])
  for (let i = 0; i < tries; i++) {
    const n = path.length, a = int(r, 0, n - 2), b = Math.min(n - 1, a + int(r, 1, 7)), goal = free[int(r, 0, free.length - 1)]!
    const [ax, ay] = land.cells[path[a]!]!, [gx, gy] = land.cells[goal]!
    if (Math.abs(ax - gx) + Math.abs(ay - gy) > 4) continue
    let ok = true
    for (let k = a + 1; k < b && ok; k++) if (pinned[path[k]!]) ok = false
    if (!ok) continue
    mark.fill(0)
    for (let k = 0; k < n; k++) if (k <= a || k >= b) mark[path[k]!] = 1
    if (mark[goal]) continue
    const one = route(path[a]!, goal, 7)
    if (!one) continue
    for (const c of one) mark[c] = 1
    const two = route(goal, path[b]!, 9)
    if (!two) continue
    const line = [...path.slice(0, a + 1), ...one, ...two, ...path.slice(b + 1)]
    if (climbs(line) > maxCost || (ring && !rings(s, line))) continue
    const v = value(line) - price * line.length
    if (v > best + 1e-6) {
      best = v
      path = line
      found.push({ path: line, v })
    }
  }
  return found.slice(-keep).reverse().map((x) => ({ type: 'pave', street: streetId, cells: x.path.slice(head.length, x.path.length - tail.length).map((c) => land.cells[c]!) }))
}

/**
 * Боковые улицы для указателя: откуда свернуть и куда влиться. Ценность кольца это очки за круг,
 * помноженные на число кругов, на которое хватит лишнего хода.
 */
export function branches(s: RunState, piece: PieceId, value: readonly number[], slack: number, limit: number): Bend[] {
  const g = graphOf(s.land, s.board), w = g.land.w, at = (c: Cell) => c[0] + c[1] * w, out: Bend[] = []
  const loop = piece === 'signLoop'
  for (const street of s.board.streets) {
    if (street.from) continue
    const cells = street.cells, n = cells.length, sum = [0]
    for (const c of cells) sum.push(sum.at(-1)! + value[at(c)]!)
    for (let a = 1; a < n - 1; a++) {
      if (s.board.pieces.some((p) => at(p.cell) === at(cells[a]!))) continue
      for (let b = 0; b < n; b++) {
        if (b === a || (loop && b > a) || Math.abs(a - b) > 12) continue
        const path = core.sideStreet(s, cells[a]!, cells[b]!)
        if (!path) continue
        const side = path.reduce((v, c) => v + value[at(c)]!, 0), main = Math.abs(sum[a + 1]! - sum[b]!)
        const lap = path.length + 1 + Math.abs(a - b)
        const laps = Math.min(12, Math.floor(slack / lap))
        const gain = b < a ? (side + main) * (loop ? laps : Math.min(1, laps) / 2) : (side - (main - value[at(cells[a]!)]! - value[at(cells[b]!)]!)) / 2
        out.push({ command: { type: 'layPiece', piece, at: cells[a]!, branch: { cells: path, into: cells[b]! } }, gain: gain - path.length * 0.5, more: path.length })
      }
    }
  }
  return out.sort((x, y) => y.gain - x.gain).slice(0, limit)
}

export interface Spot { at: Cell; side?: 'left' | 'right'; rank: number; place: number }
export interface Need { road: boolean; neighbours: boolean; water: boolean; alone: boolean; empty: boolean; anywhere: boolean; weight: number }

const ways = new WeakMap<RunState['board'], Map<number, { side: 'left' | 'right'; more: number }[]>>()
/** Где улица сумеет обойти здание и на сколько клеток она станет длиннее. От карты не зависит, поэтому считается раз на город. */
function detours(s: RunState) {
  let out = ways.get(s.board)
  if (!out) {
    out = new Map()
    const { land, paved } = graphOf(s.land, s.board)
    for (let c = 0; c < paved.length; c++) if (paved[c]) {
      const list: { side: 'left' | 'right'; more: number }[] = []
      for (const side of ['left', 'right'] as const) {
        const way = detour(s.land, s.board, land.cells[c]!, side)
        if (typeof way !== 'string') list.push({ side, more: way.cells.length - way.street.cells.length })
      }
      if (list.length) out.set(c, list)
    }
    ways.set(s.board, out)
  }
  return out
}

/** Куда поставить здание. `need` говорит, что ему нужно: улица, соседи, вода, одиночество. */
export function spots(s: RunState, value: readonly number[], w: readonly number[], need: Need, max: number): Spot[] {
  const g = graphOf(s.land, s.board), { land } = g, onStreet: Spot[] = [], beside: Spot[] = [], round = detours(s)
  const order = new Map<number, number>(), times = timesOf(s)
  g.cell.forEach((c, i) => { if (!order.has(c)) order.set(c, i) })
  land.cells.forEach((cell, c) => {
    if (land.ground[c] !== 'grass' || g.buildingAt[c]! >= 0) return
    let roads = 0, near = 0, help = 0, empty = 0, water = false, place = 0
    for (const n of land.near[c]!) if (n >= 0) {
      if (land.ground[n] === 'water') water = true
      if (g.paved[n]) { roads += times[order.get(n)!]!; place += times[order.get(n)!]! * order.get(n)! / g.cell.length }
      const b = g.buildingAt[n]!
      if (b >= 0) { near++; help += w[b]! } else if (!g.paved[n] && land.ground[n] === 'grass') empty++
    }
    const extra = (need.neighbours ? help * 0.5 + near : 0) + (need.water && water ? 6 : 0) - (need.alone ? near * 4 : 0) + (need.empty ? empty : 0)
    if (g.paved[c]) {
      // Улица обойдёт здание: три касания за две клетки.
      if (need.road) for (const { side, more } of round.get(c) ?? []) {
        onStreet.push({ at: cell, side, rank: 3 * need.weight - value[c]! * 0.5 - more + extra, place: order.get(c)! / g.cell.length })
      }
      return
    }
    if (!roads && !(need.neighbours && near) && !need.anywhere) return
    beside.push({ at: cell, rank: (need.road ? roads * need.weight : -roads) + extra, place: roads ? place / roads : 0.5 })
  })
  const half = Math.max(Math.ceil(max / 2), max - beside.length)
  const a = spread(onStreet, half)
  return [...a, ...spread(beside, max - a.length)]
}
/** Место на улице важно не меньше числа касаний, поэтому берём лучшие клетки начала, середины и конца. */
function spread(list: Spot[], max: number): Spot[] {
  if (list.length <= max) return list
  const taken = new Set<Spot>(), third = Math.ceil(max / 3)
  list.sort((a, b) => b.rank - a.rank)
  for (const zone of [0, 1, 2]) for (const x of list.filter((x) => Math.min(2, Math.floor(x.place * 3)) === zone).slice(0, third)) if (taken.size < max) taken.add(x)
  for (const x of list) if (taken.size < max) taken.add(x)
  return [...taken]
}
