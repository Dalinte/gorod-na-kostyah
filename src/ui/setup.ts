import type { App } from '../app/contract.ts'
import type { GuildId, LandId } from '../core/types.ts'
import { BUILDINGS, GUILDS, LANDS, OLD_CITY, OPEN_FROM_START, STEPS } from '../content/index.ts'
import { h, num, plural } from './dom.ts'
import { dieFigure } from './dieart.ts'
import { crest, dieKind, icon, land, landCard, node } from './look.ts'
import { describe } from './text.ts'
import { tip } from './tip.ts'

const opened = (lit: readonly string[], pick: (o: ReturnType<typeof node>['opens']) => string | undefined) => lit.map((id) => pick(node(id).opens)).filter((x): x is string => !!x)

// Показываем только то, что можно открыть: земли и гильдии следующих волн появятся здесь сами вместе с содержимым.
const REAL_LANDS = LANDS.filter((l) => OPEN_FROM_START.lands.includes(l.id) || OLD_CITY.some((n) => n.opens.land === l.id))
const REAL_GUILDS = GUILDS.filter((g) => BUILDINGS.some((b) => b.guild === g.id))

/** Сборы в забег: земля открыткой, две гильдии гербами, ступень на лестнице. */
export class Setup {
  readonly el: HTMLElement
  private readonly app: App
  private readonly lands = h('div', { class: 'cards-land' })
  private readonly guilds = h('div', { class: 'crests' })
  private readonly gifts = h('div', { class: 'gift-notes' })
  private readonly ask = h('h2')
  private readonly why = h('p', { class: 'guild-why' })
  private readonly steps = h('div', { class: 'stairs' })
  private readonly stepText = h('div', { class: 'step-text' })
  private readonly go: HTMLButtonElement
  private land: LandId = 'suburb'
  private pair: GuildId[] = ['smith', 'mirror']
  private step = 0
  private readonly guard: (start: () => void) => void

  /** `guard` спрашивает, можно ли разобрать недоигранный город. */
  constructor(app: App, back: () => void, guard: (start: () => void) => void) {
    this.app = app
    this.guard = guard
    this.go = h('button', { class: 'plate', type: 'button', onclick: () => this.start() }, 'Начать забег')
    this.el = h('section', { class: 'setup place-screen', 'aria-label': 'Сборы в забег' },
      h('div', { class: 'headline' }, h('h1', null, 'Куда поедешь строить?')), this.lands,
      h('div', { class: 'setup-row' },
        h('div', { class: 'board setup-guilds' }, this.ask, this.why, this.guilds, this.gifts),
        h('div', { class: 'board setup-steps' }, h('h2', null, 'Ступень сложности'), this.steps, this.stepText)),
      h('div', { class: 'setup-bar' }, h('button', { class: 'patch', type: 'button', onclick: back }, 'Назад'), this.go))
  }

  private get openLands() { return new Set<string>([...OPEN_FROM_START.lands, ...opened(this.app.profile.lit, (o) => o.land)]) }
  private get openGuilds() { return new Set<string>([...OPEN_FROM_START.guilds, ...opened(this.app.profile.lit, (o) => o.guild)]) }
  /** После победы в земле открывается следующая ступень. */
  private get topStep() { const won = this.app.profile.wins[this.land]; return won === undefined ? 0 : Math.min(STEPS.length, won + 1) }

  /** Начать с самой дальней открытой земли: её игрок ещё не прошёл. */
  open() {
    const lands = REAL_LANDS.filter((l) => this.openLands.has(l.id))
    this.land = (lands.find((l) => this.app.profile.wins[l.id] === undefined) ?? lands.at(-1)!).id
    this.pair = this.pair.filter((g) => this.openGuilds.has(g))
    this.step = Math.min(this.step, this.topStep)
    this.update()
  }

  update() {
    const lands = this.openLands, guilds = this.openGuilds, wins = this.app.profile.wins
    this.lands.style.setProperty('--n', String(REAL_LANDS.length))
    this.lands.replaceChildren(...REAL_LANDS.map((l, i) => {
      const on = lands.has(l.id), won = wins[l.id], gate = OLD_CITY.find((n) => n.opens.land === l.id)
      return h('button', { class: `land${on ? '' : ' shut'}${l.id === this.land ? ' on' : ''}`, type: 'button', disabled: !on, 'aria-pressed': l.id === this.land, style: { '--i': i }, onclick: () => { this.land = l.id; this.step = Math.min(this.step, this.topStep); this.update() } },
        landCard(l.id, 'land-pic'), !on && icon('lock', 'land-lock'),
        h('span', { class: 'sheet land-tag' }, h('span', { class: 'card-name' }, l.name), h('span', { class: 'card-text' }, on ? l.text : `Откроется после победы ${gate?.afterWin ? land(gate.afterWin).where : 'в другой земле'}.`),
          on && h('span', { class: 'land-foot' }, `${l.tributes.length} ${plural(l.tributes.length, 'раунд', 'раунда', 'раундов')}, дань до ${num(l.tributes.at(-1)!)}`)), won !== undefined && h('span', { class: 'land-won' }, won ? `Пройдена ${won}-я ступень` : 'Пройдена'))
    }))
    this.guilds.classList.toggle('many', REAL_GUILDS.length > 4)
    // Пока открыты ровно две, выбирать не из чего: это просто твои гильдии.
    this.ask.textContent = guilds.size > 2 ? 'Выбери две гильдии' : 'Твои гильдии'
    const third = OLD_CITY.filter((n) => n.opens.guild && !guilds.has(n.opens.guild)).sort((a, b) => a.cost - b.cost)[0]
    this.why.textContent = `Их здания будут попадаться среди карт.${guilds.size > 2 || !third ? '' : ` Третью гильдию откроет ${third.name} в старом городе.`}`
    this.guilds.replaceChildren(...REAL_GUILDS.map((g) => {
      const on = guilds.has(g.id), at = this.pair.indexOf(g.id), door = OLD_CITY.find((n) => n.opens.guild === g.id)
      const el = h('button', { class: `crest-pick${at >= 0 ? ' on' : ''}${on ? '' : ' shut'}`, type: 'button', 'aria-pressed': at >= 0, 'aria-disabled': !on, onclick: () => { if (on) this.toggle(g.id) } }, crest(g.id), !on && icon('lock', 'crest-lock'), on && !(OPEN_FROM_START.guilds as readonly GuildId[]).includes(g.id) && !BUILDINGS.some((b) => b.guild === g.id && this.app.profile.seen.includes(b.id)) && h('span', { class: 'crest-new' }, 'Новая'), h('b', null, g.name))
      tip(el, () => ({ title: g.name, text: g.motto, foot: on ? undefined : `Эту гильдию открывает ${door?.name ?? 'старый город'}.` }))
      return el
    }))
    this.gifts.replaceChildren(...this.pair.map((id) => { const g = GUILDS.find((x) => x.id === id)!; const die = g.gift.dice?.[0]
      // Имя подаренного кубика ничего не говорит, пока не видно, что он умеет.
      return h('div', { class: 'gift-note' }, die ? dieFigure(die) : crest(g.id, 'fig'), h('p', null, h('b', null, `Подарок гильдии «${g.name}». `), g.gift.text, die && h('span', { class: 'gift-does' }, ' ', describe(dieKind(die))))) }), this.pair.length < 2 ? h('p', null, `Выбери ещё ${2 - this.pair.length === 1 ? 'одну' : 'две'}.`) : '')
    const top = this.topStep
    // Десять замков рано: пока земля не пройдена, о ступенях хватит одной строки.
    this.steps.classList.toggle('hide', !top)
    this.steps.style.setProperty('--rise', `${5.2 / STEPS.length}rem`)
    this.steps.replaceChildren(...Array.from({ length: STEPS.length + 1 }, (_, i) => h('button', { class: `stair${i === this.step ? ' on' : ''}${i < this.step ? ' under' : ''}`, type: 'button', disabled: i > top, 'aria-pressed': i === this.step, style: { '--i': i }, 'aria-label': i ? `Ступень ${i}: ${STEPS[i - 1]!.name}` : 'Без ступени', onclick: () => { this.step = i; this.update() } }, i > top ? icon('lock') : String(i))))
    const now = STEPS[this.step - 1], past = STEPS.slice(0, Math.max(0, this.step - 1))
    this.stepText.replaceChildren(...(now ? [h('p', null, h('b', null, `${now.name}. `), now.text), ...(past.length ? [h('p', { class: 'past' }, `Прошлые тоже действуют: ${past.map((s) => s.name).join(', ')}.`)] : [])] : [h('p', null, top ? 'Обычные правила. Каждая ступень добавляет своё условие к прошлым.' : 'Победи здесь, и откроются ступени сложности.')]))
    this.go.disabled = this.pair.length !== 2
  }

  /** Третий герб вытесняет тот, что выбран раньше. */
  private toggle(id: GuildId) { this.pair = this.pair.includes(id) ? this.pair.filter((g) => g !== id) : [...this.pair, id].slice(-2); this.update() }
  start() { if (this.pair.length === 2) this.guard(() => this.app.startRun({ land: this.land, step: this.step, guilds: [this.pair[0]!, this.pair[1]!], tutorial: false })) }
}
