// Лоток: бросок, перебросы, очередь и запуск.
import { COMBOS, RUN } from '../content/index.ts'
import { compiled, dieDef } from './defs.ts'
import { ARRIVED, LEFT, paintsOf, STALLED } from './effects.ts'
import { launch, paid, type Launched } from './launch.ts'
import { lessonOf, lessonRoll } from './lesson.ts'
import { lessonOffers, nextOffers, pickAmulets } from './offers.ts'
import { int, makeRng } from './rng.ts'
import { giveReward, paySpared, roundsIn, strike } from './round.ts'
import { rulesNow, rulesOf } from './rules.ts'
import { usual, usualRuns } from './usual.ts'
import { lying, refillDice, roundIsWon, type Draft, type Events, type Handler } from './state.ts'
import type { ComboId, Die, LaunchForecast, Pips, RunState, TrayDie } from './types.ts'

function freeRerolls(die: Die): number {
  let n = 0
  for (const e of compiled(dieDef(die.kind)).on.always ?? []) for (const a of e.actions) if (a.rule === 'freeRerolls') n += a.amount as number
  return n
}

export const roll: Handler<'roll'> = (s, _c, ev) => {
  if (s.phase !== 'build' || roundIsWon(s)) return 'wrongPhase'
  if (s.offers || s.rewards.length) return 'offerWaiting'
  // Порядок очереди остаётся с прошлого запуска, новые кубики встают в конец.
  const known = s.sample.flatMap((q) => s.dice.filter((d) => d.id === q.die))
  const queue = [...known, ...s.dice.filter((d) => !known.includes(d))]
  // Обучение и урок сами говорят, что выпадет: грани ложатся по очереди слева направо.
  // У каждого хода урока свой поток: сколько бы игрок ни перебросил раньше, этот ход не изменится.
  if (s.lesson) s.rng.roll = makeRng(s.seed, `roll-${s.round}-${s.launch}`)
  const first: readonly Pips[] = s.lesson ? lessonRoll(s) : []
  s.tray = queue.map((d, i): TrayDie => ({
    ...(first[i] ? lying(d, first[i]) : { die: d.id, face: int(s.rng.roll, 0, 5) }), freeRerollsLeft: freeRerolls(d),
  }))
  s.phase = 'tray'
  s.rerollsLeft = rulesNow(s).rerolls
  s.rerollsUsed = 0
  ev.push({ e: 'rolled', dice: s.tray, rerolled: [] })
}

export const reroll: Handler<'reroll'> = (s, c, ev) => {
  if (s.phase !== 'tray') return 'wrongPhase'
  const ids = new Set(c.dice)
  if (!ids.size || ids.size !== c.dice.length || c.dice.some((id) => !s.tray.some((q) => q.die === id))) return 'noSuchThing'
  const alone = ids.size === 1 ? s.tray.find((q) => ids.has(q.die))! : null
  const free = alone !== null && alone.freeRerollsLeft > 0
  if (!free && s.rerollsLeft <= 0) return 'noRerolls'
  if (!free) s.rerollsLeft--
  s.rerollsUsed++
  s.tray = s.tray.map((q) => (ids.has(q.die) ? { die: q.die, face: int(s.rng.roll, 0, 5), freeRerollsLeft: q.freeRerollsLeft - (free ? 1 : 0) } : q))
  ev.push({ e: 'rolled', dice: s.tray, rerolled: c.dice })
}

export const order: Handler<'order'> = (s, c) => {
  if (s.phase !== 'tray') return 'wrongPhase'
  const tray = c.dice.flatMap((id) => s.tray.filter((q) => q.die === id))
  if (tray.length !== s.tray.length || new Set(c.dice).size !== c.dice.length) return 'noSuchThing'
  s.tray = tray
}

// ───────── Прогноз ─────────

/** Полный запуск бывает только из лотка. До броска город меряет обычный бросок, см. `usual.ts`. */
const queueOf = (s: RunState) => (s.phase === 'tray' ? s.tray : s.sample)

const done = new WeakMap<RunState, Launched>()
/** Полный запуск с журналом. Прогноз и сам запуск берут один и тот же ответ. */
export function launched(state: RunState): Launched {
  let l = done.get(state)
  if (!l) done.set(state, (l = launch(state, queueOf(state))))
  return l
}
const totals = new WeakMap<RunState, { total: number; stalled: number }>()
/** Только итог, без журнала: в лотке нынешнего броска, на стройке, в лавке и на развилке обычного. */
export function outcome(state: RunState): { total: number; stalled: number } {
  if (state.phase === 'build' || state.phase === 'shop' || state.phase === 'roads') return usual(state)
  let o = totals.get(state)
  if (!o) {
    const { total, stalled } = done.get(state) ?? launch(state, queueOf(state), { quiet: true })
    totals.set(state, (o = { total, stalled }))
  }
  return o
}

/** Настоящий множитель каждой комбинации, на которую хватит кубиков: с улучшениями, амулетами, домами и краской. */
export function multsOf(state: RunState): Partial<Record<ComboId, number>> {
  if (state.phase === 'tray') return launch(state, state.tray, { quiet: true, mults: true }).mults
  const all = usualRuns(state, true).map((l) => l.mults), out: Partial<Record<ComboId, number>> = {}
  for (const id of Object.keys(all[0]!)) out[id] = Math.round((all.reduce((n, m) => n + m[id]!, 0) / all.length) * 10) / 10
  return out
}

export function forecast(state: RunState): LaunchForecast {
  const l = launched(state), rules = rulesOf(state)
  return {
    runners: l.runners.map((r) => ({
      runner: r.id, die: r.die?.id ?? null, fate: r.state === ARRIVED ? 'arrived' : r.state === STALLED ? 'stalled' : r.state === LEFT ? 'left' : 'broken',
      burns: r.burns, paints: paintsOf(r.paints), pips: r.pips, points: r.points, pays: r.state === ARRIVED && paid(rules, r) ? r.points : 0, acts: r.acts,
    })),
    combo: l.combo, ...(l.small ? { small: l.small } : null), sum: l.sum, mult: l.mult, total: l.total, enough: state.gathered + l.total >= state.tribute,
    coins: l.coins - state.coins, events: l.events,
  }
}

// ───────── Запуск ─────────

export function runLaunch(state: RunState, s: Draft, ev: Events) {
  const l = launched(state)
  for (const e of l.events) ev.push(e)
  s.dice = l.dice
  s.coins = l.coins
  s.graves = l.graves
  s.amulets = l.amulets
  s.board = { ...s.board, buildings: s.board.buildings.map((b, i) => (same(b.counters, l.counters[i]!) ? b : { ...b, counters: l.counters[i]! })) }
  const lastActs: Record<number, number> = {}, byBuilding = { ...s.stats.byBuilding }
  s.board.buildings.forEach((b, i) => {
    lastActs[b.id] = l.acts[i]!
    const was = byBuilding[b.id]
    byBuilding[b.id] = { acts: (was?.acts ?? 0) + l.acts[i]!, points: (was?.points ?? 0) + l.points[i]! }
  })
  s.lastActs = lastActs
  s.usedCombos = [...new Set([...s.usedCombos, l.combo, ...(l.small ? [l.small] : [])])]
  s.gathered += l.total
  s.launchesLeft--
  s.sample = s.tray.filter((q) => l.dice.some((d) => d.id === q.die))
  s.tray = []
  refillDice(s, ev)

  const won = roundIsWon(s)
  s.stats = {
    bestLaunch: Math.max(s.stats.bestLaunch, l.total), totalScore: s.stats.totalScore + l.total, launches: s.stats.launches + 1,
    arrived: s.stats.arrived + l.arrived, bestDie: Math.max(s.stats.bestDie, l.bestDie), mostArrived: Math.max(s.stats.mostArrived, l.arrived),
    roundsWon: s.stats.roundsWon + (won ? 1 : 0), byBuilding,
  }
  if (won) {
    ev.push({ e: 'roundWon', round: s.round, launchesSpared: s.launchesLeft })
    if (s.round >= roundsIn(s)) {
      s.phase = 'won'
      ev.push({ e: 'runWon' })
      return
    }
    // В уроке монеты есть, только если за раундом лавка.
    if (!s.lesson || lessonOf(s)?.shops?.[s.round - 1]) paySpared(s, ev)
  } else if (s.launchesLeft <= 0) {
    s.phase = 'lost'
    ev.push({ e: 'runLost', missing: s.tribute - s.gathered })
    return
  }
  s.phase = 'build'
  s.offerRefreshes = 0
  payPrize(s, ev, l.combo)
  // Редкую комбинацию могла собрать и малая казна.
  if (l.small) payPrize(s, ev, l.small)
  if (s.lesson) {
    // Раунд собран: лишних карт не будет, дальше лавка или следующий раунд.
    if (won) return
    s.launch++
    lessonOffers(s, ev)
    return
  }
  if (won) {
    // Каждый лишний ход приносит свою карту сразу. Карта первого хода ждёт следующего раунда.
    s.closedBuilding = null
    nextOffers(s, ev, s.launchesLeft)
  } else {
    s.launch++
    strike(s, ev)
    nextOffers(s, ev, 1)
  }
}
/** Редкая комбинация приносит приз: монеты сразу, амулет на выбор. В уроке столько кубиков не бывает. */
function payPrize(s: Draft, ev: Events, combo: ComboId) {
  const { prize } = COMBOS.find((c) => c.id === combo)!
  if (!prize || s.lesson) return
  if (prize.coins) {
    s.coins += prize.coins
    ev.push({ e: 'money', coins: prize.coins, why: 'combo' })
  }
  if (prize.amulets) giveReward(s, ev, { kind: 'amulet', options: pickAmulets(s, s.rng.shop, prize.amulets), combo })
}
const same = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((x, i) => x === b[i])

/** Бросок, на котором считается прогноз до первого запуска. */
export const firstSample = (dice: readonly Die[]): TrayDie[] => dice.map((d, i) => lying(d, RUN.sampleRoll[i % RUN.sampleRoll.length]!))
