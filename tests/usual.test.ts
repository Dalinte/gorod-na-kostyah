// Обычный бросок: чем меряют город, пока кубики не брошены.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { core } from '../src/core/index.ts'
import { landDef } from '../src/core/defs.ts'
import { launch } from '../src/core/launch.ts'
import { makeRng } from '../src/core/rng.ts'
import { usualRuns } from '../src/core/usual.ts'
import { AMULETS, BUILDINGS, COMBOS, DICE, PIECES } from '../src/content/index.ts'
import type { Cell, RunState } from '../src/core/types.ts'
import { anyTown, num, town, type Town } from './play.ts'

const site = (t: Town = {}, more: Partial<RunState> = {}): RunState => ({ ...town(t), phase: 'build', coins: 10, picksLeft: 0, ...more })
const card = (def: string, s: RunState): RunState => ({ ...s, offers: [{ kind: 'building', def, level: 1 }] })
const put = (def: string, at: Cell, s = site()) => core.previewBuild(card(def, s), { type: 'take', offer: 0, at })
const bones = (n: number) => Array.from({ length: n }, () => ['bone', 1] as const)

test('обычный бросок это шесть Сетов, по одному на грань, без случайного стрита; на семи и восьми кубиках Каре', () => {
  for (const n of [3, 4, 5, 6, 7, 8]) {
    const runs = usualRuns(site({ dice: bones(n) })), seen = [0, 0, 0, 0, 0, 0, 0]
    assert.deepEqual(runs.map((l) => l.combo), runs.map(() => (n > 6 ? 'four' : 'three')), `кубиков ${n}`)
    for (const l of runs) for (const r of l.runners) seen[r.pips]!++
    // Чётным, нечётным и крупным граням достаётся поровну: иначе Пекарня казалась бы лучше Притона.
    // На восьми кубиках без стрита не обойтись, если не убавить троек и четвёрок.
    assert.ok(Math.max(...seen.slice(1)) - Math.min(...seen.slice(1)) <= (n === 8 ? 3 : 0), `${n}: ${seen.slice(1)}`)
  }
  for (const n of [5, 6, 8]) for (let a = 0; a < n; a++) for (let b = 0; b < n; b++) {
    const dice = bones(n).map((d, i) => (i === a ? (['mirror', 1] as const) : i === b ? (['double', 1] as const) : d))
    assert.ok(usualRuns(site({ dice })).every((l) => l.combo === (n > 6 ? 'four' : 'three')), `${n} кубиков, зеркальный ${a + 1}, сросшийся ${b + 1}: ${usualRuns(site({ dice })).map((l) => l.combo)}`)
  }
})

test('прибавка дома не зависит от прошлого броска: нечётный бросок не делает Пекарню вредной', () => {
  const odd = site({ dice: [['bone', 1], ['bone', 3], ['bone', 5], ['bone', 1], ['bone', 3]] }), even = site({ dice: [['bone', 2], ['bone', 4], ['bone', 6], ['bone', 2], ['bone', 4]] })
  for (const def of ['bakery', 'forge', 'hammer', 'twinhouse', 'junkshop']) {
    const a = put(def, [3, 1], odd), b = put(def, [3, 1], even)
    assert.ok(a.after > a.before, def)
    assert.deepEqual([a.before, a.after], [b.before, b.after], def)
  }
})

test('примерка обещает монеты и очки навсегда там, где звёзд нет', () => {
  const cut = put('engraver', [3, 1]), coins = put('mint', [5, 1], site({ buildings: [['forge', [2, 1], 3], ['forge', [3, 1], 3]] }))
  assert.equal(cut.forever, num('engraver'))
  assert.equal(coins.coins, num('mint'))
  const market = put('market', [3, 1])
  assert.ok(market.coins === undefined || market.coins > 0)
  assert.ok(!('forever' in put('forge', [3, 1])) && !('coins' in put('forge', [3, 1])))
  // Плата за перенос это не доход города.
  const s = site({ buildings: [['forge', [3, 1]]] }), moved = core.previewBuild(s, { type: 'moveBuilding', building: s.board.buildings[0]!.id, to: [2, 1] })
  assert.ok(moved.ok && moved.coins === undefined)
})

test('город между раундами меряют без испытания и последнего хода, а в лотке считают настоящий бросок', () => {
  const s = town({ buildings: [['forge', [3, 1]]], amulets: ['candleEnd'], more: { trials: ['collector'], launchesLeft: 1 } })
  assert.equal(core.totalOf(s), core.forecast(s).total)
  const free = core.totalOf({ ...s, phase: 'shop', trials: [], launchesLeft: 3 })
  assert.equal(core.totalOf({ ...s, phase: 'shop' }), free)
  assert.equal(core.totalOf({ ...s, phase: 'roads' }), free)
  assert.notEqual(core.totalOf({ ...s, phase: 'build', gathered: 0 }), free)
})

test('таблица комбинаций показывает тот самый множитель, который посчитает казна', () => {
  const r = makeRng('mults'), all = { buildings: BUILDINGS.map((b) => b.id), dice: DICE.map((d) => d.id), amulets: AMULETS.map((a) => a.id), pieces: PIECES.map((p) => p.id) }
  let n = 0, pairs = 0
  for (let i = 0; i < 300; i++) {
    const s = { ...anyTown(r, all), comboLevels: { three: 1, four: 2 } }, l = launch(s, s.tray, { quiet: true }), mults = core.multsOf(s)
    if (mults[l.combo] === undefined) continue
    n++
    // В Столице у строки таблицы свой множитель, с улучшениями и без амулетов. То, что посчитает казна, стоит под именем пары.
    if (landDef(s.land).small) {
      const { mult, up } = COMBOS.find((c) => c.id === l.combo)!, level = (s.comboLevels as Record<string, number>)[l.combo] ?? 0
      if (!s.usedCombos.length) assert.equal(mults[l.combo], mult + up * level, `город ${i}: ${l.combo} сама по себе`)
      if (l.small && l.combo !== 'scatter') { pairs++; assert.equal(mults[`${l.small}+${l.combo}`], l.mult, `город ${i}: ${l.small} и ${l.combo}`) }
    } else assert.equal(mults[l.combo], l.mult, `город ${i}: ${l.combo}`)
  }
  assert.ok(n > 250 && pairs > 0, `${n}, пар ${pairs}`)
  const plain = core.multsOf(site({ dice: bones(5) }))
  assert.deepEqual(plain, Object.fromEntries(COMBOS.filter((c) => !['six', 'seven', 'eight', 'rainbow', 'stairs'].includes(c.id)).map((c) => [c.id, c.mult])))
  // Вишни усиливают всё, где есть одинаковые, а стрит не трогают.
  const more = num('cherries'), sweet = core.multsOf(site({ dice: bones(5), amulets: ['cherries'] }))
  assert.deepEqual([sweet.three, sweet.house, sweet.four, sweet.shortRun], [plain.three! + more, plain.house! + more, plain.four! + more, plain.shortRun])
  // Сет улучшили шесть раз. Внутри Фулл-хауса и Каре лежит Сет, и казна возьмёт его, раз он дороже.
  const keen = core.multsOf({ ...site({ dice: bones(5) }), comboLevels: { three: 6 } })
  assert.deepEqual([keen.three, keen.house, keen.four, keen.five, keen.shortRun], [8, 8, 8, plain.five, plain.shortRun])
})
