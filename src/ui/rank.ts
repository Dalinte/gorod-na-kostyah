import { h } from './dom.ts'

/** Уровень здания лычками: горят взятые, тёмные ещё впереди. Всегда из трёх, поэтому помнить, каким здание было, не нужно. */
export const rank = (level: number): HTMLElement =>
  h('span', { class: 'rank', role: 'img', 'aria-label': `Уровень ${level} из 3`, 'data-level': level }, [3, 2, 1].map((n) => h('i', { class: n <= level ? 'on' : '' })))
