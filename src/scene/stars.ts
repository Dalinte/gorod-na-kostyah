import * as THREE from 'three'
import { isStar } from '../core/stars.ts'
import type { Board, Cell, RunState } from '../core/types.ts'
import { glyphSvg } from '../ui/glyphart.ts'
import { DUST, FLASH, GLINT, MOTES, PEBBLES, WAVE } from './faces.ts'
import { rnd, type Fx } from './fx.ts'
import { ease } from './motion.ts'
import { flip, higher, key, same, STEP, tilesOf, type Dir, type Ground } from './path.ts'
import type { Stage } from './stage.ts'

type Point = readonly [x: number, z: number]
/** Верх плиты в траве и радиус её кольца в долях клетки. */
const TOP = 0.052, RING = 0.42
/** Насколько плита поднимается, когда встаёт в мостовую: бортики дороги выше её камней, и плита ложится поверх них. */
const LAID = 0.06
/** На столько кубик выше на плите, которая лежит в дороге. */
export const PLATE = 0.05
/** Падение: сколько летит, с какой высоты и через сколько секунд после первой падает вторая. */
const FALL = 0.36, HIGH = 2.4, NEXT = 0.3
/** Больше звёзд разом не бывает: две лежат, две прежние догорают. */
const ROOM = 8

/** Контур звезды тот же, что у значка очков: на табличке и на поле одна и та же вещь. */
const STAR: readonly Point[] = (() => {
  const numbers = [...glyphSvg('points').match(/d="M([^"z]+)z/)![1]!.matchAll(/-?(?:\d*\.\d+|\d+)/g)].map((m) => Number(m[0])), at: [number, number][] = []
  for (let i = 0, x = 0, y = 0; i < numbers.length; i += 2) { x += numbers[i]!; y += numbers[i + 1]!; at.push([x, y]) }
  const mid = [0, 1].map((k) => at.reduce((n, p) => n + p[k]!, 0) / at.length), far = Math.max(...at.map((p) => Math.hypot(p[0] - mid[0]!, p[1] - mid[1]!)))
  return at.map(([x, y]): Point => [(x - mid[0]!) / far, (y - mid[1]!) / far])
})()

/** Плита одной сеткой: кольцо из камней, тёмный круг и гранёная звезда. `gold` отделяет золото от камня. */
function plate(): THREE.BufferGeometry {
  const at: number[] = [], ink: number[] = [], gold: number[] = [], color = new THREE.Color()
  const tri = (css: THREE.Color, metal: number, ...points: readonly (readonly [number, number, number])[]) => { for (const p of points) { at.push(...p); ink.push(css.r, css.g, css.b); gold.push(metal) } }
  /** Плоский камень с фаской по этому контуру. `peak` поднимает его середину: так огранена звезда. */
  const block = (ring: readonly Point[], foot: number, top: number, css: string, metal = 0, bevel = 0.012, peak = 0) => {
    const area = ring.reduce((n, p, i) => { const q = ring[(i + 1) % ring.length]!; return n + p[0] * q[1] - q[0] * p[1] }, 0), way = area > 0 ? [...ring].reverse() : ring, c = color.set(css)
    const mid: Point = [way.reduce((n, p) => n + p[0], 0) / way.length, way.reduce((n, p) => n + p[1], 0) / way.length]
    const inner = way.map((p): Point => { const far = Math.hypot(p[0] - mid[0], p[1] - mid[1]) || 1, k = 1 - bevel / far; return [mid[0] + (p[0] - mid[0]) * k, mid[1] + (p[1] - mid[1]) * k] })
    way.forEach((p, i) => {
      const j = (i + 1) % way.length, q = way[j]!, a = inner[i]!, b = inner[j]!
      tri(c, metal, [mid[0], top + peak, mid[1]], [a[0], top, a[1]], [b[0], top, b[1]])
      if (bevel) tri(c, metal, [a[0], top, a[1]], [p[0], top - bevel, p[1]], [q[0], top - bevel, q[1]], [a[0], top, a[1]], [q[0], top - bevel, q[1]], [b[0], top, b[1]])
      tri(c, metal, [p[0], top - bevel, p[1]], [p[0], foot, p[1]], [q[0], foot, q[1]], [p[0], top - bevel, p[1]], [q[0], foot, q[1]], [q[0], top - bevel, q[1]])
    })
  }
  const circle = (r: number, n: number): Point[] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * Math.PI * 2) * r, Math.sin((i / n) * Math.PI * 2) * r])
  // Земля под плитой темнее травы: швы между камнями видны и сверху.
  block(circle(RING + 0.025, 22), -0.02, 0.016, '#2b2118', 0, 0)
  const STONES = 11, IN = 0.295, tones = ['#a79884', '#93856f', '#b3a48e', '#9d8f7b', '#887b68']
  for (let i = 0; i < STONES; i++) {
    const from = (i / STONES) * Math.PI * 2 + 0.045, to = ((i + 1) / STONES) * Math.PI * 2 - 0.045, arc = (r: number, back = false) => [0, 1, 2, 3].map((k): Point => { const a = from + ((back ? 3 - k : k) / 3) * (to - from); return [Math.cos(a) * r, Math.sin(a) * r] })
    // Камни уложены руками: каждый чуть выше или ниже соседа.
    block([...arc(RING), ...arc(IN, true)], 0, TOP + ((i * 0.618) % 1) * 0.012 - 0.006, tones[(i * 3) % tones.length]!)
  }
  block(circle(IN - 0.012, 20), 0, 0.036, '#4b4038', 0, 0.01)
  // Тёмный кант звезды это контур значка.
  block(STAR.map(([x, z]): Point => [x * 0.365, z * 0.365]), 0.03, 0.06, '#5d3710', 0.35, 0.008)
  block(STAR.map(([x, z]): Point => [x * 0.318, z * 0.318]), 0.05, 0.072, '#e0a22c', 1, 0.004, 0.06)
  const g = new THREE.BufferGeometry()
  g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3))
  g.setAttribute('color', new THREE.Float32BufferAttribute(ink, 3))
  g.setAttribute('gold', new THREE.Float32BufferAttribute(gold, 1))
  g.computeVertexNormals()
  return g
}

/** Камень и золото одной краской. `mood`: накал звезды в дороге, вспышка под кубиком, темнота, когда звезда гаснет. */
function paint(): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.84, metalness: 0 })
  m.onBeforeCompile = (s) => {
    s.vertexShader = 'attribute float gold; attribute vec3 mood; varying float vGold; varying vec3 vMood;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vGold = gold; vMood = mood;')
    s.fragmentShader = 'varying float vGold; varying vec3 vMood;\n' + s.fragmentShader
      .replace('#include <color_fragment>', `#include <color_fragment>
        // В дороге камни плиты золотятся, а в траве звезда спокойная: светится не она, а клетки, куда зовут карта и рука.
        diffuseColor.rgb *= mix(mix(vec3(1.), vec3(1.55, 1.12, .5), vMood.x), vec3(.86 + .3 * vMood.x), vGold) * (1. - .72 * vMood.z);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, .42, vGold);')
      .replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\n metalnessFactor = mix(metalnessFactor, .72, vGold);')
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        totalEmissiveRadiance += vec3(1., .6, .14) * (vGold * (.34 * vMood.x + 1.5 * vMood.y) + (1. - vGold) * .3 * vMood.y) * (1. - vMood.z);`)
  }
  m.customProgramCacheKey = () => 'star'
  return m
}

interface Star {
  id: string
  cell: Cell
  worth: number
  /** Где плита лежит в траве и где в дороге: на склоне она поднимается вместе с ним. */
  grass: THREE.Vector3
  road: THREE.Vector3
  slope: THREE.Quaternion
  /** Дорога идёт через неё, в городе или в примерке. */
  laid: boolean
  /** Здание из руки встанет сюда: звезда темнеет ещё до того, как её накроют. */
  covered: boolean
  glow: number
  flash: number
  dark: number
  /** Секунды падения: меньше нуля ждёт очереди, FALL и больше лежит. */
  age: number
  /** Звезда догорает и уходит в землю: от 0 до 1. */
  leaving: number
}

const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), place = new THREE.Vector3(), size = new THREE.Vector3(), spot = new THREE.Vector3(), FLAT = new THREE.Quaternion()

/** Звёзды на поле: каменные плиты с золотой звездой. В траве лежат спокойно, в дороге разгораются. Все одним вызовом отрисовки. */
export class Stars {
  readonly mesh: THREE.InstancedMesh
  /** Звезда упала на поле: сцена чуть вздрагивает. */
  onThud: ((power: number) => void) | null = null
  /** Звезда легла в дорогу, ушла из неё, упала или погасла: табличкам и огням пора это узнать. */
  onChange: (() => void) | null = null
  /** Стол закрыт экраном: падать ещё рано, никто не увидит. */
  hidden: () => boolean = () => false
  private readonly stage: Stage
  private readonly fx: Fx
  private readonly mood = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 3), 3)
  private readonly list: Star[] = []
  private board: Board | null = null
  private ground: Ground | null = null
  private running = false
  private twinkle = 0

  constructor(stage: Stage, fx: Fx) {
    this.stage = stage
    this.fx = fx
    const g = plate()
    this.mood.setUsage(THREE.DynamicDrawUsage)
    g.setAttribute('mood', this.mood)
    this.mesh = new THREE.InstancedMesh(g, paint(), ROOM)
    this.mesh.frustumCulled = false
    this.mesh.receiveShadow = true
    this.mesh.renderOrder = 1
    this.mesh.count = 0
    stage.breathe((dt) => this.breathe(dt))
  }

  clear() { this.list.length = 0; this.draw() }

  /** Звёзды города: `lit` в дороге, `seen` уже лежит на земле, и зданием её не накрывают. */
  get all(): readonly { cell: Cell; worth: number; lit: boolean; seen: boolean }[] { return this.list.filter((s) => !s.leaving).map((s) => ({ cell: s.cell, worth: s.worth, lit: s.laid, seen: s.age >= FALL && !s.covered })) }
  has(cell: Cell) { return this.list.some((s) => !s.leaving && same(s.cell, cell)) }

  /** `animate`: прежние звёзды гаснут на глазах. `fall`: новые падают по одной, иначе просто лежат. */
  sync(run: Pick<RunState, 'board'>, ground: Ground, animate: boolean, fall: boolean) {
    this.ground = ground; this.board = run.board
    const now = run.board.pieces.filter(isStar), ids = new Set(now.map((p) => key(p.cell)))
    for (const s of this.list) if (!s.leaving && !ids.has(s.id)) { s.leaving = 0.001; s.laid = false }
    if (!animate) for (let i = this.list.length - 1; i >= 0; i--) if (this.list[i]!.leaving) this.list.splice(i, 1)
    let line = 0
    for (const p of now) {
      const old = this.list.find((s) => s.id === key(p.cell) && !s.leaving)
      if (old) { old.worth = p.worth ?? 0; continue }
      const at = ground.at(p.cell, -0.012)
      this.list.push({ id: key(p.cell), cell: p.cell, worth: p.worth ?? 0, grass: at, road: at.clone(), slope: new THREE.Quaternion(), laid: false, covered: false, glow: 0, flash: 0, dark: 0, age: fall ? -0.24 - NEXT * line++ : FALL, leaving: 0 })
    }
    this.fit(run.board, !animate)
  }

  /** Примерка: дорога из руки прошла через звезду, и та разгорается раньше, чем её отпустили. null: город как есть. */
  trial(board: Board | null) { if (this.board) this.fit(board ?? this.board, false) }

  /** Кто лежит в дороге этого города. `now`: без перехода. */
  private fit(board: Board, now: boolean) {
    const g = this.ground!, { tiles } = tilesOf(board)
    let changed = now
    for (const s of this.list) {
      if (s.leaving) continue
      const tile = tiles.get(s.id), laid = !!tile, covered = !laid && board.buildings.some((b) => same(b.cell, s.cell))
      if (laid !== s.laid || covered !== s.covered) changed = true
      s.laid = laid; s.covered = covered
      if (tile) {
        // На склоне плита лежит вместе с камнями: середина клетки на половине высоты, а сама она наклонена по ходу дороги.
        const up = tile.arms.filter((d) => higher(g, s.cell, d)), rise = up.length === 1 && tile.arms.length === 2 ? up[0]! : null
        s.road.copy(s.grass).setY(s.grass.y + LAID + (rise ? STEP / 2 : 0))
        s.slope.identity()
        if (rise) { const low = tile.arms.find((d) => !same(d, rise)) ?? flip(rise); lean(s.slope, [rise[0] - low[0], rise[1] - low[1]]) }
      }
      if (now) { s.glow = laid ? 1 : 0; s.dark = covered ? 1 : 0; s.flash = 0 }
    }
    if (changed) this.onChange?.()
    this.wake()
  }

  /** Кубик проехал: звезда вспыхивает и подскакивает. `crowd` от 0 до 1: сколько всего творится вокруг. */
  strike(cell: Cell, crowd: number) {
    const s = this.list.find((x) => !x.leaving && same(x.cell, cell))
    if (!s) return
    const keep = (1 - crowd * 0.6) / (1 + s.flash * 1.6)
    s.flash = Math.min(1.2, s.flash * 0.5 + 1)
    spot.copy(s.road).setY(s.road.y + 0.12)
    this.fx.burst(SPARKLE, 9 * keep, spot, undefined, s.road.y + 0.06)
    this.fx.burst(GLINT_GOLD, 2 * keep, spot)
    this.fx.burst({ ...WAVE, colors: ['#ffd24a'], size: 0.8, grow: 1.7, life: 0.36, alpha: 0.85 }, 1, spot)
    this.wake()
  }

  private wake() {
    this.stage.invalidate()
    if (this.running) return
    this.running = true
    this.stage.animate((dt) => { const busy = this.move(dt); if (!busy) this.running = false; return busy })
  }

  private move(dt: number): boolean {
    let busy = false, told = false
    const waits = this.hidden()
    for (let i = this.list.length - 1; i >= 0; i--) {
      const s = this.list[i]!
      if (s.leaving) {
        if (s.leaving < 0.02) { spot.copy(s.grass).setY(s.grass.y + 0.08); this.fx.burst(ASH, 5, spot); told = true }
        s.leaving += dt / 0.34
        if (s.leaving >= 1) { this.list.splice(i, 1); continue }
        busy = true
      } else if (s.age < FALL) {
        // Экран над столом ещё не ушёл: звезда ждёт, иначе она упала бы никем не замеченной.
        if (!(waits && s.age < 0)) s.age += dt
        if (s.age >= FALL) { this.land(s); told = true }
        busy = true
      }
      const to = s.laid ? 1 : 0, dark = s.covered || s.leaving ? 1 : 0
      s.glow = nudge(s.glow, to, dt * 9); s.dark = nudge(s.dark, dark, dt * 11)
      s.flash = s.flash < 0.01 ? 0 : s.flash * Math.exp(-dt * 6.5)
      if (s.glow !== to || s.dark !== dark || s.flash > 0) busy = true
    }
    if (told) this.onChange?.()
    this.draw()
    return busy
  }

  /** Плита упала в траву: пыль, комья земли и короткий блеск. */
  private land(s: Star) {
    spot.copy(s.grass).setY(s.grass.y + 0.06)
    for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; this.fx.burst(PUFF, 1, place.set(spot.x + Math.cos(a) * 0.36, spot.y, spot.z + Math.sin(a) * 0.36), new THREE.Vector3(Math.cos(a), 0.2, Math.sin(a))) }
    this.fx.burst(PEBBLES, 5, spot, undefined, spot.y - 0.05, 0.8)
    spot.y += 0.1
    this.fx.burst({ ...FLASH, colors: ['#ffd76a'], size: 0.95, life: 0.3 }, 1, spot)
    this.fx.burst(GLINT_GOLD, 3, spot); this.fx.burst(MOTES, 7, spot)
    this.fx.burst({ ...WAVE, colors: ['#ffd24a'], size: 0.8, grow: 2, life: 0.42, alpha: 0.8 }, 1, spot)
    s.flash = 0.8
    this.onThud?.(0.16)
  }

  private draw() {
    const m = this.mesh, d = this.mood.array as Float32Array
    m.count = Math.min(ROOM, this.list.length)
    this.list.forEach((s, i) => {
      if (i >= ROOM) return
      const k = Math.max(0, Math.min(1, s.age / FALL)), away = ease.in(s.leaving), up = ease.inOut(s.glow)
      place.lerpVectors(s.grass, s.road, up)
      place.y += (1 - k * k) * HIGH + Math.sin(Math.min(1, s.flash) * Math.PI) * 0.035 - away * 0.07
      turn.slerpQuaternions(FLAT, s.slope, up)
      const grow = s.age <= 0 ? 0 : 0.8 + 0.2 * k
      m.setMatrixAt(i, matrix.compose(place, turn, size.set(grow, Math.max(0.05, grow * (1 + s.flash * 0.35) * (1 - away)), grow)))
      d[i * 3] = s.glow; d[i * 3 + 1] = s.flash; d[i * 3 + 2] = Math.max(s.dark, s.leaving ? 0.6 : 0)
    })
    m.visible = m.count > 0
    m.instanceMatrix.needsUpdate = true
    this.mood.needsUpdate = true
  }

  /** Изредка по золоту пробегает блик: звезду видно и в траве. Это фон, сцену он не будит. */
  private breathe(dt: number) {
    if (!this.list.length || (this.twinkle -= dt) > 0) return
    const s = this.list[Math.floor(rnd() * this.list.length)]!
    this.twinkle = (s.laid ? 1.1 : 2.6) / this.list.length + rnd()
    if (s.leaving || s.age < FALL || s.covered) return
    const [x, z] = STAR[Math.floor(rnd() * STAR.length)]!
    spot.copy(s.laid ? s.road : s.grass)
    this.fx.whiff(TWINKLE, place.set(spot.x + x * 0.24, spot.y + 0.12, spot.z + z * 0.24), UP)
  }
}

/** Наклон плиты вдоль дороги, которая поднимается в сторону `way`: прямая набирает высоту за клетку, поворот быстрее. */
function lean(out: THREE.Quaternion, way: Dir) {
  const far = Math.hypot(way[0], way[1]) || 1, x = way[0] / far, z = way[1] / far, long = far < 1.9 ? 0.78 : 1
  return out.setFromAxisAngle(spot.set(-z, 0, x), Math.atan(STEP / long))
}
const nudge = (from: number, to: number, step: number) => (Math.abs(to - from) < 0.012 ? to : from + (to - from) * Math.min(1, step))

const UP = new THREE.Vector3(0, 1, 0)
const SPARKLE = { ...GLINT, shape: 'star', colors: ['#ffd84a', '#fff0b0', '#ffb93a'], light: 0.8, size: 0.15, grow: 0.5, life: 0.6, speed: 1.7, spread: 0.75, gravity: 3.4, drag: 1.2, spin: 5, around: 0.12 } as const
const GLINT_GOLD = { ...GLINT, colors: ['#fff4cf', '#ffe08a'], size: 0.4, around: 0.16 } as const
const TWINKLE = { ...GLINT, colors: ['#fff6da', '#ffe59a'], size: 0.24, grow: 0.7, life: 0.7, speed: 0, around: 0, rise: 0.35, spin: 0.9 } as const
const PUFF = { ...DUST, size: 0.2, grow: 2.1, life: 0.6, speed: 1.3, spread: 0.15, drag: 4, around: 0.02 } as const
const ASH = { ...DUST, colors: ['#5e564c', '#7a6f60'], alpha: 0.45, size: 0.17, life: 0.55 } as const
