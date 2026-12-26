import * as THREE from 'three'
import type { Cell, GameEvent, LaunchEvent, Pips, RunState } from '../core/types.ts'
import { num } from '../ui/dom.ts'
import { hump, type City } from './city.ts'
import { DIE, DieView } from './die.ts'
import type { Labels } from './labels.ts'
import { ease, tween } from './motion.ts'
import { between, EAST, edge, flip, key, standing, step, WEST, type Dir, type Ground } from './path.ts'
import type { Stage } from './stage.ts'

/** Время запуска в секундах при скорости ×1. Езда сжимается, чтобы весь запуск укладывался в 8 секунд. */
const PACE = { tick: 0.19, act: 0.04, actMax: 0.17, lead: 0.35, ride: 5.9, combo: 0.5, step: 0.32, total: 0.75, settle: 0.45 }
/** Очки над каждым кубиком видны, пока кубиков не больше. */
const MANY = 14

interface Leg { a: THREE.Vector3; m: THREE.Vector3; b: THREE.Vector3; q: THREE.Quaternion; axis: THREE.Vector3 }
interface Rider {
  view: DieView
  pips: Pips
  points: number
  face: number
  cell: Cell
  pos: THREE.Vector3
  leg: Leg | null
  leaving: boolean
  hop: number
  tag: HTMLElement
  untag: () => void
}
type Move = Extract<LaunchEvent, { e: 'move' }>

/** Проигрывает журнал запуска: кубики катятся, здания отвечают, казна считает. */
export class Ride {
  private readonly stage: Stage
  private readonly city: City
  private readonly labels: Labels
  private finish: (() => void) | null = null
  private bridges = new Set<string>()

  constructor(stage: Stage, city: City, labels: Labels) {
    this.stage = stage
    this.city = city
    this.labels = labels
  }

  skip() { this.finish?.() }

  play(before: RunState, all: readonly GameEvent[], ground: Ground, tally: Tally, onBeat: (e: LaunchEvent, skipped: boolean) => void): Promise<void> {
    const events = all.filter((e): e is LaunchEvent => 't' in e)
    const road = events.filter((e) => !isCount(e)), count = events.filter(isCount)
    const group = new THREE.Group(), riders = new Map<number, Rider>()
    this.bridges = new Set(before.board.pieces.filter((p) => p.def === 'bridge').map((p) => key(p.cell)))
    this.stage.scene.add(group)
    tally.start(before)

    // Расписание: чем больше срабатываний в такте, тем он длиннее.
    const last = road.at(-1)?.t ?? 0, acts = new Array<number>(last + 2).fill(0)
    const moves = new Map<string, Move>()
    for (const e of road) {
      if (e.e === 'act') acts[e.t]!++
      if (e.e === 'move') moves.set(e.runner + '|' + e.t, e)
    }
    const raw = acts.map((n) => PACE.tick + Math.min(PACE.actMax, n * PACE.act))
    const squeeze = Math.min(1, PACE.ride / raw.reduce((s, d) => s + d, 0))
    const starts = [PACE.lead]
    for (const d of raw) starts.push(starts.at(-1)! + d * squeeze)
    const at = (t: number) => (t < 0 ? 0 : starts[Math.min(t, starts.length - 1)]!)

    // У каждого события свой миг внутри такта: приезд сразу, срабатывания друг за другом.
    const cues: { time: number; run: (skipped: boolean) => void }[] = []
    let tick = -1, order = 0
    for (const e of road) {
      if (e.t !== tick) { tick = e.t; order = 0 }
      const span = (at(e.t + 1) - at(e.t)) * 0.72, slot = acts[e.t]! > 0 ? Math.min(1, order / acts[e.t]!) : 0
      if (e.e === 'act') order++
      cues.push({ time: at(e.t) + (e.e === 'move' || e.e === 'depart' ? 0 : span * slot), run: (skipped) => { this.show(e, riders, group, before, ground, tally, skipped); onBeat(e, skipped) } })
    }
    let time = at(last + 1) + 0.1
    for (const e of count) {
      cues.push({ time, run: (skipped) => { tally.count(e, skipped); onBeat(e, skipped) } })
      time += e.e === 'combo' ? PACE.combo : e.e === 'scoreStep' ? PACE.step : e.e === 'total' ? PACE.total : 0
    }
    cues.sort((a, b) => a.time - b.time)
    const end = time + PACE.settle

    // Кубик выкатывается из ворот за такт до первой клетки.
    for (const e of road) if (e.e === 'depart') {
      cues.push({ time: Math.max(0, at(e.t - 1)), run: () => { if (!riders.has(e.runner)) this.spawn(e, riders, group, before, ground) } })
    }
    cues.sort((a, b) => a.time - b.time)

    return new Promise((done) => {
      let now = 0, next = 0, step = -1
      const over = () => {
        stop()
        this.finish = null
        for (const r of riders.values()) { r.untag(); r.view.dispose() }
        group.removeFromParent()
        this.stage.invalidate()
        done()
      }
      const enter = (t: number) => {
        // На каждый такт кубик получает участок пути до следующей середины клетки.
        for (const [id, r] of riders) {
          if (r.leg && !r.leaving) this.roll(r, 1, 0)
          const e = moves.get(id + '|' + (t + 1))
          if (e?.from && !r.leaving) this.aim(r, e, moves.get(id + '|' + (t + 2)), ground)
        }
      }
      const stop = this.stage.animate((dt) => {
        now += dt
        while (next < cues.length && cues[next]!.time <= now) cues[next++]!.run(false)
        while (step + 1 <= last && at(step + 1) <= now) enter(++step)
        const from = at(step), to = step < 0 ? PACE.lead : at(step + 1), f = Math.min(1, Math.max(0, (now - from) / Math.max(0.001, to - from)))
        for (const r of riders.values()) this.roll(r, f, dt)
        if (now >= end) over()
      })
      this.finish = () => { while (next < cues.length) cues[next++]!.run(true); over() }
    })
  }

  private spawn(e: Extract<LaunchEvent, { e: 'depart' }>, riders: Map<number, Rider>, group: THREE.Group, run: RunState, ground: Ground) {
    const die = run.dice.find((d) => d.id === e.die)!, face = run.tray.find((t) => t.die === e.die)?.face ?? 0
    const first = run.board.streets[0]!.cells[0]!
    const r = this.rider(new DieView(die), e.pips, e.points, face, step(first, WEST), ground.at(first).add(new THREE.Vector3(-1, 0.05, 0)))
    r.view.lay(face)
    r.view.show(r.view.top, e.pips, face)
    riders.set(e.runner, r)
    group.add(r.view.object)
    const second = run.board.streets[0]!.cells[1] ?? step(first, EAST)
    this.leg(r, r.pos.clone(), edge(ground, first, first).add(new THREE.Vector3(-0.5, 0, 0)), standing(ground, first, WEST, between(first, second)), EAST)
  }

  private rider(view: DieView, pips: Pips, points: number, face: number, cell: Cell, pos: THREE.Vector3): Rider {
    const tag = document.createElement('div')
    tag.className = 'die-points'
    const r: Rider = { view, pips, points, face, cell, pos, leg: null, leaving: false, hop: 0, tag, untag: () => {} }
    r.untag = this.labels.pin(tag, () => r.view.object.position.clone().add(new THREE.Vector3(0, 0.42, 0)))
    this.retag(r)
    return r
  }
  private retag(r: Rider) { r.tag.textContent = r.points === r.pips ? '' : num(r.points) }

  private aim(r: Rider, e: Move, after: Move | undefined, ground: Ground) {
    const dir = between(e.from!, e.to), out = after ? between(e.to, after.to) : dir
    const to = standing(ground, e.to, flip(dir), out)
    to.y += hump(this.bridges.has(key(e.to)))
    this.leg(r, r.pos.clone(), edge(ground, e.from!, e.to), to, dir)
  }

  /** Участок пути: кубик делает по нему два четвертных переворота, и каждый раз сверху его нынешняя грань. */
  private leg(r: Rider, a: THREE.Vector3, m: THREE.Vector3, b: THREE.Vector3, dir: Dir) {
    const forward = new THREE.Vector3(dir[0], 0, dir[1]), up = new THREE.Vector3(0, 1, 0)
    r.view.show(r.view.toward(forward.clone().negate()), r.pips, r.face)
    r.view.show(r.view.toward(up.clone().negate()), r.pips, r.face)
    r.leg = { a, m, b, q: r.view.object.quaternion.clone(), axis: up.cross(forward).normalize() }
  }

  private roll(r: Rider, f: number, dt: number) {
    const o = r.view.object
    r.hop = Math.max(0, r.hop - dt * 3.2)
    if (r.leg) {
      const { a, m, b, q, axis } = r.leg, u = 1 - f, turn = f * Math.PI
      // Кривая через середину стороны: плавная дуга на повороте и склон без излома.
      r.pos.set(0, 0, 0).addScaledVector(a, u * (1 - 2 * f)).addScaledVector(m, 4 * u * f).addScaledVector(b, f * (2 * f - 1))
      o.quaternion.setFromAxisAngle(axis, turn).multiply(q)
      o.position.copy(r.pos)
      o.position.y += (DIE / 2) * (Math.abs(Math.cos(turn)) + Math.abs(Math.sin(turn)))
      if (f >= 1) { r.pos.copy(b); r.leg = null; if (r.leaving) { o.visible = false; r.tag.textContent = '' } }
    } else {
      o.position.copy(r.pos)
      o.position.y += DIE / 2
    }
    o.position.y += Math.sin(Math.min(1, r.hop) * Math.PI) * 0.3
  }

  private show(e: LaunchEvent, riders: Map<number, Rider>, group: THREE.Group, run: RunState, ground: Ground, tally: Tally, skipped: boolean) {
    const r = 'runner' in e ? riders.get(e.runner) : undefined
    const above = (o: THREE.Object3D, y: number) => o.position.clone().add(new THREE.Vector3(0, y, 0))
    switch (e.e) {
      case 'depart': if (!r) this.spawn(e, riders, group, run, ground); break
      case 'move': if (r) { r.cell = e.to; if (riders.size > MANY) r.tag.classList.add('quiet') } break
      case 'act': if (!skipped) this.city.bounce(e.building, e.again ? 0.7 : 1); break
      case 'points': {
        if (!r) break
        r.points = e.to
        this.retag(r)
        if (skipped) break
        r.hop = Math.max(r.hop, 0.9)
        const gain = e.to - e.from, house = e.source.by === 'building' ? this.city.houses.get(e.source.id) : undefined
        if (riders.size <= MANY * 2 || Math.abs(gain) > 20) this.labels.pop((gain > 0 ? '+' : '') + num(gain), above(house?.group ?? r.view.object, house ? 1.05 : 0.6), gain > 0 ? 'gain' : 'loss')
        break
      }
      case 'face': if (r) { r.pips = e.to; r.points = e.points; r.view.show(r.view.top, e.to, r.face); this.retag(r); r.hop = 1 } break
      case 'range': if (r && !skipped && e.to > e.from) this.labels.pop('ход +' + (e.to - e.from), above(r.view.object, 0.6), 'range'); break
      case 'twin': {
        const parent = riders.get(e.of)
        if (!parent) break
        const face = parent.face, view = new DieView({ kind: e.kind, faces: run.dice.find((d) => d.kind === e.kind)?.faces ?? run.dice[0]!.faces }, true)
        view.object.quaternion.copy(parent.view.object.quaternion)
        view.show(view.top, e.pips)
        const t = this.rider(view, e.pips, e.points, face, e.cell, parent.pos.clone())
        riders.set(e.runner, t)
        group.add(view.object)
        if (!skipped) { t.hop = 1; void tween(this.stage, 0.25, (k) => view.object.scale.setScalar(0.3 + 0.7 * k), ease.back) }
        break
      }
      case 'jump': if (r) { const to = ground.at(e.to, 0.05), from = r.pos.clone(); r.cell = e.to; r.leg = null; if (skipped) r.pos.copy(to); else void tween(this.stage, 0.22, (k) => { r.pos.lerpVectors(from, to, k); r.pos.y += Math.sin(k * Math.PI) * 0.9 }) } break
      case 'arrive': {
        if (!r) break
        tally.arrive(e, skipped)
        r.leaving = true
        const door = ground.at(step(r.cell, EAST), 0.05)
        this.leg(r, r.pos.clone(), r.pos.clone().lerp(door, 0.5), door, EAST)
        break
      }
      case 'stall': case 'break': if (r) { r.leaving = true; r.leg = null; r.tag.textContent = ''; if (!skipped) this.labels.pop(e.e === 'stall' ? 'застрял' : 'разбился', above(r.view.object, 0.6), 'loss'); void tween(this.stage, 0.4, (k) => r.view.object.scale.setScalar(1 - k)) } break
      case 'treasury': tally.gather(e, skipped); break
      default: break
    }
  }
}

const isCount = (e: LaunchEvent) => e.e === 'combo' || e.e === 'scoreStep' || e.e === 'total'

/** Весы у казны: копят сумму, потом считают. */
export interface Tally {
  start(run: RunState): void
  arrive(e: Extract<LaunchEvent, { e: 'arrive' }>, skipped: boolean): void
  gather(e: Extract<LaunchEvent, { e: 'treasury' }>, skipped: boolean): void
  count(e: LaunchEvent, skipped: boolean): void
}
