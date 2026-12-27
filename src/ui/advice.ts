import { COMBOS, WEAK_COMBOS } from '../content/index.ts'
import { landOf } from '../core/board.ts'
import { core } from '../core/index.ts'
import type { BuildingId, Cell, ComboId, GlyphId, Pips, RunState } from '../core/types.ts'
import { num, plural } from './dom.ts'
import { spell } from './glyphrow.ts'
import { movesOf } from './order.ts'
import type { Turn } from './turns.ts'

/** Тот же бросок, но один кубик стоит в другом месте: грани слева направо, какая из них переехала и что это изменило бы. */
export interface Swing { pips: readonly Pips[]; moved: number; was: number; could: number }
/** Одна фраза о том, что изменить в этот раз. `house`: о каком доме речь, его рисунок стоит вместо имени. `swing`: пример из сыгранного хода. */
export interface Advice { sign: GlyphId; house?: BuildingId; swing?: Swing; text: string }

/** Что показал разбор проигранного раунда. */
export interface Found {
  /** Насколько больше собрал бы раунд, если бы в каждом ходе переставить один кубик. */
  order: number
  /** Ход, в котором порядок решил больше всего. */
  swing?: Swing
  /** Самый выгодный изгиб города, с которого раунд начнётся заново. */
  bend: { house: BuildingId; gain: number } | null
}

const key = (c: Cell) => c.join()
const near = (a: Cell, b: Cell) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) === 1

/** Разбор по шагам: после каждого можно остановиться и дать нарисовать кадр. Считает только ядро. */
export function* study(start: RunState, rolls: readonly RunState[], found: Found): Generator<void> {
  for (const roll of rolls) {
    const was = core.totalOf(roll)
    let could = was, swing: Swing | undefined
    for (const { to, order } of movesOf(roll.tray.map((t) => t.die))) {
      const r = core.apply(roll, { type: 'order', dice: order }), total = r.ok ? core.totalOf(r.state) : 0
      if (r.ok && total > could) { could = total; swing = { pips: r.state.tray.map((t) => roll.dice.find((d) => d.id === t.die)!.faces[t.face]!.pips), moved: to, was, could } }
      yield
    }
    found.order += could - was
    if (swing && could - was > (found.swing ? found.swing.could - found.swing.was : 0)) found.swing = swing
  }
  // Раунд начинается в лавке перед ним, а строить в ней нельзя. Город там тот же, поэтому примеряем изгиб так, будто стройка уже идёт.
  const town: RunState = { ...start, phase: 'build' }
  const { board } = start, land = landOf(start.land), taken = new Set([...board.buildings.map((b) => key(b.cell)), ...board.streets.flatMap((s) => s.cells.map(key))])
  const free = land.cells.filter((c, i) => land.ground[i] === 'grass' && !taken.has(key(c))), seen = new Set<string>()
  let top = 0
  for (const s of board.streets) for (const grab of s.cells.slice(s.from ? 0 : 1, s.into ? undefined : -1)) for (const to of free) {
    const line = core.bendStreet(town, s.id, grab, to), print = line && s.id + line.map(key).join(' ')
    yield
    if (!line || seen.has(print!)) continue
    seen.add(print!)
    const p = core.previewBuild(town, { type: 'pave', street: s.id, cells: line }), gain = p.ok ? p.after - p.before : 0
    yield
    if (gain <= top) continue
    // Дом, который дорога огибает: у него прибавилось касаний больше, чем у других.
    const touches = (cells: readonly Cell[], at: Cell) => cells.filter((c) => near(c, at)).length
    const [host] = board.buildings.map((b) => ({ b, more: touches(line, b.cell) - touches(s.cells, b.cell) })).sort((x, y) => y.more - x.more)
    if (host && host.more > 0) { top = gain; found.bend = { house: host.b.def, gain } }
  }
}

/** Изгиб или порядок, который меняет меньше этой доли, советом не считаем. */
const WORTHY = 0.08
/** Сколько в среднем приносит одна карта и сколько амулет. */
const CARD = 0.2, AMULET = 0.25

/** Хватало ли в лавке перед раундом монет ещё на амулет. Монеты, которые пришли уже в раунде, не в счёт: в лавке их не будет. */
function spared(run: RunState, rolls: readonly RunState[]): boolean {
  const shop = run.start?.shop, coins = Math.min(run.coins, rolls[0]?.coins ?? run.coins), own = new Set(run.amulets.map((a) => a.id))
  return !!shop && run.amulets.length < core.rulesOf(run).hooks && shop.items.some((x) => x.kind === 'amulet' && !x.sold && x.price <= coins && !own.has(x.def))
}

/**
 * Что изменить, когда раунд начнётся заново: перебросы, порядок, карты, дорога и лишние монеты, если впереди снова лавка.
 * Из всего, что игрок упустил, называем то, что принесло бы больше остального.
 */
export function adviceOf(run: RunState, turns: { list: readonly Turn[]; skips: number; rolls?: readonly RunState[] }, found: Found | null): Advice {
  const { list, skips } = turns, mults = core.multsOf(run), multOf = (id: ComboId) => mults[id] ?? COMBOS.find((c) => c.id === id)!.mult
  const all = Math.max(1, run.gathered), lost: [number, Advice][] = []
  const add = (share: number, advice: Advice) => { if (share >= WORTHY) lost.push([share, advice]) }
  const bare = list.filter((t) => WEAK_COMBOS.has(t.combo.id))
  if (bare.length) add((bare.length / list.length) * (multOf('three') - 1), bare.some((t) => t.spare)
    ? { sign: 'reroll', text: 'Трать перебросы, пока не соберёшь три одинаковых.' }
    : { sign: 'mult', text: `Собирай три одинаковых: Сет умножает очки на ${spell(multOf('three'))}.` })
  // Другого порядка хватило бы: это важнее всего остального.
  if (found?.order) { const enough = run.gathered + found.order >= run.tribute; add(found.order / all + (enough ? 100 : 0), { sign: 'first', ...(found.swing && { swing: found.swing }), text: enough ? 'Меняй кубики местами: другого порядка хватило бы.' : `Меняй кубики местами: другой порядок дал бы ещё ${num(found.order)}.` }) }
  if (skips) add(skips * CARD, { sign: 'house', text: `Бери карту каждый ход: ты пропустил ${skips} ${plural(skips, 'карту', 'карты', 'карт')}.` })
  if (spared(run, turns.rolls ?? [])) add(AMULET, { sign: 'shop', text: 'Загляни в лавку: монет хватит ещё на амулет.' })
  if (found?.bend) add(found.bend.gain / Math.max(1, core.totalOf({ ...run, phase: 'build' })), { sign: 'road', house: found.bend.house, text: `Обогни это здание дорогой: ход принесёт на ${num(found.bend.gain)} больше.` })
  if (lost.length) return lost.sort((a, b) => b[0] - a[0])[0]![1]
  // Упущенного нет: зовём к комбинации постарше той, что получалась.
  const top = Math.max(1, ...list.map((t) => multOf(t.combo.id))), next = COMBOS.filter((c) => !WEAK_COMBOS.has(c.id) && (mults[c.id] ?? 0) > top).sort((a, b) => mults[a.id]! - mults[b.id]!)[0]
  return next ? { sign: 'mult', text: `Собирай ${next.name}: множитель вырастет до ${spell(mults[next.id]!)}.` } : { sign: 'reroll', text: 'Попробуй ещё раз, кубики выпадут другие.' }
}
