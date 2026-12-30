import './ledger.css'
import type { App } from '../app/contract.ts'
import type { ComboId } from '../core/types.ts'
import { did, type Account, type Fate, type Step } from './account.ts'
import { h, num, plural } from './dom.ts'
import { glyph } from './glyph.ts'
import { combo, pip, prop } from './look.ts'
import { portrait } from './portrait.ts'
import { amount } from './text.ts'

const LOST: Record<Fate, string> = { stalled: 'не доехал', broken: 'разбился', left: 'остался у здания', gate: 'не выехал' }

const times = (n: number) => `× ${amount(n)}`
/** «Подкова прибавила +2», «Огарок умножил ×1,5». Чем множитель стал в итоге, написано один раз, последней строкой. */
const change = (s: Step): [string, string] => s.how === 'mul' ? [did(s.name, 'умножил'), `× ${amount(s.amount)}`] : s.amount < 0 ? [did(s.name, 'убавил'), `− ${amount(-s.amount)}`] : [did(s.name, 'прибавил'), `+ ${amount(s.amount)}`]
/** Грани комбинации вместо рисунка: одинаковые или ряд. */
const faces = (id: ComboId) => h('span', { class: 'fig ledger-pips' }, id === 'scatter' ? glyph('mult') : combo(id).sample.slice(0, 3).map((p) => pip(p)))
/** Чем умножила казна. В Столице казны две: каждая своей строкой, и под ними то, что вышло вместе. */
function counted({ id, mult, pair }: Account['combo']): HTMLElement[] {
  if (!pair) return [line(faces(id), [combo(id).name], times(mult))]
  const own = (which: ComboId, whose: string, n: number) => line(faces(which), [combo(which).name, h('small', null, whose)], times(n))
  return [own(pair.small, 'малая казна', pair.mult), ...(pair.other > 1 ? [own(id, 'большая казна', pair.other), line(glyph('mult'), ['Перемножились'], times(mult))] : [])]
}
const line = (pic: Node, text: (Node | string | false)[], value: string, cls = '') => h('li', { class: cls }, pic, h('span', null, text), h('b', null, value))

/** Страница свитка: кубики, множитель, итог, в том же порядке, в каком казна считала. */
function page(a: Account, turn: number): HTMLElement {
  return h('div', { class: 'ledger-page' },
    h('header', { class: 'ledger-top' }, h('h2', null, `Ход ${turn}`), h('p', null, h('b', null, num(a.sum)), glyph('points'), h('i', null, `× ${amount(a.mult)} =`), h('b', { class: 'whole' }, num(a.total)))),
    h('section', null,
      h('div', { class: 'ledger-dice' },
        a.loads.map((d) => h('span', { class: d.pays === d.points ? 'load' : 'load void' }, pip(d.pips), d.pays !== d.points && h('s', null, num(d.points)), h('b', null, num(d.pays)))),
        a.twins.count > 0 && h('span', { class: 'load' }, glyph('copy'), a.twins.count > 1 && h('small', null, `${num(a.twins.count)}`), h('b', null, num(a.twins.points))),
        a.lost.map((d) => h('span', { class: 'load lost' }, pip(d.pips), LOST[d.fate]))),
      h('ul', null,
        a.shares.map((x) => line(portrait(x), [x.name, x.acts > 0 && h('small', null, `${num(x.acts)} ${plural(x.acts, 'раз', 'раза', 'раз')}`)], num(x.amount))),
        a.rest && line(prop('scroll', 'fig'), [`Ещё ${num(a.rest.count)} ${a.rest.houses ? plural(a.rest.count, 'здание', 'здания', 'зданий') : plural(a.rest.count, 'помощник', 'помощника', 'помощников')}`], num(a.rest.amount)))),
    h('section', null, h('h3', null, 'Множитель'),
      h('ul', { class: 'ledger-mult' },
        counted(a.combo),
        a.steps.map((s) => { const [what, by] = change(s); return line(portrait(s), [what], by) }),
        a.steps.length > 0 && h('li', { class: 'whole' }, h('span', null, 'Вышло'), h('b', null, times(a.mult))))),
    !!a.aid?.length && h('section', null, h('h3', null, 'Кто помог больше всех'),
      h('ul', { class: 'ledger-aid' }, a.aid.slice(0, 3).map((x) => line(portrait(x), [x.name], `+ ${num(x.gain)}`)))))
}

/** Свиток казначея: висит на пластине сыгранного хода. Наведёшь или щёлкнешь, и он развернётся вниз. */
export class Ledger {
  readonly el = h('div', { class: 'ledger', role: 'dialog', 'aria-label': 'Откуда взялись очки' })
  private readonly app: App
  /** Пластины на полосе пути, у которых есть разбор. */
  private hooks: { el: HTMLElement; account: Account; turn: number }[] = []
  private from: HTMLElement | null = null
  /** Свиток открыт щелчком и сам не закроется. */
  private pinned = false
  private timer = 0

  constructor(app: App) {
    this.app = app
    this.el.addEventListener('pointerenter', () => this.later(0))
    this.el.addEventListener('pointerleave', () => { if (!this.pinned) this.later(220, () => this.roll()) })
    // Щелчок мимо закрывает закреплённый свиток.
    addEventListener('pointerdown', (e) => { const at = e.target as Node; if (this.pinned && !this.el.contains(at) && !this.from?.contains(at)) this.close() }, true)
  }

  get unrolled() { return this.from !== null }

  /** Полосу рисуют заново: прошлые пластины забываются. */
  clear() { this.hooks = []; this.close() }
  /** Повесить разбор на пластину хода. */
  hang(el: HTMLElement, account: Account, turn: number) {
    this.hooks.push({ el, account, turn })
    el.addEventListener('pointerenter', () => { if (this.from === el) this.later(0); else this.later(this.from ? 60 : 130, () => { this.pinned = false; this.unroll(el) }) })
    el.addEventListener('pointerleave', () => { if (!this.pinned) this.later(this.from ? 320 : 0, () => this.roll()) })
    el.addEventListener('focus', () => { if (el.matches(':focus-visible')) this.later(0, () => this.unroll(el)) })
    el.addEventListener('blur', () => { if (!this.pinned) this.later(0, () => this.roll()) })
    el.addEventListener('click', () => { this.later(0); if (this.from === el && this.pinned) this.close(); else { this.unroll(el); this.pinned = true } })
  }

  /** Клавиша: развернуть разбор последнего хода и свернуть. */
  toggle() {
    if (this.from) { this.close(); return }
    const last = this.hooks.at(-1)
    if (last) { this.unroll(last.el); this.pinned = true }
  }
  /** false: свиток и так свёрнут. */
  close() { if (!this.from) return false; this.roll(); return true }

  /** Одно отложенное дело за раз. Без дела отменяет прошлое. */
  private later(ms: number, act?: () => void) {
    clearTimeout(this.timer)
    this.timer = act ? window.setTimeout(act, ms) : 0
  }

  private unroll(el: HTMLElement) {
    const own = this.hooks.find((x) => x.el === el)
    if (!own || this.from === el || this.app.busy) return
    this.from?.setAttribute('aria-expanded', 'false')
    this.from = el
    el.setAttribute('aria-expanded', 'true')
    this.app.cue('scroll')
    this.el.replaceChildren(h('i', { class: 'rod' }), h('div', { class: 'ledger-window' }, page(own.account, own.turn)), h('i', { class: 'rod low' }))
    // Поздний забег: прибавок так много, что свиток выше экрана. Строки становятся теснее, а если и этого мало, свиток уменьшается целиком.
    this.el.classList.remove('open', 'tight')
    this.el.style.zoom = ''
    const at = el.getBoundingClientRect(), top = (el.closest('.path') ?? el).getBoundingClientRect().bottom - 4, room = innerHeight - top - 10
    if (this.el.offsetHeight > room) this.el.classList.add('tight')
    const shrink = Math.min(1, room / this.el.offsetHeight)
    if (shrink < 1) this.el.style.zoom = String(shrink)
    const w = this.el.offsetWidth * shrink, x = Math.max(10, Math.min(innerWidth - w - 10, at.x + at.width / 2 - w / 2))
    this.el.style.left = `${Math.round(x / shrink)}px`
    this.el.style.top = `${Math.round(top / shrink)}px`
    this.el.style.setProperty('--tall', `${this.el.offsetHeight}px`)
    void this.el.offsetWidth
    this.el.classList.add('open')
  }
  private roll() {
    this.later(0)
    this.from?.setAttribute('aria-expanded', 'false')
    this.from = null
    this.pinned = false
    this.el.classList.remove('open')
  }
}
