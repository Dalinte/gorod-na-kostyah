import type { Paint } from '../core/types.ts'
import type { Owner } from './account.ts'
import { dieFigure } from './dieart.ts'
import { h } from './dom.ts'
import { glyph } from './glyph.ts'
import { amuletArt, figure, paintDot, pip, prop } from './look.ts'

/** Кто помог, картинкой: дом, амулет, кубик или значок понятия. */
export function portrait(x: { by: Owner; id: string }): HTMLElement {
  switch (x.by) {
    case 'amulet': return amuletArt(x.id, 'fig')
    case 'building': case 'piece': return figure(x.id)
    case 'die': return dieFigure(x.id)
    case 'paint': return h('span', { class: 'fig fig-mark' }, paintDot(x.id as Paint))
    case 'pips': return h('span', { class: 'fig fig-mark' }, pip(6))
    case 'twins': return h('span', { class: 'fig fig-mark' }, glyph('copy'))
    case 'engraved': return h('span', { class: 'fig fig-mark' }, glyph('forever'))
    default: return prop('scroll', 'fig')
  }
}
