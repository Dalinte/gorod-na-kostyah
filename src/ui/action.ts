import type { App, Scene } from '../app/contract.ts'
import type { RunState } from '../core/types.ts'
import { LESSONS, REFUSALS } from '../content/index.ts'

/** Главное действие: что сделает большая кнопка и пробел прямо сейчас. `nod`: оно закрывает подсказку, на экране для этого уже есть «Понятно». */
export interface Action { label: string; run: () => void; wait?: string; glow?: boolean; nod?: true }

const roundDone = (run: RunState) => run.gathered >= run.tribute

/** `nod`: карты ждут за краем стола, пока игрок дочитывает подсказку, и большая кнопка закрывает её. */
export function mainAction(app: App, scene: Scene, nod: (() => void) | null): Action | null {
  const run = app.run
  if (!run) return null
  if (app.busy) return { label: 'Дальше', run: () => scene.skip() }
  // Сначала награда: пока она лежит на столе, пробел не должен увести мимо неё.
  if (run.rewards.length) return null
  if (nod) return { label: 'Дальше', run: nod, nod: true }
  switch (run.phase) {
    case 'tray': return { label: 'Запустить', run: () => void app.send({ type: 'launch' }), glow: !app.rules().hideForecast && !!app.forecast()?.enough }
    case 'build': {
      const shop = roundDone(run), lesson = LESSONS.find((l) => l.id === run.lesson)
      return { label: !shop ? 'Бросить' : lesson && !lesson.shops ? 'Дальше' : 'В лавку', run: () => void app.send({ type: shop ? 'openShop' : 'roll' }), wait: run.offers ? REFUSALS.offerWaiting : undefined }
    }
    case 'shop': return { label: 'Дальше', run: () => void app.send({ type: 'leaveShop' }) }
    default: return null
  }
}
