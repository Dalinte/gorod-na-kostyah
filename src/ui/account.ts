import type { ComboId, DieKindId, GameEvent, LaunchEvent, Paint, Pips, RunState, Source } from '../core/types.ts'
import { AMULETS, BUILDINGS, COMBOS } from '../content/index.ts'
import { numAt } from './num.ts'
import type { Aid } from './aid.ts'
import { makerOf } from './who.ts'

// Разбор хода: откуда взялись очки и множитель. Всё берётся из журнала, интерфейс сам ничего не считает заново.
// Годится и для прогноза: его журнал тот же, что будет у хода.

export type Fate = 'stalled' | 'broken' | 'left' | 'gate'
/** Чья картинка стоит рядом. */
export type Owner = 'amulet' | 'building' | 'die' | 'paint' | 'decree' | 'piece' | 'pips' | 'engraved' | 'kept' | 'twins' | 'other'
interface Who { by: Owner; id: string; name: string }
export interface Step extends Who {
  /** add прибавил к множителю, mul умножил его. */
  how: 'add' | 'mul'
  amount: number
  /** Каким множитель стал после этого шага. */
  to?: number
}
/** Одна строка суммы: сколько очков пришло от точек, дома, амулета, постоянной прибавки или самого кубика. */
export interface Share extends Who { amount: number; acts: number }
export interface Account {
  /** Кубики игрока, которые доехали, по очереди. `pays`: сколько очков казна зачла. */
  loads: readonly { kind: DieKindId; pips: Pips; points: number; pays: number }[]
  twins: { count: number; points: number }
  lost: readonly { kind: DieKindId; pips: Pips; fate: Fate }[]
  /** Очки, которые казна получила без кубика, и от кого. Вместе с кубиками это ровно `sum`. */
  direct: number
  gifts: readonly Share[]
  /** Из чего сложились очки: точки первыми, дальше от большего к меньшему. Сумма строк и остатка ровно `sum`. */
  shares: readonly Share[]
  /** Мелкие вклады, которым не хватило места: одной строкой. */
  rest: { count: number; amount: number; houses: boolean } | null
  /** Кто помог больше всех: насколько меньше принёс бы ход без него. Считает ядро, см. aid.ts. */
  aid?: readonly Aid[]
  /** `pair`: в Столице множитель сложили две казны, малая и большая. `mult` тогда их произведение, а улучшения уже внутри. */
  combo: { id: ComboId; mult: number; pair?: { small: ComboId; mult: number; other: number } }
  steps: readonly Step[]
  sum: number
  mult: number
  total: number
  gathered: number
  tribute: number
}
/** Больше строк на свиток не помещается: остальные вклады идут одной строкой. */
const ROWS = 6

const isLaunch = (e: GameEvent): e is LaunchEvent => 't' in e
const near = (n: number) => Math.round(n * 100) / 100

export function accountOf(before: RunState, events: readonly GameEvent[]): Account | null {
  const all = events.filter(isLaunch), end = all.findIndex((e) => e.e === 'total'), total = all[end]
  if (total?.e !== 'total') return null
  const journal = all.slice(0, end)

  const houses = new Map(before.board.buildings.map((b) => [b.id, b.def]))
  /** `parts`: чей вклад в очки этого кубика. Их сумма всегда равна `points`. */
  interface Rider { die: number | null; kind: DieKindId; pips: Pips; points: number; pays: number; fate: Fate | 'arrived' | null; parts: Map<string, number> }
  const riders = new Map<number, Rider>()
  const names = new Map<string, Who>()
  const key = (who: Who) => { const k = `${who.by}:${who.id}`; names.set(k, who); return k }
  const PIPS = key({ by: 'pips', id: '', name: 'Точки на гранях' }), CUT = key({ by: 'engraved', id: '', name: 'Навсегда' }), KEPT = key({ by: 'kept', id: '', name: 'С прошлого хода' }), TWINS = key({ by: 'twins', id: '', name: 'Копии' })
  const whose = (s: Source): Who => makerOf(before, s, (runner) => riders.get(runner)?.kind ?? 'bone')
  /** Во сколько раз этот предмет умножает при подсчёте. null: он прибавляет. Число берём у предмета: итог казна округляет вниз. */
  const factor = (s: Source): number | null => {
    const w = whose(s), def = w.by === 'amulet' ? AMULETS.find((a) => a.id === w.id) : w.by === 'building' ? BUILDINGS.find((b) => b.id === w.id) : undefined
    for (const e of def?.effects ?? []) if (e.on === 'score') for (const d of Array.isArray(e.do) ? e.do : [e.do]) {
      if (d.op !== 'mult' || d.mul === undefined) continue
      const level = s.by === 'building' ? before.board.buildings.find((b) => b.id === s.id)?.level ?? 1 : before.amulets.find((a) => a.id === w.id)?.level ?? 1
      return typeof d.mul === 'number' ? d.mul : numAt(def!.num, d.mul, level)
    }
    return null
  }

  const steps: Step[] = [], gifts = new Map<string, number>(), acts = new Map<string, number>()
  const plus = (m: Map<string, number>, k: string, n: number) => { if (n) m.set(k, (m.get(k) ?? 0) + n) }
  const give = (id: number, k: string, to: number) => { const r = riders.get(id)!; plus(r.parts, k, to - r.points); r.points = to }
  /** Одинаковые прибавки одного предмета складываются в одну строку. */
  const put = (step: Step) => { const same = steps.find((x) => x.by === step.by && x.id === step.id && x.how === 'add' && step.how === 'add'); if (same) same.amount += step.amount; else steps.push(step) }
  const rain = before.trials.includes('rain')
  let bank = 0, extra = 0, mult = 0, sum = 0
  let combo: Account['combo'] = { id: 'scatter', mult: 1 }
  for (const e of journal) {
    switch (e.e) {
      case 'depart': {
        // Выезжает с точками грани, её постоянной прибавкой и тем, что сберёг с прошлого хода.
        const seat = before.tray.find((t) => t.die === e.die), cut = rain ? 0 : before.dice.find((d) => d.id === e.die)?.faces[seat?.face ?? 0]?.engraved ?? 0, over = e.points - e.pips, carved = Math.max(0, Math.min(over, cut))
        const parts = new Map<string, number>(); plus(parts, PIPS, e.pips); plus(parts, CUT, carved); plus(parts, KEPT, over - carved)
        riders.set(e.runner, { die: e.die, kind: e.kind, pips: e.pips, points: e.points, pays: 0, fate: null, parts })
        break
      }
      case 'act': plus(acts, `building:${houses.get(e.building) ?? ''}`, 1); break
      // Всё, что привезла копия, идёт одной строкой: раздели её по домам, и мастерская, которая её сделала, выглядела бы бесполезной.
      case 'twin': riders.set(e.runner, { die: null, kind: e.kind, pips: e.pips, points: e.points, pays: 0, fate: null, parts: new Map() }); break
      case 'twinMerged': give(e.runner, key(whose(e.source)), riders.get(e.runner)!.points + e.points); break
      // У детали и у звезды срабатывание это каждый кубик, которому она дала очки.
      case 'points': { const who = key(whose(e.source)); give(e.runner, who, e.to); if (e.source.by === 'piece') plus(acts, who, 1); break }
      case 'face': give(e.runner, PIPS, e.points); riders.get(e.runner)!.pips = e.to; break
      case 'kind': riders.get(e.runner)!.kind = e.to; break
      case 'arrive': Object.assign(riders.get(e.runner)!, { pips: e.pips, fate: 'arrived', pays: e.points > 0 && e.pays === 0 ? 0 : 1 }); break
      case 'stall': riders.get(e.runner)!.fate = 'stalled'; break
      case 'break': riders.get(e.runner)!.fate = 'broken'; break
      case 'leave': riders.get(e.runner)!.fate = 'left'; break
      case 'treasury':
        plus(gifts, key(whose(e.source)), e.sum - bank)
        if (e.mult !== extra) put({ ...whose(e.source), how: 'add', amount: near(e.mult - extra) })
        bank = e.sum; extra = e.mult
        break
      case 'combo': combo = { id: e.combo, mult: near(e.mult - extra), ...(e.small ? { pair: { small: e.small.combo, mult: e.small.mult, other: e.small.other } } : null) }; mult = e.mult; sum = e.sum; break
      case 'paintSet': steps.push({ by: 'paint', id: e.color, name: PAINT_SET[e.color], how: 'add', amount: e.add, to: near(e.mult) }); mult = e.mult; break
      case 'scoreStep':
        plus(gifts, key(whose(e.source)), e.sum - sum)
        if (e.mult !== mult) { const times = factor(e.source); steps.push(times ? { ...whose(e.source), how: 'mul', amount: times, to: near(e.mult) } : { ...whose(e.source), how: 'add', amount: near(e.mult - mult), to: near(e.mult) }) }
        sum = e.sum; mult = e.mult
        break
    }
  }
  // Улучшения входят в множитель комбинации: показываем их отдельной строкой, если сложение сходится.
  const def = COMBOS.find((c) => c.id === combo.id)!, level = before.comboLevels[combo.id] ?? 0
  if (!combo.pair && level && combo.mult === def.mult + def.up * level) { steps.unshift({ by: 'decree', id: combo.id, name: 'Улучшение', how: 'add', amount: def.up * level }); combo.mult = def.mult }
  let so = combo.mult
  for (const s of steps) so = s.to ??= near(so + s.amount)

  const everyone = [...riders.values()], home = everyone.filter((r) => r.fate === 'arrived')
  for (const r of home) r.pays = r.pays ? r.points : 0
  const mine = everyone.filter((r) => r.die !== null), out = new Set(mine.map((r) => r.die)), twins = home.filter((r) => r.die === null)
  const waited = before.tray.filter((t) => !out.has(t.die)).map((t) => { const d = before.dice.find((x) => x.id === t.die)!; return { kind: d.kind, pips: d.faces[t.face]!.pips, fate: 'gate' as const } })

  const sums = new Map(gifts)
  for (const r of home) if (r.pays) { if (r.die === null) plus(sums, TWINS, r.pays); else for (const [k, n] of r.parts) plus(sums, k, n) }
  const lines = (m: ReadonlyMap<string, number>): Share[] => [...m].filter(([, n]) => n !== 0).map(([k, amount]) => ({ ...names.get(k)!, amount, acts: acts.get(k) ?? 0 }))
  const rows = lines(sums).sort((a, b) => Number(b.by === 'pips') - Number(a.by === 'pips') || b.amount - a.amount)
  const tail = rows.length > ROWS ? rows.splice(ROWS - 1) : []
  return {
    loads: mine.filter((r) => r.fate === 'arrived').map(({ kind, pips, points, pays }) => ({ kind, pips, points, pays })),
    twins: { count: twins.length, points: twins.reduce((n, r) => n + r.pays, 0) },
    lost: [...mine.filter((r) => r.fate !== 'arrived').map((r) => ({ kind: r.kind, pips: r.pips, fate: (r.fate ?? 'stalled') as Fate })), ...waited],
    direct: [...gifts.values()].reduce((n, x) => n + x, 0), gifts: lines(gifts),
    shares: rows, rest: tail.length ? { count: tail.length, amount: tail.reduce((n, x) => n + x.amount, 0), houses: tail.every((x) => x.by === 'building') } : null,
    combo, steps, sum: total.sum, mult: total.mult, total: total.total, gathered: total.gathered, tribute: total.tribute,
  }
}

const named = (id: ComboId) => COMBOS.find((c) => c.id === id)!.name
/** «Каре и Большой стрит»: в Столице казны называют обе комбинации, в том порядке, в каком их проезжают кубики. */
export const comboName = (id: ComboId, small?: ComboId): string => (!small ? named(id) : id === 'scatter' ? named(small) : `${named(small)} и ${named(id)}`)

export const PAINT_SET: Record<Paint, string> = { red: 'Набор красной краски', blue: 'Набор синей краски', yellow: 'Набор жёлтой краски' }

// ───────── Род имени: «Подкова прибавила», «Перо прибавило», «Бубенцы прибавили» ─────────
export type Kin = 'm' | 'f' | 'n' | 'pl'
const ODD: Record<string, Kin> = { 'Купеческая печать': 'f', Меха: 'pl' }
export function kinOf(name: string): Kin {
  if (ODD[name]) return ODD[name]
  // «Змеиные глаза», «Песочные часы»: множественное число видно по прилагательному.
  if (/^\S+(ые|ие) /.test(name)) return 'pl'
  const words = name.split(' '), adjective = words.length > 1 && /(ый|ий|ой|ая|яя|ое|ее|ье|ья|ьи|ые|ие)$/.test(words[0]!)
  const head = (adjective ? words[1]! : words[0]!).toLowerCase()
  return /[ая]$/.test(head) ? 'f' : /[оеё]$/.test(head) ? 'n' : /[ыи]$/.test(head) ? 'pl' : 'm'
}
/** Окончание прошедшего времени: помог, помогла, помогло, помогли. */
export const END: Record<Kin, string> = { m: '', f: 'а', n: 'о', pl: 'и' }
export const did = (name: string, verb: string) => `${name} ${verb}${END[kinOf(name)]}`
