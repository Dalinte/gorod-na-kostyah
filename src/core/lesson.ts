// Урок это короткая игра в Предместье, где всё известно заранее: город, карты, полка лавки и то, что выпадет на каждом броске.
import { landDef, lessonDef } from './defs.ts'
import type { Draft } from './state.ts'
import type { Building, LessonDef, LessonId, LessonRound, LessonTurn, Pips, Refusal, RunState } from './types.ts'

/** Зерно урока несёт номер его устройства: урок, начатый до переделки, после обновления начнётся заново. */
export const lessonSeed = (id: LessonId) => `${id}-v2`

export const lessonOf = (s: Pick<RunState, 'lesson'>): LessonDef | null => (s.lesson ? lessonDef(s.lesson) : null)
export const lessonRound = (s: Pick<RunState, 'lesson' | 'round'>): LessonRound | null => lessonOf(s)?.rounds[s.round - 1] ?? null
/** Нынешний ход урока. Раунд доигран: это его последний ход. */
export function lessonTurn(s: Pick<RunState, 'lesson' | 'round' | 'launch'>): LessonTurn | null {
  const turns = lessonRound(s)?.turns
  return turns ? turns[Math.min(s.launch, turns.length) - 1]! : null
}

/** Город, с которого начинается раунд урока. */
export function setTable(s: Draft) {
  const town = lessonRound(s)?.town
  if (!town) return
  const buildings = (town.houses ?? []).map(({ def, cell, level }): Building => ({ id: s.nextId++, def, cell, level: level ?? 1, counters: [] }))
  s.board = { streets: [{ id: 'main', cells: town.street ?? landDef(s.land).street }], buildings, pieces: [] }
}

/**
 * Что выпадет на кубике. `thrown`: сколько раз в этом ходу кубики уже бросали. Место кубика в строке не зависит от того,
 * что игрок перебрасывал и как переставлял, поэтому одно и то же решение всегда даёт одно и то же.
 */
export const lessonPips = (s: Draft, die: number, thrown: number): Pips => lessonTurn(s)!.rolls[thrown]![s.dice.findIndex((d) => d.id === die)]!

/** Дорогу в этом раунде урока не двигают. */
export const roadFixed = (s: Pick<RunState, 'lesson' | 'round'>): Refusal | null => (s.lesson && !lessonRound(s)?.bend ? 'roadFixed' : null)
