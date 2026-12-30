import type { GlyphId, Pips } from '../core/types.ts'
import type { Token } from './glyphrow.ts'

// Рисунки значков: поле 32×32, заливка и тёмный контур, две-три краски. На 16 пикселях линия ровно вдвое тоньше.
// Здесь только строки SVG, без страницы: лист значков собирает и обычный скрипт.

/** Вспомогательные рисунки: их нет в общем словаре понятий, они живут только внутри строки. */
export type ExtraId = 'pips' | 'crowd' | 'dyed' | 'dyes' | 'red' | 'blue' | 'yellow' | 'lastTurn' | 'wood' | 'trade' | 'kinds' | 'blank' | 'back' | 'renew' | 'anew' | 'retry' | 'begin'
export type MarkId = GlyphId | ExtraId

const INK = '#2a1a10', GOLD = '#f6bf3a', SHINE = '#ffe595', BRONZE = '#b9791a', RED = '#dc4430', ORANGE = '#e8692a', BONE = '#fbf1dc', DUSK = '#cdb489'
const BLUE = '#4d9cc6', SKY = '#c3e8f4', VIOLET = '#8e63bb', GREEN = '#4fa65a', STONE = '#b3ab9d', BRICK = '#cf5a30', WOOD = '#b07a45', TEAL = '#5fd6c2'

const SPOTS: Record<number, readonly (readonly [number, number])[]> = {
  0: [], 1: [[.5, .5]], 2: [[.29, .71], [.71, .29]], 3: [[.25, .75], [.5, .5], [.75, .25]], 4: [[.28, .28], [.72, .28], [.28, .72], [.72, .72]],
  5: [[.26, .26], [.74, .26], [.5, .5], [.26, .74], [.74, .74]], 6: [[.29, .24], [.29, .5], [.29, .76], [.71, .24], [.71, .5], [.71, .76]],
}
/** Грань кубика: угол, сторона, сколько точек. */
function die(x: number, y: number, side: number, pips: number, fill = BONE, more = ''): string {
  const r = side * (pips === 1 ? .16 : pips === 6 ? .1 : .115)
  const dots = SPOTS[pips]!.map(([a, b]) => `<circle cx="${(x + a * side).toFixed(1)}" cy="${(y + b * side).toFixed(1)}" r="${r.toFixed(1)}"/>`).join('')
  return `<g ${more}><rect x="${x}" y="${y}" width="${side}" height="${side}" rx="${(side * .24).toFixed(1)}" fill="${fill}"/><g fill="${INK}" stroke="none">${dots}</g></g>`
}
/** Линия с тёмной каймой: стрелки, шнурки, дороги. */
const line = (d: string, color: string, width: number, edge = 2.2) =>
  `<path d="${d}" fill="none" stroke-width="${width + edge * 2}"/><path d="${d}" fill="none" stroke="${color}" stroke-width="${width}"/>`
const flat = (d: string, fill: string) => `<path d="${d}" fill="${fill}" stroke="none"/>`
const shape = (d: string, fill: string, more = '') => `<path d="${d}" fill="${fill}" ${more}/>`
const ball = (x: number, y: number, r: number, fill: string, more = '') => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" ${more}/>`

const STAR = 'M16 3.2l3.7 8.7 9.4.8-7.1 6.3 2.1 9.2-8.1-4.8-8.1 4.8 2.1-9.2-7.1-6.3 9.4-.8z'
/** Сургуч с неровным краем. */
const WAX = (() => {
  const at = (i: number, r: number) => `${(16 + r * Math.cos(i * Math.PI / 9)).toFixed(1)} ${(16 + r * Math.sin(i * Math.PI / 9)).toFixed(1)}`
  let d = `M${at(0, 13.6)}`
  for (let i = 1; i < 18; i += 2) d += `Q${at(i, i % 4 === 1 ? 10.6 : 11.8)} ${at(i + 1, i % 3 ? 13.8 : 12.8)}`
  return d + 'z'
})()

const ART: Record<MarkId, string> = {
  // ───────── Что получаешь ─────────
  points: shape(STAR, GOLD) + flat('M16 6.4l2.6 6.7-2.6 8.3-5-1.2 1-4.5-3.7-3.6 5.1-.5z', SHINE),
  // Жетон с шестью гранями, а не голый красный крест: тот читался как «закрыть».
  mult: shape('M16 2.4l11.8 6.8v13.6L16 29.6 4.2 22.8V9.2z', ORANGE) + flat('M16 5.4l8.4 4.9-1.6 1.2L16 7.6l-6.8 3.9-1.6-1.2z', '#ffb27a') + `<g transform="rotate(45 16 16.4)">${flat('M14 8.4h4v6h6v4h-6v6h-4v-6H8v-4h6z', BONE)}</g>`,
  coin: ball(16, 16, 12.6, GOLD) + `<rect x="12.4" y="8.6" width="7.2" height="14.8" rx="2.4" fill="${SHINE}" stroke="${BRONZE}" stroke-width="2"/>`,
  cells: shape('M9 9h9.4v6.6c0 2 2 2.9 5 3.7 3.9 1 5.6 2.8 5.6 5.7v2.6H9z', '#d28b45') + `<rect x="7" y="3.6" width="13.4" height="6" rx="2" fill="#f3d6a2"/>` + `<path d="M8 28h21.4" fill="none" stroke-width="3.6"/>`,
  reroll: line('M5 12.5A12 12 0 0 1 26 9.4', TEAL, 3) + line('M27 19.5A12 12 0 0 1 6 22.6', TEAL, 3) + shape('M29.4 3.4l.6 9.2-8.6-3.2z', TEAL, 'stroke-width="2"') + shape('M2.6 28.6L2 19.4l8.6 3.2z', TEAL, 'stroke-width="2"') + die(10, 10, 12, 1),
  turn: ball(16, 16, 12.8, GREEN) + shape('M12.4 9.2v13.6L23.4 16z', BONE, 'stroke-width="2"'),

  // ───────── Про кубик ─────────
  // Любой кубик объёмный и без главной грани. Плоская грань на карте значит именно её: пятёрка на этом месте читалась как «только пятёркам».
  die: shape('M16 2.8l11.6 6.7L16 16.2 4.4 9.5z', BONE) + shape('M4.4 9.5L16 16.2v13L4.4 22.5z', '#dcc59a') + shape('M27.6 9.5L16 16.2v13l11.6-6.7z', '#efdfba') + `<g fill="${INK}" stroke="none"><ellipse cx="16" cy="9.5" rx="2.7" ry="1.7"/><ellipse cx="7.6" cy="16.2" rx="1.5" ry="2"/><ellipse cx="12.8" cy="22.8" rx="1.5" ry="2"/><ellipse cx="19" cy="23.6" rx="1.4" ry="1.9"/><ellipse cx="21.8" cy="19.4" rx="1.4" ry="1.9"/><ellipse cx="24.7" cy="15.2" rx="1.4" ry="1.9"/></g>`,
  first: die(20, 18.5, 10.4, 0, DUSK) + die(2.4, 13.6, 15.6, 1) + `<path d="M12 14V2.4" fill="none" stroke-width="2.6"/>` + shape('M12 2.6h16.6l-3.4 4.6 3.4 4.6H12z', RED) + `<path d="M16.8 5.6l2.6-1.3v6" fill="none" stroke="${BONE}" stroke-width="2.2"/>`,
  last: die(1.6, 18.5, 10.4, 0, DUSK) + die(14, 13.6, 15.6, 1) + `<path d="M15.6 14V2.4" fill="none" stroke-width="2.6"/><rect x="15.6" y="2.4" width="14.4" height="9.6" fill="${BONE}"/>` + flat('M16.8 3.4h4v3.8h-4zM24.8 3.4h4v3.8h-4zM20.8 7.2h4V11h-4z', INK),
  prev: die(1.8, 15, 13.4, 1) + die(17.4, 15, 12.8, 0, DUSK) + line('M24 11.4C22 4.6 12.4 3.6 9.4 8', BLUE, 2.8, 2) + shape('M4.6 5.4l9 1.4-6.4 6.2z', BLUE, 'stroke-width="2"'),
  copy: die(3, 3, 18, 2) + die(11, 11, 18, 2, SKY, 'fill-opacity=".72" stroke-opacity=".78"'),
  faceUp: die(2, 11.6, 17.4, 3) + shape('M24.6 3l6 8.4h-3.4v15.2h-5.2V11.4h-3.4z', GREEN),
  faceDown: die(2, 11.6, 17.4, 3) + shape('M24.6 28l6-8.4h-3.4V4.4h-5.2v15.2h-3.4z', BRICK),
  flip: die(1.6, 1.6, 14.4, 1) + die(16, 16, 14.4, 6) + line('M19.6 5.4c4.6 0 6.6 1.8 6.6 5', VIOLET, 3.2, 1.8) + shape('M20.8 9.2h10.4l-5.2 5.6z', VIOLET, 'stroke-width="1.8"') + line('M12.4 26.6c-4.6 0-6.6-1.8-6.6-5', VIOLET, 3.2, 1.8) + shape('M11.2 22.8H.8L6 17.2z', VIOLET, 'stroke-width="1.8"'),
  forever: shape('M10.4 2.8h11.2l7.6 7.6v11.2l-7.6 7.6H10.4l-7.6-7.6V10.4z', BRICK) + `<path d="M16 16c-2.6-3.6-4.4-4.8-6.2-4.8a4.8 4.8 0 0 0 0 9.6c1.8 0 3.6-1.2 6.2-4.8s4.4-4.8 6.2-4.8a4.8 4.8 0 0 1 0 9.6c-1.8 0-3.6-1.2-6.2-4.8z" fill="none" stroke="#ffe9b0" stroke-width="3.2"/>`,
  wild: shape('M16 23C16 12 13 6 8.5 6 5 6 3.2 10 3.5 15.4 5.5 12 8 13 8 23z', VIOLET) + shape('M16 23c0-11 3-17 7.5-17 3.5 0 5.3 4 5 9.4C26.5 12 24 13 24 23z', GREEN) + shape('M10.6 23C11 15 13.2 9 16 4.6 18.8 9 21 15 21.4 23z', RED) + `<rect x="6.4" y="21.8" width="19.2" height="6.6" rx="2.2" fill="${GOLD}"/>` + ball(3.8, 16.8, 2.6, GOLD) + ball(28.2, 16.8, 2.6, GOLD) + ball(16, 4.4, 2.8, GOLD),
  stall: die(2, 5, 19.4, 3) + ball(22.6, 21.6, 8, RED) + `<path d="M18.8 21.6h7.6" fill="none" stroke="${BONE}" stroke-width="3.4"/>`,

  // ───────── Про город ─────────
  house: `<rect x="21" y="5" width="4.6" height="8" fill="${BRICK}"/>` + shape('M6.6 14h18.8v14.4H6.6z', '#f3dcae') + shape('M16 3.4L29.8 16.2H2.2z', RED) + shape('M12.8 28.4v-8.2h6.4v8.2z', WOOD, 'stroke-width="2"'),
  near: shape('M3.4 17h11.8v11.4H3.4z', '#f3dcae') + shape('M16.8 17h11.8v11.4H16.8z', '#f3dcae') + shape('M9.2 6.6L16.4 18H1.6z', RED) + shape('M22.8 6.6L30.4 18H15.6z', BLUE),
  pass: line('M2.6 27.6h26.8', STONE, 3.6, 1.8) + die(12.6, 4, 17, 5) + line('M3.2 8.2h5.6', SKY, 2.2, 1.7) + line('M2.6 14h5', SKY, 2.2, 1.7) + line('M4.6 19.8h4.2', SKY, 2.2, 1.7),
  corner: `<g stroke-linecap="butt">${line('M10.4 30V18.4c0-5 3-8 8-8H30', STONE, 11, 2.4)}</g><path d="M10.4 27.2v-3M10.9 17c.8-3.6 3-5.6 6.4-6.1M24.4 10.4h3" fill="none" stroke="${BONE}" stroke-width="2.6"/>`,
  road: shape('M11.4 3h9.2l8.2 26H3.2z', STONE) + `<path d="M16 6.4v2.4M16 13.2v4M16 21.8v5" fill="none" stroke="${BONE}" stroke-width="2.8"/>`,
  water: `<rect x="3" y="5" width="26" height="22" rx="5" fill="${BLUE}"/><path d="M6.6 13.4c1.6-2.6 3.2-2.6 4.7 0s3.1 2.6 4.7 0 3.1-2.6 4.7 0 3.1 2.6 4.7 0M6.6 20.6c1.6-2.6 3.2-2.6 4.7 0s3.1 2.6 4.7 0 3.1-2.6 4.7 0 3.1 2.6 4.7 0" fill="none" stroke="#eaf8fd" stroke-width="2.6"/>`,
  empty: `<rect x="4" y="4" width="24" height="24" rx="5" fill="#a9cd6d" stroke-width="2.6" stroke-dasharray="5.2 4.4"/>`,
  level: shape('M5 22.6L16 13l11 9.6v6.6L16 19.6 5 29.2z', BRONZE) + shape('M5 12.8L16 3.2l11 9.6v6.6L16 9.8 5 19.4z', GOLD),
  unique: shape('M9 4.6h14l6.6 8.2L16 28.8 2.4 12.8z', '#b27be0') + flat('M10 5.8h12l1.6 6H8.4z', '#e6cdf8') + `<path d="M3.4 12.8h25.2M11.6 12.8L16 27.4l4.4-14.6" fill="none" stroke-width="1.7"/>`,
  repeat: line('M5.6 15.6v-2.8c0-2.8 1.4-4.2 4.2-4.2h11', BLUE, 3.2, 2) + shape('M20.4 3.2l9 5.4-9 5.4z', BLUE, 'stroke-width="2"') + line('M26.4 16.4v2.8c0 2.8-1.4 4.2-4.2 4.2h-11', BLUE, 3.2, 2) + shape('M11.6 18l-9 5.4 9 5.4z', BLUE, 'stroke-width="2"'),

  // Те же стрелки, что у переброса, но вокруг карты, а не кубика: обновить карты или полки лавки.
  renew: line('M5 12.5A12 12 0 0 1 26 9.4', GREEN, 3) + line('M27 19.5A12 12 0 0 1 6 22.6', GREEN, 3) + shape('M29.4 3.4l.6 9.2-8.6-3.2z', GREEN, 'stroke-width="2"') + shape('M2.6 28.6L2 19.4l8.6 3.2z', GREEN, 'stroke-width="2"')
    + `<rect x="10.8" y="8.8" width="10.4" height="14.4" rx="2.2" fill="${BONE}" stroke-width="2"/>` + shape('M16 11.4l3.4 3.2h-1v3.2h-4.8v-3.2h-1z', RED, 'stroke="none"'),

  // Стрелка назад вокруг номера раунда, с которого всё начнётся.
  anew: ball(16, 17.6, 8, INK, 'stroke="none"') + line('M15.6 7.6A10 10 0 1 1 6 17.6', GOLD, 3.4) + shape('M17.6 1.4v12.2L7.4 7.5z', GOLD, 'stroke-width="2"') + `<path d="M13.5 15.7l3.1-2.2v8.6" fill="none" stroke="${BONE}" stroke-width="3"/>`,
  // Та же стрелка назад, но вокруг кубика: раунд остаётся, заново идут ходы.
  retry: line('M15.6 6.6A11 11 0 1 1 5 17.6', GOLD, 3.2) + shape('M17.6 .8v11.6L7.6 6.6z', GOLD, 'stroke-width="2"') + die(9.6, 11.4, 12.8, 5),
  begin: die(2.4, 9.4, 19.4, 5) + `<path d="M24.6 2.4v12.4M18.4 8.6h12.4" fill="none" stroke="${INK}" stroke-width="7.4"/><path d="M24.6 3v11.2M19 8.6h11.2" fill="none" stroke="${GOLD}" stroke-width="3.8"/>`,

  // ───────── Как часто ─────────
  once: ball(14.6, 14.6, 11.8, BONE) + `<path d="M10.8 10.8l4.6-2.6v13" fill="none" stroke-width="3.8"/>` + line('M18.6 24.6l3.4 3.2 6.8-8', GREEN, 3, 2),
  nth: ball(5.2, 20.4, 4, DUSK) + ball(14, 20.4, 4, DUSK) + ball(24.2, 19.6, 6, GOLD) + shape('M24.2 11.4l-4.4-7.4h8.8z', RED, 'stroke-width="1.9"'),

  // ───────── Стихии ─────────
  fire: shape('M17 2.6c.6 6 9.4 9.4 9.4 17.4 0 5.8-4.6 9.6-10.4 9.6S5.6 25.8 5.6 20c0-4 2-6.6 4.2-8.8.4 2.4 1.2 3.8 2.8 4.4C12 10.6 13.6 5.6 17 2.6z', '#f3742b') + flat('M16.4 16c.4 3 4.6 4.2 4.6 7.8 0 2.6-2.2 4.2-5 4.2s-5-1.6-5-4.2c0-2 1.2-3.2 2.2-4.2.4.8.8 1.2 1.4 1.4-.2-1.8.4-3.6 1.8-5z', '#ffd75e'),
  glass: `<rect x="3.6" y="3.6" width="24.8" height="24.8" rx="5.6" fill="#bdeaf5"/>` + flat('M7 12.6L12.6 7h4.2L7 16.8z', '#fff') + `<path d="M19.6 4l-3.4 8.4 5 4.4-6.4 4.8 1.6 6.4M21.2 16.8l6.6-1.6M14.8 21.6L6 23.4" fill="none" stroke-width="2"/>`,
  paint: shape('M16.4 3.6c7.6 0 13.2 4.6 13.2 10.8 0 4.6-3.2 6-6.4 6-3 0-3.8 1.8-2.8 4 1.2 2.6-.6 4.6-4.4 4.6-7.6 0-13.6-5.4-13.6-12.4S8.6 3.6 16.4 3.6z', '#ecc78d') + `<g stroke-width="1.5">${ball(9, 13.4, 3, RED)}${ball(16.2, 9, 3, BLUE)}${ball(23.4, 12.6, 3, '#f7d03d')}</g>` + ball(10.6, 21.4, 2.3, INK, 'stroke="none"'),
  grave: shape('M7.4 28V13.2a8.6 8.6 0 0 1 17.2 0V28z', '#bfb8ab') + `<path d="M16 9.6v11.4M12 13.6h8" fill="none" stroke-width="2.8"/>` + line('M4.2 28.4h23.6', '#7ba14c', 2.4, 1.6),
  heat: shape('M11.8 7a4.2 4.2 0 0 1 8.4 0v10.8a7 7 0 1 1-8.4 0z', BONE) + flat('M14.4 11.6h3.2v8a4.6 4.6 0 1 1-3.2 0z', RED) + `<path d="M24 6.4h3.4M24 11.4h3.4M24 16.4h3.4" fill="none" stroke-width="2.2"/>`,

  // ───────── Забег ─────────
  // Цель это тот же красный флажок, что стоит в конце раунда на полосе пути.
  goal: `<path d="M8.6 2.8v26.4" fill="none" stroke-width="3.4"/>` + shape('M10.2 4.2l17.6 6.6-17.6 7.2z', RED) + flat('M11.8 6.6l9.4 3.6-9.4 1.4z', '#ff8a6b'),
  shop: `<path d="M6.4 13v10M25.6 13v10" fill="none" stroke-width="2.8"/><rect x="3.6" y="20.8" width="24.8" height="7.8" rx="1.4" fill="${WOOD}"/>` + shape('M5.6 3.6h20.8l4 9.4c0 1.8-1.2 3-2.8 3s-2.9-1.2-2.9-3c0 1.8-1.3 3-2.9 3S19 14.8 19 13c0 1.8-1.3 3-3 3s-3-1.2-3-3c0 1.8-1.2 3-2.8 3s-2.9-1.2-2.9-3c0 1.8-1.3 3-2.9 3s-2.8-1.2-2.8-3z', BONE) + flat('M6.4 4.8h4l-1.8 9.4c-.8 1-3.6.8-4-.6zM13.8 4.8h4.4l.4 8.6c-.6 1.8-4.6 1.8-5.2 0zM21.6 4.8h4l1.8 8.8c-.4 1.4-3.2 1.6-4 .6z', RED),
  trial: shape(WAX, '#b8242f') + ball(16, 16, 9.6, '#d43a42', 'stroke="none"') + `<g stroke="none">${ball(16, 14.4, 6.6, BONE)}<rect x="12.4" y="18" width="7.2" height="5.2" rx="1.4" fill="${BONE}"/>${ball(13.4, 15, 1.9, INK)}${ball(18.6, 15, 1.9, INK)}<path d="M15 20.8h.9v2.6H15zM16.5 20.8h.9v2.6h-.9z" fill="${INK}"/></g>`,
  crown: shape('M4 9.6l6.6 6L16 5.6l5.4 10 6.6-6-2.4 17.6H6.4z', GOLD) + ball(4, 9, 2.3, SHINE) + ball(16, 5, 2.3, SHINE) + ball(28, 9, 2.3, SHINE) + ball(16, 20.8, 2.6, RED, 'stroke-width="1.6"'),
  amulet: line('M6.4 3.4c0 8 4 12.2 9.6 12.2s9.6-4.2 9.6-12.2', '#e0a15a', 2, 1.6) + ball(16, 21.4, 7.6, GOLD) + ball(16, 21.4, 3.6, TEAL, 'stroke-width="1.8"'),
  candle: shape('M10.8 14.6h10.4V27H10.8z', BONE) + flat('M12 15.8h4.2v4.6c0 1.4-1.8 1.4-1.8 0 0-1-1-1-1 0H12z', '#fff') + shape('M5.6 26h20.8l-2.4 3.6H8z', GOLD) + shape('M16 2.2c3 3.4 4 5 4 7a4 4 0 0 1-8 0c0-2 1-3.6 4-7z', '#ffb03a'),
  fresh: shape('M14.2 5c1.5 8.2 4.1 10.8 12.2 12.4-8.1 1.6-10.7 4.2-12.2 12.4C12.7 21.6 10.1 19 2 17.4 10.1 15.8 12.7 13.2 14.2 5z', TEAL) + shape('M25.2 2c.8 3.8 1.8 4.8 5.4 5.6-3.6.8-4.6 1.8-5.4 5.6-.8-3.8-1.8-4.8-5.4-5.6 3.6-.8 4.6-1.8 5.4-5.6z', GOLD, 'stroke-width="1.9"'),

  // ───────── Только внутри строки ─────────
  // Свои точки грани: они горят золотом, потому что сами приносят очки.
  pips: die(4, 4, 24, 0) + `<g fill="${GOLD}" stroke="${BRONZE}" stroke-width="1.5">${[[10.2, 10.2], [21.8, 10.2], [16, 16], [10.2, 21.8], [21.8, 21.8]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="3.3"/>`).join('')}</g>`,
  crowd: line('M2.6 27.4h26.8', STONE, 3.6, 1.8) + die(1.6, 11.6, 9.4, 1) + die(11.3, 7.6, 9.4, 1) + die(21, 11.6, 9.4, 1),
  dyed: die(4, 4, 24, 0) + flat('M5.2 19c3.6-3.4 6.4-3 10.2-.6s7.4 1.8 11.4-1.8v6c0 2.6-1.8 4.2-4.4 4.2H9.6c-2.6 0-4.4-1.6-4.4-4.2z', RED) + die(4, 4, 24, 5, 'none'),
  dyes: die(4, 4, 24, 0) + flat('M5.2 9.4c0-2.6 1.6-4.2 4.2-4.2h3.4v21.6H9.4c-2.6 0-4.2-1.6-4.2-4.2z', RED) + flat('M12.8 5.2h6.4v21.6h-6.4z', BLUE) + flat('M19.2 5.2h3.4c2.6 0 4.2 1.6 4.2 4.2v13.2c0 2.6-1.6 4.2-4.2 4.2h-3.4z', '#f7d03d') + die(4, 4, 24, 0, 'none'),
  // Краски отличаются и цветом, и знаком: круг, ромб, треугольник. Такие же знаки стоят у едущих кубиков.
  red: die(4, 4, 24, 0, RED) + ball(16, 16, 5.4, BONE, 'stroke-width="1.8"'),
  blue: die(4, 4, 24, 0, BLUE) + shape('M16 9.2l6.8 6.8-6.8 6.8L9.2 16z', BONE, 'stroke-width="1.8"'),
  yellow: die(4, 4, 24, 0, '#f7d03d') + shape('M16 9.6l6.8 11.8H9.2z', BONE, 'stroke-width="1.8"'),
  lastTurn: ball(12.4, 19.6, 10.2, GREEN) + shape('M9.6 14.4v10.4l8.2-5.2z', BONE, 'stroke-width="1.8"') + `<path d="M17.4 13V2.2" fill="none" stroke-width="2.6"/><rect x="17.4" y="2.2" width="12.8" height="8.8" fill="${BONE}"/>` + flat('M18.6 3.2h3.5v3.4h-3.5zM25.6 3.2h3.5v3.4h-3.5zM22.1 6.6h3.5V10h-3.5z', INK),
  wood: die(4, 4, 24, 0, WOOD) + `<path d="M9 24c0-9 5-15 15-15M13.6 25c.4-6 4-10.4 11-11" fill="none" stroke="#7d4f27" stroke-width="2"/>` + `<g fill="${BONE}" stroke="none"><circle cx="10.6" cy="21.4" r="2.6"/><circle cx="16" cy="16" r="2.6"/><circle cx="21.4" cy="10.6" r="2.6"/></g>`,
  trade: shape('M4.4 14.4h14.4v13.8H4.4z', '#f3dcae') + shape('M11.6 4.4L22.4 15.4H.8z', RED) + ball(22.4, 21.6, 7.8, GOLD) + `<rect x="20.2" y="17.4" width="4.4" height="8.4" rx="1.6" fill="${SHINE}" stroke="${BRONZE}" stroke-width="1.6"/>`,
  kinds: die(2, 14.6, 14, 1) + die(9.4, 1.8, 13, 0, GOLD) + die(17.2, 15.6, 13, 0, GREEN),
  blank: `<rect x="4.4" y="4.4" width="23.2" height="23.2" rx="5.6" fill="#fff" fill-opacity=".25" stroke-width="2.2" stroke-dasharray="4.6 4"/>`,
  back: line('M9 9.6h11c5 0 8 2.8 8 7.2s-3 7.2-8 7.2h-9', VIOLET, 3.6, 2) + shape('M11.4 2.8v13.6L2.4 9.6z', VIOLET, 'stroke-width="2"'),
}

const svg = (inner: string, width = 32) => `<svg viewBox="0 0 ${width} 32" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${inner}</svg>`
/** Готовый рисунок: строка SVG. `off`: понятие перечёркнуто. */
export const glyphSvg = (id: MarkId, off = false): string =>
  svg(off ? `<g opacity=".62">${ART[id]}</g><path d="M5 27.4L27.4 4.8" stroke-width="7"/><path d="M5 27.4L27.4 4.8" stroke="${RED}" stroke-width="3.4"/>` : ART[id])
/** Грань с точками: та же рука, что у значков. */
export const faceSvg = (pips: Pips): string => svg(die(4, 4, 24, pips))

const SIGNS: Record<Extract<Token, { is: 'pair' }>['sign'], string> = {
  '=': 'M27 13.4h7M27 19h7', '>': 'M27.6 11.2l6 5-6 5', '<': 'M33.4 11.2l-6 5 6 5', '+': 'M27 16.2h7M30.5 12.7v7', '≠': 'M27 13.4h7M27 19h7M33 9.6l-5 13.2',
}
function pairSvg(t: Extract<Token, { is: 'pair' }>): string {
  const one = (x: number, pips: Pips) => (t.dyed ? `<g transform="translate(${x - 2.8} 1.6) scale(.9)">${ART.dyed}</g>` : die(x, 5, 22, pips))
  return svg(`${one(1.6, t.a)}${one(37.4, t.b)}<path d="${SIGNS[t.sign]}" fill="none" stroke="currentColor" stroke-width="2.8"/>`, 61)
}

// ───────── Строка значков ─────────

/** Число: «+4», а при надстройке «+4 → 10». */
function numberHtml(t: Extract<Token, { is: 'n' }>): string {
  const now = t.was ? t.text.replace(/^[+×≥≤]/, '') : t.text
  return `<b class="g-n${t.bad ? ' bad' : ''}${t.fresh ? ' fresh' : ''}">${t.was ? `<span class="g-was">${t.was}</span><span class="g-to">→</span>` : ''}${now}</b>`
}
export const rowHtml = (tokens: readonly Token[]): string => tokens.map((t) => {
  const fresh = 'fresh' in t && t.fresh ? ' fresh' : ''
  switch (t.is) {
    case 'mark': return `<i class="glyph g-${t.id}${fresh}">${glyphSvg(t.id, t.off)}</i>`
    case 'face': return `<i class="glyph g-face${fresh}">${faceSvg(t.pips)}</i>`
    case 'pair': return `<i class="glyph g-pair${fresh}">${pairSvg(t)}</i>`
    case 'n': return numberHtml(t)
    case 'then': return '<i class="g-then"></i>'
    case 'gap': return '<i class="g-gap"></i>'
  }
}).join('')

/** Как понятие называется вслух. Порядок этот же и на листе значков. */
export const GLYPH_NAMES: Record<GlyphId, string> = {
  points: 'очки', mult: 'множитель', coin: 'монета', cells: 'клетки пути', reroll: 'переброс', turn: 'ход',
  die: 'кубик', first: 'первый кубик', last: 'последний кубик', prev: 'прошлый кубик', copy: 'копия', faceUp: 'грань выше', faceDown: 'грань ниже',
  flip: 'перевернуть', forever: 'навсегда', wild: 'джокер', stall: 'не доехал',
  house: 'здание', near: 'соседние здания', pass: 'кубик проезжает мимо', corner: 'поворот дороги', road: 'дорога', water: 'вода', empty: 'пустая клетка',
  level: 'уровень', unique: 'уникальный', repeat: 'повтор',
  once: 'раз за ход', nth: 'каждый раз по счёту',
  fire: 'огонь', glass: 'стекло', paint: 'краска', grave: 'могила', heat: 'жар',
  goal: 'цель', shop: 'лавка', trial: 'испытание', crown: 'победа', amulet: 'амулет', candle: 'свеча', fresh: 'новое',
}
export const EXTRA_NAMES: Record<ExtraId, string> = {
  pips: 'точки грани',
  crowd: 'все кубики на дороге', dyed: 'крашеный кубик', dyes: 'все краски', red: 'красная краска', blue: 'синяя краска', yellow: 'жёлтая краска', lastTurn: 'последний ход',
  wood: 'деревянный кубик', trade: 'торговое здание', kinds: 'разные кубики', blank: 'пустое место', back: 'назад', renew: 'обновить', anew: 'с первого раунда', retry: 'с первого хода', begin: 'новая игра',
}
const PAIR_NAMES = { '=': 'как у прошлого', '>': 'меньше прошлого', '<': 'на 1 больше прошлого', '+': 'в сумме 7', '≠': 'новая грань' } as const
/** Строка словами: для чтения вслух. */
export const rowWords = (tokens: readonly Token[]): string => tokens.map((t) => {
  switch (t.is) {
    case 'mark': return (t.off ? 'без: ' : '') + ({ ...GLYPH_NAMES, ...EXTRA_NAMES })[t.id]
    case 'face': return `грань ${t.pips}`
    case 'pair': return t.dyed ? 'краска как у прошлого' : t.a === 1 ? '1 как 6' : PAIR_NAMES[t.sign]
    case 'n': return t.was ? `${t.was} станет ${t.text}` : t.text
    case 'then': return ':'
    case 'gap': return ';'
  }
}).join(' ').replace(/ ([:;])/g, '$1')
