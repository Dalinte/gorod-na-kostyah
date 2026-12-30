// Кирпичики эффектов внутри запуска: условие, возможность, действие. Про маршрут и счёт знает launch.ts.
import type { Graph } from './board.ts'
import type { CAction, CAmount, CCondition, CEffect, Compiled } from './defs.ts'
import type {
  Board, BuildingTag, Cell, ComboId, Die, DieKindId, Face, GameEvent, LaunchEvent, Paint, Pips, Rules, Source, Trigger,
} from './types.ts'

/** Множитель считается до десятых: Пара даёт 1,2. Поправка снимает хвосты двоичной записи. */
export const tenths = (x: number) => Math.floor(x * 10 + 1e-6) / 10

export const PENDING = 0, MOVING = 1, ARRIVED = 2, STALLED = 3, BROKEN = 4, LEFT = 5

/** Краски лежат битами: общую ищем одним «и». */
export const PAINTS: readonly Paint[] = ['red', 'blue', 'yellow']
export const paintsOf = (bits: number): Paint[] => PAINTS.filter((_, i) => bits & (1 << i))

export interface Runner {
  id: number
  /** Кубик из запаса, у двойника null. */
  die: Die | null
  /** Чей это двойник или null. */
  of: number | null
  face: number
  kind: DieKindId
  effects: Compiled
  owner: Owner
  pips: Pips
  points: number
  range: number
  state: number
  /** Место в очереди: у двойника место оригинала. */
  queue: number
  node: number
  /** Куда поедет дальше. */
  next: number
  /** До этого такта стоит на месте. */
  freeAt: number
  born: number
  dx: number
  dy: number
  steps: number
  trail: number[]
  once: Uint8Array
  visits: Uint16Array
  acts: number
  last: { b: number; ctx: Ctx } | null
  wild: boolean
  burns: boolean
  hadKept: boolean
  kept: number | null
  departPips: Pips | null
  jumped: boolean
  paints: number
  /** Стал другим видом до конца запуска: разбившись, вернётся в лоток. */
  borrowed: boolean
  buried: boolean
  /** Сколько двойников он уже родил в этом такте. */
  twinsNow: number
  twinsAt: number
  // правила вида кубика
  immune: boolean
  firm: boolean
  gain: number
  weight: number
  /** Грань, которую кубик показал малой казне, и был ли он тогда джокером. 0: мимо неё он не проезжал. */
  shown: number
  shownWild: boolean
  /** Который круг по кольцу, с нуля. */
  lap: number
  /** Лишний круг: клетки не тратятся. Свернул по указателю игрока, значит, дальше едет как обычно. */
  free: boolean
}

/** Чей это эффект. У каждого свои счётчики и заряд. */
export interface Owner {
  type: 'building' | 'piece' | 'amulet' | 'die' | 'rule'
  /** Номер здания в городе, у остальных -1. */
  b: number
  source: Source
  effects: Compiled
  slot: number
  charge: number
  counters: number[]
}

export interface BuildingOwner extends Owner {
  id: number
  cell: number
  tags: readonly BuildingTag[]
  gentle: boolean
  closed: boolean
  boost: number
  /** Дома, которые повторяют его срабатывания. */
  encores: { owner: Owner; effect: number; nth: number }[]
  near: number[]
  emptySides: number
  terrain: ReadonlySet<string>
  first: number
  /** Два последних разных кубика: номер и грань, с которой уехал. */
  lastId: number
  lastPips: number
  otherId: number
  otherPips: number
  lastPaints: number
  otherPaints: number
  seen: number
  doubled: number
  acts: number
  points: number
}

/** Обстоятельства одного проезда. Повтор пользуется теми же. */
export interface Ctx {
  r: Runner | null
  cell: number
  visit: number
  seen: number
  turning: boolean
  first: boolean
  prev: number
  /** Краски предыдущего кубика. */
  prevPaints: number
  /** Для `grave`: кубик, который пропадёт насовсем, если его не вернут. */
  lost: number
  tags: readonly BuildingTag[] | null
  combo: ComboId | null
  /** Комбинация малой казны: амулеты слышат обе. */
  small: ComboId | null
  /** Какие эффекты с «каждым n-м» сработали в этом проезде: их повторит повтор. */
  fired: number
  again: boolean
  /** Событие «здание сработало»: уходит в журнал перед первым последствием. */
  act: LaunchEvent | null
}

export interface World {
  t: number
  rules: Rules
  graph: Graph
  /** Не считать правило земли: так бот играет по старой привычке. */
  plain: boolean
  board: Board
  events: GameEvent[] | null
  runners: Runner[]
  order: Runner[]
  originals: Runner[]
  buildings: BuildingOwner[]
  pieces: Owner[]
  /** Помощь деталей зданиям у их клетки: повтор и добавка. */
  pieceHelp: ({ owner: Owner; effect: CEffect }[] | null)[]
  /** Амулеты слева направо, потом испытания и ступени. */
  globals: Owner[]
  /** Кто из них слышит это событие. Нет записи: никто, и готовить для него нечего. */
  ears: Partial<Record<Trigger, Owner[]>>
  perLaunch: Uint16Array
  twins: number
  broken: number
  graves: number
  /** Виды кубиков этого запуска вместе с поправками. */
  kinds: Map<DieKindId, { effects: Compiled; owner: Owner; immune: boolean; firm: boolean; gain: number; weight: number; range: number }>
  total: number
  coins: number
  sum: number
  mult: number
  scoring: boolean
  dice: Map<number, Die>
  lost: { die: number; why: 'burn' | 'break' }[]
  rerollsLeft: number
  rerollsUsed: number
  lastLaunch: boolean
  maxRunners: number
}

export const emit = (w: World, e: LaunchEvent) => { w.events?.push(e) }
export const cellAt = (w: World, i: number): Cell => w.graph.land.cells[i]!

export function context(r: Runner | null, more?: Partial<Ctx>): Ctx {
  // Поля перечислены, а не развёрнуты: это самое частое место запуска, и так оно втрое быстрее.
  return {
    r, cell: r && r.node >= 0 ? r.node : -1, visit: more?.visit ?? 0, seen: more?.seen ?? 0, turning: more?.turning ?? false, first: more?.first ?? false,
    prev: more?.prev ?? 0, prevPaints: more?.prevPaints ?? 0, lost: more?.lost ?? -1, tags: more?.tags ?? null, combo: more?.combo ?? null, small: more?.small ?? null,
    fired: 0, again: false, act: null,
  }
}

// ───────── Числа и условия ─────────

function count(w: World, o: Owner, ctx: Ctx, what: string): number {
  const r = ctx.r
  switch (what) {
    case 'pips': return r?.pips ?? 0
    case 'points': return r?.points ?? 0
    case 'range': return r?.range ?? 0
    case 'steps': return r?.steps ?? 0
    case 'visits': return ctx.visit
    case 'charge': return o.charge
    case 'emptySides': return o.b >= 0 ? w.buildings[o.b]!.emptySides : 0
    case 'buildings': return w.buildings.length
    case 'streetCells': return w.graph.size
    case 'twins': return w.twins
    case 'broken': return w.broken
    case 'graves': return w.graves
    case 'paints': return r ? paintsOf(r.paints).length : 0
    case 'arrived': return arrived(w)
    case 'arrivedKinds': return new Set(w.runners.filter((x) => x.state === ARRIVED).map((x) => x.kind)).size
    case 'coins': return w.coins
    case 'rerollsLeft': return w.rerollsLeft
  }
  throw new Error(`Неизвестный счётчик «${what}»`)
}
const arrived = (w: World) => {
  let n = 0
  for (const r of w.runners) if (r.state === ARRIVED) n++
  return n
}
export function amount(w: World, o: Owner, ctx: Ctx, a: CAmount): number {
  if (typeof a === 'number') return a
  return Math.floor(Math.min(a.max, a.base + Math.floor(count(w, o, ctx, a.per) / a.each) * a.times))
}

function test(w: World, o: Owner, c: CCondition | null, ctx: Ctx): boolean {
  if (!c) return true
  const r = ctx.r
  if (c.pips && !(r && c.pips.includes(r.pips))) return false
  if (c.twin !== null && !(r && (r.of !== null) === c.twin)) return false
  if (c.kind && r?.kind !== c.kind) return false
  if (c.painted !== null && !(r && (r.paints !== 0) === c.painted)) return false
  if (c.lacks && !(r && !(r.paints & (1 << PAINTS.indexOf(c.lacks))))) return false
  if (c.buried && !r?.buried) return false
  if (c.alone && !(o.b >= 0 && !w.buildings[o.b]!.near.length)) return false
  if (r ? r.points < c.minPoints || r.points > c.maxPoints : c.minPoints > -Infinity || c.maxPoints < Infinity) return false
  if (c.order) {
    if (!r || r.of !== null) return false
    if (c.order === 'last' ? r.queue !== w.originals.length - 1 : o.b >= 0 ? !ctx.first : r.queue !== 0) return false
  }
  if (c.prev) {
    const p = ctx.prev
    if (!r || !p) return false
    if (c.prev === 'paint') { if (!(r.paints & ctx.prevPaints)) return false } else if (c.prev === 'same' ? r.pips !== p : c.prev === 'lower' ? r.pips >= p : c.prev === 'next' ? r.pips !== p + 1 : r.pips + p !== 7) return false
  }
  if (c.newFace && !(r && (ctx.seen & (1 << r.pips)) === 0)) return false
  if (c.visit && ctx.visit !== c.visit) return false
  if (c.turning && !ctx.turning) return false
  if (c.terrain && !(o.b >= 0 && w.buildings[o.b]!.terrain.has(c.terrain))) return false
  if (c.tag && !ctx.tags?.includes(c.tag)) return false
  if (c.unburnt && r?.burns) return false
  if (c.minActs && !(r && r.acts >= c.minActs)) return false
  if (c.maxActs < Infinity && !(r && r.acts <= c.maxActs)) return false
  if (c.combo && !(ctx.combo && c.combo.includes(ctx.combo)) && !(ctx.small && c.combo.includes(ctx.small))) return false
  if (c.maxArrived < Infinity && arrived(w) > c.maxArrived) return false
  if (w.graph.size > c.maxStreet) return false
  if (c.noReroll && w.rerollsUsed > 0) return false
  if (c.lastLaunch && !w.lastLaunch) return false
  return true
}

const clampPips = (p: number) => Math.max(1, Math.min(6, p)) as Pips
/** Какой станет грань или 0, если менять не на что. */
function newPips(w: World, a: CAction, ctx: Ctx): Pips | 0 {
  const r = ctx.r!
  const p = a.flip ? 7 - r.pips
    : a.set === 'prev' ? ctx.prev
      : a.set === 'ahead' ? (r.of === null && r.queue > 0 ? w.originals[r.queue - 1]!.departPips ?? 0 : 0)
        : r.pips + (a.amount as number)
  if (!p) return 0
  const to = clampPips(p)
  return to === r.pips ? 0 : to
}

/** Добавка здания вместе с помощью соседей, амулетов и детали на клетке. */
function building(w: World, o: Owner, ctx: Ctx, add: number): number {
  if (o.b < 0 || add <= 0) return add
  const b = w.buildings[o.b]!
  add += b.boost
  if (ctx.cell >= 0) for (const h of w.pieceHelp[w.graph.cell[ctx.cell]!] ?? []) {
    for (const a of h.effect.actions) if (a.op === 'boost' && (!a.tag || b.tags.includes(a.tag))) add += a.amount as number
  }
  return Math.floor(add * (1 + (ctx.r?.gain ?? 0)))
}

function possible(w: World, o: Owner, e: CEffect, a: CAction, ctx: Ctx): boolean {
  const r = ctx.r, twin = r !== null && r.of !== null
  switch (a.op) {
    case 'points': {
      if (e.to !== 'street' && !r) return false
      if (a.mul === a.mul) return e.to === 'street' || Math.floor(r!.points * a.mul) !== r!.points
      const add = amount(w, o, ctx, a.amount)
      return add > 0 || (add < 0 && (e.to === 'street' || r!.points > 0))
    }
    case 'face': return r !== null && !r.firm && newPips(w, a, ctx) !== 0
    case 'range': return r !== null && ((a.amount as number) > 0 || (a.amount !== 0 && r.range > 0))
    case 'twin': return r !== null && r.node >= 0 && (!twin || a.evenTwins || w.rules.twinsCanTwin > 0)
    case 'paint': return r !== null && (r.paints | bitsOf(a, ctx)) !== r.paints
    case 'kind': return r !== null && r.kind !== a.kind && w.kinds.has(a.kind!)
    case 'leave': return r !== null && r.state === MOVING
    case 'revive': return ctx.lost >= 0 && w.lost.some((x) => x.die === ctx.lost)
    case 'repeat': return r !== null && r.last !== null && canAct(w, r.last.b, { ...r.last.ctx, again: true })
    case 'back': {
      if (!r || r.trail.length < 2) return false
      return r.range >= w.graph.dist[backTo(r, a)]!
    }
    case 'wild': return r !== null && !r.wild
    case 'engrave': {
      if (twin || !r) return false
      const to = a.pips === 'prev' ? ctx.prev : a.pips
      if (a.pips === 'prev' && !to) return false
      return a.amount !== 0 || (!!to && w.dice.get(r.die!.id)!.faces[r.face]!.pips !== to)
    }
    case 'keep': return !twin && r !== null && !r.hadKept && r.kept === null
    case 'burn': return r !== null && !r.burns
    case 'break': return r !== null && r.state !== BROKEN
    case 'charge': return a.amount !== 0
    case 'discharge': return o.charge !== 0
    case 'mult': return a.mul === a.mul || amount(w, o, ctx, a.amount) > 0
    case 'sum': return amount(w, o, ctx, a.amount) !== 0
    case 'coins': return !twin && amount(w, o, ctx, a.amount) !== 0
    default: return false
  }
}
const bitsOf = (a: CAction, ctx: Ctx) => (a.color === 'all' ? 7 : a.color === 'prev' ? ctx.prevPaints : 1 << PAINTS.indexOf(a.color as Paint))
const backTo = (r: Runner, a: CAction) => r.trail[Math.max(0, r.trail.length - 1 - (a.amount as number))]!

// ───────── Срабатывание ─────────

/** Сработает ли эффект. Ничего не тратит. */
function ready(w: World, o: Owner, e: CEffect, ctx: Ctx): boolean {
  if (ctx.again && e.nth && !(ctx.fired & (1 << e.i))) return false
  if (!test(w, o, e.cond, ctx)) return false
  const slot = o.slot + e.i
  if (e.once && ctx.r && ctx.r.once[slot]! >= w.rules.onceLimit) return false
  if (w.perLaunch[slot]! >= e.perLaunch) return false
  for (const a of e.actions) if (possible(w, o, e, a, ctx)) return true
  return false
}

export function canAct(w: World, b: number, ctx: Ctx): boolean {
  const o = w.buildings[b]!
  for (const e of o.effects.on.pass ?? []) if (ready(w, o, e, ctx)) return true
  return false
}

export function fire(w: World, o: Owner, e: CEffect, ctx: Ctx): boolean {
  if (!ready(w, o, e, ctx)) return false
  const slot = o.slot + e.i
  // «Каждый n-й кубик» считает кубик один раз, поэтому отметка ставится и тогда, когда очередь ещё не подошла.
  if (e.once && ctx.r) ctx.r.once[slot]!++
  let counted = -1
  if (e.nth && !ctx.again) {
    const n = (o.counters[e.i] ?? 0) + 1
    o.counters[e.i] = n >= e.nth ? 0 : n
    if (n < e.nth) {
      if (w.events && o.b >= 0) emit(w, { t: w.t, e: 'counter', building: w.buildings[o.b]!.id, effect: e.i, to: n, of: e.nth })
      return false
    }
    ctx.fired |= 1 << e.i
    counted = 0
  }
  if (ctx.act) { emit(w, ctx.act); ctx.act = null }
  if (counted === 0 && w.events && o.b >= 0) emit(w, { t: w.t, e: 'counter', building: w.buildings[o.b]!.id, effect: e.i, to: 0, of: e.nth })
  w.perLaunch[slot]!++
  for (const a of e.actions) if (possible(w, o, e, a, ctx)) perform(w, o, e, a, ctx)
  return true
}

/** Кубика на улице больше нет. */
export const gone = (r: Runner) => r.state === BROKEN || r.state === LEFT

export function fireAll(w: World, o: Owner, on: Trigger, ctx: Ctx): boolean {
  const list = o.effects.on[on]
  let any = false
  if (list) for (const e of list) {
    if (ctx.r && gone(ctx.r) && on !== 'broken' && on !== 'grave') break
    if (fire(w, o, e, ctx)) any = true
  }
  return any
}
export function fireGlobals(w: World, on: Trigger, r: Runner | null, more?: Partial<Ctx>) {
  const list = w.ears[on]
  if (!list) return
  const ctx = context(r, more)
  for (const o of list) fireAll(w, o, on, ctx)
}

export function setPoints(w: World, r: Runner, to: number, source: Source, o?: Owner) {
  to = Math.max(0, to)
  if (to === r.points) return
  if (w.events) emit(w, { t: w.t, e: 'points', runner: r.id, from: r.points, to, source })
  if (o && o.b >= 0) w.buildings[o.b]!.points += to - r.points
  r.points = to
}
function setPips(w: World, r: Runner, to: Pips, source: Source) {
  if (to === r.pips) return
  const points = Math.max(0, r.points + to - r.pips)
  if (w.events) emit(w, { t: w.t, e: 'face', runner: r.id, from: r.pips, to, points, source })
  r.pips = to
  r.points = points
}

function perform(w: World, o: Owner, e: CEffect, a: CAction, ctx: Ctx) {
  const r = ctx.r!, source = o.source, t = w.t
  switch (a.op) {
    case 'points': {
      // У действия без умножения `mul` это NaN: он не равен сам себе.
      const add = a.mul === a.mul ? 0 : building(w, o, ctx, amount(w, o, ctx, a.amount))
      const change = (x: Runner) => setPoints(w, x, a.mul === a.mul ? Math.floor(x.points * a.mul) : x.points + add, source, o)
      if (e.to === 'street') { for (const x of w.order) if (x.state === MOVING) change(x) }
      else change(r)
      return
    }
    case 'face': return setPips(w, r, newPips(w, a, ctx) as Pips, source)
    case 'range': {
      const to = Math.max(0, r.range + (a.amount as number))
      emit(w, { t, e: 'range', runner: r.id, from: r.range, to, source })
      r.range = to
      return
    }
    case 'twin': { for (let i = 0; i < (a.amount as number); i++) twin(w, r, a.flip, source); return }
    case 'paint': {
      r.paints |= bitsOf(a, ctx)
      if (w.events) emit(w, { t, e: 'paint', runner: r.id, paints: paintsOf(r.paints), source })
      return
    }
    case 'kind': {
      const k = w.kinds.get(a.kind!)!
      Object.assign(r, { kind: a.kind!, effects: k.effects, owner: { ...k.owner, source: r.owner.source }, immune: k.immune, firm: k.firm, gain: k.gain, weight: k.weight, borrowed: true, acts: 0 })
      emit(w, { t, e: 'kind', runner: r.id, to: a.kind!, source })
      return
    }
    case 'leave': {
      const given = Math.floor(r.points * a.mul)
      r.state = LEFT
      emit(w, { t, e: 'leave', runner: r.id, cell: cellAt(w, w.graph.cell[r.node]!), given, source })
      if (given) { w.sum += given; emit(w, { t, e: 'treasury', sum: w.sum, mult: w.mult, source }) }
      if (r.die) grave(w, r, false)
      return
    }
    case 'revive': {
      w.lost = w.lost.filter((x) => x.die !== ctx.lost)
      emit(w, { t, e: 'revive', die: ctx.lost, source })
      return
    }
    case 'repeat': {
      const { b, ctx: was } = r.last!
      buildingActs(w, b, { ...was, again: true }, 'pass', 'repeat')
      answers(w, b, r)
      return
    }
    case 'back': {
      const to = backTo(r, a), from = r.node
      r.trail.length = Math.max(1, r.trail.length - (a.amount as number))
      r.node = to
      r.jumped = true
      emit(w, { t, e: 'jump', runner: r.id, from: cellAt(w, w.graph.cell[from]!), to: cellAt(w, w.graph.cell[to]!), source })
      return
    }
    case 'wild': r.wild = true; emit(w, { t, e: 'wild', runner: r.id, source }); return
    case 'engrave': {
      const die = w.dice.get(r.die!.id)!, was = die.faces[r.face]!, to = a.pips === 'prev' ? (ctx.prev as Pips) : a.pips
      const face: Face = { ...was, engraved: was.engraved + (a.amount as number), pips: to ?? was.pips }
      w.dice.set(die.id, { ...die, faces: die.faces.map((f, i) => (i === r.face ? face : f)) })
      emit(w, { t, e: 'engrave', runner: r.id, die: die.id, face: r.face, engraved: face.engraved, pips: face.pips, source })
      if (to) setPips(w, r, to, source)
      return
    }
    // Точки грани и её гравировка прибавятся на следующем выезде сами, поэтому сохраняются очки сверх точек.
    case 'keep': r.kept = Math.max(0, r.points - r.pips) + (a.amount as number); return
    case 'burn': r.burns = true; emit(w, { t, e: 'burn', runner: r.id, source }); return
    case 'break': {
      r.state = BROKEN
      emit(w, { t, e: 'break', runner: r.id, die: r.die?.id ?? null, source })
      w.broken++
      everyone(w, 'broken', r)
      if (r.die && r.borrowed) grave(w, r, false)
      else if (r.die) lose(w, r, 'break')
      return
    }
    case 'charge': case 'discharge':
      o.charge = a.op === 'charge' ? o.charge + (a.amount as number) : 0
      emit(w, { t, e: 'charge', owner: source, to: o.charge })
      return
    case 'sum': case 'mult': {
      if (a.op === 'sum') w.sum += amount(w, o, ctx, a.amount)
      else w.mult = tenths(a.mul === a.mul ? w.mult * a.mul : w.mult + Math.max(0, amount(w, o, ctx, a.amount)))
      if (!w.scoring) emit(w, { t, e: 'treasury', sum: w.sum, mult: w.mult, source })
      return
    }
    case 'coins': return gain(w, amount(w, o, ctx, a.amount), source)
  }
}

export function gain(w: World, add: number, source: Source) {
  const to = Math.max(0, w.coins + add)
  emit(w, { t: w.t, e: 'coins', add: to - w.coins, to, source })
  w.coins = to
}

/** Кубик из запаса пропал насовсем, если его никто не вернёт. */
export function lose(w: World, r: Runner, why: 'burn' | 'break') {
  const die = r.die!.id
  w.lost.push({ die, why })
  emit(w, { t: w.t, e: 'dieLost', die, why })
  fireGlobals(w, 'lost', null)
  grave(w, r, true)
}

/** Могила: кубик из запаса остался на улице, сгорел или разбился. */
function grave(w: World, r: Runner, lost: boolean) {
  const id = r.die!.id
  w.graves++
  w.dice.set(id, { ...w.dice.get(id)!, buried: true })
  everyone(w, 'grave', r, lost ? id : -1)
}

/** Событие слышат все здания города, потом амулеты. Здание отвечает, даже если кубика рядом с ним нет. */
export function everyone(w: World, on: Trigger, r: Runner, lost = -1) {
  for (let b = 0; b < w.buildings.length; b++) {
    const o = w.buildings[b]!
    if (!o.closed && o.effects.on[on]) buildingActs(w, b, context(r, { lost }), on, 'answer')
  }
  if (on !== 'arrive') fireGlobals(w, on, r, { lost })
}

function twin(w: World, r: Runner, flip: boolean, source: Source) {
  const half = Math.max(r.pips, Math.floor(r.points / 2))
  const pips = flip ? (7 - r.pips) as Pips : r.pips
  const points = Math.max(pips, half + pips - r.pips)
  if (w.total >= w.maxRunners) {
    emit(w, { t: w.t, e: 'twinMerged', runner: r.id, points, source })
    r.points += points
    return
  }
  if (r.twinsAt !== w.t) { r.twinsAt = w.t; r.twinsNow = 0 }
  r.twinsNow++
  const id = w.runners.length
  const t: Runner = {
    ...r, id, die: null, of: r.id, state: MOVING, acts: r.state === BROKEN ? 0 : r.acts, pips, points, trail: r.trail.slice(), once: r.once.slice(), visits: r.visits.slice(), born: w.t,
    freeAt: w.t + 1 + r.twinsNow, hadKept: false, kept: null, jumped: false, twinsNow: 0, twinsAt: -1,
    owner: { ...r.owner, source: { by: 'die', runner: id } },
  }
  w.total++
  w.twins++
  w.runners.push(t)
  w.order.splice(w.order.indexOf(r) + r.twinsNow, 0, t)
  if (w.events) emit(w, { t: w.t, e: 'twin', runner: id, of: r.id, kind: t.kind, pips, points, range: t.range, cell: cellAt(w, w.graph.cell[t.node]!), source })
  if (t.effects.on.twin) fireAll(w, t.owner, 'twin', context(t))
  fireGlobals(w, 'twin', t)
}

// ───────── Здания ─────────

const prevOf = (b: BuildingOwner, r: Runner) => (b.lastId >= 0 && b.lastId !== r.id ? b.lastPips : b.otherId >= 0 ? b.otherPips : 0)
const prevPaintsOf = (b: BuildingOwner, r: Runner) => (b.lastId >= 0 && b.lastId !== r.id ? b.lastPaints : b.otherId >= 0 ? b.otherPaints : 0)

/** Здание действует на кубик. Ответы и повторы добавляет вызвавший. */
export function buildingActs(w: World, b: number, ctx: Ctx, on: Trigger, again?: 'encore' | 'repeat' | 'answer'): boolean {
  const o = w.buildings[b]!, r = ctx.r!
  ctx.act = w.events
    ? { t: w.t, e: 'act', building: o.id, runner: r.id, cell: cellAt(w, w.graph.cell[r.node]!), ...(again ? { again } : null) }
    : null
  const any = fireAll(w, o, on, ctx)
  ctx.act = null
  if (any) { o.acts++; if (!o.gentle) r.acts++ }
  return any
}

/** На срабатывание отвечают вид кубика, амулеты и соседние здания. На ответ никто не отвечает. */
function answers(w: World, b: number, r: Runner) {
  const o = w.buildings[b]!
  if (r.effects.on.act) fireAll(w, r.owner, 'act', context(r, { tags: o.tags }))
  if (w.ears.act) fireGlobals(w, 'act', r, { tags: o.tags })
  if (w.rules.noHelp > 0) return
  for (const n of o.near) {
    if (gone(r)) return
    const x = w.buildings[n]!
    if (x.closed || !x.effects.on.act) continue
    buildingActs(w, n, context(r, { tags: o.tags, visit: r.visits[n]!, first: x.first === r.id, prev: prevOf(x, r), seen: x.seen }), 'act', 'answer')
  }
}

/** Кубик въехал на клетку рядом со зданием. */
export function pass(w: World, b: number, r: Runner, turning: boolean) {
  const o = w.buildings[b]!
  if (r.effects.on.pass) fireAll(w, r.owner, 'pass', context(r, { tags: o.tags, turning }))
  if (w.ears.pass) fireGlobals(w, 'pass', r, { tags: o.tags, turning })
  if (o.closed || r.immune || gone(r)) return
  if (++r.visits[b]! > w.rules.visitLimit) return
  if (o.first < 0 && r.of === null) o.first = r.id
  const entered = r.pips
  const ctx = context(r, { visit: r.visits[b]!, seen: o.seen, turning, first: o.first === r.id, prev: prevOf(o, r), prevPaints: prevPaintsOf(o, r) })

  if (buildingActs(w, b, ctx, 'pass')) {
    if (!o.effects.repeats) r.last = { b, ctx }
    answers(w, b, r)
    const again = () => {
      buildingActs(w, b, { ...ctx, again: true }, 'pass', 'encore')
      answers(w, b, r)
    }
    const can = () => !gone(r) && canAct(w, b, { ...ctx, again: true })
    while (o.doubled < w.rules.firstActTwice && can()) { o.doubled++; again() }
    for (const x of o.encores) if (can()) {
      const n = (x.owner.counters[x.effect] ?? 0) + 1
      x.owner.counters[x.effect] = n >= x.nth ? 0 : n
      if (w.events) emit(w, { t: w.t, e: 'counter', building: w.buildings[x.owner.b]!.id, effect: x.effect, to: n >= x.nth ? 0 : n, of: x.nth })
      if (n >= x.nth) again()
    }
    for (const h of w.pieceHelp[w.graph.cell[ctx.cell]!] ?? []) for (const a of h.effect.actions) if (a.op === 'encore' && can()) {
      const n = (h.owner.counters[h.effect.i] ?? 0) + 1
      h.owner.counters[h.effect.i] = n >= (a.amount as number) ? 0 : n
      if (n >= (a.amount as number)) again()
    }
  }
  // Память здания обновляется после всех повторов.
  o.seen |= 1 << entered
  if (o.lastId !== r.id) { o.otherId = o.lastId; o.otherPips = o.lastPips; o.otherPaints = o.lastPaints; o.lastId = r.id }
  o.lastPips = r.pips
  o.lastPaints = r.paints
}

/** Кубик застрял: слышат здания рядом с его клеткой. */
export function stalledNear(w: World, r: Runner) {
  if (r.immune) return
  const land = w.graph.land
  for (const c of land.near[w.graph.cell[r.node]!]!) {
    const b = c >= 0 ? w.graph.buildingAt[c]! : -1
    if (b < 0) continue
    const o = w.buildings[b]!
    if (o.closed || !o.effects.on.stall) continue
    buildingActs(w, b, context(r, { visit: r.visits[b]!, first: o.first === r.id, prev: prevOf(o, r), seen: o.seen }), 'stall')
  }
}
