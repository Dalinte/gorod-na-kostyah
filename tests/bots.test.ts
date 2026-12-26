import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BUILDINGS, LANDS } from '../src/content/index.ts'
import { patch } from '../tools/bots/patch.ts'
import { play, type Order } from '../tools/bots/play.ts'
import { replay, round } from '../tools/bots/fit.ts'

const order = (o: Partial<Order>): Order => ({ bot: 'novice', land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: 'bots', open: 'start', ...o })

test('новичок и толковый доигрывают забег, ядро не отвергает их ходы', () => {
  for (const bot of ['novice', 'clever'] as const) for (const guilds of [['smith', 'mirror'], ['grave', 'glass']] as const) {
    const x = play(order({ bot, guilds }))
    assert.equal(x.win, x.failed === null)
    assert.ok(x.notes.length >= 1 && x.buildings.length >= 1)
    if (bot === 'clever') assert.deepEqual(x.refused, {})
  }
})

test('один и тот же заказ даёт один и тот же забег', () => {
  const strip = (x: ReturnType<typeof play>) => ({ ...x, ms: 0 })
  assert.deepEqual(strip(play(order({ bot: 'clever' }))), strip(play(order({ bot: 'clever' }))))
})

test('в замере проигранный раунд не кончает забег: сила видна во всех раундах', () => {
  const x = play(order({ step: 10, measure: true, seed: 'hard' }))
  assert.equal(x.notes.length, 3)
  assert.ok(x.notes.every((n) => n.power > 0))
})

test('дань подбирается круглой, а пересчёт побед понимает новую дань', () => {
  assert.deepEqual([437, 1234, 5678, 23456, 187654].map(round), [450, 1200, 5700, 23000, 190000])
  const all = Array.from({ length: 6 }, (_, i) => play(order({ measure: true, seed: `fit-${i}` })))
  assert.equal(replay(all, [1, 1, 1]).won, 1)
  assert.equal(replay(all, [1, 1e9, 1e9]).lost[1], 1)
})

test('примерка чисел меняет таблицу только в этом процессе', () => {
  patch('{"forge":{"a":[5,6,7]},"suburb":{"tributes":[1,2,3]}}')
  assert.deepEqual(BUILDINGS.find((b) => b.id === 'forge')!.num.a, [5, 6, 7])
  assert.deepEqual(LANDS[0]!.tributes, [1, 2, 3])
  assert.throws(() => patch('{"nothing":{"a":1}}'))
})
