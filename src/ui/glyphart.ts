import type { GlyphId } from '../core/types.ts'

// Рисунки значков: поле 32×32, заливка и тёмный контур, две-три краски. На 16 пикселях линия ровно вдвое тоньше.
// Здесь только строки SVG, без страницы: лист значков собирает и обычный скрипт.

const INK = '#2a1a10', GOLD = '#f6bf3a', SHINE = '#ffe595', BRONZE = '#b9791a', RED = '#dc4430', BONE = '#fbf1dc', DUSK = '#cdb489'
const BLUE = '#4d9cc6', SKY = '#c3e8f4', VIOLET = '#8e63bb', GREEN = '#4fa65a', STONE = '#b3ab9d', BRICK = '#cf5a30', WOOD = '#b07a45', TEAL = '#5fd6c2'

const SPOTS: Record<number, readonly (readonly [number, number])[]> = {
  0: [], 1: [[.5, .5]], 2: [[.29, .71], [.71, .29]], 3: [[.25, .75], [.5, .5], [.75, .25]],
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

const ART: Record<GlyphId, string> = {
  // ───────── Что получаешь ─────────
  points: shape(STAR, GOLD) + flat('M16 6.4l2.6 6.7-2.6 8.3-5-1.2 1-4.5-3.7-3.6 5.1-.5z', SHINE),
  mult: `<g transform="rotate(45 16 16)">${shape('M11.6 3.6h8.8v8h8v8.8h-8v8h-8.8v-8h-8v-8.8h8z', RED)}</g>` + flat('M8.6 8.4l3-1 4.4 4.7 4.4-4.7 2 .3-6.4 6.9z', '#ff8a6b'),
  coin: ball(16, 16, 12.6, GOLD) + `<rect x="12.4" y="8.6" width="7.2" height="14.8" rx="2.4" fill="${SHINE}" stroke="${BRONZE}" stroke-width="2"/>`,
  cells: shape('M9 9h9.4v6.6c0 2 2 2.9 5 3.7 3.9 1 5.6 2.8 5.6 5.7v2.6H9z', '#d28b45') + `<rect x="7" y="3.6" width="13.4" height="6" rx="2" fill="#f3d6a2"/>` + `<path d="M8 28h21.4" fill="none" stroke-width="3.6"/>`,
  reroll: line('M5 12.5A12 12 0 0 1 26 9.4', TEAL, 3) + line('M27 19.5A12 12 0 0 1 6 22.6', TEAL, 3) + shape('M29.4 3.4l.6 9.2-8.6-3.2z', TEAL, 'stroke-width="2"') + shape('M2.6 28.6L2 19.4l8.6 3.2z', TEAL, 'stroke-width="2"') + die(10, 10, 12, 1),
  turn: ball(16, 16, 12.8, GREEN) + shape('M12.4 9.2v13.6L23.4 16z', BONE, 'stroke-width="2"'),

  // ───────── Про кубик ─────────
  die: die(4, 4, 24, 5),
  first: die(20, 18.5, 10.4, 0, DUSK) + die(2.4, 13.6, 15.6, 1) + `<path d="M12 14V2.4" fill="none" stroke-width="2.6"/>` + shape('M12 2.6h16.6l-3.4 4.6 3.4 4.6H12z', RED) + `<path d="M16.8 5.6l2.6-1.3v6" fill="none" stroke="${BONE}" stroke-width="2.2"/>`,
  last: die(1.6, 18.5, 10.4, 0, DUSK) + die(14, 13.6, 15.6, 1) + `<path d="M15.6 14V2.4" fill="none" stroke-width="2.6"/><rect x="15.6" y="2.4" width="14.4" height="9.6" fill="${BONE}"/>` + flat('M16.8 3.4h4v3.8h-4zM24.8 3.4h4v3.8h-4zM20.8 7.2h4V11h-4z', INK),
  prev: die(1.8, 15, 13.4, 1) + die(17.4, 15, 12.8, 0, DUSK) + line('M24 11.4C22 4.6 12.4 3.6 9.4 8', BLUE, 2.8, 2) + shape('M4.6 5.4l9 1.4-6.4 6.2z', BLUE, 'stroke-width="2"'),
  copy: die(3, 3, 18, 2) + die(11, 11, 18, 2, SKY, 'fill-opacity=".72" stroke-opacity=".78"'),
  faceUp: die(2, 11.6, 17.4, 3) + shape('M24.6 3l6 8.4h-3.4v15.2h-5.2V11.4h-3.4z', GREEN),
  faceDown: die(2, 11.6, 17.4, 3) + shape('M24.6 28l6-8.4h-3.4V4.4h-5.2v15.2h-3.4z', BRICK),
  flip: die(2, 2, 14, 1) + die(16, 16, 14, 6) + line('M20.4 6.4c3.6 0 5.2 1.6 5.2 4.4', VIOLET, 2.6, 1.9) + shape('M21.4 9.6h8.4l-4.2 4.8z', VIOLET, 'stroke-width="1.8"') + line('M11.6 25.6c-3.6 0-5.2-1.6-5.2-4.4', VIOLET, 2.6, 1.9) + shape('M10.6 22.4H2.2l4.2-4.8z', VIOLET, 'stroke-width="1.8"'),
  forever: shape('M10.4 2.8h11.2l7.6 7.6v11.2l-7.6 7.6H10.4l-7.6-7.6V10.4z', BRICK) + `<path d="M16 16c-2.6-3.6-4.4-4.8-6.2-4.8a4.8 4.8 0 0 0 0 9.6c1.8 0 3.6-1.2 6.2-4.8s4.4-4.8 6.2-4.8a4.8 4.8 0 0 1 0 9.6c-1.8 0-3.6-1.2-6.2-4.8z" fill="none" stroke="#ffe9b0" stroke-width="3.2"/>`,
  wild: shape('M16 23C16 12 13 6 8.5 6 5 6 3.2 10 3.5 15.4 5.5 12 8 13 8 23z', VIOLET) + shape('M16 23c0-11 3-17 7.5-17 3.5 0 5.3 4 5 9.400C26.500 12 24 13 24 23z', GREEN) + shape('M10.600 23C11 15 13.200 9 16 4.600 18.800 9 21 15 21.400 23z', RED) + `<rect x="6.400" y="21.800" width="19.200" height="6.600" rx="2.200" fill="${GOLD}"/>` + ball(3.8, 16.8, 2.6, GOLD) + ball(28.2, 16.8, 2.6, GOLD) + ball(16, 4.4, 2.8, GOLD),
  stall: die(2, 5, 19.4, 3) + ball(22.6, 21.6, 8, RED) + `<path d="M18.800 21.600h7.600" fill="none" stroke="${BONE}" stroke-width="3.400"/>`,

  // ───────── Про город ─────────
  house: `<rect x="21" y="5" width="4.600" height="8" fill="${BRICK}"/>` + shape('M6.600 14h18.800v14.400H6.600z', '#f3dcae') + shape('M16 3.400L29.800 16.200H2.200z', RED) + shape('M12.800 28.400v-8.200h6.400v8.200z', WOOD, 'stroke-width="2"'),
  near: shape('M3.400 17h11.800v11.400H3.400z', '#f3dcae') + shape('M16.800 17h11.800v11.400H16.800z', '#f3dcae') + shape('M9.200 6.600L16.400 18H1.600z', RED) + shape('M22.800 6.600L30.400 18H15.600z', BLUE),
  pass: line('M2.600 27.600h26.800', STONE, 3.600, 1.800) + die(12.600, 4, 17, 5) + line('M3.200 8.200h5.600', SKY, 2.200, 1.700) + line('M2.600 14h5', SKY, 2.200, 1.700) + line('M4.600 19.800h4.200', SKY, 2.200, 1.700),
  corner: line('M9.600 30V17.600c0-5 3-8 8-8H30', STONE, 10.400, 2.200) + `<path d="M9.600 29v-3.600M10 17.200c.6-4.200 3-6.800 7.200-7.400M25.400 9.600H29" fill="none" stroke="${BONE}" stroke-width="2.400"/>`,
  road: shape('M11.400 3h9.200l8.200 26H3.200z', STONE) + `<path d="M16 6.400v2.400M16 13.200v4M16 21.800v5" fill="none" stroke="${BONE}" stroke-width="2.800"/>`,
  water: `<rect x="3" y="5" width="26" height="22" rx="5" fill="${BLUE}"/><path d="M6.600 13.400c1.600-2.600 3.200-2.600 4.700 0s3.100 2.600 4.700 0 3.100-2.600 4.700 0 3.100 2.600 4.700 0M6.600 20.600c1.600-2.600 3.200-2.600 4.700 0s3.100 2.600 4.700 0 3.100-2.600 4.700 0 3.100 2.600 4.700 0" fill="none" stroke="#eaf8fd" stroke-width="2.600"/>`,
  empty: `<rect x="4" y="4" width="24" height="24" rx="5" fill="#a9cd6d" stroke-width="2.600" stroke-dasharray="5.200 4.400"/>`,
  level: shape('M5 22.600L16 13l11 9.600v6.600L16 19.600 5 29.200z', BRONZE) + shape('M5 12.800L16 3.200l11 9.600v6.600L16 9.800 5 19.400z', GOLD),
  unique: shape('M9 4.600h14l6.600 8.200L16 28.800 2.400 12.800z', '#b27be0') + flat('M10 5.800h12l1.600 6H8.400z', '#e6cdf8') + `<path d="M3.400 12.800h25.200M11.600 12.800L16 27.400l4.400-14.600" fill="none" stroke-width="1.700"/>`,
  repeat: line('M5.600 15.600v-2.800c0-2.800 1.400-4.200 4.200-4.200h11', BLUE, 3.200, 2) + shape('M20.400 3.200l9 5.400-9 5.400z', BLUE, 'stroke-width="2"') + line('M26.400 16.400v2.800c0 2.800-1.400 4.200-4.200 4.200h-11', BLUE, 3.200, 2) + shape('M11.600 18l-9 5.400 9 5.400z', BLUE, 'stroke-width="2"'),

  // ───────── Как часто ─────────
  once: ball(14.600, 14.600, 11.800, BONE) + `<path d="M10.800 10.800l4.600-2.600v13" fill="none" stroke-width="3.800"/>` + line('M18.600 24.600l3.400 3.200 6.800-8', GREEN, 3, 2),
  nth: ball(5.600, 18, 3.900, DUSK) + ball(14.800, 18, 3.900, DUSK) + ball(25.200, 18, 5.300, GOLD) + shape('M25.200 10.400l-3.600-5.400h7.200z', RED, 'stroke-width="1.800"'),

  // ───────── Стихии ─────────
  fire: shape('M17 2.600c.6 6 9.400 9.400 9.400 17.400 0 5.800-4.600 9.600-10.400 9.600S5.600 25.800 5.600 20c0-4 2-6.600 4.200-8.800.4 2.400 1.200 3.800 2.800 4.400C12 10.600 13.600 5.600 17 2.600z', '#f3742b') + flat('M16.400 16c.4 3 4.600 4.200 4.600 7.800 0 2.600-2.200 4.200-5 4.200s-5-1.600-5-4.200c0-2 1.200-3.200 2.200-4.200.4.8.8 1.200 1.400 1.400-.2-1.800.4-3.600 1.800-5z', '#ffd75e'),
  glass: `<rect x="3.600" y="3.600" width="24.800" height="24.800" rx="5.600" fill="#bdeaf5"/>` + flat('M7 12.600L12.600 7h4.200L7 16.800z', '#fff') + `<path d="M19.600 4l-3.400 8.400 5 4.400-6.400 4.800 1.600 6.400M21.200 16.800l6.600-1.600M14.800 21.600L6 23.400" fill="none" stroke-width="2"/>`,
  paint: shape('M16.400 3.600c7.600 0 13.200 4.600 13.200 10.800 0 4.600-3.200 6-6.400 6-3 0-3.800 1.800-2.800 4 1.200 2.600-.6 4.600-4.400 4.600-7.600 0-13.600-5.400-13.600-12.400S8.600 3.600 16.400 3.600z', '#ecc78d') + `<g stroke-width="1.500">${ball(9, 13.4, 3, RED)}${ball(16.2, 9, 3, BLUE)}${ball(23.4, 12.6, 3, '#f7d03d')}</g>` + ball(10.6, 21.4, 2.3, INK, 'stroke="none"'),
  grave: shape('M7.400 28V13.200a8.600 8.600 0 0 1 17.200 0V28z', '#bfb8ab') + `<path d="M16 9.600v11.400M12 13.600h8" fill="none" stroke-width="2.800"/>` + line('M4.200 28.400h23.600', '#7ba14c', 2.400, 1.600),
  heat: shape('M11.800 7a4.200 4.200 0 0 1 8.400 0v10.800a7 7 0 1 1-8.400 0z', BONE) + flat('M14.400 11.600h3.200v8a4.600 4.600 0 1 1-3.200 0z', RED) + `<path d="M24 6.400h3.400M24 11.400h3.400M24 16.400h3.400" fill="none" stroke-width="2.200"/>`,

  // ───────── Забег ─────────
  goal: ball(16, 16, 13, RED) + ball(16, 16, 8.6, BONE, 'stroke="none"') + ball(16, 16, 4.4, RED, 'stroke="none"'),
  shop: `<path d="M6.400 13v10M25.600 13v10" fill="none" stroke-width="2.800"/><rect x="3.600" y="20.800" width="24.800" height="7.800" rx="1.400" fill="${WOOD}"/>` + shape('M5.600 3.600h20.800l4 9.400c0 1.800-1.200 3-2.800 3s-2.900-1.200-2.900-3c0 1.800-1.300 3-2.900 3S19 14.800 19 13c0 1.800-1.300 3-3 3s-3-1.200-3-3c0 1.800-1.200 3-2.800 3s-2.900-1.200-2.900-3c0 1.800-1.300 3-2.900 3s-2.800-1.200-2.800-3z', BONE) + flat('M6.400 4.800h4l-1.800 9.400c-.8 1-3.600.8-4-.6zM13.800 4.800h4.400l.4 8.600c-.6 1.800-4.600 1.800-5.200 0zM21.600 4.800h4l1.800 8.800c-.4 1.400-3.200 1.600-4 .6z', RED),
  trial: shape(WAX, '#b8242f') + ball(16, 16, 9.6, '#d43a42', 'stroke="none"') + `<g stroke="none">${ball(16, 14.4, 6.6, BONE)}<rect x="12.400" y="18" width="7.200" height="5.200" rx="1.400" fill="${BONE}"/>${ball(13.4, 15, 1.9, INK)}${ball(18.6, 15, 1.9, INK)}<path d="M15 20.800h.9v2.600H15zM16.500 20.800h.9v2.600h-.9z" fill="${INK}"/></g>`,
  crown: shape('M4 9.600l6.600 6L16 5.600l5.400 10 6.600-6-2.400 17.600H6.400z', GOLD) + ball(4, 9, 2.300, SHINE) + ball(16, 5, 2.300, SHINE) + ball(28, 9, 2.300, SHINE) + ball(16, 20.800, 2.600, RED, 'stroke-width="1.600"'),
  amulet: line('M6.400 3.400c0 8 4 12.200 9.600 12.200s9.600-4.200 9.600-12.200', '#e0a15a', 2, 1.600) + ball(16, 21.400, 7.600, GOLD) + ball(16, 21.400, 3.600, TEAL, 'stroke-width="1.800"'),
  candle: shape('M10.800 14.600h10.400V27H10.800z', BONE) + flat('M12 15.800h4.200v4.600c0 1.400-1.800 1.400-1.800 0 0-1-1-1-1 0H12z', '#fff') + shape('M5.600 26h20.800l-2.400 3.600H8z', GOLD) + shape('M16 2.200c3 3.400 4 5 4 7a4 4 0 0 1-8 0c0-2 1-3.600 4-7z', '#ffb03a'),
  fresh: shape('M14.200 5c1.500 8.200 4.100 10.800 12.200 12.400-8.100 1.600-10.700 4.200-12.200 12.400C12.700 21.600 10.100 19 2 17.400 10.100 15.800 12.700 13.200 14.200 5z', TEAL) + shape('M25.200 2c.8 3.800 1.800 4.800 5.400 5.600-3.600.8-4.600 1.800-5.400 5.600-.8-3.800-1.800-4.800-5.400-5.600 3.600-.8 4.600-1.800 5.400-5.600z', GOLD, 'stroke-width="1.900"'),
}

/** Готовый рисунок: строка SVG. */
export const glyphSvg = (id: GlyphId): string =>
  `<svg viewBox="0 0 32 32" stroke="${INK}" stroke-width="2.4" stroke-linejoin="round" stroke-linecap="round">${ART[id]}</svg>`

/** Как понятие называется вслух. Порядок этот же и на листе значков. */
export const GLYPH_NAMES: Record<GlyphId, string> = {
  points: 'очки', mult: 'множитель', coin: 'монета', cells: 'клетки пути', reroll: 'переброс', turn: 'ход',
  die: 'кубик', first: 'первый кубик', last: 'последний кубик', prev: 'прошлый кубик', copy: 'копия', faceUp: 'грань выше', faceDown: 'грань ниже',
  flip: 'перевернуть', forever: 'навсегда', wild: 'джокер', stall: 'не доехал',
  house: 'дом', near: 'соседние дома', pass: 'кубик проезжает мимо', corner: 'поворот дороги', road: 'дорога', water: 'вода', empty: 'пустая клетка',
  level: 'уровень', unique: 'уникальный', repeat: 'повтор',
  once: 'раз за ход', nth: 'каждый раз по счёту',
  fire: 'огонь', glass: 'стекло', paint: 'краска', grave: 'могила', heat: 'жар',
  goal: 'цель', shop: 'лавка', trial: 'испытание', crown: 'победа', amulet: 'амулет', candle: 'свеча', fresh: 'новое',
}
