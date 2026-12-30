import { DICE } from '../content/index.ts'
import type { RunState, TrayDie } from '../core/types.ts'

/** Что лежит в лотке. До броска он пуст в правилах, но кубики игрока никуда не делись: они лежат так, как легли в прошлый раз. */
export function lying(run: RunState): readonly TrayDie[] {
  if (run.tray.length) return run.tray
  // Первый бросок урока задан, и образец лежит теми же гранями. Кладём другие, чтобы бросок было видно.
  if (run.lesson && !run.stats.launches) return run.dice.map((d, i) => ({ die: d.id, face: i % 6, freeRerollsLeft: 0 }))
  const known = run.sample.filter((t) => run.dice.some((d) => d.id === t.die))
  return [...known, ...run.dice.filter((d) => !known.some((t) => t.die === d.id)).map((d) => ({ die: d.id, face: 5, freeRerollsLeft: 0 }))]
}

/** Игрок ещё не встречал ни одного нового кубика: зачем в лотке пустое место, ему неоткуда знать. Место появится вместе с первой такой картой. */
const awaitsNone = (run: RunState) => !!run.lesson || (!!run.known && !DICE.some((d) => d.id !== 'bone' && run.known!.includes(d.id)))
/** Сколько мест видно в лотке. */
export const placesIn = (run: RunState, trayMax: number): number => (awaitsNone(run) ? run.dice.length : Math.max(trayMax, run.dice.length))

/** Куда ляжет новый кубик. `at`: каким по счёту местом. `swap`: место занято, и прежний кубик уйдёт. */
export type Berths =
  | { kind: 'room'; at: number }
  /** Лоток полон: игрок сам выберет, кого заменить. */
  | { kind: 'full' }
  /** Награда в самом начале игры ложится вместо костяного кубика, хотя место ещё есть. */
  | { kind: 'instead'; at: number }

export function berthOf(run: RunState, trayMax: number, reward = false): Berths {
  const row = lying(run), bone = reward && !run.stats.launches ? run.dice.find((d) => d.kind === 'bone')?.id : undefined
  if (bone !== undefined) return { kind: 'instead', at: row.findIndex((t) => t.die === bone) }
  return run.dice.length >= trayMax ? { kind: 'full' } : { kind: 'room', at: row.length }
}
