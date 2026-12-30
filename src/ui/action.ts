import type { App, Scene } from '../app/contract.ts'
import type { RunState } from '../core/types.ts'
import { lessonRound } from '../core/lesson.ts'
import { REFUSALS } from '../content/index.ts'
import { onDesk } from './desk.ts'

/** Главное действие: что сделает большая кнопка и пробел прямо сейчас. `wait`: сначала надо сделать другое. `look`: дверь в лавку стоит на месте «Бросить», и у неё свой вид. */
export interface Action { label: string; run: () => void; wait?: string; glow?: boolean; look?: 'shop' }

export const roundDone = (run: RunState) => run.gathered >= run.tribute
/** Урок о лавке без покупки не пройти, а уйти из неё легко одним лишним пробелом. Поэтому сначала покупка. */
export const mustBuy = (run: RunState) => !!run.lesson && !run.amulets.length && !!run.shop?.items.some((i) => !i.sold && i.price <= run.coins)

export function mainAction(app: App, scene: Scene): Action | null {
  const run = app.run
  if (!run) return null
  if (app.busy) return { label: 'Дальше', run: () => scene.skip() }
  // Сначала награда: пока она лежит на столе, пробел не должен увести мимо неё.
  if (run.rewards.length) return null
  switch (run.phase) {
    case 'tray': return { label: 'Запустить', run: () => void app.send({ type: 'launch' }), glow: !app.rules().hideForecast && !!app.forecast()?.enough }
    case 'build': {
      const shop = roundDone(run), door = shop && (!run.lesson || !!lessonRound(run)?.shop)
      return { label: door ? 'В лавку' : shop ? 'Дальше' : 'Бросить', ...(door ? { look: 'shop' as const } : null), run: () => void app.send({ type: shop ? 'openShop' : 'roll' }), wait: run.offers ? (onDesk(run, app.profile).has('refuse') ? REFUSALS.offerWaiting : 'Сначала возьми карту.') : undefined }
    }
    case 'shop': return mustBuy(run) ? null : { label: 'Дальше', run: () => void app.send({ type: 'leaveShop' }) }
    default: return null
  }
}
