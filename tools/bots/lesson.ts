// Урок глазами бота: можно ли пройти его с новой вещью, без неё и наугад.
import { LESSONS, WEAK_COMBOS } from '../../src/content/index.ts'
import { core } from '../../src/core/index.ts'
import { makeRng } from '../../src/core/rng.ts'
import type { Command, LessonId, RunState, TutorialMoment } from '../../src/core/types.ts'
import type { App } from '../../src/app/contract.ts'
import { moved } from '../../src/ui/drag.ts'
import { bestMove } from '../../src/ui/order.ts'
import { Game } from './game.ts'
import { Novice } from './novice.ts'
import { Random } from './random.ts'

/** `with`: ученик пользуется новой вещью урока. `without`: умеет всё остальное, но не её. */
export type How = 'with' | 'without' | 'random'

const begin = (lesson: LessonId, attempt: number, seed?: string): RunState => {
  const { state } = core.newRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: '', unlocked: [], lesson, attempt })
  return seed ? { ...state, seed } : state
}

/** Один проход урока. `i` это другие решения того же игрока: сам урок у одной попытки всегда один и тот же. */
export function tryLesson(lesson: LessonId, how: How, i: number, goals?: readonly number[], attempt = 0, seed?: string) {
  Game.still = false
  const g = new Game(begin(lesson, attempt, seed))
  const r = makeRng(`${lesson}-${i}`, how), bot = how === 'random' ? new Random(g, r) : new Novice(g, r, how === 'without' ? lesson : undefined)
  const reach = () => { if (goals && !g.over && g.s.tribute !== goals[g.s.round - 1]) g.s = { ...g.s, tribute: goals[g.s.round - 1]! } }
  /** Сколько собрано после каждого хода, по раундам. */
  const track: number[][] = []
  for (let k = 0; !g.over && k < 400; k++) {
    reach()
    const { round, stats } = g.s
    bot.step()
    if (g.s.stats.launches > stats.launches) (track[round - 1] ??= []).push(g.s.gathered)
  }
  return { won: g.s.phase === 'won', turns: track.map((x) => x.length), track }
}

/**
 * Живые привычки: какие кубики новичок оставляет. Копит самую частую грань, а из равных берёт старшую или младшую;
 * держит обе пары ради Фулл-хауса; гонится за Стритом, если до него один кубик; радуется первой же комбинации и больше не рискует.
 */
export const HABITS = ['high', 'low', 'pairs', 'run', 'content'] as const
export type Habit = (typeof HABITS)[number]

/** Какие места лотка он оставит. */
function kept(habit: Habit, pips: readonly number[]): boolean[] {
  const count = (p: number) => pips.filter((x) => x === p).length, most = Math.max(...pips.map(count))
  if (habit === 'run') for (const from of [1, 2]) {
    const row = pips.map((p, i) => p >= from && p < from + 5 && pips.indexOf(p) === i)
    if (row.filter(Boolean).length > 3) return row
  }
  if (habit === 'pairs' && most < 4) return pips.map((p) => count(p) > 1)
  const even = [...new Set(pips.filter((p) => count(p) === most))].sort((a, b) => a - b), face = habit === 'low' ? even[0] : even.at(-1)
  return pips.map((p) => p === face)
}

const FIELD = Array.from({ length: 35 }, (_, i) => [i % 7, Math.floor(i / 7)] as const)
/** Лучшая стройка уже виденного города: город судят по обычному броску, поэтому от кубиков она не зависит. */
const chosen = new Map<string, Command | null>()

/**
 * Новичок слушает руку: ставит карту на клетку с самым большим числом, тянет дорогу и сводит одинаковые, когда об этом просят.
 * Случайности в нём нет, поэтому урок обязан пройти каждый: иначе игрок сделал всё, о чём просили, и проиграл.
 */
export function listener(lesson: LessonId, habit: Habit, attempt = 0, seed?: string, goals?: readonly number[], buy = 0) {
  let s = begin(lesson, attempt, seed)
  const says = (when: TutorialMoment) => LESSONS.find((l) => l.id === lesson)!.steps.some((x) => x.when === when)
  /** Сколько собрано после каждого хода, по раундам. */
  const track: number[][] = []
  const go = (c: Command) => { const r = core.apply(s, c); if (r.ok) s = r.state; return r.ok }
  const build = (what: string, list: () => Command[]) => {
    const key = JSON.stringify([what, s.board, s.offers, s.amulets, s.round, s.launch])
    if (!chosen.has(key)) {
      let top: { c: Command | null; gain: number } = { c: null, gain: 0 }
      for (const c of list()) { const p = core.previewBuild(s, c), gain = p.ok && !p.stalled ? p.after - p.before : 0; if (gain > top.gain) top = { c, gain } }
      chosen.set(key, top.c)
    }
    const c = chosen.get(key); return !!c && go(c)
  }
  for (let k = 0; k < 300 && s.phase !== 'won' && s.phase !== 'lost'; k++) {
    if (goals) s = { ...s, tribute: goals[s.round - 1]! }
    if (s.phase === 'shop') { if (!s.amulets.length) go({ type: 'buy', item: buy }); go({ type: 'leaveShop' }); continue }
    if (s.phase === 'build') {
      if (s.gathered >= s.tribute) { go({ type: 'openShop' }); continue }
      if (says('bendPays') && !s.offers) build('тянет', () => s.board.streets[0]!.cells.flatMap((grab) => FIELD.flatMap((to): Command[] => { const cells = core.bendStreet(s, 'main', grab, to); return cells ? [{ type: 'pave', street: 'main', cells }] : [] })))
      if (s.offers && !build('ставит', () => s.offers!.flatMap((_, offer) => FIELD.flatMap((at) => (['left', 'right'] as const).map((side): Command => ({ type: 'take', offer, at, side })))))) break
      go({ type: 'roll' }); continue
    }
    const pips = s.tray.map((q) => s.dice.find((d) => d.id === q.die)!.faces[q.face]!.pips), keep = kept(habit, pips), toss = s.tray.filter((_, i) => !keep[i]).map((q) => q.die)
    if (s.rerollsLeft && toss.length && !(habit === 'content' && !WEAK_COMBOS.has(core.forecast(s).combo))) { go({ type: 'reroll', dice: toss }); continue }
    // Рука ведёт кубик за кубиком, пока перестановка заметно поднимает ход.
    const table = () => ({ run: s, busy: false, rules: () => core.rulesOf(s), forecast: () => core.forecast(s), tryOrder: (dice: readonly number[]) => { const r = core.apply(s, { type: 'order', dice }); return r.ok ? core.totalOf(r.state) : 0 } }) as unknown as App
    for (let n = 0; n < 6 && says('orderPays'); n++) { const move = bestMove(table()); if (!move || !go({ type: 'order', dice: moved(s.tray.map((q) => q.die), move.from, move.to) })) break }
    const { round, stats } = s; go({ type: 'launch' })
    ;(track[round - 1] ??= []).push(s.phase === 'won' || s.round === round ? s.gathered : stats.totalScore)
  }
  return { won: s.phase === 'won', turns: track.map((x) => x.length), track }
}

/** `node tools/bots/lesson.ts`: таблица уроков для `docs/BALANCE.md`. */
if (import.meta.main) {
  const N = 40, tries = (l: LessonId, how: How) => Array.from({ length: N }, (_, i) => tryLesson(l, how, i)), pct = (n: number) => `${Math.round((n / N) * 100)}%`
  const share = (l: LessonId, how: How) => pct(tries(l, how).filter((x) => x.won).length)
  console.log('| Урок | Цель | С новой вещью | Третий ход понадобился | Без неё | Наугад |\n|---|---|---|---|---|---|')
  for (const l of LESSONS) console.log(`| ${l.name} | ${l.goals.join(', ')} | ${share(l.id, 'with')} | ${pct(tries(l.id, 'with').filter((x) => x.turns.at(-1) === 3).length)} | ${l.id === 'cards' ? 'это «Наугад»' : share(l.id, 'without')} | ${share(l.id, 'random')} |`)
}
