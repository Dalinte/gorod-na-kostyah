import { slot } from '../app/save.ts'
import type { App } from '../app/contract.ts'
import type { GameEvent, RunState } from '../core/types.ts'
import { accountOf, type Account } from './account.ts'
import { aidOf } from './aid.ts'

/** Сколько ходов раунда уже сыграно. Последний ход раунда номера не меняет. */
export const playedOf = (run: RunState) => run.launch - (run.gathered >= run.tribute || !run.launchesLeft ? 0 : 1)
/** Проигранный раунд начали заново: город вернулся к его началу. */
export const replayed = (past: RunState | null, run: RunState) => !!past && past.seed === run.seed && past.round === run.round && (run.again ?? 0) > (past.again ?? 0)

/** Сыгранный ход. `spare`: сколько перебросов осталось непотраченными. */
export interface Turn extends Account { spare?: number }
interface Kept { seed: string; launches: number; round: number; list: readonly Turn[]; helped: Record<string, number>; base?: Record<string, number>; skips?: number; rolls?: readonly RunState[] }

/** Сыгранные ходы нынешнего раунда с разбором. Лежат рядом с забегом: перезагрузка их не теряет. */
export class Turns {
  list: readonly Turn[] = []
  /** Сколько очков за весь забег принёс каждый дом: сумма его долей в итогах ходов. */
  helped: Record<string, number> = {}
  /** От скольких карт игрок отказался в этом раунде. */
  skips = 0
  /** Лоток перед каждым ходом раунда: по нему видно, был ли порядок лучше. Начало раунда в снимке не нужно: оно лежит в самом забеге. */
  rolls: readonly RunState[] = []
  /** Вклад домов на начало раунда: сюда возвращает «Переиграть раунд». */
  private base: Record<string, number> = {}
  private readonly app: App
  private past: RunState | null = null
  /** Сколько отказов было к этому состоянию: отмена возвращает его же, и счёт отступает вместе с ним. */
  private readonly refused = new WeakMap<RunState, number>()
  private readonly box = slot<Kept>('kosti.ledger', 5)

  constructor(app: App) { this.app = app }

  follow(run: RunState | null, events: readonly GameEvent[]) {
    const past = this.past
    this.past = run
    if (!run) { this.list = []; this.rolls = []; this.helped = this.base = {}; this.skips = 0; return }
    this.skips = this.refused.get(run) ?? this.skips + Number(events.some((e) => e.e === 'money' && e.why === 'skip'))
    const played = past && events.some((e) => e.e === 'total') ? accountOf(past, events) : null
    if (played) {
      const aid = aidOf(this.app, past!), helped = { ...this.helped }
      for (const x of aid) if (x.by === 'building') helped[x.key] = (helped[x.key] ?? 0) + x.gain
      this.list = [...this.list, { ...played, aid: aid.slice(0, 5), spare: past!.rerollsLeft }]
      const { start: _, ...roll } = past!
      this.rolls = [...this.rolls, roll]
      this.helped = helped
      this.save(run)
    } else if (replayed(past, run)) {
      this.list = []; this.rolls = []; this.helped = this.base; this.skips = 0
      this.save(run)
    } else if (run.seed !== past?.seed || run.stats.launches < past.stats.launches) {
      // Забег открыли заново или начали новый: берём запись, если она о нём.
      const was = this.box.load(), own = was?.seed === run.seed && was.launches === run.stats.launches && run.stats.launches > 0 ? was : null, here = own?.round === run.round ? own : null
      this.list = here?.list ?? []
      this.rolls = here?.rolls ?? []
      this.helped = own?.helped ?? {}
      this.base = here ? here.base ?? {} : this.helped
      this.skips = here?.skips ?? 0
    } else if (run.round !== past.round) { this.list = []; this.rolls = []; this.base = this.helped; this.skips = 0 }
    this.refused.set(run, this.skips)
  }

  private save(run: RunState) { this.box.save({ seed: run.seed, launches: run.stats.launches, round: run.round, list: this.list, helped: this.helped, base: this.base, skips: this.skips, rolls: this.rolls }) }
}
