import type { App, Hand } from '../app/contract.ts'
import { graphOf } from '../core/board.ts'
import type { CityEvent, LaunchEvent, PieceId, RunState } from '../core/types.ts'
import { countTo } from './abacus.ts'
import { h, plural } from './dom.ts'
import { TERMS } from '../content/index.ts'
import { amulet, amuletArt, building, figure, icon, piece } from './look.ts'
import { coinsFor, fill, plain, stonesFor } from './text.ts'
import { tip } from './tip.ts'

/** Запас: монеты, булыжники и ход лежат на столе слева. */
export class Purse {
  readonly el: HTMLElement
  readonly range: HTMLElement
  readonly stones: HTMLElement
  readonly coins: HTMLElement
  private readonly app: App
  private readonly notes = h('div', { class: 'gains', role: 'status' })
  /** Длина улицы в ходах: игрок сравнивает её с запасом хода и не считает клетки пальцем. */
  private readonly way = h('small', { class: 'way' })
  private readonly rows: Record<'coins' | 'stones' | 'range' | 'graves', { row: HTMLElement; n: HTMLElement; word: HTMLElement }>

  constructor(app: App) {
    this.app = app
    const row = (kind: 'coin' | 'stone' | 'boot' | 'grave', title: string, text: string) => {
      const n = h('b'), word = h('span'), el = h('div', { class: `res res-${kind}`, tabindex: '0' }, kind === 'grave' ? amuletArt('skull') : icon(kind), h('div', null, n, word))
      tip(el, () => ({ title, text }))
      return { row: el, n, word }
    }
    this.rows = {
      coins: row('coin', 'Монеты', 'За них торгует лавка. Монеты приносят пройденные раунды, неистраченные запуски и отказ от карт.'),
      stones: row('stone', 'Булыжники', 'Каждая клетка улицы держится на одном. Сними клетку, и булыжник вернётся в запас.'),
      range: row('boot', 'Запас хода', 'Столько клеток проедет каждый кубик. Ниже написано, сколько ходов займёт улица от ворот до казны. Если хода не хватит, кубик застрянет и не принесёт очков.'),
      graves: row('grave', 'Могилы', plain(TERMS.find((t) => t.id === 'grave')?.text ?? '')),
    }
    this.range = this.rows.range.row
    this.range.querySelector('div')!.append(this.way)
    this.stones = this.rows.stones.row
    this.coins = this.rows.coins.row
    this.el = h('section', { class: 'purse', 'aria-label': 'Запас' }, this.rows.coins.row, this.rows.stones.row, this.rows.range.row, this.rows.graves.row, this.notes)
  }

  update(run: RunState) {
    const range = this.app.rules().range
    this.set('coins', run.coins, plural(run.coins, 'монета', 'монеты', 'монет'))
    this.set('stones', run.stones, plural(run.stones, 'булыжник', 'булыжника', 'булыжников'))
    this.set('range', range, plural(range, 'ход', 'хода', 'ходов'))
    // Сколько ходов съест дорога от ворот до казны: горка стоит два, спуск ничего, ухаб дороже. Из двух ворот берём дальние.
    const graph = graphOf(run.land, run.board), way = 1 + Math.max(0, ...graph.gates.map((g) => graph.dist[g]!))
    this.way.textContent = Number.isFinite(way) ? `улица ${way}` : ''
    this.way.classList.toggle('long', way > range)
    // Могилы видны, когда от них есть толк: играют могильщики или есть вещь, которая их считает.
    const graves = run.graves ?? 0, counts = run.guilds.includes('grave') || run.amulets.some((a) => /grave|buried/.test(JSON.stringify(amulet(a.id).effects))) || run.board.buildings.some((b) => /grave|buried/.test(JSON.stringify(building(b.def).effects)))
    this.rows.graves.row.classList.toggle('hide', !counts)
    this.set('graves', graves, plural(graves, 'могила', 'могилы', 'могил'))
  }

  /** Во время запуска монеты и булыжники прибывают сразу, как их заработали. */
  beat(event: LaunchEvent) {
    if (event.e === 'coins') this.set('coins', event.to, plural(event.to, 'монета', 'монеты', 'монет'))
    if (event.e === 'stones') this.set('stones', event.to, plural(event.to, 'булыжник', 'булыжника', 'булыжников'))
  }

  /** Откуда пришли монеты и булыжники: строка всплывает рядом с запасом и гаснет. */
  note(event: Extract<CityEvent, { e: 'money' }>) {
    const why = { round: 'за раунд', spare: 'за неистраченные запуски', road: 'за дорогу', skip: 'вместо карты', amulet: 'от амулета', buy: '' }[event.why]
    const gains = [event.coins > 0 && coinsFor(event.coins), event.stones > 0 && stonesFor(event.stones)].filter(Boolean)
    if (!why || !gains.length) return
    const line = h('p', null, h('b', null, `+ ${gains.join(' и ')}`), ` ${why}`)
    this.notes.append(line)
    window.setTimeout(() => line.remove(), 3600)
  }

  private set(kind: 'coins' | 'stones' | 'range' | 'graves', n: number, word: string) {
    const { row, n: el, word: label } = this.rows[kind], old = el.dataset.n
    label.textContent = word
    countTo(el, n, 420)
    if (old === undefined || Number(old) === n) return
    row.classList.remove('up', 'down'); void row.offsetWidth; row.classList.add(Number(old) < n ? 'up' : 'down')
  }
}

/** Ящик дорожника: детали, которые ждут места на улице. */
export class PieceBox {
  readonly el: HTMLElement
  private readonly app: App
  private readonly cells = h('div', { class: 'cells' })
  private key = ''

  constructor(app: App) { this.app = app; this.el = h('section', { class: 'piecebox', 'aria-label': 'Детали улицы' }, this.cells) }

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
      tip(el, () => ({ title: def.name, text: fill(def), foot: held ? 'Выбери клетку улицы. Правая кнопка вернёт деталь в ящик.' : 'Щёлкни, чтобы взять деталь.' }))
      return el
    }))
  }
}
