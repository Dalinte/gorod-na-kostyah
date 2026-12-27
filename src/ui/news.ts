import './news.css'
import type { App } from '../app/contract.ts'
import type { GlyphId, NewsDef } from '../core/types.ts'
import { h } from './dom.ts'
import { glyph } from './glyph.ts'
import type { Screens } from './screens.ts'

/** Сценки рисует `demo.ts`. Пока его нет, на сукне стоит крупный значок. */
const stage = import.meta.glob<{ demo?: (id: string) => HTMLElement }>('./demo.ts', { eager: true })['./demo.ts']

/** Что показать вместо слов: живую сценку, картинку или крупный значок. */
export function showpiece(id: string | undefined, sign: GlyphId): HTMLElement {
  const live = id && stage?.demo ? stage.demo(id) : null
  return h('div', { class: live ? 'news-stage' : 'news-stage plain' }, live ?? glyph(sign))
}

export interface CardFace {
  ribbon?: string
  title: string
  sign: GlyphId
  /** Картинка в середине. */
  show: HTMLElement
  text: string
  button: string
}
/** Карточка на бумаге: лента, значок с именем, сценка, одна фраза и большая кнопка. */
export function paperCard(o: CardFace, act: () => void): HTMLElement {
  return h('div', { class: 'news-card framed' }, o.ribbon && h('span', { class: 'news-ribbon' }, h('b', null, o.ribbon)),
    h('h2', null, glyph(o.sign), h('span', null, o.title)), o.show, h('p', null, o.text),
    h('button', { class: 'plate', type: 'button', autofocus: true, onclick: act }, o.button, h('kbd', null, 'Пробел')))
}

/** Сколько миллисекунд новая карточка не слушает щелчки: игрок мог ещё щёлкать по столу. */
export const DEAF = 420

/** Пробел и Enter нажимают кнопку верхней карточки, где бы ни стоял фокус. */
export function pressBySpace(act: () => void): () => void {
  const since = performance.now()
  const key = (e: KeyboardEvent) => {
    if ((e.code !== 'Space' && e.code !== 'Enter') || e.ctrlKey || e.metaKey || e.altKey) return
    e.preventDefault(); e.stopImmediatePropagation()
    if (!e.repeat && performance.now() - since > DEAF) act()
  }
  // Отпущенный пробел сам нажал бы кнопку под фокусом второй раз.
  const up = (e: KeyboardEvent) => { if (e.code === 'Space') e.preventDefault() }
  addEventListener('keydown', key, true); addEventListener('keyup', up, true)
  return () => { removeEventListener('keydown', key, true); window.setTimeout(() => removeEventListener('keyup', up, true), 300) }
}

/** Карточка «Новое» поверх стола. Обещание исполняется, когда карточка ушла. */
export function announce(app: App, screens: Screens, news: NewsDef): Promise<void> {
  return new Promise((done) => {
    const since = performance.now()
    const close = () => { if (performance.now() - since > DEAF) screens.close(el) }
    const el = h('div', { class: 'veil news', 'aria-label': `Новое: ${news.title}` }, paperCard({ ribbon: 'Новое', title: news.title, sign: news.glyph, show: showpiece(news.demo, news.glyph), text: news.text, button: 'Понятно' }, close))
    el.addEventListener('pointerdown', (e) => { if (e.target === el) close() })
    screens.show(el, { onClose: () => { off(); window.setTimeout(done, 240) } })
    const off = pressBySpace(close)
    app.cue('scroll')
  })
}
