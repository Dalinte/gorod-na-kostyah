// Темп хода: дома отвечают по одному, ничего не теряется и не путается, большой город не тянется вечно.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { core } from '../src/core/index.ts'
import { makeRng } from '../src/core/rng.ts'
import { AMULETS, BUILDINGS, DICE, PIECES } from '../src/content/index.ts'
import type { LaunchEvent, RunState } from '../src/core/types.ts'
import { LIMIT, score, type Cue } from '../src/scene/score.ts'
import { anyTown, town } from './play.ts'

const play = (s: RunState) => score(core.forecast(s).events)
const fixture = (name: string) => (JSON.parse(readFileSync(`tests/fixtures/${name}.json`, 'utf8')) as { before: RunState }).before
const acts = (cues: readonly Cue[]) => cues.filter((c): c is Cue & { event: Extract<LaunchEvent, { e: 'act' }> } => c.event.e === 'act')
const two = town({ buildings: [['forge', [2, 1]], ['bakery', [4, 3]]] }), four = town({ buildings: [['forge', [2, 1]], ['bakery', [4, 3]], ['mirrorshop', [1, 3]], ['mill', [4, 1]]] })

test('в начале игры ход идёт семь–двенадцать секунд, и у каждого нового дома есть треть секунды', () => {
  for (const [name, s, most] of [['два дома', two, 9.5], ['четыре дома', four, 12]] as const) {
    const p = play(s), list = acts(p.cues), met = new Set<number>()
    assert.ok(p.end > 7 && p.end < most, `${name}: ${p.end.toFixed(1)} с`)
    list.forEach((c, i) => {
      if (met.has(c.event.building)) return
      met.add(c.event.building)
      const next = list.slice(i + 1).find((x) => x.event.building !== c.event.building)
      assert.ok(!next || next.time - c.time >= 0.29, `${name}: после первого ответа дома ${c.event.building} прошло ${next && (next.time - c.time).toFixed(2)} с`)
      assert.ok(c.land! - c.time >= 0.25, `${name}: подарок летит ${(c.land! - c.time).toFixed(2)} с`)
    })
  }
})

test('итог виден по шагам: комбинация, амулеты и сам итог стоят порознь', () => {
  const p = play(four), at = (e: string) => p.cues.find((c) => c.event.e === e)!.time
  assert.ok(at('combo') - p.starts.at(-1)! >= 0.4 && at('total') - at('combo') >= 1 && p.end - at('total') >= 1.2)
})

test('звезда отвечает каждому кубику отдельно, и число успевает долететь', () => {
  const lit = town({ buildings: [['forge', [2, 1]]], pieces: [{ def: 'star', cell: [3, 2], fixed: true, worth: 8 }] }), { events } = core.forecast(lit), p = score(events, [[3, 2]])
  const paid = p.cues.filter((c) => c.event.e === 'points' && c.event.source.by === 'piece')
  assert.equal(p.cues.length, events.length)
  assert.ok(paid.length >= 5 && paid.every((c) => c.gives?.[0] === c.event && c.land! - c.time >= 0.18), JSON.stringify(paid.map((c) => c.land! - c.time)))
  assert.ok(p.end < 10.5, `${p.end.toFixed(1)} с`)
})

test('большой город не дольше четырнадцати секунд, дорога в нём сжимается меньше, чем ответы домов', () => {
  for (const name of ['launch-rich', 'launch-wave2', 'launch-crowd', 'launch-rare']) {
    const p = play(fixture(name)), roll = p.starts[1]! - p.leaves[0]!
    assert.ok(p.end <= LIMIT + 0.01 && p.end > 11, `${name}: ${p.end.toFixed(1)} с`)
    assert.ok(roll >= 0.14, `${name}: переезд ${roll.toFixed(3)} с`)
  }
})

test('в случайном городе ни одно событие не потеряно, очки каждого кубика сходятся, казна считает по порядку', () => {
  const r = makeRng('pace'), defs = { buildings: BUILDINGS.map((b) => b.id), dice: DICE.map((d) => d.id), amulets: AMULETS.map((a) => a.id), pieces: PIECES.map((p) => p.id) }
  for (let i = 0; i < 400; i++) {
    const { events } = core.forecast(anyTown(r, defs)), p = score(events), points = new Map<number, number>()
    assert.equal(p.cues.length, events.length)
    assert.ok(p.end <= LIMIT + 0.01, `город ${i}: ${p.end}`)
    assert.ok(p.cues.every((c, n) => c.time >= 0 && (n === 0 || c.time >= p.cues[n - 1]!.time) && (c.land === undefined || c.land >= c.time)))
    assert.ok(p.leaves.every((x, t) => x >= p.starts[t]! - 1e-9 && x <= p.starts[t + 1]! + 1e-9))
    for (const kind of [['treasury'], ['coins'], ['arrive'], ['combo', 'paintSet', 'scoreStep', 'total']]) assert.deepEqual(p.cues.filter((c) => kind.includes(c.event.e)).map((c) => c.event), events.filter((e) => kind.includes(e.e)))
    // Сцена складывает прибавки сама: перед казной у кубика должно стоять ровно то, что насчитало ядро.
    for (const { event: e } of p.cues) {
      if (e.e === 'depart' || e.e === 'twin') points.set(e.runner, e.points)
      else if (e.e === 'points') points.set(e.runner, points.get(e.runner)! + e.to - e.from)
      else if (e.e === 'face') points.set(e.runner, e.points)
      else if (e.e === 'arrive') assert.equal(points.get(e.runner), e.points, `город ${i}, кубик ${e.runner}`)
    }
  }
})
