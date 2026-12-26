import * as THREE from 'three'
import type { App } from '../app/contract.ts'
import type { Board, BuildPreview, Cell, Command, StreetId } from '../core/types.ts'
import { PIECES, REFUSALS } from '../content/index.ts'
import { h, num, plural } from '../ui/dom.ts'
import type { City } from './city.ts'
import { ghost, ghostPaint, type Models } from './models.ts'
import { Paving, slabsOf } from './paving.ts'
import { between, EAST, key, same, step, STEP, tilesOf, WEST, NORTH, SOUTH, type Dir, type Ground } from './path.ts'
import { Picker, type Stage } from './stage.ts'

const YES = '#7fe3d4', NO = '#e0563f', GOLD = '#ffd76a'

interface Aim { cell: Cell; dx: number; dy: number; building: number | null }

/**
 * Рука игрока в городе: тянет улицу, ставит здания и детали, ведёт боковую улицу от указателя.
 * Ничего не решает сама: каждую примерку считает ядро, здесь её только показывают.
 */
export class Build {
  private readonly app: App
  private readonly stage: Stage
  private readonly models: Models
  private readonly city: City
  private readonly picker: Picker
  private readonly ray = new THREE.Raycaster()
  private readonly show = new THREE.Group()
  private readonly plan = h('div', { class: 'plan' })
  private readonly same: Paving
  private readonly fresh: Paving
  private ground: Ground | null = null
  private aim: Aim | null = null
  private mouse: PointerEvent | null = null
  private queued = false
  private drag: { street: StreetId; grab: Cell } | null = null
  /** Клетка поставленного указателя: ждём, куда вести боковую улицу. */
  private sign: Cell | null = null
  private command: Command | null = null
  private last = ''

  constructor(app: App, stage: Stage, models: Models, city: City, overlay: HTMLElement) {
    this.app = app
    this.stage = stage
    this.models = models
    this.city = city
    this.picker = new Picker(stage)
    this.same = new Paving(models)
    this.fresh = new Paving(models, ghostPaint(YES, 0.85))
    stage.scene.add(this.show)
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
  }

  enter(ground: Ground | null) { this.ground = ground; this.refresh() }

  private get open() { return !!this.ground && !this.app.busy && this.app.run?.phase === 'build' }

  private later(e: PointerEvent) {
    this.mouse = e
    if (this.queued) return
    this.queued = true
    requestAnimationFrame(() => { this.queued = false; if (this.mouse) this.aim = this.at(this.mouse); this.update() })
  }
  private refresh() { this.last = ''; this.update() }

  private cancel() {
    this.drag = null
    if (this.sign) { this.sign = null; this.refresh() } else this.app.hold({ kind: 'empty' })
    this.refresh()
  }

  private down(e: PointerEvent) {
    if (e.button !== 0 || !this.open) return
    this.aim = this.at(e)
    if (this.app.hand.kind !== 'empty' || !this.aim || this.aim.building !== null) return
    const street = this.streetAt(this.aim.cell)
    if (!street) return
    this.drag = { street, grab: this.aim.cell }
    this.stage.canvas.setPointerCapture(e.pointerId)
    this.refresh()
  }

  private up(e: PointerEvent) {
    if (e.button !== 0 || !this.open) return
    this.aim = this.at(e)
    this.last = ''
    this.update()
    if (this.drag) {
      const command = this.command
      this.drag = null
      if (command) this.app.send(command)
      this.refresh()
      return
    }
    const hand = this.app.hand
    if (hand.kind === 'empty') { if (this.aim?.building != null) this.app.pick(this.aim.building); return }
    if (hand.kind === 'piece' && this.isSign(hand.piece) && !this.sign) {
      if (this.aim && this.streetAt(this.aim.cell)) { this.sign = this.aim.cell; this.refresh() }
      return
    }
    if (this.command) this.app.send(this.command)
  }

  private isSign = (piece: string) => !!PIECES.find((p) => p.id === piece)?.sign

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

  /** С какой стороны от направления улицы стоит мышь: туда улица и обойдёт здание. */
  private side(a: Aim): 'left' | 'right' {
    const s = this.app.run!.board.streets.find((x) => x.cells.some((c) => same(c, a.cell)))
    if (!s) return 'left'
    const i = s.cells.findIndex((c) => same(c, a.cell)), before = s.cells[i - 1] ?? s.from ?? step(a.cell, WEST), after = s.cells[i + 1] ?? s.into ?? step(a.cell, EAST)
    const d = between(before, after)
    return a.dx * d[1] - a.dy * d[0] >= 0 ? 'left' : 'right'
  }

  private wish(): Command | null {
    const a = this.aim, hand = this.app.hand, run = this.app.run!
    if (this.drag) {
      if (!a || same(a.cell, this.drag.grab)) return null
      const cells = this.app.bend(this.drag.street, this.drag.grab, a.cell)
      return cells && { type: 'pave', street: this.drag.street, cells }
    }
    if (!a) return null
    switch (hand.kind) {
      case 'offer': return run.offers?.[hand.offer]?.kind === 'building' ? { type: 'take', offer: hand.offer, at: a.cell, side: this.side(a) } : null
      case 'building': return { type: 'moveBuilding', building: hand.building, to: a.cell, side: this.side(a) }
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
    if (!this.open) { this.clear(); canvas.style.cursor = ''; return }
    const hand = this.app.hand, a = this.aim
    const mark = JSON.stringify([a?.cell, a?.building, a && Math.abs(a.dx) + Math.abs(a.dy) > 0 ? this.side(a) : 0, hand, this.drag, this.sign])
    if (mark !== this.last) {
      this.last = mark
      this.clear()
      this.command = this.wish()
      const idle = hand.kind === 'empty' && !this.drag
      this.app.hover(idle && a ? (a.building !== null ? { building: a.building } : { cell: a.cell }) : null)
      if (idle) this.point()
      else this.fit()
    }
    this.follow()
  }

  /** Пустая рука: здание показывает свои проезды, улица просит потянуть её. */
  private point() {
    const a = this.aim, canvas = this.stage.canvas, run = this.app.run!
    canvas.style.cursor = !a ? '' : a.building !== null ? 'pointer' : this.streetAt(a.cell) ? 'grab' : ''
    if (!a) return
    if (a.building !== null) {
      const n = this.touch(run.board, a.cell)
      if (n) this.note(true, [`${n} ${plural(n, 'проезд', 'проезда', 'проездов')}`])
    } else if (this.streetAt(a.cell)) this.square(a.cell, GOLD, 0.5)
    this.stage.invalidate()
  }

  /** Примерка: призрак здания, новой улицы и всё, что от этого изменится. */
  private fit() {
    const a = this.aim, hand = this.app.hand, run = this.app.run!, canvas = this.stage.canvas
    canvas.style.cursor = this.drag ? 'grabbing' : 'pointer'
    if (hand.kind === 'offer' || hand.kind === 'building') this.freeCells(run.board)
    if (this.sign) { this.square(this.sign, GOLD, 0.8); if (!this.command) this.note(true, ['Веди боковую улицу до любой клетки улицы']) }
    if (!a) return
    const command = this.command, p = command && this.app.preview(command), ok = !!p?.ok
    if (command && !ok) canvas.style.cursor = 'not-allowed'
    if (p?.board && JSON.stringify(p.board.streets) !== JSON.stringify(run.board.streets)) this.streets(run.board, p.board)
    const def = hand.kind === 'offer' ? run.offers?.[hand.offer] : hand.kind === 'building' ? run.board.buildings.find((b) => b.id === hand.building) : null
    if (def && 'def' in def) this.put(def.def, a.cell, ok, 0.7)
    if (hand.kind === 'piece') this.put(hand.piece, this.sign ?? a.cell, ok || !!this.sign, 0.75)
    if (hand.kind !== 'empty' && !this.sign) this.square(a.cell, ok ? YES : NO, 0.7)
    if (p) this.explain(p, run.stones)
    if (p?.board && def) this.touch(p.board, a.cell)
    else if (p?.board && this.drag) for (const t of p.touches) this.spark(t.cell, p.board.buildings.find((b) => b.id === t.building)?.cell)
    this.stage.invalidate()
  }

  private explain(p: BuildPreview, stones: number) {
    if (!p.ok) { this.note(false, [REFUSALS[p.refusal ?? 'cellTaken']]); return }
    const n = p.touches.length, spent = stones - p.stonesLeft, lines: (string | Node)[] = []
    lines.push(`${n} ${plural(n, 'проезд', 'проезда', 'проездов')}`)
    if (p.before !== p.after) lines.push(h('span', { class: p.after > p.before ? 'up' : 'down' }, `${num(p.before)} → `, h('b', null, num(p.after))))
    if (spent) lines.push(`${spent > 0 ? 'Возьмёт' : 'Вернёт'} ${Math.abs(spent)} ${plural(spent, 'булыжник', 'булыжника', 'булыжников')}, в запасе ${p.stonesLeft}`)
    if (p.stalled) lines.push(h('span', { class: 'down' }, `${p.stalled} ${plural(p.stalled, 'кубик застрянет', 'кубика застрянут', 'кубиков застрянут')}`))
    this.note(true, lines)
  }

  private note(ok: boolean, lines: (string | Node)[]) {
    this.plan.dataset.ok = String(ok)
    this.plan.replaceChildren(...lines.map((l) => (typeof l === 'string' ? h('span', null, l) : l)))
    this.plan.classList.add('on')
  }
  private follow() { if (this.mouse) this.plan.style.translate = `${this.mouse.clientX}px ${this.mouse.clientY}px` }

  private clear() {
    this.show.clear()
    this.city.street.visible = true
    this.plan.classList.remove('on')
    this.stage.invalidate()
  }

  /** Новая улица: прежние куски как есть, изменённые светятся. */
  private streets(old: Board, next: Board) {
    this.city.street.visible = false
    const print = (b: Board) => new Map([...tilesOf(b).tiles].map(([k, t]) => [k, t.arms.map((d) => d.join()).sort().join('|')]))
    const was = print(old), now = print(next)
    const slabs = slabsOf(next, this.ground!), fresh = slabs.filter((t) => was.get(key(t.cell)) !== now.get(key(t.cell)))
    this.same.lay(slabs.filter((t) => !fresh.includes(t)))
    this.fresh.lay(fresh)
    this.show.add(this.same.group, this.fresh.group)
  }

  private put(name: string, cell: Cell, ok: boolean, opacity: number) {
    const o = ghost(this.models.make(name), ok ? YES : NO, opacity)
    o.position.copy(this.ground!.at(cell, 0.02))
    this.show.add(o)
  }

  /** Искры между зданием и улицей: по одной на каждый проезд. */
  private touch(board: Board, cell: Cell): number {
    const cells = new Set(board.streets.flatMap((s) => s.cells.map(key)))
    const near = [NORTH, EAST, SOUTH, WEST].map((d: Dir) => step(cell, d)).filter((c) => cells.has(key(c)))
    for (const c of near) this.spark(c, cell)
    return near.length
  }
  private spark(street: Cell, house: Cell | undefined) {
    if (!house) return
    const o = new THREE.Mesh(sphere, light)
    o.position.copy(this.ground!.at(street)).lerp(this.ground!.at(house), 0.46)
    o.position.y += 0.16
    this.show.add(o)
  }

  private square(cell: Cell, color: string, opacity: number) {
    const o = new THREE.Mesh(frame, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }))
    o.position.copy(this.ground!.at(cell, 0.075))
    this.show.add(o)
  }
  private freeCells(board: Board) {
    const g = this.ground!, busy = new Set([...board.streets.flatMap((s) => s.cells.map(key)), ...board.buildings.map((b) => key(b.cell))])
    for (let y = 0; y < g.land.size[1]; y++) for (let x = 0; x < g.land.size[0]; x++) if (g.land.map[y]![x] === '.' && !busy.has(x + ',' + y)) this.square([x, y], '#fff2cf', 0.16)
  }
}

const sphere = new THREE.IcosahedronGeometry(0.07, 1), light = new THREE.MeshBasicMaterial({ color: GOLD })
/** Рамка клетки: квадрат со скруглёнными углами и вырезом внутри. */
const frame = (() => {
  const round = (s: number, r: number) => {
    const p = new THREE.Shape(), a = s / 2
    p.moveTo(-a + r, -a); p.lineTo(a - r, -a); p.quadraticCurveTo(a, -a, a, -a + r); p.lineTo(a, a - r); p.quadraticCurveTo(a, a, a - r, a)
    p.lineTo(-a + r, a); p.quadraticCurveTo(-a, a, -a, a - r); p.lineTo(-a, -a + r); p.quadraticCurveTo(-a, -a, -a + r, -a)
    return p
  }
  const outer = round(0.96, 0.14)
  outer.holes.push(round(0.84, 0.1))
  return new THREE.ShapeGeometry(outer).rotateX(-Math.PI / 2)
})()
