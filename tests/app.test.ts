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
  // В первом уроке карт нет: сразу можно бросать.
  game.startLesson('throw')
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

test('доли домов вместе с гранями кубиков дают ровно итог хода', () => {
  const { before } = JSON.parse(readFileSync('tests/fixtures/launch-rich.json', 'utf8')) as { before: RunState }
  const game = begin(), shares = game.shares(before), alone = core.totalOf({ ...before, board: { ...before.board, buildings: [] } })
  assert.equal(shares.size, before.board.buildings.length)
  assert.ok([...shares.values()].every((x) => x >= 0 && Number.isInteger(x)))
  assert.equal([...shares.values()].reduce((a, b) => a + b, 0) + alone, core.totalOf(before))
  // Простой случай с одним домом: его доля это всё, что без него пропало бы.
  const one = { ...before, board: { ...before.board, buildings: before.board.buildings.slice(0, 1) } }, only = one.board.buildings[0]!.id
  assert.equal(game.shares(one).get(only), Math.max(0, core.totalOf(one) - alone))
})

test('карта из руки не переходит в другую игру: новый урок, новый город и выход её отпускают', () => {
  const game = begin(), held = () => game.hold({ kind: 'offer', offer: 0 })
  for (const leave of [() => game.startLesson('house'), () => game.startRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'] }), () => game.leaveRun()]) {
    held(); assert.equal(game.hand.kind, 'offer')
    leave(); assert.equal(game.hand.kind, 'empty')
  }
})

test('дом, зажжённый посреди игры, действует в ней сразу, и после «Переиграть раунд» тоже', async () => {
  const game = new Game(core, false)
  game.start(quiet)
  game.profile = { ...game.profile, candles: 9 }
  game.startRun({ land: 'river', step: 0, guilds: ['smith', 'mirror'], seed: 'обновить' })
  const first = game.run!.offers!.map((o) => o.def), renew = () => game.send({ type: 'refreshOffers' })
  assert.ok(!renew(), 'Меняльный ряд не горит')
  game.sendProfile({ type: 'lightNode', node: 'changers' })
  assert.ok(game.run!.unlocked.includes('changers') && game.run!.start!.unlocked.includes('changers'))
  assert.ok(renew() && game.run!.offers!.every((o) => !first.includes(o.def)))
  // Дом зажгли, пока ехали кубики: итог хода его не гасит.
  game.sendProfile({ type: 'seen', ids: ['ход'] }); game.profile = { ...game.profile, candles: 9 }
  while (game.run!.offers) game.send({ type: 'skipOffer' })
  game.send({ type: 'roll' }); game.send({ type: 'launch' }); assert.ok(game.busy)
  game.sendProfile({ type: 'lightNode', node: 'jeweller' })
  while (game.busy) await new Promise((ok) => setTimeout(ok, 0))
  assert.ok(game.run!.unlocked.includes('jeweller') && game.run!.stats.launches === 1)
  // Законченная игра уже не меняется, а уроков старый город не касается.
  for (const run of [{ ...game.run!, phase: 'lost' as const }, { ...game.run!, lesson: 'cards' as const }]) {
    const before = { ...run, unlocked: ['lampSquare'] }
    game.run = before
    game.sendProfile({ type: 'seen', ids: [`нечто ${run.phase}`] })
    assert.equal(game.run, before)
  }
})

test('игра, брошенная посередине, отдаёт свечи за пройденные раунды, как и сданная', () => {
  const game = new Game(core, false), setup = { land: 'river', step: 0, guilds: ['smith', 'mirror'] } as const
  game.start(quiet)
  game.profile = { ...game.profile, runs: 4 }
  game.startRun({ ...setup, seed: 'свечи' })
  assert.equal(game.candles(), 0, 'пока не за что')
  game.run = { ...game.run!, round: 5, stats: { ...game.run!.stats, roundsWon: 4 } }
  const now = game.candles(), gave = { ...game.run, phase: 'lost' as const }
  assert.ok(now > 0)
  assert.equal(core.applyProfile(game.profile, { type: 'finishRun', run: gave }).candles, now)
  // С первого раунда: та же земля и те же гильдии, свечи уже получены, кубики и карты другие.
  const { land, step, guilds, seed } = game.run
  game.leaveRun(); game.startRun({ land, step, guilds })
  assert.deepEqual([game.profile.candles, game.profile.runs, game.run!.round, game.run!.land, game.run!.guilds], [now, 5, 1, 'river', ['smith', 'mirror']])
  assert.notEqual(game.run!.seed, seed)
  // Урок свечей не приносит, а брошенный не считается пройденным.
  game.startLesson('house'); assert.equal(game.candles(), 0); game.leaveRun()
  assert.equal(game.nextLesson(), 'throw')
})
