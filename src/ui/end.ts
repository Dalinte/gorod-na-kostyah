import './end.css'
import type { App } from '../app/contract.ts'
import type { GlyphId, RunState } from '../core/types.ts'
import { countTo } from './count.ts'
import { h, num } from './dom.ts'
import { glyph } from './glyph.ts'
import { building, figure, icon, land, stand } from './look.ts'

/** Итог забега: что собрал, кто помог, сколько свечей и одна большая кнопка. */
export class End {
  readonly el = h('section', { class: 'end place-screen', 'aria-label': 'Итог забега' })
  private readonly app: App
  private readonly next: () => void
  private shown: RunState | null = null

  constructor(app: App, next: () => void) { this.app = app; this.next = next }

  /** `helped`: сколько очков за забег пропало бы без каждого дома. */
  update(run: RunState, helped: Record<string, number>) {
    if (this.shown === run) return
    this.shown = run
    const won = run.phase === 'won', all = land(run.land).tributes.length, candles = this.app.candles(), total = h('b')
    const best = Object.entries(helped).map(([id, less]) => ({ b: run.board.buildings.find((x) => x.id === Number(id)), less })).filter((x) => x.b && x.less > 0).sort((a, b) => b.less - a.less)[0]
    const fact = (sign: GlyphId, value: Node, label: string) => h('li', null, glyph(sign), value, h('span', null, label))
    this.el.classList.toggle('won', won)
    this.el.replaceChildren(h('div', { class: 'framed end-note' },
      h('h1', null, won ? 'Город построен!' : `Не хватило ${num(Math.max(0, run.tribute - run.gathered))}`),
      h('p', { class: 'lead' }, won ? land(run.land).name : `${land(run.land).name}, раунд ${run.round} из ${all}`),
      h('ul', { class: 'end-facts' }, fact('points', total, 'собрано'), fact('turn', h('b', null, num(run.stats.bestLaunch)), 'лучший ход'), fact('die', h('b', null, num(run.stats.bestDie)), 'лучший кубик')),
      best?.b && h('div', { class: 'end-best' }, h('span', { class: 'pick-fig' }, stand(building(best.b.def).rarity), figure(best.b.def)), h('p', null, h('b', null, building(best.b.def).name), h('span', null, `+${num(best.less)}`, glyph('points')))),
      candles > 0 && h('div', { class: 'end-candles' }, h('b', null, `+${candles}`), h('div', { class: 'candle-row', style: { '--n': Math.min(candles, 14) } }, Array.from({ length: Math.min(candles, 14) }, (_, i) => { const c = icon('candle'); c.style.setProperty('--i', String(i)); return c }))),
      h('button', { class: 'plate', type: 'button', autofocus: true, onclick: () => this.next() }, 'Дальше')))
    total.dataset.n = '0'
    window.setTimeout(() => countTo(total, run.stats.totalScore, 1000), 350)
  }
}
