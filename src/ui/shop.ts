import './shop.css'
import { mustBuy } from './action.ts'
import type { App } from '../app/contract.ts'
import type { RunState, ServiceId, ShopItem } from '../core/types.ts'
import { settings } from '../app/settings.ts'
import { SERVICES } from '../content/index.ts'
import { amuletFace, cardTag, cardTip, comboFace, dieFace, type Face } from './card.ts'
import { chooseBuilding, chooseDie, chooseEngraving } from './choose.ts'
import { multAt } from './combos.ts'
import { COUNTER, mastersOf } from './desk.ts'
import { h, num } from './dom.ts'
import { fly, type Spots } from './fly.ts'
import { glyph, serviceFormula } from './glyph.ts'
import { master } from './look.ts'
import { sayNo } from './pop.ts'
import type { Screens } from './screens.ts'
import { coinsFor } from './text.ts'
import { tip } from './tip.ts'

const price = (n: number, coins: number, from = false) => h('b', { class: `price${n > coins ? ' poor' : ''}` }, from && 'от', glyph('coin'), String(n))

/** Лавка: товары стоят на полке с бирками, у прилавка ждут мастера. */
export class Shop {
  readonly el: HTMLElement
  private readonly app: App
  private readonly screens: Screens
  private readonly spots: Spots
  private readonly shelf = h('div', { class: 'shelf' })
  private readonly counter = h('div', { class: 'counter' })
  private readonly side = h('div', { class: 'shop-side' })
  private readonly worth = h('p', { class: 'shop-worth' })
  private stock = ''
  /** Кто уже стоит за прилавком в этой лавке. Новенький выходит на глазах. null: лавку показали не с начала, все стоят. */
  private stood: ReadonlySet<ServiceId> | null = null

  constructor(app: App, screens: Screens, spots: Spots) {
    this.app = app
    this.screens = screens
    this.spots = spots
    this.el = h('section', { class: 'shop place-screen', 'aria-label': 'Лавка' }, h('h1', { class: 'shop-title' }, 'Лавка'), this.worth, this.shelf, this.counter, this.side)
  }

  /** Лавка только что открылась: все, о ком игрок уже знает, стоят на местах. */
  open() { const run = this.app.run; if (run) { const { here, fresh } = mastersOf(run, this.app.profile, settings.hints); this.stood = new Set(here.filter((id) => !fresh.includes(id))) } }

  update(run: RunState) {
    const shop = run.shop
    if (!shop) return
    const stock = JSON.stringify(shop.items.map((i) => ({ ...i, sold: 0 }))), fresh = stock !== this.stock
    this.stock = stock
    this.shelf.classList.toggle('fresh', fresh)
    this.shelf.replaceChildren(...shop.items.map((item, i) => this.item(item, i, run)))
    const { here } = mastersOf(run, this.app.profile, settings.hints), come = this.stood ? here.filter((id) => !this.stood!.has(id)) : []
    this.stood = new Set(here)
    this.counter.replaceChildren(...COUNTER.filter((id) => here.includes(id)).map((id) => this.service(id, run, come.indexOf(id))))
    // Сколько приносит город прямо сейчас: по этому числу и покупают. В первой лавке обучения его ещё не с чем сравнить.
    const worth = run.lesson || this.app.rules().hideForecast ? 0 : this.app.worth()
    this.worth.replaceChildren(...(worth ? ['Обычный ход приносит ', h('b', null, num(worth)), glyph('points')] : []))
    if (come.length) this.app.cue('slide')
    const refresh = this.app.price('refreshShop')
    this.side.replaceChildren(
      // Полка урока всегда одна и та же, менять на ней нечего.
      ...(run.lesson ? [] : [h('button', { class: 'patch', type: 'button', disabled: refresh > run.coins, onclick: () => this.app.send({ type: 'refreshShop' }) }, 'Обновить', refresh ? h('span', { class: 'pays' }, `−${refresh}`, glyph('coin')) : ' даром')]),
      ...(mustBuy(run) ? [] : [h('button', { class: 'plate', type: 'button', onclick: () => this.app.send({ type: 'leaveShop' }) }, 'Дальше', h('kbd', null, 'Пробел'))]))
  }

  private face(item: ShopItem, run: RunState): Face {
    if (item.kind === 'amulet') return amuletFace(item.def, !!item.fresh)
    if (item.kind === 'die') return dieFace(item.def, !!item.fresh, !item.sold && run.dice.length >= this.app.rules().trayMax)
    // Проданный свиток показывает то, что купили, а не следующее улучшение.
    const level = (run.comboLevels[item.combo] ?? 0) - Number(item.sold)
    return comboFace(item.combo, multAt(run, item.combo, level), multAt(run, item.combo, level + 1))
  }

  private item(item: ShopItem, i: number, run: RunState) {
    const cost = this.app.price({ item: i }), poor = cost > run.coins, face = this.face(item, run), art = face.figure()
    const el = h('button', { class: `ware${item.sold ? ' sold' : ''}${poor ? ' dear' : ''}`, type: 'button', 'aria-label': face.name, style: { '--i': i }, disabled: item.sold, onclick: () => { if (poor) { sayNo('Не хватает монет.'); return } const from = art.getBoundingClientRect(); if (this.app.send({ type: 'buy', item: i }) && item.kind !== 'die') fly(art, from, item.kind === 'amulet' ? this.spots.hooks() : this.spots.board()) } },
      h('span', { class: 'ware-art' }, art), cardTag(face, 'ware-tag', item.sold ? h('b', { class: 'over' }, 'Продано') : price(cost, run.coins)))
    if (!item.sold && item.kind !== 'decree') tip(el, () => cardTip(face), 300)
    return el
  }

  /** `turn`: каким по счёту мастер выходит из-за прилавка, −1 если он уже стоит. */
  private service(id: ServiceId, run: RunState, turn: number) {
    const def = SERVICES[id], used = run.shop!.servicesUsed.includes(id)
    const costs = id === 'architect' ? run.board.buildings.filter((b) => b.level < 3).map((b) => this.app.price({ service: id, building: b.id })) : [this.app.price({ service: id })]
    const cost = costs.length ? Math.min(...costs) : 0, none = id === 'architect' && !costs.length, full = id === 'joiner' && this.app.rules().trayMax >= 8, poor = cost > run.coins
    const off = used || none || full
    const note = used ? 'Готово' : none ? 'Дома уже выросли' : full ? 'Лоток уже полон мест' : null
    return h('button', { class: `smith${off ? ' off' : ''}${poor ? ' dear' : ''}${turn >= 0 ? ' comes' : ''}`, type: 'button', 'data-id': id, style: { '--turn': Math.max(0, turn) }, disabled: off, onclick: () => void this.order(id, cost, poor) },
      master(id), h('span', { class: 'sheet smith-tag' }, h('span', { class: 'card-name' }, def.name), h('span', { class: 'card-row' }, serviceFormula(id, def.amount)), h('span', { class: 'card-text' }, def.text),
        note ? h('b', { class: 'over' }, note) : id === 'buyer' ? null : price(cost, run.coins, new Set(costs).size > 1)))
  }

  private async order(id: ServiceId, cost: number, poor: boolean) {
    if (poor) { sayNo('Не хватает монет.'); return }
    const run = this.app.run!
    if (id === 'architect') {
      const building = await chooseBuilding(this.app, this.screens, { title: 'Какой дом поднять?', price: (b) => this.app.price({ service: id, building: b.id }), command: (building) => ({ type: 'service', service: id, building }) })
      if (building !== null) this.app.send({ type: 'service', service: id, building })
    } else if (id === 'engraver') {
      const work = await chooseEngraving(this.app, this.screens, cost)
      if (work) this.app.send({ type: 'service', service: id, ...work })
    } else if (id === 'buyer') {
      const die = await chooseDie(run, this.screens, 'Какой кубик продать?', `Кубик уйдёт насовсем. Ты получишь ${coinsFor(SERVICES.buyer.amount ?? 0)}.`)
      if (die !== null) this.app.send({ type: 'service', service: id, die })
    } else this.app.send({ type: 'service', service: id })
  }
}

