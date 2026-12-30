// Комбинации: какие собрались и из каких кубиков.
import { COMBOS } from '../content/index.ts'
import type { ComboDef, ComboId, Pips } from './types.ts'

export interface Hand {
  /** Номер едущего кубика. */
  id: number
  pips: Pips
  kind: string
  wild: boolean
  /** Сросшийся кубик весит как два. */
  weight: number
}
export interface Made { def: ComboDef; runners: readonly number[] }

/** Места, которые надо заполнить: грань и сколько таких нужно. Джокер подходит на любое. */
type Need = readonly (readonly [face: number, count: number])[]

/** Сколько кубиков нужно на эту комбинацию. Сросшийся идёт за два. */
export function sizeOf({ shape: s }: ComboDef): number {
  return 'same' in s ? s.same : 'run' in s ? s.run : 'house' in s ? 5 : 'pairs' in s ? 4 : 'all' in s ? s.min : 'kinds' in s ? s.kinds : 0
}

const inside = new Map<ComboId, readonly ComboId[]>()
/** Какие комбинации уже есть внутри этой: в Каре лежит Сет, в Большом стрите Малый. */
export function insideOf(def: ComboDef): readonly ComboId[] {
  let list = inside.get(def.id)
  if (!list) {
    const hand = 'kinds' in def.shape ? [] : def.sample.map((pips, id): Hand => ({ id, pips, kind: 'bone', wild: false, weight: 1 }))
    inside.set(def.id, (list = combosOf(hand, new Set(COMBOS.map((c) => c.id)), false).map((m) => m.def.id).filter((id) => id !== def.id)))
  }
  return list
}

/** Все собранные комбинации от слабой к сильной. «Нет комбинации» есть всегда. `rowWilds`: сколько граней стрита могут заменить джокеры. */
export function combosOf(hand: readonly Hand[], open: ReadonlySet<ComboId>, oneIsSix: boolean, rowGap = false, rowWilds = Infinity): Made[] {
  const out: Made[] = []
  const wilds = hand.filter((h) => h.wild)
  const W = wilds.reduce((s, h) => s + h.weight, 0)
  // При Шутовском колпаке единица и шестёрка лежат вместе.
  const face = (p: number) => (oneIsSix && p === 1 ? 6 : p)
  const count = [0, 0, 0, 0, 0, 0, 0]
  for (const h of hand) if (!h.wild) count[face(h.pips)]! += h.weight

  const fits = (need: Need, most: number) => {
    let miss = 0
    for (const [f, n] of need) miss += Math.max(0, n - count[f]!)
    return miss <= most
  }
  const take = (need: Need) => {
    const ids: number[] = []
    let miss = 0
    for (const [f, n] of need) {
      let left = n
      for (const h of hand) if (left > 0 && !h.wild && face(h.pips) === f) { ids.push(h.id); left -= h.weight }
      miss += Math.max(0, left)
    }
    for (const h of wilds) if (miss > 0) { ids.push(h.id); miss -= h.weight }
    return ids
  }
  const best = (needs: Need[], most = W): Need | null => {
    let found: Need | null = null, missing = Infinity
    for (const need of needs) if (fits(need, most)) {
      const miss = need.reduce((s, [f, n]) => s + Math.max(0, n - count[f]!), 0)
      if (miss < missing) { found = need; missing = miss }
    }
    return found
  }
  const faces = oneIsSix ? [6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 1]

  for (const def of COMBOS) {
    if (!open.has(def.id)) continue
    const s = def.shape
    if ('any' in s) out.push({ def, runners: [] })
    else if ('kinds' in s) {
      const kinds = new Map<string, number>()
      for (const h of hand) if (!kinds.has(h.kind)) kinds.set(h.kind, h.id)
      if (kinds.size >= s.kinds) out.push({ def, runners: [...kinds.values()] })
    } else if ('all' in s) {
      const weight = hand.reduce((sum, h) => sum + h.weight, 0)
      if (weight >= s.min && hand.every((h) => h.wild || face(h.pips) === face(s.all))) out.push({ def, runners: hand.map((h) => h.id) })
    } else {
      let needs: Need[]
      if ('same' in s) needs = faces.map((f) => [[f, s.same]])
      else if ('run' in s) {
        needs = []
        // Со Щербатым гребнем ряд может пропустить одну грань внутри.
        const rows: number[][] = []
        for (let a = 1; a + s.run <= 7; a++) rows.push(Array.from({ length: s.run }, (_, k) => a + k))
        if (rowGap) for (let a = 1; a + s.run <= 6; a++) for (let skip = 1; skip < s.run; skip++) rows.push(Array.from({ length: s.run }, (_, k) => a + k + (k >= skip ? 1 : 0)))
        for (const row of rows) {
          const need: [number, number][] = []
          for (const p of row) {
            const f = face(p), was = need.find((x) => x[0] === f)
            if (was) was[1]++
            else need.push([f, 1])
          }
          needs.push(need)
        }
      } else if ('pairs' in s) needs = faces.flatMap((a, i) => faces.slice(i + 1).map((b): Need => [[a, 2], [b, 2]]))
      else needs = faces.flatMap((a) => faces.filter((b) => b !== a).map((b): Need => [[a, 3], [b, 2]]))
      const need = best(needs, 'run' in s ? Math.min(W, rowWilds) : W)
      if (need) out.push({ def, runners: take(need) })
    }
  }
  return out
}
