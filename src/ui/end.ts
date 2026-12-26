import type { App } from '../app/contract.ts'
import type { RunState } from '../core/types.ts'
import { countTo } from './abacus.ts'
import { h, num, plural } from './dom.ts'
import { building, figure, icon, land, stand } from './look.ts'
import { candlesFor, points } from './text.ts'

/** Итог забега: чего не хватило или что удалось, кто помог больше всех и сколько свечей получено. */
export class End {
  readonly el = h('section', { class: 'end place-screen', 'aria-label': 'Итог забега' })
  private readonly app: App
  private readonly next: (where: 'city' | 'again') => void
  private shown: RunState | null = null

  constructor(app: App, next: (where: 'city' | 'again') => void) { this.app = app; this.next = next }

  update(run: RunState) {
    if (this.shown === run) return
    this.shown = run
    const won = run.phase === 'won', all = land(run.land).tributes.length, missing = Math.max(0, run.tribute - run.gathered), candles = this.app.candles()
    const best = Object.entries(run.stats.byBuilding).map(([id, s]) => ({ b: run.board.buildings.find((x) => x.id === Number(id)), ...s })).filter((x) => x.b).sort((a, b) => b.points - a.points || b.acts - a.acts)[0]
    const fact = (label: string, value: string) => h('li', null, h('span', null, label), h('b', null, value))
    const total = h('b', { class: 'end-score' })
    this.el.classList.toggle('won', won)
    this.el.replaceChildren(h('div', { class: 'framed end-note' },
      h('h1', null, won ? 'Город построен' : 'Дань не собрана'),
      h('p', { class: 'lead' }, won ? `${land(run.land).name}: все раунды пройдены, дань собрана до последнего очка.` : `Тебе не хватило ${points(missing)}. Ты дошёл до ${run.round}-го раунда из ${all}.`),
      best?.b && best.points > 0 && h('div', { class: 'end-best' }, h('span', { class: 'pick-fig' }, stand(building(best.b.def).rarity), figure(best.b.def)),
        h('p', null, 'Больше всего принесла постройка ', h('b', null, building(best.b.def).name), `: ${points(best.points)} за ${num(best.acts)} ${plural(best.acts, 'срабатывание', 'срабатывания', 'срабатываний')}.`)),
      h('ul', { class: 'end-facts' }, fact('Лучший запуск', num(run.stats.bestLaunch)), fact('Самый дорогой кубик', num(run.stats.bestDie)), fact('Доехало кубиков', num(run.stats.arrived)), h('li', null, h('span', null, 'Всего очков'), total)),
      candles > 0 && h('div', { class: 'end-candles' }, h('div', { class: 'candle-row' }, Array.from({ length: Math.min(candles, 14) }, (_, i) => { const c = icon('candle'); c.style.setProperty('--i', String(i)); return c })), h('p', null, `Ты получаешь ${candlesFor(candles)} для старого города.`)),
      h('div', { class: 'end-row' }, h('button', { class: 'plate', type: 'button', autofocus: true, onclick: () => this.next('city') }, 'В старый город'), h('button', { class: 'patch', type: 'button', onclick: () => this.next('again') }, 'Новый забег'))))
    total.dataset.n = '0'
    window.setTimeout(() => countTo(total, run.stats.totalScore, 1100), 350)
  }
}
