import './end.css'
import type { App } from '../app/contract.ts'
import type { GlyphId, RunState } from '../core/types.ts'
import { adviceOf } from './advice.ts'
import { candleParts, type CandlePart } from './candles.ts'
import { countTo } from './count.ts'
import { h, num, plural } from './dom.ts'
import { glyph } from './glyph.ts'
import { OLD_CITY } from '../content/index.ts'
import { building, figure, icon, land, landCard, stand, token } from './look.ts'
import { candlesFor } from './text.ts'
import { tip } from './tip.ts'

/** За что свечи: значок, как эту часть зовут и сколько раз она случилась. */
const WHY: Record<CandlePart['why'], { art: () => HTMLElement; say: (n: number) => string }> = {
  round: { art: () => token('flagWon'), say: (n) => `${n} ${plural(n, 'раунд', 'раунда', 'раундов')}` },
  trial: { art: () => token('skull'), say: (n) => `${n} ${plural(n, 'испытание', 'испытания', 'испытаний')}` },
  won: { art: () => token('crown'), say: () => 'Победа' },
  first: { art: () => token('medal'), say: () => 'Первая победа' },
  start: { art: () => glyph('fresh'), say: () => 'Первая игра' },
}
const why = (part: CandlePart) => {
  const { art, say } = WHY[part.why], el = h('span', { class: 'candle-why' }, art(), h('b', null, `+${part.add}`), h('small', null, say(part.times)))
  tip(el, () => ({ title: say(part.times), text: `Приносит ${candlesFor(part.add)}.` }), 100)
  return el
}

/** Итог забега: что собрал, кто помог, сколько свечей и одна большая кнопка. */
export class End {
  readonly el = h('section', { class: 'end place-screen', 'aria-label': 'Итог игры' })
  private readonly app: App
  private readonly next: () => void
  private shown: RunState | null = null

  constructor(app: App, next: () => void) { this.app = app; this.next = next }

  /** `helped`: сколько очков за забег принёс каждый дом. */
  update(run: RunState, helped: Record<string, number>) {
    if (this.shown === run) return
    this.shown = run
    const won = run.phase === 'won', all = land(run.land).tributes.length, candles = this.app.candles(), total = h('b')
    const best = Object.entries(helped).map(([id, gain]) => ({ b: run.board.buildings.find((x) => x.id === Number(id)), gain })).filter((x) => x.b && x.gain > 0).sort((a, b) => b.gain - a.gain)[0]
    const fact = (sign: GlyphId, value: Node, label: string) => h('li', null, glyph(sign), value, h('span', null, label))
    const advice = won ? null : adviceOf(run)
    const opened = won && this.app.profile.wins[run.land] === undefined ? OLD_CITY.find((n) => n.opens.land && n.afterWin === run.land)?.opens.land : undefined
    this.el.classList.toggle('won', won)
    this.el.replaceChildren(h('div', { class: 'framed end-note' },
      h('h1', null, won ? 'Город построен!' : `Не хватило ${num(Math.max(0, run.tribute - run.gathered))}`),
      h('p', { class: 'lead' }, won ? land(run.land).name : `${land(run.land).name}, раунд ${run.round} из ${all}`),
      h('ul', { class: 'end-facts' }, fact('points', total, 'собрано'), fact('turn', h('b', null, num(run.stats.bestLaunch)), 'лучший ход'), fact('die', h('b', null, num(run.stats.bestDie)), 'лучший кубик')),
      best?.b && h('div', { class: 'end-best' }, h('span', { class: 'pick-fig' }, stand(building(best.b.def).rarity), figure(best.b.def)), h('p', null, h('b', null, building(best.b.def).name), h('span', null, `+${num(best.gain)}`, glyph('points')))),
      candles > 0 && h('div', { class: 'end-candles' }, h('b', null, `+${candles}`), h('div', { class: 'candle-row', style: { '--n': Math.min(candles, 14) } }, Array.from({ length: Math.min(candles, 14) }, (_, i) => { const c = icon('candle'); c.style.setProperty('--i', String(i)); return c })),
        h('div', { class: 'candle-whys' }, candleParts(this.app.profile, run).map(why))),
      advice && h('p', { class: 'end-advice' }, glyph(advice.sign), h('span', null, h('b', null, 'Как лучше: '), advice.text)),
      opened && h('div', { class: 'end-land' }, h('b', { class: 'rib' }, 'Новое'), landCard(opened, 'end-map'), h('b', null, land(opened).name)),
      h('button', { class: 'plate', type: 'button', autofocus: true, onclick: () => this.next() }, 'Дальше')))
    total.dataset.n = '0'
    window.setTimeout(() => countTo(total, run.stats.totalScore, 1000), 350)
  }
}
