import type { App, Hand } from '../app/contract.ts'
import type { Offer, Rarity, RunState } from '../core/types.ts'
import { RUN } from '../content/index.ts'
import { kinOf } from './account.ts'
import { dieFigure } from './dieart.ts'
import { h, plural } from './dom.ts'
import { fly, type Spots } from './fly.ts'
import { RARITY, RARITY_HE, building, dieKind, figure, guild, hasFeature, icon, piece, stand } from './look.ts'
import { RANKED, coinsFor, describe, stonesFor } from './text.ts'
import { tip, type Tip } from './tip.ts'
import type { Tray } from './tray.ts'

interface Face { name: string; text: () => Node[]; about: string; rarity: Rarity; rank: string; figure: () => HTMLElement; tip?: string; note?: string; kind: string }

const WHICH = { m: 'вторым', f: 'второй', n: 'вторым', pl: 'вторыми' } as const
/** Выше третьего уровня не поднять: такая карта строит ещё одно здание. */
function second(name: string, count: number): string {
  const kin = kinOf(name), yours = { m: 'Твой', f: 'Твоя', n: 'Твоё', pl: 'Твои' }[kin], this_ = { m: 'этот', f: 'эта', n: 'это', pl: 'эти' }[kin]
  return `${yours} ${name} уже третьего уровня, ${this_} станет ${count > 2 ? 'ещё одной постройкой' : WHICH[kin]}.`
}

/** Новый кубик станет ещё одним или займёт чужое место: игрок знает это до выбора. */
export const placeOf = (run: RunState, trayMax: number) => run.dice.length < trayMax ? `Станет ${RANKED[run.dice.length + 1]} в лотке` : 'Займёт место одного из твоих'

/** Как выглядит и что говорит карта предложения. */
function offerFace(offer: Offer, run: RunState | null, trayMax: number): Face {
  switch (offer.kind) {
    case 'building': {
      // Карта обещает то, что встанет на самом деле: надстроит то здание, которому есть куда расти, или построит новое своего уровня.
      const def = building(offer.def), own = run?.board.buildings.filter((b) => b.def === offer.def) ?? []
      const grow = own.filter((b) => b.level < 3).sort((a, b) => b.level - a.level)[0], level = Math.min(3, (grow?.level ?? 0) + offer.level) as 1 | 2 | 3
      const next = own.length === 1 ? WHICH[kinOf(def.name)] : { m: 'ещё одним', f: 'ещё одной', n: 'ещё одним', pl: 'ещё одними' }[kinOf(def.name)]
      return {
        name: def.name, text: () => describe(def, level, grow?.level), about: typeof def.text === 'string' ? def.text : def.text[level - 1]!, rarity: def.rarity, rank: RARITY[def.rarity],
        figure: () => figure(def.id), tip: own.length && !grow ? second(def.name, own.length + 1) : def.tip, kind: def.guild ? guild(def.guild).name : 'Общее здание',
        note: grow ? (offer.level > 1 ? `Карта ${offer.level}-го уровня, до ${level}-го` : `Надстроит до ${level}-го уровня`) : own.length ? `Встанет ${next}` : offer.level > 1 ? `Карта ${offer.level}-го уровня` : def.rarity !== 'common' ? 'В городе бывает одно' : undefined,
      }
    }
    case 'die': { const def = dieKind(offer.def); return { name: def.name, text: () => describe(def), about: def.text, rarity: def.rarity, rank: RARITY_HE[def.rarity], figure: () => dieFigure(def.id), tip: def.tip, kind: 'Кубик в лоток', note: run ? placeOf(run, trayMax) : undefined } }
    case 'piece': { const def = piece(offer.def); return { name: def.name, text: () => describe(def), about: def.text, rarity: def.rarity, rank: { common: 'Простая', uncommon: 'Знатная', rare: 'Легендарная' }[def.rarity], figure: () => figure(def.id), tip: def.tip, kind: 'Деталь улицы' } }
    case 'stones': return { name: 'Мешок булыжников', text: () => [document.createTextNode(`Добавляет в запас ${stonesFor(offer.amount)}. Улицу можно удлинить.`)], about: '', rarity: 'common', rank: 'Простой', figure: () => icon('stone', 'fig'), kind: 'Запас' }
  }
}

/** Коробка с сукном: три фигурки на подставках, под каждой бирка. */
export class Offers {
  readonly el: HTMLElement
  private readonly app: App
  private readonly tray: Tray
  private readonly spots: Spots
  private readonly cards = h('div', { class: 'cards' })
  private readonly tools = h('div', { class: 'box-tools' })
  private readonly say = h('span', { class: 'box-left', role: 'status' })
  /** Пока карта в руке, смотрят на город: надпись висит наверху и не закрывает нижний ряд клеток. */
  readonly call = h('div', { class: 'aim-note', role: 'status' }, 'Выбери место в городе. Правая кнопка вернёт карту.')
  private shown: readonly Offer[] | null = null
  private town = ''

  constructor(app: App, tray: Tray, spots: Spots) {
    this.app = app
    this.tray = tray
    this.spots = spots
    this.el = h('section', { class: 'box', 'aria-label': 'Предложение' }, h('div', { class: 'box-body' }), this.tools, this.cards)
  }

  /** `held`: карты уже ждут, но коробка приедет позже. `refuse`: игрок уже знает, что такое монеты, и может взять их вместо карты. */
  update(run: RunState, held: boolean, refuse: boolean) {
    const offers = held ? null : run.offers
    this.el.classList.toggle('in', !!offers)
    this.el.toggleAttribute('inert', !offers)
    if (!offers) { this.shown = null; return }
    // Карта обещает надстройку, пока такое здание стоит в городе: снос и перестройка меняют её текст.
    const town = run.board.buildings.map((b) => b.def + b.level).join(), fresh = offers !== this.shown
    if (fresh || town !== this.town) {
      this.shown = offers
      this.town = town
      this.cards.classList.toggle('fresh', fresh)
      this.cards.replaceChildren(...offers.map((offer, i) => this.card(offer, i, run)))
    }
    const change = hasFeature(run, 'refreshOffers') ? this.app.price('refreshOffers') : null
    this.tools.replaceChildren(
      this.say,
      ...(change === null ? [] : [h('button', { class: 'patch', type: 'button', disabled: run.coins < change, onclick: () => this.app.send({ type: 'refreshOffers' }) }, `Сменить за ${coinsFor(change)}`)]),
      // Единственную карту первого урока берут, от неё не отказываются. И пока монет на столе нет, их не предлагают.
      offers.length > 1 && refuse && h('button', { class: 'patch', type: 'button', onclick: () => this.app.send({ type: 'skipOffer' }) }, `Отказаться и взять ${coinsFor(RUN.skipCoins)}`) || '')
    this.hand(this.app.hand)
  }

  /** Карта, которую игрок держит, уходит с подставки. */
  hand(hand: Hand) {
    const left = this.app.run?.picksLeft ?? 0, holding = hand.kind === 'offer'
    this.say.textContent = left ? `Впереди ещё ${left} ${plural(left, 'предложение', 'предложения', 'предложений')}` : (this.app.run?.offers?.length ?? 0) > 1 ? 'Возьми одну карту' : 'Возьми карту'
    this.call.classList.toggle('on', holding)
    this.tools.classList.toggle('away', holding)
    ;[...this.cards.children].forEach((el, i) => el.classList.toggle('held', hand.kind === 'offer' && hand.offer === i))
  }

  /** Напомнить о себе: игрок хочет бросить кубики, а карты ещё ждут. */
  nudge() { this.el.classList.remove('nudge'); void this.el.offsetWidth; this.el.classList.add('nudge') }

  /** Взять карту: здание идёт в руку, остальное сразу в запас. */
  async pick(i: number) {
    const run = this.app.run, offer = run?.offers?.[i]
    if (!run || !offer || this.app.busy) return
    if (offer.kind === 'building') { this.app.hold(this.app.hand.kind === 'offer' && this.app.hand.offer === i ? { kind: 'empty' } : { kind: 'offer', offer: i }); return }
    if (offer.kind === 'die' && run.dice.length >= this.app.rules().trayMax) {
      const swap = await this.tray.ask('Лоток полон. Выбери кубик, который заменишь')
      if (swap === null) return
      this.take(i, swap)
    } else this.take(i)
  }

  /** Карту вели мышью: щелчок, который придёт следом, её уже не касается. */
  private dragged = false
  /** Карту можно и потянуть, как в любой карточной игре: она оказывается в руке, а место выбирает отпущенная кнопка. */
  private draggable(el: HTMLElement, i: number) {
    el.addEventListener('pointerdown', (e) => {
      this.dragged = false
      if (e.button !== 0) return
      const stop = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop) }
      const move = (m: PointerEvent) => {
        if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 8) return
        stop()
        this.dragged = true
        if (this.app.hand.kind !== 'offer' || this.app.hand.offer !== i) void this.pick(i)
      }
      addEventListener('pointermove', move); addEventListener('pointerup', stop); addEventListener('pointercancel', stop)
    })
  }

  /** Кубик, деталь и булыжники сразу перелетают туда, где теперь лежат. */
  private take(i: number, swap?: number) {
    const offer = this.app.run!.offers![i]!, art = this.cards.children[i]?.querySelector('.fig') ?? null, from = art?.getBoundingClientRect()
    if (this.app.send({ type: 'take', offer: i, ...(swap === undefined ? {} : { swap }) })) fly(art, from, offer.kind === 'die' ? this.spots.tray() : offer.kind === 'piece' ? this.spots.pieces() : this.spots.stones())
  }

  private card(offer: Offer, i: number, run: RunState) {
    const face = offerFace(offer, run, this.app.rules().trayMax)
    const el = h('button', { class: `card ${face.rarity}`, type: 'button', style: { '--i': i }, onclick: () => { if (this.dragged) this.dragged = false; else void this.pick(i) } },
      h('span', { class: 'card-fig' }, stand(face.rarity), face.figure(), h('span', { class: 'rank' }, face.rank), face.note && h('span', { class: 'note' }, face.note)),
      h('span', { class: 'card-tag sheet' }, h('span', { class: 'card-name' }, face.name), h('span', { class: 'card-text' }, face.text())), h('kbd', null, String(i + 1)))
    if (offer.kind === 'building') this.draggable(el, i)
    tip(el, (): Tip | null => (this.app.hand.kind === 'offer' ? null : { title: face.kind, text: face.tip, about: face.about, foot: offer.kind === 'building' ? 'Щёлкни и выбери место в городе.' : 'Щёлкни, чтобы забрать.' }), 350)
    return el
  }
}
