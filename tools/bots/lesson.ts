// Урок глазами счетовода. Случая в нём нет, поэтому задачу можно пройти всеми способами сразу: все места, все дороги, все перебросы, все порядки.
import { LESSONS } from '../../src/content/index.ts'
import { graphOf, landOf } from '../../src/core/board.ts'
import { core } from '../../src/core/index.ts'
import { lessonRound } from '../../src/core/lesson.ts'
import { outcome } from '../../src/core/tray.ts'
import type { Cell, Command, LessonId, LessonRound, RunState } from '../../src/core/types.ts'

export const begin = (lesson: LessonId): RunState => core.newRun({ land: 'suburb', guilds: ['smith', 'mirror'], seed: '', unlocked: [], lesson }).state
export const go = (s: RunState, c: Command): RunState | null => { const r = core.apply(s, c); return r.ok ? r.state : null }
/** Урок сразу с этого раунда: прошлые собраны как угодно, а если между ними лавка, игрок стоит в ней. */
export function openRound(lesson: LessonId, round: number): RunState {
  let s = begin(lesson)
  while (s.round < round && s.phase !== 'shop') {
    while (s.offers) s = go(s, places(s, 0)[0]!)!
    s = go({ ...go(s, { type: 'roll' })!, tribute: 0 }, { type: 'launch' })!
    s = go(s, { type: 'openShop' })!
  }
  return s
}

export const pipsOf = (s: RunState) => s.tray.map((q) => s.dice.find((d) => d.id === q.die)!.faces[q.face]!.pips)
/** Сколько клеток дороги касаются этой. */
export const touches = (s: RunState, c: Cell) => s.board.streets[0]!.cells.filter((q) => Math.abs(q[0] - c[0]) + Math.abs(q[1] - c[1]) === 1).length

/** Все места, куда ядро пустит карту. На дорогу здание встаёт двумя способами: она обойдёт его с любой стороны. */
export function places(s: RunState, offer: number): Command[] {
  const land = landOf(s.land), paved = graphOf(s.land, s.board).paved
  return land.cells.flatMap((at, i) => (paved[i] ? (['left', 'right'] as const) : [undefined]).map((side): Command => ({ type: 'take', offer, at, ...(side && { side }) }))).filter((c) => go(s, c))
}

/** Все дороги от ворот до казны не длиннее стольких клеток. */
function roads(s: RunState, max: number): Cell[][] {
  const g = graphOf(s.land, s.board), { land } = g, line = s.board.streets[0]!.cells, first = line[0]!, last = line.at(-1)!, out: Cell[][] = [], used = new Set<number>()
  const at = (c: Cell) => c[0] + c[1] * land.w
  const walk = (cell: number, path: number[]) => {
    if (cell === at(last)) { out.push(path.map((i) => land.cells[i]!)); return }
    const [x, y] = land.cells[cell]!
    if (path.length + Math.abs(x - last[0]) + Math.abs(y - last[1]) > max) return
    for (const next of land.near[cell]!) if (next >= 0 && land.ground[next] === 'grass' && g.buildingAt[next]! < 0 && !used.has(next)) { used.add(next); walk(next, [...path, next]); used.delete(next) }
  }
  used.add(at(first)); walk(at(first), [at(first)])
  return out
}

/** Разные порядки одних и тех же кубиков. */
export function orders<T>(list: readonly T[], key: (x: T) => unknown): T[][] {
  if (list.length < 2) return [[...list]]
  const seen = new Set<unknown>()
  return list.flatMap((x, i) => { if (seen.has(key(x))) return []; seen.add(key(x)); return orders([...list.slice(0, i), ...list.slice(i + 1)], key).map((rest) => [x, ...rest]) })
}

/** Одно решение целиком и что оно принесло. `won`: цель раунда собрана. */
export interface Play { s: RunState; pips: readonly number[]; total: number; won: boolean; tossed: readonly (readonly number[])[]; bought?: string }

/**
 * Все решения одного хода урока. `each` получает каждое.
 * Порядок кубиков перебираем, только если город его замечает: иначе он ничего не меняет.
 */
export function everyPlay(from: RunState, each: (p: Play) => void) {
  const round = lessonRound(from.phase === 'shop' ? { ...from, round: from.round + 1 } : from)!
  /** Итог города с этими гранями в этом порядке: одни и те же кубики сходятся из разных перебросов. */
  const totals = new Map<string, number>()
  const count = (s: RunState, town: string) => { const key = town + pipsOf(s).join(''); let t = totals.get(key); if (t === undefined) totals.set(key, (t = outcome(s).total)); return t }
  const finish = (s: RunState, tossed: Play['tossed'], town: string) => {
    const minds = s.board.buildings.some((b) => b.def === 'twinhouse' || b.def === 'mirrorshop'), pips = pipsOf(s), face = new Map(s.tray.map((q, i) => [q.die, pips[i]!]))
    for (const dice of minds ? orders(s.tray.map((q) => q.die), (d) => face.get(d)) : [s.tray.map((q) => q.die)]) {
      const line = go(s, { type: 'order', dice })!, total = count(line, town)
      each({ s: line, pips: pipsOf(line), total, won: s.gathered + total >= s.tribute, tossed, ...(s.amulets[0] && { bought: s.amulets[0].id }) })
    }
  }
  const toss = (s: RunState, tossed: Play['tossed'], town: string) => {
    finish(s, tossed, town)
    if (s.rerollsLeft) for (let mask = 1; mask < 1 << s.tray.length; mask++) {
      const picked = s.tray.filter((_, i) => mask & (1 << i)).map((q) => q.die)
      toss(go(s, { type: 'reroll', dice: picked })!, [...tossed, picked], town)
    }
  }
  const build = (s: RunState) => {
    if (s.offers) { for (const i of s.offers.keys()) for (const c of places(s, i)) build(go(s, c)!); return }
    const lines = round.bend ? roads(s, 15) : [null]
    for (const cells of lines) { const paved = cells ? go(s, { type: 'pave', street: 'main', cells }) : s; if (paved) toss(go(paved, { type: 'roll' })!, [], JSON.stringify([paved.board, paved.amulets])) }
  }
  if (from.phase === 'shop') for (const item of from.shop!.items.keys()) build(go(go(from, { type: 'buy', item })!, { type: 'leaveShop' })!)
  else build(from)
}

/** Задачи всех уроков: урок и номер раунда. */
export const PUZZLES: readonly { id: LessonId; name: string; round: number; def: LessonRound }[] = LESSONS.flatMap((l) => l.rounds.flatMap((def, i) => (def.puzzle ? [{ id: l.id, name: l.name, round: i + 1, def }] : [])))

/** `node tools/bots/lesson.ts`: таблица задач для `docs/BALANCE.md`. */
if (import.meta.main) {
  console.log('| Урок | Раунд | Цель | Решений | Выигрывают | Лучшее из проигравших | Худшее из выигравших |\n|---|---|---|---|---|---|---|')
  for (const { id, name, round, def } of PUZZLES) {
    let all = 0, won = 0, near = 0, least = Infinity
    everyPlay(openRound(id, round), (p) => { all++; if (p.won) { won++; least = Math.min(least, p.total) } else near = Math.max(near, p.total) })
    console.log(`| ${name} | ${round} | ${def.goal} | ${all} | ${((won / all) * 100).toFixed(1)}% | ${near} | ${least} |`)
  }
}
