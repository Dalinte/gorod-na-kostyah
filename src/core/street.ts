// Улицы: проверка, прокладка, обход здания, изгиб мышью, боковые улицы и детали на них.
import { STAR } from '../content/index.ts'
import { adjacent, encircles, idx, landOf, same, type Land } from './board.ts'
import { landDef, pieceDef } from './defs.ts'
import { roadFixed } from './lesson.ts'
import type { Draft, Events, Handler } from './state.ts'
import type { Board, Cell, LandId, PlacedPiece, Refusal, RunState, Street } from './types.ts'

export const isBridge = (p: PlacedPiece) => !!pieceDef(p.def).bridge
export const pavedAt = (board: Board, c: Cell) => board.streets.some((s) => s.cells.some((x) => same(x, c)))

/** Улица вместе с клетками, к которым она привязана: указатель впереди, слияние в конце. У главной концы свои. */
const lineOf = (s: Street): readonly Cell[] => (s.from || s.into ? [...(s.from ? [s.from] : []), ...s.cells, ...(s.into ? [s.into] : [])] : s.cells)

// ───────── Проверка ─────────

/** Всё ли в порядке с улицами города. */
export function checkStreets(landId: LandId, board: Board): Refusal | null {
  const land = landOf(landId), def = landDef(landId), { ring } = def
  const passes = new Map<number, string[]>()
  const bridges = new Set(board.pieces.filter(isBridge).map((p) => idx(land, p.cell)))
  const built = new Set(board.buildings.map((b) => idx(land, b.cell)))
  let bad: Refusal | null = null
  const worse = (r: Refusal) => { bad ??= r }

  for (const s of board.streets) {
    const main = !s.from && !s.into, second = !s.from && !!s.into
    if (main && (!s.cells.length || !same(s.cells[0]!, def.street[0]!) || !same(s.cells.at(-1)!, def.street.at(-1)!))) return 'streetBroken'
    if (second && (!s.cells.length || !same(s.cells[0]!, def.second!.cells[0]!))) return 'streetBroken'
    if (main && ring && !encircles(s.cells, ring.from, ring.into, ring.around)) return 'streetBroken'
    const line = lineOf(s)
    for (let i = 1; i < line.length; i++) if (!adjacent(line[i - 1]!, line[i]!)) return 'streetBroken'
    s.cells.forEach((c, i) => {
      const at = idx(land, c)
      if (at < 0) return worse('streetBroken')
      const ground = land.ground[at]
      if (built.has(at) || ground === 'grove' || ground === 'rock') return worse('cellTaken')
      if (ground === 'water' && !bridges.has(at)) return worse('needsBridge')
      // Ворота слева от первой клетки, казна справа от последней.
      const k = s.from ? i + 1 : i
      const a = line[k - 1] ?? [c[0] - 1, c[1]], b = line[k + 1] ?? [c[0] + 1, c[1]]
      const axis = a[1] === b[1] ? 'h' : a[0] === b[0] ? 'v' : 'turn'
      passes.set(at, [...(passes.get(at) ?? []), axis])
    })
  }
  if (bad) return bad
  for (const [at, axes] of passes) if (axes.length > 1) {
    if (!bridges.has(at) || axes.length > 2 || axes[0] === axes[1] || axes.includes('turn')) return 'streetCrosses'
  }
  for (const s of board.streets) if (s.into) {
    if (s.from && (same(s.from, s.into) || same(s.from, def.street.at(-1)!))) return 'streetBroken'
    for (const c of s.from ? [s.from, s.into] : [s.into]) {
      const n = passes.get(idx(land, c))?.length ?? 0
      if (!n) return 'streetBroken'
      if (n > 1) return 'streetCrosses'
    }
  }
  return null
}

// ───────── Поиск дороги ─────────

const FREE = 0, TAKEN = 1, OVER_H = 2, OVER_V = 3

/** Что на клетках: свободно, занято или мост, под которым уже идёт улица. */
function occupied(land: Land, board: Board, skip: Street | null, keep: readonly Cell[] = []): Uint8Array {
  const map = new Uint8Array(land.cells.length)
  const bridges = new Set(board.pieces.filter(isBridge).map((p) => idx(land, p.cell)))
  land.ground.forEach((g, i) => { if (g !== 'grass' && !(g === 'water' && bridges.has(i))) map[i] = TAKEN })
  for (const b of board.buildings) map[idx(land, b.cell)] = TAKEN
  for (const s of board.streets) if (s !== skip) {
    const line = lineOf(s)
    s.cells.forEach((c, i) => {
      const at = idx(land, c), k = s.from ? i + 1 : i, a = line[k - 1], b = line[k + 1]
      const straight = a && b ? (a[1] === b[1] ? OVER_H : a[0] === b[0] ? OVER_V : TAKEN) : TAKEN
      map[at] = map[at] === FREE && bridges.has(at) ? straight : TAKEN
    })
  }
  // Под мостом, куда вливается другая улица или где стоит указатель, пройти поперёк уже нельзя.
  for (const s of board.streets) for (const c of [s.from, s.into]) if (c) map[idx(land, c)] = TAKEN
  for (const c of keep) map[idx(land, c)] = TAKEN
  return map
}
/** Свои оставленные клетки под мостом тоже можно пересечь поперёк. */
function keepOwn(land: Land, map: Uint8Array, line: readonly Cell[], i: number, j: number, bridges: ReadonlySet<number>) {
  const out = map.slice()
  line.forEach((c, k) => {
    if (k > i && k < j) return
    const at = idx(land, c), a = line[k - 1], b = line[k + 1]
    const free = out[at] === FREE && bridges.has(at) && k !== i && k !== j && a && b
    out[at] = free ? (a[1] === b[1] ? OVER_H : a[0] === b[0] ? OVER_V : TAKEN) : TAKEN
  })
  return out
}

/** Клетки, с которых эту улицу уводить нельзя: слияние от вторых ворот, поворот и въезд кольца. */
function heldBy(landId: LandId, board: Board, line: readonly Cell[]): (next: readonly Cell[]) => boolean {
  const { ring } = landDef(landId), on = (list: readonly Cell[], c: Cell) => list.some((x) => same(x, c))
  const held = board.streets.flatMap((s) => (!s.from && s.into && on(line, s.into) ? [s.into] : [])), round = !!ring && on(line, ring.from) && on(line, ring.into)
  return (next) => held.every((c) => on(next, c)) && (!round || encircles(next, ring!.from, ring!.into, ring!.around))
}

const ORDERS: readonly (readonly number[])[] = [[0, 1, 2, 3], [3, 2, 1, 0]]

/** Кратчайшая дорога без начальной клетки. Конец может быть занят: туда улица приходит. */
function route(land: Land, map: Uint8Array, from: number, to: number, order = ORDERS[0]!): number[] | null {
  if (from === to) return []
  const n = map.length, dist = new Int16Array(n).fill(-1), back = new Int16Array(n).fill(-1)
  dist[from] = 0
  // Прыжок через мост стоит две клетки, поэтому очередь разложена по расстояниям.
  const layers: number[][] = [[from]]
  for (let d = 0; d < layers.length; d++) for (const at of layers[d] ?? []) {
    if (dist[at] !== d) continue
    if (at === to) {
      const path: number[] = []
      for (let c = to; c !== from; c = back[c]!) {
        path.push(c)
        const p = back[c]!, gap = c - p
        if (!land.near[c]!.includes(p)) path.push(p + gap / 2)
      }
      return path.reverse()
    }
    for (const dir of order) {
      const next = land.near[at]![dir]!
      if (next < 0) continue
      const go = (c: number, cost: number) => {
        if (dist[c]! >= 0 && dist[c]! <= d + cost) return
        dist[c] = d + cost
        back[c] = at
        ;(layers[d + cost] ??= []).push(c)
      }
      const over = map[next]
      if (over === FREE || next === to) go(next, 1)
      else if (over === (dir % 2 ? OVER_V : OVER_H)) {
        const far = land.near[next]![dir]!
        if (far >= 0 && (map[far] === FREE || far === to)) go(far, 2)
      }
    }
  }
  return null
}

const cellsOf = (land: Land, path: readonly number[]) => path.map((i) => land.cells[i]!)
const bridgesOf = (land: Land, board: Board) => new Set(board.pieces.filter(isBridge).map((p) => idx(land, p.cell)))
/** Клетки улицы без чужих концов. */
const ownCells = (s: Street, line: readonly Cell[]) => line.slice(s.from ? 1 : 0, s.into ? -1 : undefined)

interface Found { line: Cell[]; cost: number; length: number; span: number }
/** Лучше та линия, что короче и меняет меньше клеток: дальние изгибы остаются на месте. */
function better(old: readonly Cell[], line: Cell[], span: number, best: Found | null, fine = 0): Found | null {
  const was = new Set(old.map(String)), now = new Set(line.map(String))
  let changed = 0
  for (const c of now) if (!was.has(c)) changed++
  for (const c of was) if (!now.has(c)) changed++
  const cost = line.length + changed + fine
  if (best && (best.cost < cost || (best.cost === cost && (best.length < line.length || (best.length === line.length && best.span <= span))))) return best
  return { line, cost, length: line.length, span }
}

/** Пары мест, между которыми меняется улица: от ближних к дальним. */
function spans(k: number, n: number): [number, number][] {
  const out: [number, number][] = []
  for (let i = k - 1; i >= 0; i--) for (let j = k + 1; j < n; j++) out.push([i, j])
  return out.sort((a, b) => a[1] - a[0] - (b[1] - b[0]))
}

/** Обвести улицу вокруг здания, которое встаёт на её клетку. В `board` этого здания ещё нет. */
export function detour(landId: LandId, board: Board, at: Cell, side?: 'left' | 'right'): { street: Street; cells: Cell[] } | Refusal {
  const land = landOf(landId), street = board.streets.find((s) => s.cells.some((c) => same(c, at)))!
  const line = lineOf(street), k = line.findIndex((c, i) => same(c, at) && i >= (street.from ? 1 : 0) && i < line.length - (street.into ? 1 : 0))
  const taken = board.pieces.some((p) => same(p.cell, at)) || board.streets.some((s) => (s.from && same(s.from, at)) || (s.into && same(s.into, at)))
  if (k === 0 || k === line.length - 1) return 'streetEnd'
  if (k < 0 || taken) return 'cellTaken'
  const [x, y] = at, a = line[k - 1]!, b = line[k + 1]!
  // Направление въезда и выезда. Слева от движения (dx, dy) лежит (dy, -dx).
  const left = [(y - a[1]) + (b[1] - y), -(x - a[0]) - (b[0] - x)].map(Math.sign) as [number, number]
  const base = occupied(land, board, street), bridges = bridgesOf(land, board), fits = heldBy(landId, board, line)
  base[idx(land, at)] = TAKEN
  let best: Found | null = null
  for (const way of side ? [side] : (['left', 'right'] as const)) {
    // Луч от здания в другую сторону закрыт, поэтому улица обойдёт здание с нужной.
    const map = base.slice(), sign = way === 'left' ? -1 : 1
    for (let cx = x, cy = y; ; cx += left[0] * sign, cy += left[1] * sign) {
      const c = idx(land, [cx, cy])
      if (c < 0) break
      map[c] = TAKEN
    }
    for (const [i, j] of spans(k, line.length)) {
      if (best && j - i > best.span + 6) break
      const path = route(land, keepOwn(land, map, line, i, j, bridges), idx(land, line[i]!), idx(land, line[j]!))
      if (!path) continue
      const next = [...line.slice(0, i + 1), ...cellsOf(land, path), ...line.slice(j + 1)]
      if (fits(next)) best = better(line, next, j - i, best)
    }
  }
  return best ? { street, cells: [...ownCells(street, best.line)] } : 'streetBroken'
}

/** Клетка под мышью уходит со старого места. Остаться она может, только если иначе вышел бы большой крюк. */
const STAY_FINE = 3

/** Потянуть улицу: клетка `grab` уходит, линия идёт через `to`. */
export function bendStreet(state: RunState, streetId: string, grab: Cell, to: Cell): readonly Cell[] | null {
  const { board } = state, land = landOf(state.land), street = board.streets.find((s) => s.id === streetId)
  if (!street) return null
  if (same(grab, to)) return street.cells
  const line = lineOf(street), n = line.length
  const goal = idx(land, to), from = idx(land, grab)
  if (goal < 0) return null
  const base = occupied(land, board, street), bridges = bridgesOf(land, board)
  if (base[goal] !== FREE) return null
  const inside = (k: number) => k > 0 && k < n - 1
  // Улица от вторых ворот вливается в эту клетку: уйти с неё нельзя, иначе та улица повиснет в воздухе.
  const fits = heldBy(state.land, board, line)
  let best: Found | null = null
  line.forEach((c, k) => {
    if (!inside(k) || !same(c, grab)) return
    const x = to[0], y = to[1]
    for (const [i, j] of spans(k, n)) {
      const a = line[i]!, b = line[j]!
      const least = Math.abs(a[0] - x) + Math.abs(a[1] - y) + Math.abs(b[0] - x) + Math.abs(b[1] - y)
      const kept = i + 1 + (n - j)
      if (best && kept + Math.max(0, least - 1) + Math.abs(least - 1 - (j - i - 1)) > best.cost) continue
      const free = keepOwn(land, base, line, i, j, bridges), clear = free.slice()
      clear[from] = TAKEN
      const A = idx(land, a), B = idx(land, b)
      const onKept = line.some((q, m) => (m <= i || m >= j) && same(q, to))
      for (const map of [clear, free]) {
        const tries: (number[] | null)[] = []
        if (onKept) {
          if (goal === A || goal === B) tries.push(route(land, map, A, B))
        } else {
          for (const order of ORDERS) for (const firstLeg of [true, false]) {
            const one = firstLeg ? route(land, map, A, goal, order) : route(land, map, goal, B, order)
            if (!one) continue
            const rest = map.slice()
            for (const q of one) rest[q] = TAKEN
            const two = firstLeg ? route(land, rest, goal, B, order) : route(land, rest, A, goal, order)
            if (two) tries.push(firstLeg ? [...one, ...two] : [...two, ...one])
          }
        }
        for (const path of tries) if (path) {
          const line2 = [...line.slice(0, i + 1), ...cellsOf(land, path), ...line.slice(j + 1)]
          if (fits(line2)) best = better(line, line2, j - i, best, path.includes(from) ? STAY_FINE : 0)
        }
      }
    }
  })
  return best ? ownCells(street, (best as Found).line) : null
}

/** Самая короткая боковая улица через свободные клетки. */
export function sideStreet(state: RunState, from: Cell, into: Cell): readonly Cell[] | null {
  const land = landOf(state.land), a = idx(land, from), b = idx(land, into)
  if (a < 0 || b < 0 || a === b || !pavedAt(state.board, from) || !pavedAt(state.board, into)) return null
  // Указатель переставляют: его прежняя боковая улица не мешает.
  const old = state.board.pieces.find((p) => same(p.cell, from))?.street
  const board = old ? { ...state.board, streets: state.board.streets.filter((s) => s.id !== old) } : state.board
  const path = route(land, occupied(land, board, null), a, b)
  return path ? cellsOf(land, path.slice(0, -1)) : null
}

// ───────── Перемены в городе ─────────

/** Детали без улицы возвращаются в ящик, боковые улицы без указателя или слияния разбираются. */
function tidy(land: Land, board: Board): { board: Board; back: PlacedPiece[]; gone: Street[] } {
  const back: PlacedPiece[] = [], gone: Street[] = []
  let { streets, pieces } = board
  for (let again = true; again;) {
    again = false
    const paved = new Set(streets.flatMap((s) => s.cells.map(String)))
    const stays = (p: PlacedPiece) => p.fixed || paved.has(String(p.cell)) || (isBridge(p) && land.ground[idx(land, p.cell)] === 'water')
    for (const p of pieces) if (!stays(p)) back.push(p)
    pieces = pieces.filter(stays)
    for (const s of streets) if (s.from && s.into) {
      if (pieces.some((p) => p.street === s.id && same(p.cell, s.from!)) && paved.has(String(s.into))) continue
      gone.push(s)
      streets = streets.filter((x) => x !== s)
      pieces = pieces.map((p) => { if (p.street !== s.id) return p; const { street: _, ...rest } = p; return rest })
      again = true
      break
    }
  }
  return { board: { ...board, streets, pieces }, back, gone }
}

/** Принять новый город: проверить улицы, вернуть лишние детали. */
export function changeBoard(s: Draft, ev: Events, next: Board): Refusal | void {
  const land = landOf(s.land), { board, back, gone } = tidy(land, next)
  const bad = checkStreets(s.land, board)
  if (bad) return bad
  const old = new Map(s.board.streets.map((x) => [x.id, x]))
  s.board = board
  s.pieceBox = [...s.pieceBox, ...back.map((p) => p.def)]
  for (const x of board.streets) {
    const was = old.get(x.id)
    if (!was || was.cells.length !== x.cells.length || was.cells.some((c, i) => !same(c, x.cells[i]!)) || (x.into && !same(x.into, was.into!))) ev.push({ e: 'paved', street: x })
  }
  for (const x of gone) if (old.has(x.id)) ev.push({ e: 'streetGone', street: x.id })
  for (const p of back) ev.push({ e: 'pieceBack', piece: p.def, cell: p.cell })
}

const withStreet = (board: Board, street: Street): Board => ({ ...board, streets: board.streets.map((s) => (s.id === street.id ? street : s)) })

export const pave: Handler<'pave'> = (s, c, ev) => {
  if (s.phase !== 'build') return 'wrongPhase'
  const fixed = roadFixed(s)
  if (fixed) return fixed
  const street = s.board.streets.find((x) => x.id === c.street)
  if (!street) return 'noSuchThing'
  return changeBoard(s, ev, withStreet(s.board, { ...street, cells: c.cells, ...(street.into && c.into ? { into: c.into } : null) }))
}

export const layPiece: Handler<'layPiece'> = (s, c, ev) => {
  if (s.phase !== 'build') return 'wrongPhase'
  const def = pieceDef(c.piece), land = landOf(s.land), at = idx(land, c.at)
  if (at < 0) return 'needsCell'
  // Звезда места не занимает: деталь ложится на неё, и она гаснет до следующего раунда, как под зданием.
  const here = s.board.pieces.find((p) => same(p.cell, c.at) && p.def !== STAR.id)
  // Указателю, который уже лежит здесь, можно проложить другую боковую улицу.
  const again = here !== undefined && here.def === c.piece && c.branch !== undefined
  if (!again && !s.pieceBox.includes(c.piece)) return 'noSuchThing'
  if (here && !again) return 'cellTaken'
  const paved = pavedAt(s.board, c.at)
  if (!paved && !(def.bridge && land.ground[at] === 'water')) return s.board.buildings.some((b) => same(b.cell, c.at)) ? 'cellTaken' : 'signNeedsStreet'
  const last = landDef(s.land).street.at(-1)!
  if (def.sign && same(c.at, last)) return 'signNeedsStreet'
  if (c.branch && !def.sign) return 'noSuchThing'

  if (!again) s.pieceBox = without(s.pieceBox, c.piece)
  let streets = s.board.streets.filter((x) => !again || x.id !== here.street)
  const piece: PlacedPiece = { def: c.piece, cell: c.at }
  if (c.branch) {
    const id = `s${s.nextId++}`
    streets = [...streets, { id, cells: c.branch.cells, from: c.at, into: c.branch.into }]
    Object.assign(piece, { street: id })
  }
  const pieces = [...s.board.pieces.filter((p) => p !== here && !same(p.cell, c.at)), piece]
  ev.push({ e: 'pieceLaid', piece })
  return changeBoard(s, ev, { ...s.board, streets, pieces })
}
export function without<T>(list: readonly T[], x: T): readonly T[] {
  const i = list.indexOf(x)
  return i < 0 ? list : [...list.slice(0, i), ...list.slice(i + 1)]
}

export const liftPiece: Handler<'liftPiece'> = (s, c, ev) => {
  if (s.phase !== 'build') return 'wrongPhase'
  const piece = s.board.pieces.find((p) => same(p.cell, c.at))
  if (!piece || piece.fixed) return 'noSuchThing'
  s.pieceBox = [...s.pieceBox, piece.def]
  ev.push({ e: 'pieceBack', piece: piece.def, cell: piece.cell })
  return changeBoard(s, ev, { ...s.board, pieces: s.board.pieces.filter((p) => p !== piece) })
}
