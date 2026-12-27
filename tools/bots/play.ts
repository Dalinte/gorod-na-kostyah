// Один забег от начала до конца по заказу. Заказ и ответ это простые данные: они ходят между потоками.
import { OLD_CITY, TUTORIAL_RUN } from '../../src/content/index.ts'
import { makeRng } from '../../src/core/rng.ts'
import type { GuildId, LandId, NodeId } from '../../src/core/types.ts'
import { Brain, CLEVER, MASTER } from './brain.ts'
import { work } from './eye.ts'
import { Game, type Bot, type RoundNote, type Tally } from './game.ts'
import { Novice } from './novice.ts'
import { Random } from './random.ts'

/** `random` ставит наугад, `novice` это ученик: делает то, чему научили уроки. */
export type BotName = 'random' | 'novice' | 'clever' | 'master'
/** Что открыто в старом городе: самое начало, середина пути, всё. */
export type OpenName = 'start' | 'some' | 'all'
export interface Order {
  bot: BotName
  land: LandId
  step: number
  guilds: readonly [GuildId, GuildId]
  seed: string
  open: OpenName
  tutorial?: boolean
  /** Замер: проигранный раунд не кончает забег. */
  measure?: boolean
  /** Дорогу не тянут и домов на неё не ставят: так видно, чего стоит главная механика. */
  still?: boolean
}
export interface Outcome {
  order: Order
  win: boolean
  failed: number | null
  notes: RoundNote[]
  seen: Tally
  took: Tally
  /** `gain`: насколько слабее город без этого предмета, в натуральных логарифмах. */
  buildings: { def: string; level: number; acts: number; points: number; gain: number }[]
  amulets: { def: string; gain: number }[]
  dice: { def: string; gain: number }[]
  pieces: string[]
  decrees: number
  graves: number
  ms: number
  launches: number
  refused: Tally
}

/** Дома, которые обычно горят к первым забегам на Холме: около 50 свечей. */
const SOME: readonly NodeId[] = [
  'lampSquare', 'cheatHouse', 'roadHouse', 'smithLoft', 'mirrorLoft', 'cheatLoft', 'boneCarver', 'iceHouse', 'jeweller', 'antiquary',
  'treasurer', 'signWorkshop', 'roundabout', 'archive', 'riverGate', 'hillGate',
]
export function opened(name: OpenName): readonly NodeId[] {
  return name === 'start' ? ['lampSquare'] : name === 'some' ? SOME : OLD_CITY.map((n) => n.id)
}

export function play(o: Order): Outcome {
  const t = performance.now(), before = work.launches
  Game.still = !!o.still
  const g = new Game({
    land: o.land, step: o.step, guilds: o.tutorial ? [...TUTORIAL_RUN.guilds] as [GuildId, GuildId] : o.guilds,
    seed: o.tutorial ? `${TUTORIAL_RUN.seed}-${o.seed}` : o.seed, unlocked: opened(o.tutorial ? 'start' : o.open), tutorial: !!o.tutorial,
  }, o.measure)
  const r = makeRng(o.seed, 'bot')
  const bot: Bot = o.bot === 'random' ? new Random(g, r) : o.bot === 'novice' ? new Novice(g, r) : new Brain(g, r, o.bot === 'clever' ? CLEVER : MASTER)
  for (let i = 0; !g.over; i++) {
    if (i > 5000) throw new Error(`Забег не кончается: ${JSON.stringify(o)}, ${g.s.phase}, ${JSON.stringify(g.refused)}`)
    bot.step()
  }
  const { s } = g, gain = new Brain(new Game(s), r, CLEVER).weigh(s)
  return {
    order: o, win: s.phase === 'won' && g.failed === null, failed: g.failed, notes: g.notes, seen: g.seen, took: g.took,
    buildings: s.board.buildings.map((b, i) => ({ gain: gain.buildings[i]!, def: b.def, level: b.level, acts: s.stats.byBuilding[b.id]?.acts ?? 0, points: s.stats.byBuilding[b.id]?.points ?? 0 })),
    amulets: s.amulets.map((a, i) => ({ def: a.id, gain: gain.amulets[i]! })), dice: s.dice.map((d, i) => ({ def: d.kind, gain: gain.dice[i]! })), pieces: s.board.pieces.filter((p) => !p.fixed).map((p) => p.def),
    decrees: Object.values(s.comboLevels).reduce<number>((n, x) => n + (x ?? 0), 0), graves: s.graves ?? 0,
    ms: performance.now() - t, launches: work.launches - before, refused: g.refused,
  }
}
