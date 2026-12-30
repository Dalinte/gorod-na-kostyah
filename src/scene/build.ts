import * as THREE from 'three'
import type { App, Hand } from '../app/contract.ts'
import type { Board, Building, BuildPreview, Cell, Command, Level, Offer, PlacedPiece, RunState, StreetId } from '../core/types.ts'
import { BUILDINGS, PIECES, REFUSALS, RING_SIGN, STAR } from '../content/index.ts'
import { landDef } from '../core/defs.ts'
import { core } from '../core/index.ts'
import { roadFixed } from '../core/lesson.ts'
import { isStar } from '../core/stars.ts'
import { kinOf } from '../ui/account.ts'
import { roadCells } from '../ui/cells.ts'
import { onDesk } from '../ui/desk.ts'
import { h, plural } from '../ui/dom.ts'
import { glyph } from '../ui/glyph.ts'
import { glyphSvg } from '../ui/glyphart.ts'
import { sayNo } from '../ui/pop.ts'
import { hideTip, showTip } from '../ui/tip.ts'
import type { City, House } from './city.ts'
import { DUST, MOTES, WAVE } from './faces.ts'
import type { Fx } from './fx.ts'
import { Heat, marked, SLICE, type Spot } from './heat.ts'
import { enough, needsRoad, touching } from './here.ts'
import { pic, type Label, type Labels } from './labels.ts'
import { Marks, Trail } from './marks.ts'
import { ghostPaint, type Models } from './models.ts'
import { Bends, gainer, onRing, type Bend } from './bends.ts'
import { archesOf, Paving, slabsOf } from './paving.ts'
import { banks, BRIDGE, bridgeCells, bridgeNo, calls, idleBridge, onWater, through } from './bridge.ts'
import { EAST, edge, higher, key, lineOf, NORTH, same, SOUTH, step, STEP, tilesOf, touchesOf, WEST, yawTo, type Dir, type Ground } from './path.ts'
import { EVERYWHERE, lackOf, reachOf, type Reach } from './reach.ts'
import type { Note, Signs } from './signs.ts'
import { Picker, type Stage } from './stage.ts'
import { stoneRow } from './stones.ts'
import { another, bestOf, compare, early, firstCity, gainOf, giftsOf, puzzled, SIGN, signed, touchWord, worthOf, type Gift, type Worth } from './worth.ts'

const YES = '#7fe3d4', NO = '#ff5a40', GOLD = '#ffd76a', STONE = '#fff0d2'
/** Кольцо вокруг звезды, к которой зовём: теплее света клеток, на зелёном оно остаётся золотым. */
const AMBER = '#ffa83a'
const SIDES: readonly Dir[] = [NORTH, EAST, SOUTH, WEST]

interface Aim { cell: Cell; building: number | null }

/** Сколько снизу занимает интерфейс: лоток, коробка с картами и кнопки над ней, в rem. */
const BELOW = 20.4
/** Сколько миллисекунд после отпускания видно, что вышло. */
const STAY = 2400
/** Столько мышь стоит над дорогой, прежде чем листок скажет, почему её незачем тянуть. Кто ведёт мышь мимо, того не дёргаем. */
const HOLD = 260
/** Столько мышь стоит на карте, прежде чем город покажет её числа: проезд мимо карт ничего не зажигает. */
const GLANCE = 150
/** Столько числа ещё видны, когда мышь ушла: от карты к карте они сменяются без темноты между ними. */
const LINGER = 90
/** Выше этой доли своей высоты крыша отдаёт мышь дороге, которая идёт за домом. */
const EAVES = 0.55
/** Во сколько закрытых точек обходится листок посередине: угол лучше, пока он закрывает не больше. То же о листке, который отошёл от мыши на ASIDE rem. */
const CENTRE = 160, FARTHER = 220, ASIDE = 4
/** Закрыл больше этого: пора искать другое место. */
const CROWDED = 700
/** Насколько число поднято над звездой, чтобы она сама осталась видна, в долях своей высоты. */
const OVER = 0.34
/** Почему за эту клетку тянуть незачем. */
const STUCK = { other: 'Потяни за другую клетку.', houses: 'Мешают здания.', empty: 'Дороге пока нечего огибать.', best: 'Дорога уже лучшая.' } as const
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16

/** Перечёркнутый сапог: дальше кубик не доедет. */
const noBoot = () => { const el = h('i', { class: 'glyph g-cells' }); el.innerHTML = glyphSvg('cells', true); return el }
/** «+40 ★» */
const gift = (tag: 'b' | 'span', w: Worth, g: Gift, cls = '') => h(tag, { class: `${cls} ${w[g] > 0 ? 'up' : 'down'}`.trim() }, signed(w[g]), glyph(SIGN[g]))
/**
 * Дорога сдвинулась у зданий, которые уже стоят: `way` 1, если подошла к ним, и −1, если отошла. Камни у таблички это показывают, но новичок смотрит на новое здание и не замечает.
 * Поэтому и прибавка в тысячи на неприметной клетке, и потеря названы словами.
 */
function shifted(run: RunState, next: Board, way: 1 | -1): string {
  const all = run.board.buildings.flatMap((b) => {
    const now = next.buildings.find((x) => x.id === b.id), n = now && same(now.cell, b.cell) && needsRoad(b.def) ? way * (touching(run, next, b).length - touching(run, run.board, b).length) : 0
    return n > 0 ? [{ def: b.def, n }] : []
  })
  if (all.length > 1) return `${all.length} ${plural(all.length, 'здание', 'здания', 'зданий')} ${way > 0 ? 'получат больше касаний' : 'потеряют касания'}.`
  if (!all.length) return ''
  const [{ def, n }] = all as [(typeof all)[0]], { name } = BUILDINGS.find((b) => b.id === def)!, many = kinOf(name) === 'pl'
  return `${name} ${way > 0 ? (many ? 'получат ещё' : 'получит ещё') : many ? 'потеряют' : 'потеряет'} ${n > 1 ? touchWord(n) : 'касание'}.`
}
/** Длина дороги в клетках кубика и сколько он проедет. */
const roadOf = (run: RunState) => ({ way: roadCells(run), range: core.rulesOf(run).range })
/**
 * Что не даёт дороге обойти клетку `at`. До неё и после неё дорога может пройти по свободной земле.
 * Мешают занятые клетки, которые касаются обеих этих частей: убери любую, и дорога пройдёт. Дальние не показываем.
 */
function walls(board: Board, ground: Ground, at: Cell): Cell[] {
  const street = board.streets.find((s) => s.cells.some((c) => same(c, at)))
  if (!street) return []
  const line = lineOf(street), k = line.findIndex((c) => same(c, at)), bridges = new Set(board.pieces.filter((p) => p.def === 'bridge').map((p) => key(p.cell)))
  const paved = new Set(board.streets.flatMap((s) => s.cells.map(key))), houses = new Set(board.buildings.map((b) => key(b.cell)))
  const near = (c: Cell) => SIDES.map((d) => step(c, d)).filter((n) => ground.inside(n))
  const open = (c: Cell) => (ground.land.map[c[1]]![c[0]] === '.' || bridges.has(key(c))) && !houses.has(key(c)) && !paved.has(key(c))
  /** Куда дойдёт эта часть дороги по свободным клеткам. */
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

/**
 * Рука игрока в городе: тянет дорогу, ставит дома и детали, ведёт боковую дорогу от указателя.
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
  /** Новые клетки, до которых кубик уже не доедет. */
  private readonly far: Paving
  private readonly glow = ghostPaint(YES, 1)
  private readonly frames = new Marks('frame')
  private readonly rings = new Marks('ring', 8)
  private readonly dots = new Marks('stone')
  private readonly trail: Trail
  /** Пунктир дороги, которую стоит проложить. */
  private readonly dashes: Trail
  private readonly heat: Heat
  private readonly bends: Bends
  private readonly signs: Signs
  /** Прибавки на клетках. `best`: место из лучших, его число важнее остальных. */
  private readonly numbers: { label: Label; cell: Cell; best: boolean }[] = []
  private numbersFor: object | null = null
  /** Счёт затянулся, и его числа встают на клетки по одному: чей это счёт и сколько мест из него уже пройдено. */
  private some: { of: object; done: number } | null = null
  /** Перечёркнутые сапоги там, где кубик встанет. */
  private readonly boots: Label[] = []
  private callsFor = ''

  /** Призрак дома или детали: плавно идёт за мышью и чуть парит. */
  private readonly phantom = { group: new THREE.Group(), paint: ghostPaint(YES, 0.8), name: '', to: new THREE.Vector3(), float: 0.05, top: 0 }
  /** Касания, по которым сейчас бегут огоньки от дороги к домам. */
  private passes: { from: THREE.Vector3; to: THREE.Vector3 }[] = []
  private spark = 0
  private turnOf = 0

  private ground: Ground | null = null
  private aim: Aim | null = null
  private mouse: PointerEvent | null = null
  private queued = false
  private alive = false
  private drag: { street: StreetId; grab: Cell; moved: boolean } | null = null
  /** Клетка поставленного указателя: ждём, куда вести боковую дорогу. */
  private sign: Cell | null = null
  private command: Command | null = null
  private last = ''

  constructor(app: App, stage: Stage, models: Models, city: City, signs: Signs, fx: Fx, labels: Labels, overlay: HTMLElement) {
    this.app = app; this.stage = stage; this.models = models; this.city = city; this.signs = signs; this.fx = fx; this.labels = labels
    this.picker = new Picker(stage)
    this.trail = new Trail(stage)
    this.dashes = new Trail(stage, 'dashes')
    this.heat = new Heat(stage)
    this.heat.onReady = () => this.count()
    this.heat.onHouses = () => this.beckon()
    this.heat.onSome = () => this.count()
    this.bends = new Bends(app)
    this.bends.onReady = () => this.tell()
    this.bends.onAimed = () => this.refresh()
    calls.show = (bend) => { this.asked = performance.now(); if (this.shown !== bend && this.open && app.hand.kind === 'empty') { this.shown = bend; this.refresh() } }
    this.glow.emissiveIntensity = 0.12
    this.same = new Paving(models)
    this.fresh = new Paving(models, stoneGlow(), 0.13, 0.1)
    this.far = new Paving(models, stoneGlow('#ff2a10', '#c0301c', 0.2), 0.13, 0.1)
    this.show.add(this.same.group, this.fresh.group, this.far.group, this.frames.mesh, this.rings.mesh, this.dots.mesh, this.trail.mesh, this.dashes.mesh, this.heat.mesh, this.phantom.group)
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
    // Взял карту, хотя бы клавишей: город отвечает о ней, а не о той, где лежит мышь. Навёлся на другую потом: снова о той, на которую смотрит.
    app.on('hand', (hand) => { this.sign = null; this.drag = null; if (hand.kind !== 'empty') { clearTimeout(this.glance); this.peek = null } this.refresh() })
    app.on('state', () => { this.sign = null; this.drag = null; if (this.peek?.of !== app.run?.offers) this.peek = null; this.refresh() })
    app.on('busy', () => this.refresh())
    app.on('hover', (what) => { city.glow(what && 'building' in what ? what.building : null); this.look(what && 'offer' in what ? what.offer : null, what ? 0 : LINGER) })
  }

  /** Карта дома под мышью. В руке её ещё нет, а город уже показывает её числа. `of`: карты, среди которых она лежит. */
  private peek: { offer: number; of: readonly Offer[] } | null = null
  private glance = 0
  /** Мышь пришла на карту или ушла с неё. `wait`: сколько прежние числа ещё стоят, если мышь ушла в никуда. */
  private look(offer: number | null, wait: number) {
    clearTimeout(this.glance)
    if (offer === null && !this.peek) return
    // Наведение приходит и посреди перерисовки, поэтому меняемся всегда чуть позже.
    this.glance = window.setTimeout(() => {
      const of = this.app.run?.offers, now = offer !== null && of?.[offer]?.kind === 'building' ? { offer, of } : null
      if (now?.offer === this.peek?.offer && now?.of === this.peek?.of) return
      this.peek = now
      // Сам город меряем до первого кадра и только раз: иначе первая примерка считала бы сразу два города, нынешний и новый.
      if (now && !this.fog) core.totalOf(this.app.run!)
      this.refresh()
    }, offer === null ? wait : GLANCE)
  }
  /** Что примеряем к клеткам: карту под мышью, а без неё то, что в руке. Мышь над полем: там уже своя примерка. В тумане карта молчит. */
  private get held(): Hand {
    const { hand, run } = this.app, { peek } = this
    if (!peek || !this.open || this.drag || this.fog || run!.offers !== peek.of || (hand.kind !== 'empty' && (hand.kind !== 'offer' || this.aim))) return hand
    return { kind: 'offer', offer: peek.offer }
  }

  /** Другой город или меню: итог прошлого изгиба уже не о нём. */
  enter(ground: Ground | null) { this.ground = ground; this.forget(); this.refresh() }

  private get open() { return this.looking && this.app.run!.phase === 'build' }
  /** Рассматривать дома можно и в лотке, и в лавке: строить только на стройке. */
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
    if (!street || this.fixed) return
    this.drag = { street, grab: this.aim.cell, moved: false }
    this.stage.canvas.setPointerCapture(e.pointerId)
    this.refresh()
  }

  /** Кубики уже брошены, а игрок тянет дорогу или щёлкает по дому. */
  private late(e: PointerEvent) {
    const a = this.looking && this.app.run!.phase === 'tray' ? this.at(e) : null
    if (!a) return
    const what = a.building !== null ? 'Здания' : this.pieceAt(a.cell) ? 'Детали' : this.streetAt(a.cell) && !this.fixed ? 'Дорогу' : null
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
      // Отпустил там, куда дороге не дойти: причина остаётся у мыши, а не пропадает вместе с листком.
      else if (moved) sayNo(this.why(grab, this.aim?.cell ?? null))
      this.refresh()
      return
    }
    const hand = this.app.hand
    if (hand.kind === 'empty') { if (this.aim?.building != null) this.app.pick(this.aim.building); else if (this.aim && this.idles(this.aim.cell)) this.lift(this.aim.cell); return }
    // Мосту здесь не место: он возвращается в ящик, а причина остаётся у мыши.
    if (hand.kind === 'piece' && hand.piece === BRIDGE) { const no = this.aim ? bridgeNo(this.app.run!, this.aim.cell) : 'Поставь мост на воду или на дорогу.'; if (no) { this.app.hold({ kind: 'empty' }); sayNo(no); return } }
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

  /** Команда принята: копия листка остаётся ещё на две секунды, чтобы было видно, что вышло. */
  private echo(send: () => boolean): boolean {
    const copy = this.plan.classList.contains('on') && this.plan.dataset.ok === 'true' ? (this.plan.cloneNode(true) as HTMLElement) : null
    this.forget()
    if (!send()) return false
    if (copy) {
      this.plan.after(copy)
      copy.classList.add('stay')
      this.stays = { copy, timer: window.setTimeout(() => this.forget(), STAY) }
    }
    return true
  }
  private stays: { copy: HTMLElement; timer: number } | null = null
  /** Игрок взялся за новое дело: итог прошлого больше не нужен. */
  private forget() {
    if (!this.stays) return
    clearTimeout(this.stays.timer)
    this.stays.copy.remove()
    this.stays = null
  }

  /** Почему дорогу не дотянуть до этой клетки. `to` null: мышь за краем города. */
  private why(grab: Cell, to: Cell | null): string {
    if (this.isEnd(grab)) return this.pinned(grab)
    const ground = to && this.ground!.land.map[to[1]]?.[to[0]]
    if (!ground) return 'За край города дорога не выйдет.'
    if (this.streetAt(to)) return 'Здесь дорога уже идёт.'
    if (ground === '~') return REFUSALS.needsBridge
    if (ground !== '.' || this.app.run!.board.buildings.some((b) => same(b.cell, to))) return REFUSALS.cellTaken
    return 'Сюда дорога не дотянется: рядом занято.'
  }

  private lift(cell: Cell) {
    const piece = this.pieceAt(cell)
    if (!piece || piece.fixed) return
    hideTip(this)
    if (this.app.send({ type: 'liftPiece', at: cell })) this.app.hold({ kind: 'piece', piece: piece.def })
  }

  /** В этом раунде урока дорогу не двигают: она лежит как есть и на мышь не отвечает. */
  private get fixed() { return !!this.app.run && roadFixed(this.app.run) !== null }
  private isSign = (piece: string) => !!PIECES.find((p) => p.id === piece)?.sign
  /** Здесь стоит мост игрока, а дорога через него не идёт. */
  private idles(cell: Cell) { const at = this.app.run && idleBridge(this.app.run); return !!at && same(at, cell) }
  private pieceAt(cell: Cell): PlacedPiece | undefined { return this.app.run?.board.pieces.find((p) => same(p.cell, cell)) }

  // ───────── Что под мышью ─────────

  private at(e: PointerEvent): Aim | null {
    const g = this.ground
    if (!g) return null
    const r = this.stage.canvas.getBoundingClientRect()
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.stage.camera)
    const ground = this.under(g), twins = this.drag ? [] : this.twins(this.app.hand).flatMap((b) => this.city.houses.get(b.id) ?? [])
    // Карта поднимет это здание: оно ловит мышь целиком, вместе с крышей и словом над ней. Иначе карта, отпущенная на крышу, ушла бы на клетку позади.
    if (twins.length) {
      const named = this.signs.under(e.clientX, e.clientY, twins.map((x) => x.id)), twin = twins.find((x) => x.id === named) ?? this.owner(this.picker.at(e, twins.map((x) => x.group))?.object, twins)
      if (twin) return { cell: twin.cell, building: null }
    }
    // С пустой рукой наводимся на сам дом, а не на клетку за его крышей. Но верх крыши заходит на дорогу позади, и там он уступает ей: иначе за дорогу не взяться.
    if (this.app.hand.kind === 'empty' && !this.drag) {
      const all = [...this.city.houses.values()], hit = this.picker.at(e, all.map((x) => x.group)), x = this.owner(hit?.object, all)
      if (x) {
        const behind = !!ground && this.open && !this.fixed && !same(ground, x.cell) && hit!.point.y - x.group.position.y > EAVES * x.top && !!this.streetAt(ground)
        return behind ? { cell: ground, building: null } : { cell: x.cell, building: x.id }
      }
    }
    return ground && { cell: ground, building: null }
  }
  /** Чья это часть модели. */
  private owner(part: THREE.Object3D | undefined, houses: readonly House[]): House | undefined {
    for (let o: THREE.Object3D | null = part ?? null; o; o = o.parent) { const x = houses.find((h) => h.group === o); if (x) return x }
    return undefined
  }
  /** Клетка земли под лучом мыши. */
  private under(g: Ground): Cell | null {
    const p = new THREE.Vector3()
    for (const level of [2, 1, 0]) {
      if (!this.ray.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), -level * STEP), p)) continue
      const cell: Cell = [Math.round(p.x), Math.round(p.z)]
      if (g.inside(cell) && g.level(cell) === level) return cell
    }
    return null
  }

  private streetAt(cell: Cell): StreetId | null {
    return this.app.run?.board.streets.find((s) => s.cells.some((c) => same(c, cell)))?.id ?? null
  }
  /** Концы дороги закреплены у ворот и казны, а на Ярмарке ещё начало кольца: въезд и клетка со знаком. */
  private isEnd(cell: Cell) { const s = this.app.run?.board.streets.find((x) => !x.from && x.cells.some((c) => same(c, cell))); return !!s && (same(s.cells[0]!, cell) || (!s.into && same(s.cells.at(-1)!, cell)) || onRing(this.app.run!, cell)) }
  /** Почему эту клетку дороги не потянуть. */
  private pinned(cell: Cell) { return onRing(this.app.run!, cell) ? 'Начало кольца закреплено. Тяни остальное кольцо.' : 'Концы дороги закреплены.' }

  /** Дом на дороге: она обходит его той стороной, с которой прибавка больше. Эту же прибавку обещает клетка. Отказ остаётся, когда не проходит ни одна. */
  private around(a: Aim, make: (side: 'left' | 'right') => Command): Command {
    const left = make('left')
    if (!this.streetAt(a.cell)) return left
    const right = make('right'), [one, two] = [left, right].map((c) => worthOf(this.app.preview(c)))
    return two && (!one || compare(two, one) > 0) ? right : left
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
      clearTimeout(this.greeting)
      if (this.last !== 'closed') { this.last = 'closed'; hideTip(this); this.clear(); this.forget(); this.heat.hide(); this.count(); this.lure(); this.beckon(); this.signs.pale(false); this.city.stars.trial(null); this.phantom.group.visible = false; canvas.style.cursor = ''; this.hovered(null) }
      return
    }
    const { hand } = this.app, { held } = this, a = this.aim
    if (this.drag && this.mouse && !(a && same(a.cell, this.drag.grab))) this.drag.moved = true
    const mark = JSON.stringify([a?.cell, a?.building, hand, held, this.drag, this.sign])
    if (mark !== this.last) {
      this.last = mark
      this.clear()
      this.command = this.open ? this.wish() : null
      const idle = !this.open || (hand.kind === 'empty' && !this.drag)
      this.hovered(idle && a ? (a.building !== null ? { building: a.building } : { cell: a.cell }) : null)
      this.signs.pale(!idle || held !== hand)
      if (idle) this.point()
      else this.fit()
      if (idle || !(a || this.foresees)) this.phantom.group.visible = false
      this.city.stars.trial(this.tried)
      this.warm()
      this.count()
      this.lure()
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

  /** Осветить клетки, куда можно положить то, что в руке, или куда дотянется дорога. Прогноз скрыт: светятся одинаково. */
  private warm() {
    const { run } = this.app, hand = this.held, peeks = hand !== this.app.hand
    this.beckon()
    const weigh = !this.blind
    this.heat.slice = peeks ? SLICE.calm : SLICE.busy
    this.heat.stepped = early(run)
    if (!this.open || !run) { this.heat.hide(); return }
    if (hand.kind === 'empty') { this.stretch(run, weigh); return }
    this.heat.show(run, JSON.stringify([hand, this.sign, weigh]), weigh, () => this.places(run, weigh))
    // Зовёт здание: куда бы мышь ни ушла, его кольцо не слабеет.
    this.heat.under(peeks ? null : this.aim?.cell ?? null, this.twins(hand).length ? 1 : undefined)
  }
  /** Здания, которые поднимет эта карта. */
  private twins(hand: Hand): readonly Building[] {
    const run = this.app.run, offer = this.open && hand.kind === 'offer' ? run!.offers?.[hand.offer] : undefined
    return offer?.kind === 'building' ? run!.board.buildings.filter((b) => b.def === offer.def && b.level < 3) : []
  }
  /** Куда дотянется дорога: клетка под мышью или захваченная. Звёзды, до которых она дойдёт с прибавкой, обведены: это цели. */
  private stretch(run: RunState, weigh: boolean) {
    if (this.fixed) { this.heat.hide(); return }
    const a = this.aim, over = a && a.building === null && !this.isEnd(a.cell) ? this.streetAt(a.cell) : null
    const from = this.drag ? { street: this.drag.street, grab: this.drag.grab } : over ? { street: over, grab: a!.cell } : null
    if (!from || this.isEnd(from.grab)) { this.heat.hide(); return }
    this.heat.show(run, 'изгиб ' + from.street + key(from.grab) + weigh, weigh, () => this.reach(run, from.street, from.grab))
    // Пока дорогу не взяли, свет спокойнее: игрок ещё только смотрит.
    this.heat.under(this.drag ? a?.cell ?? null : from.grab, this.drag && a && !same(a.cell, this.drag.grab) ? 0.6 : this.drag ? 1 : 0.75)
    this.pulls = true
  }
  /** Мышь на дороге или держит её: звёзды стали целями. */
  private pulls = false
  /** Обвести цели: звёзды, до которых дотянется клетка под мышью, и звезду в конце пунктира. Пока места не примерены, обведены все, что лежат в траве. */
  private ringed() {
    this.rings.clear()
    const g = this.ground, n = this.heat.ready, over = this.drag ? this.aim?.cell : undefined
    if (!g) return
    for (const s of this.city.stars.all) {
      const i = n ? n.spots.findIndex((x) => same(x.cell, s.cell)) : -1, w = i < 0 ? null : n!.gains[i]!
      const goal = !!this.bent && same(this.bent.to, s.cell), able = this.pulls && !this.streetAt(s.cell) && !(over && same(over, s.cell)) && (!n || (this.blind ? !!w : gainOf(w) > 0))
      if (goal || able) this.rings.add(g.at(s.cell, 0.075), AMBER, goal ? 1.5 : 0.95)
    }
  }
  private reach(run: RunState, street: StreetId, grab: Cell): Spot[] {
    const g = this.ground!
    return this.free(run).filter((c) => !same(c, grab)).map((cell) => ({ cell, at: g.at(cell, 0.035), sure: false, tries: [() => this.bends.gain(street, grab, cell)] }))
  }
  /** Свободные клетки: туда может прийти дорога. */
  private free(run: RunState): Cell[] {
    const { map } = this.ground!.land, taken = new Set([...run.board.buildings.map((b) => key(b.cell)), ...run.board.streets.flatMap((s) => s.cells.map(key))])
    return map.flatMap((row, y) => [...row].flatMap((c, x) => (c === '.' && !taken.has(x + ',' + y) ? [[x, y] as Cell] : [])))
  }

  /**
   * Прибавки на клетках: видно, куда ставить и куда тянуть. Подписано всё выгодное, лучшее крупнее. Клетка под мышью молчит: о ней говорит листок.
   * В первых уроках вместо звёзд камни: сколько касаний будет у здания. Карта поднимет то, что уже стоит, и клетки молчат все: говорит само здание.
   */
  private count() {
    const ready = this.blind ? null : this.heat.ready, some = this.blind ? null : this.heat.some, own = this.aim && !(this.app.hand.kind === 'empty' && !this.drag) ? this.aim.cell : null, bare = early(this.app.run)
    if (ready !== this.numbersFor || (this.some && this.some.of !== some)) {
      // Число, которое встало на клетку до конца счёта, стоит и дальше: второй раз оно не выскакивает.
      const stood = new Set(this.some && this.some.of === ready ? this.numbers.map((n) => key(n.cell)) : [])
      this.numbersFor = ready
      this.some = null
      for (const { label } of this.numbers.splice(0)) this.labels.drop(label)
      this.callsFor = ''
      this.beckon()
      if (ready && !ready.spots.some((s) => s.house)) marked(ready.gains, bare).forEach((how, i) => { if (how) this.number(ready.spots[i]!, ready.gains[i]!, how === 'best', stood.has(key(ready.spots[i]!.cell))) })
      // Подсказка карты закрывает часть поля: лучшее число она скажет сама. А о карте, которая не даст ничего нигде, скажет надпись над полем.
      const { held } = this
      const top = (house: boolean) => bestOf(ready!.gains.filter((_, i) => !!ready!.spots[i]!.house === house))
      if (ready && held.kind === 'offer') this.app.weighed(held.offer, top(false), top(true))
      // Числа появились позже листка: пусть он выберет место заново.
      this.corner = -1
      this.ringed()
    }
    // Пустая клетка читается как «здесь пользы нет», и карту возвращали, не дождавшись чисел. Какое из них лучшее, станет ясно в конце: тогда лучшие вырастут.
    if (some && !bare && !some.spots.some((s) => s.house)) {
      let i = this.some?.done ?? 0
      for (; i < some.gains.length; i++) if (gainOf(some.gains[i]!) > 0) this.number(some.spots[i]!, some.gains[i]!, false)
      this.some = { of: some, done: i }
    }
    for (const { label, cell } of this.numbers) label.on = !(own && same(own, cell))
    this.lone()
    this.signs.yield(this.notes())
    this.tell()
    this.follow()
  }
  /** Прибавка на клетке: звёзды, а в первых уроках камни касаний. `stood`: число здесь уже стояло. */
  private number(spot: Spot, w: Worth, best: boolean, stood = false) {
    const g = this.ground, bare = early(this.app.run), [main] = giftsOf(w), touches = bare ? w.touches ?? 0 : 0
    if (bare && !touches) return
    const wide = g ? Math.abs(this.stage.project(g.at([1, 1])).x - this.stage.project(g.at([0, 1])).x) / rem() : 6
    const text = touches ? pic('stone').repeat(touches) : signed(w[main!]) + pic(SIGN[main!]), em = touches ? 1.04 * touches : 0.58 * text.length + 0.6
    // Число не шире своей клетки: иначе соседние слились бы в одно.
    const label = this.labels.hang(best ? Math.min(touches ? 2.2 : 1.95, (0.94 * wide) / em) : Math.min(1.5, (0.8 * wide) / em), best ? '#fff4d2' : '#f5e9ca', best ? 82 : 80, stood)
    label.at.copy(spot.at); label.text = text; label.still = true; label.lift = label.size * -0.18; label.bump = stood && !best ? 0 : 0.35; label.ink = best || touches ? 1 : 0.86
    // Число стоит за плитой: звезда, к которой зовут, должна быть видна сама.
    if (this.city.stars.has(spot.cell)) this.above(label, spot.cell)
    this.numbers.push({ label, cell: spot.cell, best })
  }
  private above(label: Label, cell: Cell) { label.at.copy(this.ground!.at(cell, 0.1)).z -= 0.42; label.lift = label.size * OVER }

  private waiting = 0
  /** Над дорогой нет ни одного числа: листок говорит, почему тянуть незачем, и показывает, в чём дело. */
  private tell() {
    clearTimeout(this.waiting)
    const a = this.aim, { run } = this.app, hand = this.held, street = a && a.building === null ? this.streetAt(a.cell) : null
    if (!this.open || !run || this.fixed || hand.kind !== 'empty' || !a || !street || (this.drag ? !same(a.cell, this.drag.grab) : this.pieceAt(a.cell))) return
    let text = this.pinned(a.cell), show = () => {}
    if (!this.isEnd(a.cell)) {
      const ready = this.blind ? null : this.heat.ready, stuck = ready && !ready.gains.some((w) => gainOf(w) > 0) ? this.bends.stuck(street, this.free(run)) : null
      if (!stuck) return
      text = STUCK[stuck.why]
      show = () => {
        for (const c of stuck.cells) this.frames.add(this.ground!.at(c, 0.1), stuck.why === 'houses' ? NO : GOLD, 1.6)
        if (stuck.why === 'houses') this.signs.blame(stuck.cells)
      }
    }
    const say = () => {
      // Итог прошлого изгиба ещё на экране: сначала его дочитают.
      if (this.stays) { this.waiting = window.setTimeout(say, HOLD); return }
      show()
      this.note(null, [text])
      this.follow()
      this.stage.invalidate()
    }
    if (this.drag) say()
    else this.waiting = window.setTimeout(say, HOLD)
  }

  // ───────── Дорога, которую стоит проложить ─────────

  /** Изгиб, о котором говорит подсказка на экране. */
  private shown: Bend | null = null
  /** Город после примерки: в нём звезда может оказаться в дороге. null: примерки нет. */
  private tried: Board | null = null
  /** Изгиб, который сейчас лежит пунктиром. */
  private bent: Bend | null = null
  /** Число на цели пунктира. Живёт, пока цель та же. */
  private goal: { label: Label; mark: string; cell: Cell } | null = null
  private pulse = 0

  /** Звезда под мышью: лучший изгиб к ней. undefined: он ещё считается, null: дороге туда не дойти или мышь не на звезде. */
  private starry(): Bend | null | undefined {
    const a = this.aim
    return this.open && !this.drag && !this.fixed && this.app.hand.kind === 'empty' && a && a.building === null && (this.city.stars.has(a.cell) || this.idles(a.cell)) && !this.streetAt(a.cell) ? this.bends.toward(a.cell) : null
  }
  /**
   * Пунктир новой дороги от клетки, за которую её тянут, до цели, и число на самой цели. Пока подсказка об изгибе на экране, он лежит всё время, где бы ни была мышь.
   * Без подсказки он ложится к звезде, на которую навёлся игрок.
   */
  private lure() {
    const run = this.app.run, g = this.ground, at = this.drag && this.aim ? this.aim.cell : null, wish = this.open ? this.shown ?? this.starry() ?? null : null
    // Дорогу уже довели до цели: дальше говорят сама дорога и листок.
    const bend = wish && !(at && same(at, wish.to)) ? wish : null, old = bend && run?.board.streets.find((s) => s.id === bend.street), cells = old && this.app.bend(bend.street, bend.grab, bend.to)
    this.bent = cells ? bend : null
    if (cells && bend && g) {
      const was = new Set(old.cells.map(key)), fresh = new Set(cells.map(key).filter((c) => !was.has(c)))
      this.dashes.draw([{ ...old, cells }], g, '#fff6dc', this.bridges(run!.board), fresh)
      if (!this.drag) this.frames.add(g.at(bend.grab, 0.1), GOLD, 1.1)
      if (!this.city.stars.has(bend.to)) this.frames.add(g.at(bend.to, 0.1), GOLD, 1.7)
    }
    this.price(this.bent)
    this.ringed()
    this.stage.invalidate()
  }
  /** «+31 ★» на цели. Такое же число уже поставила подсветка: второго не надо. */
  private price(bend: Bend | null) {
    const run = this.app.run, bare = early(run), [main] = bend ? giftsOf(bend.gain) : [], touches = bend && bare ? bend.gain.touches ?? 0 : 0
    const text = !bend || this.fog || (!main && !touches) ? '' : touches ? pic('stone').repeat(touches) : signed(bend.gain[main!]) + pic(SIGN[main!]), mark = text && bend ? key(bend.to) + text : ''
    if (mark !== (this.goal?.mark ?? '')) {
      if (this.goal) this.labels.drop(this.goal.label)
      this.goal = null
      if (mark && bend) {
        const label = this.labels.hang(touches ? 2 : 1.95, !touches && bend.gain[main!] < 0 ? '#ffb09a' : '#fff4d2', 84)
        label.text = text; label.still = true; label.bump = 0.5
        if (this.city.stars.has(bend.to)) this.above(label, bend.to)
        else { label.at.copy(this.ground!.at(bend.to, 0.035)); label.lift = label.size * -0.18 }
        this.goal = { label, mark, cell: bend.to }
      }
    }
    this.lone()
    this.signs.yield(this.notes())
  }
  /** На клетке стоит одно число: подсветка уже подписала цель, и второе такое же молчит. */
  private lone() { if (this.goal) this.goal.label.on = !this.numbers.some((n) => n.label.on && same(n.cell, this.goal!.cell)) }

  private asked = 0
  private asks = 0
  /**
   * Клетка, за которую выгоднее всего потянуть дорогу. null: такого изгиба нет, он ещё считается или рука занята.
   * Подсказка на экране спрашивает место каждый кадр. По этому сцена и узнаёт о ней: светит, куда тянуть.
   */
  bend(end: 'grab' | 'to' = 'grab'): Cell | null {
    const run = this.app.run
    if (!run || !this.open || this.fixed || this.app.hand.kind !== 'empty' || this.fog || (!run.stats.launches && !run.lesson)) return null
    const best = this.bends.best(this.free(run)), now = performance.now()
    this.asks = now - this.asked < 120 ? this.asks + 1 : 0
    this.asked = now
    if (best && this.asks > 1 && this.shown !== best) { this.shown = best; this.refresh() }
    return best?.[end] ?? null
  }
  private get fog() { return !!this.app.run && this.app.rules().hideForecast > 0 }
  /** Прибавок на поле не показываем: их скрыл туман, или это задача урока, или первый свой город, и место игрок ищет сам. */
  private get blind() { return this.fog || puzzled(this.app.run) || this.equal || (firstCity(this.app) && (this.held.kind === 'offer' || this.held.kind === 'building')) }
  /** Урок, а в руке здание, которому хватает одного касания: все места у дороги для него равны, и мерить их камнями значило бы сбить с толку. */
  private get equal() { const { run } = this.app, hand = this.held, card = early(run) && hand.kind === 'offer' ? run!.offers?.[hand.offer] : undefined; return card?.kind === 'building' && enough(card.def, 1) === 1 }

  /**
   * Такое же здание уже стоит, и карта его поднимет. Карта в руке или под мышью: оно светится всё, а над ним крупно «Улучшить» и сколько это прибавит.
   * Зданий несколько: горят все, слово достаётся лучшему. Карта просто лежит среди остальных: шеврон и ровный свет у основания.
   */
  private beckon() {
    const { run } = this.app, hand = this.held, twins = this.twins(hand), add = twins.length && hand.kind === 'offer' ? (run!.offers![hand.offer] as { level: number }).level : 0
    const worths = twins.map((b) => (this.fog || early(run) ? undefined : this.heat.raise(b.cell))), top = worths.includes(undefined) ? null : bestOf(worths as (Worth | null)[])
    const ups = new Map(twins.map((b, i) => [b.id, { level: Math.min(3, b.level + add), worth: worths[i] ?? null, best: !top || worths[i] === top }]))
    const cards = this.open && hand.kind === 'empty' ? run!.offers ?? [] : [], may = new Set(run?.board.buildings.filter((b) => b.level < 3 && cards.some((o) => o.kind === 'building' && o.def === b.def)).map((b) => b.id))
    const mark = JSON.stringify([[...ups], [...may]])
    if (mark === this.callsFor) return
    this.callsFor = mark
    this.city.beckon(new Set(ups.keys()))
    this.city.hint(may)
    this.signs.call(ups, may)
  }

  /** Все места для предмета в руке или карты под мышью и чем проверить каждое. Считает их ядро, порядок и порции держит Heat. */
  private places(run: RunState, weigh: boolean): Spot[] {
    const g = this.ground!, hand = this.held, out: Spot[] = [], { board } = run, { tiles } = tilesOf(board), paved = board.streets.flatMap((s) => s.cells)
    const gain = (command: Command) => {
      const p = this.app.preview(command), worth = worthOf(p), at = command.type === 'take' ? command.at : command.type === 'moveBuilding' ? command.to : null
      const own = at && p.board?.buildings.find((b) => same(b.cell, at))
      return worth && own ? { ...worth, touches: touching(run, p.board!, own).length } : worth
    }
    const add = (cell: Cell, sure: boolean, tries: Spot['tries'], house = false) => {
      const road = tiles.get(key(cell)), up = road?.arms.filter((d) => higher(g, cell, d)) ?? []
      out.push({ cell, at: g.at(cell, road ? 0.1 : 0.035), rise: up.length === 1 ? up[0] : undefined, house, sure, tries })
    }
    if (hand.kind === 'piece' && hand.piece === BRIDGE) {
      // Мост сам по себе ничего не меняет: клетка воды стоит столько, сколько лучшая дорога через неё.
      for (const cell of bridgeCells(run)) add(cell, true, [() => (onWater(run, cell) && weigh && through(run, cell)?.gain) || { stars: 0, coins: 0, forever: 0 }])
      return out
    }
    const joints = new Set(board.streets.flatMap((s) => [s.from, s.into]).filter((c) => !!c).map((c) => key(c)))
    const offer = hand.kind === 'offer' ? run.offers?.[hand.offer] : undefined
    for (let y = 0; y < g.land.size[1]; y++) for (let x = 0; x < g.land.size[0]; x++) {
      const cell: Cell = [x, y], street = paved.some((c) => same(c, cell)), house = board.buildings.find((b) => same(b.cell, cell))
      if (hand.kind === 'offer' || hand.kind === 'building') {
        if (hand.kind === 'offer' && offer?.kind !== 'building') return []
        const put = (side: 'left' | 'right') => () => gain(hand.kind === 'offer' ? { type: 'take', offer: hand.offer, at: cell, side } : { type: 'moveBuilding', building: hand.building, to: cell, side })
        // Такой же дом можно поднять. На дороге дом встаёт с любой стороны, где она его обойдёт.
        if (house) { if (offer?.kind === 'building' && offer.def === house.def && house.level < 3) add(cell, true, [put('left')], true) }
        // Обойдёт ли дорога дом на этой клетке, знает только ядро. Поэтому клетка загорается после примерки, а не обещает лишнего.
        else if (street) { if (!this.isEnd(cell) && !this.pieceAt(cell) && !joints.has(key(cell))) add(cell, false, [put('left'), put('right')]) }
        else if (g.land.map[y]![x] === '.') add(cell, true, [put('left')])
      } else if (hand.kind === 'piece') {
        const { piece } = hand, branch = (from: Cell, into: Cell) => () => {
          const cells = this.app.sideStreet(from, into)
          return cells ? gain({ type: 'layPiece', piece, at: from, branch: { cells, into } }) : null
        }
        if (this.sign) { if (street && !same(cell, this.sign)) add(cell, true, [branch(this.sign, cell)]); continue }
        if (house || (!street && g.land.map[y]![x] !== '~')) continue
        // Указатель сам по себе ничего не меняет: его место стоит столько, сколько лучшая боковая дорога отсюда.
        const roads = weigh && street && this.isSign(piece) ? paved.filter((c) => !same(c, cell)).map((c) => branch(cell, c)) : []
        add(cell, street, [() => gain({ type: 'layPiece', piece, at: cell }), ...roads])
      }
    }
    return out.sort((a, b) => Number(!!b.house) - Number(!!a.house))
  }

  /** Пустая рука: дом показывает свои касания, дорога просит потянуть её, деталь рассказывает о себе. */
  private point() {
    const a = this.aim, canvas = this.stage.canvas, run = this.app.run!, g = this.ground!, road = !!a && a.building === null && this.streetAt(a.cell) !== null && !this.fixed
    hideTip(this)
    clearTimeout(this.greeting)
    canvas.style.cursor = !a || !this.open ? '' : a.building !== null ? 'pointer' : road && !this.isEnd(a.cell) ? 'grab' : ''
    if (!a) return
    if (a.building === null && this.city.stars.has(a.cell)) this.introduce(a.cell)
    if (a.building !== null) { const b = run.board.buildings.find((x) => x.id === a.building); if (b) this.touch(touching(run, run.board, b).map((cell) => ({ cell, at: a.cell })), true); return }
    if (this.open && this.idles(a.cell)) {
      const p = this.stage.project(g.at(a.cell, 0.5)), def = PIECES.find((x) => x.id === BRIDGE)!
      canvas.style.cursor = 'pointer'
      showTip({ title: def.name, text: def.text, foot: 'Щёлкни, чтобы взять.' }, { x: p.x, y: p.y }, this)
      return
    }
    if (this.present(a.cell)) return
    if (!road || !this.open) return
    const piece = this.pieceAt(a.cell), def = piece && PIECES.find((p) => p.id === piece.def)
    if (def) {
      const p = this.stage.project(g.at(a.cell, 0.4))
      showTip({ title: def.name, text: def.text, foot: piece.fixed ? 'Этот мост стоял здесь всегда.' : 'Щёлкни, чтобы взять. Потяни, чтобы согнуть дорогу.' }, { x: p.x, y: p.y }, this)
    }
    // Концы дороги закреплены: они не светятся, будто за них можно взяться, а листок говорит почему.
    if (!this.isEnd(a.cell)) this.frames.add(g.at(a.cell, 0.1), GOLD, 0.9)
  }

  /** Карусель и малая казна рассказывают о своём правиле, и пока кубики лежат в лотке, тоже: в этот миг оно и нужно. Клетка со знаком кольца говорит то же самое. */
  private present(cell: Cell): boolean {
    const { ring, small } = landDef(this.app.run!.land), turn = !!ring && same(ring.from, cell)
    const tip = ring && (turn || same(ring.around, cell)) ? { title: RING_SIGN.name, text: RING_SIGN.text, best: RING_SIGN.tip, foot: turn && this.open ? this.pinned(cell) : undefined }
      : small && same(small, cell) ? { title: 'Малая казна', text: 'Считает одинаковые грани всех кубиков, которые проехали мимо.', best: 'Собери в большой казне стрит: множители перемножатся.' } : null
    if (!tip) return false
    // Та же сценка, что на карточке земли: её можно пересмотреть в любой миг. Самого предмета подсказка не закрывает.
    const g = this.ground!, foot = this.stage.project(g.at(cell).add(new THREE.Vector3(-0.5, 0, 0.45))), top = this.stage.project(g.at(cell, turn ? 0.5 : 1.35).add(new THREE.Vector3(0.5, 0, -0.45)))
    showTip({ ...tip, demo: this.app.run!.land }, { x: foot.x, y: top.y, w: top.x - foot.x, h: foot.y - top.y }, this)
    return true
  }

  private greeting = 0
  /** Звезда под мышью рассказывает о себе. Кто ведёт мышь мимо, того не дёргаем. Подсказка не ложится на пунктир: по нему видно, куда тянуть. */
  private introduce(cell: Cell) {
    this.greeting = window.setTimeout(() => {
      const g = this.ground!, bend = this.starry(), free = this.open && !this.streetAt(cell)
      if (bend === undefined && !this.fog) { this.introduce(cell); return }
      const spots = [g.at(cell).add(new THREE.Vector3(-0.45, 0, 0.45)), g.at(cell).add(new THREE.Vector3(0.45, 0.1, -0.85)), ...(bend ? [...this.dashes.path, ...[-0.5, 0.5].map((k) => g.at(bend.grab).add(new THREE.Vector3(k, 0, k)))] : [])].map((p) => this.stage.project(p))
      const xs = spots.map((p) => p.x), ys = spots.map((p) => p.y), x = Math.min(...xs), y = Math.min(...ys)
      showTip({ title: STAR.name, text: STAR.text, ...(free && (bend ? { best: STAR.tip } : { foot: this.fixed ? undefined : 'Сюда дорога не дотянется: рядом занято.' })) }, { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y }, this)
    }, HOLD)
  }

  /** Примерка: призрак дома, новой дороги и всё, что от этого изменится. */
  private fit() {
    const a = this.aim, hand = this.app.hand, run = this.app.run!, canvas = this.stage.canvas, g = this.ground!
    canvas.style.cursor = this.drag ? 'grabbing' : 'pointer'
    clearTimeout(this.greeting)
    hideTip(this)
    if (hand.kind === 'building') this.city.fade(hand.building)
    if (this.sign) this.frames.add(g.at(this.sign, 0.1), GOLD, 1)
    if (!a) {
      if (this.drag?.moved) { canvas.style.cursor = 'not-allowed'; this.note(false, [this.why(this.drag.grab, null)]) }
      else this.foresee()
      return
    }
    if (hand.kind === 'piece' && hand.piece === BRIDGE) { this.span(run, a.cell); return }
    const command = this.command, p = command && this.app.preview(command), ok = !!p?.ok
    if (command && !ok) canvas.style.cursor = 'not-allowed'
    if (p?.board && JSON.stringify(p.board.streets) !== JSON.stringify(run.board.streets)) this.streets(run, p.board)
    const def = hand.kind === 'offer' ? run.offers?.[hand.offer] : hand.kind === 'building' ? run.board.buildings.find((b) => b.id === hand.building) : null
    if (def && 'def' in def) this.haunt(def.def, a.cell, ok)
    if (hand.kind === 'piece') this.haunt(hand.piece, this.sign ?? a.cell, ok || !!this.sign)
    if (hand.kind !== 'empty' && !this.sign) this.frames.add(g.at(a.cell, 0.1), ok ? YES : NO, ok ? 0.8 : 1.4)
    if (this.sign && !command) {
      const onRoad = !!this.streetAt(a.cell) && !same(a.cell, this.sign)
      if (onRoad) { canvas.style.cursor = 'not-allowed'; this.frames.add(g.at(a.cell, 0.1), NO, 1.2) }
      this.note(onRoad ? false : null, [onRoad ? 'Сюда вторая дорога не пройдёт.' : 'Доведи вторую дорогу до любой клетки дороги.'])
    }
    if (this.drag && !command) {
      const stay = same(a.cell, this.drag.grab)
      this.frames.add(g.at(a.cell, 0.1), stay ? GOLD : NO, 1)
      if (stay) this.trail.draw(run.board.streets.filter((s) => s.id === this.drag!.street), g, '#e8c878', this.bridges(run.board))
      else { canvas.style.cursor = 'not-allowed'; this.note(false, [this.why(this.drag.grab, a.cell)]) }
    }
    if (!p) return
    this.tried = p.board ?? null
    this.explain(run, p)
    // Дороге не обойти это место: красным горят клетки, которые ей мешают.
    if (p.refusal === 'streetBroken') { const block = walls(run.board, g, a.cell); for (const c of block) this.frames.add(g.at(c, 0.1), NO, 1.6); this.signs.blame(block) }
    if (!p.ok || !p.board) return
    // Огоньки меняются на глазах: и у дома в руке, и у тех, мимо кого дорога теперь идёт иначе.
    const own = def ? p.board.buildings.find((b) => same(b.cell, a.cell)) : undefined, raised = own && run.board.buildings.some((b) => b.id === own.id && same(b.cell, own.cell))
    this.signs.trial(p.board, own && !raised ? { def: own.def, level: own.level as Level, cell: a.cell, top: this.phantom.top + 0.04 } : null, raised)
    if (def) this.touch(own ? touching(run, p.board, own).map((cell) => ({ cell, at: a.cell })) : [], true)
    // Касаний у дома больше не стало, только сменилась клетка: хвалить дорогу не за что.
    else this.touch(p.board.buildings.flatMap((b) => { const was = touching(run, run.board, b), now = touching(run, p.board!, b); return now.length > was.length ? now.filter((c) => !was.some((w) => same(w, c))).map((cell) => ({ cell, at: b.cell })) : [] }), true)
  }

  /** Мост в руке: стоит поперёк реки, а листок говорит, что даст дорога через него, или почему ему здесь не место. */
  private span(run: RunState, cell: Cell) {
    const no = bridgeNo(run, cell), water = onWater(run, cell), way = water ? banks(this.ground!.land, cell) : tilesOf(run.board).tiles.get(key(cell))?.arms[0], bend = no || !water ? null : through(run, cell), [main] = bend && !this.fog ? giftsOf(bend.gain) : []
    if (no) this.stage.canvas.style.cursor = 'not-allowed'
    this.haunt(BRIDGE, cell, !no, way ? yawTo(way) : 0)
    this.frames.add(this.ground!.at(cell, 0.1), no ? NO : YES, no ? 1.4 : 0.8)
    const lines: (Node | string)[] = []
    if (bend && main) { const line = gift('b', bend.gain, main, 'plan-gain'); line.append(h('small', null, 'в среднем', h('br'), 'за ход')); lines.push(line) }
    this.note(!no, no ? [no] : [...lines, water ? 'Потом протяни через него дорогу.' : 'Дорога пересечёт здесь саму себя.'])
  }

  /** Карта в руке, а мышь ещё не на поле. Поднять можно только одно здание: призрак уже стоит на нём, и видно, чем всё кончится. */
  private foresees = false
  private foresee() {
    const { hand } = this.app, { held } = this, [only, more] = this.twins(hand)
    // Мышь ушла смотреть другую карту: город говорит о ней.
    if (!only || more || hand.kind !== 'offer' || held.kind !== 'offer' || held.offer !== hand.offer) return
    const p = this.app.preview({ type: 'take', offer: hand.offer, at: only.cell, side: 'left' })
    if (!p.ok || !p.board) return
    this.foresees = true
    this.haunt(only.def, only.cell, true)
    this.signs.trial(p.board)
  }

  /**
   * Листок говорит, что даст стройка: сколько звёзд в среднем за ход, сколько касаний и какой станет дорога, если она меняется. Отказ это одна фраза.
   * В первых уроках звёзд нет: только касания.
   */
  private explain(run: RunState, p: BuildPreview) {
    if (!p.ok) { this.note(false, [REFUSALS[p.refusal ?? 'cellTaken']]); return }
    const { hand } = this.app, lines: (Node | string)[] = [], facts: Node[] = [], worth = worthOf(p)!, [main, ...more] = giftsOf(worth), was = roadOf(run), now = p.board ? roadOf({ ...run, board: p.board }) : was
    const bare = early(run), short = now.way > now.range, lost = p.board && shifted(run, p.board, -1), touch = p.board ? this.touched(run, p.board) : null, title = this.title(run)
    if (title) lines.push(h('div', { class: 'plan-title' }, title))
    if (bare) lines.push(...(short ? ['Кубики не доедут.'] : was.way > was.range ? ['Кубики доедут.'] : touch ? [h('div', { class: 'plan-touch' }, touch)] : this.idle(p.board!) ? ['Дорога сюда не доходит.'] : lost || this.equal ? [] : ['Касаний не прибавится.']))
    // Испытание «Туман»: прогноза нет, листок говорит только о касаниях и дороге.
    else if (!this.fog) {
      if (main) { const line = gift('b', worth, main, 'plan-gain'); line.append(h('small', null, 'в среднем', h('br'), 'за ход')); lines.push(line) }
      // Конюшня и Горка очков не приносят, их прибавка это клетки: столько же прибудет у сапога.
      else if (now.range > was.range) lines.push(h('b', { class: 'plan-gain' }, signed(now.range - was.range), glyph('cells')))
      else lines.push(this.idle(p.board!) ? 'Дорога сюда не доходит.' : 'Прибавки не будет.')
      if (more.length) lines.push(h('div', { class: 'plan-more' }, more.map((g) => gift('span', worth, g))))
    }
    if (touch && !bare) facts.push(h('span', { class: 'plan-touch' }, touch))
    // В уроке о длине дороги говорим не раньше, чем её представят: до этого хватает касаний.
    if ((now.way !== was.way || now.range !== was.range) && (short || onDesk(run, this.app.profile).has('range'))) facts.push(h('span', { class: `plan-road${short ? ' long' : ''}` }, short ? noBoot() : glyph('cells'), h('b', null, Number.isFinite(now.way) ? String(now.way) : '?'), h('i', null, '/'), String(now.range)))
    if (facts.length) lines.push(h('div', { class: 'plan-facts' }, facts))
    // Дорогу тянут рукой: о прибавке говорит строка с камнями. А когда ставят здание, она говорит только о нём самом.
    const got = p.board && hand.kind !== 'empty' && !bare ? shifted(run, p.board, 1) : ''
    if (got) lines.push(h('div', { class: 'plan-got' }, got))
    if (lost) lines.push(h('div', { class: 'plan-lost' }, lost))
    const lack = p.board ? lackOf(run, p.board) : 0
    if (lack) lines.push(h('div', { class: 'plan-lost' }, `На круг не хватит ${lack} ${plural(lack, 'клетки', 'клеток', 'клеток')}.`))
    if (p.board && run.board.pieces.some((x) => isStar(x) && !p.board!.pieces.some((y) => isStar(y) && same(x.cell, y.cell)))) lines.push(h('div', { class: 'plan-lost' }, 'Звезда погаснет.'))
    if (lines.length) this.note(true, lines)
  }
  /** Карта могла бы поднять здание: листок называет, что выйдет на этой клетке, подъём или ещё одно такое же. */
  private title(run: RunState): string | null {
    const twins = this.twins(this.app.hand), at = this.aim?.cell
    return !twins.length || !at ? null : twins.some((b) => same(b.cell, at)) ? 'Улучшение' : another(run, twins[0]!.def)
  }
  /** «2 касания» и камни. У здания в руке его собственные, у дороги того, у кого прибавилось. Подъём касаний не меняет: о них молчим. Хватает одного: тоже молчим, хвалить место за него нечего. */
  private touched(run: RunState, next: Board): Node[] | null {
    const { hand } = this.app, a = this.aim, own = hand.kind === 'offer' || hand.kind === 'building'
    if (own) {
      const house = a && next.buildings.find((b) => same(b.cell, a.cell)), praise = house && needsRoad(house.def) && enough(house.def, house.level) > 1 && !run.board.buildings.some((b) => b.id === house.id && same(b.cell, house.cell)), n = praise ? touching(run, next, house).length : 0
      return n ? [h('b', null, touchWord(n)), stoneRow(n)] : null
    }
    const up = gainer(run, next)
    // Прибавилось у нескольких: говорим, сколько у всех вместе. Длинный ряд камней раздул бы листок, хватит числа.
    if (up?.many) return [h('b', null, '+' + touchWord(up.add)), ...(up.add > 4 ? [] : [stoneRow(up.add, 0)])]
    return up && [h('b', null, touchWord(up.now)), stoneRow(up.now, up.was)]
  }
  /** Дом в руке ждёт кубиков, а дорога его здесь не коснётся. */
  private idle(next: Board) {
    const { hand, run } = this.app, a = this.aim, card = hand.kind === 'offer' ? run!.offers?.[hand.offer] : hand.kind === 'building' ? run!.board.buildings.find((b) => b.id === hand.building) : undefined
    return !!a && !!card && 'def' in card && needsRoad(card.def) && !touchesOf(next, a.cell).length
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
    const busy = this.precious()
    if (this.corner < 0) { this.floor = this.lowest(); this.corner = this.clearest(busy) }
    else {
      // Мышь прошла по той же клетке дальше, и листок наехал на табличку или число. Уходит он, только если другое место заметно лучше: иначе бы прыгал.
      const now = this.hides(this.corner, busy), next = now > CROWDED ? this.clearest(busy) : this.corner
      if (this.hides(next, busy) < now / 2) this.corner = next
    }
    const [left, top] = this.stand(this.corner)
    this.plan.style.translate = `${Math.round(left)}px ${Math.round(top)}px`
  }
  /** Место листка у мыши: 0 справа снизу, 1 слева снизу, 2 справа сверху, 3 слева сверху, дальше справа, слева и ровно под мышью. Ещё семь мест те же, но на шаг в сторону от мыши. −1: листок новый, выбрать заново. */
  private corner = -1
  /** Ниже этой черты листок не спускается: там кнопки коробки с картами. Смотрим, где они на самом деле. */
  private floor = Infinity
  private lowest() {
    const tools = document.querySelector('.box-tools'), top = tools?.checkVisibility() ? tools.getBoundingClientRect().top : 0
    return Math.min(innerHeight - BELOW * rem(), top > innerHeight / 2 ? top - 0.6 * rem() : Infinity)
  }
  /** Где окажется листок на этом месте. У края экрана он переходит на другую сторону мыши, у низа поднимается над надписями. */
  private stand(place: number): [left: number, top: number] {
    const { clientX: x, clientY: y } = this.mouse!, w = this.plan.offsetWidth, tall = this.plan.offsetHeight, corner = place % 7, gap = place > 6 ? 26 + ASIDE * rem() : 26, right = x + gap, left = x - gap - w
    const top = corner < 2 ? y + 14 : corner < 4 ? y - 14 - tall : corner < 6 ? y - tall / 2 : y + 34
    const side = corner === 6 ? Math.max(8, Math.min(innerWidth - 8 - w, x - w / 2)) : corner % 2 ? (left < 8 ? right : left) : right + w > innerWidth - 8 ? left : right
    return [side, Math.max(8, Math.min(this.floor - tall, top))]
  }
  /** Числа клеток, которые сейчас видны, и сколько места они занимают. */
  private notes(): Note[] {
    const u = rem()
    return [...this.numbers, ...(this.goal ? [{ ...this.goal, best: true }] : [])].filter(({ label }) => label.on).map(({ label: l, cell, best }) => ({ cell, at: l.at, up: l.lift * u, w: this.labels.wide(l), h: l.size * 0.9 * u, best }))
  }
  /** Прямоугольники, которые жалко закрыть: таблички, у которых что-то меняется, числа клеток, надписи. Середина, стороны и цена точки. */
  private precious() {
    const busy = this.signs.vivid().map((box) => ({ ...box, cost: 2 }))
    for (const n of this.notes()) { const p = this.stage.project(n.at); busy.push({ x: p.x, y: p.y - n.up, w: n.w, h: n.h, cost: n.best ? 3 : 1 }) }
    // Полоса пути лежит поверх листка: под ней его не прочесть. Подсказку урока и надпись о месте просто жалко.
    for (const [what, cost] of [['.path', 4], ['.aim-note.on', 2], ['.hint.on', 2]] as const) {
      const r = document.querySelector(what)?.getBoundingClientRect()
      if (r?.width) busy.push({ x: r.x + r.width / 2, y: r.y + r.height / 2, w: r.width, h: r.height, cost })
    }
    return busy
  }
  /** Сколько закроет листок на этом месте. При равных углы лучше: они не закрывают саму клетку. */
  private hides(place: number, busy: ReturnType<Build['precious']>): number {
    const w = this.plan.offsetWidth, tall = this.plan.offsetHeight, [x, y] = this.stand(place)
    return busy.reduce((n, b) => n + b.cost * Math.max(0, Math.min(x + w, b.x + b.w / 2) - Math.max(x, b.x - b.w / 2)) * Math.max(0, Math.min(y + tall, b.y + b.h / 2) - Math.max(y, b.y - b.h / 2)), (place % 7 > 3 ? CENTRE : 0) + (place > 6 ? FARTHER : 0))
  }
  private clearest(busy: ReturnType<Build['precious']>): number {
    const hidden = Array.from({ length: 14 }, (_, i) => this.hides(i, busy))
    return hidden.indexOf(Math.min(...hidden))
  }

  private clear() {
    clearTimeout(this.waiting)
    this.foresees = this.pulls = false
    this.tried = null
    this.frames.clear(); this.rings.clear(); this.dots.clear(); this.trail.clear(); this.dashes.clear()
    this.same.group.visible = this.fresh.group.visible = this.far.group.visible = false
    this.city.street.visible = true
    this.city.fade(null)
    this.plan.classList.remove('on')
    this.passes = []
    this.signs.trial(null)
    this.signs.blame([])
    this.halt(this.rest())
    this.stage.invalidate()
  }

  private bridges(board: Board) { return archesOf(board) }

  // ───────── Докуда доедут ─────────

  /** Предел дороги, которая лежит сейчас. */
  private rest(): Reach { return this.app.run && this.ground ? reachOf(this.app.run) : EVERYWHERE }
  /** Перечёркнутый сапог стоит там, где кубик остановится. */
  private halt({ stops }: Reach) {
    const mark = JSON.stringify(stops)
    if (mark === this.halted) return
    this.halted = mark
    for (const b of this.boots.splice(0)) this.labels.drop(b)
    for (const [last, next] of stops) { const l = this.labels.hang(2.5, '#ffffff', 90); l.at.copy(edge(this.ground!, last, next)); l.text = pic('cells', true); l.lift = 0.5; l.still = true; l.bump = 0.5; this.boots.push(l) }
  }
  private halted = '[]'

  /** Новая дорога: прежние камни лежат, изменённые светятся и встают один за другим, по всей дороге бегут стрелки. */
  private streets(run: RunState, next: Board) {
    const old = run.board, print = (b: Board) => new Map([...tilesOf(b).tiles].map(([k, t]) => [k, t.arms.map((d) => d.join()).sort().join('|')]))
    const was = print(old), now = print(next), g = this.ground!, reach = reachOf(run, next)
    const slabs = slabsOf(next, g), fresh = slabs.filter((t) => was.get(key(t.cell)) !== now.get(key(t.cell)))
    this.city.street.visible = false
    this.same.lay(slabs.filter((t) => !fresh.includes(t)))
    this.same.shade(reach.beyond)
    this.fresh.lay(fresh.filter((t) => !reach.beyond.has(key(t.cell))), 0.018)
    this.far.lay(fresh.filter((t) => reach.beyond.has(key(t.cell))), 0.018)
    this.same.group.visible = this.fresh.group.visible = this.far.group.visible = true
    this.halt(reach)
    // Где дорога лежала раньше, остаётся бледный след.
    for (const [k, t] of tilesOf(old).tiles) if (!now.has(k)) this.frames.add(g.at(t.cell, 0.06), '#ff9a80', 0.3)
    const changed = next.streets.filter((s) => JSON.stringify(s) !== JSON.stringify(old.streets.find((o) => o.id === s.id)))
    this.trail.draw(changed, g, '#ffe48a', this.bridges(next))
  }

  /** Поставить призрак над клеткой: он долетит до неё сам. */
  private haunt(name: string, cell: Cell, ok: boolean, yaw = 0) {
    const p = this.phantom, fresh = p.name !== name || !p.group.visible
    if (p.name !== name) {
      p.name = name
      p.group.clear()
      const o = this.models.has(name) ? this.models.house(name).body : this.models.make(name)
      o.traverse((m) => { if (m instanceof THREE.Mesh) { m.material = p.paint; m.castShadow = false; m.renderOrder = 11 } })
      p.group.add(o)
      p.top = new THREE.Box3().setFromObject(o).max.y
    }
    p.paint.color.set(ok ? YES : NO); p.paint.emissive.set(ok ? YES : NO); p.paint.opacity = ok ? 0.72 : 0.6
    p.to.copy(this.ground!.at(cell, 0.04))
    p.group.rotation.y = yaw
    if (fresh) p.group.position.copy(p.to)
    p.group.visible = true
  }

  /** Касания: клетка дороги светлеет, между ней и домом лежит такой же камень, как под табличкой, и от него бежит огонёк. */
  private touch(links: readonly { cell: Cell; at: Cell }[], dots: boolean) {
    const g = this.ground!
    for (const { cell, at } of links) {
      const from = g.at(cell, 0.1), to = g.at(at, 0.42)
      this.passes.push({ from, to })
      if (dots) this.dots.add(g.at(cell).lerp(g.at(at), 0.4).setY(g.at(cell).y + 0.1), STONE, 1.25)
      this.frames.add(g.at(cell, 0.1), STONE, 0.36)
    }
  }
  /** Камни встают на место, призрак долетает до клетки: это быстрое движение, ему нужен каждый кадр. */
  private keep() {
    this.stage.invalidate()
    if (this.alive) return
    this.alive = true
    this.stage.animate((dt) => {
      const p = this.phantom, moving = this.same.update(dt), growing = this.fresh.update(dt) || this.far.update(dt)
      if (p.group.visible) p.group.position.lerp(p.to, 1 - Math.exp(-dt * 20))
      if (moving || growing || (p.group.visible && p.group.position.distanceToSquared(p.to) > 1e-5)) return true
      return (this.alive = false)
    })
  }

  /** Подсказка об изгибе ушла с экрана: сцена больше не зовёт. */
  private hush() { if (this.shown && performance.now() - this.asked > 250) { this.shown = null; this.refresh() } }

  /** Призрак парит, огоньки бегут от дороги к дому, от цели пунктира расходится кольцо: это фон, он идёт вполсилы и замирает вместе со сценой. */
  private breathe(dt: number) {
    this.hush()
    if (this.dashes.mesh.visible && this.goal && (this.pulse -= dt) <= 0) { this.pulse = 0.95; this.fx.whiff(CALL, this.ground!.at(this.goal.cell, 0.09), UP) }
    const p = this.phantom
    if (p.group.visible) { p.float += dt; p.group.children[0]!.position.y = 0.035 + Math.sin(p.float * 3.4) * 0.022 }
    if (!this.passes.length || (this.spark -= dt) > 0) return
    this.spark = Math.max(0.09, 0.5 / this.passes.length)
    const pass = this.passes[this.turnOf++ % this.passes.length]!
    this.fx.fly(RUNNER, pass.from, pass.to, 0.3, 0, true)
  }
}

const UP = new THREE.Vector3(0, 1, 0)
/** Кольцо, которое расходится от цели: сюда вести дорогу. */
const CALL = { ...WAVE, colors: ['#ffb040'], size: 1.05, grow: 1.75, life: 0.95, alpha: 0.75, rise: 0.05 }
const RUNNER = { ...MOTES, colors: ['#ffe08a', '#fff4cc'], size: 0.17, grow: 0.7, life: 0.5, around: 0, rise: 0.1 }

/** Свежая мостовая: тот же камень, но подсвечен изнутри. Бирюзовым, а где кубик уже не доедет, красным. */
function stoneGlow(emissive = '#2fd6c0', color = '#c8fff4', emissiveIntensity = 0.34) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, emissive, emissiveIntensity, color })
  m.name = 'fresh'
  return m
}
