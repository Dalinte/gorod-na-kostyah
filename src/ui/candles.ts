import type { ProfileState, RunState } from '../core/types.ts'
import { CANDLES } from '../content/index.ts'

/** За что дают свечи: раунды, испытания, победа, первая победа здесь и прибавка новичку. */
export type CandleWhy = 'round' | 'trial' | 'won' | 'first' | 'start'
export interface CandlePart { why: CandleWhy; add: number; times: number }

/** Из чего сложились свечи забега. Сами свечи считает ядро, здесь тот же счёт по частям: их сумму сверяет тест. */
export function candleParts(p: ProfileState, run: RunState): readonly CandlePart[] {
  if (run.lesson) return []
  const won = run.phase === 'won', rounds = run.stats.roundsWon, trials = Math.floor(rounds / 3), best = p.wins[run.land]
  const parts = ([
    { why: 'round', add: rounds * CANDLES.roundWon, times: rounds }, { why: 'trial', add: trials * CANDLES.trialWon, times: trials },
    { why: 'won', add: won ? CANDLES.runWon : 0, times: 1 }, { why: 'first', add: won && (best === undefined || run.step > best) ? CANDLES.firstWin : 0, times: 1 },
  ] satisfies CandlePart[] as CandlePart[]).filter((x) => x.add > 0)
  // Первый забег приносит не меньше: этого хватает на первую гильдию.
  const lack = p.runs === 0 ? CANDLES.firstRunMin - parts.reduce((n, x) => n + x.add, 0) : 0
  return lack > 0 ? [...parts, { why: 'start', add: lack, times: 1 }] : parts
}
