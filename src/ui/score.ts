import './score.css'
import type { App } from '../app/contract.ts'
import { WEAK_COMBOS } from '../content/index.ts'
import type { ComboDef, ComboId, LaunchForecast, RunState } from '../core/types.ts'
import { accountOf, comboName, did, type Account, type Owner } from './account.ts'
import { countTo, onReflow, squeeze } from './count.ts'
import { h, num, plural } from './dom.ts'
import { glyph } from './glyph.ts'
import { combo, pip, seal } from './look.ts'
import { meet, portrait } from './portrait.ts'
import { amount } from './text.ts'
import { tip } from './tip.ts'

/** Больше помощников в строку не помещается: остальные идут одной биркой. */
const HELPERS = 5

/** Кто прибавил к очкам или множителю сверх самих кубиков и комбинации. */
interface Helper { by: Owner; id: string; name: string; gain: string; what: 'points' | 'mult'; text: string }

/** Доска справа от лотка: комбинация, `106 ★ × 2 = 212` и большая кнопка. Прогноз живёт только здесь. */
export class Score {
  readonly el: HTMLElement
  /** Место большой кнопки. */
  readonly bar = h('div', { class: 'score-bar' })
  private readonly app: App
  private readonly name = h('div', { class: 'score-combo', role: 'status' })
  private readonly sum = h('b', { class: 'score-sum' })
  private readonly mult = h('b', { class: 'score-mult' })
  private readonly total = h('b', { class: 'score-total' })
  private readonly row: HTMLElement
  private readonly help = h('div', { class: 'score-help' })
  private made: ComboId | '' = ''
  private shown: LaunchForecast | null = null
  /** Прошлый прогноз в этом же броске: по нему видно, что перестановка сделала хуже. */
  private before = { key: '', total: 0 }

  constructor(app: App) {
    this.app = app
    this.row = h('div', { class: 'score-row' }, this.sum, glyph('points'), h('i', null, '×'), this.mult, h('i', null, '='), this.total)
    this.el = h('section', { class: 'score', 'aria-label': 'Сколько принесёт бросок' }, h('div', { class: 'score-page' }, h('div', { class: 'score-fit' }, this.name), h('div', { class: 'score-fit high' }, this.row), this.help), this.bar)
    onReflow(() => this.fit())
  }

  /** `rolling`: кубики ещё летят, итог открывать рано. `pale`: игрок выбирает, что перебросить. `plain`: о комбинациях он ещё не знает, и на доске одни очки. */
  update(run: RunState, o: { rolling: boolean; pale: boolean; plain: boolean }) {
    const tray = run.phase === 'tray'
    this.el.classList.toggle('in', tray)
    this.el.toggleAttribute('inert', !tray)
    this.el.classList.toggle('pale', o.pale)
    this.el.classList.toggle('plain', o.plain)
    if (!tray) { this.shown = null; this.made = ''; return }
    const fog = this.app.rules().hideForecast > 0, guess = o.rolling || fog ? null : this.app.forecast()
    this.el.classList.toggle('blank', !guess)
    this.el.classList.toggle('fog', fog)
    if (!guess) {
      this.shown = null
      this.made = ''
      this.name.replaceChildren(...(fog ? [seal('fog'), h('span', null, 'Туман скрыл итог')] : [h('span', null, 'Кубики катятся')]))
      for (const el of [this.sum, this.mult, this.total]) { delete el.dataset.n; delete el.dataset.run; el.textContent = '?' }
      this.help.replaceChildren()
      this.fit()
      return
    }
    if (guess !== this.shown) this.show(run, guess)
  }

  private show(run: RunState, guess: LaunchForecast) {
    const first = !this.shown, a = accountOf(run, guess.events)!, def = combo(guess.combo), plain = WEAK_COMBOS.has(def.id) && !(guess.small && !WEAK_COMBOS.has(guess.small))
    this.shown = guess
    const faces = guess.events.find((e) => e.e === 'combo'), pips = faces?.e === 'combo' ? faces.runners.map((id) => guess.runners.find((r) => r.runner === id)!.pips).sort((x, y) => y - x) : []
    // В Столице комбинаций две: одинаковые из малой казны и стрит из большой.
    this.name.replaceChildren(h('span', null, comboName(guess.combo, guess.small)), ...(guess.small ? [] : [h('span', { class: 'score-faces' }, pips.slice(0, 8).map((p) => pip(p)))]))
    this.name.classList.toggle('plain', plain)
    // Новая комбинация выскакивает, прежняя просто стоит.
    const made = `${guess.combo} ${guess.small ?? ''}`
    if (made !== this.made) { this.name.classList.remove('made'); void this.name.offsetWidth; this.name.classList.toggle('made', !plain) }
    this.made = made
    if (first) for (const el of [this.sum, this.total]) el.dataset.n = '0'
    this.mult.textContent = amount(guess.mult)
    // Рамку мерим по конечным числам: пока они набегают, строка не дёргается.
    this.sum.textContent = num(guess.sum); this.total.textContent = num(guess.total)
    this.help.replaceChildren(...(def.prize && !run.lesson ? [prizeOf(def)] : []), ...helpers(this.app, a))
    this.fit()
    countTo(this.sum, guess.sum, 320); countTo(this.total, guess.total, 460)
    this.total.classList.toggle('enough', guess.enough)
    const key = [run.seed, run.stats.launches, run.rerollsUsed].join(), worse = key === this.before.key && guess.total < this.before.total, better = key === this.before.key && guess.total > this.before.total
    this.before = { key, total: guess.total }
    this.total.classList.remove('worse', 'better', 'born')
    void this.total.offsetWidth
    this.total.classList.add(worse ? 'worse' : better ? 'better' : 'born')
  }

  private fit() { for (const el of [this.name, this.row]) squeeze(el, el.parentElement!.clientWidth) }
}

/** Кто прибавил к ходу: по бирке на каждого. */
export function helpers(app: App, a: Account): HTMLElement[] {
  const list = helpersOf(a), room = list.length > HELPERS ? HELPERS - 1 : HELPERS, rest = list.slice(room)
  const chip = (x: Helper) => {
    const el = h('span', { class: `helper ${x.what}` }, portrait(x), h('b', null, x.gain), x.what === 'points' && glyph('points'))
    if (!meet(app, el, x)) tip(el, () => ({ title: x.name, text: x.text }))
    return el
  }
  if (!rest.length) return list.map(chip)
  const more = h('span', { class: 'helper more' }, h('b', null, `ещё ${rest.length}`))
  tip(more, () => ({ title: `Ещё ${rest.length} ${plural(rest.length, 'помощник', 'помощника', 'помощников')}`, text: rest.map((x) => x.text).join('\n') }))
  return [...list.slice(0, room).map(chip), more]
}

/** Приз за редкую комбинацию: виден ещё до запуска, рядом с итогом. */
const prizeOf = ({ prize = {} }: ComboDef) => h('span', { class: 'helper prize' }, h('b', null, 'Приз'), prize.coins && [h('b', null, `+${prize.coins}`), glyph('coin')], prize.amulets && glyph('amulet'))

/** Помощники в том порядке, в каком их считает казна: сначала очки, потом множитель. Копии стоят в лотке за своими кубиками, улучшение комбинации видно в таблице. */
function helpersOf(a: Account): Helper[] {
  const points = (n: number) => `${n < 0 ? '−' : '+'}${num(Math.abs(n))}`
  return [
    ...a.gifts.map((x): Helper => ({ ...x, gain: points(x.amount), what: 'points', text: `${did(x.name, 'прибавил')} к очкам ${num(x.amount)}.` })),
    ...a.steps.filter((s) => s.by !== 'decree').map((s): Helper => ({
      ...s, gain: s.how === 'mul' ? `×${amount(s.amount)}` : `${s.amount < 0 ? '−' : '+'}${amount(Math.abs(s.amount))}`, what: 'mult',
      text: s.how === 'mul' ? `${did(s.name, 'умножил')} множитель на ${amount(s.amount)}.` : `${did(s.name, s.amount < 0 ? 'убавил' : 'прибавил')} к множителю ${amount(Math.abs(s.amount))}.`,
    })),
  ]
}
