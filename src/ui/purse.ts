import './purse.css'
import type { App, Hand } from '../app/contract.ts'
import { settings } from '../app/settings.ts'
import type { GameEvent, LaunchEvent, PieceId, RunState } from '../core/types.ts'
import { TERMS } from '../content/index.ts'
import { faceTip, pieceFace } from './card.ts'
import { lackOf, reachOf } from '../scene/reach.ts'
import { cellsOf, roadCells } from './cells.ts'
import { countTo } from './count.ts'
import { h, num, plural } from './dom.ts'
import { Income } from './income.ts'
import { amulet, amuletArt, building, figure, icon, piece, token } from './look.ts'
import { plain } from './text.ts'
import { tip } from './tip.ts'

type Kind = 'coins' | 'range' | 'graves'
/** Вещь, которая считает могилы или кубики из них. Гравировка пишется похоже, поэтому слово берём целиком. */
const mourns = (def: { effects: unknown }) => /"(graves?|buried)"/.test(JSON.stringify(def.effects))
/** Где игрок щёлкнул последний раз: оттуда и летит то, что он за это получил. */
const clicked = { x: 0, y: 0 }
addEventListener('pointerdown', (e) => { clicked.x = e.clientX; clicked.y = e.clientY }, { passive: true, capture: true })
/** Одна награда раунда: сколько, куда и откуда вылетает. Место спрашиваем в миг вылета: полосу пути к этому времени рисуют заново. */
interface Prize { kind: 'coins' | 'range'; add: number; from: () => Element | undefined }
type From = Element | { x: number; y: number }
/** Откуда вылетают награды: флаг цели, место лишнего хода по номеру, амулеты. */
export interface Sources { prize: () => Element; spare: (i: number) => Element | undefined; amulets: Element }

/** Запас слева сверху: монеты и дорога «9 / 14 клеток». */
export class Purse {
  readonly el: HTMLElement
  readonly range: HTMLElement
  readonly coins: HTMLElement
  /** Откуда взялись монеты раунда: видно, пока открыта лавка. */
  readonly income: Income
  private readonly app: App
  /** Длина дороги: игрок сравнивает её с тем, сколько проедет кубик, и не считает клетки пальцем. */
  private readonly way = h('b', { class: 'way' })
  private readonly rows: Record<Kind, { row: HTMLElement; n: HTMLElement }>
  /** Награды ещё летят: числа растут по одной, а не прыгают сразу к итогу. */
  private flying = false
  /** Забег, чьи числа сейчас показаны. */
  private seed = ''
  private readonly grew = h('div', { class: 'income', 'aria-label': 'Клетки за раунд' })

  constructor(app: App) {
    this.app = app
    this.income = new Income(app)
    const row = (kind: 'coin' | 'boot' | 'grave', pic: HTMLElement, ...kids: Node[]) => h('div', { class: `res res-${kind}`, tabindex: '0' }, pic, h('div', { class: 'res-n' }, kids))
    const coins = h('b'), range = h('b'), graves = h('b'), word = h('small', null, 'клеток')
    this.rows = {
      coins: { row: row('coin', icon('coin'), coins), n: coins },
      range: { row: row('boot', icon('boot'), this.way, h('i', null, '/'), range, word), n: range },
      graves: { row: row('grave', amuletArt('skull'), graves), n: graves },
    }
    this.range = this.rows.range.row
    this.coins = this.rows.coins.row
    tip(this.coins, () => ({ title: 'Монеты', text: 'На них покупают в лавке.' }))
    tip(this.range, () => this.app.run && { title: 'Дорога', body: () => this.about(this.app.run!) })
    tip(this.rows.graves.row, () => ({ title: 'Могилы', text: plain(TERMS.find((t) => t.id === 'grave')?.text ?? '') }))
    this.el = h('section', { class: 'purse', 'aria-label': 'Запас' }, h('div', { class: 'purse-coins' }, this.coins, this.income.el), h('div', { class: 'purse-coins' }, this.range, this.grew), this.rows.graves.row)
  }

  /** `won`: игрок только что что-то получил, а не вернул шаг назад: прибавка прилетит на глазах. */
  update(run: RunState, won = false) {
    const range = this.app.rules().range, way = roadCells(run), long = reachOf(run).beyond.size > 0, own = won && this.seed === run.seed
    this.seed = run.seed
    // Метка `held`: идёт праздник Джекпота, монеты приза прилетают на нём, и число ведёт он.
    if (!this.flying && !this.coins.classList.contains('held')) { this.gain('coins', run.coins, own); this.gain('range', range, own) }
    this.way.textContent = Number.isFinite(way) ? String(way) : '?'
    this.range.classList.toggle('long', long)
    this.range.setAttribute('aria-label', `Дорога ${way} из ${range} клеток`)
    // Могилы видны, когда они есть и от них есть толк: играют могильщики или есть вещь, которая их считает.
    const graves = run.graves ?? 0, counts = run.guilds.includes('grave') || run.amulets.some((a) => mourns(amulet(a.id))) || run.board.buildings.some((b) => mourns(building(b.def)))
    this.rows.graves.row.classList.toggle('hide', !graves || !counts)
    this.set('graves', graves)
    this.income.update(run)
    this.grow(run)
  }

  /** За пройденный раунд кубики едут дальше. Бирка стоит в лавке рядом с сапогом, как у монет: без неё предел растёт сам собой, и непонятно почему. */
  private grow(run: RunState) {
    const more = run.phase === 'shop' ? this.app.rules().roundRange : 0
    if (more === Number(this.grew.dataset.n ?? 0)) return
    this.grew.dataset.n = String(more)
    const chip = h('span', { class: 'income-chip', style: { '--i': 1 } }, h('b', null, `+${more}`), token('flagWon'))
    tip(chip, () => ({ title: 'За раунд', text: `Кубики проедут на ${more} ${plural(more, 'клетку', 'клетки', 'клеток')} дальше.` }))
    this.grew.replaceChildren(...(more ? [chip] : []))
  }

  /** Во время хода монеты прибывают сразу, как их заработали. */
  beat(event: LaunchEvent) { if (event.e === 'coins') this.set('coins', event.to) }

  /** Прибавка между раундами прилетает на глазах: купил у Каменотёса клетки, продал амулет, отказался от карт. */
  private gain(kind: 'coins' | 'range', to: number, own: boolean) {
    const add = to - Number(this.rows[kind].n.dataset.n ?? to)
    if (!own || add <= 0 || settings.calm || this.app.busy || !this.rows[kind].row.checkVisibility()) { this.set(kind, to); return }
    void this.throw(kind, add, clicked).landed.then(() => { if (!this.flying && this.app.run) this.set(kind, kind === 'coins' ? this.app.run.coins : this.app.rules().range) })
  }

  /**
   * Награды раунда летят в запас по одной, весь полёт короче полутора секунд. `wait`: сколько миллисекунд до первой.
   * Возвращает `skip`, который доводит числа до конца сразу.
   */
  cash(events: readonly GameEvent[], from: Sources, wait = 0): { done: Promise<void>; skip: () => void } | null {
    const prizes = this.prizes(events, from)
    if (!prizes.length || settings.calm) return null
    this.flying = true
    const step = Math.min(270, 960 / prizes.length), timers: number[] = [], copies = new Set<HTMLElement>()
    let finish = () => {}
    const done = new Promise<void>((ok) => { finish = () => { finish = () => {}; for (const t of timers) clearTimeout(t); for (const c of copies) c.remove(); this.flying = false; if (this.app.run) this.update(this.app.run); ok() } })
    prizes.forEach((p, i) => timers.push(window.setTimeout(() => {
      const copy = this.throw(p.kind, p.add, p.from() ?? this.el, 400)
      copies.add(copy.el)
      void copy.landed.then(() => { copies.delete(copy.el); if (this.flying) this.set(p.kind, Number(this.rows[p.kind].n.dataset.n ?? 0) + p.add); if (i === prizes.length - 1) timers.push(window.setTimeout(() => finish(), 120)) })
    }, wait + i * step)))
    return { done, skip: () => finish() }
  }

  /** Что раунд дал в запас, по одной награде: за сам раунд, за каждый лишний ход, за путь, от амулетов, клетки. */
  private prizes(events: readonly GameEvent[], from: Sources): Prize[] {
    const spares = this.app.run?.launchesLeft ?? 0
    let range = Number(this.rows.range.n.dataset.n ?? 0)
    return events.flatMap((e): Prize[] => {
      if (e.e === 'ruleGained' && e.rule === 'range') { const add = e.to - range; range = e.to; return add ? [{ kind: 'range', add, from: from.prize }] : [] }
      if (e.e !== 'money' || e.coins <= 0 || e.why === 'skip') return []
      if (e.why === 'spare' && spares) return Array.from({ length: spares }, (_, i): Prize => ({ kind: 'coins', add: e.coins / spares, from: () => from.spare(i) }))
      return [{ kind: 'coins', add: e.coins, from: e.why === 'amulet' ? () => from.amulets : from.prize }]
    })
  }

  /** Прибавка «+2» прилетает к своему числу. */
  throw(kind: 'coins' | 'range', add: number, from: From, ms = 520): { el: HTMLElement; landed: Promise<void> } {
    const a = from instanceof Element ? from.getBoundingClientRect() : { left: from.x, top: from.y, width: 0, height: 0 }, b = this.rows[kind].row.getBoundingClientRect()
    const el = h('div', { class: `loot loot-${kind}` }, h('b', null, `${add < 0 ? '−' : '+'}${num(Math.abs(add))}`), kind === 'coins' ? icon('coin') : icon('boot'))
    document.body.append(el)
    const x = a.left + a.width / 2, y = a.top + a.height / 2, dx = b.left + b.width * 0.42 - x, dy = b.top + b.height / 2 - y
    Object.assign(el.style, { left: `${x}px`, top: `${y}px` })
    const move = el.animate([
      { transform: 'translate(-50%,-50%) scale(.3)', opacity: 0 }, { transform: 'translate(-50%,-50%) scale(1.15)', opacity: 1, offset: 0.22 },
      { transform: `translate(calc(-50% + ${dx * 0.5}px), calc(-50% + ${dy * 0.5 - 34}px)) scale(1.05)`, opacity: 1, offset: 0.62 }, { transform: `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px)) scale(.8)`, opacity: 0.9 },
    ], { duration: ms, easing: 'cubic-bezier(.4,0,.5,1)' })
    return { el, landed: move.finished.then(() => {}, () => {}).finally(() => el.remove()) }
  }

  /** Из чего сложились клетки. */
  private about(run: RunState) {
    const list = cellsOf(this.app), way = roadCells(run), range = this.app.rules().range, lack = lackOf(run)
    return h('div', { class: 'cells-from' },
      way > range && h('p', { class: 'bad' }, h('b', null, `Дорога длиннее на ${way - range} ${plural(way - range, 'клетку', 'клетки', 'клеток')}.`)), lack > 0 && h('p', { class: 'bad' }, h('b', null, `На круг не хватает ${lack} ${plural(lack, 'клетки', 'клеток', 'клеток')}.`)), h('p', null, `Кубик проедет ${range} ${plural(range, 'клетку', 'клетки', 'клеток')}.`),
      list.length > 1 && h('ul', null, list.map((x, i) => h('li', null, x.art(), h('span', null, x.name), h('b', { class: x.add < 0 ? 'bad' : '' }, i ? `${x.add < 0 ? '−' : '+'}${Math.abs(x.add)}` : String(x.add))))))
  }

  private set(kind: Kind, n: number) {
    const { row, n: el } = this.rows[kind], old = el.dataset.n
    countTo(el, n, 420)
    if (old === undefined || Number(old) === n) return
    row.classList.remove('up', 'down'); void row.offsetWidth; row.classList.add(Number(old) < n ? 'up' : 'down')
  }
}

/** Ящик дорожника: детали, которые ждут места на дороге. */
export class PieceBox {
  readonly el: HTMLElement
  private readonly app: App
  private readonly cells = h('div', { class: 'cells' })
  private key = ''

  constructor(app: App) { this.app = app; this.el = h('section', { class: 'piecebox', 'aria-label': 'Детали дороги' }, this.cells) }

  update(run: RunState, hand: Hand) {
    const key = JSON.stringify([run.pieceBox, run.phase, this.app.busy, hand.kind === 'piece' && hand.piece])
    if (key === this.key) return
    this.key = key
    const counts = new Map<PieceId, number>()
    for (const id of run.pieceBox) counts.set(id, (counts.get(id) ?? 0) + 1)
    const usable = run.phase === 'build' && !this.app.busy
    this.el.classList.toggle('empty', counts.size === 0)
    this.el.classList.toggle('shut', !usable)
    this.cells.replaceChildren(...[...counts].map(([id, count]) => {
      const def = piece(id), held = hand.kind === 'piece' && hand.piece === id
      const el = h('button', { class: `piece${held ? ' held' : ''}`, type: 'button', 'aria-label': def.name, disabled: !usable, onclick: () => this.app.hold(held ? { kind: 'empty' } : { kind: 'piece', piece: id }) },
        figure(id), count > 1 && h('b', null, String(count)))
      tip(el, () => faceTip(pieceFace(id), { foot: held ? 'Выбери клетку дороги.' : undefined }))
      return el
    }))
  }
}
