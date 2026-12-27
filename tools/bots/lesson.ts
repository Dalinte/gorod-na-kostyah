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
  const g = new Game(core.newRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: '', unlocked: [], tutorial: false, lesson }).state)
  const r = makeRng(`${lesson}-${i}`, how), bot = how === 'random' ? new Random(g, r) : new Novice(g, r, how === 'without' ? lesson : undefined)
  const reach = () => { if (goals && !g.over && g.s.tribute !== goals[g.s.round - 1]) g.s = { ...g.s, tribute: goals[g.s.round - 1]! } }
  for (let k = 0; !g.over && k < 400; k++) { reach(); bot.step() }
  return { won: g.s.phase === 'won', turns: g.notes.map((n) => n.launches), gathered: g.notes.map((n) => n.gathered) }
}

/** `node tools/bots/lesson.ts`: таблица уроков для `docs/BALANCE.md`. */
if (import.meta.main) {
  const N = 40, share = (l: LessonId, how: How) => Math.round(100 * Array.from({ length: N }, (_, i) => tryLesson(l, how, i)).filter((x) => x.won).length / N) + '%'
  console.log('| Урок | Цель | С новой вещью | Без неё | Наугад | Ходов на раунд |\n|---|---|---|---|---|---|')
  for (const l of LESSONS) {
    const turns = Array.from({ length: N }, (_, i) => tryLesson(l.id, 'with', i)).filter((x) => x.won).map((x) => x.turns), mean = l.goals.map((_, k) => (turns.reduce((n, t) => n + t[k]!, 0) / Math.max(1, turns.length)).toFixed(1).replace('.', ','))
    console.log(`| ${l.name} | ${l.goals.join(', ')} | ${share(l.id, 'with')} | ${l.id === 'cards' ? 'это «Наугад»' : share(l.id, 'without')} | ${share(l.id, 'random')} | ${mean.join(' и ')} |`)
  }
}
