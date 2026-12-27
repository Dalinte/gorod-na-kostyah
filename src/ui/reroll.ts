import type { App } from '../app/contract.ts'
import type { RunState } from '../core/types.ts'
import { h, plural } from './dom.ts'
import { icon } from './look.ts'
import { tip } from './tip.ts'
import type { Tray } from './tray.ts'

/** Больше стольких перебросов кубиками не рисуем: остаётся один кубик и число. */
const ROW = 4

/** Кнопка «Перебросить». Перебросы лежат прямо на ней: каждый это маленький кубик, потраченный гаснет. */
export class Reroll {
  readonly el: HTMLButtonElement
  private readonly app: App
  private readonly tray: Tray
  private shown = ''

  constructor(app: App, tray: Tray, act: () => void) {
    this.app = app
    this.tray = tray
    this.el = h('button', { class: 'again', type: 'button', onclick: act })
    tip(this.el, () => ({ title: this.words(), ...(this.app.run?.rerollsLeft ? { text: 'Выбери кубики и брось их заново.' } : {}) }))
  }

  /** `on`: кубики в лотке или падают в него. `pick`: игрок отметил кубики, и перебросить их есть чем. */
  update(run: RunState, { on, pick }: { on: boolean; pick: boolean }) {
    const none = !run.rerollsLeft && !pick
    this.el.className = `again ${pick ? 'plate' : 'patch'}${on ? '' : ' hide'}`
    this.el.setAttribute('aria-disabled', String(none))
    if (!on) return
    const { chosen } = this.tray, only = chosen.size === 1 ? run.tray.find((t) => chosen.has(t.die)) : undefined, free = !!only?.freeRerollsLeft
    const all = Math.max(this.app.rules().rerolls, run.rerollsLeft), left = run.rerollsLeft, key = [free, all, left].join()
    if (key === this.shown) return
    this.shown = key
    this.el.setAttribute('aria-label', `Перебросить. ${free ? 'Бесплатно' : this.words()}`)
    this.el.replaceChildren('Перебросить', h('span', { class: 'again-left' }, free ? 'бесплатно'
      : all && all <= ROW ? Array.from({ length: all }, (_, i) => icon('reroll', i < left ? 'on' : 'off')) : [icon('reroll', left ? 'on' : 'off'), h('b', null, left)]))
  }

  private words() {
    const n = this.app.run?.rerollsLeft ?? 0
    return n ? `${plural(n, 'Остался', 'Осталось', 'Осталось')} ${n} ${plural(n, 'переброс', 'переброса', 'перебросов')}` : 'Перебросы кончились'
  }
}
