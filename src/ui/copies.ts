import type { LaunchForecast, Pips, Source } from '../core/types.ts'

/** Копии одного кубика: все, что родятся от него и от его же копий. */
export interface Copies {
  /** Номера копий в журнале: по ним видно, вошли ли они в комбинацию. */
  runners: readonly number[]
  /** Сколько доедет. */
  home: number
  /** Чем кончит первая: это важно, если не доедет ни одна. */
  fate: LaunchForecast['runners'][number]['fate']
  /** С какой гранью родится первая: она и выглядывает из-за спины кубика. */
  pips: Pips
  /** Очки тех, кто доедет, и сколько из них зачтёт казна. */
  points: number
  pays: number
  /** Кто копирует. */
  makers: readonly Source[]
}

const read = new WeakMap<LaunchForecast, ReadonlyMap<number, Copies>>()
/** Чьи копии поедут в этом броске: номер кубика и его копии. Кого копирует дом, решает ядро, здесь только читают журнал прогноза. */
export function copiesOf(guess: LaunchForecast): ReadonlyMap<number, Copies> {
  const done = read.get(guess)
  if (done) return done
  const runners = new Map(guess.runners.map((r) => [r.runner, r])), owner = new Map<number, number>(), out = new Map<number, Copies>()
  for (const r of guess.runners) if (r.die !== null) owner.set(r.runner, r.die)
  for (const e of guess.events) {
    if (e.e !== 'twin') continue
    const die = owner.get(e.of), r = runners.get(e.runner)
    if (die === undefined || !r) continue
    // Копию тоже копируют: все они стоят за одним и тем же кубиком.
    owner.set(e.runner, die)
    const home = r.fate === 'arrived', was = out.get(die) ?? { runners: [], home: 0, fate: r.fate, pips: e.pips, points: 0, pays: 0, makers: [] }
    out.set(die, {
      ...was, runners: [...was.runners, e.runner], home: was.home + Number(home), points: was.points + (home ? r.points : 0), pays: was.pays + r.pays,
      makers: was.makers.some((s) => JSON.stringify(s) === JSON.stringify(e.source)) ? was.makers : [...was.makers, e.source],
    })
  }
  read.set(guess, out)
  return out
}
