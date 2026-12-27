// Предложения: что выпадает на картах.
import {
  AMULETS, BUILDINGS, DICE, GUILDS, OFFER_LEVEL_WEIGHTS, OWNED_WEIGHT, PIECES, RARITY_WEIGHTS, RUN, THIRD_CARD_WEIGHTS, TUTORIAL_RUN,
} from '../content/index.ts'
import { dieDef, openOf } from './defs.ts'
import { chance, weighted } from './rng.ts'
import { rulesNow } from './rules.ts'
import { actOf, roundIsWon, type Draft, type Events } from './state.ts'
import type { AmuletId, BuildingDef, DieKindId, GuildId, Level, Offer, Rarity, RngState } from './types.ts'

const RARITIES: readonly Rarity[] = ['common', 'uncommon', 'rare']

/** Сначала редкость по весам круга, потом предмет этой редкости. Пустые редкости не выпадают. */
export function pickByRarity<T extends { rarity: Rarity }>(r: RngState, list: readonly T[], act: 1 | 2 | 3, weight: (x: T) => number = () => 1): T | null {
  const full = RARITIES.filter((k) => list.some((x) => x.rarity === k && weight(x) > 0))
  if (!full.length) return null
  const rarity = weighted(r, full, (k) => RARITY_WEIGHTS[k][act - 1]!)
  return weighted(r, list.filter((x) => x.rarity === rarity), weight)
}

function buildingCard(s: Draft, from: readonly (GuildId | null)[], taken: ReadonlySet<string>): Offer | null {
  const open = openOf(s.unlocked).buildings, act = actOf(s.round), r = s.rng.offers
  const best = new Map<string, number>()
  for (const b of s.board.buildings) best.set(b.def, Math.max(best.get(b.def) ?? 0, b.level))
  const raisable = new Set(s.board.buildings.filter((b) => b.level < 3).map((b) => b.def))
  const list = BUILDINGS.filter((b) =>
    from.includes(b.guild) && open.has(b.id) && !taken.has(b.id) && !(b.rarity !== 'common' && best.get(b.id) === 3))
  const def = pickByRarity<BuildingDef>(r, list, act, (b) => (raisable.has(b.id) ? OWNED_WEIGHT : 1))
  if (!def) return null
  const level = weighted(r, [1, 2, 3] as const, (l) => OFFER_LEVEL_WEIGHTS[act - 1]![l - 1]!) as Level
  return { kind: 'building', def: def.id, level }
}

export function pickDice(s: Draft, r: RngState, n: number): DieKindId[] {
  const open = openOf(s.unlocked).dice, out: DieKindId[] = []
  while (out.length < n) {
    const die = pickByRarity(r, DICE.filter((d) => open.has(d.id) && !out.includes(d.id)), actOf(s.round))
    if (!die) break
    out.push(die.id)
  }
  return out
}
/** Амулеты, которых ещё нет на крючках. */
export function pickAmulets(s: Draft, r: RngState, n: number, except: readonly AmuletId[] = []): AmuletId[] {
  const open = openOf(s.unlocked).amulets, out: AmuletId[] = []
  while (out.length < n) {
    const list = AMULETS.filter((a) => open.has(a.id) && !a.useless?.includes(s.land) && !out.includes(a.id) && !except.includes(a.id) && !s.amulets.some((x) => x.id === a.id))
    const amulet = pickByRarity(r, list, actOf(s.round))
    if (!amulet) break
    out.push(amulet.id)
  }
  return out
}

function lotCard(s: Draft, taken: ReadonlySet<string>): Offer {
  const r = s.rng.offers, open = openOf(s.unlocked)
  const more = Math.max(1, ...GUILDS.filter((g) => s.guilds.includes(g.id)).map((g) => g.pieceWeight ?? 1))
  const lots = Object.entries(THIRD_CARD_WEIGHTS) as [keyof typeof THIRD_CARD_WEIGHTS, number][]
  const lot = weighted(r, lots, ([k, w]) => (k === 'piece' ? w * more : w))[0]
  if (lot === 'die') {
    const [def] = pickDice(s, r, 1)
    if (def) return { kind: 'die', def }
  }
  if (lot === 'piece') {
    const def = pickByRarity(r, PIECES.filter((p) => open.pieces.has(p.id)), actOf(s.round))
    if (def) return { kind: 'piece', def: def.id }
  }
  if (lot === 'building') {
    const card = buildingCard(s, [null, ...s.guilds], taken)
    if (card) return card
  }
  return { kind: 'stones', amount: RUN.bagOfStones }
}

function tutorialCard(id: string): Offer {
  if (id === 'stones') return { kind: 'stones', amount: RUN.bagOfStones }
  if (DICE.some((d) => d.id === id)) return { kind: 'die', def: dieDef(id).id }
  return { kind: 'building', def: id, level: 1 }
}

/** Новое предложение. В начале забега это здания одной гильдии, дальше три разные карты. */
export function makeOffers(s: Draft): readonly Offer[] {
  const rules = rulesNow(s), cards: Offer[] = [], taken = new Set<string>()
  const add = (o: Offer | null) => { if (o) { cards.push(o); if (o.kind === 'building') taken.add(o.def) } }

  if (s.tutorial && s.round === 1 && s.offerRefreshes === 0) {
    const known = TUTORIAL_RUN.offers[roundIsWon(s) ? rules.picks - 1 - s.picksLeft : s.launch - 2]
    if (known) return known.map(tutorialCard)
  }
  if (s.stats.launches === 0) {
    const guild = s.guilds[s.picksLeft > 0 ? 0 : 1]!
    for (let i = 0; i < rules.offerCards; i++) add(buildingCard(s, [guild], taken))
    return cards
  }
  const [first, second] = chance(s.rng.offers, 0.5) ? s.guilds : [s.guilds[1], s.guilds[0]]
  add(buildingCard(s, [first], taken) ?? buildingCard(s, [second], taken))
  add(buildingCard(s, [null, ...s.guilds], taken))
  while (cards.length < rules.offerCards) add(lotCard(s, taken))
  return cards
}

/** Показать следующее предложение или закончить с ними. */
export function nextOffers(s: Draft, ev: Events, more: number) {
  if (more <= 0) {
    s.offers = null
    s.picksLeft = 0
    return
  }
  s.picksLeft = more - 1
  s.offers = makeOffers(s)
  ev.push({ e: 'offered', offers: s.offers, picksLeft: s.picksLeft })
}

