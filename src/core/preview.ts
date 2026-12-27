// Примерка: что изменит команда. Обычный бросок проигрывается в старом и в новом городе.
import { graphOf, same } from './board.ts'
import { apply } from './run.ts'
import { outcome } from './tray.ts'
import { usual } from './usual.ts'
import type { Board, BuildPreview, Cell, Command, RunState } from './types.ts'

/** Клетки улиц рядом со зданиями: по одной записи на каждый проезд. */
function touches(state: RunState, board: Board, only: (building: number, cell: Cell, street: string) => boolean) {
  const g = graphOf(state.land, board), out: { cell: Cell; building: number }[] = [], seen = new Set<string>()
  g.cell.forEach((at, node) => {
    for (const c of g.land.near[at]!) {
      const b = c >= 0 ? board.buildings[g.buildingAt[c]!] : undefined
      const key = `${at}:${b?.id}`
      if (!b || seen.has(key) || !only(b.id, g.land.cells[at]!, board.streets[g.street[node]!]!.id)) continue
      seen.add(key)
      out.push({ cell: g.land.cells[at]!, building: b.id })
    }
  })
  return out
}

/** Монеты и очки навсегда, которых у хода станет больше. Монеты, заплаченные за саму стройку, сюда не входят. */
function more(state: RunState, next: RunState): { coins?: number; forever?: number } {
  const was = usual(state), now = usual(next), coins = Math.round((now.coins - was.coins) * 10) / 10, forever = Math.round(now.forever - was.forever)
  return { ...(coins ? { coins } : null), ...(forever ? { forever } : null) }
}

export function previewBuild(state: RunState, command: Command): BuildPreview {
  const now = outcome(state), result = apply(state, command)
  if (!result.ok) {
    return {
      ok: false, refusal: result.refusal, touches: [], streetCells: graphOf(state.land, state.board).size,
      stalled: now.stalled, before: now.total, after: now.total,
    }
  }
  const next = result.state, board = next.board, after = outcome(next)
  let list: ReturnType<typeof touches> = []
  if (command.type === 'pave' || command.type === 'layPiece') {
    const id = command.type === 'pave' ? command.street : board.pieces.find((p) => same(p.cell, command.at))?.street
    list = id ? touches(next, board, (_b, _c, street) => street === id) : command.type === 'layPiece' ? touches(next, board, (_b, cell) => same(cell, command.at)) : []
  } else {
    const at = command.type === 'take' ? command.at : command.type === 'moveBuilding' ? command.to : undefined
    const building = at && board.buildings.find((b) => same(b.cell, at))
    if (building) list = touches(next, board, (b) => b === building.id)
  }
  return {
    ok: true, touches: list, streetCells: graphOf(state.land, board).size, stalled: after.stalled,
    before: now.total, after: after.total, ...(next.phase === 'tray' || state.phase === 'tray' ? null : more(state, next)), board,
  }
}
