// Предложения: что выпадает на картах.
import {
  AMULETS, BUILDINGS, DICE, FIRST_DIE, FRESH, GUILDS, LANDS, OFFER_LEVEL_WEIGHTS, OWNED_WEIGHT, PIECES, RARITY_WEIGHTS, THIRD_CARD_WEIGHTS,
} from '../content/index.ts'
import { dieDef, openOf } from './defs.ts'
import { lessonTurn } from './lesson.ts'
import { fitOf, propped } from './props.ts'
import { chance, weighted } from './rng.ts'
import { rulesNow } from './rules.ts'
import { actOf, type Draft, type Events } from './state.ts'
import type { AmuletId, BuildingDef, DieKindDef, DieKindId, GuildId, Level, Offer, Rarity, RngState } from './types.ts'

const RARITIES: readonly Rarity[] = ['common', 'uncommon', 'rare']

/** Сначала редкость по весам круга, потом предмет этой редкости. Пустые редкости не выпадают, а та, где лежат одни чужие вещи, выпадает реже. */
export function pickByRarity<T extends { rarity: Rarity }>(r: RngState, list: readonly T[], act: 1 | 2 | 3, weight: (x: T) => number = () => 1): T | null {
  const best = (k: Rarity) => Math.min(1, Math.max(0, ...list.filter((x) => x.rarity === k).map(weight))), full = RARITIES.filter((k) => best(k) > 0)
  if (!full.length) return null
  const rarity = weighted(r, full, (k) => RARITY_WEIGHTS[k][act - 1]! * best(k))
  return weighted(r, list.filter((x) => x.rarity === rarity), weight)
}

// ───────── За монету приходит другое ─────────

/** Что игрок уже сменил за монеты, от первого к последнему, и сколько последних вещей лежит сейчас. */
export interface Swapped { ids: readonly string[]; shown: number }
/**
 * За монету приходит другое, иначе платить не за что: в первый ход у гильдии всего три подходящих здания, и смена возвращала бы те же.
 * Сначала то, чего игрок здесь ещё не менял, потом сменённое давно, но не только что. Списки идут от лучшего к запасным.
 * Новичку знакомого может не хватить. Картам тогда годится и вторая незнакомая (`spare`), а в лавке вернётся прежнее: новинка на полке одна.
 */
export function others<T extends { id: string }>(gone: Swapped | undefined, lists: readonly (readonly T[])[], spare: readonly T[] = []): readonly T[] {
  if (!gone) return lists[0]!
  const left = (list: readonly T[], not: readonly string[]) => list.filter((x) => !not.includes(x.id))
  const found = [...lists.map((l) => left(l, gone.ids)), ...lists.map((l) => left(l, gone.ids.slice(-gone.shown))), left(spare, gone.ids)]
  return found.find((l) => l.length) ?? lists[0]!
}

// ───────── Знакомство по одному ─────────

/** Всё, что показали игроку, он уже знает. */
export function meet(s: Draft, ids: readonly string[]) {
  if (!s.known) return
  const more = ids.filter((id) => !s.known!.includes(id))
  if (more.length) s.known = [...s.known, ...new Set(more)]
}
/** Ход считается от запуска до запуска: карты за лишние ходы, лавка и начало следующего раунда это один промежуток, кубики в нём ни разу не катились. */
const turnOf = (s: Draft) => `${s.round}.${s.stats.launches}`
/** Новое пришло, и ход на него потрачен. */
export function tells(s: Draft) { if (s.known) s.news = [...new Set([...(s.news ?? []), turnOf(s)])] }
/** Незнакомое пришло в этом ходу, и ход на него потрачен: карты, звёзды, испытание. */
export function greets(s: Draft, ids: readonly string[]) {
  if (!s.known || ids.every((id) => s.known!.includes(id))) return
  tells(s)
  meet(s, ids)
}
/** Новому сейчас не место: в этом ходу одно уже пришло или раунд своё показал. */
export const crammed = (s: Draft) => (s.news ?? []).some((x) => x.endsWith(`.${s.stats.launches}`)) || (s.news ?? []).filter((x) => x.startsWith(`${s.round}.`)).length >= FRESH.round
/** Первый свой город: испытания, которым он кончается, игрок ещё не видел. */
export const newcomer = (s: Pick<Draft, 'land'> & { known?: readonly string[] }): boolean => !!s.known && s.land === LANDS[0]!.id && !s.known.includes(LANDS[0]!.first!)
/** Пометка «Новое» для вещи, которой игрок до этого мига не видел. */
export function newTo(s: Draft): (id: string) => { fresh?: true } {
  const known = s.known && new Set(s.known)
  return (id) => (known && !known.has(id) ? { fresh: true } : {})
}

/**
 * Незнакомая вещь среди показанных разом бывает одна, а если новому сейчас не место (`spent`), то ни одной. Пока её нет, выбор свободный.
 * Потом `only` оставляет знакомое, а если знакомого нет, возвращает список как есть: заменить нечем.
 */
class Greeter {
  private readonly known: ReadonlySet<string> | null
  /** Незнакомая вещь лежит среди этих самых карт. */
  strange = false
  private readonly spent: boolean
  constructor(s: Draft, spent = false) { this.known = s.known ? new Set(s.known) : null; this.spent = spent }
  knows(id: string) { return !this.known || this.known.has(id) }
  /** Новинок больше не нужно. */
  get full() { return this.strange || this.spent }
  only<T extends { id: string }>(list: readonly T[]): readonly T[] {
    if (!this.full) return list
    const old = list.filter((x) => this.knows(x.id))
    return old.length ? old : list
  }
  /** Вещь выбрана: если она новая, остальным быть знакомыми. */
  show(id: string) { if (!this.knows(id)) this.strange = true }
}

// ───────── Карты ─────────


interface Cards { taken: Set<string>; greet: Greeter }

/** `opener`: только дома, которые приносят очки сразу и сами. */
function buildingCard(s: Draft, from: readonly (GuildId | null)[], { taken, greet }: Cards, opener = false): Offer | null {
  const open = openOf(s.unlocked).buildings, act = actOf(s.round), r = s.rng.offers, useful = propped(s)
  const best = new Map<string, number>()
  for (const b of s.board.buildings) best.set(b.def, Math.max(best.get(b.def) ?? 0, b.level))
  const raisable = new Set(s.board.buildings.filter((b) => b.level < 3).map((b) => b.def))
  const list = (guilds: readonly (GuildId | null)[]) => BUILDINGS.filter((b) =>
    guilds.includes(b.guild) && open.has(b.id) && (!opener || b.opener) && !taken.has(b.id) && useful(b.id) && !(b.rarity !== 'common' && best.get(b.id) === 3))
  let own = greet.only(list(from))
  // Знакомое у гильдии кончилось: вместо лишней новинки приходит знакомое здание откуда угодно.
  // Совсем новая гильдия всё же представится, но не двумя картами сразу.
  const met = BUILDINGS.some((b) => from.includes(b.guild) && greet.knows(b.id))
  if (greet.full && (greet.strange || met) && !own.some((b) => greet.knows(b.id))) own = greet.only(list([null, ...s.guilds]))
  if (s.swapped) { const wide = list([null, ...s.guilds]); own = others({ ids: s.swapped, shown: rulesNow(s).offerCards }, [own, greet.only(wide)], wide) }
  const def = pickByRarity<BuildingDef>(r, own, act, (b) => (raisable.has(b.id) ? OWNED_WEIGHT : 1))
  if (!def) return null
  const level = weighted(r, [1, 2, 3] as const, (l) => OFFER_LEVEL_WEIGHTS[act - 1]![l - 1]!) as Level
  return { kind: 'building', def: def.id, level }
}

/** Кубики, которые ещё есть смысл предлагать. Уникальный второй раз не приходит: ни когда лежит в лотке, ни когда ждёт среди наград. */
function openDice(s: Draft) {
  const open = openOf(s.unlocked).dice, waiting = s.rewards.flatMap((x) => (x.kind === 'die' ? x.options : []))
  return DICE.filter((d) => open.has(d.id) && !(d.unique && (waiting.includes(d.id) || s.dice.some((x) => x.kind === d.id))))
}

function diceFrom(s: Draft, r: RngState, n: number, greet: Greeter, list: readonly DieKindDef[] = openDice(s)): DieKindId[] {
  const out: DieKindId[] = [], fit = fitOf(s)
  while (out.length < n) {
    const die = pickByRarity(r, greet.only(list.filter((d) => !out.includes(d.id))), actOf(s.round), (d) => fit(d.id))
    if (!die) break
    greet.show(die.id)
    out.push(die.id)
  }
  return out
}
/** Амулеты, которых ещё нет на крючках и которым в этом городе есть за что платить. */
function amuletsFrom(s: Draft, r: RngState, n: number, except: readonly AmuletId[], greet: Greeter, gone?: Swapped, familiar = false): AmuletId[] {
  const open = openOf(s.unlocked).amulets, fit = fitOf(s), out: AmuletId[] = []
  while (out.length < n) {
    const free = AMULETS.filter((a) => open.has(a.id) && fit(a.id) > 0 && !a.useless?.includes(s.land) && !out.includes(a.id) && !except.includes(a.id) && !s.amulets.some((x) => x.id === a.id))
    // Снятый приходит снова, только если больше предложить нечего.
    const kept = free.filter((a) => !s.dropped?.includes(a.id)), list = kept.length ? kept : free
    const amulet = pickByRarity(r, others(gone, [greet.only(list)]), actOf(s.round), (a) => fit(a.id))
    if (!amulet || (familiar && !greet.knows(amulet.id))) break
    greet.show(amulet.id)
    out.push(amulet.id)
  }
  return out
}
/** Кубики и амулеты на выбор, для наград. */
export const pickDice = (s: Draft, r: RngState, n: number) => diceFrom(s, r, n, new Greeter(s))
export const pickAmulets = (s: Draft, r: RngState, n: number, except: readonly AmuletId[] = []) => amuletsFrom(s, r, n, except, new Greeter(s))

/** Полка лавки: амулеты и, если просят, один кубик. `gone`: что игрок с неё уже сменил. `spent`: новому в этой лавке не место, и на полке всё знакомое, даже если амулет останется один. */
export function pickWares(s: Draft, r: RngState, n: number, except: readonly AmuletId[], withDie: boolean, gone?: Swapped, spent = false): { amulets: AmuletId[]; dice: DieKindId[] } {
  const greet = new Greeter(s, spent), kinds = others(gone, [openDice(s)])
  if (!withDie) return { amulets: amuletsFrom(s, r, n, except, greet, gone, spent), dice: [] }
  // Кубик на полке один, и заменить его нечем. Если он точно будет новым, амулеты приходят знакомые.
  if (s.known && !kinds.some((d) => greet.knows(d.id))) {
    const dice = diceFrom(s, r, 1, greet, kinds)
    return { dice, amulets: amuletsFrom(s, r, n, except, greet, gone) }
  }
  const amulets = amuletsFrom(s, r, n, except, greet, gone, spent)
  return { amulets, dice: diceFrom(s, r, 1, greet, kinds) }
}

/** Третья карта. Если выпавшего жребия нет среди открытого или он был бы второй новинкой, приходит здание. */
function lotCard(s: Draft, cards: Cards): Offer {
  const r = s.rng.offers, open = openOf(s.unlocked), { greet } = cards
  const more = Math.max(1, ...GUILDS.filter((g) => s.guilds.includes(g.id)).map((g) => g.pieceWeight ?? 1))
  const lots = Object.entries(THIRD_CARD_WEIGHTS) as [keyof typeof THIRD_CARD_WEIGHTS, number][]
  const lot = weighted(r, lots, ([k, w]) => (k === 'piece' ? w * more : w))[0]
  const fits = (list: readonly { id: string }[]) => !greet.full || list.some((x) => greet.knows(x.id)), left = (x: { id: string }) => !s.swapped?.includes(x.id)
  const dice = openDice(s).filter(left)
  if (lot === 'die' && fits(dice)) {
    const [def] = diceFrom(s, r, 1, greet, dice)
    if (def) return { kind: 'die', def }
  }
  if (lot === 'piece') {
    const fit = fitOf(s), list = PIECES.filter((p) => open.pieces.has(p.id) && left(p) && fit(p.id) > 0), def = fits(list) ? pickByRarity(r, greet.only(list), actOf(s.round), (p) => fit(p.id)) : null
    if (def) return { kind: 'piece', def: def.id }
  }
  return buildingCard(s, [null, ...s.guilds], cards) ?? { kind: 'die', def: 'bone' }
}

function namedCard(id: string): Offer {
  if (DICE.some((d) => d.id === id)) return { kind: 'die', def: dieDef(id).id }
  return { kind: 'building', def: id, level: 1 }
}

/** Новое предложение. Незнакомая вещь на картах отмечена, и с этого мига игрок её знает. */
export function makeOffers(s: Draft): readonly Offer[] {
  const cards = drawCards(s), fresh = newTo(s)
  greets(s, cards.map((o) => o.def))
  return cards.map((o) => ({ ...o, ...fresh(o.def) }))
}

/** В начале забега это здания одной гильдии, дальше три разные карты. */
function drawCards(s: Draft): readonly Offer[] {
  if (s.lesson) return lessonTurn(s)!.cards!.map(namedCard)
  // Первый особый кубик новичок встречает рано и наверняка: во втором ходу раунда. Рядом с ним карты знакомые. Раунд уже собран, и карты идут за лишние ходы: за ними сразу лавка с Зодчим, поэтому кубик подождёт.
  const debut = !!s.known && !s.known.includes(FIRST_DIE) && s.land === LANDS[0]!.id && s.launch > 1 && s.gathered < s.tribute && !crammed(s)
  const rules = rulesNow(s), cards: Offer[] = [], ctx: Cards = { taken: new Set(), greet: new Greeter(s, debut || (newcomer(s) && s.gathered >= s.tribute) || (crammed(s) && !s.swapped)) }
  const add = (o: Offer | null) => { if (o) { cards.push(o); ctx.greet.show(o.def); if (o.kind === 'building') ctx.taken.add(o.def) } }

  if (s.stats.launches === 0) {
    // Первая карта не ловушка: дом, который ждёт соседей или копит силу, съел бы полраунда.
    const guild = s.guilds[s.picksLeft > 0 ? 0 : 1]!
    for (let i = 0; i < rules.offerCards; i++) add(buildingCard(s, [guild], ctx, true) ?? buildingCard(s, [null, ...s.guilds], ctx, true))
    return cards
  }
  const [first, second] = chance(s.rng.offers, 0.5) ? s.guilds : [s.guilds[1], s.guilds[0]]
  add(buildingCard(s, [first], ctx) ?? buildingCard(s, [second], ctx))
  add(buildingCard(s, [null, ...s.guilds], ctx))
  while (cards.length < rules.offerCards) add(debut && cards.length === rules.offerCards - 1 ? { kind: 'die', def: FIRST_DIE } : lotCard(s, ctx))
  return cards
}

/** Карты урока перед ходом: те, что он назвал, или ни одной. */
export function lessonOffers(s: Draft, ev: Events) {
  const turn = lessonTurn(s)
  if (turn) nextOffers(s, ev, turn.cards ? turn.picks ?? 1 : 0)
}

/** Показать следующее предложение или закончить с ними. `taken`: какую карту взяли. В уроке новых не сдают, на столе остаются прочие. */
export function nextOffers(s: Draft, ev: Events, more: number, taken?: number) {
  delete s.swapped
  if (more <= 0) {
    s.offers = null
    s.picksLeft = 0
    return
  }
  s.picksLeft = more - 1
  s.offers = s.lesson && taken !== undefined ? s.offers!.filter((_, i) => i !== taken) : makeOffers(s)
  ev.push({ e: 'offered', offers: s.offers, picksLeft: s.picksLeft })
}

