// Глазомер бота: сколько очков город принесёт за запуск. Считает настоящее ядро на пробных бросках.
import { graphOf } from '../../src/core/board.ts'
import { launch, type Launched } from '../../src/core/launch.ts'
import { rulesOf } from '../../src/core/rules.ts'
import type { Die, RunState } from '../../src/core/types.ts'
import { line, probe, type Goal, type Order, type Throws } from './dice.ts'
import { Rule } from './sense.ts'

/** Как играть бросок: чего добиваться и как выпускать. */
export interface Plan { goal: Goal; order: Order }

export interface Look {
  /** Среднее за запуск. */
  mean: number
  /** Сколько монет приносит запуск. */
  coins: number
  /** Сколько кубиков застревает за запуск. */
  stalled: number
  /** Сколько кубиков пропадает за запуск. */
  lost: number
  /** Сколько могил прибавляет запуск. */
  graves: number
}

export const work = { launches: 0 }
export function run(s: RunState, tray: Parameters<typeof launch>[1]): Launched {
  work.launches++
  return launch(s, tray, { quiet: true, plain: Rule.old })
}

/**
 * Следующий запуск той же цепочки: гравировка, могилы, счётчики и заряд остаются.
 * `grow` больше единицы ускоряет рост: восемь пробных запусков показывают весь остаток забега.
 */
export function after(s: RunState, l: Launched, grow: number): RunState {
  const more = (was: number, now: number) => was + (now - was) * grow
  const dice = l.dice.map((d): Die => {
    const was = s.dice.find((x) => x.id === d.id)!
    if (grow === 1 || was.faces === d.faces) return d
    return { ...d, faces: d.faces.map((f, i) => (f === was.faces[i] ? f : { ...f, engraved: Math.round(more(was.faces[i]!.engraved, f.engraved)) })) }
  })
  let board = s.board
  if (l.counters.some((c, i) => c.some((n, k) => n !== (board.buildings[i]!.counters[k] ?? 0)))) {
    board = { ...board, buildings: board.buildings.map((b, i) => ({ ...b, counters: l.counters[i]! })) }
  }
  return {
    ...s, dice, board, graves: Math.round(more(s.graves ?? 0, l.graves)), coins: l.coins,
    amulets: l.amulets.map((a, i) => (a === s.amulets[i] ? a : { ...a, charge: more(s.amulets[i]!.charge, a.charge) })),
    usedCombos: [...s.usedCombos, l.combo],
  }
}

/** Город на `n` пробных бросках. `grow` 0: броски независимы, иначе запуски идут цепочкой. */
export function look(s: RunState, plan: Plan, th: Throws, n: number, grow = 0): Look {
  const rules = rulesOf(s), all = Math.max(1, rules.launches)
  let now = s, sum = 0, coins = 0, stalled = 0, lost = 0, graves = 0
  for (let k = 0; k < n; k++) {
    const { face, used } = probe(now.dice, th, k, plan.goal, rules.rerolls), left = all - (k % all)
    const st: RunState = {
      ...now, rerollsLeft: rules.rerolls - used, rerollsUsed: used, launchesLeft: left, usedCombos: grow && left === all ? [] : now.usedCombos,
    }
    const l = run(st, line(st.dice, face, plan.order))
    sum += l.total
    coins += l.coins - st.coins
    stalled += l.stalled
    lost += l.lost.length
    graves += l.graves - (st.graves ?? 0)
    if (grow) now = after(st, l, grow)
  }
  return { mean: sum / n, coins: coins / n, stalled: stalled / n, lost: lost / n, graves: graves / n }
}

/** Сколько раз за ход кубик проезжает каждый узел улиц: клетки кольца столько, сколько кругов. */
export function timesOf(s: RunState): number[] {
  const g = graphOf(s.land, s.board), out = g.cell.map(() => 1)
  if (g.ring && !Rule.old) for (let node = g.ring.into; ; node = g.next[node]!) { out[node] = g.ring.laps; if (node === g.ring.node) break }
  return out
}
/** Сколько раз за ход каждое здание видит кубик. */
export function touches(s: RunState): number[] {
  const g = graphOf(s.land, s.board), out = s.board.buildings.map(() => 0), times = timesOf(s)
  g.cell.forEach((at, node) => { for (const c of g.land.near[at]!) if (c >= 0 && g.buildingAt[c]! >= 0) out[g.buildingAt[c]!]! += times[node]! })
  return out
}
/** Где на улице кольцо: номера клеток въезда и поворота в этой линии. null: кольца нет. */
export function ringIn(s: RunState, line: readonly number[]): readonly [number, number] | null {
  const g = graphOf(s.land, s.board)
  if (!g.ring) return null
  const a = line.indexOf(g.cell[g.ring.into]!), b = line.indexOf(g.cell[g.ring.node]!)
  return a >= 0 && b > a ? [a, b] : null
}

/** Сколько очков здание даёт за одно касание улицы: по нему прикидываем изгибы, не запуская кубики. */
export function weights(s: RunState, plan: Plan, th: Throws): number[] {
  const rules = rulesOf(s), { face, used } = probe(s.dice, th, 0, plan.goal, rules.rerolls)
  const l = run({ ...s, rerollsLeft: rules.rerolls - used, rerollsUsed: used }, line(s.dice, face, plan.order)), t = touches(s)
  return l.points.map((p, i) => Math.max(p / Math.max(1, t[i]!), Math.min(3, l.acts[i]! / Math.max(1, t[i]!))))
}
