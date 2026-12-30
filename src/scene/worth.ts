import type { App } from '../app/contract.ts'
import { lessonRound } from '../core/lesson.ts'
import type { BuildPreview, GlyphId, RunState } from '../core/types.ts'
import { num, plural } from '../ui/dom.ts'

/** Что стройка прибавит обычному ходу: звёзды, монеты и очки навсегда. `touches`: сколько касаний станет у здания, о котором речь. */
export interface Worth { stars: number; coins: number; forever: number; touches?: number }
export type Gift = 'stars' | 'coins' | 'forever'

/** Уроки: кубики ещё не брошены, и игрок не знает, что такое средний ход. О звёздах молчим, место меряем касаниями: их видно глазами. Считается всё по-прежнему звёздами. */
export const early = (run: Pick<RunState, 'lesson'> | null): boolean => !!run?.lesson
/** Задача урока: лучшее место игрок ищет сам. Клетки светятся ровно и без чисел, а о той, что под мышью, говорит листок. */
export const puzzled = (run: Pick<RunState, 'lesson' | 'round'> | null): boolean => !!run && !!lessonRound(run)?.puzzle
/** Первый свой город: место для здания игрок выбирает сам, как учили уроки. Прибавку говорит только листок под мышью, а числа на всех клетках решили бы за него. Со второй игры они на поле. */
export const firstCity = (app: Pick<App, 'run' | 'profile'>): boolean => !!app.run?.known && !app.run.lesson && !app.profile.runs
/** «2 касания» */
export const touchWord = (n: number) => `${n} ${plural(n, 'касание', 'касания', 'касаний')}`
/** Как назвать новое здание, если такое же уже стоит и карта могла бы его поднять. */
export const another = (run: RunState, def: string) => (run.board.buildings.filter((b) => b.def === def).length > 1 ? 'Ещё одно здание' : 'Второе здание')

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
