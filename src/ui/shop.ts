import './shop.css'
import { mustBuy } from './action.ts'
import type { App } from '../app/contract.ts'
import type { RunState, ServiceId, ShopItem } from '../core/types.ts'
import { REFUSALS, SERVICES } from '../content/index.ts'
import { hooksFull } from '../core/index.ts'
import { berths } from './berths.ts'
import { amuletFace, cardTag, cardTip, comboFace, dieFace, type Face } from './card.ts'
import { charmGain, chooseAmulet, chooseBuilding, chooseDie, chooseEngraving } from './choose.ts'
import { multAt } from './combos.ts'
import { mastersOf, metMasters } from './desk.ts'
import { h, num } from './dom.ts'
import { fly, type Spots } from './fly.ts'
import { glyph, serviceFormula } from './glyph.ts'
import { usualWith } from './ladder.ts'
import { icon, master } from './look.ts'
import { sayNo } from './pop.ts'
import type { Screens } from './screens.ts'
import { coinsFor } from './text.ts'
import { tip } from './tip.ts'

const price = (n: number, coins: number, from = false) => h('b', { class: `price${n > coins ? ' poor' : ''}` }, from && 'от', glyph('coin'), String(n))

/** Почему второй амулет не купить. Так говорят и бирка под замком, и подсказка до покупки. */
const ONE = 'Можно купить один амулет за раз'

/**
 * Лавка: на полке три вещи с бирками, у прилавка двое мастеров. Выбор маленький, поэтому всё крупное.
 * Амулет за посещение один. Это видно ещё до покупки: между бирками амулетов стоит «или». Купил один, и на остальных висит замок.
 */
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
  /** Кто сейчас за прилавком. */
  private here: readonly ServiceId[] = []
  /** Лавка только что открылась: мастер, которого игрок ещё не видел, выходит у него на глазах. */
  private opening = false

  constructor(app: App, screens: Screens, spots: Spots) {
    this.app = app
    this.screens = screens
    this.spots = spots
    this.el = h('section', { class: 'shop place-screen', 'aria-label': 'Лавка' }, h('h1', { class: 'shop-title' }, 'Лавка'), this.worth, this.shelf, this.counter, this.side)
    // Знакомство с мастером длится, пока игрок в лавке: перезагрузил страницу, и лента на месте.
    app.on('state', ({ run }) => { if (!this.here.length || run?.phase === 'shop') return; const marks = metMasters(this.here, app.profile); this.here = []; for (const id of marks) app.sendProfile({ type: 'hint', id }) })
  }

  open() { this.opening = true }

  update(run: RunState) {
    const shop = run.shop
    if (!shop) return
    const stock = JSON.stringify(shop.items.map((i) => ({ ...i, sold: 0 }))), fresh = stock !== this.stock
    this.stock = stock
    this.shelf.classList.toggle('fresh', fresh)
    // Амулет куплен, полку сменили, и амулетов на ней больше нет. Место за ними остаётся: пропади они молча, игрок искал бы, куда делись.
    const spent = !!shop.hung && !shop.items.some((i) => i.kind === 'amulet'), wares = shop.items.length + Number(spent)
    this.shelf.style.setProperty('--n', String(wares))
    this.shelf.classList.toggle('crowd', wares > 4)
    this.shelf.replaceChildren(...(spent ? [this.spent()] : []), ...shop.items.map((item, i) => this.item(item, i, run)))
    const { here, fresh: strangers } = mastersOf(run, this.app.profile), come = this.opening ? strangers.filter((id) => !this.here.includes(id)) : []
    this.here = here
    this.opening = false
    this.counter.classList.toggle('crowd', here.length > 2)
    this.counter.replaceChildren(...here.map((id) => this.service(id, run, strangers.includes(id), come.indexOf(id))))
    // Сколько приносит город прямо сейчас: по этому числу и покупают. В первой лавке обучения его ещё не с чем сравнить.
    const worth = run.lesson || this.app.rules().hideForecast ? 0 : this.app.worth()
    this.worth.replaceChildren(`Раунд ${run.round} пройден.`, ...(worth ? [` Ход ${usualWith(run)} приносит `, h('b', null, num(worth)), glyph('points')] : []))
    if (come.length) this.app.cue('slide')
    const refresh = this.app.price('refreshShop')
    this.side.replaceChildren(
      // Полка урока всегда одна и та же, менять на ней нечего. В первом своём городе хватает и того, что на ней лежит.
      ...(run.lesson || !this.app.profile.runs ? [] : [h('button', { class: 'patch', type: 'button', disabled: refresh > run.coins, onclick: () => this.app.send({ type: 'refreshShop' }) }, glyph('renew'), 'Обновить', refresh ? h('span', { class: 'pays' }, `−${refresh}`, glyph('coin')) : ' даром')]),
      ...(mustBuy(run) ? [] : [h('button', { class: 'plate', type: 'button', onclick: () => this.app.send({ type: 'leaveShop' }) }, 'Дальше')]))
  }

  private face(item: ShopItem, run: RunState): Face {
    if (item.kind === 'amulet') return amuletFace(item.def, !!item.fresh, 1, undefined, hooksFull(run) && !item.sold && !run.shop!.hung ? [['Обмен', 'quiet']] : [])
    if (item.kind === 'die') return dieFace(item.def, !!item.fresh, item.sold ? undefined : { run, trayMax: this.app.rules().trayMax })
    // Проданный свиток показывает то, что купили, а не следующее улучшение.
    const level = (run.comboLevels[item.combo] ?? 0) - Number(item.sold)
    return comboFace(item.combo, multAt(run, item.combo, level), multAt(run, item.combo, level + 1))
  }

  private item(item: ShopItem, i: number, run: RunState) {
    const cost = this.app.price({ item: i }), closed = item.kind === 'amulet' && !item.sold && !!run.shop!.hung, poor = !closed && cost > run.coins, face = this.face(item, run), art = face.figure()
    const either = item.kind === 'amulet' && run.shop!.items[i - 1]?.kind === 'amulet' && !run.shop!.hung
    const el = h('button', { class: `ware${item.sold ? ' sold' : ''}${closed ? ' closed' : ''}${poor ? ' dear' : ''}`, type: 'button', 'aria-label': face.name, style: { '--i': i }, disabled: item.sold, 'aria-disabled': closed || null, onclick: () => void this.buy(i, art) },
      h('span', { class: 'ware-art' }, art), closed && icon('lock', 'ware-lock'), either && h('b', { class: 'ware-or', 'aria-hidden': 'true' }, 'или'),
      cardTag(face, 'ware-tag', item.sold ? h('b', { class: 'over' }, 'Продано') : closed ? h('b', { class: 'over' }, ONE) : h('span', { class: 'ware-foot' }, item.kind === 'amulet' && charmGain(this.app, item.def, { type: 'buy', item: i }, cost), price(cost, run.coins))))
    if (!item.sold && item.kind !== 'decree') tip(el, () => cardTip(face, item.kind === 'amulet' ? `${ONE}.` : undefined), 300)
    return el
  }
  /** Место амулета на полке, которую сменили после покупки. */
  private spent() {
    return h('div', { class: 'ware closed spent' }, h('span', { class: 'ware-art' }), icon('lock', 'ware-lock'), h('span', { class: 'sheet ware-tag' }, h('span', { class: 'card-name' }, 'Амулеты'), h('b', { class: 'over' }, ONE)))
  }
  private async buy(i: number, art: HTMLElement) {
    const run = this.app.run!, item = run.shop!.items[i]!
    if (item.kind === 'amulet' && run.shop!.hung) { sayNo(REFUSALS.oneAmulet); return }
    if (this.app.price({ item: i }) > run.coins) { sayNo(REFUSALS.notEnoughCoins); return }
    let amulet: number | null = null
    // Все места заняты: сначала игрок выбирает, что снять, и видит, что из этого выйдет.
    if (item.kind === 'amulet' && hooksFull(run)) { amulet = await chooseAmulet(this.app, this.screens, item.def, (amulet) => ({ type: 'buy', item: i, amulet })); if (amulet === null) return }
    const from = art.getBoundingClientRect()
    if (this.app.send({ type: 'buy', item: i, ...(amulet !== null ? { amulet } : null) }) && item.kind !== 'die') fly(art, from, item.kind === 'amulet' ? this.spots.hooks() : this.spots.board())
  }

  /** `fresh`: игрок видит его впервые. `turn`: каким по счёту мастер выходит к прилавку, −1 если он уже стоит. */
  private service(id: ServiceId, run: RunState, fresh: boolean, turn: number) {
    const def = SERVICES[id], used = run.shop!.servicesUsed.includes(id)
    const costs = id === 'architect' ? run.board.buildings.filter((b) => b.level < 3).map((b) => this.app.price({ service: id, building: b.id })) : [this.app.price({ service: id })]
    const cost = costs.length ? Math.min(...costs) : 0, none = id === 'architect' && !costs.length, full = id === 'joiner' && this.app.rules().trayMax >= 8, poor = cost > run.coins
    const off = used || none || full
    const note = used ? 'Готово' : none ? 'Здания уже выросли' : full ? 'Лоток уже полон мест' : null
    return h('button', { class: `smith${off ? ' off' : ''}${poor ? ' dear' : ''}${turn >= 0 ? ' comes' : ''}`, type: 'button', 'data-id': id, style: { '--turn': Math.max(0, turn) }, disabled: off, onclick: () => void this.order(id, cost, poor) },
      master(id), h('span', { class: 'sheet smith-tag' }, (fresh || (id === 'joiner' && !off)) && h('span', { class: 'ribs' }, fresh && h('b', { class: 'rib fresh' }, 'Новое'), id === 'joiner' && !off && berths(run, this.app.rules().trayMax)), h('span', { class: 'card-name' }, def.name), h('span', { class: 'card-row' }, serviceFormula(id, def.amount)), h('span', { class: 'card-text' }, def.text),
        note ? h('b', { class: 'over' }, note) : id === 'buyer' ? null : price(cost, run.coins, new Set(costs).size > 1)))
  }

  private async order(id: ServiceId, cost: number, poor: boolean) {
    if (poor) { sayNo('Не хватает монет.'); return }
    const run = this.app.run!
    if (id === 'architect') {
      const building = await chooseBuilding(this.app, this.screens, { title: 'Какое здание поднять?', price: (b) => this.app.price({ service: id, building: b.id }), command: (building) => ({ type: 'service', service: id, building }) })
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

