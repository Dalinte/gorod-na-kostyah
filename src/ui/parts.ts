import type { LaunchForecast, Pips, RunState } from '../core/types.ts'
import { makerOf, type Maker } from './who.ts'

/** Одна прибавка к очкам кубика: кто дал и сколько. `times`: столько одинаковых подряд сложены в одну. `pips`: грань, с которой кубик выехал или стала после этой прибавки. */
export interface Part { who: Pick<Maker, 'id' | 'name'> & { by: Maker['by'] | 'pips' | 'engraved' | 'kept' | 'twins' }; add: number; times: number; pips?: Pips }

/** Длиннее ряд глазом не прочесть: тогда прибавки одного дома складываются. */
const LONG = 8

/**
 * Из чего сложилось число над кубиком: точки грани и прибавки в том порядке, в каком он проезжает дома.
 * У копии первым стоит то, с чем она появилась. Ничего не считает: читает журнал прогноза, и сумма ряда ровно та, что на бирке.
 */
export function partsOf(run: RunState, guess: LaunchForecast, runners: readonly number[]): Part[] {
  const own = new Set(runners), points = new Map<number, number>(), kinds = new Map(guess.events.flatMap((e) => (e.e === 'depart' || e.e === 'twin' ? [[e.runner, e.kind] as const] : []))), out: Part[] = []
  const put = (who: Part['who'], add: number, pips?: Pips) => { if (add || pips) out.push({ who, add, times: 1, ...(pips && { pips }) }) }
  const maker = (source: Parameters<typeof makerOf>[1]) => makerOf(run, source, (r) => kinds.get(r) ?? 'bone')
  for (const e of guess.events) {
    if (!('runner' in e) || !own.has(e.runner)) continue
    const now = points.get(e.runner) ?? 0
    switch (e.e) {
      case 'depart': {
        // Постоянная прибавка грани и то, что кубик сберёг с прошлого хода, едут вместе с ним с самого начала.
        const seat = run.tray.find((t) => t.die === e.die), cut = run.trials.includes('rain') ? 0 : run.dice.find((d) => d.id === e.die)?.faces[seat?.face ?? 0]?.engraved ?? 0, over = e.points - e.pips, carved = Math.max(0, Math.min(over, cut))
        put({ by: 'pips', id: '', name: 'Точки грани' }, e.pips, e.pips); put({ by: 'engraved', id: '', name: 'Навсегда' }, carved); put({ by: 'kept', id: '', name: 'С прошлого хода' }, over - carved)
        points.set(e.runner, e.points); break
      }
      case 'twin': put({ by: 'twins', id: '', name: 'Копия' }, e.points); points.set(e.runner, e.points); break
      case 'twinMerged': put(maker(e.source), e.points); points.set(e.runner, now + e.points); break
      case 'points': put(maker(e.source), e.to - now); points.set(e.runner, e.to); break
      case 'face': put(maker(e.source), e.points - now, e.to); points.set(e.runner, e.points); break
      // Кубик уже в казне: дом, который доплачивает после приезда, пришлёт своё событие следом.
    }
  }
  return out.length > LONG || runners.length > 1 ? together(out) : out
}

/** Прибавки одного дома одной строкой, на месте первой из них. */
function together(list: readonly Part[]): Part[] {
  const out: Part[] = []
  for (const p of list) {
    const same = out.find((x) => x.who.by === p.who.by && x.who.id === p.who.id && x.pips === p.pips && p.who.by !== 'pips')
    if (same) { same.add += p.add; same.times++ } else out.push({ ...p })
  }
  return out
}
