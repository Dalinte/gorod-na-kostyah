import * as THREE from 'three'
import type { Stage } from './stage.ts'

/**
 * Частицы всей сцены одним вызовом отрисовки. Каждая частица это карточка, которую целиком ведёт видеокарта:
 * процессор один раз записывает, откуда и как она летит, и больше к ней не возвращается.
 * Место берётся по кругу: новые частицы вытесняют самые старые.
 */
const SHAPES = ['glow', 'spark', 'smoke', 'flame', 'glint', 'ring', 'card', 'bit', 'petal', 'coin', 'stone', 'shard', 'star', 'drop', 'beam', 'hoop'] as const
export type Shape = (typeof SHAPES)[number]

/** Как карточка держится: лицом к камере, вытянута по полёту, лежит на земле, кувыркается, стоит столбом. */
const MODES = { face: 0, streak: 1, flat: 2, tumble: 3, pillar: 4 } as const

export interface Burst {
  shape: Shape
  mode?: keyof typeof MODES
  /** Цвета, из которых каждая частица берёт один. */
  colors: readonly string[]
  /** 1: чистый свет, складывается с картинкой. 0: краска. */
  light?: number
  size: number
  /** Во сколько раз карточка вырастет к концу жизни. */
  grow?: number
  life: number
  /** Скорость и разлёт: 0 летит точно по направлению, 1 во все стороны. */
  speed?: number
  spread?: number
  gravity?: number
  drag?: number
  spin?: number
  alpha?: number
  /** Доля жизни, за которую частица проявляется. */
  rise?: number
  /** Разброс места рождения. */
  around?: number
  /** Вытягивание по скорости для `streak`. */
  stretch?: number
}

const CAPACITY = 3072, STRIDE = 28
const tints = new Map<string, readonly [number, number, number]>()
const tint = (css: string) => {
  let c = tints.get(css)
  // Цвет уходит на экран как есть, без пересчёта света, поэтому берём его в экранном виде.
  if (!c) { const k = new THREE.Color().setStyle(css, THREE.LinearSRGBColorSpace); tints.set(css, (c = [k.r, k.g, k.b])) }
  return c
}
let seed = 20261226
/** Своя случайность для красоты: снимки одной записи получаются одинаковыми. */
export const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
export const reseed = (n = 20261226) => { seed = n }

const UP = new THREE.Vector3(0, 1, 0)

export class Fx {
  private readonly stage: Stage
  private readonly data = new Float32Array(CAPACITY * STRIDE)
  private readonly buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE)
  private readonly mesh: THREE.Mesh
  private next = 0
  private until = -1
  private idle = -1
  private running = false
  /** Доля частиц: в толпе и при спокойной картинке их меньше. */
  amount = 1

  constructor(stage: Stage) {
    this.stage = stage
    this.buffer.setUsage(THREE.DynamicDrawUsage)
    const g = new THREE.InstancedBufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    for (let i = 0; i < STRIDE / 4; i++) g.setAttribute('a' + i, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4))
    g.instanceCount = CAPACITY
    for (let i = 0; i < CAPACITY; i++) this.data[i * STRIDE + 3] = -1e6
    const material = new THREE.ShaderMaterial({
      uniforms: { uTime: stage.clock, uMap: { value: paint() } },
      vertexShader: VERTEX, fragmentShader: FRAGMENT,
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide,
    })
    this.mesh = new THREE.Mesh(g, material)
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 20
    this.mesh.visible = false
    stage.scene.add(this.mesh)
  }

  /** Горсть частиц из точки. `dir` задаёт сторону полёта, `floor` высоту земли, от которой они отскочат. */
  burst(kind: Burst, count: number, at: THREE.Vector3, dir: THREE.Vector3 = UP, floor = -99, power = 1, delay = 0) {
    const n = count <= 1 ? count : Math.max(1, Math.round(count * this.amount))
    for (let i = 0; i < n; i++) this.one(kind, at, dir, floor, power, delay)
    if (n > 0) this.keep(delay + kind.life * 1.25)
  }

  /** Частица живого фона: дым, искорка. Сцену ради неё не будим, она плывёт, пока сцена и так рисуется. */
  whiff(kind: Burst, at: THREE.Vector3, dir: THREE.Vector3) {
    this.one(kind, at, dir, -99, 1, 0)
    this.linger(kind.life * 1.25)
  }
  private linger(seconds: number) { this.idle = Math.max(this.idle, this.stage.clock.value + seconds); this.mesh.visible = true }

  /** Фон замер: дым не должен висеть в воздухе неподвижно. */
  rest() { if (!this.running && this.mesh.visible) { this.idle = -1; this.mesh.visible = false; this.stage.invalidate() } }

  /** Забыть всё, что ещё летит. */
  clear() {
    for (let i = 0; i < CAPACITY; i++) this.data[i * STRIDE + 3] = -1e6
    this.buffer.clearUpdateRanges()
    this.buffer.needsUpdate = true
    this.until = -1
  }

  private one(p: Burst, at: THREE.Vector3, dir: THREE.Vector3, floor: number, power: number, delay: number) {
    const d = this.data, o = this.next * STRIDE, spread = p.spread ?? 1, around = p.around ?? 0
    this.buffer.addUpdateRange(o, STRIDE)
    this.buffer.needsUpdate = true
    this.next = (this.next + 1) % CAPACITY
    // Направление внутри конуса: случайная точка на шаре, подмешанная к главной стороне.
    const z = rnd() * 2 - 1, a = rnd() * Math.PI * 2, r = Math.sqrt(1 - z * z)
    let x = dir.x + spread * r * Math.cos(a), y = dir.y + spread * z, w = dir.z + spread * r * Math.sin(a)
    const len = Math.hypot(x, y, w) || 1, speed = (p.speed ?? 0) * power * (0.45 + rnd() * 0.75)
    x *= speed / len; y *= speed / len; w *= speed / len
    const c = tint(p.colors[Math.floor(rnd() * p.colors.length)]!), life = p.life * (0.7 + rnd() * 0.5), size = p.size * (0.75 + rnd() * 0.5)
    d[o] = at.x + (rnd() - 0.5) * 2 * around; d[o + 1] = at.y + (rnd() - 0.5) * around; d[o + 2] = at.z + (rnd() - 0.5) * 2 * around
    d[o + 3] = this.stage.clock.value + delay
    d[o + 4] = x; d[o + 5] = y; d[o + 6] = w; d[o + 7] = life
    d[o + 8] = size; d[o + 9] = size * (p.grow ?? 1); d[o + 10] = p.gravity ?? 0; d[o + 11] = p.drag ?? 0
    d[o + 12] = c[0]; d[o + 13] = c[1]; d[o + 14] = c[2]; d[o + 15] = p.light ?? 0
    d[o + 16] = SHAPES.indexOf(p.shape); d[o + 17] = (p.spin ?? 0) * (rnd() - 0.5) * 2; d[o + 18] = p.mode === 'pillar' || p.mode === 'flat' ? 0 : rnd() * Math.PI * 2; d[o + 19] = MODES[p.mode ?? 'face']
    d[o + 20] = floor; d[o + 21] = p.rise ?? 0.08; d[o + 22] = p.alpha ?? 1; d[o + 23] = p.stretch ?? 0
    d[o + 24] = 0; d[o + 25] = 0; d[o + 26] = 0; d[o + 27] = 0
  }

  /** Одна частица, которая прилетит точно в `to` к концу жизни: огонёк от здания к весам. `arc` поднимает путь. */
  fly(p: Burst, from: THREE.Vector3, to: THREE.Vector3, arc = 0.6, delay = 0, idle = false) {
    const o = this.next * STRIDE
    this.one(p, from, UP, -99, 0, delay)
    const d = this.data
    d[o] = from.x; d[o + 1] = from.y; d[o + 2] = from.z; d[o + 7] = p.life
    d[o + 24] = to.x; d[o + 25] = to.y; d[o + 26] = to.z; d[o + 27] = arc || 0.001
    if (idle) this.linger(p.life)
    else this.keep(delay + p.life)
  }

  /** Сцена рисуется, пока жива последняя частица. */
  private keep(seconds: number) {
    this.until = Math.max(this.until, this.stage.clock.value + seconds)
    this.mesh.visible = true
    if (this.running) return
    this.running = true
    this.stage.animate(() => {
      if (this.stage.clock.value < this.until) return true
      this.running = false
      this.mesh.visible = this.stage.clock.value < this.idle
      return false
    })
  }
}

const VERTEX = /* glsl */`
attribute vec4 a0, a1, a2, a3, a4, a5, a6;
uniform float uTime;
varying vec2 vUv; varying vec4 vTint; varying float vLight;
void main() {
  float t = uTime - a0.w, life = a1.w, k = t / life;
  if (t < 0. || k >= 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
  float drag = a2.w, g = a2.z, f = drag > 0. ? (1. - exp(-drag * t)) / drag : t;
  vec3 p = a0.xyz + a1.xyz * f, v = a1.xyz * exp(-drag * t);
  p.y -= drag > 0. ? g * (t - f) / drag : .5 * g * t * t;
  v.y -= g * f;
  float turn = t;
  if (a6.w > 0.) {
    // Полёт в заданную точку: медленно снимается, быстро прилетает.
    float e = k * k * (1.6 - .6 * k);
    vec3 d = a6.xyz - a0.xyz;
    p = a0.xyz + d * e; p.y += sin(e * 3.14159) * a6.w;
    v = d / life + vec3(0., cos(e * 3.14159) * a6.w * 3., 0.);
  } else if (p.y < a5.x) {
    // Земля: низкий отскок и покой.
    float u = a5.x - p.y;
    p.y = a5.x + .34 * u * exp(-u * 3.6);
    turn = min(t, t - u * .12);
  }
  float size = mix(a2.x, a2.y, 1. - (1. - k) * (1. - k)), angle = a4.z + a4.y * turn, mode = a4.w;
  vec2 q = position.xy;
  vec4 mv;
  if (mode > 3.5) {
    mv = viewMatrix * vec4(p + vec3(q.x * size * .55, (q.y + .5) * size * 2.6, 0.), 1.);
  } else if (mode > 2.5) {
    float c = cos(angle), s = sin(angle), tip = cos(angle * 1.7 + a4.z), roll = sin(angle * 1.3);
    mv = viewMatrix * vec4(p, 1.);
    vec2 r = vec2(q.x * tip, q.y * (.55 + .45 * roll));
    mv.xy += vec2(r.x * c - r.y * s, r.x * s + r.y * c) * size;
  } else if (mode > 1.5) {
    float c = cos(angle), s = sin(angle);
    mv = viewMatrix * vec4(p + vec3(q.x * c - q.y * s, 0., q.x * s + q.y * c) * size, 1.);
  } else if (mode > .5) {
    mv = viewMatrix * vec4(p, 1.);
    vec2 dir = (viewMatrix * vec4(v, 0.)).xy; float fast = length(dir);
    dir = fast > .0001 ? dir / fast : vec2(0., 1.);
    mv.xy += dir * q.x * size * (1. + a5.w * fast) + vec2(-dir.y, dir.x) * q.y * size;
  } else {
    float c = cos(angle), s = sin(angle);
    mv = viewMatrix * vec4(p, 1.);
    mv.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c) * size;
  }
  gl_Position = projectionMatrix * mv;
  float cell = a4.x;
  vUv = (vec2(mod(cell, 4.), 3. - floor(cell / 4.)) + q + .5) / 4.;
  float show = smoothstep(0., max(a5.y, .001), k) * (1. - smoothstep(.55, 1., k));
  vTint = vec4(a3.rgb, a5.z * show); vLight = a3.w;
}`
const FRAGMENT = /* glsl */`
uniform sampler2D uMap;
varying vec2 vUv; varying vec4 vTint; varying float vLight;
void main() {
  vec4 m = texture2D(uMap, vUv);
  float a = m.a * vTint.a;
  if (a < .004) discard;
  gl_FragColor = vec4(m.rgb * vTint.rgb * a, a * (1. - vLight));
}`

/** Лист 4×4 с формами частиц: рисуем сами, чтобы не везти картинку. Цвет задаёт частица, здесь только свет и тень. */
function paint(): THREE.Texture {
  const S = 256, canvas = Object.assign(document.createElement('canvas'), { width: S * 4, height: S * 4 }), c = canvas.getContext('2d')!
  // Рисуем в клетке 128×128, а лист вдвое подробнее: большие волны и блики остаются чёткими.
  const D = 128
  const soft = (x: number, y: number, r: number, stops: [number, number][]) => {
    const g = c.createRadialGradient(x, y, 0, x, y, r)
    for (const [at, a] of stops) g.addColorStop(at, `rgba(255,255,255,${a})`)
    c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2)
  }
  const grey = (v: number, a = 1) => `rgba(${v},${v},${v},${a})`
  const draw: Record<Shape, () => void> = {
    glow: () => soft(64, 64, 62, [[0, 1], [0.18, 0.62], [0.45, 0.2], [1, 0]]),
    spark: () => { c.save(); c.translate(64, 64); c.scale(1, 0.24); soft(0, 0, 62, [[0, 1], [0.35, 0.85], [1, 0]]); c.restore() },
    smoke: () => { for (const [x, y, r, a] of [[64, 66, 52, 0.5], [44, 56, 34, 0.42], [84, 54, 32, 0.42], [58, 84, 32, 0.4], [80, 80, 28, 0.35]] as const) soft(x, y, r, [[0, a], [0.55, a * 0.62], [1, 0]]) },
    flame: () => {
      for (const [k, a] of [[1, 0.4], [0.74, 0.6], [0.46, 1]] as const) {
        c.save(); c.translate(64, 104); c.scale(k, k); c.fillStyle = grey(255, a); c.shadowColor = '#fff'; c.shadowBlur = 14
        c.beginPath(); c.moveTo(0, -90); c.bezierCurveTo(10, -58, 34, -44, 30, -18); c.bezierCurveTo(27, 6, -27, 6, -30, -18); c.bezierCurveTo(-32, -40, -8, -50, 0, -90); c.fill(); c.restore()
      }
    },
    glint: () => {
      soft(64, 64, 26, [[0, 1], [0.4, 0.5], [1, 0]])
      for (const turn of [0, Math.PI / 2]) { c.save(); c.translate(64, 64); c.rotate(turn); c.scale(1, 0.075); soft(0, 0, 62, [[0, 1], [0.5, 0.75], [1, 0]]); c.restore() }
    },
    ring: () => { for (const [w, a] of [[15, 0.14], [9, 0.3], [4, 0.9]] as const) { c.strokeStyle = grey(255, a); c.lineWidth = w; c.beginPath(); c.arc(64, 64, 52, 0, 7); c.stroke() } },
    card: () => {
      c.fillStyle = grey(205); c.beginPath(); c.roundRect(30, 14, 68, 100, 10); c.fill()
      c.fillStyle = grey(255); c.beginPath(); c.roundRect(34, 18, 60, 92, 7); c.fill()
      c.fillStyle = grey(70); c.beginPath(); c.moveTo(64, 40); c.lineTo(82, 64); c.lineTo(64, 88); c.lineTo(46, 64); c.fill()
    },
    bit: () => { c.fillStyle = grey(255); c.beginPath(); c.roundRect(34, 46, 60, 36, 6); c.fill(); c.fillStyle = grey(205); c.fillRect(34, 70, 60, 8) },
    petal: () => { c.fillStyle = grey(255); c.beginPath(); c.moveTo(64, 18); c.bezierCurveTo(110, 40, 100, 96, 64, 112); c.bezierCurveTo(28, 96, 18, 40, 64, 18); c.fill(); c.strokeStyle = grey(190); c.lineWidth = 4; c.beginPath(); c.moveTo(64, 34); c.lineTo(64, 98); c.stroke() },
    coin: () => {
      c.fillStyle = grey(150); c.beginPath(); c.arc(64, 66, 50, 0, 7); c.fill(); c.fillStyle = grey(255); c.beginPath(); c.arc(64, 62, 48, 0, 7); c.fill()
      c.fillStyle = grey(196); c.beginPath(); c.arc(64, 62, 36, 0, 7); c.fill(); c.fillStyle = grey(246); c.beginPath(); c.arc(64, 64, 33, 0, 7); c.fill()
      c.fillStyle = grey(176); c.fillRect(56, 44, 16, 40); c.fillStyle = grey(255, 0.9); c.beginPath(); c.ellipse(46, 44, 9, 15, 0.7, 0, 7); c.fill()
    },
    stone: () => {
      const p = (v: number, ...xy: number[]) => { c.fillStyle = grey(v); c.beginPath(); for (let i = 0; i < xy.length; i += 2) c.lineTo(xy[i]!, xy[i + 1]!); c.fill() }
      p(150, 22, 70, 44, 26, 90, 24, 110, 62, 88, 104, 40, 104); p(255, 44, 26, 90, 24, 78, 56, 36, 58); p(205, 90, 24, 110, 62, 78, 56); p(178, 36, 58, 78, 56, 88, 104, 40, 104)
    },
    shard: () => { c.fillStyle = grey(215, 0.85); c.beginPath(); c.moveTo(26, 98); c.lineTo(70, 16); c.lineTo(104, 84); c.fill(); c.fillStyle = grey(255); c.beginPath(); c.moveTo(70, 16); c.lineTo(104, 84); c.lineTo(66, 74); c.fill() },
    star: () => {
      soft(64, 64, 60, [[0, 0.5], [1, 0]]); c.fillStyle = grey(255); c.beginPath()
      for (let i = 0; i < 10; i++) { const r = i % 2 ? 21 : 50, a = -Math.PI / 2 + (i * Math.PI) / 5; c.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r) }
      c.fill()
    },
    drop: () => { c.fillStyle = grey(225, 0.9); c.beginPath(); c.arc(64, 70, 34, 0, 7); c.fill(); c.fillStyle = grey(255); c.beginPath(); c.ellipse(54, 58, 11, 15, 0.5, 0, 7); c.fill() },
    beam: () => {
      // Столб света: сплошной снизу, тает кверху и к краям.
      const img = c.createImageData(S, S)
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const e = Math.max(0, 1 - Math.abs(x - S / 2) / (S * 0.48)), v = (y / S) ** 0.8, i = (y * S + x) * 4; img.data[i] = img.data[i + 1] = img.data[i + 2] = 255; img.data[i + 3] = 255 * e * e * (3 - 2 * e) * v * 0.8 }
      c.putImageData(img, (SHAPES.indexOf('beam') % 4) * S, Math.floor(SHAPES.indexOf('beam') / 4) * S)
    },
    hoop: () => {
      // Большая волна: тонкий гребень и мягкий след внутри него.
      const g = c.createRadialGradient(64, 64, 30, 64, 64, 61)
      g.addColorStop(0, grey(255, 0)); g.addColorStop(0.8, grey(255, 0.16)); g.addColorStop(1, grey(255, 0.34))
      c.fillStyle = g; c.beginPath(); c.arc(64, 64, 61, 0, 7); c.fill()
      c.strokeStyle = grey(255, 0.95); c.lineWidth = 1.6; c.beginPath(); c.arc(64, 64, 60.5, 0, 7); c.stroke()
    },
  }
  SHAPES.forEach((name, i) => {
    c.save(); c.translate((i % 4) * S, Math.floor(i / 4) * S); c.scale(S / D, S / D); c.beginPath(); c.rect(0, 0, D, D); c.clip(); draw[name](); c.restore()
  })
  const t = new THREE.CanvasTexture(canvas)
  t.premultiplyAlpha = false
  t.anisotropy = 4
  return t
}
