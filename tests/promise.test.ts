// Обещания игроку: число на экране обязано совпасть с тем, что потом сделает ядро.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { core } from '../src/core/index.ts'
import type { LaunchEvent, RunState } from '../src/core/types.ts'
import { anyRun } from './play.ts'

test('вывеска дороги называет ту самую дань, которую поставит следующий раунд', () => {
  let roads = 0
  for (let i = 0; i < 60; i++) anyRun(`road-${i}`, (before, command, after) => {
    if (command.type !== 'chooseRoad') return
    roads++
    assert.equal(core.tributeOf(before, before.round + 1, before.roads![command.index]!), after.tribute, `зерно ${i}, раунд ${before.round}`)
  }, 6)
  assert.ok(roads > 40, `развилок ${roads}`)
})

test('казна зачитывает ровно столько, сколько обещано на бирках кубиков', () => {
  let launches = 0, worthless = 0
  const check = (s: RunState) => {
    const f = core.forecast(s), home = f.runners.filter((r) => r.fate === 'arrived'), paid = home.reduce((n, r) => n + r.pays, 0)
    const combo = f.events.find((e): e is Extract<LaunchEvent, { e: 'combo' }> => e.e === 'combo')!
    // Остальное в сумме положили здания и амулеты по дороге: оно пришло событиями казны до комбинации.
    const way = f.events.slice(0, f.events.indexOf(combo)).filter((e) => e.e === 'treasury').at(-1) as { sum: number } | undefined
    assert.equal(combo.sum, paid + (way?.sum ?? 0))
    assert.equal(core.totalOf(s), f.total)
    launches++
    worthless += home.filter((r) => r.points > 0 && r.pays === 0).length
    // Здания могут доплатить кубику уже в казне, поэтому сверяем не число, а сам приговор: зачтут или нет.
    for (const e of f.events) if (e.e === 'arrive' && e.points > 0) assert.equal(e.pays > 0, f.runners.find((r) => r.runner === e.runner)!.pays > 0)
  }
  for (let i = 0; i < 60; i++) anyRun(`pay-${i}`, (before, command) => { if (command.type === 'launch') check(before) }, i % 2 ? 6 : 0)
  assert.ok(launches > 200, `запусков ${launches}`)
  assert.ok(worthless > 0, 'Сборщик или бледные двойники ни разу не встретились')
})
