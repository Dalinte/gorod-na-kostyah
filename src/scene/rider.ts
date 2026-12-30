import * as THREE from 'three'
import type { Cell, DieKindId, Face, Paint, Pips } from '../core/types.ts'
import { DIE, DieView } from './die.ts'
import type { Label } from './labels.ts'
import { ease } from './motion.ts'
import type { Dir } from './path.ts'

/** В городе кубик чуть крупнее, чем в лотке: он главный на столе. */
export const BIG = 1.12
const GRAVITY = 25, HALF = Math.PI / 2, UP = new THREE.Vector3(0, 1, 0), DOWN = new THREE.Vector3(0, -1, 0)
const turn = new THREE.Quaternion(), forward = new THREE.Vector3(), axle = new THREE.Vector3()

interface Leg { a: THREE.Vector3; m: THREE.Vector3; b: THREE.Vector3; q: THREE.Quaternion; axis: THREE.Vector3; turns: number; done: number; start: number; time: number; ease: number }
interface Leap { from: THREE.Vector3; to: () => THREE.Vector3; high: number; spin: THREE.Vector3; turns: number; q: THREE.Quaternion; age: number; time: number; size: number; shrink: number; then: () => void }
/** Место в пачке: сдвиг от середины дороги, этаж и размер. */
export interface Slot { x: number; z: number; floor: number; size: number }

/** Один едущий кубик: качение с тяжёлым стуком, прыжки, переворот грани, перелёты по дуге. */
export class Rider {
  readonly id: number
  readonly twin: boolean
  kind: DieKindId
  view: DieView
  faces: readonly Face[]
  /** Вид, с которым кубик родился: по дороге он мог стать стеклянным. По нему видно, какие грани переделаны. */
  readonly born: DieKindId
  /** В каком такте здание вырезало ему другую грань. */
  cutAt = -1
  pips: Pips
  points: number
  /** Номер выпавшей грани у кубика из запаса. */
  face: number
  cell: Cell
  /** Точка на мостовой под кубиком. */
  readonly pos = new THREE.Vector3()
  tag: Label | null = null
  paints: readonly Paint[] = []
  burning = false
  joker = false
  /** Кубик выбыл или уже в казне: дорога для него кончилась. */
  gone = false
  /** Казна зачла его очки: всё, что дома добавят вслед, тоже пойдёт в счёт. */
  paid = false
  /** В большой пачке видны не все. */
  hidden = false
  /** Первый в своей пачке: только у него и стоит число, остальные прячутся за ним. */
  lead = true
  /** Доля такта, на которую кубик запаздывает: толпа стучит вразнобой. */
  lag = 0
  readonly slot: Slot = { x: 0, z: 0, floor: 0, size: 1 }
  private readonly was: Slot = { x: 0, z: 0, floor: 0, size: 1 }
  private readonly now: Slot = { x: 0, z: 0, floor: 0, size: 1 }
  /** Поворот от качения. Кувырок и наклон ложатся поверх него и ничего в нём не портят. */
  private readonly base = new THREE.Quaternion()
  private readonly heading = new THREE.Vector3(1, 0, 0)
  private leg: Leg | null = null
  private leap: Leap | null = null
  private lift = 0
  private rise = 0
  private squash = 0
  private flip = 0
  private flipTo: Pips | null = null
  private sit = 0
  private pop = 1

  constructor(id: number, view: DieView, die: { kind: DieKindId; faces: readonly Face[]; born?: DieKindId }, twin: boolean, pips: Pips, points: number, face: number, cell: Cell) {
    this.id = id; this.view = view; this.kind = die.kind; this.faces = die.faces; this.born = die.born ?? die.kind; this.twin = twin
    this.pips = pips; this.points = points; this.face = face; this.cell = cell
    this.base.copy(view.object.quaternion)
  }

  get object() { return this.view.object }
  get flying() { return this.leap !== null }
  /** Середина кубика: отсюда летят искры, над ней стоят очки. */
  get centre() { return this.view.object.position }
  get size() { return BIG * this.now.size }

  /** Подменить кубик другим видом, не сбивая езду: новая грань, стекло. */
  reskin(view: DieView, die: { kind: DieKindId; faces: readonly Face[] }) {
    const old = this.view
    view.object.position.copy(old.object.position); view.object.quaternion.copy(old.object.quaternion); view.object.scale.copy(old.object.scale); view.object.visible = old.object.visible
    old.object.parent?.add(view.object)
    old.dispose()
    this.view = view; this.kind = die.kind; this.faces = die.faces
    this.repaint(this.pips)
    if (this.paints.length) view.paint(this.paints)
  }

  /** Встать как кубик, от которого отделился. */
  follow(other: Rider) { this.pos.copy(other.pos); this.base.copy(other.base); this.heading.copy(other.heading); Object.assign(this.slot, other.slot); Object.assign(this.now, other.now); this.repaint(this.pips) }

  /** Поехать к точке `b` через середину стороны `m`. `turns` это четверти оборота за клетку, `start` больше единицы это разгон. */
  roll(m: THREE.Vector3, b: THREE.Vector3, dir: Dir, now: number, time: number, turns: number, start = 1) {
    this.heading.set(dir[0], 0, dir[1])
    this.object.quaternion.copy(this.base)
    // Перед каждым переворотом следующая верхняя сторона получает нынешнюю грань.
    const pips = this.flipTo ?? this.pips
    this.view.show(this.view.toward(axle.copy(this.heading).negate()), pips, this.face)
    this.view.show(this.view.toward(DOWN), pips, this.face)
    // Кубик в прыжке поедет дальше оттуда, куда приземлится.
    this.leg = { a: this.leap ? this.leap.to().clone() : this.pos.clone(), m, b, q: this.base.clone(), axis: UP.clone().cross(this.heading).normalize(), turns, done: 0, start: now + time * this.lag, time: time * (1 - this.lag), ease: start }
    Object.assign(this.was, this.now)
  }

  /** Дом сработал: кубик подскакивает. Частые толчки держат его в воздухе, но не уносят. */
  kick(power: number) { if (!this.gone) this.rise = Math.max(this.rise, (2.1 + power * 1.1) * Math.max(0, 1 - this.lift / 0.2)) }

  /** Быстрый кувырок, посреди которого сверху оказывается новая грань. */
  turnOver() { this.flip = 0.0001; this.flipTo = this.pips; this.rise = Math.max(this.rise, 3.1) }

  /** Все стороны, которые окажутся сверху, показывают эту грань. */
  repaint(pips: Pips) {
    this.object.quaternion.copy(this.base)
    for (const d of [UP, DOWN, this.heading, axle.copy(this.heading).negate()]) this.view.show(this.view.toward(d), pips, this.face)
  }

  /** Перелёт по дуге: назад по дороге, в чашу весов, в окно постоялого двора. */
  jump(to: () => THREE.Vector3, high: number, time: number, turns: number, shrink: number, then: () => void) {
    this.leg = null
    this.pos.x += this.now.x; this.pos.z += this.now.z; this.pos.y += this.now.floor * DIE * this.size + this.lift
    this.slot.x = this.slot.z = this.slot.floor = this.now.x = this.now.z = this.now.floor = 0
    this.lift = 0; this.rise = 0
    const from = this.pos.clone(), spin = UP.clone().cross(forward.subVectors(to(), from).setY(0).normalize())
    if (spin.lengthSq() < 0.01) spin.set(0, 0, -1)
    this.leap = { from, to, high, spin: spin.normalize(), turns, q: this.base.clone(), age: 0, time, size: this.size, shrink, then }
  }

  /** Не доехал: осел на бок и погас. */
  settle() { this.gone = true; this.leg = null; this.sit = 0.0001; this.rise = 1.2 }
  appear() { this.pop = 0 }

  /** Кадр движения. `thud` зовётся на каждой четверти оборота. */
  move(now: number, dt: number, thud: (r: Rider) => void) {
    const o = this.object, slot = this.now
    if (this.leap) {
      const l = this.leap
      l.age += dt
      const k = Math.min(1, l.age / l.time), to = l.to()
      this.pos.lerpVectors(l.from, to, k)
      o.position.copy(this.pos)
      o.position.y += Math.sin(k * Math.PI) * l.high + (DIE / 2) * THREE.MathUtils.lerp(l.size, l.shrink, k)
      o.quaternion.setFromAxisAngle(l.spin, k * l.turns * HALF).multiply(l.q)
      o.scale.setScalar(THREE.MathUtils.lerp(l.size, l.shrink, k))
      if (k >= 1) { this.leap = null; this.pos.copy(to); this.base.copy(o.quaternion); l.then() }
      return
    }
    let round = 1
    if (this.leg) {
      const { a, m, b, q, axis, turns } = this.leg, raw = Math.max(0, Math.min(1, (now - this.leg.start) / this.leg.time)), f = this.leg.ease === 1 ? raw : raw ** this.leg.ease
      const h = f * turns, n = Math.min(turns - 1, Math.floor(h)), r = Math.min(1, h - n)
      // Кубик медленно переваливается через ребро, быстро падает на грань и миг лежит.
      const tip = r >= 0.8 ? 1 : (r / 0.8) ** 1.5, tilt = tip * HALF
      const walk = 0.5 - Math.SQRT1_2 * Math.cos(tilt + Math.PI / 4), u = THREE.MathUtils.lerp(f, (n + walk) / turns, 0.5), w = 1 - u
      this.pos.set(0, 0, 0).addScaledVector(a, w * (1 - 2 * u)).addScaledVector(m, 4 * w * u).addScaledVector(b, u * (2 * u - 1))
      this.base.setFromAxisAngle(axis, (n + tip) * HALF).multiply(q)
      round = Math.cos(tilt) + Math.sin(tilt)
      const e = ease.inOut(f), mix = THREE.MathUtils.lerp
      slot.x = mix(this.was.x, this.slot.x, e); slot.z = mix(this.was.z, this.slot.z, e); slot.floor = mix(this.was.floor, this.slot.floor, e); slot.size = mix(this.was.size, this.slot.size, e)
      const landed = n + (tip >= 1 ? 1 : 0)
      if (landed > this.leg.done) { this.leg.done = landed; if (this.lift < 0.03) { this.squash = Math.max(this.squash, 0.13); thud(this) } }
      if (raw >= 1) { this.pos.copy(b); this.leg = null }
    }
    if (this.lift > 0 || this.rise > 0) {
      this.rise -= GRAVITY * dt
      this.lift += this.rise * dt
      if (this.lift <= 0) { this.lift = 0; this.rise = 0; this.squash = 0.22; thud(this) }
    }
    this.squash *= Math.exp(-dt * 17)
    this.pop = Math.min(1, this.pop + dt * 5)
    if (this.sit > 0) this.sit = Math.min(1, this.sit + dt * 3.2)
    const size = BIG * slot.size * (this.pop < 1 ? 0.5 + 0.5 * ease.back(this.pop) : 1)
    o.position.copy(this.pos)
    o.position.x += slot.x; o.position.z += slot.z
    o.position.y += (DIE / 2) * size * round * (1 - this.squash * 0.5) + slot.floor * DIE * size * 1.02 + this.lift - this.sit * 0.035
    o.scale.set(size * (1 + this.squash * 0.42), size * (1 - this.squash * 0.5), size * (1 + this.squash * 0.42))
    o.quaternion.copy(this.base)
    if (this.sit > 0) o.quaternion.premultiply(turn.setFromAxisAngle(this.heading, ease.out(this.sit) * 0.2))
    if (this.flip > 0) {
      this.flip = Math.min(1, this.flip + dt * 4.4)
      if (this.flip > 0.45 && this.flipTo) { this.repaint(this.flipTo); this.flipTo = null; o.quaternion.copy(this.base) }
      o.quaternion.premultiply(turn.setFromAxisAngle(axle.crossVectors(UP, this.heading).normalize(), ease.inOut(this.flip) * Math.PI * 2))
      if (this.flip >= 1) this.flip = 0
    }
  }
}
