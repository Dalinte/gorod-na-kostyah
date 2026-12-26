import type { App } from '../app/contract.ts'
import type { ComboId, NodeDef, NodeId, ProfileState } from '../core/types.ts'
import { OLD_CITY } from '../content/index.ts'
import { countTo } from './abacus.ts'
import { dieFigure } from './dieart.ts'
import { h, num, plural } from './dom.ts'
import { amulet, amuletArt, building, combo, crest, dieKind, figure, guild, house, icon, land, landCard, node, piece, pip } from './look.ts'
import { closePop, popOwner, showPop } from './pop.ts'
import { candlesFor, describe } from './text.ts'
import { tip } from './tip.ts'

type State = 'lit' | 'open' | 'shut' | 'far'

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

/** Комбинации, для которых мало пяти кубиков: сколько их должно лежать в лотке. */
const CROWD: Partial<Record<ComboId, string>> = { rainbow: 'шесть', stairs: 'шесть', seven: 'семь' }
/** Что даст дом: каждая вещь с картинкой и своим описанием. Одни имена ничего не говорят тому, кто их ещё не видел. */
function goods(def: NodeDef): HTMLElement | null {
  const o = def.opens, row = (pic: Node, name: string, text: (Node | string)[]) => h('li', null, pic, h('span', null, h('b', null, name), h('span', null, text)))
  const rows = [
    ...(o.guild ? [row(crest(o.guild, 'fig'), guild(o.guild).name, [guild(o.guild).motto])] : []),
    ...(o.buildings ?? []).map((id) => row(figure(id), building(id).name, describe(building(id)))),
    ...(o.dice ?? []).map((id) => row(dieFigure(id), dieKind(id).name, describe(dieKind(id)))),
    ...(o.amulets ?? []).map((id) => row(amuletArt(id, 'fig'), amulet(id).name, describe(amulet(id)))),
    ...(o.pieces ?? []).map((id) => row(figure(id), piece(id).name, describe(piece(id)))),
    ...(o.combos ?? []).map((id) => row(h('span', { class: 'fig emblem-pips' }, id === 'rainbow' ? [dieFigure('gold'), dieFigure('jade')] : combo(id).sample.slice(0, 2).map((p) => pip(p))), combo(id).name, [`${combo(id).needs}. Множитель ${combo(id).mult}.${CROWD[id] ? ` Понадобятся ${CROWD[id]} кубиков в лотке.` : ''}`])),
  ]
  return rows.length ? h('ul', { class: 'opens' }, rows) : null
}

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
  private readonly go: { setup: () => void; resume: () => void; codex: () => void; settings: () => void; title: () => void }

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
    if (def.afterWin && profile.wins[def.afterWin] === undefined) return def.needs.some((id) => profile.lit.includes(id)) || !def.needs.length ? 'shut' : 'far'
    return def.needs.some((id) => profile.lit.includes(id)) ? 'open' : 'far'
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
      label.replaceChildren(...(state === 'open' ? [h('span', { class: 'home-price' }, icon('candle'), String(def.cost))] : state === 'shut' ? [h('span', { class: 'home-price' }, icon('lock'))] : []), ...(state === 'far' ? [] : [h('span', { class: 'home-name' }, def.name)]))
      el.setAttribute('aria-label', `${def.name}. ${state === 'lit' ? 'Горит.' : state === 'open' ? `Можно зажечь за ${candlesFor(def.cost)}.` : 'Пока темно.'}`)
    }
    this.lit = new Set(profile.lit)
    if (this.candles.dataset.n === undefined || quiet) { this.candles.dataset.n = String(profile.candles); this.candles.textContent = num(profile.candles) } else countTo(this.candles, profile.candles, 500)
    const can = OLD_CITY.filter((d) => this.state(d, profile) === 'open' && d.cost <= profile.candles).length, lit = OLD_CITY.filter((d) => profile.lit.includes(d.id)).length
    const patch = (label: string, act: () => void) => h('button', { class: 'patch', type: 'button', onclick: act }, label), plate = (label: string, act: () => void) => h('button', { class: 'plate', type: 'button', onclick: act }, label)
    // Недоигранный забег ждёт на столе: большая кнопка возвращает к нему.
    this.bar.replaceChildren(patch('На заставку', this.go.title), patch('Настройки', this.go.settings), patch('Справочник', this.go.codex), ...(this.app.run ? [patch('Новый забег', this.go.setup), plate('Продолжить забег', this.go.resume)] : [plate('Собраться в забег', this.go.setup)]))
    this.hint.textContent = can ? `Зажги дом: ${plural(can, 'свечей хватает на', 'свечей хватает на любой из', 'свечей хватает на любой из')} ${can === 1 ? 'один' : can}. Горит ${lit} из ${OLD_CITY.length}.` : `Свечи приносит каждый забег, даже проигранный. Горит ${lit} из ${OLD_CITY.length}.`
  }

  private drawStreets(profile: ProfileState, fresh: readonly NodeId[]) {
    const lit = new Set(profile.lit), parts: string[] = [], glow: string[] = []
    for (const def of OLD_CITY) for (const id of def.needs) {
      const from = node(id), both = lit.has(def.id) && lit.has(id), near = lit.has(id) || lit.has(def.id), d = lane(from, def), kind = both ? 'both' : near ? 'near' : 'dark'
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
    tip(el, () => (popOwner() === def.id ? null : { title: def.name, ...(goods(def) ? { body: () => goods(def)! } : { text: def.text }), foot: this.why(def) }), 200)
    return el
  }

  private why(def: NodeDef): string {
    const state = this.state(def, this.app.profile)
    if (state === 'lit') return 'Дом горит.'
    if (state === 'shut') return `Сначала победи ${land(def.afterWin!).where}.`
    if (state === 'far') return `Сначала зажги соседний дом: ${def.needs.map((id) => node(id).name).join(' или ')}.`
    const lack = def.cost - this.app.profile.candles
    return lack > 0 ? `Стоит ${candlesFor(def.cost)}. Не хватает ${lack}.` : `Можно зажечь за ${candlesFor(def.cost)}.`
  }

  private open(def: NodeDef, el: HTMLElement) {
    if (popOwner() === def.id) { closePop(); return }
    const state = this.state(def, this.app.profile), can = state === 'open' && def.cost <= this.app.profile.candles
    showPop(el.getBoundingClientRect(), def.id, h('h3', null, def.name), goods(def) ?? h('p', null, def.text),
      can ? h('button', { class: 'plate', type: 'button', onclick: () => { closePop(); this.app.sendProfile({ type: 'lightNode', node: def.id }) } }, 'Зажечь', h('span', { class: 'cost' }, icon('candle'), String(def.cost))) : h('p', { class: 'kind' }, this.why(def)))
  }
}

