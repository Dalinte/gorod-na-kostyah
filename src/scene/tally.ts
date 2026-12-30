import * as THREE from 'three'
import { COMBOS, WEAK_COMBOS } from '../content/index.ts'
import type { ComboId, LaunchEvent } from '../core/types.ts'
import { h, num } from '../ui/dom.ts'
import { glyph } from '../ui/glyph.ts'
import { comboName } from '../ui/account.ts'
import { COINS, CONFETTI, FLASH, GLINT, MOTES, SPARKS, STARS, WAVE } from './faces.ts'
import { rnd, type Fx } from './fx.ts'
import type { Labels } from './labels.ts'
import type { Models } from './models.ts'
import { ease } from './motion.ts'
import type { Rider } from './rider.ts'
import type { Stage } from './stage.ts'

/** Ось весов в клетке казны и плечо чаши: договор с моделями. */
const AXIS = new THREE.Vector3(0, 1.02, 0.37), ARM = 0.4, EAR = 0.02
/** Места кубиков в чаше: три внизу, три сверху, один на верхушке. */
const HEAP: readonly (readonly [number, number, number])[] = [[-0.075, 0, 0.045], [0.075, 0, 0.045], [0, 0, -0.08], [0.06, 0.13, -0.03], [-0.065, 0.13, -0.02], [0.005, 0.13, 0.075], [0, 0.255, 0.01]]
export const SMALL = 0.33

/** Насколько велик итог рядом с целью: от тихого стука до праздника на весь город. */
export function tierOf(total: number, gathered: number, tribute: number): 0 | 1 | 2 | 3 {
  const share = total / Math.max(1, tribute)
  return share >= 1 || (gathered >= tribute && gathered - total < tribute) ? 3 : share >= 0.4 ? 2 : share >= 0.12 ? 1 : 0
}

/** Насколько казна рада комбинации. 0: Пара, Две пары или ничего, их она просто называет. 1: Сет, Малый стрит, Фулл-хаус. 2: Каре и всё, что старше. */
export const joyOf = (id: ComboId): 0 | 1 | 2 => (WEAK_COMBOS.has(id) ? 0 : COMBOS.find((c) => c.id === id)!.mult < 6 ? 1 : 2)

/** Итог постоит над казной столько секунд, чтобы его прочли, и столько летит в полосу пути. */
const HOLD = 0.8, FLY = 0.45

/** Весы казны: чаши качаются от каждого кубика, табличка копит звёзды, бьёт по ним множителем и отдаёт итог полосе пути. Она есть только во время хода. */
export class Scales {
  private readonly stage: Stage
  private readonly fx: Fx
  private readonly group = new THREE.Group()
  private readonly models: Models
  private readonly beam = new THREE.Group()
  private readonly pans: readonly [THREE.Group, THREE.Group] = [new THREE.Group(), new THREE.Group()]
  private readonly weights: THREE.Mesh[] = []
  /** Дно чаши под точкой подвеса. */
  private bowl = -0.385
  private readonly heap: Rider[] = []
  private at: THREE.Vector3 | null = null
  private tilt = 0; private spin = 0; private aim = 0
  private swing: [number, number] = [0, 0]; private sway: [number, number] = [0, 0]
  private running = false
  private landed = 0
  /** Казна уже объявила комбинацию: сумма больше не растёт от опоздавших. */
  private counted = false
  private sum = 0
  /** Очки, которые казна получила сама, без приехавшего кубика. */
  private bonus = 0
  private shown = 0
  private mult = 0
  private leaving = 0

  private readonly combo = h('div', { class: 'scales-combo' })
  private readonly left = h('b', { class: 'scales-sum' })
  private readonly right = h('b', { class: 'scales-mult' })
  /** «× 2» после комбинации. Пока кубики едут, здесь копится то, что к множителю прибавил город: «+1 ×». */
  private readonly times = h('span', { class: 'scales-times' })
  private readonly total = h('div', { class: 'scales-total' })
  private readonly board = h('div', { class: 'scales-board' }, this.combo, h('div', { class: 'scales-row' }, this.left, glyph('points'), this.times), this.total)
  private readonly el = h('div', { class: 'scales', 'data-mode': 'off' }, this.board)
  private readonly signAt = new THREE.Vector3()

  constructor(stage: Stage, models: Models, fx: Fx, labels: Labels) {
    this.stage = stage
    this.fx = fx
    this.models = models
    this.group.add(this.beam, ...this.pans)
    stage.scene.add(this.group)
    this.group.visible = false
    labels.pin(this.el, () => this.at && this.signAt, this.board)
    this.hang()
  }

  /** Модели приехали: коромысло и чаши встают на ось, гири ждут в правой чаше. */
  furnish() {
    this.beam.add(this.models.make('scale_beam'))
    for (const pan of this.pans) pan.add(this.models.make('scale_pan'))
    this.bowl = new THREE.Box3().setFromObject(this.models.make('scale_pan')).min.y + 0.045
    const brass = new THREE.MeshStandardMaterial({ color: '#e0ab3c', roughness: 0.3, metalness: 0.85 })
    for (let i = 0; i < 6; i++) {
      const r = 0.085 - i * 0.007, w = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.9, r, 0.062, 14), brass)
      w.position.y = this.bowl + 0.03 + i * 0.062
      w.castShadow = true; w.visible = false
      this.pans[1].add(w)
      this.weights.push(w)
    }
  }

  /** Поставить весы у казны этой земли. null: казны нет. */
  stand(cell: THREE.Vector3 | null) {
    this.at = cell && cell.clone()
    this.group.visible = !!cell
    if (cell) { this.group.position.copy(cell).add(AXIS); this.signAt.copy(cell).add(new THREE.Vector3(-0.1, 1.72, 0.2)) }
    this.empty()
  }

  /** Куда летит кубик: край левой чаши. */
  readonly pan = () => { this.pans[0].getWorldPosition(mouth); mouth.y += this.bowl + 0.05; return mouth.clone() }
  get mouth() { return this.pan() }
  /** Середина таблички: сюда слетаются огоньки множителя. */
  get sign() { return this.signAt }

  hide() { this.el.dataset.mode = 'off' }

  /** `plain`: о комбинациях игрок ещё не знает, и на табличке одни очки. */
  start(plain = false) {
    clearTimeout(this.leaving)
    this.el.classList.toggle('plain', plain)
    this.arrive?.()
    this.empty()
    this.sum = this.shown = this.mult = this.landed = this.bonus = 0
    this.counted = false
    this.el.dataset.mode = 'live'
    delete this.el.dataset.joy
    this.combo.textContent = this.total.textContent = this.right.textContent = ''
    this.total.style.visibility = ''
    for (const el of [this.times, this.left, this.total]) el.getAnimations().forEach((a) => a.cancel())
    this.times.replaceChildren()
    this.left.textContent = '0'
  }

  /** Множитель словами формулы у лотка. */
  private multiply(mult: number) { this.right.textContent = short(mult); this.times.replaceChildren(h('i', null, '×'), this.right) }

  /** Кубик упал в чашу. `points` это то, что казна зачтёт. */
  land(r: Rider, points: number, crowd: boolean) {
    if (!this.counted) this.sum += points
    this.landed++
    this.spin += Math.min(3.2, 1.1 + Math.log10(1 + points) * 0.7) * (crowd ? 0.45 : 1)
    this.sway[0] += (rnd() - 0.5) * 5
    this.aim = 0.27 * (1 - Math.exp(-this.landed / 5))
    const at = this.mouth
    // Без очков кубик просто падает в чашу: ни монет, ни блеска.
    if (points) {
      this.beat(this.left, crowd ? 1.14 : 1.3)
      this.fx.burst(GLINT, crowd ? 1 : 2, at)
      if (!crowd) this.fx.burst(COINS, 3, at, undefined, this.at!.y + 0.05, 0.75)
    }
    const slot = HEAP[this.heap.length]
    if (slot) {
      this.heap.push(r)
      this.pans[0].add(r.object)
      r.object.position.set(slot[0], this.bowl + slot[1] + 0.07, slot[2])
      r.object.scale.setScalar(SMALL)
      r.view.lay(r.face, rnd() * 1.6 - 0.8)
      r.view.show(r.view.top, r.pips, r.face)
    } else r.object.visible = false
    this.wake()
  }

  /** Очки кубику, который уже в чаше. */
  owe(points: number) { if (this.counted) return; this.sum += points; this.beat(this.left, 1.2); this.wake() }

  /** Казна получила очки или множитель ещё по дороге. */
  gather(e: Extract<LaunchEvent, { e: 'treasury' }>, skipped: boolean) {
    if (e.sum !== this.bonus) { this.sum += e.sum - this.bonus; this.bonus = e.sum; if (!skipped) { this.beat(this.left, 1.25); this.spin += 1.1 } }
    if (e.mult !== this.mult) { this.mult = e.mult; this.right.textContent = '+' + short(this.mult); this.times.replaceChildren(...(this.mult ? [this.right, glyph('mult')] : [])); if (!skipped) { this.beat(this.times, 1.5); this.sway[1] += 3 } }
    this.wake()
  }

  /** Перед итогом весы замирают на вдохе, а множитель отступает для удара. */
  hush() {
    this.spin += 2.2; this.sway[0] += 3; this.sway[1] -= 3; this.wake()
    this.move(this.times, [{ translate: '0' }, { translate: '1.3rem', scale: 1.25 }], 190, 'cubic-bezier(.2,.7,.4,1)', 'forwards')
  }

  count(e: LaunchEvent, skipped: boolean) {
    const at = this.pans[1].getWorldPosition(new THREE.Vector3()).setY(this.group.position.y + this.bowl + 0.1)
    this.counted = true
    if (e.e === 'combo') {
      this.sum = this.shown = e.sum
      this.left.textContent = num(e.sum); this.multiply(e.mult)
      const joy = Math.max(joyOf(e.combo), e.small ? joyOf(e.small.combo) : 0) as 0 | 1 | 2
      this.combo.textContent = comboName(e.combo, e.small?.combo)
      // Две казны: оба множителя видны порознь, и только потом они сходятся в одно число. Прибавки ложатся сверху, а не в одну из казён: «6 × 8 + 3».
      if (e.small && e.small.other > 1) { const extra = e.mult - e.small.mult * e.small.other; this.right.textContent = `${short(e.small.mult)} × ${short(e.small.other)}${extra > 0.04 ? ` + ${short(extra)}` : ''}` }
      this.el.dataset.joy = String(joy)
      this.weigh(1 + joy, skipped)
      if (skipped) return
      this.beat(this.combo, [1.15, 1.7, 2.1][joy]!); this.beat(this.times, [1.25, 1.8, 2.3][joy]!)
      if (joy) { this.fx.burst(GLINT, 4 * joy, at); this.fx.burst(SPARKS, joy > 1 ? 26 : 8, at) }
      if (joy > 1) { this.fx.burst({ ...FLASH, size: 1.5, life: 0.3 }, 1, at); this.fx.burst({ ...WAVE, shape: 'hoop', size: 0.5, grow: 3.2, life: 0.45, alpha: 0.55 }, 1, this.mouth.setY(this.at!.y + 0.06)) }
      // Кубики комбинации подпрыгивают в чаше.
      if (joy) for (const r of this.heap) if (e.runners.includes(r.id)) this.fx.burst(MOTES, 3 * joy, r.object.getWorldPosition(new THREE.Vector3()))
    } else if (e.e === 'scoreStep' || e.e === 'paintSet') {
      const mult = e.mult, sum = e.e === 'scoreStep' ? e.sum : this.sum, grew = mult / Math.max(0.1, Number(this.right.dataset.v ?? 1))
      if (sum !== this.sum) { this.sum = this.shown = sum; this.left.textContent = num(sum); if (!skipped) this.beat(this.left, 1.5) }
      this.multiply(mult)
      this.weigh(this.weights.filter((w) => w.visible).length + 1, skipped)
      if (skipped) return
      this.beat(this.right, Math.min(2.2, 1.45 + grew * 0.12))
      this.fx.burst(GLINT, 2, at); this.fx.burst(SPARKS, 7, at); this.fx.burst(MOTES, 5, this.signAt)
    } else if (e.e === 'total') {
      this.left.textContent = num(e.sum); this.multiply(e.mult)
      this.total.textContent = num(e.total)
      const tier = tierOf(e.total, e.gathered, e.tribute)
      this.el.dataset.mode = 'done'
      this.total.style.setProperty('--grow', String([1, 1.12, 1.32, 1.55][tier]))
      this.spin -= 5 + tier * 2; this.aim = 0; this.sway[0] += 7; this.sway[1] -= 7
      if (skipped) return
      // Множитель бьёт по звёздам, и на их месте вырастает итог: удар приходится на первый же миг.
      this.move(this.times, [{ translate: '1.3rem', scale: 1.25 }, { translate: '-2.6rem', scale: 1.5, offset: 0.4 }, { translate: '0' }], 260, 'cubic-bezier(.5,0,.6,1)')
      this.move(this.left, [{ translate: '0' }, { translate: '-.7rem', rotate: '-5deg', offset: 0.42 }, { translate: '0' }], 300, 'ease-out')
      this.move(this.total, [{ scale: 2.7, opacity: 0.2, offset: 0 }, { scale: 0.93, opacity: 1, offset: 0.26 }, { scale: 1.06, offset: 0.5 }, { scale: 1, offset: 1 }], 430, 'cubic-bezier(.3,0,.5,1)')
    }
    this.right.dataset.v = String('mult' in e ? e.mult : 1)
    this.wake()
  }

  /** Долететь сразу: ход оборвали или начался следующий. */
  private arrive: (() => void) | null = null
  /** Итог поднимается с таблички и летит на место этого хода в полосе пути. Табличка гаснет, число остаётся там. */
  send(spot: HTMLElement) {
    const place = spot.querySelector<HTMLElement>('b')
    if (!place) return
    const copy = h('b', { class: 'total-fly' }, this.total.textContent)
    let t = 0, way: { x: number; y: number; dx: number; dy: number; size: number } | null = null, stop = () => {}
    place.style.visibility = 'hidden'
    const land = (this.arrive = () => { this.arrive = null; stop(); copy.remove(); place.style.visibility = '' })
    stop = this.stage.animate((dt) => {
      if ((t += dt) < HOLD) return
      if (!way) {
        const a = this.total.getBoundingClientRect(), b = spot.getBoundingClientRect()
        way = { x: a.x + a.width / 2, y: a.y + a.height / 2, dx: b.x + b.width / 2 - a.x - a.width / 2, dy: b.y + b.height / 2 - a.y - a.height / 2, size: Math.min(1, (b.height * 0.62) / a.height) }
        copy.style.fontSize = getComputedStyle(this.total).fontSize
        document.body.append(copy)
        this.total.style.visibility = 'hidden'
        this.el.dataset.mode = 'off'
      }
      const k = Math.min(1, (t - HOLD) / FLY), e = ease.inOut(k)
      copy.style.transform = `translate(-50%,-50%) translate(${(way.x + way.dx * e).toFixed(1)}px,${(way.y + way.dy * e - Math.sin(k * Math.PI) * 46).toFixed(1)}px) scale(${(1 + (way.size - 1) * e + Math.sin(k * Math.PI) * 0.16).toFixed(3)})`
      if (k < 1) return
      // Дальше дело полосы пути: пластина ждала это число и сама вздрагивает.
      land()
      return false
    })
  }

  /** Ход кончился: табличка уходит сразу, кубики ещё полежат в чаше. */
  leave() {
    this.arrive?.()
    this.hide()
    clearTimeout(this.leaving)
    this.leaving = window.setTimeout(() => this.empty(), 1600)
  }

  /** Праздник по размеру итога: монеты, волна по городу, салют. */
  feast(tier: 0 | 1 | 2 | 3, share: number) {
    if (!this.at) return
    const at = this.mouth, floor = this.at.y + 0.05, centre = this.group.position.clone()
    this.fx.burst(FLASH, 1, centre, undefined, -99, 1)
    this.fx.burst({ ...FLASH, size: 1.6 + tier * 0.9, life: 0.35, alpha: 0.5 }, 1, centre)
    this.fx.burst({ ...WAVE, shape: 'hoop', size: 0.9, grow: 4 + tier * 3, life: 0.5 + tier * 0.12, alpha: 0.4 + tier * 0.12 }, 1, at.clone().setY(floor))
    this.fx.burst(COINS, [7, 16, 34, 60][tier]!, at, UPWARD, floor, 0.95 + tier * 0.2)
    this.fx.burst(SPARKS, [8, 18, 34, 50][tier]!, at, UPWARD, floor, 1 + tier * 0.25)
    if (tier >= 2) this.fx.burst(MOTES, 26, centre, UPWARD, -99, 1.8)
    if (tier < 3) return
    this.fx.burst(CONFETTI, 46, centre, UPWARD, floor, 1.9)
    // Салют над городом: чем больше перебор, тем он дольше.
    const shots = Math.min(9, 4 + Math.floor(Math.log2(Math.max(1, share)) * 1.3))
    for (let i = 0; i < shots; i++) {
      const p = centre.clone().add(new THREE.Vector3(-1 - rnd() * 7.5, 1.1 + rnd() * 1.1, -1.8 + rnd() * 3.2)), wait = 0.16 + i * 0.19, hue = SALUTE[i % SALUTE.length]!
      this.fx.burst({ ...SPARKS, colors: hue, size: 0.1, life: 0.95, speed: 3.5, spread: 6, gravity: 2.4, drag: 2.2, stretch: 0.3 }, 34, p, undefined, -99, 1, wait)
      this.fx.burst({ ...FLASH, colors: hue, size: 1.1 }, 1, p, undefined, -99, 1, wait)
      if (i % 2 === 0) this.fx.burst(STARS, 5, p, undefined, -99, 1.3, wait)
    }
  }

  /** Цель раунда собрана: из казны бьёт залп золотых искр и звёзд. `big`: собрана последняя цель города. Всё гаснет за секунду. */
  volley(big: boolean, calm: boolean) {
    if (!this.at) return
    const from = this.group.position.clone().add(CROWN), floor = this.at.y + 0.05, n = (big ? 2 : 1) * (calm ? 0.5 : 1)
    this.fx.burst({ ...FLASH, colors: ['#ffd76a'], size: big ? 4.4 : 3.2, life: 0.4 }, 1, from)
    this.fx.burst({ ...WAVE, shape: 'hoop', colors: ['#ffd24a'], size: 0.8, grow: big ? 9 : 6, life: 0.55, alpha: 0.8 }, 1, from.clone().setY(floor))
    // Над казной висит её табличка, поэтому бьём веером в обе стороны и на зрителя: искры видно вокруг неё.
    this.fx.burst(VOLLEY, 54 * n, from, UPRIGHT, floor, 1)
    this.fx.burst(VOLLEY_STARS, 18 * n, from, UPRIGHT, floor, 1)
    this.fx.burst(GLINT, 5 * n, from)
    // Следом рвётся в воздухе рядом: залп, а не хлопок.
    for (const [x, y, late] of big ? BURSTS : BURSTS.slice(0, 2)) {
      const p = from.clone().add(new THREE.Vector3(x, y, 0))
      this.fx.burst({ ...VOLLEY, spread: 6, speed: 3, gravity: 2.2, life: 0.55 }, 26 * n, p, undefined, -99, 1, late)
      this.fx.burst({ ...VOLLEY_STARS, spread: 6, speed: 2, life: 0.5 }, 8 * n, p, undefined, -99, 1, late)
      this.fx.burst({ ...FLASH, colors: ['#ffe39a'], size: 1.7, life: 0.26 }, 1, p, undefined, -99, 1, late)
    }
  }

  /** Снять кубики и гири. */
  empty() {
    for (const r of this.heap) r.view.dispose()
    this.heap.length = 0
    for (const w of this.weights) w.visible = false
    this.aim = 0
    this.wake()
  }

  private weigh(n: number, skipped: boolean) {
    this.weights.forEach((w, i) => { const on = i < n; if (on && !w.visible && !skipped) { this.spin -= 2.6; this.sway[1] += 4 } w.visible = on })
    this.aim = 0.12 - n * 0.055
  }

  private wake() {
    if (this.running) return
    this.running = true
    this.stage.animate((dt) => {
      const d = Math.min(dt, 0.02)
      for (let left = Math.min(dt, 0.1); left > 0; left -= d) {
        this.spin += (-70 * (this.tilt - this.aim) - 4.6 * this.spin) * d
        this.tilt = Math.max(-0.42, Math.min(0.42, this.tilt + this.spin * d))
        for (const i of [0, 1] as const) { this.sway[i] += (-120 * this.swing[i] - 4 * this.sway[i]) * d; this.swing[i] = Math.max(-0.5, Math.min(0.5, this.swing[i] + this.sway[i] * d)) }
        if (d <= 0) break
      }
      // Сумма не прыгает, а быстро набегает.
      if (this.shown !== this.sum) { this.shown += (this.sum - this.shown) * Math.min(1, dt * 16); if (Math.abs(this.sum - this.shown) < 0.6) this.shown = this.sum; this.left.textContent = num(this.shown) }
      this.hang()
      const calm = Math.abs(this.tilt - this.aim) + Math.abs(this.spin) + Math.abs(this.swing[0]) + Math.abs(this.swing[1]) + Math.abs(this.sway[0]) + Math.abs(this.sway[1]) < 0.02 && this.shown === this.sum
      if (calm) { this.running = false; return false }
      return true
    })
  }

  /** Коромысло наклоняется, чаши висят отвесно и чуть покачиваются. */
  private hang() {
    this.beam.rotation.z = this.tilt
    const c = Math.cos(this.tilt), s = Math.sin(this.tilt)
    ;([-1, 1] as const).forEach((side, i) => {
      const pan = this.pans[i]!, x = side * ARM
      pan.position.set(x * c - EAR * s, x * s + EAR * c, 0)
      pan.rotation.z = this.swing[i as 0 | 1]
    })
  }

  private beat(el: HTMLElement, from: number) { this.move(el, [{ scale: from }, { scale: 1 }], 260, 'cubic-bezier(.2,1.4,.4,1)') }
  /** Новое движение предмета обрывает прошлое и идёт со скоростью игры. */
  private move(el: HTMLElement, frames: Keyframe[], duration: number, easing: string, fill: FillMode = 'none') {
    el.getAnimations().forEach((a) => a.cancel())
    el.animate(frames, { duration, easing, fill }).updatePlaybackRate(Math.max(0.5, this.stage.speed))
  }
}

/** Откуда бьёт залп: перед фасадом казны, чуть выше её весов. */
const CROWN = new THREE.Vector3(-0.1, 0.1, 0.35), UPRIGHT = new THREE.Vector3(-0.35, 0.95, 0.2)
/** Разрывы рядом с казной: куда от неё и через сколько секунд. Два обычных, ещё три на последней цели города. */
const BURSTS: readonly (readonly [x: number, y: number, late: number])[] = [[-1.25, 0.75, 0.12], [0.6, 0.3, 0.2], [-2.3, 0.5, 0.24], [-0.5, 1.35, 0.3], [-1.6, 1.25, 0.34]]
const VOLLEY = { ...SPARKS, colors: ['#ffd76a', '#fff3c4', '#ffb52e'], size: 0.12, life: 0.72, speed: 5.4, spread: 1.05, gravity: 5, drag: 1.6, stretch: 0.36 }
const VOLLEY_STARS = { ...STARS, colors: ['#ffd84a', '#ffe98f', '#ffb93a'], light: 0.75, size: 0.34, grow: 0.6, life: 0.75, speed: 4.2, spread: 1, gravity: 3.6, drag: 1.7 }
const mouth = new THREE.Vector3(), UPWARD = new THREE.Vector3(-0.35, 1.5, 0.3)
const SALUTE = [['#ffd76a', '#fff3c4'], ['#ff7a5a', '#ffc0a0'], ['#8fe0ff', '#e0f8ff'], ['#c79bff', '#f0dcff'], ['#8ff0b8', '#e0ffe8']]
const short = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 1 })
