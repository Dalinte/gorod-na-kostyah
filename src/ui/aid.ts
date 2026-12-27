import type { App } from '../app/contract.ts'
import type { RunState } from '../core/types.ts'
import { amulet, building } from './look.ts'

/** Чья заслуга: насколько меньше принёс бы ход без этого дома или амулета. */
export interface Aid { by: 'building' | 'amulet'; id: string; key: string; name: string; less: number }

/**
 * Настоящий вклад каждого помощника. Очков, которые он положил на кубик, для этого мало: Зеркальная мастерская
 * привозит копии, Угольный двор усиливает соседей. Поэтому ядро проигрывает ход заново без него.
 */
export function aidOf(app: App, before: RunState): Aid[] {
  return [
    ...before.board.buildings.map((b): Aid => ({ by: 'building', id: b.def, key: String(b.id), name: building(b.def).name, less: app.loss(before, { building: b.id }) })),
    ...before.amulets.map((a): Aid => ({ by: 'amulet', id: a.id, key: a.id, name: amulet(a.id).name, less: app.loss(before, { amulet: a.id }) })),
  ].filter((x) => x.less > 0).sort((a, b) => b.less - a.less)
}
