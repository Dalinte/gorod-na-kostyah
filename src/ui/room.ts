// Где встать подсказке, чтобы не закрыть того, на что игрок сейчас смотрит.
export interface Box { x: number; y: number; w: number; h: number }
export type Side = 'top' | 'bottom' | 'left' | 'right'
/** Выбранное место: с какой стороны предмета, насколько сдвинуто вдоль края и отодвинуто от него. */
export interface Spot { side: Side; shift: number; away: number }

const EDGE = 8
const shared = (a: Box, b: Box) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y))

/** Прямоугольники видимых вещей по селектору. */
export function boxesOf(query: string): Box[] {
  return [...document.querySelectorAll(query)].filter((e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true })).map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height } }).filter((b) => b.w && b.h)
}

/** Куда ляжет листок w×h в этом месте. null: на экран не помещается. */
export function boxAt(spot: Spot, w: number, h: number, at: Box, gap: number): Box | null {
  const flat = spot.side === 'top' || spot.side === 'bottom', room = gap + spot.away
  // Вдоль края листок ездит, пока хвостик ещё достаёт до предмета.
  const slide = spot.shift * Math.max(0, (flat ? at.w + w : at.h + h) / 2 - 26)
  let x = flat ? at.x + at.w / 2 - w / 2 + slide : spot.side === 'left' ? at.x - room - w : at.x + at.w + room
  let y = flat ? (spot.side === 'top' ? at.y - room - h : at.y + at.h + room) : at.y + at.h / 2 - h / 2 + slide
  if (flat ? y < EDGE || y + h > innerHeight - EDGE : x < EDGE || x + w > innerWidth - EDGE) return null
  if (flat) x = Math.max(EDGE, Math.min(innerWidth - w - EDGE, x))
  else y = Math.max(EDGE, Math.min(innerHeight - h - EDGE, y))
  return { x, y, w, h }
}

/** Насколько плохо это место: сколько важного закрыто и как далеко оно от предмета. Ноль это рядом и ничего не закрыто. */
export function costOf(spot: Spot, w: number, h: number, at: Box, gap: number, sides: readonly Side[], blocks: readonly { box: Box; weight: number }[]): number {
  const box = boxAt(spot, w, h, at, gap)
  if (!box) return Infinity
  // Закрыть краешек почти так же плохо, как половину: за каждую задетую вещь платим ещё и постоянную цену.
  const hidden = [...blocks, { box: at, weight: 4 }].reduce((n, b) => { const s = shared(box, b.box); return s > 6 ? n + b.weight * (4 + (60 * s) / Math.min(w * h, b.box.w * b.box.h)) : n }, 0)
  return hidden + sides.indexOf(spot.side) * 0.8 + Math.abs(spot.shift) * 0.7 + spot.away * 0.015
}

/** Лучшее место из всех. `sides`: желанные стороны по порядку. */
export function findSpot(w: number, h: number, at: Box, gap: number, sides: readonly Side[], blocks: readonly { box: Box; weight: number }[]): { spot: Spot; cost: number } {
  let best: { spot: Spot; cost: number } = { spot: { side: sides[0]!, shift: 0, away: 0 }, cost: Infinity }
  const step = innerHeight / 40
  for (const side of sides) for (const away of [0, 1, 2, 3, 5, 7]) for (const shift of [0, -0.3, 0.3, -0.6, 0.6, -1, 1]) {
    const spot = { side, shift, away: away * step }, cost = costOf(spot, w, h, at, gap, sides, blocks)
    if (cost < best.cost) best = { spot, cost }
    if (best.cost === 0) return best
  }
  return best
}
