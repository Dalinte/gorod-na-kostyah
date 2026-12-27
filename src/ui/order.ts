import type { App } from '../app/contract.ts'
import type { RunState } from '../core/types.ts'
import { FACES_WHOM, PLACES } from './text.ts'
import { moved } from './drag.ts'
import { dieKind } from './look.ts'

/** Перенос одного кубика в другое место очереди. */
export interface OrderMove { die: number; from: number; to: number; total: number }

let seen: { of: unknown; move: OrderMove | null } | null = null

/**
 * Самый выгодный перенос, если он поднимает запуск хотя бы на четверть. Пробуем каждый кубик на каждое место:
 * восемь кубиков это 49 очередей по 0,3 мс. Ответ помним, пока забег не изменился.
 */
export function bestMove(app: App): OrderMove | null {
  const run = app.run
  // В тумане прогноза нет, и подсказывать ход значило бы его выдать.
  if (!run || run.phase !== 'tray' || app.busy || app.rules().hideForecast) return null
  if (seen?.of === run) return seen.move
  const dice = run.tray.map((t) => t.die), now = app.forecast()?.total ?? 0
  let best: OrderMove | null = null
  for (let to = 0; to < dice.length; to++) for (let from = 0; from < dice.length; from++) {
    // Соседей местами меняет и перенос назад, и перенос вперёд: берём тот, что вперёд.
    if (from === to || from === to - 1) continue
    const total = app.tryOrder(moved(dice, from, to))
    if (!best || total > best.total) best = { die: dice[from]!, from, to, total }
  }
  const move = best && best.total > now && best.total >= now * 1.25 ? best : null
  seen = { of: run, move }
  return move
}

/** Кубики, которые стоит перебросить: все, кроме самой частой грани. Из равных оставляем крупную. Одинаковых нет: советовать нечего. */
export function spareDice(run: RunState): number[] {
  const lying = run.tray.map((t) => ({ die: t.die, pips: run.dice.find((d) => d.id === t.die)!.faces[t.face]!.pips }))
  const count = (pips: number) => lying.filter((x) => x.pips === pips).length
  const keep = lying.reduce((best, x) => (count(x.pips) > count(best) || (count(x.pips) === count(best) && x.pips > best) ? x.pips : best), 1)
  return count(keep) > 1 ? lying.filter((x) => x.pips !== keep).map((x) => x.die) : []
}

/** Слова для хода: «пятёрку» и «вперёд». Особый кубик зовём по имени: важен его вид, а не грань. */
export function moveWords(app: App, move: OrderMove): { die: string; place: string } {
  const run = app.run!, die = run.dice.find((d) => d.id === move.die)!, face = die.faces[run.tray[move.from]!.face]!
  return { die: die.kind === 'bone' ? FACES_WHOM[face.pips]! : dieKind(die.kind).name, place: move.to === 0 ? 'вперёд' : move.to === run.tray.length - 1 ? 'в самый конец' : `на ${PLACES[move.to]} место` }
}
