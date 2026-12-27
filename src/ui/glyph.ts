import './glyph.css'
import type { GlyphId, GuildId, Level, RoadDef } from '../core/types.ts'
import { h } from './dom.ts'
import { GLYPH_NAMES, glyphSvg, rowHtml, rowWords } from './glyphart.ts'
import { GUILD_ROWS, badgeOf, roadRow, rowOf, type Rowed, type Token } from './glyphrow.ts'

const drawn = new Map<GlyphId, SVGElement>()

/**
 * Значок понятия: один и тот же на карте, над домом, у кубика и в подсказке.
 * Высота идёт от размера шрифта вокруг, размер меняют классом: `glyph('coin', 'big')`.
 */
export function glyph(id: GlyphId, cls = ''): HTMLElement {
  let art = drawn.get(id)
  if (!art) {
    const box = document.createElement('div')
    box.innerHTML = glyphSvg(id)
    art = box.firstElementChild as SVGElement
    drawn.set(id, art)
  }
  const el = h('i', { class: `glyph g-${id} ${cls}`.trim(), role: 'img', 'aria-label': GLYPH_NAMES[id] })
  el.append(art.cloneNode(true))
  return el
}

function row(tokens: readonly Token[], cls: string): HTMLElement {
  const el = h('span', { class: cls, role: 'img', 'aria-label': rowWords(tokens) })
  el.innerHTML = rowHtml(tokens)
  return el
}

/** Строка значков предмета: «условие ▸ что будет». С `was` видно, что изменит надстройка: «4 → 10». */
export const formula = (def: Rowed, level: Level = 1, was?: Level): HTMLElement => row(rowOf(def, level, was), 'formula')
/** То же одной табличкой над домом в городе: главный значок и число. */
export const badge = (def: Rowed, level: Level = 1): HTMLElement => row(badgeOf(def, level), 'formula house-badge')
/** Развилка: «цель +20% ▸ 6 монет». */
export const roadFormula = (def: RoadDef): HTMLElement => row(roadRow(def), 'formula')
/** Чем занята гильдия. */
export const guildFormula = (id: GuildId): HTMLElement => row(GUILD_ROWS[id], 'formula')
