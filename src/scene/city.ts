import * as THREE from 'three'
import { BUILDINGS } from '../content/index.ts'
import { RING } from '../core/board.ts'
import { isStar } from '../core/stars.ts'
import type { Building, Cell, GameEvent, PlacedPiece, RunState } from '../core/types.ts'
import { CHIMNEYS, DUST, FLASH, HEARTS, MOTES, PEBBLES, SMOKE, STEAM, WAVE, faceOf, type Face } from './faces.ts'
import { rnd, type Fx } from './fx.ts'
import type { Halos } from './halo.ts'
import { coat, ghostPaint, glow, strip, type Coat, type Models, type Part } from './models.ts'
import type { Stage } from './stage.ts'
import { ease, tween } from './motion.ts'
import { between, key, lineOf, same, SOUTH, yawTo, type Ground } from './path.ts'
import { Turns } from './marks.ts'
import { Paving, slabsOf } from './paving.ts'
import { Stars } from './stars.ts'

export interface House {
  id: number
  def: string
  level: number
  cell: Cell
  group: THREE.Group
  body: THREE.Group
  part: THREE.Object3D | null
  about: Part | null
  coat: Coat
  /** Краска окон и огней этого дома. */
  panes: readonly THREE.MeshBasicMaterial[]
  face: Face
  /** Главная черта и верх крыши в клетке дома. */
  heart: THREE.Vector3
  top: number
  /** Прыжок, приседание и наклон: пружина помнит скорость, поэтому частые удары складываются, а не спорят. */
  lift: number; rise: number
  squash: number; push: number
  /** Ход подвижной части. */
  angle: number; spin: number; blow: number
  shine: number
  tone: THREE.Color
  heat: number
  /** Сколько раз дом сработал только что: каждый следующий удар светит слабее, чтобы не выжечь картинку. */
  tired: number
  /** Дом стоит на месте: можно зажигать окна. */
  home: boolean
  closed: boolean
  /** Под мышью. */
  pointed: boolean
  /** Карта в руке может его поднять: дом зовёт к себе. */
  called: boolean
}

const color = new THREE.Color(), spot = new THREE.Vector3(), spot2 = new THREE.Vector3()
const num = (n: number | string | undefined, table: Record<string, number | readonly number[]>, level: number): number => {
  const v = typeof n === 'string' ? table[n] : n
  return typeof v === 'number' ? v : Array.isArray(v) ? (v as readonly number[])[level - 1] ?? 0 : 0
}
/** Счётчик «каждый n-й»: номер эффекта и сколько кубиков нужно. */
export function countdown(def: string, level: number): { effect: number; of: number } | null {
  const b = BUILDINGS.find((x) => x.id === def), effect = b?.effects.findIndex((e) => e.if?.nth !== undefined) ?? -1
  return b && effect >= 0 ? { effect, of: num(b.effects[effect]!.if!.nth, b.num, level) } : null
}

/** Всё, что игрок строит: дома, дорога и детали, и звёзды, к которым он её ведёт. Держит сцену в согласии с состоянием забега. */
export class City {
  readonly group = new THREE.Group()
  readonly houses = new Map<number, House>()
  /** Мостовая и детали: на время примерки новой дороги призрак прячет её. */
  readonly street = new THREE.Group()
  readonly paving: Paving
  readonly stars: Stars
  /** Удар оземь: сцена чуть вздрагивает. */
  onThud: ((power: number) => void) | null = null
  private readonly stage: Stage
  private readonly models: Models
  private readonly fx: Fx
  private readonly halos: Halos
  private readonly pieces = new Map<string, { key: string; object: THREE.Object3D; coat: Coat; def: string; cell: Cell; bump: number }>()
  private readonly studs: Studs
  private readonly turns = new Turns()
  private readonly echoes: Echoes
  private ground!: Ground
  private streetKey = ''
  private running = false
  private puff = 0
  private age = 0
  private extra: (() => void) | null = null

  constructor(stage: Stage, models: Models, fx: Fx, halos: Halos) {
    this.stage = stage
    this.models = models
    this.fx = fx
    this.halos = halos
    this.paving = new Paving(models)
    this.paving.onLand = (at) => { fx.burst(DUST, 2, at, undefined, at.y, 0.8); fx.burst(PEBBLES, 2, at, undefined, at.y + 0.03, 0.6) }
    this.studs = new Studs()
    this.echoes = new Echoes(stage, models)
    this.stars = new Stars(stage, fx)
    this.stars.onThud = (power) => this.onThud?.(power)
    this.street.add(this.paving.group, this.turns.mesh)
    // Звёзды лежат отдельно от мостовой: в примерке прячется она, а они разгораются.
    this.group.add(this.street, this.stars.mesh, this.studs.mesh, this.echoes.group)
    stage.breathe((dt) => this.breathe(dt))
  }

  clear() {
    for (const h of this.houses.values()) this.scrap(h)
    this.houses.clear()
    for (const p of this.pieces.values()) { p.object.removeFromParent(); strip(p.object) }
    this.pieces.clear()
    this.paving.clear()
    this.stars.clear()
    this.dusk()
    this.turns.mesh.visible = false
    this.streetKey = ''
    this.lights()
  }

  /** Лампы ворот, казны и земли добавляет мир: город собирает все огни в один список. */
  set lamps(add: () => void) { this.extra = add; this.lights() }

  /** `fresh`: забег только что начался, и звёзды первого раунда падают на поле, как и все следующие. */
  sync(run: RunState, ground: Ground, animate: boolean, events: readonly GameEvent[] = [], fresh = false) {
    this.ground = ground
    // В другом забеге под тем же номером стоит другой дом: сверяем и то, что это за дом.
    const alive = new Map(run.board.buildings.map((b) => [b.id, b.def]))
    for (const [id, h] of this.houses) if (alive.get(id) !== h.def) { this.houses.delete(id); this.leave(h, animate) }
    const paved = animate && events.some((e) => e.e === 'paved' || e.e === 'streetGone')
    this.pave(run, animate)
    this.stars.sync(run, ground, animate, fresh || events.some((e) => e.e === 'roundStarted' || e.e === 'starsFell'))
    for (const b of run.board.buildings) this.place(b, animate, paved ? 0.12 : 0)
    for (const h of this.houses.values()) { h.closed = run.closedBuilding === h.id; h.coat.dim.value = h.closed ? 0.85 : 0; h.heat = 0 }
    if (run.phase !== 'won') this.dusk()
    // Заряд прошлого хода сброшен: Горн остывает сразу, а не при следующем движении.
    this.wake()
    this.count(run)
    this.lights()
    this.stage.invalidate()
  }

  // ───────── Дом отвечает кубику ─────────

  /** Точка, откуда летят искры дома. */
  heart(h: House, out: THREE.Vector3) { return out.copy(h.heart).add(h.group.position) }
  roof(h: House, out: THREE.Vector3) { out.copy(h.group.position); out.y += h.top; return out }

  /** Дом сработал: прыжок, вспышка, своя черта. `crowd` от 0 до 1 говорит, сколько всего творится вокруг. */
  strike(id: number, power: number, again: boolean, crowd: number, at?: THREE.Vector3) {
    const h = this.houses.get(id)
    if (!h) return
    // Дом тяжёлый: пока он в воздухе, новый удар почти не добавляет высоты.
    const kick = (again ? 0.6 : 1) * Math.max(0, 1 - h.lift / 0.1)
    h.rise = Math.max(h.rise, (1.15 + power * 0.5) * kick)
    h.push -= (3.4 + power * 1.6) * kick
    h.tone.set(again ? '#cfeeff' : h.face.tone)
    h.shine = Math.max(h.shine, again ? 0.3 : 0.36 + power * 0.2)
    this.kickPart(h, power * kick)
    const heart = this.heart(h, spot), keep = (1 - crowd * 0.6) / (1 + h.tired * 1.4), late = h.def === 'hammer' || h.def === 'brander' ? 0.09 : 0
    if (again) this.echoes.show(h)
    for (const [burst, n] of h.face.throws) this.fx.burst(burst, n * keep * (again ? 0.4 : 0.75 + power * 0.4), heart, OUT, h.group.position.y + 0.06, 0.85 + power * 0.25, late)
    if (h.face.touch && at) this.fx.burst(h.face.touch[0], h.face.touch[1] * keep, at, undefined, at.y - 0.18, 0.7, late)
    if (!again && h.tired < 0.5) this.fx.burst(FLASH, 1, heart, undefined, -99, 1, late)
    h.tired += 0.5
    this.wake()
  }

  /** Горн и Амбар копят заряд: дом раскаляется или наливается светом. */
  charge(id: number, to: number) {
    const h = this.houses.get(id)
    if (!h) return
    h.heat = Math.min(1, to / (h.face.tone === '#ff9a4a' ? 14 : 60))
    this.wake()
  }
  tick(id: number, to: number, of: number) { const h = this.houses.get(id); if (h) { this.studs.set(id, to % of); this.wake() } }

  /** Указатель, ухаб, площадь: деталь под кубиком подскакивает. */
  nudge(cell: Cell, power = 1) { const p = this.pieces.get(key(cell)); if (p) { p.bump = Math.max(p.bump, power); this.wake() } }

  /** Волна от казны: дома подпрыгивают один за другим, пока она бежит по городу. */
  wave(from: THREE.Vector3, power: number) {
    const line = [...this.houses.values()].map((h) => ({ h, far: h.group.position.distanceTo(from) })).sort((a, b) => a.far - b.far)
    let t = 0, i = 0
    this.stage.animate((dt) => {
      t += dt
      for (; i < line.length && line[i]!.far / 11 <= t; i++) {
        const { h } = line[i]!
        h.rise = Math.max(h.rise, 1.5 * power * Math.max(0, 1 - h.lift / 0.1)); h.push -= 4 * power; h.tone.set('#ffe2a0'); h.shine = Math.max(h.shine, 0.45 * power)
        this.fx.burst(MOTES, 4 * power, this.roof(h, spot))
        this.wake()
      }
      return i < line.length
    })
  }

  /** Окна горят праздником: последняя цель города собрана. Гаснут, когда на столе другой город. */
  private festive = false
  /** От казны по городу бежит свет: дом за домом разгораются окна, и до конца они горят вдвое ярче. */
  blaze(from: THREE.Vector3, calm: boolean) {
    const line = [...this.houses.values()].map((h) => ({ h, far: h.group.position.distanceTo(from) })).sort((a, b) => a.far - b.far)
    this.festive = true
    this.lights()
    let t = 0, i = 0
    this.stage.animate((dt) => {
      if (!this.festive) return false
      t += dt
      for (; i < line.length && line[i]!.far / 12 <= t; i++) {
        const { h } = line[i]!, g = h.group.position
        h.tone.set('#ffd98a'); h.shine = Math.max(h.shine, 0.7)
        for (const p of h.panes) p.color.setScalar(PANES)
        if (!calm) h.rise = Math.max(h.rise, 1.4)
        for (const l of this.models.lamps(h.def)) this.fx.burst({ ...FLASH, colors: ['#ffdf8a'], size: 0.5 + l.size, life: 0.5, alpha: 0.9 }, 1, spot.copy(l.at).add(g))
        this.fx.burst(MOTES, 5, this.roof(h, spot))
        this.wake()
      }
      this.warm(Math.min(1, t / 0.8))
      return t < 0.8 || i < line.length
    })
  }
  /** Огни ворот и казны и все ореолы: 0 как всегда, 1 праздник. */
  private warm(k: number) { glow.color.setScalar(1 + k * (PANES - 1)); this.halos.power.value = 1 + k * 1.1 }
  /** Праздник кончился: на столе другой город или другой раунд. */
  private dusk() {
    if (!this.festive) return
    this.festive = false
    this.warm(0)
    for (const h of this.houses.values()) for (const p of h.panes) p.color.setScalar(1)
    this.lights()
  }

  /** Дом, который несут на новое место, бледнеет на старом. */
  fade(id: number | null) { for (const h of this.houses.values()) h.coat.dim.value = h.closed ? 0.85 : h.id === id ? 0.7 : 0 }

  /** Когда дома начали звать: пульс идёт от середины, и без анимаций свет не застывает на слабой точке. */
  private since = 0
  /** Эти дома карта в руке может поднять: они светятся целиком и дышат. */
  beckon(ids: ReadonlySet<number>) {
    let changed = false
    for (const h of this.houses.values()) if (h.called !== ids.has(h.id)) { h.called = ids.has(h.id); if (h.called) h.rise = Math.max(h.rise, 1.1); changed = true }
    if (changed) { this.since = this.age; this.wake() }
  }

  /** Дома, улучшение которых лежит среди карт. */
  private ready: ReadonlySet<number> = new Set()
  /** Эти дома можно улучшить: у основания горит ровный тёплый свет. Зовёт он вполголоса, громко зовёт карта в руке. */
  hint(ids: ReadonlySet<number>) {
    if (ids.size === this.ready.size && [...ids].every((id) => this.ready.has(id))) return
    this.ready = ids
    this.lights()
  }

  /** Подсветить дом под мышью. null гасит. */
  glow(id: number | null) {
    let changed = false
    for (const h of this.houses.values()) if (h.pointed !== (h.id === id)) { h.pointed = h.id === id; changed = true }
    if (changed) this.wake()
  }

  private kickPart(h: House, power: number) {
    if (!h.about) return
    if (h.def === 'hammer' || h.def === 'brander') h.blow = 0.0001
    else if (h.about.kind === 'pump') h.part!.scale.y = 1.9
    else if (h.about.kind === 'spin') h.spin += (h.def === 'milestone' ? 11 : 9) * (0.7 + power * 0.4)
    else h.spin += (h.angle >= 0 ? -1 : 1) * 7 * (0.7 + power * 0.3)
  }

  // ───────── Движение ─────────

  private wake() {
    if (this.running) return
    this.running = true
    this.stage.animate((dt) => { const busy = this.move(dt); if (!busy) this.running = false; return busy })
  }

  private move(dt: number): boolean {
    let busy = this.paving.update(dt)
    // Длинный кадр делим: пружина на большом шаге разлетается.
    const steps = Math.max(1, Math.ceil(dt / 0.017)), d = dt / steps
    for (const h of this.houses.values()) {
      for (let i = 0; i < steps; i++) {
        if (h.lift > 0 || h.rise > 0) { h.rise -= 17 * d; h.lift += h.rise * d; if (h.lift <= 0) { if (h.rise < -0.9) h.push -= 1.6; h.lift = 0; h.rise = 0 } }
        h.push += (-460 * h.squash - 17 * h.push) * d
        h.squash += h.push * d
      }
      h.squash = Math.max(-0.42, Math.min(0.42, h.squash))
      const calm = Math.abs(h.squash) < 0.002 && Math.abs(h.push) < 0.05 && h.lift === 0
      if (calm) { h.squash = 0; h.push = 0 }
      h.body.position.y = h.lift
      h.body.scale.set(1 - h.squash * 0.55, 1 + h.squash, 1 - h.squash * 0.55)
      h.shine = h.shine < 0.012 ? 0 : h.shine * Math.exp(-dt * 8.5)
      h.tired = Math.max(0, h.tired - dt * 2.6)
      this.light(h)
      const turning = this.swing(h, dt)
      busy = busy || !calm || h.shine > 0 || turning
    }
    for (const p of this.pieces.values()) if (p.bump > 0) {
      p.bump = Math.max(0, p.bump - dt * 4)
      const s = Math.sin(p.bump * Math.PI * 2) * p.bump
      p.object.scale.set(1 - s * 0.16, 1 + s * 0.34, 1 - s * 0.16)
      p.coat.flash.value.set('#ffe2a0').multiplyScalar(p.bump * 0.6)
      busy = true
    }
    if (this.studs.move(dt)) busy = true
    if (this.echoes.move(dt)) busy = true
    return busy
  }

  /** Свет самого дома складывается из вспышки, жара, наведения и зова. */
  private light(h: House) {
    const flash = h.coat.flash.value.copy(h.tone).multiplyScalar(h.shine)
    if (h.heat > 0) flash.add(color.set('#ff6a1c').multiplyScalar(h.heat * 0.3))
    if (h.pointed) flash.add(color.set('#ffd08a').multiplyScalar(0.3))
    if (h.called) flash.add(color.set('#ffb83a').multiplyScalar(0.5 + 0.28 * Math.sin((this.age - this.since) * 4.4)))
  }

  /** Подвижная часть: колесо крутится по инерции, колокол качается, молот бьёт. */
  private swing(h: House, dt: number): boolean {
    const p = h.part, a = h.about
    if (!p || !a) return false
    if (h.blow > 0) {
      // Замах, удар, отдых на наковальне, возврат.
      h.blow += dt
      const t = h.blow, k = t < 0.07 ? ease.out(t / 0.07) * -0.25 : t < 0.12 ? -0.25 + 1.25 * ease.in((t - 0.07) / 0.05) : t < 0.17 ? 1 : 1 - ease.inOut(Math.min(1, (t - 0.17) / 0.2))
      if (a.kind === 'pump') p.position.y = a.at[1] - 0.18 * k
      else p.rotation[a.axis] = -0.6 * k
      if (t < 0.37) return true
      h.blow = 0
      p.position.y = a.at[1]; p.rotation[a.axis] = 0
      return false
    }
    if (a.kind === 'pump') { p.scale.y += (1 - p.scale.y) * Math.min(1, dt * 7); return Math.abs(p.scale.y - 1) > 0.02 }
    if (h.spin === 0 && h.angle === 0) return false
    if (a.kind === 'spin') {
      h.angle += h.spin * dt
      h.spin *= Math.exp(-dt * 1.7)
      if (h.spin < 0.5) h.spin = 0
    } else {
      h.spin += (-95 * h.angle - 3.2 * h.spin) * dt
      h.angle = Math.max(-0.7, Math.min(0.7, h.angle + h.spin * dt))
      if (Math.abs(h.angle) < 0.006 && Math.abs(h.spin) < 0.06) { h.angle = 0; h.spin = 0 }
    }
    p.rotation[a.axis] = a.axis === 'z' && a.kind === 'spin' ? -h.angle : h.angle
    return h.spin !== 0
  }

  /** Город живёт и без кубиков: колесо в воде крутится, пламя на свечах дрожит, из труб вьётся дым. */
  private breathe(dt: number) {
    this.age += dt
    for (const h of this.houses.values()) {
      if (h.called) this.light(h)
      if (!h.part || !h.about) continue
      if (h.def === 'mill' && h.spin < 0.7) { h.angle += 0.5 * dt; h.part.rotation.z = -h.angle }
      if (h.about.kind === 'pump' && h.def !== 'brander') { const t = this.age * 9 + h.id * 2; h.part.scale.set(1 + Math.sin(t * 1.3) * 0.05, 1 + Math.sin(t) * 0.09 + Math.sin(t * 2.3) * 0.05 + h.shine * 0.8, 1) }
    }
    this.puff -= dt
    if (this.puff > 0) return
    const pipes: [House, readonly [number, number, number, string?]][] = []
    for (const h of this.houses.values()) if (h.home && !h.closed) for (const c of CHIMNEYS[h.def] ?? []) pipes.push([h, c])
    this.puff = pipes.length ? Math.max(0.12, 1.1 / pipes.length) : 1
    const next = pipes[Math.floor(rnd() * pipes.length)]
    if (!next) return
    const [h, [x, y, z, kind]] = next
    spot2.set(x, y, z).add(h.group.position)
    this.fx.whiff(kind === 'steam' ? LAZY_STEAM : LAZY_SMOKE, spot2, DRIFT)
    if (kind === 'ember' && rnd() > 0.5) this.fx.whiff(LAZY_EMBER, spot2, DRIFT)
  }

  // ───────── Стройка ─────────

  private place(b: Building, animate: boolean, wait: number) {
    const old = this.houses.get(b.id)
    if (old && old.def === b.def && old.level === b.level) {
      if (!same(old.cell, b.cell)) {
        const from = old.group.position.clone(), to = this.ground.at(b.cell), h = old
        h.cell = b.cell
        if (!animate) { h.group.position.copy(to); return }
        h.home = false
        this.fx.burst(DUST, 5, from, undefined, from.y)
        void tween(this.stage, 0.42, (k) => {
          h.group.position.lerpVectors(from, to, k); h.group.position.y += Math.sin(k * Math.PI) * 1.1
          h.body.rotation.z = Math.sin(k * Math.PI) * Math.sign(from.x - to.x || 1) * 0.16
        }, ease.inOut).then(() => { h.body.rotation.z = 0; this.land(h, 1) })
      }
      return
    }
    const grown = old?.def === b.def
    if (old) this.scrap(old)
    const h = this.raise(b)
    if (!animate) return
    h.home = false
    if (grown) {
      // Новый уровень: дом подпрыгивает на месте, по кайме пробегает золото.
      h.rise = 2.6; h.push = -9; h.tone.set('#ffd76a'); h.shine = 1.3
      const at = h.group.position
      this.fx.burst(GOLD_WAVE, 1, spot.copy(at).setY(at.y + 0.08)); this.fx.burst(MOTES, 16, spot.copy(at).setY(at.y + 0.3), undefined, -99, 1.5)
      this.onThud?.(0.25)
      h.home = true
      this.wake()
      return
    }
    const y = h.group.position.y
    h.group.visible = false
    void tween(this.stage, 0.3 + wait, (k) => {
      const t = Math.max(0, (k * (0.3 + wait) - wait) / 0.3)
      h.group.visible = t > 0
      h.group.position.y = y + (1 - t * t) * 1.9
      h.group.scale.setScalar(0.78 + 0.22 * t)
      h.body.rotation.z = (1 - t) * 0.1
    }, ease.linear).then(() => { h.group.position.y = y; h.group.scale.setScalar(1); h.body.rotation.z = 0; this.land(h, 1.25) })
  }

  /** Дом встал на землю: пыль кругом, камешки, глухой толчок. */
  private land(h: House, power: number) {
    if (!this.houses.has(h.id)) return
    h.push -= 7.5 * power
    h.home = true
    const at = spot.copy(h.group.position)
    at.y += 0.05
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; this.fx.burst(LAND_DUST, 1, spot2.set(at.x + Math.cos(a) * 0.4, at.y, at.z + Math.sin(a) * 0.4), new THREE.Vector3(Math.cos(a), 0.18, Math.sin(a)), -99, power) }
    this.fx.burst(PEBBLES, 9, at, undefined, at.y, power)
    this.fx.burst(LAND_WAVE, 1, at)
    this.onThud?.(0.3 * power)
    this.lights()
    this.wake()
  }

  private raise(b: Building): House {
    const group = new THREE.Group(), { body, part, about } = this.models.house(b.def)
    group.position.copy(this.ground.at(b.cell))
    group.add(body)
    if (this.models.has('level_' + b.level)) { const rim = this.models.make('level_' + b.level); rim.traverse((o) => { o.castShadow = false }); group.add(rim) }
    const top = new THREE.Box3().setFromObject(body).max.y
    const heart = HEARTS[b.def] ?? [0, top * 0.55, 0.3], own = coat(body), panes = new Set<THREE.MeshBasicMaterial>()
    body.traverse((o) => { if (o instanceof THREE.Mesh && o.material instanceof THREE.MeshBasicMaterial) panes.add(o.material) })
    const h: House = {
      id: b.id, def: b.def, level: b.level, cell: b.cell, group, body, part, about, coat: own, panes: [...panes], face: faceOf(b.def), heart: new THREE.Vector3(...heart), top,
      lift: 0, rise: 0, squash: 0, push: 0, angle: 0, spin: 0, blow: 0, shine: 0, tone: new THREE.Color('#ffd76a'), heat: 0, tired: 0, home: true, closed: false, pointed: false, called: false,
    }
    this.group.add(group)
    this.houses.set(b.id, h)
    return h
  }

  private scrap(h: House) { h.group.removeFromParent(); strip(h.body) }

  private leave(h: House, animate: boolean) {
    if (!animate) { this.scrap(h); return }
    const at = h.group.position.clone()
    this.fx.burst(RUIN, 12, at.clone().setY(at.y + 0.2), undefined, at.y); this.fx.burst(PEBBLES, 14, at.clone().setY(at.y + 0.3), undefined, at.y, 1.2)
    this.onThud?.(0.3)
    void tween(this.stage, 0.3, (k) => { h.group.scale.set(1 + k * 0.12, 1 - k, 1 + k * 0.12) }, ease.in).then(() => this.scrap(h))
  }

  /** Дорога перекладывается, только когда изменилась: прежние камни лежат, новые ложатся по порядку. */
  private pave(run: RunState, animate: boolean) {
    const now = JSON.stringify([run.board.streets, run.board.pieces, run.land])
    if (now === this.streetKey) return
    this.streetKey = now
    this.paving.lay(slabsOf(run.board, this.ground), animate ? 0.045 : 0)
    this.turns.draw(run.board.streets, this.ground)
    const left = new Set(this.pieces.keys())
    for (const p of run.board.pieces) {
      if (p.def === 'bridge' || isStar(p)) continue
      const id = key(p.cell), object = this.piece(p, run), was = this.pieces.get(id), mark = `${p.def}|${object.rotation.y.toFixed(2)}`
      left.delete(id)
      if (was?.key === mark) continue
      if (was) { was.object.removeFromParent(); strip(was.object) }
      const own = coat(object)
      this.street.add(object)
      this.pieces.set(id, { key: mark, object, coat: own, def: p.def, cell: p.cell, bump: animate ? 1 : 0 })
      if (animate) { this.fx.burst(DUST, 4, object.position, undefined, object.position.y); this.fx.burst(PEBBLES, 4, object.position, undefined, object.position.y) }
    }
    for (const id of left) { const p = this.pieces.get(id)!; p.object.removeFromParent(); strip(p.object); this.pieces.delete(id) }
    if (animate) this.wake()
  }

  private piece(p: PlacedPiece, run: RunState) {
    // Поворот кольца отмечен тем же столбом со стрелкой по кругу, что и указатель игрока.
    const o = this.models.make(p.def === RING ? 'signLoop' : p.def)
    const line = run.board.streets.map(lineOf).find((l) => l.some((c) => same(c, p.cell)))!, i = line.findIndex((c) => same(c, p.cell))
    o.position.copy(this.ground.at(p.cell))
    // Указатель стоит в углу клетки лицом к игроку, остальное лежит вдоль дороги.
    if (!p.def.startsWith('sign') && p.def !== RING) o.rotation.y = yawTo(line[i + 1] ? between(p.cell, line[i + 1]!) : SOUTH)
    return o
  }

  // ───────── Счётчики и огни ─────────

  private count(run: RunState) {
    this.studs.start()
    for (const b of run.board.buildings) {
      const c = countdown(b.def, b.level)
      if (c && c.of > 1 && c.of <= 12) this.studs.add(b.id, this.ground.at(b.cell), c.of, (b.counters[c.effect] ?? 0) % c.of)
    }
    this.studs.finish()
  }

  /** Собрать все огни города. Дом в полёте не светит. */
  lights() {
    this.halos.start()
    for (const h of this.houses.values()) {
      if (!h.home || h.closed) continue
      const g = h.group.position
      for (const l of this.models.lamps(h.def)) this.halos.add(g.x + l.at.x, g.y + l.at.y, g.z + l.at.z, l.size, l.color)
      if (this.ready.has(h.id)) this.halos.pool(g.x, g.y + 0.09, g.z + 0.08, 2.5, READY, 0.5, true)
    }
    for (const s of this.stars.all) if (s.lit && s.seen) { const g = this.ground.at(s.cell); this.halos.pool(g.x, g.y + 0.16, g.z, 1.7, LIT, 0.32, true) }
    // Праздник: у каждого дома на пороге свет, будто открыли все двери.
    if (this.festive) for (const h of this.houses.values()) if (h.home) { const g = h.group.position; this.halos.add(g.x, g.y + 0.35, g.z + 0.42, 1.5, FEAST, 1.5); this.halos.pool(g.x, g.y + 0.1, g.z + 0.3, 2.4, FEAST, 0.3, true) }
    this.extra?.()
    this.halos.finish()
    this.stage.invalidate()
  }
}

const OUT = new THREE.Vector3(0, 0.9, 0.55), DRIFT = new THREE.Vector3(0.35, 1, 0.1)
const FEAST = new THREE.Color('#ffb04a')
/** Во сколько раз ярче окна на празднике. */
const PANES = 1.9
/** Свет у основания дома, который можно улучшить: золото шеврона. */
const READY = new THREE.Color('#ffc24a')
/** Отсвет звезды, через которую идёт дорога. */
const LIT = new THREE.Color('#ffb52e')
const LAZY_SMOKE = { ...SMOKE, colors: ['#8d857c', '#a39b90'], alpha: 0.3, size: 0.13, grow: 3.4, life: 3.4, speed: 0.34, spread: 0.12, gravity: -0.05, drag: 0.25, around: 0.01, rise: 0.15, spin: 0.5 }
const LAZY_STEAM = { ...STEAM, alpha: 0.4, size: 0.16, grow: 3, life: 2.6, speed: 0.36, spread: 0.15, gravity: -0.05, drag: 0.3, around: 0.02, rise: 0.15 }
const LAZY_EMBER = { ...MOTES, colors: ['#ff9a3c', '#ffc766'], size: 0.05, life: 1.6, speed: 0.5, spread: 0.25, gravity: -0.1, drag: 0.6, around: 0.03 }
const LAND_DUST = { ...DUST, size: 0.26, grow: 2.2, life: 0.75, speed: 1.7, spread: 0.12, drag: 4, around: 0.02 }
const LAND_WAVE = { ...WAVE, size: 0.7, grow: 2.3, life: 0.35, alpha: 0.4 }
const GOLD_WAVE = { ...WAVE, colors: ['#ffd24a'], size: 0.8, grow: 2, life: 0.5, alpha: 1 }
const RUIN = { ...DUST, size: 0.34, grow: 2.4, life: 1, speed: 1, alpha: 0.6 }

/** Гвоздики у дома, который ждёт n-го кубика: золотые уже набраны. Когда загорится последний, дом сработает. */
class Studs {
  readonly mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(0.026, 8, 5), new THREE.MeshStandardMaterial({ roughness: 0.35, metalness: 0.6 }), 220)
  private readonly rows = new Map<number, { from: number; of: number; to: number; at: THREE.Vector3; flash: number }>()
  private used = 0
  constructor() { this.mesh.frustumCulled = false; this.mesh.count = 0 }
  start() { this.rows.clear(); this.used = 0 }
  add(id: number, at: THREE.Vector3, of: number, to: number) {
    if (this.used + of > 220) return
    this.rows.set(id, { from: this.used, of, to, at, flash: 0 })
    this.used += of
    this.draw(id)
  }
  finish() { this.mesh.count = this.used; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true }
  set(id: number, to: number) { const r = this.rows.get(id); if (!r) return; if (to < r.to || to === 0) r.flash = 1; r.to = to; this.draw(id) }
  move(dt: number) {
    let busy = false
    for (const [id, r] of this.rows) if (r.flash > 0) { r.flash = Math.max(0, r.flash - dt * 3.5); this.draw(id); busy = true }
    return busy
  }
  private draw(id: number) {
    const r = this.rows.get(id)!, gap = Math.min(0.1, 0.78 / r.of), m = matrix
    for (let i = 0; i < r.of; i++) {
      const on = i < r.to || r.flash > 0
      m.makeScale(on ? 1.15 + r.flash * 0.6 : 0.85, on ? 1.15 : 0.6, on ? 1.15 + r.flash * 0.6 : 0.85)
      m.setPosition(r.at.x + (i - (r.of - 1) / 2) * gap, r.at.y + 0.055, r.at.z + 0.455)
      this.mesh.setMatrixAt(r.from + i, m)
      this.mesh.setColorAt(r.from + i, on ? color.set('#ffc02e').multiplyScalar(1.6 + r.flash * 2) : color.set('#3a2a1c'))
    }
    this.mesh.instanceMatrix.needsUpdate = true
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true
  }
}
const matrix = new THREE.Matrix4()

/** Эхо повтора: светлый силуэт дома отделяется и тает. По нему видно, что дом сработал ещё раз, а не впервые. */
class Echoes {
  readonly group = new THREE.Group()
  private readonly models: Models
  private readonly pool: { group: THREE.Group; material: THREE.MeshStandardMaterial; age: number; house: number }[] = []
  constructor(_stage: Stage, models: Models) { this.models = models }
  show(h: House) {
    // Один силуэт на дом за раз: стопка силуэтов слилась бы в белое пятно.
    if (this.pool.some((x) => x.house === h.id && x.age < 0.45)) return
    let e = this.pool.find((x) => x.age >= 1)
    if (!e) {
      if (this.pool.length >= 8) return
      const material = ghostPaint('#9fe6ff', 0.5)
      material.blending = THREE.AdditiveBlending; material.depthWrite = false
      e = { group: new THREE.Group(), material, age: 1, house: 0 }
      this.pool.push(e)
      this.group.add(e.group)
    }
    const meshes = this.models.meshes(h.def)
    e.age = 0; e.house = h.id
    e.group.position.copy(h.group.position)
    while (e.group.children.length < meshes.length) { const m = new THREE.Mesh(undefined, e.material); m.renderOrder = 12; e.group.add(m) }
    e.group.children.forEach((c, i) => { c.visible = i < meshes.length; if (meshes[i]) (c as THREE.Mesh).geometry = meshes[i]!.geometry })
    e.group.visible = true
  }
  move(dt: number) {
    let busy = false
    for (const e of this.pool) {
      if (e.age >= 1) continue
      e.age = Math.min(1, e.age + dt * 3)
      const k = ease.out(e.age)
      e.group.scale.setScalar(1.02 + k * 0.42)
      e.material.opacity = (1 - k) * 0.34
      if (e.age >= 1) e.group.visible = false
      else busy = true
    }
    return busy
  }
}
