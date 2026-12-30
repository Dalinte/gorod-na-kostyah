// Справочник содержимого по кодам и эффекты, готовые к счёту: буквы заменены числами по уровню.
import {
  AMULETS, BUILDINGS, COMBOS, DICE, GUILDS, LANDS, LESSONS, OLD_CITY, OPEN_FROM_START, PIECES, RING_SIGN, ROADS, STAR, STEPS, TRIALS,
} from '../content/index.ts'
import type {
  Action, Amount, Amulet, BuildingTag, Counter, DieKindDef, DieKindId, Effect, Feature, GuildId, Level, NodeId, Num, NumKey, NumTable, Paint, Pips, RuleId, Target,
  Terrain, Trigger,
} from './types.ts'

function byId<T extends { id: string }>(list: readonly T[], what: string) {
  const map = new Map(list.map((x) => [x.id, x]))
  return (id: string): T => {
    const x = map.get(id)
    if (!x) throw new Error(`Нет такого: ${what} «${id}»`)
    return x
  }
}
export const buildingDef = byId(BUILDINGS, 'здание')
export const dieDef = byId(DICE, 'кубик')
export const pieceDef = byId([...PIECES, STAR, RING_SIGN], 'деталь')
export const amuletDef = byId(AMULETS, 'амулет')
export const comboDef = byId(COMBOS, 'комбинация')
export const trialDef = byId(TRIALS, 'испытание')
export const landDef = byId(LANDS, 'земля')
export const lessonDef = byId(LESSONS, 'урок')
export const roadDef = byId(ROADS, 'дорога')
export const guildDef = byId(GUILDS, 'гильдия')
export const nodeDef = byId(OLD_CITY, 'дом')

// ───────── Эффекты с числами ─────────

export interface CScaled { base: number; per: Counter; each: number; times: number; max: number }
export type CAmount = number | CScaled

/** Все действия одной формы: так их быстрее исполнять. */
export interface CAction {
  op: Action['op']
  amount: CAmount
  /** NaN: умножения нет. */
  mul: number
  set: 'prev' | 'ahead' | null
  flip: boolean
  evenTwins: boolean
  pips: Pips | 'prev' | null
  tag: BuildingTag | null
  rule: RuleId | null
  color: Paint | 'all' | 'prev' | null
  /** Вид кубика: в какой превратить или чьё число менять. */
  kind: DieKindId | null
  key: NumKey | null
}
export interface CCondition {
  pips: readonly Pips[] | null
  twin: boolean | null
  kind: DieKindId | null
  painted: boolean | null
  lacks: Paint | null
  buried: boolean
  alone: boolean
  minPoints: number
  maxPoints: number
  order: 'first' | 'last' | null
  prev: 'same' | 'lower' | 'next' | 'seven' | 'paint' | null
  newFace: boolean
  visit: number
  turning: boolean
  terrain: Terrain | null
  tag: BuildingTag | null
  unburnt: boolean
  minActs: number
  maxActs: number
  combo: readonly string[] | null
  maxArrived: number
  maxStreet: number
  noReroll: boolean
  lastLaunch: boolean
}
export interface CEffect {
  /** Номер эффекта у владельца. */
  i: number
  on: Trigger
  cond: CCondition | null
  /** 0: счётчика «каждый n-й» нет. */
  nth: number
  once: boolean
  perLaunch: number
  to: Target
  actions: readonly CAction[]
}
export interface Compiled {
  all: readonly CEffect[]
  on: Partial<Record<Trigger, readonly CEffect[]>>
  repeats: boolean
}

export function num(n: Num, table: NumTable, level: number): number {
  if (typeof n === 'number') return n
  const v = table[n]
  if (v === undefined) throw new Error(`Нет числа «${n}»`)
  return typeof v === 'number' ? v : v[level - 1]!
}

function compileAction(a: Action, t: NumTable, level: number): CAction {
  const n = (x: Num | undefined, or: number) => (x === undefined ? or : num(x, t, level))
  const amount = (x: Amount | undefined): CAmount =>
    x === undefined ? 0
      : typeof x !== 'object' ? num(x, t, level)
        : { base: n(x.base, 0), per: x.per, each: n(x.each, 1), times: n(x.times, 1), max: n(x.max, Infinity) }
  const out: CAction = { op: a.op, amount: 0, mul: NaN, set: null, flip: false, evenTwins: false, pips: null, tag: null, rule: null, color: null, kind: null, key: null }
  if ('add' in a) out.amount = amount(a.add)
  if ('mul' in a && a.mul !== undefined) out.mul = num(a.mul, t, level)
  if ('nth' in a) out.amount = num(a.nth, t, level)
  if ('cells' in a) out.amount = num(a.cells, t, level)
  if ('give' in a) out.mul = num(a.give, t, level)
  if ('count' in a) out.amount = n(a.count, 1)
  if (a.op === 'twin' && a.count === undefined) out.amount = 1
  if ('color' in a) out.color = a.color
  if (a.op === 'kind') out.kind = a.to
  if (a.op === 'tune') { out.kind = a.of; out.key = a.key }
  if ('set' in a) out.set = a.set ?? null
  if ('flip' in a) out.flip = !!a.flip
  if ('evenTwins' in a) out.evenTwins = !!a.evenTwins
  if ('pips' in a) out.pips = a.pips ?? null
  if ('tag' in a) out.tag = a.tag ?? null
  if ('rule' in a) out.rule = a.rule
  return out
}

function compileEffect(e: Effect, i: number, t: NumTable, level: number): CEffect {
  const c = e.if
  const n = (x: Num | undefined, or: number) => (x === undefined ? or : num(x, t, level))
  const cond: CCondition | null = c ? {
    pips: c.pips ?? null, twin: c.twin ?? null, kind: c.kind ?? null, painted: c.painted ?? null, lacks: c.lacks ?? null, buried: !!c.buried, alone: !!c.alone,
    minPoints: n(c.minPoints, -Infinity), maxPoints: n(c.maxPoints, Infinity), order: c.order ?? null, prev: c.prev ?? null,
    newFace: !!c.newFace, visit: n(c.visit, 0), turning: !!c.turning, terrain: c.terrain ?? null, tag: c.tag ?? null,
    unburnt: !!c.unburnt, minActs: n(c.minActs, 0), maxActs: n(c.maxActs, Infinity), combo: c.combo ?? null, maxArrived: c.maxArrived ?? Infinity, maxStreet: c.maxStreet ?? Infinity,
    noReroll: !!c.noReroll, lastLaunch: !!c.lastLaunch,
  } : null
  const actions = (Array.isArray(e.do) ? e.do : [e.do]) as readonly Action[]
  return {
    i, on: e.on, cond, nth: n(c?.nth, 0), once: !!e.once, perLaunch: n(e.perLaunch, Infinity), to: e.to ?? 'die',
    actions: actions.map((a) => compileAction(a, t, level)),
  }
}

const cache = new WeakMap<object, Compiled[]>()
/** Эффекты предмета на этом уровне. Считаются один раз. */
export function compiled(def: { effects: readonly Effect[]; num?: NumTable }, level = 1): Compiled {
  let levels = cache.get(def)
  if (!levels) cache.set(def, (levels = []))
  let c = levels[level]
  if (!c) {
    const all = def.effects.map((e, i) => compileEffect(e, i, def.num ?? {}, level))
    const on: Partial<Record<Trigger, CEffect[]>> = {}
    for (const e of all) (on[e.on] ??= []).push(e)
    c = { all, on, repeats: all.some((e) => e.actions.some((a) => a.op === 'repeat')) }
    levels[level] = c
  }
  return c
}

/** Эффекты, которые на этом уровне что-то дают: у обычного амулета прибавка улучшенного ещё равна нулю. */
export const workingAt = (def: { effects: readonly Effect[]; num?: NumTable }, level: Level = 1): readonly Effect[] => def.effects.filter((e) => ([e.do].flat() as Action[]).some((a) => {
  const n = 'add' in a && typeof a.add === 'string' ? def.num?.[a.add] ?? 0 : 1
  return (typeof n === 'number' ? n : n[level - 1]!) !== 0
}))

/** Эффекты амулета, который висит у игрока: улучшенный действует по своим числам. */
export const amuletEffects = (a: Amulet): Compiled => compiled(amuletDef(a.id), a.level)

/** Вид кубика с поправками забега: Меха и Хрустальный дворец меняют числа стекла. */
const tunedKinds = new Map<string, Compiled>()
export function tunedKind(def: DieKindDef, add: Partial<Record<NumKey, number>> | undefined): Compiled {
  if (!add) return compiled(def)
  const key = def.id + JSON.stringify(add)
  let c = tunedKinds.get(key)
  if (!c) {
    const num: NumTable = { ...def.num }
    for (const k of Object.keys(add) as NumKey[]) num[k] = ((num[k] as number | undefined) ?? 0) + add[k]!
    tunedKinds.set(key, (c = compiled({ effects: def.effects, num })))
  }
  return c
}

// ───────── Что открыто ─────────

export interface Open {
  lands: ReadonlySet<string>
  guilds: ReadonlySet<GuildId>
  buildings: ReadonlySet<string>
  dice: ReadonlySet<string>
  pieces: ReadonlySet<string>
  amulets: ReadonlySet<string>
  combos: ReadonlySet<string>
  features: ReadonlySet<Feature>
}
const openCache = new WeakMap<readonly NodeId[], Open>()
export function openOf(lit: readonly NodeId[]): Open {
  let o = openCache.get(lit)
  if (!o) {
    const nodes = lit.map((id) => nodeDef(id).opens)
    const more = <K extends 'buildings' | 'dice' | 'pieces' | 'amulets' | 'combos'>(k: K) => nodes.flatMap((x) => x[k] ?? [])
    o = {
      lands: new Set([...OPEN_FROM_START.lands, ...nodes.flatMap((x) => x.land ?? [])]),
      guilds: new Set<GuildId>([...OPEN_FROM_START.guilds, ...nodes.flatMap((x) => x.guild ?? [])]),
      buildings: new Set([...OPEN_FROM_START.buildings, ...more('buildings')]),
      dice: new Set([...OPEN_FROM_START.dice, ...more('dice')]),
      pieces: new Set([...OPEN_FROM_START.pieces, ...more('pieces')]),
      amulets: new Set([...OPEN_FROM_START.amulets, ...more('amulets')]),
      combos: new Set([...COMBOS.filter((c) => !c.hidden).map((c) => c.id), ...more('combos')]),
      features: new Set(nodes.flatMap((x) => x.feature ?? [])),
    }
    openCache.set(lit, o)
  }
  return o
}

/** Ступени складываются: на третьей действуют первая, вторая и третья. */
export const stepsUpTo = (step: number) => STEPS.filter((s) => s.step <= step)
