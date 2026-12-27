import type { App } from '../app/contract.ts'
import type { RunState } from '../core/types.ts'
import { h, num, plural } from './dom.ts'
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
      if (n % 3 || !trials) { const el = h('i', { class: `peg ${state}` }, prop(n < run.round ? 'bead' : 'darkBead')); tip(el, () => ({ title: `Раунд ${n}`, text: this.tribute(n) })); return el }
      const known = n === run.round ? run.trials[0] : n === next ? run.nextTrials[0] : undefined
      const el = h('i', { class: `peg trial-peg ${state}` }, known ? seal(known) : prop('scroll'))
      tip(el, () => (known ? { title: trial(known).name, text: `${trial(known).text}\n${this.tribute(n)}`, foot: n === run.round ? 'Действует сейчас' : `Ждёт в ${n}-м раунде` } : { title: 'Испытание', text: state === 'done' ? 'Это испытание пройдено.' : `Каждый третий раунд приносит особое правило. Печать откроется за два раунда.\n${this.tribute(n)}` }))
      return el
    }))
  }

  /** Какая дань у раунда: игрок заранее видит, к чему готовить город. */
  private tribute(n: number): string {
    const run = this.app.run!
    if (n < run.round) return 'Дань этого раунда собрана.'
    if (n === run.round) return `Дань этого раунда ${num(run.tribute)}.`
    // Перед испытанием развилки нет: такая дань уже известна точно.
    return `Дань будет ${num(this.app.tribute(n))}.${n % 3 && !run.tutorial ? ' Дорога может её изменить.' : ''}`
  }
}

/** Печать испытания на краю стола. Правило видно сразу, за два раунда: к нему готовят город и покупки. */
export class TrialSeal {
  readonly el = h('section', { class: 'trial', 'aria-label': 'Испытание' })
  private key = ''

  update(run: RunState) {
    // Испытание пройдено: карточка уходит, в лавке красная бумага пугала бы зря.
    const past = run.trials.length > 0 && run.gathered >= run.tribute
    const now = run.trials.length > 0, list = past ? [] : now ? run.trials : run.nextTrials, at = Math.ceil(run.round / 3) * 3, prize = at < land(run.land).tributes.length
    const key = `${now}${at}${list}`
    this.el.classList.toggle('hide', !list.length)
    if (key === this.key) return
    this.key = key
    this.el.classList.toggle('now', now)
    this.el.replaceChildren(...list.map((id) => {
      const def = trial(id)
      return h('div', { class: 'trial-card' }, seal(id), h('div', { class: 'sheet trial-note' }, h('h3', null, def.name), h('p', null, def.text), !now && h('small', null, `Ждёт в ${at}-м раунде`), prize && h('small', { class: 'prize' }, 'Награда: амулет на выбор')))
    }))
  }
}
