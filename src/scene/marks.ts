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

/** Одинаковые светлые метки одним вызовом отрисовки. Яркость задаёт сама краска: метки складываются со сценой, как свет. */
export class Marks {
  readonly mesh: THREE.InstancedMesh
  constructor(shape: 'frame' | 'dot', room = 96) {
    this.mesh = new THREE.InstancedMesh(shape === 'frame' ? FRAME : new THREE.IcosahedronGeometry(0.062, 1), new THREE.MeshBasicMaterial({ vertexColors: shape === 'frame', transparent: true, depthWrite: false, blending: shape === 'frame' ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false }), room)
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

/** Бегущие стрелки вдоль улицы: видно, куда и какой дорогой поедут кубики. */
export class Trail {
  readonly mesh: THREE.Mesh
  private readonly at = new Float32Array(POINTS * 2 * 3)
  private readonly along = new Float32Array(POINTS * 2 * 2)
  private readonly geometry = new THREE.BufferGeometry()
  private readonly ink = { value: new THREE.Color('#ffe48a') }

  constructor(stage: Stage) {
    const index: number[] = []
    for (let i = 0; i < POINTS - 1; i++) index.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2)
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.at, 3))
    this.geometry.setAttribute('along', new THREE.BufferAttribute(this.along, 2))
    this.geometry.setIndex(index)
    this.mesh = new THREE.Mesh(this.geometry, new THREE.ShaderMaterial({
      uniforms: { uTime: stage.breath, uInk: this.ink }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending,
      vertexShader: 'attribute vec2 along; varying vec2 vAt; void main() { vAt = along; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: /* glsl */`
        varying vec2 vAt; uniform float uTime; uniform vec3 uInk;
        void main() {
          // Галочка: середина бежит впереди краёв.
          float x = fract(vAt.x * 2.2 - uTime * 2.1 + abs(vAt.y) * .34), a = smoothstep(.0, .1, x) * (1. - smoothstep(.3, .46, x));
          a *= 1. - smoothstep(.72, 1., abs(vAt.y));
          gl_FragColor = vec4(uInk * a * .62, 1.);
        }`,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 9
    this.mesh.visible = false
  }

  clear() { this.mesh.visible = false }

  /** Провести стрелки по улицам. */
  draw(streets: readonly Street[], ground: Ground, ink = '#ffe48a', bridges: ReadonlySet<string> = new Set()) {
    this.ink.value.set(ink)
    let n = 0
    const side = new THREE.Vector3(), here = new THREE.Vector3(), next = new THREE.Vector3(), a = new THREE.Vector3()
    const put = (p: THREE.Vector3, dir: THREE.Vector3, far: number, on: number) => {
      if (n >= POINTS) return
      side.set(-dir.z, 0, dir.x).normalize().multiplyScalar(WIDE)
      for (const k of [0, 1]) {
        const s = k ? 1 : -1, i = n * 2 + k
        this.at[i * 3] = p.x + side.x * s; this.at[i * 3 + 1] = p.y + 0.035; this.at[i * 3 + 2] = p.z + side.z * s
        this.along[i * 2] = far; this.along[i * 2 + 1] = on ? s : 2
      }
      n++
    }
    for (const s of streets) {
      const line = lineOf(s), first = line[0]!, last = line.at(-1)!
      // Дуга через середины сторон: как по-настоящему едет кубик.
      const path: THREE.Vector3[] = []
      line.forEach((c: Cell, i) => {
        const from = line[i - 1] ? between(c, line[i - 1]!) : s.from ? flip(between(c, line[i + 1] ?? step(c, EAST))) : WEST, to = line[i + 1] ? between(c, line[i + 1]!) : EAST
        const mid = standing(ground, c, from, to), into = line[i - 1] ? edge(ground, line[i - 1]!, c) : ground.at(c, 0.05).add(a.set(from[0] * 0.5, 0, from[1] * 0.5)).clone(), out = line[i + 1] ? edge(ground, c, line[i + 1]!) : ground.at(c, 0.05).add(a.set(to[0] * 0.5, 0, to[1] * 0.5)).clone()
        if (bridges.has(c.join())) mid.y += 0.23
        if (s.from && c === first) { path.push(ground.at(c, 0.05), out); return }
        if (s.into && c === last) { path.push(ground.at(c, 0.05)); return }
        for (const f of [0, 0.25, 0.5, 0.75]) { const u = 1 - f; path.push(new THREE.Vector3().addScaledVector(into, u * (1 - 2 * f)).addScaledVector(mid, 4 * u * f).addScaledVector(out, f * (2 * f - 1))) }
        if (i === line.length - 1) path.push(out)
      })
      let far = 0
      path.forEach((p, i) => {
        here.copy(p); next.copy(path[i + 1] ?? p)
        const dir = i < path.length - 1 ? a.subVectors(next, here) : a.subVectors(here, path[i - 1] ?? here)
        // Первая и последняя точки невидимы: ленты разных улиц не склеиваются.
        put(here, dir, far, i > 0 && i < path.length - 1 ? 1 : 0)
        if (i < path.length - 1) far += here.distanceTo(next)
      })
    }
    this.geometry.setDrawRange(0, Math.max(0, n - 1) * 6)
    this.geometry.attributes.position!.needsUpdate = true
    this.geometry.attributes.along!.needsUpdate = true
    this.mesh.visible = n > 1
  }
}
