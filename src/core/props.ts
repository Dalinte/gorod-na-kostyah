// Опора: чего вещь ждёт от города и что сама ему даёт. Оптик умножает очки копий, и пока копировать некому, он стоит без дела.
// Собирается из эффектов. Руками в таблицах помечены только вещи, которые что-то делают и сами, но толку от них без опоры мало: `leans`.
import { AMULETS, BUILDINGS, COMBOS, DICE, GUILDS, PIECES } from '../content/index.ts'
import { graphOf } from './board.ts'
import { workingAt } from './defs.ts'
import { rulesNow } from './rules.ts'
import type { Action, BuildingTag, Counter, Effect, GuildId, Lean, Rules, RunState } from './types.ts'

/** Чего в городе нет, пока кто-нибудь этого не сделает. */
export type Prop = 'twin' | 'paint' | 'glass' | 'grave' | BuildingTag
const PROPS: readonly Prop[] = ['twin', 'paint', 'glass', 'grave', 'fire', 'trade']
const COUNTERS: Partial<Record<Counter, Prop>> = { twins: 'twin', paints: 'paint', broken: 'glass', graves: 'grave' }
/** Правила, которые меняют только копии или только краску. */
const RULES: Partial<Record<keyof Rules, Prop>> = { paintGain: 'paint', twinsInCombo: 'twin', twinsCanTwin: 'twin' }

const actions = (e: Effect) => [e.do].flat() as Action[]

/** Действие, которое без этого ничего не меняет. */
function idle(a: Action, p: Prop): boolean {
  if (a.op === 'paint') return p === 'paint' && a.color === 'prev'
  if (a.op === 'tune') return p === 'glass' && a.of === 'glass'
  if (a.op === 'boost') return a.tag === p
  if (a.op === 'rule') return RULES[a.rule] === p
  return 'add' in a && typeof a.add === 'object' && !a.add.base && COUNTERS[a.add.per] === p && !('mul' in a && a.mul)
}
/** Эффект, который без этого не сработает ни разу. */
function waits(e: Effect, p: Prop): boolean {
  const c = e.if ?? {}
  return (p === 'twin' && (e.on === 'twin' || !!c.twin)) || (p === 'paint' && (!!c.painted || c.prev === 'paint'))
    || c.tag === p || (p === 'glass' && (e.on === 'broken' || c.kind === 'glass')) || (p === 'grave' && (e.on === 'grave' || e.on === 'lost' || !!c.buried))
    || actions(e).every((a) => idle(a, p))
}
const wooden = (a: Action) => a.op === 'kind' && a.to === 'wood'
const makes = (a: Action): Prop | null =>
  a.op === 'twin' ? 'twin' : a.op === 'paint' && a.color !== 'prev' ? 'paint' : a.op === 'kind' && a.to === 'glass' ? 'glass'
    : a.op === 'burn' || a.op === 'break' || a.op === 'leave' || wooden(a) ? 'grave' : null

/** Что вещь даёт городу. `after`: чего она для этого ждёт сама. Деревянный кубик копает могилы, только если есть кому его поджечь. */
interface Gift { prop: Prop; after: readonly Prop[] }
const NEEDS = new Map<string, readonly Prop[]>(), GIVES = new Map<string, readonly Gift[]>(), LEANS = new Map<string, Lean>()
for (const def of [...BUILDINGS, ...AMULETS, ...DICE, ...PIECES]) {
  // Прибавка улучшенного амулета в счёт не идёт: у обычной Ленты её нет, и без краски она не даёт ничего.
  const { id } = def, effects = workingAt(def), tags = 'tags' in def ? def.tags ?? [] : []
  NEEDS.set(id, effects.length ? PROPS.filter((p) => effects.every((e) => waits(e, p))) : [])
  GIVES.set(id, PROPS.flatMap((prop): Gift[] => {
    if (id === prop || (tags as readonly string[]).includes(prop)) return [{ prop, after: [] }]
    const ways = effects.filter((e) => actions(e).some((a) => makes(a) === prop)).map((e) => PROPS.filter((p) => p !== prop && (waits(e, p) || (p === 'fire' && actions(e).some(wooden)))))
    return ways.length ? [{ prop, after: ways.sort((a, b) => a.length - b.length)[0]! }] : []
  }))
  if ('leans' in def && def.leans) LEANS.set(id, def.leans)
}
for (const c of COMBOS) if (c.leans) LEANS.set(c.id, c.leans)
export const needsOf = (id: string): readonly Prop[] => NEEDS.get(id) ?? []

type City = Pick<RunState, 'board' | 'dice' | 'amulets'>
/** Один кубик это слабая опора: он красит, бьётся или горит только сам. Здание, деталь и амулет держат опору в одиночку, кубиков нужно два. */
const FIRM = 2
/** Сколько в городе опоры каждого вида: здание, деталь и амулет считаются за два, кубик за один. */
function support(s: City): ReadonlyMap<Prop, number> {
  const things = [...[...s.board.buildings.map((b) => b.def), ...s.board.pieces.map((p) => p.def), ...s.amulets.map((a) => a.id)].map((id) => [id, FIRM] as const), ...s.dice.map((d) => [d.kind, 1] as const)]
  const gifts = things.flatMap(([id, n]) => (GIVES.get(id) ?? []).map((g) => ({ ...g, n }))), have = new Map<Prop, number>()
  // Сначала те, кто ничего не ждёт, потом те, кому хватило первых.
  for (const later of [false, true]) for (const g of gifts) if (later === g.after.length > 0 && g.after.every((p) => have.has(p))) have.set(g.prop, (have.get(g.prop) ?? 0) + g.n)
  return have
}
/** Что в этом городе бывает: кто-то копирует, красит, бьётся. */
export const propsOf = (s: City): ReadonlySet<Prop> => new Set(support(s).keys())

/** Есть ли в городе всё, без чего эта вещь бесполезна. */
export function propped(s: City): (id: string) => boolean {
  const have = propsOf(s)
  return (id) => needsOf(id).every((p) => have.has(p))
}

// ───────── Своя и чужая гильдия ─────────

/** Чья это забота. Огонь есть и у монахов, но живут им кузнецы. Торговля ничья: торговые здания есть почти у всех. */
const HOME: Partial<Record<Prop, GuildId>> = { twin: 'mirror', paint: 'painter', glass: 'glass', grave: 'grave', fire: 'smith' }
/** Во столько раз реже приходит вещь, от которой без своей гильдии мало толку. */
export const STRANGER = 0.25

/**
 * Насколько вещь к месту: 1 обычная, `STRANGER` от неё сейчас мало толку, 0 не приходит вовсе.
 * Лента удваивает прибавку за краску. Красильщикам она сильнее любого амулета, а без них красит один крашеный кубик, и толку от неё ноль.
 * Своя гильдия решает не всё: две копии Зеркального ключа держат Кривую корону и без зеркальщиков.
 */
export function fitOf(s: RunState): (id: string) => number {
  const have = support(s), far = roomy(s), road = s.guilds.includes('road')
  const firm = (p: Prop) => (have.get(p) ?? 0) >= FIRM || (HOME[p] !== undefined && s.guilds.includes(HOME[p]))
  return (id) => {
    const needs = needsOf(id), lean = LEANS.get(id) ?? (onlyReach(id) ? 'road' : undefined)
    if (needs.some((p) => !have.has(p)) || (far && onlyReach(id))) return 0
    if (lean === undefined) return needs.every(firm) ? 1 : STRANGER
    return (lean === 'road' ? road : lean === 'cheat' ? s.guilds.includes('cheat') : firm(lean)) ? 1 : STRANGER
  }
}

// ───────── Против кого испытание ─────────

const STRUCK = { twin: ['twin'], lasting: ['engrave', 'paint'] } as const
/** Бледная луна бьёт по копиям, Ливень по краске и прибавкам навсегда. Кто из гильдий этим живёт, видно по их зданиям и подаркам. */
export const strikes = (against: keyof typeof STRUCK, guilds: readonly GuildId[]) => guilds.some((id) => {
  const { gift } = GUILDS.find((g) => g.id === id)!
  return (against === 'lasting' && !!(gift.engrave || gift.engraveAll)) || BUILDINGS.some((b) => b.guild === id && b.effects.some((e) => actions(e).some((a) => (STRUCK[against] as readonly string[]).includes(a.op))))
})

// ───────── Клетки ─────────

const longer = (a: Action) => (a.op === 'range' || (a.op === 'rule' && a.rule === 'range')) && !(typeof a.add === 'number' && a.add < 0)
/** Вещи, которые помогают только доехать: Перо, Пробка, Горка. */
const REACH: ReadonlySet<string> = new Set([...AMULETS, ...PIECES].filter((d) => d.effects.some((e) => actions(e).some(longer)) && d.effects.every((e) => e.on === 'stall' || actions(e).every(longer))).map((d) => d.id))
export const onlyReach = (id: string) => REACH.has(id)
/** Столько клеток в запасе уже хватает: дорогу ещё есть куда тянуть и без помощи. */
const SPARE = 4
/**
 * Клеток с лихвой, и помощь доехать ничего не даёт. Без Дорожников такие вещи брали в трёх случаях из ста, а игрок не взял ни разу.
 * Дорожникам они нужны всегда: очки им приносит сама длина.
 */
export function roomy(s: RunState): boolean {
  if (s.guilds.includes('road')) return false
  const g = graphOf(s.land, s.board)
  // Карты и полки раздают посреди команды, поэтому `rulesNow`: `rulesOf` запомнил бы правила ещё не готового состояния.
  return rulesNow(s).range - 1 - Math.max(...g.gates.map((gate) => g.dist[gate]!)) >= SPARE
}
