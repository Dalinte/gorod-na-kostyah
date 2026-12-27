import { slot } from '../app/save.ts'
import type { GameEvent, RunState } from '../core/types.ts'
import { SERVICES } from '../content/index.ts'
import type { Owner } from './account.ts'
import { guild } from './look.ts'
import { replayed } from './turns.ts'
import { makerOf } from './who.ts'

/** Одна постоянная прибавка грани и тот, кто её дал. */
export interface Origin { by: Owner | 'guild' | 'master'; id: string; name: string; add: number }
interface Kept { seed: string; faces: Record<string, readonly Origin[]>; base?: Record<string, readonly Origin[]> }
const keyOf = (die: number, face: number) => `${die}:${face}`

/**
 * Откуда взялась постоянная прибавка грани. Забег хранит только сумму, поэтому дарителей записывает интерфейс.
 * Чего в записи нет, то кубик получил в начале забега: это подарок гильдии.
 */
export class Origins {
  private past: RunState | null = null
  private faces: Record<string, readonly Origin[]> = {}
  /** Дарители на начало раунда: переигранный раунд возвращает кубикам прежние грани. */
  private base: Record<string, readonly Origin[]> = {}
  private readonly box = slot<Kept>('kosti.forever', 1)

  follow(run: RunState | null, events: readonly GameEvent[]) {
    const past = this.past
    this.past = run
    if (!run) return
    if (replayed(past, run)) { this.faces = this.base; this.save(run); return }
    if (run.seed !== past?.seed || run.stats.launches < past.stats.launches) { const was = this.box.load(), own = was?.seed === run.seed && run.stats.launches ? was : null; this.faces = own?.faces ?? {}; this.base = own?.base ?? this.faces }
    if (!past || past.seed !== run.seed) return
    const now: Record<string, number> = {}, had = (die: number, face: number) => now[keyOf(die, face)] ?? past.dice.find((d) => d.id === die)?.faces[face]?.engraved ?? 0
    let fresh = false
    const put = (die: number, face: number, to: number, who: Omit<Origin, 'add'>) => {
      const add = to - had(die, face), key = keyOf(die, face), list = this.faces[key] ?? [], same = list.find((x) => x.by === who.by && x.id === who.id)
      now[key] = to
      if (add <= 0) return
      fresh = true
      this.faces = { ...this.faces, [key]: same ? list.map((x) => (x === same ? { ...x, add: x.add + add } : x)) : [...list, { ...who, add }] }
    }
    for (const e of events) {
      if (e.e === 'engrave') put(e.die, e.face, e.engraved, makerOf(past, e.source, () => past.dice.find((d) => d.id === e.die)?.kind ?? 'bone'))
      if (e.e === 'faceChanged') put(e.die, e.face, e.to.engraved, { by: 'master', id: 'engraver', name: SERVICES.engraver.name })
    }
    const next = run.round !== past.round
    if (next) this.base = this.faces
    if (fresh || next) this.save(run)
  }
  private save(run: RunState) { this.box.save({ seed: run.seed, faces: this.faces, base: this.base }) }

  /** Дарители этой грани. Сумма прибавок равна той, что на грани. */
  of(run: RunState, die: number, face: number): readonly Origin[] {
    const total = run.dice.find((d) => d.id === die)?.faces[face]?.engraved ?? 0, list = this.faces[keyOf(die, face)] ?? [], rest = total - list.reduce((n, x) => n + x.add, 0)
    if (rest <= 0) return list
    const giver = run.guilds.find((id) => guild(id).gift.engrave || guild(id).gift.engraveAll)
    return [giver ? { by: 'guild', id: giver, name: `Подарок: ${guild(giver).name}`, add: rest } : { by: 'other', id: '', name: 'Прошлые ходы', add: rest }, ...list]
  }
}
