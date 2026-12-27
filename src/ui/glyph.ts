import './glyph.css'
import type { GlyphId } from '../core/types.ts'
import { h } from './dom.ts'
import { GLYPH_NAMES, glyphSvg } from './glyphart.ts'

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
