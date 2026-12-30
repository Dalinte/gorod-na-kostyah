// Обычный бросок: чем меряют город, пока кубики не брошены. Шесть бросков, по одному на каждую грань: Сет этой грани
// и разные остальные, в Столице ещё и стрит. Последний бросок игрока сюда не попадает, поэтому прибавка дома не зависит от того, повезло ли ему.
import { landDef } from './defs.ts'
import { launch, type Launched } from './launch.ts'
import { rulesOf } from './rules.ts'
import { behind, lying, roundIsWon } from './state.ts'
import type { Die, Pips, RunState, TrayDie } from './types.ts'

const FACES: readonly Pips[] = [1, 2, 3, 4, 5, 6]

/**
 * Остальные грани каждого броска отстоят от Сета на одни и те же шаги по кругу, поэтому за шесть бросков все грани встречаются поровну.
 * Четырёх подряд среди них нет. Когда остальных четверо, без стрита обойтись можно, только если не выпала 3 или 4.
 */
const STEPS: readonly (readonly number[])[] = [[], [3], [2, 4], [2, 3, 5]]
const spares: readonly (readonly Pips[])[][] = [0, 1, 2, 3, 4].map((n) => FACES.map((face, i) => {
  const missing = face === 3 || (face !== 4 && i % 2 === 0) ? 4 : 3
  const rest = STEPS[n]?.map((step) => FACES[(i + step) % 6]!) ?? FACES.filter((p) => p !== face && p !== missing)
  // Половина бросков едет по убыванию, половина по возрастанию: ни тот ни другой порядок не в почёте.
  return rest.sort((a, b) => (i % 2 ? a - b : b - a))
}))

/**
 * Столица ждёт и одинаковые, и стрит, поэтому обычный бросок там другой: Каре и Малый стрит. Столько или больше у того, кто перебрасывает верно,
 * выходит в 82% ходов, как Каре из восьми кубиков на других землях. Каре с Большим стритом красивее, но это один ход из семи: обещать его нечестно.
 * У каждой грани своя строка остальных: они дополняют её до четырёх подряд, пятой соседней грани нет.
 */
const COURT: readonly (readonly Pips[])[] = [[2, 2, 3, 4], [1, 1, 3, 4], [1, 2, 2, 4], [3, 5, 5, 6], [3, 4, 6, 6], [3, 4, 5, 5]]
/** Кубиков семь: на Каре рядом со стритом их едва хватает, выходят Сет и Малый стрит, а лишняя грань стоит в стороне. */
const COURT_OF_SEVEN: readonly (readonly Pips[])[] = [[2, 3, 4, 6], [1, 3, 4, 6], [1, 2, 4, 6], [1, 3, 5, 6], [1, 3, 4, 6], [1, 3, 4, 5]]

/** Очередь обычного броска. Порядок кубиков тот, что оставил игрок; первые из них показывают Сет. */
function usualQueue(s: RunState, turn: number): TrayDie[] {
  const known = s.sample.flatMap((q) => s.dice.filter((d) => d.id === q.die)), queue = [...known, ...s.dice.filter((d) => !known.includes(d))]
  // Сросшийся среди остальных стал бы парой, а зеркальный на границе Сета сделал бы из него Каре. Оба едут внутри Сета.
  for (const kind of ['double', 'mirror']) {
    const at = queue.findIndex((d) => d.kind === kind)
    if (at > 1) queue.splice(1, 0, ...queue.splice(at, 1))
  }
  if (queue[1]?.kind === 'mirror' && queue[2]?.kind === 'double') queue.splice(0, 3, queue[2], queue[1], queue[0]!)
  const weight = (d: Die) => (d.kind === 'double' ? 2 : 1), face = FACES[turn]!, court = queue.length > 6 && !!landDef(s.land).small, full = queue.reduce((n, d) => n + weight(d), 0) > 7
  let need = queue.length > 6 && (full || !court) ? 4 : 3
  const set = queue.map((d) => { const mine = need > 0; if (mine) need -= weight(d); return mine })
  const others = set.filter((x) => !x).length, rest = court ? [...(full ? COURT : COURT_OF_SEVEN)[turn]!].sort((a, b) => (turn % 2 ? a - b : b - a)) : spares[Math.min(4, others)]![turn]!
  let k = 0
  return queue.map((d, i) => lying(d, set[i] ? face : rest[k++ % rest.length]!))
}

export interface Usual {
  total: number
  /** Сколько кубиков не доедет, с округлением вверх. */
  stalled: number
  /** Сколько монет и сколько очков навсегда приносит ход. */
  coins: number
  forever: number
}

/** Город между раундами меряем так, будто раунд только начался: испытания в нём нет, и ход не последний. */
function calm(s: RunState): RunState {
  return behind(s) || roundIsWon(s) ? { ...s, trials: [], closedBuilding: null, usedCombos: [], launchesLeft: 99 } : s
}

/** Шесть запусков обычного броска. `quiet`: журнал не нужен, так вдвое быстрее. */
export function usualRuns(state: RunState, mults = false, quiet = true): Launched[] {
  const s = calm(state), { rerolls } = rulesOf(s)
  return FACES.map((_, turn) => {
    // Сет редко выпадает сразу: в четырёх бросках из шести один переброс потрачен.
    const used = Math.min(rerolls, turn % 3 === 1 ? 0 : 1)
    // Правила у всех шести общие, а состояние своё только числом перебросов.
    return launch(s, usualQueue(s, turn), { quiet, mults, rerolls: { left: rerolls - used, used } })
  })
}

const engraved = (dice: readonly Die[]) => dice.reduce((n, d) => n + d.faces.reduce((m, f) => m + f.engraved, 0), 0)

const cache = new WeakMap<RunState, Usual>()
/** Сколько город приносит за обычный ход. */
export function usual(state: RunState): Usual {
  let u = cache.get(state)
  if (!u) {
    const runs = usualRuns(state), mean = (f: (l: Launched) => number) => runs.reduce((n, l) => n + f(l), 0) / runs.length, was = engraved(state.dice)
    u = {
      total: Math.round(mean((l) => l.total)), stalled: Math.ceil(mean((l) => l.stalled) - 1e-9), coins: mean((l) => l.coins) - state.coins,
      // Кубик, который пропал в пути, уносит свои грани с собой: это не прибавка и не потеря дома.
      forever: mean((l) => engraved(l.dice) - was + engraved(state.dice.filter((d) => l.lost.includes(d.id)))),
    }
    cache.set(state, u)
  }
  return u
}
