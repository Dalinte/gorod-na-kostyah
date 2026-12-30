// Звёзды на поле: каждый раунд на новых клетках, платят каждому кубику, который проехал через них, и дорога до них дотянется.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LANDS, LESSONS, STARS } from '../src/content/index.ts'
import { graphOf, landOf } from '../src/core/board.ts'
import { core } from '../src/core/index.ts'
import { isStar } from '../src/core/stars.ts'
import type { Cell, Command, LandId, RunState } from '../src/core/types.ts'
import { anyRun, ALL_NODES, town } from './play.ts'

const starsOf = (s: RunState) => s.board.pieces.filter(isStar), at = (list: readonly { cell: Cell }[]) => list.map((p) => p.cell.join())
const begin = (land: LandId, seed: string, more = {}) => core.newRun({ land, guilds: ['smith', 'mirror'], seed, unlocked: ALL_NODES, ...more }).state
const go = (s: RunState, c: Command) => { const r = core.apply(s, c); assert.ok(r.ok, `${c.type}: ${!r.ok && r.refusal}`); return r.state }
/** Пройти раунд как придётся и открыть следующий. */
function next(s: RunState): RunState {
  const { round } = s
  for (let i = 0; i < 60 && (s.round === round || s.phase !== 'build'); i++) {
    if (s.rewards.length) s = go(s, { type: 'takeReward' })
    else if (s.phase === 'shop') s = go(s, { type: 'leaveShop' })
    else if (s.phase === 'roads') s = go(s, { type: 'chooseRoad', index: 0 })
    else if (s.offers) s = go(s, { type: 'skipOffer' })
    else if (s.gathered >= s.tribute) s = go(s, { type: 'openShop' })
    else s = go({ ...go(s, { type: 'roll' }), tribute: 1 }, { type: 'launch' })
  }
  return s
}

test('две звезды лежат на свободной траве в стороне от дороги, в первом городе со второго раунда', () => {
  for (const { id, stars } of LANDS) for (const seed of ['а', 'б', 'в', 'г']) {
    let s = begin(id, seed)
    for (let round = 1; round <= 3; round++) {
      const list = starsOf(s), land = landOf(id), road = s.board.streets.flatMap((x) => x.cells.map(String))
      assert.equal(list.length, round < stars ? 0 : STARS.reach.length, `${id}, раунд ${round}`)
      for (const { cell, worth, fixed } of list) {
        assert.equal(land.ground[cell[0] + cell[1] * land.w], 'grass')
        assert.ok(!road.includes(String(cell)) && !s.board.buildings.some((b) => String(b.cell) === String(cell)))
        assert.deepEqual([worth, fixed], [STARS.worth[round - 1], true])
      }
      if (round < 3) { const was = at(list); s = next(s); assert.ok(at(starsOf(s)).every((c) => !was.includes(c)), 'в новом раунде звёзды на новых местах') }
    }
  }
})

test('за каруселью и за малой казной звезды нет: домик закрыл бы её целиком', () => {
  for (const [land, hidden] of [['fair', '4,2'], ['capital', '4,2']] as const) for (let i = 0; i < 20; i++) {
    let s = begin(land, `за домиком-${i}`)
    // На Ярмарке там в начале лежит само кольцо: тянем его выше, чтобы клетка освободилась.
    if (land === 'fair') { const cells = core.bendStreet(s, 'main', [4, 2], [4, 1])!; s = { ...s, board: { ...s.board, streets: s.board.streets.map((x) => (x.id === 'main' ? { ...x, cells } : x)) } } }
    for (let round = 1; round <= 3; round++) { if (round > 1 || land === 'capital') assert.ok(!at(starsOf(s)).includes(hidden), `${land} ${i}, раунд ${round}`); s = next(s) }
  }
})

test('до каждой звезды дорога дотянется, и все кубики доедут', () => {
  for (const land of ['river', 'hill', 'harbor', 'fair', 'capital'] as const) for (let i = 0; i < 12; i++) {
    const s = begin(land, `рядом-${i}`), range = core.rulesOf(s).range
    for (const { cell } of starsOf(s)) {
      const fits = s.board.streets.some((x) => x.cells.slice(1, -1).some((grab) => {
        const cells = core.bendStreet(s, x.id, grab, cell); if (!cells) return false
        const g = graphOf(land, { ...s.board, streets: s.board.streets.map((y) => (y === x ? { ...x, cells } : y)) })
        return g.gates.every((gate) => g.dist[gate]! < range)
      }))
      assert.ok(fits, `${land} ${i}: ${cell}`)
    }
  }
})

test('звезда платит каждому кубику, который проехал через неё, а в стороне от дороги молчит', () => {
  const street: Cell[] = [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]], dice = [['bone', 6], ['bone', 3]] as const
  const points = (cell: Cell) => core.forecast(town({ street, dice, pieces: [{ def: 'star', cell, fixed: true, worth: 22 }] })).runners.map((r) => r.points)
  assert.deepEqual(points([3, 1]), [6, 3])
  assert.deepEqual(points([3, 2]), [28, 25])
})

test('здание можно поставить и на звезду: она гаснет до следующего раунда. Снять её нельзя', () => {
  const s = begin('river', 'на звезде', { unlocked: [] }), { cell } = starsOf(s)[0]!
  assert.equal(core.apply(s, { type: 'liftPiece', at: cell }).ok, false)
  const built = go(s, { type: 'take', offer: s.offers!.findIndex((o) => o.kind === 'building'), at: cell })
  assert.deepEqual(at(starsOf(built)), at(starsOf(s)).filter((c) => c !== String(cell)))
})

test('деталь ложится и на звезду, которая лежит в дороге: звезда гаснет', () => {
  const street: Cell[] = [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]]
  const s = { ...town({ street, pieces: [{ def: 'star', cell: [3, 2], fixed: true, worth: 22 }] }), phase: 'build' as const, offers: null, pieceBox: ['bump'] }
  const laid = go(s, { type: 'layPiece', piece: 'bump', at: [3, 2] })
  assert.deepEqual(laid.board.pieces.map((p) => p.def), ['bump'])
})

test('переиграл раунд: звёзды на других местах, в уроках их нет', () => {
  let moved = 0
  for (const seed of ['раз', 'два', 'три', 'четыре', 'пять']) {
    let s = next(begin('river', seed))
    const was = at(starsOf(s))
    while (s.phase !== 'lost') { while (s.offers) s = go(s, { type: 'skipOffer' }); s = go({ ...go(s, { type: 'roll' }), tribute: 1e9 }, { type: 'launch' }) }
    s = go(s, { type: 'replayRound' })
    while (s.phase !== 'build') s = go(s, s.phase === 'shop' ? { type: 'leaveShop' } : { type: 'chooseRoad', index: 0 })
    assert.equal(starsOf(s).length, STARS.reach.length)
    if (at(starsOf(s)).join() !== was.join()) moved++
  }
  // Подходящих клеток на поле десяток, поэтому изредка место совпадёт.
  assert.ok(moved >= 3, String(moved))
  for (const l of LESSONS) assert.equal(starsOf(core.newRun({ land: 'suburb', guilds: ['smith', 'mirror'], seed: '', unlocked: [], lesson: l.id }).state).length, 0)
})

test('в первом своём городе звёзды падают ходом позже Зодчего, и незнакомых карт рядом с ними нет', () => {
  const s = begin('suburb', 'впервые', { known: ['bone', 'jade', 'forge', 'hammer', 'bakery', 'mill', 'garden', 'junkshop', 'gatehouse', 'mirrorshop', 'twinhouse'], unlocked: ['lampSquare'] }), run = (q: RunState, c: Command) => { const r = core.apply(q, c); assert.ok(r.ok, `${c.type}: ${!r.ok && r.refusal}`); return r }
  let second = next(s)
  assert.deepEqual([starsOf(second), second.known!.includes('star')], [[], false])
  while (second.offers) second = run(second, { type: 'skipOffer' }).state
  const { state, events } = run({ ...run(second, { type: 'roll' }).state, tribute: 1e9 }, { type: 'launch' })
  assert.ok(starsOf(state).length > 0 && state.known!.includes('star') && events.some((e) => e.e === 'starsFell'))
  assert.ok(state.offers!.every((o) => !o.fresh), JSON.stringify(state.offers))
})

test('звёзды не ломают ни одной команды: случайные игроки ходят по полю со звёздами', () => {
  let seen = 0
  for (let i = 0; i < 12; i++) anyRun(`stars-${i}`, (_before, _command, s) => {
    const road = new Set(s.board.streets.flatMap((x) => x.cells.map(String))), houses = new Set(s.board.buildings.map((b) => String(b.cell)))
    for (const p of starsOf(s)) { seen++; assert.ok(!houses.has(String(p.cell)), 'под зданием звезды нет') }
    assert.ok(!s.pieceBox.includes('star'), 'в ящик звезда не ложится')
    assert.ok(road.size > 0)
  }, 6)
  assert.ok(seen > 120, String(seen))
})
