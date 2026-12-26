// Толковый и мастер. Мозг один: примерить всё, что можно сделать, на пробных бросках и взять лучшее.
// Толковый смотрит на ход вперёд. Мастер ведёт замысел: видит рост до конца забега, копит могилы и гравировку, перекладывает кольца,
// сносит слабое ради сильного, меняет плохие карты и полки за монеты, перебирает очередь по парам.
import { LANDS } from '../../src/content/index.ts'
import { amuletDef, buildingDef, compiled, openOf, pieceDef } from '../../src/core/defs.ts'
import { core } from '../../src/core/index.ts'
import { ARRIVED } from '../../src/core/effects.ts'
import type { Launched } from '../../src/core/launch.ts'
import type { RngState } from '../../src/core/rng.ts'
import type { Building, Cell, Command, Pips, RunState, TrayDie } from '../../src/core/types.ts'
import { GOALS, line, ORDERS, probe, stay, Throws, type Goal } from './dice.ts'
import { look, run, type Look, type Plan } from './eye.ts'
import { Game, roundsOf, type Bot } from './game.ts'
import { goalsFor, goalsOf, needOf } from './sense.ts'
import { bends, branches, cellValues, shorter, snakes, spots } from './street.ts'

export interface Skill {
  /** Сколько клеток примерить на одну карту и сколько из них проверить всерьёз. */
  spots: number
  finals: number
  /** Бросков на черновую и чистовую примерку. */
  quick: number
  deep: number
  /** Сколько линий улицы прикинуть и сколько из них проверить бросками. */
  snakes: number
  bends: number
  /** Пробных перебросов на замысел. */
  rolls: number
  /** Кругов перебора очереди и пробовать ли менять местами любую пару. */
  passes: number
  pairs: boolean
  /** Какую часть роста до конца забега бот держит в голове: гравировку, могилы, заряд. */
  grow: number
  /** Сколько боковых улиц примерить и перекладывать ли их. */
  rings: number
  relay: boolean
  /** Если лучшая карта прибавляет меньше этой доли, бот платит за новые. */
  picky: number
  /** Насколько бот верит в замысел, который окупится позже: цена будущих могил. */
  plan: number
  /** Сколько слабых зданий бот готов снести ради нового и сколько раз обновит полки лавки. */
  rebuild: number
  shelves: number
}
export const CLEVER: Skill = { spots: 9, finals: 1, quick: 2, deep: 5, snakes: 300, bends: 4, rolls: 4, passes: 1, pairs: false, grow: 0, rings: 4, relay: false, picky: -1, plan: 0, rebuild: 0, shelves: 3 }
export const MASTER: Skill = { spots: 14, finals: 2, quick: 2, deep: 7, snakes: 1500, bends: 6, rolls: 5, passes: 3, pairs: true, grow: 1, rings: 10, relay: true, picky: 0.08, plan: 0.16, rebuild: 4, shelves: 6 }

/** Цена запаса в долях очков: монета примерно 2%, булыжник и ход около 1%. BOT_TUNE='{"coin":0.04}' примеряет другую привычку. */
const TUNE = JSON.parse(process.env.BOT_TUNE ?? '{}') as Partial<Record<'coin' | 'stone' | 'range' | 'grow' | 'picky' | 'seat', number>>
const COIN = TUNE.coin ?? 0.022, STONE = TUNE.stone ?? 0.009, RANGE = TUNE.range ?? 0.009
/** Сколько запусков уходит на раунд. */
const LAUNCHES = 2.3

interface Survey {
  /** Сколько очков даёт зданию одно касание улицы: первое и каждое следующее. */
  w: number[]
  next: number[]
  slack: number
  stalled: number
}

export class Brain implements Bot {
  private readonly g: Game
  private readonly r: RngState
  private readonly k: Skill
  private th: Throws
  private plan: Plan = { goal: GOALS.same, order: 'group' }
  /** Лучшие замыслы прошлого раздумья: между раундами проверяются только они. */
  private liked: Goal[] = []
  /** Горит ли дань, от 0 до 1: см. `hurry`. */
  private rush = 0
  private thought = 0

  constructor(g: Game, r: RngState, k: Skill) {
    this.g = g
    this.r = r
    this.k = k
    this.th = new Throws(r, 12)
    g.extra = (s, launches) => this.extra(s, launches)
  }

  step() {
    const { s } = this.g
    if (s.rewards.length) return this.reward()
    if (s.phase === 'tray') return this.tray()
    if (s.phase === 'shop') return this.shop()
    if (s.phase === 'roads') return this.road()
    if (s.offers) return this.offer()
    if (s.gathered >= s.tribute) return void this.g.do({ type: 'openShop' })
    this.build()
    this.g.do({ type: 'roll' })
  }

  /** Доиграть раунд в стороне: сколько ещё принёс бы этот город. */
  private extra(s: RunState, launches: number): number {
    const side = new Game({ ...s, phase: 'build', offers: null, picksLeft: 0, rewards: [], tray: [], gathered: 0, tribute: 1e15, launch: 1, launchesLeft: launches + 1 })
    const own = new Brain(side, this.r, { ...this.k, passes: Math.min(1, this.k.passes) })
    own.plan = this.plan
    for (let i = 0; i < launches; i++) {
      if (!side.do({ type: 'roll' })) break
      while (side.s.phase === 'tray') own.tray()
      if (side.over) break
      side.s = { ...side.s, offers: null, picksLeft: 0 }
    }
    return side.s.gathered
  }

  // ───────── Оценка ─────────

  private fresh() { this.th = new Throws(this.r, 12) }

  /** Чего добиваться перебросами и как выпускать в этом городе. Всё подряд бот примеряет раз в раунд. */
  private think(s: RunState = this.g.s, n = this.k.rolls) {
    const { order } = this.plan, all = goalsFor(s), some = all.filter((g) => this.liked.includes(g) || g === this.plan.goal)
    // После сноса здания прежние замыслы могли пропасть все разом.
    const full = this.thought !== s.round || !some.length
    this.thought = s.round
    const tried = (full ? all : some)
      .map((goal) => ({ goal, mean: look(s, { goal, order }, this.th, n).mean })).sort((a, b) => b.mean - a.mean)
    this.liked = tried.slice(0, 3).map((x) => x.goal)
    let best = tried[0]!.mean
    const { goal } = tried[0]!
    this.plan = { goal, order }
    for (const o of ORDERS) if (o !== order && (full || o === 'group')) {
      const { mean } = look(s, { goal, order: o }, this.th, n)
      if (mean > best) { best = mean; this.plan = { goal, order: o } }
    }
  }

  private shopsAhead(s: RunState) { return roundsOf(s) - s.round + (s.phase === 'shop' ? -1 : 0) }

  /** Запас в долях очков. Последние монеты и булыжники ничего не стоят. */
  private stock(s: RunState, l: Look): number {
    const ahead = this.shopsAhead(s), rounds = Math.max(0, roundsOf(s) - s.round), more = rounds * LAUNCHES, rules = core.rulesOf(s)
    // Лишний запуск в раунде это ещё одна доля дани.
    const extra = Math.log(Math.max(1, rules.launches) / 3) - Math.log(1 + rules.tributePct / 100)
    if (ahead < 0) return extra
    const coins = Math.max(0, s.coins + (s.phase === 'shop' && ahead === 0 ? 0 : l.coins * more + roundIncome(s) * rounds)), stones = Math.max(0, s.stones + l.stones * more)
    const money = ahead > 0 || (s.phase !== 'shop' && ahead === 0 && s.round < roundsOf(s)) ? COIN * 14 * Math.log(1 + coins / 14) : 0
    // Могилы ничего не стоят сами, но у могильщиков на них держится полгильдии: бот копит их, как монеты.
    const graves = s.guilds.includes('grave') ? this.k.plan * Math.min(1, more / 8) * Math.log(1 + ((s.graves ?? 0) + l.graves * more) / 5) : 0
    return extra + money + graves + STONE * 10 * Math.log(1 + stones / 10) + RANGE * rules.range
  }

  /** Черновая оценка: пара независимых бросков. */
  private quick(s: RunState, n = this.k.quick, plan = this.plan): number {
    const l = look(s, plan, this.th, n)
    return Math.log(1 + l.mean) + this.stock(s, l)
  }

  /** Чистовая: цепочка запусков, в которой видно рост, и другие замыслы, если город к ним тянет. */
  private deep(s: RunState, more: readonly Goal[] = []): number { return this.deepLook(s, more).u }
  private deepLook(s: RunState, more: readonly Goal[] = []): { u: number; mean: number; l: Look } {
    const n = this.k.deep, ahead = (roundsOf(s) - s.round) * LAUNCHES + s.launchesLeft
    const grow = 1 + Math.max(0, ahead / n * (TUNE.grow ?? this.k.grow) - 1) * (1 - this.rush)
    let best: { u: number; mean: number; l: Look } | null = null
    for (const goal of new Set([this.plan.goal, ...more])) {
      const l = look(s, { goal, order: this.plan.order }, this.th, n, grow), mean = Math.log(1 + l.mean), u = mean + this.stock(s, l) * (1 - this.rush * 0.6)
      if (!best || u > best.u) best = { u, mean, l }
    }
    return best!
  }

  /**
   * Горит ли дань: 0, если город собирает её с запасом, почти 1, если не хватает. Тогда будущий рост ценится меньше.
   * Нужно только в начале: в поздних раундах такая осторожность отнимала у городов треть силы.
   */
  private hurry(s: RunState) {
    this.rush = 0
    if (s.round > 2) return
    const next = s.phase === 'shop' || s.gathered >= s.tribute, base = LANDS.find((x) => x.id === s.land)!.tributes, rules = core.rulesOf(s)
    const need = next ? (base[s.round] ?? 0) * (1 + rules.tributePct / 100) : s.tribute - s.gathered
    const have = look(s, this.plan, this.th, this.k.deep).mean * (next ? rules.launches : s.launchesLeft)
    this.rush = need > 0 ? Math.max(0, Math.min(0.8, 1.5 - have / need)) : 0
  }

  private survey(s: RunState): Survey {
    const rules = core.rulesOf(s), w = s.board.buildings.map(() => 0), n = 2, t = look1(s)
    let slack = 0, stalled = 0
    for (let k = 0; k < n; k++) {
      const { face, used } = probe(s.dice, this.th, k, this.plan.goal, rules.rerolls)
      const l = run({ ...s, rerollsLeft: rules.rerolls - used, rerollsUsed: used }, line(s.dice, face, this.plan.order))
      s.board.buildings.forEach((b, i) => {
        const kind = usesOf(b), dice = Math.max(1, l.runners.length)
        // Множитель, монеты и булыжники переводятся в очки этого запуска.
        const other = (kind.mult * l.sum / Math.max(1, l.mult) + kind.coins * 0.02 * l.sum + kind.stones * 0.01 * l.sum) * dice
        w[i]! += (Math.max(l.points[i]!, 0) / Math.max(1, t[i]!) + other + (l.points[i]! || other ? 0 : l.sum * 0.01)) / n
      })
      const home = l.runners.filter((r) => r.state === ARRIVED && r.of === null)
      slack += (home.length ? home.reduce((x, r) => x + r.range, 0) / home.length : 0) / n
      stalled += l.stalled / n
    }
    return { w, next: w.map((x, i) => (usesOf(s.board.buildings[i]!).once ? 0 : x)), slack, stalled }
  }

  /** Сколько каждый предмет даёт готовому городу: насколько слабее город без него, в долях очков. */
  weigh(s: RunState): { buildings: number[]; amulets: number[]; dice: number[] } {
    this.fresh()
    this.think(s)
    const plain = { ...s, phase: 'build' as const }, all = this.quick(plain, 6)
    const without = (next: RunState) => all - this.quick(next, 6)
    return {
      buildings: s.board.buildings.map((b) => without({ ...plain, board: { ...s.board, buildings: s.board.buildings.filter((x) => x !== b) } })),
      amulets: s.amulets.map((a) => without({ ...plain, amulets: s.amulets.filter((x) => x !== a) })),
      dice: s.dice.map((d) => without({ ...plain, dice: s.dice.filter((x) => x !== d) })),
    }
  }

  // ───────── Стройка ─────────

  private offer() {
    const { s } = this.g, { k } = this
    this.fresh()
    this.think(s, Math.max(2, k.rolls - 1))
    this.hurry(s)
    const { w } = this.survey(s), value = cellValues(s, w), rules = core.rulesOf(s)
    const found: { list: Command[]; next: RunState; more: readonly Goal[] }[] = [], stale = this.weakest(s, w)
    s.offers!.forEach((o, offer) => {
      const all: { list: Command[]; next: RunState; u: number }[] = []
      const push = (...list: Command[]) => {
        const next = follow(s, list)
        if (next) all.push({ list, next, u: 0 })
      }
      if (o.kind === 'building') {
        for (const b of s.board.buildings) if (b.def === o.def && b.level < 3) push({ type: 'take', offer, at: b.cell })
        for (const x of spots(s, value, w, needOf(o.def), k.spots)) push({ type: 'take', offer, at: x.at, side: x.side })
        // На месте слабого здания новое может принести больше.
        for (const b of stale) if (b.def !== o.def) push({ type: 'razeBuilding', building: b.id }, { type: 'take', offer, at: b.cell })
      } else if (o.kind === 'die') {
        if (s.dice.length < rules.trayMax) push({ type: 'take', offer })
        else for (const swap of this.weak(s)) push({ type: 'take', offer, swap })
      } else push({ type: 'take', offer })
      // Все клетки на одном броске, лучшие ещё на нескольких.
      let left = all
      for (const n of [1, 1 + k.quick]) if (left.length > k.finals) {
        for (const x of left) x.u = this.quick(x.next, n)
        left = left.sort((a, b) => b.u - a.u).slice(0, n === 1 ? k.finals + 2 : k.finals)
      }
      const more = o.kind === 'building' ? goalsOf(o.def) : []
      for (const x of left) found.push({ list: x.list, next: o.kind === 'piece' ? this.withPiece(x.next, o.def) : x.next, more })
    })
    const none = { ...s, coins: s.coins + 1 }, base = this.deep(none)
    let best: Command[] = [{ type: 'skipOffer' }], top = base
    for (const { list, next, more } of found) {
      const u = this.deep(next, more)
      if (u > top) { top = u; best = list }
    }
    // Слабые карты дешевле сменить, чем взять.
    const price = core.priceOf(s, 'refreshOffers')
    if (top - base < (TUNE.picky ?? this.k.picky) && price <= 2 && s.coins >= price && openOf(s.unlocked).features.has('refreshOffers') && this.g.do({ type: 'refreshOffers' })) return
    for (const c of best) if (!this.g.do(c)) return void this.g.do({ type: 'skipOffer' })
  }

  /** Здания, которые занимают хорошее место у улицы, а приносят меньше всех. */
  private weakest(s: RunState, w: readonly number[]): Building[] {
    if (!this.k.rebuild || s.board.buildings.length < 6) return []
    const t = look1(s)
    return s.board.buildings.map((b, i) => ({ b, t: t[i]!, v: w[i]! * t[i]! })).filter((x) => x.t >= 2 && !needOf(x.b.def).neighbours)
      .sort((x, y) => x.v - y.v).slice(0, this.k.rebuild).map((x) => x.b)
  }

  /** Перенести сильное здание туда, где улица касается его чаще. */
  private move() {
    for (let i = 0; i < 2; i++) {
      const { s } = this.g
      if (s.coins < 4) return
      const { w } = this.survey(s), t = look1(s), value = cellValues(s, w)
      const list = s.board.buildings.map((b, k) => ({ b, t: t[k]!, w: w[k]! })).filter((x) => x.t < 3 && !needOf(x.b.def).neighbours).sort((x, y) => y.w - x.w).slice(0, 3)
      let best: Command | null = null, top = this.quick(s, 3) + 0.03
      for (const { b, t } of list) for (const x of spots(s, value, w, needOf(b.def), 6)) {
        const c: Command = { type: 'moveBuilding', building: b.id, to: x.at, side: x.side }, next = t < 3 && Game.try(s, c)
        if (!next || typeof next === 'string') continue
        const u = this.quick(next, 3)
        if (u > top) { top = u; best = c }
      }
      if (!best || !this.g.do(best)) return
    }
  }

  /** Кубики, которых не жалко: сначала костяные без гравировки. */
  private weak(s: RunState): number[] {
    const cost = (d: RunState['dice'][number]) => (d.kind === 'bone' ? 0 : 10) + d.faces.reduce((n, f) => n + f.engraved, 0)
    return [...s.dice].sort((a, b) => cost(a) - cost(b)).slice(0, 2).map((d) => d.id)
  }

  /** Город, в котором деталь уже лежит на лучшем месте. */
  private withPiece(s: RunState, piece: string): RunState {
    const c = this.bestPiece(s, piece)
    const next = c ? Game.try(s, c) : s
    return typeof next === 'string' ? s : next
  }

  private bestPiece(s: RunState, piece: string): Command | null {
    const { w, slack } = this.survey(s), value = cellValues(s, w), def = pieceDef(piece), land = s.board.streets
    let list: Command[] = []
    if (def.sign) list = branches(s, piece, value, slack, this.k.rings).map((b) => b.command)
    else if (def.bridge) return null
    else {
      const taken = new Set(s.board.pieces.map((p) => String(p.cell)))
      const cells = [...new Map(land.flatMap((x) => x.cells).filter((c) => !taken.has(String(c))).map((c) => [String(c), c])).values()]
      const v = (c: Cell) => value[this.at(s, c)]!
      cells.sort((a, b) => v(b) - v(a))
      // Площадь любит самую людную клетку, горка самую пустую.
      const few = piece === 'ramp' ? cells.reverse() : cells
      list = few.slice(0, 5).map((at) => ({ type: 'layPiece', piece, at }))
    }
    let best: Command | null = null, top = this.quick(s, 3) + 0.002
    for (const c of list) {
      const next = Game.try(s, c)
      if (typeof next === 'string') continue
      const u = this.quick(next, 3)
      if (u > top) { top = u; best = c }
    }
    return best
  }
  private at(s: RunState, c: Cell) { return c[0] + c[1] * WIDTH[s.land]! }

  private build() {
    this.fresh()
    this.think()
    this.improve()
    for (const piece of new Set(this.g.s.pieceBox)) {
      const c = this.bestPiece(this.g.s, piece)
      if (c) this.g.do(c)
    }
    if (this.k.relay) {
      this.relay()
      this.move()
    }
  }

  /** Вести улицу мимо зданий, пока это помогает. Если кто-то застревает, улица укорачивается. */
  private improve() {
    for (let i = 0; i < 9; i++) {
      const { s } = this.g, { w, next, slack, stalled } = this.survey(s)
      if (i > 0 && stalled === 0) break
      const cuts = stalled > 0 ? [...bends(s, cellValues(s, w), 1).filter((b) => b.more < 0).slice(0, this.k.bends).map((b) => b.command), ...shorter(s, this.r, 30).slice(0, 3)] : []
      const long = s.board.buildings.length ? s.board.streets.filter((x) => !x.from).flatMap((x) => snakes(s, x.id, { first: w, next }, slack - 1, this.r, this.k.snakes, this.k.bends)) : []
      let best: Command | null = null, top = this.quick(s, 3) + 0.004
      for (const c of [...cuts, ...long]) {
        const next = Game.try(s, c)
        if (typeof next === 'string') continue
        const u = this.quick(next, 3)
        if (u > top) { top = u; best = c }
      }
      // Застряли почти все, и одного сокращения мало: режем дальше, хотя очков пока не прибавилось.
      if (!best && stalled * 2 > s.dice.length) best = shorter(s, this.r, 60)[0] ?? cuts[0] ?? null
      if (!best && stalled * 2 > s.dice.length && this.breach(s, w)) continue
      if (!best || !this.g.do(best)) break
    }
  }

  /** Улица зажата зданиями со всех сторон: снести самое слабое из тех, что мешают срезать путь. */
  private breach(s: RunState, w: readonly number[]): boolean {
    for (const { b } of s.board.buildings.map((b, i) => ({ b, w: w[i]! })).sort((x, y) => x.w - y.w)) {
      const open = Game.try(s, { type: 'razeBuilding', building: b.id }), c = typeof open === 'string' ? undefined : shorter(open, this.r, 60)[0]
      if (c && this.g.do({ type: 'razeBuilding', building: b.id })) return this.g.do(c)
    }
    return false
  }

  /** Переложить кольцо: город вырос, и лучшее место для него могло смениться. */
  private relay() {
    const { s } = this.g
    if (s.launch !== 1) return
    for (const p of s.board.pieces) if (!p.fixed && (p.street || p.def === 'square')) {
      const lifted = Game.try(this.g.s, { type: 'liftPiece', at: p.cell })
      if (typeof lifted === 'string') continue
      const c = this.bestPiece(lifted, p.def), next = c && Game.try(lifted, c)
      if (!c || typeof next === 'string' || !next) continue
      if (this.quick(next, 4) > this.quick(this.g.s, 4) + 0.01) {
        this.g.do({ type: 'liftPiece', at: p.cell })
        this.g.do(c)
      }
    }
  }

  // ───────── Лоток ─────────

  /** Чем хорош этот запуск: дань важнее всего, потом запас, монеты и рост. */
  private score(s: RunState, l: Launched): number {
    const need = Math.max(1, s.tribute - s.gathered), part = l.total / need
    let u = part >= 1 ? 1 + 0.1 * (s.launchesLeft - 1) : part * (s.launchesLeft > 1 ? 0.9 : 0.5)
    u += Math.min(3, part) * 0.02
    if (s.round < roundsOf(s)) {
      u += (l.coins - s.coins) * 0.012 + (l.stones - s.stones) * 0.006 + (l.graves - (s.graves ?? 0)) * 0.004 - l.lost.length * 0.12
      for (const d of l.dice) {
        const was = s.dice.find((x) => x.id === d.id)
        if (was && was.faces !== d.faces) u += d.faces.reduce((n, f, i) => n + f.engraved - was.faces[i]!.engraved, 0) * 0.002
      }
    }
    return u
  }

  private tray() {
    const { k } = this
    this.fresh()
    // В тумане прогноза нет: бот играет замысел, который выбрал на стройке, и простую очередь.
    if (core.rulesOf(this.g.s).hideForecast > 0) return this.blind()
    for (let guard = 0; guard < 12; guard++) {
      const { s } = this.g, dice = s.tray.map((q) => s.dice.find((d) => d.id === q.die)!), face = s.tray.map((q) => q.face)
      const now = this.bestLine(s, dice, face)
      if (s.gathered + now.l.total >= s.tribute) break
      const nimble = s.tray.filter((q) => q.freeRerollsLeft > 0)
      if (s.rerollsLeft <= 0 && !nimble.length) break
      let best: Goal = GOALS.none, top = now.u
      for (const goal of goalsFor(s)) {
        const keep = stay(goal, dice, face)
        if (goal.mode === 'none' || keep.every(Boolean)) continue
        // Перебросы кончились: даром можно бросить только вёрткий кубик.
        if (s.rerollsLeft <= 0 && !s.tray.some((q, i) => !keep[i] && q.freeRerollsLeft > 0)) continue
        let sum = 0
        for (let i = 0; i < k.rolls; i++) {
          const p = probe(dice, this.th, i, goal, Math.max(1, s.rerollsLeft), face)
          const st = { ...s, rerollsLeft: s.rerollsLeft - p.used, rerollsUsed: s.rerollsUsed + p.used }
          sum += this.score(st, run(st, line(dice, p.face, this.plan.order)))
        }
        if (sum / k.rolls > top) { top = sum / k.rolls; best = goal }
      }
      if (best === GOALS.none) break
      const keep = stay(best, dice, face), again = s.tray.filter((_, i) => !keep[i])
      // Вёрткий кубик сначала перебрасывают даром.
      const free = again.find((q) => q.freeRerollsLeft > 0)
      if (!this.g.do({ type: 'reroll', dice: free ? [free.die] : again.map((q) => q.die) })) break
    }
    this.queue()
    this.g.do({ type: 'launch' })
  }

  private blind() {
    for (let guard = 0; guard < 12; guard++) {
      const { s } = this.g, dice = s.tray.map((q) => s.dice.find((d) => d.id === q.die)!), keep = stay(this.plan.goal, dice, s.tray.map((q) => q.face))
      const again = s.tray.filter((_, i) => !keep[i]), free = again.find((q) => q.freeRerollsLeft > 0)
      if (!again.length || (s.rerollsLeft <= 0 && !free) || !this.g.do({ type: 'reroll', dice: free ? [free.die] : again.map((q) => q.die) })) break
    }
    const { s } = this.g
    this.g.do({ type: 'order', dice: line(s.tray.map((q) => s.dice.find((d) => d.id === q.die)!), s.tray.map((q) => q.face), this.plan.order).map((q) => q.die) })
    this.g.do({ type: 'launch' })
  }

  /** Лучшая очередь из простых правил. */
  private bestLine(s: RunState, dice: RunState['dice'], face: readonly number[]) {
    let best: { u: number; l: Launched; tray: TrayDie[] } | null = null
    for (const o of this.k.pairs ? ORDERS : [this.plan.order]) {
      const tray = line(dice, face, o), l = run(s, tray), u = this.score(s, l)
      if (!best || u > best.u) best = { u, l, tray }
    }
    return best!
  }

  /** Переставлять кубики, пока становится лучше. */
  private queue() {
    const { s } = this.g, n = s.tray.length
    let best: { u: number; tray: readonly TrayDie[] } = { u: -Infinity, tray: s.tray }
    const seen = (tray: readonly TrayDie[]) => {
      const u = this.score(s, run(s, tray))
      if (u > best.u + 1e-9) { best = { u, tray }; return true }
      return false
    }
    const dice = s.tray.map((q) => s.dice.find((d) => d.id === q.die)!), face = s.tray.map((q) => q.face)
    for (const o of ORDERS) seen(line(dice, face, o))
    for (let pass = 0; pass < this.k.passes; pass++) {
      let better = false
      for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) {
        if (!this.k.pairs && j !== i + 1 && !(i === 0 && j === n - 1)) continue
        const t = [...best.tray]
        ;[t[i], t[j]] = [t[j]!, t[i]!]
        if (seen(t)) better = true
      }
      if (!better) break
    }
    this.g.do({ type: 'order', dice: best.tray.map((q) => q.die) })
  }

  // ───────── Лавка, награды и развилка ─────────

  /** Амулет, без которого город теряет меньше всего. */
  private worst(s: RunState): number {
    let worst = 0, top = -Infinity
    s.amulets.forEach((_, i) => {
      const u = this.quick({ ...s, amulets: s.amulets.filter((_, k) => k !== i) }, 3)
      if (u > top) { top = u; worst = i }
    })
    return worst
  }

  /** Что можно купить: каждый товар и лучшее предложение каждого мастера. Для полных крючков сначала продаётся слабый амулет. */
  private wares(s: RunState): Command[][] {
    const out: Command[][] = [], rules = core.rulesOf(s), shop = s.shop!, { coins } = s
    const full = s.amulets.length >= rules.hooks && shop.items.some((x) => x.kind === 'amulet' && !x.sold && x.price <= coins + 4)
    const index = full ? this.worst(s) : 0
    shop.items.forEach((x, item) => {
      if (x.sold) return
      if (x.kind === 'amulet' && s.amulets.length >= rules.hooks) { if (full) out.push([{ type: 'sellAmulet', index }, { type: 'buy', item }]); return }
      if (x.price > coins) return
      out.push([{ type: 'buy', item, swap: x.kind === 'die' && s.dice.length >= rules.trayMax ? this.weak(s)[0] : undefined }])
    })
    const can = (service: 'architect' | 'engraver', building?: number) => !shop.servicesUsed.includes(service) && core.priceOf(s, { service, building }) <= coins
    const best = (list: Command[], n: number) => list.map((c) => ({ c, next: Game.try(s, c) })).filter((x) => typeof x.next !== 'string')
      .map((x) => ({ c: x.c, u: this.quick(x.next as RunState, 3) })).sort((a, b) => b.u - a.u).slice(0, n).map((x) => [x.c])
    const { w } = this.survey(s), t = look1(s), many = this.k.pairs ? 8 : 5
    const low = s.board.buildings.map((b, i) => ({ b, v: w[i]! * t[i]! + (needOf(b.def).neighbours ? 9 : 0) })).filter((x) => x.b.level < 3 && can('architect', x.b.id)).sort((a, b) => b.v - a.v)
    out.push(...best(low.slice(0, many).map(({ b }) => ({ type: 'service', service: 'architect', building: b.id })), this.k.finals))
    if (can('engraver')) out.push(...best(this.carve(s), 1))
    return out
  }

  /** Гравёр: дотянуть грань до нужной или добавить очков самой частой. */
  private carve(s: RunState): Command[] {
    const { goal } = this.plan, want: Pips = goal === GOALS.ones ? 1 : 6, out: Command[] = []
    const dice = [...s.dice].sort((a, b) => b.faces.filter((f) => f.pips === want).length - a.faces.filter((f) => f.pips === want).length)
    for (const d of dice.slice(0, 2)) {
      const face = d.faces.findIndex((f) => f.pips !== want && !f.engraved)
      if (face >= 0) out.push({ type: 'service', service: 'engraver', die: d.id, face, engrave: { pips: want } })
      const best = d.faces.findIndex((f) => f.pips === want)
      if (best >= 0) out.push({ type: 'service', service: 'engraver', die: d.id, face: best, engrave: { points: true } })
    }
    return out
  }

  private shop() {
    this.fresh()
    this.think()
    this.hurry(this.g.s)
    // Список пересматривается целиком после обновления полок, а между покупками только лучшие из него.
    let list: { c: Command[]; u: number }[] = [], again = true
    for (let guard = 0; guard < 24; guard++) {
      const { s } = this.g, now = this.deepLook(s), base = now.u
      if (again) list = this.wares(s).map((c) => ({ c, u: 0 }))
      else list = list.slice(0, 4)
      again = false
      for (const x of list) {
        const next = follow(s, x.c)
        x.u = next ? this.deep(next, fresh(s, next)) : -Infinity
      }
      // Булыжники и воск не меняют пробный запуск: хватает их цены в запасе.
      const plain: { c: Command[]; u: number }[] = []
      for (const service of ['mason', 'wax'] as const) {
        const next = follow(s, [{ type: 'service', service }])
        if (next) plain.push({ c: [{ type: 'service', service }], u: now.mean + this.stock(next, now.l) })
      }
      const seat = this.joiner(s, base)
      if (seat !== null) plain.push({ c: [{ type: 'service', service: 'joiner' }], u: seat })
      list.sort((a, b) => b.u - a.u)
      const best = [...list.slice(0, 1), ...plain].sort((a, b) => b.u - a.u)[0]
      if (best && best.u > base + 0.004) {
        for (const c of best.c) this.g.do(c)
        list = list.filter((x) => x !== best)
        // Освободился крючок или номер на полке сдвинулся: смотрим заново.
        if (best.c.length > 1) again = true
        continue
      }
      // Лишние монеты лучше потратить на новые полки: в последней лавке до конца, раньше с запасом.
      const spare = s.coins - s.shop!.refreshPrice - (this.shopsAhead(s) > 0 ? 6 : 3)
      if (spare >= 0 && (s.shop!.refreshes ?? 0) < this.k.shelves && this.g.do({ type: 'refreshShop' })) { again = true; continue }
      break
    }
    this.hooks()
    this.g.do({ type: 'leaveShop' })
  }

  /** Место в лотке стоит столько, сколько прибавит ещё один кубик, со скидкой на то, что его надо дождаться. */
  private joiner(s: RunState, base: number): number | null {
    const rules = core.rulesOf(s)
    if (s.shop!.servicesUsed.includes('joiner') || rules.trayMax >= 8 || s.dice.length < rules.trayMax - 1 || this.shopsAhead(s) < 1) return null
    const price = core.priceOf(s, { service: 'joiner' })
    if (price > s.coins) return null
    const die = { ...s.dice.find((d) => d.kind === 'bone') ?? s.dice[0]!, id: 9999 }
    const more = this.deep({ ...s, dice: [...s.dice, die], coins: s.coins - price })
    return base + (more - base) * (s.dice.length < rules.trayMax ? 0.35 : 0.65) * (TUNE.seat ?? 1)
  }

  /** Сначала прибавляют, потом умножают. */
  private hooks() {
    const { s } = this.g
    const mul = (id: string) => (compiled(amuletDef(id)).on.score ?? []).some((e) => e.actions.some((a) => a.mul === a.mul)) ? 1 : 0
    const order = s.amulets.map((_, i) => i).sort((a, b) => mul(s.amulets[a]!.id) - mul(s.amulets[b]!.id) || a - b)
    if (order.some((x, i) => x !== i)) this.g.do({ type: 'orderAmulets', order })
  }

  private reward() {
    const { s } = this.g, reward = s.rewards[0]!, rules = core.rulesOf(s)
    this.fresh()
    this.think()
    this.hurry(s)
    const list: Command[][] = []
    const index = reward.kind === 'amulet' && s.amulets.length >= rules.hooks ? this.worst(s) : -1
    if (reward.kind === 'upgrade') {
      const { w } = this.survey(s), t = look1(s), v = (b: Building) => { const i = s.board.buildings.indexOf(b); return w[i]! * t[i]! + (needOf(b.def).neighbours ? 9 : 0) }
      for (const b of raisable(s).sort((a, b) => v(b) - v(a)).slice(0, this.k.pairs ? 8 : 5)) list.push([{ type: 'takeReward', building: b.id }])
    } else reward.options.forEach((_, option) => {
      if (index >= 0) list.push([{ type: 'sellAmulet', index }, { type: 'takeReward', option }])
      else if (reward.kind === 'die' && s.stats.launches > 0 && s.dice.length >= rules.trayMax) for (const swap of this.weak(s)) list.push([{ type: 'takeReward', option, swap }])
      else list.push([{ type: 'takeReward', option }])
    })
    let best: Command[] = [{ type: 'takeReward' }], top = this.deep(s)
    for (const c of list) {
      const next = follow(s, c)
      if (!next) continue
      const u = this.deep(next, fresh(s, next))
      if (u > top) { top = u; best = c }
    }
    for (const c of best) this.g.do(c)
    this.hooks()
  }

  /** Дорога с наградой, если город соберёт её дань с запасом. */
  private road() {
    const { s } = this.g
    this.fresh()
    this.think()
    const power = look(s, this.plan, this.th, 6).mean * core.rulesOf(s).launches
    let best = 0, top = -Infinity
    s.roads!.forEach((_, index) => {
      const next = Game.try(s, { type: 'chooseRoad', index })
      if (typeof next === 'string') return
      const gift = GIFTS[s.roads![index]!] ?? 0, spare = power / next.tribute
      const u = gift - Math.max(0, 1.7 - spare) * 0.6
      if (u > top) { top = u; best = index }
    })
    this.g.do({ type: 'chooseRoad', index: best })
  }
}

/** Сколько монет приносят амулеты после каждого раунда. */
function roundIncome(s: RunState): number {
  let n = 0
  for (const a of s.amulets) for (const e of compiled(amuletDef(a.id)).on.roundEnd ?? []) for (const x of e.actions) if (x.op === 'coins') {
    n += typeof x.amount === 'number' ? x.amount : Math.min(x.amount.max, Math.floor(Math.max(s.coins, 6) / x.amount.each) * x.amount.times)
  }
  return n
}

const uses = new Map<string, { once: boolean; mult: number; coins: number; stones: number }>()
/** Что здание даёт за проезд кроме очков кубику: доли множителя, монеты и булыжника. */
function usesOf(b: Building) {
  const key = b.def + b.level
  let u = uses.get(key)
  if (!u) {
    const pass = compiled(buildingDef(b.def), b.level).on.pass ?? [], per = (op: string) => {
      let sum = 0
      for (const e of pass) if (e.nth) for (const a of e.actions) if (a.op === op && typeof a.amount === 'number') sum += a.amount / e.nth
      return sum
    }
    uses.set(key, (u = { once: pass.length > 0 && pass.every((e) => e.once || e.perLaunch < 4), mult: per('mult'), coins: per('coins'), stones: per('stones') }))
  }
  return u
}

const GIFTS: Record<string, number> = { fair: 0.12, quarry: 0.07, carvers: 0.09, builders: 0.12, jewellers: 0.18 }
const WIDTH: Record<string, number> = { suburb: 7, river: 8, hill: 9, harbor: 9 }
const raisable = (s: RunState): Building[] => s.board.buildings.filter((b) => b.level < 3)
/** Касания улицы каждым зданием. */
function look1(s: RunState): number[] {
  const at = new Map(s.board.buildings.map((b, i) => [String(b.cell), i])), out = s.board.buildings.map(() => 0)
  for (const x of s.board.streets) for (const c of x.cells) for (const d of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    const i = at.get(`${c[0] + d[0]},${c[1] + d[1]}`)
    if (i !== undefined) out[i]!++
  }
  return out
}
/** К чему тянет амулет, которого раньше не было. */
const fresh = (s: RunState, next: RunState): Goal[] => next.amulets.filter((a) => !s.amulets.some((x) => x.id === a.id)).flatMap((a) => goalsOf(a.id, true))
function follow(s: RunState, list: readonly Command[]): RunState | null {
  for (const c of list) {
    const next = Game.try(s, c)
    if (typeof next === 'string') return null
    s = next
  }
  return s
}
