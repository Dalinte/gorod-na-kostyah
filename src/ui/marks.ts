import type { App } from '../app/contract.ts'
import type { Action, Effect, GlyphId, LaunchEvent, Level, NumTable, RunState } from '../core/types.ts'
import { h, num } from './dom.ts'
import { glyph } from './glyph.ts'
import { amulet, building } from './look.ts'
import { numAt } from './num.ts'
import { portrait } from './portrait.ts'

/** Кому из очереди что-то положено: первому или последнему кубику помогает этот дом или амулет. */
export interface OrderMark { order: 'first' | 'last'; by: 'building' | 'amulet'; id: string; name: string; house: number | null; gain: string; sign: GlyphId; points: number }

const listOf = (e: Effect) => (Array.isArray(e.do) ? e.do : [e.do]) as readonly Action[]
const signed = (n: number) => `${n < 0 ? '−' : '+'}${num(Math.abs(n))}`

/** Что получит кубик: число и значок. `got`: сколько очков предмет прибавит ему на самом деле, считает прогноз. */
function gainOf(e: Effect, table: NumTable | undefined, level: Level, got: number): Pick<OrderMark, 'gain' | 'sign'> & { points?: number } {
  const at = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' ? numAt(table, v as 'a', level) : 0), list = listOf(e), find = <T extends Action['op']>(op: T) => list.find((a): a is Extract<Action, { op: T }> => a.op === op)
  const engrave = find('engrave'), coins = find('coins'), mult = find('mult'), points = find('points'), kind = find('kind')
  if (engrave) return { gain: signed(at(engrave.add)), sign: 'forever' }
  if (coins) return { gain: signed(at(coins.add)), sign: 'coin' }
  if (mult) return { gain: at(mult.add) ? signed(at(mult.add)) : '', sign: 'mult' }
  if (points) return points.mul === undefined ? { gain: signed(got || at(points.add)), sign: 'points', points: got || at(points.add) } : { gain: `×${at(points.mul)}`, sign: 'points' }
  if (kind) return { gain: '', sign: 'fire' }
  if (find('twin')) return { gain: '', sign: 'copy' }
  if (find('face')) return { gain: '', sign: 'prev' }
  return { gain: '', sign: 'die' }
}

/**
 * Метки очереди. Дом считается, только если первый или последний кубик на самом деле проедет мимо него:
 * это видно по прогнозу. В тумане прогноза нет, и метка стоит у каждого, кто смотрит на очередь.
 */
export function orderMarks(app: App, run: RunState): OrderMark[] {
  const guess = app.rules().hideForecast ? null : app.forecast(), events = guess?.events ?? []
  const runner = (order: 'first' | 'last') => guess?.runners.find((r) => r.die === run.tray.at(order === 'first' ? 0 : -1)?.die)?.runner
  const own = (e: LaunchEvent, by: 'building' | 'amulet', key: number) => 'source' in e && e.source.by === by && (e.source.by === 'building' ? e.source.id : (e.source as { index: number }).index) === key
  const marks = (by: 'building' | 'amulet', key: number, def: { id: string; name: string; effects: readonly Effect[]; num: NumTable }, level: Level) => def.effects.flatMap((e): OrderMark[] => {
    const order = e.if?.order
    if (!order) return []
    const r = runner(order), points = events.reduce((n, x) => n + (x.e === 'points' && x.runner === r && own(x, by, key) ? x.to - x.from : 0), 0)
    const works = !guess || events.some((x) => ('runner' in x && x.runner === r && (own(x, by, key) || (by === 'building' && x.e === 'act' && x.building === key))))
    return works ? [{ order, by, id: def.id, name: def.name, house: by === 'building' ? key : null, points: 0, ...gainOf(e, def.num, level, points) }] : []
  })
  return [
    ...run.board.buildings.filter((b) => b.id !== run.closedBuilding).flatMap((b) => marks('building', b.id, building(b.def), b.level)),
    ...run.amulets.flatMap((a, i) => marks('amulet', i, amulet(a.id), a.level ?? 1)),
  ]
}

/**
 * Метка под кубиком: портреты помощников и прибавка. Чистые очки разных помощников складываются в одну бирку.
 * `meet` учит бирку рассказывать о помощнике. Их несколько: у каждого портрета свой рассказ.
 */
export function markChips(marks: readonly OrderMark[], meet: (el: HTMLElement, m: OrderMark) => void): HTMLElement[] {
  const points = marks.filter((m) => m.points > 0), rest = marks.filter((m) => m.points <= 0), sum = points.reduce((n, m) => n + m.points, 0)
  const chip = (of: readonly OrderMark[], gain: string, sign: GlyphId) => {
    const faces = of.slice(0, 3).map(portrait), el = h('span', { class: 'order-mark' }, faces, gain && h('b', null, gain), glyph(sign))
    if (of.length === 1) meet(el, of[0]!)
    else faces.forEach((face, i) => meet(face, of[i]!))
    return el
  }
  return [...(points.length ? [chip(points, signed(sum), 'points')] : []), ...rest.map((m) => chip([m], m.gain, m.sign))]
}
