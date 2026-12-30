// Запуск: кубики едут по улице такт за тактом, казна считает итог. Случайности внутри нет.
import { COMBOS, PAINT_SETS, RUN } from '../content/index.ts'
import { climb, graphOf } from './board.ts'
import { combosOf, insideOf, sizeOf, type Made } from './combos.ts'
import { amuletEffects, buildingDef, compiled, dieDef, openOf, pieceDef, trialDef, tunedKind, type CEffect, type Compiled } from './defs.ts'
import {
  ARRIVED, MOVING, PAINTS, PENDING, STALLED, cellAt, context, emit, everyone, fire, fireAll, fireGlobals, gain, gone, lose, pass, stalledNear,
  type BuildingOwner, type Owner, type Runner, type World, tenths } from './effects.ts'
import { rulesOf } from './rules.ts'
import { starRule } from './stars.ts'
import type { Amulet, ComboDef, ComboId, Die, LaunchEvent, NumKey, Pips, Rules, RunState, Source, TrayDie, Trigger } from './types.ts'

/** Итог хода без дробей. У 1,2 нет точной записи в двоичных числах, и без поправки 95 × 1,2 вышло бы 113, а не 114. */
const worth = (sum: number, mult: number) => Math.floor(sum * mult + 1e-6)

const NOTHING: Compiled = { all: [], on: {}, repeats: false }
/** Страховка от будущих таблиц: столько клеток не проедет ни один кубик. */
const MAX_STEPS = 400

export interface Launched {
  events: LaunchEvent[]
  runners: readonly Runner[]
  combo: ComboId
  /** Комбинация малой казны. */
  small?: ComboId
  sum: number
  mult: number
  total: number
  coins: number
  dice: readonly Die[]
  amulets: readonly Amulet[]
  counters: readonly (readonly number[])[]
  acts: readonly number[]
  points: readonly number[]
  arrived: number
  stalled: number
  bestDie: number
  lost: readonly number[]
  graves: number
  /** Только по просьбе `mults`. */
  mults: Partial<Record<ComboId, number>>
}

export interface LaunchOptions {
  /** Журнал не нужен: только итог. */
  quiet?: boolean
  /** Посчитать множитель каждой комбинации, даже если она сейчас не собрана. */
  mults?: boolean
  /** Сколько перебросов осталось и потрачено, если не столько, сколько в состоянии. */
  rerolls?: { left: number; used: number }
  /** Будто у земли нет своего правила: ни кругов, ни малой казны. Нужно ботам, чтобы сравнить привычки. */
  plain?: boolean
}

export function launch(state: RunState, queue: readonly TrayDie[], opt: LaunchOptions = {}): Launched {
  const w = world(state, queue, !opt.quiet, !!opt.plain)
  if (opt.rerolls) { w.rerollsLeft = opt.rerolls.left; w.rerollsUsed = opt.rerolls.used }
  ride(w)
  return finish(w, state, !!opt.mults)
}

// ───────── Подготовка ─────────

function world(state: RunState, queue: readonly TrayDie[], log: boolean, plain: boolean): World {
  const rules = rulesOf(state), board = state.board, graph = graphOf(state.land, board), land = graph.land
  let slots = 0
  const own = (type: Owner['type'], b: number, source: Source, effects: Compiled, charge = 0, counters: readonly number[] = []): Owner => {
    const o = { type, b, source, effects, slot: slots, charge, counters: effects.all.map((_, i) => counters[i] ?? 0) }
    slots += effects.all.length
    return o
  }
  const buildings: BuildingOwner[] = board.buildings.map((b, i) => {
    const def = buildingDef(b.def), closed = b.id === state.closedBuilding, cell = b.cell[0] + b.cell[1] * land.w
    const near: number[] = [], terrain = new Set<string>()
    let emptySides = 0
    for (const c of land.near[cell]!) if (c >= 0) {
      const n = graph.buildingAt[c]!
      terrain.add(land.ground[c]!)
      if (n >= 0) near.push(n)
      else if (land.ground[c] === 'grass' && !graph.paved[c]) emptySides++
    }
    return {
      ...own('building', i, { by: 'building', id: b.id }, compiled(def, b.level), 0, b.counters),
      id: b.id, cell, tags: def.tags ?? [], gentle: !!def.gentle, closed, boost: 0, encores: [], near, emptySides, terrain, first: -1,
      lastId: -1, lastPips: 0, otherId: -1, otherPips: 0, lastPaints: 0, otherPaints: 0, seen: 0, doubled: 0, acts: 0, points: 0,
    }
  })
  const pieces = board.pieces.map((p) => own('piece', -1, { by: 'piece', cell: p.cell }, p.worth === undefined ? compiled(pieceDef(p.def)) : starRule(p.worth)))
  const globals: Owner[] = [
    ...state.amulets.map((a, index) => own('amulet', -1, { by: 'amulet', index }, amuletEffects(a), a.charge, a.counters)),
    ...state.trials.map((id) => own('rule', -1, { by: 'trial', id }, compiled(trialDef(id)))),
  ]
  const ears: World['ears'] = {}
  for (const o of globals) for (const on of Object.keys(o.effects.on) as Trigger[]) (ears[on] ??= []).push(o)
  // Постоянная помощь: добавки и повторы.
  const help = (o: Owner, targets: (e: CEffect) => BuildingOwner[]) => {
    if (rules.noHelp > 0 && o.type === 'building') return
    for (const e of o.effects.on.always ?? []) for (const a of e.actions) {
      if (a.op === 'boost') { for (const b of targets(e)) if (!a.tag || b.tags.includes(a.tag)) b.boost += a.amount as number }
      if (a.op === 'encore') for (const b of targets(e)) b.encores.push({ owner: o, effect: e.i, nth: a.amount as number })
    }
  }
  for (const b of buildings) if (!b.closed) help(b, (e) => (e.to === 'neighbours' ? b.near.map((n) => buildings[n]!) : e.to === 'city' ? buildings : []))
  for (const o of globals) help(o, (e) => (e.to === 'city' ? buildings : []))
  const pieceHelp: World['pieceHelp'] = new Array(land.cells.length).fill(null)
  board.pieces.forEach((p, i) => {
    const o = pieces[i]!, list = (o.effects.on.always ?? []).filter((e) => e.to === 'sides').map((effect) => ({ owner: o, effect }))
    if (list.length) pieceHelp[p.cell[0] + p.cell[1] * land.w] = list
  })

  const dice = new Map(state.dice.map((d) => [d.id, d]))
  // Поправки к видам кубиков и виды, в которые кубик может превратиться по дороге.
  const tunes = new Map<string, Partial<Record<NumKey, number>>>(), needed = new Set<string>()
  const helpers: Owner[] = [...buildings.filter((b) => !b.closed), ...globals]
  for (const o of helpers) for (const e of o.effects.all) for (const a of e.actions) {
    if (a.op === 'kind') needed.add(a.kind!)
    if (a.op !== 'tune' || e.on !== 'always') continue
    const t = tunes.get(a.kind!) ?? {}
    t[a.key!] = (t[a.key!] ?? 0) + (a.amount as number)
    tunes.set(a.kind!, t)
  }
  const kinds: World['kinds'] = new Map()
  const kindOf = (id: string) => {
    let k = kinds.get(id)
    if (!k) {
      const def = dieDef(id), effects = def.effects.length ? tunedKind(def, tunes.get(id)) : NOTHING
      const own1: Record<string, number> = {}
      for (const e of effects.on.always ?? []) for (const a of e.actions) if (a.op === 'rule') own1[a.rule!] = (own1[a.rule!] ?? 0) + (a.amount as number)
      k = { effects, owner: own('die', -1, { by: 'die', runner: -1 }, effects), immune: (own1.immune ?? 0) > 0, firm: (own1.firm ?? 0) > 0, gain: own1.gain ?? 0, weight: 1 + (own1.comboWeight ?? 0), range: own1.range ?? 0 }
      kinds.set(id, k)
    }
    return k
  }
  for (const id of needed) kindOf(id)
  const runners: Runner[] = []
  for (const q of queue.slice(0, Math.max(0, rules.departMax))) {
    const die = dice.get(q.die)
    if (!die) continue
    const kind = kindOf(die.kind), id = runners.length
    const face = die.faces[q.face]!, engraved = rules.rain > 0 ? 0 : face.engraved
    runners.push({
      id, die, of: null, face: q.face, kind: die.kind, effects: kind.effects, owner: { ...kind.owner, source: { by: 'die', runner: id } },
      pips: face.pips, points: face.pips + engraved + die.kept, range: Math.max(0, rules.range + kind.range), state: PENDING, queue: id,
      node: -1, next: 0, freeAt: id * RUN.departGap, born: -1, dx: 1, dy: 0, steps: 0, trail: [],
      once: new Uint8Array(0), visits: new Uint16Array(buildings.length), acts: 0, last: null, wild: false, burns: false,
      hadKept: die.kept > 0, kept: null, departPips: null, jumped: false, twinsNow: 0, twinsAt: -1,
      paints: 0, borrowed: false, buried: !!die.buried, immune: kind.immune, firm: kind.firm, gain: kind.gain, weight: kind.weight, shown: 0, shownWild: false, lap: 0, free: false,
    })
  }
  for (const r of runners) r.once = new Uint8Array(slots)

  return {
    t: 0, rules, graph, plain, board, events: log ? [] : null, runners, order: runners.slice(), originals: runners.slice(), buildings, pieces, pieceHelp,
    globals, ears, perLaunch: new Uint16Array(slots), twins: 0, broken: 0, graves: state.graves ?? 0, kinds, total: runners.length, coins: state.coins, sum: 0, mult: 0,
    scoring: false, dice, lost: [], rerollsLeft: state.rerollsLeft, rerollsUsed: state.rerollsUsed,
    lastLaunch: state.launchesLeft <= 1, maxRunners: RUN.maxRunners,
  }
}

// ───────── Дорога ─────────

function ride(w: World) {
  for (w.t = 0; ; w.t++) {
    let left = false
    // Двойники вставляются в этот же список и едут со следующих тактов.
    for (let k = 0; k < w.order.length; k++) {
      const r = w.order[k]!
      if (r.state > MOVING) continue
      left = true
      if (w.t < r.freeAt) {
        if (r.of !== null && w.t === r.freeAt - 1 && r.born < w.t) settle(w, r)
        continue
      }
      if (r.state === PENDING) depart(w, r)
      else move(w, r)
    }
    if (!left) break
  }
}

function depart(w: World, r: Runner) {
  r.state = MOVING
  if (w.events) emit(w, { t: w.t, e: 'depart', runner: r.id, die: r.die!.id, kind: r.kind, pips: r.pips, points: r.points, range: r.range })
  if (r.effects.on.depart) fireAll(w, r.owner, 'depart', context(r))
  fireGlobals(w, 'depart', r)
  r.departPips = r.pips
  if (r.state !== MOVING) return
  // Из двух ворот кубики выезжают по очереди.
  const gate = w.graph.gates[r.queue % w.graph.gates.length]!
  if (r.range < 1) return stall(w, r, gate)
  enter(w, r, gate, 1)
}

function move(w: World, r: Runner) {
  const g = w.graph, cost = r.free ? 0 : climb(g.land, g.cell[r.node]!, g.cell[r.next]!)
  if (r.range < cost || r.steps >= MAX_STEPS) return stall(w, r, r.node)
  enter(w, r, r.next, cost)
}

function enter(w: World, r: Runner, node: number, cost: number) {
  const g = w.graph, land = g.land, from = r.node, at = g.cell[node]!, cell = land.cells[at]!
  if (from >= 0) {
    const was = land.cells[g.cell[from]!]!
    r.dx = cell[0] - was[0]
    r.dy = cell[1] - was[1]
  }
  r.range -= cost
  r.node = node
  r.steps++
  r.trail.push(node)
  r.jumped = false
  // Поворот: своя улица уходит с клетки в другую сторону. Казна справа от последней клетки.
  const to = g.next[node]!, ahead = to >= 0 ? land.cells[g.cell[to]!]! : null
  const turning = ahead ? ahead[0] - cell[0] !== r.dx || ahead[1] - cell[1] !== r.dy : r.dx !== 1
  if (w.events) {
    emit(w, {
      t: w.t, e: 'move', runner: r.id, from: from >= 0 ? cellAt(w, g.cell[from]!) : null, to: cell, street: w.board.streets[g.street[node]!]!.id,
      range: r.range, turning, slope: r.free ? 0 : cost === 2 ? 1 : cost === 0 ? -1 : 0,
    })
  }

  const piece = g.pieceAt[at]!
  if (piece >= 0) {
    const o = w.pieces[piece]!, ctx = context(r, { turning })
    fireAll(w, o, 'pass', ctx)
    if (o.effects.on.step) fireAll(w, o, 'step', ctx)
    if (turning && o.effects.on.turn) fireAll(w, o, 'turn', ctx)
  }
  hearRoad(w, r, 'step', turning)
  if (turning) hearRoad(w, r, 'turn', turning)

  const { dx, dy } = r
  for (let side = 0; side < 3; side++) {
    if (r.state !== MOVING || r.jumped) break
    const x = cell[0] + (side === 0 ? dy : side === 1 ? -dy : dx), y = cell[1] + (side === 0 ? -dx : side === 1 ? dx : dy)
    if (x < 0 || y < 0 || x >= land.w || y >= land.h) continue
    const b = g.buildingAt[x + y * land.w]!
    if (b >= 0) pass(w, b, r, turning)
  }
  if (r.state !== MOVING) return
  // Малая казна смотрит на грань, с которой кубик уезжает от неё: здания этой клетки уже подействовали. Копий она не считает даже с Кривой короной:
  // иначе копии одной грани давали бы в ней восемь одинаковых, а сами кубики в большой ещё и стрит.
  if (land.small >= 0 && !w.plain && !r.jumped && r.of === null && land.near[at]!.includes(land.small)) {
    r.shown = r.pips
    r.shownWild = r.wild
    if (w.events) emit(w, { t: w.t, e: 'shown', runner: r.id, pips: r.pips, cell })
  }
  settle(w, r)
}

/** Въезд на клетку и поворот слышат вид кубика, амулеты и испытания. */
function hearRoad(w: World, r: Runner, on: 'step' | 'turn', turning: boolean) {
  if (r.effects.on[on]) fireAll(w, r.owner, on, context(r, { turning }))
  if (w.ears[on]) fireGlobals(w, on, r, { turning })
}

/** Клетка отработана: кубик въезжает в казну или выбирает, куда ехать дальше. */
function settle(w: World, r: Runner) {
  const g = w.graph
  if (r.node === g.end) return arrive(w, r)
  r.next = g.next[r.node]!
  const side = g.side[r.node]!
  if (side < 0) return
  const at = g.cell[r.node]!, piece = g.pieceAt[at]!, sign = pieceDef(w.board.pieces[piece]!.def).sign!
  let turned: boolean
  if ('pips' in sign) turned = sign.pips.includes(r.pips)
  else if ('loop' in sign) turned = r.range >= g.sideCost[r.node]!
  else if ('laps' in sign) {
    turned = !w.plain && r.lap + 1 < g.ring!.laps
    r.lap = turned ? r.lap + 1 : 0
    r.free = turned
  }
  else {
    const o = w.pieces[piece]!
    o.charge++
    turned = o.charge % sign.every === 0
  }
  if (turned) r.next = side
  // Указатель игрока на кольце завёл бы кубик в бесконечный даровой круг: с этого поворота клетки снова считаются.
  if (turned && !('laps' in sign)) r.free = false
  if (w.events) emit(w, { t: w.t, e: 'sign', runner: r.id, cell: cellAt(w, at), turned })
}

function stall(w: World, r: Runner, node: number) {
  if (r.node < 0) r.node = node
  r.state = STALLED
  const event: LaunchEvent = { t: w.t, e: 'stall', runner: r.id, cell: cellAt(w, w.graph.cell[node]!), kept: null }
  emit(w, event)
  if (r.effects.on.stall) fireAll(w, r.owner, 'stall', context(r))
  fireGlobals(w, 'stall', r)
  stalledNear(w, r)
  event.kept = r.kept
}

function arrive(w: World, r: Runner) {
  r.state = ARRIVED
  if (r.effects.on.arrive) fireAll(w, r.owner, 'arrive', context(r))
  if (r.die?.faces[r.face]!.gold) gain(w, 1, { by: 'rule' })
  if (w.events) emit(w, { t: w.t, e: 'arrive', runner: r.id, pips: r.pips, points: r.points, pays: paid(w.rules, r) ? r.points : 0 })
  fireGlobals(w, 'arrive', r)
  everyone(w, 'arrive', r)
}

// ───────── Счёт ─────────

/** Зачтёт ли казна очки кубика: испытание может обесценить грань или двойников. */
export const paid = (rules: Rules, r: Runner) => r.pips !== rules.worthlessPips && !(r.of !== null && rules.paleTwins > 0)

function finish(w: World, state: RunState, wantMults: boolean): Launched {
  const home = w.runners.filter((r) => r.state === ARRIVED)
  let points = 0, bestDie = 0
  for (const r of home) if (paid(w.rules, r)) {
    points += r.points
    bestDie = Math.max(bestDie, r.points)
  }
  const hand = home.filter((r) => r.of === null || w.rules.twinsInCombo > 0)
    .map((r) => ({ id: r.id, pips: r.pips, kind: r.kind, wild: r.wild, weight: r.weight }))
  const open = openOf(state.unlocked).combos, two = w.graph.land.small >= 0 && !w.plain, isRun = (def: ComboDef) => 'run' in def.shape
  const made = combosOf(hand, open, w.rules.oneIsSix > 0, w.rules.rowGap > 0)
  // Малая казна помнит грани всех, кто проехал мимо неё, даже если до большой они не добрались. Считает она одинаковые: ни стрит, ни Радуга ей не нужны.
  const shown = w.runners.filter((r) => r.shown && r.of === null).map((r) => ({ id: r.id, pips: r.shown as Pips, kind: r.kind, wild: r.shownWild, weight: r.weight }))
  const worthOf = (def: ComboDef) => (w.rules.comboOnce > 0 && state.usedCombos.includes(def.id) ? 1 : def.mult + def.up * (state.comboLevels[def.id] ?? 0))
  // Стрит при малой казне большая собирает из настоящих граней, джокер заменит в нём одну. Иначе семь единиц у малой казны превращались бы потом в любой ряд.
  const rows = two && hand.filter((h) => h.wild).length > 0 ? combosOf(hand, open, w.rules.oneIsSix > 0, w.rules.rowGap > 0, 1) : made
  const smalls = two ? combosOf(shown, open, w.rules.oneIsSix > 0).filter((m) => !isRun(m.def) && !('kinds' in m.def.shape) && worthOf(m.def) > 1) : []
  const paint = paintSet(w, home)
  const start = { sum: w.sum + points, mult: w.mult + (paint?.add ?? 0) }
  const multOf = ({ def }: { def: ComboDef }, small: { def: ComboDef } | null = null) => tenths(start.mult + worthOf(def) * (small ? worthOf(small.def) : 1))

  // Казна пробует каждую комбинацию вместе с амулетами и берёт лучшую, при равенстве старшую.
  // В Столице одинаковые из малой казны умножаются на стрит большой. Хуже, чем на других землях, не бывает: одну обычную комбинацию большая казна тоже примет.
  w.scoring = true
  let best = made[0]!, bestSmall: Made | null = null, bestTotal = -Infinity
  for (const small of [null, ...smalls]) for (const m of small ? rows : made) {
    // При малой казне большой годится только стрит, которого Ревизор не запретил.
    if (small && m.def.id !== 'scatter' && !(isRun(m.def) && worthOf(m.def) > 1)) continue
    w.sum = start.sum
    w.mult = multOf(m, small)
    score(w, m.def.id, false, small?.def.id)
    const total = worth(w.sum, w.mult)
    if (total >= bestTotal) { best = m; bestSmall = small; bestTotal = total }
  }
  const mults: Partial<Record<ComboId, number>> = {}
  if (wantMults) {
    const dice = state.dice.reduce((n, d) => n + (d.kind === 'double' ? 2 : 1), 0)
    for (const def of COMBOS) if (open.has(def.id) && sizeOf(def) <= dice) {
      // В Столице у строки таблицы стоит её собственный множитель. С нынешней второй половиной и амулетами он менялся бы с каждым перебросом,
      // и строки нельзя было бы сравнить. Произведение и прибавки показывают формула у лотка и дощечки казён.
      if (two) { mults[def.id] = worthOf(def); continue }
      w.sum = start.sum
      w.mult = multOf({ def })
      score(w, def.id, false)
      mults[def.id] = Math.max(1, w.mult)
    }
    // Развилка Столицы обещает две комбинации сразу: «с Каре и Большим стритом». Такая пара нужна ей и тогда, когда сейчас её нет.
    if (two) for (const a of COMBOS) for (const b of COMBOS) if (isRun(b) && ('same' in a.shape || 'house' in a.shape) && open.has(a.id) && open.has(b.id)) {
      w.sum = start.sum
      w.mult = multOf({ def: b }, { def: a })
      score(w, b.id, false, a.id)
      mults[`${a.id}+${b.id}`] = Math.max(1, w.mult)
    }
    // В Каре есть и Сет. Если Сет с Вишнями дороже, казна возьмёт его: игрок, собравший Каре, ничего не теряет.
    const own = { ...mults }
    for (const def of COMBOS) if (own[def.id]) mults[def.id] = Math.max(own[def.id]!, ...insideOf(def).map((id) => own[id] ?? 0))
  }
  w.sum = start.sum
  w.mult = multOf(best, bestSmall)
  emit(w, {
    t: w.t, e: 'combo', combo: best.def.id, runners: best.runners, sum: w.sum, mult: tenths(w.mult - (paint?.add ?? 0)),
    ...(bestSmall ? { small: { combo: bestSmall.def.id, runners: bestSmall.runners, mult: worthOf(bestSmall.def), other: worthOf(best.def) } } : null),
  })
  if (paint) emit(w, { t: w.t, e: 'paintSet', ...paint, mult: w.mult })
  score(w, best.def.id, true, bestSmall?.def.id)
  w.mult = Math.max(1, w.mult)
  const total = Math.max(0, worth(w.sum, w.mult)), { sum, mult } = w
  emit(w, { t: w.t, e: 'total', sum, mult, total, gathered: state.gathered + total, tribute: state.tribute })
  w.scoring = false

  for (const r of w.runners) if (r.burns && r.die && !gone(r)) lose(w, r, 'burn')
  fireGlobals(w, 'launchEnd', null)
  for (const b of w.buildings) if (!b.closed) fireAll(w, b, 'launchEnd', context(null))

  const lost = new Set(w.lost.map((x) => x.die))
  const kept = new Map(w.originals.map((r) => [r.die!.id, r.kept ?? 0]))
  const dice = state.dice.filter((d) => !lost.has(d.id)).map((d) => {
    const now = w.dice.get(d.id)!, k = kept.get(d.id)
    return k === undefined || k === now.kept ? now : { ...now, kept: k }
  })
  return {
    events: (w.events ?? []) as LaunchEvent[], runners: w.runners, combo: best.def.id, ...(bestSmall ? { small: bestSmall.def.id } : null), sum, mult, total, coins: w.coins, dice,
    amulets: state.amulets.map((a, i) => {
      const o = w.globals[i]!
      if (o.charge === a.charge && !o.effects.all.some((e) => e.nth)) return a
      return { ...a, charge: o.charge, ...(o.effects.all.some((e) => e.nth) ? { counters: o.counters } : null) }
    }),
    counters: w.buildings.map((b) => b.counters), acts: w.buildings.map((b) => b.acts), points: w.buildings.map((b) => b.points),
    arrived: home.length, stalled: w.runners.filter((r) => r.state === STALLED).length, bestDie, lost: [...lost], graves: w.graves, mults,
  }
}

/** Самый большой набор одной краски среди доехавших кубиков. Двойники, как и в комбинацию, в него не входят. */
function paintSet(w: World, home: readonly Runner[]) {
  if (w.rules.rain > 0) return null
  let best: { color: (typeof PAINTS)[number]; runners: number[]; add: number } | null = null
  PAINTS.forEach((color, i) => {
    const runners = home.filter((r) => r.paints & (1 << i) && (r.of === null || w.rules.twinsInCombo > 0)).map((r) => r.id)
    const set = PAINT_SETS.findLast((s) => runners.length >= s.count)
    const add = set ? set.mult * (1 + w.rules.paintGain) : 0
    if (add > (best?.add ?? 0)) best = { color, runners, add }
  })
  return best as { color: (typeof PAINTS)[number]; runners: number[]; add: number } | null
}

/** Амулеты считают слева направо. Примерка (`commit` false) ничего не тратит и не пишет в журнал. */
function score(w: World, combo: ComboId, commit: boolean, small: ComboId | null = null) {
  const owners: Owner[] = w.globals
  const events = w.events
  if (!commit) w.events = null
  for (const list of [owners, w.buildings as Owner[]]) for (const o of list) {
    if (!o.effects.on.score || (o.b >= 0 && w.buildings[o.b]!.closed)) continue
    const was = commit ? null : { charge: o.charge, counters: o.counters.slice(), coins: w.coins }
    const { sum, mult } = w
    for (const e of o.effects.on.score) {
      const spent = w.perLaunch[o.slot + e.i]!
      fire(w, o, e, context(null, { combo, small }))
      if (!commit) w.perLaunch[o.slot + e.i] = spent
    }
    if (was) { o.charge = was.charge; o.counters = was.counters; w.coins = was.coins }
    if (commit && (w.sum !== sum || w.mult !== mult)) emit(w, { t: w.t, e: 'scoreStep', source: o.source, sum: w.sum, mult: w.mult })
  }
  w.events = events
}
