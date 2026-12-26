// Глазомер бота: сколько очков город принесёт за запуск. Считает настоящее ядро на пробных бросках.
import { graphOf } from '../../src/core/board.ts'
import { launch, type Launched } from '../../src/core/launch.ts'
import { rulesOf } from '../../src/core/rules.ts'
import type { Die, RunState } from '../../src/core/types.ts'
import { line, probe, type Goal, type Order, type Throws } from './dice.ts'

/** Как играть бросок: чего добиваться и как выпускать. */
export interface Plan { goal: Goal; order: Order }

export interface Look {
  /** Среднее за запуск. */
  mean: number
  /** Среднее прямо сейчас, без будущего роста. */
  first: number
  /** Сколько монет и булыжников приносит запуск. */
  coins: number
  stones: number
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
  return launch(s, tray, { quiet: true })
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
    ...s, dice, board, graves: Math.round(more(s.graves ?? 0, l.graves)), coins: l.coins, stones: l.stones,
    amulets: l.amulets.map((a, i) => (a === s.amulets[i] ? a : { ...a, charge: more(s.amulets[i]!.charge, a.charge) })),
    usedCombos: [...s.usedCombos, l.combo],
  }
}

/** Город на `n` пробных бросках. `grow` 0: броски независимы, иначе запуски идут цепочкой. */
export function look(s: RunState, plan: Plan, th: Throws, n: number, grow = 0): Look {
  const rules = rulesOf(s), all = Math.max(1, rules.launches)
  let now = s, sum = 0, first = 0, coins = 0, stones = 0, stalled = 0, lost = 0, graves = 0
  for (let k = 0; k < n; k++) {
    // Первые два запуска показывают город как есть, рост начинается с третьего.
    if (k < 2) now = s
    const { face, used } = probe(now.dice, th, k, plan.goal, rules.rerolls), left = all - (k % all)
    const st: RunState = {
      ...now, rerollsLeft: rules.rerolls - used, rerollsUsed: used, launchesLeft: left, usedCombos: grow && left === all ? [] : now.usedCombos,
    }
    const l = run(st, line(st.dice, face, plan.order))
    sum += l.total
    if (k < 2) first += l.total / Math.min(2, n)
    coins += l.coins - st.coins
    stones += l.stones - st.stones
    stalled += l.stalled
    lost += l.lost.length
    graves += l.graves - (st.graves ?? 0)
    if (grow) now = after(st, l, grow)
  }
  return { mean: sum / n, first, coins: coins / n, stones: stones / n, stalled: stalled / n, lost: lost / n, graves: graves / n }
}

/** Сколько раз улица касается каждого здания. */
export function touches(s: RunState): number[] {
  const g = graphOf(s.land, s.board), out = s.board.buildings.map(() => 0)
  for (const at of g.cell) for (const c of g.land.near[at]!) if (c >= 0 && g.buildingAt[c]! >= 0) out[g.buildingAt[c]!]!++
  return out
}

/** Сколько очков здание даёт за одно касание улицы: по нему прикидываем изгибы, не запуская кубики. */
export function weights(s: RunState, plan: Plan, th: Throws): number[] {
  const rules = rulesOf(s), { face, used } = probe(s.dice, th, 0, plan.goal, rules.rerolls)
  const l = run({ ...s, rerollsLeft: rules.rerolls - used, rerollsUsed: used }, line(s.dice, face, plan.order)), t = touches(s)
  return l.points.map((p, i) => Math.max(p / Math.max(1, t[i]!), Math.min(3, l.acts[i]! / Math.max(1, t[i]!))))
}
