// Записи настоящих запусков и состояний для сцены и интерфейса: node tools/fixtures.ts
import { mkdirSync, writeFileSync } from 'node:fs'
import { core } from '../src/core/index.ts'
import { OLD_CITY } from '../src/content/index.ts'
import type {
  Building, Cell, Die, GameEvent, GuildId, LandId, Level, PlacedPiece, RunState, Street, TrayDie,
} from '../src/core/types.ts'

const DIR = 'tests/fixtures'
const ALL = OLD_CITY.map((n) => n.id)

interface Plan {
  land: LandId
  guilds: readonly [GuildId, GuildId]
  round: number
  /** Главная улица, дальше боковые. */
  street: readonly Cell[]
  sides?: readonly Street[]
  pieces?: readonly PlacedPiece[]
  buildings: readonly (readonly [def: string, cell: Cell, level?: Level])[]
  dice: readonly (readonly [kind: string, pips: number, engraved?: number])[]
  amulets: readonly (readonly [id: string, charge?: number])[]
  range?: number
  coins?: number
  stones?: number
  gathered?: number
  launch?: number
}

/** Город, собранный вручную: начало забега настоящее, остальное подставлено. */
function plan(p: Plan): RunState {
  const { state } = core.newRun({ land: p.land, step: 0, guilds: p.guilds, seed: 'fixture', unlocked: ALL, tutorial: false })
  let id = 100
  const kindFaces: Record<string, number[]> = { loaded: [1, 1, 1, 6, 6, 6] }
  const dice: Die[] = p.dice.map(([kind, pips, engraved]) => ({
    id: id++, kind, kept: 0,
    faces: (kindFaces[kind] ?? [1, 2, 3, 4, 5, 6]).map((x) => ({ pips: x as 1, engraved: x === pips ? engraved ?? 0 : 0 })),
  }))
  const tray: TrayDie[] = dice.map((d, i) => ({ die: d.id, face: d.faces.findIndex((f) => f.pips === p.dice[i]![1]), freeRerollsLeft: 0 }))
  const buildings: Building[] = p.buildings.map(([def, cell, level]) => ({ id: id++, def, cell, level: level ?? 1, counters: [] }))
  const launch = p.launch ?? 1
  return {
    ...state, round: p.round, phase: 'tray', offers: null, picksLeft: 0, rewards: [], launch, launchesLeft: 4 - launch, gathered: p.gathered ?? 0,
    tribute: { suburb: [400, 1350, 3000], river: [1300, 4300, 8500, 15000, 22000, 32000], hill: [1900, 6000, 10500, 18000, 27000, 40000] }[p.land as 'hill']![p.round - 1]!,
    extraRules: p.range ? { range: p.range } : {}, coins: p.coins ?? 6, stones: p.stones ?? 2, dice, tray, sample: tray,
    rerollsLeft: 0, rerollsUsed: 2, amulets: p.amulets.map(([a, charge]) => ({ id: a, charge: charge ?? 0 })),
    board: {
      streets: [{ id: 'main', cells: p.street }, ...(p.sides ?? [])], buildings,
      pieces: [...state.board.pieces, ...(p.pieces ?? [])],
    },
    nextId: id, stats: { ...state.stats, launches: (p.round - 1) * 2 + launch - 1, roundsWon: p.round - 1 },
  }
}

const save = (name: string, data: unknown) => writeFileSync(`${DIR}/${name}.json`, JSON.stringify(data) + '\n')

function record(name: string, before: RunState) {
  const r = core.apply(before, { type: 'launch' })
  if (!r.ok) throw new Error(`${name}: ${r.refusal}`)
  save(name, { before, events: r.events, after: r.state })
  const f = core.forecast(before), n = (e: GameEvent['e']) => r.events.filter((x) => x.e === e).length
  console.log(`${name}: итог ${f.total} = ${f.sum} × ${f.mult} (${f.combo}), кубиков ${f.runners.length}, двойников ${n('twin')}, застряло ${n('stall')}, ` +
    `срабатываний ${n('act')}, поворотов на кольцо ${r.events.filter((e) => e.e === 'sign' && e.turned).length}, событий ${r.events.length}`)
  return f
}

mkdirSync(DIR, { recursive: true })

const simple = record('launch-simple', plan({
  land: 'suburb', guilds: ['smith', 'mirror'], round: 1,
  street: [[0, 2], [1, 2], [2, 2], [2, 1], [3, 1], [4, 1], [4, 2], [5, 2], [6, 2]],
  buildings: [['forge', [3, 2]]],
  dice: [['bone', 6], ['bone', 6], ['bone', 4], ['bone', 3], ['bone', 1]],
  amulets: [['horseshoe']],
}))
if (simple.total !== 320) throw new Error(`Пример из GDD даёт ${simple.total}, а должен 320`)

record('launch-rich', plan({
  land: 'hill', guilds: ['smith', 'mirror'], round: 6, range: 5, coins: 9, stones: 3, launch: 2, gathered: 9400,
  street: [[0, 1], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [4, 3], [5, 3], [6, 3], [7, 3], [7, 4], [8, 4]],
  sides: [
    { id: 's1', cells: [[5, 2], [5, 1], [4, 1]], from: [5, 3], into: [3, 1] },
    { id: 's2', cells: [[7, 2], [8, 2], [8, 3]], from: [7, 3], into: [8, 4] },
  ],
  pieces: [{ def: 'signLoop', cell: [5, 3], street: 's1' }, { def: 'square', cell: [3, 2] }, { def: 'ramp', cell: [2, 1] }, { def: 'signTurns', cell: [7, 3], street: 's2' }],
  buildings: [
    ['mirrorshop', [1, 0], 3], ['mirrorshop', [2, 0], 3], ['stable', [1, 2]], ['chapel', [2, 2]], ['forge', [6, 1], 2], ['coalyard', [6, 0]],
    ['furnace', [4, 4], 2], ['belfry', [5, 4]], ['bakery', [6, 4]], ['twinhouse', [3, 3]], ['market', [3, 0], 2], ['tavern', [5, 0], 2],
    ['optician', [7, 1]], ['inn', [8, 1]], ['gallery', [7, 5], 2],
  ],
  dice: [['bone', 6, 3], ['mirror', 2], ['glass', 6], ['wood', 5], ['iron', 4], ['jade', 6, 2], ['lead', 6]],
  amulets: [['horseshoe'], ['handMirror'], ['compass'], ['sleighBells']],
}))

record('launch-crowd', plan({
  land: 'river', guilds: ['mirror', 'road'], round: 6, range: 5, coins: 14, stones: 1, launch: 3, gathered: 21000,
  street: [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2], [6, 3], [6, 4], [7, 4]],
  buildings: [
    ['mirrorshop', [0, 2], 3], ['mirrorshop', [1, 0], 3], ['mirrorshop', [1, 2], 3], ['mirrorshop', [2, 0], 3], ['mirrorshop', [2, 2], 3],
    ['mirrorshop', [3, 2], 3], ['crooked', [3, 0], 3], ['crooked', [5, 2], 3], ['gallery', [5, 0], 2], ['tavern', [7, 1], 2], ['forge', [5, 3], 2], ['optician', [7, 3], 2],
    ['factory', [5, 4], 3],
  ],
  dice: [['bone', 6, 3], ['bone', 6], ['bone', 5], ['double', 6], ['gold', 3], ['loaded', 6], ['bone', 6], ['bone', 2]],
  amulets: [['mirrorKey'], ['handMirror'], ['sleighBells'], ['candleEnd'], ['crookedCrown']],
}))
