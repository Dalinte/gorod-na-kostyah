import './setup.css'
import type { App } from '../app/contract.ts'
import { settings } from '../app/settings.ts'
import type { GuildDef, GuildId, LandDef, LandId } from '../core/types.ts'
import { BUILDINGS, GUILDS, LANDS, OLD_CITY, OPEN_FROM_START, STEPS } from '../content/index.ts'
import { giftPicture, guildFace } from './banner.ts'
import { dieFace, faceTip, pieceFace } from './card.ts'
import { h, num, plural } from './dom.ts'
import { formula } from './glyph.ts'
import { icon, land, landCard, node, token } from './look.ts'
import { tip } from './tip.ts'

const opened = (lit: readonly string[], pick: (o: ReturnType<typeof node>['opens']) => string | undefined) => lit.map((id) => pick(node(id).opens)).filter((x): x is string => !!x)

/** Земли, в которые ведут ворота: прочие ждут своего содержимого. */
const REAL_LANDS = LANDS.filter((l) => OPEN_FROM_START.lands.includes(l.id) || OLD_CITY.some((n) => n.opens.land === l.id))
/** В первой земле гильдии подарков не присылают. */
const PLAIN_LAND = LANDS[0]!.id

/** Подарок под знаменем: что это, скажет подпись, а подробности наведение. */
function giftOf(g: GuildDef): HTMLElement {
  const { dice, pieces } = g.gift, el = h('span', { class: 'guild-gift' }, h('small', null, 'Подарок'), giftPicture(g))
  tip(el, () => (dice?.[0] ? faceTip(dieFace(dice[0])) : pieces?.[0] ? faceTip(pieceFace(pieces[0])) : { title: 'Подарок', text: g.gift.text }))
  return el
}

/** Сборы в забег: земля открыткой, две гильдии знамёнами, сложность лестницей. Показано только открытое и одна следующая земля. */
export class Setup {
  readonly el: HTMLElement
  private readonly app: App
  private readonly lands = h('div', { class: 'cards-land' })
  private readonly guilds = h('div', { class: 'banners' })
  private readonly ask = h('h2')
  private readonly steps = h('div', { class: 'stairs' })
  private readonly stepText = h('p', { class: 'step-text' })
  private readonly hard = h('div', { class: 'setup-steps' }, h('h2', null, 'Сложность'), this.steps, this.stepText)
  private readonly go: HTMLButtonElement
  private land: LandId = PLAIN_LAND
  private pair: GuildId[] = ['smith', 'mirror']
  private step = 0
  private readonly guard: (start: () => void) => void

  /** `guard` спрашивает, можно ли закончить недоигранный забег. */
  constructor(app: App, back: () => void, guard: (start: () => void) => void) {
    this.app = app
    this.guard = guard
    this.go = h('button', { class: 'plate', type: 'button', onclick: () => this.start() }, 'Начать')
    this.el = h('section', { class: 'setup place-screen', 'aria-label': 'Сборы' }, this.lands, this.ask, this.guilds, this.hard,
      h('div', { class: 'setup-bar' }, h('button', { class: 'patch', type: 'button', onclick: back }, 'Назад'), this.go))
  }

  private get openLands() { return new Set<string>([...OPEN_FROM_START.lands, ...opened(this.app.profile.lit, (o) => o.land)]) }
  private get openGuilds() { return new Set<string>([...OPEN_FROM_START.guilds, ...opened(this.app.profile.lit, (o) => o.guild)]) }
  /** После победы в земле открывается следующая сложность. */
  private get topStep() { const won = this.app.profile.wins[this.land]; return won === undefined ? 0 : Math.min(STEPS.length, won + 1) }

  /** Есть ли из чего выбирать: вторая земля, третья гильдия или сложность. */
  choice() { this.aim(); return this.openLands.size > 1 || this.openGuilds.size > 2 || this.topStep > 0 }

  /** Начать с самой дальней открытой земли: её игрок ещё не прошёл. */
  private aim() {
    const lands = REAL_LANDS.filter((l) => this.openLands.has(l.id))
    this.land = (lands.find((l) => this.app.profile.wins[l.id] === undefined) ?? lands.at(-1)!).id
    this.pair = this.pair.filter((g) => this.openGuilds.has(g))
    this.step = Math.min(this.step, this.topStep)
  }
  open() {
    this.aim()
    this.update()
    // Знамёна игрок видит здесь впервые: в первом городе гильдии сами не выбирают, и о них молчим.
    this.app.news('guilds')
    if (this.topStep > 0) this.app.news('difficulty')
  }

  update() {
    const lands = this.openLands, list = REAL_LANDS.filter((l) => lands.has(l.id)), next = REAL_LANDS.find((l) => !lands.has(l.id)), guilds = GUILDS.filter((g) => this.openGuilds.has(g.id)), free = guilds.length > 2
    this.lands.style.setProperty('--n', String(list.length + Number(!!next)))
    this.lands.replaceChildren(...list.map((l, i) => this.card(l, i)), ...(next ? [this.shut(next, list.length)] : []))
    this.ask.textContent = free ? 'Выбери две гильдии' : 'Твои гильдии'
    this.guilds.style.setProperty('--n', String(guilds.length))
    this.guilds.classList.toggle('many', guilds.length > 5)
    this.guilds.replaceChildren(...guilds.map((g) => this.banner(g, free)))
    const top = this.topStep, now = STEPS[this.step - 1]
    this.hard.classList.toggle('hide', !top)
    this.steps.style.setProperty('--rise', `${3.4 / Math.max(1, top)}rem`)
    this.steps.replaceChildren(...Array.from({ length: top + 1 }, (_, i) => {
      const el = h('button', { class: `stair${i === this.step ? ' on' : ''}${i < this.step ? ' under' : ''}`, type: 'button', 'aria-pressed': i === this.step, style: { '--i': i }, 'aria-label': i ? `Сложность ${i}: ${STEPS[i - 1]!.name}` : 'Обычные правила', onclick: () => { this.step = i; this.update() } }, String(i))
      if (i) tip(el, () => ({ title: STEPS[i - 1]!.name, body: () => h('p', null, STEPS[i - 1]!.effects.length ? formula(STEPS[i - 1]!) : '', ' ', STEPS[i - 1]!.text) }))
      return el
    }))
    this.stepText.textContent = now ? `${now.text}${this.step > 1 ? ' Прошлые условия тоже действуют.' : ''}` : 'Обычные правила.'
    this.go.disabled = this.pair.length !== 2
  }

  private card(l: LandDef, i: number) {
    const won = this.app.profile.wins[l.id], on = l.id === this.land
    return h('button', { class: `land${on ? ' on' : ''}`, type: 'button', 'aria-pressed': on, style: { '--i': i }, onclick: () => { this.land = l.id; this.step = Math.min(this.step, this.topStep); this.update() } },
      landCard(l.id, 'land-pic'), h('span', { class: 'sheet land-tag' }, h('b', { class: 'land-name' }, l.name), h('span', { class: 'land-foot' }, `${l.tributes.length} ${plural(l.tributes.length, 'раунд', 'раунда', 'раундов')}`, token('flag'), num(l.tributes.at(-1)!))),
      won !== undefined && h('span', { class: 'land-won', 'aria-label': 'Пройдена' }, token('crown'), won > 0 && h('b', null, String(won))))
  }
  /** Следующая земля: видно, что она есть и как её открыть, но не что в ней. */
  private shut(l: LandDef, i: number) {
    const gate = OLD_CITY.find((n) => n.opens.land === l.id)
    return h('div', { class: 'land shut', style: { '--i': i } }, landCard(l.id, 'land-pic'), icon('lock', 'land-lock'), h('span', { class: 'sheet land-tag' }, h('span', null, `Победи ${gate?.afterWin ? land(gate.afterWin).where : 'в другой земле'}`)))
  }

  /** Знамя гильдии: герб, чем занята, три её дома и подарок. */
  private banner(g: GuildDef, free: boolean) {
    const on = this.pair.includes(g.id)
    const fresh = !(OPEN_FROM_START.guilds as readonly GuildId[]).includes(g.id) && !BUILDINGS.some((b) => b.guild === g.id && this.app.profile.seen.includes(b.id))
    return h('button', { class: `banner${on ? ' on' : ''}${free ? '' : ' fixed'}`, type: 'button', 'aria-pressed': on, 'aria-label': `${g.name}. ${g.motto}`, style: { '--cloth': g.color }, onclick: () => { if (free) this.toggle(g.id) } },
      fresh && h('span', { class: 'banner-new' }, 'Новое'), guildFace(g.id, true), this.land !== PLAIN_LAND && giftOf(g))
  }

  /** Третья гильдия вытесняет ту, что выбрана раньше, и надпись говорит, кого: молча снятое знамя легко не заметить. */
  private toggle(id: GuildId) {
    const [first] = this.pair, gone = !this.pair.includes(id) && this.pair.length === 2 ? GUILDS.find((g) => g.id === first) : undefined
    this.pair = this.pair.includes(id) ? this.pair.filter((g) => g !== id) : [...this.pair, id].slice(-2)
    this.update()
    if (!gone) return
    this.ask.textContent = `${gone.name} уступили место`
    if (!settings.calm) this.ask.animate([{ scale: 1.18 }, { scale: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.8,.4,1)' })
  }
  start() { if (this.pair.length === 2) this.guard(() => this.app.startRun({ land: this.land, step: this.step, guilds: [this.pair[0]!, this.pair[1]!] })) }
}
