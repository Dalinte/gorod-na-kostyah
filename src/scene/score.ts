import type { LaunchEvent } from '../core/types.ts'

/**
 * Партитура запуска: в какую секунду показать каждое событие. Чистый расчёт, без сцены.
 * Чем больше срабатываний в такте, тем он длиннее. Если кубиков и клеток много, вся езда сжимается:
 * при скорости ×1 запуск никогда не идёт дольше LIMIT. До восьми секунд оставлен запас на миг удара и на редкий долгий кадр.
 */
export const LIMIT = 7.45
const PACE = {
  lead: 0.32, tick: 0.205, act: 0.022, actMax: 0.12, special: 0.07, specialMax: 0.14, quiet: 0.7,
  breath: 0.2, combo: 0.44, set: 0.3, step: 0.34, stepEase: 0.84, stepMin: 0.12, hush: 0.22, total: 0.95,
}
/** События, ради которых стоит задержать такт. */
const SPECIAL = new Set<LaunchEvent['e']>(['twin', 'face', 'jump', 'break', 'burn', 'wild', 'engrave', 'kind', 'leave', 'paint'])
export const isCount = (e: LaunchEvent) => e.e === 'combo' || e.e === 'paintSet' || e.e === 'scoreStep' || e.e === 'total'

export interface Cue { time: number; event: LaunchEvent }
export interface Score {
  /** Начало каждого такта; последнее число это конец езды. */
  starts: readonly number[]
  /** Число срабатываний в такте: от него зависит, сколько искр сыпать. */
  acts: readonly number[]
  cues: readonly Cue[]
  last: number
  end: number
}

export function score(events: readonly LaunchEvent[]): Score {
  const road = events.filter((e) => !isCount(e)), count = events.filter(isCount)
  const last = road.reduce((m, e) => Math.max(m, e.t), 0), size = last + 1
  const acts = new Array<number>(size).fill(0), special = new Array<number>(size).fill(0), moves = new Array<number>(size).fill(0)
  for (const e of road) {
    if (e.e === 'act') acts[e.t]!++
    else if (e.e === 'move') moves[e.t]!++
    else if (SPECIAL.has(e.e)) special[e.t]!++
  }

  // Счёт в казне: каждый следующий амулет быстрее прошлого.
  const beats: number[] = []
  let steps = 0
  for (const e of count) beats.push(e.e === 'combo' ? PACE.combo : e.e === 'paintSet' ? PACE.set : e.e === 'scoreStep' ? Math.max(PACE.stepMin, PACE.step * PACE.stepEase ** steps++) : PACE.total)
  const counting = PACE.breath + PACE.hush + beats.reduce((s, b) => s + b, 0)

  const raw = acts.map((n, t) => (PACE.tick + Math.min(PACE.actMax, n * PACE.act) + Math.min(PACE.specialMax, special[t]! * PACE.special)) * (moves[t]! <= 2 && !n && !special[t] && t > 4 ? PACE.quiet : 1))
  // Соседние такты сглаживаем и сближаем: кубики едут ровно, а не рывками.
  const usual = raw.reduce((s, d) => s + d, 0) / size
  const even = raw.map((d, i) => usual * ((d * 2 + (raw[i - 1] ?? d) + (raw[i + 1] ?? d)) / 4 / usual) ** 0.6)
  const squeeze = Math.min(1, Math.max(0.6, LIMIT - PACE.lead - counting) / even.reduce((s, d) => s + d, 0))
  const starts = [PACE.lead]
  for (const d of even) starts.push(starts.at(-1)! + d * squeeze)

  const cues: Cue[] = []
  let tick = -1, slot = 0
  for (const e of road) {
    if (e.t !== tick) { tick = e.t; slot = 0 }
    const from = starts[e.t]!, span = starts[e.t + 1]! - from
    // Приезд сразу, срабатывания друг за другом, но не реже одного за шаг.
    const gap = acts[e.t]! > 1 ? Math.min(0.055, (span * 0.62) / (acts[e.t]! - 1)) : 0
    if (e.e === 'act') slot++
    cues.push({ time: e.e === 'move' || e.e === 'depart' ? from : from + Math.min(span * 0.1, 0.02) + gap * Math.max(0, slot - 1), event: e })
  }
  cues.sort((a, b) => a.time - b.time)
  let time = starts.at(-1)! + PACE.breath
  count.forEach((e, i) => {
    if (e.e === 'total') time += PACE.hush
    cues.push({ time, event: e })
    time += beats[i]!
  })
  return { starts, acts, cues, last, end: time }
}
