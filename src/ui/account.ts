import type { ComboId, DieKindId, GameEvent, LaunchEvent, Paint, Pips, RunState, Source } from '../core/types.ts'
import { AMULETS, BUILDINGS, COMBOS, DICE } from '../content/index.ts'
import { numAt } from './num.ts'

// Разбор запуска: откуда взялись очки и множитель. Всё берётся из журнала, интерфейс сам ничего не считает заново.

export type Fate = 'stalled' | 'broken' | 'left' | 'gate'
export interface Step {
  /** Чья картинка стоит рядом. */
  by: 'amulet' | 'building' | 'die' | 'paint' | 'decree'
  id: string
  name: string
  /** add прибавил к множителю, mul умножил его, sum прибавил очков казне. */
  how: 'add' | 'mul' | 'sum'
  amount: number
  /** Каким множитель стал после этого шага. У подарков казне не заполняется. */
  to?: number
}
export interface Account {
  /** Кубики игрока, которые доехали, по очереди. */
  loads: readonly { kind: DieKindId; pips: Pips; points: number }[]
  twins: { count: number; points: number }
  lost: readonly { kind: DieKindId; pips: Pips; fate: Fate }[]
  /** Очки, которые казна получила без кубика. */
  gifts: readonly Step[]
  /** Здания, которые помогли больше всех. */
  helpers: readonly { def: string; name: string; points: number; acts: number }[]
  combo: { id: ComboId; mult: number }
  steps: readonly Step[]
  sum: number
  mult: number
  total: number
  gathered: number
  tribute: number
}

const isLaunch = (e: GameEvent): e is LaunchEvent => 't' in e
const near = (n: number) => Math.round(n * 100) / 100

export function accountOf(before: RunState, events: readonly GameEvent[], after: RunState): Account | null {
  const all = events.filter(isLaunch), end = all.findIndex((e) => e.e === 'total'), total = all[end]
  if (total?.e !== 'total') return null
  const journal = all.slice(0, end)

  const houses = new Map([...before.board.buildings, ...after.board.buildings].map((b) => [b.id, b.def]))
  const runners = new Map<number, { die: number | null; kind: DieKindId; pips: Pips; points: number; fate: Fate | 'arrived' | null }>()
  const whose = (s: Source): { by: Step['by']; id: string; name: string } => {
    if (s.by === 'amulet') { const id = before.amulets[s.index]?.id ?? ''; return { by: 'amulet', id, name: AMULETS.find((a) => a.id === id)?.name ?? 'Амулет' } }
    if (s.by === 'building') { const id = houses.get(s.id) ?? ''; return { by: 'building', id, name: BUILDINGS.find((b) => b.id === id)?.name ?? 'Здание' } }
    if (s.by === 'die') { const id = runners.get(s.runner)?.kind ?? 'bone'; return { by: 'die', id, name: DICE.find((d) => d.id === id)?.name ?? 'Кубик' } }
    return { by: 'decree', id: '', name: 'Казна' }
  }
  /** Во сколько раз этот предмет умножает при подсчёте. null: он прибавляет. Число берём у предмета: итог казна округляет вниз. */
  const factor = (s: Source): number | null => {
    const w = whose(s), def = w.by === 'amulet' ? AMULETS.find((a) => a.id === w.id) : w.by === 'building' ? BUILDINGS.find((b) => b.id === w.id) : undefined
    for (const e of def?.effects ?? []) if (e.on === 'score') for (const d of Array.isArray(e.do) ? e.do : [e.do]) {
      if (d.op !== 'mult' || d.mul === undefined) continue
      const level = s.by === 'building' ? before.board.buildings.find((b) => b.id === s.id)?.level ?? 1 : 1
      return typeof d.mul === 'number' ? d.mul : numAt(def!.num, d.mul, level)
    }
    return null
  }

  const steps: Step[] = [], gifts: Step[] = [], given = new Map<number, number>()
  /** Одинаковые вклады одного предмета складываются в одну строку. */
  const put = (list: Step[], step: Step) => { const same = list.find((x) => x.by === step.by && x.id === step.id && x.how === step.how && step.how !== 'mul'); if (same) same.amount += step.amount; else list.push(step) }
  let bank = 0, extra = 0, mult = 0, sum = 0
  let combo: Account['combo'] = { id: 'scatter', mult: 1 }
  for (const e of journal) {
    switch (e.e) {
      case 'depart': runners.set(e.runner, { die: e.die, kind: e.kind, pips: e.pips, points: e.points, fate: null }); break
      case 'twin': runners.set(e.runner, { die: null, kind: e.kind, pips: e.pips, points: e.points, fate: null }); break
      case 'points': runners.get(e.runner)!.points = e.to; break
      case 'face': Object.assign(runners.get(e.runner)!, { pips: e.to, points: e.points }); break
      case 'twinMerged': runners.get(e.runner)!.points = e.points; break
      case 'arrive': Object.assign(runners.get(e.runner)!, { pips: e.pips, points: e.points, fate: 'arrived' }); break
      case 'stall': runners.get(e.runner)!.fate = 'stalled'; break
      case 'break': runners.get(e.runner)!.fate = 'broken'; break
      case 'leave': runners.get(e.runner)!.fate = 'left'; break
      case 'treasury':
        if (e.sum !== bank) { put(gifts, { ...whose(e.source), how: 'sum', amount: e.sum - bank }); if (e.source.by === 'building') given.set(e.source.id, (given.get(e.source.id) ?? 0) + e.sum - bank) }
        if (e.mult !== extra) put(steps, { ...whose(e.source), how: 'add', amount: near(e.mult - extra) })
        bank = e.sum; extra = e.mult
        break
      case 'combo': combo = { id: e.combo, mult: near(e.mult - extra) }; mult = e.mult; sum = e.sum; break
      case 'paintSet': steps.push({ by: 'paint', id: e.color, name: PAINT_SET[e.color], how: 'add', amount: e.add, to: near(e.mult) }); mult = e.mult; break
      case 'scoreStep':
        if (e.sum !== sum) put(gifts, { ...whose(e.source), how: 'sum', amount: e.sum - sum })
        if (e.mult !== mult) { const times = factor(e.source); steps.push(times ? { ...whose(e.source), how: 'mul', amount: times, to: near(e.mult) } : { ...whose(e.source), how: 'add', amount: near(e.mult - mult), to: near(e.mult) }) }
        sum = e.sum; mult = e.mult
        break
    }
  }
  // Указы входят в множитель комбинации: показываем их отдельной строкой, если сложение сходится.
  const def = COMBOS.find((c) => c.id === combo.id)!, level = before.comboLevels[combo.id] ?? 0
  if (level && combo.mult === def.mult + def.up * level) { steps.unshift({ by: 'decree', id: combo.id, name: 'Указ', how: 'add', amount: def.up * level }); combo.mult = def.mult }

  let so = combo.mult
  for (const s of steps) so = s.to ??= near(so + s.amount)

  const mine = [...runners.values()].filter((r) => r.die !== null), out = new Set(mine.map((r) => r.die))
  const twins = [...runners.values()].filter((r) => r.die === null && r.fate === 'arrived')
  const waited = before.tray.filter((t) => !out.has(t.die)).map((t) => { const d = before.dice.find((x) => x.id === t.die)!; return { kind: d.kind, pips: d.faces[t.face]!.pips, fate: 'gate' as const } })
  const was = before.stats.byBuilding, now = after.stats.byBuilding
  const helpers = [...houses].map(([id, d]) => ({ def: d, name: BUILDINGS.find((b) => b.id === d)?.name ?? '', points: (now[id]?.points ?? 0) - (was[id]?.points ?? 0) + (given.get(id) ?? 0), acts: (now[id]?.acts ?? 0) - (was[id]?.acts ?? 0) }))
  return {
    loads: mine.filter((r) => r.fate === 'arrived').map(({ kind, pips, points }) => ({ kind, pips, points })),
    twins: { count: twins.length, points: twins.reduce((n, r) => n + r.points, 0) },
    lost: [...mine.filter((r) => r.fate !== 'arrived').map((r) => ({ kind: r.kind, pips: r.pips, fate: (r.fate ?? 'stalled') as Fate })), ...waited],
    gifts, helpers: helpers.filter((x) => x.points > 0).sort((a, b) => b.points - a.points).slice(0, 3),
    combo, steps, sum: total.sum, mult: total.mult, total: total.total, gathered: total.gathered, tribute: total.tribute,
  }
}

export const PAINT_SET: Record<Paint, string> = { red: 'Набор красной краски', blue: 'Набор синей краски', yellow: 'Набор жёлтой краски' }

// ───────── Род имени: «Подкова прибавила», «Перо прибавило», «Бубенцы прибавили» ─────────
export type Kin = 'm' | 'f' | 'n' | 'pl'
const ODD: Record<string, Kin> = { 'Две вишни': 'pl', 'Купеческая печать': 'f' }
export function kinOf(name: string): Kin {
  if (ODD[name]) return ODD[name]
  // «Змеиные глаза», «Песочные часы»: множественное число видно по прилагательному.
  if (/^\S+(ые|ие) /.test(name)) return 'pl'
  const words = name.split(' '), adjective = words.length > 1 && /(ый|ий|ой|ая|яя|ое|ее|ье|ья|ьи|ые|ие)$/.test(words[0]!)
  const head = (adjective ? words[1]! : words[0]!).toLowerCase()
  return /[ая]$/.test(head) ? 'f' : /[оеё]$/.test(head) ? 'n' : /[ыи]$/.test(head) ? 'pl' : 'm'
}
const END: Record<Kin, string> = { m: '', f: 'а', n: 'о', pl: 'и' }
export const did = (name: string, verb: string) => `${name} ${verb}${END[kinOf(name)]}`
