import type { DemoDef } from '../content/demos.ts'
import { COMBOS } from '../content/index.ts'
import type { Cell, LaunchEvent, Paint, Pips, Source } from '../core/types.ts'
import type { Played, Round } from './demoplan.ts'
import { placeOf } from './demoview.ts'
import type { MarkId } from './glyphart.ts'
import { spell } from './glyphrow.ts'

// Журнал ядра в движение: где кубик в каждый миг, что над ним выскочило, сколько уже в казне.
// Время идёт тактами: за такт кубик проезжает клетку. Рисования здесь нет.

/** Прибавка, которая выскочила над кубиком: число и значок. */
export interface Pop { t: number; x: number; y: number; text: string; mark: MarkId; bad?: true; rider?: number; /** Какая по счёту на этой клетке: каждая следующая встаёт выше. */ nth: number }
export interface Look { t: number; kind: string; pips: Pips; paints: readonly Paint[]; wild: boolean; turn?: true }
export interface Rider {
  id: number
  copy: boolean
  /** Место в очереди, если это кубик из лотка. */
  seat: number | null
  born: number
  /** Когда и в какой точке поля. `leap`: туда он перелетел, а не доехал. */
  track: { t: number; x: number; y: number; leap?: true }[]
  looks: Look[]
  /** Прибавка навсегда на нынешней грани. */
  marks: { t: number; engraved: number }[]
  end: { t: number; how: 'arrived' | 'stalled' | 'broken' | 'left' } | null
}
export interface Film {
  /** Тактов до конца: последняя прибавка уже видна. */
  length: number
  riders: Rider[]
  pops: Pop[]
  /** Дом сработал: он вздрагивает. */
  acts: { t: number; house: number }[]
  /** Звезда или деталь под кубиком дала ему очки: она вспыхивает. */
  hits: { t: number; x: number; y: number }[]
  /** Что дом накопил или досчитал: «15» или «5/8». */
  stores: { t: number; house: number; text: string }[]
  /** Что показывает табличка казны. */
  tally: { t: number; sum: number; mult: number; coins: number; total?: number }[]
  /** Столица: грани, которые увидела малая казна, грани, доехавшие до большой, множитель каждой и миг, когда обе сосчитали. */
  two?: { small: Face[]; big: Face[]; mults: readonly [small: number, big: number]; t: number }
}
/** Грань на дощечке казны. `won`: она вошла в комбинацию. */
export interface Face { t: number; pips: Pips; won: boolean }

const turnedTo = (from: Pips, to: Pips): MarkId => (from + to === 7 && Math.abs(from - to) > 1 ? 'flip' : to > from ? 'faceUp' : 'faceDown')
const signed = (n: number) => `${n < 0 ? '−' : '+'}${spell(Math.abs(n))}`

export function filmOf(played: Played, round: Round, shows: DemoDef['shows']): Film {
  const { gate, treasury } = placeOf(played.run.land), start = { x: gate[0] - 0.02, y: gate[1] }, finish = { x: treasury[0] + 0.02, y: treasury[1] }
  const riders = new Map<number, Rider>(), pops: Pop[] = [], acts: Film['acts'] = [], hits: Film['hits'] = [], stores: Film['stores'] = []
  /** Что и когда легло в казну. */
  const gifts: { t: number; sum: number; coins: number }[] = []
  const houses = new Map(played.run.board.buildings.map((b, i) => [b.id, i]))
  /** Последний, на ком сработал дом: монеты и множитель журнал пишет без имени. */
  let who: Rider | null = null, last = 0, bank = 0, mult = 0
  const busy = new Map<string, number>()
  /** Что показал каждый кубик малой казне и с чем доехал до большой. */
  const shown = new Map<number, Face>(), home = new Map<number, Face>()
  let mults: readonly [number, number] | null = null
  const at = (r: Rider | null) => { const p = r?.track.at(-1); return p ? { x: p.x, y: p.y } : { x: finish.x - 0.3, y: finish.y } }
  /** Прибавки одного кубика на одной клетке выскакивают друг за другом. */
  function pop(t: number, r: Rider | null, text: string, mark: MarkId, bad?: boolean) {
    const key = `${t}:${r?.id ?? 'казна'}`, n = busy.get(key) ?? 0
    busy.set(key, n + 1)
    pops.push({ t: t + n * 0.34, ...at(r), text, mark, nth: n, ...(bad ? { bad: true } : {}), ...(r ? { rider: r.id } : {}) })
    last = Math.max(last, t + n * 0.34)
  }
  const give = (t: number, sum: number, coins = 0) => gifts.push({ t, sum, coins })
  const look = (t: number, r: Rider, more: Partial<Look>) => r.looks.push({ ...r.looks.at(-1)!, turn: undefined, ...more, t })
  const byHouse = (s: Source) => (s.by === 'building' ? houses.get(s.id) : undefined)

  for (const e of round.events as readonly LaunchEvent[]) {
    const r = 'runner' in e ? riders.get(e.runner) ?? null : null
    if (e.e !== 'combo' && e.e !== 'total' && e.e !== 'scoreStep' && e.e !== 'paintSet') last = Math.max(last, e.t)
    switch (e.e) {
      case 'depart': {
        const engraved = round.tray[e.runner]!.engraved
        riders.set(e.runner, { id: e.runner, copy: false, seat: e.runner, born: e.t - 1, track: [{ t: e.t - 1, ...start }], looks: [{ t: e.t - 1, kind: e.kind, pips: e.pips, paints: [], wild: false }], marks: [{ t: e.t - 1, engraved }], end: null })
        who = riders.get(e.runner)!
        break
      }
      case 'move': r!.track.push({ t: e.t, x: e.to[0], y: e.to[1] }); who = r; break
      case 'jump': r!.track.push({ t: e.t + 0.7, x: e.to[0], y: e.to[1], leap: true }); pop(e.t, r, '', 'back'); break
      case 'act': { const i = houses.get(e.building); if (i !== undefined) acts.push({ t: e.t, house: i }); who = r; if (e.again === 'encore' || e.again === 'repeat') pop(e.t, r, '', 'repeat'); break }
      case 'points': { const n = e.to - e.from; if (e.source.by === 'piece') hits.push({ t: e.t, x: e.source.cell[0], y: e.source.cell[1] }); pop(e.t, r, signed(n), 'points', n < 0); break }
      case 'face': look(e.t, r!, { pips: e.to, turn: true }); pop(e.t, r, '', turnedTo(e.from, e.to)); break
      case 'range': pop(e.t, r, signed(e.to - e.from), 'cells', e.to < e.from); break
      case 'twin': {
        const of = riders.get(e.of)!, was = of.looks.at(-1)!
        riders.set(e.runner, { id: e.runner, copy: true, seat: null, born: e.t, track: [{ t: e.t, ...at(of) }], looks: [{ t: e.t, kind: e.kind, pips: e.pips, paints: was.paints, wild: was.wild }], marks: [], end: null })
        pop(e.t, of, '', 'copy')
        break
      }
      case 'wild': look(e.t, r!, { wild: true }); pop(e.t, r, '', 'wild'); break
      case 'paint': look(e.t, r!, { paints: e.paints }); break
      case 'kind': look(e.t, r!, { kind: e.to, turn: true }); break
      case 'engrave': r!.marks.push({ t: e.t, engraved: e.engraved }); pop(e.t, r, signed(e.engraved - (r!.marks.at(-2)?.engraved ?? 0)), 'forever'); break
      case 'charge': { const i = byHouse(e.owner); if (i !== undefined) stores.push({ t: e.t, house: i, text: e.to ? String(e.to) : '' }); break }
      case 'counter': { const i = houses.get(e.building); if (i !== undefined) stores.push({ t: e.t, house: i, text: `${e.to || e.of}/${e.of}` }); break }
      case 'burn': pop(e.t, r, '', 'fire'); break
      case 'break': r!.end = { t: e.t, how: 'broken' }; pop(e.t, r, '', 'glass', true); break
      case 'leave': r!.end = { t: e.t, how: 'left' }; pop(e.t, r, '', 'grave'); break
      case 'stall': r!.end = { t: e.t - 0.6, how: 'stalled' }; pop(e.t - 0.4, r, '', 'stall', true); break
      case 'arrive': {
        const t = e.t + 1
        r!.track.push({ t, ...finish }); r!.end = { t, how: 'arrived' }; last = Math.max(last, t); home.set(e.runner, { t, pips: e.pips, won: false })
        if (shows !== 'coins') { pops.push({ t, x: finish.x - 0.45, y: finish.y, text: signed(e.pays), mark: 'points', nth: 1 }); give(t, e.pays) }
        break
      }
      case 'shown': shown.set(e.runner, { t: e.t + 0.4, pips: e.pips, won: false }); break
      case 'combo': {
        if (!shown.size) break
        const row = 'run' in COMBOS.find((c) => c.id === e.combo)!.shape
        for (const id of e.small?.runners ?? []) shown.get(id)!.won = true
        if (row) for (const id of e.runners) home.get(id)!.won = true
        mults = [e.small?.mult ?? 0, row ? e.small?.other ?? e.mult : 0]
        break
      }
      case 'treasury':
        if (e.mult !== mult) pop(e.t, who, signed(e.mult - mult), 'mult')
        if (e.sum !== bank) { pop(e.t, who, signed(e.sum - bank), 'points'); give(e.t + 0.5, e.sum - bank) }
        bank = e.sum; mult = e.mult
        break
      case 'coins': pop(e.t, who, signed(e.add), 'coin', e.add < 0); give(e.t + 0.5, 0, e.add); break
    }
  }
  const tally: Film['tally'] = [{ t: 0, sum: 0, mult: 0, coins: 0 }], { result } = round, count = last + 0.4
  // Две казны считают по очереди, а потом множители сходятся: на это нужно время.
  const end = last + (mults ? 7 : 1.4)
  for (const g of gifts.sort((a, b) => a.t - b.t)) { const p = tally.at(-1)!; tally.push({ t: g.t, sum: p.sum + g.sum, coins: p.coins + g.coins, mult: 0 }) }
  tally.push({ t: end - 0.5, sum: result.sum, mult: result.mult, coins: tally.at(-1)!.coins, ...(shows === 'total' ? { total: result.total } : {}) })
  return { length: end + 0.6, riders: [...riders.values()], pops, acts, hits, stores, tally, ...(mults ? { two: { small: [...shown.values()], big: [...home.values()], mults, t: count } } : null) }
}

// ───────── Мостовая ─────────

const DIRS = { n: [0, -1], e: [1, 0], s: [0, 1], w: [-1, 0] } as const
type Side = keyof typeof DIRS
const sideOf = (a: Cell, b: Cell) => (Object.keys(DIRS) as Side[]).find((k) => DIRS[k][0] === b[0] - a[0] && DIRS[k][1] === b[1] - a[1])!

/** Какой кусок мостовой лежит на каждой клетке: имя собрано из сторон, куда выходит дорога. */
export function slabsOf(board: Played['run']['board']): { name: string; x: number; y: number }[] {
  const arms = new Map<string, Set<Side>>()
  const put = (c: Cell, ...sides: Side[]) => { const k = c.join(), set = arms.get(k) ?? new Set<Side>(); for (const s of sides) set.add(s); arms.set(k, set) }
  for (const s of board.streets) {
    const line = [...(s.from ? [s.from] : []), ...s.cells, ...(s.into ? [s.into] : [])]
    line.forEach((c, i) => put(c, ...(i ? [sideOf(c, line[i - 1]!)] : s.from ? [] : (['w'] as const)), ...(i < line.length - 1 ? [sideOf(c, line[i + 1]!)] : s.into ? [] : (['e'] as const))))
  }
  const bridges = new Set(board.pieces.filter((p) => p.def === 'bridge').map((p) => p.cell.join()))
  return [...arms].map(([k, set]) => {
    const [x, y] = k.split(',').map(Number) as [number, number], name = (['n', 'e', 's', 'w'] as const).filter((d) => set.has(d)).join('')
    return { name: bridges.has(k) ? (set.has('e') ? 'over-ew' : 'over-ns') : name, x, y }
  })
}
/** Клетки дороги, которых касается этот дом. */
export const touchesOf = (board: Played['run']['board'], cell: Cell): Cell[] =>
  [...new Map(board.streets.flatMap((s) => s.cells).filter((c) => Math.abs(c[0] - cell[0]) + Math.abs(c[1] - cell[1]) === 1).map((c) => [c.join(), c])).values()]
