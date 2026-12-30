import * as THREE from 'three'
import { graphOf, ringCells } from '../core/board.ts'
import { landDef } from '../core/defs.ts'
import type { Board, Building, BuildingDef, Cell, Level, RunState } from '../core/types.ts'
import { h, num } from '../ui/dom.ts'
import { marksOf } from '../ui/cares.ts'
import { badge, glyph } from '../ui/glyph.ts'
import { figure } from '../ui/look.ts'
import { rank } from '../ui/rank.ts'
import { repeated, repeats } from '../core/index.ts'
import type { City } from './city.ts'
import { needsRoad, placesOf, touching } from './here.ts'
import { key, same, touchesOf, type Ground } from './path.ts'
import { spread, type Box } from './spread.ts'
import type { Stage } from './stage.ts'
import { stones } from './stones.ts'
import { gainOf, giftsOf, SIGN, signed, type Worth } from './worth.ts'
import './signs.css'

/** Насколько табличка заходит на крышу, в rem: дорога за домом остаётся видна. Пока едут кубики, она садится ниже и не прячет их. */
const SINK = 1.7, LOW = 2.5
/** Дальше этого табличка от своего дома не уходит, в долях клетки. */
const STRAY = 0.42
/** Выше этой черты лежит полоса пути, в rem. */
const ROOF = 7.9
/** Шаг между камнями вместе с просветом, в em: как в signs.css. */
const STONE = 1.02

/** Число на клетке: точка сцены, насколько оно выше неё и какого размера, в пикселях. `best`: место из лучших. */
export interface Note { cell: Cell; at: THREE.Vector3; up: number; w: number; h: number; best: boolean }

/** Здания, которые поднимет карта из руки: до какого уровня и что это прибавит. `best`: лучшее из них, ему достаётся слово «Улучшить». */
type Calls = ReadonlyMap<number, { level: number; worth: Worth | null; best: boolean }>

/** Табличка на экране: у здания и у звезды. */
interface Tag {
  cell: Cell
  /** Точка сцены, над которой она стоит: крыша или дальний край плиты. */
  at: THREE.Vector3
  /** Внешний слой ездит за точкой, средний держит сдвиг от соседей, внутренний подпрыгивает. */
  el: HTMLElement
  seat: HTMLElement
  body: HTMLElement
  size: { w: number; h: number }
  shift: { x: number; y: number }
  moved: string
  /** Дом стоит, звезда упала: табличку видно. */
  placed: boolean
}
interface Sign extends Tag {
  id: number
  def: string
  level: Level
  plate: HTMLElement
  /** Что сейчас написано на табличке. */
  says: string
  /** Камни дороги: по одному на касание. */
  dots: HTMLElement
  /** Искра над камнем того касания, на котором дом сработал. */
  spark: HTMLElement
  /** Здание у кольца Ярмарки: сколько кругов мимо него проедет каждый кубик. */
  laps: HTMLElement
  gain: HTMLElement
  paid: string
  lights: string
  /** Когда табличка подпрыгнула в последний раз. */
  hit: number
  jump: Animation | null
}

/**
 * Таблички над домами: сколько дом даёт на своём месте, сколько раз его касается дорога и сколько звёзд он принёс за ход.
 * Это обычные элементы страницы. Стоят они неподвижно, поэтому кадра не удорожают, а ездят только вместе с камерой.
 */
export class Signs {
  private readonly stage: Stage
  private readonly city: City
  private readonly root = h('div', { class: 'house-signs', 'aria-hidden': 'true' })
  private readonly signs = new Map<number, Sign>()
  /** Таблички звёзд: число поменьше, чем у зданий, и без второго ряда. */
  private readonly stars = new Map<string, Tag & { worth: number }>()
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
  /** Таблички самой земли: карусель и обе казны. Они стоят на месте, остальные их обходят. */
  others: () => readonly Box[] = () => []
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
    const alive = new Map(run.board.buildings.map((b) => [b.id, b])), here = placesOf(run), echo = echoOf(run, run.board), ring = new Set(ringCells(graphOf(run.land, run.board)).map(key)), laps = String(ground.land.ring?.laps ?? '')
    for (const [id, s] of this.signs) if (alive.get(id)?.def !== s.def) { s.el.remove(); this.signs.delete(id) }
    for (const b of run.board.buildings) {
      const s = this.signs.get(b.id) ?? this.make(b)
      this.signs.set(b.id, s)
      this.write(s, here(b), b.level, false, echo(b))
      s.cell = b.cell
      s.el.style.zIndex = String(b.cell[1] + 1)
      s.el.classList.toggle('shut', run.closedBuilding === b.id)
      this.light(s, touching(run, run.board, b).length)
      // Здание у кольца Ярмарки работает на каждом круге: рядом с камнями касаний стоит «↻ 3».
      s.el.classList.toggle('ringed', touchesOf(run.board, b.cell).some((c) => ring.has(key(c))))
      if (s.laps.textContent !== laps) s.laps.textContent = laps
    }
    if (this.earned && (run.phase === 'tray' || this.earned.of !== markOf(run))) this.earned = null
    for (const s of this.signs.values()) this.pay(s, this.earned?.gains.get(s.id) ?? null, false)
    this.call(this.calls.ups, this.calls.may)
    // Задача урока не решена: ноль под зданием это и есть причина, и он горит.
    this.root.classList.toggle('missed', !!run.lesson && run.phase === 'lost')
    this.stale = true
    this.stage.invalidate()
  }

  clear() {
    for (const s of [...this.signs.values(), ...this.stars.values()]) s.el.remove()
    this.signs.clear()
    this.stars.clear()
    this.earned = null
    this.trial(null)
  }

  /** Звёзды поля. `lit`: дорога идёт через звезду, и табличка горит вместе с ней. `seen`: она уже упала. */
  star(list: readonly { cell: Cell; worth: number; lit: boolean; seen: boolean }[]) {
    const { ground } = this, seen = new Set(list.map((x) => key(x.cell)))
    for (const [id, t] of this.stars) if (!seen.has(id)) { t.el.remove(); this.stars.delete(id) }
    if (ground) for (const { cell, worth, lit, seen: placed } of list) {
      let t = this.stars.get(key(cell))
      if (!t) {
        const body = h('div', { class: 'house-body' }), seat = h('div', { class: 'house-seat' }, body), el = h('div', { class: 'house-sign star', style: { zIndex: String(cell[1]) } }, seat)
        t = { cell, at: new THREE.Vector3(), el, seat, body, size: { w: 0, h: 0 }, shift: { x: 0, y: 0 }, moved: '', placed: false, worth: NaN }
        this.root.append(el)
        this.stars.set(key(cell), t)
      }
      t.at.copy(ground.at(cell, 0.1)).add(BACK)
      if (t.worth !== worth) { t.worth = worth; t.body.replaceChildren(h('span', { class: 'formula house-badge' }, '+' + num(worth), glyph('points'))) }
      t.placed = placed
      t.el.classList.toggle('placed', placed)
      t.el.classList.toggle('lit', lit)
    }
    this.stale = true
    this.stage.invalidate()
  }

  // ───────── Примерка ─────────

  /** В руке карта или дорога: таблички бледнеют, чтобы было видно клетки. */
  pale(on: boolean) { if (this.root.classList.toggle('pale', on) !== this.dim) { this.dim = on; this.stale = true } }
  private dim = false
  /** Эти дома закрыли дороге путь: их таблички краснеют вместе с клетками под ними. Пусто: никто не мешает. */
  blame(cells: readonly Cell[]) { for (const s of this.signs.values()) s.el.classList.toggle('wall', cells.some((c) => same(c, s.cell))) }

  /** На клетках стоят числа: табличка, которая закрыла такое число, спускается на свой дом. */
  yield(numbers: readonly Note[]) {
    if (!numbers.length && !this.numbers.length) return
    this.numbers = numbers
    this.stale = true
    this.yielded(numbers)
    this.stage.invalidate()
  }
  /** Таблички самой земли уступают тем же числам: карусель и малая казна сдвинуться не могут и гаснут. */
  yielded: (numbers: readonly Note[]) => void = () => {}

  /**
   * Город, каким он станет: таблички меняются на глазах. Камень нового касания загорается бирюзовым, потерянного краснеет, а число
   * пересчитано: Сад рядом с новой дорогой даёт меньше. `ghost`: дом в руке стоит на этой клетке. null: примерка кончилась.
   * `aimed`: карта уже над зданием, которое она поднимет, и его прибавку говорит листок у мыши.
   */
  trial(board: Board | null, ghost: { def: string; level: Level; cell: Cell; top: number } | null = null, aimed = false) {
    const { run } = this
    this.root.classList.toggle('aimed', aimed)
    if (run) {
      const was = placesOf(run), will = board ? placesOf(run, board) : was, echoed = echoOf(run, run.board), echoes = board ? echoOf(run, board) : echoed
      for (const s of this.signs.values()) {
        const old = run.board.buildings.find((b) => b.id === s.id), next = board?.buildings.find((b) => b.id === s.id)
        if (!old) continue
        // Дом, который несут, рассказывает о себе у мыши: на старом месте его табличка молчит.
        const now = next && same(next.cell, s.cell) ? next : old, before = touching(run, run.board, old).length, after = now === next ? touching(run, board!, next).length : before, grown = now.level !== old.level
        this.light(s, after, before)
        const said = plateMark(was(old), old.level, echoed(old))
        this.write(s, now === next ? will(next) : was(old), now.level, grown, now === next ? echoes(next) : echoed(old))
        s.el.classList.toggle('live', (needsRoad(s.def) && after !== before) || (s.says !== said && !grown))
        s.el.classList.toggle('grown', grown)
      }
      for (const t of this.stars.values()) t.el.classList.toggle('live', !!board && paved(board, t.cell) !== paved(run.board, t.cell))
    }
    if (!ghost || !run || !board || !this.ground) { if (this.ghost) { this.ghost.el.remove(); this.ghost = null; this.stage.invalidate() } return }
    let g = this.ghost
    if (!g || g.def !== ghost.def || g.level !== ghost.level) { g?.el.remove(); g = this.ghost = this.make({ id: -1, ...ghost }); g.el.classList.add('live', 'ghost', 'placed') }
    g.at.copy(this.ground.at(ghost.cell, ghost.top)); g.cell = ghost.cell
    this.write(g, placesOf(run, board)({ id: -1, ...ghost }), ghost.level, false, echoOf(run, board)(board.buildings.find((b) => same(b.cell, ghost.cell)) ?? { id: -1, def: ghost.def }))
    this.stale = true
    g.el.style.zIndex = '40'
    this.light(g, touching(run, board, ghost).length)
    this.stage.invalidate()
  }

  /** Кого зовём сейчас: дом, который только что построили, получает табличку позже, чем его позвали. */
  private calls: { ups: Calls; may: ReadonlySet<number> } = { ups: new Map(), may: new Set() }
  /** Карта в руке поднимет эти здания: над каждым висит такая же эмалевая бирка, как у самой карты. `worth`: что это прибавит, когда посчитано. `may`: улучшение пока лежит среди карт, над табличкой стоит только шеврон. */
  call(ups: Calls, may: ReadonlySet<number>) {
    this.calls = { ups, may }
    for (const s of this.signs.values()) {
      if (may.has(s.id) !== (s.el.dataset.may !== undefined)) {
        if (may.has(s.id)) { s.el.dataset.may = ''; s.body.append(h('div', { class: 'house-may' }, glyph('level'))) } else { delete s.el.dataset.may; s.body.querySelector('.house-may')?.remove() }
      }
      const up = ups.get(s.id), main = up && gainOf(up.worth) > 0 ? giftsOf(up.worth)[0]! : null, says = main && signed(up!.worth![main]), text = up ? `${up.level} ${says ?? ''}`.trim() : '', lead = !!up?.best
      if ((s.el.dataset.up ?? '') === text && (s.el.dataset.best !== undefined) === lead) continue
      if (up) s.el.dataset.up = text; else delete s.el.dataset.up
      if (lead) s.el.dataset.best = ''; else delete s.el.dataset.best
      s.body.querySelector('.house-up')?.remove()
      if (up) s.body.append(h('div', { class: 'house-up' }, glyph('level'), lead && 'Улучшить', main && h('b', null, says, glyph(SIGN[main]))))
      this.stale = true
    }
    this.stage.invalidate()
  }

  /** Чья табличка под мышью, из этих зданий. Слово «Улучшить» выглядит как цель, и карту отпускают прямо на него. */
  under(x: number, y: number, ids: readonly number[]): number | null {
    return ids.find((id) => { const s = this.signs.get(id); return !!s && [s.body, s.body.querySelector('.house-up')].some((el) => { const r = el?.getBoundingClientRect(); return !!r?.width && x > r.left && x < r.right && y > r.top && y < r.bottom }) }) ?? null
  }

  // ───────── Ход ─────────

  /** Кубики поехали или доехали. Табличка казны растёт вместе с суммой, и соседние расступаются дальше. */
  launch(on: boolean) {
    this.busy = on
    this.root.classList.toggle('riding', on)
    this.root.classList.toggle('circling', on && !!this.run && !!landDef(this.run.land).ring)
    this.stale = true
    const board = document.querySelector('.scales-board')
    if (on && board) this.grows.observe(board); else this.grows.disconnect()
    this.stage.invalidate()
  }
  private readonly grows = new ResizeObserver(() => { this.stale = true })

  /** Дом сработал: табличка подпрыгивает, вспыхивает и она сама, и камень того касания, где сейчас кубик. `power` ноль: без прыжка. */
  hit(id: number, cell: Cell, power = 1) {
    const s = this.signs.get(id), now = performance.now(), pace = Math.max(0.5, this.stage.speed)
    if (!s || !this.run) return
    // В толпе дом срабатывает чаще, чем успевает упасть: новый прыжок ждёт, пока кончится взлёт прошлого.
    const early = now - s.hit < 90 / pace
    const lamps = touching(this.run, this.run.board, s), at = lamps.findIndex((c) => same(c, cell)), lamp = at < 0 ? lamps.length - 1 : at
    // Сам камень не трогаем: искра на готовом слое вспыхивает поверх него, и табличку не приходится рисовать заново.
    if (lamp >= 0 && (!early || power === 1)) {
      s.spark.style.translate = `${((lamp - (lamps.length - 1) / 2) * STONE).toFixed(2)}em 0`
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

  /** Сколько звёзд итога принёс каждый дом. Числа выскакивают одно за другим, по дому за кадр, от ворот к казне. */
  earn(run: RunState, shares: ReadonlyMap<number, number>) {
    const gains = new Map<number, number>(), queue = [...this.signs.values()].sort((a, b) => a.cell[0] - b.cell[0] || a.cell[1] - b.cell[1]).map((s) => s.id)
    const mine = (this.earned = { of: markOf(run), gains })
    this.stage.animate(() => {
      const id = queue.shift(), s = id === undefined ? undefined : this.signs.get(id)
      if (this.earned !== mine) return false
      if (s) { gains.set(s.id, shares.get(s.id) ?? 0); this.pay(s, gains.get(s.id)!, true) }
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
    const plate = h('div', { class: 'house-plate' }), dots = h('span', { class: 'house-dots' }), laps = h('b'), gain = h('b', { class: 'house-gain' }), spark = h('i', { class: 'house-spark' })
    const body = h('div', { class: 'house-body' }, plate, h('div', { class: 'house-row' }, dots, h('span', { class: 'house-laps' }, glyph('repeat'), laps), gain, spark)), seat = h('div', { class: 'house-seat' }, body), el = h('div', { class: 'house-sign' }, seat)
    const s: Sign = { id: b.id, def: b.def, level: b.level, cell: b.cell, at: new THREE.Vector3(), el, seat, body, plate, says: '', dots, spark, laps, gain, paid: '', size: { w: 0, h: 0 }, shift: { x: 0, y: 0 }, lights: '', moved: '', placed: false, hit: 0, jump: null }
    if (!needsRoad(b.def)) { dots.remove(); spark.remove() }
    this.root.append(el)
    return s
  }
  /** Написать, что дом даёт на своём месте. `grown`: каким он станет с картой из руки. `echo`: кого он повторяет. */
  private write(s: Sign, def: BuildingDef, level: Level, grown = false, echo?: readonly string[]) {
    const marks = marksOf(def.id, this.run), says = plateMark(def, level, echo) + marks
    if (s.says === says) return
    s.says = says
    if (!grown) s.level = level
    const sheet = badge(def, level)
    sheet.prepend(rank(level))
    if (echo) sheet.append(...(echo.length ? echo.map((id) => figure(id, 'house-echo')) : [h('i', { class: 'house-echo none' })]))
    // У игрока деревянный кубик: огонь горит и на табличке, иначе не понять, где он сгорит.
    if (marks.length) sheet.append(h('span', { class: 'house-marks' }, marks.map((m) => glyph(m))))
    s.plate.replaceChildren(sheet, ...(grown ? [glyph('level', 'house-rise')] : []), h('i', { class: 'house-flash' }))
    this.stale = true
  }

  /** Камни дороги: один на касание. Ни одного касания: тёмный, дом молчит. `was`: сколько их сейчас, пока идёт примерка. */
  private light(s: Sign, now: number, was = now) {
    if (!needsRoad(s.def)) return
    const mark = `${now}/${was}`
    if (s.lights === mark) return
    s.lights = mark
    s.dots.replaceChildren(...stones(now, was))
    this.stale = true
  }

  /** Вклад дома под табличкой. Ноль пишем, только если кубики ехали мимо, а дом промолчал: без касаний об этом говорит тёмный камень, а монета и клетки это тоже прибавка. */
  private pay(s: Sign, gain: number | null, pop: boolean) {
    const idle = gain === 0 && !!this.run && !this.run.lastActs[s.id] && needsRoad(s.def) && touchesOf(this.run.board, s.cell).length > 0, text = gain === null || (gain === 0 && !idle) ? '' : num(gain)
    if (s.paid === text) return
    s.paid = text
    s.gain.replaceChildren(...(text ? [text, glyph('points')] : []))
    s.gain.className = `house-gain${gain === 0 ? ' none' : ''}`
    this.stale = true
    if (pop && text) s.gain.animate([{ scale: 0.2, opacity: 0 }, { scale: 1.35, opacity: 1, offset: 0.55 }, { scale: 1 }], { duration: 300, easing: 'cubic-bezier(.2,.8,.4,1)' })
  }

  // ───────── Место на экране ─────────

  /** После кадра: таблички едут за камерой. */
  private follow() {
    if (!this.signs.size && !this.stars.size && !this.ghost) return
    this.arrange()
    // Камера стоит, дома на местах: таблички уже там, где нужно.
    const { camera } = this.stage
    if (!this.fresh && this.seen.equals(camera.matrixWorldInverse)) return
    this.fresh = false
    this.seen.copy(camera.matrixWorldInverse)
    this.taken.length = 0
    for (const s of this.signs.values()) this.move(s)
    for (const t of this.stars.values()) this.move(t)
    if (this.ghost) this.move(this.ghost)
  }
  /** Места пересчитаны, но таблички на них ещё не стоят. */
  private fresh = false
  /** Город, окно или числа сменились: найти табличкам новые места. Дом ещё падает с неба: его табличка ждёт. */
  private arrange() {
    for (const s of this.signs.values()) {
      const house = this.city.houses.get(s.id)
      if (!house) continue
      if (house.home !== s.placed) { s.placed = house.home; s.el.classList.toggle('placed', house.home); this.stale = true }
      if (!house.home || this.stale) this.city.roof(house, s.at)
      if (!house.home) this.fresh = true
    }
    if (this.stale) { this.posed(() => this.settle()); this.fresh = true }
  }
  /** Где встанут таблички, на которые игрок сейчас смотрит: дом в руке, дома, у которых что-то меняется или которые зовут к себе. Листок у мыши их обходит. */
  vivid(): Box[] {
    this.arrange()
    return [...this.signs.values(), ...(this.ghost ? [this.ghost] : [])].filter((s) => s === this.ghost || (s.placed && (s.el.classList.contains('live') || s.el.dataset.up !== undefined))).map((s) => this.box(s))
  }
  private box(s: Tag, p = this.stage.project(s.at)): Box { const h = s.size.h * this.size; return { x: p.x + s.shift.x, y: p.y + s.shift.y - h / 2, w: s.size.w * this.size, h } }
  private readonly seen = new THREE.Matrix4()
  private move(s: Tag) {
    const p = this.stage.project(s.at), move = `${Math.round(p.x)}px ${Math.round(p.y)}px`
    if (move !== s.moved) s.el.style.translate = s.moved = move
    if (s.placed) this.taken.push(this.box(s, p))
  }

  /** Расставить заново: сменился город, окно или числа. */
  private settle() {
    this.stale = false
    const houses = [...this.signs.values()].filter((s) => s.placed), list: Tag[] = [...houses, ...[...this.stars.values()].filter((t) => t.placed)], { ground } = this
    if (!ground) return
    // Меряем при нынешнем размере и приводим к полному: ширина растёт вместе со шрифтом.
    for (const s of [...list, ...(this.ghost ? [this.ghost] : [])]) {
      // Шеврон и прибавка стоят над табличкой: им тоже нужно место, иначе у верхнего ряда они уйдут под полосу пути.
      const crown = s.body.querySelector<HTMLElement>('.house-may, .house-up')
      s.size = { w: Math.max(s.body.offsetWidth, crown?.offsetWidth ?? 0) / this.size, h: (s.body.offsetHeight + (crown?.offsetHeight ?? 0)) / this.size }
    }
    const notes = this.numbers.map((n): Box => { const p = this.stage.project(n.at); return { x: p.x, y: p.y - n.up, w: n.w, h: n.h } })
    const cell = Math.abs(this.stage.project(ground.at([1, 1])).x - this.stage.project(ground.at([0, 1])).x), points = list.map((s) => this.stage.project(s.at))
    const want = list.map((s, i): Box => { const p = points[i]!; return { x: p.x, y: p.y + (i < houses.length ? this.sink(p, s, notes, ground) : 0), ...s.size } })
    const walls = this.walls(ground), room = { roof: ROOF * this.rem, reach: STRAY * cell }, { size, shift } = spread(want, walls, { ...room, least: Math.max(0.6, 14 / (1.5 * this.rem)) })
    if (size !== this.size) { this.size = size; this.root.style.setProperty('--size', String(size)) }
    list.forEach((s, i) => { s.shift = { x: shift[i]!.x, y: shift[i]!.y + want[i]!.y - points[i]!.y }; this.seat(s) })
    const near = list.map((s, i): Box => ({ x: points[i]!.x + s.shift.x, y: points[i]!.y + s.shift.y - (s.size.h * size) / 2, w: s.size.w * size, h: s.size.h * size }))
    // Места не хватило: число под табличкой важнее её самой, пока в руке карта, и она уходит совсем.
    near.forEach((b, i) => list[i]!.el.classList.toggle('under', notes.some((n) => covers(b, n)) || (i >= houses.length && this.numbers.some((n) => same(n.cell, list[i]!.cell)))))
    if (!this.ghost) return
    // Призрак сторонится соседей сам: чужие таблички от движения мыши не прыгают. Число соседней клетки он не закрывает, а садится ниже, на сам дом.
    const g = this.ghost, p = this.stage.project(g.at), low = this.sink(p, g, notes, ground), own: Box = { x: p.x, y: p.y + low, w: g.size.w * size, h: g.size.h * size }
    const seen = near.filter((_, i) => !list[i]!.el.classList.contains('under') && list[i]!.el.classList.contains('live'))
    const [by] = spread([own], [...walls, ...seen, ...notes], { ...room, least: 1 }).shift
    g.shift = { x: by!.x, y: by!.y + low }
    this.seat(g)
  }
  private seat(s: Tag) { s.seat.style.translate = `${Math.round(s.shift.x)}px ${Math.round(s.shift.y)}px` }
  /**
   * На сколько пикселей ниже крыши стоит низ таблички. Обычно она висит над крышей, а закрыла число на клетке за домом: спускается под него, но не ниже порога своего дома.
   * Сразу за домом стоит другой дом или лежит звезда: табличка над крышей закрыла бы их. Тогда она стоит под порогом, а если и впереди занято или едет дорога, то на самом фасаде.
   * Так в колонке домов таблички идут ровным шагом и крышу видно у каждого.
   */
  private sink({ x, y }: { x: number; y: number }, s: Tag, notes: readonly Box[], ground: Ground): number {
    const usual = (this.busy ? LOW : SINK) * this.rem, w = s.size.w * this.size, tall = s.size.h * this.size
    const hides = (low: number) => notes.filter((n) => Math.abs(n.x - x) < (n.w + w) / 2 && Math.abs(n.y - (y + low - tall / 2)) < (n.h + tall) / 2)
    const door = this.stage.project(ground.at(s.cell).add(DOOR)).y - y, [cx, cy] = s.cell
    if (this.stands([cx, cy - 1])) {
      const feet = door + tall + 2, front: Cell = [cx, cy + 1], { run } = this
      return !this.busy && run && ground.inside(front) && !this.stands(front) && !paved(run.board, front) && !hides(feet).length ? feet : Math.max(usual, door)
    }
    const hidden = hides(usual)
    if (!hidden.length) return usual
    return Math.min(Math.max(usual, door), Math.max(usual, ...hidden.map((n) => n.y + n.h / 2 + 4 + tall - y)))
  }
  /** Стоит ли на этой клетке дом, хотя бы из руки, или лежит звезда. */
  private stands(cell: Cell) { return this.stars.has(key(cell)) || (!!this.ghost && same(this.ghost.cell, cell)) || !!this.run?.board.buildings.some((b) => same(b.cell, cell)) }

  /** Чужие места: казна, её табличка, пока она считает, и подсказка «Выбери клетку» над верхним рядом. */
  private walls(ground: Ground): Box[] {
    const out: Box[] = []
    for (const [x, y] of ground.land.treasuries) {
      const c = ground.at([x + 1, y]), p = [[-0.5, 0], [0.5, 0], [-0.5, 1.7], [0.5, 1.7]].map(([dx, dy]) => this.stage.project(new THREE.Vector3(c.x + dx!, c.y + dy!, c.z)))
      const l = Math.min(...p.map((q) => q.x)), r = Math.max(...p.map((q) => q.x)), t = Math.min(...p.map((q) => q.y)), b = Math.max(...p.map((q) => q.y))
      out.push({ x: (l + r) / 2, y: (t + b) / 2, w: r - l, h: b - t })
    }
    // Надпись ещё выезжает сверху, поэтому берём место, где она остановится: по ширине она стоит серединой на своей точке.
    const call = document.querySelector<HTMLElement>('.aim-note.on')
    if (call?.offsetWidth) out.push({ x: call.offsetLeft, y: call.offsetTop + call.offsetHeight / 2, w: call.offsetWidth, h: call.offsetHeight })
    out.push(...this.others())
    const board = this.busy ? document.querySelector<HTMLElement>('.scales-board') : null
    if (board?.offsetWidth && this.scales) { const p = this.stage.project(this.scales), w = board.offsetWidth, tall = board.offsetHeight; out.push({ x: p.x, y: p.y - tall / 2, w, h: tall }) }
    return out
  }
}

const NOTHING: readonly Box[] = []
/** Передний край клетки дома. */
const DOOR = new THREE.Vector3(0, 0, 0.5)
/** Дальний край плиты: табличка звезды стоит за ней и саму звезду не закрывает. */
const BACK = new THREE.Vector3(0, 0, -0.42)
const paved = (board: Board, cell: Cell) => board.streets.some((x) => x.cells.some((c) => same(c, cell)))
/** Табличка заметно легла на число. Краешек не в счёт. */
const covers = (a: Box, b: Box) => (a.w + b.w) / 2 - Math.abs(a.x - b.x) > 3 && (a.h + b.h) / 2 - Math.abs(a.y - b.y) > 3
/** По этому видно, что табличку пора переписать. */
const plateMark = (def: BuildingDef, level: Level, echo?: readonly string[]) => level + JSON.stringify(def.effects) + (echo ? `>${echo}` : '')
/** Больше стольких рисунков у Дома эха не помещается. */
const ECHOES = 2
/** Кого повторяет Дом эха: коды этих зданий, пустой список, если перед ним никого нет. У остальных зданий ничего. */
function echoOf(run: RunState, board: Board): (b: Pick<Building, 'id' | 'def'>) => readonly string[] | undefined {
  let found: ReturnType<typeof repeated> | null = null
  return (b) => {
    if (!repeats(b.def)) return undefined
    const list = (found ??= repeated(board === run.board ? run : { ...run, board })).get(b.id) ?? []
    return [...new Set(list.flatMap((x) => board.buildings.find((y) => y.id === x.building)?.def ?? []))].slice(0, ECHOES)
  }
}
/** Ход, которому принадлежат числа: другой забег или следующий ход, и числа уже не о нём. */
const markOf = (run: RunState) => `${run.seed} ${run.lesson ?? ''} ${run.stats.launches}`
