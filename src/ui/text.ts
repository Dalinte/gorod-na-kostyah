import type { Level, NumKey, NumTable, Text } from '../core/types.ts'
import { TERMS } from '../content/index.ts'
import { h, num, plural } from './dom.ts'
import { defineTerms, rich } from './tip.ts'

/** Всё, у чего есть описание с подстановками: здание, кубик, деталь, амулет. */
export interface Described { text: Text; num?: NumTable }

export function numAt(table: NumTable | undefined, key: NumKey, level: Level = 1): number {
  const v = table?.[key] ?? 0
  return typeof v === 'number' ? v : v[level - 1]!
}

/** Дробь пишем через запятую: 2,5. Целые идут через общий num(). */
export const amount = (n: number) => (Number.isInteger(n) ? num(n) : n.toLocaleString('ru-RU', { maximumFractionDigits: 2 }))

// Числа помечены невидимыми знаками: по ним describe() выделяет их жирным, не мешая разметке терминов.
const OPEN = '\u0001', SHUT = '\u0002'

function fillMarked(def: Described, level: Level, was?: Level): string {
  const raw = typeof def.text === 'string' ? def.text : def.text[level - 1]!
  return raw.replace(/\{([abc])(?::([^|}]+)\|([^|}]+)\|([^}]+))?\}/g, (_, key: NumKey, one?: string, few?: string, many?: string) => {
    const n = numAt(def.num, key, level), old = was ? numAt(def.num, key, was) : n
    const shown = OPEN + (old === n ? amount(n) : `${amount(old)} → ${amount(n)}`) + SHUT
    if (!one) return shown
    // Впереди всегда стоит число, поэтому слово пишется с маленькой буквы, даже когда с него начинается описание: «1 раз за запуск».
    const word = plural(n, one, few!, many!)
    return `${shown} ${word[0]!.toLowerCase()}${word.slice(1)}`
  })
}

/** Описание строкой: числа подставлены, термины остались в разметке [[…]] для rich(). */
export const fill = (def: Described, level: Level = 1): string => fillMarked(def, level).replaceAll(OPEN, '').replaceAll(SHUT, '')

/** Та же строка без разметки терминов: для подписей и чтения вслух. */
export const plain = (text: string): string => text.replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, key: string, shown: string) => shown || key)

/** Описание узлами: числа жирные, термины отмечены. С `was` видно, что изменит новый уровень: «4 → 6». */
export function describe(def: Described, level: Level = 1, was?: Level): Node[] {
  return rich(fillMarked(def, level, was)).flatMap((node) => {
    // Внутри термина число уже жирное вместе с ним, пометки там не нужны.
    if (!(node instanceof Text0)) { node.textContent = node.textContent!.replaceAll(OPEN, '').replaceAll(SHUT, ''); return [node] }
    return node.data.split(/(\u0001[^\u0002]*\u0002)/).filter(Boolean).map((part) => (part.startsWith(OPEN) ? h('b', { class: 'n' }, part.slice(1, -1)) : document.createTextNode(part)))
  })
}
// Имя Text занято типом текста из договора ядра.
const Text0 = globalThis.Text

export const coins = (n: number) => `${num(n)} ${plural(n, 'монета', 'монеты', 'монет')}`
/** Кого или чего: «за 1 монету». */
export const coinsFor = (n: number) => `${num(n)} ${plural(n, 'монету', 'монеты', 'монет')}`
export const stonesFor = (n: number) => `${num(n)} ${plural(n, 'булыжник', 'булыжника', 'булыжников')}`
export const points = (n: number) => `${num(n)} ${plural(n, 'очко', 'очка', 'очков')}`
export const candlesFor = (n: number) => `${num(n)} ${plural(n, 'свечу', 'свечи', 'свечей')}`
export const FACES = ['', 'единица', 'двойка', 'тройка', 'четвёрка', 'пятёрка', 'шестёрка'] as const

export const setupTerms = () => defineTerms(Object.fromEntries(TERMS.map((t) => [t.id, { title: t.name, text: t.text }])))
