// Записи настоящих запусков и состояний для сцены и интерфейса: node tools/fixtures.ts
import { mkdirSync, writeFileSync } from 'node:fs'
import { core } from '../src/core/index.ts'
import { makeRng } from '../src/core/rng.ts'
import { LANDS, OLD_CITY } from '../src/content/index.ts'
import type {
  Building, Cell, Command, Die, GameEvent, GuildId, LandId, Level, PlacedPiece, RunState, Street, TrayDie,
} from '../src/core/types.ts'
import { Brain, CLEVER } from './bots/brain.ts'
import { Game } from './bots/game.ts'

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
    tribute: LANDS.find((l) => l.id === p.land)!.tributes[p.round - 1]!,
    extraRules: p.range ? { range: p.range } : {}, coins: p.coins ?? 6, stones: p.stones ?? 2, dice, tray, sample: tray,
    rerollsLeft: 0, rerollsUsed: 2, amulets: p.amulets.map(([a, charge]) => ({ id: a, charge: charge ?? 0 })),
    board: {
      streets: [{ id: 'main', cells: p.street }, ...state.board.streets.slice(1), ...(p.sides ?? [])], buildings,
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
    `осталось ${n('leave')}, вернулось ${n('revive')}, назад ${n('jump')}, срабатываний ${n('act')}, поворотов на кольцо ${r.events.filter((e) => e.e === 'sign' && e.turned).length}, событий ${r.events.length}`)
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

// Вторая волна: две красильни, стекло на один запуск бьётся, последний кубик остаётся на Алтаре, двое ворот.
record('launch-wave2', plan({
  land: 'harbor', guilds: ['painter', 'glass'], round: 5, range: 4, coins: 8, stones: 4, launch: 2, gathered: 7000,
  street: [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2], [7, 2], [8, 2]],
  buildings: [
    ['hermitage', [1, 0]], ['redDye', [2, 0], 2], ['glassworks', [1, 2], 2], ['candleshop', [3, 0]], ['forge', [2, 2]], ['dryer', [3, 2], 2],
    ['palette', [5, 0]], ['annealer', [6, 0]], ['blueDye', [1, 3], 2], ['pattern', [2, 3]], ['chandelier', [3, 3], 2], ['wake', [4, 3]],
    ['altar', [7, 1], 2], ['kaleidoscope', [7, 3]], ['hearse', [8, 3]], ['bottlery', [8, 1]], ['vespers', [7, 0]],
  ],
  dice: [['glass', 6], ['painted', 5], ['bone', 6, 4], ['snowball', 3], ['marble', 6], ['bone', 2]],
  amulets: [['ribbon'], ['brush'], ['glassEye']],
}))

// Редкие события: свинцовый кубик застревает у Постоялого двора, Поворотный круг возвращает назад, Погост хоронит,
// деревянный сгорает от Кузницы, а Склеп возвращает его в лоток.
record('launch-rare', plan({
  land: 'river', guilds: ['grave', 'road'], round: 3, range: -3, coins: 7, stones: 2, launch: 2, gathered: 3000,
  street: [[0, 1], [1, 1], [1, 2], [2, 2], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2], [5, 2], [5, 3], [6, 3], [6, 4], [7, 4]],
  buildings: [['forge', [0, 2], 2], ['turntable', [3, 0]], ['tavern', [6, 0], 2], ['inn', [5, 4], 2], ['graveyard', [7, 3], 2], ['crypt', [2, 0], 2]],
  dice: [['wood', 6], ['lead', 5], ['bone', 6, 3], ['jade', 4], ['bone', 2]],
  amulets: [['skull'], ['horseshoe']],
}))

// ───────── Состояния для экранов: играет простой жадный игрок ─────────

/** Лучшая команда стройки по примерке на прошлом броске. */
function build(s: RunState): Command {
  const land = s.board, cells = new Map<string, Cell>()
  for (const c of land.streets.flatMap((x) => x.cells)) for (const [dx, dy] of [[0, 0], [0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    const at: Cell = [c[0] + dx, c[1] + dy]
    cells.set(String(at), at)
  }
  let best: Command = { type: 'skipOffer' }, gain = 1
  s.offers!.forEach((o, offer) => {
    const commands: Command[] = o.kind === 'building'
      ? [...cells.values()].flatMap((at): Command[] => [{ type: 'take', offer, at, side: 'left' }, { type: 'take', offer, at, side: 'right' }])
      : [{ type: 'take', offer, ...(s.dice.length >= core.rulesOf(s).trayMax ? { swap: s.dice[0]!.id } : null) }]
    for (const c of commands) {
      const p = core.previewBuild(s, c)
      if (!p.ok) continue
      const score = p.after / Math.max(1, p.before) + (o.kind === 'die' ? 0.35 : 0.01) - p.stalled
      if (score > gain) { gain = score; best = c }
    }
  })
  return best
}

/** Держит самую частую грань, остальные перебрасывает. */
function rollOn(s: RunState): Command {
  if (!s.rerollsLeft) return { type: 'launch' }
  const pips = s.tray.map((q) => s.dice.find((d) => d.id === q.die)!.faces[q.face]!.pips)
  const count = (p: number) => pips.filter((x) => x === p).length
  const keep = [...pips].sort((a, b) => count(b) - count(a) || b - a)[0]!
  const dice = s.tray.filter((_, i) => pips[i] !== keep).map((q) => q.die)
  return dice.length ? { type: 'reroll', dice } : { type: 'launch' }
}

function shopping(s: RunState): Command {
  if (s.rewards[0]) {
    if (s.rewards[0].kind === 'upgrade') return { type: 'takeReward', building: s.board.buildings.find((b) => b.level < 3)?.id }
    return s.rewards[0].kind === 'amulet' && s.amulets.length >= core.rulesOf(s).hooks ? { type: 'takeReward' } : { type: 'takeReward', option: 0, swap: s.rewards[0].kind === 'die' && s.dice.length >= core.rulesOf(s).trayMax ? s.dice[0]!.id : undefined }
  }
  const item = s.shop!.items.findIndex((x) => !x.sold && x.price <= s.coins && x.kind === 'amulet' && s.amulets.length < core.rulesOf(s).hooks)
  if (item >= 0) return { type: 'buy', item }
  const poor = s.board.buildings.find((b) => b.level < 3 && core.priceOf(s, { service: 'architect', building: b.id }) <= s.coins)
  return poor && !s.shop!.servicesUsed.includes('architect') ? { type: 'service', service: 'architect', building: poor.id } : { type: 'leaveShop' }
}

function next(s: RunState): Command {
  if (s.rewards.length || s.phase === 'shop') return shopping(s)
  if (s.phase === 'roads') return { type: 'chooseRoad', index: 0 }
  if (s.phase === 'tray') return rollOn(s)
  if (s.offers) return build(s)
  return s.gathered >= s.tribute ? { type: 'openShop' } : { type: 'roll' }
}

const states: Record<string, RunState> = {}
const LIT = ALL.filter((id) => id !== 'jewelBox' && id !== 'diceChest')
const want: Record<string, (s: RunState) => boolean> = {
  start: (s) => s.round === 1 && s.stats.launches === 0 && s.offers !== null,
  tray: (s) => s.phase === 'tray' && s.round === 2 && s.rerollsUsed === 1,
  build: (s) => s.phase === 'build' && s.round === 4 && s.offers !== null && s.board.buildings.length >= 6 && s.amulets.length >= 2,
  shop: (s) => s.phase === 'shop' && s.round === 4 && !s.rewards.length && !s.shop!.servicesUsed.length && !s.shop!.items.some((x) => x.sold),
  roads: (s) => s.phase === 'roads' && s.round === 4,
  reward: (s) => s.phase === 'shop' && s.rewards[0]?.kind === 'amulet' && s.round === 3,
  lost: (s) => s.phase === 'lost' && s.round >= 3,
}
for (let i = 0; i < 60 && Object.keys(states).length < Object.keys(want).length; i++) {
  let { state: s } = core.newRun({ land: 'river', step: 0, guilds: i % 2 ? ['smith', 'mirror'] : ['mirror', 'cheat'], seed: `states-${i}`, unlocked: LIT, tutorial: false })
  for (let k = 0; k < 600; k++) {
    for (const name of Object.keys(want)) if (!states[name] && want[name]!(s)) states[name] = s
    if (s.phase === 'won' || s.phase === 'lost') break
    const r = core.apply(s, next(s))
    if (!r.ok) throw new Error(`Жадный игрок получил отказ: ${r.refusal}, ${JSON.stringify(next(s))}`)
    s = r.state
  }
}
// Победу жадному игроку не вытянуть: её приносит толковый бот.
for (let i = 0; !states.won && i < 12; i++) {
  const g = new Game({ land: 'river', step: 0, guilds: ['smith', 'mirror'], seed: `won-${i}`, unlocked: LIT, tutorial: false }), bot = new Brain(g, makeRng(`won-${i}`, 'bot'), CLEVER)
  for (let k = 0; !g.over && k < 6000; k++) bot.step()
  if (g.s.phase === 'won') states.won = g.s
}
save('states', states)
for (const [name, s] of Object.entries(states)) console.log(`${name}: ${s.land}, раунд ${s.round}, зданий ${s.board.buildings.length}, амулетов ${s.amulets.length}, кубиков ${s.dice.length}`)
const missing = [...Object.keys(want), 'won'].filter((x) => !states[x])
if (missing.length) throw new Error(`Не нашлось состояний: ${missing.join(', ')}`)
