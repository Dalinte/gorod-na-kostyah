import type { BuildPreview, GlyphId } from '../core/types.ts'
import { num } from '../ui/dom.ts'

/** Что стройка прибавит обычному ходу: звёзды, монеты и очки навсегда. */
export interface Worth { stars: number; coins: number; forever: number }
export type Gift = keyof Worth

/** О чём говорить первым. */
const ORDER: readonly Gift[] = ['stars', 'coins', 'forever']
export const SIGN = { stars: 'points', coins: 'coin', forever: 'forever' } as const satisfies Record<Gift, GlyphId>

/** null: так нельзя. */
export const worthOf = (p: BuildPreview): Worth | null => (p.ok ? { stars: Math.round(p.after - p.before), coins: p.coins ?? 0, forever: p.forever ?? 0 } : null)
/** Что изменится, по порядку важности: звёзды, без них монеты, без них очки навсегда. Пусто: ничего. */
export const giftsOf = (w: Worth | null): Gift[] => (w ? ORDER.filter((g) => w[g] !== 0) : [])
/** Сколько прибавится главного. Ноль: хвалить место не за что. */
export const gainOf = (w: Worth | null): number => { const [main] = giftsOf(w); return main ? Math.max(0, w![main]) : 0 }
/** Больше нуля: первое место лучше второго. Решают звёзды, при равенстве монеты, потом очки навсегда. */
export const compare = (a: Worth, b: Worth) => a.stars - b.stars || a.coins - b.coins || a.forever - b.forever
/** Лучшее из мест. null: прибавки нет нигде. */
export const bestOf = (all: readonly (Worth | null)[]): Worth | null => all.reduce<Worth | null>((top, w) => (w && gainOf(w) > 0 && (!top || compare(w, top) > 0) ? w : top), null)
/** «+40», «+0,6», «−12». */
export const signed = (n: number) => (n < 0 ? '−' : '+') + (Number.isInteger(n) ? num(Math.abs(n)) : Math.abs(n).toLocaleString('ru-RU', { maximumFractionDigits: 1 }))
