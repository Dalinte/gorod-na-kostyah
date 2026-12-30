// Знакомство по одному: за ход не больше одной незнакомой вещи, за раунд не больше двух, на полке одна, если есть чем заменить.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { core } from '../src/core/index.ts'
import { BUILDINGS, FIRST_DIE, FRESH, LANDS, LESSONS, OPEN_FROM_START, STAR } from '../src/content/index.ts'
import type { Command, NewRun, RunState } from '../src/core/types.ts'
import { ALL_NODES, anyCommand } from './play.ts'
import { makeRng } from '../src/core/rng.ts'

/** Что знает игрок после уроков. */
const NOVICE = [...new Set(['bone', ...LESSONS.flatMap((l) => l.rounds.flatMap((r) => [...(r.town?.houses ?? []).map((h) => h.def), ...r.turns.flatMap((t) => t.cards ?? []), ...(r.shop ?? [])]))])]
/** К Реке он знает ещё несколько общих зданий: их принёс первый город. */
const SEASONED = [...NOVICE, 'junkshop', 'garden', 'gatehouse', 'hammer', 'whistle']
const setup = (seed: string, more: Partial<NewRun> = {}): NewRun => ({ land: 'suburb', guilds: ['smith', 'mirror'], seed, unlocked: ['lampSquare'], known: NOVICE, ...more })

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

test('среди карт хода, на полке и среди наград не больше одной незнакомой вещи, показанное сразу знакомо', () => {
  let offers = 0, fresh = 0, shelves = 0, inRound = 0, inTurn = 0, round = 0, turn = ''
  for (let i = 0; i < 60; i++) wander(setup(`known-${i}`, i % 2 ? {} : { land: 'river', guilds: ['cheat', 'road'], unlocked: ALL_NODES, known: SEASONED }), (before, s) => {
    const was = new Set(before ? before.known : i % 2 ? NOVICE : SEASONED)
    if (s.offers && s.offers !== before?.offers) {
      const strange = s.offers.filter((o) => !was.has(o.def))
      assert.ok(strange.length <= 1, `зерно ${i}, раунд ${s.round}: ${s.offers.map((o) => o.def)}`)
      for (const o of s.offers) assert.equal(!!o.fresh, !was.has(o.def), o.def)
      if (!before || s.round !== round) inRound = 0
      if (!before || turn !== `${s.round}.${s.stats.launches}`) inTurn = 0
      round = s.round; turn = `${s.round}.${s.stats.launches}`
      inRound += strange.length; inTurn += strange.length
      // Свои гильдии новичок знает с уроков. У новой гильдии знакомого нет, и её первое здание приходит всё равно.
      if (i % 2) assert.ok(inTurn <= FRESH.turn && inRound <= FRESH.round, `зерно ${i}, ход ${turn}: новых за ход ${inTurn}, за раунд ${inRound}`)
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

test('первый свой город: в каждом ходу и в каждой лавке ровно одно новое', () => {
  const [land] = LANDS, trial = land!.first!
  for (let i = 0; i < 40; i++) {
    let s = core.newRun(setup(`город-${i}`)).state
    const go = (c: Command) => { const r = core.apply(s, c); assert.ok(r.ok, `${c.type}: ${!r.ok && r.refusal}`); s = r.state }
    /** Незнакомое среди карт этого хода. Карты берём первые попавшиеся, что ставится, то и ставим. */
    const cards = () => { const out: string[] = []; while (s.offers) { out.push(...s.offers.filter((o) => o.fresh).map((o) => o.def)); go({ type: 'skipOffer' }) } return out }
    const play = (win: boolean) => { s = { ...s, tribute: 1e9 }; go({ type: 'roll' }); if (win) s = { ...s, tribute: 1 }; go({ type: 'launch' }) }
    const goods = () => s.shop!.items.flatMap((x) => ('fresh' in x && x.fresh ? [x.def] : []))
    assert.equal(cards().length, 1, 'первый ход: одно новое здание'); play(false)
    assert.deepEqual(cards(), [FIRST_DIE], 'второй ход: кубик'); play(true)
    assert.deepEqual(cards(), [], 'карты за лишний ход знакомые'); go({ type: 'openShop' })
    assert.deepEqual([goods(), s.shop!.services, s.shop!.items.some((x) => x.kind === 'decree')], [[], ['architect'], false], 'первая лавка: новое в ней Зодчий')
    go({ type: 'leaveShop' }); if (s.phase === 'roads') go({ type: 'chooseRoad', index: 0 })
    assert.ok(s.board.pieces.some((p) => p.def === STAR.id)); assert.deepEqual(cards(), [], 'второй раунд: новое это звёзды'); play(false)
    assert.ok(cards().length <= 1); play(true); cards(); go({ type: 'openShop' })
    assert.ok(goods().length <= 1 && s.shop!.services!.join() === 'architect', 'вторая лавка: новое на полке, мастер прежний')
    go({ type: 'leaveShop' }); if (s.phase === 'roads') go({ type: 'chooseRoad', index: 0 })
    assert.deepEqual([s.trials, cards()], [[trial], []], 'третий раунд: новое это испытание')
  }
})
