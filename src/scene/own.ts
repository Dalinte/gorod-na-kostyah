import * as THREE from 'three'
import { COMBOS } from '../content/index.ts'
import { core } from '../core/index.ts'
import type { Cell, LandDef, LaunchEvent, Pips, RunState } from '../core/types.ts'
import { h } from '../ui/dom.ts'
import { glyph } from '../ui/glyph.ts'
import { pip } from '../ui/look.ts'
import { GLINT, MOTES, WAVE } from './faces.ts'
import type { Fx } from './fx.ts'
import type { Labels } from './labels.ts'
import type { Ground } from './path.ts'
import { lackOf } from './reach.ts'
import type { Rider } from './rider.ts'
import type { Note } from './signs.ts'
import type { Box } from './spread.ts'
import type { Stage } from './stage.ts'
import type { World } from './world.ts'
import './own.css'

/** Предметы земли, которые стоят на своих клетках: имя модели в файле земли и клетка. */
export const propsOf = (land: LandDef): readonly (readonly [name: string, cell: Cell])[] => [
  ...(land.ring ? [['ride_base', land.ring.around], ['ride_top', land.ring.around]] as const : []), ...(land.small ? [['small', land.small], ['stairs', [land.treasuries[0]![0] + 1, land.treasuries[0]![1]] as Cell]] as const : []),
]
/** Сдвиг предмета от середины своей клетки: лестница стоит перед фасадом большой казны. */
export const SHIFT: Readonly<Record<string, readonly [x: number, z: number]>> = { stairs: [-0.02, 0.72] }
const FACES: readonly Pips[] = [1, 2, 3, 4, 5, 6]
type Combo = Extract<LaunchEvent, { e: 'combo' }>
const isRun = (id: string) => 'run' in COMBOS.find((c) => c.id === id)!.shape
const short = (n: number) => n.toLocaleString('ru-RU', { maximumFractionDigits: 1 })

/** Своё правило земли на поле: табличка у карусели, грани у обеих казён. И указатель «По кругу», которому не хватает клеток: он говорит, скольких. */
export class Own {
  private readonly labels: Labels
  private readonly fx: Fx
  private readonly world: World
  private land = ''
  private readonly drops: (() => void)[] = []
  /** Две казны Столицы: малая складывает одинаковые грани в ряд, у большой шесть мест под стрит. */
  private small: { el: HTMLElement; row: HTMLElement; mult: HTMLElement; at: THREE.Vector3 } | null = null
  private big: { el: HTMLElement; faces: HTMLElement[]; mult: HTMLElement; at: THREE.Vector3 } | null = null
  private riding = false
  /** Табличка над указателем: где она стоит, что говорит и как её убрать. */
  private lack: { says: string; drop?: () => void } = { says: '' }

  private readonly stage: Stage
  /** `left`: табличка растёт от точки вправо, а не в обе стороны. */
  private readonly plates: { at: THREE.Vector3; body: HTMLElement; left: boolean }[] = []

  constructor(stage: Stage, labels: Labels, fx: Fx, world: World) { this.stage = stage; this.labels = labels; this.fx = fx; this.world = world }

  /** Места табличек на экране: таблички зданий их обходят. */
  boxes(): Box[] { return this.plates.map(({ at, body, left }) => { const p = this.stage.project(at), w = body.offsetWidth, tall = body.offsetHeight; return { x: p.x + (left ? w / 2 : 0), y: p.y - tall / 2, w, h: tall } }) }

  /** На клетках стоят числа: табличка, которая легла на одно из них, гаснет. За каруселью самая выгодная клетка поля, и именно её число нельзя было прочесть. */
  yield(numbers: readonly Note[]) {
    const taken = numbers.map((n) => { const p = this.stage.project(n.at); return { x: p.x, y: p.y - n.up, w: n.w, h: n.h } })
    this.boxes().forEach((b, i) => this.plates[i]!.body.parentElement?.classList.toggle('under', taken.some((n) => Math.abs(n.x - b.x) < (n.w + b.w) / 2 && Math.abs(n.y - b.y) < (n.h + b.h) / 2)))
  }

  private plate(cls: string, at: THREE.Vector3, ...inner: (HTMLElement | string)[]): HTMLElement {
    const body = h('div', { class: 'own-body' }, ...inner), el = h('div', { class: `own ${cls}` }, body)
    this.drops.push(this.labels.pin(el, () => at, body))
    this.plates.push({ at, body, left: cls.includes('big') })
    return el
  }

  /** Город сменился или дорога легла иначе. */
  sync(run: RunState | null, ground: Ground | null) {
    const land = run && ground ? ground.land : null
    if ((land?.id ?? '') !== this.land) {
      for (const drop of this.drops.splice(0)) drop()
      this.lack.drop?.(); this.lack = { says: '' }
      this.plates.length = 0
      this.land = land?.id ?? ''; this.small = this.big = null
      if (land?.ring) this.plate('ring', ground!.at(land.ring.around, 1.12), h('span', { class: 'formula house-badge' }, glyph('repeat'), String(land.ring.laps)))
      if (land?.small) {
        const board = (name: string, what: string, row: HTMLElement, mult: HTMLElement) => h('div', { class: 'small-board' }, h('span', { class: 'small-name' }, h('b', null, name), h('small', null, what)), row, mult)
        const at = ground!.at(land.small, 1.02), row = h('div', { class: 'small-faces' }), mult = h('b', { class: 'small-mult' })
        this.small = { at, row, mult, el: this.plate('small', at, board('Малая казна', 'одинаковые', row, mult)) }
        // У подножия большой казны, справа от последней клетки: здания на поле дощечка не закрывает.
        const [x, y] = land.treasuries[0]!, foot = ground!.at([x + 1, y]).add(new THREE.Vector3(-0.44, 0, 1.12)), faces = FACES.map((p) => pip(p)), more = h('b', { class: 'small-mult' })
        this.big = { at: foot, faces, mult: more, el: this.plate('small big', foot, board('Большая казна', 'стрит', h('div', { class: 'small-faces' }, ...faces), more)) }
      }
    }
    this.short(run, ground)
    if (land && !this.riding) this.guess(run)
  }

  /** Кубики не сворачивают на круг, потому что не доедут обратно. Молча это выглядело поломкой: над указателем стоит, скольких клеток не хватает. */
  private short(run: RunState | null, ground: Ground | null) {
    const sign = run && ground ? run.board.pieces.find((p) => p.def === 'signLoop') : undefined, lack = sign ? lackOf(run!) : 0, says = lack ? `${sign!.cell} ${lack}` : ''
    if (says === this.lack.says) return
    if (this.lack.drop) { this.lack.drop(); this.plates.pop() }
    this.lack = { says }
    if (!lack) return
    this.plate('lack', ground!.at(sign!.cell, 0.95), h('span', { class: 'formula house-badge' }, `Не хватает ${lack}`, glyph('cells')))
    this.lack.drop = this.drops.pop()
  }

  /** Лоток брошен: обе казны заранее показывают грани, которые до них доедут. */
  guess(run: RunState | null) {
    if (!this.small || this.riding) return
    const f = run?.phase === 'tray' && core.rulesOf(run).hideForecast <= 0 ? core.forecast(run) : null
    this.seen.clear(); this.home.clear()
    for (const e of f?.events ?? []) if (e.e === 'shown') this.seen.set(e.runner, e.pips)
    // С Кривой короной в комбинацию входят и копии.
    this.crowd = !!run && core.rulesOf(run).twinsInCombo > 0
    for (const r of f?.runners ?? []) if ((r.die !== null || this.crowd) && r.fate === 'arrived') this.home.set(r.runner, r.pips)
    // Кубики не брошены, и показывать нечего: на дощечках стоят имена казён, как на карточке земли, и что каждая собирает.
    for (const x of [this.small, this.big!]) { x.el.classList.toggle('guess', !!f); x.el.classList.toggle('named', !f) }
    this.light(f?.events.find((e): e is Combo => e.e === 'combo') ?? null)
  }
  /** Грани, которые видела малая казна, и грани, с которыми кубики доехали до большой. */
  private readonly seen = new Map<number, Pips>()
  private readonly home = new Map<number, Pips>()
  private crowd = false
  private light(combo: Combo | null) {
    const s = this.small!, b = this.big!, all = [...this.seen], won = new Set(combo?.small?.runners), run = combo && isRun(combo.combo) ? combo : null, row = new Set(run?.runners.map((r) => this.home.get(r)))
    // Одинаковые стоят рядом, самая большая группа первой.
    const count = (p: Pips) => all.filter(([, x]) => x === p).length
    all.sort((x, y) => Number(won.has(y[0])) - Number(won.has(x[0])) || count(y[1]) - count(x[1]) || y[1] - x[1])
    s.row.replaceChildren(...all.map(([id, p]) => { const el = pip(p, 'on'); el.classList.toggle('row', won.has(id)); el.classList.toggle('dim', won.size > 0 && !won.has(id)); return el }), ...Array.from({ length: Math.max(0, 4 - all.length) }, () => h('i', { class: 'pip none' })))
    s.mult.textContent = combo?.small ? `×${short(combo.small.mult)}` : ''
    const got = new Set(this.home.values()), times = run ? run.small?.other ?? run.mult : 0
    b.faces.forEach((el, i) => { const p = (i + 1) as Pips; el.classList.toggle('on', got.has(p)); el.classList.toggle('row', row.has(p)); el.classList.toggle('dim', row.size > 0 && !row.has(p)) })
    b.mult.textContent = times ? `×${short(times)}` : ''
  }

  /** Ход начался: грани гаснут и загораются заново, когда кубики проедут мимо. */
  start() { this.riding = true; this.quiet(true); this.seen.clear(); this.home.clear(); if (this.small) { for (const x of [this.small, this.big!]) x.el.classList.remove('guess', 'named'); this.light(null) } }
  stop() { this.riding = false; this.quiet(false) }
  /** Пока кубики едут, карусель показывает круги сама: табличка над ней только спорила бы с их числами. */
  private quiet(on: boolean) { for (const { body } of this.plates) body.parentElement?.classList.toggle('riding', on) }

  /** Событие хода на своём предмете. Ложь: оно не о нём. */
  show(e: LaunchEvent, r: Rider | undefined, skipped: boolean, sign: THREE.Vector3): boolean {
    if (e.e === 'sign' && this.world.props.has('ride_top')) { if (e.turned) this.world.whirl(); return true }
    if (e.e === 'shown' && this.small) {
      this.seen.set(e.runner, e.pips)
      this.light(null)
      if (!skipped && r && !r.hidden) for (let i = 0; i < 3; i++) this.fx.fly({ ...MOTES, size: 0.3 - i * 0.06, grow: 0.7, life: 0.32, colors: ['#ffe9b0', '#d9a7ff'] }, r.centre, this.small.at, 0.5, i * 0.03)
      return true
    }
    if (e.e === 'arrive' && this.small && r && (!r.twin || this.crowd)) { this.home.set(e.runner, e.pips); this.light(null) }
    if (e.e === 'combo' && this.small) {
      this.light(e)
      if (!skipped && e.small) {
        this.fx.burst(GLINT, 6, this.small.at); this.fx.burst({ ...WAVE, shape: 'hoop', colors: ['#d9a7ff'], size: 0.5, grow: 3, life: 0.45, alpha: 0.7 }, 1, this.small.at.clone().setY(0.1))
        for (let i = 0; i < 16; i++) this.fx.fly({ ...MOTES, size: 0.6 * (1 - i / 20), grow: 0.8, life: 0.5, colors: i ? ['#ffb08a', '#ff8a6b'] : ['#fff2dc'] }, this.small.at, sign, 1.4, i * 0.012)
      }
      return false
    }
    return false
  }
}
