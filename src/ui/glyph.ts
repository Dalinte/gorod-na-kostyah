import './glyph.css'
import type { ComboDef, GuildId, Level, RoadDef, ServiceId } from '../core/types.ts'
import { h } from './dom.ts'
import { EXTRA_NAMES, GLYPH_NAMES, glyphSvg, rowHtml, rowWords, type MarkId } from './glyphart.ts'
import { GUILD_ROWS, badgeParts, comboRow, roadRow, rowOf, serviceRow, widthOf, type Rowed, type Token } from './glyphrow.ts'

const drawn = new Map<MarkId, SVGElement>(), NAMES: Record<MarkId, string> = { ...GLYPH_NAMES, ...EXTRA_NAMES }

/**
 * Значок понятия: один и тот же на карте, над домом, у кубика и в подсказке.
 * Высота идёт от размера шрифта вокруг, размер меняют классом: `glyph('coin', 'big')`.
 */
export function glyph(id: MarkId, cls = ''): HTMLElement {
  let art = drawn.get(id)
  if (!art) {
    const box = document.createElement('div')
    box.innerHTML = glyphSvg(id)
    art = box.firstElementChild as SVGElement
    drawn.set(id, art)
  }
  const el = h('i', { class: `glyph g-${id} ${cls}`.trim(), role: 'img', 'aria-label': NAMES[id] })
  el.append(art.cloneNode(true))
  return el
}

function row(tokens: readonly Token[], cls: string): HTMLElement {
  // `--w` это ширина строки в буквах: карта берёт шрифт помельче, если строка длинная.
  const el = h('span', { class: cls, role: 'img', 'aria-label': rowWords(tokens), style: { '--w': widthOf(tokens).toFixed(2) } })
  el.innerHTML = rowHtml(tokens)
  return el
}

/** Строка значков предмета: «условие ▸ что будет». С `was` видно, что изменит надстройка: «4 → 10». */
export const formula = (def: Rowed, level: Level = 1, was?: Level): HTMLElement => row(rowOf(def, level, was), 'formula')
/** То же одной табличкой над домом в городе: главный значок и число. Условие лежит отдельно: пока едут кубики, его прячут, и табличка не закрывает дорогу. */
export function badge(def: Rowed, level: Level = 1): HTMLElement {
  const { when, does } = badgeParts(def, level), el = row([...when, ...does], 'formula house-badge')
  if (when.length && does.length) el.innerHTML = `<span class="when">${rowHtml(when)}</span>${rowHtml(does)}`
  return el
}
/** Развилка: награда за цель, «+4 монеты». */
export const roadFormula = (def: RoadDef, raise?: boolean): HTMLElement => row(roadRow(def, raise), 'formula')
/** Чем занята гильдия. */
export const guildFormula = (id: GuildId): HTMLElement => row(GUILD_ROWS[id], 'formula')
/** Улучшение комбинации: «×2 → 3», множитель до него и после. */
export const comboFormula = (def: ComboDef, was: number, now: number): HTMLElement => row(comboRow(def, was, now), 'formula')
/** Работа мастера в лавке. */
export const serviceFormula = (id: ServiceId, amount?: number): HTMLElement => row(serviceRow(id, amount), 'formula')
