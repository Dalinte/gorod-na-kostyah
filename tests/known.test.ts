// Знакомство по одному: среди всех карт раунда и на полке не больше одной незнакомой вещи, если есть чем заменить.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { core } from '../src/core/index.ts'
import { BUILDINGS, OPEN_FROM_START } from '../src/content/index.ts'
import type { Command, NewRun, RunState } from '../src/core/types.ts'
import { ALL_NODES, anyCommand } from './play.ts'
import { makeRng } from '../src/core/rng.ts'

/** Что знает игрок после уроков. */
const NOVICE = ['bone', 'forge', 'bakery', 'mill', 'junkshop', 'garden', 'gatehouse', 'hammer', 'mirrorshop', 'twinhouse', 'horseshoe', 'whistle']
const setup = (seed: string, more: Partial<NewRun> = {}): NewRun => ({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed, unlocked: ['lampSquare'], tutorial: false, known: NOVICE, ...more })

/** Случайный забег; `watch` видит каждое состояние вместе с прошлым. */
function wander(start: NewRun, watch: (before: RunState | null, after: RunState) => void) {
  const r = makeRng(start.seed, 'player')
  let { state } = core.newRun(start)
  watch(null, state)
  for (let i = 0; i < 700 && state.phase !== 'won' && state.phase !== 'lost'; i++) {
    const x = core.apply({ ...state, tribute: 1, coins: 60 }, anyCommand(r, state) as Command)
    if (!x.ok) continue
    watch(state, x.state)
    state = x.state
  }
}

test('среди карт раунда, на полке и среди наград не больше одной незнакомой вещи, показанное сразу знакомо', () => {
  let offers = 0, fresh = 0, shelves = 0, inRound = 0, round = 0
  for (let i = 0; i < 60; i++) wander(setup(`known-${i}`, i % 2 ? {} : { land: 'river', guilds: ['cheat', 'road'], unlocked: ALL_NODES }), (before, s) => {
    const was = new Set(before ? before.known : NOVICE)
    if (s.offers && s.offers !== before?.offers) {
      const strange = s.offers.filter((o) => !was.has(o.def))
      assert.ok(strange.length <= 1, `зерно ${i}, раунд ${s.round}: ${s.offers.map((o) => o.def)}`)
      for (const o of s.offers) assert.equal(!!o.fresh, !was.has(o.def), o.def)
      if (!before || s.round !== round) inRound = 0
      round = s.round
      inRound += strange.length
      // Свои гильдии новичок знает с уроков. У новой гильдии знакомого нет, и её первое здание приходит всё равно.
      if (i % 2) assert.ok(inRound <= 1, `зерно ${i}, раунд ${s.round}: новых ${inRound}`)
      offers++
      fresh += strange.length
    }
    if (s.shop && s.shop.refreshes !== before?.shop?.refreshes) {
      const goods = s.shop.items.flatMap((x) => ('def' in x ? [x] : []))
      // Амулет с крючка на полку не вернётся: знакомых может не хватить, тогда новинок бывает две.
      const left = OPEN_FROM_START.amulets.filter((id) => was.has(id) && !s.amulets.some((a) => a.id === id)).length
      if (!s.rewards.length && left >= core.rulesOf(s).shopAmulets) assert.ok(goods.filter((x) => x.fresh).length <= 1, `зерно ${i}: ${goods.map((x) => x.def)}`)
      for (const x of goods) if (x.fresh) assert.ok(!was.has(x.def), x.def)
      shelves++
    }
    for (const o of s.offers ?? []) assert.ok(s.known!.includes(o.def))
    for (const w of s.rewards) if ('options' in w) for (const id of w.options) assert.ok(s.known!.includes(id))
  })
  assert.ok(offers > 200 && shelves > 60, `${offers} ${shelves}`)
  assert.ok(fresh > offers * 0.05, 'новое всё-таки приходит')
})

test('новичок по очереди узнаёт все здания своих гильдий', () => {
  const known = new Set(NOVICE), open = BUILDINGS.filter((b) => (OPEN_FROM_START.buildings as readonly string[]).includes(b.id) && (!b.guild || b.guild === 'smith' || b.guild === 'mirror'))
  for (let i = 0; i < 30; i++) wander(setup(`all-${i}`, { known: [...known] }), (_b, s) => s.known!.forEach((id) => known.add(id)))
  assert.deepEqual(open.filter((b) => !known.has(b.id)).map((b) => b.id), [])
})

test('без списка известно всё: пометок нет, карты те же, что у бота', () => {
  const { state } = core.newRun(setup('plain', { known: undefined }))
  assert.equal(state.known, undefined)
  assert.ok(state.offers!.every((o) => !('fresh' in o)))
})
