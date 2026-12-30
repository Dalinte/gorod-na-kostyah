import type { App } from '../app/contract.ts'
import { lessonTurn } from '../core/lesson.ts'
import type { RunState } from '../core/types.ts'
import { moved } from './drag.ts'

/** Перенос одного кубика в другое место очереди. */
export interface OrderMove { die: number; from: number; to: number; total: number }

/** Все переносы одного кубика. Соседей местами меняет и перенос назад, и перенос вперёд: берём тот, что вперёд. */
export function* movesOf(dice: readonly number[]): Generator<{ from: number; to: number; order: number[] }> {
  for (let to = 0; to < dice.length; to++) for (let from = 0; from < dice.length; from++) if (from !== to && from !== to - 1) yield { from, to, order: moved(dice, from, to) }
}

let seen: { of: unknown; move: OrderMove | null } | null = null

/** Во сколько раз перенос должен поднять ход, чтобы о нём говорить. В уроке порядок и есть тема, поэтому хватает прибавки поменьше. */
const WORTH = 1.25, TAUGHT = 1.2

/**
 * Самый выгодный перенос, если он поднимает ход хотя бы на четверть. Пробуем каждый кубик на каждое место:
 * восемь кубиков это 49 очередей по 0,3 мс. Ответ помним, пока забег не изменился.
 */
export function bestMove(app: App): OrderMove | null {
  const run = app.run
  // В тумане прогноза нет, и подсказывать ход значило бы его выдать.
  if (!run || run.phase !== 'tray' || app.busy || app.rules().hideForecast) return null
  if (seen?.of === run) return seen.move
  const dice = run.tray.map((t) => t.die), now = app.forecast()?.total ?? 0
  let best: OrderMove | null = null
  for (const { from, to, order } of movesOf(dice)) {
    const total = app.tryOrder(order)
    if (!best || total > best.total) best = { die: dice[from]!, from, to, total }
  }
  const move = best && best.total > now && best.total >= now * (run.lesson ? TAUGHT : WORTH) ? best : null
  seen = { of: run, move }
  return move
}

/** Кубики, которые стоит перебросить: все, кроме самой частой грани. Из равных оставляем крупную. Одинаковых нет: советовать нечего. В уроке нужные грани бывают названы. */
export function spareDice(run: RunState): number[] {
  const lying = run.tray.map((t) => ({ die: t.die, pips: run.dice.find((d) => d.id === t.die)!.faces[t.face]!.pips }))
  const named = lessonTurn(run)?.keep
  if (named) return lying.filter((x) => !named.includes(x.pips)).map((x) => x.die)
  const count = (pips: number) => lying.filter((x) => x.pips === pips).length
  const keep = lying.reduce((best, x) => (count(x.pips) > count(best) || (count(x.pips) === count(best) && x.pips > best) ? x.pips : best), 1)
  return count(keep) > 1 ? lying.filter((x) => x.pips !== keep).map((x) => x.die) : []
}
