import * as THREE from 'three'
import type { Cell, LandDef } from '../core/types.ts'
import { byCandles, Candle, CandlePools, Dust, waterPaint } from './ambient.ts'
import { Ground, STEP } from './path.ts'
import type { Halos } from './halo.ts'
import type { Models } from './models.ts'
import { propsOf, SHIFT } from './own.ts'
import { Soil, SUN } from './soil.ts'
import type { Stage } from './stage.ts'
import { Table } from './table.ts'

/** Полосы экрана, которые занимает интерфейс, в долях окна 1920×1080. Город помещается между ними. */
const FREE = { top: 116 / 1080, bottom: 284 / 1080, left: 188 / 1920, right: 84 / 1920 }
/** Высота чисел над кубиком в заднем ряду, в клетках от земли. */
const NUMBERS = 1.5
/** Камера смотрит с юга под углом 51° к столу. */
const VIEW = new THREE.Vector3(0, Math.sin(0.89), Math.cos(0.89))

const FLAME = new THREE.Color('#ff9a44')

/** Стол, земля, свет и камера. */
export class World {
  readonly stage: Stage
  readonly group = new THREE.Group()
  ground: Ground | null = null
  /** Камера не движется: спокойная картинка. */
  still = false
  private readonly models: Models
  private readonly halos: Halos
  private readonly desk: Table
  private readonly table: THREE.Mesh
  private readonly pools: CandlePools
  /** Земля темнее и холоднее построек: на ней видны кубики. */
  private readonly soil: Soil
  private readonly water: THREE.MeshStandardMaterial
  private readonly dust: Dust
  private readonly candles: { candle: Candle; x: number; y: number; scale: number }[] = []
  /** Земли в пути и на месте: одну и ту же не везём дважды. */
  private readonly coming = new Map<string, Promise<void>>()
  private readonly stands: { name: string; at: THREE.Vector3 }[] = []
  /** Предметы самой земли: карусель и малая казна. */
  readonly props = new Map<string, THREE.Object3D>()
  /** Как быстро крутится карусель сверх обычного: её подгоняет каждый кубик, который пошёл на новый круг. */
  private rush = 0
  whirl() { this.rush = Math.min(3.4, this.rush + 0.7) }

  // Камера: где стоит, куда клонится, как дрожит.
  private readonly home = { at: new THREE.Vector3(), look: new THREE.Vector3(), far: 14 }
  private readonly mouse = new THREE.Vector2()
  private readonly sway = new THREE.Vector2()
  private readonly leanAt = new THREE.Vector3()
  private lean = 0
  private leanTo = 0
  private trauma = 0
  private quake = 0
  private readonly eye = new THREE.Vector3()
  private readonly look = new THREE.Vector3()

  constructor(stage: Stage, models: Models, halos: Halos) {
    this.stage = stage
    this.models = models
    this.halos = halos
    this.desk = new Table(stage, wood())
    this.table = this.desk.mesh
    this.pools = new CandlePools()
    // Холодный отсвет окна справа сзади: он отделяет крыши от темноты.
    const fill = new THREE.DirectionalLight('#7f9ad0', 0.75)
    fill.position.set(9, 6, -7)
    this.soil = new Soil(stage, candleRoom(), fill)
    stage.scene.add(this.table, this.group, fill, this.pools.mesh)
    stage.scene.fog = new THREE.Fog('#1e1410', 17, 36)
    stage.onResize(() => this.frame())
    stage.beforeRender.add((dt) => this.camera(dt))
    this.water = waterPaint(stage)
    this.dust = new Dust(stage)
    stage.scene.add(this.dust.points)
    stage.breathe((dt) => { for (const c of this.candles) c.candle.flicker(dt); this.glow() })
    // Карусель вертится в ту же сторону, куда едут кубики. В покое еле-еле, вместе с дымом и водой.
    stage.breathe((dt) => { const top = this.props.get('ride_top'); if (!top) return; top.rotation.y -= (0.16 + this.rush) * dt; this.rush *= Math.exp(-dt * 0.9) })
  }

  /** Модели приехали: на стол встают свечи. */
  furnish() {
    // Свечи стоят там, где стол не закрыт интерфейсом: слева между монетами и ящиком, справа под запиской об испытании.
    for (const [x, y, scale, power, seed] of [[0.027, 0.632, 1.12, 9, 3], [0.977, 0.408, 1, 6, 11]] as const) {
      const candle = new Candle(this.models.make('candle'), power, seed)
      candle.group.scale.setScalar(scale)
      this.candles.push({ candle, x, y, scale })
      this.stage.scene.add(candle.group)
    }
    this.frame()
  }

  /** Свечи дрожат, и вместе с ними их свет на столе и на краю города. */
  private glow() { const [a, b] = this.candles; if (a && b) { this.desk.flicker(a.candle.glow, b.candle.glow); this.pools.flicker(a.candle.glow, b.candle.glow) } }

  /** Середина свободного стола: здесь ждут город. */
  get middle() { return this.home.look.clone().setY(this.table.position.y) }
  /** Эта земля уже на столе. */
  holds(land: LandDef) { return this.ground?.land.id === land.id && this.group.visible }

  /** Привезти землю. Две попытки не удались: город встанет на простую, а в следующий раз попробуем снова. */
  bring(land: LandDef): Promise<void> {
    const old = this.coming.get(land.id)
    if (old) return old
    const way = this.models.load([`./models/land_${land.id}.glb`], undefined, `${land.id}:`).then(() => {}, () => { this.coming.delete(land.id); console.warn(`Земля «${land.id}» не загрузилась, показана простая`) })
    this.coming.set(land.id, way)
    return way
  }

  async show(land: LandDef | null) {
    if (this.ground?.land.id === land?.id) return
    this.group.clear()
    this.stands.length = 0
    this.props.clear()
    this.ground = land && new Ground(land)
    if (!land) { this.stage.invalidate(); return }
    await this.bring(land)
    if (this.models.has(`${land.id}:land`)) {
      const base = this.models.make(`${land.id}:land`)
      // Земля после домов и мостовой: то, что они закрыли, видеокарта не красит дважды. Номер ставим сеткам: у группы он сдвинул бы её целиком за стол.
      base.traverse((o) => {
        if (!(o instanceof THREE.Mesh)) return
        const { name } = o.material as THREE.Material
        o.renderOrder = 2
        if (name === 'matte') o.material = this.soil.material
        // Медный бортик отражает свечи сам, поэтому их пятно ложится до него.
        else if (name === 'metal') { o.material = byCandles(o.material as THREE.MeshStandardMaterial); o.renderOrder = 3.5 }
      })
      this.group.add(base)
      if (this.models.has(`${land.id}:water`)) {
        const water = this.models.make(`${land.id}:water`)
        water.traverse((o) => { if (o instanceof THREE.Mesh) { o.renderOrder = 2; o.material = this.water; o.castShadow = false } })
        this.group.add(water)
      }
      this.table.position.y = new THREE.Box3().setFromObject(base).min.y
      this.stands.push({ name: `${land.id}:land`, at: new THREE.Vector3() })
    } else this.group.add(plain(this.ground!))
    for (const [name, cell] of propsOf(land)) if (this.models.has(`${land.id}:${name}`)) {
      const o = this.models.make(`${land.id}:${name}`)
      const [dx, dz] = SHIFT[name] ?? [0, 0]
      o.position.copy(this.ground!.at(cell)).add(new THREE.Vector3(dx, 0, dz))
      this.group.add(o)
      this.props.set(name, o)
      this.stands.push({ name: `${land.id}:${name}`, at: o.position })
    }
    for (const [x, y] of land.gates) this.stand('gate', [x - 1, y])
    for (const [x, y] of land.treasuries) this.stand('treasury', [x + 1, y])
    this.dust.spread(...land.size)
    this.frame()
  }

  private stand(name: string, cell: Cell) {
    const o = this.models.make(name)
    o.position.copy(this.ground!.at(cell))
    this.group.add(o)
    this.stands.push({ name, at: o.position })
  }

  /** Огни ворот, казны и домиков на окраине. */
  lamps() {
    for (const s of this.stands) {
      for (const l of this.models.lamps(s.name)) this.halos.add(s.at.x + l.at.x, s.at.y + l.at.y, s.at.z + l.at.z, l.size, l.color, s.name === 'gate' ? 1.25 : 0.8)
      if (s.name === 'gate') this.halos.pool(s.at.x + 0.75, s.at.y + 0.1, s.at.z, 2, FLAME, 0.5)
      if (s.name === 'treasury') this.halos.pool(s.at.x, s.at.y + 0.1, s.at.z + 0.55, 2.2, FLAME, 0.3)
    }
  }

  // ───────── Камера ─────────

  /** Мышь чуть поворачивает стол: от −1 до 1 по обеим сторонам. */
  glance(x: number, y: number) { this.mouse.set(x, y) }
  /** Наклониться к точке: казна считает. Ноль возвращает камеру на место. */
  leanIn(at: THREE.Vector3 | null, much = 1) { if (at) this.leanAt.copy(at); this.leanTo = at && !this.still ? much : 0; this.wake() }
  shake(power: number) { if (!this.still) { this.trauma = Math.min(1, this.trauma + power); this.wake() } }
  private awake = false
  /** Пока камера едет или дрожит, сцене нужны кадры. */
  private wake() {
    if (this.awake) return
    this.awake = true
    this.stage.animate(() => { if (this.trauma > 0 || Math.abs(this.lean - this.leanTo) > 0.002) return true; this.lean = this.leanTo; return (this.awake = false) })
  }

  /** Камера подбирает расстояние и сдвиг, чтобы поле целиком заняло свободную середину экрана. */
  frame() {
    const { camera } = this.stage, w = this.stage.canvas.clientWidth || innerWidth, h = this.stage.canvas.clientHeight || innerHeight
    const land = this.ground?.land, [cols, rows] = land?.size ?? [9, 6]
    this.home.look.set((cols - 1) / 2, 0, (rows - 1) / 2)
    // Что обязано попасть в кадр: крыши заднего ряда, передний край, ворота и казна. На Ярмарке кольцо поднимают к дальнему краю, и над кубиками три круга подряд
    // стоят числа: там над задним рядом нужно место и для них, иначе они прячутся за полосой пути.
    const points: THREE.Vector3[] = [], sky = land?.ring ? NUMBERS : 1
    for (let x = 0; x < cols; x++) { points.push(new THREE.Vector3(x, (this.ground?.level([x, 0]) ?? 0) * STEP + sky, -0.3), new THREE.Vector3(x, 0, rows - 0.45)) }
    for (const y of [0, rows - 1]) points.push(new THREE.Vector3(-0.5, 0, y), new THREE.Vector3(cols - 0.5, 0, y))
    for (const [x, y] of land?.gates ?? []) points.push(new THREE.Vector3(x - 1.55, 0.4, y), new THREE.Vector3(x - 1.3, 1.5, y))
    for (const [x, y] of land?.treasuries ?? []) points.push(new THREE.Vector3(x + 1.55, 0.3, y), new THREE.Vector3(x + 1.4, 1.5, y), new THREE.Vector3(x + 1.4, 0, y + 0.5))
    camera.clearViewOffset()
    const probe = new THREE.Vector3(), box = { l: 0, r: 0, t: 0, b: 0 }
    const measure = (d: number) => {
      camera.position.copy(this.home.look).addScaledVector(VIEW, d)
      camera.lookAt(this.home.look)
      camera.updateMatrixWorld()
      box.l = box.b = Infinity; box.r = box.t = -Infinity
      for (const p of points) { probe.copy(p).project(camera); box.l = Math.min(box.l, probe.x); box.r = Math.max(box.r, probe.x); box.b = Math.min(box.b, probe.y); box.t = Math.max(box.t, probe.y) }
      return (box.r - box.l) / 2 <= 1 - FREE.left - FREE.right && (box.t - box.b) / 2 <= 1 - FREE.top - FREE.bottom
    }
    let near = 4, far = 60
    for (let i = 0; i < 24; i++) { const d = (near + far) / 2; if (measure(d)) far = d; else near = d }
    measure(far)
    this.home.far = far
    this.home.at.copy(camera.position)
    const x = (box.l + box.r) / 2 - (FREE.left - FREE.right), y = (box.t + box.b) / 2 - (FREE.bottom - FREE.top)
    camera.setViewOffset(w, h, (x * w) / 2, (-y * h) / 2, w, h)
    const c = this.home.look
    this.stage.sun.target.position.copy(c)
    this.stage.sun.position.copy(c).addScaledVector(SUN, 13.3)
    this.camera(0)
    // Свечи привязаны к местам экрана, а стоят по-настоящему на столе.
    const ray = new THREE.Raycaster(), floor = new THREE.Plane(new THREE.Vector3(0, 1, 0), -this.table.position.y)
    for (const { candle, x: sx, y: sy } of this.candles) {
      ray.setFromCamera(new THREE.Vector2(sx * 2 - 1, 1 - sy * 2), camera)
      if (!ray.ray.intersectPlane(floor, probe)) continue
      const g = candle.group
      g.position.copy(probe)
      // У края экрана перспектива валит предметы наружу. Чуть наклоняем свечу обратно: на картинке она стоит прямо.
      const top = (lean: number) => probe.set(lean, 1, 0).add(g.position).project(camera).x, straight = probe.copy(g.position).project(camera).x, a = top(0), b = top(0.2)
      g.rotation.z = -Math.atan((0.2 * (straight - a)) / (b - a))
      candle.settle()
    }
    this.pools.stand(this.candles.map((c) => c.candle))
    this.glow()
    this.stale = true
    this.stage.invalidate()
  }

  /** Свет стола пора запечь заново: сменилась земля, окно или место свечей. */
  private stale = false
  private bake() {
    const { camera } = this.stage
    if (!this.group.visible) { this.desk.raise(); this.stale = true; return }
    if (!this.stale || !this.stands.length || this.candles.length < 2) return
    this.stale = false
    camera.position.copy(this.home.at)
    camera.lookAt(this.home.look)
    camera.updateMatrixWorld()
    this.desk.bake(this.candles.map((c) => c.candle))
  }

  /** Посчитать так, будто камера стоит на месте: не клонится к казне, не дрожит и не ходит за мышью. */
  posed<T>(count: () => T): T {
    const { camera } = this.stage, at = camera.position.clone(), turn = camera.quaternion.clone()
    camera.position.copy(this.home.at); camera.lookAt(this.home.look); camera.updateMatrixWorld()
    try { return count() } finally { camera.position.copy(at); camera.quaternion.copy(turn); camera.updateMatrixWorld() }
  }

  private camera(dt: number) {
    this.bake()
    const { camera } = this.stage, k = 1 - Math.exp(-dt * 3.4)
    if (this.still) this.sway.set(0, 0)
    else this.sway.lerp(this.mouse, k)
    this.lean += (this.leanTo - this.lean) * (1 - Math.exp(-dt * 4.2))
    this.trauma = Math.max(0, this.trauma - dt * 1.9)
    this.quake += dt * 34
    const shock = this.trauma * this.trauma, bend = this.lean * 0.12
    this.look.copy(this.home.look).lerp(this.leanAt, bend * 1.5)
    this.eye.copy(this.home.at).addScaledVector(this.look, 1).sub(this.home.look)
    this.eye.lerp(this.look, bend)
    this.eye.x += this.sway.x * 0.34; this.eye.y -= this.sway.y * 0.16
    this.eye.x += Math.sin(this.quake * 1.7) * shock * 0.1; this.eye.y += Math.sin(this.quake * 2.3) * shock * 0.1
    camera.position.copy(this.eye)
    camera.lookAt(this.look)
    if (shock > 0) camera.rotateZ(Math.sin(this.quake * 1.1) * shock * 0.007)
    camera.updateMatrixWorld()
  }
}

/** Комната при свечах: её отражают латунь, стекло и кость. Тёплый свет слева сверху, холодный край справа. */
export function candleRoom(): THREE.Scene {
  const room = new THREE.Scene()
  const glow = (color: string, power: number, w: number, h: number, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }))
    m.position.set(x, y, z); m.lookAt(0, 0, 0)
    room.add(m)
  }
  room.add(new THREE.Mesh(new THREE.SphereGeometry(12, 24, 16), new THREE.MeshBasicMaterial({ color: '#4a3628', side: THREE.BackSide })))
  glow('#ffcf8f', 9, 5.5, 3.4, -7, 5.5, 1.5)
  glow('#ffb060', 26, 0.7, 1.1, -5.4, 1.4, 5.6)
  glow('#ffb060', 20, 0.6, 1, 6, 1.2, 4.6)
  glow('#7f9bd0', 3.2, 5, 2.4, 7, 4, -6)
  glow('#ffe2bc', 2.4, 8, 6, 0, 10, 0)
  glow('#3a2416', 1, 24, 24, 0, -6, 0)
  return room
}

/** Доски стола с тёмными краями: рисуем сами, чтобы не везти картинку. */
function wood(): THREE.Texture {
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }), g = c.getContext('2d')!
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 8; i++) {
    const y = i * 128
    g.fillStyle = `hsl(${20 + rnd() * 6} ${42 + rnd() * 10}% ${13 + rnd() * 4}%)`
    g.fillRect(0, y, 1024, 128)
    for (let k = 0; k < 26; k++) {
      g.strokeStyle = `rgba(${rnd() > 0.5 ? '0,0,0' : '190,120,70'},${0.05 + rnd() * 0.1})`
      g.lineWidth = 0.6 + rnd() * 2.2
      const a = y + rnd() * 128
      g.beginPath(); g.moveTo(0, a); g.bezierCurveTo(340, a + (rnd() - 0.5) * 26, 680, a + (rnd() - 0.5) * 26, 1024, a); g.stroke()
    }
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, y, 1024, 3)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(5, 3.4)
  t.anisotropy = 8
  return t
}

/** Простая земля на время, пока модели нет. */
function plain(ground: Ground): THREE.Object3D {
  const group = new THREE.Group(), [w, h] = ground.land.size
  const colors: Record<string, string> = { '.': '#7b9a4a', '~': '#4e8fa8', t: '#3f6b3a', '^': '#8a8378', o: '#8a8378', s: '#8a8378' }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const kind = ground.land.map[y]![x]!, top = ground.level([x, y]) * STEP - (kind === '~' ? 0.06 : 0)
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.98, top + 0.4, 0.98), new THREE.MeshStandardMaterial({ color: colors[kind], roughness: 0.95 }))
    box.position.set(x, (top - 0.4) / 2, y)
    box.receiveShadow = box.castShadow = true
    group.add(box)
    if (kind === 't' || kind === '^') {
      const bush = new THREE.Mesh(kind === 't' ? new THREE.ConeGeometry(0.34, 0.8, 7) : new THREE.IcosahedronGeometry(0.34, 0), new THREE.MeshStandardMaterial({ color: colors[kind], flatShading: true }))
      bush.position.set(x, top + (kind === 't' ? 0.4 : 0.2), y)
      bush.castShadow = true
      group.add(bush)
    }
  }
  return group
}
