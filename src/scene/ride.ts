import * as THREE from 'three'
import { LANDS } from '../content/index.ts'
import { isStar } from '../core/stars.ts'
import type { Cell, Die, Face, GameEvent, LaunchEvent, Pips, RunState, Source } from '../core/types.ts'
import { num } from '../ui/dom.ts'
import { sumsOnly } from '../ui/desk.ts'
import { turnSpot } from '../ui/path.ts'
import { carve } from './burin.ts'
import type { City } from './city.ts'
import { DIE, DieView } from './die.ts'
import { CHIPS, COINS, DUST, EMBERS, FIRE, FLASH, FLASHES, GLASS, GLINT, MOTES, PAINTS as PAINT_DROPS, PEBBLES, SHARDS, SMOKE, SPARKS, STARS, WAVE, WISPS } from './faces.ts'
import { rnd, type Burst, type Fx } from './fx.ts'
import type { Grade } from './grade.ts'
import { pic, type Label, type Labels } from './labels.ts'
import { ghostPaint } from './models.ts'
import { ease, tween } from './motion.ts'
import { between, EAST, edge, flip, key, standing, step, WEST, type Dir, type Ground } from './path.ts'
import type { Own } from './own.ts'
import { archesOf } from './paving.ts'
import { CUT } from './remade.ts'
import { Rider } from './rider.ts'
import { isCount, score, TRIFLE, type Cue } from './score.ts'
import type { Signs } from './signs.ts'
import type { Box } from './spread.ts'
import type { Stage } from './stage.ts'
import { PLATE } from './stars.ts'
import { joyOf, SMALL, tierOf, type Scales } from './tally.ts'
import type { World } from './world.ts'

/** На клетке видно не больше стольких кубиков, остальные едут в той же пачке, и над ней стоит число. */
const PACK = 8
/** Больше кубиков на дороге это уже толпа: очки видны только у самых ценных, искр меньше. */
const CROWD = 14
/** На сколько кубик выше мостовой посреди моста. */
const HUMP = 0.23
/** Сколько секунд искра летит от амулета. */
const FLIGHT = 0.3
type Move = Extract<LaunchEvent, { e: 'move' }>
type Of<E extends LaunchEvent['e']> = Extract<LaunchEvent, { e: E }>

/** Подарок дома или звезды в пути: число вылетает, миг стоит, чтобы его прочли, садится на кубик и тает над ним к `end`. `push`: на сколько rem его подняли прежние числа, чтобы не лечь на них. */
interface Gift { label: Label; from: THREE.Vector3; to: Rider; start: number; land: number; end: number; push: number }
/** Какую долю пути подарок стоит у дома. */
const SHOWN = 0.45
/** Меньше стольких настоящих секунд число не прочесть, как бы быстро ни шла игра. Над кубиком оно тает не короче, чем за MELT секунд игры. */
const LEGIBLE = 0.32, MELT = 0.12
/** Просвет между двумя подарками, в rem, и доля пути, которую новый готов прождать своего места у крыши. */
const APART = 0.12, WAITS = 0.6

/** Кубик, с приездом которого цель раунда собрана: множитель хода к его очкам уже приложен. null: этот ход раунда не выиграл. */
export function winnerOf(events: readonly LaunchEvent[]): number | null {
  const total = events.find((e) => e.e === 'total')
  if (total?.e !== 'total' || total.gathered < total.tribute || total.gathered - total.total >= total.tribute) return null
  const need = total.tribute - total.gathered + total.total
  let sum = 0, bank = 0, last: number | null = null
  for (const e of events) {
    if (e.e === 'treasury') { sum += e.sum - bank; bank = e.sum }
    if (e.e !== 'arrive') continue
    sum += e.pays
    last = e.runner
    if (Math.floor(sum * total.mult) >= need) return e.runner
  }
  // Недостающее добавили амулеты уже при счёте: цель за последним, кто приехал.
  return last
}

const v1 = new THREE.Vector3(), v2 = new THREE.Vector3()

/** Проигрывает журнал хода: кубики катятся, дома отвечают, казна считает. */
export class Ride {
  /** Спокойная картинка: без дрожи, замедлений и салюта. */
  calm = false
  private readonly stage: Stage
  private readonly city: City
  private readonly signs: Signs
  private readonly labels: Labels
  private readonly fx: Fx
  private readonly scales: Scales
  private readonly world: World
  private readonly grade: Grade
  private readonly own: Own
  private finish: (() => void) | null = null

  // Всё, что живёт один ход.
  private group = new THREE.Group()
  private riders = new Map<number, Rider>()
  private moves = new Map<string, Move>()
  private bridges = new Set<string>()
  /** Клетки со звёздами: кубик проезжает поверх плиты. */
  private plates = new Set<string>()
  /** Кубик, который доберёт цель, и последний ли это раунд города. `done`: залп уже был. */
  private goal: { runner: number; big: boolean; done: boolean } | null = null
  private run!: RunState
  private ground!: Ground
  private now = 0
  /** Когда кубики трогаются с клетки каждого такта. */
  private leaves: readonly number[] = []
  private crowd = 0
  /** Когда от амулета вылетала искра. Под номером −1 последняя из всех. */
  private readonly sparked = new Map<number, number>()
  private readonly gains = new Map<string, number>()
  private readonly badges: { label: Label; lead: Rider | null }[] = []
  private readonly gates = new Map<number, Cell>()
  private readonly gifts: Gift[] = []
  /** Прибавки, которые прилетели из дома: второй раз писать их над кубиком незачем. */
  private sent = new Set<LaunchEvent>()
  /** Сколько раз за ход каждый амулет уже дал кубику мелочь. */
  private readonly trifles = new Map<number, number>()
  /** Что казна уже получила от города по дороге. */
  private bank = { sum: 0, mult: 0 }

  constructor(stage: Stage, city: City, signs: Signs, labels: Labels, fx: Fx, scales: Scales, world: World, grade: Grade, own: Own) {
    this.own = own; this.stage = stage; this.city = city; this.signs = signs; this.labels = labels; this.fx = fx; this.scales = scales; this.world = world; this.grade = grade
  }

  skip() { this.finish?.() }

  private readonly kept: DieView[] = []
  private keptFor = ''
  /** Заранее нарисовать грани и собрать программы видеокарты: иначе первый кубик у ворот дёрнет картинку. */
  prepare(run: RunState) {
    const dice = run.tray.map((t) => run.dice.find((d) => d.id === t.die)).filter((d) => !!d), mark = JSON.stringify(dice.map((d) => [d.kind, d.faces]))
    if (mark === this.keptFor) return
    this.keptFor = mark
    const old = this.kept.splice(0)
    const hall = new THREE.Group()
    for (const d of dice) for (const twin of [false, true]) { const v = new DieView(d, twin); this.kept.push(v); hall.add(v.object) }
    if (!old.length) {
      // Первый раз собираем и то, что появится только по ходу дела: горящий кубик, копия, которая не доехала, эхо повтора.
      for (const twin of [false, true]) { const v = new DieView(dice[0]!, twin); v.tint('#ffffff'); this.kept.push(v); hall.add(v.object) }
      const echo = ghostPaint('#9fe6ff', 0.3)
      echo.blending = THREE.AdditiveBlending; echo.depthWrite = false
      hall.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1).toNonIndexed(), echo))
      void this.stage.renderer.compileAsync(this.stage.scene, this.stage.camera)
    }
    this.stage.scene.add(hall)
    void this.stage.renderer.compileAsync(hall, this.stage.camera, this.stage.scene)
    for (const v of this.kept) v.object.traverse((o) => { const map = o instanceof THREE.Mesh && (o.material as THREE.MeshStandardMaterial).map; if (map) this.stage.renderer.initTexture(map) })
    hall.removeFromParent()
    for (const v of old) v.dispose()
  }

  play(before: RunState, all: readonly GameEvent[], ground: Ground, onBeat: (e: LaunchEvent, skipped: boolean) => void): Promise<void> {
    const events = all.filter((e): e is LaunchEvent => 't' in e), stars = before.board.pieces.filter(isStar).map((p) => p.cell), plan = score(events, stars), { starts, leaves, last } = plan, winner = winnerOf(events)
    this.run = before; this.ground = ground; this.now = 0; this.crowd = 0; this.leaves = leaves; this.sent = new Set(); this.trifles.clear()
    this.group = new THREE.Group(); this.riders = new Map(); this.moves = new Map(); this.gates.clear(); this.gains.clear(); this.sparked.clear()
    this.bridges = archesOf(before.board)
    this.plates = new Set(stars.map(key))
    this.goal = winner === null ? null : { runner: winner, big: !before.lesson && before.round === LANDS.find((l) => l.id === before.land)!.tributes.length, done: false }
    this.stage.scene.add(this.group)
    this.scales.start(sumsOnly(before)); this.own.start()
    this.bank = { sum: 0, mult: 0 }
    this.fx.amount = this.calm ? 0.4 : 1
    for (const e of events) if (e.e === 'move') { this.moves.set(e.runner + '|' + e.t, e); if (!e.from) this.gates.set(e.runner, e.to) }

    const at = (t: number) => starts[Math.min(t, starts.length - 1)]!, off = (t: number) => (t < 0 ? 0 : leaves[Math.min(t, last)]!)
    const cues: { time: number; run: (skipped: boolean) => void }[] = []
    for (const cue of plan.cues) if (cue.event.e === 'points' && cue.land !== undefined) {
      const { event, land } = cue
      // Звезда вспыхивает и отпускает число, а у кубика оно прибавится, когда долетит.
      cues.push({ time: cue.time, run: (skipped) => { if (!skipped) this.give(cue); onBeat(event, skipped) } }, { time: land, run: (skipped) => this.show(event, skipped) })
    } else cues.push({ time: cue.time, run: (skipped) => {
      const { event } = cue
      if (event.e === 'act') { this.crowd = Math.min(1, Math.max(0, (plan.acts[event.t] ?? 0) - 3) / 14); if (!skipped) this.give(cue) }
      // Место хода запоминаем раньше, чем полоса пути услышит итог: потом «нынешним» станет следующее.
      const spot = event.e === 'total' && !skipped && !this.calm ? turnSpot() : null
      this.show(event, skipped)
      onBeat(event, skipped)
      if (spot) this.scales.send(spot)
    } })
    // Кубик выкатывается из ворот вместе с остальными, когда они трогаются с прошлой клетки.
    for (const e of events) if (e.e === 'depart') cues.push({ time: off(e.t - 1), run: () => this.spawn(e, off(e.t - 1), at(e.t)) })
    // Амулет действует издалека: искра от него вылетает чуть раньше и прилетает в самый миг.
    for (const { time, event } of plan.cues) if ('source' in event && event.source.by === 'amulet') { const { index } = event.source; cues.push({ time: Math.max(0, time - FLIGHT), run: (skipped) => { if (!skipped) this.spark(event, index) } }) }
    // Казна считает: камера наклоняется к весам, свет сходится в круг, перед итогом всё замирает.
    const rideEnd = starts.at(-1)!, total = plan.cues.find((c) => c.event.e === 'total')
    cues.push({ time: rideEnd - 0.12, run: (skipped) => { if (!skipped) { this.world.leanIn(this.scales.sign); this.grade.focus(0.75, this.stage.project(this.scales.sign), 0.5) } } })
    if (total) cues.push({ time: total.time - 0.2, run: (skipped) => { if (!skipped) this.scales.hush() } })
    cues.sort((a, b) => a.time - b.time)

    return new Promise((done) => {
      let next = 0, beat = -1
      const over = () => {
        stop()
        this.finish = null
        this.sweep()
        done()
      }
      const stop = this.stage.animate((dt) => {
        this.now += dt
        while (next < cues.length && cues[next]!.time <= this.now) cues[next++]!.run(false)
        while (beat < last && off(beat + 1) <= this.now) { beat++; this.enter(beat, off(beat), at(beat + 1)) }
        this.drive(dt)
        if (this.now >= plan.end) over()
      })
      this.finish = () => { while (next < cues.length) cues[next++]!.run(true); over() }
    })
  }

  /** Дорога пустеет: кто не доехал, гаснет, надписи уходят, камера возвращается. */
  private sweep() {
    for (const r of this.riders.values()) {
      if (r.tag) this.labels.drop(r.tag)
      if (r.object.parent === this.group) r.view.dispose()
    }
    for (const x of [...this.badges, ...this.gifts]) this.labels.drop(x.label)
    this.badges.length = this.gifts.length = 0
    this.riders.clear()
    this.group.removeFromParent()
    this.world.leanIn(null)
    this.grade.focus(0)
    this.scales.leave(); this.own.stop()
    this.stage.invalidate()
  }

  // ───────── Езда ─────────

  private spawn(e: Of<'depart'>, from: number, to: number) {
    if (this.riders.has(e.runner)) return
    const die = this.run.dice.find((d) => d.id === e.die)!, face = this.run.tray.find((t) => t.die === e.die)?.face ?? 0
    const first = this.gates.get(e.runner) ?? this.run.board.streets[0]!.cells[0]!, r = this.make(e.runner, new DieView(die), die, false, e.pips, e.points, face, step(first, WEST))
    r.pos.copy(this.ground.at(first)).add(v1.set(-0.92, 0.05, 0))
    r.view.lay(face)
    r.repaint(e.pips)
    const next = this.moves.get(e.runner + '|' + (e.t + 1)), out = next ? between(first, next.to) : EAST
    // Разгон: из темноты ворот кубик трогается медленно и вылетает на дорогу.
    r.roll(edge(this.ground, first, first).add(v1.set(-0.46, 0, 0)).clone(), standing(this.ground, first, WEST, out), EAST, from, Math.max(0.12, to - from), 2, 1.7)
    const gate = this.ground.at(first, 0.3).add(v1.set(-0.72, 0, 0))
    this.fx.burst({ ...FLASH, colors: ['#ffb45a'], size: 1, life: 0.3 }, 1, gate); this.fx.burst(MOTES, 4, gate, RIGHT); this.fx.burst(DUST, 2, gate.setY(gate.y - 0.24), RIGHT)
  }

  private make(id: number, view: DieView, die: { kind: string; faces: readonly Face[]; born?: string }, twin: boolean, pips: Rider['pips'], points: number, face: number, cell: Cell): Rider {
    const r = new Rider(id, view, die, twin, pips, points, face, cell)
    r.lag = ((id * 0.618) % 1) * 0.16
    r.tag = this.labels.hang(1.5, twin ? '#d9f2ff' : '#fffaf0')
    this.retag(r)
    this.riders.set(id, r)
    this.group.add(view.object)
    return r
  }

  /** Очки у кубика стоят, когда они больше, чем и так видно по грани. */
  private retag(r: Rider) {
    if (!r.tag) return
    r.tag.text = r.points === r.pips ? '' : num(r.points)
    r.tag.rank = 10 + Math.log2(2 + r.points)
    r.tag.size = Math.min(2.6, 1.5 + Math.log10(1 + r.points) * 0.32)
  }

  /** Новый такт: каждый кубик получает участок пути до следующей клетки и место в её пачке. */
  private enter(t: number, from: number, to: number) {
    const packs = new Map<string, Rider[]>(), time = to - from, turns = time < 0.115 ? 1 : 2
    for (const [id, r] of this.riders) {
      if (r.gone) continue
      const e = this.moves.get(id + '|' + (t + 1))
      if (e?.from) r.cell = e.to
      const k = key(r.cell), pack = packs.get(k)
      if (pack) pack.push(r)
      else packs.set(k, [r])
    }
    let badge = 0
    for (const pack of packs.values()) {
      const n = pack.length
      // В обычной пачке места постоянны, чтобы кубики не менялись ими на ходу. В большой видны самые дорогие.
      if (n > 1) pack.sort((a, b) => Number(a.twin) - Number(b.twin) || (n > PACK ? b.points - a.points : a.id - b.id))
      // Втроём и больше на клетке тесно: число несёт только самый дорогой.
      const best = n > 2 ? pack.slice(0, PACK).reduce((a, b) => (b.points > a.points ? b : a)) : null
      pack.forEach((r, i) => {
        r.lead = !best || r === best
        const e = this.moves.get(r.id + '|' + (t + 1)), dir = e?.from ? between(e.from, e.to) : null
        const after = this.moves.get(r.id + '|' + (t + 2)), out = after?.from ? between(r.cell, after.to) : dir ?? EAST
        this.seat(r, i, n, out)
        if (!dir) return
        const mid = edge(this.ground, e!.from!, e!.to), end = standing(this.ground, e!.to, flip(dir), out)
        if (this.bridges.has(key(e!.to))) end.y += HUMP
        if (this.plates.has(key(e!.to))) end.y += PLATE
        r.roll(mid, end, dir, from, time, turns)
      })
      if (n > PACK) {
        const b = (this.badges[badge] ??= { label: this.labels.hang(1.7, '#bfe8ff', 40), lead: null })
        b.lead = pack[0]!; b.label.text = '×' + n; b.label.on = true
        badge++
      }
    }
    for (let i = badge; i < this.badges.length; i++) { this.badges[i]!.lead = null; this.badges[i]!.label.on = false }
  }

  /** Место в пачке: двое цугом, четверо квадратом, восемь в два этажа, дальше счёт над пачкой. */
  private seat(r: Rider, i: number, n: number, out: Dir) {
    r.hidden = i >= PACK
    r.object.visible = !r.hidden
    const s = r.slot
    if (n === 1) { s.x = s.z = s.floor = 0; s.size = 1; return }
    const seat = i % PACK, row = seat % 4
    const [along, across] = n === 2 ? [i ? -0.2 : 0.2, 0] : [row < 2 ? 0.18 : -0.18, row % 2 ? 0.16 : -0.16]
    s.floor = n > 4 && seat >= 4 ? 1 : 0
    s.size = n === 2 ? 0.8 : n <= 4 ? 0.68 : 0.62
    s.x = out[0] * along - out[1] * across; s.z = out[1] * along + out[0] * across
  }

  private drive(dt: number) {
    const many = this.riders.size > CROWD
    let left = 0
    for (const r of this.riders.values()) if (!r.gone) left++
    for (const r of this.riders.values()) {
      if (r.object.parent !== this.group) continue
      r.move(this.now, dt, this.thud)
      if (r.burning && !r.hidden) this.flame(r, dt)
      if (r.points >= 60 && !r.gone && !r.hidden && (!many || r.points >= this.bar)) this.shine(r, dt)
      // Перелёт оставляет светлую дугу: видно, откуда и куда прыгнул кубик.
      if (r.flying && !r.hidden && !r.gone && rnd() < dt * 60) this.fx.burst(ARC, 1, r.centre)
      if (r.joker && rnd() < dt * 7) this.fx.burst({ ...STARS, size: 0.1, life: 0.5, speed: 0.7 }, 1, r.centre)
      const tag = r.tag
      if (!tag) continue
      // В толпе число остаётся у тех, кто и правда вырос.
      tag.on = (!r.gone || r.flying) && !r.hidden && r.lead && (!many || left <= CROWD || r.points >= this.bar)
      tag.at.copy(r.centre); tag.at.y += 0.3 * r.size
      tag.lift = 0.25
    }
    for (let i = this.gifts.length - 1; i >= 0; i--) if (!this.carry(this.gifts[i]!)) { this.labels.drop(this.gifts[i]!.label); this.gifts.splice(i, 1) }
    this.part(dt)
    for (const b of this.badges) if (b.lead) { b.label.at.copy(b.lead.centre); b.label.at.x += 0.4; b.label.at.y += 0.2; b.label.lift = 0.2 }
    if (many) this.weighBar()
  }
  private bar = 0
  /** Порог очков, с которого кубик в толпе достоин числа: его проходят лучшие восемь. */
  private weighBar() {
    const top = [...this.riders.values()].filter((r) => !r.gone && !r.hidden).map((r) => r.points).sort((a, b) => b - a)
    this.bar = Math.max(top[7] ?? 0, 12)
  }

  private thud = (r: Rider) => {
    if (r.hidden || this.riders.size > 26) return
    v1.copy(r.centre); v1.y -= (DIE / 2) * r.size - 0.02
    this.fx.burst(CLACK, 1, v1, undefined, v1.y)
  }

  /** Чем дороже кубик, тем теплее свет под ним: сильнейшего видно и без чисел. */
  private shine(r: Rider, dt: number) {
    const power = Math.min(1, (Math.log10(r.points) - 1.7) / 1.4)
    if (rnd() < dt * 24) this.fx.burst(power > 0.55 ? AURA_HOT : AURA, 1, v1.copy(r.pos).setY(r.pos.y + 0.03), undefined, -99, 1)
    if (rnd() < dt * 9 * power) this.fx.burst(MOTES, 1, r.centre)
  }

  private flame(r: Rider, dt: number) {
    // Язычки растут с верхних рёбер, иначе сам кубик их закрывает.
    v1.copy(r.centre); v1.y += 0.2 * r.size
    if (rnd() < dt * 60) this.fx.burst(BLAZE, 1, v1)
    if (rnd() < dt * 26) this.fx.burst(EMBERS, 1, v1)
    if (rnd() < dt * 10) this.fx.burst(SMOKE, 1, v1.setY(v1.y + 0.2))
  }

  // ───────── События ─────────

  /** Прибавка: «+4 ★». Частые прибавки одного места (`place`) складываются в одно растущее число. `lift`: насколько выше точки, в rem. */
  private gain(place: string, add: number, what: string, at: THREE.Vector3, lift = 0, color = '#fff1c4') {
    const growing = this.labels.growing(place) !== null, sum = (growing ? this.gains.get(place) ?? 0 : 0) + add
    this.gains.set(place, sum)
    if (!sum) return
    const big = Math.log10(1 + Math.abs(sum))
    this.labels.pop(`${sum > 0 ? '+' : '−'}${num(Math.abs(sum))} ${what}`, at, { key: place, color: sum > 0 ? color : '#ff9478', size: Math.min(1.9, 1.35 + big * 0.18), life: 0.62, rank: 4 + big, lift })
  }
  /** Значок без числа или с готовым числом. */
  private word(text: string, at: THREE.Vector3, key = '', color = '#fff1c4', size = 1.9) { this.labels.pop(text, at, { key, color, size, life: 1.05, rank: 8 }) }
  /** Над чем стоит прибавка дома или детали. Обычно над кубиком, который её получил: видно, что дало каждое касание. В толпе числа копятся над домом. */
  private spotOf(e: { t: number; source: Source }, r: Rider, kind: string): { place: string; at: THREE.Vector3; lift: number } {
    const house = e.source.by === 'building' ? this.city.houses.get(e.source.id) : undefined
    if (this.riders.size > CROWD && house) return { place: `${kind} b${house.id}`, at: this.city.roof(house, v2), lift: this.signs.lift(house.id) }
    if (this.riders.size > CROWD && e.source.by === 'piece' && this.plates.has(key(e.source.cell))) return { place: `${kind} s${key(e.source.cell)}`, at: v2.copy(this.ground.at(e.source.cell, 0.3)), lift: 1 }
    if (this.riders.size > CROWD && e.source.by === 'amulet') return { place: `${kind} a${e.source.index}`, at: v2.copy(r.centre).setY(r.centre.y + 0.55), lift: 0 }
    return { place: `${kind} r${r.id} ${e.t}`, at: v2.copy(r.centre).setY(r.centre.y + 0.42), lift: 0 }
  }

  /** Амулет сыплет мелочь на каждой клетке: первые разы её видно, а потом хватает числа над кубиком. */
  private told(amulet: number) { const n = this.trifles.get(amulet) ?? 0; this.trifles.set(amulet, n + 1); return n >= 5 }

  /** Дом или звезда отвечает кубику: число летит от них к кубику, и видно, кто дал и кому. В толпе лететь некуда, там прибавки копятся на месте. */
  private give({ event, gives, time, land }: Cue) {
    const house = event.e === 'act' ? this.city.houses.get(event.building) : undefined, star = event.e === 'points' && event.source.by === 'piece' ? event.source.cell : null
    if (star) this.city.stars.strike(star, Math.min(1, Math.max(0, this.riders.size - 6) / 14))
    if (!gives || land === undefined || (!house && !star) || this.riders.size > CROWD) return
    // Обычно дом отвечает одному кубику, а Вечерний звон всем, кто на дороге: у каждого своё число.
    const says = new Map<Rider, string[]>()
    for (const e of gives) {
      // В ответе дома бывает и чужое: деревянный кубик в огне сам утроил свои очки. Летит только то, что дал дом. Копия выходит из того, кого копируют.
      const own = 'source' in e && (star ? e === event : e.source.by === 'building' && e.source.id === house!.id), text = own ? saying(e) : '', r = this.riders.get(e.e === 'twin' ? e.of : 'runner' in e ? e.runner : -1)
      if (!text || !r || r.hidden) continue
      this.sent.add(e)
      says.set(r, [...(says.get(r) ?? []), text])
    }
    for (const [r, text] of says) {
      const label = this.labels.hang(2, '#fff1c4', 30, true)
      label.text = text.join(' '); label.still = label.loose = true; label.bump = 0.5
      // Начало пути на краю дома со стороны кубика: табличка дома лежит поверх сцены и закрыла бы число. Звезда под самим кубиком: её число поднимается прямо с плиты.
      const from = house ? this.city.roof(house, new THREE.Vector3()).lerp(r.centre, 0.42) : this.ground.at(star!, 0.2).add(RIM)
      const gift: Gift = { label, from, to: r, start: time, land, end: Math.max(land + MELT, time + LEGIBLE * Math.max(1, this.stage.speed)), push: NaN }
      this.gifts.push(gift)
      this.carry(gift)
    }
  }
  /** Подарки не ложатся друг на друга. Место у крыши занято прошлым числом: новое ждёт, пока оно отлетит. Встретились в пути или над кубиком: идут строками. */
  private part(dt: number) {
    const { unit } = this.labels, taken: Box[] = []
    for (const g of this.gifts) {
      const own = this.labels.box(g.label), hit = (up: number) => taken.find((b) => Math.abs(b.x - own.x) < (b.w + own.w) / 2 + 2 && Math.abs(b.y - own.y + up) < (b.h + own.h) / 2 + APART * unit - 0.5)
      if (Number.isNaN(g.push)) {
        if (hit(0) && this.now < g.start + (g.land - g.start) * WAITS) { g.label.on = false; continue }
        g.label.on = true
        g.push = 0
      }
      // Вниз, на своё место, число возвращается не спеша и только по свободному.
      const back = g.push * (1 - Math.min(1, dt * 6))
      let up = hit(back * unit) ? g.push * unit : back * unit
      if (hit(up)) { up = 0; for (let round = 0; round < 5; round++) { const b = hit(up); if (!b) break; up = own.y - b.y + (b.h + own.h) / 2 + APART * unit } }
      g.push = up / unit
      g.label.lift += g.push
      taken.push({ ...own, y: own.y - up })
    }
  }
  /** Ложь: подарок отдан, и число больше не нужно. */
  private carry(gift: Gift): boolean {
    const { label, from, to, start, land, end } = gift, k = Math.min(1, (this.now - start) / Math.max(0.01, land - start)), way = ease.inOut(Math.max(0, (k - SHOWN) / (1 - SHOWN)))
    label.at.lerpVectors(from, v1.copy(to.centre).setY(to.centre.y + 0.3 * to.size), way)
    // Садится оно над числом самого кубика и не закрывает его.
    label.lift = 1.9 * way
    label.size = 2 - 0.5 * way
    if (k < 1) return true
    label.ink = Math.min(1, 1.6 * (1 - (this.now - land) / (end - land)))
    // Кубик уже получил следующий подарок или ушёл в казну: прошлое число уступает место.
    return this.now < end && !to.gone && !this.gifts.some((x) => x !== gift && x.to === to && x.land > land && x.land <= this.now)
  }

  /**
   * Искра от амулета к кубику, а если амулет платит казне, то к табличке над ней.
   * Прибавок очков в толпе сотни, поэтому их искры мельче и не чаще двадцати в секунду.
   */
  private spark(e: LaunchEvent, amulet: number) {
    const small = e.e === 'points' || e.e === 'range', since = this.now - (this.sparked.get(small ? -1 : amulet) ?? -9)
    // Один амулет часто делает два дела сразу: искра на них одна.
    if (since < (small ? 0.05 : 0.02) || (small && this.now - (this.sparked.get(amulet) ?? -9) < 0.02)) return
    const charm = document.querySelectorAll('.charm')[amulet]?.getBoundingClientRect(), id = e.e === 'twin' ? e.of : 'runner' in e ? e.runner : null, r = id === null ? undefined : this.riders.get(id)
    // Кубик ещё едет, а может и не выехал: целим туда, где он будет, когда амулет подействует.
    const move = id === null || r?.gone ? undefined : this.moves.get(id + '|' + e.t), to = move ? this.ground.at(move.to, 0.3) : r ? r.centre : id === null ? this.scales.sign : null
    if (!charm?.width || r?.hidden || !to) return
    this.sparked.set(amulet, this.now).set(-1, this.now)
    const from = this.stage.unproject(charm.x + charm.width / 2, charm.y + charm.height * 0.6, 3), n = small ? 5 : 18
    this.fx.burst({ ...FLASH, size: small ? 0.5 : 1, life: 0.28 }, 1, from)
    for (let i = 0; i < n; i++) this.fx.fly({ ...MOTES, size: (small ? 0.36 : 0.75) * (1 - i / (n + 3)), grow: 0.75, life: FLIGHT, colors: i ? ['#ffd98a', '#ffb84a'] : ['#fff6dc'] }, from, to, 0.2, i * 0.007)
  }

  /** Откуда пришло действие: сердце дома, деталь под кубиком или сам кубик. */
  private origin(s: Source, r: Rider | undefined, out: THREE.Vector3): THREE.Vector3 {
    const house = s.by === 'building' ? this.city.houses.get(s.id) : undefined
    if (house) return this.city.heart(house, out)
    if (s.by === 'piece') return out.copy(this.ground.at(s.cell, 0.1))
    return r ? out.copy(r.centre) : out.copy(this.scales.sign)
  }

  private show(e: LaunchEvent, skipped: boolean) {
    const r = 'runner' in e ? this.riders.get(e.runner) : undefined, fx = this.fx, quiet = skipped || !!r?.hidden
    if (this.own.show(e, r, skipped, this.scales.sign)) { if (e.e === 'sign' && !skipped) this.city.nudge(e.cell, e.turned ? 1 : 0.5); return }
    if (isCount(e)) { this.reckon(e, skipped); return }
    switch (e.e) {
      case 'depart': if (!r) this.spawn(e, this.now, this.now + 0.1); break
      case 'act': {
        if (skipped) break
        this.signs.hit(e.building, e.cell, this.calm ? 0 : this.crowd > 0.5 ? 0.7 : 1)
        this.city.strike(e.building, this.crowd > 0.5 ? 0.25 : 0.6, e.again === 'encore' || e.again === 'repeat', this.crowd, r && !r.hidden ? r.centre : undefined)
        break
      }
      case 'points': {
        if (!r) break
        // Дом отвечает сразу нескольким кубикам, поэтому прибавки одного кубика могут прийти не в том порядке, в каком их посчитало ядро. Складываем их сами.
        r.points += e.to - e.from
        this.retag(r)
        // Кубик уже в казне, а дом доплатил ему вслед.
        if (r.paid) this.scales.owe(e.to - e.from)
        if (skipped) break
        const add = e.to - e.from
        if (r.tag) r.tag.bump = Math.max(r.tag.bump, 0.35)
        if (!r.gone) r.kick(Math.min(1, Math.log10(1 + Math.abs(add)) * 0.5))
        if (e.source.by === 'piece') this.city.nudge(e.source.cell)
        // Свои мелочи кубика видны на его числе. Отдельно показываем дома, детали, амулеты и всё крупное: огонь, стекло.
        if (this.sent.has(e) || (Math.abs(add) < TRIFLE && (e.source.by === 'die' || (e.source.by === 'amulet' && this.told(e.source.index))))) break
        const { place, at, lift } = this.spotOf(e, r, 'points')
        if (!r.hidden || lift) this.gain(place, add, pic('points'), at, lift)
        break
      }
      case 'face': {
        if (!r) break
        const cut = r.cutAt === e.t && r.pips === e.to
        r.pips = e.to; r.points = e.points
        this.retag(r)
        // Эту грань только что вырезал резец: кувыркаться кубику незачем.
        if (cut) break
        if (skipped) { r.repaint(e.to); break }
        r.turnOver()
        fx.burst(GLINT, 2, r.centre); fx.burst(FLASHES, 6, r.centre)
        if (!r.hidden) { const { place, at } = this.spotOf(e, r, 'face'); this.word(pic(e.from + e.to === 7 ? 'flip' : e.to > e.from ? 'faceUp' : 'faceDown'), at, place) }
        break
      }
      case 'range': {
        if (e.source.by === 'piece' && !skipped) this.city.nudge(e.source.cell, 1)
        if (!r || quiet || e.to <= e.from) break
        fx.burst(HASTE, 7, r.centre); r.kick(0.4)
        if (this.sent.has(e)) break
        const { place, at, lift } = this.spotOf(e, r, 'range')
        this.gain(place, e.to - e.from, pic('cells'), at, lift, '#cdeefb')
        break
      }
      case 'twin': this.split(e, skipped); break
      case 'twinMerged': {
        if (!r || quiet) break
        fx.burst(GLINT, 3, r.centre); fx.burst({ ...WAVE, colors: ['#bfeaff'], size: 1.1, grow: 0.2, life: 0.3 }, 1, v1.copy(r.centre).setY(r.pos.y + 0.03)); r.kick(0.7)
        break
      }
      case 'jump': {
        if (!r) break
        r.cell = e.to
        const to = this.ground.at(e.to, 0.05)
        if (skipped) { r.pos.copy(to); break }
        fx.burst(DUST, 4, r.pos); fx.burst({ ...WAVE, colors: ['#ffe2a8'] }, 1, v1.copy(r.pos).setY(r.pos.y + 0.03))
        // Прыжок заканчивается вместе с тактом: дальше кубик снова едет.
        r.jump(() => to, 1.15, Math.max(0.12, Math.min(0.3, (this.leaves[e.t] ?? 0) + 0.12 - this.now)), -4, r.size, () => { fx.burst(DUST, 4, to); fx.burst(PEBBLES, 4, to, undefined, to.y) })
        break
      }
      case 'wild': {
        if (!r) break
        r.joker = true
        r.view.tint('#fff2ff', '#ff8ae0', 2.2, 0.3, '#b060ff')
        if (quiet) break
        fx.burst(STARS, 9, r.centre); fx.burst(FLASH, 1, r.centre); r.kick(1)
        this.word(pic('wild'), v1.copy(r.centre).setY(r.centre.y + 0.5), 'wild' + r.id)
        break
      }
      case 'engrave': {
        if (!r) break
        const add = e.engraved - (r.faces[e.face]?.engraved ?? 0), faces = r.faces.map((f, i) => (i === e.face ? { ...f, pips: e.pips, engraved: e.engraved } : f)), was = r.pips, changed = e.pips !== r.faces[e.face]?.pips
        r.pips = e.pips
        if (changed) r.cutAt = e.t
        r.reskin(new DieView({ kind: r.kind, faces, born: r.born }, r.twin), { kind: r.kind, faces })
        if (quiet) break
        const top = v1.copy(r.centre).setY(r.centre.y + 0.24)
        // Другая грань: тот же резец, что в лотке. Та же с прибавкой: он высекает искры прямо из неё.
        if (changed) this.recut(r, was, e.t)
        else { fx.burst(SPARKS, 16, top); fx.burst({ ...GLINT, colors: ['#ffe48a'] }, 3, top); r.kick(0.5) }
        this.word(`${changed ? `${pic(`f${was}`)}→${pic(`cut${e.pips}`)} ` : ''}${add > 0 ? `+${num(add)} ` : ''}${pic('forever')}`, v2.copy(top).setY(top.y + 0.2), 'engrave' + r.id, '#ffd98a')
        break
      }
      case 'burn': {
        if (!r) break
        r.burning = true
        r.view.tint('#a8603a', '#ff8420', 2.6, 0.07, '#ff5a10')
        if (!quiet) { fx.burst(FIRE, 9, r.centre); fx.burst(SPARKS, 14, r.centre); fx.burst({ ...FLASH, colors: ['#ff9a3c'] }, 1, r.centre); r.kick(1) }
        break
      }
      case 'break': {
        if (!r) break
        this.lose(r)
        r.object.visible = false
        if (skipped) break
        const ice = r.kind === 'ice', shards = ice ? { ...GLASS, colors: ['#d8f4ff', '#9fdcf2', '#ffffff'] } : SHARDS
        fx.burst(shards, 20, r.centre, undefined, r.pos.y + 0.03); fx.burst(FLASH, 1, r.centre); fx.burst(GLINT, 4, r.centre); fx.burst({ ...WAVE, colors: ['#ffd9a0'], alpha: 0.5 }, 1, v1.copy(r.pos).setY(r.pos.y + 0.03))
        this.world.shake(0.22)
        this.word(pic('glass'), v1.copy(r.centre).setY(r.centre.y + 0.3), 'break' + r.id)
        break
      }
      case 'stall': {
        if (!r) break
        this.lose(r)
        r.settle()
        r.view.tint('#5b5450', '#000000', 0, r.twin ? 0.02 : 0, '#101010')
        if (skipped) break
        fx.burst(SMOKE, 5, r.centre)
        const inn = e.kept === null ? undefined : [...this.city.houses.values()].find((h) => h.def === 'inn' && Math.abs(h.cell[0] - e.cell[0]) + Math.abs(h.cell[1] - e.cell[1]) === 1)
        if (inn) {
          // Постоялый двор зовёт на ночлег: кубик прыгает в дом, очки остаются с ним.
          this.city.strike(inn.id, 0.7, false, 0)
          this.word(`${pic('house')} ${num(e.kept!)} ${pic('points')}`, v1.copy(r.centre).setY(r.centre.y + 0.4), 'kept' + r.id)
          const door = this.city.heart(inn, new THREE.Vector3())
          void tween(this.stage, 0.26, () => {}).then(() => { if (r.object.parent === this.group) r.jump(() => door, 0.5, 0.3, 2, 0.4, () => { r.object.visible = false; fx.burst(MOTES, 8, door) }) })
        } else this.word(pic('cells', true), v1.copy(r.centre).setY(r.centre.y + 0.3), 'stall' + key(e.cell), undefined, 2.2)
        break
      }
      case 'arrive': {
        if (!r) break
        r.points = e.points; r.pips = e.pips
        // Число летит в чашу вместе с кубиком: видно, что именно получила казна.
        r.gone = true
        this.retag(r)
        r.paid = e.pays > 0
        const rush = this.riders.size > CROWD, land = () => {
          this.lose(r)
          this.scales.land(r, e.pays, rush)
          if (r.id === this.goal?.runner && !skipped) this.salute()
          // Испытание обесценило грань или копию: кубик в чаше, а счёт стоит на месте.
          if (!skipped && e.points > 0 && !e.pays) this.word(`0 ${pic('points')}`, this.scales.pan().setY(this.scales.mouth.y + 0.45), 'void', '#ff9a80')
        }
        if (skipped) { land(); break }
        r.object.visible = true
        r.jump(this.scales.pan, 0.7, 0.25 + r.lag * 0.6, 3, SMALL, land)
        break
      }
      case 'treasury': {
        if (!skipped) { const from = this.origin(e.source, r, v1); for (let i = 0; i < 3; i++) fx.fly({ ...MOTES, size: 0.26, grow: 0.6, life: 0.42, colors: ['#ffb08a', '#ffe0b0'] }, from, this.scales.sign, 1.1, i * 0.05) }
        if (!skipped && r) for (const [kind, what] of [['sum', 'points'], ['mult', 'mult']] as const) if (e[kind] !== this.bank[kind]) { const { place, at, lift } = this.spotOf(e, r, kind); this.gain(place, e[kind] - this.bank[kind], pic(what), at, lift) }
        this.bank = { sum: e.sum, mult: e.mult }
        this.scales.gather(e, skipped)
        break
      }
      case 'coins': {
        if (skipped) break
        const house = e.source.by === 'building' ? this.city.houses.get(e.source.id) : undefined, at = house ? this.city.roof(house, v1) : this.origin(e.source, r, v1)
        fx.burst(COINS, 7, at, undefined, this.ground.at([Math.round(at.x), Math.round(at.z)], 0.05).y)
        this.gain('coins ' + (house?.id ?? 'x'), e.add, pic('coin'), v2.copy(at).setY(at.y + 0.12), house ? this.signs.lift(house.id) : 0, '#ffe08a')
        break
      }
      case 'sign': if (!skipped) this.city.nudge(e.cell, e.turned ? 1 : 0.5); break
      case 'charge': if (!skipped && e.owner.by === 'building') this.city.charge(e.owner.id, e.to); break
      case 'counter': this.city.tick(e.building, e.to, e.of); break

      // Вторая волна: краски, перемена вида, жертва, возвращение.
      case 'paint': {
        if (!r) break
        r.paints = e.paints
        r.view.paint(e.paints)
        if (!quiet) { fx.burst({ ...PAINT_DROPS, colors: e.paints.map((p) => ({ red: '#e2483d', blue: '#3f7fe0', yellow: '#f2b81f' })[p]) }, 12, r.centre, undefined, r.pos.y + 0.02); r.kick(0.5) }
        break
      }
      case 'kind': {
        if (!r) break
        r.reskin(new DieView({ kind: e.to, faces: r.faces, born: r.born }, r.twin), { kind: e.to, faces: r.faces })
        if (quiet) break
        fx.burst(e.to === 'wood' ? CHIPS : GLASS, 8, r.centre, undefined, r.pos.y + 0.03); fx.burst(GLINT, 4, r.centre); fx.burst(FLASH, 1, r.centre); r.kick(0.8)
        this.word(pic(e.to === 'wood' ? 'wood' : 'glass'), v1.copy(r.centre).setY(r.centre.y + 0.6), 'kind' + r.id)
        break
      }
      case 'leave': {
        if (!r) break
        this.lose(r)
        if (skipped) { r.object.visible = false; break }
        const house = e.source.by === 'building' ? this.city.houses.get(e.source.id) : undefined, to = house ? this.city.heart(house, new THREE.Vector3()) : r.pos.clone()
        r.jump(() => to, 0.8, 0.32, 3, 0.35, () => {
          r.object.visible = false
          fx.burst(WISPS, 6, to); fx.burst(MOTES, 10, to)
          if (e.given > 0) for (let i = 0; i < 4; i++) fx.fly({ ...MOTES, size: 0.24, life: 0.45, colors: ['#ffe9b0'] }, to, this.scales.mouth, 1.2, i * 0.05)
        })
        this.word(e.given > 0 ? `${pic('grave')} +${num(e.given)} ${pic('points')}` : pic('grave'), v1.copy(r.centre).setY(r.centre.y + 0.4), 'leave' + r.id)
        break
      }
      case 'revive': if (!skipped) { const at = this.origin(e.source, undefined, v1); fx.burst(WISPS, 8, at); this.word(`+1 ${pic('die')}`, v2.copy(at).setY(at.y + 0.5), 'revive' + e.die, '#b8ffd0') } break
      default: break
    }
  }

  /** Здание вырезало кубику другую грань. Резец успевает, пока кубик стоит у здания, а если ход сжат, спешит вместе с ним. */
  private recut(r: Rider, was: Pips, t: number) {
    const { view } = r, side = view.top, time = Math.max(0.14, Math.min(CUT.cut, (this.leaves[t] ?? 0) - this.now))
    view.show(side, was)
    void carve(this.stage, this.fx, view, side, r.face, time, r.size, () => r.view !== view || r.gone || view.top !== side)
  }

  /** Цель собрана: залп над казной. На последней цели города он вдвое богаче, и во всех зданиях разгораются окна. */
  private salute() {
    if (!this.goal || this.goal.done) return
    this.goal.done = true
    this.scales.volley(this.goal.big, this.calm)
    if (this.goal.big) this.city.blaze(this.scales.sign, this.calm)
    if (!this.calm) this.world.shake(this.goal.big ? 0.4 : 0.24)
  }

  /** Кубик покинул дорогу: число снимаем сразу. */
  private lose(r: Rider) { r.gone = true; if (r.tag) { this.labels.drop(r.tag); r.tag = null } }

  /** Копия: из кубика выходит голубой силуэт и встаёт следом. Над ним тот же значок, что на карте и на доме. */
  private split(e: Of<'twin'>, skipped: boolean) {
    const parent = this.riders.get(e.of)
    if (!parent) return
    const faces = parent.kind === e.kind ? parent.faces : this.run.dice.find((d: Die) => d.kind === e.kind)?.faces ?? parent.faces
    const born = parent.kind === e.kind ? parent.born : e.kind, view = new DieView({ kind: e.kind, faces, born }, true)
    view.object.quaternion.copy(parent.object.quaternion); view.object.position.copy(parent.object.position)
    const t = this.make(e.runner, view, { kind: e.kind, faces, born }, true, e.pips, e.points, parent.face, e.cell)
    t.follow(parent)
    t.hidden = parent.hidden
    view.object.visible = !t.hidden
    t.paints = parent.paints
    if (t.paints.length) view.paint(t.paints)
    if (skipped || t.hidden) return
    t.appear(); t.kick(1); parent.kick(0.2)
    const at = parent.centre
    // В толпе копии сыплются одна за другой: значок остаётся над домом, который их делает.
    const { place, at: top, lift } = this.spotOf(e, parent, 'copy')
    if (this.riders.size <= CROWD) this.word(pic('copy'), v1.copy(at).setY(at.y + 0.5), place + e.runner, undefined, 2.3)
    else if (lift) this.labels.pop(pic('copy'), top, { key: place, size: 2, life: 0.8, rank: 6, lift })
    this.fx.burst({ ...FLASH, colors: ['#c8efff'], size: 0.8, life: 0.3 }, 1, at); this.fx.burst(GLINT, 2, at); this.fx.burst(FLASHES, 5, at)
    this.fx.burst({ ...WAVE, colors: ['#a8e6ff'], size: 0.42, grow: 2.2 }, 1, v1.copy(parent.pos).setY(parent.pos.y + 0.03))
  }

  /** Счёт: комбинация, амулеты по одному, итог с тяжёлым ударом. */
  private reckon(e: LaunchEvent, skipped: boolean) {
    this.scales.count(e, skipped)
    if (skipped && e.e !== 'total') return
    if (e.e === 'combo') { const joy = Math.max(joyOf(e.combo), e.small ? joyOf(e.small.combo) : 0); if (joy) this.world.shake(joy > 1 ? 0.32 : 0.16); this.city.glow(null) }
    if (e.e === 'scoreStep' || e.e === 'paintSet') this.world.shake(0.13)
    if (e.e !== 'total') return
    // Ход доиграли мгновенно: залп всё равно за игроком.
    this.salute()
    const tier = tierOf(e.total, e.gathered, e.tribute), share = e.total / Math.max(1, e.tribute)
    this.scales.feast(this.calm ? (Math.min(1, tier) as 0 | 1) : tier, share)
    if (this.calm) return
    this.world.shake([0.35, 0.55, 0.8, 1][tier]!)
    if (!skipped) this.stage.hold([0.03, 0.05, 0.08, 0.1][tier]!)
    if (tier >= 1) this.city.wave(this.scales.sign, [0, 0.45, 0.8, 1.15][tier]!)
    if (tier === 3) void tween(this.stage, 0.9, (k) => this.grade.focus(0.75 * (1 - k)), ease.linear)
  }
}

/** Что летит от дома к кубику. Пусто: этот подарок виден на самом кубике или в казне. */
const saying = (e: LaunchEvent): string => {
  switch (e.e) {
    case 'points': return `${e.to > e.from ? '+' : '−'}${num(Math.abs(e.to - e.from))} ${pic('points')}`
    case 'range': return e.to > e.from ? `+${num(e.to - e.from)} ${pic('cells')}` : ''
    case 'twin': return pic('copy')
    case 'face': return pic(e.from + e.to === 7 ? 'flip' : e.to > e.from ? 'faceUp' : 'faceDown')
    default: return ''
  }
}
const RIGHT = new THREE.Vector3(1, 0.35, 0)
/** Дальний край плиты, где стоит её табличка: отсюда число поднимается к кубику, и его не закрывает табличка дома, который стоит ближе к игроку. */
const RIM = new THREE.Vector3(0, 0, -0.2)
/** Стук о мостовую: крошка пыли из-под ребра. */
const CLACK: Burst = { ...DUST, size: 0.12, life: 0.34, alpha: 0.32, speed: 0.5 }
/** Пламя горящего кубика. */
const BLAZE: Burst = { ...FIRE, size: 0.34, grow: 0.25, life: 0.42, speed: 0.9, spread: 0.3, around: 0.2 }
const ARC: Burst = { ...MOTES, colors: ['#ffe9b0', '#ffd27a'], size: 0.24, grow: 0.2, life: 0.45, speed: 0.1, gravity: 0, around: 0.03 }
/** Отсвет дорогого кубика на мостовой. */
const AURA: Burst = { shape: 'glow', mode: 'flat', colors: ['#ffcf70'], light: 1, size: 0.95, grow: 1.05, life: 0.24, alpha: 0.3, rise: 0.3 }
const AURA_HOT: Burst = { ...AURA, colors: ['#ff9c3a', '#ffc04a'], size: 1.15, alpha: 0.42 }
const HASTE: Burst = { ...FLASHES, colors: ['#a8dcf0', '#e0f6ff'], life: 0.4, speed: 1.6 }
