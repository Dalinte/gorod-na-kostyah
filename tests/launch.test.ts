import assert from 'node:assert/strict'
import { test } from 'node:test'
import { core } from '../src/core/index.ts'
import { launch } from '../src/core/launch.ts'
import { makeRng } from '../src/core/rng.ts'
import { AMULETS, BUILDINGS, DICE, PIECES } from '../src/content/index.ts'
import type { Cell, LaunchEvent, RunState } from '../src/core/types.ts'
import { anyRun, anyTown, num, town, type Town } from './play.ts'

const run = (s: RunState) => core.forecast(s)
type Of<E extends string> = Extract<LaunchEvent, { e: E }>
const events = <E extends LaunchEvent['e']>(s: RunState, e: E) => run(s).events.filter((x): x is Of<E> => x.e === e)
const LINE: Cell[] = [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]]
const AROUND: Cell[] = [[0, 2], [1, 2], [2, 2], [2, 1], [3, 1], [4, 1], [4, 2], [5, 2], [6, 2]]
const points = (t: Town) => run(town(t)).runners.map((r) => r.points)
const bones = (...pips: number[]) => pips.map((p) => ['bone', p] as const)

test('пример из правил: 80 × 2,2 = 176, сапог слева и справа от Подковы', () => {
  const s = town({ street: AROUND, buildings: [['forge', [3, 2]]], amulets: ['horseshoe'] })
  const f = run(s)
  assert.deepEqual([f.sum, f.mult, f.total, f.combo], [80, 2.2, 176, 'pair'])
  assert.deepEqual(f.runners.map((r) => r.points), [18, 18, 16, 15, 13])
  assert.equal(run(town({ street: AROUND, buildings: [['forge', [3, 2]]], amulets: ['horseshoe', 'shortBoot'] })).mult, 3.3)
  assert.equal(run(town({ street: AROUND, buildings: [['forge', [3, 2]]], amulets: ['shortBoot', 'horseshoe'] })).mult, 2.8)
})

test('прогноз равен запуску, быстрый счёт без журнала даёт то же', () => {
  let n = 0
  for (let i = 0; i < 40; i++) anyRun(`fc-${i}`, (before, command, after) => {
    if (command.type !== 'launch') return
    const f = core.forecast({ ...before })
    assert.equal(after.gathered - before.gathered, f.total)
    assert.equal(launch(before, before.tray, { quiet: true }).total, f.total)
    n++
  }, i % 2 ? 4 : 0)
  assert.ok(n > 100, String(n))
})

const everything = {
  buildings: BUILDINGS.map((b) => b.id), dice: DICE.map((d) => d.id), amulets: AMULETS.map((a) => a.id), pieces: PIECES.map((p) => p.id),
}
test('тысяча случайных городов: каждый запуск кончается, и всё содержимое хоть раз сработало', () => {
  const worked = new Set<string>(), r = makeRng('towns')
  const mark = (id: string, s: RunState, without: RunState) => {
    if (worked.has(id)) return
    const a = run(s), b = run(without)
    if (a.total !== b.total || a.coins !== b.coins || JSON.stringify(a.runners) !== JSON.stringify(b.runners)) worked.add(id)
    else if (JSON.stringify(launch(s, s.tray).dice) !== JSON.stringify(launch(without, without.tray).dice)) worked.add(id)
  }
  for (let i = 0; i < 1000; i++) {
    const s = anyTown(r, everything), f = run(s), last = f.events.at(-1)!
    assert.ok(last.t < 600, `город ${i}: ${last.t} тактов`)
    assert.ok(f.runners.length <= 60)
    assert.ok(Number.isInteger(f.total) && f.total >= 0, `итог ${f.total}`)
    const depart = f.events.filter((e) => e.e === 'depart').length
    assert.equal(depart, s.tray.length)
    const ends = f.events.filter((e) => e.e === 'arrive' || e.e === 'stall' || e.e === 'break' || e.e === 'leave').length
    assert.equal(ends, f.runners.length, `город ${i}: у каждого кубика один конец`)
    for (const b of s.board.buildings) mark(`здание ${b.def}`, s, { ...s, closedBuilding: b.id })
    s.amulets.forEach((a, k) => mark(`амулет ${a.id}`, s, { ...s, amulets: s.amulets.filter((_, j) => j !== k) }))
    for (const p of s.board.pieces) if (!p.fixed && !PIECES.find((x) => x.id === p.def)!.bridge) {
      mark(`деталь ${p.def}`, s, { ...s, board: { ...s.board, pieces: s.board.pieces.filter((x) => x !== p) } })
    }
    for (const d of s.dice) if (d.kind !== 'bone') mark(`кубик ${d.kind}`, s, { ...s, dice: s.dice.map((x) => (x === d ? { ...d, kind: 'bone' } : x)) })
  }
  // Эти работают не в запуске, у них свои проверки ниже.
  const elsewhere = new Set([
    // Редкие стечения: у них свои проверки здесь и в wave2.test.ts.
    'здание inn', 'здание pattern', 'здание chandelier', 'здание shardshop', 'здание stainedglass', 'здание bellows', 'здание kaleidoscope', 'здание crypt', 'амулет mirrorKey', 'амулет glassEye',
    'амулет luckyCoin', 'амулет hourglass', 'амулет purse', 'амулет rabbitFoot', 'амулет acorn', 'деталь bridge', 'кубик bone', 'кубик loaded', 'кубик nimble'])
  const all = [
    ...everything.buildings.map((x) => `здание ${x}`), ...everything.amulets.map((x) => `амулет ${x}`),
    ...everything.pieces.map((x) => `деталь ${x}`), ...everything.dice.map((x) => `кубик ${x}`),
  ]
  assert.deepEqual(all.filter((x) => !worked.has(x) && !elsewhere.has(x)), [])
})

test('что работает вне запуска: Кошель, Заячья лапка, Жёлудь, вёрткий и подпиленный кубики', () => {
  const s = town({ amulets: ['rabbitFoot', 'acorn'], dice: [['nimble', 1], ['loaded', 6], ['bone', 2]] })
  assert.equal(core.rulesOf(s).rerolls, 3)
  let x = core.apply(s, { type: 'launch' })
  assert.ok(x.ok)
  assert.equal(x.state.amulets[1]!.charge, num('acorn'))
  assert.equal(run({ ...s, amulets: x.state.amulets }).sum, run(s).sum + num('acorn'))
  x = core.apply({ ...s, phase: 'build', gathered: 0, tribute: 100 }, { type: 'roll' })
  assert.ok(x.ok)
  const nimble = x.state.tray.find((q) => q.die === s.dice[0]!.id)!
  assert.equal(nimble.freeRerollsLeft, 2)
  const y = core.apply(x.state, { type: 'reroll', dice: [nimble.die] })
  assert.ok(y.ok && y.state.rerollsLeft === 3 && y.state.tray.find((q) => q.die === nimble.die)!.freeRerollsLeft === 1)
  const rich: RunState = { ...town({ amulets: ['purse'] }), phase: 'build', gathered: 5, tribute: 1, coins: 12, launchesLeft: 0 }, z = core.apply(rich, { type: 'openShop' }), now = 12 + core.rulesOf(rich).roundCoins
  assert.ok(z.ok)
  assert.equal(z.state.coins, now + Math.min(num('purse', 'b'), Math.floor(now / num('purse'))))
})

// ───────── Ловушки ─────────

test('двойник с последней клетки въезжает в казну следующим тактом, в комбинацию не входит', () => {
  const s = town({ street: LINE, buildings: [['mirrorshop', [6, 1]]], dice: bones(6, 6) })
  const arrive = events(s, 'arrive'), twin = events(s, 'twin')[0]!
  assert.equal(twin.t + 1, arrive.find((e) => e.runner === twin.runner)!.t)
  assert.equal(run(s).combo, 'pair')
  assert.equal(run({ ...s, amulets: [{ id: 'crookedCrown', charge: 0 }] }).combo, 'three')
})

test('двойник трогается тактом позже и получает половину очков, но не меньше грани', () => {
  const s = town({ street: LINE, buildings: [['gatehouse', [1, 1]], ['mirrorshop', [2, 1]]], dice: bones(4) })
  const twin = events(s, 'twin')[0]!
  assert.equal(twin.points, Math.floor((4 + num('gatehouse')) / 2))
  assert.equal(events(s, 'move').find((e) => e.runner === twin.runner)!.t, twin.t + 2)
  assert.equal(events(town({ street: LINE, buildings: [['mirrorshop', [2, 1]]], dice: bones(5) }), 'twin')[0]!.points, 5)
})

test('предыдущий кубик это последний другой', () => {
  // Первый кубик проезжает дважды раньше второго: сам себе он не сосед. На третьем проезде сосед уже есть.
  assert.deepEqual(points({ street: AROUND, buildings: [['twinhouse', [3, 2]]], dice: bones(5, 5) }), [5 + 6, 5 + 18])
  assert.deepEqual(points({ street: LINE, buildings: [['twinhouse', [3, 1]]], dice: bones(5, 5) }), [5, 11])
})

test('«однажды» действует и на повторы, поэтому запас хода не растёт без конца', () => {
  const s = town({ street: AROUND, buildings: [['chapel', [3, 2], 3], ['hall', [3, 3], 3]], dice: bones(1) }), up = (x: RunState) => run(x).runners[0]!.pips
  assert.deepEqual([up(s), up({ ...s, amulets: [{ id: 'skeletonKey', charge: 0 }] })], [2, 3])
})

test('Конюшня и Горка прибавляют клетки всем кубикам сразу, и указатель «По кругу» об этом знает', () => {
  const loop = (more: Partial<Town>) => town({
    street: [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1]], sides: [{ id: 's1', from: [4, 1], cells: [[4, 2], [3, 2], [2, 2]], into: [2, 1] }], range: -2, dice: bones(6, 5), ...more,
    pieces: [{ def: 'signLoop', cell: [4, 1], street: 's1' }, ...(more.pieces ?? [])],
  }), turns = (s: RunState) => events(s, 'sign').filter((e) => e.turned).length, cells = (s: RunState) => core.rulesOf(s).range, plain = loop({})
  assert.equal(turns(plain), 0, 'без помощи на круг клеток не хватает')
  // Стоит в стороне от дороги, у самого круга и за указателем: везде одинаково.
  for (const at of [[0, 4], [3, 3], [5, 0]] as const) { const s = loop({ buildings: [['stable', at, 2]] }); assert.deepEqual([cells(s) - cells(plain), turns(s) > 0], [5, true], String(at)) }
  assert.deepEqual(([1, 2, 3] as const).map((level) => cells(loop({ buildings: [['stable', [0, 4], level]] })) - cells(plain)), [3, 5, 8])
  assert.equal(cells(loop({ pieces: [{ def: 'ramp', cell: [6, 1] }] })) - cells(plain), 3)
})

test('невозможное действие ничего не тратит: двойника не считает Рынок', () => {
  const s = town({ street: LINE, buildings: [['mirrorshop', [1, 1]], ['market', [3, 1]]], dice: bones(6, 5) })
  const counts = events(s, 'counter')
  assert.deepEqual(counts.filter((e) => e.building === s.board.buildings[1]!.id).map((e) => e.to), [1, 2])
  // Портретист перерисовывает одного последнего, и очки получает только он.
  const art = run(town({ street: LINE, buildings: [['portraitist', [3, 1]]], dice: bones(5, 5, 2, 1) })).runners
  assert.deepEqual(art.map((r) => [r.pips, r.points]), [[5, 5], [5, 5], [2, 2], [2, 2 + num('portraitist')]])
})

test('новая грань у Театра отмечается после повторов этого проезда', () => {
  const s = town({ street: LINE, buildings: [['theatre', [3, 1]]], amulets: ['flint'], dice: bones(4, 4, 3) })
  assert.deepEqual(run(s).runners.map((r) => r.points), [4 + (1 + num('flint')) * num('theatre'), 4, 3 + num('theatre')])
  // Дом эха повторяет Театр с теми же обстоятельствами.
  assert.deepEqual(points({ street: LINE, buildings: [['theatre', [3, 1]], ['echo', [4, 1], 2]], dice: bones(4) }), [4 + 2 * num('theatre')])
})

test('кольцо «По кругу» всегда кончается, и никто на нём не застревает: высоты и слияние учтены', () => {
  for (let range = 0; range < 25; range++) {
    const s = town({
      land: 'hill', street: [[0, 1], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [4, 3], [5, 3], [6, 3], [7, 3], [7, 4], [8, 4]],
      range, dice: bones(6, 5, 4), pieces: [{ def: 'signLoop', cell: [5, 3], street: 's1' }, { def: 'bump', cell: [5, 2] }],
      sides: [{ id: 's1', cells: [[5, 2], [5, 1], [4, 1]], from: [5, 3], into: [3, 1] }],
    })
    assert.equal(events(s, 'stall').length, 0, `ход ${range}`)
    if (range > 6) assert.ok(events(s, 'sign').some((e) => e.turned))
  }
  // Боковая улица без клеток: указатель сразу ведёт на соседнюю клетку.
  const tight = town({
    street: AROUND, range: 6, dice: bones(6), pieces: [{ def: 'signSmall', cell: [2, 2], street: 's1' }], sides: [{ id: 's1', cells: [[2, 3], [3, 3], [4, 3]], from: [2, 2], into: [4, 2] }],
  })
  assert.equal(run(tight).runners[0]!.fate, 'arrived')
})

test('Поворотный круг возвращает по следу, и кубик не застревает', () => {
  const s = town({ street: LINE, range: 2, buildings: [['forge', [3, 1]], ['turntable', [4, 1]]], dice: bones(2) })
  assert.equal(events(s, 'jump').length, 1)
  assert.deepEqual(run(s).runners[0]!.points, 2 + 8)
  // Потраченный ход вернулся, но назад хватает не всегда: тогда кубик едет дальше.
  for (const [range, jumps] of [[-6, 1], [-9, 0]] as const) {
    const poor = town({ street: LINE, range, buildings: [['turntable', [4, 1]]], dice: bones(2) })
    assert.equal(events(poor, 'jump').length, jumps)
    assert.equal(run(poor).runners[0]!.fate, 'arrived')
  }
})

test('Постоялый двор: застрявший рядом отдаёт казне все очки, но в комбинацию не входит', () => {
  const s = town({ street: LINE, range: -10, buildings: [['inn', [3, 1]], ['gatehouse', [2, 1]]], dice: bones(5) }), f = run(s)
  assert.deepEqual([f.runners[0]!.fate, f.sum, f.combo], ['stalled', 5 + num('gatehouse') + num('inn'), 'scatter'])
  assert.equal(run(town({ street: LINE, range: -10, buildings: [['gatehouse', [2, 1]]], dice: bones(5) })).sum, 0)
})

test('сохранённые очки приходят при выезде один раз', () => {
  const s = town({ street: LINE, dice: [['bone', 5, 22]] }), x = core.apply({ ...s, tribute: 1e9 }, { type: 'launch' })
  assert.equal(events(s, 'depart')[0]!.points, 27)
  assert.ok(x.ok)
  assert.equal(x.state.dice[0]!.kept, 0)
})

test('виды кубиков: огонь, стекло, железо, зеркало, свинец, лёд, золото', () => {
  const at = (def: string): Town => ({ street: LINE, buildings: [[def, [3, 1]]] })
  const wood = town({ ...at('forge'), dice: [['wood', 5], ['bone', 1], ['bone', 1], ['bone', 1]] })
  assert.equal(run(wood).runners[0]!.points, (5 + num('forge')) * num('wood', 'b'))
  const burnt = core.apply(wood, { type: 'launch' })
  assert.ok(burnt.ok && burnt.state.dice.length === 3 && burnt.events.some((e) => e.e === 'dieLost' && e.why === 'burn'))
  assert.equal(points({ ...at('forge'), dice: [['iron', 5]] })[0], 5 + num('iron'))
  assert.equal(run(town({ dice: [['bone', 5], ['mirror', 1], ['mirror', 2]] })).combo, 'three')
  assert.equal(points({ ...at('forge'), dice: [['lead', 5]] })[0], 5 + 2 * num('forge'))
  assert.equal(points({ street: LINE, dice: [['ice', 5]] })[0], 5 + num('ice') - LINE.length)
  assert.equal(run(town({ dice: [['gold', 1]] })).coins, num('gold'))
  assert.equal(points({ ...at('forge'), dice: [['glass', 5]] })[0], (5 + num('forge')) * num('glass'))
  const glass = run(town({ street: AROUND, buildings: [['forge', [3, 2]], ['forge', [1, 1]], ['forge', [2, 3]], ['forge', [3, 0]], ['forge', [5, 1]]], dice: [['glass', 5], ['bone', 1]] }))
  assert.equal(glass.runners[0]!.fate, 'broken')
})

test('поддержка: Угольный двор, Колокольня, Зеркальный зал, Площадь', () => {
  assert.deepEqual(points({ street: LINE, buildings: [['forge', [3, 1]], ['coalyard', [3, 0]]], dice: bones(1) }), [1 + num('forge') + num('coalyard')])
  assert.deepEqual(points({ street: LINE, buildings: [['forge', [3, 1]], ['belfry', [3, 0]]], dice: bones(1) }), [1 + num('forge') + num('belfry')])
  assert.deepEqual(points({ street: LINE, buildings: [['forge', [3, 1]], ['hall', [3, 0]]], dice: bones(1, 1) }), [1 + num('forge'), 1 + 2 * num('forge')])
  assert.deepEqual(points({ street: LINE, buildings: [['forge', [3, 1]]], pieces: [{ def: 'square', cell: [3, 2] }], dice: bones(1) }), [9])
})

test('испытания: Сборщик, Узкие ворота, Ревизор, Гололёд, Забастовка', () => {
  const trial = (id: string, t: Town, more: Partial<RunState> = {}) => run({ ...town(t), trials: [id], ...more })
  assert.equal(trial('collector', { dice: bones(6, 6, 1) }).sum, 1)
  assert.equal(trial('collector', { dice: bones(6, 6, 6, 1) }).combo, 'three')
  assert.equal(trial('narrowGate', { dice: bones(1, 2, 3, 4, 5, 6) }).runners.length, 5)
  assert.equal(trial('auditor', { dice: bones(2, 2, 2) }, { usedCombos: ['three', 'pair'] }).mult, 1)
  assert.equal(trial('glaze', { street: AROUND, buildings: [['forge', [3, 2]]], dice: bones(1) }).sum, 9)
  const s = { ...town({ street: LINE, buildings: [['forge', [3, 1]], ['mill', [4, 1]]] }), trials: ['strike'], tribute: 1e9 }
  const x = core.apply(s, { type: 'launch' })
  assert.ok(x.ok)
  assert.equal(x.state.closedBuilding, s.board.buildings[0]!.id)
})

test('комбинации: джокер, сросшийся, колпак, радуга, единицы, королевский покер', () => {
  const combo = (t: Town) => run(town(t)).combo
  assert.equal(combo({ street: LINE, buildings: [['jester', [3, 1]]], dice: bones(1, 1, 6, 6, 6) }), 'five')
  assert.equal(combo({ dice: [['double', 4], ['bone', 4]] }), 'three')
  assert.equal(combo({ dice: bones(4, 4, 1, 1, 6) }), 'twoPairs')
  assert.equal(combo({ dice: bones(4, 4, 1, 2, 6) }), 'pair')
  assert.equal(combo({ dice: bones(6, 4, 3, 1) }), 'scatter')
  assert.equal(combo({ dice: bones(1, 6, 6), amulets: ['jesterCap'] }), 'three')
  assert.equal(combo({ dice: bones(1, 2, 3, 4, 5, 6) }), 'stairs')
  assert.equal(combo({ dice: bones(1, 1, 1, 1) }), 'snakes')
  assert.equal(combo({ dice: bones(3, 3, 3, 3, 3, 3, 3) }), 'seven')
  assert.equal(combo({ dice: bones(3, 3, 3, 3, 3, 3, 3, 3) }), 'eight')
  assert.equal(combo({ dice: [['bone', 1], ['gold', 3], ['jade', 6], ['loaded', 1], ['nimble', 4], ['marble', 4]] }), 'rainbow')
  assert.equal(combo({ dice: bones(2, 3, 4, 5) }), 'shortRun')
  assert.equal(combo({ dice: bones(2, 2, 5, 5, 5) }), 'house')
  // Вишни усиливают все одинаковые сразу, поэтому старшая остаётся старшей.
  assert.equal(combo({ dice: bones(2, 2, 5, 5, 5), amulets: ['cherries'] }), 'house')
})

test('кубиков на запуске не больше шестидесяти, лишний двойник отдаёт очки', () => {
  const s = town({
    land: 'river', street: [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2], [6, 3], [6, 4], [7, 4]], range: 9, amulets: ['mirrorKey'], dice: bones(6, 6, 6, 6, 6, 6, 6, 6),
    buildings: [
      ...([[0, 2], [1, 0], [1, 2], [2, 0], [2, 2], [3, 2], [5, 0]] as Cell[]).map((c) => ['mirrorshop', c, 3] as const),
      ['crooked', [3, 0], 3], ['crooked', [5, 2], 3], ['factory', [5, 4], 3], ['factory', [7, 3], 3],
    ],
  })
  assert.equal(run(s).runners.length, 60)
  assert.ok(events(s, 'twinMerged').length > 0)
})

test('множитель хода не бывает меньше единицы: Павлинье перо не отнимает', () => {
  const total = (dice: Town['dice'], amulets: string[]) => { const f = run(town({ dice, amulets })); return [f.mult, f.total > 0] }
  assert.deepEqual(total([['bone', 6], ['bone', 4], ['bone', 1]], ['peacock']), [1, true])
  assert.deepEqual(total([['bone', 6], ['gold', 4], ['bone', 1]], ['peacock']), [1, true])
  assert.deepEqual(total([['bone', 6], ['gold', 4], ['jade', 1]], ['peacock']), [2, true])
  assert.deepEqual(total([['bone', 6], ['bone', 6], ['bone', 6]], ['peacock']), [2, true])
  // Любой ход любого города: ноль в табличке казны бывает, только если никто не довёз очков.
  const r = makeRng('mult')
  for (let i = 0; i < 300; i++) { const f = run(anyTown(r, everything)); assert.ok(f.mult >= 1 && (f.total > 0 || f.sum === 0), `город ${i}: ${f.sum} × ${f.mult}`) }
})
