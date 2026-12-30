import type { RunState } from '../core/types.ts'
import { h } from './dom.ts'
import { glyph } from './glyph.ts'
import { land, seal, trial } from './look.ts'

/** Печать испытания у правого края: правило, которое действует прямо сейчас. Появляется вместе со своим раундом, а в лавке перед ним о нём говорит только череп на полосе пути. */
export class TrialSeal {
  readonly el = h('section', { class: 'trial', 'aria-label': 'Испытание' })
  private key = ''

  update(run: RunState) {
    // Испытание пройдено: карточка уходит, красная бумага пугала бы зря.
    const list = run.gathered < run.tribute ? run.trials : [], key = `${run.round}${list}`
    this.el.classList.toggle('hide', !list.length)
    if (key === this.key) return
    this.key = key
    this.el.replaceChildren(...list.map((id) => {
      const def = trial(id)
      return h('div', { class: 'trial-card' }, seal(id), h('div', { class: 'sheet trial-note' }, h('h3', null, def.name), h('p', null, def.text), run.round < land(run.land).tributes.length && h('small', { class: 'prize' }, glyph('amulet'), 'Награда: амулет')))
    }))
  }
}
