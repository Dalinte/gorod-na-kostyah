import * as THREE from 'three'
import type { Cell } from '../core/types.ts'
import type { Stage } from './stage.ts'

/**
 * Тепло мест: при взятой карте клетки светятся по силе места, на лучших стоит прибавка.
 * Примерки считаются порциями по кадрам, рука от них не дёргается. Пока счёт идёт, клетки светятся ровно,
 * потом яркость плавно расходится: сильные места разгораются, занятые гаснут, остальные остаются спокойными.
 */
export interface Spot {
  cell: Cell
  /** Где лежит свет: над травой или над камнями. */
  at: THREE.Vector3
  /** Сторона, в которую клетка поднимается: свет ложится по склону. */
  rise?: readonly [number, number]
  /** Здесь стоит дом, который можно надстроить: свет ложится кольцом вокруг него и горит сразу, без примерки. */
  house?: boolean
  /** Место точно свободно, его можно показать сразу. Остальные проявятся после примерки. */
  sure: boolean
  /** Все способы занять это место. Каждый отвечает прибавкой к итогу или null, если так нельзя. */
  tries: readonly (() => number | null)[]
}

/** Сколько миллисекунд кадра можно отдать примеркам. */
const SLICE = 4
const ROOM = 64, STRIDE = 8, SPREAD = 0.55
/** Насколько тише светят клетки, когда рядом зовёт дом. */
const HUSH = 0.6

/** Сколько мест горит ярче всех. Ничью за третье место берём, пока лучших немного, а слабую прибавку в лучшие не пускаем. */
const BEST = 3, CROWDED = 5, WORTHY = 0.25

/** Прибавки в тепло от 0 до 1. Прибавка, одинаковая везде, о месте ничего не говорит, поэтому она не греет. */
export function warmth(gains: readonly (number | null)[]): number[] {
  const open = gains.filter((g): g is number => g !== null), top = Math.max(0, ...open), base = Math.max(0, Math.min(...open)), span = top - base
  if (!open.length || span <= Math.max(0.5, top * 0.03)) return gains.map(() => 0)
  // Идём от сильных мест к слабым, равные берём вместе. Первая ступень горит всегда, даже если таких мест много.
  const line = open.filter((g) => g > base).sort((a, b) => b - a)
  let bar = Infinity
  for (let i = 0; i < line.length && i < BEST;) {
    let end = i
    while (end < line.length && line[end]! >= line[i]! * 0.97) end++
    if (i > 0 && (end > CROWDED || line[i]! - base < span * WORTHY)) break
    bar = line[end - 1]!
    i = end
  }
  return gains.map((g) => (g === null || g <= base ? 0 : g >= bar ? 0.7 + 0.3 * ((g - base) / span) : 0.1 + 0.4 * ((g - base) / span)))
}

/** Больше чисел на поле глаз разом не берёт. */
const NUMBERS = 6, FEW = 3

/**
 * На каких клетках написать прибавку. Только лучшие места, не больше шести чисел: остальное говорит цвет.
 * Равные места подписаны все. Их слишком много: подписаны несколько самых далёких друг от друга, цвет у остальных тот же.
 * `all`: в уроке число стоит на каждой клетке, где есть прибавка.
 */
export function numbered(cells: readonly Cell[], gains: readonly (number | null)[], all = false): number[] {
  const heat = warmth(gains), value = (i: number) => Math.round(gains[i] ?? 0), good = cells.map((_, i) => i).filter((i) => value(i) > 0)
  if (all) return good
  // Прибавка одинакова везде: цвет о ней молчит, поэтому число всё равно нужно.
  const flat = heat.every((h) => h === 0), list = good.filter((i) => flat || heat[i]! >= 0.7).sort((a, b) => value(b) - value(a)), out: number[] = []
  while (list.length) {
    const same = list.filter((i) => value(i) === value(list[0]!))
    list.splice(0, same.length)
    if (out.length + same.length <= NUMBERS) { out.push(...same); continue }
    if (out.length) break
    const far = (i: number) => Math.min(...out.map((k) => Math.abs(cells[i]![0] - cells[k]![0]) + Math.abs(cells[i]![1] - cells[k]![1])))
    out.push(same[0]!)
    while (out.length < FEW) out.push(same.filter((i) => !out.includes(i)).reduce((a, b) => (far(b) > far(a) ? b : a)))
    break
  }
  return out
}

/** Счёт по одному предмету: какие места уже примерены и на чём остановились. */
interface Count { key: string; city: object; weigh: boolean; spots: readonly Spot[]; gains: (number | null)[]; next: number; best: number | null }

export class Heat {
  readonly mesh: THREE.Mesh
  private readonly stage: Stage
  private readonly data = new Float32Array(ROOM * STRIDE)
  private readonly buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE)
  private readonly geometry = new THREE.InstancedBufferGeometry()
  private readonly mix = { value: 0 }
  private readonly quiet = { value: 1 }
  private readonly skip = { value: new THREE.Vector2(-99, -99) }
  /** Что посчитано для этого города: вернулся к той же карте, считать заново не надо. */
  private known = new WeakMap<object, Map<string, (number | null)[]>>()
  private now: Count | null = null
  private quietTo = 1
  private running = false
  /** Все места примерены. */
  onReady: (() => void) | null = null

  constructor(stage: Stage) {
    this.stage = stage
    this.buffer.setUsage(THREE.DynamicDrawUsage)
    const g = this.geometry
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, -0.5, -0.5, 0, 0.5, 0.5, 0, 0.5, 0.5, 0, -0.5]), 3))
    g.setIndex([0, 1, 2, 0, 2, 3])
    g.setAttribute('spot', new THREE.InterleavedBufferAttribute(this.buffer, 4, 0))
    g.setAttribute('mood', new THREE.InterleavedBufferAttribute(this.buffer, 4, 4))
    g.instanceCount = 0
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uMix: this.mix, uQuiet: this.quiet, uSkip: this.skip, uTime: stage.breath },
      transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, vertexShader: VERTEX, fragmentShader: FRAGMENT,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 9
    this.mesh.visible = false
  }

  /**
   * Осветить места. `city` это состояние забега: новый город, новый счёт. `key` называет то, что в руке.
   * `weigh` ложь: прогноз скрыт, тогда все доступные клетки светятся одинаково.
   */
  show(city: object, key: string, weigh: boolean, spots: () => readonly Spot[]) {
    if (this.now && this.now.city === city && this.now.key === key && this.now.weigh === weigh) return
    const list = spots().slice(0, ROOM), memo = this.known.get(city)?.get(key)
    this.now = { key, city, weigh, spots: list, gains: memo ?? [], next: 0, best: null }
    this.mix.value = 0
    if (memo) this.settle(this.now)
    else this.write(list.map((s) => (s.house ? 1 : 0)), this.first(list))
    this.mesh.visible = list.length > 0
    this.wake()
  }

  /** Что посчитано. null: ещё считаем или показывать нечего. */
  get ready(): { spots: readonly Spot[]; gains: readonly (number | null)[] } | null { const n = this.now; return n && n.gains.length === n.spots.length ? n : null }

  hide() { if (!this.now) return; this.now = null; this.mesh.visible = false; this.stage.invalidate() }

  /** Под мышью своя примерка: её клетку не красим, остальные чуть отступают. null: мышь ушла. `quiet` задаёт яркость остальных. */
  under(cell: Cell | null, quiet = cell ? 0.6 : 1) {
    if (cell) this.skip.value.set(cell[0], cell[1])
    else this.skip.value.set(-99, -99)
    this.quietTo = quiet
    if (this.now) this.wake()
  }

  private wake() {
    this.stage.invalidate()
    if (this.running) return
    this.running = true
    this.stage.animate((dt) => {
      const n = this.now
      if (n && n.gains.length < n.spots.length) this.weigh(n)
      else if (n && this.mix.value < 1) this.mix.value = Math.min(1, this.mix.value + dt / SPREAD)
      const gap = this.quietTo - this.quiet.value
      this.quiet.value = Math.abs(gap) < 0.01 ? this.quietTo : this.quiet.value + gap * (1 - Math.exp(-dt * 14))
      if (n && (this.mix.value < 1 || this.quiet.value !== this.quietTo)) return true
      return (this.running = false)
    })
  }

  /** Порция примерок: сколько успеется за отведённую долю кадра. */
  private weigh(n: Count) {
    const until = performance.now() + SLICE
    while (n.gains.length < n.spots.length && performance.now() < until) {
      const { tries } = n.spots[n.gains.length]!, gain = tries[n.next++]?.() ?? null
      if (gain !== null) n.best = Math.max(n.best ?? -Infinity, gain)
      if (n.next >= tries.length) { n.gains.push(n.best); n.next = 0; n.best = null }
    }
    if (n.gains.length < n.spots.length) return
    const memo = this.known.get(n.city) ?? new Map<string, (number | null)[]>()
    this.known.set(n.city, memo.set(n.key, n.gains))
    this.settle(n)
  }

  /** Свет до примерки. Есть что надстроить: дом зовёт первым, а клетки отступают, даже самые сильные. */
  private first(list: readonly Spot[]) { const called = list.some((s) => s.house); return list.map((s) => (!s.sure ? 0 : called && !s.house ? HUSH : 1)) }
  private settle(n: Count) {
    const called = n.spots.some((s) => s.house), heat = n.weigh ? warmth(n.gains) : n.gains.map(() => 0)
    this.write(heat.map((v, i) => (n.spots[i]!.house ? 1 : called ? v * 0.5 : v)), this.first(n.spots), n.gains.map((g, i) => (g === null ? 0 : called && !n.spots[i]!.house ? HUSH : 1)))
    this.onReady?.()
  }

  private write(heat: readonly number[], from: readonly number[], to: readonly number[] = from) {
    const d = this.data
    this.now!.spots.forEach((s, i) => {
      const o = i * STRIDE
      d[o] = s.at.x; d[o + 1] = s.at.y; d[o + 2] = s.at.z
      // Склон: сторона подъёма одним числом, 0 это ровная клетка.
      d[o + 3] = s.house ? 9 : s.rise ? 1 + (s.rise[0] === 1 ? 0 : s.rise[1] === 1 ? 1 : s.rise[0] === -1 ? 2 : 3) : 0
      d[o + 4] = heat[i]!; d[o + 5] = from[i]!; d[o + 6] = to[i]!; d[o + 7] = s.house ? this.stage.breath.value : (i * 0.618) % 1
    })
    this.geometry.instanceCount = this.now!.spots.length
    this.buffer.needsUpdate = true
  }
}

const VERTEX = /* glsl */`
attribute vec4 spot, mood;
uniform float uMix, uQuiet, uTime; uniform vec2 uSkip;
varying vec2 vAt; varying float vHeat, vShow;
void main() {
  float e = 1. - pow(1. - uMix, 3.);
  vec3 p = spot.xyz + position * (spot.w > 8. ? 1.2 : .96);
  if (spot.w > .5 && spot.w < 8.) {
    float side = spot.w - 1.;
    vec2 up = side < .5 ? vec2(1., 0.) : side < 1.5 ? vec2(0., 1.) : side < 2.5 ? vec2(-1., 0.) : vec2(0., -1.);
    p.y += (dot(position.xz, up) + .5) * .3;
  }
  vAt = position.xz * 2.;
  vHeat = mood.x * (spot.w > 8. ? 1. : e);
  // Сильное место едва заметно дышит, как уголь. Кольцо вокруг дома бьётся заметно: дом зовёт.
  float beat = spot.w > 8. ? .2 * sin((uTime - mood.w) * 4.4) : .07 * vHeat * sin(uTime * 2.1 + mood.w * 6.28);
  vShow = mix(mood.y, mood.z, e) * mix(1., uQuiet, step(.001, vHeat) * .5 + .5) * (1. + beat);
  if (distance(spot.xz, uSkip) < .1) vShow = 0.;
  gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.);
}`
const FRAGMENT = /* glsl */`
varying vec2 vAt; varying float vHeat, vShow;
float box(vec2 p, float half_, float r) { vec2 q = abs(p) - half_ + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }
void main() {
  if (vShow < .004) discard;
  float d = box(vAt, .98, .28), soft = fwidth(d) * 1.2, wide = .05 + .035 * vHeat;
  float line = 1. - smoothstep(wide - soft, wide + soft, abs(d + wide)), inside = 1. - smoothstep(-soft, soft, d);
  float core = exp(-dot(vAt, vAt) * 1.5), lit = smoothstep(0., .08, vHeat), hot = smoothstep(.35, .85, vHeat);
  // Спокойная клетка это бледный свет поверх травы. Тёплая добавляет краску: золотую, а у лучших мест оранжевую, как уголь.
  // Ступени идут ровно вверх: каждая следующая и теплее, и светлее прошлой.
  vec3 ink = mix(vec3(1., .74, .25), vec3(1., .50, .11), hot);
  float cover = lit * (.12 + .34 * smoothstep(0., 1., vHeat)) * (.7 + .55 * core), rim = lit * (.42 + .4 * vHeat);
  vec3 fill = vec3(.126, .113, .092) * (1. - .5 * hot) + ink * (cover + lit * (.07 + .1 * vHeat + .2 * core * hot));
  vec3 edge = vec3(.30, .27, .22) * (1. - .6 * lit) + mix(ink, vec3(1., .88, .55), .5 * hot) * (rim + .12 * lit);
  gl_FragColor = (vec4(edge, rim) * line + vec4(fill, cover) * inside * (1. - line)) * vShow;
}`
