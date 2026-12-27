import type { App } from '../app/contract.ts'
import type { RunState, ServiceId, ShopItem } from '../core/types.ts'
import { settings } from '../app/settings.ts'
import { SERVICES } from '../content/index.ts'
import { chooseBuilding, chooseDie, chooseEngraving } from './choose.ts'
import { COUNTER, mastersOf } from './desk.ts'
import { dieFigure } from './dieart.ts'
import { h, num } from './dom.ts'
import { fly, type Spots } from './fly.ts'
import { RARITY_HE, amulet, amuletArt, combo, dieKind, icon, master, prop } from './look.ts'
import { sayNo } from './pop.ts'
import type { Screens } from './screens.ts'
import { placeOf } from './offers.ts'
import { coins, coinsFor, describe } from './text.ts'
import { tip } from './tip.ts'

const price = (n: number, coins: number, from = false) => h('b', { class: `price${n > coins ? ' poor' : ''}` }, from && 'от', icon('coin'), String(n))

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
    this.counter.replaceChildren(...COUNTER.map((id) => here.includes(id) ? this.service(id, run, come.indexOf(id)) : this.vacancy(id)))
    // Сколько приносит город прямо сейчас: по этому числу и покупают. В первой лавке обучения его ещё не с чем сравнить.
    const worth = (run.tutorial && run.round === 1) || this.app.rules().hideForecast ? 0 : this.app.worth()
    this.worth.replaceChildren(...(worth ? ['Прошлый бросок сейчас принёс бы ', h('b', null, num(worth))] : []))
    if (come.length) this.app.cue('slide')
    const refresh = this.app.price('refreshShop')
    this.side.replaceChildren(
      h('button', { class: 'patch', type: 'button', disabled: refresh > run.coins, onclick: () => this.app.send({ type: 'refreshShop' }) }, refresh ? `Обновить полку за\u00a0${coinsFor(refresh).replace(' ', '\u00a0')}` : 'Обновить полку бесплатно'),
      h('button', { class: 'plate', type: 'button', onclick: () => this.app.send({ type: 'leaveShop' }) }, 'Дальше', h('kbd', null, 'Пробел')))
  }

  private item(item: ShopItem, i: number, run: RunState) {
    const cost = this.app.price({ item: i }), poor = cost > run.coins
    const face = item.kind === 'amulet' ? { name: amulet(item.def).name, kind: `${RARITY_HE[amulet(item.def).rarity]} амулет`, art: amuletArt(item.def), text: describe(amulet(item.def)), about: amulet(item.def).text }
      : item.kind === 'die' ? { name: dieKind(item.def).name, kind: `${RARITY_HE[dieKind(item.def).rarity]} кубик`, art: dieFigure(item.def), text: describe(dieKind(item.def)), about: dieKind(item.def).text }
        : { name: `Указ: ${combo(item.combo).name}`, kind: 'Указ казны', art: prop('scroll'), text: [document.createTextNode(`Увеличивает множитель этой комбинации на ${combo(item.combo).up} до конца забега.`)], about: '' }
    const el = h('button', { class: `ware${item.sold ? ' sold' : ''}${poor ? ' dear' : ''}`, type: 'button', style: { '--i': i }, disabled: item.sold, onclick: () => { if (poor) { sayNo('Не хватает монет.'); return } const from = face.art.getBoundingClientRect(); if (this.app.send({ type: 'buy', item: i }) && item.kind !== 'die') fly(face.art, from, item.kind === 'amulet' ? this.spots.hooks() : this.spots.board()) } },
      h('span', { class: 'ware-art' }, face.art), h('span', { class: 'sheet ware-tag' }, h('span', { class: 'card-name' }, face.name), h('span', { class: 'card-text' }, face.text), item.sold ? h('b', { class: 'gone' }, 'Продано') : price(cost, run.coins)))
    if (!item.sold) tip(el, () => ({ title: face.kind, about: face.about, text: item.kind === 'die' ? `${placeOf(run, this.app.rules().trayMax)}.` : undefined, foot: poor ? 'Не хватает монет.' : `Щёлкни, чтобы купить за ${coinsFor(cost)}.` }), 500)
    return el
  }

  /** Место мастера, который ещё не пришёл: его тень и чистая доска вместо бирки. */
  private vacancy(id: ServiceId) { return h('div', { class: 'vacancy', 'aria-hidden': 'true' }, master(id), h('span', { class: 'smith-tag plank' })) }

  /** `turn`: каким по счёту мастер выходит из-за прилавка, −1 если он уже стоит. */
  private service(id: ServiceId, run: RunState, turn: number) {
    const def = SERVICES[id], used = run.shop!.servicesUsed.includes(id)
    const costs = id === 'architect' ? run.board.buildings.filter((b) => b.level < 3).map((b) => this.app.price({ service: id, building: b.id })) : [this.app.price({ service: id })]
    const cost = costs.length ? Math.min(...costs) : 0, none = id === 'architect' && !costs.length, full = id === 'joiner' && this.app.rules().trayMax >= 8, poor = cost > run.coins
    const off = used || none || full
    const note = used ? 'Работа сделана' : none ? 'Нечего поднимать' : full ? 'В лотке уже 8 мест' : null
    // Третий уровень дороже второго: без этих слов подорожавший Зодчий кажется случайностью.
    const high = id === 'architect' ? run.board.buildings.find((b) => b.level === 2) : undefined, third = high ? this.app.price({ service: id, building: high.id }) : 0
    const dear = high && h('small', null, `Второй уровень стоит ${coins(third - (def.priceUp ?? 0))}, третий ${third}.`)
    const el = h('button', { class: `smith${off ? ' off' : ''}${poor ? ' dear' : ''}${turn >= 0 ? ' comes' : ''}`, type: 'button', 'data-id': id, style: { '--turn': Math.max(0, turn) }, disabled: off, onclick: () => void this.order(id, cost, poor) },
      master(id), h('span', { class: 'sheet smith-tag' }, h('span', { class: 'card-name' }, def.name), h('span', { class: 'card-text' }, def.text, dear),
        note ? h('b', { class: 'gone' }, note) : id === 'buyer' ? h('b', { class: 'price' }, '+', icon('coin'), String(def.amount ?? 0)) : price(cost, run.coins, new Set(costs).size > 1)))
    return el
  }

  private async order(id: ServiceId, cost: number, poor: boolean) {
    if (poor) { sayNo('Не хватает монет.'); return }
    const run = this.app.run!
    if (id === 'architect') {
      const building = await chooseBuilding(this.app, this.screens, { title: 'Какое здание поднимет Зодчий?', price: (b) => this.app.price({ service: id, building: b.id }), command: (building) => ({ type: 'service', service: id, building }) })
      if (building !== null) this.app.send({ type: 'service', service: id, building })
    } else if (id === 'engraver') {
      const work = await chooseEngraving(this.app, this.screens, cost)
      if (work) this.app.send({ type: 'service', service: id, ...work })
    } else if (id === 'buyer') {
      const die = await chooseDie(run, this.screens, 'Какой кубик отдать Скупщику?', `Кубик исчезнет из лотка, ты получишь ${coinsFor(SERVICES.buyer.amount ?? 0)}.`)
      if (die !== null) this.app.send({ type: 'service', service: id, die })
    } else this.app.send({ type: 'service', service: id })
  }
}

