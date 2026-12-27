import * as THREE from 'three'
import type { App } from '../app/contract.ts'
import type { Die, GameEvent, LaunchForecast, Pips, RunState, TrayDie } from '../core/types.ts'
import { settings } from '../app/settings.ts'
import { REFUSALS } from '../content/index.ts'
import { DIE, DieView, faceUp } from '../scene/die.ts'
import { ease, tween } from '../scene/motion.ts'
import { Stage } from '../scene/stage.ts'
import './tray.css'
import { h, num } from './dom.ts'
import { dragRow, moved } from './drag.ts'
import { kinOf } from './account.ts'
import { glyph } from './glyph.ts'
import { PAINTS, combo, crest, dieKind, icon, master, paintDot, pip } from './look.ts'
import { markChips, orderMarks, type OrderMark } from './marks.ts'
import type { OrderMove } from './order.ts'
import type { Origins } from './origins.ts'
import { sayNo } from './pop.ts'
import { portrait } from './portrait.ts'
import { hideTip, tip } from './tip.ts'
import { FACES, FACES_WHOM, describe } from './text.ts'
import { makerOf } from './who.ts'

/** Кубик в лотке: трёхмерный предмет и кнопка над ним. Кнопка ловит мышь и клавиатуру, предмет рисует холст. */
interface Seat {
  id: number
  die: Die
  face: number
  view: DieView
  /** Сияние на сукне под кубиком, который входит в комбинацию. */
  halo: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  el: HTMLButtonElement
  tag: HTMLElement
  /** Полоска под кубиком: постоянная прибавка грани и помощники первого и последнего. */
  foot: HTMLElement
  /** Где предмет сейчас и куда едет: x и z по дну, y вверх, s размер. */
  at: { x: number; y: number; z: number; s: number }
  yaw: number
  /** Летит после броска: пружина его не трогает. */
  flying: boolean
  /** Уехал в город, место пустое. */
  away: boolean
  /** Входит в комбинацию прогноза. */
  lit: boolean
  /** Подпрыгнул от радости: высота сверх обычной. */
  hop: number
  /** Что сейчас написано на бирке и под кубиком: не меняется, значит и трогать незачем. */
  note: string
  under: string
  worth: number
}

/** Мягкое золотое пятно: одна картинка на все кубики. */
let spot: THREE.CanvasTexture | null = null
function haloMap() {
  if (spot) return spot
  const c = Object.assign(document.createElement('canvas'), { width: 128, height: 128 }), g = c.getContext('2d')!
  const fade = g.createRadialGradient(64, 64, 20, 64, 64, 64)
  fade.addColorStop(0, 'rgba(255,214,120,1)'); fade.addColorStop(0.5, 'rgba(255,170,60,.5)'); fade.addColorStop(1, 'rgba(255,140,40,0)')
  g.fillStyle = fade; g.fillRect(0, 0, 128, 128)
  spot = new THREE.CanvasTexture(c)
  spot.colorSpace = THREE.SRGBColorSpace
  return spot
}

const TILT = (63 * Math.PI) / 180
const DIE_REM = 6

/** Что лежит в лотке. До броска он пуст в правилах, но кубики игрока никуда не делись: они лежат так, как легли в прошлый раз. */
export function lying(run: RunState): readonly TrayDie[] {
  if (run.tray.length) return run.tray
  // Первый бросок урока задан, и образец лежит теми же гранями. Кладём другие, чтобы бросок было видно.
  if (run.lesson && !run.stats.launches) return run.dice.map((d, i) => ({ die: d.id, face: i % 6, freeRerollsLeft: 0 }))
  const known = run.sample.filter((t) => run.dice.some((d) => d.id === t.die))
  return [...known, ...run.dice.filter((d) => !known.some((t) => t.die === d.id)).map((d) => ({ die: d.id, face: 5, freeRerollsLeft: 0 }))]
}

export class Tray {
  readonly el: HTMLElement
  /** Сюда кладут кнопки переброса и главного действия. */
  readonly bar = h('div', { class: 'tray-bar' })
  /** Кубики, отмеченные для переброса. */
  readonly chosen = new Set<number>()
  onChoice: () => void = () => {}

  private readonly app: App
  private readonly stage: Stage
  private readonly canvas = h('canvas', { class: 'tray-dice', 'aria-hidden': 'true' })
  private readonly row = h('div', { class: 'seats' })
  /** Просьба над лотком: выбрать кубик, который уступит место новому. */
  private readonly sign = h('div', { class: 'tray-ask', role: 'status' })
  /** Куда нести кубик, о котором говорит подсказка. */
  private readonly goalMark = h('div', { class: 'tray-goal', 'aria-hidden': 'true' })
  private leading: OrderMove | null = null
  private readonly seats = new Map<number, Seat>()
  private order: number[] = []
  private hovered: number | null = null
  private held: { id: number; x: number; y: number } | null = null
  private moving = false
  private perUnit = 1
  private size = 1
  private readonly origins: Origins
  private asking: { text: string; done: (id: number | null) => void } | null = null

  constructor(app: App, origins: Origins) {
    this.app = app
    this.origins = origins
    this.el = h('section', { class: 'tray', 'aria-label': 'Лоток с кубиками' },
      h('div', { class: 'tray-body' }), h('div', { class: 'tray-gate' }, icon('gate')), this.canvas, this.row, this.sign, this.bar)
    this.row.append(this.goalMark)
    tip(this.el.querySelector<HTMLElement>('.tray-gate')!, () => ({ title: 'Очередь', text: 'Левый кубик едет первым. Перетащи их, чтобы поменять местами.' }))
    this.stage = new Stage(this.canvas, { background: null, fov: 20, ambient: 0.75, sun: { color: '#ffdca8', intensity: 3.1, position: [-4, 9, 4.2], area: 2.8, mapSize: 1024 } })
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 6).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.5, color: '#120305' }))
    floor.receiveShadow = true
    // Дно чуть ниже кубиков: сквозь стеклянный кубик видно его нижнюю грань, на одной высоте они спорили бы.
    floor.position.y = -0.012
    this.stage.scene.add(floor)
    this.stage.onResize((_, height) => { this.frame(height); this.settle(true) })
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
    for (const [id, seat] of this.seats) if (!this.order.includes(id)) this.drop(seat)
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
    this.letGo()
    if (rolled) this.chosen.clear()
    for (const id of this.chosen) if (!this.order.includes(id)) this.chosen.delete(id)
    this.settle(false)
    if (rolled) this.app.lock(this.toss(rolled.dice.filter((d) => thrown.has(d.die)).map((d) => ({ id: d.die, face: d.face }))).then(() => this.paint()).finally(() => window.setTimeout(() => this.cheer(), 60)))
    else if (back) for (const seat of this.seats.values()) seat.at.s = 0.02
    this.paint()
  }

  /** Кубик выехал в город: в лотке его больше нет до конца запуска. */
  depart(die: number) {
    const seat = this.seats.get(die)
    if (!seat) return
    seat.away = true
    seat.el.classList.add('away')
    this.wake()
  }

  /** Сцена занята или свободна: прогнозы и выбор прячутся на время анимации. */
  busy(on: boolean) { this.el.classList.toggle('busy', on); this.letGo(); this.paint() }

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
  /** Рамка вокруг места, куда подсказка просит поставить кубик. */
  get target(): HTMLElement { return this.goalMark }

  /** Стрелки водят фокус по кубикам, Enter выбирает, Shift со стрелкой двигает кубик в очереди. */
  focusBy(step: number) {
    const now = this.order.findIndex((id) => this.seats.get(id)?.el === document.activeElement), n = this.order.length
    this.seats.get(this.order[now < 0 ? (step > 0 ? 0 : n - 1) : (now + step + n) % n]!)?.el.focus({ focusVisible: true } as FocusOptions)
  }

  /** Попросить игрока выбрать кубик: его заменят. null: передумал. */
  ask(text: string): Promise<number | null> {
    this.answer(null)
    this.chosen.clear()
    return new Promise((done) => { this.asking = { text, done }; this.paint(); this.wake() })
  }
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
    const tag = h('span', { class: 'tag' }), foot = h('span', { class: 'seat-foot' })
    const el = h('button', { class: 'seat', type: 'button', 'data-die': die.id }, tag, h('span', { class: 'mark' }, icon('reroll')), foot, h('span', { class: 'free' }))
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(1.06, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: haloMap(), transparent: true, opacity: 0, depthWrite: false }))
    const seat: Seat = { id: die.id, die, face, view: this.cast(die), halo, el, tag, foot, at: { x: 0, y: 0, z: 0, s: 0.02 }, yaw: ((die.id * 37) % 11 - 5) * 0.022, flying: false, away: false, lit: false, hop: 0, note: '', under: '', worth: 0 }
    seat.view.lay(face, seat.yaw)
    this.seats.set(die.id, seat)
    this.stage.scene.add(halo, seat.view.object)
    this.row.append(el)
    const slot = () => this.order.indexOf(seat.id)
    dragRow(el, slot, {
      count: () => this.order.length,
      center: (i) => { const r = this.row.getBoundingClientRect(); return r.left + r.width / 2 + this.slotPx(i, this.order.length) },
      ready: () => !this.app.busy && !this.asking && this.app.run?.phase === 'tray',
      click: () => this.toggle(seat),
      start: () => { hideTip(); this.held = { id: seat.id, x: seat.at.x, y: 0 }; el.classList.add('held'); this.el.classList.add('dragging') },
      move: (from, dx, dy, to) => {
        this.held = { id: seat.id, x: this.slotX(from, this.order.length) + dx / this.perUnit, y: Math.max(-0.1, -dy / this.perUnit) }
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
    // Бирка с двумя гранями говорит, кто перерисует кубик, а сам он в это время светится в городе.
    tip(tag, () => { const by = this.held ? [] : this.turns(seat.id); return by.length ? { title: 'Грань изменится', text: by.map((x) => x.text).join('\n') } : null }, 120)
    tag.addEventListener('pointerenter', () => { const house = this.turns(seat.id).findLast((x) => x.building !== null)?.building; if (house !== undefined && house !== null) this.app.hover({ building: house }) })
    tag.addEventListener('pointerleave', () => this.app.hover(null))
    return seat
  }

  private remake(seat: Seat) {
    const old = seat.view
    seat.view = this.cast(seat.die)
    seat.view.object.position.copy(old.object.position)
    seat.view.object.scale.copy(old.object.scale)
    seat.view.lay(seat.face, seat.yaw)
    this.stage.scene.add(seat.view.object)
    old.dispose()
    this.stage.invalidate()
  }

  private drop(seat: Seat) { this.seats.delete(seat.id); seat.view.dispose(); seat.halo.removeFromParent(); seat.halo.geometry.dispose(); seat.halo.material.dispose(); seat.el.remove(); this.stage.invalidate() }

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
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize)
    this.perUnit = (DIE_REM * rem) / DIE
    const cam = this.stage.camera, dist = height / (2 * Math.tan((cam.fov * Math.PI) / 360) * this.perUnit)
    cam.position.set(0, DIE / 2 + dist * Math.sin(TILT), dist * Math.cos(TILT))
    cam.lookAt(0, DIE / 2, 0)
    cam.near = dist / 3; cam.far = dist * 2
    cam.updateProjectionMatrix()
  }

  /** Середина места в пикселях от середины ряда. */
  private slotPx(i: number, n: number) { return (i - (n - 1) / 2) * this.stepPx(n) }
  private stepPx(n: number) { return Math.min(this.row.clientWidth / Math.max(1, n), DIE * 1.3 * this.perUnit) }
  /** Насколько середина ряда смещена от середины холста. */
  private get shift() { return this.row.offsetLeft + this.row.clientWidth / 2 - (this.canvas.offsetLeft + this.canvas.clientWidth / 2) }
  /** То же место в клетках сцены: ноль посередине холста. */
  private slotX(i: number, n: number): number {
    this.size = Math.min(1, this.stepPx(n) / (DIE * 1.2 * this.perUnit))
    return (this.shift + this.slotPx(i, n)) / this.perUnit
  }

  private goal(seat: Seat) {
    const list = this.preview ?? this.order, i = list.indexOf(seat.id), x = this.slotX(i, list.length), k = this.size
    if (seat.away) return { x: x - 0.5, y: 0.9, z: 0, s: 0.001 }
    if (this.held?.id === seat.id) return { x: this.held.x, y: 0.3, z: -Math.min(0.1, Math.max(0, this.held.y) * 0.9), s: k * 1.08 }
    const chosen = this.chosen.has(seat.id), hot = this.hovered === seat.id && !this.app.busy
    return { x, y: chosen ? 0.24 : hot ? 0.07 : 0, z: chosen ? 0.05 : 0, s: k * (chosen ? 1.04 : 1) }
  }

  /** Поставить кнопки на места. instant: сразу и без пружины, например после смены размера окна. */
  private settle(instant: boolean) {
    const list = this.preview ?? this.order, w = this.stepPx(list.length)
    list.forEach((id, i) => {
      const seat = this.seats.get(id)
      if (!seat) return
      seat.el.style.setProperty('--seat', `${Math.round(w)}px`)
      if (instant) { const g = this.goal(seat); Object.assign(seat.at, g); this.put(seat) }
    })
    this.placeButtons()
    this.wake()
  }

  private put(seat: Seat) {
    const o = seat.view.object
    o.position.set(seat.at.x, seat.at.y + seat.hop + (DIE / 2) * seat.at.s, seat.at.z)
    o.scale.setScalar(seat.at.s)
    seat.halo.position.set(seat.at.x, -0.008, seat.at.z + 0.03)
  }

  private wake() {
    if (this.preview || this.held) this.placeButtons()
    if (this.moving) return
    this.moving = true
    this.stage.animate((dt) => {
      const k = settings.calm ? 1 : 1 - Math.exp(-dt * 17)
      let far = 0
      for (const seat of this.seats.values()) {
        const shine = seat.lit && !this.app.busy ? 0.95 : 0, glow = seat.halo.material
        glow.opacity += (shine - glow.opacity) * k; far = Math.max(far, Math.abs(shine - glow.opacity) * 0.1)
        seat.halo.visible = glow.opacity > 0.01
        if (seat.flying) continue
        const g = this.goal(seat), a = seat.at
        for (const p of ['x', 'y', 'z', 's'] as const) { const d = g[p] - a[p]; far = Math.max(far, Math.abs(d)); a[p] += d * k }
        // Взятый и выбранный кубик чуть наклоняется к игроку: видно, что он уже не лежит.
        seat.view.object.quaternion.copy(faceUp(seat.face, seat.yaw + (g.x - a.x) * -0.5)).premultiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.min(0.24, a.y * 0.75)))
        this.put(seat)
      }
      if (far > 0.0008) return
      this.moving = false
      return false
    })
  }
  private placeButtons() {
    const list = this.preview ?? this.order
    list.forEach((id, i) => { this.seats.get(id)?.el.style.setProperty('--x', `${Math.round(this.held?.id === id ? this.held.x * this.perUnit - this.shift : this.slotPx(i, list.length))}px`) })
    // Рамка стоит вокруг самого места: где она, туда кубик и ляжет.
    const move = this.leading, n = list.length
    this.goalMark.classList.toggle('on', !!move && !this.app.busy)
    if (move) { this.goalMark.style.setProperty('--x', `${Math.round(this.slotPx(move.to, n))}px`); this.goalMark.style.width = `${Math.round(this.stepPx(n) * 0.98)}px` }
  }

  /**
   * Бросок. Кубики взлетают с закруткой, ударяются о дно чуть в стороне, дважды подскакивают и перекатываются на своё место
   * выпавшей гранью вверх. Все летят в одну сторону, поэтому не проходят друг сквозь друга.
   */
  private async toss(rolled: readonly { id: number; face: number }[]) {
    const LAND = 0.44, drift = -(0.4 + Math.random() * 0.14), object = (seat: Seat) => seat.view.object
    const flights = rolled.map(({ id, face }, i) => {
      const seat = this.seats.get(id)
      if (!seat) return Promise.resolve()
      seat.face = face
      seat.yaw = (Math.random() - 0.5) * 0.3
      const end = faceUp(face, seat.yaw)
      if (settings.calm) { object(seat).quaternion.copy(end); return tween(this.stage, 0.12, (k) => { seat.at.s = this.size * (0.85 + 0.15 * k); this.put(seat) }) }
      seat.flying = true
      const g = this.goal(seat), from = { ...seat.at }, start = object(seat).quaternion.clone()
      const side = (drift + (Math.random() - 0.5) * 0.1) * this.size, deep = (Math.random() - 0.62) * 0.2, high = 0.72 + Math.random() * 0.3
      // В воздухе кубик крутится как попало, на дне катится вправо: ось лежит поперёк пути.
      const wild = new THREE.Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 0.7, Math.random() - 0.5).normalize(), air = Math.PI * (2.2 + Math.random() * 1.2)
      const across = new THREE.Vector3(0, 0, 1), roll = Math.PI, a = new THREE.Quaternion(), b = new THREE.Quaternion(), m = new THREE.Matrix4()
      const time = 0.78 + i * 0.022 + Math.random() * 0.05
      let hit = false
      return tween(this.stage, time / Math.max(1, settings.speed * 0.75), (k) => {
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
    await Promise.all(flights)
    this.wake()
  }

  /** Комбинация сложилась: её кубики по очереди подпрыгивают. */
  private cheer() {
    if (settings.calm || this.app.busy) return
    this.order.map((id) => this.seats.get(id)!).filter((s) => s?.lit).forEach((seat, i) => window.setTimeout(() => {
      void tween(this.stage, 0.3, (k) => { seat.hop = Math.sin(Math.PI * k) * 0.17; this.put(seat) }, ease.linear).then(() => { seat.hop = 0; this.put(seat) })
    }, i * 65))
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

  // ───────── Подписи ─────────
  private paint() {
    const run = this.app.run
    if (!run) return
    const rules = this.app.rules(), foggy = rules.hideForecast > 0, tray = run.phase === 'tray', idle = !tray || foggy
    const guess = tray && !this.app.busy && !foggy ? this.app.forecast() : null
    const lit = guess && combo(guess.combo).id !== 'scatter' ? comboDice(guess) : new Set<number>()
    const marks = tray && !this.app.busy ? orderMarks(this.app, run) : []
    this.el.classList.toggle('asking', !!this.asking)
    this.el.classList.toggle('live', tray)
    this.el.classList.toggle('many', this.order.length > 6)
    // Самое длинное число ряда задаёт размер всех бирок: одинаковые бирки проще складывать глазами.
    this.el.dataset.digits = String(Math.max(0, ...(guess?.runners ?? []).filter((r) => r.die !== null).map((r) => String(r.pays).length)))
    /** Плюс стоит между двумя бирками, которые складываются: не доехавший кубик в сумму не входит. */
    let adds = false
    this.order.forEach((id, i) => {
      const seat = this.seats.get(id)
      if (!seat) return
      const chosen = this.chosen.has(id), face = seat.die.faces[seat.face]!, t = run.tray.find((x) => x.die === id), fate = guess?.runners.find((r) => r.die === id), home = fate?.fate === 'arrived'
      const free = t && t.freeRerollsLeft > 0 && tray, plus = home && adds
      adds ||= home
      seat.lit = lit.has(id)
      seat.el.className = `seat${this.leading?.die === id ? ' lead' : ''}${chosen ? ' chosen' : ''}${seat.lit ? ' combo' : ''}${plus ? ' plus' : ''}${seat.away ? ' away' : ''}${this.held?.id === id ? ' held' : ''}`
      const gift = seat.el.querySelector<HTMLElement>('.free')!
      gift.replaceChildren(...(free ? [icon('reroll'), String(t.freeRerollsLeft)] : []))
      gift.classList.toggle('on', !!free)
      const note = JSON.stringify([idle, !!guess, fate?.fate, fate?.pips, fate?.points, fate?.pays, fate?.burns, fate?.paints, face.pips]), says = idle ? '' : this.fateWords(face.pips, guess, fate)
      if (note !== seat.note) { seat.note = note; seat.tag.replaceChildren(...(idle ? [] : this.label(seat, face.pips, guess, fate))) }
      if (home) seat.worth = fate.pays
      seat.tag.className = `tag${seat.tag.childNodes.length ? '' : ' none'}${fate && !home ? ' lost' : ''}${home && fate.pips !== face.pips ? ' turned' : ''}${home && fate.points > 0 && fate.pays === 0 ? ' void' : ''}`
      const own = marks.filter((m) => (m.order === 'first' ? i === 0 : i === this.order.length - 1))
      this.under(seat, own, run)
      seat.el.setAttribute('aria-pressed', String(chosen))
      seat.el.setAttribute('aria-label', `${i + 1}-й в очереди. ${dieKind(seat.die.kind).name}, выпала ${FACES[face.pips]}. ${says}${own.map((m) => ` ${m.name} ${m.gain}.`).join('')}${free ? ` Можно перебросить бесплатно: ${t.freeRerollsLeft}.` : ''}`)
    })
    if (this.asking) this.sign.replaceChildren(this.asking.text)
    this.sign.classList.toggle('on', !!this.asking)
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
    if (fate.fate === 'left') return 'Останется у дома.'
    const paints = fate.paints ?? []
    return `Доедет: ${fate.pips !== was ? `${FACES[was]} станет ${FACES[fate.pips]}` : FACES[fate.pips]}, очков ${fate.pays}.${fate.points > 0 && !fate.pays ? ` Ещё ${fate.points} казна не зачтёт.` : ''}${paints.length ? ` Краски: ${paints.map((c) => PAINTS[c]).join(', ')}.` : ''}${fate.burns ? ' Сгорит после хода.' : ''}`
  }

  /** Полоска под кубиком: `+12` со знаком «навсегда» и портреты тех, кто помогает первому или последнему. */
  private under(seat: Seat, marks: readonly OrderMark[], run: RunState) {
    const add = seat.die.faces[seat.face]!.engraved, off = run.trials.includes('rain'), key = JSON.stringify([add, off, marks])
    if (key === seat.under) return
    seat.under = key
    const forever = h('span', { class: `forever-chip${off ? ' off' : ''}` }, h('b', null, `+${num(add)}`), glyph('forever'))
    if (add) tip(forever, () => ({ title: 'Навсегда', body: () => this.givers(seat) }), 120)
    const chips = markChips(marks).slice(0, 2).map(({ el, of }) => {
      const house = of.find((m) => m.house !== null)?.house ?? null
      tip(el, () => ({ title: of[0]!.order === 'first' ? 'Первому кубику' : 'Последнему кубику', text: of.map((m) => `${m.name}${m.gain ? `: ${m.gain}` : ''}`).join('\n') }), 120)
      if (house !== null) { el.addEventListener('pointerenter', () => this.app.hover({ building: house })); el.addEventListener('pointerleave', () => this.app.hover(null)) }
      return el
    })
    seat.foot.replaceChildren(...(add ? [forever] : []), ...chips)
    seat.foot.classList.toggle('on', seat.foot.childNodes.length > 0)
  }
  /** Кто дал грани постоянную прибавку. */
  private givers(seat: Seat) {
    const run = this.app.run
    return h('ul', { class: 'givers' }, (run ? this.origins.of(run, seat.id, seat.face) : []).map((x) => h('li', null, x.by === 'guild' ? crest(x.id as 'smith') : x.by === 'master' ? master('engraver') : portrait({ by: x.by, id: x.id }), h('span', null, x.name), h('b', null, `+${num(x.add)}`))))
  }
}

/** Кубики, из которых сложилась комбинация. */
function comboDice(guess: LaunchForecast): Set<number> {
  const event = guess.events.find((e) => e.e === 'combo')
  const runners = event?.e === 'combo' ? event.runners : []
  return new Set(runners.map((r) => guess.runners.find((x) => x.runner === r)?.die).filter((id): id is number => id !== null && id !== undefined))
}

/** Подсказка кубика: вид, что он умеет, и все шесть граней с постоянными прибавками. */
export function dieTip(die: Die, face?: number) {
  const def = dieKind(die.kind)
  return {
    title: def.name,
    body: () => h('div', null,
      h('p', null, describe(def)),
      h('div', { class: 'faces' }, die.faces.map((f, i) => h('span', { class: i === face ? 'now' : '' }, pip(f.pips, f.gold ? 'gold' : ''), f.engraved ? `+${f.engraved}` : '\u00a0'))),
      die.kept ? h('p', null, `Везёт с прошлого хода: ${num(die.kept)}.`) : null),
  }
}
