import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Game } from '../src/app/app.ts'
import type { Scene } from '../src/app/contract.ts'
import { core } from '../src/core/index.ts'
import { readFileSync } from 'node:fs'
import type { RunState } from '../src/core/types.ts'

const quiet: Scene = { show() {}, async play() {}, skip() {}, place: () => null }
const begin = (scene = quiet) => {
  const game = new Game(core, false)
  game.start(scene)
  game.startRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], tutorial: true, seed: 'приложение' })
  return game
}
/** Ошибки в этих тестах нарочные: в вывод они не нужны. */
const hush = async (work: () => unknown) => { const old = console.error; let n = 0; console.error = () => { n++ }; try { await work() } finally { console.error = old } return n }

test('сбой звука не отнимает ход: команда проходит, остальные слушатели узнают о ней', async () => {
  const game = begin(), heard: string[] = []
  game.on('city', () => { throw new Error('звук упал') })
  game.on('city', (e) => heard.push(e.e))
  const errors = await hush(() => assert.ok(game.send({ type: 'roll' })))
  assert.equal(game.run!.phase, 'tray')
  assert.ok(heard.includes('rolled') && errors > 0, 'ошибка должна дойти до консоли')
})

test('сбой картинки не отнимает запуск: город встаёт в конечный вид, забег идёт дальше', async () => {
  let shown = 0
  const game = begin({ ...quiet, show() { shown++ }, async play(_b, events) { if (events.some((e) => e.e === 'depart')) throw new Error('видеокарта пропала') } })
  game.send({ type: 'roll' })
  const before = shown
  await hush(async () => { assert.ok(game.send({ type: 'launch' })); await new Promise((ok) => setTimeout(ok, 5)) })
  assert.equal(game.run!.stats.launches, 1)
  assert.ok(!game.busy && shown > before)
})

test('вклад дома это разница с запуском без него: двойники Мастерской и сила Угольного двора видны', () => {
  const game = begin(), record = (name: string) => (JSON.parse(readFileSync(`tests/fixtures/${name}.json`, 'utf8')) as { before: RunState }).before
  const before = record('launch-rich'), id = (def: string) => before.board.buildings.find((b) => b.def === def)!.id
  for (const def of ['mirrorshop', 'coalyard', 'forge']) assert.ok(game.loss(before, { building: id(def) }) > 0, def)
  assert.ok(game.loss(before, { amulet: 'horseshoe' }) > 0)
  assert.equal(game.loss(before, { building: -1 }), 0)
})

test('сила города это прошлый бросок в нынешнем городе, до первого запуска пробный', () => {
  const game = begin(), run = game.run!, empty = game.worth()
  assert.ok(empty > 0)
  const forge = { id: 900, def: 'forge', cell: [3, 1] as const, level: 1 as const, counters: [] }
  game.run = { ...run, board: { ...run.board, buildings: [forge] } }
  assert.ok(game.worth() > empty, 'Кузница у улицы прибавляет к прошлому броску')
})
