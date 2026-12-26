import type { App } from '../app/contract.ts'
import { h } from './dom.ts'

type Side = 'left' | 'right' | 'top'

/**
 * Предметы въезжают на стол по одному: с края по сукну на своё место, с лёгким стуком в конце.
 * Рядом с мелочью, у которой нет своей подсказки обучения, ненадолго висит ярлычок.
 */
export class Arrivals {
  private readonly app: App
  /** Стоит ли предмет сейчас на столе. Кого здесь нет, того ещё не раскладывали. */
  private readonly out = new Map<HTMLElement, boolean>()
  private rang = 0

  constructor(app: App) { this.app = app }

  /** `still`: стол раскладывают заново, например после загрузки, и ничего не едет. */
  set(el: HTMLElement, on: boolean, from: Side, still: boolean, label?: string) {
    const was = this.out.get(el)
    this.out.set(el, on)
    if (was === on) return
    el.classList.toggle('gone', !on)
    el.classList.remove('arrive')
    el.querySelector(':scope > .ticket')?.remove()
    if (!on || still || was === undefined) return
    el.dataset.from = from
    void el.offsetWidth
    el.classList.add('arrive')
    if (label) { const ticket = h('span', { class: 'ticket' }, label); el.append(ticket); window.setTimeout(() => ticket.remove(), 6000) }
    this.knock()
  }

  /** Несколько предметов сразу стучат один раз. */
  knock() {
    const now = performance.now()
    if (now - this.rang > 120) this.app.cue('slide')
    this.rang = now
  }
}
