import './end.css'
import type { App } from '../app/contract.ts'
import type { GlyphId, RunState } from '../core/types.ts'
import type { Action } from './action.ts'
import { adviceOf, study, type Advice, type Found } from './advice.ts'
import { candleParts, type CandlePart } from './candles.ts'
import { countTo } from './count.ts'
import { h, num, plural } from './dom.ts'
import { glyph } from './glyph.ts'
import { OLD_CITY } from '../content/index.ts'
import { building, figure, icon, land, landCard, pip, stand, token } from './look.ts'
import { DEAF } from './news.ts'
import { candlesFor } from './text.ts'
import { tip } from './tip.ts'
import type { Turns } from './turns.ts'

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

/** Сдался, когда цель уже собрана: не хватить ему ничего не могло. */
const enough = (run: RunState) => run.gathered >= run.tribute
const lostTitle = (run: RunState) => (enough(run) ? 'Игра закончена' : `Не хватило ${num(run.tribute - run.gathered)}`)

/** Столько миллисекунд разбор считает подряд и столько отдыхает: кадры в это время идут как обычно. */
const SLICE = 7, BREATH = 5

/** Итог забега: что собрал, кто помог и сколько свечей. Проигранный раунд можно переиграть: тогда здесь видно, что изменить. */
export class End {
  readonly el = h('section', { class: 'end place-screen', 'aria-label': 'Итог игры' })
  /** Что делает большая кнопка и пробел. */
  main: Action = { label: 'Дальше', run: () => this.leave() }
  private readonly app: App
  private readonly turns: Turns
  private readonly next: () => void
  private readonly restart: () => void
  private shown: RunState | null = null
  /** Когда экран открылся: пробел, которым игрок торопил кубики, его не закроет. */
  private since = 0
  private found: Found = { order: 0, bend: null }
  /** Чей раунд разобран или разбирается сейчас. */
  private studied: RunState | null = null
  private timer = 0

  /** `next` заканчивает игру, `restart` начинает её же с первого раунда. */
  constructor(app: App, turns: Turns, next: () => void, restart: () => void) { this.app = app; this.turns = turns; this.next = next; this.restart = restart }

  /** Раунд проигран, игрок ещё смотрит на город: в это время ищем, что он упустил. Открыл итоги раньше или после перезагрузки: совет на экране уточнится сам. */
  prepare(run: RunState) {
    clearTimeout(this.timer)
    this.studied = run
    this.found = { order: 0, bend: null }
    if (run.phase !== 'lost' || !run.start) return
    const work = study(run.start, this.turns.rolls, this.found)
    const step = () => {
      const until = performance.now() + SLICE
      while (performance.now() < until) if (work.next().done) { if (this.shown === run) this.el.querySelector('.end-advice')?.replaceWith(this.say(adviceOf(run, this.turns, this.found))); return }
      this.timer = window.setTimeout(step, BREATH)
    }
    step()
  }

  /** `quit`: игрок сдался сам. Он уже решил уйти, поэтому большой кнопкой остаётся «Закончить». */
  update(run: RunState, quit: boolean) {
    if (this.shown === run) return
    this.shown = run
    this.since = performance.now()
    if (this.studied !== run) this.prepare(run)
    const won = run.phase === 'won', again = !won && !!run.start && !run.lesson
    this.main = again && !quit ? { label: 'Переиграть раунд', run: () => this.replay() } : { label: again ? 'Закончить' : 'Дальше', run: () => this.leave() }
    this.el.classList.toggle('won', won)
    this.el.replaceChildren(h('div', { class: `framed end-note${again ? ' again' : ''}` }, again ? this.lost(run, quit) : this.whole(run)))
  }

  private ready() { return performance.now() - this.since > DEAF }
  private leave() { if (this.ready()) this.next() }
  private fromStart() { if (this.ready()) { clearTimeout(this.timer); this.restart() } }
  private replay() { if (this.ready()) { clearTimeout(this.timer); this.app.send({ type: 'replayRound' }) } }

  /** Раунд проигран: сколько не хватило, что изменить и две двери. Под каждой написано, что за ней. Третья, поменьше, ведёт в самое начало: в первом раунде она повторила бы первую. */
  private lost(run: RunState, quit: boolean) {
    const all = land(run.land).tributes.length, candles = this.app.candles(), part = Math.min(1, run.gathered / Math.max(1, run.tribute))
    const door = (label: string, act: () => void, main: boolean, ...more: (Node | false)[]) => h('button', { class: main ? 'plate' : 'patch', type: 'button', onclick: act }, label, more)
    return [
      h('h1', null, lostTitle(run)),
      h('p', { class: 'lead' }, `${land(run.land).name}, раунд ${run.round} из ${all}`),
      h('div', { class: 'end-goal', role: 'img', 'aria-label': `Собрано ${num(run.gathered)} из ${num(run.tribute)}` }, h('span', { class: 'end-trough' }, h('i', { style: { '--part': part.toFixed(3) } }, part > 0.2 && h('b', null, num(run.gathered)))), token('flag'), h('b', null, num(run.tribute))),
      !enough(run) && this.say(adviceOf(run, this.turns, this.found)),
      h('div', { class: 'end-doors' },
        h('div', { class: 'end-door' }, door('Переиграть раунд', () => this.replay(), !quit), h('small', null, run.start?.phase === 'shop' ? 'Начнёшь с лавки перед раундом.' : 'Город вернётся к началу раунда.')),
        h('div', { class: 'end-door' }, door('Закончить', () => this.leave(), quit, candles > 0 && h('span', { class: 'cost' }, `+${candles}`, icon('candle'))), candles > 0 && h('div', { class: 'candle-whys' }, candleParts(this.app.profile, run).map(why))),
        run.round > 1 && h('div', { class: 'end-door over' }, door('Начать с первого раунда', () => this.fromStart(), false), h('small', null, candles > 0 ? 'Земля и гильдии останутся, свечи ты тоже получишь.' : 'Земля и гильдии останутся.'))),
    ]
  }

  private say(advice: Advice) {
    const pic = advice.house ? h('span', { class: 'end-house' }, figure(advice.house)) : glyph(advice.sign)
    if (advice.house) tip(pic, () => ({ title: building(advice.house!).name }))
    const { swing } = advice
    return h('div', { class: 'end-advice' }, pic, h('p', null, h('b', null, 'Как лучше: '), advice.text[0]!.toLowerCase() + advice.text.slice(1)),
      // Пример из сыгранного хода: тот же бросок, а золотой кубик переехал.
      swing && h('div', { class: 'end-swing', role: 'img', 'aria-label': `Тот же бросок принёс бы ${num(swing.could)} вместо ${num(swing.was)}` }, swing.pips.map((p, i) => pip(p, i === swing.moved ? 'gold moved' : '')), h('span', null, num(swing.was)), h('i', { class: 'g-then' }), h('b', null, num(swing.could)), glyph('points')))
  }

  /** Забег кончился: что собрал, кто помог, сколько свечей и одна большая кнопка. */
  private whole(run: RunState) {
    const won = run.phase === 'won', all = land(run.land).tributes.length, candles = this.app.candles(), total = h('b')
    const best = Object.entries(this.turns.helped).map(([id, gain]) => ({ b: run.board.buildings.find((x) => x.id === Number(id)), gain })).filter((x) => x.b && x.gain > 0).sort((a, b) => b.gain - a.gain)[0]
    const fact = (sign: GlyphId, value: Node, label: string) => h('li', null, glyph(sign), value, h('span', null, label))
    const opened = won && this.app.profile.wins[run.land] === undefined ? OLD_CITY.find((n) => n.opens.land && n.afterWin === run.land)?.opens.land : undefined
    total.dataset.n = '0'
    window.setTimeout(() => countTo(total, run.stats.totalScore, 1000), 350)
    return [
      h('h1', null, won ? 'Город построен!' : lostTitle(run)),
      h('p', { class: 'lead' }, won ? land(run.land).name : `${land(run.land).name}, раунд ${run.round} из ${all}`),
      h('ul', { class: 'end-facts' }, fact('points', total, 'собрано'), fact('turn', h('b', null, num(run.stats.bestLaunch)), 'лучший ход'), fact('die', h('b', null, num(run.stats.bestDie)), 'лучший кубик')),
      best?.b && h('div', { class: 'end-best' }, h('span', { class: 'pick-fig' }, stand(building(best.b.def).rarity), figure(best.b.def)), h('p', null, h('b', null, building(best.b.def).name), h('span', null, `+${num(best.gain)}`, glyph('points')))),
      candles > 0 && h('div', { class: 'end-candles' }, h('b', null, `+${candles}`), h('div', { class: 'candle-row', style: { '--n': Math.min(candles, 14) } }, Array.from({ length: Math.min(candles, 14) }, (_, i) => { const c = icon('candle'); c.style.setProperty('--i', String(i)); return c })),
        h('div', { class: 'candle-whys' }, candleParts(this.app.profile, run).map(why))),
      opened && h('div', { class: 'end-land' }, h('b', { class: 'rib' }, 'Новое'), landCard(opened, 'end-map'), h('b', null, land(opened).name)),
      h('button', { class: 'plate', type: 'button', onclick: () => this.leave() }, 'Дальше'),
    ]
  }
}
