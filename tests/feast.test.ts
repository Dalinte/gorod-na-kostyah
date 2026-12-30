// Праздник редкой комбинации: кого и чем он празднует и сколько длится.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { core } from '../src/core/index.ts'
import type { GameEvent, RunState } from '../src/core/types.ts'
import { feastPlan, pompOf } from '../src/scene/feastplan.ts'

const city: RunState = JSON.parse(readFileSync('tests/fixtures/launch-simple.json', 'utf8')).before
const KINDS = ['jade', 'wood', 'bone', 'bone', 'iron', 'lead', 'bone', 'jade']
/** Восемь кубиков, из них `same` лежат шестёркой, остальные тройкой. */
const eight = (same: number, more: Partial<RunState> = {}): RunState => ({
  ...city, tribute: 9e8, coins: 14, amulets: [], extraRules: { trayMax: 2 }, board: { ...city.board, buildings: [] }, dice: KINDS.map((kind, i) => ({ id: 500 + i, kind, kept: 0, faces: ([1, 2, 3, 4, 5, 6] as const).map((pips) => ({ pips, engraved: 0 })) })),
  tray: KINDS.map((_, i) => ({ die: 500 + i, face: i < same ? 5 : 2, freeRerollsLeft: 0 })), ...more,
})
const ride = (run: RunState): readonly GameEvent[] => { const done = core.apply(run, { type: 'launch' }); assert.ok(done.ok); return done.events }

test('Джекпот называет приз и показывает те самые кубики', () => {
  const pomp = pompOf(ride(eight(8)))
  assert.ok(pomp)
  assert.equal(pomp.name, 'Джекпот')
  assert.deepEqual([pomp.big, pomp.pips, pomp.coins, pomp.amulets.length], [true, 6, 8, 3])
  assert.deepEqual(pomp.dice.map((d) => d.kind), KINDS)
  assert.ok(pomp.dice.every((d) => !d.twin))
})

test('Королевский покер скромнее, а ради Большого покера экран не занимаем', () => {
  const seven = pompOf(ride(eight(7)))
  assert.deepEqual([seven?.name, seven?.big, seven?.coins, seven?.amulets.length, seven?.dice.length], ['Королевский покер', false, 3, 0, 7])
  assert.equal(pompOf(ride(eight(6))), null)
  assert.equal(pompOf(ride(city)), null)
})

test('последняя победа праздника не отменяет, проигранная игра отменяет', () => {
  const last = city.land === 'suburb' ? 3 : 6, won = pompOf(ride(eight(8, { round: last, tribute: 100 })))
  assert.deepEqual([won?.name, won?.coins, won?.amulets.length], ['Джекпот', 0, 0])
  assert.equal(pompOf(ride(eight(8, { launch: 3, launchesLeft: 1 }))), null)
})

test('копии в комбинации стоят на празднике после кубиков, а сросшийся кубик один за двоих', () => {
  const pomp = pompOf(ride(JSON.parse(readFileSync('tests/fixtures/launch-crowd.json', 'utf8')).before))
  assert.equal(pomp?.name, 'Джекпот')
  assert.deepEqual(pomp?.dice.map((d) => (d.twin ? 'копия' : d.kind)), ['bone', 'bone', 'double', 'loaded', 'bone', 'копия', 'копия'])
})

test('в первый раз праздник длится две-три секунды, потом не дольше секунды', () => {
  const of = (dice: number, coins: number, again: boolean) => feastPlan({ dice: Array(dice).fill(0), big: dice === 8, coins }, again)
  const first = of(8, 8, false), next = of(8, 8, true), seven = of(7, 3, false)
  assert.ok(first.end >= 2 && first.end <= 3, `первый ${first.end}`)
  assert.ok(next.end <= 1, `второй ${next.end}`)
  assert.ok(seven.end < first.end && of(7, 3, true).end <= next.end)
  for (const plan of [first, next, seven, of(7, 3, true), of(8, 0, false), of(8, 0, true)]) {
    assert.ok(plan.slam >= Math.max(...plan.lands) - 0.001, 'слово бьёт, когда все кубики легли')
    assert.ok(plan.prize >= plan.slam)
    for (const t of plan.coins) assert.ok(t > plan.prize && t + plan.fly < plan.end, 'монета долетает до конца праздника')
  }
})
