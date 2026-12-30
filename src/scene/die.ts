import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { DieKindId, Face, Paint, Pips } from '../core/types.ts'
import { wasPips } from './remade.ts'

/**
 * Трёхмерный кубик для лотка и для дороги. Один вызов отрисовки на кубик: все грани лежат в одной картинке,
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
  /** Светлый край прозрачного кубика: без задних граней стекло держится на нём. */
  edge?: string
}

/** Точки, вырезанные в латуни: тёмные у любого кубика. */
const CARVED = { pip: '#3a1c04' } as Look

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
  glass: { base: '#f5ab3f', pip: '#3a1a04', rough: 0.06, metal: 0, alpha: 0.82, glow: '#c25a00', edge: '#ffe6b0' },
  ice: { base: '#c9ecf8', pip: '#123a58', rough: 0.1, metal: 0, alpha: 0.8, edge: '#ffffff', grain: streaks('#ffffff', 12, 3, 90), glow: '#2d7ea8' },
  double: { base: '#f0dcc4', pip: '#8a2f1d', rough: 0.42, metal: 0, grain: streaks('#d2ab84', 9, 2.4, 26) },
  snowball: { base: '#f3f8fd', pip: '#5f87ad', rough: 0.85, metal: 0, radius: 0.1, grain: specks('#c3d9ec', 60, 5) },
  marble: { base: '#ece9e4', pip: '#3a3f4a', rough: 0.18, metal: 0, grain: streaks('#9aa0aa', 7, 3.2, 120) },
  bellDie: { base: '#c98a3a', pip: '#3a1c08', rough: 0.22, metal: 0.9, grain: specks('#ffe0a0', 30, 4) },
  painted: { base: '#f4ead2', pip: '#2a1a10', rough: 0.35, metal: 0, grain: blots },
}

export const DIE_KINDS = Object.keys(LOOKS)
/** Цвет кубика и его точек: ими он нарисован и на плоской миниатюре лотка. */
export const toneOf = (kind: DieKindId) => { const { base, pip: dot } = LOOKS[kind] ?? LOOKS.bone!; return { base, dot } }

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

/** Где на грани лежит латунная пластина переделанной грани: доли от края. */
const PLATE = { from: 0.07, to: 0.93 } as const

/** Латунная пластина на месте прежней грани: четыре винта по углам, а сверху посередине прежняя грань из самого кубика. */
function paintPlate(c: CanvasRenderingContext2D, s: number, look: Look, was: Pips) {
  const a = s * PLATE.from, w = s * (PLATE.to - PLATE.from), r = s * 0.1, plate = () => { c.beginPath(); c.roundRect(a, a, w, w, r) }
  c.save()
  c.shadowColor = 'rgba(35,16,2,.75)'; c.shadowBlur = s * 0.035; c.shadowOffsetY = s * 0.012
  const brass = c.createLinearGradient(a, a, a + w * 0.7, a + w)
  for (const [at, color] of [[0, '#ffe9a3'], [0.26, '#f0c456'], [0.55, '#d79c30'], [0.8, '#edc25a'], [1, '#c08422']] as const) brass.addColorStop(at, color)
  c.fillStyle = brass; plate(); c.fill()
  c.restore()
  c.save(); plate(); c.clip()
  // Следы шлифовки.
  c.lineWidth = 1
  for (let i = 0; i < 26; i++) { const y = a + ((i * 37) % 97) / 97 * w; c.strokeStyle = i % 2 ? 'rgba(255,246,205,.2)' : 'rgba(96,56,8,.13)'; c.beginPath(); c.moveTo(a, y); c.lineTo(a + w, y - s * 0.03); c.stroke() }
  c.restore()
  c.lineWidth = s * 0.016
  const bevel = c.createLinearGradient(a, a, a + w, a + w)
  bevel.addColorStop(0, 'rgba(255,250,220,.95)'); bevel.addColorStop(0.5, 'rgba(120,72,12,.35)'); bevel.addColorStop(1, 'rgba(84,46,4,.9)')
  c.strokeStyle = bevel; plate(); c.stroke()
  for (const [x, y] of [[0.125, 0.125], [0.875, 0.125], [0.125, 0.875], [0.875, 0.875]] as const) {
    c.fillStyle = '#7d4f12'; c.beginPath(); c.arc(x * s, y * s, s * 0.026, 0, 7); c.fill()
    c.strokeStyle = '#ffe7a4'; c.lineWidth = s * 0.008; c.beginPath(); c.moveTo((x - 0.014) * s, (y + 0.014) * s); c.lineTo((x + 0.014) * s, (y - 0.014) * s); c.stroke()
  }
  // Какой грань была: окошко между точками любой новой грани.
  const side = s * 0.235, x = s / 2 - side / 2, y = s * 0.052, dot = side * (was === 1 ? 0.16 : 0.115)
  c.fillStyle = '#4a2a08'; c.beginPath(); c.roundRect(x - s * 0.014, y - s * 0.014, side + s * 0.028, side + s * 0.028, side * 0.27); c.fill()
  c.fillStyle = look.base; c.beginPath(); c.roundRect(x, y, side, side, side * 0.22); c.fill()
  c.fillStyle = look.pip
  for (const [px, py] of DOTS[was]) { c.beginPath(); c.arc(x + px * side, y + py * side, dot, 0, 7); c.fill() }
}

function paintFace(c: CanvasRenderingContext2D, x: number, y: number, look: Look, face: Face, rnd: () => number, was: Pips | null = null) {
  const s = CELL
  c.save(); c.translate(x, y); c.beginPath(); c.rect(0, 0, s, s); c.clip()
  c.globalAlpha = look.alpha ?? 1; c.fillStyle = look.base; c.fillRect(0, 0, s, s); c.globalAlpha = 1
  look.grain?.(c, s, rnd)
  // Края чуть темнее: кубик читается объёмным и без сильного света.
  const edge = c.createRadialGradient(s / 2, s / 2, s * 0.42, s / 2, s / 2, s * 0.74)
  edge.addColorStop(0, '#0000'); edge.addColorStop(1, 'rgba(40,20,5,.30)')
  c.fillStyle = edge; c.fillRect(0, 0, s, s)
  if (was) { paintPlate(c, s, look, was); look = CARVED }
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
    const w = c.measureText(text).width + h * 0.5, cy = s * (was ? 0.868 : 0.9)
    c.fillStyle = '#3a2208'; c.beginPath(); c.roundRect(s / 2 - w / 2, cy - h * 0.58, w, h * 1.1, h * 0.4); c.fill()
    c.fillStyle = '#ffd76a'; c.fillText(text, s / 2, cy + h * 0.02)
  }
  c.restore()
}

/** Первые шесть клеток картинки это грани кубика, следующие шесть чистые 1–6 для граней, которые изменили дома. */
interface Sheet { key: string; users: number; map: THREE.CanvasTexture }
interface Skin { key: string; users: number; sheet: Sheet; materials: THREE.Material[] }
const skins = new Map<string, Skin>(), sheets = new Map<string, Sheet>()

/** Картинка граней общая у кубика и его копии: рисовать её долго, а отличаются они только материалом. */
function sheetOf(kind: DieKindId, faces: readonly Face[], born: DieKindId): Sheet {
  const old6 = faces.map((_, i) => wasPips({ kind, faces, born }, i)), key = `${kind}|${faces.map((f, i) => `${f.pips}+${f.engraved}${f.gold ? 'g' : ''}${old6[i] ? `<${old6[i]}` : ''}`).join()}`
  const old = sheets.get(key)
  if (old) { old.users++; return old }
  const look = LOOKS[kind] ?? LOOKS.bone!
  const canvas = Object.assign(document.createElement('canvas'), { width: CELL * COLS, height: CELL * ROWS })
  const c = canvas.getContext('2d')!
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  const all: Face[] = [...faces, ...([1, 2, 3, 4, 5, 6] as Pips[]).map((pips) => ({ pips, engraved: 0 }))]
  all.forEach((f, i) => paintFace(c, (i % COLS) * CELL, Math.floor(i / COLS) * CELL, look, f, rnd, old6[i] ?? null))
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  const sheet = { key, users: 1, map }
  sheets.set(key, sheet)
  return sheet
}

function skinOf(kind: DieKindId, faces: readonly Face[], twin: boolean, born: DieKindId): Skin {
  const sheet = sheetOf(kind, faces, born), key = `${twin}|${sheet.key}`, old = skins.get(key)
  if (old) { old.users++; sheet.users--; return old }
  const look = LOOKS[kind] ?? LOOKS.bone!, { map } = sheet
  const make = (side: THREE.Side) => {
    const m = new THREE.MeshStandardMaterial({
      map, roughness: twin ? 0.3 : look.rough, metalness: twin ? look.metal * 0.4 : look.metal, side,
      transparent: twin || look.alpha !== undefined, opacity: twin ? 0.68 : 1, depthWrite: true,
      emissive: twin ? '#3fa9e6' : look.glow ?? '#000000', emissiveIntensity: twin ? 0.34 : look.glow ? 0.35 : 0,
      envMapIntensity: look.alpha ? 1.8 : look.metal > 0.5 ? 1.5 : 1,
    })
    if (twin) rim(m, TWIN_RIM)
    else if (look.edge) rim(m, rimOf(look.edge, 1.7))
    return m
  }
  // Задние грани не рисуем: их точки просвечивали бы и мешали читать верхнюю.
  const materials = [make(THREE.FrontSide)]
  const skin = { key, users: 1, sheet, materials }
  skins.set(key, skin)
  return skin
}
/** Светлая кайма по силуэту: ею отмечены копия и крашеный кубик. */
interface Rim { color: { value: THREE.Color }; body: { value: THREE.Color }; power: { value: number } }
const rimOf = (color: string, power: number, body = '#ffffff'): Rim => ({ color: { value: new THREE.Color(color) }, body: { value: new THREE.Color(body) }, power: { value: power } })
/** Копия голубая и прозрачная, как на своём значке, и остаётся такой до самой казны. */
const TWIN_EDGE = '#a6e2ff', TWIN_BODY = '#8fd3f5', TWIN_RIM = rimOf(TWIN_EDGE, 2.4, TWIN_BODY)
function rim(m: THREE.Material, r: Rim) {
  m.onBeforeCompile = (s) => {
    s.uniforms.uRim = r.color; s.uniforms.uBody = r.body; s.uniforms.uRimPower = r.power
    s.fragmentShader = 'uniform vec3 uRim, uBody; uniform float uRimPower;\n' + s.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= uBody;')
      .replace('#include <opaque_fragment>', `
        float edge = pow(1. - clamp(dot(normalize(vViewPosition), normal), 0., 1.), 3.2);
        outgoingLight += uRim * edge * uRimPower; diffuseColor.a = min(1., diffuseColor.a + edge * .5);
        #include <opaque_fragment>`)
  }
  m.customProgramCacheKey = () => 'rim'
}
/** Краски второй волны: чем подкрашен кубик и какой у него светлый край. */
export const PAINTS: Record<Paint, string> = { red: '#e2483d', blue: '#3f7fe0', yellow: '#f2b81f' }

function drop(skin: Skin) {
  if (--skin.users > 0) return
  skins.delete(skin.key)
  for (const m of skin.materials) m.dispose()
  if (--skin.sheet.users > 0) return
  sheets.delete(skin.sheet.key)
  skin.sheet.map.dispose()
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

const shade = new THREE.Color()

export class DieView {
  /** Начало координат в центре кубика. */
  readonly object = new THREE.Group()
  private readonly skin: Skin
  private readonly geometry = new THREE.BufferGeometry()
  private readonly uv: THREE.BufferAttribute
  private readonly shape: THREE.BufferGeometry
  private readonly faces: readonly Face[]
  private readonly meshes: THREE.Mesh[] = []
  private readonly twin: boolean
  private readonly kind: DieKindId
  /** Свои материалы кубика: появляются, когда он горит, гаснет или покрашен. */
  private own: { list: THREE.MeshStandardMaterial[]; rim: Rim } | null = null

  /** Новая грань, которая проступает из-под резца: по полоске на каждую половинку кубика. */
  private strips: { mesh: THREE.Mesh; at: THREE.BufferAttribute; uv: THREE.BufferAttribute }[] = []

  /** `born`: вид, с которым кубик родился: по нему видно, какие грани переделаны. */
  constructor(die: { kind: DieKindId; faces: readonly Face[]; born?: DieKindId }, twin = false) {
    this.twin = twin
    this.kind = die.kind
    this.faces = die.faces
    this.skin = skinOf(die.kind, die.faces, twin, die.born ?? die.kind)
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
      this.meshes.push(mesh)
      this.object.add(mesh)
    }
  }

  /** Окрасить весь кубик: `body` умножает цвет, `edge` светится по краю, `heat` светит изнутри. */
  tint(body: string, edge = '#000000', power = 0, heat = 0, inner = edge) {
    const own = (this.own ??= this.personal())
    own.rim.body.value.set(body); own.rim.color.value.set(edge); own.rim.power.value = power
    // Огонь и краска ложатся поверх голубого: копию видно и крашеной.
    if (this.twin) own.rim.body.value.multiply(shade.set(TWIN_BODY))
    for (const m of own.list) if (heat > 0) { m.emissive.set(inner); m.emissiveIntensity = heat }
  }

  /** Краски на кубике: одна красит его целиком, две и три смешиваются, а край берёт последнюю. Пусто: свой цвет. */
  paint(paints: readonly Paint[]) {
    if (!paints.length) { const edge = LOOKS[this.kind]?.edge; if (this.own) this.tint('#ffffff', this.twin ? TWIN_EDGE : edge ?? '#000000', this.twin ? 2.4 : edge ? 1.7 : 0); return }
    const mix = new THREE.Color(0, 0, 0), one = new THREE.Color()
    for (const p of paints) mix.add(one.set(PAINTS[p]))
    mix.multiplyScalar(1 / paints.length).lerp(one.set('#ffffff'), 0.22)
    this.tint('#' + mix.getHexString(), this.twin ? TWIN_EDGE : PAINTS[paints.at(-1)!], 2.4)
  }

  private personal() {
    const edge = LOOKS[this.kind]?.edge, r = this.twin ? rimOf(TWIN_EDGE, 2.4, TWIN_BODY) : rimOf(edge ?? '#000000', edge ? 1.7 : 0), made = new Map<THREE.Material, THREE.MeshStandardMaterial>()
    for (const mesh of this.meshes) {
      const base = mesh.material as THREE.MeshStandardMaterial
      let m = made.get(base)
      if (!m) { m = base.clone(); rim(m, r); made.set(base, m) }
      mesh.material = m
    }
    return { list: [...made.values()], rim: r }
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
   * Показать на стороне `side` число точек `pips`. Если это грань `face` самого кубика, видна её прибавка «навсегда».
   * Так катится кубик: перед каждым переворотом следующая верхняя сторона получает нынешнюю грань.
   */
  show(side: number, pips: Pips, face?: number) {
    this.cell(side, face !== undefined && this.faces[face]!.pips === pips ? face : 5 + pips)
  }

  /**
   * Резец идёт по стороне `side` слева направо, и за ним проступает грань `face` самого кубика. `k` от нуля до единицы: докуда он дошёл.
   * У сросшегося кубика половинки две, и резец проходит их одну за другой. Единица: дело сделано, сторона целиком новая.
   */
  carve(side: number, face: number, k: number) {
    if (k >= 1) { this.smooth(); this.cell(side, face); return }
    const s = SIDES[side]!, n = this.meshes.length, v = new THREE.Vector3(), { from, to } = PLATE
    if (!this.strips.length) for (const of of this.meshes) {
      const g = new THREE.BufferGeometry(), at = new THREE.BufferAttribute(new Float32Array(12), 3), uv = new THREE.BufferAttribute(new Float32Array(8), 2), normal = new Float32Array(12)
      for (let i = 0; i < 4; i++) s.n.toArray(normal, i * 3)
      g.setAttribute('position', at); g.setAttribute('uv', uv); g.setAttribute('normal', new THREE.BufferAttribute(normal, 3)); g.setIndex([0, 1, 2, 0, 2, 3])
      const mesh = new THREE.Mesh(g, of.material)
      mesh.frustumCulled = false; mesh.receiveShadow = of.receiveShadow; mesh.renderOrder = of.renderOrder
      of.add(mesh)
      this.strips.push({ mesh, at, uv })
    }
    this.strips.forEach(({ at, uv, mesh }, i) => {
      const own = Math.min(1, Math.max(0, k * n - i)), right = from + (to - from) * own, x = face % COLS, y = Math.floor(face / COLS), fit = (a: number) => PAD + a * (1 - 2 * PAD)
      mesh.visible = own > 0
      for (const [j, [a, b]] of ([[from, from], [right, from], [right, to], [from, to]] as const).entries()) {
        v.copy(s.n).multiplyScalar(DIE / 2 + 0.0016).addScaledVector(s.r, (a - 0.5) * DIE).addScaledVector(s.t, (b - 0.5) * DIE)
        at.setXYZ(j, v.x, v.y, v.z); uv.setXY(j, (x + fit(a)) / COLS, 1 - (y + 1 - fit(b)) / ROWS)
      }
      at.needsUpdate = uv.needsUpdate = true
    })
  }
  private smooth() { for (const { mesh } of this.strips) { mesh.removeFromParent(); mesh.geometry.dispose() } this.strips = [] }

  /** Точка на стороне `side`, где сейчас стоит резец. `k`: докуда он дошёл, `v`: ближе к низу грани или к её верху. */
  edge(side: number, k: number, v: number, out: THREE.Vector3): THREE.Vector3 {
    const s = SIDES[side]!, n = this.meshes.length, i = Math.min(n - 1, Math.floor(k * n)), own = Math.min(1, k * n - i)
    out.copy(s.n).multiplyScalar(DIE / 2).addScaledVector(s.r, (PLATE.from + (PLATE.to - PLATE.from) * own - 0.5) * DIE).addScaledVector(s.t, (v - 0.5) * DIE)
    this.object.updateWorldMatrix(true, false)
    this.meshes[i]!.updateWorldMatrix(false, false)
    return this.meshes[i]!.localToWorld(out)
  }

  dispose() {
    this.smooth()
    // Точки и нормали общие у всех кубиков одной формы: Three.js стёр бы их вместе с этой геометрией.
    this.geometry.deleteAttribute('position')
    this.geometry.deleteAttribute('normal')
    this.geometry.dispose()
    for (const m of this.own?.list ?? []) m.dispose()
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
