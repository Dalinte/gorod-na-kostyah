import { slot } from '../app/save.ts'
import type { App } from '../app/contract.ts'
import type { GameEvent, RunState } from '../core/types.ts'
import { accountOf, type Account } from './account.ts'
import { aidOf } from './aid.ts'

/** Сколько ходов раунда уже сыграно. Последний ход раунда номера не меняет. */
export const playedOf = (run: RunState) => run.launch - (run.gathered >= run.tribute || !run.launchesLeft ? 0 : 1)

interface Kept { seed: string; launches: number; round: number; list: readonly Account[]; helped: Record<string, number> }

/** Сыгранные ходы нынешнего раунда с разбором. Лежат рядом с забегом: перезагрузка их не теряет. */
export class Turns {
  list: readonly Account[] = []
  /** Сколько очков за весь забег принёс каждый дом: на столько меньше вышло бы без него. */
  helped: Record<string, number> = {}
  private readonly app: App
  private past: RunState | null = null
  private readonly box = slot<Kept>('kosti.ledger', 4)

  constructor(app: App) { this.app = app }

  follow(run: RunState | null, events: readonly GameEvent[]) {
    const past = this.past
    this.past = run
    if (!run) { this.list = []; this.helped = {}; return }
    const played = past && events.some((e) => e.e === 'total') ? accountOf(past, events) : null
    if (played) {
      const aid = aidOf(this.app, past!), helped = { ...this.helped }
      for (const x of aid) if (x.by === 'building') helped[x.key] = (helped[x.key] ?? 0) + x.less
      this.list = [...this.list, { ...played, aid: aid.slice(0, 5) }]
      this.helped = helped
      this.box.save({ seed: run.seed, launches: run.stats.launches, round: run.round, list: this.list, helped })
    } else if (run.seed !== past?.seed || run.stats.launches < past.stats.launches) {
      // Забег открыли заново или начали новый: берём запись, если она о нём.
      const was = this.box.load(), own = was?.seed === run.seed && was.launches === run.stats.launches && run.stats.launches > 0 ? was : null
      this.list = own?.round === run.round ? own.list : []
      this.helped = own?.helped ?? {}
    } else if (run.round !== past.round) this.list = []
  }
}
