// Один забег глазами счетовода: передаёт команды ядру и записывает, что предлагали, что взяли и чем кончился раунд.
import { ARRIVED, LEFT } from '../../src/core/effects.ts'
import { launch, type Launched } from '../../src/core/launch.ts'
import { graphOf } from '../../src/core/board.ts'
import { core } from '../../src/core/index.ts'
import { LANDS } from '../../src/content/index.ts'
import { pavedAt } from '../../src/core/street.ts'
import type { Command, NewRun, Refusal, RunState } from '../../src/core/types.ts'

export interface RoundNote {
  round: number
  tribute: number
  /** Дань земли без прибавок дорог и ступеней: в таблице она могла измениться уже после забега. */
  base: number
  gathered: number
  launches: number
  /** Сколько очков город дал бы за все запуски раунда. Считается только в замере. */
  power: number
  /** Запас, с которым игрок уходит из лавки. */
  coins: number
  cells: number
  /** Доля свободной травы. */
  free: number
  buildings: number
  amulets: number
  dice: number
  range: number
  stalled: number
  combos: string[]
  trials: string[]
  road: string | null
  /** Чем город живёт в лучшем запуске раунда: по этому видно, какой это город. */
  life: Life
  /** Сумма очков и множитель в лучшем ходе раунда: по ним видно, чем силён город. */
  sum: number
  mult: number
  /** Ярмарка: клеток в кольце и кругов за ход. Столица: в каких ходах сработали обе казны сразу. */
  lap?: number
  laps?: number
  runs?: string[]
}
export interface Life { twins: number; painted: number; glass: number; ones: number; laps: number; left: number; graves: number }

export type Tally = Record<string, number>
const add = (t: Tally, k: string, n = 1) => { t[k] = (t[k] ?? 0) + n }

/** Доиграть раунд в стороне: сколько ещё принёс бы этот город за оставшиеся запуски. */
export function finishRound(s: RunState, launches: number, bot: (side: Game) => Bot): number {
  const side = new Game({ ...s, phase: 'build', offers: null, picksLeft: 0, rewards: [], tray: [], gathered: 0, tribute: 1e15, launch: 1, launchesLeft: launches + 1 })
  const player = bot(side)
  side.extra = null
  for (let i = 0; i < launches; i++) {
    if (!side.do({ type: 'roll' })) break
    while (side.s.phase === 'tray') player.step()
    if (side.over) break
    side.s = { ...side.s, offers: null, picksLeft: 0 }
  }
  return side.s.gathered
}

/** Чего не хватает боту, чтобы сыграть одну команду. */
export interface Bot { step(): void }

export class Game {
  /** Проверка главной механики. `road`: дорогу не тянут и зданий на неё не ставят. `hands`: не тянут только руками. Один на весь поток, его ставит `play`. */
  static ban: 'road' | 'hands' | null = null
  private static banned = (s: RunState, c: Command) => (Game.ban === 'hands' ? c.type === 'pave' : Game.ban === 'road' && bends(s, c))
  s: RunState
  readonly notes: RoundNote[] = []
  readonly seen: Tally = {}
  readonly took: Tally = {}
  /** Раунд, в котором не собралась дань. В замере забег идёт дальше. */
  failed: number | null = null
  refused: Tally = {}
  commands = 0
  readonly measure: boolean
  /** Как бот доиграл бы раунд: ещё столько запусков с этого места. */
  extra: ((s: RunState, launches: number) => number) | null = null

  constructor(start: NewRun | RunState, measure = false) {
    this.measure = measure
    this.s = 'phase' in start ? start : core.newRun(start).state
    this.look(null)
  }

  get over() { return this.s.phase === 'won' || this.s.phase === 'lost' }

  do(c: Command): boolean {
    if (c.type === 'launch') this.beforeLaunch()
    const was = this.s, r = Game.banned(was, c) ? { ok: false as const, refusal: 'roadFixed' as const } : core.apply(was, c)
    this.commands++
    if (!r.ok) {
      add(this.refused, `${c.type}:${r.refusal}`)
      return false
    }
    this.s = r.state
    this.count(was, c)
    if (c.type === 'launch') this.afterLaunch(was)
    if (c.type === 'leaveShop') Object.assign(this.notes.at(-1)!, { coins: was.coins })
    this.look(was)
    return true
  }
  /** Что вышло бы, но без хода. */
  static try(s: RunState, c: Command): RunState | Refusal {
    if (Game.banned(s, c)) return 'roadFixed'
    const r = core.apply(s, c)
    return r.ok ? r.state : r.refusal
  }

  private beforeLaunch() {
    const { s } = this
    if (!this.measure || s.phase !== 'tray' || s.launchesLeft > 1) return
    const { total } = launch(s, s.tray, { quiet: true })
    if (s.gathered + total >= s.tribute) return
    // Замер: проигранный раунд засчитан, чтобы увидеть и следующие.
    this.failed ??= s.round
    this.short = s.tribute
    this.s = { ...s, tribute: Math.max(1, s.gathered + total) }
  }
  private short: number | null = null
  private stalled = 0
  private life: Life = { twins: 0, painted: 0, glass: 0, ones: 0, laps: 0, left: 0, graves: 0 }
  private best = -1
  private parts = { sum: 0, mult: 1 }
  private combos: string[] = []
  private runs: string[] = []

  private afterLaunch(was: RunState) {
    const { s } = this, g = graphOf(s.land, s.board)
    const l = launch(was, was.tray, { quiet: true })
    this.stalled += l.stalled
    this.combos.push(l.combo)
    this.runs.push(l.small && l.combo !== 'scatter' ? 'x' : '')
    if (l.total > this.best) {
      this.best = l.total
      this.life = lifeOf(l)
      this.parts = { sum: l.sum, mult: l.mult }
    }
    const won = s.gathered >= s.tribute
    if (!won && s.phase !== 'lost') return
    if (s.phase === 'lost') this.failed = s.round
    const rules = core.rulesOf(was), left = rules.launches - was.launch
    const grass = g.land.ground.filter((x) => x === 'grass').length
    this.notes.push({
      round: was.round, tribute: this.short ?? s.tribute, base: LANDS.find((l) => l.id === was.land)!.tributes[was.round - 1]!, gathered: s.gathered, launches: was.launch,
      power: s.gathered + (this.measure && left > 0 && this.extra ? this.extra(was, left) : 0),
      coins: s.coins, cells: g.size, free: (grass - g.size - s.board.buildings.length) / grass, buildings: s.board.buildings.length,
      amulets: s.amulets.length, dice: s.dice.length, range: rules.range, stalled: this.stalled / was.launch, combos: this.combos, trials: [...was.trials], road: was.road, life: this.life, ...this.parts,
      ...(g.ring ? { lap: g.ring.lap, laps: g.ring.laps } : null), ...(g.land.small >= 0 ? { runs: this.runs } : null),
    })
    this.short = null
    this.best = -1
    this.stalled = 0
    this.combos = []
    this.runs = []
  }

  /** Записать новые карты, полки и награды. */
  private look(was: RunState | null) {
    const { s } = this
    if (s.offers && s.offers !== was?.offers) for (const o of s.offers) add(this.seen, `${o.kind[0]}:${o.def}`)
    if (s.shop && (!was?.shop || s.shop.refreshes !== was.shop.refreshes)) for (const i of s.shop.items) add(this.seen, i.kind === 'decree' ? `c:${i.combo}` : `${i.kind === 'die' ? 'd' : 'a'}:${i.def}`)
    if (s.rewards[0] && s.rewards[0] !== was?.rewards[0] && 'options' in s.rewards[0]) for (const id of s.rewards[0].options) add(this.seen, `${s.rewards[0].kind[0]}:${id}`)
    if (s.roads && s.roads !== was?.roads) for (const id of s.roads) add(this.seen, `r:${id}`)
    if (s.phase === 'shop' && was?.phase !== 'shop') for (const id of ['architect', 'engraver', 'mason', 'joiner', 'buyer']) add(this.seen, `s:${id}`)
  }
  private count(was: RunState, c: Command) {
    const { took } = this
    if (c.type === 'take') { const o = was.offers![c.offer]!; add(took, `${o.kind[0]}:${o.def}`) }
    if (c.type === 'skipOffer') add(took, 'skip')
    if (c.type === 'refreshOffers' || c.type === 'refreshShop') add(took, c.type)
    if (c.type === 'buy') { const i = was.shop!.items[c.item]!; add(took, i.kind === 'decree' ? `c:${i.combo}` : `${i.kind === 'die' ? 'd' : 'a'}:${i.def}`) }
    if (c.type === 'service') add(took, `s:${c.service}`)
    if (c.type === 'chooseRoad') add(took, `r:${was.roads![c.index]}`)
    if (c.type === 'takeReward' && c.option !== undefined) { const w = was.rewards[0]!; if ('options' in w) add(took, `${w.kind[0]}:${w.options[c.option]}`) }
  }
}

/** Команда меняет дорогу: тянет её или ставит на неё дом. */
function bends(s: RunState, c: Command): boolean {
  const at = c.type === 'take' ? c.at : c.type === 'moveBuilding' ? c.to : undefined
  return c.type === 'pave' || (!!at && pavedAt(s.board, at))
}

function lifeOf(l: Launched): Life {
  const home = l.runners.filter((r) => r.state === ARRIVED), own = home.filter((r) => r.of === null)
  const laps = own.map((r) => { const n = new Map<number, number>(); for (const c of r.trail) n.set(c, (n.get(c) ?? 0) + 1); return Math.max(1, ...n.values()) - 1 })
  return {
    twins: l.runners.filter((r) => r.of !== null).length, painted: Math.max(...[1, 2, 4].map((bit) => own.filter((r) => r.paints & bit).length)),
    glass: home.filter((r) => r.kind === 'glass').length, ones: own.length ? own.filter((r) => r.pips === 1).length / own.length : 0,
    laps: laps.length ? laps.reduce((a, b) => a + b, 0) / laps.length : 0, left: l.runners.filter((r) => r.state === LEFT).length, graves: l.graves,
  }
}

export const roundsOf = (s: RunState) => LANDS.find((l) => l.id === s.land)!.tributes.length
