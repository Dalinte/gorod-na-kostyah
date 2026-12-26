/** Общий строй игры: до мажор и дорийский ля состоят из одних нот, поэтому город и музыка никогда не спорят. */
const PENTA = [0, 2, 4, 7, 9], MAJOR = [0, 2, 4, 5, 7, 9, 11]
/** До первой октавы. */
const C4 = 440 * 2 ** (-9 / 12)
const step = (scale: readonly number[], n: number) => C4 * 2 ** (Math.floor(n / scale.length) + scale[((n % scale.length) + scale.length) % scale.length]! / 12)
/** Ступень пентатоники от до первой октавы. */
export const penta = (n: number) => step(PENTA, n)
export const major = (n: number) => step(MAJOR, n)
/** Нота по номеру MIDI: 69 это ля 440. */
export const midi = (n: number) => 440 * 2 ** ((n - 69) / 12)

/**
 * Лесенка цепочки: первые десять срабатываний поднимаются, дальше кубик ходит по верхним ступеням вверх и вниз.
 * Карусель звучит мелодией и не уползает в писк.
 */
export function ladder(n: number): number {
  if (n < 10) return penta(n)
  const k = (n - 10) % 6
  return penta([8, 7, 6, 7, 8, 9][k]!)
}
