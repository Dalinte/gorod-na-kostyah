// Уроки: правила короткого забега, где всё известно заранее, и проверка, что урок нельзя пройти мимо его новой вещи.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { core, newProfile } from '../src/core/index.ts'
import { LESSONS } from '../src/content/index.ts'
import type { Command, LessonId, RunState } from '../src/core/types.ts'

const begin = (lesson: LessonId) => core.newRun({ land: 'river', step: 4, guilds: ['road', 'cheat'], seed: 'любое', unlocked: [], tutorial: false, lesson }).state
const go = (s: RunState, c: Command) => { const r = core.apply(s, c); assert.ok(r.ok, `${c.type}: ${!r.ok && r.refusal}`); return r.state }
const refuse = (s: RunState, c: Command, why: string) => { const r = core.apply(s, c); assert.equal(r.ok ? 'ok' : r.refusal, why, c.type) }
const pipsOf = (s: RunState) => s.tray.map((q) => s.dice.find((d) => d.id === q.die)!.faces[q.face]!.pips)
/** Взять первую карту, если она лежит, на первую клетку, которую примет ядро. */
const settle = (s: RunState): RunState => {
  if (!s.offers) return s
  for (let x = 0; x < 7; x++) for (let y = 0; y < 5; y++) { const r = core.apply(s, { type: 'take', offer: 0, at: [x, y] }); if (r.ok) return r.state }
  throw new Error('карту некуда поставить')
}

test('урок берёт всё из своей записи: землю, числа, дома, дорогу, карты и первые броски', () => {
  for (const l of LESSONS) {
    let s = begin(l.id)
    const rules = core.rulesOf(s)
    assert.deepEqual([s.land, s.step, s.guilds, s.coins, s.trials, s.nextTrials, s.pieceBox], ['suburb', 0, ['smith', 'mirror'], 0, [], [], []], l.id)
    assert.deepEqual([rules.range, rules.rerolls, rules.launches, s.tribute], [l.range, l.rerolls, l.turns, l.goals[0]])
    assert.ok(s.dice.length === 5 && s.dice.every((d) => d.kind === 'bone' && d.faces.every((f) => !f.engraved)))
    assert.deepEqual(s.board.buildings.map((b) => [b.def, b.cell, b.level]), (l.houses ?? []).map((h) => [h.def, h.cell, h.level ?? 1]))
    if (l.street) assert.deepEqual(s.board.streets[0]!.cells, l.street)
    for (let turn = 0; turn < l.turns && s.phase === 'build'; turn++) {
      assert.deepEqual(s.offers?.map((o) => o.def) ?? [], l.cards?.[turn] ?? [], `${l.id}, ход ${turn + 1}`)
      s = go(settle(s), { type: 'roll' })
      if (l.rolls?.[turn]?.length) assert.deepEqual(pipsOf(s), l.rolls[turn])
      s = go({ ...s, tribute: 1e9 }, { type: 'launch' })
    }
    assert.equal(s.phase, 'lost')
  }
})

test('раунд урока кончается сразу: дальше следующий раунд, лавка с названными амулетами или победа', () => {
  const win = (s: RunState) => go({ ...go(settle(s), { type: 'roll' }), tribute: 1 }, { type: 'launch' })
  for (const l of LESSONS) {
    let s = begin(l.id)
    for (let round = 1; round < l.goals.length; round++) {
      s = win(s)
      assert.deepEqual([s.phase, s.offers], ['build', null], 'лишних карт нет')
      s = go(s, { type: 'openShop' })
      const shelf = l.shops?.[round - 1]
      if (shelf) {
        assert.deepEqual([s.phase, s.shop!.items.map((x) => (x.kind === 'amulet' ? x.def : x.kind)), s.rewards], ['shop', shelf, []])
        assert.ok(s.coins >= s.shop!.items[0]!.price, 'на амулет хватает')
        refuse(s, { type: 'refreshShop' }, 'wrongPhase')
        refuse(s, { type: 'service', service: 'mason' }, 'wrongPhase')
        s = go(go(s, { type: 'buy', item: 0 }), { type: 'leaveShop' })
      } else assert.equal(s.coins, 0, 'монет до лавки нет')
      assert.deepEqual([s.phase, s.round, s.gathered, s.tribute, core.rulesOf(s).range], ['build', round + 1, 0, l.goals[round], l.range])
      assert.deepEqual(s.offers?.map((o) => o.def) ?? [], l.cards?.[round * l.turns] ?? [])
    }
    assert.equal(win(s).phase, 'won')
  }
})

test('в уроке нельзя переносить, сносить и отказываться от карт, а дорога бывает закреплена', () => {
  for (const l of LESSONS) {
    const s = begin(l.id), house = s.board.buildings[0]
    if (s.offers) refuse(s, { type: 'skipOffer' }, 'wrongPhase')
    if (house) {
      refuse({ ...s, coins: 9 }, { type: 'moveBuilding', building: house.id, to: [1, 4] }, 'wrongPhase')
      refuse(s, { type: 'razeBuilding', building: house.id }, 'wrongPhase')
    }
    if (l.bend) continue
    const cells = s.board.streets[0]!.cells
    refuse(s, { type: 'pave', street: 'main', cells }, 'roadFixed')
    if (s.offers) refuse(s, { type: 'take', offer: 0, at: cells[2] }, 'roadFixed')
  }
})

test('профиль: победа в уроке записана один раз, свечей и забегов урок не даёт', () => {
  const done = (phase: 'won' | 'lost'): RunState => ({ ...begin('house'), phase, stats: { ...begin('house').stats, roundsWon: 1, bestLaunch: 500 } })
  const p = newProfile(), lost = core.applyProfile(p, { type: 'finishRun', run: done('lost') }), won = core.applyProfile(p, { type: 'finishRun', run: done('won') })
  assert.deepEqual([lost.profile.lessons, won.profile.lessons, won.candles, won.profile.runs, won.profile.wins, won.profile.best], [[], ['house'], 0, 0, {}, p.best])
  assert.ok(won.profile.seen.includes('forge'))
  assert.deepEqual(core.applyProfile(won.profile, { type: 'finishRun', run: done('won') }).profile.lessons, ['house'])
  const skipped = core.applyProfile(p, { type: 'lessons', set: 'skip' }).profile
  assert.deepEqual(skipped.lessons, LESSONS.map((l) => l.id))
  assert.deepEqual(core.applyProfile(skipped, { type: 'lessons', set: 'reset' }).profile.lessons, [])
})
