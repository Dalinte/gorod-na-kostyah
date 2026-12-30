// Звёзды на поле: каждый раунд лежат на новых клетках, и дорогу к ним игрок ведёт сам.
import { STAR, STARS } from '../content/index.ts'
import { graphOf, landOf, same } from './board.ts'
import { compiled, landDef, type Compiled } from './defs.ts'
import { crammed, greets, newcomer } from './offers.ts'
import { makeRng, shuffle } from './rng.ts'
import { rulesNow } from './rules.ts'
import type { Draft, Events } from './state.ts'
import { bendStreet } from './street.ts'
import type { Cell, PlacedPiece } from './types.ts'

export const isStar = (p: Pick<PlacedPiece, 'def'>) => p.def === STAR.id
const far = (a: Cell, b: Cell) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1])
/** Столько ближних клеток дороги пробуем протянуть к звезде. */
const GRABS = 4

/** Дотянется ли дорога до этой клетки так, чтобы кубики доехали до казны. */
function within(s: Draft, c: Cell, range: number): boolean {
  for (const street of s.board.streets) {
    if (street.from) continue
    for (const grab of street.cells.slice(1, -1).sort((a, b) => far(a, c) - far(b, c)).slice(0, GRABS)) {
      const cells = bendStreet(s, street.id, grab, c)
      if (!cells) continue
      const g = graphOf(s.land, { ...s.board, streets: s.board.streets.map((x) => (x === street ? { ...x, cells } : x)) })
      if (g.gates.every((gate) => g.dist[gate]! < range)) return true
    }
  }
  return false
}

/** Новичок звёзд ещё не видел. */
const unseen = (s: Draft) => newcomer(s) && !s.known!.includes(STAR.id)
/** Прошлые звёзды гаснут, новые ложатся на траву в стороне от дороги. До каждой по отдельности дорога дотянется. */
export function dropStars(s: Draft) {
  const pieces = s.board.pieces.filter((p) => !isStar(p)), old = s.board.pieces.filter(isStar)
  if (pieces.length !== s.board.pieces.length) s.board = { ...s.board, pieces }
  // В лавке новичок только что узнал Зодчего, или начинается первое испытание: звёзды упадут ходом позже.
  if (s.lesson || s.round < landDef(s.land).stars || (unseen(s) && crammed(s))) return
  const land = landOf(s.land), r = makeRng(s.seed, `stars-${s.round}-${s.again ?? 0}`), { range } = rulesNow(s), road = s.board.streets.flatMap((x) => x.cells)
  // Прошлые места тоже заняты: каждый раунд дорогу надо прокладывать заново.
  // Прямо за каруселью и малой казной клетку не видно: стоит она на поле, а место за ней прячет крыша.
  const { ring, small } = landDef(s.land), shade = [ring?.around, small].flatMap((c): Cell[] => (c ? [[c[0], c[1] - 1]] : []))
  const busy = [...road, ...shade, ...old.map((p) => p.cell), ...s.board.buildings.map((b) => b.cell), ...pieces.map((p) => p.cell)], away = (c: Cell) => Math.min(...road.map((x) => far(x, c)))
  const free = land.cells.filter((c, i) => land.ground[i] === 'grass' && !busy.some((x) => same(x, c))), out: Cell[] = []
  for (const [near, last] of STARS.reach) {
    const fits = (c: Cell) => out.every((x) => far(x, c) >= STARS.apart) && within(s, c, range), list = shuffle(r, free)
    // На тесном поле нужного расстояния может не найтись: тогда годится любая клетка, до которой дотянется дорога.
    const cell = list.find((c) => away(c) >= near && away(c) <= last && fits(c)) ?? list.find(fits)
    if (cell) out.push(cell)
  }
  if (!out.length) return
  // Звёзды тоже новинка: в ходу, где игрок видит их впервые, карты знакомые.
  greets(s, [STAR.id])
  const worth = STARS.worth[Math.min(s.round, STARS.worth.length) - 1]!
  s.board = { ...s.board, pieces: [...pieces, ...out.map((cell): PlacedPiece => ({ def: STAR.id, cell, fixed: true, worth }))] }
}

/** Звёзды, которые подождали, падают перед следующим ходом. */
export function lateStars(s: Draft, ev: Events) {
  if (!unseen(s) || s.board.pieces.some(isStar)) return
  dropStars(s)
  if (s.board.pieces.some(isStar)) ev.push({ e: 'starsFell' })
}

const byWorth = new Map<number, Compiled>()
/** Правило звезды со своим числом. */
export function starRule(worth: number): Compiled {
  let c = byWorth.get(worth)
  if (!c) byWorth.set(worth, (c = compiled({ effects: STAR.effects, num: { a: worth } })))
  return c
}
