import * as THREE from 'three'
import type { App } from '../app/contract.ts'
import type { Die, GameEvent, LaunchForecast, Pips, RunState } from '../core/types.ts'
import { settings } from '../app/settings.ts'
import { REFUSALS, WEAK_COMBOS } from '../content/index.ts'
import { burin, carve } from '../scene/burin.ts'
import { DIE, DieView, faceUp } from '../scene/die.ts'
import { COINS, CONFETTI, FLASH, GLINT, SPARKS, WAVE } from '../scene/faces.ts'
import { JOY, joyTime, tellJoy } from '../scene/feastplan.ts'
import { haloMap, light, rimOf, type Rim } from '../scene/frame.ts'
import { Fx } from '../scene/fx.ts'
import { ease, tween, wait } from '../scene/motion.ts'
import { HOLE, Nest } from '../scene/nest.ts'
import { CUT, TOSS, cutStep, tossTime, wasPips } from '../scene/remade.ts'
import { Stage } from '../scene/stage.ts'
import './tray.css'
import { h, num, plural } from './dom.ts'
import { dragRow, moved } from './drag.ts'
import { kinOf } from './account.ts'
import { copiesOf, type Copies } from './copies.ts'
import { faceOf } from './dieart.ts'
import { glyph } from './glyph.ts'
import { warmFeast } from './jackpot.ts'
import { PAINTS, combo, crest, dieKind, icon, master, paintDot, pip } from './look.ts'
import { lying, placesIn } from './lying.ts'
import { markChips, orderMarks, type OrderMark } from './marks.ts'
import type { OrderMove } from './order.ts'
import type { Origins } from './origins.ts'
import { partsOf, type Part } from './parts.ts'
import { sayNo } from './pop.ts'
import { meet, portrait } from './portrait.ts'
import { hideTip, tip, type Place, type Tip } from './tip.ts'
import { FACES, FACES_WHOM, describe } from './text.ts'
import { makerOf } from './who.ts'

/** Кубик в лотке: трёхмерный предмет и кнопка над ним. Кнопка ловит мышь и клавиатуру, предмет рисует холст. */
interface Seat {
  id: number
  die: Die
  face: number
  view: DieView
  /** Рамка кубика, который входит в комбинацию, и пятно света под ним. */
  rim: Rim
  halo: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  el: HTMLButtonElement
  tag: HTMLElement
  /** Полоска под кубиком: постоянная прибавка грани и помощники первого и последнего. */
  foot: HTMLElement
  /** Бирка на передней стенке: какой грань была и какой стала. `uncut`: кубик ещё показывает прежнюю, резец до него не дошёл. */
  recut: HTMLElement
  uncut: boolean
  /** Где предмет сейчас и куда едет: x и z по дну, y вверх, s размер. */
  at: { x: number; y: number; z: number; s: number }
  yaw: number
  /** Летит после броска: пружина его не трогает. */
  flying: boolean
  /** Уехал в город, место пустое. */
  away: boolean
  /** Входит в комбинацию прогноза. */
  lit: boolean
  /** В комбинацию не вошёл, а привезёт больше, чем кубик из неё: его кормит город. Такой не гаснет, и бирка у него золотая. */
  rich: boolean
  /** Чем обведён: настоящая комбинация золотом, Пара и Две пары тонко и бледно. Гаснет рамка тем же цветом, каким горела. */
  look: 'gold' | 'pale'
  /** Комбинация только что собралась, и очередь этого кубика вспыхнуть ещё не дошла. */
  waits: boolean
  /** Насколько рамка разгорелась и насколько кубик в тени: от 0 до 1. */
  glow: number
  dim: number
  /** Насколько покраснел: его место займёт новый кубик. */
  doom: number
  /** Подпрыгнул от радости: высота сверх обычной и поворот вокруг себя. */
  hop: number
  spin: number
  /** Что сейчас написано на бирке и под кубиком: не меняется, значит и трогать незачем. */
  note: string
  under: string
  worth: number
}

/** Копия выглядывает из-за спины своего кубика: такая же голубая и прозрачная, какой поедет по дороге. */
interface Shade {
  /** Кубик, с которого она снята: сменились его грани, и копия нужна новая. */
  of: Die
  view: DieView
  /** Свои материалы: см. shade(). */
  skin: readonly THREE.Material[]
  /** Копия тоже вошла в комбинацию: у неё своя рамка. */
  rim: Rim
  lit: boolean
  glow: number
  /** Полоска справа от кубика: бирка копии и сколько их. */
  el: HTMLElement
  tag: HTMLElement
  at: { x: number; y: number; z: number; s: number }
  /** Стоит на виду. Иначе прячется за спину кубика. */
  out: boolean
  /** Какая грань сверху и что написано на бирке. */
  face: string
  note: string
  worth: number
}
/** Раскладка ряда в пикселях: место кубика, полоска для копии справа от него и середины мест от середины ряда. Следом стоят пустые места: их ширина и середины. */
interface Plan { step: number; annex: number; low: boolean; at: readonly number[]; nest: number; free: readonly number[] }
/** Насколько пустое место уже занятого. Чем их больше, тем они теснее: важнее всего грани кубиков, которые уже лежат. */
const SPARE = [0, 0.82, 0.72, 0.62] as const
const NONE: ReadonlyMap<number, Copies> = new Map()

/** Во сколько раз темнеет кубик, который в комбинацию не вошёл. */
const SHADOW = new THREE.Color('#a89d96'), LIGHT = new THREE.Color('#ffffff'), LEAVING = new THREE.Color('#ff7a66'), mixed = new THREE.Color()
/** Шаг к цели. Совсем рядом, значит, пришли. */
const near = (now: number, to: number, speed: number) => (Math.abs(to - now) < 0.02 ? to : now + (to - now) * speed)

const TILT = (63 * Math.PI) / 180
const DIE_REM = 6
/** Место нового кубика, которого в лотке ещё нет: пока карту держат над лотком, ряд для него раздвигается. */
const GUEST = -1
/** О чём лоток спрашивает, когда в нём нет места. */
const SWAP = 'Лоток полон. Какой кубик заменить?'
/** Куда попал новый кубик, если отпустить его здесь: мимо лотка, на свободное место, на кубик с этим номером или между кубиками полного лотка. */
export type Berth = 'away' | 'room' | 'beside' | number

export class Tray {
  readonly el: HTMLElement
  /** Сюда кладут кнопки переброса и главного действия. */
  readonly bar = h('div', { class: 'tray-bar' })
  /** Кубики, отмеченные для переброса. */
  readonly chosen = new Set<number>()
  onChoice: () => void = () => {}

  private readonly app: App
  private readonly stage: Stage
  /** Искры резца и праздник редкой комбинации. */
  private readonly fx: Fx
  private readonly canvas = h('canvas', { class: 'tray-dice', 'aria-hidden': 'true' })
  private readonly row = h('div', { class: 'seats' })
  /** Просьба над лотком: выбрать кубик, который уступит место новому. */
  private readonly sign = h('div', { class: 'tray-ask', role: 'status' })
  /** Имя редкой комбинации над лотком. */
  private readonly cry = h('div', { class: 'tray-cry', 'aria-hidden': 'true' })
  /** Куда нести кубик, о котором говорит подсказка. */
  private readonly goalMark = h('div', { class: 'tray-goal', 'aria-hidden': 'true' })
  private leading: OrderMove | null = null
  private readonly seats = new Map<number, Seat>()
  private order: number[] = []
  private hovered: number | null = null
  private held: { id: number; x: number; y: number } | null = null
  private moving = false
  private perUnit = 1
  /** Пикселей в одном rem и ширина ряда. */
  private rem = 16
  private width = 0
  private size = 1
  /** Сколько мест в лотке, их углубления в сукне и подписи пустых. */
  private places = 0
  private readonly nests: Nest[] = []
  private holes: HTMLElement[] = []
  /** Сколько мест игрок уже знает. `fresh`: сколько последних купил только что, `opens`: они ещё не раскрылись. */
  private seen = { seed: '', places: 0, fresh: 0, opens: false }
  /** Мышь стоит на карте кубика: светится место, куда он ляжет. */
  private awaited = false
  /** Холст праздника уже заведён. */
  private ripe = false
  /** Чьи копии обещает прогноз. Пока кубики летят или едут, помним прошлые: ряд не дёргается. */
  private copies = NONE
  private readonly shades = new Map<number, Shade>()
  private plans = new WeakMap<readonly number[], Plan>()
  /** Кубики в воздухе: чья теперь копия, ещё не известно. */
  private rolling = false
  /** Прогноз последнего броска: после проигранного хода урока лоток показывает его снова. */
  private past: LaunchForecast | null = null
  /** Какая комбинация и на каких кубиках уже отпразднована. */
  private made = ''
  private readonly origins: Origins
  private asking: { done: (id: number | null) => void } | null = null
  /** Новый кубик везут мышью: где он сейчас и что будет, если его отпустить. */
  private guest: { at: Berth; full: boolean } | null = null
  /** Где мышь отпустила новый кубик: оттуда он и ляжет на своё место. */
  private dropped: { x: number; y: number } | null = null

  constructor(app: App, origins: Origins) {
    this.app = app
    this.origins = origins
    this.el = h('section', { class: 'tray', 'aria-label': 'Лоток с кубиками' },
      h('div', { class: 'tray-body' }), h('div', { class: 'tray-gate' }, icon('gate')), this.canvas, this.row, this.sign, this.cry, this.bar)
    this.row.append(this.goalMark)
    tip(this.el.querySelector<HTMLElement>('.tray-gate')!, () => ({ title: 'Очередь', text: 'Левый кубик едет первым. Перетащи их, чтобы поменять местами.' }))
    this.stage = new Stage(this.canvas, { background: null, fov: 20, ambient: 0.75, sun: { color: '#ffdca8', intensity: 3.1, position: [-4, 9, 4.2], area: 2.8, mapSize: 1024 } })
    this.fx = new Fx(this.stage)
    // Дно не спорит с рамкой: нижний край каймы уходит под него и всё равно виден.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 6).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5, color: '#120305', depthWrite: false }))
    floor.receiveShadow = true
    floor.renderOrder = -2
    // Дно чуть ниже кубиков: сквозь стеклянный кубик видно его нижнюю грань, на одной высоте они спорили бы.
    floor.position.y = -0.012
    this.stage.scene.add(floor)
    this.stage.onResize((_, height) => { this.frame(height); this.settle(true) })
    // Материалы копии, рамки и кубика в тени собираем заранее: иначе первая комбинация остановила бы кадр.
    window.setTimeout(() => {
      const faces = ([1, 2, 3, 4, 5, 6] as Pips[]).map((pips) => ({ pips, engraved: 0 })), [copy, dark] = [new DieView({ kind: 'bone', faces }, true), new DieView({ kind: 'bone', faces })], samples = new THREE.Group()
      dark.tint('#ffffff'); rimOf(dark); samples.add(copy.object, dark.object, burin())
      void this.stage.renderer.compileAsync(samples, this.stage.camera, this.stage.scene)
      this.fx.warm()
    }, 1500)
    // Постоянная прибавка пишется на грани шрифтом игры: когда он загрузится, рисуем такие кубики заново.
    void document.fonts.load('800 36px "Alegreya Sans"', '+0123456789').then(() => { for (const s of this.seats.values()) if (s.die.faces.some((f) => f.engraved)) this.remake(s) })
  }

  update(run: RunState | null, events: readonly GameEvent[]) {
    if (!run) return
    const rolled = events.find((e) => e.e === 'rolled')
    // Пустой список переброшенных значит первый бросок: падают все.
    const thrown = new Set(rolled ? (rolled.rerolled.length ? rolled.rerolled : rolled.dice.map((d) => d.die)) : [])
    const back = [...this.seats.values()].some((s) => s.away)
    const dice = lying(run)
    this.order = dice.map((t) => t.die)
    // Карта, на которой стояла мышь, могла уйти вместе с прошлым состоянием.
    this.awaited = false
    for (const [id, seat] of this.seats) if (!this.order.includes(id)) this.remove(seat)
    for (const t of dice) {
      const die = run.dice.find((d) => d.id === t.die)
      if (!die) continue
      let seat = this.seats.get(t.die)
      if (!seat) seat = this.make(die, t.face)
      else if (seat.die !== die && JSON.stringify(seat.die) !== JSON.stringify(die)) { seat.die = die; this.remake(seat) }
      seat.away = false
      if (seat.face !== t.face && !thrown.has(t.die)) { seat.face = t.face; seat.view.lay(t.face, seat.yaw) }
    }
    this.el.dataset.phase = run.phase
    this.furnish(run, events)
    this.letGo()
    if (rolled) this.chosen.clear()
    for (const id of this.chosen) if (!this.order.includes(id)) this.chosen.delete(id)
    this.settle(false)
    this.rolling = !!rolled
    if (rolled) this.app.lock(this.toss(rolled.dice.filter((d) => thrown.has(d.die)).map((d) => ({ id: d.die, face: d.face }))).then(() => this.paint()))
    else if (back) for (const seat of this.seats.values()) seat.at.s = 0.02
    this.paint()
  }

  /** Мест в лотке столько, сколько он держит. Купленное в лавке раскрывается, когда лоток снова на глазах, и подписано, пока не кончится ход. */
  private furnish(run: RunState, events: readonly GameEvent[]) {
    const { trayMax } = this.app.rules(), places = placesIn(run, trayMax), whole = Math.max(trayMax, run.dice.length), seen = this.seen, open = run.phase === 'build' || run.phase === 'tray'
    // Страницу открыли посреди лавки: место в ней уже куплено, а на лоток игрок ещё не смотрел.
    if (seen.seed !== run.seed) this.seen = { seed: run.seed, places: whole - Number(!!run.shop?.servicesUsed.includes('joiner')), fresh: 0, opens: false }
    if (events.some((e) => e.e === 'total')) this.seen.fresh = 0
    if (open && whole !== this.seen.places) {
      const more = whole - this.seen.places
      this.seen = { ...this.seen, places: whole, fresh: Math.max(0, more), opens: more > 0 && !settings.calm }
      // Экран лавки ещё гаснет: место раскрывается, когда лоток уже видно.
      if (this.seen.opens) void wait(this.stage, 0.5).then(() => { this.seen.opens = false; this.app.cue('slide'); this.wake() })
    }
    if (places !== this.places) { this.places = places; this.plans = new WeakMap() }
    // Семь кубиков: редкая комбинация уже возможна. Холст праздника заводим, пока на столе тихо.
    if (open && run.dice.length >= 7 && !run.lesson && !this.ripe) { this.ripe = true; window.setTimeout(() => warmFeast(null), 1500) }
    while (this.nests.length > places) this.nests.pop()!.dispose()
    while (this.nests.length < places) { const nest = new Nest(); this.nests.push(nest); this.stage.scene.add(nest.mesh) }
    const free = Math.max(0, places - this.order.length), fresh = Math.min(free, this.seen.fresh), key = `${free} ${fresh}`
    if (this.row.dataset.free === key) return
    this.row.dataset.free = key
    for (const hole of this.holes) hole.remove()
    this.holes = Array.from({ length: free }, (_, i) => {
      const isNew = i >= free - fresh, el = h('span', { class: `hole${isNew ? ` fresh${this.seen.opens ? ' opening' : ''}` : ''}` }, isNew && i === free - 1 && h('b', { class: 'rib fresh' }, fresh > 1 ? 'Новые места' : 'Новое место'))
      tip(el, () => (this.app.busy || this.guest ? null : { title: isNew ? 'Новое место' : 'Свободное место', text: 'Сюда ляжет ещё один кубик.' }))
      return el
    })
    this.row.prepend(...this.holes)
    this.row.setAttribute('aria-label', `Мест ${places}, свободно ${free}`)
  }

  /** Мышь на карте кубика: светится место, куда он ляжет. Лоток полон: показывать нечего. */
  expect(on: boolean) { if (on === this.awaited) return; this.awaited = on; this.placeButtons() }

  /** Кубик выехал в город: в лотке его больше нет до конца хода. */
  depart(die: number) {
    const seat = this.seats.get(die)
    if (!seat) return
    seat.away = true
    seat.el.classList.add('away')
    this.wake()
  }

  /** Сцена занята или свободна: прогнозы и выбор прячутся на время анимации. */
  busy(on: boolean) { if (!on) this.rolling = false; this.el.classList.toggle('busy', on); this.letGo(); this.paint() }

  /** Кубики больше не выбирают: рамка фокуса не должна висеть на них до следующего броска. */
  private letGo() {
    const now = document.activeElement
    if (this.app.run?.phase !== 'tray' && !this.asking && now instanceof HTMLElement && this.row.contains(now)) now.blur()
  }

  /** Снять выбор. false: снимать нечего. */
  cancel(): boolean {
    if (this.asking) { this.answer(null); return true }
    if (!this.chosen.size) return false
    this.chosen.clear(); this.paint(); this.onChoice()
    return true
  }

  /** Показать перенос: кубик и место, куда его нести, светятся. null: показывать нечего. */
  lead(move: OrderMove | null) {
    if (move?.die === this.leading?.die && move?.to === this.leading?.to) return
    this.leading = move
    for (const [id, seat] of this.seats) seat.el.classList.toggle('lead', move?.die === id)
    this.placeButtons()
  }
  /** Место кубика в лотке: рядом с ним встаёт подсказка о переносе. */
  seat(die: number): HTMLElement | null { return this.seats.get(die)?.el ?? null }
  /** Место в ряду под этим номером: сюда ведёт рука, и сюда же ляжет отпущенный кубик. */
  slot(i: number): Place | null {
    const plan = this.plan(this.order), r = this.row.getBoundingClientRect(), mid = plan.at[i], w = plan.step * 0.98
    return mid === undefined || !r.width ? null : { x: r.left + r.width / 2 + mid - w / 2, y: r.top + 2.9 * this.rem, w, h: 7.9 * this.rem }
  }

  /** Стрелки водят фокус по кубикам, Enter выбирает, Shift со стрелкой двигает кубик в очереди. */
  focusBy(step: number) {
    const now = this.order.findIndex((id) => this.seats.get(id)?.el === document.activeElement), n = this.order.length
    this.seats.get(this.order[now < 0 ? (step > 0 ? 0 : n - 1) : (now + step + n) % n]!)?.el.focus({ focusVisible: true } as FocusOptions)
  }

  /** Попросить игрока выбрать кубик: его заменят. null: передумал. */
  ask(): Promise<number | null> {
    this.answer(null)
    this.chosen.clear()
    return new Promise((done) => { this.asking = { done }; this.paint(); this.wake() })
  }

  /**
   * Новый кубик держат мышью в этой точке окна. Есть место: ряд раздвигается и показывает, куда он ляжет. Лоток полон: краснеет тот, кого он заменит.
   * null: его отпустили или унесли. Возвращает, куда он попал бы сейчас.
   */
  welcome(at: { x: number; y: number } | null, full = false): Berth {
    const berth = at ? this.berth(at, full) : 'away', was = this.guest
    this.guest = at ? { at: berth, full } : null
    if (was?.at === this.guest?.at && !was === !this.guest) return berth
    this.preview = berth === 'room' ? [...this.order, GUEST] : null
    this.settle(false); this.paint()
    return berth
  }
  private berth({ x, y }: { x: number; y: number }, full: boolean): Berth {
    const box = this.el.getBoundingClientRect(), edge = this.rem
    if (x < box.left - edge || x > box.right + edge || y < box.top - edge * 2 || y > box.bottom + edge) return 'away'
    if (!full) return 'room'
    for (const [id, seat] of this.seats) { const r = seat.el.getBoundingClientRect(); if (x >= r.left && x <= r.right && y >= r.top - edge * 2) return id }
    return 'beside'
  }
  /** Кубик отпустили здесь: он ляжет на своё место прямо из-под мыши, а не вырастет на нём. */
  drop(at: { x: number; y: number }, send: () => boolean): boolean {
    this.dropped = at
    const ok = send()
    this.dropped = null
    return ok
  }
  /** Кто сейчас уступает место: над ним держат новый кубик, или на него навели, когда лоток спросил. */
  private get leaving(): number | null { return typeof this.guest?.at === 'number' ? this.guest.at : this.asking ? this.hovered : null }
  private answer(id: number | null) {
    const ask = this.asking
    if (!ask) return
    this.asking = null
    ask.done(id)
    this.paint()
  }

  // ───────── Кубики ─────────
  /** Новый трёхмерный кубик. Прозрачные не принимают тень: на тонкой стенке она ложится полосами. */
  private cast(die: Die): DieView {
    const view = new DieView(die)
    if (die.kind === 'glass' || die.kind === 'ice') view.object.traverse((o) => { o.receiveShadow = false })
    return view
  }

  private make(die: Die, face: number): Seat {
    const tag = h('span', { class: 'tag' }), foot = h('span', { class: 'seat-foot' }), recut = h('span', { class: 'recut' })
    const el = h('button', { class: 'seat', type: 'button', 'data-die': die.id }, tag, h('span', { class: 'mark' }, icon('reroll')), recut, foot, h('span', { class: 'free' }))
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: haloMap(), transparent: true, opacity: 0, depthWrite: false })), view = this.cast(die)
    const seat: Seat = { id: die.id, die, face, view, rim: rimOf(view), halo, el, tag, foot, recut, uncut: false, at: { x: 0, y: 0, z: 0, s: 0.02 }, yaw: ((die.id * 37) % 11 - 5) * 0.022, flying: false, away: false, lit: false, rich: false, look: 'gold', waits: false, glow: 0, dim: 0, doom: 0, hop: 0, spin: 0, note: '', under: '', worth: 0 }
    seat.view.lay(face, seat.yaw)
    if (this.dropped) { const c = this.canvas.getBoundingClientRect(); Object.assign(seat.at, { x: (this.dropped.x - c.left - c.width / 2) / this.perUnit, y: 0.55, s: this.size * 1.08 }) }
    this.seats.set(die.id, seat)
    this.stage.scene.add(halo, seat.view.object)
    this.row.append(el)
    const slot = () => this.order.indexOf(seat.id)
    dragRow(el, slot, {
      count: () => this.order.length,
      center: (i) => { const r = this.row.getBoundingClientRect(); return r.left + r.width / 2 + this.plan(this.order).at[i]! },
      ready: () => !this.app.busy && !this.asking && this.app.run?.phase === 'tray',
      click: () => this.toggle(seat),
      start: () => { hideTip(); this.held = { id: seat.id, x: seat.at.x, y: 0 }; el.classList.add('held'); this.el.classList.add('dragging') },
      move: (from, dx, dy, to) => {
        this.held = { id: seat.id, x: this.slotX(this.order, from) + dx / this.perUnit, y: Math.max(-0.1, -dy / this.perUnit) }
        this.preview = moved(this.order, from, to)
        this.wake()
      },
      end: (from, to) => {
        this.held = null; this.preview = null
        el.classList.remove('held'); this.el.classList.remove('dragging')
        if (from !== to) { this.order = moved(this.order, from, to); if (!this.app.send({ type: 'order', dice: this.order })) this.order = this.app.run!.tray.map((t) => t.die) }
        this.wake()
        el.focus({ preventScroll: true })
      },
    })
    el.addEventListener('pointerenter', () => { this.hovered = seat.id; this.wake() })
    el.addEventListener('pointerleave', () => { if (this.hovered === seat.id) this.hovered = null; this.wake() })
    tip(el, () => (this.held || this.app.busy ? null : dieTip(seat.die, seat.face)), 650)
    // Бирка раскладывает своё число на прибавки. У кубика, которому перерисуют грань, она говорит и кто это сделает, а сам дом в это время светится в городе.
    tip(tag, () => this.tagTip(seat), 220)
    tag.addEventListener('pointerenter', () => { const house = this.turns(seat.id).findLast((x) => x.building !== null)?.building; if (house !== undefined && house !== null) this.app.hover({ building: house }) })
    tag.addEventListener('pointerleave', () => this.app.hover(null))
    tip(recut, () => { const was = wasPips(seat.die, seat.face); return was && { title: 'Переделанная грань', text: `Выпала ${FACES[was]}, а кубик показывает ${FACES_WHOM[seat.die.faces[seat.face]!.pips]}. Так будет до конца игры.` } }, 120)
    return seat
  }

  private remake(seat: Seat) {
    const old = seat.view
    seat.view = this.cast(seat.die)
    seat.rim = rimOf(seat.view, seat.rim.paint)
    this.shine(seat)
    seat.view.object.position.copy(old.object.position)
    seat.view.object.scale.copy(old.object.scale)
    seat.view.lay(seat.face, seat.yaw)
    this.stage.scene.add(seat.view.object)
    old.dispose()
    this.stage.invalidate()
  }

  private remove(seat: Seat) { this.forget(seat.id); this.seats.delete(seat.id); seat.view.dispose(); seat.rim.paint.dispose(); seat.halo.removeFromParent(); seat.halo.geometry.dispose(); seat.halo.material.dispose(); seat.el.remove(); this.stage.invalidate() }

  /** Есть чем перебросить эти кубики: переброс в запасе или свой бесплатный, если кубик один. */
  canReroll(dice: readonly number[]): boolean {
    const run = this.app.run
    return !!run && (run.rerollsLeft > 0 || (dice.length === 1 && (run.tray.find((t) => t.die === dice[0])?.freeRerollsLeft ?? 0) > 0))
  }

  private toggle(seat: Seat) {
    if (this.asking) { this.answer(seat.id); return }
    if (this.app.busy || this.app.run?.phase !== 'tray') return
    if (!this.chosen.delete(seat.id)) {
      if (!this.app.run.rerollsLeft && !this.canReroll([seat.id])) { sayNo(REFUSALS.noRerolls); return }
      this.chosen.add(seat.id)
    }
    this.paint(); this.wake(); this.onChoice()
  }

  // ───────── Места и движение ─────────
  private preview: number[] | null = null

  private frame(height: number) {
    this.rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    this.width = this.row.clientWidth
    this.plans = new WeakMap()
    this.perUnit = (DIE_REM * this.rem) / DIE
    const cam = this.stage.camera, dist = height / (2 * Math.tan((cam.fov * Math.PI) / 360) * this.perUnit)
    cam.position.set(0, DIE / 2 + dist * Math.sin(TILT), dist * Math.cos(TILT))
    cam.lookAt(0, DIE / 2, 0)
    cam.near = dist / 3; cam.far = dist * 2
    cam.updateProjectionMatrix()
  }

  /**
   * Раскладка ряда. Справа от кубика с копией есть полоска: там видна сама копия и стоит её бирка. В конце ряда пустые места.
   * Если бирка из-за этого слишком теснит кубики, она уходит строкой ниже, а копия и пустые места ужимаются раньше, чем они.
   */
  private plan(list: readonly number[]): Plan {
    const old = this.plans.get(list)
    if (old) return old
    const n = Math.max(1, list.length), spare = Math.max(0, this.places - n), k = SPARE[Math.min(spare, 3)]!
    const owners = list.filter((id) => this.copies.has(id)), c = owners.length, full = DIE * 1.3 * this.perUnit, bare = Math.min(this.width / (n + k * spare), full)
    let step = bare, annex = 0, low = false, nest = bare * k
    if (c) {
      const signs = Math.max(...owners.map((id) => String(this.copies.get(id)!.pays).length))
      annex = Math.max(3.4, signs * (signs > 3 ? 0.84 : 0.92) + 1) * this.rem
      step = Math.min((this.width - annex * c) / (n + k * spare), full)
      nest = step * k
      low = step < bare * 0.82
      if (low) {
        nest = Math.min(bare * k, 3.4 * this.rem)
        annex = Math.min(3.4 * this.rem, Math.max(1.2 * this.rem, (this.width - bare * 0.86 * n - nest * spare) / c))
        step = Math.min((this.width - annex * c - nest * spare) / n, full)
      }
    }
    let x = -(step * n + annex * c + nest * spare) / 2
    const at = list.map((id) => { const mid = x + step / 2; x += step + (this.copies.has(id) ? annex : 0); return mid })
    const plan: Plan = { step, annex, low, at, nest, free: Array.from({ length: spare }, (_, i) => x + nest * (i + 0.5)) }
    this.plans.set(list, plan)
    return plan
  }
  /** Насколько середина ряда смещена от середины холста. */
  private get shift() { return this.row.offsetLeft + this.row.clientWidth / 2 - (this.canvas.offsetLeft + this.canvas.clientWidth / 2) }
  /** То же место в клетках сцены: ноль посередине холста. */
  private slotX(list: readonly number[], i: number): number {
    const plan = this.plan(list)
    this.size = Math.min(1, plan.step / (DIE * 1.2 * this.perUnit))
    return (this.shift + plan.at[i]!) / this.perUnit
  }

  /** Где углубление этого места и какого оно размера. Под кубиком оно по кубику, пустое по своей ширине, а новое сначала закрыто. */
  private hollow(i: number): { x: number; s: number } {
    const list = this.preview ?? this.order
    if (i < list.length) return { x: this.slotX(list, i), s: this.size }
    const plan = this.plan(list), x = (this.shift + plan.free[i - list.length]!) / this.perUnit
    return { x, s: this.seen.opens && i >= this.places - this.seen.fresh ? 0 : Math.min(this.size, (plan.nest - 0.55 * this.rem) / (HOLE * this.perUnit)) }
  }

  private goal(seat: Seat) {
    const list = this.preview ?? this.order, i = list.indexOf(seat.id), x = this.slotX(list, i), k = this.size
    if (seat.away) return { x: x - 0.5, y: 0.9, z: 0, s: 0.001 }
    if (this.held?.id === seat.id) return { x: this.held.x, y: 0.3, z: -Math.min(0.1, Math.max(0, this.held.y) * 0.9), s: k * 1.08 }
    const chosen = this.chosen.has(seat.id), hot = this.hovered === seat.id && !this.app.busy
    return { x, y: chosen ? 0.24 : hot ? 0.07 : 0, z: chosen ? 0.05 : 0, s: k * (chosen ? 1.04 : 1) }
  }

  /** Куда едет копия: из-за спины кубика вправо, к тому, перед кем она поедет. Спрятана: ушла за спину и сжалась. */
  private aside(id: number, shade: Shade) {
    const seat = this.seats.get(id)!, { x, y, z } = seat.at, k = this.size
    if (!shade.out || seat.away) return { x, y: y * 0.6, z: z - 0.05, s: 0.001 }
    const plan = this.plan(this.preview ?? this.order), small = k * (plan.low ? 0.8 : 0.86)
    const edge = (plan.step / 2 + plan.annex - 0.3 * this.rem) / this.perUnit - (DIE / 2) * small
    // В тесном ряду сбоку места мало, зато его много сверху: копия стоит дальше и выглядывает ещё и поверх кубика.
    return { x: x + Math.min(edge, DIE * 0.74 * k), y: y * 0.6, z: z - DIE * (plan.low ? 0.42 : 0.2) * k, s: small }
  }

  /** Поставить кнопки на места. instant: сразу и без пружины, например после смены размера окна. */
  private settle(instant: boolean) {
    const list = this.preview ?? this.order, { step, low } = this.plan(list)
    // Насколько мелко писать на бирках, решает место, а не число кубиков.
    this.el.classList.toggle('many', step < 6.4 * this.rem)
    this.el.classList.toggle('tight', step < 5.2 * this.rem)
    this.el.classList.toggle('low', low)
    list.forEach((id) => {
      const seat = this.seats.get(id)
      if (!seat) return
      seat.el.style.setProperty('--seat', `${Math.round(step)}px`)
      if (instant) { const g = this.goal(seat); Object.assign(seat.at, g); this.put(seat) }
    })
    if (instant) for (const [id, shade] of this.shades) { Object.assign(shade.at, this.aside(id, shade)); this.putShade(shade) }
    this.nests.forEach((nest, i) => {
      nest.show(i < list.length ? 'under' : i >= this.places - this.seen.fresh ? 'fresh' : 'free')
      const g = this.hollow(i)
      // Место, которого только что не было, вырастает там, где встанет.
      if (instant || !nest.size) nest.x = g.x
      if (instant) nest.size = g.s
      nest.put()
    })
    this.placeButtons()
    this.wake()
  }

  private put(seat: Seat) {
    const o = seat.view.object
    o.position.set(seat.at.x, seat.at.y + seat.hop + (DIE / 2) * seat.at.s, seat.at.z)
    o.scale.setScalar(seat.at.s)
    // Чем выше кубик, тем слабее свет под ним: иначе на сукне остаётся жёлтая плашка.
    const shine = seat.look === 'gold' ? seat.glow * 0.9 * Math.max(0.2, 1 - (seat.at.y + seat.hop) * 3.4) : 0
    // Сросшийся кубик шире и ниже остальных, и свет под ним такой же.
    const joined = seat.die.kind === 'double'
    seat.halo.position.set(seat.at.x, -0.008, seat.at.z + (joined ? -0.05 : 0.03)); seat.halo.scale.set(joined ? 1.3 : 1, 1, joined ? 0.6 : 1)
    seat.halo.material.opacity = shine; seat.halo.visible = shine > 0.01
  }
  /** Рамка кубика и тень на нём. */
  private shine({ look, rim, glow, dim, doom, view }: Seat) {
    light(rim, doom > 0 ? 'red' : look, Math.max(glow, doom))
    if (doom > 0) view.tint(`#${mixed.copy(LIGHT).lerp(LEAVING, doom).getHexString()}`)
    else if (dim > 0) view.tint(`#${mixed.copy(LIGHT).lerp(SHADOW, dim).getHexString()}`)
    else view.paint([])
  }
  private putShade({ view, at }: Shade) {
    view.object.visible = at.s > 0.02
    view.object.position.set(at.x, at.y + (DIE / 2) * at.s, at.z)
    view.object.scale.setScalar(at.s)
  }

  private wake() {
    if (this.preview || this.held) this.placeButtons()
    if (this.moving) return
    this.moving = true
    this.stage.animate((dt) => {
      const k = settings.calm ? 1 : 1 - Math.exp(-dt * 17)
      let far = 0
      const gold = !this.app.busy && [...this.seats.values()].some((s) => s.lit && s.look === 'gold'), leaving = this.leaving
      for (const seat of this.seats.values()) {
        const glow = Number(seat.lit && !seat.waits && !this.app.busy), dim = Number(gold && !seat.lit && !seat.rich), doom = Number(seat.id === leaving)
        if (seat.glow !== glow || seat.dim !== dim || seat.doom !== doom) {
          seat.glow = near(seat.glow, glow, k); seat.dim = near(seat.dim, dim, k * 0.6); seat.doom = near(seat.doom, doom, k); far = 1
          this.shine(seat)
        }
        if (seat.flying) continue
        const g = this.goal(seat), a = seat.at
        for (const p of ['x', 'y', 'z', 's'] as const) { const d = g[p] - a[p]; far = Math.max(far, Math.abs(d)); a[p] += d * k }
        // Взятый и выбранный кубик чуть наклоняется к игроку: видно, что он уже не лежит.
        seat.view.object.quaternion.copy(faceUp(seat.face, seat.yaw + seat.spin + (g.x - a.x) * -0.5)).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.min(0.24, a.y * 0.75)))
        this.put(seat)
      }
      this.nests.forEach((nest, i) => { const g = this.hollow(i); far = Math.max(far, Math.abs(g.x - nest.x), Math.abs(g.s - nest.size)); nest.x += (g.x - nest.x) * k; nest.size += (g.s - nest.size) * k; nest.put() })
      // Копия идёт за своим кубиком чуть медленнее его самого: видно, что она при нём.
      const lag = settings.calm ? 1 : 1 - Math.exp(-dt * 12)
      for (const [id, shade] of this.shades) {
        const g = this.aside(id, shade), a = shade.at
        for (const p of ['x', 'y', 'z', 's'] as const) { const d = g[p] - a[p]; far = Math.max(far, Math.abs(d)); a[p] += d * lag }
        const glow = Number(shade.lit && shade.out && !this.app.busy)
        if (shade.glow !== glow) {
          shade.glow = near(shade.glow, glow, k); far = 1
          light(shade.rim, 'gold', shade.glow)
          // Копия стоит за спиной кубика и его рамку не закрывает. Со своей рамкой она уже предмет как предмет.
          for (const m of shade.skin) m.depthWrite = shade.glow > 0
        }
        this.putShade(shade)
      }
      if (far > 0.0008) return
      this.moving = false
      return false
    })
  }
  private placeButtons() {
    const list = this.preview ?? this.order, plan = this.plan(list)
    list.forEach((id, i) => {
      const x = this.held?.id === id ? this.held.x * this.perUnit - this.shift : plan.at[i]!, shade = this.shades.get(id)?.el.style
      this.seats.get(id)?.el.style.setProperty('--x', `${Math.round(x)}px`)
      shade?.setProperty('--x', `${Math.round(x + (plan.step + plan.annex) / 2)}px`); shade?.setProperty('--annex', `${Math.round(plan.annex)}px`)
    })
    this.holes.forEach((hole, i) => { const x = plan.free[i]; hole.classList.toggle('hide', x === undefined); if (x !== undefined) { hole.style.setProperty('--x', `${Math.round(x)}px`); hole.style.setProperty('--nest', `${Math.round(plan.nest)}px`) } })
    // Рамка стоит вокруг самого места: где она, туда кубик и ляжет.
    const to = list.includes(GUEST) ? list.length - 1 : this.leading?.to, empty = to === undefined && this.awaited ? plan.free[0] : undefined, mid = to === undefined ? empty : plan.at[to]
    this.goalMark.classList.toggle('on', mid !== undefined && !this.app.busy)
    if (mid !== undefined) { this.goalMark.style.setProperty('--x', `${Math.round(mid)}px`); this.goalMark.style.width = `${Math.round((empty === undefined ? plan.step : plan.nest) * 0.98)}px` }
  }

  /**
   * Бросок. Кубики взлетают с закруткой, ударяются о дно чуть в стороне, дважды подскакивают и перекатываются на своё место
   * выпавшей гранью вверх. Все летят в одну сторону, поэтому не проходят друг сквозь друга.
   * Брошен каждый, даже если грань выпала та же: иначе кажется, что переброс пропал.
   */
  private async toss(rolled: readonly { id: number; face: number }[]) {
    const pace = Math.max(1, settings.speed * 0.75), cuts = rolled.flatMap(({ id, face }) => { const seat = this.seats.get(id), was = seat && wasPips(seat.die, face); return was ? [{ seat, face, was }] : [] })
    // Выпала переделанная грань: кубик падает прежней, потом по ней проходит резец.
    for (const { seat, face, was } of cuts) { seat.uncut = true; seat.view.show(face, was) }
    const LAND = 0.44, drift = -(0.4 + Math.random() * 0.14), object = (seat: Seat) => seat.view.object
    const flights = rolled.map(({ id, face }, i) => {
      const seat = this.seats.get(id)
      if (!seat) return Promise.resolve()
      seat.face = face
      seat.yaw = (Math.random() - 0.5) * 0.3
      const end = faceUp(face, seat.yaw)
      seat.flying = true
      // Пятно света осталось бы на сукне жёлтой плашкой: пока кубик в воздухе, его нет.
      seat.halo.visible = false
      const g = this.goal(seat), from = { ...seat.at }, start = object(seat).quaternion.clone()
      // Спокойный вид: без полёта, но кубик всё равно подпрыгивает и поворачивается.
      if (settings.calm) return tween(this.stage, 0.36, (k) => {
        Object.assign(seat.at, g, { y: from.y * (1 - k), z: from.z * (1 - k), s: this.size })
        seat.hop = Math.sin(Math.PI * k) * 0.2
        this.put(seat); object(seat).quaternion.copy(faceUp(face, seat.yaw + (1 - k) * 0.9))
      }, ease.linear).then(() => { seat.flying = false; seat.hop = 0; this.put(seat) })
      const side = (drift + (Math.random() - 0.5) * 0.1) * this.size, deep = (Math.random() - 0.62) * 0.2, high = 0.72 + Math.random() * 0.3
      // В воздухе кубик крутится как попало, на дне катится вправо: ось лежит поперёк пути.
      const wild = new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.7, Math.random() - 0.5).normalize(), air = Math.PI * (2.2 + Math.random() * 1.2)
      const across = new THREE.Vector3(0, 0, 1), roll = Math.PI, a = new THREE.Quaternion(), b = new THREE.Quaternion(), m = new THREE.Matrix4()
      const time = TOSS.fly + i * TOSS.next + Math.random() * TOSS.spare
      let hit = false
      return tween(this.stage, time / pace, (k) => {
        const up = Math.min(1, k / LAND), down = Math.max(0, (k - LAND) / (1 - LAND)), slide = 1 - (1 - down) ** 1.8
        if (k >= LAND && !hit) { hit = true; if (i === 0) this.thud() }
        // Высокая дуга, два подскока, дальше только перекат.
        const [t0, t1, top] = k < LAND ? [0, LAND, high] : k < 0.68 ? [LAND, 0.68, 0.17] : [0.68, 0.82, 0.045], u = Math.min(1, (k - t0) / (t1 - t0))
        a.setFromAxisAngle(wild, air * (1 - up)); b.setFromAxisAngle(across, roll * (1 - slide))
        object(seat).quaternion.copy(a.multiply(b).multiply(end))
        if (k < 0.1) object(seat).quaternion.slerpQuaternions(start, object(seat).quaternion.clone(), k / 0.1)
        // Кубик касается дна самым нижним углом, как бы он ни повернулся.
        const e = m.makeRotationFromQuaternion(object(seat).quaternion).elements, reach = (Math.abs(e[1]!) + Math.abs(e[5]!) + Math.abs(e[9]!)) * (DIE / 2) * this.size
        const out = k < LAND ? ease.out(up) : 1 - slide
        object(seat).position.set((k < LAND ? from.x : g.x) + side * out, reach + 4 * top * u * (1 - u) + from.y * (1 - up), from.z * (1 - up) + deep * out)
        object(seat).scale.setScalar(from.s + (this.size - from.s) * Math.min(1, k * 6))
      }, ease.linear).then(() => { seat.flying = false; Object.assign(seat.at, g, { y: 0, z: 0, s: this.size }); object(seat).quaternion.copy(end); this.put(seat) })
    })
    this.wake()
    await Promise.all([...flights, ...cuts.map(async ({ seat, face }, i) => {
      if (settings.calm) await flights[0]
      else {
        await wait(this.stage, (tossTime(rolled.length) + CUT.hold + i * cutStep(cuts.length)) / pace)
        const { view } = seat
        await carve(this.stage, this.fx, view, face, face, CUT.cut / pace, this.size, () => seat.view !== view)
      }
      seat.view.show(face, seat.die.faces[face]!.pips, face)
      seat.uncut = false
      this.tell(seat)
      this.stage.invalidate()
    })])
    this.wake()
  }

  /** Бирка на кубике с переделанной гранью: какой она была и какой стала. Стоит до самого запуска. */
  private tell(seat: Seat) {
    const was = this.app.run?.phase === 'tray' ? wasPips(seat.die, seat.face) : null, key = was ? `${was} ${seat.die.faces[seat.face]!.pips}` : ''
    if (was && seat.recut.dataset.key !== key) seat.recut.replaceChildren(pip(was), h('i', { class: 'turn' }), faceOf(seat.die, seat.face, true))
    seat.recut.dataset.key = key
    // Кубики едут: стол пуст, и бирке держаться не на чем.
    seat.recut.classList.toggle('on', !!was && !seat.uncut && !seat.away && (!this.app.busy || this.rolling))
  }

  /** Редкая комбинация: волна вдвое быстрее, каждый кубик ещё и кружится, а в конце из лотка бьют монеты и над ним встаёт её имя. */
  private exult(seats: readonly Seat[], name: string, big: boolean) {
    for (const seat of seats) seat.waits = true
    tellJoy(seats.length, big)
    seats.forEach((seat, i) => window.setTimeout(() => {
      seat.waits = false
      this.wake()
      if (!seat.lit || this.app.busy) return
      void tween(this.stage, 0.42, (k) => { seat.hop = Math.sin(Math.PI * k) * 0.36; seat.spin = (1 - (1 - k) ** 2) * Math.PI * 2; seat.view.object.quaternion.copy(faceUp(seat.face, seat.yaw + seat.spin)); this.put(seat) }, ease.linear)
        .then(() => { seat.hop = seat.spin = 0; this.put(seat); this.stage.invalidate() })
    }, (JOY.from + i * JOY.hop) * 1000))
    window.setTimeout(() => {
      // Игрок уже запустил кубики: праздновать будет казна.
      if (this.app.busy || !seats.some((s) => s.lit)) return
      const { fx } = this, wide = Math.max(...seats.map((s) => Math.abs(s.at.x))), n = (k: number) => Math.round(k * (big ? 1 : 0.5)), at = new THREE.Vector3(), up = new THREE.Vector3(0, 1.5, 0.1)
      for (const s of [-0.7, 0, 0.7]) { at.set(s * wide, 0.2, -0.1); fx.burst({ ...COINS, size: 0.13 }, n(9), at, up, 0, 0.95); fx.burst(SPARKS, n(9), at, up, 0, 0.9); if (big) fx.burst(CONFETTI, 9, at, up, 0, 0.9) }
      for (const seat of seats) { fx.burst({ ...GLINT, colors: ['#fff2c4', '#ffd76a'] }, 1, at.set(seat.at.x, 0.45, seat.at.z)); fx.burst({ ...WAVE, size: 0.36, grow: 2 }, 1, at.set(seat.at.x, 0.01, seat.at.z)) }
      fx.burst({ ...FLASH, size: 1.6, alpha: 0.5 }, 1, at.set(0, 0.2, 0))
      this.cry.textContent = `${name}!`
      for (const el of [this.el, this.cry]) { el.classList.remove('rare'); void el.offsetWidth; el.classList.add('rare') }
    }, joyTime(seats.length) * 1000)
  }

  /** Комбинация сложилась: слева направо каждый её кубик подпрыгивает, и вокруг него вспыхивает рамка. */
  private cheer(rare?: { name: string; big: boolean }) {
    if (settings.calm) return
    const seats = this.order.map((id) => this.seats.get(id)!).filter((s) => s?.lit && s.look === 'gold')
    if (rare && seats.length) { this.exult(seats, rare.name, rare.big); return }
    for (const seat of seats) seat.waits = true
    seats.forEach((seat, i) => window.setTimeout(() => {
      seat.waits = false
      this.wake()
      if (seat.lit && !this.app.busy) void tween(this.stage, 0.34, (k) => { seat.hop = Math.sin(Math.PI * k) * 0.21; this.put(seat) }, ease.linear).then(() => { seat.hop = 0; this.put(seat) })
    }, 90 + i * 115))
  }

  /** Из чего сложилось число на бирке: точки грани и каждый дом по пути. Кубик не доедет: почему. */
  private tagTip(seat: Seat): Tip | null {
    const run = this.app.run, guess = run?.phase === 'tray' && !this.held && !this.app.busy && !this.app.rules().hideForecast ? this.app.forecast() : null
    if (!run || !guess) return null
    const fate = guess.runners.find((r) => r.die === seat.id)
    if (fate?.fate !== 'arrived') return { title: this.fateWords(seat.die.faces[seat.face]!.pips, guess, fate) }
    return { title: `Кубик привезёт ${num(fate.points)}`, sign: 'points', body: () => rowOfParts(partsOf(run, guess, [fate.runner])), text: [...this.turns(seat.id).map((x) => x.text), ...(fate.points > 0 && !fate.pays ? ['Казна их не зачтёт.'] : [])].join('\n') || undefined }
  }

  private thud() {
    this.el.classList.remove('thud')
    void this.el.offsetWidth
    this.el.classList.add('thud')
  }

  /** Кто и во что перерисует этот кубик по дороге: по одной фразе на каждую перемену грани. */
  private turns(die: number): { text: string; building: number | null }[] {
    const run = this.app.run, guess = run?.phase === 'tray' && !this.app.busy && !this.app.rules().hideForecast ? this.app.forecast() : null
    const runner = guess?.runners.find((r) => r.die === die)?.runner
    if (!run || !guess || runner === undefined) return []
    const kinds = new Map(guess.events.flatMap((e) => (e.e === 'depart' || e.e === 'twin' ? [[e.runner, e.kind] as const] : [])))
    return guess.events.flatMap((e) => {
      if (e.e !== 'face' || e.runner !== runner) return []
      const { name } = makerOf(run, e.source, (r) => kinds.get(r) ?? 'bone')
      return [{ text: `${name} ${kinOf(name) === 'pl' ? 'превратят' : 'превратит'} ${FACES_WHOM[e.from]} в ${FACES_WHOM[e.to]}.`, building: e.source.by === 'building' ? e.source.id : null }]
    })
  }

  // ───────── Копии ─────────

  /** Прогноз сменился: у каждого скопированного кубика за спиной стоит копия, у остальных никого. */
  private stand(copies: ReadonlyMap<number, Copies>, shown: boolean) {
    const moved = copies !== this.copies
    if (moved) { this.copies = copies; this.plans = new WeakMap() }
    for (const [id, own] of copies) {
      const seat = this.seats.get(id)
      if (!seat) continue
      if (this.shades.get(id)?.of !== seat.die) this.forget(id)
      const shade = this.shades.get(id) ?? this.shade(seat), face = `${seat.face} ${own.pips} ${seat.yaw}`
      if (face !== shade.face) { shade.face = face; shade.view.reset(); shade.view.lay(seat.face, seat.yaw); shade.view.show(seat.face, own.pips, seat.face) }
    }
    for (const [id, shade] of this.shades) {
      shade.out = shown && copies.has(id)
      shade.el.classList.toggle('on', shade.out)
      if (!shade.out) shade.tag.classList.add('none')
    }
    if (moved) this.settle(false)
  }

  private shade(seat: Seat): Shade {
    const view = new DieView(seat.die, true), tag = h('span', { class: 'tag copy' }), el = h('span', { class: 'twin', 'data-die': seat.id }, tag, h('i', { class: 'twin-count' }))
    // Тень самого кубика падает как раз на неё и погасила бы голубой свет. Глубину она не пишет, поэтому рамка кубика видна и поверх неё.
    const skin = (view.object.children as THREE.Mesh<THREE.BufferGeometry, THREE.Material>[]).map((o) => {
      const { onBeforeCompile, customProgramCacheKey } = o.material
      o.receiveShadow = false
      return (o.material = Object.assign(o.material.clone(), { onBeforeCompile, customProgramCacheKey, depthWrite: false }))
    })
    const shade: Shade = { of: seat.die, view, skin, rim: rimOf(view), lit: false, glow: 0, el, tag, at: { ...seat.at, z: seat.at.z - 0.05, s: 0.001 }, out: false, face: '', note: '', worth: 0 }
    this.shades.set(seat.id, shade)
    this.stage.scene.add(view.object)
    this.putShade(shade)
    this.row.append(el)
    tip(el, () => this.shadeTip(seat.id), 160)
    return shade
  }
  private forget(id: number) { const shade = this.shades.get(id); if (!shade) return; this.shades.delete(id); for (const m of [...shade.skin, shade.rim.paint]) m.dispose(); shade.view.dispose(); shade.el.remove(); this.stage.invalidate() }

  /** Бирка копии: сколько она привезёт. Копий несколько: их общие очки, а число стоит на самой копии. */
  private shadeLabel(shade: Shade, own: Copies) {
    const note = JSON.stringify([own.home, own.fate, own.points, own.pays, own.runners.length]), pale = own.points > 0 && own.pays === 0
    if (note === shade.note) return
    shade.note = note
    shade.tag.replaceChildren(...(own.home ? [pale && h('s', null, num(own.points)), h('b', { class: shade.worth && shade.worth !== own.pays ? 'bump' : '' }, num(own.pays))].filter((x) => x !== false)
      : [own.fate === 'broken' ? glyph('glass', 'cross') : own.fate === 'left' ? glyph('house') : icon('boot', 'cross')]))
    shade.worth = own.pays
    shade.el.querySelector('.twin-count')!.textContent = own.runners.length > 1 ? `×${own.runners.length}` : ''
  }
  private shadeTip(id: number) {
    const run = this.app.run, own = this.copies.get(id), n = own?.runners.length ?? 0
    if (!run || !own || this.app.busy || this.held) return null
    const names = [...new Set(own.makers.map((s) => makerOf(run, s, () => 'bone').name))], many = names.length > 1 || kinOf(names[0]!) === 'pl', guess = this.app.forecast(), home = guess?.runners.filter((r) => own.runners.includes(r.runner) && r.fate === 'arrived').map((r) => r.runner) ?? []
    return {
      title: !own.home ? (n > 1 ? 'Копии не доедут' : 'Копия не доедет') : n > 1 ? `Копии привезут ${num(own.points)}` : `Копия привезёт ${num(own.points)}`, ...(own.home ? { sign: 'points' as const } : null),
      body: () => (guess && home.length ? rowOfParts(partsOf(run, guess, home)) : h('span')),
      text: `${names.join(' и ')} ${many ? 'копируют' : 'копирует'} этот кубик.${own.home && own.home < n ? ` Копий ${n}, доедут ${own.home}.` : ''}${own.points > 0 && !own.pays ? '\nКазна их очки не зачтёт.' : ''}`,
    }
  }

  // ───────── Подписи ─────────
  private paint() {
    const run = this.app.run
    if (!run) return
    const rules = this.app.rules(), foggy = rules.hideForecast > 0, tray = run.phase === 'tray'
    // Урок проигран: лоток стоит таким, каким игрок его запустил. Кого он берёг зря, видно по биркам.
    const past = run.lesson && run.phase === 'lost' && !this.app.busy ? this.past : null, idle = (!tray && !past) || foggy
    const guess = tray && !this.app.busy && !foggy ? this.app.forecast() : past
    if (tray && guess) this.past = guess
    // Запустил: копия стоит, пока не уедет её кубик. Перебросил: прячется, пока не станет ясно, чья она теперь.
    this.stand(idle ? NONE : guess ? copiesOf(guess) : this.copies, !idle && !this.rolling)
    const made = guess && (guess.small || combo(guess.combo).id !== 'scatter') ? guess.events.find((e) => e.e === 'combo') : undefined, inCombo = new Set(made?.e === 'combo' ? [...made.runners, ...(made.small?.runners ?? [])] : [])
    const lit = new Set(guess?.runners.filter((r) => r.die !== null && inCombo.has(r.runner)).map((r) => r.die!)), weak = !!guess && WEAK_COMBOS.has(guess.combo) && !(guess.small && !WEAK_COMBOS.has(guess.small)), frame = weak ? 'pale' : 'gold'
    // Чем город кормит кубик сверх его точек. Кому из комбинации досталось меньше всех, с тем и сравниваем остальных.
    const fed = (r: LaunchForecast['runners'][number]) => (r.fate === 'arrived' ? r.pays - r.pips : 0), core = guess?.runners.filter((r) => r.die !== null && lit.has(r.die)) ?? [], least = Math.min(...core.map(fed)), cheap = Math.min(...core.map((r) => r.pays))
    // Пару собирает почти любой бросок, поэтому её только обводим, без золота и праздника.
    const party = weak || !lit.size ? '' : `${guess!.combo} ${guess!.small ?? ''} ${[...lit].sort((a, b) => a - b).join()}`, news = !!party && party !== this.made
    this.made = party
    const marks = tray && !this.app.busy ? orderMarks(this.app, run) : []
    this.el.classList.toggle('asking', !!this.asking)
    this.el.classList.toggle('hosting', !!this.guest)
    this.el.classList.toggle('live', tray)
    // Самое длинное число ряда задаёт размер всех бирок: одинаковые бирки проще складывать глазами.
    this.el.dataset.digits = String(Math.max(0, ...(guess?.runners ?? []).filter((r) => r.die !== null).map((r) => String(r.pays).length)))
    /** Плюс стоит между двумя бирками, которые складываются: не доехавший кубик в сумму не входит. */
    let adds = false
    this.order.forEach((id, i) => {
      const seat = this.seats.get(id)
      if (!seat) return
      const chosen = this.chosen.has(id), face = seat.die.faces[seat.face]!, born = wasPips(seat.die, seat.face), t = run.tray.find((x) => x.die === id), fate = guess?.runners.find((r) => r.die === id), home = fate?.fate === 'arrived'
      const free = t && t.freeRerollsLeft > 0 && tray, plus = home && adds
      adds ||= home
      seat.lit = lit.has(id)
      seat.rich = !!fate && core.length > 0 && !seat.lit && fed(fate) > least && fate.pays > cheap
      // Сет стал Парой: рамка уже горит, и сменить надо только её цвет.
      if (seat.lit && seat.look !== frame) { seat.look = frame; this.shine(seat) }
      seat.el.className = `seat${this.leading?.die === id ? ' lead' : ''}${chosen ? ' chosen' : ''}${seat.lit ? ` combo ${seat.look}` : ''}${seat.rich ? ' rich' : ''}${plus ? ' plus' : ''}${seat.away ? ' away' : ''}${this.held?.id === id ? ' held' : ''}`
      const gift = seat.el.querySelector<HTMLElement>('.free')!
      gift.replaceChildren(...(free ? [icon('reroll'), String(t.freeRerollsLeft)] : []))
      gift.classList.toggle('on', !!free)
      const note = JSON.stringify([idle, !!guess, fate?.fate, fate?.pips, fate?.points, fate?.pays, fate?.burns, fate?.paints, face.pips]), says = idle ? '' : this.fateWords(face.pips, guess, fate)
      if (note !== seat.note) { seat.note = note; seat.tag.replaceChildren(...(idle ? [] : this.label(seat, face.pips, guess, fate))) }
      if (home) seat.worth = fate.pays
      seat.tag.className = `tag${seat.tag.childNodes.length ? '' : ' none'}${fate && !home ? ' lost' : ''}${home && fate.pips !== face.pips ? ' turned' : ''}${home && fate.points > 0 && fate.pays === 0 ? ' void' : ''}`
      const own = marks.filter((m) => (m.order === 'first' ? i === 0 : i === this.order.length - 1))
      this.under(seat, own, run)
      this.tell(seat)
      // Копия едет сразу за своим кубиком, и в сумме её бирка стоит следом за его биркой.
      const twins = this.copies.get(id), shade = this.shades.get(id)
      if (twins && shade) {
        const counts = !!guess && twins.home > 0
        shade.lit = !weak && twins.runners.some((r) => inCombo.has(r))
        this.shadeLabel(shade, twins)
        shade.el.className = `twin${shade.out ? ' on' : ''}${counts && adds ? ' plus' : ''}${chosen || this.held?.id === id ? ' mute' : ''}`
        shade.tag.className = `tag copy${guess ? '' : ' none'}${twins.home ? '' : ' lost'}${twins.points > 0 && !twins.pays ? ' void' : ''}${shade.lit ? ' lit' : ''}`
        adds ||= counts
      }
      seat.el.setAttribute('aria-pressed', String(chosen))
      seat.el.setAttribute('aria-label', `${i + 1}-й в очереди. ${dieKind(seat.die.kind).name}, выпала ${born ? `${FACES[born]}, переделана в ${FACES_WHOM[face.pips]}` : FACES[face.pips]}. ${says}${twins?.home ? ` Копии привезут ещё ${twins.pays}.` : ''}${own.map((m) => ` ${m.name} ${m.gain}.`).join('')}${free ? ` Можно перебросить бесплатно: ${t.freeRerollsLeft}.` : ''}`)
    })
    const prized = made?.e === 'combo' ? [made.combo, ...(made.small ? [made.small.combo] : [])].map((id) => combo(id)).find((c) => c.prize) : undefined, rare = prized?.prize && !run.lesson ? { name: prized.name, big: 'same' in prized.shape && prized.shape.same >= 8 } : undefined
    if (news) this.cheer(rare)
    // Праздник в казне начинается без заминки: его кубики рисуем, пока игрок смотрит на лоток.
    if (news && rare) window.setTimeout(() => { if (this.app.run === run) warmFeast(guess!.events) }, 1100)
    const full = !!this.asking || !!this.guest?.full
    if (full) this.sign.textContent = SWAP
    this.sign.classList.toggle('on', full)
    this.wake()
  }

  /** Бирка: какой гранью кубик доедет и сколько привезёт. Не доедет: перечёркнутый сапог. */
  private label(seat: Seat, was: Pips, guess: LaunchForecast | null, fate: LaunchForecast['runners'][number] | undefined): Node[] {
    if (!guess) return []
    if (!fate) return [icon('gate', 'cross')]
    if (fate.fate === 'stalled') return [icon('boot', 'cross')]
    if (fate.fate === 'broken') return [glyph('glass', 'cross')]
    if (fate.fate === 'left') return [glyph('house')]
    const paints = fate.paints ?? [], turned = fate.pips !== was, worthless = fate.points > 0 && fate.pays === 0
    return [
      ...(turned ? [pip(was), h('i', { class: 'turn' }), pip(fate.pips, 'new')] : [pip(fate.pips)]), ...(worthless ? [h('s', null, num(fate.points))] : []),
      h('b', { class: seat.worth && seat.worth !== fate.pays ? 'bump' : '' }, num(fate.pays)),
      ...(paints.length || fate.burns ? [h('span', { class: 'tag-foot' }, paints.map((c) => paintDot(c)), fate.burns && glyph('fire'))] : []),
    ]
  }
  /** То же словами: для подсказки и чтения вслух. */
  private fateWords(was: Pips, guess: LaunchForecast | null, fate: LaunchForecast['runners'][number] | undefined): string {
    if (!guess) return ''
    if (!fate) return 'Не выедет: ворота узкие.'
    if (fate.fate === 'stalled') return 'Не доедет: не хватит клеток.'
    if (fate.fate === 'broken') return 'Разобьётся.'
    if (fate.fate === 'left') return 'Останется у здания.'
    const paints = fate.paints ?? []
    return `Доедет: ${fate.pips !== was ? `${FACES[was]} станет ${FACES[fate.pips]}` : FACES[fate.pips]}, очков ${fate.pays}.${fate.points > 0 && !fate.pays ? ` Ещё ${fate.points} казна не зачтёт.` : ''}${paints.length ? ` Краски: ${paints.map((c) => PAINTS[c]).join(', ')}.` : ''}${fate.burns ? ' Сгорит после хода.' : ''}`
  }

  /** Полоска под кубиком: `+12` со знаком «навсегда» и портреты тех, кто помогает первому или последнему. */
  private under(seat: Seat, marks: readonly OrderMark[], run: RunState) {
    const add = run.phase === 'tray' ? seat.die.faces[seat.face]!.engraved : 0, off = run.trials.includes('rain'), key = JSON.stringify([add, off, marks])
    if (key === seat.under) return
    seat.under = key
    const forever = h('span', { class: `forever-chip${off ? ' off' : ''}` }, h('b', null, `+${num(add)}`), glyph('forever'))
    if (add) tip(forever, () => ({ title: 'Навсегда', body: () => this.givers(seat) }), 120)
    seat.foot.replaceChildren(...(add ? [forever] : []), ...markChips(marks, (el, m) => meet(this.app, el, m)).slice(0, 2))
    seat.foot.classList.toggle('on', seat.foot.childNodes.length > 0)
  }
  /** Кто дал грани постоянную прибавку. */
  private givers(seat: Seat) {
    const run = this.app.run
    return h('ul', { class: 'givers' }, (run ? this.origins.of(run, seat.id, seat.face) : []).map((x) => h('li', null, x.by === 'guild' ? crest(x.id as 'smith') : x.by === 'master' ? master('engraver') : portrait({ by: x.by, id: x.id }), h('span', null, x.name), h('b', null, `+${num(x.add)}`))))
  }
}

/** Ряд прибавок: рисунок и под ним число, слева направо, как кубик едет. */
function rowOfParts(parts: readonly Part[]): HTMLElement {
  const pic = ({ who, pips }: Part) => (who.by === 'pips' ? pip(pips!) : who.by === 'kept' ? icon('hourglass') : h('span', { class: 'part-pic' }, portrait({ by: who.by, id: who.id }), pips && who.by !== 'twins' && pip(pips)))
  return h('div', { class: 'parts' }, parts.map((p, i) => h('span', { class: 'part', role: 'img', 'aria-label': `${p.who.name}: ${p.add}` }, pic(p), h('b', { class: p.add < 0 ? 'bad' : '' }, `${p.add < 0 ? '−' : i ? '+' : ''}${num(Math.abs(p.add))}`), p.times > 1 && h('small', null, `${p.times} ${plural(p.times, 'раз', 'раза', 'раз')}`))))
}

/** Подсказка кубика: вид, что он умеет, и все шесть граней с постоянными прибавками. Слова из фразы раскрыты рядом: у деревянного видно, какие здания его подожгут. */
export function dieTip(die: Die, face?: number) {
  const def = dieKind(die.kind), remade = die.faces.flatMap((_, i) => (wasPips(die, i) ? [i] : []))
  return {
    title: def.name, about: def.text,
    body: () => h('div', null,
      h('p', null, describe(def)),
      h('div', { class: 'faces' }, die.faces.map((f, i) => h('span', { class: i === face ? 'now' : '' }, faceOf(die, i), f.engraved ? `+${f.engraved}` : '\u00a0'))),
      remade.length ? h('p', { class: 'faces-cut' }, 'Переделано навсегда:', remade.map((i) => h('span', null, pip(wasPips(die, i)!), h('i', { class: 'turn' }), faceOf(die, i, true)))) : null,
      die.kept ? h('p', null, `Везёт с прошлого хода: ${num(die.kept)}.`) : null),
  }
}
