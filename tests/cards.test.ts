// Что приходит игроку: карты, кубики, улучшения, испытания и подарки. Отдельно от `run.test.ts`, чтобы оба файла шли рядом.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AMULETS, BUILDINGS, COMBOS, DICE, GUILDS, OPEN_FROM_START, PIECES } from '../src/content/index.ts'
import { openOf } from '../src/core/defs.ts'
import { core, diceFor } from '../src/core/index.ts'
import { fitOf, needsOf, onlyReach, propped, roomy, STRANGER } from '../src/core/props.ts'
import { ALL_NODES, anyRun } from './play.ts'
import type { Action, Effect, GuildId, NewRun, RunState } from '../src/core/types.ts'

// Без подарков старого города: первым идёт предложение.
const PLAIN = ALL_NODES.filter((id) => id !== 'jewelBox' && id !== 'diceChest')
const setup: NewRun = { land: 'river', step: 0, guilds: ['smith', 'road'], seed: 'x', unlocked: PLAIN }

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
  // На пятой сложности их в последнем раунде два.
  for (let i = 0; i < 60; i++) for (const step of [0, 5]) for (const id of core.newRun({ ...setup, land: 'suburb', step, seed: `easy-${i}` }).state.nextTrials) seen.add(id)
  assert.deepEqual([...seen].sort(), ['collector', 'shortDay'])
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

test('вещь, которой в этом городе не на что опереться, не приходит', () => {
  // Оптику без копий умножать нечего. Галерея платит и без копий, Дом могильщика без могил, Печь отжига без стекла: им опора не нужна.
  assert.deepEqual(['optician', 'dryer', 'bellows', 'crypt', 'handMirror', 'brush', 'glassEye', 'raven'].map((id) => needsOf(id).join()), ['twin', 'paint', 'glass', 'grave', 'twin', 'paint', 'glass', 'grave'])
  assert.deepEqual(['forge', 'gallery', 'gravedigger', 'annealer', 'signpainter', 'mirrorshop', 'mirrorKey', 'ashes', 'glass', 'wood'].flatMap(needsOf), [])
  // Печати нужен торговый дом, Угольку огонь.
  assert.deepEqual(['merchantSeal', 'ember'].flatMap(needsOf), ['trade', 'fire'])
  // Правила тоже ждут опоры: Лента удваивает краску, Корона пускает копии в комбинацию.
  assert.deepEqual(['ribbon', 'crookedCrown'].flatMap(needsOf), ['paint', 'twin'])
  let cards = 0, wares = 0, leaning = 0
  for (let i = 0; i < 120; i++) anyRun(`props-${i}`, (before, command, after) => {
    const useful = propped(after)
    if (after.offers && after.offers !== before.offers) for (const o of after.offers) { cards++; leaning += needsOf(o.def).length; assert.ok(useful(o.def), `карта ${o.def}`) }
    if (after.shop && after.shop.items !== before.shop?.items && command.type !== 'buy') for (const x of after.shop.items) if (x.kind === 'amulet') { wares++; leaning += needsOf(x.def).length; assert.ok(useful(x.def), `полка ${x.def}`) }
  }, 6)
  assert.ok(cards > 1000 && wares > 200 && leaning > 20, `${cards} ${wares} ${leaning}`)
})

test('клеток с лихвой, а Дорожников нет: Перо, Пробка, Горка и Каменотёс не приходят', () => {
  assert.deepEqual([...AMULETS, ...PIECES, ...DICE, ...BUILDINGS].map((d) => d.id).filter(onlyReach), ['feather', 'cork', 'ramp'])
  let far = 0, near = 0
  // Половина игр с прибавкой в шесть клеток, половина почти без неё: видны и лишние клетки, и нехватка.
  for (let i = 0; i < 24; i++) anyRun(`roomy-${i}`, (before, command, after) => {
    const cards = after.offers && after.offers !== before.offers ? after.offers.map((o) => o.def) : [], shop = after.shop && after.shop.items !== before.shop?.items && command.type !== 'buy' ? after.shop : null
    const come = [...cards, ...(shop?.items.flatMap((x) => (x.kind === 'amulet' ? [x.def] : [])) ?? [])].filter(onlyReach).length + Number(!!shop && command.type === 'openShop' && after.land !== 'suburb' && !!shop.services?.includes('mason'))
    if (roomy(after)) { far += cards.length; assert.equal(come, 0, `${after.land}, раунд ${after.round}`) } else near += come
  }, i % 2 ? 6 : 1)
  assert.ok(far > 150 && near > 3, `${far} ${near}`)
  // Та же короткая дорога у Дорожников: им длина приносит очки сама.
  const { state } = core.newRun({ ...setup, land: 'river', guilds: ['smith', 'road'], unlocked: [] }), rich = { ...state, extraRules: { range: 9 } }
  assert.deepEqual([roomy(rich), roomy({ ...rich, guilds: ['smith', 'mirror'] }), roomy({ ...state, guilds: ['smith', 'mirror'], extraRules: { range: -1 } })], [false, true, false])
})

test('вещь, от которой без своей гильдии мало толку, приходит реже, а с опорой в городе как обычно', () => {
  const at = (guilds: readonly [GuildId, GuildId], more: { buildings?: string[]; dice?: string[]; amulets?: string[]; range?: number } = {}) => {
    const { state } = core.newRun({ ...setup, land: 'river', guilds, unlocked: [] })
    return fitOf({
      ...state, extraRules: { range: more.range ?? -1 }, dice: state.dice.map((d, i) => ({ ...d, kind: more.dice?.[i] ?? 'bone' })), amulets: (more.amulets ?? []).map((id) => ({ id, charge: 0 })),
      board: { ...state.board, buildings: (more.buildings ?? []).map((def, i) => ({ id: i + 1, def, level: 1 as const, cell: [i, 5] as const, counters: [] })) },
    })
  }
  const none = ['smith', 'cheat'] as const, other = ['cheat', 'monk'] as const
  // Лента: без краски не приходит, с одним крашеным кубиком редко, с двумя или у красильщиков как обычно.
  assert.deepEqual([at(none)('ribbon'), at(none, { dice: ['painted'] })('ribbon'), at(none, { dice: ['painted', 'painted'] })('ribbon'), at(['smith', 'painter'], { dice: ['painted'] })('ribbon')], [0, STRANGER, 1, 1])
  // Кривой короне хватает Зеркального ключа и без зеркальщиков.
  assert.deepEqual([at(none)('crookedCrown'), at(none, { amulets: ['mirrorKey'] })('crookedCrown')], [0, 1])
  // Ладанке и деревянному кубику нужен огонь: свои кузнецы или чья-нибудь Пекарня.
  assert.deepEqual([other, none].flatMap((g) => ['ashes', 'wood'].map(at(g))), [STRANGER, STRANGER, 1, 1])
  assert.deepEqual(['ashes', 'wood'].map(at(other, { buildings: ['bakery'] })), [1, 1])
  // Деревянный кубик копает могилы, только если есть кому его поджечь.
  assert.deepEqual([at(other, { dice: ['wood', 'wood'] })('skull'), at(other, { dice: ['wood'], buildings: ['bakery'] })('skull'), at(other, { dice: ['wood', 'wood'], buildings: ['bakery'] })('skull')], [0, STRANGER, 1])
  // Длина дороги и детали нужны Дорожникам, Площадь всем. Когда клеток с лихвой, помощь доехать не приходит совсем.
  assert.deepEqual(['feather', 'ramp', 'bump', 'bridge', 'square'].map(at(none)), [STRANGER, STRANGER, STRANGER, STRANGER, 1])
  assert.deepEqual(['feather', 'ramp', 'bump', 'bridge', 'square'].map(at(['smith', 'road'])), [1, 1, 1, 1, 1])
  assert.deepEqual(['feather', 'ramp', 'bump', 'square'].map(at(none, { range: 9 })), [0, 0, STRANGER, 1])
  // Улучшать «Все единицы» есть смысл шулерам.
  assert.deepEqual([at(none)('snakes'), at(['smith', 'monk'])('snakes'), at(none)('four')], [1, STRANGER, 1])
})

test('без Дорожников детали дороги, Каменотёс и награда с клетками приходят в несколько раз реже', () => {
  const count = (guilds: readonly [GuildId, GuildId]) => {
    let pieces = 0, cards = 0, masons = 0, shops = 0, quarries = 0, roads = 0
    for (let i = 0; i < 30; i++) anyRun(`home-${i}`, (before, command, after) => {
      if (after.offers && after.offers !== before.offers && after.stats.launches) { cards++; pieces += after.offers.filter((o) => o.kind === 'piece' && o.def !== 'square').length }
      if (command.type === 'openShop' && after.shop && after.land !== 'suburb') { shops++; masons += Number(after.shop.services!.includes('mason')) }
      if (after.roads && !before.roads) { roads++; quarries += Number(after.roads.includes('quarry')) }
    }, 1, { guilds, land: 'river', unlocked: ALL_NODES })
    return [pieces / cards, masons / shops, quarries / roads]
  }
  const far = count(['smith', 'mirror']), home = count(['smith', 'road'])
  far.forEach((x, i) => assert.ok(x < home[i]! * 0.6, `${i}: ${far} против ${home}`))
})

test('зеркальный и сросшийся кубики уникальные: второй такой не приходит ниоткуда', () => {
  const unique = DICE.filter((d) => d.unique).map((d) => d.id)
  assert.deepEqual(unique.sort(), ['double', 'mirror'])
  let seen = 0
  for (let i = 0; i < 100; i++) anyRun(`unique-${i}`, (_before, _command, s) => {
    const own = s.dice.map((d) => d.kind).filter((k) => unique.includes(k))
    assert.equal(new Set(own).size, own.length, `зерно ${i}: два ${own}`)
    const waiting = s.rewards.flatMap((r) => (r.kind === 'die' ? r.options : []))
    seen += own.length
    if (_command.type !== 'take' && s.offers && s.offers !== _before.offers) for (const o of s.offers) assert.ok(!own.includes(o.def), `карта ${o.def}`)
    if (s.shop && s.shop.items !== _before.shop?.items && _command.type !== 'buy') for (const x of s.shop.items) if (x.kind === 'die') assert.ok(!own.includes(x.def) && !(unique.includes(x.def) && waiting.includes(x.def)), `полка ${x.def}`)
  }, 6)
  assert.ok(seen > 130)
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

test('за монету приходят другие карты: прежние не возвращаются ни в первый ход, ни дальше, а новинка у новичка по-прежнему одна', () => {
  const names = (s: RunState) => s.offers!.map((o) => o.def), rich = (s: RunState): RunState => ({ ...s, coins: 99 })
  // Столько игрок знает после уроков и первой игры, а Меняльный ряд раньше не зажечь.
  const known = ['bone', 'jade', 'forge', 'furnace', 'hammer', 'coalyard', 'mirrorshop', 'gallery', 'twinhouse', 'echo', 'bakery', 'mill', 'garden', 'junkshop', 'gatehouse']
  const next = (s: RunState, type: 'skipOffer' | 'roll' | 'launch' | 'refreshOffers') => { const r = core.apply(s, { type }); assert.ok(r.ok, type); return r.state }
  let checked = 0
  for (let i = 0; i < 60; i++) for (const guilds of [['smith', 'mirror'], ['mirror', 'smith'], ['cheat', 'road'], ['glass', 'grave']] as const) for (const newcomer of [true, false]) {
    let s = rich(core.newRun({ ...setup, land: i % 2 ? 'river' : 'suburb', guilds, seed: `смена-${i}`, unlocked: ['lampSquare', 'changers'], ...(newcomer ? { known } : null) }).state)
    for (let turn = 0; turn < 4 && s.phase === 'build' && s.offers && !s.rewards.length; turn++) {
      const first = names(s), a = next(s, 'refreshOffers'), second = names(a), b = next(a, 'refreshOffers'), third = names(b)
      assert.equal(second.length, first.length)
      assert.deepEqual(second.filter((x) => first.includes(x)), [], `${guilds}, ход ${turn}: ${first} → ${second}`)
      assert.deepEqual(third.filter((x) => second.includes(x)), [], `${guilds}, ход ${turn}: ${second} → ${third}`)
      if (newcomer) for (const x of [a, b]) assert.ok(x.offers!.filter((o) => o.fresh).length < 2, 'две новинки сразу')
      checked++
      // Дальше по забегу: обе карты первого хода, потом бросок.
      s = rich(next(s, 'skipOffer'))
      if (!s.offers) s = rich(next(next(s, 'roll'), 'launch'))
    }
  }
  assert.ok(checked > 1000, String(checked))
})

test('и в лавке за монету приходят другие вещи: ни одна с прежней полки не возвращается', () => {
  const goods = (s: RunState) => s.shop!.items.map((x) => (x.kind === 'decree' ? x.combo : x.def))
  let checked = 0
  for (let i = 0; i < 60; i++) anyRun(`полка-${i}`, (before, _command, after) => {
    if (after.phase !== 'shop' || !after.shop || after.rewards.length || before?.shop) return
    // В начале открыто одиннадцать амулетов. Когда пять из них уже висят, на две разные полки подряд может не хватить.
    const fit = fitOf(after), open = openOf(after.unlocked).amulets
    if (AMULETS.filter((a) => open.has(a.id) && fit(a.id) > 0 && !after.amulets.some((x) => x.id === a.id)).length < 4) return
    const next = (s: RunState) => { const r = core.apply({ ...s, coins: 99 }, { type: 'refreshShop' }); assert.ok(r.ok); return r.state }
    const a = next(after), b = next(a), [first, second, third] = [goods(after), goods(a), goods(b)]
    assert.deepEqual(second.filter((x) => first.includes(x)), [], `${first} → ${second}`)
    assert.deepEqual(third.filter((x) => second.includes(x)), [], `${second} → ${third}`)
    checked++
  }, 6)
  assert.ok(checked > 100, String(checked))
})
