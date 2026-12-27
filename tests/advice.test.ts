// Совет после поражения называет самое слабое место города, а не говорит всем одно и то же.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { core } from '../src/core/index.ts'
import type { AmuletId, BuildingId, Cell, RunState } from '../src/core/types.ts'
import { adviceOf, touchesPerHouse } from '../src/ui/advice.ts'

const { state } = core.newRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: 'совет', unlocked: [] })
const AROUND: Cell[] = [[0, 2], [1, 2], [1, 1], [2, 1], [2, 2], [3, 2], [4, 2], [4, 1], [5, 1], [5, 2], [6, 2]]
const city = (cells: Cell[], o: { street?: Cell[]; amulets?: number; dice?: number; round?: number } = {}): RunState => ({
  ...state, round: o.round ?? 3, phase: 'lost', dice: Array.from({ length: o.dice ?? 6 }, (_, i) => ({ ...state.dice[0]!, id: 100 + i })),
  amulets: Array.from({ length: o.amulets ?? 2 }, () => ({ id: 'horseshoe' as AmuletId, paid: 4, charge: 0 })) as RunState['amulets'],
  board: { ...state.board, streets: [{ id: 'main', cells: o.street ?? state.board.streets[0]!.cells }], buildings: cells.map((cell, i) => ({ id: i + 1, def: 'forge' as BuildingId, cell, level: 1 as const })) as unknown as RunState['board']['buildings'] },
})

test('совет после поражения находит слабое место', () => {
  const many: Cell[] = [[1, 1], [2, 1], [3, 1], [4, 1], [1, 3], [2, 3]]
  assert.equal(touchesPerHouse(city(many)), 1)
  assert.equal(adviceOf(city(many)).sign, 'road', 'домов много, дорога прямая')
  assert.equal(adviceOf(city([[3, 1]], { street: AROUND })).sign, 'house', 'один дом к третьему раунду')
  const round: Cell[] = [[3, 1], [3, 3], [2, 0], [0, 1], [5, 3], [4, 3]]
  assert.equal(adviceOf(city([[3, 1], [3, 1], [3, 1], [3, 1], [3, 1], [3, 1]], { street: AROUND, amulets: 0 })).sign, 'amulet')
  assert.ok(touchesPerHouse(city(round, { street: AROUND })) > 0)
  assert.equal(adviceOf(city([[3, 1], [3, 1], [3, 1], [3, 1], [3, 1], [3, 1]], { street: AROUND })).sign, 'mult', 'всё на месте: не хватило множителя')
})
