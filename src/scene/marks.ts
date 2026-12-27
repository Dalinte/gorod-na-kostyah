import * as THREE from 'three'
import type { Cell, Street } from '../core/types.ts'
import { between, EAST, edge, flip, lineOf, standing, step, WEST, type Ground } from './path.ts'
import type { Stage } from './stage.ts'

const color = new THREE.Color(), matrix = new THREE.Matrix4(), size = new THREE.Vector3(), still = new THREE.Quaternion()

/** Рамка клетки: квадрат со скруглёнными углами и вырезом внутри. */
const FRAME = (() => {
  const round = (s: number, r: number) => {
    const p = new THREE.Shape(), a = s / 2
    p.moveTo(-a + r, -a); p.lineTo(a - r, -a); p.quadraticCurveTo(a, -a, a, -a + r); p.lineTo(a, a - r); p.quadraticCurveTo(a, a, a - r, a)
    p.lineTo(-a + r, a); p.quadraticCurveTo(-a, a, -a, a - r); p.lineTo(-a, -a + r); p.quadraticCurveTo(-a, -a, -a + r, -a)
    return p
  }
  const outer = round(0.95, 0.14)
  outer.holes.push(round(0.85, 0.1))
  const frame = new THREE.ShapeGeometry(outer).rotateX(-Math.PI / 2), fill = new THREE.ShapeGeometry(round(0.85, 0.1)).rotateX(-Math.PI / 2)
  // Середина тоже чуть светится: яркость лежит в вершинах.
  const n = frame.attributes.position!.count, m = fill.attributes.position!.count, g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute([...frame.attributes.position!.array, ...fill.attributes.position!.array], 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute([...Array(n * 3).fill(1), ...Array(m * 3).fill(0.22)], 3))
  g.setIndex([...frame.index!.array, ...[...fill.index!.array].map((i) => i + n)])
  return g
})()

/** Кольцо вокруг плиты со звездой: яркий обод и мягкий свет за ним. */
const RING = (() => {
  const steps = 48, at: number[] = [], ink: number[] = [], index: number[] = [], rows = [[0.43, 0], [0.45, 1], [0.475, 1], [0.6, 0]] as const
  for (let i = 0; i <= steps; i++) for (const [r, light] of rows) { const a = (i / steps) * Math.PI * 2; at.push(Math.cos(a) * r, 0, Math.sin(a) * r); ink.push(light, light, light) }
  for (let i = 0; i < steps; i++) for (let k = 0; k < rows.length - 1; k++) { const a = i * rows.length + k, b = a + rows.length; index.push(a, a + 1, b, b, a + 1, b + 1) }
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3))
  g.setIndex(index)
  return g
})()

/** Одинаковые светлые метки одним вызовом отрисовки. Яркость задаёт сама краска: метки складываются со сценой, как свет. */
export class Marks {
  readonly mesh: THREE.InstancedMesh
  constructor(shape: 'frame' | 'ring' | 'stone', room = 96) {
    const light = shape !== 'stone'
    this.mesh = new THREE.InstancedMesh(shape === 'frame' ? FRAME : shape === 'ring' ? RING : new THREE.BoxGeometry(0.15, 0.05, 0.15), new THREE.MeshBasicMaterial({ vertexColors: light, transparent: true, depthWrite: false, side: shape === 'ring' ? THREE.DoubleSide : THREE.FrontSide, blending: light ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false }), room)
    this.mesh.frustumCulled = false
    this.mesh.count = 0
    this.mesh.renderOrder = 9
    this.mesh.setColorAt(0, color.set('#fff'))
  }
  clear() { this.mesh.count = 0; this.mesh.visible = false }
  add(at: THREE.Vector3, css: string, light = 1, scale = 1) {
    const i = this.mesh.count
    if (i >= this.mesh.instanceMatrix.count) return
    this.mesh.count = i + 1
    this.mesh.visible = true
    this.mesh.setMatrixAt(i, matrix.compose(at, still, size.setScalar(scale)))
    this.mesh.setColorAt(i, color.set(css).multiplyScalar(light))
    this.mesh.instanceMatrix.needsUpdate = true
    this.mesh.instanceColor!.needsUpdate = true
  }
}

const POINTS = 420, WIDE = 0.13

/** Бегущие стрелки: галочка, у которой середина бежит впереди краёв. */
const ARROWS = /* glsl */`
  varying vec3 vAt; uniform float uTime; uniform vec3 uInk;
  void main() {
    float x = fract(vAt.x * 2.2 - uTime * 2.1 + abs(vAt.y) * .34), a = smoothstep(.0, .1, x) * (1. - smoothstep(.3, .46, x));
    a *= (1. - smoothstep(.72, 1., abs(vAt.y))) * vAt.z;
    gl_FragColor = vec4(uInk * a * .62, 1.);
  }`
/** Пунктир дороги, которой ещё нет: светлые штрихи с тёмной каймой, их видно и на траве, и на камнях. По ним не спеша бежит свет. */
const DASHES = /* glsl */`
  varying vec3 vAt; uniform float uTime; uniform vec3 uInk;
  void main() {
    vec2 p = vec2((fract(vAt.x * 3.4 - uTime * .55) - .5) / 3.4, vAt.y * ${WIDE.toFixed(2)}), q = abs(p) - vec2(.078, .034) + .026;
    float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .026, soft = fwidth(d);
    float dash = 1. - smoothstep(-soft, soft, d), rim = 1. - smoothstep(.018 - soft, .018 + soft, d);
    float wave = .82 + .18 * sin(vAt.x * 3. - uTime * 5.);
    gl_FragColor = vec4(mix(vec3(.13, .075, .04), uInk * wave, dash), rim * mix(.72, 1., dash) * smoothstep(0., .5, vAt.z));
  }`

/** Лента вдоль дороги. Стрелками: видно, каким путём поедут кубики. Пунктиром: дорога, которую стоит проложить. */
export class Trail {
  readonly mesh: THREE.Mesh
  private readonly at = new Float32Array(POINTS * 2 * 3)
  /** Сколько от начала дороги, край ленты и видно ли её здесь. */
  private readonly along = new Float32Array(POINTS * 2 * 3)
  private readonly geometry = new THREE.BufferGeometry()
  private readonly ink = { value: new THREE.Color('#ffe48a') }

  constructor(stage: Stage, look: 'arrows' | 'dashes' = 'arrows') {
    const index: number[] = []
    for (let i = 0; i < POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.at, 3))
    this.geometry.setAttribute('along', new THREE.BufferAttribute(this.along, 3))
    this.geometry.setIndex(index)
    this.mesh = new THREE.Mesh(this.geometry, new THREE.ShaderMaterial({
      uniforms: { uTime: stage.breath, uInk: this.ink }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: look === 'arrows' ? THREE.AdditiveBlending : THREE.NormalBlending,
      vertexShader: 'attribute vec3 along; varying vec3 vAt; void main() { vAt = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: look === 'arrows' ? ARROWS : DASHES,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = look === 'arrows' ? 9 : 9.5
    this.mesh.visible = false
  }

  clear() { this.mesh.visible = false }

  /** Где прошла лента: по этим точкам подсказка узнаёт, чего ей не закрывать. */
  readonly path: THREE.Vector3[] = []

  /** Провести ленту по дорогам. `only`: лишь по этим клеткам и до середины соседних. */
  draw(streets: readonly Street[], ground: Ground, ink = '#ffe48a', bridges: ReadonlySet<string> = new Set(), only: ReadonlySet<string> | null = null) {
    this.ink.value.set(ink)
    this.path.length = 0
    let n = 0
    const side = new THREE.Vector3(), here = new THREE.Vector3(), next = new THREE.Vector3(), a = new THREE.Vector3()
    const put = (p: THREE.Vector3, dir: THREE.Vector3, far: number, on: number) => {
      if (n >= POINTS) return
      side.set(-dir.z, 0, dir.x).normalize().multiplyScalar(WIDE)
      for (const k of [0, 1]) {
        const s = k ? 1 : -1, i = n * 2 + k
        this.at[i * 3] = p.x + side.x * s; this.at[i * 3 + 1] = p.y + 0.035; this.at[i * 3 + 2] = p.z + side.z * s
        this.along[i * 3] = far; this.along[i * 3 + 1] = s; this.along[i * 3 + 2] = on
      }
      n++
    }
    for (const s of streets) {
      const line = lineOf(s), first = line[0]!, last = line.at(-1)!
      // Дуга через середины сторон: как по-настоящему едет кубик.
      const path: THREE.Vector3[] = [], on = (i: number) => !only || (!!line[i] && only.has(line[i]!.join()))
      /** Пунктир начинается посреди клетки, с которой дорога сворачивает, и кончается посреди той, где вернулась. */
      const near = (i: number, f: number) => on(i) || (f >= 0.5 && on(i + 1)) || (f <= 0.5 && on(i - 1))
      const shown: boolean[] = []
      line.forEach((c: Cell, i) => {
        const from = line[i - 1] ? between(c, line[i - 1]!) : s.from ? flip(between(c, line[i + 1] ?? step(c, EAST))) : WEST, to = line[i + 1] ? between(c, line[i + 1]!) : EAST
        const mid = standing(ground, c, from, to), into = line[i - 1] ? edge(ground, line[i - 1]!, c) : ground.at(c, 0.05).add(a.set(from[0] * 0.5, 0, from[1] * 0.5)).clone(), out = line[i + 1] ? edge(ground, c, line[i + 1]!) : ground.at(c, 0.05).add(a.set(to[0] * 0.5, 0, to[1] * 0.5)).clone()
        if (bridges.has(c.join())) mid.y += 0.23
        if (s.from && c === first) { path.push(ground.at(c, 0.05), out); shown.push(near(i, 0.5), near(i, 1)); return }
        if (s.into && c === last) { path.push(ground.at(c, 0.05)); shown.push(near(i, 0.5)); return }
        for (const f of [0, 0.25, 0.5, 0.75]) { const u = 1 - f; path.push(new THREE.Vector3().addScaledVector(into, u * (1 - 2 * f)).addScaledVector(mid, 4 * u * f).addScaledVector(out, f * (2 * f - 1))); shown.push(near(i, f)) }
        if (i === line.length - 1) { path.push(out); shown.push(near(i, 1)) }
      })
      let far = 0
      path.forEach((p, i) => {
        here.copy(p); next.copy(path[i + 1] ?? p)
        const dir = i < path.length - 1 ? a.subVectors(next, here) : a.subVectors(here, path[i - 1] ?? here)
        // Первая и последняя точки невидимы: ленты разных дорог не склеиваются.
        put(here, dir, far, i > 0 && i < path.length - 1 && shown[i] ? 1 : 0)
        if (only && shown[i]) this.path.push(p.clone())
        if (i < path.length - 1) far += here.distanceTo(next)
      })
    }
    this.geometry.setDrawRange(0, Math.max(0, n - 1) * 6)
    this.geometry.attributes.position!.needsUpdate = true
    this.geometry.attributes.along!.needsUpdate = true
    this.mesh.visible = n > 1
  }
}

/** Стрелки, написанные краской на камнях у указателей: куда свернёт кубик. Видны всегда, один вызов отрисовки на все. */
export class Turns {
  readonly mesh = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ color: '#fff0c4', emissive: '#ffcf70', emissiveIntensity: 0.62, roughness: 0.7, transparent: true, opacity: 0.96, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide }))
  constructor() { this.mesh.frustumCulled = false; this.mesh.receiveShadow = true; this.mesh.renderOrder = 1 }

  draw(streets: readonly Street[], ground: Ground) {
    const at: number[] = [], index: number[] = []
    for (const s of streets) {
      if (!s.from || !s.into) continue
      const goal = s.cells[0] ?? s.into, d = between(s.from, goal), back = !s.cells.length
      const a = ground.at(s.from, 0), b = ground.at(goal, 0), along = new THREE.Vector3(d[0], 0, d[1]), side = new THREE.Vector3(-d[1], 0, d[0])
      // Высота на полпути: на склоне стрелка лежит вместе с дорогой.
      const lift = (k: number) => a.y + (b.y - a.y) * k + 0.066
      const spot = (go: number, off: number) => a.clone().addScaledVector(along, go).addScaledVector(side, off).setY(lift(go))
      // Возврат на соседнюю клетку той же дороги это петля вдоль бортика, поворот на свою дорогу это короткая прямая стрелка.
      const curve = new THREE.CatmullRomCurve3(back ? [spot(-0.16, 0), spot(-0.1, 0.16), spot(0.16, 0.2), spot(0.5, 0.2), spot(0.78, 0.17), spot(0.86, 0.03)] : [spot(0.02, 0), spot(0.2, 0), spot(0.42, 0)])
      const steps = back ? 22 : 5, w = 0.045, tip = curve.getPoint(1), aim = curve.getTangent(1).setY(0).normalize(), across = new THREE.Vector3(-aim.z, 0, aim.x)
      const first = at.length / 3
      for (let i = 0; i <= steps; i++) {
        const p = curve.getPoint(i / steps), t = curve.getTangent(i / steps).setY(0).normalize()
        at.push(p.x - t.z * w, p.y, p.z + t.x * w, p.x + t.z * w, p.y, p.z - t.x * w)
        if (i < steps) { const k = first + i * 2; index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2) }
      }
      const n = at.length / 3
      for (const [go, off] of [[0, 0.125], [0, -0.125], [0.17, 0]] as const) at.push(tip.x + aim.x * go + across.x * off, tip.y, tip.z + aim.z * go + across.z * off)
      index.push(n, n + 1, n + 2)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
    g.setAttribute('normal', new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3))
    g.setIndex(index)
    this.mesh.geometry.dispose()
    this.mesh.geometry = g
    this.mesh.visible = index.length > 0
  }
}
