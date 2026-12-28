import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BUILDINGS } from '../src/content/index.ts'
import { byFaces, repeated, repeats, type Echoed } from '../src/core/index.ts'
import { launch } from '../src/core/launch.ts'
import { town, type Town } from './play.ts'
import type { Pips, RunState } from '../src/core/types.ts'

const bones = (...pips: Pips[]) => pips.map((p) => ['bone', p] as const)
const site = (t: Town, more: Partial<RunState> = {}): RunState => ({ ...town(t), phase: 'build', ...more })
const town1 = (buildings: NonNullable<Town['buildings']>, dice = bones(5, 3, 2)) => {
  const s = site({ buildings, dice }), echo = s.board.buildings.find((b) => repeats(b.def))!
  return { s, of: (list: readonly Echoed[]) => list.map((x) => [s.board.buildings.find((b) => b.id === x.building)!.def, x.faces.join('')]), echo: echo.id }
}
const who = (buildings: NonNullable<Town['buildings']>) => { const { s, of, echo } = town1(buildings); return of(repeated(s).get(echo)!) }

test('повторяет только Дом эха', () => assert.deepEqual(BUILDINGS.filter((b) => repeats(b.id)).map((b) => b.id), ['echo']))

test('игра называет того, кого Дом эха повторит: последнее здание перед ним', () => {
  assert.deepEqual(who([['forge', [1, 1]], ['garden', [3, 1]], ['echo', [5, 1], 2]]), [['garden', '654321']])
  assert.deepEqual(who([['garden', [1, 1]], ['forge', [3, 1]], ['echo', [5, 1], 2]]), [['forge', '654321']])
  assert.deepEqual(who([['echo', [1, 1], 2], ['forge', [3, 1]]]), [], 'до него зданий нет')
})

test('здание перед ним молчит на части граней: названы оба, каждое со своими гранями, ближнее первым', () => {
  // Так стоял город игрока: Галерея, за ней Молотобойня, за ней Дом эха.
  const list = who([['gallery', [1, 1], 3], ['hammer', [3, 1], 3], ['echo', [5, 1], 2]])
  assert.deepEqual(list, [['hammer', '654'], ['gallery', '321']])
  const { s, echo } = town1([['gallery', [1, 1], 3], ['hammer', [3, 1], 3], ['echo', [5, 1], 2]])
  assert.ok(byFaces(repeated(s).get(echo)!))
  assert.ok(!byFaces([{ building: 1, faces: [6, 5] }, { building: 2, faces: [5] }]), 'грани общие: решают не они')
})

test('после броска считается этот самый бросок', () => {
  // Пекарня любит чётные: на нечётных она молчит, и повторять остаётся Кузницу.
  for (const [dice, def] of [[bones(3, 5, 1), [['forge', '531']]], [bones(2, 4, 6), [['bakery', '642']]], [bones(2, 4, 5), [['bakery', '42'], ['forge', '5']]]] as const) {
    const { s, of, echo } = town1([['forge', [1, 1]], ['bakery', [3, 1]], ['echo', [5, 1], 2]], [...dice])
    assert.deepEqual(of(repeated(s, launch(s, s.tray).events).get(echo)!), def)
  }
})
