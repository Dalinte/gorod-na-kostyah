// Разбор числа над кубиком: ряд прибавок даёт ровно те очки, что стоят на бирке, у кубиков и у копий.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { core } from '../src/core/index.ts'
import type { LaunchForecast, RunState } from '../src/core/types.ts'
import { partsOf } from '../src/ui/parts.ts'
import { anyRun } from './play.ts'

const sum = (run: RunState, guess: LaunchForecast, runner: number) => partsOf(run, guess, [runner]).reduce((n, p) => n + p.add, 0)

test('ряд складывается в число на бирке: пять записей и случайные забеги', () => {
  let dice = 0, copies = 0
  const check = (run: RunState) => {
    const guess = core.forecast(run)
    for (const r of guess.runners) { assert.equal(sum(run, guess, r.runner), r.points, `${run.seed}, ход ${run.stats.launches}, кубик ${r.runner}`); if (r.die === null) copies++; else dice++ }
  }
  for (const name of ['simple', 'rich', 'crowd', 'rare', 'wave2']) check(JSON.parse(readFileSync(`tests/fixtures/launch-${name}.json`, 'utf8')).before)
  for (let i = 0; i < 40; i++) anyRun(`ряд-${i}`, (before: RunState, command) => { if (command.type === 'launch') check(before) }, i % 2 ? 6 : 0)
  assert.ok(dice > 500 && copies > 20, `кубиков ${dice}, копий ${copies}`)
})

test('первыми стоят точки грани, дальше дома в том порядке, в каком кубик их проезжает', () => {
  const run: RunState = JSON.parse(readFileSync('tests/fixtures/launch-simple.json', 'utf8')).before, guess = core.forecast(run), parts = partsOf(run, guess, [guess.runners[0]!.runner])
  assert.deepEqual(parts.map((p) => [p.who.by, p.who.id, p.add]), [['pips', '', 6], ['building', 'forge', 4], ['building', 'forge', 4], ['building', 'forge', 4]])
})

test('длинный ряд складывает прибавки одного дома, сумма та же', () => {
  const run: RunState = JSON.parse(readFileSync('tests/fixtures/launch-crowd.json', 'utf8')).before, guess = core.forecast(run)
  for (const r of guess.runners) { const parts = partsOf(run, guess, [r.runner]); assert.ok(parts.length <= 12, `в ряду ${parts.length}`) }
  const twins = guess.runners.filter((r) => r.die === null).slice(0, 5), all = partsOf(run, guess, twins.map((r) => r.runner))
  assert.equal(all.reduce((n, p) => n + p.add, 0), twins.reduce((n, r) => n + r.points, 0))
  assert.equal(all.filter((p) => p.who.by === 'twins').length, 1, 'с чем появились копии, сказано одним числом')
})
