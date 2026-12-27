import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BASE_RULES, BUILDINGS, COMBOS, DICE, GUILDS, OPEN_FROM_START } from '../src/content/index.ts'
import { core, diceFor } from '../src/core/index.ts'
import { ALL_NODES, anyRun, audit, freeze } from './play.ts'
import type { Action, Command, Effect, NewRun, RunState } from '../src/core/types.ts'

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
  go({ type: 'launch' })
  assert.equal(s.picksLeft, 1, 'два лишних хода, две карты')
  assert.equal(core.apply(s, { type: 'openShop' }).ok, false)
  for (let i = 0; i < 2; i++) go({ type: 'skipOffer' })
  const { coins } = s, range = core.rulesOf(s).range
  go({ type: 'openShop' })
  assert.equal(s.coins, coins + 5 + 4)
  assert.equal(core.rulesOf(s).range, range + BASE_RULES.roundRange)
  assert.deepEqual(s.rewards.map((r) => r.kind), ['amulet', 'amulet'])
  assert.equal(core.apply(s, { type: 'leaveShop' }).ok, false)
  go({ type: 'takeReward', option: 0 })
  go({ type: 'takeReward' })
  assert.equal(s.amulets.length, 1)
  go({ type: 'leaveShop' })
  assert.equal(s.phase, 'roads')
  assert.equal(s.roads![0], 'quiet')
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
      let s: RunState = { ...state, round: round - 1, phase: 'shop', shop: { items: [], servicesUsed: [], refreshPrice: 1 }, rewards: [], offers: null }
      const r = core.apply(s, { type: 'leaveShop' })
      assert.ok(r.ok)
      s = r.state
      assert.equal(s.trials.length, round === 9 ? 2 : 1)
      return s.trials
    })
    assert.equal(new Set(seen).size, 4)
    assert.equal(seen[0], state.nextTrials[0])
  }
})

test('лавка улучшает только комбинации, на которые хватит кубиков', () => {
  let seen = 0
  for (let i = 0; i < 80; i++) anyRun(`decree-${i}`, (_before, _command, after) => {
    if (!after.shop || after.shop.items.some((x) => x.sold)) return
    const dice = after.dice.reduce((n, d) => n + (d.kind === 'double' ? 2 : 1), 0)
    for (const x of after.shop.items) if (x.kind === 'decree' && after.shop.servicesUsed.length === 0) {
      const def = COMBOS.find((c) => c.id === x.combo)!
      seen++
      assert.ok(def.up > 0 && diceFor(def) <= dice, `${def.name} на ${dice} кубиках`)
    }
  }, 6)
  assert.ok(seen > 100)
})

test('подарки гильдий ждут за Предместьем: там новичок ещё только узнаёт сами гильдии', () => {
  const gifts = (land: 'suburb' | 'river') => { const { state: s } = core.newRun({ ...setup, land, guilds: ['smith', 'road'] }); return [s.pieceBox.length, s.dice[0]!.faces[5]!.engraved, s.extraRules.range ?? 0] }
  assert.deepEqual(gifts('suburb'), [0, 0, 0])
  assert.deepEqual(gifts('river'), [1, 12, 2])
})

test('в Предместье бывают только простые испытания: клеток, прогноза и перебросов они не отнимают', () => {
  const seen = new Set<string>()
  for (let i = 0; i < 60; i++) for (const id of core.newRun({ ...setup, land: 'suburb', seed: `easy-${i}` }).state.nextTrials) seen.add(id)
  assert.deepEqual([...seen].sort(), ['collector', 'narrowGate', 'shortDay'])
})

test('перед каждым ходом ровно одна карта, в начале забега две, за каждый лишний ход ещё одна', () => {
  let turns = 0, spared = 0
  for (let i = 0; i < 80; i++) {
    let cards = 0
    anyRun(`cards-${i}`, (before, command, after) => {
      if (command.type === 'take' || command.type === 'skipOffer') cards++
      if (command.type === 'roll') {
        assert.equal(cards, before.stats.launches ? 1 : 2, `зерно ${i}, раунд ${before.round}, ход ${before.launch}`)
        cards = 0
        turns++
      }
      if (command.type === 'launch' && after.phase === 'build' && after.gathered >= after.tribute) {
        assert.equal(after.offers ? after.picksLeft + 1 : 0, after.launchesLeft)
        spared += after.launchesLeft
      }
      if (command.type === 'openShop') { assert.equal(cards, before.launchesLeft); cards = 0 }
    }, i % 2 ? 6 : 0)
  }
  assert.ok(turns > 200 && spared > 100, `${turns} ${spared}`)
})

test('зеркальный и сросшийся кубики уникальные: второй такой не приходит ниоткуда', () => {
  const unique = DICE.filter((d) => d.unique).map((d) => d.id)
  assert.deepEqual(unique.sort(), ['double', 'mirror'])
  let seen = 0
  for (let i = 0; i < 150; i++) anyRun(`unique-${i}`, (_before, _command, s) => {
    const own = s.dice.map((d) => d.kind).filter((k) => unique.includes(k))
    assert.equal(new Set(own).size, own.length, `зерно ${i}: два ${own}`)
    const waiting = s.rewards.flatMap((r) => (r.kind === 'die' ? r.options : []))
    seen += own.length
    if (_command.type !== 'take' && s.offers && s.offers !== _before.offers) for (const o of s.offers) assert.ok(!own.includes(o.def), `карта ${o.def}`)
    if (s.shop && s.shop.items !== _before.shop?.items && _command.type !== 'buy') for (const x of s.shop.items) if (x.kind === 'die') assert.ok(!own.includes(x.def) && !(unique.includes(x.def) && waiting.includes(x.def)), `полка ${x.def}`)
  }, 6)
  assert.ok(seen > 200)
})

test('в начале забега приходят только дома, которые приносят очки сразу и сами', () => {
  const ownPower = new Set(['pips', 'steps', 'visits', 'streetCells', 'range', 'rerollsLeft', 'emptySides'])
  /** Условия, которым хватает своих же кубиков в обычном броске. */
  const easy = new Set(['pips', 'maxPoints', 'maxActs', 'alone', 'lacks', 'order'])
  const works = (e: Effect) => e.on === 'pass' && Object.entries(e.if ?? {}).every(([k, v]) => easy.has(k) || (k === 'prev' && (v === 'same' || v === 'lower')))
    && [e.do].flat().some((a: Action) => (a.op === 'points' && a.add !== undefined && (typeof a.add !== 'object' || a.add.base !== undefined || ownPower.has(a.add.per)))
      || a.op === 'twin' || a.op === 'paint' || a.op === 'kind' || (a.op === 'engrave' && a.pips === 'prev'))
  for (const b of BUILDINGS.filter((x) => x.opener)) {
    assert.ok(b.effects.some(works), `${b.name}: сам очков не приносит`)
    const s: RunState = { ...core.newRun({ ...setup, land: 'suburb', unlocked: [] }).state, offers: [{ kind: 'building', def: b.id, level: 1 }], picksLeft: 0 }
    // Одно касание прямой дороги, пустой город, подарков нет.
    const p = core.previewBuild(s, { type: 'take', offer: 0, at: [2, 1] })
    assert.ok(p.after >= p.before * 1.15, `${b.name}: ${p.before} → ${p.after}`)
  }
  const open = new Set<string>(OPEN_FROM_START.buildings)
  for (const g of GUILDS) assert.ok(BUILDINGS.filter((b) => b.guild === g.id && b.opener && open.has(b.id)).length >= 3, `${g.name}: своих первых домов меньше трёх`)
  for (let i = 0; i < 200; i++) {
    const guilds = [GUILDS[i % 8]!.id, GUILDS[(i + 1 + (i >> 3) % 7) % 8]!.id] as const
    let s = core.newRun({ ...setup, land: i % 2 ? 'river' : 'suburb', guilds, seed: `open-${i}`, unlocked: i % 3 ? PLAIN : [], ...(i % 5 ? null : { known: ['bone', 'forge'] }) }).state
    for (let k = 0; k < 2; k++) {
      assert.equal(s.offers!.length, 3)
      for (const o of s.offers!) assert.ok(BUILDINGS.find((b) => b.id === o.def)?.opener, `${guilds}: ${o.def}`)
      const r = core.apply(s, { type: 'skipOffer' })
      assert.ok(r.ok)
      s = r.state
    }
  }
})
