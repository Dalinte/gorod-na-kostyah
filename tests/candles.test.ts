// Итог забега говорит, за что свечи: части складываются ровно в то, что даёт ядро.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { candlesFor, core, newProfile } from '../src/core/index.ts'
import type { Phase, RunState } from '../src/core/types.ts'
import { candleParts } from '../src/ui/candles.ts'

test('свечи по частям дают ту же сумму, что ядро', () => {
  const { state } = core.newRun({ land: 'river', step: 0, guilds: ['smith', 'mirror'], seed: 'свечи', unlocked: [] })
  let seen = 0
  for (const runs of [0, 1, 4]) for (const wins of [{}, { river: 0 }, { river: 2, suburb: 1 }]) for (const step of [0, 1, 3]) for (const phase of ['won', 'lost'] as Phase[]) for (let rounds = 0; rounds <= 9; rounds++) {
    const run: RunState = { ...state, step, phase, stats: { ...state.stats, roundsWon: rounds } }, profile = { ...newProfile(), runs, wins }
    const parts = candleParts(profile, run)
    assert.equal(parts.reduce((n, x) => n + x.add, 0), candlesFor(profile, run), JSON.stringify({ runs, wins, step, phase, rounds }))
    assert.ok(parts.every((x) => x.add > 0))
    seen += parts.length
  }
  assert.ok(seen > 200)
  assert.deepEqual(candleParts(newProfile(), { ...state, lesson: 'throw' }), [])
})
