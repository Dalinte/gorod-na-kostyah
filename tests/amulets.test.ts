// Амулеты: один за посещение лавки, обмен вместо продажи и улучшение, когда новому места нет.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AMULETS, RUN } from '../src/content/index.ts'
import { amuletEffects } from '../src/core/defs.ts'
import { core, hooksFull } from '../src/core/index.ts'
import type { Command, GameEvent, Reward, RunState } from '../src/core/types.ts'
import { betterOf } from '../src/ui/better.ts'
import { ALL_NODES, anyRun, town } from './play.ts'

const FIVE = ['horseshoe', 'whistle', 'cherries', 'compass', 'needle']
/** Город в лавке после выигранного раунда. Шестого места для амулета нет. */
const shop = (amulets: readonly string[], more: Partial<RunState> = {}): RunState => {
  const s = town({ land: 'river', amulets, buildings: [['forge', [3, 0]], ['mill', [5, 1]]] }), won: RunState = { ...s, unlocked: ALL_NODES.filter((n) => n !== 'forgedRack' && n !== 'bigShop'), phase: 'build', tray: [], round: 1, gathered: 1, tribute: 1, coins: 60, ...more }
  return go(won, { type: 'openShop' }).state
}
function go(s: RunState, command: Command): { state: RunState; events: readonly GameEvent[] } {
  const r = core.apply(s, command)
  assert.ok(r.ok, `${command.type}: ${r.ok ? '' : r.refusal}`)
  return r
}
const no = (s: RunState, command: Command, refusal: string) => { const r = core.apply(s, command); assert.ok(!r.ok && r.refusal === refusal, JSON.stringify(r.ok ? 'принято' : r.refusal)) }
const amuletAt = (s: RunState) => s.shop!.items.findIndex((x) => x.kind === 'amulet' && !x.sold)
const kinds = (s: RunState) => s.shop!.items.map((x) => x.kind).sort().join()

test('за посещение лавки покупают один амулет, и новая полка их больше не приносит', () => {
  const s = shop(FIVE.slice(0, 2))
  assert.equal(s.shop!.items.filter((x) => x.kind === 'amulet').length, 2)
  const bought = go(s, { type: 'buy', item: amuletAt(s) }).state
  assert.equal(bought.amulets.length, 3)
  no(bought, { type: 'buy', item: amuletAt(bought) }, 'oneAmulet')
  // Кубик и улучшение комбинации продаются как прежде, и обновить полку есть зачем.
  const fresh = go(bought, { type: 'refreshShop' }).state
  assert.equal(kinds(fresh), 'decree,die')
  // До покупки обновление приносит новые амулеты.
  assert.ok(amuletAt(go(s, { type: 'refreshShop' }).state) >= 0)
  let next = go(bought, { type: 'leaveShop' }).state
  if (next.phase === 'roads') next = go(next, { type: 'chooseRoad', index: 0 }).state
  while (next.offers) next = go(next, { type: 'skipOffer' }).state
  const again = go({ ...next, gathered: next.tribute }, { type: 'openShop' }).state
  assert.equal(again.shop!.hung, undefined)
  go(again, { type: 'buy', item: amuletAt(again) })
})

test('места заняты: на полке один амулет на обмен, и он занимает место того, который выбрал игрок', () => {
  const s = shop(FIVE), item = amuletAt(s)
  assert.ok(hooksFull(s))
  assert.equal(kinds(s), 'amulet,decree,die')
  no(s, { type: 'buy', item }, 'noHooks')
  no(s, { type: 'buy', item, amulet: 9 }, 'noSuchThing')
  const own = s.shop!.items[item]!, { state, events } = go({ ...s, amulets: s.amulets.map((a) => ({ ...a, level: 2 as const })) }, { type: 'buy', item, amulet: 2 })
  assert.ok(own.kind === 'amulet')
  assert.deepEqual(state.amulets.map((a) => a.id), FIVE.map((id, i) => (i === 2 ? own.def : id)))
  // Новый приходит обычным: улучшение ушло вместе со старым. Монет за снятый не дают.
  assert.deepEqual(state.amulets.map((a) => a.level), [2, 2, undefined, 2, 2])
  assert.equal(state.coins, s.coins - own.price)
  assert.deepEqual(events.find((e) => e.e === 'amuletHung'), { e: 'amuletHung', index: 2, amulet: { id: own.def, charge: 0 }, instead: 'cherries' })
})

test('снятый амулет больше не приходит ни на полку, ни в награду, пока есть другие', () => {
  const s = shop(FIVE), out = go(s, { type: 'buy', item: amuletAt(s), amulet: 2 }).state
  assert.deepEqual(out.dropped, ['cherries'])
  for (let i = 0; i < 40; i++) {
    let next = go(out, { type: 'leaveShop' }).state
    if (next.phase === 'roads') next = go(next, { type: 'chooseRoad', index: 0 }).state
    // Награда за испытание приходит, пока место есть: сняли все пять, и выбор из трёх обходится без них.
    const later = go({ ...next, offers: null, picksLeft: 0, gathered: next.tribute, round: 3, amulets: [], dropped: FIVE, rng: { ...next.rng, shop: [i + 1, 7, 7, 7] } }, { type: 'openShop' }).state
    const seen = [...later.shop!.items, ...later.rewards].flatMap((x) => (x.kind === 'amulet' ? ('def' in x ? [x.def] : [...x.options]) : []))
    assert.ok(seen.length >= 2 && !seen.some((id) => FIVE.includes(id)), `зерно ${i}: ${seen}`)
  }
})

test('места заняты: награда улучшает свой амулет, а когда улучшены все, приходит монетами', () => {
  const gift: Reward = { kind: 'amulet', options: ['raven', 'skull', 'shovel'], why: 'trial' }, base = { ...shop(FIVE), rewards: [gift, gift] }
  no(base, { type: 'takeReward', option: 0 }, 'noHooks')
  no(base, { type: 'takeReward', amulet: 7 }, 'noSuchThing')
  const one = go(base, { type: 'takeReward', amulet: 0 })
  assert.deepEqual([one.state.amulets[0], one.state.rewards.length], [{ ...base.amulets[0], level: 2 }, 1])
  assert.ok(one.events.some((e) => e.e === 'amuletRaised' && e.amulet === 'horseshoe'))
  no(one.state, { type: 'takeReward', amulet: 0 }, 'maxLevel')
  // Подкова прибавляет больше, и это слышно в самом ходе.
  const move = (s: RunState) => core.totalOf({ ...s, phase: 'build' })
  assert.ok(move(one.state) > move(base))
  // Остался один обычный: вторая награда улучшает его, третьей улучшать уже нечего.
  const last = { ...base, amulets: base.amulets.map((a, i) => (i ? { ...a, level: 2 as const } : a)) }, done = go(last, { type: 'takeReward', amulet: 0 })
  assert.deepEqual([done.state.rewards.length, done.state.coins - last.coins], [0, RUN.amuletCoins])
  assert.ok(done.events.some((e) => e.e === 'money' && e.why === 'trial' && e.coins === RUN.amuletCoins))
  // От улучшения можно отказаться.
  assert.deepEqual(go(base, { type: 'takeReward' }).state.amulets, base.amulets)
})

test('место ещё есть: первая награда вешает новый амулет, а следующая уже улучшает', () => {
  const gift: Reward = { kind: 'amulet', options: ['raven', 'skull', 'shovel'], why: 'road' }, base = { ...shop(FIVE.slice(0, 4)), rewards: [gift, { ...gift, options: ['feather', 'acorn'] }] }
  no(base, { type: 'takeReward', amulet: 0 }, 'noSuchThing')
  const hung = go(base, { type: 'takeReward', option: 1 }).state
  assert.deepEqual([hung.amulets.at(-1)!.id, hung.rewards.length], ['skull', 1])
  no(hung, { type: 'takeReward', option: 0 }, 'noHooks')
  assert.equal(go(hung, { type: 'takeReward', amulet: 4 }).state.amulets[4]!.level, 2)
})

test('у каждого амулета есть второй уровень, он действует иначе, и карта называет, чем он лучше', () => {
  for (const a of AMULETS) {
    const plain = amuletEffects({ id: a.id, charge: 0 }), better = amuletEffects({ id: a.id, charge: 0, level: 2 })
    assert.notDeepEqual(JSON.parse(JSON.stringify(better.all)), JSON.parse(JSON.stringify(plain.all)), `${a.name}: улучшение ничего не меняет`)
    assert.notEqual(betterOf(a, 1, 2), 'Станет сильнее.', `${a.name}: нет фразы, чем он лучше`)
    // Фраза обычного амулета не обещает того, что даёт только улучшенный.
    if (typeof a.text !== 'string') assert.notEqual(a.text[0], a.text[1], a.name)
  }
})

test('случайная игра: амулетов не больше, чем мест, за посещение не больше одного нового, продать нельзя', () => {
  let bought = 0, raised = 0, swapped = 0
  for (let i = 0; i < 20; i++) {
    let here = 0
    anyRun(`амулеты-${i}`, (before, command, after) => {
      if (command.type === 'openShop') here = 0
      assert.ok(after.amulets.length <= Math.max(before.amulets.length, core.rulesOf(after).hooks))
      if (after.amulets.length < before.amulets.length) assert.fail(`${command.type}: амулет пропал`)
      if (command.type === 'buy' && after.amulets !== before.amulets) { here++; bought++; swapped += Number(after.amulets.length === before.amulets.length); assert.equal(here, 1) }
      if (command.type === 'takeReward' && after.amulets.some((a, k) => a.level && !before.amulets[k]?.level)) raised++
    }, 6)
  }
  assert.ok(bought > 20 && raised > 1 && swapped > 1, `${bought} ${raised} ${swapped}`)
})
