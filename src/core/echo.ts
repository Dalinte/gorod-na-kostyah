// Кого повторяет Дом эха: по нему самому этого не видно, а решает дорога и грань кубика.
import { compiled, buildingDef } from './defs.ts'
import type { LaunchEvent, Pips, RunState } from './types.ts'
import { usualRuns } from './usual.ts'

/** Здание повторяет другое. */
export const repeats = (def: string): boolean => (compiled(buildingDef(def), 1).on.pass ?? []).some((e) => e.actions.some((a) => a.op === 'repeat'))

/** Кого повторит здание и для каких граней: Молотобойня на тройке молчит, и эхо повторит того, кто сработал раньше неё. */
export interface Echoed { building: number; faces: readonly Pips[] }
interface Tally { times: number; age: number; faces: Set<Pips> }

/** Сколько раз каждое такое здание повторило каждое другое в этом ходу, на каких гранях и как давно то сработало само. */
function count(events: readonly LaunchEvent[], sum: Map<number, Map<number, Tally>>) {
  const pips = new Map<number, Pips>(), last = new Map<number, number>(), when = new Map<string, number>()
  for (const e of events) {
    if (e.e === 'depart' || e.e === 'twin') pips.set(e.runner, e.pips)
    if (e.e === 'face') pips.set(e.runner, e.to)
    if (e.e !== 'act') continue
    if (e.again !== 'repeat') { last.set(e.runner, e.building); when.set(`${e.runner} ${e.building}`, e.t); continue }
    const by = last.get(e.runner)
    if (by === undefined) continue
    const mine = sum.get(by) ?? new Map<number, Tally>(), was = mine.get(e.building) ?? { times: 0, age: Infinity, faces: new Set<Pips>() }, face = pips.get(e.runner)
    was.times++
    was.age = Math.min(was.age, e.t - (when.get(`${e.runner} ${e.building}`) ?? -Infinity))
    if (face) was.faces.add(face)
    sum.set(by, mine.set(e.building, was))
  }
}

const cache = new WeakMap<object, ReadonlyMap<number, readonly Echoed[]>>()
/**
 * Для каждого такого здания: кого оно повторяет, от самого частого. Поровну: сначала тот, кто ближе по дороге. Пусто: повторять некого.
 * Кубики брошены, тогда по прогнозу этого броска (`events`), иначе по шести обычным, где все грани встречаются поровну.
 */
export function repeated(state: RunState, events?: readonly LaunchEvent[]): ReadonlyMap<number, readonly Echoed[]> {
  const mine = state.board.buildings.filter((b) => repeats(b.def)), key = events ?? state
  if (!mine.length) return new Map()
  let found = cache.get(key)
  if (!found) {
    const sum = new Map<number, Map<number, Tally>>()
    for (const list of events ? [events] : usualRuns(state, false, false).map((l) => l.events)) count(list, sum)
    cache.set(key, (found = new Map(mine.map((b) => [b.id, [...(sum.get(b.id) ?? [])].sort(([, a], [, z]) => z.times - a.times || a.age - z.age).map(([building, t]) => ({ building, faces: [...t.faces].sort((a, z) => z - a) }))]))))
  }
  return found
}
/** Грани делят здания между собой без остатка: тогда их и показываем. Иначе решают не они. */
export const byFaces = (list: readonly Echoed[]): boolean => list.length > 1 && new Set(list.flatMap((x) => x.faces)).size === list.reduce((n, x) => n + x.faces.length, 0)
