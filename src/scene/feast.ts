import * as THREE from 'three'
import type { Pips } from '../core/types.ts'
import { DIE, DieView, faceUp } from './die.ts'
import { COINS, CONFETTI, FLASH, GLINT, MOTES, SPARKS, STARS, WAVE } from './faces.ts'
import type { Actor, FeastPlan, Pomp } from './feastplan.ts'
import { haloMap, light, rimOf, type Rim } from './frame.ts'
import { Fx, rnd, type Burst } from './fx.ts'
import { Stage } from './stage.ts'

/** Ребро кубика на празднике в rem и шаг ряда в рёбрах. */
const DIE_REM = 8.4, STEP = 1.24
const TILT = (54 * Math.PI) / 180
const UP = new THREE.Vector3(0, 1, 0), SIDE = new THREE.Vector3(1, 0, 0)
const FACES = ([1, 2, 3, 4, 5, 6] as Pips[]).map((pips) => ({ pips, engraved: 0 }))

const RAIN: Burst = { ...COINS, size: 0.17, life: 1.5, speed: 2.9, spread: 0.55, gravity: 5.2, drag: 0.6 }
const SPRAY: Burst = { ...SPARKS, size: 0.07, life: 0.8, speed: 3.6, spread: 1.1, gravity: 3.6, drag: 1.4 }
const PAPER: Burst = { ...CONFETTI, colors: ['#ffd76a', '#ff7a5a', '#8fe0ff', '#c79bff', '#fff0c8'], size: 0.09, life: 1.7, speed: 3, spread: 0.9, gravity: 2.4, drag: 1.5 }
const PUFF: Burst = { ...FLASH, colors: ['#ffd98a'], size: 0.75, life: 0.22, alpha: 0.7 }

interface Player { view: DieView; rim: Rim; halo: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>; x: number; z: number; yaw: number; axis: THREE.Vector3; spins: number }

/**
 * Кубики праздника: настоящие, трёхмерные, на своём холсте поверх всего. Холст один на всю игру: его заводят заранее, когда редкая комбинация уже возможна,
 * а между праздниками он сжат до точки и не рисуется.
 */
export class Feast {
  readonly canvas = document.createElement('canvas')
  private readonly stage: Stage
  private readonly fx: Fx
  private readonly eye = new THREE.Vector3()
  private players: Player[] = []
  private cast = ''
  private stop: (() => void) | null = null

  /** `home`: точка на странице, где холст спит между праздниками. Он встаёт туда раньше, чем заведёт видеокарту: иначе занял бы память на весь экран. */
  constructor(home: HTMLElement) {
    home.append(this.canvas)
    this.stage = new Stage(this.canvas, { background: null, fov: 22, ambient: 0.85, adaptive: true, sun: { color: '#ffe3b4', intensity: 3.2, position: [-3, 9, 5], area: 3.4, mapSize: 1024 } })
    this.stage.maxPixelRatio = 1.25
    this.fx = new Fx(this.stage)
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 6).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.42, color: '#120602', depthWrite: false }))
    floor.receiveShadow = true; floor.position.y = -0.012; floor.renderOrder = -2
    this.stage.scene.add(floor)
    this.stage.onResize((_, height) => this.frame(height))
    // Программы видеокарты собираем в стороне: первый праздник не должен начаться с заминки.
    const samples = new THREE.Group(), plain = new DieView({ kind: 'bone', faces: FACES }), glass = new DieView({ kind: 'glass', faces: FACES }), copy = new DieView({ kind: 'bone', faces: FACES }, true)
    rimOf(plain); samples.add(plain.object, glass.object, copy.object)
    void this.stage.renderer.compileAsync(samples, this.stage.camera, this.stage.scene).then(() => { for (const v of [plain, glass, copy]) v.dispose() })
    this.fx.warm()
  }

  /** Холст занял своё место на странице или ушёл с него. */
  fit() { this.stage.measure() }

  private frame(height: number) {
    const rem = parseFloat(getComputedStyle(document.documentElement).fontSize), unit = (DIE_REM * rem) / DIE, cam = this.stage.camera, dist = height / (2 * Math.tan((cam.fov * Math.PI) / 360) * unit)
    // Ряд стоит чуть ниже середины экрана: над ним слово, под ним приз.
    const aim = -(6 * rem) / unit / Math.sin(TILT)
    this.eye.set(0, DIE / 2 + dist * Math.sin(TILT), aim + dist * Math.cos(TILT))
    cam.position.copy(this.eye); cam.lookAt(0, DIE / 2, aim)
    cam.near = dist / 4; cam.far = dist * 2.4
    cam.updateProjectionMatrix()
  }

  /** Кубики этого праздника: нарисовать грани заранее, пока игрок ещё решает, что перебросить. */
  ready({ dice, pips }: Pick<Pomp, 'dice' | 'pips'>) {
    const cast = JSON.stringify([dice, pips])
    if (cast === this.cast) return
    this.clear()
    this.cast = cast
    this.players = dice.map((d, i) => this.player(d, pips, i, dice.length))
    for (const { view } of this.players) view.object.traverse((o) => { const map = o instanceof THREE.Mesh && (o.material as THREE.MeshStandardMaterial).map; if (map) this.stage.renderer.initTexture(map) })
  }
  private player({ kind, twin }: Actor, pips: Pips, i: number, n: number): Player {
    // Грани здесь по порядку у любого вида: `born` говорит, что подпиленному их никто не переделывал.
    const view = new DieView({ kind, faces: FACES, born: 'bone' }, twin), from = (i - (n - 1) / 2) / Math.max(1, (n - 1) / 2)
    if (kind === 'glass' || kind === 'ice') view.object.traverse((o) => { o.receiveShadow = false })
    // Сверху общая грань. Сбоку видна соседняя, как у любого кубика.
    view.show(pips - 1, pips)
    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.98, 0.98).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: haloMap(), transparent: true, opacity: 0, depthWrite: false }))
    view.object.visible = halo.visible = false
    this.stage.scene.add(halo, view.object)
    // Ряд чуть выгнут, и крайние кубики повёрнуты к середине.
    return { view, rim: rimOf(view), halo, x: (i - (n - 1) / 2) * DIE * STEP, z: -0.2 * from * from, yaw: -0.2 * from, axis: new THREE.Vector3(0.6 + rnd(), rnd() - 0.5, rnd() - 0.5).normalize(), spins: 1.5 + rnd() }
  }
  private clear() {
    for (const { view, rim, halo } of this.players) { view.dispose(); rim.paint.dispose(); halo.removeFromParent(); halo.geometry.dispose(); halo.material.dispose() }
    this.players = []
    this.cast = ''
  }

  /** Сыграть. Возвращает отмену: кубики исчезают, и холст засыпает. */
  play(pomp: Pomp, plan: FeastPlan, again: boolean): () => void {
    this.stop?.()
    this.ready(pomp)
    this.stage.measure()
    const { players, fx } = this, n = players.length, turn = new THREE.Quaternion(), end = new THREE.Quaternion(), at = new THREE.Vector3(), power = pomp.big ? 1 : 0.5
    // Часы настоящие, а не сумма кадров: на медленной видеокарте кубики пропустят миг, но лягут вместе со словом и звуком.
    let t = 0, slammed = false
    const landed = new Set<number>(), cam = this.stage.camera, began = performance.now()
    const task = this.stage.animate(() => {
      t = (performance.now() - began) / 1000
      players.forEach((p, i) => {
        const land = plan.lands[i]!, k = (t - land + plan.fall) / plan.fall, o = p.view.object
        o.visible = p.halo.visible = k > 0
        if (k <= 0) return
        end.copy(faceUp(pomp.pips - 1, p.yaw))
        let y = 0, squash = 0, scale = 1, x = p.x, z = p.z
        if (k < 1) {
          // В первый раз кубики падают сверху по одному. Потом вылетают из середины все разом.
          const far = 1 - k
          if (again) { x *= 1 - far ** 2; z += far * 0.5; y = Math.sin(k * Math.PI) * 0.55; scale = 0.35 + 0.65 * k } else { y = 2.6 * (1 - k * k); x += far * 0.35 }
          o.quaternion.copy(turn.setFromAxisAngle(again ? UP : p.axis, far * Math.PI * 2 * (again ? 0.75 : p.spins))).multiply(end)
        } else {
          if (!landed.has(i)) { landed.add(i); if (!again) { at.set(p.x, 0.04, p.z); fx.burst(PUFF, 1, at); fx.burst({ ...WAVE, size: 0.4, grow: 2.6, life: 0.3 }, 1, at); fx.burst(SPARKS, 5, at.setY(0.1), UP, 0) } }
          const b = t - land
          if (!again && b < 0.2) { y = Math.sin((b / 0.2) * Math.PI) * 0.1; squash = Math.max(0, 1 - b / 0.09) * 0.2 }
          o.quaternion.copy(end)
        }
        // Слово ударило: ряд подпрыгивает от середины к краям и крутится. В первый раз потом пробегает ещё одна волна.
        const mid = Math.abs(i - (n - 1) / 2), hop = (from: number, high: number, time: number, spin: number) => { const u = (t - from) / time; if (u <= 0 || u >= 1) return; y = Math.max(y, Math.sin(u * Math.PI) * high); if (spin) { const e = 1 - (1 - u) ** 2; o.quaternion.copy(turn.setFromAxisAngle(UP, spin * Math.PI * 2 * e)).multiply(end) } }
        hop(plan.slam + mid * 0.018, again ? 0.3 : 0.62 * power + 0.1, again ? 0.3 : 0.5, 1)
        if (!again) hop(plan.slam + 0.62 + i * 0.05, 0.24, 0.3, 0)
        o.position.set(x, y + (DIE / 2) * scale * (1 - squash * 0.5), z)
        o.scale.set(scale * (1 + squash * 0.4), scale * (1 - squash * 0.5), scale * (1 + squash * 0.4))
        const glow = Math.min(1, Math.max(0, (t - (again ? plan.slam : land)) / 0.14))
        light(p.rim, 'gold', glow)
        p.halo.position.set(x, -0.006, z + 0.03); p.halo.material.opacity = glow * Math.max(0.12, 0.85 - y * 1.6)
      })
      if (!slammed && t >= plan.slam) { slammed = true; this.slam(pomp, plan, again, power) }
      // Удар слова отдаёт в стол.
      const jolt = t >= plan.slam ? 0.034 * power * Math.exp(-(t - plan.slam) * 9) : 0
      cam.position.copy(this.eye).add(at.set(Math.sin(t * 71) * jolt, Math.sin(t * 93) * jolt, 0))
      if (t >= plan.end + 0.3) { over(); return false }
    })
    const over = () => { if (this.stop !== over) return; this.stop = null; task(); cam.position.copy(this.eye); for (const p of players) p.view.object.visible = p.halo.visible = false; fx.rest() }
    this.stop = over
    return over
  }

  /** Монеты бьют фонтаном из-за ряда, за ними искры и бумага. В долгом празднике монеты потом ещё сыплются сверху. */
  private slam(pomp: Pomp, plan: FeastPlan, again: boolean, power: number) {
    const { fx } = this, mid = new THREE.Vector3(0, 0.3, -0.25), n = (k: number) => Math.round(k * power * (again ? 0.6 : 1)), wide = ((pomp.dice.length - 1) / 2) * DIE * STEP
    fx.burst({ ...FLASH, size: 3.4, life: 0.3, alpha: 0.75 }, 1, mid)
    fx.burst({ ...WAVE, shape: 'hoop', size: 1, grow: 3, life: 0.36, alpha: 0.34 }, 1, new THREE.Vector3(0, 0.02, 0))
    for (const s of [-1, 0, 1]) { const from = new THREE.Vector3(s * wide * 0.62, 0.15, -0.3), dir = new THREE.Vector3(s * 0.5, 1.7, 0.15); fx.burst(RAIN, n(16), from, dir, 0, 1); fx.burst(SPRAY, n(16), from, dir, 0, 1); fx.burst(PAPER, n(14), from, dir, 0, 1) }
    for (const p of this.players) fx.burst(GLINT, 1, p.view.object.position, UP, -99, 1)
    if (again) return
    fx.burst(STARS, n(14), mid, UP, -99, 1.5)
    for (let i = 0; i < 7; i++) fx.burst({ ...RAIN, speed: 0.5, spread: 1.4, gravity: 3.4, life: 1.6 }, n(4), new THREE.Vector3((rnd() - 0.5) * wide * 2.6, 2.2, -0.5 + rnd() * 0.7), SIDE, 0, 1, 0.15 + i * 0.16)
    fx.burst(MOTES, n(24), mid, UP, -99, 1.6, 0.2)
  }
}
