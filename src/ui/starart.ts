import { h } from './dom.ts'
import { glyphSvg } from './glyphart.ts'

// Звезда с поля рисунком: та же плита, что лежит в городе. Кольцо из камней, тёмный круг и звезда, которой игра пишет очки.
// Размеры и камни взяты у `src/scene/stars.ts`. Дорога прошла через звезду, и кольцо золотится.

/** Радиусы кольца снаружи и изнутри в поле 64×64. */
const RING = 29.6, IN = 20.8, STONES = 11
const tones = { grass: ['#a79884', '#93856f', '#b3a48e', '#9d8f7b', '#887b68'], road: ['#f2c65e', '#dda63c', '#ffd980', '#e8b549', '#cf9630'] } as const

const stone = (i: number, fill: string) => {
  const from = (i / STONES) * Math.PI * 2 + 0.05, to = ((i + 1) / STONES) * Math.PI * 2 - 0.05, at = (a: number, r: number) => `${(32 + Math.cos(a) * r).toFixed(1)} ${(32 + Math.sin(a) * r).toFixed(1)}`
  return `<path d="M${at(from, RING)}A${RING} ${RING} 0 0 1 ${at(to, RING)}L${at(to, IN)}A${IN} ${IN} 0 0 0 ${at(from, IN)}z" fill="${fill}"/>`
}
/** `lit`: через звезду идёт дорога. */
export const starSvg = (lit: boolean): string => {
  const list = lit ? tones.road : tones.grass, star = glyphSvg('points').replace('<svg ', '<svg x="4.6" y="3.4" width="54.8" height="54.8" ')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="128" height="128"><circle cx="32" cy="32" r="31.6" fill="#2b2118"/>${Array.from({ length: STONES }, (_, i) => stone(i, list[(i * 3) % list.length]!)).join('')}<circle cx="32" cy="32" r="20.2" fill="${lit ? '#6b4a1c' : '#4b4038'}"/>${star}</svg>`
}

/** Звезда портретом: в разборе хода, в подсказке над кубиком и рядом с именем на карточке. */
export function starFigure(cls = ''): HTMLElement {
  const el = h('span', { class: `fig fig-star ${cls}`, style: { display: 'block' } })
  el.innerHTML = starSvg(true).replace('width="128" height="128"', 'style="display:block;width:100%;height:100%"')
  return el
}
