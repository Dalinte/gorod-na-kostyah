import type { App, Scene } from '../app/contract.ts'
import type { Paint } from '../core/types.ts'
import { did, type Account, type Fate, type Owner, type Step } from './account.ts'
import { dieFigure } from './dieart.ts'
import { h, num, plural } from './dom.ts'
import { amuletArt, combo, figure, paintDot, pip, prop } from './look.ts'
import { amount } from './text.ts'
import type { Place } from './tip.ts'

const LOST: Record<Fate, string> = { stalled: 'застрял', broken: 'разбился', left: 'остался у здания', gate: 'не выехал' }

function art(x: { by: Owner; id: string }): HTMLElement {
  switch (x.by) {
    case 'amulet': return amuletArt(x.id, 'fig')
    case 'building': case 'piece': return figure(x.id)
    case 'die': return dieFigure(x.id)
    case 'paint': return h('span', { class: 'fig ledger-dot' }, paintDot(x.id as Paint))
    case 'pips': return h('span', { class: 'fig ledger-pips one' }, pip(6))
    case 'twins': return h('span', { class: 'fig ledger-pips' }, pip(5), pip(5))
    case 'engraved': return h('span', { class: 'fig ledger-cut' }, '+')
    default: return prop('scroll', 'fig')
  }
}
const times = (n: number) => `× ${amount(n)}`
/** «Подкова прибавила +2», «Огарок умножил ×1,5». Чем множитель стал в итоге, написано один раз, последней строкой. */
const change = (s: Step): [string, string] => s.how === 'mul' ? [did(s.name, 'умножил'), `× ${amount(s.amount)}`] : s.amount < 0 ? [did(s.name, 'убавил'), `− ${amount(-s.amount)}`] : [did(s.name, 'прибавил'), `+ ${amount(s.amount)}`]
const line = (pic: Node, text: (Node | string | false)[], value: string, cls = '') => h('li', { class: cls }, pic, h('span', null, text), h('b', null, value))

/** Страница свитка: кубики, множитель, итог, в том же порядке, в каком казна считала. */
function page(a: Account): HTMLElement {
  const share = Math.round((a.total / a.tribute) * 100), first = combo(a.combo.id)
  return h('div', { class: 'ledger-page' },
    h('h2', null, 'Откуда взялись очки'),
    h('section', null,
      h('header', null, h('h3', null, a.direct ? 'Казна собрала' : 'Кубики привезли'), h('b', null, num(a.sum))),
      h('div', { class: 'ledger-dice' },
        a.loads.map((d) => h('span', { class: d.pays === d.points ? 'load' : 'load void' }, pip(d.pips), d.pays !== d.points && h('s', null, num(d.points)), h('b', null, num(d.pays)))),
        a.twins.count > 0 && h('span', { class: 'load wide' }, `${num(a.twins.count)} ${plural(a.twins.count, 'двойник', 'двойника', 'двойников')}`, h('b', null, num(a.twins.points))),
        a.direct !== 0 && h('span', { class: 'load wide' }, 'без кубиков', h('b', null, num(a.direct))),
        a.lost.map((d) => h('span', { class: 'load lost' }, pip(d.pips), LOST[d.fate]))),
      h('ul', { class: 'ledger-help' }, h('li', { class: 'cap' }, 'Из чего они сложились'),
        a.shares.map((x) => line(art(x), [x.name, x.acts > 0 && h('small', null, `${num(x.acts)} ${plural(x.acts, 'раз', 'раза', 'раз')}`)], num(x.amount))),
        a.rest && line(prop('scroll', 'fig'), [`Ещё ${num(a.rest.count)} ${a.rest.houses ? plural(a.rest.count, 'здание', 'здания', 'зданий') : plural(a.rest.count, 'помощник', 'помощника', 'помощников')}`], num(a.rest.amount)))),
    h('section', null,
      h('header', null, h('h3', null, 'Множитель')),
      h('ul', { class: 'ledger-mult' },
        line(h('span', { class: 'fig ledger-pips' }, first.sample.slice(0, 3).map((p) => pip(p))), [first.name], times(a.combo.mult)),
        a.steps.map((s) => { const [what, by] = change(s); return line(art(s), [what], by) }),
        a.steps.length > 0 && h('li', { class: 'whole' }, h('span', null, 'Множитель вышел'), h('b', null, times(a.mult))))),
    h('footer', null, h('p', null, `${num(a.sum)} × ${amount(a.mult)} =`, h('b', null, num(a.total))),
      h('p', { class: 'share' }, share >= 100 ? 'Этот запуск принёс больше всей дани.' : `Это ${share}% дани. ${a.gathered >= a.tribute ? 'Дань собрана.' : `Собрать осталось ${num(a.tribute - a.gathered)}.`}`)),
    !!a.aid?.length && h('section', null, h('header', null, h('h3', null, 'Кто помог больше всех')),
      h('ul', { class: 'ledger-help ledger-aid' }, h('li', { class: 'cap' }, 'На столько меньше принёс бы запуск без них'), a.aid.map((x) => line(art(x), [x.name], num(x.less))))))
}

/** Бирка на казне после запуска. Наведёшь или щёлкнешь, и рядом развернётся свиток казначея с разбором. */
export class Ledger {
  readonly el: HTMLElement
  /** Игрок развернул свиток: обучению больше не надо о нём говорить. */
  onOpen: () => void = () => {}
  private readonly app: App
  private readonly scene: Scene
  private readonly tag: HTMLButtonElement
  private readonly scroll = h('div', { class: 'ledger', role: 'dialog', 'aria-label': 'Откуда взялись очки' })
  private account: Account | null = null
  private open = false
  private plain = false
  /** Свиток открыт щелчком и сам не закроется. */
  private pinned = false
  private timer = 0
  private until = 0
  private mouse = { x: -1, y: -1 }

  constructor(app: App, scene: Scene) {
    this.app = app
    this.scene = scene
    this.tag = h('button', { class: 'tally sheet', type: 'button', 'aria-expanded': 'false', onclick: () => this.click() })
    this.el = h('div', { class: 'ledger-place' }, this.tag, this.scroll)
    // Свиток разворачивает только движение мыши по бирке. Если бирка сама проявилась под неподвижной мышью, игрок о ней не просил.
    this.tag.addEventListener('pointermove', (e) => { if (!this.open && !this.timer && (e.clientX !== this.mouse.x || e.clientY !== this.mouse.y)) this.later(130, () => this.unroll()) })
    for (const el of [this.tag, this.scroll]) {
      el.addEventListener('pointerenter', () => { if (this.open) this.later(0) })
      el.addEventListener('pointerleave', () => { if (this.pinned) return; if (this.open) this.later(220, () => this.roll()); else this.later(0) })
    }
    // Камера чуть ходит за мышью и доезжает уже после неё, бирка держится за казну.
    addEventListener('pointermove', (e) => { this.mouse = { x: e.clientX, y: e.clientY }; this.chase(700) }, { passive: true })
    addEventListener('resize', () => this.chase(300))
    // Щелчок мимо закрывает закреплённый свиток.
    addEventListener('pointerdown', (e) => { if (this.pinned && !this.el.contains(e.target as Node)) this.close() }, true)
  }

  get unrolled() { return this.open }
  /** В руке карта: бирка не закрывает клетки у казны и не ловит щелчок, которым ставят дом. */
  aside(on: boolean) { this.el.classList.toggle('aside', on); if (on) this.close() }

  /**
   * Разбор прошлого запуска. null: кубики снова в лотке, прошлое уже неважно.
   * `plain`: свитка ещё нет, на казне остаётся только счёт. Так идёт первый запуск обучения, где разбирать нечего.
   */
  show(account: Account | null, plain = false) {
    this.account = account
    this.plain = plain
    this.roll()
    this.el.classList.toggle('on', !!account)
    this.el.classList.toggle('plain', plain)
    this.tag.disabled = plain
    if (!account) return
    this.tag.replaceChildren(...(plain ? [] : [prop('scroll')]), h('span', null, `${num(account.sum)} × ${amount(account.mult)} =`), h('b', null, num(account.total)), ...(plain ? [] : [h('kbd', null, 'E')]))
    this.tag.setAttribute('aria-label', plain ? `Запуск принёс ${num(account.total)}` : `Запуск принёс ${num(account.total)}. Откуда взялись очки`)
    this.scroll.replaceChildren(h('i', { class: 'rod' }), h('div', { class: 'ledger-window' }, page(account)), h('i', { class: 'rod low' }))
    // Табличка весов ещё висит над казной и секунды через три уйдёт: бирка проявится на её месте.
    this.chase(4200)
  }

  /** Клавиша: развернуть и свернуть. */
  toggle() { if (this.open) { this.pinned = false; this.roll() } else if (this.account && !this.plain) { this.pinned = true; this.unroll() } }
  /** false: свиток и так свёрнут. */
  close() { if (!this.open) return false; this.pinned = false; this.roll(); return true }

  /** Где стоит табличка казны: сюда показывает подсказка обучения. */
  place(): Place | null {
    if (!this.account || !this.tag.checkVisibility({ visibilityProperty: true })) return null
    const r = (this.board() ?? this.tag).getBoundingClientRect()
    return { x: r.x, y: r.y, w: r.width, h: r.height }
  }

  /** Одно отложенное дело за раз. Без дела отменяет прошлое. */
  private later(ms: number, act?: () => void) {
    clearTimeout(this.timer)
    this.timer = act ? window.setTimeout(() => { this.timer = 0; act() }, ms) : 0
  }
  private click() { this.later(0); if (this.open && this.pinned) { this.pinned = false; this.roll() } else { this.pinned = true; this.unroll() } }
  private board() { return document.querySelector('.scales:not([data-mode=off]) .scales-board') }

  /** Держать бирку на казне столько миллисекунд. */
  private chase(ms: number) {
    if (!this.account) return
    const idle = performance.now() > this.until
    this.until = Math.max(this.until, performance.now() + ms)
    if (idle) this.follow()
  }
  private follow = () => {
    if (!this.account) { this.until = 0; return }
    if (performance.now() < this.until) requestAnimationFrame(this.follow)
    // Пока свиток развёрнут, бирка стоит как стояла: сожмись она под мышью, и свиток захлопнулся бы посреди чтения.
    if (this.open || !this.el.checkVisibility()) return
    const board = this.board(), r = board?.getBoundingClientRect(), home = r ?? this.scene.place('treasury')
    this.tag.classList.toggle('under', !!board)
    if (!home) return
    const w = r ? r.width : this.tag.offsetWidth, y = r ? r.y : home.y - 4
    let x = r ? r.x : home.x + ((home as { w?: number }).w ?? 0) / 2 - w / 2
    // Карточка испытания с длинным правилом достаёт до казны: бирка отступает от неё влево.
    const card = r ? undefined : document.querySelector('.trial:not(.hide):not(.gone) .trial-card:last-child')?.getBoundingClientRect()
    if (card?.width && x + w > card.left - 8 && y < card.bottom + 6) x = card.left - 8 - w
    this.tag.style.width = r ? `${r.width}px` : ''
    this.tag.style.height = r ? `${r.height}px` : ''
    this.tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`
  }

  private unroll() {
    if (this.open || !this.account || this.plain || this.app.busy) return
    this.open = true
    this.app.cue('scroll')
    // Поздний забег: прибавок так много, что свиток выше экрана. Строки становятся теснее, а если и этого мало, свиток уменьшается целиком.
    this.scroll.style.zoom = ''
    this.scroll.classList.remove('tight')
    if (this.scroll.offsetHeight > innerHeight - 20) this.scroll.classList.add('tight')
    const over = this.scroll.offsetHeight / (innerHeight - 20), shrink = Math.min(1, 1 / over)
    if (over > 1) this.scroll.style.zoom = String(shrink)
    const at = this.tag.getBoundingClientRect(), tall = this.scroll.offsetHeight * shrink, w = this.scroll.offsetWidth * shrink
    const x = at.x - w - 18 > 8 ? at.x - w - 18 : at.right + 18, y = Math.max(10, Math.min(innerHeight - tall - 10, at.y + at.height / 2 - tall * 0.42))
    this.scroll.style.left = `${Math.round(x / shrink)}px`
    this.scroll.style.top = `${Math.round(y / shrink)}px`
    this.scroll.style.setProperty('--tall', `${tall / shrink}px`)
    this.scroll.classList.add('open')
    this.tag.setAttribute('aria-expanded', 'true')
    this.onOpen()
  }
  private roll() {
    this.later(0)
    this.open = this.pinned = false
    this.scroll.classList.remove('open')
    this.tag.setAttribute('aria-expanded', 'false')
    this.chase(300)
  }
}
