import type { ComboId, RunState } from '../core/types.ts'
import { landDef } from '../core/defs.ts'
import { core } from '../core/index.ts'
import { usualRuns } from '../core/usual.ts'

// С какой комбинацией хватит раунда. Город меряют шестью обычными бросками. Очки остаются те же, меняется множитель:
// так из них же видно, сколько принесёт ход с комбинацией посильнее.

/** С чем: «три хода с Каре». Есть у каждой комбинации, у закрытой тоже. */
export const WITH: Readonly<Record<ComboId, string>> = {
  scatter: 'без комбинации', pair: 'с Парой', twoPairs: 'с Двумя парами', three: 'с Сетом', shortRun: 'с Малым стритом', house: 'с Фулл-хаусом', four: 'с Каре',
  longRun: 'с Большим стритом', rainbow: 'с Радугой', five: 'с Покером', snakes: 'со Всеми единицами', stairs: 'с Королевским стритом', six: 'с Большим покером', seven: 'с Королевским покером', eight: 'с Джекпотом',
  // В Столице казны две, и обычный ход собирает сразу обе комбинации.
  'three+shortRun': 'с Сетом и Малым стритом', 'house+shortRun': 'с Фулл-хаусом и Малым стритом', 'four+shortRun': 'с Каре и Малым стритом',
  'house+longRun': 'с Фулл-хаусом и Большим стритом', 'four+longRun': 'с Каре и Большим стритом',
}
/** Что стоит обещать, от лёгкой к трудной. Тайных и самых редких здесь нет: на них раунд не строят. */
const LADDER: readonly ComboId[] = ['three', 'shortRun', 'house', 'four', 'longRun', 'five']
/** То же для Столицы. Последним двум нужны все восемь кубиков. */
const COURT: readonly ComboId[] = ['three+shortRun', 'house+shortRun', 'four+shortRun', 'house+longRun', 'four+longRun']

const facesOf = (run: RunState) => run.dice.reduce((n, d) => n + (d.kind === 'double' ? 2 : 1), 0)
/** Что выпало в обычном броске: Сет, а когда кубиков семь и больше, Каре. В Столице вместе с ним Малый стрит, а на семи кубиках Сет и Малый стрит. */
const usualCombo = (run: RunState): ComboId => (run.dice.length < 7 ? 'three' : !landDef(run.land).small ? 'four' : facesOf(run) > 7 ? 'four+shortRun' : 'three+shortRun')
/** «Ход с Сетом приносит…» */
export const usualWith = (run: RunState): string => WITH[usualCombo(run)]!

/** Сколько ходов нужно на цель и с какой комбинацией. `combo: null`: раунда не хватит и с самой сильной. */
export interface Need { turns: number; all: number; combo: ComboId | null }

/** Город между раундами: что нужно на эту цель. `worth`: сколько приносит обычный ход. */
export function planner(run: RunState, worth: number): (goal: number) => Need {
  const rolls = usualRuns(run, true), usual = usualCombo(run), all = core.rulesOf(run).launches
  const list = COURT.includes(usual) ? COURT.slice(0, facesOf(run) > 7 ? undefined : -2) : LADDER
  const harder = list.slice(list.indexOf(usual) + 1).filter((id) => rolls[0]!.mults[id])
  // Здания поворачивают грани, и Сет нередко приезжает в казну чем-то посильнее. Меньше обычного хода трудная комбинация не принесёт.
  const turn = (id: ComboId) => rolls.reduce((n, l) => n + Math.max(l.total, l.sum * l.mults[id]!), 0) / rolls.length
  return (goal) => {
    const turns = Math.max(1, Math.ceil(goal / worth))
    return turns <= all ? { turns, all, combo: usual } : { turns: all, all, combo: harder.find((id) => turn(id) * all >= goal) ?? null }
  }
}
