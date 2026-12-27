import './combos.css'
import type { App } from '../app/contract.ts'
import { core, diceFor } from '../core/index.ts'
import type { ComboDef, ComboId, RunState } from '../core/types.ts'
import { h } from './dom.ts'
import { dieFigure } from './dieart.ts'
import { amulet, amuletArt, combo, dieKind, openCombos, pip } from './look.ts'
import { amount } from './text.ts'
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

// ───────── Множители ─────────

/** Число из таблицы вместе с купленными улучшениями, без амулетов и домов. */
const bare = (c: ComboDef, level: number) => c.mult + c.up * level
/** Ради множителей ядро прикидывает ход, поэтому на одно состояние считаем их один раз. */
let counted: { of: RunState; mults: Partial<Record<ComboId, number>> } | null = null
function multsNow(app: App): Partial<Record<ComboId, number>> {
  const run = app.run!
  if (counted?.of !== run) counted = { of: run, mults: app.mults() }
  return counted.mults
}
/** Настоящий множитель комбинации на этом уровне улучшения: столько же покажет таблица, когда улучшение купят. */
export const multAt = (run: RunState, id: ComboId, level: number): number =>
  core.multsOf({ ...run, comboLevels: { ...run.comboLevels, [id]: level } })[id] ?? bare(combo(id), level)
/** Амулеты, которые поднимают множитель этой комбинации. */
const raisers = (run: RunState, id: ComboId) => run.amulets.filter((a) => amulet(a.id).effects.some((e) =>
  e.on === 'score' && (!e.if?.combo || e.if.combo.includes(id)) && (Array.isArray(e.do) ? e.do : [e.do]).some((d) => d.op === 'mult')))

/** Больше стольких строк в один столбец не встаёт. */
const COLUMN = 6

/** Таблица комбинаций: имя, грани картинкой, настоящий множитель. Нынешняя комбинация горит. */
export class ComboBoard {
  readonly el: HTMLElement
  private readonly grid = h('div', { class: 'combo-grid' })
  private readonly rows = new Map<ComboId, HTMLElement>()
  private key = ''

  constructor(cls = '') { this.el = h('section', { class: `combos ${cls}`, 'aria-label': 'Комбинации' }, this.grid) }

  update(app: App) {
    // «Ревизор» не платит за комбинацию второй раз за раунд: её множитель уже посчитан, строка только бледнеет.
    const run = app.run!, list = possible(run), real = multsNow(app), once = app.rules().comboOnce > 0
    const key = JSON.stringify([list.map((c) => [c.id, real[c.id]]), run.comboLevels, run.amulets.map((a) => a.id), once && run.usedCombos])
    if (key === this.key) return
    this.key = key
    this.rows.clear()
    const wide = list.length > COLUMN
    this.el.classList.toggle('two', wide)
    this.grid.style.setProperty('--rows', String(wide ? Math.ceil(list.length / 2) : Math.max(COLUMN, list.length)))
    this.grid.replaceChildren(...list.map((c) => {
      const level = run.comboLevels[c.id] ?? 0, spent = once && run.usedCombos.includes(c.id), was = bare(c, level), now = real[c.id] ?? was, grown = now - was > 0.04
      const row = h('div', { class: `combo-row${level || grown ? ' raised' : ''}${spent ? ' spent' : ''}` }, h('span', { class: 'combo-name' }, c.name), comboSample(c.id),
        h('span', { class: 'combo-mult', role: 'img', 'aria-label': `Множитель ${amount(now)}${grown ? `, без амулетов ${was}` : ''}` }, grown && h('i', null, `×${was}`), h('b', null, `×${amount(now)}`)))
      const help = grown ? raisers(run, c.id) : []
      tip(row, () => ({
        title: c.name, text: `${c.needs}.${level ? ` Улучшено на ${c.up * level}.` : ''}${spent ? ' В этом раунде уже была.' : ''}`,
        body: () => h('div', null, comboSample(c.id), help.length > 0 && h('p', { class: 'combo-help' }, help.map((a) => amuletArt(a.id)), h('b', null, `+${amount(now - was)}`))),
      }), 200)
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
