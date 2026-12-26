import type { DeskItem, ProfileState, RunState, ServiceId } from '../core/types.ts'
import { BASE_RULES, RUN } from '../content/index.ts'

// Что стоит на столе и кто за прилавком. Считается только из забега и профиля:
// перезагрузка посреди обучения показывает ровно тот же стол.

/** Сколько предложений обучающего забега игрок уже разобрал. В каждом раунде их три: остаток приходит разом, когда дань собрана. */
export function cardsDone(run: RunState): number {
  const waiting = run.offers ? 1 : 0, won = run.gathered >= run.tribute
  const here = won ? BASE_RULES.picks - waiting - (run.offers ? run.picksLeft : 0) : run.launch - 1 - waiting
  return (run.round - 1) * BASE_RULES.picks + Math.max(0, here)
}

const ALL: ReadonlySet<DeskItem> = new Set(['board', 'rounds', 'offers', 'stones', 'undo', 'pace', 'range', 'coins', 'hooks', 'trial'])

/** В обучении предмет приезжает, когда понадобился. В обычном забеге всё на месте с первой минуты. */
export function onDesk(run: RunState): ReadonlySet<DeskItem> {
  if (!run.tutorial) return ALL
  const launches = run.stats.launches, cards = cardsDone(run), shop = run.round > 1 || run.phase === 'shop'
  const when: Record<DeskItem, boolean> = {
    board: launches > 0 || run.phase === 'tray',
    rounds: launches > 0,
    offers: launches > 0,
    stones: launches > 0,
    undo: cards > 0,
    pace: launches > 1 || (launches > 0 && run.phase === 'tray'),
    range: cards > 1,
    // Рынок может принести монеты раньше лавки.
    coins: shop || run.coins !== RUN.startCoins,
    hooks: shop,
    trial: run.round > 2 || (run.round === 2 && run.phase === 'shop'),
  }
  return new Set([...ALL].filter((item) => when[item]))
}

/** Место мастера за прилавком. */
const COUNTER: readonly ServiceId[] = ['architect', 'engraver', 'mason', 'wax', 'joiner', 'buyer']
/** Лавки первых двух забегов подряд: кто приходит в каждой. */
const VISITS: readonly (readonly ServiceId[])[] = [['architect'], ['mason', 'engraver'], ['wax'], ['joiner'], ['buyer']]
/** Столько лавок в обучающем забеге: после третьего раунда сразу победа. */
const LESSONS = 2

/** Кто стоит за прилавком и кто из них пришёл впервые. С третьего забега и без обучения все на месте. */
export function mastersOf(run: RunState, profile: ProfileState): { here: readonly ServiceId[]; fresh: readonly ServiceId[] } {
  const before = run.tutorial ? 0 : profile.tutorial === 'done' && profile.runs === 1 ? LESSONS : null
  if (before === null) return { here: COUNTER, fresh: [] }
  const visit = before + run.round, come = VISITS.slice(0, visit).flat()
  return { here: COUNTER.filter((id) => come.includes(id)), fresh: VISITS[visit - 1] ?? [] }
}
