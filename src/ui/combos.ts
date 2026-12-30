import './combos.css'
import type { App } from '../app/contract.ts'
import { COMBOS, WEAK_COMBOS } from '../content/index.ts'
import { workingAt } from '../core/defs.ts'
import { core, diceFor } from '../core/index.ts'
import type { ComboDef, ComboId, RunState } from '../core/types.ts'
import { h, plural } from './dom.ts'
import { dieFigure } from './dieart.ts'
import { amulet, amuletArt, combo, dieKind, icon, openCombos, pip, seal, trial } from './look.ts'
import { amount } from './text.ts'
import { tip } from './tip.ts'

/** Образец комбинации. Радуге важны не точки, а шесть разных видов кубиков: их и рисуем. */
export const comboSample = (id: ComboId) => id === 'rainbow' ? h('span', { class: 'combo-dice kinds' }, (['bone', 'wood', 'gold', 'jade', 'iron', 'mirror'] as const).map((kind) => dieFigure(kind))) : h('span', { class: 'combo-dice' }, combo(id).sample.map((p) => pip(p)))

/** Сросшийся кубик в комбинации идёт за два. */
const weightOf = (kind: string) => 1 + dieKind(kind).effects.reduce((n, e) => n + (Array.isArray(e.do) ? e.do : [e.do]).reduce((m, a) => m + (a.op === 'rule' && a.rule === 'comboWeight' && typeof a.add === 'number' ? a.add : 0), 0), 0)
/** Комбинации, которые казна признаёт в этом забеге. */
const known = (run: RunState): readonly ComboDef[] => openCombos(run.unlocked).filter((c) => c.id !== 'scatter')
/** Хватает ли на комбинацию кубиков в лотке. */
const enough = (run: RunState, c: ComboDef) => diceFor(c) <= run.dice.reduce((n, d) => n + weightOf(d.kind), 0)
/** Комбинации, которые можно собрать прямо сейчас. Таблица у лотка говорит только о них. */
const possible = (run: RunState): readonly ComboDef[] => {
  const list = known(run).filter((c) => enough(run, c))
  // Семь кубиков на шесть граней: Пара есть в любом броске и лучшей не бывает. Строку отдаём редким комбинациям.
  return list.some((c) => c.id === 'seven') ? list.filter((c) => c.id !== 'pair') : list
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
const raisers = (run: RunState, id: ComboId) => run.amulets.filter((a) => workingAt(amulet(a.id), a.level).some((e) =>
  e.on === 'score' && (!e.if?.combo || e.if.combo.includes(id)) && (Array.isArray(e.do) ? e.do : [e.do]).some((d) => d.op === 'mult')))

/** Что собралось бы из этих же кубиков, не будь Ревизора. Пусто: он ничего не отнял. В Столице он может запретить обе. Ядро прикидывает весь ход, поэтому считаем один раз на бросок. */
let lost: { of: RunState; ids: readonly ComboId[] } | null = null
function lostNow(run: RunState, made: readonly (ComboId | undefined)[]): readonly ComboId[] {
  if (!run.usedCombos.length) return []
  if (lost?.of !== run) { const best = core.forecast({ ...run, usedCombos: [] }); lost = { of: run, ids: [best.combo, ...(best.small ? [best.small] : [])].filter((id) => !made.includes(id) && run.usedCombos.includes(id)) } }
  return lost.ids
}

/** Столько строк встаёт в один столбец. Дальше столбцов два, и слабая комбинация в них вот настолько ниже остальных. */
const COLUMN = 8, LOW = 0.62
/** Ширина размытого имени у закрытых строк. */
const VEILED = [7.4, 11.6, 9, 12.8]

/**
 * Таблица комбинаций: имя, грани картинкой, настоящий множитель. Нынешняя комбинация горит.
 * `whole`: большое окно. В нём есть и то, на что пока не хватает кубиков, и закрытое: размытое, под замком и без имени.
 */
export class ComboBoard {
  readonly el: HTMLElement
  private readonly grid = h('div', { class: 'combo-grid' })
  private readonly rows = new Map<ComboId, HTMLElement>()
  private readonly whole: boolean
  private key = ''

  constructor(cls = '', whole = false) { this.whole = whole; this.el = h('section', { class: `combos ${cls}`, 'aria-label': 'Комбинации' }, this.grid) }

  update(app: App) {
    const run = app.run!, open = known(run), list = this.whole ? open : possible(run), real = multsNow(app), once = app.rules().comboOnce > 0
    const key = JSON.stringify([list.map((c) => [c.id, real[c.id], enough(run, c)]), run.comboLevels, run.amulets.map((a) => a.id), once && run.usedCombos])
    if (key === this.key) return
    this.key = key
    this.rows.clear()
    const wide = !this.whole && list.length > COLUMN, tall = (c: ComboDef) => (wide && WEAK_COMBOS.has(c.id) ? LOW : 1), half = list.reduce((n, c) => n + tall(c), 0) / 2
    let sum = 0
    const first = wide ? list.findIndex((c) => (sum += tall(c)) >= half) + 1 : list.length
    this.el.classList.toggle('two', wide)
    this.grid.replaceChildren(...[list.slice(0, first), list.slice(first)].filter((x) => x.length).map((part) => h('div', { class: 'combo-col' }, part.map((c) => this.row(run, c, real, once)))))
    if (this.whole) this.grid.append(...shut(COMBOS.length - 1 - open.length))
  }

  private row(run: RunState, c: ComboDef, real: Partial<Record<ComboId, number>>, once: boolean): HTMLElement {
    const level = run.comboLevels[c.id] ?? 0, spent = once && run.usedCombos.includes(c.id), was = bare(c, level), now = real[c.id] ?? was, grown = now - was > 0.04, lacks = !enough(run, c), need = diceFor(c)
    // Ревизор не считает комбинацию второй раз за раунд. Бледная строка этого не объясняла: теперь вместо граней и множителя написано, кто её запретил.
    const row = h('div', { class: `combo-row${WEAK_COMBOS.has(c.id) ? ' weak' : ''}${level || grown ? ' raised' : ''}${spent ? ' spent' : ''}${lacks ? ' lacks' : ''}` },
      h('span', { class: 'combo-name' }, c.name, lacks && h('small', null, `Нужно ${need} ${plural(need, 'кубик', 'кубика', 'кубиков')}`)),
      spent ? [h('b', { class: 'combo-ban' }, `${trial('auditor').name} запретил`), seal('auditor')] : [comboSample(c.id),
        h('span', { class: 'combo-mult', role: 'img', 'aria-label': `Множитель ${amount(now)}${grown ? `, без амулетов ${amount(was)}` : ''}` }, grown && h('i', null, `×${amount(was)}`), h('b', null, `×${amount(now)}`))])
    const help = grown ? raisers(run, c.id) : []
    tip(row, () => ({
      title: c.name, text: `${c.needs}.${level ? ` Улучшено на ${c.up * level}.` : ''}${spent ? ' В этом раунде уже была, второй раз Ревизор её не засчитает.' : ''}${c.prize ? ` Приз: ${c.prize.coins} ${plural(c.prize.coins ?? 0, 'монета', 'монеты', 'монет')}${c.prize.amulets ? ' и амулет' : ''}.` : ''}`,
      body: () => h('div', null, comboSample(c.id), help.length > 0 && h('p', { class: 'combo-help' }, help.map((a) => amuletArt(a.id)), h('b', null, `+${amount(now - was)}`))),
    }), 200)
    this.rows.set(c.id, row)
    return row
  }

  /** В Столице комбинаций бывает две: большой казны и малой. */
  light(...ids: (ComboId | null | undefined)[]) { for (const [key, row] of this.rows) row.classList.toggle('now', ids.includes(key)) }

  /** Комбинация прогноза, если её можно показывать. */
  follow(app: App) {
    const guess = app.run?.phase === 'tray' && !app.busy && !app.rules().hideForecast ? app.forecast() : null
    // Кубики сложились в запрещённую комбинацию: обводим её, а горит та, которую казна посчитает вместо неё. Считать нечего: не горит никто.
    const run = app.run, made = guess ? combo(guess.combo).id : null, gone = !made || !app.rules().comboOnce ? [] : run!.usedCombos.includes(made) ? [made] : lostNow(run!, [made, guess!.small])
    this.light(made && gone.includes(made) ? null : made, guess?.small)
    for (const [key, row] of this.rows) row.classList.toggle('lost', gone.includes(key))
  }
}

/** Закрытые комбинации: видно, сколько их ещё, но не видно каких. */
const shut = (count: number): HTMLElement[] => (count < 1 ? [] : [h('div', { class: 'combo-shut' },
  Array.from({ length: count }, (_, i) => h('div', { class: 'combo-row', 'aria-hidden': 'true' }, h('i', { class: 'veil-name', style: { width: `${VEILED[i % VEILED.length]}rem` } }), h('span', { class: 'combo-dice' }, Array.from({ length: 4 + (i % 3) }, () => h('i', { class: 'veil-die' }))), h('i', { class: 'veil-mult' }))),
  h('p', { class: 'combo-lock' }, icon('lock'), count > 1 ? 'Откроются в старом городе' : 'Откроется в старом городе'))])
