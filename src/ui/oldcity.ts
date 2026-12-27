import './oldcity.css'
import type { App } from '../app/contract.ts'
import type { NodeDef, NodeId, ProfileState } from '../core/types.ts'
import { OLD_CITY } from '../content/index.ts'
import { countTo } from './count.ts'
import { comboSample } from './combos.ts'
import { dieFigure } from './dieart.ts'
import { h, num, plural } from './dom.ts'
import { formula, guildFormula } from './glyph.ts'
import { amulet, amuletArt, building, combo, crest, dieKind, figure, guild, house, icon, landCard, node, piece, pip } from './look.ts'
import { closePop, popOwner, showPop } from './pop.ts'
import { describe } from './text.ts'
import { tip, type Tip } from './tip.ts'

/** Горит, можно зажечь или стоит в темноте: о тёмном доме игрок ещё ничего не знает. */
type State = 'lit' | 'open' | 'dark'

/** Какой домик на листе стоит за какой узел: у каждой улицы свой вид. */
const HOUSES: Record<NodeId, number> = {
  lampSquare: 0, cheatHouse: 1, cheatLoft: 1, roadHouse: 2, roadLoft: 2, smithLoft: 3, mirrorLoft: 4,
  boneCarver: 5, iceHouse: 5, foundry: 3, cradle: 5, diceChest: 8, jeweller: 6, antiquary: 6, hermit: 4, jewelBox: 6, cellar: 9, forgedRack: 3,
  treasurer: 7, snakePit: 1, bigShop: 8, chaser: 7, signWorkshop: 10, roundabout: 2, marketplace: 8, archive: 9, oldBelfry: 9, changers: 8, threeRoads: 10, riverGate: 11, hillGate: 11, harborGate: 11,
  painterHouse: 8, painterLoft: 4, monkHouse: 9, monkLoft: 9, glassHouse: 6, glassLoft: 4, graveHouse: 1, graveLoft: 7, snowYard: 5, dyedChest: 5, curio: 6, deepCellar: 9,
}

/** Знак над крышей: что откроет дом. */
function emblem(def: NodeDef): HTMLElement | null {
  const o = def.opens
  if (o.guild) return crest(o.guild)
  if (o.dice?.[0]) return dieFigure(o.dice[0])
  if (o.amulets?.[0]) return amuletArt(o.amulets[0])
  if (o.buildings?.[0]) return figure(o.buildings[0])
  if (o.pieces?.[0]) return figure(o.pieces[0])
  if (o.combos) return h('span', { class: 'emblem-pips' }, pip(o.combos[0] === 'snakes' ? 1 : 6), pip(o.combos[0] === 'snakes' ? 1 : 5))
  if (o.land) return landCard(o.land, 'fig mark-land')
  switch (o.feature) {
    case 'startAmulet': return amuletArt('horseshoe')
    case 'startDie': return dieFigure('gold')
    case 'engraveGold': return icon('coin')
    case 'refreshOffers': return icon('reroll')
    case 'thirdRoad': return figure('signTurns')
  }
  if (o.rules?.hooks) return amuletArt('skeletonKey')
  if (o.rules?.shopAmulets) return amuletArt('purse')
  return null
}

/** Одна вещь, которую откроет дом: портрет и рассказ по наведению. */
interface Good { pic: HTMLElement; about: () => Tip }
interface Goods { title: string; list: Good[] }
/** Что откроет дом, картинками: «5 амулетов» и их портреты. */
function goods(def: NodeDef): Goods[] {
  const o = def.opens, many = (n: number, one: string, few: string, lot: string) => `${n} ${plural(n, one, few, lot)}`
  const thing = (pic: HTMLElement, x: Parameters<typeof formula>[0] & { name: string } & Parameters<typeof describe>[0]): Good => ({ pic, about: () => ({ title: x.name, body: () => h('div', null, formula(x), h('p', null, describe(x))) }) })
  return [
    ...(o.guild ? [{ title: 'Новая гильдия', list: [{ pic: crest(o.guild, 'fig'), about: () => ({ title: guild(o.guild!).name, body: () => guildFormula(o.guild!) }) }] }] : []),
    ...(o.buildings ? [{ title: many(o.buildings.length, 'дом', 'дома', 'домов'), list: o.buildings.map((id) => thing(figure(id), building(id))) }] : []),
    ...(o.dice ? [{ title: many(o.dice.length, 'кубик', 'кубика', 'кубиков'), list: o.dice.map((id) => thing(dieFigure(id), dieKind(id))) }] : []),
    ...(o.amulets ? [{ title: many(o.amulets.length, 'амулет', 'амулета', 'амулетов'), list: o.amulets.map((id) => thing(amuletArt(id, 'fig'), amulet(id))) }] : []),
    ...(o.pieces ? [{ title: many(o.pieces.length, 'деталь дороги', 'детали дороги', 'деталей дороги'), list: o.pieces.map((id) => thing(figure(id), piece(id))) }] : []),
    ...(o.combos ? [{ title: many(o.combos.length, 'комбинация', 'комбинации', 'комбинаций'), list: o.combos.map((id): Good => ({ pic: h('span', { class: 'combo-good' }, comboSample(id), h('b', null, `×${combo(id).mult}`)), about: () => ({ title: combo(id).name, text: `${combo(id).needs}.` }) })) }] : []),
    ...(o.land ? [{ title: 'Новая земля', list: [{ pic: landCard(o.land, 'fig'), about: () => ({ title: 'Новая земля' }) }] }] : []),
  ]
}
/** Полка с портретами. `live`: по портретам можно водить мышью. */
const shelfOf = (list: readonly Goods[], live: boolean) => h('div', { class: 'goods' }, list.map((g) => h('div', { class: 'goods-group' }, h('b', null, g.title), h('div', { class: 'goods-row' }, g.list.map((x) => { const el = h('span', null, x.pic); if (live) tip(el, x.about, 80); return el })))))

const W = 1000, H = 620
/** Мостовая между двумя домами: слегка изогнута, у каждой пары свой изгиб. */
function lane(a: NodeDef, b: NodeDef): string {
  const [x1, y1] = a.at, [x2, y2] = b.at, dx = x2 - x1, dy = y2 - y1, bend = (((x1 * 7 + y2 * 13) % 9) - 4) * 0.035
  return `M${x1} ${y1} Q${(x1 + x2) / 2 - dy * bend} ${(y1 + y2) / 2 + dx * bend} ${x2} ${y2}`
}

/** Старый город: ночная карта прокачки. Дома стоят вдоль улиц и загораются за свечи. */
export class OldCity {
  readonly el: HTMLElement
  private readonly app: App
  private readonly map = h('div', { class: 'city-map' })
  private readonly streets = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
  private readonly candles = h('b')
  private readonly hint = h('p', { class: 'lead' })
  private readonly houses = new Map<NodeId, HTMLElement>()
  /** Имена и цены лежат выше всех крыш: нижний сосед их не закроет. */
  private readonly labels = new Map<NodeId, HTMLElement>()
  private lit = new Set<NodeId>()

  private readonly bar = h('div', { class: 'city-bar' })
  private readonly go: { play: () => void; resume: () => void; codex: () => void; settings: () => void; title: () => void }

  constructor(app: App, go: OldCity['go']) {
    this.app = app
    this.go = go
    this.streets.setAttribute('viewBox', `0 0 ${W} ${H}`)
    this.streets.setAttribute('preserveAspectRatio', 'none')
    this.streets.classList.add('streets')
    this.map.append(this.streets)
    this.el = h('section', { class: 'oldcity place-screen', 'aria-label': 'Старый город' }, this.map,
      h('div', { class: 'city-head' }, h('h1', null, 'Старый город'), this.hint),
      h('div', { class: 'city-candles' }, icon('candle'), this.candles),
      this.bar)
    app.on('profile', (profile) => { if (this.el.isConnected) this.update(profile) })
  }

  state(def: NodeDef, profile: ProfileState): State {
    if (profile.lit.includes(def.id)) return 'lit'
    return (!def.afterWin || profile.wins[def.afterWin] !== undefined) && def.needs.some((id) => profile.lit.includes(id)) ? 'open' : 'dark'
  }

  /** `quiet`: первый показ, без анимаций покупки. */
  update(profile: ProfileState, quiet = false) {
    const fresh = quiet || !this.houses.size ? [] : profile.lit.filter((id) => !this.lit.has(id))
    this.drawStreets(profile, fresh)
    for (const def of OLD_CITY) {
      const state = this.state(def, profile), poor = def.cost > profile.candles
      let el = this.houses.get(def.id)
      if (!el) { el = this.house(def); this.houses.set(def.id, el); this.map.append(el, this.labels.get(def.id)!) }
      const lights = fresh.includes(def.id)
      el.className = `home ${state}${poor && state === 'open' ? ' poor' : ''}${lights ? ' lights' : ''}`
      const label = this.labels.get(def.id)!
      label.className = `home-label ${state}${poor ? ' poor' : ''}`
      label.replaceChildren(...(state === 'open' ? [h('span', { class: 'home-price' }, icon('candle'), String(def.cost))] : []), ...(state === 'dark' ? [] : [h('span', { class: 'home-name' }, def.name)]))
      el.toggleAttribute('inert', state === 'dark')
      el.setAttribute('aria-label', state === 'dark' ? 'Тёмный дом' : `${def.name}. ${state === 'lit' ? 'Горит.' : `Цена ${def.cost}.`}`)
    }
    this.lit = new Set(profile.lit)
    if (this.candles.dataset.n === undefined || quiet) { this.candles.dataset.n = String(profile.candles); this.candles.textContent = num(profile.candles) } else countTo(this.candles, profile.candles, 500)
    const can = OLD_CITY.some((d) => this.state(d, profile) === 'open' && d.cost <= profile.candles)
    const patch = (label: string, act: () => void) => h('button', { class: 'patch', type: 'button', onclick: act }, label), plate = (label: string, act: () => void) => h('button', { class: 'plate', type: 'button', onclick: act }, label)
    // Недоигранный забег ждёт на столе: большая кнопка возвращает к нему.
    this.bar.replaceChildren(patch('На заставку', this.go.title), patch('Настройки', this.go.settings), patch('Справочник', this.go.codex), ...(this.app.run ? [patch('Новый забег', this.go.play), plate('Продолжить', this.go.resume)] : [plate('Играть', this.go.play)]))
    this.hint.textContent = can ? 'Зажги дом, и он откроет новое.' : 'Свечи приносит каждый забег.'
  }

  private drawStreets(profile: ProfileState, fresh: readonly NodeId[]) {
    const lit = new Set(profile.lit), parts: string[] = [], glow: string[] = []
    for (const def of OLD_CITY) for (const id of def.needs) {
      const from = node(id), both = lit.has(def.id) && lit.has(id), near = [def, from].some((x) => lit.has(x.id)) && [def, from].every((x) => this.state(x, profile) !== 'dark'), d = lane(from, def), kind = both ? 'both' : near ? 'near' : 'dark'
      parts.push(`<path class="bed ${kind}" d="${d}"/><path class="slab ${kind}" d="${d}"/>`)
      // Свет бежит от уже горящего дома к новому.
      if (both && fresh.includes(def.id) && !fresh.includes(id)) glow.push(`<path class="run" pathLength="1" d="${d}"/>`)
      else if (both && fresh.includes(id) && !fresh.includes(def.id)) glow.push(`<path class="run" pathLength="1" d="${lane(def, from)}"/>`)
    }
    this.streets.innerHTML = parts.join('') + glow.join('')
  }

  private house(def: NodeDef) {
    // Тёмный дом и такой же с горящими окнами лежат друг на друге: свет это прозрачность верхнего.
    const [x, y] = def.at, mark = emblem(def), turn = x % 20 ? ' flip' : ''
    const el = h('button', { class: 'home', type: 'button', style: { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%`, 'z-index': Math.round(y) }, onclick: () => this.open(def, el) },
      h('span', { class: 'home-glow' }), house(HOUSES[def.id] ?? 8, `base${turn}`), house(HOUSES[def.id] ?? 8, `lamp${turn}`), mark && h('span', { class: 'home-mark' }, mark))
    this.labels.set(def.id, h('div', { style: { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` } }))
    tip(el, () => (popOwner() === def.id ? null : { title: def.name, ...(goods(def).length ? { body: () => shelfOf(goods(def), false) } : { text: def.text }), foot: this.why(def) }), 200)
    return el
  }

  private why(def: NodeDef): string | undefined {
    if (this.state(def, this.app.profile) === 'lit') return 'Горит'
    const lack = def.cost - this.app.profile.candles
    return lack > 0 ? `Не хватает ${lack} ${plural(lack, 'свечи', 'свечей', 'свечей')}` : undefined
  }

  private open(def: NodeDef, el: HTMLElement) {
    if (popOwner() === def.id) { closePop(); return }
    const { profile } = this.app, can = this.state(def, profile) === 'open' && def.cost <= profile.candles, why = this.why(def)
    showPop(el.getBoundingClientRect(), def.id, h('h3', null, def.name), ...(goods(def).length ? [shelfOf(goods(def), true)] : def.text ? [h('p', null, def.text)] : []),
      can ? h('button', { class: 'plate', type: 'button', onclick: () => { closePop(); this.app.sendProfile({ type: 'lightNode', node: def.id }) } }, 'Зажечь', h('span', { class: 'cost' }, icon('candle'), String(def.cost))) : h('p', { class: 'kind' }, why ?? ''))
  }
}
