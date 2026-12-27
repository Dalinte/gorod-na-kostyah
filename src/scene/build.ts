import * as THREE from 'three'
import type { App } from '../app/contract.ts'
import type { Action, Board, BuildPreview, Building, Cell, Command, NumKey, PlacedPiece, RunState, StreetId } from '../core/types.ts'
import { BUILDINGS, PIECES, REFUSALS } from '../content/index.ts'
import { h, num, plural } from '../ui/dom.ts'
import { icon } from '../ui/look.ts'
import { numAt } from '../ui/num.ts'
import { sayNo } from '../ui/pop.ts'
import { hideTip, showTip } from '../ui/tip.ts'
import type { City } from './city.ts'
import { DUST, MOTES } from './faces.ts'
import type { Fx } from './fx.ts'
import { Heat, type Spot } from './heat.ts'
import type { Label, Labels } from './labels.ts'
import { Marks, Trail } from './marks.ts'
import { ghostPaint, type Models } from './models.ts'
import { Bends, type Bend } from './bends.ts'
import { Paving, slabsOf } from './paving.ts'
import { between, EAST, higher, key, lineOf, NORTH, same, SOUTH, step, STEP, tilesOf, WEST, type Dir, type Ground } from './path.ts'
import { Picker, type Stage } from './stage.ts'

const YES = '#7fe3d4', NO = '#ff5a40', GOLD = '#ffd76a', PALE = '#ffe9c0'
const SIDES: readonly Dir[] = [NORTH, EAST, SOUTH, WEST]

interface Aim { cell: Cell; dx: number; dy: number; building: number | null }

/** Проезды мимо клетки: каждая соседняя клетка каждой улицы. На мосту улиц две, и проезда тоже два. */
const passesOf = (board: Pick<Board, 'streets'>, cell: Cell): Cell[] => {
  const near = SIDES.map((d) => key(step(cell, d)))
  return board.streets.flatMap((s) => s.cells.filter((c) => near.includes(key(c))))
}
/** Сколько снизу занимает интерфейс: лоток, коробка с картами и кнопки над ней, в rem. */
const BELOW = 20.4
/** Сколько миллисекунд после отпускания видно, что вышло. */
const STAY = 2400
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16

/** Кому без улицы нечего делать: остальные помогают соседям или слушают весь город. */
const needsStreet = (def: string) => !!BUILDINGS.find((b) => b.id === def)?.effects.some((e) => e.on === 'pass' || e.on === 'stall')
/** Что дом даст не в этом броске: гравировка останется на грани, а «каждый 8-й проезд» может ещё не наступить. */
function later(b: Building, quiet: boolean): string[] {
  const def = BUILDINGS.find((x) => x.id === b.def)!, out: string[] = [], num = (v: number | NumKey) => (typeof v === 'number' ? v : numAt(def.num, v, b.level))
  for (const e of def.effects) for (const x of ([] as Action[]).concat(e.do)) if (x.op === 'engrave' && !out.length) out.push(`Гравировка +${num(x.add)} останется на грани`)
  const nth = def.effects.find((e) => e.on === 'pass' && e.if?.nth !== undefined)?.if?.nth
  if (quiet && nth !== undefined && num(nth) > 1) out.push(`Сработает на ${num(nth)}-м проезде`)
  return out
}
/** Дома, мимо которых улица ездила и перестанет. */
function orphans(old: Board, next: Board, own: Cell | null): string[] {
  const left = next.buildings.filter((b) => (!own || !same(b.cell, own)) && needsStreet(b.def) && !passesOf(next, b.cell).length && old.buildings.some((o) => o.id === b.id && passesOf(old, o.cell).length))
  if (left.length > 2) return [`${left.length} ${plural(left.length, 'дом останется', 'дома останутся', 'домов останутся')} без улицы`]
  return left.map((b) => { const name = BUILDINGS.find((x) => x.id === b.def)!.name; return `${name} ${/^\S+(ые|ие)\s/.test(name) ? 'останутся' : 'останется'} без улицы` })
}
/**
 * Что не даёт улице обойти клетку `at`. До неё и после неё улица может пройти по свободной земле.
 * Мешают занятые клетки, которые касаются обеих этих частей: убери любую, и улица пройдёт. Дальние не называем.
 */
function walls(board: Board, ground: Ground, at: Cell): Cell[] {
  const street = board.streets.find((s) => s.cells.some((c) => same(c, at)))
  if (!street) return []
  const line = lineOf(street), k = line.findIndex((c) => same(c, at)), bridges = new Set(board.pieces.filter((p) => p.def === 'bridge').map((p) => key(p.cell)))
  const paved = new Set(board.streets.flatMap((s) => s.cells.map(key))), houses = new Set(board.buildings.map((b) => key(b.cell)))
  const near = (c: Cell) => SIDES.map((d) => step(c, d)).filter((n) => ground.inside(n))
  const open = (c: Cell) => (ground.land.map[c[1]]![c[0]] === '.' || bridges.has(key(c))) && !houses.has(key(c)) && !paved.has(key(c))
  /** Куда дойдёт эта часть улицы по свободным клеткам. */
  const reach = (part: readonly Cell[]) => {
    const seen = new Set(part.map(key)), queue = [...part]
    for (let c = queue.pop(); c; c = queue.pop()) for (const n of near(c)) if (!seen.has(key(n)) && open(n)) { seen.add(key(n)); queue.push(n) }
    return seen
  }
  const before = reach(line.slice(0, k)), after = reach(line.slice(k + 1)), far = (c: Cell) => Math.abs(c[0] - at[0]) + Math.abs(c[1] - at[1])
  const [w, tall] = ground.land.size, all = Array.from({ length: w * tall }, (_, i): Cell => [i % w, Math.floor(i / w)])
  const found = all.filter((c) => !same(c, at) && !open(c) && !paved.has(key(c)) && near(c).some((n) => before.has(key(n))) && near(c).some((n) => after.has(key(n)))).sort((a, b) => far(a) - far(b))
  return found.filter((c) => far(c) <= far(found[0]!) + 1).slice(0, 3)
}
const drives = (n: number) => `${n} ${plural(n, 'проезд', 'проезда', 'проездов')}`

/**
 * Рука игрока в городе: тянет улицу, ставит здания и детали, ведёт боковую улицу от указателя.
 * Ничего не решает сама: каждую примерку считает ядро, здесь её только показывают.
 */
export class Build {
  private readonly app: App
  private readonly stage: Stage
  private readonly models: Models
  private readonly city: City
  private readonly fx: Fx
  private readonly labels: Labels
  private readonly picker: Picker
  private readonly ray = new THREE.Raycaster()
  private readonly show = new THREE.Group()
  private readonly plan = h('div', { class: 'plan' })
  private readonly same: Paving
  private readonly fresh: Paving
  private readonly glow = ghostPaint(YES, 1)
  private readonly frames = new Marks('frame')
  private readonly dots = new Marks('dot')
  private readonly trail: Trail
  private readonly heat: Heat
  private readonly bends: Bends
  private readonly tags: Label[] = []
  /** Метки над домами, которые карта в руке может надстроить. */
  private readonly calls: Label[] = []
  private callsFor = ''
  private sway = 0

  /** Призрак здания или детали: плавно идёт за мышью и чуть парит. */
  private readonly phantom = { group: new THREE.Group(), paint: ghostPaint(YES, 0.8), name: '', to: new THREE.Vector3(), float: 0.05 }
  /** Проезды, по которым сейчас бегут огоньки от улицы к зданиям. */
  private passes: { from: THREE.Vector3; to: THREE.Vector3 }[] = []
  private spark = 0
  private turnOf = 0

  private ground: Ground | null = null
  private aim: Aim | null = null
  private mouse: PointerEvent | null = null
  private queued = false
  private alive = false
  private drag: { street: StreetId; grab: Cell; moved: boolean } | null = null
  /** Клетка поставленного указателя: ждём, куда вести боковую улицу. */
  private sign: Cell | null = null
  private command: Command | null = null
  private last = ''

  constructor(app: App, stage: Stage, models: Models, city: City, fx: Fx, labels: Labels, overlay: HTMLElement) {
    this.app = app; this.stage = stage; this.models = models; this.city = city; this.fx = fx; this.labels = labels
    this.picker = new Picker(stage)
    this.trail = new Trail(stage)
    this.heat = new Heat(stage)
    this.bends = new Bends(app)
    this.glow.emissiveIntensity = 0.12
    this.same = new Paving(models)
    this.fresh = new Paving(models, stoneGlow(), 0.13, 0.1)
    this.show.add(this.same.group, this.fresh.group, this.frames.mesh, this.dots.mesh, this.trail.mesh, this.heat.mesh, this.phantom.group)
    this.phantom.group.visible = false
    stage.scene.add(this.show)
    stage.breathe((dt) => this.breathe(dt))
    overlay.append(this.plan)
    const c = stage.canvas
    c.addEventListener('pointermove', (e) => this.later(e))
    c.addEventListener('pointerdown', (e) => this.down(e))
    c.addEventListener('pointerup', (e) => this.up(e))
    c.addEventListener('pointerleave', () => { this.mouse = null; if (!this.drag) { this.aim = null; this.update() } })
    c.addEventListener('contextmenu', (e) => { e.preventDefault(); this.cancel() })
    // Esc сначала опустошает руку и только потом открывает паузу.
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && (app.hand.kind !== 'empty' || this.drag)) { e.preventDefault(); this.cancel() } }, true)
    app.on('hand', () => { this.sign = null; this.drag = null; this.refresh() })
    app.on('state', () => { this.sign = null; this.drag = null; this.refresh() })
    app.on('busy', () => this.refresh())
    app.on('hover', (what) => city.glow(what && 'building' in what ? what.building : null))
  }

  enter(ground: Ground | null) { this.ground = ground; this.refresh() }

  private get open() { return this.looking && this.app.run!.phase === 'build' }
  /** Рассматривать здания можно и в лотке, и в лавке: строить только на стройке. */
  private get looking() { return !!this.ground && !this.app.busy && !!this.app.run }

  private later(e: PointerEvent) {
    this.mouse = e
    if (this.queued) return
    this.queued = true
    requestAnimationFrame(() => { this.queued = false; if (this.mouse) this.aim = this.at(this.mouse); this.update() })
  }
  private refresh() { this.last = ''; this.update() }

  private cancel() {
    this.drag = null
    if (this.sign) this.sign = null
    else this.app.hold({ kind: 'empty' })
    this.refresh()
  }

  private down(e: PointerEvent) {
    if (e.button !== 0) return
    if (!this.open) { this.late(e); return }
    this.mouse = e
    this.aim = this.at(e)
    if (this.app.hand.kind !== 'empty' || !this.aim || this.aim.building !== null) return
    const street = this.streetAt(this.aim.cell)
    if (!street) return
    this.drag = { street, grab: this.aim.cell, moved: false }
    this.stage.canvas.setPointerCapture(e.pointerId)
    this.refresh()
  }

  /** Кубики уже брошены, а игрок тянет улицу или щёлкает по дому. */
  private late(e: PointerEvent) {
    const a = this.looking && this.app.run!.phase === 'tray' ? this.at(e) : null
    if (!a) return
    const what = a.building !== null ? 'Дома' : this.pieceAt(a.cell) ? 'Детали' : this.streetAt(a.cell) ? 'Улицу' : null
    if (what) sayNo(`${what} меняют до броска.`)
  }

  private up(e: PointerEvent) {
    if (e.button !== 0 || !this.open) return
    this.mouse = e
    this.aim = this.at(e)
    this.last = ''
    this.update()
    if (this.drag) {
      const { grab, moved } = this.drag, command = this.command
      this.drag = null
      if (command) this.echo(() => this.app.send(command))
      // Щелчок без движения по лежащей детали берёт её в руку: переставлять детали можно бесплатно.
      else if (!moved && this.aim && same(this.aim.cell, grab)) this.lift(grab)
      // Отпустил там, куда улице не дойти: причина остаётся у мыши, а не пропадает вместе с листком.
      else if (moved) sayNo(this.why(grab, this.aim?.cell ?? null))
      this.refresh()
      return
    }
    const hand = this.app.hand
    if (hand.kind === 'empty') { if (this.aim?.building != null) this.app.pick(this.aim.building); return }
    if (hand.kind === 'piece' && this.isSign(hand.piece) && !this.sign) {
      if (!this.aim) return
      if (this.streetAt(this.aim.cell) && this.app.preview({ type: 'layPiece', piece: hand.piece, at: this.aim.cell }).ok) {
        this.sign = this.aim.cell
        this.fx.burst(DUST, 4, this.ground!.at(this.sign, 0.06))
        this.refresh()
      } else this.app.send({ type: 'layPiece', piece: hand.piece, at: this.aim.cell })
      return
    }
    // Нельзя тоже отправляем: отказ звучит и показан у курсора интерфейсом, поэтому свой листок убираем.
    if (this.command && !this.echo(() => this.app.send(this.command!))) this.plan.classList.remove('on')
  }

  /** Команда принята: копия листка и числа над домами остаются ещё на две секунды, чтобы было видно, что вышло. */
  private echo(send: () => boolean): boolean {
    const copy = this.plan.classList.contains('on') && this.plan.dataset.ok === 'true' ? (this.plan.cloneNode(true) as HTMLElement) : null, tags = copy ? this.tags.splice(0) : []
    this.forget()
    if (!send()) { for (const t of tags) this.labels.drop(t); return false }
    if (copy) {
      this.plan.after(copy)
      copy.classList.add('stay')
      this.stays = { copy, tags, timer: window.setTimeout(() => this.forget(), STAY) }
    }
    return true
  }
  private stays: { copy: HTMLElement; tags: Label[]; timer: number } | null = null
  /** Игрок взялся за новое дело: итог прошлого больше не нужен. */
  private forget() {
    if (!this.stays) return
    clearTimeout(this.stays.timer)
    this.stays.copy.remove()
    for (const t of this.stays.tags) this.labels.drop(t)
    this.stays = null
    this.stage.invalidate()
  }

  /** Почему улицу не дотянуть до этой клетки. `to` null: мышь за краем города. */
  private why(grab: Cell, to: Cell | null): string {
    if (this.isEnd(grab)) return 'Концы улицы закреплены у ворот и казны.'
    const ground = to && this.ground!.land.map[to[1]]?.[to[0]]
    if (!ground) return 'За край города улица не выйдет.'
    if (this.streetAt(to)) return 'Здесь улица уже идёт.'
    if (ground === '~') return REFUSALS.needsBridge
    if (ground !== '.' || this.app.run!.board.buildings.some((b) => same(b.cell, to))) return REFUSALS.cellTaken
    return 'Сюда улица не дотянется: рядом занято.'
  }

  private lift(cell: Cell) {
    const piece = this.pieceAt(cell)
    if (!piece || piece.fixed) return
    hideTip(this)
    if (this.app.send({ type: 'liftPiece', at: cell })) this.app.hold({ kind: 'piece', piece: piece.def })
  }

  private isSign = (piece: string) => !!PIECES.find((p) => p.id === piece)?.sign
  private pieceAt(cell: Cell): PlacedPiece | undefined { return this.app.run?.board.pieces.find((p) => same(p.cell, cell)) }

  // ───────── Что под мышью ─────────

  private at(e: PointerEvent): Aim | null {
    const g = this.ground
    if (!g) return null
    const r = this.stage.canvas.getBoundingClientRect()
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.stage.camera)
    // С пустой рукой наводимся на само здание, а не на клетку за его крышей.
    if (this.app.hand.kind === 'empty' && !this.drag) {
      const hit = this.picker.at(e, [...this.city.houses.values()].map((x) => x.group))
      for (let o = hit?.object ?? null; o; o = o.parent) for (const x of this.city.houses.values()) if (x.group === o) return { cell: x.cell, dx: 0, dy: 0, building: x.id }
    }
    const p = new THREE.Vector3()
    for (const level of [2, 1, 0]) {
      if (!this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -level * STEP), p)) continue
      const cell: Cell = [Math.round(p.x), Math.round(p.z)]
      if (g.inside(cell) && g.level(cell) === level) return { cell, dx: p.x - cell[0], dy: p.z - cell[1], building: null }
    }
    return null
  }

  private streetAt(cell: Cell): StreetId | null {
    return this.app.run?.board.streets.find((s) => s.cells.some((c) => same(c, cell)))?.id ?? null
  }
  /** Концы улицы закреплены у ворот и казны. */
  private isEnd(cell: Cell) { const s = this.app.run?.board.streets.find((x) => !x.from && x.cells.some((c) => same(c, cell))); return !!s && (same(s.cells[0]!, cell) || (!s.into && same(s.cells.at(-1)!, cell))) }

  /** С какой стороны от направления улицы стоит мышь: туда улица и обойдёт здание. */
  private side(a: Aim): 'left' | 'right' {
    const s = this.app.run!.board.streets.find((x) => x.cells.some((c) => same(c, a.cell)))
    if (!s) return 'left'
    const i = s.cells.findIndex((c) => same(c, a.cell)), before = s.cells[i - 1] ?? s.from ?? step(a.cell, WEST), after = s.cells[i + 1] ?? s.into ?? step(a.cell, EAST)
    const d = between(before, after)
    return a.dx * d[1] - a.dy * d[0] >= 0 ? 'left' : 'right'
  }

  /** Дом на улице: обходим его со стороны мыши, а если там занято, то с другой. Отказ остаётся, когда не проходит ни одна. */
  private around(a: Aim, make: (side: 'left' | 'right') => Command): Command {
    const side = this.side(a), first = make(side)
    if (!this.streetAt(a.cell) || this.app.preview(first).ok) return first
    const second = make(side === 'left' ? 'right' : 'left')
    return this.app.preview(second).ok ? second : first
  }

  private wish(): Command | null {
    const a = this.aim, hand = this.app.hand, run = this.app.run!
    if (this.drag) {
      if (!a || same(a.cell, this.drag.grab)) return null
      const { street, grab } = this.drag, cells = this.app.bend(street, grab, a.cell), old = run.board.streets.find((x) => x.id === street)!.cells
      // Линия вышла та же самая: это не перестройка, а отказ.
      return cells && !(cells.length === old.length && cells.every((c, i) => same(c, old[i]!))) ? { type: 'pave', street, cells } : null
    }
    if (!a) return null
    switch (hand.kind) {
      case 'offer': return run.offers?.[hand.offer]?.kind === 'building' ? this.around(a, (side) => ({ type: 'take', offer: hand.offer, at: a.cell, side })) : null
      case 'building': return this.around(a, (side) => ({ type: 'moveBuilding', building: hand.building, to: a.cell, side }))
      case 'piece': {
        if (!this.sign) return { type: 'layPiece', piece: hand.piece, at: a.cell }
        if (same(a.cell, this.sign) || !this.streetAt(a.cell)) return null
        const cells = this.app.sideStreet(this.sign, a.cell)
        return cells && { type: 'layPiece', piece: hand.piece, at: this.sign, branch: { cells, into: a.cell } }
      }
      default: return null
    }
  }

  // ───────── Показ ─────────

  private update() {
    const canvas = this.stage.canvas
    if (!this.looking) {
      if (this.last !== 'closed') { this.last = 'closed'; this.clear(); this.forget(); this.heat.hide(); this.beckon(); this.phantom.group.visible = false; canvas.style.cursor = ''; this.hovered(null) }
      return
    }
    const hand = this.app.hand, a = this.aim
    if (this.drag && this.mouse && !(a && same(a.cell, this.drag.grab))) this.drag.moved = true
    const mark = JSON.stringify([a?.cell, a?.building, a && this.streetAt(a.cell) ? this.side(a) : 0, hand, this.drag, this.sign])
    if (mark !== this.last) {
      this.last = mark
      this.clear()
      this.command = this.open ? this.wish() : null
      const idle = !this.open || (hand.kind === 'empty' && !this.drag)
      this.hovered(idle && a ? (a.building !== null ? { building: a.building } : { cell: a.cell }) : null)
      if (idle) this.point()
      else this.fit()
      if (idle || !a) this.phantom.group.visible = false
      this.warm()
      this.keep()
    }
    this.follow()
  }

  private hoverMark = ''
  private hovered(what: { building: number } | { cell: Cell } | null) {
    const mark = JSON.stringify(what)
    if (mark === this.hoverMark) return
    this.hoverMark = mark
    this.app.hover(what)
  }

  // ───────── Тепло мест ─────────

  /** Осветить клетки, куда можно положить то, что в руке, или куда дотянется улица. Прогноз скрыт или броска ещё не было: светятся одинаково. */
  private warm() {
    const { hand, run } = this.app
    this.beckon()
    const weigh = !this.fog && !!run?.stats.launches
    if (!this.open || !run) { this.heat.hide(); return }
    if (hand.kind === 'empty') { this.stretch(run, weigh); return }
    this.heat.show(run, JSON.stringify([hand, this.sign, weigh]), weigh, () => this.places(run, weigh))
    this.heat.under(this.aim?.cell ?? null)
  }
  /** Куда дотянется улица: клетка под мышью, захваченная клетка или та, о которой говорит подсказка. */
  private stretch(run: RunState, weigh: boolean) {
    const a = this.aim, over = a && a.building === null && !this.isEnd(a.cell) ? this.streetAt(a.cell) : null
    const from = this.drag ? { street: this.drag.street, grab: this.drag.grab } : over ? { street: over, grab: a!.cell } : this.shown
    if (!from || this.isEnd(from.grab)) { this.heat.hide(); return }
    this.heat.show(run, 'изгиб ' + from.street + key(from.grab) + weigh, weigh, () => this.reach(run, from.street, from.grab))
    if (from === this.shown) this.frames.add(this.ground!.at(from.grab, 0.1), GOLD, 0.9)
    // Пока улицу не взяли, свет спокойнее: игрок ещё только смотрит.
    this.heat.under(this.drag ? a?.cell ?? null : from.grab, this.drag && a && !same(a.cell, this.drag.grab) ? 0.6 : this.drag || !over ? 1 : 0.75)
  }
  private reach(run: RunState, street: StreetId, grab: Cell): Spot[] {
    const g = this.ground!
    return this.free(run).filter((c) => !same(c, grab)).map((cell) => ({ cell, at: g.at(cell, 0.035), sure: false, tries: [() => this.bends.gain(street, grab, cell)] }))
  }
  /** Свободные клетки: туда может прийти улица. */
  private free(run: RunState): Cell[] {
    const { map } = this.ground!.land, taken = new Set([...run.board.buildings.map((b) => key(b.cell)), ...run.board.streets.flatMap((s) => s.cells.map(key))])
    return map.flatMap((row, y) => [...row].flatMap((c, x) => (c === '.' && !taken.has(x + ',' + y) ? [[x, y] as Cell] : [])))
  }

  /** Изгиб, который показывает подсказка обучения. */
  private shown: Bend | null = null
  private asked = 0
  private asks = 0
  /**
   * Клетка, за которую выгоднее всего потянуть улицу. null: такого изгиба нет, он ещё считается или рука занята.
   * Подсказка на экране спрашивает место каждый кадр. По этому сцена и узнаёт о ней: светит, куда тянуть.
   */
  bend(end: 'grab' | 'to' = 'grab'): Cell | null {
    const run = this.app.run
    if (!run || !this.open || this.app.hand.kind !== 'empty' || this.fog || !run.stats.launches) return null
    const best = this.bends.best(this.free(run)), now = performance.now()
    this.asks = now - this.asked < 120 ? this.asks + 1 : 0
    this.asked = now
    if (best && this.asks > 1 && this.shown !== best) { this.shown = best; this.refresh() }
    return best?.[end] ?? null
  }
  private get fog() { return this.app.rules().hideForecast > 0 }

  /** Такой же дом уже стоит: он светится весь, и над крышей стоит уровень, до которого он вырастет. */
  private beckon() {
    const { hand, run } = this.app, offer = this.open && hand.kind === 'offer' ? run!.offers?.[hand.offer] : undefined
    const twins = offer?.kind === 'building' ? run!.board.buildings.filter((b) => b.def === offer.def && b.level < 3) : [], mark = twins.map((b) => `${b.id}:${b.level}+${offer?.kind === 'building' ? offer.level : 0}`).join()
    if (mark === this.callsFor) return
    this.callsFor = mark
    for (const c of this.calls.splice(0)) this.labels.drop(c)
    this.sway = 0
    this.city.beckon(new Set(twins.map((b) => b.id)))
    for (const b of twins) {
      const l = this.labels.hang(2.1, '#ffdf8a', 70)
      l.at.copy(this.roof(b.cell)); l.text = `${Math.min(3, b.level + (offer as { level: number }).level)}-й уровень`; l.lift = 0.55; l.bump = 0.4
      this.calls.push(l)
    }
  }

  /** Все места для предмета в руке и чем проверить каждое. Считает их ядро, порядок и порции держит Heat. */
  private places(run: RunState, weigh: boolean): Spot[] {
    const g = this.ground!, { hand } = this.app, out: Spot[] = [], { board } = run, { tiles } = tilesOf(board), paved = board.streets.flatMap((s) => s.cells)
    const gain = (command: Command) => { const p = this.app.preview(command); return p.ok ? p.after - p.before : null }
    const add = (cell: Cell, sure: boolean, tries: Spot['tries'], house = false) => {
      const road = tiles.get(key(cell)), up = road?.arms.filter((d) => higher(g, cell, d)) ?? []
      out.push({ cell, at: g.at(cell, road ? 0.1 : 0.035), rise: up.length === 1 ? up[0] : undefined, house, sure, tries })
    }
    const joints = new Set(board.streets.flatMap((s) => [s.from, s.into]).filter((c) => !!c).map((c) => key(c)))
    const offer = hand.kind === 'offer' ? run.offers?.[hand.offer] : undefined
    for (let y = 0; y < g.land.size[1]; y++) for (let x = 0; x < g.land.size[0]; x++) {
      const cell: Cell = [x, y], street = paved.some((c) => same(c, cell)), house = board.buildings.find((b) => same(b.cell, cell))
      if (hand.kind === 'offer' || hand.kind === 'building') {
        if (hand.kind === 'offer' && offer?.kind !== 'building') return []
        const put = (side: 'left' | 'right') => () => gain(hand.kind === 'offer' ? { type: 'take', offer: hand.offer, at: cell, side } : { type: 'moveBuilding', building: hand.building, to: cell, side })
        // Такое же здание можно надстроить. На улице дом встаёт с любой стороны, где пройдёт дорога.
        if (house) { if (offer?.kind === 'building' && offer.def === house.def && house.level < 3) add(cell, true, [put('left')], true) }
        // Обойдёт ли улица дом на этой клетке, знает только ядро. Поэтому клетка загорается после примерки, а не обещает лишнего.
        else if (street) { if (!this.isEnd(cell) && !this.pieceAt(cell) && !joints.has(key(cell))) add(cell, false, [put('left'), put('right')]) }
        else if (g.land.map[y]![x] === '.') add(cell, true, [put('left')])
      } else if (hand.kind === 'piece') {
        const { piece } = hand, branch = (from: Cell, into: Cell) => () => {
          const cells = this.app.sideStreet(from, into)
          return cells && gain({ type: 'layPiece', piece, at: from, branch: { cells, into } })
        }
        if (this.sign) { if (street && !same(cell, this.sign)) add(cell, true, [branch(this.sign, cell)]); continue }
        if (house || (!street && g.land.map[y]![x] !== '~')) continue
        // Указатель сам по себе ничего не меняет: его место стоит столько, сколько лучшая боковая улица отсюда.
        const roads = weigh && street && this.isSign(piece) ? paved.filter((c) => !same(c, cell)).map((c) => branch(cell, c)) : []
        add(cell, street, [() => gain({ type: 'layPiece', piece, at: cell }), ...roads])
      }
    }
    return out
  }

  /** Пустая рука: здание показывает свои проезды, улица просит потянуть её, деталь рассказывает о себе. */
  private point() {
    const a = this.aim, canvas = this.stage.canvas, run = this.app.run!, g = this.ground!
    hideTip(this)
    canvas.style.cursor = !a || !this.open ? '' : a.building !== null ? 'pointer' : this.streetAt(a.cell) ? 'grab' : ''
    if (!a) return
    if (a.building !== null) {
      const cells = passesOf(run.board, a.cell)
      this.touch(cells.map((cell) => ({ cell, at: a.cell })), true)
      // Над крышей висит карточка здания, поэтому число проездов стоит у порога.
      if (cells.length) this.tag(g.at(a.cell, 0.02).add(new THREE.Vector3(0, 0, 0.62)), drives(cells.length), GOLD, 1.55, -0.2)
      return
    }
    if (!this.streetAt(a.cell) || !this.open) return
    const piece = this.pieceAt(a.cell), def = piece && PIECES.find((p) => p.id === piece.def)
    if (def) {
      const p = this.stage.project(g.at(a.cell, 0.4))
      showTip({ title: def.name, text: def.text, foot: piece.fixed ? 'Этот мост стоял здесь всегда.' : 'Щёлкни, чтобы взять в руку. Потяни, чтобы изогнуть улицу.' }, { x: p.x, y: p.y }, this)
    }
    this.frames.add(g.at(a.cell, 0.1), this.isEnd(a.cell) ? PALE : GOLD, this.isEnd(a.cell) ? 0.35 : 0.9)
  }

  /** Примерка: призрак здания, новой улицы и всё, что от этого изменится. */
  private fit() {
    const a = this.aim, hand = this.app.hand, run = this.app.run!, canvas = this.stage.canvas, g = this.ground!
    canvas.style.cursor = this.drag ? 'grabbing' : 'pointer'
    if (hand.kind === 'building') this.city.fade(hand.building)
    if (this.sign) this.frames.add(g.at(this.sign, 0.1), GOLD, 1)
    if (!a) {
      if (this.drag?.moved) { canvas.style.cursor = 'not-allowed'; this.note(false, [this.why(this.drag.grab, null)]) }
      return
    }
    const command = this.command, p = command && this.app.preview(command), ok = !!p?.ok
    if (command && !ok) canvas.style.cursor = 'not-allowed'
    if (p?.board && JSON.stringify(p.board.streets) !== JSON.stringify(run.board.streets)) this.streets(run.board, p.board)
    const def = hand.kind === 'offer' ? run.offers?.[hand.offer] : hand.kind === 'building' ? run.board.buildings.find((b) => b.id === hand.building) : null
    if (def && 'def' in def) this.haunt(def.def, a.cell, ok)
    if (hand.kind === 'piece') this.haunt(hand.piece, this.sign ?? a.cell, ok || !!this.sign)
    if (hand.kind !== 'empty' && !this.sign) this.frames.add(g.at(a.cell, 0.1), ok ? YES : NO, ok ? 0.8 : 1.4)
    if (this.sign && !command) {
      const onStreet = !!this.streetAt(a.cell) && !same(a.cell, this.sign)
      if (onStreet) { canvas.style.cursor = 'not-allowed'; this.frames.add(g.at(a.cell, 0.1), NO, 1.2) }
      this.note(onStreet ? false : null, [onStreet ? 'Сюда боковая улица не пройдёт.' : 'Веди боковую улицу до любой клетки улицы.'])
    }
    if (this.drag && !command) {
      const stay = same(a.cell, this.drag.grab)
      this.frames.add(g.at(a.cell, 0.1), stay ? GOLD : NO, 1)
      if (stay) this.trail.draw(run.board.streets.filter((s) => s.id === this.drag!.street), g, '#e8c878', this.bridges(run.board))
      else { canvas.style.cursor = 'not-allowed'; this.note(false, [this.why(this.drag.grab, a.cell)]) }
    }
    if (!p) return
    const old = run.board.buildings.find((b) => same(b.cell, a.cell)), grown = old && p.board?.buildings.find((b) => b.id === old.id)
    const held = hand.kind === 'building' ? run.board.buildings.find((b) => b.id === hand.building) : undefined
    this.explain(p, run.board, run.stones, { level: grown && grown.level > old.level ? grown.level : 0, at: def ? a.cell : null, from: held?.cell ?? null })
    // Улице не обойти это место: показываем, что ей мешает.
    if (p.refusal === 'streetBroken') for (const c of walls(run.board, g, a.cell)) { this.frames.add(g.at(c, 0.1), NO, 1.4); this.tag(this.roof(c), 'мешает', '#ff7a5c', 1.7) }
    if (!p.ok || !p.board) return
    // Здание: огоньки с каждой соседней клетки улицы, а у соседей видно, сколько проездов прибыло и ушло.
    if (def) this.touch(passesOf(p.board, a.cell).map((cell) => ({ cell, at: a.cell })), true)
    this.compare(run.board, p.board, def ? a.cell : null)
  }

  /** Как изменилось число проездов у каждого здания: над ним видно «1 → 3». */
  private compare(old: Board, next: Board, own: Cell | null) {
    const links: { cell: Cell; at: Cell }[] = []
    for (const b of next.buildings) {
      if (own && same(b.cell, own)) continue
      const was = passesOf(old, b.cell), now = passesOf(next, b.cell)
      for (const cell of now) if (!was.some((c) => same(c, cell))) links.push({ cell, at: b.cell })
      if (was.length !== now.length) this.tag(this.roof(b.cell), `${was.length} → ${now.length}`, now.length > was.length ? '#a8f4e6' : now.length ? '#ffb59a' : '#ff6a50', now.length ? 1.9 : 2.3)
    }
    if (!own) this.touch(links, true)
  }

  /** Что изменит команда. Чего она не меняет, о том листок молчит. */
  private explain(p: BuildPreview, old: Board, stones: number, about: { level: number; at: Cell | null; from: Cell | null }) {
    if (!p.ok) { this.note(false, [REFUSALS[p.refusal ?? 'cellTaken']]); return }
    // Испытание «Туман»: прогноз не виден, поэтому ни очков, ни застрявших листок не называет.
    const spent = stones - p.stonesLeft, lines: (string | Node)[] = [], fog = this.fog
    if (p.before !== p.after && !fog) {
      lines.push(h('div', { class: 'plan-score ' + (p.after > p.before ? 'up' : 'down') }, num(p.before), h('i', null, '→'), h('b', null, num(p.after))))
      lines.push(h('div', { class: 'plan-row small' }, this.app.run!.stats.launches ? 'Прошлый бросок в новом городе' : 'Пробный бросок в новом городе'))
    }
    if (about.level) lines.push(h('div', { class: 'plan-row' }, 'Надстроит до ', h('b', null, `${about.level}-го`), ' уровня'))
    // Проезды: у здания в руке свои, у новой улицы общие по всему городу. Надстроенный дом стоит, где стоял.
    const from = about.from ?? (about.level ? about.at : null)
    const all = (board: Board) => board.buildings.reduce((n, b) => n + passesOf(board, b.cell).length, 0)
    const now = !p.board ? 0 : about.at ? passesOf(p.board, about.at).length : all(p.board), was = about.at ? (from ? passesOf(old, from).length : 0) : all(old)
    if (now !== was) lines.push(h('div', { class: 'plan-row' }, ...(was ? [`${was} →`] : []), h('b', null, String(now)), plural(now, 'проезд', 'проезда', 'проездов')))
    const own = about.at && p.board?.buildings.find((b) => same(b.cell, about.at!))
    if (own && now) for (const text of later(own, p.before === p.after)) lines.push(h('div', { class: 'plan-row' }, text))
    if (spent) lines.push(h('div', { class: 'plan-row' }, icon('stone'), h('b', null, (spent > 0 ? '−' : '+') + Math.abs(spent)), `останется ${p.stonesLeft}`))
    if (p.board) for (const text of orphans(old, p.board, about.at)) lines.push(h('div', { class: 'plan-row bad' }, text))
    if (p.stalled && !fog) lines.push(h('div', { class: 'plan-row bad' }, icon('boot'), `${p.stalled} ${plural(p.stalled, 'кубик застрянет', 'кубика застрянут', 'кубиков застрянут')}`))
    // Призрак без единого слова выглядит как поломка: говорим и о том, что толку не будет.
    if (own && !lines.length) lines.push(h('div', { class: 'plan-row' }, needsStreet(own.def) ? 'Улица далеко, здесь дом ничего не добавит' : 'Здесь дом ничего не добавит'))
    if (lines.length) this.note(true, lines)
  }

  /** Листок у мыши. `ok` null: просто подсказка. */
  private note(ok: boolean | null, lines: (string | Node)[]) {
    this.forget()
    this.plan.dataset.ok = String(ok)
    this.corner = -1
    this.plan.replaceChildren(...lines.map((l) => (typeof l === 'string' ? h('div', { class: 'plan-row' }, l) : l)))
    this.plan.classList.add('on')
  }
  private follow() {
    if (!this.mouse || !this.plan.classList.contains('on')) return
    if (this.corner < 0) { this.floor = this.lowest(); this.corner = this.clearest() }
    const [left, top] = this.stand(this.corner)
    this.plan.style.translate = `${Math.round(left)}px ${Math.round(top)}px`
  }
  /** Угол листка у мыши: 0 справа снизу, 1 слева снизу, 2 справа сверху, 3 слева сверху. −1: листок новый, выбрать заново. */
  private corner = -1
  /** Ниже этой черты листок не спускается: там кнопки коробки с картами. Смотрим, где они на самом деле. */
  private floor = Infinity
  private lowest() {
    const tools = document.querySelector('.box-tools'), top = tools?.checkVisibility() ? tools.getBoundingClientRect().top : 0
    return Math.min(innerHeight - BELOW * rem(), top > innerHeight / 2 ? top - 0.6 * rem() : Infinity)
  }
  /** Где окажется листок в этом углу. У края экрана он переходит на другую сторону мыши, у низа поднимается над надписями. */
  private stand(corner: number): [left: number, top: number] {
    const { clientX: x, clientY: y } = this.mouse!, w = this.plan.offsetWidth, tall = this.plan.offsetHeight, right = x + 26, left = x - 26 - w
    const top = corner < 2 ? y + 14 : y - 14 - tall
    return [corner % 2 ? (left < 8 ? right : left) : right + w > innerWidth - 8 ? left : right, Math.max(8, Math.min(this.floor - tall, top))]
  }
  /** Угол, где листок не ляжет на числа над домами и на надпись о месте: «3 → 0» важно увидеть до того, как поставишь. */
  private clearest(): number {
    const u = rem(), w = this.plan.offsetWidth, tall = this.plan.offsetHeight
    const signs = [...this.tags, ...this.calls].map((t) => { const p = this.stage.project(t.at), half = t.text.length * t.size * 0.27 * u, y = p.y - t.lift * u, tip = t.size * 0.45 * u; return { x: p.x - half, y: y - tip, r: p.x + half, b: y + tip } })
    const call = document.querySelector('.aim-note.on')?.getBoundingClientRect()
    if (call) signs.push({ x: call.left, y: call.top, r: call.right, b: call.bottom })
    const hidden = [0, 1, 2, 3].map((i) => { const [x, y] = this.stand(i); return signs.reduce((n, s) => n + Math.max(0, Math.min(x + w, s.r) - Math.max(x, s.x)) * Math.max(0, Math.min(y + tall, s.b) - Math.max(y, s.y)), 0) })
    return hidden.indexOf(Math.min(...hidden))
  }

  private clear() {
    this.frames.clear(); this.dots.clear(); this.trail.clear()
    this.same.group.visible = this.fresh.group.visible = false
    this.city.street.visible = true
    this.city.fade(null)
    this.plan.classList.remove('on')
    this.passes = []
    for (const t of this.tags) this.labels.drop(t)
    this.tags.length = 0
    this.stage.invalidate()
  }

  private bridges(board: Pick<Board, 'pieces'>) { return new Set(board.pieces.filter((p) => p.def === 'bridge').map((p) => key(p.cell))) }

  /** Новая улица: прежние камни лежат, изменённые светятся и встают один за другим, по всей дороге бегут стрелки. */
  private streets(old: Board, next: Board) {
    const print = (b: Board) => new Map([...tilesOf(b).tiles].map(([k, t]) => [k, t.arms.map((d) => d.join()).sort().join('|')]))
    const was = print(old), now = print(next), g = this.ground!
    const slabs = slabsOf(next, g), fresh = slabs.filter((t) => was.get(key(t.cell)) !== now.get(key(t.cell)))
    this.city.street.visible = false
    this.same.lay(slabs.filter((t) => !fresh.includes(t)))
    this.fresh.lay(fresh, 0.018)
    this.same.group.visible = this.fresh.group.visible = true
    // Где улица лежала раньше, остаётся бледный след.
    for (const [k, t] of tilesOf(old).tiles) if (!now.has(k)) this.frames.add(g.at(t.cell, 0.06), '#ff9a80', 0.3)
    const changed = next.streets.filter((s) => JSON.stringify(s) !== JSON.stringify(old.streets.find((o) => o.id === s.id)))
    this.trail.draw(changed, g, '#ffe48a', this.bridges(next))
  }

  /** Поставить призрак над клеткой: он долетит до неё сам. */
  private haunt(name: string, cell: Cell, ok: boolean) {
    const p = this.phantom, fresh = p.name !== name || !p.group.visible
    if (p.name !== name) {
      p.name = name
      p.group.clear()
      const o = this.models.has(name) ? this.models.house(name).body : this.models.make(name)
      o.traverse((m) => { if (m instanceof THREE.Mesh) { m.material = p.paint; m.castShadow = false; m.renderOrder = 11 } })
      p.group.add(o)
    }
    p.paint.color.set(ok ? YES : NO); p.paint.emissive.set(ok ? YES : NO); p.paint.opacity = ok ? 0.72 : 0.6
    p.to.copy(this.ground!.at(cell, 0.04))
    if (fresh) p.group.position.copy(p.to)
    p.group.visible = true
  }

  /** Точки на улице и бегущие от них огоньки: по одному на каждый проезд. */
  private touch(links: readonly { cell: Cell; at: Cell }[], dots: boolean) {
    const g = this.ground!
    for (const { cell, at } of links) {
      const from = g.at(cell, 0.1), to = g.at(at, 0.42)
      this.passes.push({ from, to })
      if (dots) this.dots.add(g.at(cell).lerp(g.at(at), 0.4).setY(g.at(cell).y + 0.13), GOLD, 1.5)
      this.frames.add(g.at(cell, 0.1), GOLD, 0.42)
    }
  }
  private roof(cell: Cell) { const house = [...this.city.houses.values()].find((x) => same(x.cell, cell)); return house ? this.city.roof(house, new THREE.Vector3()) : this.ground!.at(cell, 0.9) }
  private tag(at: THREE.Vector3, text: string, color: string, size: number, lift = 0.3) {
    const t = this.labels.hang(size, color, 50)
    t.at.copy(at); t.text = text; t.lift = lift; t.bump = 0.25
    this.tags.push(t)
  }

  /** Камни встают на место, призрак долетает до клетки: это быстрое движение, ему нужен каждый кадр. */
  private keep() {
    this.stage.invalidate()
    if (this.alive) return
    this.alive = true
    this.stage.animate((dt) => {
      const p = this.phantom, moving = this.same.update(dt), growing = this.fresh.update(dt)
      if (p.group.visible) p.group.position.lerp(p.to, 1 - Math.exp(-dt * 20))
      if (moving || growing || (p.group.visible && p.group.position.distanceToSquared(p.to) > 1e-5)) return true
      return (this.alive = false)
    })
  }

  private leading = 0
  /** Пока подсказка об изгибе на экране, от клетки улицы к лучшему месту бежит огонёк. */
  private lead(dt: number) {
    if (performance.now() - this.asked > 250) { this.shown = null; this.refresh(); return }
    if (this.drag || (this.leading -= dt) > 0) return
    this.leading = 0.42
    const g = this.ground!, { grab, to } = this.shown!
    for (let i = 0; i < 4; i++) this.fx.fly({ ...LEAD, size: LEAD.size * (1 - i * 0.2) }, g.at(grab, 0.12), g.at(to, 0.12), 0.35, i * 0.045, true)
  }

  /** Призрак парит, огоньки бегут от улицы к зданию: это фон, он идёт вполсилы и замирает вместе со сценой. */
  private breathe(dt: number) {
    // Метка над домом, который можно надстроить, покачивается в такт его свету.
    this.sway += dt
    for (const c of this.calls) c.lift = 0.55 + Math.sin(this.sway * 4.4) * 0.2
    if (this.shown) this.lead(dt)
    const p = this.phantom
    if (p.group.visible) { p.float += dt; p.group.children[0]!.position.y = 0.035 + Math.sin(p.float * 3.4) * 0.022 }
    if (!this.passes.length || (this.spark -= dt) > 0) return
    this.spark = Math.max(0.09, 0.5 / this.passes.length)
    const pass = this.passes[this.turnOf++ % this.passes.length]!
    this.fx.fly(RUNNER, pass.from, pass.to, 0.3, 0, true)
  }
}

/** Огонёк показывает, куда тянуть улицу: он крупнее тех, что бегут к домам. */
const LEAD = { ...MOTES, colors: ['#fff2c4', '#ffc24a'], size: 0.34, grow: 0.8, life: 0.75, around: 0, rise: 0.1 }
const RUNNER = { ...MOTES, colors: ['#ffe08a', '#fff4cc'], size: 0.17, grow: 0.7, life: 0.5, around: 0, rise: 0.1 }

/** Свежая мостовая: тот же камень, но подсвечен изнутри бирюзовым. */
function stoneGlow() {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive: '#2fd6c0', emissiveIntensity: 0.34, color: '#c8fff4' })
  m.name = 'fresh'
  return m
}
