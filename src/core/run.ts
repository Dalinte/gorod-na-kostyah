// Забег: начало и приём команд.
import { LANDS, RING_SIGN, RUN } from '../content/index.ts'
import { moveBuilding, razeBuilding, refreshOffers, skipOffer, take } from './build.ts'
import { guildDef, landDef, lessonDef, stepsUpTo } from './defs.ts'
import { setTable } from './lesson.ts'
import { meet, nextOffers } from './offers.ts'
import { makeRng } from './rng.ts'
import { startRewards, startRound } from './round.ts'
import { rulesNow, rulesOf } from './rules.ts'
import { buy, chooseRoad, leaveShop, openShop, orderAmulets, refreshShop, sellAmulet, service, takeReward } from './shop.ts'
import { draftOf, makeDie, type Draft, type Events } from './state.ts'
import { layPiece, liftPiece, pave } from './street.ts'
import { firstSample, order, reroll, roll, runLaunch } from './tray.ts'
import type { ApplyResult, Command, GameEvent, NewRun, Refusal, RunState } from './types.ts'

/** Урок задан целиком: земля, гильдии и зерно каждой попытки. */
function lessonRun(setup: NewRun): NewRun {
  if (!setup.lesson) return setup
  const { seeds } = lessonDef(setup.lesson)
  return { ...setup, land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: seeds[(setup.attempt ?? 0) % seeds.length]!, unlocked: [] }
}

export function newRun(asked: NewRun): { state: RunState; events: readonly GameEvent[] } {
  const setup = lessonRun(asked), lesson = setup.lesson ? lessonDef(setup.lesson) : null
  const land = landDef(setup.land), seed = setup.seed
  const s: Draft = {
    version: 2, seed,
    rng: { roll: makeRng(seed, 'roll'), offers: makeRng(seed, 'offers'), shop: makeRng(seed, 'shop'), roads: makeRng(seed, 'roads') },
    land: setup.land, step: setup.step, guilds: setup.guilds, unlocked: setup.unlocked,
    ...(setup.lesson ? { lesson: setup.lesson } : null), ...(setup.known ? { known: setup.known } : null),
    phase: 'build', round: 1, road: null, trials: [], nextTrials: [], tribute: 0, gathered: 0, launch: 1, launchesLeft: 0,
    coins: lesson ? 0 : RUN.startCoins, extraRules: {}, dice: [], tray: [], rerollsLeft: 0, rerollsUsed: 0,
    board: {
      streets: [
        { id: 'main', cells: land.street }, ...(land.second ? [{ id: 'second', cells: land.second.cells, into: land.second.into }] : []),
        // Кольцо замыкает короткая перемычка: своих клеток у неё нет, она ведёт с поворота прямо на въезд.
        ...(land.ring ? [{ id: RING_SIGN.id, cells: [], from: land.ring.from, into: land.ring.into }] : []),
      ],
      buildings: [],
      pieces: [
        ...(land.bridges ?? []).map((cell) => ({ def: 'bridge', cell, fixed: true as const })),
        ...(land.ring ? [{ def: RING_SIGN.id, cell: land.ring.from, street: RING_SIGN.id, fixed: true as const }] : []),
      ],
    },
    pieceBox: [], amulets: [], comboLevels: {}, offers: null, picksLeft: 0, offerRefreshes: 0, shop: null, roads: null, rewards: [],
    usedCombos: [], lastActs: {}, closedBuilding: null, sample: [], nextId: 1,
    stats: { bestLaunch: 0, totalScore: 0, launches: 0, arrived: 0, bestDie: 0, mostArrived: 0, roundsWon: 0, byBuilding: {} },
  }
  const steps = stepsUpTo(setup.step)
  let count: number = land.dice ?? RUN.startDice, range = 0
  // Сложность отнимает один кубик у любой земли, а не ставит всем четыре.
  for (const x of steps) { count -= RUN.startDice - (x.start?.dice ?? RUN.startDice); range += x.start?.range ?? 0 }
  // В уроках и в Предместье подарков нет: новичок сначала узнаёт сами гильдии.
  const gifts = setup.land === LANDS[0]!.id ? [] : setup.guilds.map((id) => guildDef(id).gift)
  const special = gifts.flatMap((g) => g.dice ?? [])
  const dice = Array.from({ length: count }, (_, i) => makeDie(s, special[count - 1 - i] ?? 'bone'))
  s.dice = dice.map((d) => ({
    ...d, faces: d.faces.map((f) => ({ ...f, engraved: gifts.reduce((n, g) => n + (g.engraveAll ?? 0) + (g.engrave?.pips === f.pips ? g.engrave.add : 0), 0) })),
  }))
  s.pieceBox = gifts.flatMap((g) => g.pieces ?? [])
  for (const g of gifts) range += g.range ?? 0
  if (range) s.extraRules = { range }
  s.sample = firstSample(s.dice)
  if (lesson) setTable(s, lesson)
  meet(s, [...s.dice.map((d) => d.kind), ...s.pieceBox, ...s.board.buildings.map((b) => b.def), ...s.board.pieces.map((p) => p.def)])

  const events: Events = []
  startRound(s, events, 1, null)
  s.rerollsLeft = rulesNow(s).rerolls
  startRewards(s, events)
  if (!lesson) nextOffers(s, events, RUN.startPicks)
  keepStart(s)
  return { state: s, events }
}

/**
 * Сюда вернёт «Переиграть раунд». Это лавка перед раундом: в ней ещё можно купить другое и выбрать другой путь. У первого раунда лавки нет, он начинается с начала.
 * В уроке вернёмся к началу самого раунда: купленное остаётся, учиться покупать второй раз незачем.
 */
function keepStart(s: Draft) {
  s.start = snapshot(s)
  delete s.first
  delete s.again
}
const snapshot = ({ start: _, first: __, again: ___, ...now }: Draft): NonNullable<RunState['start']> => now
/**
 * Раунд заново. Город и полки прежние, а кубики и карты берутся из новых потоков: заученный бросок неинтересен.
 * `first`: игрок понял, что не соберёт, и возвращается к первому ходу. Купленное остаётся, и первые три карты те же: иначе это была бы бесплатная смена карт.
 */
function replay(state: RunState, first: boolean): ApplyResult {
  const start = first ? state.first ?? state.start : state.start, playing = (state.phase === 'build' || state.phase === 'tray') && state.gathered < state.tribute
  if (!start || !(state.phase === 'lost' || (first && playing))) return { ok: false, refusal: 'wrongPhase' }
  const again = (state.again ?? 0) + 1, fresh = (stream: string) => makeRng(state.seed, `${stream}-${state.round}-${again}`)
  // Ходы урока бросают из зерна попытки: берём следующее.
  const seeds: readonly string[] = state.lesson ? lessonDef(state.lesson).seeds : [start.seed], seed = seeds[(seeds.indexOf(start.seed) + again) % seeds.length]!
  const back: RunState = { ...start, seed, start: state.start, ...(state.first && first ? { first: state.first } : null), again, rng: { ...start.rng, roll: fresh('roll'), offers: fresh('offers') } }
  const event: GameEvent = back.shop ? { e: 'shopOpened', shop: back.shop } : { e: 'roundStarted', round: back.round, tribute: back.tribute, trials: back.trials }
  return { ok: true, state: back, events: [event], undo: 'clear' }
}

type Handlers = { [T in Exclude<Command['type'], 'launch' | 'replayRound'>]: (s: Draft, c: never, ev: Events) => Refusal | void }
const giveUp = (s: Draft, _c: Command, ev: Events): Refusal | void => {
  if (s.phase === 'won' || s.phase === 'lost') return 'wrongPhase'
  s.phase = 'lost'
  ev.push({ e: 'runLost', missing: Math.max(0, s.tribute - s.gathered) })
}
const HANDLERS: Handlers = {
  take, skipOffer, refreshOffers, pave, layPiece, liftPiece, moveBuilding, razeBuilding, roll, reroll, order,
  openShop, buy, service, refreshShop, leaveShop, orderAmulets, sellAmulet, chooseRoad, takeReward, giveUp,
}

/** Команды, которые открывают новую случайность: вернуться за них нельзя. */
const REVEALS: ReadonlySet<Command['type']> = new Set(['roll', 'reroll', 'launch', 'refreshOffers', 'refreshShop', 'openShop', 'leaveShop', 'chooseRoad', 'giveUp'])

export function apply(state: RunState, command: Command): ApplyResult {
  if (command.type === 'replayRound') return replay(state, command.from === 'first')
  const s = draftOf(state), events: Events = []
  if (command.type === 'launch') {
    if (state.phase !== 'tray') return { ok: false, refusal: 'wrongPhase' }
    runLaunch(state, s, events)
  } else {
    const run = HANDLERS[command.type] as unknown as ((s: Draft, c: Command, ev: Events) => Refusal | void) | undefined
    if (!run) return { ok: false, refusal: 'wrongPhase' }
    const refusal = run(s, command, events)
    if (refusal) return { ok: false, refusal }
  }
  if (s.lesson ? s.round !== state.round : command.type === 'openShop') keepStart(s)
  else if (s.round !== state.round) s.first = snapshot(s)
  // Здание или амулет, который даёт переброс, сразу меняет остаток.
  if (command.type !== 'roll') {
    const more = rulesNow(s).rerolls - rulesOf(state).rerolls
    if (more) s.rerollsLeft = Math.max(0, s.rerollsLeft + more)
  }
  return { ok: true, state: s, events, undo: REVEALS.has(command.type) ? 'clear' : 'keep' }
}
