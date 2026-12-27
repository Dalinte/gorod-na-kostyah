import { LANDS, REFUSALS } from '../content/index.ts'
import { core } from '../core/index.ts'
import type { Cell, LandDef, PlacedPiece, RunState } from '../core/types.ts'
import type { Bend } from './bends.ts'
import { EAST, flip, key, NORTH, quarter, same, SOUTH, step, tilesOf, WEST, type Dir } from './path.ts'
import { compare, worthOf } from './worth.ts'

// Мост: где он имеет смысл, как стоит и какую дорогу через него провести. Без картинки: этим же пользуется подсказка.

export const BRIDGE = 'bridge'
const isBridge = (p: PlacedPiece) => p.def === BRIDGE
const AXES: readonly (readonly [Dir, Dir])[] = [[WEST, EAST], [NORTH, SOUTH]]
const landOf = (run: Pick<RunState, 'land'>): LandDef => LANDS.find((l) => l.id === run.land)!

/** Как мост стоит над водой: поперёк реки, от травы к траве. null: берегов друг против друга здесь нет. */
export function banks(land: LandDef, cell: Cell): Dir | null {
  const dry = (d: Dir) => { const [x, y] = step(cell, d); return land.map[y]?.[x] === '.' }
  return AXES.find(([a, b]) => dry(a) && dry(b))?.[0] ?? null
}

/** Почему мост сюда не поставить. null: можно. Ядро пускает его и в угол реки, но дорога там не пройдёт прямо, и толку от него нет. */
export function bridgeNo(run: RunState, cell: Cell): string | null {
  const land = landOf(run), { board } = run, ground = land.map[cell[1]]?.[cell[0]], here = board.pieces.find((p) => same(p.cell, cell)), houses = new Set(board.buildings.map((b) => key(b.cell)))
  if (here) return isBridge(here) ? 'Здесь уже стоит мост.' : REFUSALS.cellTaken
  if (houses.has(key(cell))) return REFUSALS.cellTaken
  const { tiles } = tilesOf(board), tile = tiles.get(key(cell)), open = (d: Dir) => { const c = step(cell, d); return land.map[c[1]]?.[c[0]] === '.' && !houses.has(key(c)) }
  if (ground === '~') return AXES.some(([a, b]) => open(a) && open(b)) ? null : 'Мосту нужна трава с двух сторон.'
  if (!tile) return 'Поставь мост на воду или на дорогу.'
  // Пересечь можно прямую клетку: поперёк неё с обеих сторон свободная трава.
  const [a, b, more] = tile.arms, ends = board.streets.some((s) => !s.from && (same(s.cells[0]!, cell) || (!s.into && same(s.cells.at(-1)!, cell))))
  if (more || ends || !a || !b || !same(a, flip(b)) || ![quarter(a), flip(quarter(a))].every((d) => open(d) && !tiles.has(key(step(cell, d))))) return 'Здесь дорогу не пересечь.'
  return null
}

/** Клетки, где мост имеет смысл. */
export function bridgeCells(run: RunState): Cell[] {
  const { map } = landOf(run)
  return map.flatMap((row, y) => [...row].map((_, x): Cell => [x, y])).filter((c) => bridgeNo(run, c) === null)
}
export const onWater = (run: RunState, [x, y]: Cell) => landOf(run).map[y]?.[x] === '~'

const known = new WeakMap<RunState, Map<string, Bend | null>>()
/** Ближних клеток дороги, за которые пробуем потянуть. */
const GRABS = 5
/** Лучший изгиб через мост на этой клетке, даже если мост ещё в ящике. null: дороге через него не пройти. */
export function through(run: RunState, cell: Cell): Bend | null {
  const memo = known.get(run) ?? new Map<string, Bend | null>(), old = memo.get(key(cell))
  if (old !== undefined) return old
  known.set(run, memo)
  const laid = run.board.pieces.some((p) => isBridge(p) && same(p.cell, cell)) ? run : (() => { const r = core.apply(run, { type: 'layPiece', piece: BRIDGE, at: cell }); return r.ok ? r.state : null })(), far = (c: Cell) => Math.abs(c[0] - cell[0]) + Math.abs(c[1] - cell[1])
  let best: Bend | null = null
  if (laid) for (const s of laid.board.streets) for (const grab of s.cells.slice(s.from ? 0 : 1, s.into ? undefined : -1).sort((a, b) => far(a) - far(b)).slice(0, GRABS)) {
    const cells = core.bendStreet(laid, s.id, grab, cell), p = cells && core.previewBuild(laid, { type: 'pave', street: s.id, cells }), gain = p && worthOf(p)
    if (gain && p.stalled === 0 && (!best || compare(gain, best.gain) > 0)) best = { street: s.id, grab, to: cell, gain }
  }
  memo.set(key(cell), best)
  return best
}

/** Лучшая клетка воды для моста из ящика. */
export function bridgeSpot(run: RunState): Cell | null {
  const all = bridgeCells(run).filter((c) => onWater(run, c)).flatMap((c) => through(run, c) ?? [])
  return all.reduce<Bend | null>((top, b) => (!top || compare(b.gain, top.gain) > 0 ? b : top), null)?.to ?? null
}
/** Мост игрока стоит, а дорога через него не идёт. */
export const idleBridge = (run: RunState): Cell | null => run.board.pieces.find((p) => isBridge(p) && !p.fixed && !run.board.streets.some((s) => s.cells.some((c) => same(c, p.cell))))?.cell ?? null

/** Подсказка о мосте на экране и спрашивает каждый кадр: сцена кладёт пунктир, пока её зовут. */
export const calls: { show: ((bend: Bend) => void) | null } = { show: null }
export function pullOver(run: RunState): Bend | null {
  const at = idleBridge(run), bend = at && through(run, at)
  if (bend) calls.show?.(bend)
  return bend
}
