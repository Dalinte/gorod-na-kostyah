import type { RunState } from '../core/types.ts'
import { h } from './dom.ts'
import { glyph } from './glyph.ts'
import { land, seal, trial } from './look.ts'

/** Печать испытания у правого края. Стоит в своём раунде и в лавке перед ним: там к нему ещё можно подготовиться. */
export class TrialSeal {
  readonly el = h('section', { class: 'trial', 'aria-label': 'Испытание' })
  private key = ''

  update(run: RunState) {
    const all = land(run.land).tributes.length, soon = (run.phase === 'shop' || run.phase === 'roads') && (run.round + 1) % 3 === 0
    // Испытание пройдено: карточка уходит, красная бумага пугала бы зря.
    const now = run.trials.length > 0 && run.gathered < run.tribute, list = now ? run.trials : soon && !run.lesson ? run.nextTrials : [], at = now ? run.round : run.round + 1
    const key = `${now}${at}${list}`
    this.el.classList.toggle('hide', !list.length)
    if (key === this.key) return
    this.key = key
    this.el.classList.toggle('now', now)
    this.el.replaceChildren(...list.map((id) => {
      const def = trial(id)
      return h('div', { class: 'trial-card' }, seal(id), h('div', { class: 'sheet trial-note' }, h('h3', null, def.name), h('p', null, def.text), !now && h('small', null, 'В следующем раунде'), at < all && h('small', { class: 'prize' }, glyph('amulet'), 'Награда: амулет')))
    }))
  }
}
