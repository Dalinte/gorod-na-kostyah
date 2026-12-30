// Наугад: карта, клетка, оставленные грани и покупки случайные. Подсветки клеток и прогноза не видит.
// По нему видно, можно ли победить, ничего не понимая.
import { core, hooksFull } from '../../src/core/index.ts'
import { chance, int, pick, shuffle, type RngState } from '../../src/core/rng.ts'
import type { Cell, Command, RunState } from '../../src/core/types.ts'
import { Game, type Bot } from './game.ts'

export class Random implements Bot {
  private readonly g: Game
  private readonly r: RngState
  constructor(g: Game, r: RngState) { this.g = g; this.r = r }

  step() {
    const { g, r } = this, { s } = g
    if (s.rewards.length) return this.reward(s)
    if (s.phase === 'tray') return this.tray(s)
    if (s.phase === 'shop') return this.shop(s)
    if (s.phase === 'roads') return void g.do({ type: 'chooseRoad', index: int(r, 0, s.roads!.length - 1) })
    if (s.offers) return this.offer(s)
    if (s.gathered >= s.tribute) return void g.do({ type: 'openShop' })
    for (const piece of s.pieceBox) this.lay(piece)
    g.do({ type: 'roll' })
  }

  private cells(s: RunState): Cell[] {
    const xs = s.board.streets.flatMap((x) => x.cells), w = Math.max(...xs.map((c) => c[0])) + 1, out: Cell[] = []
    // Поле чуть шире дороги: клетки за краем ядро отвергнет само.
    for (let x = 0; x < w; x++) for (let y = 0; y < 6; y++) out.push([x, y])
    return shuffle(this.r, out)
  }

  /** Случайная карта на первую случайную клетку, которую примет ядро. */
  private offer(s: RunState) {
    for (const offer of shuffle(this.r, s.offers!.map((_, i) => i))) {
      const o = s.offers![offer]!
      if (o.kind !== 'building') {
        const swap = o.kind === 'die' && s.dice.length >= core.rulesOf(s).trayMax ? pick(this.r, s.dice).id : undefined
        if (this.g.do({ type: 'take', offer, swap })) return
      } else for (const at of this.cells(s)) if (typeof Game.try(s, { type: 'take', offer, at }) !== 'string') return void this.g.do({ type: 'take', offer, at })
    }
    this.g.do({ type: 'skipOffer' })
  }

  private lay(piece: string) {
    const { s } = this.g, cells = s.board.streets.flatMap((x) => x.cells)
    for (let i = 0; i < 4; i++) {
      const at = pick(this.r, cells), into = pick(this.r, cells), path = piece.startsWith('sign') ? core.sideStreet(s, at, into) : null
      const c: Command = { type: 'layPiece', piece, at, ...(path ? { branch: { cells: path, into } } : null) }
      if (typeof Game.try(s, c) !== 'string') return void this.g.do(c)
    }
  }

  /** Каждый кубик остаётся или летит заново по монетке. */
  private tray(s: RunState) {
    const again = s.tray.filter(() => chance(this.r, 0.5)).map((q) => q.die)
    if (s.rerollsLeft > 0 && again.length && this.g.do({ type: 'reroll', dice: again })) return
    this.g.do({ type: 'launch' })
  }

  private reward(s: RunState) {
    const w = s.rewards[0]!
    if (w.kind === 'upgrade') {
      const low = s.board.buildings.filter((b) => b.level < 3)
      return void this.g.do({ type: 'takeReward', building: low.length ? pick(this.r, low).id : undefined })
    }
    if (w.kind === 'amulet' && hooksFull(s)) { if (!this.g.do({ type: 'takeReward', amulet: int(this.r, 0, s.amulets.length - 1) })) this.g.do({ type: 'takeReward' }); return }
    const swap = w.kind === 'die' && s.dice.length >= core.rulesOf(s).trayMax ? pick(this.r, s.dice).id : undefined
    if (!w.options.length || !this.g.do({ type: 'takeReward', option: int(this.r, 0, w.options.length - 1), swap })) this.g.do({ type: 'takeReward' })
  }

  private shop(s: RunState) {
    const rules = core.rulesOf(s), list: Command[] = [{ type: 'leaveShop' }]
    s.shop!.items.forEach((_, item) => list.push({ type: 'buy', item, swap: s.dice.length >= rules.trayMax ? pick(this.r, s.dice).id : undefined, amulet: hooksFull(s) ? int(this.r, 0, s.amulets.length - 1) : undefined }))
    if (s.board.buildings.length) list.push({ type: 'service', service: 'architect', building: pick(this.r, s.board.buildings).id })
    list.push({ type: 'service', service: 'mason' }, { type: 'service', service: 'joiner' })
    const can = list.filter((c) => typeof Game.try(s, c) !== 'string')
    this.g.do(pick(this.r, can))
  }
}
