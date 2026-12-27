import type { DeskItem, LessonDef, ProfileState, RunState, ServiceId } from '../core/types.ts'
import { LESSONS } from '../content/index.ts'

// Что стоит на столе и кто за прилавком. Считается только из забега и профиля:
// перезагрузка посреди урока показывает ровно тот же стол.

const ALL: ReadonlySet<DeskItem> = new Set(['board', 'rounds', 'offers', 'undo', 'pace', 'range', 'coins', 'hooks', 'trial', 'refuse'])
const lessonOf = (run: RunState) => LESSONS.find((l) => l.id === run.lesson)

/** Места для амулетов приезжают вместе с лавкой, где их продают: до неё пустая рейка только сбивает. */
const whole = (l: LessonDef): readonly DeskItem[] => (l.shops ? [...l.desk, 'hooks'] : l.desk)
const shopSeen = (run: RunState) => run.phase === 'shop' || run.round > 1 || run.amulets.length > 0

/** Первый свой город после уроков: крючки приезжают с лавкой, скорость во втором раунде, печать перед самим испытанием. */
function firstTown(run: RunState): ReadonlySet<DeskItem> {
  const out = new Set(ALL), near = run.phase === 'shop' && run.nextTrials.length > 0 && (run.round + 1) % 3 === 0
  if (!shopSeen(run)) out.delete('hooks')
  if (run.round < 2) { out.delete('pace'); out.delete('refuse') }
  if (!run.trials.length && !near) out.delete('trial')
  return out
}

/** В уроке на столе только то, что ему нужно, в первом своём городе новое приезжает по одному. Дальше всё на месте с первой минуты. */
export function onDesk(run: RunState, profile: ProfileState): ReadonlySet<DeskItem> {
  const lesson = lessonOf(run)
  return lesson ? new Set(shopSeen(run) ? whole(lesson) : lesson.desk) : profile.runs ? ALL : firstTown(run)
}

/** Что игрок уже видел на столе раньше: остальное въезжает у него на глазах. `lessons`: уроки, которые он прошёл. */
export function familiar(run: RunState, profile: ProfileState): ReadonlySet<DeskItem> {
  const now = LESSONS.findIndex((l) => l.id === run.lesson)
  if (now < 0 && profile.runs > 0) return ALL
  return new Set(LESSONS.filter((l, i) => (now < 0 || i < now) && profile.lessons.includes(l.id)).flatMap(whole))
}

/** У каждого мастера своё место за прилавком. Кто ещё не пришёл, того место пустует: остальные из-за него не сдвигаются. */
export const COUNTER: readonly ServiceId[] = ['architect', 'engraver', 'mason', 'joiner', 'buyer']
/** Лавки подряд, с первого свободного забега: кто приходит в каждой. Первый забег заходит в лавку дважды, остальные приходят во втором. */
const VISITS: readonly (readonly ServiceId[])[] = [['architect'], ['mason'], ['engraver'], ['joiner'], ['buyer']]
const FIRST_RUN = 2

/** Кто стоит за прилавком и кто из них пришёл только сейчас. С третьего забега все на месте сразу, в уроке мастеров нет. */
export function mastersOf(run: RunState, profile: ProfileState, _talk = true): { here: readonly ServiceId[]; fresh: readonly ServiceId[] } {
  if (run.lesson) return { here: [], fresh: [] }
  if (profile.runs > 1) return { here: COUNTER, fresh: [] }
  const visit = profile.runs * FIRST_RUN + run.round, come = VISITS.slice(0, visit).flat()
  return { here: COUNTER.filter((id) => come.includes(id)), fresh: VISITS[visit - 1] ?? [] }
}
