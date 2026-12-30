import './setup.css'
import type { App } from '../app/contract.ts'
import { newGuilds, newsMark } from '../app/news.ts'
import { settings } from '../app/settings.ts'
import type { GuildDef, GuildId, LandDef, LandId } from '../core/types.ts'
import { GUILDS, LANDS, OLD_CITY, OPEN_FROM_START, STEPS } from '../content/index.ts'
import { giftOf, guildFace, shutBanners } from './banner.ts'
import { h, num, plural } from './dom.ts'
import { formula } from './glyph.ts'
import { icon, land, landCard, node, token } from './look.ts'
import { sayNo } from './pop.ts'
import { tip } from './tip.ts'

const opened = (lit: readonly string[], pick: (o: ReturnType<typeof node>['opens']) => string | undefined) => lit.map((id) => pick(node(id).opens)).filter((x): x is string => !!x)

/** Земли, в которые ведут ворота: прочие ждут своего содержимого. */
const REAL_LANDS = LANDS.filter((l) => OPEN_FROM_START.lands.includes(l.id) || OLD_CITY.some((n) => n.opens.land === l.id))
/** Столько гильдий строят один город. */
const PAIR = 2
const MANY = ['', 'ещё одну', 'две']
/** В первой земле гильдии подарков не присылают. */
const PLAIN_LAND = LANDS[0]!.id

/**
 * Сборы в забег. Сверху вопрос, где строить: выбранная земля крупная и в золотой раме, остальные меньше и темнее.
 * Под ней гильдии знамёнами, внизу сложность лестницей. Из закрытого видна одна следующая земля и сколько гильдий ещё не пришло.
 * Гильдий две: они и строят город. Открылась третья: пару выбирает игрок, заранее не отмечено ничего, и пока их не две, игра не начнётся.
 */
export class Setup {
  readonly el: HTMLElement
  private readonly app: App
  private readonly title = h('h1')
  private readonly lands = h('div', { class: 'cards-land' })
  private readonly guilds = h('div', { class: 'banners' })
  private readonly ask = h('h2')
  private readonly steps = h('div', { class: 'stairs' })
  private readonly stepText = h('p', { class: 'step-text' })
  private readonly hard = h('div', { class: 'setup-steps' }, h('h2', null, 'Сложность'), this.steps, this.stepText)
  private readonly go: HTMLButtonElement
  /** Открытки, знамёна и ступени живут между щелчками: выбор двигает их, а не рисует заново. */
  private cards = new Map<LandId, HTMLElement>()
  private flags = new Map<GuildId, HTMLElement>()
  private built = ''
  private land: LandId = PLAIN_LAND
  private pair: GuildId[] = ['smith', 'mirror']
  private step = 0
  private readonly guard: (start: () => void) => void

  /** `guard` спрашивает, можно ли закончить недоигранный забег. */
  constructor(app: App, back: () => void, guard: (start: () => void) => void) {
    this.app = app
    this.guard = guard
    this.go = h('button', { class: 'plate', type: 'button', onclick: () => this.start() }, 'Начать')
    this.el = h('section', { class: 'setup place-screen', 'aria-label': 'Сборы' }, this.title, this.lands, this.ask, this.guilds, this.hard,
      h('div', { class: 'setup-bar' }, h('button', { class: 'patch', type: 'button', onclick: back }, 'Назад'), this.go))
  }

  private get openLands() { return new Set<string>([...OPEN_FROM_START.lands, ...opened(this.app.profile.lit, (o) => o.land)]) }
  private get openGuilds() { return new Set<string>([...OPEN_FROM_START.guilds, ...opened(this.app.profile.lit, (o) => o.guild)]) }
  /** После победы в земле открывается следующая сложность. */
  private get topStep() { const won = this.app.profile.wins[this.land]; return won === undefined ? 0 : Math.min(STEPS.length, won + 1) }

  /** Гильдий больше двух, и пару выбирает игрок. */
  private get free() { return this.openGuilds.size > PAIR }

  /** Есть ли из чего выбирать: вторая земля, третья гильдия или сложность. */
  choice() { this.aim(); return this.openLands.size > 1 || this.free || this.topStep > 0 }

  /** Начать с самой дальней открытой земли: её игрок ещё не прошёл. */
  private aim() {
    const lands = REAL_LANDS.filter((l) => this.openLands.has(l.id))
    this.land = (lands.find((l) => this.app.profile.wins[l.id] === undefined) ?? lands.at(-1)!).id
    this.pair = this.free ? this.pair.filter((g) => this.openGuilds.has(g)) : GUILDS.filter((g) => this.openGuilds.has(g.id)).map((g) => g.id)
    this.step = Math.min(this.step, this.topStep)
  }
  open() {
    this.aim()
    // Прошлую пару не подставляем: игрок открыл новую гильдию и не заметил, что её надо выбрать.
    if (this.free) this.pair = []
    this.built = ''
    this.update()
    // Новую гильдию представляем, как только её знамя повисло: чем занята, какие здания и подарок принесла. За раз не больше двух карточек.
    const { profile } = this.app, fresh = newGuilds(profile).map((g) => `guild:${g}`).filter((id) => !profile.hints.includes(newsMark(id))).slice(0, 2)
    for (const id of fresh) this.app.news(id)
    // Знамёна игрок видит здесь впервые: в первом городе гильдии сами не выбирают, и о них молчим. Карточка новой гильдии рассказывает то же подробнее.
    if (!fresh.length) this.app.news('guilds')
    if (this.topStep > 0 && fresh.length < 2) this.app.news('difficulty')
  }

  /** Разложить открытки и знамёна. Дальше меняется только то, что выбрано. */
  private build() {
    const lands = this.openLands, list = REAL_LANDS.filter((l) => lands.has(l.id)), next = REAL_LANDS.find((l) => !lands.has(l.id))
    const guilds = GUILDS.filter((g) => this.openGuilds.has(g.id)), rest = GUILDS.filter((g) => !this.openGuilds.has(g.id))
    this.cards = new Map(list.map((l, i) => [l.id, this.card(l, i)]))
    this.flags = new Map(guilds.map((g) => [g.id, this.banner(g, this.free)]))
    // Земля одна, и спрашивать не о чем: вопросом экрана остаются гильдии.
    this.title.textContent = list.length > 1 ? 'Где строить?' : 'Новая игра'
    this.lands.style.setProperty('--n', String(list.length + Number(!!next)))
    this.lands.replaceChildren(...this.cards.values(), ...(next ? [this.shut(next, list.length)] : []))
    this.guilds.style.setProperty('--n', String(guilds.length))
    this.guilds.style.setProperty('--shut', String(rest.length))
    this.guilds.classList.toggle('many', guilds.length > 5)
    this.guilds.replaceChildren(...this.flags.values(), ...(rest.length ? [shutBanners(rest)] : []))
    this.askGuilds()
  }
  /** Вопрос над знамёнами. Пара не выбрана: он горит и говорит, сколько ещё нужно. */
  private askGuilds() {
    const left = PAIR - this.pair.length
    this.ask.textContent = !this.free ? 'Твои гильдии' : left > 0 ? `Выбери ${MANY[left]} ${left > 1 ? 'гильдии' : 'гильдию'}` : 'Они построят город'
    this.ask.classList.toggle('wants', this.free && left > 0)
  }

  update() {
    const { lit, wins } = this.app.profile, now = JSON.stringify([lit, wins])
    if (now !== this.built) { this.built = now; this.build() }
    for (const [id, el] of this.cards) { const on = id === this.land; el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on)) }
    // В первой земле подарков не бывает: знамя короче на одну строку.
    this.guilds.classList.toggle('plain', this.land === PLAIN_LAND)
    for (const [id, el] of this.flags) { const on = this.pair.includes(id); el.classList.toggle('on', on); el.setAttribute('aria-pressed', String(on)) }
    this.guilds.classList.toggle('picked', this.pair.length === PAIR)
    this.stairs()
    // Погашенная кнопка всё же отвечает: щелчок по ней говорит, чего не хватает.
    this.go.setAttribute('aria-disabled', String(this.pair.length !== PAIR))
  }

  private stairs() {
    const top = this.topStep, now = STEPS[this.step - 1]
    this.hard.classList.toggle('hide', !top)
    this.steps.style.setProperty('--rise', `${3.4 / Math.max(1, top)}rem`)
    if (this.steps.childElementCount !== top + 1) this.steps.replaceChildren(...Array.from({ length: top + 1 }, (_, i) => {
      const el = h('button', { class: 'stair', type: 'button', style: { '--i': i }, 'aria-label': i ? `Сложность ${i}: ${STEPS[i - 1]!.name}` : 'Обычные правила', onclick: () => { this.step = i; this.update() } }, String(i))
      if (i) tip(el, () => ({ title: STEPS[i - 1]!.name, body: () => h('p', null, STEPS[i - 1]!.effects.length ? formula(STEPS[i - 1]!) : '', ' ', STEPS[i - 1]!.text) }))
      return el
    }))
    for (const [i, el] of [...this.steps.children].entries()) { el.classList.toggle('on', i === this.step); el.classList.toggle('under', i < this.step); el.setAttribute('aria-pressed', String(i === this.step)) }
    this.stepText.textContent = now ? `${now.text}${this.step > 1 ? ' Прошлые условия тоже действуют.' : ''}` : 'Обычные правила.'
  }

  /** Выбрал землю: она вырастает и встаёт в раму, прежняя уменьшается, соседние отодвигаются. */
  private choose(id: LandId) {
    if (id === this.land) return
    const all = [...this.lands.children] as HTMLElement[], was = all.map((el) => el.getBoundingClientRect())
    this.land = id
    this.step = Math.min(this.step, this.topStep)
    this.update()
    if (settings.calm) return
    all.forEach((el, i) => {
      const a = was[i]!, b = el.getBoundingClientRect()
      el.animate([{ transformOrigin: '0 0', transform: `translate(${a.x - b.x}px,${a.y - b.y}px) scale(${a.width / b.width})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.3,1.3,.5,1)' })
    })
  }

  private card(l: LandDef, i: number) {
    const won = this.app.profile.wins[l.id]
    return h('button', { class: 'land', type: 'button', style: { '--i': i }, onclick: () => this.choose(l.id) },
      h('span', { class: 'land-frame' }, landCard(l.id, 'land-pic')), won !== undefined && h('b', { class: 'land-done' }, 'Пройдено'),
      h('span', { class: 'sheet land-tag' }, h('b', { class: 'land-name' }, l.name), h('span', { class: 'land-foot' }, `${l.tributes.length} ${plural(l.tributes.length, 'раунд', 'раунда', 'раундов')}`, token('flag'), num(l.tributes.at(-1)!))),
      // Корона говорит о сложности: на обычных правилах хватает печати.
      !!won && h('span', { class: 'land-won', role: 'img', 'aria-label': `Пройдена сложность ${won}` }, token('crown'), h('b', null, String(won))))
  }
  /** Следующая земля: видно, что она есть и как её открыть, но не что в ней. */
  private shut(l: LandDef, i: number) {
    const gate = OLD_CITY.find((n) => n.opens.land === l.id)
    return h('div', { class: 'land shut', style: { '--i': i } }, h('span', { class: 'land-frame' }, landCard(l.id, 'land-pic'), icon('lock', 'land-lock')), h('span', { class: 'sheet land-tag' }, h('span', null, `Победи ${gate?.afterWin ? land(gate.afterWin).where : 'в другой земле'}`)))
  }

  /** Знамя гильдии: герб, чем занята, три её дома и подарок. */
  private banner(g: GuildDef, free: boolean) {
    const fresh = newGuilds(this.app.profile).includes(g.id)
    const el = h('button', { class: `banner${free ? '' : ' fixed'}`, type: 'button', 'aria-label': `${g.name}. ${g.motto}`, style: { '--cloth': g.color }, onclick: () => { if (free) this.toggle(g.id) } },
      fresh && h('span', { class: 'banner-new' }, 'Новая гильдия'), free && h('span', { class: 'banner-tick', 'aria-hidden': 'true' }), guildFace(g.id, true), giftOf(g))
    // Чем занята гильдия, словами: по значкам на знамени выбрать первую пару трудно. Здания и подарок говорят о себе сами.
    tip(el, () => ({ title: g.name, text: g.motto, avoid: '.setup>h2, .banner' }), 420)
    return el
  }

  /** Третья гильдия вытесняет ту, что выбрана раньше, и надпись говорит, кого: молча снятое знамя легко не заметить. */
  private toggle(id: GuildId) {
    const [first] = this.pair, gone = !this.pair.includes(id) && this.pair.length === PAIR ? GUILDS.find((g) => g.id === first) : undefined
    this.pair = this.pair.includes(id) ? this.pair.filter((g) => g !== id) : [...this.pair, id].slice(-PAIR)
    this.update()
    this.askGuilds()
    if (!gone) return
    this.ask.textContent = `${gone.name} уступили место`
    this.nudge()
  }
  private nudge() { if (!settings.calm) this.ask.animate([{ scale: 1.18 }, { scale: 1 }], { duration: 320, easing: 'cubic-bezier(.2,.8,.4,1)' }) }
  start() {
    if (this.pair.length !== PAIR) { this.askGuilds(); this.nudge(); sayNo(`Сначала выбери ${MANY[PAIR - this.pair.length]} ${this.pair.length ? 'гильдию' : 'гильдии'}.`); return }
    this.guard(() => this.app.startRun({ land: this.land, step: this.step, guilds: [this.pair[0]!, this.pair[1]!] }))
  }
}
