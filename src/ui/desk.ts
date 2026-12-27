import type { DeskItem, LessonDef, ProfileState, RunState, ServiceId } from '../core/types.ts'
import { LESSONS } from '../content/index.ts'

// Что стоит на столе и кто за прилавком. Считается только из забега и профиля:
// перезагрузка посреди урока показывает ровно тот же стол.

const ALL: ReadonlySet<DeskItem> = new Set(['board', 'rounds', 'offers', 'undo', 'pace', 'range', 'coins', 'hooks', 'trial', 'refuse'])
const lessonOf = (run: RunState) => LESSONS.find((l) => l.id === run.lesson)

/** Места для амулетов приезжают вместе с лавкой, где их продают: до неё пустая рейка только сбивает. */
const whole = (l: LessonDef): readonly DeskItem[] => (l.shops ? [...l.desk, 'hooks'] : l.desk)
const shopSeen = (run: RunState) => run.phase === 'shop' || run.round > 1 || run.amulets.length > 0

/** Первый свой город после уроков. Быстрая скорость есть сразу: показ хода уже знаком. Крючки приезжают с лавкой, «Пропустить» во втором раунде, печать перед самим испытанием. */
function firstTown(run: RunState): ReadonlySet<DeskItem> {
  const out = new Set(ALL), near = run.phase === 'shop' && run.nextTrials.length > 0 && (run.round + 1) % 3 === 0
  if (!shopSeen(run)) out.delete('hooks')
  if (run.round < 2) out.delete('refuse')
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

/** Мастера, с которыми игрок знакомится по одному, в том порядке, в каком стоят за прилавком: Зодчий всегда левее Гравёра. */
const MASTERS: readonly ServiceId[] = ['architect', 'engraver', 'mason', 'joiner']
/** Скупщик больше не приходит и стоит только в старых сохранениях: представлять его незачем. */
const COUNTER: readonly ServiceId[] = [...MASTERS, 'buyer']
const mark = (id: ServiceId) => `master:${id}`
/** Кто играл до того, как мастера стали приходить по двое, видел их всех разом: отметок у него нет, а новостью они ему не будут. */
const knowsAll = (profile: ProfileState) => profile.runs > 1 && !MASTERS.some((id) => profile.hints.includes(mark(id)))

/** Кто стоит за прилавком и кого из них игрок видит впервые. Кто пришёл, решает ядро. В сохранениях старее этого правила там все. */
export function mastersOf(run: RunState, profile: ProfileState): { here: readonly ServiceId[]; fresh: readonly ServiceId[] } {
  if (run.lesson || !run.shop) return { here: [], fresh: [] }
  const { services } = run.shop, here = services ? COUNTER.filter((id) => services.includes(id)) : COUNTER
  return { here, fresh: knowsAll(profile) ? [] : here.filter((id) => MASTERS.includes(id) && !profile.hints.includes(mark(id))) }
}
/** Отметки в профиль, когда игрок уходит из лавки: с этими мастерами он знаком. */
export const metMasters = (here: readonly ServiceId[], profile: ProfileState): readonly string[] =>
  (knowsAll(profile) ? MASTERS : here.filter((id) => MASTERS.includes(id))).map(mark).filter((id) => !profile.hints.includes(id))
