import type { DieKindId, RunState, Source } from '../core/types.ts'
import { AMULETS, BUILDINGS, DICE, PIECES, STAR, TRIALS } from '../content/index.ts'

/** Кто это сделал: имя и ключ картинки по источнику события. */
export interface Maker { by: 'amulet' | 'building' | 'die' | 'piece' | 'other' | 'decree'; id: string; name: string }

/** `kind`: какого вида сейчас едущий кубик, по дороге вид меняется. */
export function makerOf(run: RunState, s: Source, kind: (runner: number) => DieKindId): Maker {
  switch (s.by) {
    case 'amulet': { const id = run.amulets[s.index]?.id ?? ''; return { by: 'amulet', id, name: AMULETS.find((a) => a.id === id)?.name ?? 'Амулет' } }
    case 'building': { const id = run.board.buildings.find((b) => b.id === s.id)?.def ?? ''; return { by: 'building', id, name: BUILDINGS.find((b) => b.id === id)?.name ?? 'Здание' } }
    case 'die': { const id = kind(s.runner); return { by: 'die', id, name: DICE.find((d) => d.id === id)?.name ?? 'Кубик' } }
    case 'piece': { const id = run.board.pieces.find((p) => p.cell[0] === s.cell[0] && p.cell[1] === s.cell[1])?.def ?? ''; return { by: 'piece', id, name: (id === STAR.id ? STAR : PIECES.find((p) => p.id === id))?.name ?? 'Деталь дороги' } }
    case 'trial': return { by: 'other', id: s.id, name: TRIALS.find((t) => t.id === s.id)?.name ?? 'Испытание' }
    default: return { by: 'decree', id: s.by, name: s.by === 'terrain' ? 'Дорога' : 'Казна' }
  }
}
