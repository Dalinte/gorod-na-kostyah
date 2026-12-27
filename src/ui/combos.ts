import './combos.css'
import type { App } from '../app/contract.ts'
import { diceFor } from '../core/index.ts'
import type { ComboDef, ComboId, RunState } from '../core/types.ts'
import { h, num } from './dom.ts'
import { dieFigure } from './dieart.ts'
import { combo, dieKind, openCombos, pip } from './look.ts'
import { tip } from './tip.ts'

/** Образец комбинации. Радуге важны не точки, а шесть разных видов кубиков: их и рисуем. */
export const comboSample = (id: ComboId) => id === 'rainbow' ? h('span', { class: 'combo-dice kinds' }, (['bone', 'wood', 'gold', 'jade', 'iron', 'mirror'] as const).map((kind) => dieFigure(kind))) : h('span', { class: 'combo-dice' }, combo(id).sample.map((p) => pip(p)))

/** Сросшийся кубик в комбинации идёт за два. */
const weightOf = (kind: string) => 1 + dieKind(kind).effects.reduce((n, e) => n + (Array.isArray(e.do) ? e.do : [e.do]).reduce((m, a) => m + (a.op === 'rule' && a.rule === 'comboWeight' && typeof a.add === 'number' ? a.add : 0), 0), 0)
/** Комбинации, которые казна признаёт и на которые хватает кубиков в лотке. Об остальных не говорим нигде. */
export function possible(run: RunState): readonly ComboDef[] {
  const dice = run.dice.reduce((n, d) => n + weightOf(d.kind), 0)
  return openCombos(run.unlocked).filter((c) => c.id !== 'scatter' && diceFor(c) <= dice)
}

/** Больше стольких строк в один столбец не встаёт. */
const COLUMN = 6

/** Таблица комбинаций: имя, грани картинкой, множитель. Нынешняя комбинация горит. */
export class ComboBoard {
  readonly el: HTMLElement
  private readonly grid = h('div', { class: 'combo-grid' })
  private readonly rows = new Map<ComboId, HTMLElement>()
  private key = ''

  constructor(cls = '') { this.el = h('section', { class: `combos ${cls}`, 'aria-label': 'Комбинации' }, this.grid) }

  /** `once`: испытание не платит за комбинацию второй раз за раунд. */
  update(run: RunState, once: boolean) {
    const list = possible(run), key = JSON.stringify([list.map((c) => c.id), run.comboLevels, once && run.usedCombos])
    if (key === this.key) return
    this.key = key
    this.rows.clear()
    const wide = list.length > COLUMN
    this.el.classList.toggle('two', wide)
    this.grid.style.setProperty('--rows', String(wide ? Math.ceil(list.length / 2) : Math.max(COLUMN, list.length)))
    this.grid.replaceChildren(...list.map((c) => {
      const level = run.comboLevels[c.id] ?? 0, spent = once && run.usedCombos.includes(c.id), mult = spent ? 1 : c.mult + c.up * level
      const row = h('div', { class: `combo-row${level ? ' raised' : ''}${spent ? ' spent' : ''}` }, h('span', { class: 'combo-name' }, c.name), comboSample(c.id), h('b', null, `× ${num(mult)}`))
      tip(row, () => ({ title: c.name, body: () => comboSample(c.id), text: `${c.needs}.${level ? ` Улучшено на ${num(c.up * level)}.` : ''}${spent ? ' В этом раунде уже была.' : ''}` }), 200)
      this.rows.set(c.id, row)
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
