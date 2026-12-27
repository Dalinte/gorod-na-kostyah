import * as THREE from 'three'
import { BUILDINGS } from '../content/index.ts'
import type { Board, Building, Cell, Level, RunState } from '../core/types.ts'
import { h, num } from '../ui/dom.ts'
import { badge, glyph } from '../ui/glyph.ts'
import type { City } from './city.ts'
import { same, touchesOf, type Ground } from './path.ts'
import { spread, type Box } from './spread.ts'
import type { Stage } from './stage.ts'
import './signs.css'

/** Дому нужна дорога: без неё он молчит. Остальные помогают соседям или слушают весь город. */
export const needsRoad = (def: string) => !!BUILDINGS.find((b) => b.id === def)?.effects.some((e) => e.on === 'pass' || e.on === 'stall')

/** Насколько табличка заходит на крышу, в rem: дорога за домом остаётся видна. Пока едут кубики, она садится ниже и не прячет их. */
const SINK = 1.7, LOW = 2.5
/** Дальше этого табличка на свой дом не спустится, даже чтобы открыть число на клетке за ним, в rem. */
const DEEP = 4.8
/** Дальше этого табличка от своего дома не уходит, в долях клетки. */
const STRAY = 0.42
/** Выше этой черты лежит полоса пути, в rem. */
const ROOF = 7.9
/** Шаг между огоньками вместе с просветом, в em: как в signs.css. */
const LAMP = 1.12

/** Число на клетке: точка сцены, насколько оно выше неё и какого размера, в пикселях. */
export interface Note { at: THREE.Vector3; up: number; w: number; h: number }

interface Sign {
  id: number
  def: string
  level: number
  cell: Cell
  /** Точка на крыше, над которой стоит табличка. */
  at: THREE.Vector3
  /** Внешний слой ездит за точкой, средний держит сдвиг от соседей, внутренний подпрыгивает. */
  el: HTMLElement
  seat: HTMLElement
  body: HTMLElement
  plate: HTMLElement
  dots: HTMLElement
  /** Искра над огоньком того касания, на котором дом сработал. */
  spark: HTMLElement
  gain: HTMLElement
  size: { w: number; h: number }
  shift: { x: number; y: number }
  lights: string
  moved: string
  /** Дом стоит на земле, и табличку видно. */
  placed: boolean
  /** Когда табличка подпрыгнула в последний раз. */
  hit: number
  jump: Animation | null
}

/**
 * Таблички над домами: что делает дом, сколько раз его касается дорога и сколько он принёс за ход.
 * Это обычные элементы страницы. Стоят они неподвижно, поэтому кадра не удорожают, а ездят только вместе с камерой.
 */
export class Signs {
  private readonly stage: Stage
  private readonly city: City
  private readonly root = h('div', { class: 'house-signs', 'aria-hidden': 'true' })
  private readonly signs = new Map<number, Sign>()
  /** Табличка призрака: дом в руке показывает, сколько касаний он получит. */
  private ghost: Sign | null = null
  private ground: Ground | null = null
  private run: RunState | null = null
  private stale = false
  private size = 1
  private rem = 16
  /** Казна считает: её табличка занимает место, и соседние расступаются. */
  private busy = false
  /** Числа на клетках, которые табличка не должна закрывать. */
  private numbers: readonly Note[] = []
  /** Расставляем для камеры в покое: тогда места не зависят от того, куда она клонится и где мышь. */
  posed: <T>(count: () => T) => T = (count) => count()
  /** Над этой точкой стоит табличка казны. */
  scales: THREE.Vector3 | null = null
  /** Сколько принёс каждый дом в последнем ходу. Живёт до следующего броска. */
  private earned: { of: string; gains: Map<number, number> } | null = null

  constructor(stage: Stage, city: City, overlay: HTMLElement) {
    this.stage = stage
    this.city = city
    overlay.append(this.root)
    stage.onResize((w, tall) => { this.rem = Math.min(30, Math.max(10, Math.min(w / 120, tall / 67.5))); this.stale = true })
    stage.afterRender.add(() => this.follow())
    // Шрифт приехал позже: ширина чисел сменилась.
    void document.fonts?.ready.then(() => { this.stale = true; stage.invalidate() })
  }

  /** Город после команды: новые дома получают таблички, снесённые теряют. */
  sync(run: RunState | null, ground: Ground | null) {
    this.run = run; this.ground = ground
    if (!run || !ground) { this.clear(); return }
    const alive = new Map(run.board.buildings.map((b) => [b.id, b]))
    for (const [id, s] of this.signs) if (alive.get(id)?.def !== s.def) { s.el.remove(); this.signs.delete(id) }
    for (const b of run.board.buildings) {
      const s = this.signs.get(b.id) ?? this.make(b)
      this.signs.set(b.id, s)
      if (s.level !== b.level) this.write(s, b.def, b.level)
      s.cell = b.cell
      s.el.style.zIndex = String(b.cell[1] + 1)
      s.el.classList.toggle('shut', run.closedBuilding === b.id)
      this.light(s, touchesOf(run.board, b.cell).length)
    }
    if (this.earned && (run.phase === 'tray' || this.earned.of !== markOf(run))) this.earned = null
    for (const s of this.signs.values()) this.pay(s, this.earned?.gains.get(s.id) ?? null, false)
    this.stale = true
    this.stage.invalidate()
  }

  clear() {
    for (const s of this.signs.values()) s.el.remove()
    this.signs.clear()
    this.earned = null
    this.trial(null)
  }

  // ───────── Примерка ─────────

  /** В руке карта или дорога: таблички бледнеют, чтобы было видно клетки. */
  pale(on: boolean) { this.root.classList.toggle('pale', on) }
  /** На клетках стоят числа: табличка, которая закрыла такое число, спускается на свой дом. */
  yield(numbers: readonly Note[]) {
    if (!numbers.length && !this.numbers.length) return
    this.numbers = numbers
    this.stale = true
    this.stage.invalidate()
  }

  /**
   * Город, каким он станет: огоньки меняются на глазах. Новое касание загорается бирюзовым, потерянное краснеет.
   * `ghost`: дом в руке стоит на этой клетке. null: примерка кончилась.
   */
  trial(board: Board | null, ghost: { def: string; level: Level; cell: Cell; top: number } | null = null) {
    const run = this.run
    for (const s of this.signs.values()) {
      const was = run ? touchesOf(run.board, s.cell).length : 0, next = board?.buildings.find((b) => b.id === s.id)
      // Дом, который несут, рассказывает о себе у мыши: на старом месте его табличка молчит.
      const now = next && same(next.cell, s.cell) ? touchesOf(board!, s.cell).length : was, grown = !!next && next.level !== s.level
      this.light(s, now, was)
      s.el.classList.toggle('live', needsRoad(s.def) && now !== was)
      if (grown !== s.el.classList.contains('grown')) { s.el.classList.toggle('grown', grown); s.plate.replaceChildren(...plateOf(s.def, grown ? next.level : (s.level as Level), grown)); this.stale = true }
    }
    if (!ghost || !this.ground) { if (this.ghost) { this.ghost.el.remove(); this.ghost = null; this.stage.invalidate() } return }
    let g = this.ghost
    if (!g || g.def !== ghost.def || g.level !== ghost.level) { g?.el.remove(); g = this.ghost = this.make({ id: -1, ...ghost }); g.el.classList.add('live', 'ghost', 'placed') }
    g.at.copy(this.ground.at(ghost.cell, ghost.top)); g.cell = ghost.cell
    this.stale = true
    g.el.style.zIndex = '40'
    this.light(g, board ? touchesOf(board, ghost.cell).length : 0)
    this.stage.invalidate()
  }

  /** Карта в руке поднимет эти дома: их таблички зовут к себе. `gain`: сколько это прибавит, когда посчитано. */
  call(ups: ReadonlyMap<number, { level: number; gain: number | null }>) {
    for (const s of this.signs.values()) {
      const up = ups.get(s.id), text = up ? `${up.level} ${up.gain ?? ''}` : ''
      if ((s.el.dataset.up ?? '') === text) continue
      if (up) s.el.dataset.up = text; else delete s.el.dataset.up
      s.body.querySelector('.house-up')?.remove()
      if (up) s.body.append(h('div', { class: 'house-up' }, glyph('level'), h('b', null, up.gain !== null && up.gain > 0 ? '+' + num(up.gain) : String(up.level))))
      this.stale = true
    }
    this.stage.invalidate()
  }

  // ───────── Ход ─────────

  /** Кубики поехали или доехали. Табличка казны растёт вместе с суммой, и соседние расступаются дальше. */
  launch(on: boolean) {
    this.busy = on
    this.stale = true
    const board = document.querySelector('.scales-board')
    if (on && board) this.grows.observe(board); else this.grows.disconnect()
    this.stage.invalidate()
  }
  private readonly grows = new ResizeObserver(() => { this.stale = true })

  /** Дом сработал: табличка подпрыгивает, вспыхивает и она сама, и огонёк того касания, где сейчас кубик. `power` ноль: без прыжка. */
  hit(id: number, cell: Cell, power = 1) {
    const s = this.signs.get(id), now = performance.now(), pace = Math.max(0.5, this.stage.speed)
    if (!s || !this.run) return
    // В толпе дом срабатывает чаще, чем успевает упасть: новый прыжок ждёт, пока кончится взлёт прошлого.
    const early = now - s.hit < 90 / pace
    const lamps = touchesOf(this.run.board, s.cell), lamp = lamps.findIndex((c) => same(c, cell))
    // Сам огонёк не трогаем: искра на готовом слое вспыхивает поверх него, и табличку не приходится рисовать заново.
    if (lamp >= 0 && (!early || power === 1)) {
      s.spark.style.translate = `${((lamp - (lamps.length - 1) / 2) * LAMP).toFixed(2)}em 0`
      s.spark.animate([{ opacity: 1, scale: 2.1 }, { opacity: 0, scale: 1 }], { duration: 380, easing: 'ease-out' }).updatePlaybackRate(pace)
    }
    if (early) return
    s.hit = now
    // Растёт сам внешний слой: он и так лежит в видеокарте отдельно, и браузеру не приходится перерисовывать табличку.
    s.jump?.cancel()
    if (power) s.jump = s.el.animate([{ scale: 1 }, { scale: 1 + 0.24 * power, offset: 0.24, easing: 'cubic-bezier(.4,0,.9,.6)' }, { scale: '1.05 .93', offset: 0.62 }, { scale: 1 }], { duration: 340, easing: 'cubic-bezier(.15,.8,.4,1)' })
    s.jump?.updatePlaybackRate(pace)
    s.plate.lastElementChild!.animate([{ opacity: 0.95 }, { opacity: 0 }], { duration: 420, easing: 'ease-out' }).updatePlaybackRate(pace)
  }

  /**
   * Сколько итога принёс каждый дом: столько казна недосчиталась бы без него. Считает ядро, по дому за кадр,
   * поэтому числа выскакивают одно за другим, от ворот к казне.
   */
  earn(run: RunState, loss: (building: number) => number) {
    const of = markOf(run), gains = new Map<number, number>(), queue = [...this.signs.values()].sort((a, b) => a.cell[0] - b.cell[0] || a.cell[1] - b.cell[1]).map((s) => s.id)
    const mine = (this.earned = { of, gains })
    this.stage.animate(() => {
      const id = queue.shift(), s = id === undefined ? undefined : this.signs.get(id)
      if (this.earned !== mine) return false
      if (s) { gains.set(s.id, loss(s.id)); this.pay(s, gains.get(s.id)!, true) }
      return queue.length > 0
    })
  }

  /** Занятые места: слова над кубиками сторонятся табличек. */
  boxes(): readonly Box[] { return this.busy ? this.taken : NOTHING }
  private taken: Box[] = []
  /** Насколько табличка выше крыши, в rem: слова над домом начинаются там. */
  lift(id: number): number { const s = this.signs.get(id); return s ? (s.size.h * this.size - s.shift.y) / this.rem + 0.3 : 0 }

  // ───────── Одна табличка ─────────

  private make(b: Pick<Building, 'id' | 'def' | 'level' | 'cell'>): Sign {
    const plate = h('div', { class: 'house-plate' }), dots = h('span', { class: 'house-dots' }), gain = h('b', { class: 'house-gain' }), spark = h('i', { class: 'house-spark' })
    const body = h('div', { class: 'house-body' }, plate, h('div', { class: 'house-row' }, dots, gain, spark)), seat = h('div', { class: 'house-seat' }, body), el = h('div', { class: 'house-sign' }, seat)
    const s: Sign = { id: b.id, def: b.def, level: 0, cell: b.cell, at: new THREE.Vector3(), el, seat, body, plate, dots, spark, gain, size: { w: 0, h: 0 }, shift: { x: 0, y: 0 }, lights: '', moved: '', placed: false, hit: 0, jump: null }
    this.write(s, b.def, b.level)
    if (!needsRoad(b.def)) { dots.remove(); spark.remove() }
    this.root.append(el)
    return s
  }
  private write(s: Sign, def: string, level: Level) { s.level = level; s.plate.replaceChildren(...plateOf(def, level)); this.stale = true }

  /** Огоньки: один на касание. Ни одного касания: пустой, дом молчит. `was`: сколько их сейчас, пока идёт примерка. */
  private light(s: Sign, now: number, was = now) {
    if (!needsRoad(s.def)) return
    const mark = `${now}/${was}`
    if (s.lights === mark) return
    s.lights = mark
    const all = Math.max(1, now, was)
    s.dots.replaceChildren(...Array.from({ length: all }, (_, i) => h('i', { class: i < now ? (i < was ? 'lit' : 'lit add') : i < was ? 'lost' : 'dark' })))
    this.stale = true
  }

  /** Число под табличкой. Ноль пишем, только если кубики ехали мимо, а дом промолчал: без касаний об этом говорит пустой огонёк, а монета и клетки это тоже прибавка. */
  private pay(s: Sign, gain: number | null, pop: boolean) {
    const n = gain === null ? null : Math.round(gain), idle = n === 0 && !!this.run && !this.run.lastActs[s.id] && needsRoad(s.def) && touchesOf(this.run.board, s.cell).length > 0, text = n === null || (n === 0 && !idle) ? '' : (n < 0 ? '−' : '') + num(Math.abs(n))
    if (s.gain.textContent === text) return
    s.gain.textContent = text
    s.gain.className = `house-gain${n !== null && n < 0 ? ' loss' : n === 0 ? ' none' : ''}`
    this.stale = true
    if (pop && text) s.gain.animate([{ scale: 0.2, opacity: 0 }, { scale: 1.35, opacity: 1, offset: 0.55 }, { scale: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.8,.4,1)' })
  }

  // ───────── Место на экране ─────────

  /** После кадра: таблички едут за камерой. Дом ещё падает с неба: его табличка ждёт. */
  private follow() {
    if (!this.signs.size && !this.ghost) return
    let still = !this.stale
    for (const s of this.signs.values()) {
      const house = this.city.houses.get(s.id)
      if (!house) continue
      if (house.home !== s.placed) { s.placed = house.home; s.el.classList.toggle('placed', house.home); this.stale = true; still = false }
      if (!house.home || this.stale) this.city.roof(house, s.at)
    }
    // Камера стоит, дома на местах: таблички уже там, где нужно.
    const { camera } = this.stage
    if (still && this.seen.equals(camera.matrixWorldInverse)) return
    this.seen.copy(camera.matrixWorldInverse)
    if (this.stale) this.posed(() => this.settle())
    this.taken.length = 0
    for (const s of this.signs.values()) this.move(s)
    if (this.ghost) this.move(this.ghost)
  }
  private readonly seen = new THREE.Matrix4()
  private move(s: Sign) {
    const p = this.stage.project(s.at), move = `${Math.round(p.x)}px ${Math.round(p.y)}px`, tall = s.size.h * this.size
    if (move !== s.moved) s.el.style.translate = s.moved = move
    if (s.placed) this.taken.push({ x: p.x + s.shift.x, y: p.y + s.shift.y - tall / 2, w: s.size.w * this.size, h: tall })
  }

  /** Расставить заново: сменился город, окно или числа. */
  private settle() {
    this.stale = false
    const list = [...this.signs.values()].filter((s) => s.placed), { ground } = this
    if (!ground) return
    // Меряем при нынешнем размере и приводим к полному: ширина растёт вместе со шрифтом.
    for (const s of [...list, ...(this.ghost ? [this.ghost] : [])]) s.size = { w: s.body.offsetWidth / this.size, h: s.body.offsetHeight / this.size }
    const notes = this.numbers.map((n): Box => { const p = this.stage.project(n.at); return { x: p.x, y: p.y - n.up, w: n.w, h: n.h } })
    const cell = Math.abs(this.stage.project(ground.at([1, 1])).x - this.stage.project(ground.at([0, 1])).x), points = list.map((s) => this.stage.project(s.at))
    const want = list.map((s, i): Box => { const p = points[i]!; return { x: p.x, y: p.y + this.sink(p.x, p.y, s, notes), ...s.size } })
    const walls = this.walls(ground), room = { roof: ROOF * this.rem, reach: STRAY * cell }, { size, shift } = spread(want, walls, { ...room, least: Math.max(0.6, 14 / (1.5 * this.rem)) })
    if (size !== this.size) { this.size = size; this.root.style.setProperty('--size', String(size)) }
    list.forEach((s, i) => { s.shift = { x: shift[i]!.x, y: shift[i]!.y + want[i]!.y - points[i]!.y }; this.seat(s) })
    if (!this.ghost) return
    // Призрак сторонится соседей сам: чужие таблички от движения мыши не прыгают.
    const g = this.ghost, p = this.stage.project(g.at), own: Box = { x: p.x, y: p.y + SINK * this.rem, w: g.size.w * size, h: g.size.h * size }
    const near = list.map((s, i): Box => ({ x: points[i]!.x + s.shift.x, y: points[i]!.y + s.shift.y - (s.size.h * size) / 2, w: s.size.w * size, h: s.size.h * size }))
    const [by] = spread([own], [...walls, ...near], { ...room, least: 1 }).shift
    g.shift = { x: by!.x, y: by!.y + SINK * this.rem }
    this.seat(g)
  }
  private seat(s: Sign) { s.seat.style.translate = `${Math.round(s.shift.x)}px ${Math.round(s.shift.y)}px` }
  /** На сколько пикселей ниже крыши стоит низ таблички. Закрыла число на клетке за домом: спускается под него. */
  private sink(x: number, y: number, s: Sign, notes: readonly Box[]): number {
    const usual = (this.busy ? LOW : SINK) * this.rem, w = s.size.w * this.size, tall = s.size.h * this.size
    const hidden = notes.filter((n) => Math.abs(n.x - x) < (n.w + w) / 2 && Math.abs(n.y - (y + usual - tall / 2)) < (n.h + tall) / 2)
    return hidden.length ? Math.min(DEEP * this.rem, Math.max(usual, ...hidden.map((n) => n.y + n.h / 2 + 4 + tall - y))) : usual
  }

  /** Место казны. Пока она считает, над ней стоит своя табличка. */
  private walls(ground: Ground): Box[] {
    const out: Box[] = []
    for (const [x, y] of ground.land.treasuries) {
      const c = ground.at([x + 1, y]), p = [[-0.5, 0], [0.5, 0], [-0.5, 1.7], [0.5, 1.7]].map(([dx, dy]) => this.stage.project(new THREE.Vector3(c.x + dx!, c.y + dy!, c.z)))
      const l = Math.min(...p.map((q) => q.x)), r = Math.max(...p.map((q) => q.x)), t = Math.min(...p.map((q) => q.y)), b = Math.max(...p.map((q) => q.y))
      out.push({ x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t })
    }
    const board = this.busy ? document.querySelector<HTMLElement>('.scales-board') : null
    if (board?.offsetWidth && this.scales) { const p = this.stage.project(this.scales), w = board.offsetWidth, tall = board.offsetHeight; out.push({ x: p.x, y: p.y - tall / 2, w, h: tall }) }
    return out
  }
}

const NOTHING: readonly Box[] = []
/** Ход, которому принадлежат числа: другой забег или следующий ход, и числа уже не о нём. */
const markOf = (run: RunState) => `${run.seed} ${run.lesson ?? ''} ${run.stats.launches}`
const plateOf = (def: string, level: Level, grown = false): Node[] => [badge(BUILDINGS.find((b) => b.id === def)!, level), ...(grown ? [glyph('level', 'house-rise')] : []), h('i', { class: 'house-flash' })]
