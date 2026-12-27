import type { App } from '../app/contract.ts'
import type { RunState } from '../core/types.ts'
import { countTo } from './abacus.ts'
import { END, kinOf } from './account.ts'
import { without } from './aid.ts'
import { h, num } from './dom.ts'
import { building, figure, icon, land, stand } from './look.ts'
import { candlesFor, points } from './text.ts'

/** Итог забега: чего не хватило или что удалось, кто помог больше всех и сколько свечей получено. */
export class End {
  readonly el = h('section', { class: 'end place-screen', 'aria-label': 'Итог забега' })
  private readonly app: App
  private readonly next: (where: 'city' | 'again') => void
  private shown: RunState | null = null

  constructor(app: App, next: (where: 'city' | 'again') => void) { this.app = app; this.next = next }

  /** `helped`: сколько очков за забег пропало бы без каждого здания. */
  update(run: RunState, helped: Record<string, number>) {
    if (this.shown === run) return
    this.shown = run
    const won = run.phase === 'won', all = land(run.land).tributes.length, missing = Math.max(0, run.tribute - run.gathered), candles = this.app.candles()
    const best = Object.entries(helped).map(([id, less]) => ({ b: run.board.buildings.find((x) => x.id === Number(id)), less })).filter((x) => x.b).sort((a, b) => b.less - a.less)[0], name = best?.b ? building(best.b.def).name : ''
    const fact = (label: string, value: string) => h('li', null, h('span', null, label), h('b', null, value))
    const total = h('b', { class: 'end-score' })
    this.el.classList.toggle('won', won)
    this.el.replaceChildren(h('div', { class: 'framed end-note' },
      h('h1', null, won ? 'Город построен' : 'Дань не собрана'),
      h('p', { class: 'lead' }, won ? `${land(run.land).name}: все раунды пройдены, дань собрана до последнего очка.` : `Тебе не хватило ${points(missing)}. Ты дошёл до ${run.round}-го раунда из ${all}.`),
      best?.b && best.less > 0 && h('div', { class: 'end-best' }, h('span', { class: 'pick-fig' }, stand(building(best.b.def).rarity), figure(best.b.def)),
        h('p', null, `Больше всех помог${END[kinOf(name)]} `, h('b', null, name), `. ${without(name).replace('б', 'Б')} за весь забег вышло бы на ${points(best.less)} меньше.`)),
      h('ul', { class: 'end-facts' }, fact('Лучший запуск', num(run.stats.bestLaunch)), fact('Самый дорогой кубик', num(run.stats.bestDie)), fact('Доехало кубиков', num(run.stats.arrived)), h('li', null, h('span', null, 'Всего очков'), total)),
      candles > 0 && h('div', { class: 'end-candles' }, h('div', { class: 'candle-row' }, Array.from({ length: Math.min(candles, 14) }, (_, i) => { const c = icon('candle'); c.style.setProperty('--i', String(i)); return c })), h('p', null, `Ты получаешь ${candlesFor(candles)} для старого города.`)),
      h('div', { class: 'end-row' }, h('button', { class: 'plate', type: 'button', autofocus: true, onclick: () => this.next('city') }, 'В старый город'), h('button', { class: 'patch', type: 'button', onclick: () => this.next('again') }, 'Новый забег'))))
    total.dataset.n = '0'
    window.setTimeout(() => countTo(total, run.stats.totalScore, 1100), 350)
  }
}
