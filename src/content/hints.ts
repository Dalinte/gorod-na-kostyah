import type { TutorialStep } from '../core/types.ts'

/**
 * Подсказки обычного забега. Их мало: всё важное игрок уже сделал руками в уроках, новые вещи показывают карточки.
 * Каждая появляется один раз, когда без неё легко ошибиться.
 */
export const HINTS: readonly TutorialStep[] = [
  { id: 'hint.stall', when: 'firstStall', at: 'range', text: 'Кубик не доехал. Сократи дорогу.', until: 'closed' },
  { id: 'hint.bend', when: 'bendPays', at: 'bend', hand: { drag: 'bend', to: 'bendTo' }, text: 'Потяни дорогу: выйдет больше.', until: 'bent' },
  { id: 'hint.order', when: 'orderPays', at: 'queue', hand: { drag: 'queue', to: 'queueTo' }, text: 'Переставь: выйдет больше.', until: 'ordered' },
  // Первые города намекает и дальше, но без руки: найти порядок самому это лучший миг игры, а проиграть, не узнав о нём, обидно.
  { id: 'hint.orderDoubles', when: 'orderDoubles', at: 'queue', insists: true, text: 'Попробуй другой порядок: выйдет вдвое больше.', until: 'ordered' },
  { id: 'hint.amulets', when: 'hung', at: 'hooks', text: 'Поменяй амулеты местами: выйдет больше.', until: 'closed' },
  { id: 'hint.bridge', when: 'bridgeTaken', at: 'pieceBox', hand: { drag: 'pieceBox', to: 'bridgeTo' }, text: 'Поставь мост на воду: дорога пройдёт над ней.', until: 'pieceLaid' },
  { id: 'hint.overBridge', when: 'bridgeIdle', at: 'bridgePull', hand: { drag: 'bridgePull', to: 'bridge' }, text: 'Протяни дорогу через мост.', until: 'bridged' },
  { id: 'hint.piece', when: 'pieceTaken', at: 'pieceBox', hand: { drag: 'pieceBox', to: 'street' }, text: 'Положи деталь на дорогу.', until: 'pieceLaid' },
  { id: 'hint.sign', when: 'signLaid', at: 'street', text: 'Протяни от указателя вторую дорогу.', until: 'closed' },
]
