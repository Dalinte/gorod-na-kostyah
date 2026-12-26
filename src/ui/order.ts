import type { App } from '../app/contract.ts'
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

/** Слова для хода: «пятёрку» и «вперёд». Особый кубик зовём по имени: важен его вид, а не грань. */
export function moveWords(app: App, move: OrderMove): { die: string; place: string } {
  const run = app.run!, die = run.dice.find((d) => d.id === move.die)!, face = die.faces[run.tray[move.from]!.face]!
  return { die: die.kind === 'bone' ? FACES_WHOM[face.pips]! : dieKind(die.kind).name, place: move.to === 0 ? 'вперёд' : move.to === run.tray.length - 1 ? 'в самый конец' : `на ${PLACES[move.to]} место` }
}
