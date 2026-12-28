import type { AmuletId, BuildingId, BuildingTag, DieKindId, RunState } from '../core/types.ts'
import type { MarkId } from './glyphart.ts'
import { building } from './look.ts'

/** Огонь и торговлю показываем, только когда у игрока есть на что они подействуют: иначе это лишний вопрос. */
const CARES: Record<BuildingTag, { mark: MarkId; dice: readonly DieKindId[]; amulets: readonly AmuletId[] }> = {
  fire: { mark: 'fire', dice: ['wood'], amulets: ['ember', 'ashes'] }, trade: { mark: 'trade', dice: [], amulets: ['merchantSeal'] },
}
/** Метки здания, которые важны вещам игрока: на карте, в подсказке и на табличке в городе. */
export const marksOf = (id: BuildingId, run: RunState | null | undefined): readonly MarkId[] => (building(id).tags ?? []).flatMap((tag) => {
  const c = CARES[tag]
  return run && (run.dice.some((d) => c.dice.includes(d.kind)) || run.amulets.some((a) => c.amulets.includes(a.id))) ? [c.mark] : []
})
