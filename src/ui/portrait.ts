import type { App } from '../app/contract.ts'
import { STAR } from '../content/index.ts'
import type { Paint } from '../core/types.ts'
import type { Owner } from './account.ts'
import { amuletFace, faceTip } from './card.ts'
import { dieFigure } from './dieart.ts'
import { h } from './dom.ts'
import { glyph } from './glyph.ts'
import { amuletArt, figure, paintDot, pip, prop } from './look.ts'
import { starFigure } from './starart.ts'
import { tip } from './tip.ts'

/** Кто помог, картинкой: дом, амулет, кубик или значок понятия. */
export function portrait(x: { by: Owner; id: string }): HTMLElement {
  switch (x.by) {
    case 'amulet': return amuletArt(x.id, 'fig')
    case 'building': case 'piece': return x.id === STAR.id ? starFigure() : figure(x.id)
    case 'die': return dieFigure(x.id)
    case 'paint': return h('span', { class: 'fig fig-mark' }, paintDot(x.id as Paint))
    case 'pips': return h('span', { class: 'fig fig-mark' }, pip(6))
    case 'twins': return h('span', { class: 'fig fig-mark' }, glyph('copy'))
    case 'engraved': return h('span', { class: 'fig fig-mark' }, glyph('forever'))
    default: return prop('scroll', 'fig')
  }
}

/** Наведение на помощника: дом светится в городе и рассказывает о себе там, амулет рассказывает здесь. false: рассказать нечего. */
export function meet(app: App, el: HTMLElement, who: { by: Owner; id: string; house?: number | null }): boolean {
  if (who.by === 'amulet') { tip(el, () => faceTip(amuletFace(who.id)), 120); return true }
  const house = who.house ?? (who.by === 'building' ? app.run?.board.buildings.find((b) => b.def === who.id)?.id : undefined)
  if (house === undefined || house === null) return false
  el.addEventListener('pointerenter', () => app.hover({ building: house }))
  el.addEventListener('pointerleave', () => app.hover(null))
  return true
}
