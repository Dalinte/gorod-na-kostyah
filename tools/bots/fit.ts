// Подбор дани по замеру: какой она должна быть, чтобы бот выигрывал нужную долю забегов, а проигрыши росли ровно от раунда к раунду.
import { LANDS } from '../../src/content/index.ts'
import type { Outcome } from './play.ts'
import { BOT, groups, table } from './report.ts'

/** Дань круглая: две значащие цифры, а до тысячи шаг 50. */
export const round = (x: number) => { const step = x < 1000 ? 50 : 10 ** Math.floor(Math.log10(x) - 1) * (x / 10 ** Math.floor(Math.log10(x)) < 2 ? 1 : 5); return Math.round(x / step) * step }

/** Доля побед и проигрыши по раундам, если бы дань была такой. Прибавки дорог и ступеней остаются. */
export function replay(all: readonly Outcome[], tributes: readonly number[]) {
  const lost = tributes.map(() => 0)
  let won = 0
  for (const x of all) {
    const base = LANDS.find((l) => l.id === x.order.land)!.tributes
    const at = x.notes.findIndex((n, i) => n.power < tributes[i]! * (n.tribute / base[i]!))
    if (at < 0) won++
    else lost[at]!++
  }
  return { won: won / all.length, lost: lost.map((n) => n / all.length) }
}

export function fit(all: readonly Outcome[], goal: number) {
  for (const [, list] of groups(all, (x) => [x.order.land, x.order.bot, x.order.step].join())) {
    const { order } = list[0]!, base = LANDS.find((l) => l.id === order.land)!.tributes, rounds = base.length
    // Начало прощает больше, конец меньше: доля проигрышей раунда растёт линейно.
    const weight = (i: number) => (i + 1.5) / (rounds * (rounds + 2) / 2), raw: number[] = []
    let alive = [...list]
    for (let i = 0; i < rounds; i++) {
      const need = alive.map((x) => x.notes[i]!.power / (x.notes[i]!.tribute / base[i]!)).sort((a, b) => a - b), k = (1 - goal ** weight(i)) * alive.length
      // Между соседними забегами берём среднее в степенях: сила растёт умножением.
      const lo = need[Math.max(0, Math.floor(k) - 1)]!, hi = need[Math.min(need.length - 1, Math.floor(k))]!
      const t = Math.exp(Math.log(lo) + (Math.log(hi) - Math.log(lo)) * (k < 1 ? 0.5 : k - Math.floor(k)))
      raw.push(t)
      alive = alive.filter((x) => x.notes[i]!.power / (x.notes[i]!.tribute / base[i]!) >= t)
    }
    const now = replay(list, base), next = raw.map(round), then = replay(list, next)
    const pct = (x: number) => Math.round(x * 100)
    console.log(`${LANDS.find((l) => l.id === order.land)!.name}, ${BOT[order.bot]}, ступень ${order.step}: сейчас ${pct(now.won)}%, с подобранной данью ${pct(then.won)}% (цель ${pct(goal)}%)`)
    table(['Раунд', ...base.map((_, i) => String(i + 1))], [
      ['Дань сейчас', ...base], ['Проигрыши, %', ...now.lost.map(pct)], ['Подобрана', ...next], ['Проигрыши, %', ...then.lost.map(pct)],
    ])
  }
}
