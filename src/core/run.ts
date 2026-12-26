// Забег: начало и приём команд.
import { RUN } from '../content/index.ts'
import { guildDef, landDef, stepsUpTo } from './defs.ts'
import { nextOffers } from './offers.ts'
import { makeRng } from './rng.ts'
import { startRewards, startRound } from './round.ts'
import { rulesNow, rulesOf } from './rules.ts'
import { draftOf, makeDie, type Draft, type Events } from './state.ts'
import { firstSample, order, reroll, roll, runLaunch } from './tray.ts'
import type { ApplyResult, Command, GameEvent, NewRun, Refusal, RunState } from './types.ts'
import { TUTORIAL_RUN } from '../content/index.ts'

export function newRun(setup: NewRun): { state: RunState; events: readonly GameEvent[] } {
  const land = landDef(setup.land), seed = setup.seed
  const s: Draft = {
    version: 1, seed,
    rng: { roll: makeRng(seed, 'roll'), offers: makeRng(seed, 'offers'), shop: makeRng(seed, 'shop'), roads: makeRng(seed, 'roads') },
    land: setup.land, step: setup.step, guilds: setup.guilds, unlocked: setup.unlocked, tutorial: setup.tutorial,
    phase: 'build', round: 1, road: null, trials: [], nextTrials: [], tribute: 0, gathered: 0, launch: 1, launchesLeft: 0,
    coins: RUN.startCoins, stones: land.stones, extraRules: {}, dice: [], tray: [], rerollsLeft: 0, rerollsUsed: 0,
    board: {
      streets: [{ id: 'main', cells: land.street }], buildings: [],
      pieces: (land.bridges ?? []).map((cell) => ({ def: 'bridge', cell, fixed: true as const })),
    },
    pieceBox: [], amulets: [], comboLevels: {}, offers: null, picksLeft: 0, offerRefreshes: 0, shop: null, roads: null, rewards: [],
    usedCombos: [], lastActs: {}, closedBuilding: null, sample: [], nextId: 1,
    stats: { bestLaunch: 0, totalScore: 0, launches: 0, arrived: 0, bestDie: 0, mostArrived: 0, roundsWon: 0, byBuilding: {} },
  }
  const steps = stepsUpTo(setup.step)
  let count: number = RUN.startDice
  for (const x of steps) { count = x.start?.dice ?? count; s.stones += x.start?.stones ?? 0 }
  // В обучении подарков нет: шестёрка с гравировкой и зеркальный кубик сбили бы первые подсказки.
  const gifts = setup.tutorial ? [] : setup.guilds.map((id) => guildDef(id).gift)
  const special = gifts.flatMap((g) => g.dice ?? [])
  const dice = Array.from({ length: count }, (_, i) => makeDie(s, special[count - 1 - i] ?? 'bone'))
  s.dice = dice.map((d) => ({
    ...d, faces: d.faces.map((f) => ({ ...f, engraved: gifts.reduce((n, g) => n + (g.engrave?.pips === f.pips ? g.engrave.add : 0), 0) })),
  }))
  s.pieceBox = gifts.flatMap((g) => g.pieces ?? [])
  for (const g of gifts) s.stones += g.stones ?? 0
  s.sample = firstSample(s.dice)

  const events: Events = []
  startRound(s, events, 1, null)
  s.rerollsLeft = rulesNow(s).rerolls
  startRewards(s, events)
  nextOffers(s, events, setup.tutorial ? TUTORIAL_RUN.startPicks : RUN.startPicks)
  return { state: s, events }
}

type Handlers = { [T in Command['type']]?: (s: Draft, c: never, ev: Events) => Refusal | void }
const HANDLERS: Handlers = { roll, reroll, order }

/** Команды, которые открывают новую случайность: вернуться за них нельзя. */
const REVEALS: ReadonlySet<Command['type']> = new Set(['roll', 'reroll', 'launch', 'refreshOffers', 'refreshShop', 'openShop', 'leaveShop', 'chooseRoad', 'giveUp'])

export function apply(state: RunState, command: Command): ApplyResult {
  const s = draftOf(state), events: Events = []
  if (command.type === 'launch') {
    if (state.phase !== 'tray') return { ok: false, refusal: 'wrongPhase' }
    runLaunch(state, s, events)
  } else {
    const run = HANDLERS[command.type] as ((s: Draft, c: Command, ev: Events) => Refusal | void) | undefined
    if (!run) return { ok: false, refusal: 'wrongPhase' }
    const refusal = run(s, command, events)
    if (refusal) return { ok: false, refusal }
  }
  // Здание или амулет, который даёт переброс, сразу меняет остаток.
  if (command.type !== 'roll') {
    const more = rulesNow(s).rerolls - rulesOf(state).rerolls
    if (more) s.rerollsLeft = Math.max(0, s.rerollsLeft + more)
  }
  const shown = events.some((e) => e.e === 'offered')
  return { ok: true, state: s, events, undo: shown || REVEALS.has(command.type) ? 'clear' : 'keep' }
}
