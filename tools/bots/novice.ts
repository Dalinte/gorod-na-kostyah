// Новичок: ставит разумное, но наугад. Не считает наперёд, порядок не трогает, только не даёт кубикам застрять.
import { LANDS } from '../../src/content/index.ts'
import { chance, int, pick, shuffle, type RngState } from '../../src/core/rng.ts'
import { outcome } from '../../src/core/tray.ts'
import { core } from '../../src/core/index.ts'
import { needOf } from './sense.ts'
import type { Command, RunState } from '../../src/core/types.ts'
import { GOALS, stay } from './dice.ts'
import { Game, type Bot } from './game.ts'
import { bends, cellValues, shorter, spots } from './street.ts'

/** Сколько мест новичок примеряет мышью для каждой карты, когда уже знает про подсказку. */
const LOOKS = 2

export class Novice implements Bot {
  private readonly g: Game
  private readonly r: RngState
  /**
   * В обучении и в Предместье новичок ставит карты наугад. Кто открыл следующую землю, тот выиграл Предместье
   * и научился смотреть на подсказку «было, станет», которую игра показывает у каждой карты.
   */
  private readonly reads: boolean
  constructor(g: Game, r: RngState) {
    this.g = g
    this.r = r
    this.reads = g.s.land !== LANDS[0]!.id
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

  /** Навёл карту на пару мест, посмотрел подсказку «было, станет» и взял ту, что прибавляет больше. Лишний кубик хорош и без подсказки. */
  private preview(s: RunState): boolean {
    const now = outcome(s)
    let best: Command | null = null, top = now.total
    s.offers!.forEach((o, i) => {
      if (o.kind === 'die' && s.dice.length < core.rulesOf(s).trayMax && now.total * 1.3 > top) { top = now.total * 1.3; best = { type: 'take', offer: i } }
      if (o.kind !== 'building') return
      const own = s.board.buildings.find((b) => b.def === o.def && b.level < 3), ones = s.board.buildings.map(() => 1)
      const places: Command[] = own ? [{ type: 'take', offer: i, at: own.cell }]
        : shuffle(this.r, spots(s, cellValues(s, ones), ones, needOf(o.def), 99).filter((x) => x.rank > 0)).slice(0, LOOKS).map((x) => ({ type: 'take', offer: i, at: x.at, side: x.side }))
      for (const c of places) {
        const next = Game.try(s, c)
        if (typeof next === 'string' || outcome(next).stalled > now.stalled) continue
        if (outcome(next).total > top) { top = outcome(next).total; best = c }
      }
    })
    return best !== null && this.g.do(best)
  }

  private offer(s: RunState) {
    if (this.reads && this.preview(s)) return
    for (const i of shuffle(this.r, s.offers!.map((_, i) => i))) {
      const o = s.offers![i]!
      if (o.kind === 'building') {
        const own = s.board.buildings.find((b) => b.def === o.def && b.level < 3)
        if (own && this.g.do({ type: 'take', offer: i, at: own.cell })) return
        const ones = s.board.buildings.map(() => 1)
        const list = spots(s, cellValues(s, ones), ones, needOf(o.def), 99).filter((x) => x.rank > 0)
        if (this.safe(s, list.map((x) => ({ type: 'take', offer: i, at: x.at, side: x.side })), 8)) return
        continue
      }
      const swap = o.kind === 'die' && s.dice.length >= core.rulesOf(s).trayMax ? this.spare(s) : undefined
      if (this.g.do({ type: 'take', offer: i, swap })) return
    }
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
    if (this.g.s.stones >= 2 && chance(this.r, 0.5)) {
      const { s } = this.g, more = bends(s, cellValues(s, s.board.buildings.map(() => 1)), 0).filter((b) => b.gain > 0)
      this.safe(s, more.map((b) => b.command), 4)
    }
  }

  private tray(s: RunState) {
    const dice = s.tray.map((q) => s.dice.find((d) => d.id === q.die)!), keep = stay(GOALS.same, dice, s.tray.map((q) => q.face))
    const again = s.tray.filter((_, i) => !keep[i]).map((q) => q.die)
    if (s.rerollsLeft > 0 && again.length && this.g.do({ type: 'reroll', dice: again })) return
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
    s.shop!.items.forEach((x, item) => {
      if (x.sold || x.price > s.coins) return
      if (x.kind === 'amulet' && s.amulets.length >= rules.hooks) return
      const buy: Command = { type: 'buy', item, swap: x.kind === 'die' && s.dice.length >= rules.trayMax ? this.spare(s) : undefined }
      // Амулеты лежат на виду и нравятся всем.
      list.push(buy, ...(x.kind === 'amulet' ? [buy, buy] : []))
    })
    const low = s.board.buildings.filter((b) => b.level < 3)
    if (low.length) list.push({ type: 'service', service: 'architect', building: pick(this.r, low).id })
    list.push({ type: 'service', service: 'mason' }, { type: 'service', service: 'wax' }, { type: 'service', service: 'joiner' })
    const can = list.filter((c) => c.type !== 'service' || (!used.includes(c.service) && core.priceOf(s, { service: c.service, building: c.building }) <= s.coins && !(c.service === 'joiner' && rules.trayMax >= 8)))
    if (!can.length || !this.g.do(pick(this.r, can))) this.g.do({ type: 'leaveShop' })
  }
}
