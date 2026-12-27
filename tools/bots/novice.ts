// Ученик: делает ровно то, чему научили уроки, и не больше. Перебрасывает до одинаковых, ставит дома на светлые клетки у дороги,
// гнёт её вокруг домов, выбирает карту под город, сводит одинаковые грани рядом, покупает амулеты. Наперёд не считает.
import { LESSONS } from '../../src/content/index.ts'
import { combosOf } from '../../src/core/combos.ts'
import { chance, int, pick, shuffle, type RngState } from '../../src/core/rng.ts'
import { graphOf } from '../../src/core/board.ts'
import { buildingDef, compiled, openOf } from '../../src/core/defs.ts'
import { pavedAt } from '../../src/core/street.ts'
import { outcome } from '../../src/core/tray.ts'
import { core } from '../../src/core/index.ts'
import { needOf } from './sense.ts'
import type { Command, LessonId, RunState } from '../../src/core/types.ts'
import { GOALS, line, stay } from './dice.ts'
import { finishRound, Game, type Bot } from './game.ts'
import { bends, cellValues, shorter, spots } from './street.ts'

/** Клетки светятся тем ярче, чем больше прибавит карта. Ученик ставит здание на одну из стольких самых ярких. */
const BRIGHT = 3
/** Как часто ученик сравнивает карты, гнёт дорогу без подсказки и сводит одинаковые грани. */
const WISE = 0.7, PULLS = 0.7, SORTS = 0.8
const COPIES = (id: string) => (compiled(buildingDef(id), 1).on.pass ?? []).some((e) => e.actions.some((a) => a.op === 'twin'))

/** Прибавки уже примеренных команд. Уроки проходят десятки раз подряд, и города в них повторяются. */
const memo = new Map<string, Map<string, number | null>>()
function memoOf(s: RunState): Map<string, number | null> {
  if (!s.lesson) return new Map()
  const key = JSON.stringify([s.lesson, s.seed, Game.still, s.offers, s.board, s.sample, s.amulets, s.launchesLeft, s.usedCombos.length])
  let m = memo.get(key)
  if (!m) memo.set(key, (m = new Map()))
  return m
}

export class Novice implements Bot {
  private readonly g: Game
  private readonly r: RngState
  /** Чего он ещё не умеет: в уроке это всё, что будет в следующих. `without` отнимает одно умение для проверки урока. */
  private readonly can: (skill: LessonId) => boolean
  constructor(g: Game, r: RngState, without?: LessonId) {
    this.g = g
    this.r = r
    const now = g.s.lesson ? LESSONS.findIndex((l) => l.id === g.s.lesson) : LESSONS.length
    this.can = (skill) => skill !== without && LESSONS.findIndex((l) => l.id === skill) <= now
    g.extra = (s, launches) => finishRound(s, launches, (side) => new Novice(side, this.r))
  }

  step() {
    const { s } = this.g
    if (s.rewards.length) return this.reward(s)
    if (s.phase === 'tray') return this.tray(s)
    if (s.phase === 'shop') return this.shop(s)
    // Дорогу с большей данью берёт, только если прошлый раунд дался без последнего запуска.
    if (s.phase === 'roads') return void this.g.do({ type: 'chooseRoad', index: s.launchesLeft > 0 ? int(this.r, 0, s.roads!.length - 1) : 0 })
    if (s.offers) return this.offer(s)
    if (s.gathered >= s.tribute) return void this.g.do({ type: 'openShop' })
    this.build()
    this.g.do({ type: 'roll' })
  }

  /** Первая из случайных команд, после которой никто не застрянет. */
  private safe(s: RunState, list: readonly Command[], tries: number): boolean {
    const now = outcome(s).stalled
    for (const c of shuffle(this.r, list).slice(0, tries)) {
      const next = Game.try(s, c)
      if (typeof next !== 'string' && outcome(next).stalled <= now) return this.g.do(c)
    }
    return false
  }

  /** Клетки, у которых нет дороги: туда ставит дома тот, кто урок о доме пропустил. */
  private away(s: RunState, offer: number): Command[] {
    const g = graphOf(s.land, s.board)
    return g.land.cells.filter((_, i) => g.land.ground[i] === 'grass' && !g.paved[i] && g.buildingAt[i]! < 0 && g.land.near[i]!.every((n) => n < 0 || !g.paved[n])).map((at) => ({ type: 'take', offer, at }))
  }
  /** Клетка у самой казны: копия сделана, а домов впереди уже нет. */
  private late(s: RunState, offer: number): Command[] {
    const g = graphOf(s.land, s.board), after = Math.max(...g.cell.map((c, i) => (g.land.near[c]!.some((n) => n >= 0 && g.buildingAt[n]! >= 0) ? i : 0)))
    return g.land.cells.filter((_, i) => g.land.ground[i] === 'grass' && !g.paved[i] && g.buildingAt[i]! < 0
      && g.land.near[i]!.some((n) => n >= 0 && g.paved[n]) && g.land.near[i]!.every((n) => n < 0 || !g.paved[n] || g.cell.indexOf(n) >= after)).map((at) => ({ type: 'take', offer, at }))
  }

  /** Подсветка клеток: города, которые выйдут, если поставить карту, от самой большой прибавки. Где кто-то застрянет, не светится. */
  private bright(s: RunState, list: readonly Command[]) {
    const town = memoOf(s), out: { c: Command; gain: number }[] = []
    for (const c of shuffle(this.r, list)) {
      const key = JSON.stringify(c)
      let gain = town.get(key)
      if (gain === undefined) {
        const next = Game.try(s, c), now = outcome(s)
        town.set(key, (gain = typeof next !== 'string' && outcome(next).stalled <= now.stalled ? outcome(next).total - now.total : null))
      }
      if (gain !== null) out.push({ c, gain })
    }
    return out.sort((a, b) => b.gain - a.gain).slice(0, BRIGHT)
  }

  /** Куда новичок поставит карту и насколько ярко светится её лучшая клетка. */
  private card(s: RunState, offer: number): { c: Command; gain: number } | null {
    const o = s.offers![offer]!, now = outcome(s).total
    if (o.kind === 'die') {
      const full = s.dice.length >= core.rulesOf(s).trayMax
      // Прибавку от кубика подсветка не покажет, но лишний кубик хорош и так.
      return { c: { type: 'take', offer, swap: full ? this.spare(s) : undefined }, gain: full ? 0 : now * 0.3 }
    }
    if (o.kind !== 'building') return { c: { type: 'take', offer }, gain: 0 }
    const own = s.board.buildings.find((b) => b.def === o.def && b.level < 3), ones = s.board.buildings.map(() => 1)
    const list: Command[] = own ? [{ type: 'take', offer, at: own.cell }]
      : spots(s, cellValues(s, ones), ones, needOf(o.def), 99).filter((x) => x.rank > 0).map((x) => ({ type: 'take', offer, at: x.at, side: x.side }))
    if (!this.can('house')) return { c: pick(this.r, this.away(s, offer)), gain: 0 }
    if (!this.can('bend')) list.splice(0, list.length, ...list.filter((c) => c.type === 'take' && c.at && !pavedAt(s.board, c.at)))
    const late = !own && !this.can('copy') && COPIES(o.def) ? this.late(s, offer) : []
    const best = this.bright(s, late.length ? late : list)
    return best.length ? { c: pick(this.r, best).c, gain: best[0]!.gain } : null
  }

  private offer(s: RunState) {
    const cards = shuffle(this.r, s.offers!.map((_, i) => i)).flatMap((i) => this.card(s, i) ?? [])
    // Не всегда берёт что приглянулось, но чаще сравнивает карты по яркости.
    if (this.can('cards') && chance(this.r, WISE)) cards.sort((a, b) => b.gain - a.gain)
    for (const { c } of cards) if (this.g.do(c)) return
    this.g.do({ type: 'skipOffer' })
  }
  private spare(s: RunState) {
    return pick(this.r, s.dice.some((d) => d.kind === 'bone') ? s.dice.filter((d) => d.kind === 'bone') : s.dice).id
  }

  private build() {
    for (const piece of new Set(this.g.s.pieceBox)) {
      const s = this.g.s, cells = s.board.streets.flatMap((x) => x.cells), list: Command[] = []
      for (let i = 0; i < 6; i++) {
        const at = pick(this.r, cells), into = pick(this.r, cells), path = piece.startsWith('sign') ? core.sideStreet(s, at, into) : null
        if (!piece.startsWith('sign')) list.push({ type: 'layPiece', piece, at })
        else if (path) list.push({ type: 'layPiece', piece, at, branch: { cells: path, into } })
      }
      this.safe(s, list, 6)
    }
    // Застрявших видно до броска: новичок укорачивает улицу, пока все не доедут.
    for (let i = 0; i < 8 && outcome(this.g.s).stalled > 0; i++) {
      const { s } = this.g, cuts = bends(s, cellValues(s, s.board.buildings.map(() => 1)), 0).filter((b) => b.more < 0)
      const c = cuts.length ? pick(this.r, cuts).command : shorter(s, this.r, 40)[0]
      if (!c || !this.g.do(c)) break
    }
    // Тянет дорогу туда, где прогноз растёт: сцена сама светит такие места.
    for (let i = 0; i < 2 && this.can('bend') && (chance(this.r, PULLS) || this.g.s.lesson === 'bend'); i++) {
      const { s } = this.g, now = outcome(s), better: { c: Command; gain: number }[] = []
      for (const { command: c } of bends(s, cellValues(s, s.board.buildings.map(() => 1)), 0).filter((b) => b.gain > 0).slice(0, 8)) {
        const next = Game.try(s, c)
        if (typeof next !== 'string' && outcome(next).stalled <= now.stalled && outcome(next).total > now.total) better.push({ c, gain: outcome(next).total })
      }
      if (!better.length || !this.g.do(pick(this.r, better.sort((a, b) => b.gain - a.gain).slice(0, 2)).c)) break
    }
  }

  private tray(s: RunState) {
    const dice = s.tray.map((q) => s.dice.find((d) => d.id === q.die)!), pips = dice.map((d, i) => d.faces[s.tray[i]!.face]!.pips)
    let keep = stay(GOALS.same, dice, s.tray.map((q) => q.face))
    // Когда одинаковых поровну, выбирает на вкус, а не только старшие.
    const most = Math.max(...pips.map((p) => pips.filter((x) => x === p).length)), even = [...new Set(pips.filter((p) => pips.filter((x) => x === p).length === most))]
    if (even.length > 1 && chance(this.r, 0.4)) { const face = pick(this.r, even); keep = pips.map((p) => p === face) }
    const again = s.tray.filter((_, i) => !keep[i]).map((q) => q.die)
    // Готовые стрит и фулл-хаус не ломает: имя комбинации и множитель стоят перед глазами.
    const ready = combosOf(s.tray.map((q, i) => ({ id: q.die, pips: dice[i]!.faces[q.face]!.pips, kind: dice[i]!.kind, wild: false, weight: 1 })), openOf(s.unlocked).combos, false)
    // Собранным Сетом иногда доволен и не рискует.
    const holds = ready.some((m) => 'run' in m.def.shape || 'house' in m.def.shape) ? chance(this.r, 0.8) : most > 2 && chance(this.r, 0.2)
    if (this.can('throw') && !holds && s.rerollsLeft > 0 && again.length && this.g.do({ type: 'reroll', dice: again })) return
    if (this.can('order') && (s.lesson === 'order' || chance(this.r, SORTS))) this.g.do({ type: 'order', dice: line(dice, s.tray.map((q) => q.face), 'group').map((q) => q.die) })
    this.g.do({ type: 'launch' })
  }

  private reward(s: RunState) {
    const reward = s.rewards[0]!, rules = core.rulesOf(s)
    if (reward.kind === 'upgrade') {
      const low = s.board.buildings.filter((b) => b.level < 3)
      return void this.g.do({ type: 'takeReward', building: low.length ? pick(this.r, low).id : undefined })
    }
    if (!reward.options.length || (reward.kind === 'amulet' && s.amulets.length >= rules.hooks)) return void this.g.do({ type: 'takeReward' })
    const swap = reward.kind === 'die' && s.dice.length >= rules.trayMax ? this.spare(s) : undefined
    this.g.do({ type: 'takeReward', option: int(this.r, 0, reward.options.length - 1), swap })
  }

  private shop(s: RunState) {
    const rules = core.rulesOf(s), used = s.shop!.servicesUsed, list: Command[] = []
    if (!this.can('shop')) return void this.g.do({ type: 'leaveShop' })
    s.shop!.items.forEach((x, item) => {
      if (x.sold || x.price > s.coins) return
      if (x.kind === 'amulet' && s.amulets.length >= rules.hooks) return
      const buy: Command = { type: 'buy', item, swap: x.kind === 'die' && s.dice.length >= rules.trayMax ? this.spare(s) : undefined }
      // Амулеты лежат на виду и нравятся всем.
      list.push(buy, ...(x.kind === 'amulet' ? [buy, buy] : []))
    })
    const low = s.board.buildings.filter((b) => b.level < 3)
    if (!s.lesson && low.length) list.push({ type: 'service', service: 'architect', building: pick(this.r, low).id })
    if (!s.lesson) list.push({ type: 'service', service: 'mason' }, { type: 'service', service: 'joiner' })
    const can = list.filter((c) => c.type !== 'service' || ((s.shop!.services ?? [c.service]).includes(c.service) && !used.includes(c.service) && core.priceOf(s, { service: c.service, building: c.building }) <= s.coins && !(c.service === 'joiner' && rules.trayMax >= 8)))
    if (!can.length || !this.g.do(pick(this.r, can))) this.g.do({ type: 'leaveShop' })
  }
}
