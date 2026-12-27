import type { App, Hand } from '../app/contract.ts'
import type { Offer, RunState } from '../core/types.ts'
import { RUN } from '../content/index.ts'
import { peek } from '../scene/peek.ts'
import { cardFig, cardKind, cardTag, cardTip, offerFace } from './card.ts'
import { h, plural } from './dom.ts'
import { fly, type Spots } from './fly.ts'
import { glyph } from './glyph.ts'
import { hasFeature } from './look.ts'
import { tip, type Tip } from './tip.ts'
import type { Tray } from './tray.ts'

/** Число со знаком и монета: «+1 ◉». */
const pays = (n: number) => h('span', { class: 'pays' }, `${n < 0 ? '−' : '+'}${Math.abs(n)}`, glyph('coin'))

/** Знакомый дом сначала показывает свои числа на поле, и лишь когда мышь задержалась, встаёт подсказка со сценкой: она большая и закрывает клетки. О новом доме игрок ещё ничего не знает, и сценка приходит быстро. */
const LINGER = 850, SOON = 260
/** Дома, которые поднимет карта улучшения: на них игрок и смотрит, поэтому большая подсказка отступает от них в сторону. */
const RAISED = '.house-sign[data-up] .house-body'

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
  readonly call = h('div', { class: 'aim-note', role: 'status' })
  /** С какого числа карт начался этот ход: одну уже взял, и надпись говорит «ещё». */
  private turn = { key: '', cards: 0 }
  private shown: readonly Offer[] | null = null
  private town = ''

  constructor(app: App, tray: Tray, spots: Spots) {
    this.app = app
    this.tray = tray
    this.spots = spots
    this.el = h('section', { class: 'box', 'aria-label': 'Карты' }, h('div', { class: 'box-body' }), h('div', { class: 'box-sign' }, 'Карты'), this.tools, this.cards)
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
      ...(change === null ? [] : [h('button', { class: 'patch', type: 'button', disabled: run.coins < change, onclick: () => this.app.send({ type: 'refreshOffers' }) }, 'Сменить', pays(-change))]),
      // Единственную карту первого урока берут, от неё не отказываются. И пока монет на столе нет, их не предлагают.
      offers.length > 1 && refuse && h('button', { class: 'patch', type: 'button', onclick: () => this.app.send({ type: 'skipOffer' }) }, 'Пропустить', pays(RUN.skipCoins)) || '')
    this.hand(this.app.hand)
  }

  /** Карта, которую игрок держит, уходит с подставки. */
  hand(hand: Hand) {
    const run = this.app.run, held = hand.kind === 'offer' ? run?.offers?.[hand.offer] : undefined
    this.say.replaceChildren(...(run?.offers ? this.howMany(run) : []))
    this.say.classList.toggle('long', this.say.textContent!.length > 24)
    // Карта улучшения зовёт к своему зданию, а не на пустую клетку.
    if (held) this.call.textContent = `${offerFace(held, run, this.app.rules().trayMax).better ? 'Улучши здание' : 'Выбери клетку'}. Правая кнопка вернёт карту.`
    this.call.classList.toggle('on', !!held)
    this.tools.classList.toggle('away', !!held)
    ;[...this.cards.children].forEach((el, i) => el.classList.toggle('held', hand.kind === 'offer' && hand.offer === i))
  }

  /** Сколько карт можно взять. Раунд собран, а карты всё идут: игрок должен знать, что это плата за сбережённые ходы. */
  private howMany(run: RunState): (Node | string)[] {
    const cards = 1 + run.picksLeft, key = [run.seed, run.round, run.stats.launches, run.launchesLeft].join(), spared = !run.lesson && run.gathered >= run.tribute && run.launchesLeft > 0
    this.turn = { key, cards: key === this.turn.key ? Math.max(cards, this.turn.cards) : cards }
    const many = h('b', null, `${cards} ${plural(cards, 'карту', 'карты', 'карт')}`)
    if (run.offers!.length < 2) return ['Возьми карту']
    if (cards < this.turn.cards) return ['Можно взять ', h('b', null, `ещё ${cards}`)]
    if (spared) return cards > 1 ? ['За лишние ходы можно взять ', many] : ['За лишний ход можно взять ', h('b', null, 'карту')]
    return cards > 1 ? ['Можно взять ', many] : ['Выбери ', h('b', null, 'одну карту')]
  }

  /** Напомнить о себе: игрок хочет бросить кубики, а карты ещё ждут. */
  nudge() { this.el.classList.remove('nudge'); void this.el.offsetWidth; this.el.classList.add('nudge') }

  /** Взять карту: здание идёт в руку, остальное сразу в запас. */
  async pick(i: number) {
    const run = this.app.run, offer = run?.offers?.[i]
    if (!run || !offer || this.app.busy) return
    if (offer.kind === 'building') { this.app.hold(this.app.hand.kind === 'offer' && this.app.hand.offer === i ? { kind: 'empty' } : { kind: 'offer', offer: i }); return }
    if (offer.kind === 'die' && run.dice.length >= this.app.rules().trayMax) {
      const swap = await this.tray.ask('Лоток полон. Какой кубик заменить?')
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

  /** Кубик и деталь сразу перелетают туда, где теперь лежат. */
  private take(i: number, swap?: number) {
    const offer = this.app.run!.offers![i]!, art = this.cards.children[i]?.querySelector('.fig') ?? null, from = art?.getBoundingClientRect()
    if (this.app.send({ type: 'take', offer: i, ...(swap === undefined ? {} : { swap }) })) fly(art, from, offer.kind === 'die' ? this.spots.tray() : this.spots.pieces())
  }

  private card(offer: Offer, i: number, run: RunState) {
    const face = offerFace(offer, run, this.app.rules().trayMax)
    const el = h('button', { class: `card ${face.rarity}${cardKind(face)}`, type: 'button', 'aria-label': face.better ? `Улучшение: ${face.name}` : face.name, style: { '--i': i }, onclick: () => { if (this.dragged) this.dragged = false; else void this.pick(i) } },
      cardFig(face), cardTag(face))
    if (offer.kind === 'building') this.draggable(el, i)
    const best = offer.kind === 'building' ? peek(this.app, el, i, !!face.better) : undefined
    tip(el, (): Tip | null => (this.app.hand.kind === 'offer' ? null : { ...cardTip(face, best?.()), ...(face.better && { avoid: RAISED }) }), offer.kind === 'building' && !offer.fresh ? LINGER : SOON)
    return el
  }
}
