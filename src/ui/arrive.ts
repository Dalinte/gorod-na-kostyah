import type { App } from '../app/contract.ts'
import { h } from './dom.ts'

type Side = 'left' | 'right' | 'top'

/**
 * Предметы въезжают на стол по одному: с края по сукну на своё место, с лёгким стуком в конце.
 * Рядом с мелочью, у которой нет своей подсказки обучения, до следующего хода висит ярлычок.
 */
export class Arrivals {
  private readonly app: App
  /** Стоит ли предмет сейчас на столе. Кого здесь нет, того ещё не раскладывали. */
  private readonly out = new Map<HTMLElement, boolean>()
  private rang = 0
  private readonly tickets = new Map<HTMLElement, { el: HTMLElement; born: number }>()

  constructor(app: App) { this.app = app }

  /** `still`: стол раскладывают заново, например после загрузки, и ничего не едет. */
  set(el: HTMLElement, on: boolean, from: Side, still: boolean, label?: string) {
    const was = this.out.get(el)
    this.out.set(el, on)
    if (was === on) return
    el.classList.toggle('gone', !on)
    el.classList.remove('arrive')
    this.tickets.get(el)?.el.remove()
    this.tickets.delete(el)
    if (!on || still || was === undefined) return
    el.dataset.from = from
    void el.offsetWidth
    el.classList.add('arrive')
    if (label) { const ticket = h('span', { class: 'ticket' }, label); el.append(ticket); this.tickets.set(el, { el: ticket, born: performance.now() }) }
    this.knock()
  }

  /** Игрок сделал ход: прочитанные ярлычки уходят. Каждый живёт хотя бы шесть секунд, иначе его не успеть прочесть. */
  moved() {
    for (const [host, t] of this.tickets) {
      this.tickets.delete(host)
      window.setTimeout(() => { t.el.classList.add('off'); window.setTimeout(() => t.el.remove(), 300) }, Math.max(0, 6000 - (performance.now() - t.born)))
    }
  }

  /** Несколько предметов сразу стучат один раз. */
  knock() {
    const now = performance.now()
    if (now - this.rang > 120) this.app.cue('slide')
    this.rang = now
  }
}
