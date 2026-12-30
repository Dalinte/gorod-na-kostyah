import { DICE } from '../content/index.ts'
import type { DieKindId, Face, Pips } from '../core/types.ts'

// Переделанная грань: у Гравёра единицу сменили на шестёрку, или здание вырезало другую. Забег хранит только нынешние точки,
// а какими они были, знает вид кубика: у обычного это 1–6, у подпиленного три единицы и три шестёрки.

const BORN = new Map(DICE.map((d) => [d.id, d.faces]))
/** `born`: вид, с которым кубик родился. По дороге он мог стать стеклянным, а грани у него прежние. */
export interface Cut { kind: DieKindId; faces: readonly Face[]; born?: DieKindId }

/** Сколько точек было на этой грани, пока её не переделали. null: она такая с самого начала. */
export function wasPips(die: Cut, face: number): Pips | null {
  const was = (BORN.get(die.born ?? die.kind)?.[face] ?? face + 1) as Pips
  return die.faces[face]!.pips === was ? null : was
}

/**
 * Расписание броска в секундах: кубики летят друг за другом, все лежат к `tossTime`, и тогда за дело берётся резец.
 * Лоток и звук считают его одинаково, поэтому скрежет попадает в саму искру.
 */
export const TOSS = { fly: 0.78, next: 0.022, spare: 0.05 } as const
export const tossTime = (dice: number) => TOSS.fly + TOSS.next * Math.max(0, dice - 1) + TOSS.spare
/** `hold`: прежнюю грань успевают прочесть. `cut`: резец идёт по ней. `next`: через сколько начинается следующий кубик: меняются они почти разом. */
export const CUT = { hold: 0.17, cut: 0.36 } as const
export const cutStep = (cuts: number) => Math.min(0.07, 0.2 / Math.max(1, cuts))
