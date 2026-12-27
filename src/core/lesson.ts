// Урок это короткий забег в Предместье, где дома, дорога, карты, первые броски и полка лавки известны заранее.
import { lessonDef } from './defs.ts'
import type { Draft } from './state.ts'
import type { Building, LessonDef, Pips, Refusal, RunState, Street } from './types.ts'

export const lessonOf = (s: Pick<RunState, 'lesson'>): LessonDef | null => (s.lesson ? lessonDef(s.lesson) : null)

/** Номер хода во всём уроке, с нуля: по нему берутся карты и первый бросок. */
export const lessonTurn = (s: Pick<RunState, 'round' | 'launch'>, l: LessonDef) => (s.round - 1) * l.turns + s.launch - 1

/** Дома и дорога, с которых урок начинается. */
export function setTable(s: Draft, l: LessonDef) {
  const streets: readonly Street[] = l.street ? [{ id: 'main', cells: l.street }] : s.board.streets
  const buildings = (l.houses ?? []).map(({ def, cell, level }): Building => ({ id: s.nextId++, def, cell, level: level ?? 1, counters: [] }))
  s.board = { ...s.board, streets, buildings }
}

/** Первый бросок хода, если урок его задал. */
export function lessonRoll(s: Draft): readonly Pips[] {
  const l = lessonOf(s)
  return l?.rolls?.[lessonTurn(s, l)] ?? []
}

/** Карты, которые урок кладёт перед этим ходом. */
export function lessonCards(s: Draft): readonly string[] {
  const l = lessonOf(s)
  return l?.cards?.[lessonTurn(s, l)] ?? []
}

/** Дорогу в этом уроке ещё не двигают. */
export const roadFixed = (s: RunState): Refusal | null => (lessonOf(s)?.bend === false ? 'roadFixed' : null)
