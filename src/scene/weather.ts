import * as THREE from 'three'
import { behind } from '../core/state.ts'
import type { RunState, TrialId } from '../core/types.ts'
import type { Grade } from './grade.ts'
import type { Stage } from './stage.ts'

/** Погода испытания: его видно на самом городе, а не только на печати. Остальные испытания меняют не город, а правила, и погоды у них нет. */
type Sky = 'fog' | 'rain' | 'snow' | 'moon' | 'dusk'
const SKY: Partial<Record<TrialId, Sky>> = { fog: 'fog', rain: 'rain', glaze: 'snow', paleMoon: 'moon', shortDay: 'dusk' }
/** Каким светом залит город: множитель поверх готовой картинки. */
const LIGHT: Record<Sky, readonly [number, number, number]> = { fog: [0.88, 0.94, 1], rain: [0.62, 0.72, 0.9], snow: [0.84, 0.95, 1.1], moon: [0.5, 0.64, 1], dusk: [1.08, 0.82, 0.62] }
const DAY = [1, 1, 1] as const

/** Сторона картинки с клубами и сколько крупных клубов в ней помещается. */
const SIDE = 128, PUFFS = 4
/**
 * Клубы тумана одной бесшовной картинкой. Рисуем её один раз: когда шум считала видеокарта в каждой точке, кадр с туманом стоил на 40% дороже.
 */
function puffs(): THREE.DataTexture {
  const data = new Uint8Array(SIDE * SIDE), grid = (n: number, seed: number) => Array.from({ length: n * n }, (_, i) => { const x = Math.sin((i + 1) * 127.1 + seed * 311.7) * 43758.5453; return x - Math.floor(x) })
  const layers = [[PUFFS, 0.54], [PUFFS * 2, 0.27], [PUFFS * 4, 0.13], [PUFFS * 8, 0.06]].map(([n, weight], k) => ({ n: n!, weight: weight!, at: grid(n!, k + 1) })), soft = (t: number) => t * t * (3 - 2 * t)
  for (let y = 0; y < SIDE; y++) for (let x = 0; x < SIDE; x++) {
    let sum = 0
    for (const { n, weight, at } of layers) {
      const u = (x / SIDE) * n, v = (y / SIDE) * n, i = Math.floor(u), j = Math.floor(v), f = soft(u - i), g = soft(v - j), p = (a: number, b: number) => at[(a % n) + (b % n) * n]!
      sum += weight * ((p(i, j) * (1 - f) + p(i + 1, j) * f) * (1 - g) + (p(i, j + 1) * (1 - f) + p(i + 1, j + 1) * f) * g)
    }
    data[x + y * SIDE] = Math.round(sum * 255)
  }
  const map = new THREE.DataTexture(data, SIDE, SIDE, THREE.RedFormat)
  map.wrapS = map.wrapT = THREE.RepeatWrapping
  map.magFilter = map.minFilter = THREE.LinearFilter
  map.needsUpdate = true
  return map
}

/** Сколько струй дождя и хлопьев снега. */
const DROPS = 300, FLAKES = 150

/**
 * Туман ползёт по полю, дождь и снег падают, луна и закат красят свет. Всё движение считает видеокарта по часам фона, по одному вызову отрисовки на погоду.
 * Числа над зданиями и лоток лежат выше сцены, поэтому погода их не закрывает.
 */
export class Weather {
  private readonly stage: Stage
  private readonly grade: Grade
  private readonly shared: { uTime: { value: number }; uPower: { value: number }; uField: { value: THREE.Vector4 } }
  private readonly made = new Map<Sky, THREE.Object3D>()
  private now: Sky | null = null
  private to = 0
  private running = false

  constructor(stage: Stage, grade: Grade) {
    this.stage = stage
    this.grade = grade
    this.shared = { uTime: stage.breath, uPower: { value: 0 }, uField: { value: new THREE.Vector4() } }
  }

  /** Испытание идёт, только пока идёт его раунд: собрал цель, и над городом снова день. */
  show(run: RunState | null, size: readonly [number, number]) {
    const on = !!run && (run.phase === 'build' || run.phase === 'tray') && !behind(run), sky = (on && run.trials.map((id) => SKY[id]).find(Boolean)) || null
    this.shared.uField.value.set((size[0] - 1) / 2, (size[1] - 1) / 2, size[0] / 2 + 2.4, size[1] / 2 + 2.2)
    if (sky === this.now) return
    this.grade.tint(sky ? LIGHT[sky] : DAY)
    this.to = 0
    // Прежняя погода уходит, потом приходит новая.
    this.fade(() => {
      for (const o of this.made.values()) o.visible = false
      const o = sky && this.make(sky)
      if (o) { o.visible = true; this.to = 1; this.fade() }
    })
    this.now = sky
  }

  private then: (() => void) | undefined
  private fade(then?: () => void) {
    this.then = then
    if (this.running) return
    this.running = true
    this.stage.animate((dt) => {
      const { uPower } = this.shared
      uPower.value = this.to > uPower.value ? Math.min(this.to, uPower.value + dt * 0.8) : Math.max(this.to, uPower.value - dt * 1.6)
      if (uPower.value !== this.to) return true
      this.running = false
      const next = this.then
      this.then = undefined
      next?.()
      return false
    })
  }

  private make(sky: Sky): THREE.Object3D | null {
    if (sky === 'moon' || sky === 'dusk') return null
    let o = this.made.get(sky)
    if (!o) {
      o = sky === 'fog' ? this.fog() : this.fall(sky)
      o.frustumCulled = false
      this.made.set(sky, o)
      this.stage.scene.add(o)
    }
    return o
  }

  /** Два слоя тумана: нижний густой лежит у подножия зданий, верхний редкий плывёт над крышами в другую сторону. */
  private fog(): THREE.Object3D {
    const mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
      uniforms: { ...this.shared, uMist: { value: puffs() } }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute vec4 lay; uniform vec4 uField; varying vec2 vAt, vEdge; varying vec4 vLay;
        void main() { vec3 p = vec3(uField.x + position.x * uField.z, lay.x, uField.y + position.z * uField.w); vAt = p.xz; vEdge = position.xz; vLay = lay; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.); }`,
      fragmentShader: /* glsl */`
        uniform float uTime, uPower; uniform sampler2D uMist; varying vec2 vAt, vEdge; varying vec4 vLay;
        void main() {
          vec2 p = (vAt * vLay.y + vec2(uTime * vLay.z, uTime * abs(vLay.z) * .3)) / PUFFS;
          // Клубы: одна картинка гнёт другую, иначе туман похож на пятна.
          float bend = texture2D(uMist, p * 1.7 + uTime * .006).r - .5;
          float n = texture2D(uMist, p + bend * .22).r * .72 + texture2D(uMist, p * 2.3 - bend * .1 + .37).r * .28;
          float body = smoothstep(.43, .8, n), edge = 1. - smoothstep(.6, 1., length(vEdge));
          gl_FragColor = vec4(mix(vec3(.66, .72, .8), vec3(.93, .95, .97), body), body * edge * uPower * vLay.w);
        }`.replace('PUFFS', PUFFS.toFixed(1)),
    }), 2)
    // Высота, размер клубов, скорость, густота.
    mesh.geometry.setAttribute('lay', new THREE.InstancedBufferAttribute(new Float32Array([0.32, 0.42, 0.11, 0.78, 1.3, 0.3, -0.07, 0.46]), 4))
    mesh.renderOrder = 7
    return mesh
  }

  /** Дождь: косые струи. Снег: хлопья, которые качаются на лету. */
  private fall(sky: 'rain' | 'snow'): THREE.Object3D {
    const rain = sky === 'rain', count = rain ? DROPS : FLAKES, ends = rain ? 2 : 1
    const at = new Float32Array(count * ends * 3), seed = new Float32Array(count * ends)
    for (let i = 0; i < count * ends; i++) {
      const k = Math.floor(i / ends)
      at.set([((k * 0.7548777) % 1) * 2 - 1, i % ends, ((k * 0.5698403) % 1) * 2 - 1], i * 3)
      seed[i] = (k * 0.618034) % 1
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(at, 3)); g.setAttribute('seed', new THREE.BufferAttribute(seed, 1))
    const uSize = { value: 1 }
    const paint = new THREE.ShaderMaterial({
      uniforms: { ...this.shared, uSize }, transparent: true, depthWrite: false,
      vertexShader: /* glsl */`
        attribute float seed; uniform float uTime, uSize; uniform vec4 uField; varying float vShow;
        void main() {
          float t = fract(uTime * ${rain ? '(1.25 + seed * .4)' : '(.13 + seed * .07)'} + seed * 17.), high = 4.4 * (1. - t);
          vec3 p = vec3(uField.x + position.x * uField.z, high, uField.y + position.z * uField.w);
          ${rain ? 'p += vec3(high * .12, 0., 0.) + position.y * vec3(.05, .42, 0.);' : 'p.xz += vec2(sin(uTime * .9 + seed * 40.), cos(uTime * .7 + seed * 23.)) * .22;'}
          vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
          gl_PointSize = uSize * (.7 + seed * .7) / -mv.z;
          vShow = smoothstep(0., .12, t) * smoothstep(1., .9, t) * (1. - smoothstep(.8, 1.15, length(position.xz)));
        }`,
      fragmentShader: rain
        ? 'uniform float uPower; varying float vShow; void main() { gl_FragColor = vec4(vec3(.8, .88, 1.), vShow * uPower * .42); }'
        : 'uniform float uPower; varying float vShow; void main() { float d = 1. - min(1., length(gl_PointCoord - .5) * 2.); gl_FragColor = vec4(vec3(.95, .98, 1.), smoothstep(0., .55, d) * vShow * uPower * .85); }',
    })
    if (!rain) this.stage.onResize((_, h) => { uSize.value = h * 0.085 * Math.min(devicePixelRatio, 2) })
    const o = rain ? new THREE.LineSegments(g, paint) : new THREE.Points(g, paint)
    o.renderOrder = 9
    return o
  }
}
