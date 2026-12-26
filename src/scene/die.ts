import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { DieKindId, Face, Pips } from '../core/types.ts'

/**
 * Трёхмерный кубик для лотка и для улицы. Один вызов отрисовки на кубик: все грани лежат в одной картинке,
 * а какая сторона какую грань показывает, решает развёртка. Поэтому любой стороне можно дать любое число точек.
 */

/** Ребро кубика в клетках поля. */
export const DIE = 0.42

interface Look {
  base: string
  pip: string
  rough: number
  metal: number
  /** Меньше единицы: кубик прозрачный. */
  alpha?: number
  radius?: number
  /** Узор поверх основного цвета. */
  grain?: (c: CanvasRenderingContext2D, size: number, rnd: () => number) => void
  glow?: string
}

const streaks = (color: string, count: number, width: number, bend: number) => (c: CanvasRenderingContext2D, s: number, rnd: () => number) => {
  c.strokeStyle = color
  for (let i = 0; i < count; i++) {
    const y = rnd() * s
    c.lineWidth = width * (0.4 + rnd())
    c.globalAlpha = 0.25 + rnd() * 0.45
    c.beginPath(); c.moveTo(-4, y)
    c.bezierCurveTo(s * 0.3, y + (rnd() - 0.5) * bend, s * 0.7, y + (rnd() - 0.5) * bend, s + 4, y + (rnd() - 0.5) * bend)
    c.stroke()
  }
  c.globalAlpha = 1
}
const specks = (color: string, count: number, size: number) => (c: CanvasRenderingContext2D, s: number, rnd: () => number) => {
  c.fillStyle = color
  for (let i = 0; i < count; i++) { c.globalAlpha = 0.08 + rnd() * 0.22; c.beginPath(); c.arc(rnd() * s, rnd() * s, rnd() * size, 0, 7); c.fill() }
  c.globalAlpha = 1
}

/** Три краски кляксами по краям грани. */
function blots(c: CanvasRenderingContext2D, s: number, rnd: () => number) {
  for (const [i, color] of ['#c8392f', '#3478b8', '#e6b422'].entries()) for (let k = 0; k < 3; k++) {
    const a = ((i + k * 0.31) / 3) * Math.PI * 2 + rnd() * 0.5, r = s * (0.44 + rnd() * 0.1)
    c.globalAlpha = 0.85; c.fillStyle = color
    c.beginPath(); c.arc(s / 2 + Math.cos(a) * r, s / 2 + Math.sin(a) * r, s * (0.1 + rnd() * 0.09), 0, 7); c.fill()
  }
  c.globalAlpha = 1
}

const LOOKS: Record<DieKindId, Look> = {
  bone: { base: '#f2e6cf', pip: '#2a1a10', rough: 0.42, metal: 0, grain: streaks('#d9c49c', 9, 2.4, 26) },
  wood: { base: '#a8713f', pip: '#2a1509', rough: 0.72, metal: 0, grain: streaks('#6b4020', 20, 3.4, 22) },
  gold: { base: '#e7b23c', pip: '#5a3408', rough: 0.24, metal: 0.95, grain: specks('#fff0b8', 26, 5) },
  loaded: { base: '#eadfca', pip: '#7a1f1f', rough: 0.4, metal: 0, grain: streaks('#cdb98f', 9, 2.4, 26) },
  jade: { base: '#3f9d6c', pip: '#eafff1', rough: 0.2, metal: 0, grain: streaks('#8fdcae', 12, 7, 70) },
  nimble: { base: '#e4cdef', pip: '#4a2a63', rough: 0.3, metal: 0, radius: 0.135, grain: specks('#ffffff', 40, 6) },
  iron: { base: '#3b3e45', pip: '#e9e4d6', rough: 0.5, metal: 0.8, grain: specks('#8a8f99', 60, 3) },
  mirror: { base: '#dbe9f0', pip: '#27435a', rough: 0.06, metal: 1 },
  lead: { base: '#747b87', pip: '#1d2026', rough: 0.62, metal: 0.55, grain: specks('#3c4048', 60, 4) },
  glass: { base: '#f2a033', pip: '#fff3d6', rough: 0.06, metal: 0, alpha: 0.62, glow: '#c25a00' },
  ice: { base: '#c9ecf8', pip: '#1f4c6b', rough: 0.1, metal: 0, alpha: 0.6, grain: streaks('#ffffff', 12, 3, 90), glow: '#2d7ea8' },
  double: { base: '#f0dcc4', pip: '#8a2f1d', rough: 0.42, metal: 0, grain: streaks('#d2ab84', 9, 2.4, 26) },
  snowball: { base: '#f3f8fd', pip: '#5f87ad', rough: 0.85, metal: 0, radius: 0.1, grain: specks('#c3d9ec', 60, 5) },
  marble: { base: '#ece9e4', pip: '#3a3f4a', rough: 0.18, metal: 0, grain: streaks('#9aa0aa', 7, 3.2, 120) },
  bellDie: { base: '#c98a3a', pip: '#3a1c08', rough: 0.22, metal: 0.9, grain: specks('#ffe0a0', 30, 4) },
  painted: { base: '#f4ead2', pip: '#2a1a10', rough: 0.35, metal: 0, grain: blots },
}

export const DIE_KINDS = Object.keys(LOOKS)

/** Стороны кубика по номеру грани: куда смотрит и где у рисунка верх. Напротив 1 лежит 6, напротив 2 лежит 5. */
const Y = new THREE.Vector3(0, 1, 0), Z = new THREE.Vector3(0, 0, 1), X = new THREE.Vector3(1, 0, 0)
const SIDES = [
  { n: Y, t: Z.clone().negate(), box: 2 }, { n: Z, t: Y, box: 4 }, { n: X, t: Y, box: 0 },
  { n: X.clone().negate(), t: Y, box: 1 }, { n: Z.clone().negate(), t: Y, box: 5 }, { n: Y.clone().negate(), t: Z, box: 3 },
].map((s) => ({ ...s, r: s.t.clone().cross(s.n) }))

/** Поворот, при котором грань `face` смотрит вверх, а низ её рисунка на зрителя. */
export function faceUp(face: number, yaw = 0): THREE.Quaternion {
  const s = SIDES[face]!
  const from = new THREE.Matrix4().makeBasis(s.r, s.t, s.n), to = new THREE.Matrix4().makeBasis(X, Z.clone().negate(), Y)
  const q = new THREE.Quaternion().setFromRotationMatrix(to.multiply(from.transpose()))
  return new THREE.Quaternion().setFromAxisAngle(Y, yaw).multiply(q)
}

// ───────── Картинка граней ─────────
const CELL = 192, COLS = 4, ROWS = 3, PAD = 0.012
const DOTS: Record<Pips, readonly (readonly [number, number])[]> = {
  1: [[0.5, 0.5]], 2: [[0.27, 0.73], [0.73, 0.27]], 3: [[0.26, 0.74], [0.5, 0.5], [0.74, 0.26]],
  4: [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]],
  5: [[0.26, 0.26], [0.74, 0.26], [0.5, 0.5], [0.26, 0.74], [0.74, 0.74]],
  6: [[0.27, 0.23], [0.27, 0.5], [0.27, 0.77], [0.73, 0.23], [0.73, 0.5], [0.73, 0.77]],
}

function paintFace(c: CanvasRenderingContext2D, x: number, y: number, look: Look, face: Face, rnd: () => number) {
  const s = CELL
  c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, s, s); c.clip()
  c.globalAlpha = look.alpha ?? 1; c.fillStyle = look.base; c.fillRect(0, 0, s, s); c.globalAlpha = 1
  look.grain?.(c, s, rnd)
  // Края чуть темнее: кубик читается объёмным и без сильного света.
  const edge = c.createRadialGradient(s / 2, s / 2, s * 0.42, s / 2, s / 2, s * 0.74)
  edge.addColorStop(0, '#0000'); edge.addColorStop(1, 'rgba(40,20,5,.30)')
  c.fillStyle = edge; c.fillRect(0, 0, s, s)
  if (face.gold) { c.strokeStyle = '#e0a92e'; c.lineWidth = s * 0.07; c.strokeRect(s * 0.075, s * 0.075, s * 0.85, s * 0.85) }
  const r = s * (face.pips === 1 ? 0.135 : 0.1)
  for (const [px, py] of DOTS[face.pips]) {
    const cx = px * s, cy = py * s
    c.fillStyle = 'rgba(255,255,255,.55)'; c.beginPath(); c.arc(cx + s * 0.008, cy + s * 0.012, r * 1.06, 0, 7); c.fill()
    c.fillStyle = look.pip; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill()
    const inner = c.createLinearGradient(cx, cy - r, cx, cy + r)
    inner.addColorStop(0, 'rgba(0,0,0,.45)'); inner.addColorStop(0.6, 'rgba(0,0,0,0)')
    c.fillStyle = inner; c.beginPath(); c.arc(cx, cy, r, 0, 7); c.fill()
  }
  if (face.engraved > 0) {
    const text = '+' + face.engraved, h = s * 0.165
    c.font = `800 ${h}px "Alegreya Sans", sans-serif`; c.textAlign = 'center'; c.textBaseline = 'middle'
    const w = c.measureText(text).width + h * 0.5, cy = s * 0.9
    c.fillStyle = '#3a2208'; c.beginPath(); c.roundRect(s / 2 - w / 2, cy - h * 0.58, w, h * 1.1, h * 0.4); c.fill()
    c.fillStyle = '#ffd76a'; c.fillText(text, s / 2, cy + h * 0.02)
  }
  c.restore()
}

/** Первые шесть клеток картинки это грани кубика, следующие шесть чистые 1–6 для граней, которые изменили здания. */
interface Skin { key: string; users: number; map: THREE.CanvasTexture; materials: THREE.Material[] }
const skins = new Map<string, Skin>()

function skinOf(kind: DieKindId, faces: readonly Face[], twin: boolean): Skin {
  const key = `${kind}|${twin}|${faces.map((f) => `${f.pips}+${f.engraved}${f.gold ? 'g' : ''}`).join()}`
  const old = skins.get(key)
  if (old) { old.users++; return old }
  const look = LOOKS[kind] ?? LOOKS.bone!
  const canvas = Object.assign(document.createElement('canvas'), { width: CELL * COLS, height: CELL * ROWS })
  const c = canvas.getContext('2d')!
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const all: Face[] = [...faces, ...([1, 2, 3, 4, 5, 6] as Pips[]).map((pips) => ({ pips, engraved: 0 }))]
  all.forEach((f, i) => paintFace(c, (i % COLS) * CELL, Math.floor(i / COLS) * CELL, look, f, rnd))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const make = (side: THREE.Side) => new THREE.MeshStandardMaterial({
    map, roughness: look.rough, metalness: look.metal, side,
    transparent: twin || look.alpha !== undefined, opacity: twin ? 0.6 : 1, depthWrite: !twin,
    emissive: twin ? '#7fc4e8' : look.glow ?? '#000000', emissiveIntensity: twin ? 0.28 : look.glow ? 0.35 : 0,
    envMapIntensity: look.alpha ? 1.8 : look.metal > 0.5 ? 1.5 : 1,
  })
  // У прозрачного кубика сначала рисуется дальняя стенка, потом ближняя.
  const materials = look.alpha !== undefined && !twin ? [make(THREE.BackSide), make(THREE.FrontSide)] : [make(THREE.FrontSide)]
  const skin = { key, users: 1, map, materials }
  skins.set(key, skin)
  return skin
}
function drop(skin: Skin) {
  if (--skin.users > 0) return
  skins.delete(skin.key)
  skin.map.dispose()
  for (const m of skin.materials) m.dispose()
}

// ───────── Форма ─────────
const shapes = new Map<string, THREE.BufferGeometry>()
function shapeOf(kind: DieKindId): THREE.BufferGeometry {
  const radius = LOOKS[kind]?.radius ?? 0.062, key = `${radius}|${kind === 'loaded'}`
  let g = shapes.get(key)
  if (!g) {
    g = new RoundedBoxGeometry(DIE, DIE, DIE, 2, radius)
    g.clearGroups()
    if (kind === 'loaded') {
      // Подпиленный угол: всё, что дальше плоскости среза, ложится на неё.
      const p = g.attributes.position!, cut = new THREE.Vector3(1, 1, 1).normalize(), v = new THREE.Vector3(), limit = DIE * 0.62
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const over = v.dot(cut) - limit; if (over > 0) { v.addScaledVector(cut, -over); p.setXYZ(i, v.x, v.y, v.z) } }
      g.computeVertexNormals()
    }
    shapes.set(key, g)
  }
  return g
}

export class DieView {
  /** Начало координат в центре кубика. */
  readonly object = new THREE.Group()
  private readonly skin: Skin
  private readonly geometry = new THREE.BufferGeometry()
  private readonly uv: THREE.BufferAttribute
  private readonly shape: THREE.BufferGeometry
  private readonly faces: readonly Face[]

  constructor(die: { kind: DieKindId; faces: readonly Face[] }, twin = false) {
    this.faces = die.faces
    this.skin = skinOf(die.kind, die.faces, twin)
    this.shape = shapeOf(die.kind)
    this.uv = new THREE.BufferAttribute(new Float32Array(this.shape.attributes.position!.count * 2), 2)
    this.geometry.setAttribute('position', this.shape.attributes.position!)
    this.geometry.setAttribute('normal', this.shape.attributes.normal!)
    this.geometry.setAttribute('uv', this.uv)
    this.reset()
    // Сросшийся кубик это два поменьше бок о бок.
    const parts = die.kind === 'double' ? [-1, 1].map((s) => ({ x: s * DIE * 0.33, k: 0.7 })) : [{ x: 0, k: 1 }]
    for (const { x, k } of parts) for (const material of this.skin.materials) {
      const mesh = new THREE.Mesh(this.geometry, material)
      mesh.position.x = x
      mesh.scale.setScalar(k)
      mesh.castShadow = !twin
      mesh.receiveShadow = true
      this.object.add(mesh)
    }
  }

  /** Все стороны снова показывают свои грани. */
  reset() { for (let face = 0; face < 6; face++) this.cell(face, face) }

  /** Положить выпавшей гранью вверх. */
  lay(face: number, yaw = 0) { this.object.quaternion.copy(faceUp(face, yaw)) }

  /** Какая сторона сейчас сверху. */
  get top(): number { return this.toward(Y) }

  /** Какая сторона смотрит в мировом направлении `dir`. */
  toward(dir: THREE.Vector3): number {
    const v = new THREE.Vector3()
    let best = 0, most = -2
    SIDES.forEach((s, i) => { const k = v.copy(s.n).applyQuaternion(this.object.quaternion).dot(dir); if (k > most) { most = k; best = i } })
    return best
  }

  /**
   * Показать на стороне `side` число точек `pips`. Если это грань `face` самого кубика, видна её гравировка.
   * Так катится кубик: перед каждым переворотом следующая верхняя сторона получает нынешнюю грань.
   */
  show(side: number, pips: Pips, face?: number) {
    this.cell(side, face !== undefined && this.faces[face]!.pips === pips ? face : 5 + pips)
  }

  dispose() {
    // Точки и нормали общие у всех кубиков одной формы: Three.js стёр бы их вместе с этой геометрией.
    this.geometry.deleteAttribute('position')
    this.geometry.deleteAttribute('normal')
    this.geometry.dispose()
    drop(this.skin)
    this.object.removeFromParent()
  }

  private cell(side: number, cell: number) {
    const s = SIDES[side]!, p = this.shape.attributes.position!, count = p.count / 6, v = new THREE.Vector3()
    const x = cell % COLS, y = Math.floor(cell / COLS), fit = (k: number) => PAD + Math.min(1, Math.max(0, k)) * (1 - 2 * PAD)
    for (let i = s.box * count; i < (s.box + 1) * count; i++) {
      v.fromBufferAttribute(p, i)
      this.uv.setXY(i, (x + fit(0.5 + v.dot(s.r) / DIE)) / COLS, 1 - (y + 1 - fit(0.5 + v.dot(s.t) / DIE)) / ROWS)
    }
    this.uv.needsUpdate = true
  }
}
