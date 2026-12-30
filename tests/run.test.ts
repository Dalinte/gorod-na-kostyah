import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BASE_RULES, GUILDS, LANDS, ROADS } from '../src/content/index.ts'
import { core, roadPct, trialsOf } from '../src/core/index.ts'
import { strikes } from '../src/core/props.ts'
import { ALL_NODES, anyRun, audit, freeze } from './play.ts'
import type { Command, NewRun, RunState } from '../src/core/types.ts'

test('полный забег случайными командами не падает и не ломает город: 300 зёрен', () => {
  const ends = { won: 0, lost: 0 }
  for (let i = 0; i < 300; i++) {
    // Каждому второму забегу дань почти прощается: так игра доходит до лавки, развилок и победы.
    const { state } = anyRun(`run-${i}`, (before, command, after) => {
      const bad = audit(after)
      assert.equal(bad, null, `${bad}: зерно ${i}, ${JSON.stringify(command)}, раунд ${before.round}`)
    }, i % 2 ? 6 : 0)
    assert.ok(state.phase === 'won' || state.phase === 'lost', `забег ${i} не кончился: ${state.phase}`)
    ends[state.phase as 'won']++
  }
  assert.ok(ends.won > 50 && ends.lost > 50, JSON.stringify(ends))
})

// Без подарков в начале забега: первым идёт предложение.
const PLAIN = ALL_NODES.filter((id) => id !== 'jewelBox' && id !== 'diceChest')
const setup: NewRun = { land: 'river', step: 0, guilds: ['smith', 'road'], seed: 'x', unlocked: PLAIN }
const replay = (s: NewRun, commands: readonly Command[], between: (x: RunState) => RunState = (x) => x) => {
  let { state } = core.newRun(s)
  for (const c of commands) {
    const r = core.apply(between(state), c)
    assert.ok(r.ok, JSON.stringify(c))
    state = r.state
  }
  return state
}

test('одинаковое зерно и ходы дают одинаковый забег, сохранение посреди забега ничего не меняет', () => {
  for (let i = 0; i < 25; i++) {
    const { setup, state, taken } = anyRun(`same-${i}`)
    assert.deepEqual(replay(setup, taken), state)
    assert.deepEqual(replay(setup, taken, (x) => JSON.parse(JSON.stringify(x))), JSON.parse(JSON.stringify(state)))
  }
})

test('команды не меняют прежнее состояние', () => {
  for (let i = 0; i < 15; i++) {
    const { setup, taken, state } = anyRun(`frozen-${i}`)
    assert.deepEqual(replay(setup, taken, freeze), state)
  }
})

test('лишний переброс не меняет лавку и предложения', () => {
  const start = replay(setup, [{ type: 'skipOffer' }, { type: 'skipOffer' }, { type: 'roll' }])
  const go = (commands: Command[]) => {
    let s: RunState = { ...start, tribute: 1 }
    for (const c of [...commands, { type: 'launch' }, { type: 'skipOffer' }, { type: 'skipOffer' }, { type: 'openShop' }] as Command[]) {
      const r = core.apply(s, c)
      assert.ok(r.ok, JSON.stringify(c))
      s = r.state
    }
    return s.shop
  }
  assert.deepEqual(go([]), go([{ type: 'reroll', dice: [start.tray[0]!.die] }, { type: 'reroll', dice: [start.tray[1]!.die] }]))
})

test('отказ не меняет состояние и называет причину', () => {
  const { state } = core.newRun(setup), before = JSON.stringify(state)
  const no = (c: Command, refusal: string, s = state) => {
    const r = core.apply(s, c)
    assert.ok(!r.ok && r.refusal === refusal, `${JSON.stringify(c)}: ${JSON.stringify(r).slice(0, 80)}`)
  }
  no({ type: 'roll' }, 'offerWaiting')
  no({ type: 'launch' }, 'wrongPhase')
  no({ type: 'take', offer: 0 }, 'needsCell')
  no({ type: 'take', offer: 7, at: [1, 0] }, 'noSuchThing')
  no({ type: 'take', offer: 0, at: [0, 0] }, 'cellTaken')
  no({ type: 'take', offer: 0, at: [0, 1] }, 'streetEnd')
  no({ type: 'take', offer: 0, at: [4, 0] }, 'cellTaken')
  no({ type: 'pave', street: 'main', cells: [[0, 1], [1, 1]] }, 'streetBroken')
  no({ type: 'layPiece', piece: 'ramp', at: [1, 1] }, 'noSuchThing')
  no({ type: 'layPiece', piece: 'signLoop', at: [1, 0] }, 'signNeedsStreet')
  no({ type: 'liftPiece', at: [4, 1] }, 'noSuchThing')
  no({ type: 'buy', item: 0 }, 'wrongPhase')
  no({ type: 'sellAmulet', index: 0 }, 'noSuchThing')
  const river = LONG.map(([x, y]) => [x, y] as const)
  no({ type: 'pave', street: 'main', cells: river }, 'needsBridge')
  assert.equal(JSON.stringify(state), before)
})
const LONG = [[0, 1], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2], [6, 2], [6, 3], [6, 4], [7, 4]] as const

test('после раунда приходят деньги, ход растёт, награды ждут до лавки', () => {
  let s: RunState = { ...replay(setup, [{ type: 'skipOffer' }, { type: 'skipOffer' }, { type: 'roll' }]), tribute: 1, round: 3, road: 'jewellers' }
  const go = (c: Command) => { const r = core.apply(s, c); assert.ok(r.ok, `${c.type}: ${!r.ok && r.refusal}`); s = r.state; return r.events }
  const before = s.coins, money = go({ type: 'launch' }).flatMap((e) => (e.e === 'money' ? [[e.why, e.coins]] : []))
  // За каждый лишний ход две монеты сразу, в миг победы.
  assert.deepEqual([s.coins - before, money], [4, [['spare', 4]]])
  assert.equal(s.picksLeft, 1, 'два лишних хода, две карты')
  assert.equal(core.apply(s, { type: 'openShop' }).ok, false)
  for (let i = 0; i < 2; i++) go({ type: 'skipOffer' })
  const { coins } = s, { range, roundCoins } = core.rulesOf(s)
  go({ type: 'openShop' })
  assert.equal(s.coins, coins + roundCoins + ROADS.find((r) => r.id === 'jewellers')!.reward.coins!, 'второй раз за лишние ходы лавка не платит')
  assert.equal(core.rulesOf(s).range, range + BASE_RULES.roundRange)
  assert.deepEqual(s.rewards.map((r) => r.kind), ['amulet', 'amulet'])
  assert.equal(core.apply(s, { type: 'leaveShop' }).ok, false)
  go({ type: 'takeReward', option: 0 })
  go({ type: 'takeReward' })
  assert.equal(s.amulets.length, 1)
  go({ type: 'leaveShop' })
  assert.equal(s.phase, 'roads')
  // На развилке всегда три цели: лёгкая, средняя и сложная, в этом порядке.
  assert.deepEqual(s.roads!.map((id) => ROADS.find((r) => r.id === id)!.level), ['easy', 'normal', 'hard'])
  const goals = s.roads!.map((id) => core.tributeOf(s, 4, id)), base = LANDS.find((l) => l.id === s.land)!.tributes[3]!
  assert.deepEqual(goals, [0.85, 1.25, 2].map((k) => Math.round(base * k / 10) * 10))
  // Сложная цель отрывается дальше с каждым кругом, лёгкая и средняя стоят на месте.
  assert.deepEqual([2, 5, 8].map((round) => ['quiet', 'fair', 'builders'].map((id) => roadPct(id, round))), [[-15, 25, 75], [-15, 25, 100], [-15, 25, 150]])
  go({ type: 'chooseRoad', index: 1 })
  assert.equal(s.round, 4)
  assert.equal(s.nextTrials.length, 1)
  assert.ok(s.tribute > 15000)
})

test('испытания видны заранее, не повторяются, на пятой ступени последнее двойное', () => {
  for (let i = 0; i < 40; i++) {
    const { state } = core.newRun({ ...setup, land: 'hill', step: 5, seed: `t${i}` })
    assert.equal(state.nextTrials.length, 1)
    const seen = [3, 6, 9].flatMap((round) => {
      let s: RunState = { ...state, round: round - 1, nextTrials: trialsOf(state, round), phase: 'shop', shop: { items: [], servicesUsed: [], refreshPrice: 1 }, rewards: [], offers: null }
      const r = core.apply(s, { type: 'leaveShop' })
      assert.ok(r.ok)
      s = r.state
      assert.equal(s.trials.length, round === 9 ? 2 : 1)
      return s.trials
    })
    assert.equal(new Set(seen).size, 4)
    assert.equal(seen[0], state.nextTrials[0])
  }
  // Обещанное полосой пути испытание приходит, даже если в новой версии игры жребий выпал бы другой.
  const { state } = core.newRun({ ...setup, land: 'river', seed: 'обещано' }), kept = core.apply({ ...state, round: 5, nextTrials: ['feud'], phase: 'shop', shop: { items: [], servicesUsed: [], refreshPrice: 1 }, rewards: [], offers: null }, { type: 'leaveShop' })
  assert.ok(kept.ok)
  assert.deepEqual(kept.state.trials, ['feud'])
})

test('в Предместье первым всегда Короткий день, на Реке Туман, и второй раз за игру он не приходит', () => {
  for (let i = 0; i < 30; i++) {
    const at = (land: 'suburb' | 'river', step = 0) => core.newRun({ ...setup, land, step, seed: `f${i}` }).state
    assert.deepEqual([at('suburb').nextTrials, trialsOf(at('suburb'), 3)], [['shortDay'], ['shortDay']])
    assert.deepEqual([at('river').nextTrials, trialsOf(at('river'), 3)], [['fog'], ['fog']])
    assert.ok(!trialsOf(at('river'), 6).includes('fog'), `зерно ${i}`)
    // Двойное испытание пятой сложности: к Короткому дню добавляется Сборщик.
    assert.deepEqual(trialsOf(at('suburb', 5), 3), ['shortDay', 'collector'])
  }
  // Дальше решает жребий.
  const hill = new Set(Array.from({ length: 30 }, (_, i) => core.newRun({ ...setup, land: 'hill', seed: `f${i}` }).state.nextTrials[0]))
  assert.ok(hill.size > 3, [...hill].join())
})

test('редкая комбинация приносит приз: монеты сразу, амулет на выбор', () => {
  const hand = (n: number) => {
    let { state: s } = core.newRun({ ...setup, land: 'hill', seed: 'prize' })
    const die = s.dice[0]!
    s = { ...s, extraRules: { trayMax: 2 }, dice: Array.from({ length: n }, (_, i) => ({ ...die, id: 900 + i, kind: 'bone' as const })), offers: null, picksLeft: 0, tribute: 1e9, phase: 'tray' }
    s = { ...s, tray: s.dice.map((d) => ({ die: d.id, face: d.faces.findIndex((f) => f.pips === 4), freeRerollsLeft: 0 })) }
    const r = core.apply(s, { type: 'launch' })
    assert.ok(r.ok)
    return { coins: r.state.coins - s.coins, rewards: r.state.rewards, combo: r.events.find((e) => e.e === 'combo')?.combo, paid: r.events.flatMap((e) => (e.e === 'money' && e.why === 'combo' ? [e.coins] : [])) }
  }
  const six = hand(6), seven = hand(7), eight = hand(8)
  assert.deepEqual([six.combo, six.paid, six.rewards.length], ['six', [], 0])
  assert.deepEqual([seven.combo, seven.paid, seven.rewards.length], ['seven', [3], 0])
  assert.deepEqual([eight.combo, eight.paid, eight.rewards.map((r) => r.kind === 'amulet' && r.options.length)], ['eight', [8], [3]])
})

test('карты меняют за монеты, когда в старом городе горит Меняльный ряд, а в уроках никогда', () => {
  const asks = (more: Partial<NewRun>) => { const { state } = core.newRun({ ...setup, unlocked: [], ...more }), r = core.apply(state, { type: 'refreshOffers' }); return r.ok ? state.coins - r.state.coins : r.refusal }
  assert.deepEqual([asks({}), asks({ unlocked: ['changers'] }), asks({ land: 'suburb', unlocked: ['changers'] }), asks({ unlocked: ['changers'], lesson: 'cards' })], ['wrongPhase', 1, 1, 'wrongPhase'])
})

test('испытание кончается вместе с раундом: в лавке и на развилке его правил уже нет', () => {
  const { state } = core.newRun({ ...setup, land: 'river' }), foggy = { ...state, trials: ['fog', 'humpback'] as const }, range = core.rulesOf(state).range
  assert.deepEqual([core.rulesOf(foggy).hideForecast, core.rulesOf(foggy).range], [1, range - 4])
  for (const phase of ['shop', 'roads'] as const) { const after = { ...foggy, phase }; assert.deepEqual([core.rulesOf(after).hideForecast, core.rulesOf(after).range], [0, range], phase) }
})

test('проигранный раунд можно переиграть: город прежний, кубики другие, и так сколько угодно раз', () => {
  let { state: s } = core.newRun(setup)
  const go = (c: Command) => { const r = core.apply(s, c); assert.ok(r.ok, `${c.type}: ${!r.ok && r.refusal}`); s = r.state }
  const lose = () => { const rolls: string[] = []; while (s.phase !== 'lost') { while (s.offers) go({ type: 'skipOffer' }); s = { ...s, tribute: 1e9 }; go({ type: 'roll' }); rolls.push(JSON.stringify(s.tray)); go({ type: 'launch' }) } return rolls.join() }
  const city = () => JSON.stringify([s.round, s.launch, s.launchesLeft, s.gathered, s.coins, s.board, s.dice, s.amulets, s.offers, s.picksLeft, s.phase])
  const fresh = city(), first = s.start
  assert.equal(core.apply(s, { type: 'replayRound' }).ok, false, 'раунд ещё не проигран')
  const once = lose()
  go({ type: 'replayRound' }); assert.equal(city(), fresh); assert.equal(s.again, 1)
  const twice = lose()
  go({ type: 'replayRound' }); assert.equal(city(), fresh); assert.equal(s.again, 2)
  assert.equal(new Set([once, twice, lose()]).size, 3, 'каждый раз другие броски')
  // Проиграл второй раунд: возвращаемся в лавку перед ним, полки те же, деньги тоже.
  go({ type: 'replayRound' })
  while (s.offers) go({ type: 'skipOffer' })
  s = { ...s, tribute: 1 }; go({ type: 'roll' }); go({ type: 'launch' }); while (s.offers) go({ type: 'skipOffer' })
  go({ type: 'openShop' })
  const shop = () => JSON.stringify([s.phase, s.round, s.coins, s.shop, s.board, s.dice, s.amulets, s.rewards]), counter = shop()
  assert.deepEqual([s.start?.phase, s.start?.round, s.again], ['shop', 1, undefined])
  assert.notEqual(s.start, first)
  const second = () => { go({ type: 'leaveShop' }); if (s.phase === 'roads') go({ type: 'chooseRoad', index: 0 }); assert.equal(s.round, 2); return lose() }
  const third = second()
  go({ type: 'replayRound' }); assert.equal(shop(), counter); assert.equal(s.again, 1)
  assert.notEqual(second(), third)
})

test('раунд можно начать с первого хода, не дожидаясь проигрыша: покупки и первые карты те же, броски другие', () => {
  let { state: s } = core.newRun({ ...setup, land: 'river' })
  const go = (c: Command) => { const r = core.apply(s, c); assert.ok(r.ok, `${c.type}: ${!r.ok && r.refusal}`); s = r.state }
  const back: Command = { type: 'replayRound', from: 'first' }, no = (why: string) => assert.equal(core.apply(s, back).ok, false, why)
  const city = () => JSON.stringify([s.round, s.road, s.launch, s.launchesLeft, s.gathered, s.tribute, s.coins, s.board, s.dice, s.amulets, s.offers, s.picksLeft, s.phase, s.nextTrials])
  const turn = () => { while (s.offers) go({ type: 'skipOffer' }); go({ type: 'roll' }); const tray = JSON.stringify(s.tray); go({ type: 'launch' }); return tray }
  // Первый раунд начинается со своего начала.
  const opening = city()
  turn(); go(back); assert.equal(city(), opening)
  while (s.offers) go({ type: 'skipOffer' })
  s = { ...s, tribute: 1 }; turn(); no('раунд уже пройден')
  while (s.offers) go({ type: 'skipOffer' })
  go({ type: 'openShop' }); no('в лавке раунд ещё не начался')
  s = { ...s, coins: 99 }; go({ type: 'buy', item: s.shop!.items.findIndex((x) => x.kind === 'amulet') }); go({ type: 'leaveShop' }); no('цель ещё не выбрана'); go({ type: 'chooseRoad', index: 1 })
  s = { ...s, tribute: 1e9 }; s = { ...s, first: { ...s.first!, tribute: 1e9 } }
  const fresh = city(), seen = new Set<string>()
  assert.equal(s.amulets.length, 1)
  // Посреди хода, между ходами и после проигрыша: всякий раз то же начало и другие кубики.
  for (const turns of [1, 2, 3]) { const rolls = Array.from({ length: turns }, turn).join(); seen.add(rolls.slice(0, 200)); go(back); assert.equal(city(), fresh); assert.equal(s.again, turns) }
  while (s.offers) go({ type: 'skipOffer' })
  go({ type: 'roll' }); seen.add(JSON.stringify(s.tray).slice(0, 200)); go(back); assert.equal(city(), fresh)
  assert.equal(seen.size, 4, 'каждый раз другие броски')
  // Проигранный раунд по-прежнему переигрывают с лавки, и купленное там можно сменить.
  for (let i = 0; i < 3; i++) turn()
  go({ type: 'replayRound' }); assert.deepEqual([s.phase, s.amulets.length, s.first], ['shop', 0, undefined])
})

test('в уроке заново начинается только проигранный раунд, купленный амулет остаётся', () => {
  let { state: s } = core.newRun({ ...setup, lesson: 'shop' })
  const go = (c: Command) => { const r = core.apply(s, c); assert.ok(r.ok, `${c.type}: ${!r.ok && r.refusal}`); s = r.state }
  const turn = () => { while (s.offers) go({ type: 'take', offer: 0, at: [[0, 0], [1, 0], [2, 0], [3, 0], [4, 0], [5, 0], [6, 0], [0, 4], [1, 4]].find((at) => core.apply(s, { type: 'take', offer: 0, at: at as [number, number] }).ok) as [number, number] }); go({ type: 'roll' }); go({ type: 'reroll', dice: s.dice.map((d) => d.id) }); const tray = JSON.stringify(s.tray); go({ type: 'launch' }); return tray }
  s = { ...s, tribute: 1 }; turn(); go({ type: 'openShop' }); go({ type: 'buy', item: 0 }); go({ type: 'leaveShop' })
  const at = () => JSON.stringify([s.round, s.coins, s.board, s.amulets, s.gathered, s.launch]), before = at()
  const lose = () => { const rolls: string[] = []; s = { ...s, tribute: 1e9 }; while (s.phase !== 'lost') rolls.push(turn()); return rolls.join() }
  const once = lose()
  go({ type: 'replayRound' }); assert.equal(at(), before); assert.equal(s.amulets.length, 1)
  assert.notEqual(lose(), once, 'кубики другие')
})

test('сохранение, где раунд выигран по прежним правилам, получает плату за лишние ходы в лавке', () => {
  let s: RunState = { ...replay(setup, [{ type: 'skipOffer' }, { type: 'skipOffer' }, { type: 'roll' }]), tribute: 1 }
  const go = (c: Command) => { const r = core.apply(s, c); assert.ok(r.ok, `${c.type}: ${!r.ok && r.refusal}`); s = r.state }
  go({ type: 'launch' })
  while (s.offers) go({ type: 'skipOffer' })
  const { spared: _, ...old } = s, { coins } = s
  s = { ...old, coins: coins - 4 }
  go({ type: 'openShop' })
  assert.equal(s.coins, coins + core.rulesOf(s).roundCoins)
})

test('цель собрана, и правил испытания уже нет, хотя карты за лишние ходы ещё разбирают; следующий раунд начинается со своими', () => {
  const { state } = core.newRun({ ...setup, land: 'river' }), range = core.rulesOf(state).range
  const foggy: RunState = { ...state, round: 3, trials: ['fog', 'humpback'], tribute: 1000, gathered: 0 }
  assert.deepEqual([core.rulesOf(foggy).hideForecast, core.rulesOf(foggy).range], [1, range - 4])
  const won = { ...foggy, gathered: 1000 }
  assert.deepEqual([core.rulesOf(won).hideForecast, core.rulesOf(won).range], [0, range])
  // «Короткий день» отнимает ход у нового раунда, хотя прошлый был собран.
  let s: RunState = core.newRun({ ...setup, land: 'suburb' }).state
  const go = (c: Command) => { const r = core.apply(s, c); assert.ok(r.ok, `${c.type}: ${!r.ok && r.refusal}`); s = r.state }
  for (let round = 1; round < 3; round++) {
    while (s.offers) go({ type: 'skipOffer' })
    s = { ...s, tribute: 1 }; go({ type: 'roll' }); go({ type: 'launch' }); while (s.offers) go({ type: 'skipOffer' })
    go({ type: 'openShop' }); while (s.rewards.length) go({ type: 'takeReward' }); go({ type: 'leaveShop' })
  }
  assert.deepEqual([s.round, s.trials, s.launchesLeft], [3, ['shortDay'], 2])
})

test('награда помнит, за что её дали: за цель с развилки или за испытание', () => {
  let s: RunState = core.newRun({ ...setup, land: 'river' }).state
  const go = (c: Command) => { const r = core.apply(s, c); assert.ok(r.ok, `${c.type}: ${!r.ok && r.refusal}`); s = r.state }
  const why = (more: Partial<RunState>) => { const x = core.apply({ ...s, offers: null, picksLeft: 0, tribute: 1, gathered: 5, ...more }, { type: 'openShop' }); assert.ok(x.ok); return x.state.rewards.map((r) => r.why) }
  while (s.offers) go({ type: 'skipOffer' })
  assert.deepEqual([why({ round: 2, road: 'jewellers' }), why({ round: 2, road: 'carvers' }), why({ round: 3, trials: ['fog'] }), why({ round: 1 })], [['road'], ['road'], ['trial'], []])
})

test('испытание не бьёт мимо: Бледная луна приходит к копиям, Ливень к краске и прибавкам навсегда', () => {
  assert.deepEqual(GUILDS.filter((g) => strikes('twin', [g.id])).map((g) => g.id), ['mirror', 'glass'])
  assert.deepEqual(GUILDS.filter((g) => !strikes('lasting', [g.id])).map((g) => g.id), ['mirror', 'road', 'monk', 'glass'])
  const met = (guilds: NewRun['guilds']) => new Set(Array.from({ length: 60 }, (_, i) => { const { state } = core.newRun({ ...setup, land: 'hill', guilds, seed: `мимо-${i}` }); return [3, 6, 9].flatMap((r) => trialsOf(state, r)) }).flat())
  assert.deepEqual([met(['smith', 'mirror']).has('paleMoon'), met(['smith', 'road']).has('paleMoon'), met(['road', 'monk']).has('rain'), met(['road', 'monk']).size > 6], [true, false, false, true])
})
