import type { App } from '../app/contract.ts'
import type { RunState } from '../core/types.ts'
import { h, plural } from './dom.ts'
import { icon, land, prop, seal, trial } from './look.ts'
import { tip } from './tip.ts'

/** Дощечка раундов: пройденные, нынешний, печать на каждом третьем. Рядом ворота по числу запусков. */
export class Rounds {
  readonly el: HTMLElement
  private readonly app: App
  private readonly title = h('h2')
  private readonly path = h('div', { class: 'path' })
  private readonly shots = h('div', { class: 'shots' })
  private key = ''

  constructor(app: App) {
    this.app = app
    this.el = h('section', { class: 'rounds', 'aria-label': 'Раунды и запуски' }, h('div', { class: 'rounds-top' }, this.title, this.shots), this.path)
    tip(this.shots, () => ({ title: 'Запуски', text: 'Собери дань раньше, и за каждый неистраченный запуск получишь монеты.' }))
  }

  /** `trials`: игрок уже знает об испытаниях, их печати видны на прутке. */
  update(run: RunState, trials: boolean) {
    const all = land(run.land).tributes.length, launches = Math.max(this.app.rules().launches, run.launchesLeft)
    this.title.textContent = `Раунд ${run.round} из ${all}`
    this.shots.replaceChildren(
      h('span', null, run.launchesLeft ? `${plural(run.launchesLeft, 'Остался', 'Осталось', 'Осталось')} ${run.launchesLeft} ${plural(run.launchesLeft, 'запуск', 'запуска', 'запусков')}` : 'Запуски кончились'),
      ...Array.from({ length: launches }, (_, i) => icon('gate', i < run.launchesLeft ? 'on' : 'off')))
    const key = [run.round, all, run.trials, run.nextTrials, trials].join()
    if (key === this.key) return
    this.key = key
    const next = Math.ceil(run.round / 3) * 3
    this.path.replaceChildren(...Array.from({ length: all }, (_, i) => {
      const n = i + 1, state = n < run.round ? 'done' : n === run.round ? 'now' : 'later'
      if (n % 3 || !trials) return h('i', { class: `peg ${state}` }, prop(n < run.round ? 'bead' : 'darkBead'))
      const known = n === run.round ? run.trials[0] : n === next ? run.nextTrials[0] : undefined
      const el = h('i', { class: `peg trial-peg ${state}` }, known ? seal(known) : prop('scroll'))
      tip(el, () => (known ? { title: trial(known).name, text: trial(known).text, foot: n === run.round ? 'Действует сейчас' : `Ждёт в ${n}-м раунде` } : { title: 'Испытание', text: state === 'done' ? 'Это испытание пройдено.' : 'Каждый третий раунд приносит особое правило. Печать откроется за два раунда.' }))
      return el
    }))
  }
}

/** Печать испытания на краю стола: её видно за два раунда, а в самом раунде рядом висит правило. */
export class TrialSeal {
  readonly el = h('section', { class: 'trial', 'aria-label': 'Испытание' })
  private key = ''

  update(run: RunState) {
    const now = run.trials.length > 0, list = now ? run.trials : run.nextTrials, at = Math.ceil(run.round / 3) * 3
    const key = `${now}${at}${list}`
    this.el.classList.toggle('hide', !list.length)
    if (key === this.key) return
    this.key = key
    this.el.classList.toggle('now', now)
    this.el.replaceChildren(...list.map((id) => {
      const def = trial(id)
      const card = h('div', { class: 'trial-card', tabindex: '0' }, seal(id), h('div', { class: 'sheet trial-note' }, h('h3', null, def.name), h('p', null, now ? def.text : `Ждёт в ${at}-м раунде`)))
      tip(card, () => (now ? null : { title: def.name, text: def.text, foot: `Начнётся в ${at}-м раунде` }))
      return card
    }))
  }
}
