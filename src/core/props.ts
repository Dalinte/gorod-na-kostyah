// Опора: чего вещь ждёт от города и что сама ему даёт. Оптик умножает очки копий, и пока копировать некому, он стоит без дела.
// Собирается из эффектов, руками не пишется.
import { AMULETS, BUILDINGS, DICE, GUILDS, PIECES } from '../content/index.ts'
import { graphOf } from './board.ts'
import { rulesNow } from './rules.ts'
import type { Action, BuildingTag, Counter, Effect, GuildId, RunState } from './types.ts'

/** Чего в городе нет, пока кто-нибудь этого не сделает. */
export type Prop = 'twin' | 'paint' | 'glass' | 'grave' | BuildingTag
const PROPS: readonly Prop[] = ['twin', 'paint', 'glass', 'grave', 'fire', 'trade']
const COUNTERS: Partial<Record<Counter, Prop>> = { twins: 'twin', paints: 'paint', broken: 'glass', graves: 'grave' }

const actions = (e: Effect) => [e.do].flat() as Action[]

/** Действие, которое без этого ничего не меняет. */
function idle(a: Action, p: Prop): boolean {
  if (a.op === 'paint') return p === 'paint' && a.color === 'prev'
  if (a.op === 'tune') return p === 'glass' && a.of === 'glass'
  if (a.op === 'boost') return a.tag === p
  return 'add' in a && typeof a.add === 'object' && !a.add.base && COUNTERS[a.add.per] === p && !('mul' in a && a.mul)
}
/** Эффект, который без этого не сработает ни разу. */
function waits(e: Effect, p: Prop): boolean {
  const c = e.if ?? {}
  return (p === 'twin' && (e.on === 'twin' || !!c.twin)) || (p === 'paint' && (!!c.painted || c.prev === 'paint'))
    || c.tag === p || (p === 'glass' && (e.on === 'broken' || c.kind === 'glass')) || (p === 'grave' && (e.on === 'grave' || e.on === 'lost' || !!c.buried))
    || actions(e).every((a) => idle(a, p))
}
const makes = (a: Action): Prop | null =>
  a.op === 'twin' ? 'twin' : a.op === 'paint' && a.color !== 'prev' ? 'paint' : a.op === 'kind' && a.to === 'glass' ? 'glass'
    : a.op === 'burn' || a.op === 'break' || a.op === 'leave' ? 'grave' : null

const NEEDS = new Map<string, readonly Prop[]>(), GIVES = new Map<string, readonly Prop[]>()
for (const def of [...BUILDINGS, ...AMULETS, ...DICE, ...PIECES]) {
  const { id, effects } = def, tags = 'tags' in def ? def.tags ?? [] : []
  NEEDS.set(id, effects.length ? PROPS.filter((p) => effects.every((e) => waits(e, p))) : [])
  GIVES.set(id, PROPS.filter((p) => id === p || (tags as readonly string[]).includes(p) || effects.some((e) => actions(e).some((a) => makes(a) === p))))
}
export const needsOf = (id: string): readonly Prop[] => NEEDS.get(id) ?? []

type City = Pick<RunState, 'board' | 'dice' | 'amulets'>
/** Что в этом городе бывает: кто-то копирует, красит, бьётся. */
export const propsOf = (s: City): ReadonlySet<Prop> =>
  new Set([...s.board.buildings.map((b) => b.def), ...s.board.pieces.map((p) => p.def), ...s.dice.map((d) => d.kind), ...s.amulets.map((a) => a.id)].flatMap((id) => GIVES.get(id) ?? []))

/** Есть ли в городе всё, без чего эта вещь бесполезна. */
export function propped(s: City): (id: string) => boolean {
  const have = propsOf(s)
  return (id) => needsOf(id).every((p) => have.has(p))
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
