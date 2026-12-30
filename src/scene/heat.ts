import * as THREE from 'three'
import type { Cell } from '../core/types.ts'
import type { Stage } from './stage.ts'
import { compare, gainOf, giftsOf, type Worth } from './worth.ts'

/**
 * Тепло мест: при взятой карте клетки светятся по силе места, на каждом выгодном стоит прибавка.
 * Примерки считаются порциями по кадрам, рука от них не дёргается. Пока счёт идёт, клетки светятся ровно,
 * потом яркость плавно расходится: сильные места разгораются, занятые гаснут, остальные остаются спокойными.
 */
export interface Spot {
  cell: Cell
  /** Где лежит свет: над травой или над камнями. */
  at: THREE.Vector3
  /** Сторона, в которую клетка поднимается: свет ложится по склону. */
  rise?: readonly [number, number]
  /** Здесь стоит дом, который можно поднять: свет ложится кольцом вокруг него и горит сразу, без примерки. */
  house?: boolean
  /** Место точно свободно, его можно показать сразу. Остальные проявятся после примерки. */
  sure: boolean
  /** Все способы занять это место. Каждый отвечает, что прибавится, или null, если так нельзя. Место стоит столько, сколько лучший из них. */
  tries: readonly (() => Worth | null)[]
}

/** Сколько миллисекунд кадра можно отдать примеркам: пока игрок ведёт призрак по полю и пока он только смотрит на карту и на поле ничего не движется. */
export const SLICE = { busy: 4, calm: 8 } as const
const ROOM = 64, STRIDE = 8, SPREAD = 0.55
/** Счёт идёт дольше стольких миллисекунд: игрок уже смотрит на пустые клетки и решает, что пользы здесь нет. */
const LONG = 250
/** Едва видный край клетки, пока рядом зовёт здание: поставить второе такое же можно, но карта пришла не за этим. */
const HUSH = 0.16
/** Свет клетки, где прибавки нет: поставить можно, но звать туда незачем. */
const IDLE = 0.36

/** Сколько мест горит ярче всех. Ничью за третье место берём, пока лучших немного, а слабую прибавку в лучшие не пускаем. */
const BEST = 3, CROWDED = 5, WORTHY = 0.25

/** Прибавки в тепло от 0 до 1. Прибавка, одинаковая везде, о месте ничего не говорит, поэтому она не греет. */
export function warmth(gains: readonly (number | null)[]): number[] {
  const open = gains.filter((g): g is number => g !== null), top = Math.max(0, ...open), base = Math.max(0, Math.min(...open)), span = top - base
  if (!open.length || span <= Math.max(0.5, top * 0.03)) return gains.map(() => 0)
  // Идём от сильных мест к слабым, равные берём вместе. Лучшая горсть горит всегда, даже если таких мест много.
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

/** То же ступенями, когда место меряют касаниями: три заметно ярче двух, а два ярче одного. Лучшими считаются только самые большие. */
export function steps(gains: readonly (number | null)[]): number[] {
  const top = Math.max(0, ...gains.map((g) => g ?? 0))
  return gains.map((g) => (g === null || g <= 0 ? 0 : 0.12 + 0.88 * (g / top) ** 2.2))
}

/**
 * То же, когда прибавки разные: главной мерой служат звёзды. Где вместо них монеты или очки навсегда, клетка греет вполсилы.
 * Звёзд нет нигде: меряем монетами, нет и их, очками навсегда.
 */
export function heatOf(worths: readonly (Worth | null)[], stepped = false): number[] {
  if (stepped) return steps(worths.map((w) => (w === null ? null : gainOf(w))))
  const main = worths.map((w) => (gainOf(w) > 0 ? giftsOf(w)[0]! : null)), lead = (['stars', 'coins', 'forever'] as const).find((g) => main.includes(g))
  if (!lead) return worths.map(() => 0)
  // Монеты считаем десятыми долями: «почти одинаково» у них совсем другое.
  const heat = warmth(worths.map((w, i) => (w === null ? null : main[i] === lead ? w[lead] * (lead === 'coins' ? 10 : 1) : 0)))
  return heat.map((v, i) => (main[i] && main[i] !== lead ? 0.15 : v))
}

/** Больше стольких одинаково лучших мест крупно не пишем: крупное слово зовёт туда, где лучше, а здесь лучше всюду. */
const CROWD = 8

/**
 * Прибавка стоит на каждой выгодной клетке: лучшие крупно, остальные мельче и бледнее. null: подписывать нечего.
 * Выгодной считается и та, что приносит монеты или очки навсегда.
 */
export function marked(worths: readonly (Worth | null)[], stepped = false): ('best' | 'good' | null)[] {
  const heat = heatOf(worths, stepped), good = worths.filter((w) => gainOf(w) > 0).length, flat = heat.every((h) => h < 0.7)
  return worths.map((w, i) => (gainOf(w) <= 0 ? null : heat[i]! >= 0.7 || (flat && good <= CROWD) ? 'best' : 'good'))
}

/** Сколько мест уже примерено, каким по счёту способом занять следующее и что дал лучший из прежних. */
interface Tried { gains: (Worth | null)[]; next: number; best: Worth | null }
/** Счёт по одному предмету: какие места уже примерены и на чём остановились. */
interface Count extends Tried { key: string; city: object; weigh: boolean; spots: readonly Spot[]; since: number }

export class Heat {
  readonly mesh: THREE.Mesh
  private readonly stage: Stage
  private readonly data = new Float32Array(ROOM * STRIDE)
  private readonly buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE)
  private readonly geometry = new THREE.InstancedBufferGeometry()
  private readonly mix = { value: 0 }
  private readonly quiet = { value: 1 }
  private readonly skip = { value: new THREE.Vector2(-99, -99) }
  /** Что посчитано для этого города, хотя бы наполовину: вернулся к той же карте или взял её после наведения, и счёт идёт дальше, а не заново. */
  private known = new WeakMap<object, Map<string, Tried>>()
  private now: Count | null = null
  private quietTo = 1
  private running = false
  /** Доля кадра на счёт. */
  slice: number = SLICE.busy
  /** Свет растёт ступенями: место меряют касаниями. */
  stepped = false
  /** Все места примерены. */
  onReady: (() => void) | null = null
  /** Здания, которые можно поднять, примерены: они стоят в начале списка, и своё число говорят, не дожидаясь клеток. */
  onHouses: (() => void) | null = null
  /** Счёт затянулся и продвинулся: первые числа можно показать. */
  onSome: (() => void) | null = null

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
    this.now = { key, city, weigh, spots: list, gains: memo?.gains ?? [], next: memo?.next ?? 0, best: memo?.best ?? null, since: performance.now() }
    this.mix.value = 0
    if (this.now.gains.length === list.length) this.settle(this.now)
    else { this.write(list.map((s) => (s.house ? 1 : 0)), this.first(list)); if (this.raised(this.now)) this.onHouses?.() }
    this.mesh.visible = list.length > 0
    this.wake()
  }

  /** Что посчитано. null: ещё считаем или показывать нечего. */
  get ready(): { spots: readonly Spot[]; gains: readonly (Worth | null)[] } | null { const n = this.now; return n && n.gains.length === n.spots.length ? n : null }

  /** Счёт затянулся: что уже посчитано, места с начала списка. null: всё готово, ещё рано или показывать нечего. */
  get some(): { spots: readonly Spot[]; gains: readonly (Worth | null)[] } | null { const n = this.now; return n && n.gains.length < n.spots.length && performance.now() - n.since > LONG ? n : null }

  /** Что даст подъём здания на этой клетке. undefined: ещё не примерено. */
  raise(cell: Cell): Worth | null | undefined { const n = this.now; return n?.gains[n.spots.findIndex((s) => s.house && s.cell[0] === cell[0] && s.cell[1] === cell[1])] }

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

  /** Порция примерок: сколько успеется за отведённую долю кадра. Следующую не начинаем, если по прошлым видно, что она уже не поместится. */
  private weigh(n: Count) {
    const from = performance.now(), had = this.raised(n)
    for (let now = from, cost = 0; n.gains.length < n.spots.length && (now === from || now + cost < from + this.slice);) {
      const { tries } = n.spots[n.gains.length]!, gain = tries[n.next++]?.() ?? null
      if (gain && (!n.best || compare(gain, n.best) > 0)) n.best = gain
      if (n.next >= tries.length) { n.gains.push(n.best); n.next = 0; n.best = null }
      const past = now
      now = performance.now()
      cost = Math.max(now - past, cost * 0.8)
    }
    const memo = this.known.get(n.city) ?? new Map<string, Tried>()
    this.known.set(n.city, memo.set(n.key, { gains: n.gains, next: n.next, best: n.best }))
    if (n.gains.length === n.spots.length) this.settle(n)
    else {
      if (!had && this.raised(n)) this.onHouses?.()
      if (this.some) this.onSome?.()
    }
  }
  private raised(n: Count) { const houses = n.spots.filter((s) => s.house).length; return houses > 0 && n.gains.length >= houses }

  /** Свет до примерки. Есть что поднять: горит само здание, а клетки гаснут, даже самые сильные. */
  private first(list: readonly Spot[]) { const called = list.some((s) => s.house); return list.map((s) => (!s.sure ? 0 : called && !s.house ? HUSH : 1)) }
  private settle(n: Count) {
    const called = n.spots.some((s) => s.house), heat = n.weigh ? heatOf(n.gains, this.stepped) : n.gains.map(() => 0), some = n.weigh && n.gains.some((g) => gainOf(g) > 0)
    // Прибавки нет: клетка гаснет, чтобы свет без числа не обещал лишнего. Для дома, которому хорошо одинаково везде или нигде, места видны как были.
    const idle = (i: number) => n.weigh && gainOf(n.gains[i]!) <= 0 && (some || !n.spots[i]!.sure)
    this.write(heat.map((v, i) => (n.spots[i]!.house ? 1 : called ? 0 : v)), this.first(n.spots), n.gains.map((g, i) => (g === null ? 0 : called && !n.spots[i]!.house ? HUSH : idle(i) ? IDLE : 1)))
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
  float core = exp(-dot(vAt, vAt) * 1.5), lit = smoothstep(0., .3, vHeat), hot = smoothstep(.35, .85, vHeat);
  // Спокойная клетка это бледный свет поверх травы. Тёплая добавляет краску: золотую, а у лучших мест оранжевую, как уголь.
  // Яркость растёт ровно: каждое место сильнее прошлого и теплее, и светлее.
  vec3 ink = mix(vec3(1., .74, .25), vec3(1., .50, .11), hot);
  float cover = lit * (.12 + .34 * smoothstep(0., 1., vHeat)) * (.7 + .55 * core), rim = lit * (.42 + .4 * vHeat);
  vec3 fill = vec3(.126, .113, .092) * (1. - .5 * hot) + ink * (cover + lit * (.07 + .1 * vHeat + .2 * core * hot));
  vec3 edge = vec3(.30, .27, .22) * (1. - .6 * lit) + mix(ink, vec3(1., .88, .55), .5 * hot) * (rim + .12 * lit);
  gl_FragColor = (vec4(edge, rim) * line + vec4(fill, cover) * inside * (1. - line)) * vShow;
}`
