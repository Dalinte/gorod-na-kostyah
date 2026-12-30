// Руки бота: пробные броски, что оставить при перебросе и в каком порядке выпускать.
import { int, type RngState } from '../../src/core/rng.ts'
import type { Die, TrayDie } from '../../src/core/types.ts'

/** Чего бот добивается перебросами: `same` одинаковых граней, `all` любых из маски, `run` ряда, `rich` граней с гравировкой, `none` ничего. */
export interface Goal { id: string; mode: 'none' | 'same' | 'all' | 'run' | 'rich' | 'mix'; mask: number }
export const maskOf = (pips: readonly number[]) => pips.reduce((m, p) => m | (1 << p), 0)
const goal = (id: string, mode: Goal['mode'], ...pips: number[]): Goal => ({ id, mode, mask: maskOf(pips) })

export const GOALS = {
  none: goal('none', 'none'),
  same: goal('same', 'same', 1, 2, 3, 4, 5, 6),
  low: goal('low', 'same', 1, 2, 3, 4, 5),
  ones: goal('ones', 'same', 1),
  sixes: goal('sixes', 'same', 6),
  sameBig: goal('sameBig', 'same', 4, 5, 6),
  sameSmall: goal('sameSmall', 'same', 1, 2, 3),
  sameEven: goal('sameEven', 'same', 2, 4, 6),
  big: goal('big', 'all', 4, 5, 6),
  small: goal('small', 'all', 1, 2, 3),
  even: goal('even', 'all', 2, 4, 6),
  run: goal('run', 'run'),
  /** С Шутовским колпаком единица и шестёрка это одна грань. */
  ends: goal('ends', 'all', 1, 6),
  rich: goal('rich', 'rich', 1, 2, 3, 4, 5, 6),
  /** Столица: самая большая группа для малой казны и ряд для большой. Кубик из группы годится и в ряд. */
  mix: goal('mix', 'mix', 1, 2, 3, 4, 5, 6),
  /** Для зданий, которые поднимают или стачивают грань: важно, чтобы она была не меньше или не больше нужной. */
  from2: goal('from2', 'all', 2, 3, 4, 5, 6), from3: goal('from3', 'all', 3, 4, 5, 6), from5: goal('from5', 'all', 5, 6),
  to2: goal('to2', 'all', 1, 2), to4: goal('to4', 'all', 1, 2, 3, 4), to5: goal('to5', 'all', 1, 2, 3, 4, 5),
} as const

export type Order = 'group' | 'tail' | 'desc' | 'asc' | 'seven' | 'odd'
export const ORDERS: readonly Order[] = ['group', 'desc', 'asc', 'tail', 'seven', 'odd']

/** Зеркальный кубик повторит соседа, поэтому его грань не важна: 0 подходит ко всему. */
const seen = (d: Die, face: number) => (d.kind === 'mirror' ? 0 : d.faces[face]!.pips)

/** Какие кубики остаются лежать. */
export function stay(g: Goal, dice: readonly Die[], face: readonly number[]): boolean[] {
  const pips = dice.map((d, i) => seen(d, face[i]!))
  if (g.mode === 'none') return pips.map(() => true)
  if (g.mode === 'all') return pips.map((p) => p === 0 || (g.mask >> p & 1) === 1)
  const count = [0, 0, 0, 0, 0, 0, 0]
  pips.forEach((p, i) => { count[p]! += dice[i]!.kind === 'double' ? 2 : 1 })
  if (g.mode === 'same' || g.mode === 'rich') {
    let best = 0
    for (let p = 6; p > 0; p--) if (g.mask >> p & 1 && (!best || count[p]! > count[best]!)) best = p
    if (g.mode === 'same') return pips.map((p) => p === 0 || p === best)
    // Кубик с гравировкой ждёт одну из лучших своих граней, остальные собирают одинаковые.
    return dice.map((d, i) => {
      const top = Math.max(...d.faces.map((f) => f.engraved))
      return pips[i] === 0 || (top >= 5 ? d.faces[face[i]!]!.engraved * 2 >= top : pips[i] === best)
    })
  }
  if (g.mode === 'mix') {
    // Ряд из пяти там, где уже больше всего граней. Шестая грань дороже, но манит, только если до неё рукой подать.
    let from = 1, to = 5, most = -1
    for (const [a, b] of [[2, 6], [1, 5], [1, 6]] as const) {
      let n = b - a === 5 ? -0.6 : 0
      for (let p = a; p <= b; p++) if (count[p]) n++
      if (n > most) { most = n; from = a; to = b }
    }
    // Группа: самая большая, из равных та, что уже стоит в ряду.
    let top = 6
    for (let p = 6; p > 0; p--) if (count[p]! + (p >= from && p <= to ? 0.5 : 0) > count[top]! + (top >= from && top <= to ? 0.5 : 0)) top = p
    let got = 0
    return pips.map((p) => {
      if (p === 0 || p === top) return true
      if (p < from || p > to || got >> p & 1) return false
      got |= 1 << p
      return true
    })
  }
  // Ряд: окно, в котором уже больше всего разных граней; по одному кубику на грань.
  const size = Math.min(6, Math.max(4, dice.length)) === 6 ? 6 : 5
  let from = 1, most = -1
  for (let a = 7 - size; a > 0; a--) {
    let n = 0
    for (let p = a; p < a + size; p++) if (count[p]) n++
    if (n > most) { most = n; from = a }
  }
  let got = 0
  return pips.map((p) => {
    if (p === 0) return true
    if (p < from || p >= from + size || got >> p & 1) return false
    got |= 1 << p
    return true
  })
}

const SLOTS = 8, ROLLS = 7
/** Заранее брошенные грани: все варианты сравниваются на одних и тех же бросках. Будущих бросков игры бот не видит. */
export class Throws {
  readonly size: number
  private readonly faces: Uint8Array
  constructor(r: RngState, size: number) {
    this.size = size
    this.faces = Uint8Array.from({ length: size * SLOTS * ROLLS }, () => int(r, 0, 5))
  }
  at(k: number, slot: number, roll: number) {
    return this.faces[((k % this.size) * SLOTS + slot % SLOTS) * ROLLS + roll % ROLLS]!
  }
}

/** Пробный бросок с перебросами. С `from` продолжает уже лежащий лоток. */
export function probe(dice: readonly Die[], th: Throws, k: number, g: Goal, rerolls: number, from?: readonly number[]): { face: number[]; used: number } {
  const face = from ? from.slice() : dice.map((_, i) => th.at(k, i, 0))
  let used = 0
  while (used < rerolls) {
    const keep = stay(g, dice, face)
    if (keep.every(Boolean)) break
    used++
    for (let i = 0; i < face.length; i++) if (!keep[i]) face[i] = th.at(k, i, used)
  }
  return { face, used }
}

/** Очередь по простому правилу. Зеркальные кубики едут сразу за первым: повторят его грань. */
export function line(dice: readonly Die[], face: readonly number[], order: Order): TrayDie[] {
  const pips = dice.map((d, i) => seen(d, face[i]!)), count = [0, 0, 0, 0, 0, 0, 0]
  for (const p of pips) count[p]!++
  const list = dice.map((_, i) => i).filter((i) => pips[i] !== 0), mirrors = dice.map((_, i) => i).filter((i) => pips[i] === 0)
  const more = (i: number) => dice[i]!.faces[face[i]!]!.engraved + dice[i]!.kept
  const key = (i: number) => {
    const p = pips[i]!
    return order === 'desc' ? -p : order === 'asc' ? p : order === 'group' ? -count[p]! * 10 - p : order === 'tail' || order === 'odd' ? count[p]! * 10 - p : Math.abs(p - 3.5) * -10 - p
  }
  list.sort((a, b) => key(a) - key(b) || more(b) - more(a))
  if (order === 'seven') {
    // 6 и 1, 5 и 2, 4 и 3 через одного.
    const rest = list.slice(), out: number[] = []
    while (rest.length) {
      const was = out.length ? pips[out.at(-1)!]! : 0
      const k = Math.max(0, rest.findIndex((i) => pips[i]! + was === 7))
      out.push(...rest.splice(k, 1))
    }
    list.splice(0, list.length, ...out)
  }
  // Лишний кубик едет последним: Портретист придаст ему грань предыдущего.
  if (order === 'odd' && list.length > 1) list.push(list.shift()!)
  list.splice(order === 'tail' ? list.length : order === 'odd' ? list.length - 1 : 1, 0, ...mirrors)
  return list.map((i) => ({ die: dice[i]!.id, face: face[i]!, freeRerollsLeft: 0 }))
}
