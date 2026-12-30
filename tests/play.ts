// Помощники тестов: случайный игрок, глубокая заморозка, город из строк.
import { core, hooksFull } from '../src/core/index.ts'
import { makeRng, int, pick, rand, shuffle, type RngState } from '../src/core/rng.ts'
import { graphOf } from '../src/core/board.ts'
import { AMULETS, BUILDINGS, DICE, LANDS, OLD_CITY } from '../src/content/index.ts'
import type { Building, Cell, Command, Die, GuildId, Level, NewRun, PlacedPiece, RunState, Street } from '../src/core/types.ts'

/** Число предмета из таблицы содержимого: тесты проверяют правило, а не сегодняшний баланс. */
export function num(id: string, key: 'a' | 'b' | 'c' = 'a', level: Level = 1): number {
  const v = [...BUILDINGS, ...AMULETS, ...DICE].find((x) => x.id === id)!.num[key]!
  return typeof v === 'number' ? v : v[level - 1]!
}

export const ALL_NODES: readonly string[] = OLD_CITY.map((n) => n.id)
const GUILD: readonly GuildId[] = ['smith', 'mirror', 'cheat', 'road', 'painter', 'monk', 'glass', 'grave']

export function freeze<T>(x: T): T {
  if (x && typeof x === 'object' && !Object.isFrozen(x)) {
    Object.freeze(x)
    for (const v of Object.values(x)) freeze(v)
  }
  return x
}

export function anySetup(r: RngState, seed: string): NewRun {
  const guilds = shuffle(r, GUILD).slice(0, 2) as [GuildId, GuildId]
  return {
    land: pick(r, LANDS).id, step: int(r, 0, 10), guilds, seed,
    unlocked: rand(r) < 0.3 ? ['lampSquare'] : rand(r) < 0.5 ? ALL_NODES : ALL_NODES.filter(() => rand(r) < 0.6),
  }
}

const near = (c: Cell): Cell[] => [[c[0], c[1] - 1], [c[0] + 1, c[1]], [c[0], c[1] + 1], [c[0] - 1, c[1]]]

/** Случайная команда, похожая на законную. Часть из них ядро отвергнет. */
export function anyCommand(r: RngState, s: RunState): Command {
  const land = LANDS.find((l) => l.id === s.land)!
  const cell = (): Cell => {
    const roads = s.board.streets.flatMap((x) => x.cells)
    if (roads.length && rand(r) < 0.35) return pick(r, roads)
    if (roads.length && rand(r) < 0.8) return pick(r, near(pick(r, roads)))
    return [int(r, 0, land.size[0] - 1), int(r, 0, land.size[1] - 1)]
  }
  const side = () => pick(r, ['left', 'right', undefined] as const)
  const die = () => (s.dice.length ? pick(r, s.dice).id : undefined)
  if (s.rewards.length) {
    const reward = s.rewards[0]!
    if (rand(r) < 0.1) return { type: 'takeReward' }
    if (reward.kind === 'upgrade') return s.board.buildings.length ? { type: 'takeReward', building: pick(r, s.board.buildings).id } : { type: 'takeReward' }
    if (reward.kind === 'amulet' && hooksFull(s)) return { type: 'takeReward', amulet: int(r, 0, s.amulets.length - 1) }
    return { type: 'takeReward', option: int(r, 0, 2), swap: rand(r) < 0.5 ? die() : undefined }
  }
  if (s.phase === 'build') {
    const x = rand(r)
    if (x < 0.25) {
      const street = pick(r, s.board.streets)
      if (street.cells.length) {
        const cells = core.bendStreet(s, street.id, pick(r, street.cells), cell())
        if (cells) return { type: 'pave', street: street.id, cells }
      }
    }
    if (x < 0.45 && s.pieceBox.length) {
      const piece = pick(r, s.pieceBox), at = cell()
      const into = cell(), cells = piece.startsWith('sign') ? core.sideStreet(s, at, into) : null
      return { type: 'layPiece', piece, at, ...(cells ? { branch: { cells, into } } : null) }
    }
    if (x < 0.48 && s.board.pieces.length) return { type: 'liftPiece', at: pick(r, s.board.pieces).cell }
    if (x < 0.52 && s.board.buildings.length) return { type: 'moveBuilding', building: pick(r, s.board.buildings).id, to: cell(), side: side() }
    if (x < 0.53 && s.board.buildings.length) return { type: 'razeBuilding', building: pick(r, s.board.buildings).id }
    if (s.offers) {
      if (rand(r) < 0.05) return { type: 'refreshOffers' }
      if (rand(r) < 0.05) return { type: 'skipOffer' }
      const offer = int(r, 0, s.offers.length - 1), o = s.offers[offer]!
      const twin = o.kind === 'building' ? s.board.buildings.find((b) => b.def === o.def) : undefined
      return { type: 'take', offer, at: twin && rand(r) < 0.7 ? twin.cell : cell(), side: side(), swap: s.dice.length >= 6 ? die() : undefined }
    }
    return s.gathered >= s.tribute ? { type: 'openShop' } : { type: 'roll' }
  }
  if (s.phase === 'tray') {
    const x = rand(r)
    if (x < 0.4 && s.rerollsLeft) return { type: 'reroll', dice: s.tray.filter(() => rand(r) < 0.4).map((q) => q.die) }
    if (x < 0.5) return { type: 'order', dice: shuffle(r, s.tray).map((q) => q.die) }
    return { type: 'launch' }
  }
  if (s.phase === 'roads') return { type: 'chooseRoad', index: int(r, 0, 2) }
  const x = rand(r)
  if (x < 0.4) return { type: 'buy', item: int(r, 0, s.shop!.items.length - 1), swap: s.dice.length >= 6 ? die() : undefined, amulet: s.amulets.length ? int(r, 0, s.amulets.length - 1) : undefined }
  if (x < 0.7) {
    const service = pick(r, ['architect', 'engraver', 'mason', 'joiner', 'buyer'] as const)
    const engrave = pick(r, [{ pips: int(r, 1, 6) as 1 }, { points: true as const }, { gold: true as const }])
    return { type: 'service', service, building: s.board.buildings.length ? pick(r, s.board.buildings).id : undefined, die: die(), face: int(r, 0, 5), engrave }
  }
  if (x < 0.75) return { type: 'refreshShop' }
  if (x < 0.8 && s.amulets.length > 1) return { type: 'orderAmulets', order: shuffle(r, s.amulets.map((_, i) => i)) }
  return { type: 'leaveShop' }
}

/** Всё, что в любом состоянии обязано быть правдой. */
export function audit(s: RunState): string | null {
  if (JSON.stringify(JSON.parse(JSON.stringify(s))) !== JSON.stringify(s)) return 'состояние не переживает сохранение'
  if (s.coins < 0 || !Number.isInteger(s.coins)) return `запас: ${s.coins} монет`
  if (s.dice.length < 3 || s.dice.length > 8) return `кубиков ${s.dice.length}`
  if (s.dice.length > core.rulesOf(s).trayMax) return 'кубиков больше, чем мест'
  if (s.dice.some((d) => d.faces.length !== 6 || d.faces.some((f) => f.pips < 1 || f.pips > 6))) return 'грани испорчены'
  const land = LANDS.find((l) => l.id === s.land)!, g = graphOf(s.land, s.board)
  if (!Number.isFinite(g.dist[0]!)) return 'из ворот нет дороги в казну'
  const cells = s.board.buildings.map((b) => String(b.cell))
  if (new Set(cells).size !== cells.length || s.board.buildings.some((b) => g.paved[b.cell[0] + b.cell[1] * land.size[0]])) return 'здание стоит на занятой клетке'
  if (new Set(s.board.pieces.map((p) => String(p.cell))).size !== s.board.pieces.length) return 'две детали на клетке'
  if (!Number.isFinite(s.gathered) || !Number.isFinite(s.tribute)) return 'счёт не число'
  return null
}

/** Случайный забег до конца. Возвращает команды, которые ядро приняло. */
/** `fixed`: что в сборах задано, остальное случайное. */
export function anyRun(seed: string, watch?: (before: RunState, command: Command, after: RunState) => void, cheat = 0, fixed: Partial<NewRun> = {}) {
  const r = makeRng(seed, 'player'), setup = { ...anySetup(r, seed), ...fixed }
  let { state } = core.newRun(setup)
  if (cheat) state = { ...state, coins: 60, extraRules: { range: cheat }, tribute: 1 }
  const taken: Command[] = []
  for (let i = 0; i < 1500 && state.phase !== 'won' && state.phase !== 'lost'; i++) {
    const command = anyCommand(r, state), result = core.apply(state, command)
    if (!result.ok) continue
    taken.push(command)
    watch?.(state, command, result.state)
    state = cheat && result.state.phase === 'build' && result.state.tribute > 1 ? { ...result.state, tribute: 1 } : result.state
  }
  return { setup, state, taken }
}

export interface Town {
  land?: 'suburb' | 'river' | 'hill' | 'harbor' | 'fair' | 'capital'
  street?: readonly Cell[]
  sides?: readonly Street[]
  pieces?: readonly PlacedPiece[]
  buildings?: readonly (readonly [def: string, cell: Cell, level?: Level])[]
  /** Вид и точки, порядок это очередь. */
  dice?: readonly (readonly [kind: string, pips: number, kept?: number])[]
  amulets?: readonly string[]
  range?: number
  more?: Partial<RunState>
}
/** Город перед запуском, собранный вручную. */
export function town(t: Town): RunState {
  const { state } = core.newRun({ land: t.land ?? 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: 'town', unlocked: ALL_NODES })
  let id = 100
  const dice: Die[] = (t.dice ?? [['bone', 6], ['bone', 6], ['bone', 4], ['bone', 3], ['bone', 1]]).map(([kind, , kept]) => ({
    id: id++, kind, kept: kept ?? 0, faces: (kind === 'loaded' ? [1, 1, 1, 6, 6, 6] : [1, 2, 3, 4, 5, 6]).map((pips) => ({ pips: pips as 1, engraved: 0 })),
  }))
  const pips = (t.dice ?? [[0, 6], [0, 6], [0, 4], [0, 3], [0, 1]]).map((d) => d[1])
  const tray = dice.map((d, i) => ({ die: d.id, face: d.faces.findIndex((f) => f.pips === pips[i]), freeRerollsLeft: 0 }))
  const buildings: Building[] = (t.buildings ?? []).map(([def, cell, level]) => ({ id: id++, def, cell, level: level ?? 1, counters: [] }))
  // Клеток столько, чтобы сегодняшний баланс земли не мешал проверять правило: 14 в Предместье, 18 в остальных землях.
  const cells = (state.land === 'suburb' ? 14 : 18) - core.rulesOf(state).range + (t.range ?? 0)
  return {
    ...state, phase: 'tray', offers: null, picksLeft: 0, rewards: [], dice, tray, sample: tray, nextId: id,
    extraRules: { range: cells }, amulets: (t.amulets ?? []).map((a) => ({ id: a, charge: 0 })),
    board: {
      streets: [...(t.street ? [{ id: 'main', cells: t.street }] : state.board.streets), ...(t.sides ?? [])],
      buildings, pieces: [...state.board.pieces, ...(t.pieces ?? [])],
    },
    ...t.more,
  }
}

/** Случайный город со всем, что бывает, но с настоящими улицами: их гнёт само ядро. */
export function anyTown(r: RngState, defs: { buildings: readonly string[]; dice: readonly string[]; amulets: readonly string[]; pieces: readonly string[] }): RunState {
  const land = pick(r, LANDS)
  let s = town({
    land: land.id as 'hill', range: int(r, 0, 12), dice: Array.from({ length: int(r, 1, 8) }, () => [pick(r, defs.dice), pick(r, [1, 6])] as const),
    amulets: shuffle(r, defs.amulets).slice(0, int(r, 0, 6)), more: { graves: int(r, 0, 24), phase: 'build', coins: int(r, 0, 20), rerollsLeft: int(r, 0, 2), launchesLeft: int(r, 1, 3) },
  })
  s = { ...s, dice: s.dice.map((d) => (rand(r) < 0.3 ? { ...d, buried: true as const } : d)), tray: s.tray.map((q) => ({ ...q, face: int(r, 0, 5) })), pieceBox: Array.from({ length: 5 }, () => pick(r, defs.pieces)) }
  const go = (c: Command) => { const x = core.apply(s, c); if (x.ok) s = x.state }
  const cell = (): Cell => [int(r, 0, land.size[0] - 1), int(r, 0, land.size[1] - 1)]
  const road = () => pick(r, s.board.streets.flatMap((x) => x.cells))
  for (let i = int(r, 0, 4); i > 0; i--) {
    const cells = core.bendStreet(s, 'main', pick(r, s.board.streets[0]!.cells), cell())
    if (cells) go({ type: 'pave', street: 'main', cells })
  }
  for (const piece of s.pieceBox) {
    const at = road(), into = road(), cells = piece.startsWith('sign') ? core.sideStreet(s, at, into) : null
    go({ type: 'layPiece', piece, at, ...(cells ? { branch: { cells, into } } : null) })
  }
  const used = new Set<string>()
  for (let i = int(r, 2, 16); i > 0; i--) {
    const def = pick(r, defs.buildings), at = rand(r) < 0.3 ? road() : pick(r, near(road()))
    if (used.has(def)) continue
    used.add(def)
    s = { ...s, offers: [{ kind: 'building', def, level: int(r, 1, 3) as Level }], picksLeft: 0 }
    go({ type: 'take', offer: 0, at })
  }
  return { ...s, phase: 'tray', offers: null }
}
