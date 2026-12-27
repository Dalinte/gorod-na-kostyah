// Урок глазами бота: можно ли пройти его с новой вещью, без неё и наугад.
import { LESSONS } from '../../src/content/index.ts'
import { core } from '../../src/core/index.ts'
import { makeRng } from '../../src/core/rng.ts'
import type { LessonId } from '../../src/core/types.ts'
import { Game } from './game.ts'
import { Novice } from './novice.ts'
import { Random } from './random.ts'

/** `with`: ученик пользуется новой вещью урока. `without`: умеет всё остальное, но не её. */
export type How = 'with' | 'without' | 'random'

/** Один проход урока. `i` это другие решения того же игрока: сам урок всегда один и тот же. */
export function tryLesson(lesson: LessonId, how: How, i: number, goals?: readonly number[]) {
  Game.still = false
  const g = new Game(core.newRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: '', unlocked: [], lesson }).state)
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

/** `node tools/bots/lesson.ts`: таблица уроков для `docs/BALANCE.md`. */
if (import.meta.main) {
  const N = 40, tries = (l: LessonId, how: How) => Array.from({ length: N }, (_, i) => tryLesson(l, how, i)), pct = (n: number) => `${Math.round((n / N) * 100)}%`
  const share = (l: LessonId, how: How) => pct(tries(l, how).filter((x) => x.won).length)
  console.log('| Урок | Цель | С новой вещью | Третий ход понадобился | Без неё | Наугад |\n|---|---|---|---|---|---|')
  for (const l of LESSONS) console.log(`| ${l.name} | ${l.goals.join(', ')} | ${share(l.id, 'with')} | ${pct(tries(l.id, 'with').filter((x) => x.turns.at(-1) === 3).length)} | ${l.id === 'cards' ? 'это «Наугад»' : share(l.id, 'without')} | ${share(l.id, 'random')} |`)
}
