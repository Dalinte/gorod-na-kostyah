import type { App, Hand } from '../app/contract.ts'
import type { DieKindId, Offer, RunState } from '../core/types.ts'
import { settings } from '../app/settings.ts'
import { canRefreshOffers } from '../core/build.ts'
import { RUN } from '../content/index.ts'
import { peek } from '../scene/peek.ts'
import { cardFig, cardKind, cardTag, cardTip, lessonTip, offerFace } from './card.ts'
import { dieFigure } from './dieart.ts'
import { h, plural } from './dom.ts'
import { fly, type Spots } from './fly.ts'
import { glyph } from './glyph.ts'
import { building } from './look.ts'
import { hideTip, tip, type Tip } from './tip.ts'
import type { Tray } from './tray.ts'

/** Число со знаком и монета: «+1 ◉». */
const pays = (n: number) => h('span', { class: 'pays' }, `${n < 0 ? '−' : '+'}${Math.abs(n)}`, glyph('coin'))

/** Знакомый дом сначала показывает свои числа на поле, и лишь когда мышь задержалась, встаёт подсказка со сценкой: она большая и закрывает клетки. О новом доме игрок ещё ничего не знает, и сценка приходит быстро. */
const LINGER = 850, SOON = 260
/** Щелчок раньше этого начат ещё до карт: столько миллисекунд они его не слушают. */
const HASTE = 400
/** Дома, которые поднимет карта улучшения: на них игрок и смотрит, поэтому большая подсказка отступает от них в сторону. */
const RAISED = '.house-sign[data-up] .house-body'
/** «По одной из трёх»: из скольких карт выбирают. */
const OF = ['', '', 'двух', 'трёх', 'четырёх', 'пяти']

/** Карт стало на одну меньше, а остальные те же: какую взяли. Они остаются на своих местах: рука уже тянется ко второй. -1: карты другие. */
function takenFrom(before: readonly Offer[] | null, now: readonly Offer[]): number {
  const [was, left] = [before ?? [], now].map((list) => list.map((o) => JSON.stringify(o))) as [string[], string[]], gone = was.findIndex((o, i) => o !== left[i])
  return was.length === left.length + 1 && left.every((o, i) => o === was[i < gone ? i : i + 1]) ? gone : -1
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
  readonly call = h('div', { class: 'aim-note', role: 'status' })
  /** С какого числа карт начался этот ход: одну уже взял, и надпись говорит «ещё». */
  private turn = { key: '', cards: 0 }
  private shown: readonly Offer[] | null = null
  /** Когда коробка въехала. Карты ложатся туда, где только что была кнопка «Дальше», и щелчок, начатый до них, предназначен ей. */
  private came = 0
  private town = ''

  constructor(app: App, tray: Tray, spots: Spots) {
    this.app = app
    this.tray = tray
    this.spots = spots
    this.el = h('section', { class: 'box', 'aria-label': 'Карты' }, h('div', { class: 'box-body' }), h('div', { class: 'box-sign' }, 'Карты'), this.tools, this.cards)
    // Город примерил карту ко всем клеткам. Он считает и пока мышь лежит на карте: тогда ответ готов раньше, чем карту взяли.
    app.on('weighed', ({ offer, best, raise }) => { this.vain = !best && !raise ? { run: app.run!, offer } : this.vain?.offer === offer ? null : this.vain; this.hand(app.hand) })
  }

  /** `held`: карты уже ждут, но коробка приедет позже. `refuse`: игрок уже знает, что такое монеты, и может взять их вместо карты. */
  update(run: RunState, held: boolean, refuse: boolean) {
    const offers = held ? null : run.offers
    // Карты сменились под рукой: кубик, который везли, уже не с этой карты.
    if (offers !== this.shown) this.letGo?.()
    this.el.classList.toggle('in', !!offers)
    this.el.toggleAttribute('inert', !offers)
    if (!offers) { this.shown = null; return }
    // Карта обещает надстройку, пока такое здание стоит в городе: снос и перестройка меняют её текст.
    const town = run.board.buildings.map((b) => b.def + b.level).join(), fresh = offers !== this.shown
    if (!this.shown) this.came = performance.now()
    if (fresh || town !== this.town) {
      const taken = run.lesson ? takenFrom(this.shown, offers) : -1
      this.shown = offers
      this.town = town
      this.cards.classList.toggle('fresh', fresh && taken < 0)
      this.cards.replaceChildren(...offers.map((offer, i) => this.card(offer, i, run)))
      if (taken >= 0) [...this.cards.children].forEach((el, i) => (el as HTMLElement).style.setProperty('--shift', String(i < taken ? -0.5 : 0.5)))
    }
    const change = canRefreshOffers(run) ? this.app.price('refreshOffers') : null
    this.tools.replaceChildren(
      this.say,
      ...(change === null ? [] : [h('button', { class: 'patch', type: 'button', disabled: run.coins < change, onclick: () => this.app.send({ type: 'refreshOffers' }) }, glyph('renew'), 'Обновить', pays(-change))]),
      // Единственную карту первого урока берут, от неё не отказываются. И пока монет на столе нет, их не предлагают.
      offers.length > 1 && refuse && h('button', { class: 'patch', type: 'button', onclick: () => this.app.send({ type: 'skipOffer' }) }, 'Пропустить', pays(RUN.skipCoins)) || '')
    this.hand(this.app.hand)
  }

  /** Карта, которая сейчас не прибавит ничего ни на одной клетке. */
  private vain: { run: RunState; offer: number } | null = null
  /** Надпись над полем, пока карта в руке. Прибавки нет нигде: молча это выглядит поломкой, ведь числа на клетках просто не появились. */
  private asks(held: Offer, offer: number, run: RunState): string {
    const back = 'Правая кнопка вернёт карту.'
    // Карта улучшения зовёт к своему зданию, а не на пустую клетку.
    if (offerFace(held, run, this.app.rules().trayMax).better) return `Улучши здание. ${back}`
    // Конюшня даёт клетки, Игорный дом переброс, Меха крепче стекло: очков у них нет, а польза есть.
    const helps = held.kind === 'building' && building(held.def).effects.some((e) => e.on === 'always' && [e.do].flat().some((a) => a.op === 'rule' || a.op === 'tune'))
    return `${this.vain?.run === run && this.vain.offer === offer && !run.lesson && !helps ? 'Сейчас она ничего не прибавит' : 'Выбери клетку'}. ${back}`
  }

  /** Карта, которую игрок держит, уходит с подставки. */
  hand(hand: Hand) {
    const run = this.app.run, held = hand.kind === 'offer' ? run?.offers?.[hand.offer] : undefined
    this.say.replaceChildren(...(run?.offers ? this.howMany(run) : []))
    this.say.classList.toggle('long', this.say.textContent!.length > 24)
    this.say.classList.toggle('two', !!this.say.querySelector('br'))
    if (held && hand.kind === 'offer') this.call.textContent = this.asks(held, hand.offer, run!)
    this.call.classList.toggle('on', !!held)
    this.tools.classList.toggle('away', !!held)
    ;[...this.cards.children].forEach((el, i) => el.classList.toggle('held', hand.kind === 'offer' && hand.offer === i))
  }

  /** Сколько карт можно взять. Раунд собран, а карты всё идут: игрок должен знать, что это плата за сбережённые ходы. После каждой взятой карты остальные две сменятся, поэтому сказано, что из трёх берут одну. */
  private howMany(run: RunState): (Node | string)[] {
    const cards = 1 + run.picksLeft, key = [run.seed, run.round, run.stats.launches, run.launchesLeft].join(), spared = !run.lesson && run.gathered >= run.tribute && run.launchesLeft > 0
    this.turn = { key, cards: key === this.turn.key ? Math.max(cards, this.turn.cards) : cards }
    const many = h('b', null, `${cards} ${plural(cards, 'карту', 'карты', 'карт')}`), each = `по одной из ${OF[run.offers!.length] ?? 'них'}`
    if (run.offers!.length < 2) return ['Возьми карту']
    // В уроке обе карты лежат сразу, и ни одна не уходит: поставить надо каждую.
    if (run.lesson && run.picksLeft) return ['Построй ', h('b', null, 'оба здания')]
    if (cards < this.turn.cards) return ['Можно взять ', h('b', null, `ещё ${cards}`)]
    if (spared) return cards > 1 ? ['За лишние ходы можно взять ', many, ', ', h('br'), each] : ['За лишний ход можно взять ', h('b', null, 'карту')]
    return cards > 1 ? ['Можно взять ', many, `, ${each}`] : ['Выбери ', h('b', null, 'одну карту')]
  }

  /** Напомнить о себе: игрок хочет бросить кубики, а карты ещё ждут. */
  nudge() { this.el.classList.remove('nudge'); void this.el.offsetWidth; this.el.classList.add('nudge') }

  /** Взять карту: здание идёт в руку, остальное сразу в запас. */
  async pick(i: number) {
    const run = this.app.run, offer = run?.offers?.[i]
    if (!run || !offer || this.app.busy) return
    if (offer.kind === 'building') { this.app.hold(this.app.hand.kind === 'offer' && this.app.hand.offer === i ? { kind: 'empty' } : { kind: 'offer', offer: i }); return }
    if (offer.kind === 'die' && run.dice.length >= this.app.rules().trayMax) {
      const swap = await this.tray.ask()
      if (swap === null) return
      this.take(i, swap)
    } else this.take(i)
  }

  /** Карту вели мышью: щелчок, который придёт следом, её уже не касается. */
  private dragged = false
  /** Карту можно и потянуть, как в любой карточной игре: здание оказывается в руке, а место выбирает отпущенная кнопка. Кубик едет под мышью в лоток. */
  private draggable(el: HTMLElement, i: number, offer: Offer) {
    el.addEventListener('pointerdown', (e) => {
      this.dragged = false
      if (e.button !== 0 || offer.kind === 'piece') return
      const stop = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', stop); removeEventListener('pointercancel', stop) }
      const move = (m: PointerEvent) => {
        if (Math.hypot(m.clientX - e.clientX, m.clientY - e.clientY) < 8) return
        stop()
        this.dragged = true
        // Щелчок приходит сразу за отпущенной кнопкой, а может и не прийти: карты уже нет. Следующий щелчок будет настоящим.
        addEventListener('pointerup', () => window.setTimeout(() => { this.dragged = false }), { once: true })
        if (offer.kind === 'die') { this.carry(el, i, offer.def, m); return }
        if (this.app.hand.kind !== 'offer' || this.app.hand.offer !== i) void this.pick(i)
      }
      addEventListener('pointermove', move); addEventListener('pointerup', stop); addEventListener('pointercancel', stop)
    })
  }

  /** Кубик под мышью: отменить, что бы игрок ни делал. */
  private letGo: (() => void) | null = null
  /**
   * Кубик с карты едет под мышью. Лоток раздвигает для него место, а полный лоток краснит того, над кем его держат.
   * Отпустил над лотком: кубик ложится сразу. Полный лоток, но не над кубиком: лоток спросит, кого заменить. Отпустил в стороне: кубик вернулся на карту.
   */
  private carry(card: HTMLElement, i: number, kind: DieKindId, e: PointerEvent) {
    const run = this.app.run
    if (!run || this.app.busy || this.letGo) return
    const full = run.dice.length >= this.app.rules().trayMax, art = dieFigure(kind, 'carried'), at = { x: e.clientX, y: e.clientY }
    hideTip()
    // Пока кубик в руке, мышь принадлежит карте: город под ней не светится и подсказок не открывает.
    card.setPointerCapture(e.pointerId)
    card.classList.add('held'); document.body.append(art)
    const follow = () => { art.style.transform = `translate(${at.x}px, ${at.y}px)`; const berth = this.tray.welcome(at, full); art.classList.toggle('over', typeof berth === 'number'); return berth }
    const move = (m: PointerEvent) => { at.x = m.clientX; at.y = m.clientY; follow() }
    const end = (drop: boolean) => {
      for (const [type, listen] of heard) removeEventListener(type, listen as EventListener, true)
      this.letGo = null
      const berth = drop ? follow() : 'away'
      this.tray.welcome(null)
      card.classList.remove('held')
      const lies = berth !== 'away' && berth !== 'beside' && this.tray.drop(at, () => this.app.send({ type: 'take', offer: i, ...(typeof berth === 'number' ? { swap: berth } : {}) }))
      if (lies) { art.remove(); return }
      this.goBack(art, card)
      if (berth === 'beside') void this.pick(i)
    }
    const cancel = (x: Event) => { x.preventDefault(); x.stopImmediatePropagation(); end(false) }
    const heard: [string, (x: never) => void][] = [
      ['pointermove', move], ['pointerup', () => end(true)], ['pointercancel', () => end(false)], ['contextmenu', cancel], ['keydown', (k: KeyboardEvent) => { if (k.key === 'Escape') cancel(k) }],
    ]
    for (const [type, listen] of heard) addEventListener(type, listen as EventListener, true)
    this.letGo = () => end(false)
    follow()
  }
  /** Кубик вернулся на свою карту. */
  private goBack(art: HTMLElement, card: HTMLElement) {
    const from = art.getBoundingClientRect(), to = card.querySelector('.fig')?.getBoundingClientRect()
    if (!to?.width || settings.calm) { art.remove(); return }
    const dx = to.left + to.width / 2 - from.left - from.width / 2, dy = to.top + to.height / 2 - from.top - from.height / 2
    void art.animate([{ translate: '0 0' }, { translate: `${dx}px ${dy}px`, opacity: 0.6 }], { duration: 190, easing: 'cubic-bezier(.3,.1,.3,1)' }).finished.finally(() => art.remove())
  }

  /** Кубик и деталь сразу перелетают туда, где теперь лежат. */
  private take(i: number, swap?: number) {
    const offer = this.app.run!.offers![i]!, art = this.cards.children[i]?.querySelector('.fig') ?? null, from = art?.getBoundingClientRect()
    if (this.app.send({ type: 'take', offer: i, ...(swap === undefined ? {} : { swap }) })) fly(art, from, offer.kind === 'die' ? this.spots.tray() : this.spots.pieces())
  }

  private card(offer: Offer, i: number, run: RunState) {
    const face = offerFace(offer, run, this.app.rules().trayMax)
    const el = h('button', { class: `card ${face.rarity}${cardKind(face)}`, type: 'button', 'aria-label': face.better ? `Улучшение: ${face.name}` : face.name, style: { '--i': i }, onclick: () => { if (this.dragged) this.dragged = false; else if (performance.now() - this.came > HASTE) void this.pick(i) } },
      cardFig(face), cardTag(face))
    this.draggable(el, i, offer)
    // Навёл на карту кубика: в лотке светится место, куда он ляжет.
    if (offer.kind === 'die') for (const [type, on] of [['pointerenter', true], ['pointerleave', false]] as const) el.addEventListener(type, () => this.tray.expect(on))
    const best = offer.kind === 'building' ? peek(this.app, el, i, !!face.better) : undefined
    tip(el, (): Tip | null => (this.app.hand.kind === 'offer' || this.letGo ? null : run.lesson ? lessonTip(face) : { ...cardTip(face, best?.()), ...(face.better && { avoid: RAISED }) }), offer.kind === 'building' && !offer.fresh ? LINGER : SOON)
    return el
  }
}
