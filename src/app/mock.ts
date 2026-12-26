/**
 * Временная замена ядра: застывшие состояния для вёрстки, пока настоящее ядро не готово.
 * Адрес страницы: `?mock=tray`, `build`, `start`, `shop`, `roads`, `reward`, `won`, `lost`.
 * Правил здесь нет: бросок случаен, запуск ненастоящий. Удаляется на этапе сборки.
 */
import type {
  ApplyResult, Building, Cell, CoreApi, Die, GameEvent, LaunchEvent, LaunchForecast, Pips, RunState, TrayDie,
} from '../core/types.ts'
import { BASE_RULES, LANDS } from '../content/index.ts'

const die = (id: number, kind: string, engraved = 0): Die => ({
  id, kind, kept: 0,
  faces: (kind === 'loaded' ? [1, 1, 1, 6, 6, 6] : [1, 2, 3, 4, 5, 6]).map((p) => ({ pips: p as Pips, engraved: p === 6 ? engraved : 0 })),
})
const house = (id: number, def: string, cell: Cell, level: 1 | 2 | 3 = 1): Building => ({ id, def, cell, level, counters: [] })
const tray = (dice: readonly Die[], faces: number[]): TrayDie[] => dice.map((d, i) => ({ die: d.id, face: faces[i % faces.length]! - 1, freeRerollsLeft: 0 }))

export function mockState(name: string): RunState {
  const start = name === 'start'
  const land = LANDS.find((l) => l.id === (start ? 'suburb' : 'river'))!
  const dice = start
    ? [1, 2, 3, 4, 5].map((i) => die(i, 'bone', 3))
    : [die(1, 'bone', 7), die(2, 'mirror'), die(3, 'bone', 3), die(4, 'jade'), die(5, 'gold'), die(6, 'glass')]
  const state: RunState = {
    version: 1, seed: 'mock', rng: { roll: [1, 2, 3, 4], offers: [1, 2, 3, 4], shop: [1, 2, 3, 4], roads: [1, 2, 3, 4] },
    land: land.id, step: 0, guilds: ['smith', 'mirror'], unlocked: ['lampSquare'], tutorial: false,
    phase: 'build', round: start ? 1 : 4, road: null, trials: [], nextTrials: ['glaze'],
    tribute: start ? 400 : 15000, gathered: start ? 0 : 6240, launch: start ? 1 : 2, launchesLeft: start ? 3 : 2,
    coins: start ? 4 : 13, stones: start ? 4 : 5, extraRules: start ? {} : { range: 4 },
    dice, tray: tray(dice, [6, 6, 4, 6, 3, 1]), rerollsLeft: 2, rerollsUsed: 0,
    board: start
      ? { streets: [{ id: 'main', cells: land.street }], buildings: [], pieces: [] }
      : {
        streets: [{ id: 'main', cells: [[0, 1], [1, 1], [1, 0], [2, 0], [3, 0], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2], [6, 3], [6, 4], [7, 4]] }],
        buildings: [
          house(11, 'forge', [2, 1], 2), house(12, 'hammer', [0, 2]), house(13, 'mirrorshop', [1, 2]), house(14, 'coalyard', [2, 2]),
          house(15, 'mill', [5, 2]), house(16, 'market', [7, 1]), house(17, 'quench', [5, 3], 3), house(18, 'optician', [7, 3]), house(19, 'bakery', [5, 0]),
        ],
        pieces: [{ def: 'bridge', cell: [4, 1], fixed: true }, { def: 'ramp', cell: [6, 2] }],
      },
    pieceBox: start ? [] : ['bump', 'signLoop'],
    amulets: start ? [] : [{ id: 'horseshoe', charge: 0 }, { id: 'handMirror', charge: 0 }, { id: 'purse', charge: 0 }],
    comboLevels: start ? {} : { four: 1 }, offers: null, picksLeft: 0, offerRefreshes: 0, shop: null, roads: null, rewards: [],
    usedCombos: [], lastActs: {}, closedBuilding: null, sample: tray(dice, [6, 6, 4, 3, 1]), nextId: 40,
    stats: { bestLaunch: 6240, totalScore: 21400, launches: 9, arrived: 61, bestDie: 214, mostArrived: 9, roundsWon: start ? 0 : 3, byBuilding: { 11: { acts: 96, points: 672 }, 17: { acts: 41, points: 1066 } } },
  }
  switch (name) {
    case 'tray': return { ...state, phase: 'tray' }
    case 'start': return { ...state, picksLeft: 2, offers: [{ kind: 'building', def: 'forge', level: 1 }, { kind: 'building', def: 'furnace', level: 1 }, { kind: 'building', def: 'engraver', level: 1 }] }
    case 'shop': return { ...state, phase: 'shop', shop: { servicesUsed: ['mason'], refreshPrice: 1, items: [{ kind: 'amulet', def: 'twine', price: 6, sold: false }, { kind: 'amulet', def: 'mirrorKey', price: 8, sold: false }, { kind: 'die', def: 'lead', price: 5, sold: false }, { kind: 'decree', combo: 'house', price: 4, sold: true }] } }
    case 'roads': return { ...state, phase: 'roads', roads: ['quiet', 'jewellers'] }
    case 'reward': return { ...state, rewards: [{ kind: 'amulet', options: ['sleighBells', 'flint', 'candleEnd'] }] }
    case 'won': return { ...state, phase: 'won', gathered: 34120, tribute: 32000 }
    case 'lost': return { ...state, phase: 'lost', gathered: 14660, launchesLeft: 0 }
    default: return { ...state, picksLeft: 2, offers: [{ kind: 'building', def: 'tavern', level: 1 }, { kind: 'die', def: 'glass' }, { kind: 'piece', def: 'signEven' }] }
  }
}

/** Ненастоящий запуск: кубики проезжают главную улицу, соседние здания добавляют по 4 очка. */
function ride(state: RunState): { events: LaunchEvent[]; forecast: LaunchForecast } {
  const events: LaunchEvent[] = []
  const street = state.board.streets[0]!.cells
  const near = (c: Cell) => state.board.buildings.filter((b) => Math.abs(b.cell[0] - c[0]) + Math.abs(b.cell[1] - c[1]) === 1)
  const runners = state.tray.map((t, runner) => {
    const d = state.dice.find((x) => x.id === t.die)!, f = d.faces[t.face]!
    let points = f.pips + f.engraved, acts = 0
    const at = runner * 2
    events.push({ t: at, e: 'depart', runner, die: d.id, kind: d.kind, pips: f.pips, points, range: 22 })
    street.forEach((to, i) => {
      events.push({ t: at + i, e: 'move', runner, from: street[i - 1] ?? null, to, street: 'main', range: 21 - i, turning: false, slope: 0 })
      for (const b of near(to)) {
        events.push({ t: at + i, e: 'act', building: b.id, runner, cell: to }, { t: at + i, e: 'points', runner, from: points, to: points + 4, source: { by: 'building', id: b.id } })
        points += 4; acts++
      }
    })
    events.push({ t: at + street.length - 1, e: 'arrive', runner, pips: f.pips, points })
    return { runner, die: d.id, fate: 'arrived' as const, burns: false, paints: [], pips: f.pips, points, acts }
  })
  events.sort((a, b) => a.t - b.t)
  const t = events.at(-1)!.t + 1, sum = runners.reduce((s, r) => s + r.points, 0), total = sum * 6
  events.push(
    { t, e: 'combo', combo: 'three', runners: [0, 1, 3], sum, mult: 4 },
    { t, e: 'scoreStep', source: { by: 'amulet', index: 0 }, sum, mult: 6 },
    { t, e: 'total', sum, mult: 6, total, gathered: state.gathered + total, tribute: state.tribute },
  )
  return { events, forecast: { runners, combo: 'three', sum, mult: 6, total, enough: state.gathered + total >= state.tribute, coins: 1, events } }
}

export const mockCore: CoreApi = {
  newRun: () => ({ state: mockState('start'), events: [] }),
  apply(state, command): ApplyResult {
    const ok = (next: Partial<RunState>, events: GameEvent[] = [], undo: 'keep' | 'clear' = 'keep'): ApplyResult => ({ ok: true, state: { ...state, ...next }, events, undo })
    const roll = (ids: readonly number[]) => state.tray.map((t) => (ids.includes(t.die) ? { ...t, face: Math.floor(Math.random() * 6) } : t))
    switch (command.type) {
      case 'roll': { const next = roll(state.dice.map((d) => d.id)); return ok({ phase: 'tray', tray: next, rerollsLeft: 2, offers: null, picksLeft: 0 }, [{ e: 'rolled', dice: next, rerolled: next.map((t) => t.die) }], 'clear') }
      case 'reroll': { if (!state.rerollsLeft) return { ok: false, refusal: 'noRerolls' }; const next = roll(command.dice); return ok({ tray: next, rerollsLeft: state.rerollsLeft - 1 }, [{ e: 'rolled', dice: next, rerolled: command.dice }], 'clear') }
      case 'order': return ok({ tray: command.dice.map((id) => state.tray.find((t) => t.die === id)!) })
      case 'launch': { const r = ride(state); return ok({ ...mockState('build'), dice: state.dice, tray: state.tray, gathered: state.gathered + r.forecast.total }, r.events, 'clear') }
      case 'orderAmulets': return ok({ amulets: command.order.map((i) => state.amulets[i]!) })
      case 'sellAmulet': return ok({ amulets: state.amulets.filter((_, i) => i !== command.index), coins: state.coins + 2 })
      case 'skipOffer': return ok({ offers: null, picksLeft: 0, coins: state.coins + 1 })
      case 'buy': return ok({ coins: state.coins - 4, shop: { ...state.shop!, items: state.shop!.items.map((x, i) => (i === command.item ? { ...x, sold: true } : x)) } })
      default: return { ok: false, refusal: 'wrongPhase' }
    }
  },
  forecast: (state) => ride(state).forecast,
  previewBuild: () => ({ ok: true, touches: [], streetCells: 13, stonesLeft: 3, stalled: 0, before: 1200, after: 1640 }),
  bendStreet: () => null,
  sideStreet: () => null,
  rulesOf: (state) => ({ ...BASE_RULES, range: BASE_RULES.range + (state.extraRules.range ?? 0) }),
  priceOf: (_, what) => (typeof what === 'string' ? 1 : 'item' in what ? 4 : 5),
  applyProfile: (profile) => ({ profile, candles: 0 }),
}
