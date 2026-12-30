// Один забег от начала до конца по заказу. Заказ и ответ это простые данные: они ходят между потоками.
import { LESSONS, OLD_CITY } from '../../src/content/index.ts'
import { makeRng } from '../../src/core/rng.ts'
import type { GuildId, LandId, NodeId } from '../../src/core/types.ts'
import { Brain, CLEVER, MASTER } from './brain.ts'
import { work } from './eye.ts'
import { Game, type Bot, type RoundNote, type Tally } from './game.ts'
import { Novice } from './novice.ts'
import { Random } from './random.ts'
import { Rule } from './sense.ts'

/** `random` ставит наугад, `novice` это ученик: делает то, чему научили уроки. */
export type BotName = 'random' | 'novice' | 'clever' | 'master'
/** Что открыто в старом городе: самое начало, середина пути, всё. */
export type OpenName = 'start' | 'some' | 'all'
export interface Order {
  bot: BotName
  land: LandId
  guilds: readonly [GuildId, GuildId]
  seed: string
  open: OpenName
  /** Замер: проигранный раунд не кончает забег. */
  measure?: boolean
  /** Чего игроку нельзя: `road` ни тянуть дорогу, ни ставить на неё здания, `hands` только тянуть. Так видно, чего стоит главная механика. */
  ban?: 'road' | 'hands'
  /** Любимое здание ученика: берёт его всегда и улучшает первым. Так видно, не решает ли оно всю игру. */
  love?: string
  /** С этими амулетами забег начинается. Так видно, не решает ли всю игру один амулет или пара. */
  gift?: readonly string[]
  /** Первый забег: игрок знает только то, что было в уроках, и новое приходит по одному. */
  fresh?: boolean
  /** Сколько раз игрок согласен переиграть один и тот же раунд. */
  again?: number
  /** Играет по старой привычке: все решения принимает так, будто у земли нет своего правила. */
  old?: boolean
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
  /** Сколько раундов за забег переиграно. */
  replays: number
}

/** Дома, которые обычно горят к первым забегам на Холме: около 50 свечей. */
const SOME: readonly NodeId[] = [
  'lampSquare', 'changers', 'cheatHouse', 'roadHouse', 'smithLoft', 'mirrorLoft', 'cheatLoft', 'boneCarver', 'iceHouse', 'jeweller', 'antiquary',
  'treasurer', 'signWorkshop', 'roundabout', 'archive', 'riverGate', 'hillGate',
]
export function opened(name: OpenName): readonly NodeId[] {
  return name === 'start' ? ['lampSquare'] : name === 'some' ? SOME : OLD_CITY.map((n) => n.id)
}

/** Всё, что встречается в уроках. */
const TAUGHT: readonly string[] = [...new Set(['bone', ...LESSONS.flatMap((l) => l.rounds.flatMap((r) => [...(r.town?.houses ?? []).map((h) => h.def), ...r.turns.flatMap((t) => t.cards ?? []), ...(r.shop ?? [])]))])]

export function play(o: Order): Outcome {
  const t = performance.now(), before = work.launches
  Game.ban = o.ban ?? null
  Novice.love = o.love ?? null
  Rule.old = !!o.old
  const g = new Game({
    land: o.land, guilds: o.guilds, seed: o.seed, unlocked: opened(o.open), ...(o.fresh ? { known: TAUGHT } : null),
  }, o.measure)
  if (o.gift) g.s = { ...g.s, amulets: o.gift.map((id) => ({ id, charge: 0 })) }
  const r = makeRng(o.seed, 'bot')
  const bot: Bot = o.bot === 'random' ? new Random(g, r) : o.bot === 'novice' ? new Novice(g, r) : new Brain(g, r, o.bot === 'clever' ? CLEVER : MASTER)
  let replays = 0
  const again = () => {
    if (g.s.phase !== 'lost' || (g.s.again ?? 0) >= (o.again ?? 0) || !g.do({ type: 'replayRound' })) return false
    g.failed = null
    return ++replays > 0
  }
  for (let i = 0; !g.over || again(); i++) {
    if (i > 5000) throw new Error(`Забег не кончается: ${JSON.stringify(o)}, ${g.s.phase}, ${JSON.stringify(g.refused)}`)
    bot.step()
  }
  const { s } = g, gain = new Brain(new Game(s), r, CLEVER).weigh(s)
  return {
    order: o, win: s.phase === 'won' && g.failed === null, failed: g.failed, notes: g.notes, seen: g.seen, took: g.took,
    buildings: s.board.buildings.map((b, i) => ({ gain: gain.buildings[i]!, def: b.def, level: b.level, acts: s.stats.byBuilding[b.id]?.acts ?? 0, points: s.stats.byBuilding[b.id]?.points ?? 0 })),
    amulets: s.amulets.map((a, i) => ({ def: a.id, gain: gain.amulets[i]! })), dice: s.dice.map((d, i) => ({ def: d.kind, gain: gain.dice[i]! })), pieces: s.board.pieces.filter((p) => !p.fixed).map((p) => p.def),
    decrees: Object.values(s.comboLevels).reduce<number>((n, x) => n + (x ?? 0), 0), graves: s.graves ?? 0,
    ms: performance.now() - t, launches: work.launches - before, refused: g.refused, replays,
  }
}
