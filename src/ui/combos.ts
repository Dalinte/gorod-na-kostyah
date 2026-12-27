import type { App } from '../app/contract.ts'
import type { ComboId, NodeId } from '../core/types.ts'
import { h, num } from './dom.ts'
import { COMBOS, OLD_CITY } from '../content/index.ts'
import { dieFigure } from './dieart.ts'
import { combo, icon, openCombos, pip } from './look.ts'
import { tip } from './tip.ts'

/** Образец комбинации. Радуге важны не точки, а шесть разных видов кубиков: их и рисуем. */
const sample = (id: ComboId) => id === 'rainbow' ? h('span', { class: 'combo-dice kinds' }, (['bone', 'wood', 'gold', 'jade', 'iron', 'mirror'] as const).map((kind) => dieFigure(kind))) : h('span', { class: 'combo-dice' }, combo(id).sample.map((p) => pip(p)))

/** Доска комбинаций. В забеге видны множители с учётом указов, нынешняя комбинация горит. */
export class ComboBoard {
  readonly el: HTMLElement
  private readonly grid = h('div', { class: 'combo-grid' })
  private readonly rows = new Map<ComboId, HTMLElement>()
  private key = ''

  constructor(cls = '') { this.el = h('section', { class: `combos ${cls}`, 'aria-label': 'Комбинации' }, this.grid) }

  /** `lesson`: в обучении на доске только открытые строки. `note`: первые два броска на свободном месте приколота записка, зачем доска нужна. */
  update(unlocked: readonly NodeId[], levels: Partial<Record<ComboId, number>>, used: readonly ComboId[] = [], once = false, lesson = false, note = false) {
    const key = JSON.stringify([unlocked, levels, used, once, lesson, note])
    if (key === this.key) return
    this.key = key
    const list = openCombos(unlocked)
    this.rows.clear()
    this.grid.replaceChildren(...list.map((c) => {
      const level = levels[c.id] ?? 0, spent = once && used.includes(c.id)
      const row = h('div', { class: `combo-row${level ? ' raised' : ''}${spent ? ' spent' : ''}` },
        h('span', { class: 'combo-name' }, c.name), h('span', { class: 'combo-needs' }, c.needs),
        sample(c.id), h('b', null, `× ${num(spent ? 1 : c.mult + c.up * level)}`))
      tip(row, () => ({ title: c.name, body: () => sample(c.id), text: `${c.needs}.${spent ? ' В этом раунде она уже была.' : ''}` }), 200)
      this.rows.set(c.id, row)
      return row
    }), ...(lesson && note ? [h('p', { class: 'sheet combo-note' }, 'Казна сама берёт лучшую комбинацию.')] : []), ...COMBOS.filter((c) => !lesson && !list.includes(c)).map((c) => {
      const row = h('div', { class: 'combo-row shut' }, h('span', { class: 'combo-name' }, c.name), h('span', { class: 'combo-needs' }, c.needs), h('b', null, icon('lock')))
      const opens = OLD_CITY.find((n) => n.opens.combos?.includes(c.id))
      if (opens) tip(row, () => ({ title: c.name, text: `Казна пока не признаёт эту комбинацию. Её открывает ${opens.name} в старом городе.` }))
      return row
    }))
  }

  light(id: ComboId | null) { for (const [key, row] of this.rows) row.classList.toggle('now', key === id) }

  /** Комбинация прогноза, если её можно показывать. */
  follow(app: App) {
    const guess = app.run?.phase === 'tray' && !app.busy && !app.rules().hideForecast ? app.forecast() : null
    this.light(guess ? combo(guess.combo).id : null)
  }
}
