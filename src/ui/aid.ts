import type { App } from '../app/contract.ts'
import type { RunState } from '../core/types.ts'
import { amulet, building } from './look.ts'

/** Чья заслуга и сколько очков хода его. */
export interface Aid { by: 'building' | 'amulet'; id: string; key: string; name: string; gain: number }

/**
 * Настоящий вклад каждого помощника. Очков, которые он положил на кубик, для этого мало: Зеркальная мастерская
 * привозит копии, Угольный двор усиливает соседей. Поэтому ядро проигрывает ход заново без него.
 * У дома это его доля в итоге: то же число стоит над ним в городе. У амулета то, что пропало бы без него.
 */
export function aidOf(app: App, before: RunState): Aid[] {
  const shares = app.shares(before)
  return [
    ...before.board.buildings.map((b): Aid => ({ by: 'building', id: b.def, key: String(b.id), name: building(b.def).name, gain: shares.get(b.id) ?? 0 })),
    ...before.amulets.map((a): Aid => ({ by: 'amulet', id: a.id, key: a.id, name: amulet(a.id).name, gain: app.loss(before, { amulet: a.id }) })),
  ].filter((x) => x.gain > 0).sort((a, b) => b.gain - a.gain)
}
