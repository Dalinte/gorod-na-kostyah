// Раунд: дань, испытания, развилка, конец забега.
import { ROAD_LEVELS, RUN, TRIALS } from '../content/index.ts'
import { landDef, openOf, roadDef } from './defs.ts'
import { lessonOf, setTable } from './lesson.ts'
import { greets, lessonOffers, meet, nextOffers, pickAmulets, pickDice } from './offers.ts'
import { makeRng, pick } from './rng.ts'
import { strikes } from './props.ts'
import { hooksFull, rulesNow, rulesOf } from './rules.ts'
import { dropStars } from './stars.ts'
import { actOf, isTrialRound, type Draft, type Events } from './state.ts'
import type { Reward, RoadId, RunState, TrialId } from './types.ts'

export const roundsIn = (s: RunState) => goalsOf(s).length

/** Цель каждого раунда без прибавок: у урока она своя. */
const goalsOf = (s: Pick<RunState, 'land' | 'lesson'>): readonly number[] => lessonOf(s)?.rounds.map((r) => r.goal) ?? landDef(s.land).tributes

/** Испытания раунда. Весь список известен зерну с начала забега, поэтому не повторяется. */
export function trialsOf(s: RunState, round: number): readonly TrialId[] {
  if (s.lesson || !isTrialRound(round) || round > roundsIn(s)) return []
  const r = makeRng(s.seed, 'trials'), { trials: here, first } = landDef(s.land), used: TrialId[] = []
  for (let k = 3; ; k += 3) {
    const list = TRIALS.filter((t) => (!here || here.includes(t.id)) && t.fromAct <= actOf(k) && !used.includes(t.id) && (!t.against || strikes(t.against, s.guilds)))
    const now = !list.length ? [] : [first && !used.length ? first : pick(r, list).id]
    used.push(...now)
    if (k === round) return now
  }
}

/** На сколько процентов этот путь поднимает или снижает цель раунда. */
export const roadPct = (road: RoadId, round: number): number => ROAD_LEVELS[roadDef(road).level].tributePct[actOf(round) - 1]!
const tributeFor = (s: Pick<RunState, 'land' | 'lesson'>, round: number, road: RoadId | null, pct: number) => {
  const base = goalsOf(s)[round - 1]!
  // Цель урока стоит между верным решением и неверным: её берём как есть, без округления до десятков.
  if (s.lesson) return base
  return Math.round((base * (100 + pct + (road ? roadPct(road, round) : 0))) / 1000) * 10
}
/** Дань будущего раунда. Испытание прошлого раунда на неё уже не действует. */
export const tributeOf = (s: RunState, round: number, road: RoadId | null): number =>
  tributeFor(s, round, road, rulesOf({ ...s, round, trials: trialsOf(s, round) }).tributePct)

export function startRound(s: Draft, ev: Events, round: number, road: RoadId | null) {
  s.round = round
  s.road = road
  setTable(s)
  if (s.lesson) meet(s, s.board.buildings.map((b) => b.def))
  s.phase = 'build'
  // Испытание, о котором полоса пути уже сказала, не меняется, даже если игра обновилась посреди забега.
  s.trials = isTrialRound(round) && s.nextTrials.length ? s.nextTrials : trialsOf(s, round)
  s.nextTrials = isTrialRound(round) ? [] : trialsOf(s, Math.ceil(round / 3) * 3)
  s.closedBuilding = null
  // Прошлый раунд был собран, а собранному правила испытания не писаны: сначала счёт с нуля, потом правила нового.
  s.gathered = 0
  s.tribute = 1
  const rules = rulesNow(s)
  s.tribute = tributeFor(s, round, road, rules.tributePct)
  s.launch = 1
  s.launchesLeft = rules.launches
  s.usedCombos = []
  s.offerRefreshes = 0
  s.shop = null
  s.roads = null
  greets(s, s.trials)
  dropStars(s)
  ev.push({ e: 'roundStarted', round, tribute: s.tribute, trials: s.trials })
  strike(s, ev)
  if (s.lesson) lessonOffers(s, ev)
  // Перед каждым ходом карта, и перед первым тоже. В начале забега их две, их кладёт `newRun`.
  else if (round > 1) nextOffers(s, ev, 1)
}

/** Плата за сбережённые ходы. Приходит один раз, в миг победы: видно, за что она, и её можно потратить ещё до лавки. */
export function paySpared(s: Draft, ev: Events) {
  if (s.spared) return
  s.spared = true
  const coins = rulesNow(s).spareCoins * s.launchesLeft
  if (!coins) return
  s.coins += coins
  ev.push({ e: 'money', coins, why: 'spare' })
}

/** «Забастовка»: закрывается здание, которое в прошлом запуске сработало чаще всех, при равенстве старшее. */
export function strike(s: Draft, ev: Events) {
  s.closedBuilding = null
  if (rulesNow(s).strikeTop <= 0) return
  let top = 0
  for (const b of s.board.buildings) {
    const n = s.lastActs[b.id] ?? 0
    if (n > top) { top = n; s.closedBuilding = b.id }
  }
  if (s.closedBuilding !== null) ev.push({ e: 'buildingClosed', building: s.closedBuilding })
}

export function giveReward(s: Draft, ev: Events, reward: Reward) {
  const first = !s.rewards.length
  s.rewards = [...s.rewards, reward]
  if (first) settleRewards(s, ev)
  if (!s.rewards.includes(reward)) return
  // Когда места заняты, новых амулетов игрок не увидит: знакомиться с ними он ещё будет.
  if ('options' in reward && !(reward.kind === 'amulet' && hooksFull(s))) meet(s, reward.options)
  if (first) ev.push({ e: 'rewardWaiting', reward })
}

/** Мест для амулета нет, и свои уже улучшены: вместо выбора сразу приходят монеты. */
export function settleRewards(s: Draft, ev: Events) {
  while (s.rewards[0]?.kind === 'amulet' && hooksFull(s) && s.amulets.every((a) => a.level)) {
    const { why } = s.rewards[0]
    s.rewards = s.rewards.slice(1)
    s.coins += RUN.amuletCoins
    ev.push({ e: 'money', coins: RUN.amuletCoins, why: why ?? 'combo' })
  }
}

/** Подарки старого города в самом начале забега. */
export function startRewards(s: Draft, ev: Events) {
  const has = openOf(s.unlocked).features
  if (s.lesson) return
  if (has.has('startDie')) giveReward(s, ev, { kind: 'die', options: pickDice(s, s.rng.offers, 3) })
  if (has.has('startAmulet')) giveReward(s, ev, { kind: 'amulet', options: pickAmulets(s, s.rng.offers, 3) })
}
