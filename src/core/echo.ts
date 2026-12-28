// Кого повторяет Дом эха: по нему самому этого не видно, а решает дорога.
import { compiled, buildingDef } from './defs.ts'
import type { LaunchEvent, RunState } from './types.ts'
import { usualRuns } from './usual.ts'

/** Здание повторяет прошлое. */
export const repeats = (def: string): boolean => (compiled(buildingDef(def), 1).on.pass ?? []).some((e) => e.actions.some((a) => a.op === 'repeat'))

/** Сколько раз каждое такое здание повторило каждое другое в этом ходу. */
function count(events: readonly LaunchEvent[], sum: Map<number, Map<number, number>>) {
  const last = new Map<number, number>()
  for (const e of events) {
    if (e.e !== 'act') continue
    if (e.again === 'repeat') {
      const by = last.get(e.runner)
      if (by !== undefined) { const m = sum.get(by) ?? new Map<number, number>(); sum.set(by, m.set(e.building, (m.get(e.building) ?? 0) + 1)) }
    } else last.set(e.runner, e.building)
  }
}

const cache = new WeakMap<object, ReadonlyMap<number, number | null>>()
/**
 * Для каждого такого здания: кого оно повторяет чаще всего. null: повторять некого, перед ним нет зданий.
 * Кубики брошены, тогда по прогнозу этого броска (`events`), иначе по шести обычным.
 */
export function repeated(state: RunState, events?: readonly LaunchEvent[]): ReadonlyMap<number, number | null> {
  const mine = state.board.buildings.filter((b) => repeats(b.def)), key = events ?? state
  if (!mine.length) return new Map()
  let found = cache.get(key)
  if (!found) {
    const sum = new Map<number, Map<number, number>>()
    for (const list of events ? [events] : usualRuns(state, false, false).map((l) => l.events)) count(list, sum)
    cache.set(key, (found = new Map(mine.map((b) => [b.id, [...(sum.get(b.id) ?? [])].sort((a, z) => z[1] - a[1])[0]?.[0] ?? null]))))
  }
  return found
}
