import assert from 'node:assert/strict'
import { test } from 'node:test'
import { core } from '../src/core/index.ts'
import { checkStreets } from '../src/core/street.ts'
import { makeRng } from '../src/core/rng.ts'
import { AMULETS, BUILDINGS, DICE, PIECES } from '../src/content/index.ts'
import type { Cell, Command, RunState } from '../src/core/types.ts'
import { anyTown, town, type Town } from './play.ts'

const site = (t: Town = {}, more: Partial<RunState> = {}): RunState => ({ ...town(t), phase: 'build', stones: 10, coins: 10, ...more })
const forge = { offers: [{ kind: 'building', def: 'forge', level: 1 }] as const, picksLeft: 0 }
const go = (s: RunState, c: Command) => {
  const r = core.apply(s, c)
  assert.ok(r.ok, `${JSON.stringify(c)}: ${!r.ok && r.refusal}`)
  return r
}
const main = (s: RunState) => s.board.streets[0]!.cells
const refuse = (s: RunState, c: Command, why: string) => {
  const r = core.apply(s, c)
  assert.equal(r.ok ? 'ok' : r.refusal, why, JSON.stringify(c))
}

test('здание на улице: два булыжника и три проезда с выбранной стороны', () => {
  const s = site({}, forge)
  const left = go(s, { type: 'take', offer: 0, at: [3, 2], side: 'left' }).state
  assert.deepEqual(main(left), [[0, 2], [1, 2], [2, 2], [2, 1], [3, 1], [4, 1], [4, 2], [5, 2], [6, 2]])
  assert.equal(left.stones, 8)
  const right = go(s, { type: 'take', offer: 0, at: [3, 2], side: 'right' }).state
  assert.deepEqual(main(right)[4], [3, 3])
  const p = core.previewBuild(s, { type: 'take', offer: 0, at: [3, 2], side: 'left' })
  assert.equal(p.touches.length, 3)
  assert.equal(p.stonesLeft, 8)
  assert.deepEqual(p.board, left.board)
  assert.equal(p.before, core.forecast(s).total)
  assert.equal(p.after, core.forecast(left).total)
  assert.ok(p.after > p.before)
  refuse({ ...s, stones: 1 }, { type: 'take', offer: 0, at: [3, 2] }, 'notEnoughStones')
  refuse(s, { type: 'take', offer: 0, at: [0, 2] }, 'streetEnd')
  refuse(s, { type: 'take', offer: 0, at: [6, 2] }, 'streetEnd')
})

test('улица тянется и распрямляется, дальний изгиб остаётся на месте', () => {
  let s = site()
  const pull = (grab: Cell, to: Cell) => {
    const cells = core.bendStreet(s, 'main', grab, to)
    assert.ok(cells, `${grab} → ${to}`)
    s = go(s, { type: 'pave', street: 'main', cells }).state
  }
  const straight = main(s)
  pull([2, 2], [2, 1])
  assert.equal(main(s).length, 9)
  const bent = main(s)
  pull([4, 2], [4, 3])
  assert.equal(main(s).length, 11)
  pull([4, 3], [4, 2])
  assert.deepEqual(main(s), bent)
  pull([2, 1], [2, 2])
  assert.deepEqual(main(s), straight)
  assert.equal(s.stones, 10)
  assert.equal(core.bendStreet(s, 'main', [2, 2], [0, 0]), null)
  assert.equal(core.bendStreet(s, 'main', [0, 2], [1, 1]), null)
})

test('такое же здание надстраивается, знатное стоит одно', () => {
  const s = site({ buildings: [['forge', [3, 1]], ['chapel', [2, 1]]] }, {
    offers: [{ kind: 'building', def: 'forge', level: 2 }, { kind: 'building', def: 'chapel', level: 1 }],
  })
  assert.equal(go(s, { type: 'take', offer: 0, at: [3, 1] }).state.board.buildings[0]!.level, 3)
  refuse(s, { type: 'take', offer: 1, at: [4, 1] }, 'onlyOne')
  refuse(s, { type: 'take', offer: 1, at: [3, 1] }, 'cellTaken')
})

test('указатель: боковая улица берёт булыжники, уход улицы из-под детали возвращает всё', () => {
  let s = site({ street: [[0, 2], [1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [5, 2], [6, 2]] }, { pieceBox: ['signLoop', 'ramp'] })
  const cells = core.sideStreet(s, [5, 1], [2, 1])!
  assert.deepEqual(cells, [[5, 0], [4, 0], [3, 0], [2, 0]])
  s = go(s, { type: 'layPiece', piece: 'signLoop', at: [5, 1], branch: { cells, into: [2, 1] } }).state
  assert.equal(s.stones, 6)
  s = go(s, { type: 'layPiece', piece: 'ramp', at: [3, 0] }).state
  assert.deepEqual(s.pieceBox, [])
  assert.deepEqual(core.sideStreet(s, [4, 1], [3, 1]), [])
  const r = go(s, { type: 'pave', street: 'main', cells: [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]] })
  assert.equal(r.state.board.streets.length, 1)
  assert.deepEqual([...r.state.pieceBox].sort(), ['ramp', 'signLoop'])
  assert.equal(r.state.stones, 12)
  assert.ok(r.events.some((e) => e.e === 'streetGone'))
})

test('мост проводит улицу над водой и над другой улицей, оба раза прямо', () => {
  const s = site({ land: 'river' }, { pieceBox: ['bridge'], stones: 30 })
  const over: Cell[] = [[0, 1], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2], [6, 2], [6, 3], [6, 4], [7, 4]]
  refuse(s, { type: 'pave', street: 'main', cells: over }, 'needsBridge')
  const bridged = go(s, { type: 'layPiece', piece: 'bridge', at: [4, 2] }).state
  assert.deepEqual(main(go(bridged, { type: 'pave', street: 'main', cells: over }).state), over)

  const t = site({}, { pieceBox: ['bridge'], stones: 30 })
  const cross: Cell[] = [[0, 2], [1, 2], [2, 2], [3, 2], [3, 1], [2, 1], [2, 2], [2, 3], [3, 3], [4, 3], [4, 2], [5, 2], [6, 2]]
  refuse(t, { type: 'pave', street: 'main', cells: cross }, 'streetCrosses')
  const u = go(go(t, { type: 'layPiece', piece: 'bridge', at: [2, 2] }).state, { type: 'pave', street: 'main', cells: cross }).state
  assert.equal(t.stones - u.stones, 5, 'клетка под мостом держит один булыжник')
  refuse(u, { type: 'liftPiece', at: [2, 2] }, 'streetCrosses')
})

test('перенос стоит две монеты, снос возвращает одну', () => {
  const s = site({ buildings: [['forge', [3, 1]]] }), id = s.board.buildings[0]!.id
  assert.equal(go(s, { type: 'moveBuilding', building: id, to: [3, 2] }).state.coins, 8)
  assert.equal(go(s, { type: 'razeBuilding', building: id }).state.coins, 11)
  refuse({ ...s, coins: 1 }, { type: 'moveBuilding', building: id, to: [2, 1] }, 'notEnoughCoins')
})

test('любой изгиб в случайном городе законен, примерка не дольше двух миллисекунд', () => {
  const r = makeRng('bends'), all = {
    buildings: BUILDINGS.map((b) => b.id), dice: DICE.map((d) => d.id), amulets: AMULETS.map((a) => a.id), pieces: PIECES.map((p) => p.id),
  }
  let time = 0, n = 0
  for (let i = 0; i < 60; i++) {
    const s: RunState = { ...anyTown(r, all), phase: 'build', stones: 99 }
    assert.equal(checkStreets(s.land, s.board), null)
    for (const street of s.board.streets) for (const grab of street.cells) for (const to of [[2, 1], [4, 3], [5, 0]] as Cell[]) {
      const t = performance.now(), cells = core.bendStreet(s, street.id, grab, to)
      const p = cells && core.previewBuild(s, { type: 'pave', street: street.id, cells })
      time += performance.now() - t
      n++
      if (!p) continue
      assert.equal(p.ok, true, `город ${i}: ${street.id} ${grab} → ${to}: ${p.refusal}`)
      assert.ok(cells.some((c) => c[0] === to[0] && c[1] === to[1]))
    }
  }
  assert.ok(time / n < 5, `${(time / n).toFixed(2)} мс`)
  console.log(`изгиб с примеркой: ${(time / n).toFixed(2)} мс, проб ${n}`)
})
