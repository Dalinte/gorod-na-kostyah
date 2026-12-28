import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BUILDINGS } from '../src/content/index.ts'
import { repeated, repeats } from '../src/core/index.ts'
import { launch } from '../src/core/launch.ts'
import { town, type Town } from './play.ts'
import type { Pips, RunState } from '../src/core/types.ts'

const bones = (...pips: Pips[]) => pips.map((p) => ['bone', p] as const)
const site = (t: Town, more: Partial<RunState> = {}): RunState => ({ ...town(t), phase: 'build', ...more })
const who = (buildings: NonNullable<Town['buildings']>) => {
  const s = site({ buildings, dice: bones(5, 3, 2) }), echo = s.board.buildings.find((b) => repeats(b.def))!, id = repeated(s).get(echo.id)
  return s.board.buildings.find((b) => b.id === id)?.def ?? null
}

test('повторяет только Дом эха', () => assert.deepEqual(BUILDINGS.filter((b) => repeats(b.id)).map((b) => b.id), ['echo']))

test('игра называет того, кого Дом эха повторит: последнее здание перед ним', () => {
  assert.equal(who([['forge', [1, 1]], ['garden', [3, 1]], ['echo', [5, 1], 2]]), 'garden')
  assert.equal(who([['garden', [1, 1]], ['forge', [3, 1]], ['echo', [5, 1], 2]]), 'forge')
  assert.equal(who([['echo', [1, 1], 2], ['forge', [3, 1]]]), null, 'до него зданий нет')
})

test('после броска считается этот самый бросок', () => {
  // Пекарня любит чётные: на нечётных она молчит, и повторять остаётся Кузницу.
  const town = { buildings: [['forge', [1, 1]], ['bakery', [3, 1]], ['echo', [5, 1], 2]] as const }
  for (const [dice, def] of [[bones(3, 5, 1), 'forge'], [bones(2, 4, 6), 'bakery']] as const) {
    const s = site({ ...town, dice }), echo = s.board.buildings.find((b) => b.def === 'echo')!
    assert.equal(s.board.buildings.find((b) => b.id === repeated(s, launch(s, s.tray).events).get(echo.id))?.def, def)
  }
})
