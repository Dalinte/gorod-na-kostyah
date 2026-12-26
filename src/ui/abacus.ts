import type { App } from '../app/contract.ts'
import type { LaunchEvent, RunState } from '../core/types.ts'
import { settings } from '../app/settings.ts'
import { h, num } from './dom.ts'
import { points } from './text.ts'
import { tip } from './tip.ts'

const RODS = 3, BEADS = 10, ALL = RODS * BEADS

/** Плавно меняет число в подписи. */
export function countTo(el: HTMLElement, to: number, ms = 700, show: (n: number) => string = num) {
  const from = Number(el.dataset.n ?? to)
  el.dataset.n = String(to)
  if (from === to || settings.calm) { el.textContent = show(to); return }
  const start = performance.now(), mark = (el.dataset.run = String(start))
  const step = (now: number) => {
    if (el.dataset.run !== mark) return
    const k = Math.min(1, (now - start) / ms), soft = 1 - (1 - k) ** 3
    el.textContent = show(Math.round(from + (to - from) * soft))
    if (k < 1) requestAnimationFrame(step)
  }
  requestAnimationFrame(step)
}

/** Счёты: тридцать костяшек это вся дань. Золотые собраны, бледные принесёт запуск, тёмных ещё не хватает. */
export class Abacus {
  readonly el: HTMLElement
  private readonly app: App
  private readonly beads: HTMLElement[]
  private readonly got = h('b', { class: 'got' })
  private readonly need = h('span', { class: 'need' })
  private readonly guess = h('div', { class: 'guess' })
  /** Печать на костяшках: дань собрана или сколько до неё не хватило. */
  private readonly stamp = h('div', { class: 'abacus-stamp', role: 'status' })
  private round = -1
  /** Прошлый прогноз в этом же броске: по нему видно, что перестановка сделала хуже. */
  private before = { key: '', total: 0 }

  constructor(app: App) {
    this.app = app
    this.beads = Array.from({ length: ALL }, (_, i) => h('i', { class: 'bead', style: { '--i': i % BEADS, '--r': Math.floor(i / BEADS), '--d': `${(i % BEADS) * 24}ms` } }))
    this.el = h('section', { class: 'abacus', tabindex: '0', 'aria-label': 'Счёты: собранная дань' },
      h('div', { class: 'abacus-body' }, this.beads, this.stamp),
      h('div', { class: 'abacus-sum' }, this.got, this.need), this.guess)
    tip(this.el, () => {
      const run = this.app.run
      return run && { title: 'Дань', text: run.gathered >= run.tribute ? 'Дань этого раунда собрана.' : `Осталось собрать ${points(run.tribute - run.gathered)}. Очки всех запусков раунда складываются.` }
    })
  }

  update(run: RunState) {
    if (this.round !== run.round) { this.round = run.round; this.got.dataset.n = '0' }
    this.show(run.gathered, run.tribute, true)
    const won = run.gathered >= run.tribute, lost = run.phase === 'lost'
    this.stamp.textContent = won ? 'Дань собрана' : lost ? `Не хватило ${num(run.tribute - run.gathered)}` : ''
    this.stamp.classList.toggle('on', won || lost)
    this.stamp.classList.toggle('short', !won)
    if (!won) this.el.classList.remove('feast')
  }

  /** Дань только что собрана: счёты вспыхивают, костяшки пробегают волной, на них падает печать. */
  feast() { this.el.classList.remove('feast'); void this.el.offsetWidth; this.el.classList.add('feast') }

  beat(event: LaunchEvent) {
    if (event.e !== 'total') return
    this.show(event.gathered, event.tribute, false)
    this.el.classList.remove('hit'); void this.el.offsetWidth; this.el.classList.add('hit')
  }

  private show(gathered: number, tribute: number, withGuess: boolean) {
    const part = (n: number) => (n <= 0 ? 0 : Math.min(ALL, Math.max(1, Math.floor((ALL * n) / tribute))))
    const guess = withGuess && !this.app.busy && !this.app.rules().hideForecast ? this.app.forecast() : null
    const gold = part(gathered), pale = guess ? Math.max(gold, part(gathered + guess.total)) : gold
    this.beads.forEach((bead, i) => { bead.className = `bead ${i < gold ? 'gold' : i < pale ? 'pale' : 'dark'}` })
    countTo(this.got, gathered)
    this.need.replaceChildren('из ', h('b', null, num(tribute)))
    this.el.classList.toggle('full', gathered >= tribute)
    this.guess.classList.toggle('on', !!guess && guess.total > 0)
    if (guess) {
      // Пока запуски есть, до дани «останется», а последнему уже «не хватит».
      const run = this.app.run!, left = tribute - gathered - guess.total
      this.guess.classList.toggle('enough', left <= 0)
      this.guess.replaceChildren('Запуск принесёт ', h('b', null, num(guess.total)), left <= 0 ? ' и соберёт дань' : run.launchesLeft > 1 ? ', останется ' : ', не хватит ', left <= 0 ? '' : h('b', null, num(left)))
      const key = [run.seed, run.stats.launches, run.rerollsUsed].join(), worse = key === this.before.key && guess.total < this.before.total
      this.before = { key, total: guess.total }
      this.guess.classList.remove('worse')
      if (worse) { void this.guess.offsetWidth; this.guess.classList.add('worse') }
    }
  }
}
