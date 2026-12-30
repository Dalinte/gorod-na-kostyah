import './demo.css'
import { onSettings, settings } from '../app/settings.ts'
import type { DemoDef } from '../content/demos.ts'
import { isStar } from '../core/stars.ts'
import type { Building, Level, Pips } from '../core/types.ts'
import { landDef } from '../core/defs.ts'
import { RING } from '../core/board.ts'
import { filmOf, slabsOf, touchesOf, type Film, type Look, type Pop, type Rider } from './demofilm.ts'
import { demoOf, play, type Played } from './demoplan.ts'
import { DEEP, DICE_ROWS, DIE_SIDE, HOUSE, PLATE, RIDE, ROADS, SLAB, placeOf, spot, tallOf, wideOf, type Place } from './demoview.ts'
import { h, num } from './dom.ts'
import { glyph } from './glyph.ts'
import { glyphSvg, type MarkId } from './glyphart.ts'
import { amuletArt, pipSvg } from './look.ts'
import { starSvg } from './starart.ts'
import { amount } from './text.ts'

// Живая сценка: маленький город, где предмет ставят сначала плохо, а потом хорошо. Чей это показ, видно по цвету: красный крест или зелёная галочка.
// Поле, дома и кубики сняты с тех же моделей, что стоят на столе (`tools/demoart.ts`), очки считает ядро.

/** Секунд на клетку. */
const TICK = 0.29
/** Тактов до первой клетки: кубик перелетает из лотка в ворота. */
const LEAD = 1.8
/** Столько раз сценка повторяется, потом ждёт на последнем кадре: в покое видеокарта отдыхает. */
const LOOPS = 5
const clamp = (k: number) => Math.max(0, Math.min(1, k))
const smooth = (k: number) => { k = clamp(k); return k * k * (3 - 2 * k) }
/** Падение с отскоком: вещь ложится на стол. */
const land = (k: number) => { k = clamp(k); return k < 0.62 ? (k / 0.62) ** 2 : 1 - 0.16 * Math.sin(((k - 0.62) / 0.38) * Math.PI) }

// ───────── Картинки ─────────
const images = new Map<string, HTMLImageElement>()
function image(src: string): HTMLImageElement {
  let img = images.get(src)
  if (!img) { images.set(src, (img = new Image())); img.src = src }
  return img
}
const art = (name: string) => image(`${import.meta.env.BASE_URL}ui/demo/${name}.webp`)
/** Поворот кольца отмечен тем же столбом со стрелкой по кругу, что и указатель игрока. */
const artOf = (piece: string) => (piece === RING ? 'signLoop' : piece)
const sign = (id: MarkId) => image('data:image/svg+xml,' + encodeURIComponent(glyphSvg(id).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" ')))
const plate = (lit: boolean) => image('data:image/svg+xml,' + encodeURIComponent(starSvg(lit)))
/** Плоская грань для дощечек обеих казён: те же точки, что в таблице комбинаций. */
const flat = (pips: Pips) => image('data:image/svg+xml,' + encodeURIComponent(pipSvg(pips).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" fill="#3a2416" ').replace('<rect ', '<rect fill="#fff6e0" stroke="#8a6a48" stroke-width="1" ')))
const ready = (img: HTMLImageElement) => img.complete && img.naturalWidth > 0

// ───────── Попытка и её время ─────────
interface Try { played: Played; films: Film[]; slabs: ReturnType<typeof slabsOf>; touches: ReturnType<typeof touchesOf> }
interface Part { from: number; to: number; kind: 'show' | 'roll' | 'ride' | 'rest' | 'change' | 'end'; turn: 0 | 1; round: number }
/** Чем кончилась попытка: это число стоит под сценкой с первого мига. */
interface Result { sum: number; mult: number; total?: number; worth: number }
/** Плохая попытка нужна только для сравнения, поэтому едет быстрее. */
const HASTE = 0.72
/**
 * Что показать, когда сравнивать не надо. `works`: одна умелая попытка, вещь просто работает. `turns`: город меняется на глазах, и кубики едут уже по новому.
 * В уроках сценка говорит, что вещь делает, а как ею пользоваться, игрок находит сам.
 */
export type DemoFilm = 'works' | 'turns'

function shoot(def: DemoDef, film?: DemoFilm): { tries: [Try, Try]; parts: Part[]; length: number } {
  const one = (t: DemoDef['plain']): Try => {
    const played = play(t, def.shows), { board } = played.run
    return { played, films: played.rounds.map((r) => filmOf(played, r, def.shows)), slabs: slabsOf(board), touches: board.buildings.filter((b) => b.def === def.id).flatMap((b) => touchesOf(board, b.cell)) }
  }
  const tries: [Try, Try] = [one(def.plain), one(def.smart)], parts: Part[] = []
  let t = 0
  // Сначала игрок видит два числа, и только потом трогаются кубики.
  const add = (kind: Part['kind'], turn: 0 | 1, round: number, seconds: number) => { parts.push({ from: t, to: t + seconds, kind, turn, round }); t += seconds }
  add('show', film === 'works' ? 1 : 0, 0, film === 'works' ? 0.4 : 1.1)
  for (const turn of film ? ([1] as const) : ([0, 1] as const)) {
    if (turn && film !== 'works') add('change', 1, 0, 1.25)
    tries[turn].films.forEach((f, round) => {
      add('roll', turn, round, round ? (turn ? 0.75 : 0.5) : 0.2)
      // Долгую поездку показываем быстрее: кольцо и так видно. Три круга Ярмарки ещё быстрее.
      add('ride', turn, round, (f.length + LEAD) * TICK * (f.length > 34 ? 0.58 : f.length > 22 ? 0.72 : 1) * (turn ? 1 : HASTE))
    })
    add(turn ? 'end' : 'rest', turn, tries[turn].films.length - 1, turn ? 2.4 : 0.6)
  }
  return { tries, parts, length: t }
}

const rowOf = (look: Look, copy: boolean): { sheet: 'dice' | 'kinds'; row: number; ghost: boolean } => {
  if (look.paints.length) return { sheet: 'dice', row: (DICE_ROWS.dice as readonly string[]).indexOf(look.paints.length > 1 ? 'dye:all' : `dye:${look.paints[0]}`), ghost: copy }
  if (look.kind === 'bone') return { sheet: 'dice', row: copy ? 1 : 0, ghost: copy }
  return { sheet: 'kinds', row: (DICE_ROWS.kinds as readonly string[]).indexOf(look.kind), ghost: copy }
}

/** Сценки, которые сейчас на экране. Слушатель один на всех: ушедшая с экрана сценка ничего за собой не держит. */
const live = new Set<Player>()
document.addEventListener('visibilitychange', () => { for (const p of live) p.wake() })
let calm = settings.calm
onSettings((x) => { if (x.calm === calm) return; calm = x.calm; for (const p of live) p.wake() })

class Player {
  readonly canvas = h('canvas', { 'aria-hidden': 'true' })
  private readonly c = this.canvas.getContext('2d')!
  private readonly reel: ReturnType<typeof shoot>
  /** На какой земле идёт сценка и какое окно на неё открыто. */
  private readonly where: Place
  private readonly wide: number
  private readonly tall: number
  /** Точек на клетку. */
  private u = 1
  private raf = 0
  private time = 0
  private last = 0
  private seen = false
  private loops = 0
  /** Кадр, на котором сценка стоит в покое. */
  private finish = 0
  /** Мелкие рисунки: значки, звёзды, грани на дощечках. Спокойная сценка рисуется один раз, поэтому ждёт и их. */
  private readonly small = new Set<HTMLImageElement>()
  /** Чья попытка сейчас на поле. */
  private readonly onTime: (turn: 0 | 1) => void

  constructor(def: DemoDef, onTime: Player['onTime'], film?: DemoFilm) {
    this.reel = shoot(def, film)
    this.where = placeOf(this.reel.tries[0].played.run.land)
    this.wide = wideOf(this.where.view); this.tall = tallOf(this.where.view)
    this.canvas.style.aspectRatio = `${this.wide}/${this.tall}`
    this.finish = this.reel.length - 0.01
    this.onTime = onTime
    for (const name of this.common()) art(name)
    const small = (...list: HTMLImageElement[]) => { for (const img of list) this.small.add(img) }
    for (const t of this.reel.tries) {
      const { run } = t.played, looks = t.films.flatMap((f) => f.riders.flatMap((r) => r.looks))
      for (const b of run.board.buildings) { art(b.def); if (b.level > 1) small(sign('level')) }
      for (const p of run.board.pieces) if (isStar(p)) small(plate(false), plate(true)); else if (p.def !== 'bridge') art(artOf(p.def))
      if (run.dice.some((d) => d.kind !== 'bone') || looks.some((l) => l.kind !== 'bone')) small(art('kinds'))
      if (looks.some((l) => l.wild)) small(sign('wild'))
      if (landDef(run.land).ring) small(sign('repeat'))
      for (const f of t.films) { small(...f.pops.map((p) => sign(p.mark))); if (f.two) small(...([1, 2, 3, 4, 5, 6] as const).map(flat)) }
    }
    new ResizeObserver(() => this.fit()).observe(this.canvas)
    new IntersectionObserver((list) => { this.seen = list.at(-1)!.isIntersecting; if (this.seen) live.add(this); else live.delete(this); this.wake() }, { threshold: 0.15 }).observe(this.canvas)
    this.canvas.addEventListener('pointerenter', () => { if (this.loops >= LOOPS) { this.loops = 0; this.time = 0; this.wake() } })
  }

  private fit() {
    const w = this.canvas.clientWidth
    if (!w) return
    const sharp = Math.min(2, devicePixelRatio || 1), k = Math.round(w * sharp)
    if (this.canvas.width !== k) { this.canvas.width = k; this.canvas.height = Math.round((k * this.tall) / this.wide) }
    this.u = this.canvas.width / this.wide
    this.draw(settings.calm || this.loops >= LOOPS ? this.finish : this.time)
  }

  /** Сценка идёт, только пока её видно. */
  wake() {
    cancelAnimationFrame(this.raf)
    this.raf = 0
    if (!this.seen || document.hidden || !this.canvas.isConnected) return
    if (settings.calm || this.loops >= LOOPS) { this.settle(); return }
    this.last = performance.now()
    const step = (now: number) => {
      if (!this.canvas.isConnected) { this.raf = 0; return }
      // Пока картинки едут, часы стоят: сценка начинается с начала.
      if (this.loaded()) this.time += Math.min(0.05, (now - this.last) / 1000)
      this.last = now
      if (this.time >= this.reel.length) { if (++this.loops >= LOOPS) { this.settle(); return } this.time = 0 }
      this.draw(this.time)
      this.raf = requestAnimationFrame(step)
    }
    this.raf = requestAnimationFrame(step)
  }
  /** Чем кончатся обе попытки. Итог с множителем пишем формулой, если ход один. */
  get results(): [Result, Result] {
    const of = ({ films, played }: Try): Result => { const last = films.at(-1)!.tally.at(-1)!; return { sum: films.reduce((n, f) => n + f.tally.at(-1)!.sum, 0), mult: last.mult, worth: played.worth, ...(films.length === 1 && last.total !== undefined ? { total: last.total } : {}) } }
    return [of(this.reel.tries[0]), of(this.reel.tries[1])]
  }
  /** Остановить на миге от 0 до 1: для снимков. */
  freeze(share: number) { this.loops = LOOPS; this.finish = share * (this.reel.length - 0.01); this.wake(); this.settle(); return this.reel.length }
  /** Последний кадр: обе попытки сыграны, числа на местах. */
  private settle() {
    const show = () => { if (this.loaded()) this.draw(this.finish); else setTimeout(show, 80) }
    show()
  }
  private loaded() { return [...this.needs()].every((n) => ready(art(n))) && [...this.small].every((img) => img.complete) }
  private common() { return [this.where.field, this.where.gates, 'road', 'dice', ...(landDef(this.reel.tries[0].played.run.land).ring ? ['ride'] : [])] }
  private *needs() { yield* this.common(); for (const t of this.reel.tries) for (const b of t.played.run.board.buildings) yield b.def }

  /** Нарисовать миг `time`: кадр зависит только от него. */
  draw(time: number) {
    const { parts, tries } = this.reel, part = parts.find((p) => time < p.to) ?? parts.at(-1)!, k = clamp((time - part.from) / (part.to - part.from))
    const now = tries[part.turn], film = now.films[part.round]!, { c, u } = this
    // Такт поездки: до неё он отрицательный, после больше длины.
    const t = part.kind === 'ride' ? k * (film.length + LEAD) - LEAD : part.kind === 'rest' || part.kind === 'end' ? film.length + (time - part.from) / TICK : -9
    c.setTransform(1, 0, 0, 1, 0, 0)
    c.imageSmoothingQuality = 'high'
    if (ready(art(this.where.field))) c.drawImage(art(this.where.field), 0, 0, this.canvas.width, this.canvas.height)
    const mix = part.kind === 'change' ? k : 1
    this.road(tries[0], now, part.turn ? mix : 1, part.turn, film, t)
    this.tray(part, t, k)
    this.town(tries[0], now, part.turn ? mix : 1, part.turn, film, t, time)
    if (part.kind !== 'change') for (const r of this.order(film, t)) this.rider(r, t)
    if (ready(art(this.where.gates))) c.drawImage(art(this.where.gates), 0, 0, this.canvas.width, this.canvas.height)
    this.shade(u)
    if (part.kind !== 'change') { this.stores(now, film, t); for (const p of film.pops) this.pop(p, t) }
    this.boards(now, film, part.kind === 'change' ? -9 : t)
    this.onTime(part.turn)
  }

  private at(x: number, y: number, up = 0) { return spot(this.where.view, x, y, up) }

  // ───────── Дорога и дома ─────────

  /** `m`: насколько прошла перестройка. Старые камни тают, новые падают друг за другом. */
  private road(old: Try, now: Try, m: number, turn: 0 | 1, film: Film, t: number) {
    const { c, u } = this, name = (s: Try['slabs'][number]) => `${s.name}|${s.x}|${s.y}`, was = new Set(turn ? old.slabs.map(name) : now.slabs.map(name)), has = new Set(now.slabs.map(name)), sheet = art('road')
    if (!ready(sheet)) return
    const w = sheet.naturalWidth / ROADS.length, put = (s: Try['slabs'][number], alpha: number, drop: number) => {
      const p = this.at(s.x, s.y, drop), i = (ROADS as readonly string[]).indexOf(s.name)
      if (i < 0 || alpha <= 0) return
      c.globalAlpha = alpha
      c.drawImage(sheet, i * w, 0, w, sheet.naturalHeight, (p.x + SLAB.l) * u, (p.y - SLAB.t) * u, (SLAB.r - SLAB.l) * u, (SLAB.t - SLAB.b) * u)
      c.globalAlpha = 1
    }
    if (turn && m < 1) for (const s of old.slabs) if (!has.has(name(s))) put(s, 1 - m * 3, 0)
    const fresh = now.slabs.filter((s) => !was.has(name(s)))
    for (const s of now.slabs) {
      const i = fresh.indexOf(s), k = i < 0 ? 1 : clamp((m - 0.18 - (i / fresh.length) * 0.5) / 0.26)
      put(s, i < 0 ? 1 : clamp(k * 3), i < 0 ? 0 : (1 - land(k)) * 0.7)
    }
    // Клетки, которых касается этот дом, чуть светятся: по ним и считаются срабатывания.
    const glow = turn ? clamp((m - 0.8) / 0.2) : 1
    for (const [x, y] of now.touches) {
      const p = this.at(x, y), g = c.createRadialGradient(p.x * u, p.y * u, 0, p.x * u, p.y * u, 0.58 * u)
      g.addColorStop(0, `rgba(255,214,110,${0.5 * glow})`); g.addColorStop(1, 'rgba(255,190,80,0)')
      c.fillStyle = g
      c.save(); c.translate(0, p.y * u * (1 - DEEP)); c.scale(1, DEEP); c.fillRect((p.x - 0.6) * u, (p.y - 0.6) * u, 1.2 * u, 1.2 * u); c.restore()
    }
    for (const q of now.played.run.board.pieces) if (isStar(q)) {
      // Дорога дотянулась до звезды: кольцо золотится. Кубик проехал: звезда вспыхивает.
      const laid = (s: Try) => Number(s.slabs.some((x) => x.x === q.cell[0] && x.y === q.cell[1])), to = laid(now), from = turn ? laid(old) : to, hit = film.hits.findLast((h) => h.t <= t && h.x === q.cell[0] && h.y === q.cell[1])
      this.star(q.cell[0], q.cell[1], from + (to - from) * clamp((m - 0.72) / 0.2), hit ? Math.max(0, 1 - (t - hit.t) / 1.3) : 0)
    } else if (q.def !== 'bridge') {
      const held = !turn || old.played.run.board.pieces.some((x) => x.def === q.def && String(x.cell) === String(q.cell)), k = held ? 1 : clamp((m - 0.55) / 0.35)
      if (k > 0) this.model(artOf(q.def), q.cell[0], q.cell[1], (1 - land(k)) * 1.1, 1, clamp(k * 3))
    }
  }

  /** Звезда лежит плитой, как в городе. `lit`: насколько она уже в дороге, `flash`: только что дала кубику очки. */
  private star(x: number, y: number, lit: number, flash: number) {
    const { c, u } = this, p = this.at(x, y), size = PLATE * (1 + Math.sin(flash * Math.PI) * 0.12), box = [(p.x - size / 2) * u, (p.y - (size * DEEP) / 2) * u, size * u, size * DEEP * u] as const
    if (!ready(plate(false)) || !ready(plate(true))) return
    if (lit > 0) {
      const r = 0.95 * u, g = c.createRadialGradient(p.x * u, p.y * u, 0.3 * u, p.x * u, p.y * u, r)
      g.addColorStop(0, `rgba(255,196,72,${(0.5 + flash * 0.4) * lit})`); g.addColorStop(1, 'rgba(255,176,50,0)')
      c.fillStyle = g; c.fillRect(p.x * u - r, p.y * u - r, r * 2, r * 2)
    }
    c.fillStyle = 'rgba(20,12,4,.42)'
    c.beginPath(); c.ellipse((p.x + 0.03) * u, (p.y + 0.045) * u, (size / 2) * u, ((size * DEEP) / 2) * u, 0, 0, 7); c.fill()
    c.drawImage(plate(false), ...box)
    c.globalAlpha = lit; c.drawImage(plate(true), ...box)
    if (flash > 0.02) { c.globalAlpha = flash * 0.7; c.globalCompositeOperation = 'lighter'; c.drawImage(plate(true), ...box); c.globalCompositeOperation = 'source-over' }
    c.globalAlpha = 1
    if (flash > 0) this.sparks(x, y, 1 - flash, 3)
  }

  private model(def: string, x: number, y: number, up = 0, size = 1, alpha = 1, flash = 0) {
    const img = art(def), { c, u } = this
    if (!ready(img) || alpha <= 0) return
    const p = this.at(x, y, up), w = (HOUSE.r - HOUSE.l) * size, tall = (HOUSE.t - HOUSE.b) * size
    const box = [(p.x + HOUSE.l * size) * u, (p.y + 0.4 - (HOUSE.t + 0.4) * size) * u, w * u, tall * u] as const
    c.globalAlpha = alpha
    c.drawImage(img, ...box)
    if (flash > 0.02) { c.globalAlpha = flash * alpha; c.globalCompositeOperation = 'lighter'; c.drawImage(img, ...box); c.globalCompositeOperation = 'source-over' }
    c.globalAlpha = 1
  }

  private town(old: Try, now: Try, m: number, turn: 0 | 1, film: Film, t: number, time: number) {
    const mine = now.played.run.board.buildings, was = turn ? [...old.played.run.board.buildings] : []
    /** Тот же дом прошлой попытки: он переезжает, а не строится заново. */
    const pair = (b: Building) => { const i = was.findIndex((x) => x.def === b.def && String(x.cell) === String(b.cell)), j = i >= 0 ? i : was.findIndex((x) => x.def === b.def && !mine.some((y) => y.def === x.def && String(y.cell) === String(x.cell))); return j >= 0 ? was.splice(j, 1)[0]! : null }
    const items: { y: number; x: number; draw: () => void }[] = []
    mine.forEach((b, i) => {
      const from = turn ? pair(b) : b, [x, y] = b.cell, hit = film.acts.findLast((a) => a.house === i && a.t <= t), kick = hit ? Math.max(0, 1 - (t - hit.t) / 1.1) : 0
      if (!from) { const k = clamp((m - 0.45) / 0.4); items.push({ y, x, draw: () => this.house(b, x, y, (1 - land(k)) * 1.6, 1, clamp(k * 3), 0) }); return }
      const move = String(from.cell) !== String(b.cell), k = move && m < 1 ? smooth((m - 0.2) / 0.6) : 1, px = from.cell[0] + (x - from.cell[0]) * k, py = from.cell[1] + (y - from.cell[1]) * k
      const grows = from.level < b.level && m < 1, g = grows ? clamp((m - 0.35) / 0.4) : 1
      items.push({ y: py, x: px, draw: () => {
        this.house(grows && g < 0.62 ? from : b, px, py, move && m < 1 ? Math.sin(k * Math.PI) * 0.9 : 0, 1 + Math.sin(kick * Math.PI) * 0.07 + (grows ? Math.sin(g * Math.PI) * 0.12 : 0), 1, kick * 0.5)
        // Такая же карта падает на дом, и он растёт.
        if (grows && g < 0.62) this.model(b.def, px, py, (1 - (g / 0.62) ** 2) * 1.5, 1, clamp(g * 4))
        if (kick > 0) this.sparks(px, py, 1 - kick, i)
      } })
    })
    for (const b of was) items.push({ y: b.cell[1], x: b.cell[0], draw: () => this.house(b, b.cell[0], b.cell[1], m * 0.7, 1, 1 - m * 3, 0) })
    const ring = landDef(now.played.run.land).ring
    if (ring) items.push({ y: ring.around[1], x: ring.around[0], draw: () => this.ride(ring.around[0], ring.around[1], ring.laps, time) })
    // Дальние строки раньше ближних, а в строке справа налево: тень ложится на соседа.
    for (const it of items.sort((a, b) => a.y - b.y || b.x - a.x)) it.draw()
  }
  private house(b: Building, x: number, y: number, up: number, size: number, alpha: number, flash: number) {
    this.model(b.def, x, y, up, size, alpha, flash)
    if (b.level > 1 && alpha > 0.6) for (let i = 1; i < b.level; i++) this.icon('level', x - 0.36 + (i - 1) * 0.26, y, up + 0.02, 0.3, alpha)
  }
  /** Карусель вертится, пока идёт сценка. Над ней та же табличка, что на поле: сколько кругов. */
  private ride(x: number, y: number, laps: number, time: number) {
    const img = art('ride'), { c, u } = this
    if (!ready(img)) return
    const i = Math.floor(time * 5) % (RIDE.cols * RIDE.rows), w = img.naturalWidth / RIDE.cols, tall = img.naturalHeight / RIDE.rows, p = this.at(x, y)
    c.drawImage(img, (i % RIDE.cols) * w, Math.floor(i / RIDE.cols) * tall, w, tall, (p.x + HOUSE.l) * u, (p.y - HOUSE.t) * u, (HOUSE.r - HOUSE.l) * u, (HOUSE.t - HOUSE.b) * u)
    this.plate(String(laps), x + 0.16, y, 1.02, 0.42, '#ffe9b0', 0.4)
    this.icon('repeat', x - 0.19, y, 1.02, 0.44)
  }
  private sparks(x: number, y: number, k: number, seed: number) {
    const { c, u } = this, p = this.at(x, y, 0.45)
    c.fillStyle = '#ffd983'
    for (let i = 0; i < 7; i++) {
      const a = i * 0.9 + seed * 1.7, r = 0.18 + k * 0.5
      c.globalAlpha = (1 - k) * 0.9
      c.beginPath(); c.arc((p.x + Math.cos(a) * r) * u, (p.y + Math.sin(a) * r * 0.7 - k * 0.16) * u, (1 - k) * 0.045 * u, 0, 7); c.fill()
    }
    c.globalAlpha = 1
  }

  // ───────── Кубики ─────────

  /** Где кубик в такт `t`: клетка, высота прыжка и насколько он наклонён. */
  private place(r: Rider, t: number) {
    const i = r.track.findIndex((p) => p.t > t), b = r.track[i < 0 ? r.track.length - 1 : i]!, a = i < 0 ? b : r.track[Math.max(0, i - 1)]!
    const at = (p: Rider['track'][number]) => {
      // На повороте кубик держится ближе к внутреннему углу, как на столе.
      const n = r.track.indexOf(p), q = r.track[n - 1], s = r.track[n + 1]
      if (!q || !s || q.leap || s.leap || p.leap) return { x: p.x, y: p.y }
      const dx = Math.sign(q.x - p.x) + Math.sign(s.x - p.x), dy = Math.sign(q.y - p.y) + Math.sign(s.y - p.y)
      return dx && dy ? { x: p.x + dx * 0.14, y: p.y + dy * 0.14 } : { x: p.x, y: p.y }
    }
    const from = at(a), to = at(b), k = a === b ? 1 : smooth(1 - (b.t - t) / Math.min(1, b.t - a.t)), hop = Math.sin(clamp(k) * Math.PI)
    return { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, up: hop * (b.leap ? 0.8 : 0.13), lean: hop * (to.x === from.x ? 0 : Math.sign(to.x - from.x)) * 0.11 }
  }
  private order(film: Film, t: number) {
    return film.riders.filter((r) => t >= r.born && !(r.end && r.end.how !== 'stalled' && t > r.end.t + (r.end.how === 'arrived' ? 0 : 1))).map((r) => ({ r, y: this.place(r, t).y })).sort((a, b) => a.y - b.y || Number(a.r.copy) - Number(b.r.copy)).map((x) => x.r)
  }
  private rider(r: Rider, t: number) {
    const p = this.place(r, t), look = r.looks.findLast((l) => l.t <= t) ?? r.looks[0]!, before = r.looks[r.looks.indexOf(look) - 1]
    // Копия рождается из-за спины своего кубика.
    const birth = r.copy ? clamp((t - r.born) / 0.8) : 1, back = r.copy ? (1 - clamp((t - r.born - 1) / 0.8)) * smooth(birth) : 0
    let alpha = 1, size = r.copy ? 0.4 + 0.6 * land(birth) : 1, up = p.up
    if (r.end && t > r.end.t) {
      const k = clamp(t - r.end.t)
      if (r.end.how === 'stalled') alpha = 1 - 0.45 * k
      else { alpha = 1 - k; size *= 1 - k * 0.4; if (r.end.how === 'left') up -= k * 0.3 }
    } else if (r.end?.how === 'arrived') { const k = clamp((t - r.end.t + 0.45) / 0.45); size *= 1 - k * 0.35; alpha = 1 - k * 0.6 }
    // Грань меняется: кубик подпрыгивает, сплющивается и показывает новую.
    const flip = look.turn && before ? clamp((t - look.t) / 0.7) : 1, shown = flip < 0.5 && before ? before : look
    const x = p.x - back * 0.3, y = p.y - back * 0.22
    this.shadow(x, y, size * alpha)
    this.die(shown, r.copy, x, y, up + Math.sin(flip * Math.PI) * 0.35, size, alpha, p.lean, flip < 1 ? Math.abs(Math.cos(flip * Math.PI)) : 1)
    if (look.wild && t < (r.end?.t ?? 1e9)) this.icon('wild', x, y, up + 0.62, 0.36, alpha)
    const mark = r.marks.findLast((m) => m.t <= t)
    if (mark?.engraved && alpha > 0.7) this.plate(`+${mark.engraved}`, x + 0.24, y + 0.12, up + 0.04, 0.21, '#ffd970')
  }
  private die(look: Look, copy: boolean, x: number, y: number, up: number, size: number, alpha: number, lean = 0, squash = 1) {
    const { sheet, row, ghost } = rowOf(look, copy), img = art(sheet), { c, u } = this
    if (!ready(img) || alpha <= 0) return
    // На листе ребро кубика 0,42 клетки, а картинка 0,6 клетки.
    const side = (0.6 / 0.42) * DIE_SIDE * size * u, p = this.at(x, y, DIE_SIDE / 2 + up), cell = img.naturalWidth / 6
    c.save()
    c.translate(p.x * u, p.y * u); c.rotate(lean); c.scale(1, squash)
    if (ghost) { c.shadowColor = '#9fe3ff'; c.shadowBlur = 0.16 * u }
    c.globalAlpha = alpha * (ghost ? 0.86 : 1)
    c.drawImage(img, (look.pips - 1) * cell, row * cell, cell, cell, -side / 2, -side / 2, side, side)
    c.restore()
  }
  private shadow(x: number, y: number, alpha: number) {
    const { c, u } = this, p = this.at(x + 0.09, y + 0.06)
    c.fillStyle = `rgba(20,12,4,${0.34 * alpha})`
    c.beginPath(); c.ellipse(p.x * u, p.y * u, 0.32 * u, 0.2 * u, 0, 0, 7); c.fill()
  }

  /** Лоток: что выпало и кто за кем поедет. Левый кубик выезжает первым. */
  private tray(part: Part, t: number, k: number) {
    const { c, u } = this, now = this.reel.tries[part.turn], round = now.played.rounds[part.round]!, film = now.films[part.round]!, n = round.tray.length, gap = DIE_SIDE + 0.06
    const left = 0.1, view = this.where.view, top = this.tall - 0.86, w = n * gap + 0.22, tall = 0.76, seat = (i: number) => ({ x: view.l + left + 0.11 + gap * (i + 0.5), y: (top + tall / 2 + 0.1 - view.t) / DEEP })
    c.fillStyle = '#4a141dF2'; c.strokeStyle = '#c9a24b'; c.lineWidth = 0.035 * u
    c.beginPath(); c.roundRect(left * u, top * u, w * u, tall * u, 0.12 * u); c.fill(); c.stroke()
    c.setLineDash([0.07 * u, 0.06 * u]); c.strokeStyle = '#e9c77766'; c.lineWidth = 0.018 * u
    c.beginPath(); c.roundRect((left + 0.055) * u, (top + 0.055) * u, (w - 0.11) * u, (tall - 0.11) * u, 0.08 * u); c.stroke(); c.setLineDash([])
    const lay = (d: (typeof round.tray)[number], x: number, y: number, up = 0, size = 0.94, squash = 1, alpha = 1) => {
      this.die({ t: 0, kind: d.kind, pips: d.pips, paints: [], wild: false }, false, x, y, up - 0.1, size, alpha, 0, squash)
      if (d.engraved) this.plate(`+${d.engraved}`, x + 0.2, y + 0.14, up, 0.2, '#ffd970')
    }
    if (part.kind === 'change') {
      // Те же кубики меняются местами. Другие выпадают заново.
      const was = this.reel.tries[0].played.rounds[0]!.tray, free = was.map((_, i) => i), same = (i: number, d: (typeof round.tray)[number]) => was[i]!.kind === d.kind && was[i]!.pips === d.pips
      round.tray.forEach((d, j) => {
        let i = free.includes(j) && same(j, d) ? j : free.find((x) => same(x, d)) ?? -1
        if (i >= 0) free.splice(free.indexOf(i), 1)
        const to = seat(j), m = smooth((k - 0.15) / 0.55)
        if (i >= 0) { const from = seat(i); lay(d, from.x + (to.x - from.x) * m, to.y, i === j ? 0 : Math.sin(m * Math.PI) * 0.45); return }
        const f = clamp((k - 0.2 - j * 0.08) / 0.45), old = was[j]
        if (f < 0.5 && old) lay(old, to.x, to.y, Math.sin(f * Math.PI) * 0.6, 0.94, Math.abs(Math.cos(f * Math.PI)))
        else lay(d, to.x, to.y, Math.sin(f * Math.PI) * 0.6, 0.94, Math.abs(Math.cos(f * Math.PI)), old ? 1 : clamp(f * 2))
      })
      return
    }
    round.tray.forEach((d, i) => {
      const rider = film.riders.find((r) => r.seat === i), at = seat(i)
      if (part.kind === 'roll') { const f = part.to - part.from < 0.5 ? 1 : clamp((k - i * 0.12) / 0.6); lay(d, at.x, at.y, (1 - land(f)) * 0.9, 0.94, 1, clamp(f * 4)); return }
      if (!rider) { lay(d, at.x, at.y); return }
      const go = clamp((t - rider.born + 0.9) / 0.9)
      if (go <= 0) lay(d, at.x, at.y)
      else if (go < 1) { const m = smooth(go); lay(d, at.x + (this.where.gate[0] - at.x) * m, at.y + (this.where.gate[1] - at.y) * m, Math.sin(m * Math.PI) * 0.5, 0.94 * (1 - m * 0.2), 1, 1 - clamp((m - 0.8) / 0.2)) }
    })
  }

  // ───────── Числа поверх поля ─────────

  private icon(id: MarkId, x: number, y: number, up: number, size: number, alpha = 1) {
    const img = sign(id), p = this.at(x, y, 0), { c, u } = this
    if (!ready(img)) return
    c.globalAlpha = alpha
    c.drawImage(img, (p.x - size / 2) * u, (p.y - up - size / 2) * u, size * u, size * u)
    c.globalAlpha = 1
  }
  private font(size: number) { this.c.font = `800 ${(size * this.u).toFixed(1)}px "Alegreya Sans", sans-serif`; this.c.textBaseline = 'middle' }
  private pop(p: Pop, t: number) {
    const age = (t - p.t) / 2.5
    if (age <= 0 || age >= 1) return
    const { c, u } = this, grow = age < 0.12 ? 0.5 + (age / 0.12) * 0.62 : age < 0.2 ? 1.12 - ((age - 0.12) / 0.08) * 0.12 : 1, alpha = age > 0.72 ? 1 - (age - 0.72) / 0.28 : 1
    const size = 0.36 * grow, at = this.at(p.x, p.y), y = at.y - 0.62 - p.nth * 0.31 - age * 0.42, mark = p.text ? size * 1.02 : size * 1.35
    this.font(size)
    const wide = p.text ? c.measureText(p.text).width / u + 0.05 : 0, x = Math.max(0.1, Math.min(this.wide - wide - mark - 0.1, at.x - (wide + mark) / 2)), v = Math.max(0.2, y)
    c.globalAlpha = alpha
    if (p.text) {
      c.lineJoin = 'round'; c.lineWidth = 0.1 * u; c.strokeStyle = '#24140af2'; c.strokeText(p.text, x * u, v * u)
      c.fillStyle = p.bad ? '#ff9a84' : p.mark === 'mult' ? '#ffb39a' : p.mark === 'cells' ? '#cdeaf6' : '#fff0c4'; c.fillText(p.text, x * u, v * u)
    }
    const img = sign(p.mark)
    if (ready(img)) c.drawImage(img, (x + wide) * u, (v - mark / 2 - 0.02) * u, mark * u, mark * u)
    c.globalAlpha = 1
  }
  /** `room`: место слева внутри таблички, под значок. */
  private plate(text: string, x: number, y: number, up: number, size: number, color: string, room = 0) {
    const { c, u } = this, p = this.at(x, y, 0)
    this.font(size)
    const text_ = c.measureText(text).width / u, w = text_ + size * 0.6 + room
    c.fillStyle = '#24160cee'; c.strokeStyle = '#c9a24b'; c.lineWidth = 0.02 * u
    c.beginPath(); c.roundRect((p.x - text_ / 2 - size * 0.3 - room) * u, (p.y - up - size * 0.62) * u, w * u, size * 1.24 * u, size * 0.34 * u); c.fill(); c.stroke()
    c.fillStyle = color; c.textAlign = 'center'; c.fillText(text, p.x * u, (p.y - up + size * 0.05) * u); c.textAlign = 'start'
  }
  /** Что дом накопил: очки последнему кубику, жар или счёт проездов. */
  private stores(now: Try, film: Film, t: number) {
    now.played.run.board.buildings.forEach((b, i) => {
      const s = film.stores.findLast((x) => x.house === i && x.t <= t)
      if (s?.text) this.plate(s.text, b.cell[0], b.cell[1], b.cell[1] > 2 ? -0.36 : 0.66, 0.24, '#fff0c4')
    })
  }
  /**
   * Столица: дощечки обеих казён. Кубик проехал, и его грань легла на дощечку. Когда доехали все, лишние грани гаснут, казны называют множители,
   * множитель малой перелетает к большой, и они перемножаются. Имена казён подписаны: игрок видит, какая из них какая.
   */
  private boards(now: Try, film: Film, t: number) {
    const { small } = landDef(now.played.run.land), two = film.two
    if (!small || !two) return
    const [x, y] = small, big = this.where.treasury, count = clamp((t - two.t) / 0.7), join = smooth((t - two.t - 2) / 1.3), S = 0.4, GAP = 0.045
    const a = this.at(x, y, 1.14), own = two.small.length * (S + GAP) + 0.92, left = { x: a.x - own / 2, y: a.y - 0.98, w: own, h: 0.98 }
    const b = this.at(big[0], big[1]), right = { x: this.wide - 6 * (S + GAP) - 0.28, y: b.y + 0.62, w: 6 * (S + GAP) + 0.2, h: 1.6 }
    this.board(left, 'Малая казна'); this.board(right, 'Большая казна')
    two.small.forEach((f, i) => this.face(f.pips, left.x + 0.15 + i * (S + GAP), left.y + 0.46, S, clamp((t - f.t) / 0.7), count * (f.won ? 1 : -1)))
    // У большой казны шесть мест, по одному на каждую грань: дыру в ряду видно сразу.
    for (let p = 1; p <= 6; p++) {
      const mine = two.big.filter((f) => f.pips === p), first = Math.min(...mine.map((f) => f.t))
      this.face(p as Pips, right.x + 0.12 + (p - 1) * (S + GAP), right.y + 0.46, S, clamp((t - first) / 0.7), count * (mine.some((f) => f.won) ? 1 : -1))
    }
    const [m, n] = two.mults, home = { x: left.x + left.w - 0.42, y: left.y + 0.68 }, goal = { x: right.x + right.w / 2, y: right.y + 1.27 }
    if (count <= 0) return
    const grown = 0.56 * (0.6 + 0.4 * land(count))
    if (n && join < 1) this.says(`×${n}`, goal.x + 0.45 * join, goal.y, grown, count)
    // Множитель малой казны остаётся на её дощечке, к большой летит его двойник.
    if (m) this.says(`×${m}`, home.x, home.y, grown, count)
    if (m && join > 0 && join < 1) this.says(`×${m}`, home.x + (goal.x - (n ? 0.45 : 0) - home.x) * join, home.y + (goal.y - home.y) * join - Math.sin(join * Math.PI) * 0.5, 0.56, 1)
    if (join >= 1) this.says(n ? `${m} × ${n} = ${m * n}` : `×${m}`, goal.x, goal.y, 0.6 + 0.16 * Math.max(0, 1 - (t - two.t - 3.3) / 0.8), 1)
  }
  private board(o: { x: number; y: number; w: number; h: number }, name: string) {
    const { c, u } = this
    c.fillStyle = '#24160cf4'; c.strokeStyle = '#c9a24b'; c.lineWidth = 0.035 * u
    c.beginPath(); c.roundRect(o.x * u, o.y * u, o.w * u, o.h * u, 0.13 * u); c.fill(); c.stroke()
    this.font(0.31); c.fillStyle = '#ffe9b0'; c.textAlign = 'center'; c.fillText(name, (o.x + o.w / 2) * u, (o.y + 0.24) * u); c.textAlign = 'start'
  }
  /** Грань на дощечке. `on`: насколько она уже легла, `won`: больше нуля в комбинации, меньше нуля осталась не у дел. */
  private face(pips: Pips, x: number, y: number, size: number, on: number, won: number) {
    const { c, u } = this, img = flat(pips), big = size * (on > 0 ? 0.7 + 0.3 * land(on) : 1), at = (size - big) / 2
    if (!ready(img)) return
    if (won > 0) { c.fillStyle = '#ffcf4d'; c.globalAlpha = won; c.beginPath(); c.roundRect((x - 0.045) * u, (y - 0.045) * u, (size + 0.09) * u, (size + 0.09) * u, 0.13 * u); c.fill() }
    c.globalAlpha = on <= 0 ? 0.16 : won < 0 ? 1 + won * 0.68 : 1
    c.drawImage(img, (x + at) * u, (y + at) * u, big * u, big * u)
    c.globalAlpha = 1
  }
  private says(text: string, x: number, y: number, size: number, alpha: number) {
    const { c, u } = this
    this.font(size); c.globalAlpha = alpha; c.textAlign = 'center'; c.lineJoin = 'round'; c.lineWidth = 0.09 * u
    c.strokeStyle = '#24140af2'; c.strokeText(text, x * u, y * u); c.fillStyle = '#ff8a6b'; c.fillText(text, x * u, y * u)
    c.textAlign = 'start'; c.globalAlpha = 1
  }
  private glass: CanvasGradient | null = null
  private glassFor = 0
  /** Свет свечи: края темнее середины. */
  private shade(u: number) {
    const { c } = this, w = this.canvas.width, tall = this.canvas.height
    if (this.glassFor !== u || !this.glass) { this.glass = c.createRadialGradient(w * 0.48, tall * 0.5, tall * 0.5, w * 0.5, tall * 0.55, w * 0.62); this.glass.addColorStop(0, 'rgba(30,14,4,0)'); this.glass.addColorStop(1, 'rgba(30,14,4,.42)'); this.glassFor = u }
    c.fillStyle = this.glass; c.fillRect(0, 0, w, tall)
  }
}

// ───────── Сценка целиком ─────────

export const hasDemo = (id: string): boolean => demoOf(id) !== null

/** Плохо и хорошо: один знак и под сценкой, и на ней самой, и он одинаков во всей игре. */
function verdict(good: boolean): HTMLElement {
  const el = h('i', { class: 'demo-mark', 'aria-hidden': 'true' })
  el.innerHTML = `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="11.4"/><path d="${good ? 'm6.6 12.7 3.7 3.8 7.2-8.4' : 'm7.8 7.8 8.4 8.4m0-8.4-8.4 8.4'}"/></svg>`
  return el
}

/** Живая сценка предмета: код здания, кубика, детали, амулета или своё имя из `src/content/demos.ts`. Ширину задаёт место. */
export function demo(id: string, options: { /** Только поле, без полосы попыток. */ bare?: boolean; /** Уровень здания. */ level?: Level; /** Без сравнения: вещь просто работает. */ film?: DemoFilm } = {}): HTMLElement & { freeze?: (share: number) => number } {
  const def = demoOf(id, options.level)
  if (!def) return h('div', { class: 'demo' })
  const mark = def.shows === 'coins' ? 'coin' : 'points', tries = [def.plain, def.smart] as const
  const charms = h('div', { class: `demo-charms${def.plain.amulets?.length ? ' on' : ''}` }, [...new Set(tries.flatMap((t) => t.amulets ?? []))].map((a) => amuletArt(a)))
  let el: HTMLElement
  const player = new Player(def, (turn) => {
    if (el.dataset.turn === String(turn)) return
    el.dataset.turn = String(turn)
    charms.classList.toggle('on', !!tries[turn].amulets?.length)
  }, options.film)
  const whole = (el: HTMLElement) => Object.assign(el, { freeze: (share: number) => player.freeze(share) })
  if (options.film) return whole((el = h('div', { class: 'demo solo', role: 'img', 'aria-label': def.smart.say }, h('div', { class: 'demo-view' }, player.canvas, charms.childElementCount ? charms : null))))
  // Оба итога и полоски под ними стоят с первого мига: что вторая попытка лучше, видно раньше, чем тронется первый кубик.
  const results = player.results, most = Math.max(1, ...results.map((r) => r.worth)), tone = (i: number) => (i ? 'good' : 'bad')
  const box = (i: 0 | 1) => {
    const r = results[i], formula = r.total !== undefined
    return h('div', { class: `demo-try ${tone(i)}` }, h('span', { class: 'demo-say' }, verdict(!!i), tries[i].say),
      h('span', { class: 'demo-worth' }, formula ? [h('small', null, `${num(r.sum)} × ${amount(r.mult)} =`), num(r.total!)] : [num(r.worth), glyph(mark)]),
      h('i', { class: 'demo-bar', style: { '--part': (Math.max(0, r.worth) / most).toFixed(3) } }))
  }
  // Кто сейчас играет, говорят трое: рамка вокруг его половины, край поля того же цвета и подпись в углу поля.
  const now = tries.map((t, i) => h('span', { class: `demo-now ${tone(i)}`, 'aria-hidden': 'true' }, verdict(!!i), t.say))
  return whole((el = h('div', { class: 'demo', role: 'img', 'data-turn': 0, 'aria-label': `Хуже: ${def.plain.say.toLowerCase()}, ${num(results[0].worth)}. Лучше: ${def.smart.say.toLowerCase()}, ${num(results[1].worth)}` },
    h('div', { class: 'demo-view' }, player.canvas, charms.childElementCount ? charms : null, now), !options.bare && h('div', { class: 'demo-tries' }, box(0), box(1), h('i', { class: 'demo-frame' })))))
}
