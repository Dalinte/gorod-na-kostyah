import { h } from '../ui/dom.ts'

/** Касания камнями мостовой, по одному на каждое: горят нынешние, бирюзовым новые, красным те, что пропадут. Ни одного: тёмный камень. `was`: сколько их сейчас. */
export const stones = (now: number, was = now): HTMLElement[] =>
  Array.from({ length: Math.max(1, now, was) }, (_, i) => h('i', { class: i < now ? (i < was ? 'lit' : 'lit add') : i < was ? 'lost' : 'dark' }))
/** Те же камни отдельным рядом: для листка у мыши и подсказки карты. */
export const stoneRow = (now: number, was = now): HTMLElement => h('span', { class: 'house-dots', 'aria-hidden': 'true' }, stones(now, was))
