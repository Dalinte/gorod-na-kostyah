import './oldcity.css'
import type { App } from '../app/contract.ts'
import { diceFor } from '../core/index.ts'
import type { NodeDef, NodeId, ProfileState } from '../core/types.ts'
import { FIRST_NODE, OLD_CITY, RUN } from '../content/index.ts'
import { banners } from './banner.ts'
import { countTo } from './count.ts'
import { Guide } from './guide.ts'
import { amuletFace, dieFace, houseFace, pieceFace, type Face } from './card.ts'
import { comboSample } from './combos.ts'
import { dieFigure } from './dieart.ts'
import { h, num, plural } from './dom.ts'
import { glyph } from './glyph.ts'
import { amuletArt, combo, crest, figure, guild, house, icon, land, landCard, node, pip, token } from './look.ts'
import { openedSay } from './opened.ts'
import { closePop, popOwner, showPop } from './pop.ts'
import { hushTips, tip } from './tip.ts'

/** Горит, можно зажечь или стоит в темноте: о тёмном доме игрок ещё ничего не знает. */
type State = 'lit' | 'open' | 'dark'

/** Какой домик на листе стоит за какой узел: у каждого ряда свой вид. */
const HOUSES: Record<NodeId, number> = {
  lampSquare: 0, cheatHouse: 1, cheatLoft: 1, roadHouse: 2, roadLoft: 2, smithLoft: 3, mirrorLoft: 4,
  boneCarver: 5, iceHouse: 5, foundry: 3, cradle: 5, diceChest: 8, jeweller: 6, antiquary: 6, hermit: 4, jewelBox: 6, cellar: 9, forgedRack: 3,
  shopRow: 8, treasurer: 7, snakePit: 1, bigShop: 8, chaser: 7, signWorkshop: 10, roundabout: 2, marketplace: 8, archive: 9, oldBelfry: 9, changers: 8, threeRoads: 10, riverGate: 11, hillGate: 11, harborGate: 11,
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
  }
  if (o.rules?.hooks) return amuletArt('skeletonKey')
  if (o.rules?.shopAmulets) return amuletArt('purse')
  if (o.rules?.freeRefreshes) return amuletArt('merchantSeal')
  if (o.rules?.roundCoins) return icon('coin')
  return null
}

/** Одна строка «что появится»: картинка, имя, что делает значками и фраза. */
const gain = (pic: Node, name: string, row: Node | null, text: Node[]) =>
  h('div', { class: 'gain' }, h('span', { class: 'gain-pic' }, pic), h('div', { class: 'gain-about' }, h('b', null, name), row && h('span', { class: 'card-row' }, row), h('p', { class: 'card-text' }, text)))
const thing = (face: Face) => gain(face.figure(), face.name, face.row(), face.text())

/** Реролл картинкой: три карты сменились тремя другими, под ними та самая кнопка, которая появится у карт. Все здания знакомы по урокам. */
const swap = () => {
  const cards = (list: readonly string[]) => h('span', { class: 'swap-cards' }, list.map((id) => figure(id)))
  return h('div', { class: 'swap' }, h('div', null, cards(['forge', 'bakery', 'mill']), h('i', { class: 'g-then' }), cards(['hammer', 'garden', 'mirrorshop'])), h('span', { class: 'patch' }, 'Реролл', h('span', { class: 'pays' }, '−1', glyph('coin'))))
}

/**
 * Что изменится, когда дом загорится: гильдия знаменем, каждая вещь своей строкой значков и фразой.
 * Последняя строка говорит, где игрок всё это встретит.
 */
function change(def: NodeDef): HTMLElement {
  const o = def.opens, faces = [...(o.buildings ?? []).map((id) => houseFace(id)), ...(o.dice ?? []).map((id) => dieFace(id)), ...(o.pieces ?? []).map((id) => pieceFace(id)), ...(o.amulets ?? []).map((id) => amuletFace(id))]
  const combos = (o.combos ?? []).map((id) => {
    const c = combo(id), dice = diceFor(c)
    return gain(comboSample(id), c.name, h('b', { class: 'combo-mult' }, `×${c.mult}`), [document.createTextNode(dice > RUN.startDice ? `Нужно ${dice} кубиков, в начале их ${RUN.startDice}.` : `${c.needs}.`)])
  })
  const lines = [...faces.map(thing), ...combos], where = o.amulets && faces.length === o.amulets.length ? 'Их продаёт лавка.' : o.dice ? 'Они приходят среди карт и лежат в лавке.' : o.buildings || o.pieces ? 'Они приходят среди карт.' : ''
  return h('div', { class: 'change' }, def.text && h('p', { class: 'change-say' }, def.text),
    o.guild && [banners([o.guild]), h('p', { class: 'change-say' }, guild(o.guild).motto)],
    lines.length > 0 && h('div', { class: `gains${combos.length ? ' wide' : ''}` }, lines),
    o.feature === 'refreshOffers' && swap(),
    o.land && h('div', { class: 'gain-land' }, landCard(o.land, 'fig'), h('p', null, `${land(o.land).tributes.length} ${plural(land(o.land).tributes.length, 'раунд', 'раунда', 'раундов')}`, token('flag'), num(land(o.land).tributes.at(-1)!))),
    where && !o.guild && h('p', { class: 'change-where' }, where))
}

/** Рисунки того, что дом открыл: герб гильдии и каждая вещь. У дома, который меняет правило, его знак. */
function openedPics(def: NodeDef): Node[] {
  const o = def.opens, pics = [...(o.guild ? [crest(o.guild)] : []), ...(o.buildings ?? []).map((id) => figure(id)), ...(o.dice ?? []).map((id) => dieFigure(id)), ...(o.pieces ?? []).map((id) => figure(id)), ...(o.amulets ?? []).map((id) => amuletArt(id)), ...(o.combos ?? []).map(comboSample)], sign = pics.length ? null : emblem(def)
  return sign ? [sign] : pics
}

/** Отметка в профиле: о реролле карт этому игроку уже сказано. */
const REROLL = 'oldCity:reroll'
const W = 1000, H = 620
/** Сколько миллисекунд дом рассказывает, что открыл. Рассказ начинается, когда свет до него добежал. */
const TELL = 4600
/** Мостовая между двумя домами: слегка изогнута, у каждой пары свой изгиб. */
function lane(a: NodeDef, b: NodeDef): string {
  const [x1, y1] = a.at, [x2, y2] = b.at, dx = x2 - x1, dy = y2 - y1, bend = (((x1 * 7 + y2 * 13) % 9) - 4) * 0.035
  return `M${x1} ${y1} Q${(x1 + x2) / 2 - dy * bend} ${(y1 + y2) / 2 + dx * bend} ${x2} ${y2}`
}

/** Старый город: ночная карта прокачки. Дома стоят вдоль дорог и загораются за свечи. */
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
  /** Листок у дома, который только что зажгли. */
  private readonly told = h('div', { class: 'city-told sheet', role: 'status' })
  private telling = 0

  private readonly bar = h('div', { class: 'city-bar' })
  /** Подсказки старого города. «Понятно» есть только у той, что ничего не требует. */
  private readonly guide = new Guide(() => { this.guide.hide(); this.app.sendProfile({ type: 'hint', id: REROLL }) })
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

  /** Сколько домов игрок зажёг за свечи. */
  private bought(profile: ProfileState) { return profile.lit.filter((id) => node(id).cost).length }
  /** Первая покупка задана: пока Меняльный ряд не горит, остальные дома и кнопка «Играть» ждут. null: игрок выбирает сам. */
  private must(profile: ProfileState): NodeDef | null {
    const def = node(FIRST_NODE)
    return !this.bought(profile) && this.state(def, profile) === 'open' && def.cost <= profile.candles ? def : null
  }

  /** Игрок уже зажигал другие дома, а Меняльный ряд нет: зовём и его, но выбирать не мешаем. */
  private missed(profile: ProfileState): NodeDef | null {
    const def = node(FIRST_NODE)
    return this.bought(profile) > 0 && this.state(def, profile) === 'open' && def.cost <= profile.candles && !profile.hints.includes(REROLL) ? def : null
  }

  private step: 'must' | 'missed' | 'more' | '' = ''
  /** Первый раз в старом городе: рука ведёт к Меняльному ряду и к его кнопке. Он загорелся: рамка обводит дома, из которых игрок выбирает второй уже сам. */
  private lead(profile: ProfileState) {
    const must = this.must(profile), missed = this.missed(profile), step = must ? 'must' : missed ? 'missed' : this.bought(profile) === 1 && this.can(profile) ? 'more' : ''
    if (step !== this.step) { this.step = step; this.guide.hide() }
    if (!step || this.guide.now) return
    const free = () => this.el.classList.contains('on') && !document.querySelector('.veil'), rect = (el: Element | null | undefined) => { const r = free() ? el?.getBoundingClientRect() : null; return r?.width ? { x: r.x, y: r.y, w: r.width, h: r.height } : null }
    const left = `${num(profile.candles)} ${plural(profile.candles, 'свеча', 'свечи', 'свечей')}`
    const goal = must ?? missed
    if (goal) {
      // Листок дома открыт: рука ведёт к его кнопке, а слова ушли, чтобы его не закрывать.
      const key = () => document.querySelector('.slip .plate'), here = () => rect(popOwner() === goal.id ? key() : popOwner() ? null : this.houses.get(goal.id))
      this.guide.show({ id: 'oldCity', text: `У тебя ${left}. Зажги ${goal.name}: он откроет реролл карт.`, at: () => (popOwner() ? null : here()), closes: !must, hand: { from: here } })
      return
    }
    // Дом ещё рассказывает, что открыл, или открыт листок другого: подсказка ждёт.
    const ready = OLD_CITY.filter((d) => this.state(d, profile) === 'open' && d.cost <= profile.candles)
    this.guide.show({ id: 'oldCityMore', text: `${plural(profile.candles, 'Осталась', 'Осталось', 'Осталось')} ${left}. Выбери ещё один дом.`, closes: false, at: () => {
      const all = popOwner() || this.told.classList.contains('on') ? [] : ready.flatMap((d) => rect(this.houses.get(d.id)) ?? [])
      if (!all.length) return null
      const x = Math.min(...all.map((r) => r.x)), y = Math.min(...all.map((r) => r.y))
      return { x, y, w: Math.max(...all.map((r) => r.x + r.w)) - x, h: Math.max(...all.map((r) => r.y + r.h)) - y }
    } })
  }
  /** Экран уходит: рука больше ни на что не показывает. */
  leave() { this.guide.hide() }

  state(def: NodeDef, profile: ProfileState): State {
    if (profile.lit.includes(def.id)) return 'lit'
    return (!def.afterWin || profile.wins[def.afterWin] !== undefined) && def.needs.some((id) => profile.lit.includes(id)) ? 'open' : 'dark'
  }

  /** Хватает ли свечей хотя бы на один дом. */
  can(profile: ProfileState) { return OLD_CITY.some((d) => this.state(d, profile) === 'open' && d.cost <= profile.candles) }

  /** `quiet`: первый показ, без анимаций покупки. */
  update(profile: ProfileState, quiet = false) {
    if (quiet) this.hush()
    const fresh = quiet || !this.houses.size ? [] : profile.lit.filter((id) => !this.lit.has(id))
    this.drawStreets(profile, fresh)
    const must = this.must(profile)
    for (const def of OLD_CITY) {
      const state = this.state(def, profile), poor = def.cost > profile.candles, waits = !!must && state === 'open' && def.id !== must.id
      let el = this.houses.get(def.id)
      if (!el) { el = this.house(def); this.houses.set(def.id, el); this.map.append(el, this.labels.get(def.id)!) }
      const lights = fresh.includes(def.id)
      el.className = `home ${state}${poor && state === 'open' ? ' poor' : ''}${waits ? ' wait' : ''}${lights ? ' lights' : ''}`
      const label = this.labels.get(def.id)!
      label.className = `home-label ${state}${poor ? ' poor' : ''}${waits ? ' wait' : ''}`
      label.replaceChildren(...(state === 'open' ? [h('span', { class: 'home-price' }, icon('candle'), String(def.cost))] : []), ...(state === 'dark' ? [] : [h('span', { class: 'home-name' }, def.name)]))
      el.toggleAttribute('inert', state === 'dark' || waits)
      el.setAttribute('aria-label', state === 'dark' ? 'Тёмный дом' : `${def.name}. ${state === 'lit' ? 'Горит.' : `Цена ${def.cost}.`}`)
    }
    this.lit = new Set(profile.lit)
    if (this.candles.dataset.n === undefined || quiet) { this.candles.dataset.n = String(profile.candles); this.candles.textContent = num(profile.candles) } else countTo(this.candles, profile.candles, 500)
    const patch = (label: string, act: () => void) => h('button', { class: 'patch', type: 'button', onclick: act }, label), plate = (label: string, act: () => void, off = false) => h('button', { class: 'plate', type: 'button', disabled: off, onclick: act }, label)
    // Недоигранный забег ждёт на столе: большая кнопка возвращает к нему.
    this.bar.replaceChildren(patch('На заставку', this.go.title), patch('Настройки', this.go.settings), patch('Справочник', this.go.codex), ...(this.app.run ? [patch('Новая игра', this.go.play), plate('Продолжить', this.go.resume)] : [plate('Играть', this.go.play, !!must)]))
    this.hint.textContent = this.can(profile) ? 'Зажги дом, и он откроет новое.' : 'Свечи приносит каждая игра.'
    this.lead(profile)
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
    tip(el, () => (popOwner() === def.id ? null : { title: def.name, body: () => change(def), foot: this.why(def), avoid: '.home.open, .home.lit, .city-candles, .city-head h1, .city-bar' }), 90)
    return el
  }

  private why(def: NodeDef): string | undefined {
    if (this.state(def, this.app.profile) === 'lit') return 'Горит'
    const lack = def.cost - this.app.profile.candles
    return lack > 0 ? `Не хватает ${lack} ${plural(lack, 'свечи', 'свечей', 'свечей')}` : undefined
  }

  /** Дом загорелся и коротко говорит, что открыл: иначе о новой гильдии игрок узнаёт только на сборах. */
  private tell(def: NodeDef) {
    this.hush()
    // Листок с кнопкой ушёл, и мышь стоит над чужим домом: пусть он помолчит.
    hushTips()
    if (!this.app.profile.lit.includes(def.id)) return
    this.told.replaceChildren(h('span', { class: `told-pics${def.opens.combos ? ' rows' : ''}` }, openedPics(def)), h('b', null, openedSay(def)))
    // Листок стоит над домом, у верхнего ряда под его именем. С экрана он не выходит.
    const [x, y] = def.at, low = y < 150
    this.map.append(this.told)
    this.told.classList.toggle('low', low)
    Object.assign(this.told.style, { left: `${(x / W) * 100}%`, top: `${(y / H) * 100}%` })
    this.told.style.setProperty('--dx', '0px')
    const half = this.told.offsetWidth / 2, at = this.map.getBoundingClientRect().left + this.map.offsetWidth * (x / W)
    this.told.style.setProperty('--dx', `${Math.round(Math.max(0, half + 12 - at) - Math.max(0, at + half + 12 - innerWidth))}px`)
    this.told.classList.add('on')
    this.telling = window.setTimeout(() => this.hush(), TELL)
  }
  private hush() { clearTimeout(this.telling); this.told.classList.remove('on') }

  private open(def: NodeDef, el: HTMLElement) {
    this.hush()
    if (popOwner() === def.id) { closePop(); return }
    const { profile } = this.app, can = this.state(def, profile) === 'open' && def.cost <= profile.candles, why = this.why(def)
    showPop(el.getBoundingClientRect(), def.id, h('h3', null, def.name), change(def),
      can ? h('button', { class: 'plate', type: 'button', onclick: () => { closePop(); this.app.sendProfile({ type: 'lightNode', node: def.id }); this.tell(def) } }, 'Зажечь', h('span', { class: 'cost' }, icon('candle'), String(def.cost))) : h('p', { class: 'kind' }, why ?? ''))
  }
}
