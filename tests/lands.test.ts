// Свои правила земель: кольцо Ярмарки и две казны Столицы. И то, что прежние земли о них не знают.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { COMBOS, LANDS } from '../src/content/index.ts'
import { encircles, graphOf } from '../src/core/board.ts'
import { core } from '../src/core/index.ts'
import { launch } from '../src/core/launch.ts'
import { int, makeRng, pick } from '../src/core/rng.ts'
import type { Cell, LaunchEvent, RunState } from '../src/core/types.ts'
import { Game } from '../src/app/app.ts'
import { intact } from '../src/app/restore.ts'
import { pompOf } from '../src/scene/feastplan.ts'
import { accountOf, comboName } from '../src/ui/account.ts'
import { ALL_NODES, town, type Town } from './play.ts'

const land = (id: string) => LANDS.find((l) => l.id === id)!
const fresh = (id: string, seed = 'x'): RunState => ({ ...core.newRun({ land: id, guilds: ['smith', 'road'], seed, unlocked: ALL_NODES }).state, rewards: [] })
const bones = (...pips: number[]) => pips.map((p) => ['bone', p] as const)
const run = (t: Town, plain = false) => { const s = town(t); return launch(s, s.tray, { plain }) }
type Of<E extends LaunchEvent['e']> = Extract<LaunchEvent, { e: E }>
const mult = (id: string) => COMBOS.find((c) => c.id === id)!.mult
const visits = (events: readonly LaunchEvent[], runner: number, c: Cell) => events.filter((e): e is Of<'move'> => e.e === 'move' && e.runner === runner && String(e.to) === String(c)).length

test('Ярмарка: кубик проезжает кольцо три раза, а клетки тратит только на первом круге', () => {
  const g = graphOf('fair', fresh('fair').board), once = 1 + g.dist[0]!, { lap, laps } = g.ring!
  assert.deepEqual([once, lap, laps], [17, 8, 3])
  for (const spare of [0, 1, 9]) {
    const l = run({ land: 'fair', range: once + spare - 18, dice: bones(6, 1) })
    assert.deepEqual([visits(l.events, 0, [3, 2]), visits(l.events, 1, [4, 4]), visits(l.events, 0, [2, 4]), visits(l.events, 1, [4, 5]), l.stalled], [3, 3, 1, 1, 0], `лишних клеток ${spare}`)
    assert.deepEqual(l.runners.map((r) => r.range), [spare, spare])
  }
  // Клеток не хватает на один проезд: кубик не доехал, и кольцо его не спасает.
  assert.equal(run({ land: 'fair', range: once - 1 - 18, dice: bones(6) }).stalled, 1)
})

test('Ярмарка: здание у кольца срабатывает на каждом круге, а в стороне от него один раз', () => {
  const at = (cell: Cell): Town => ({ land: 'fair', dice: bones(6), buildings: [['forge', cell]] })
  assert.deepEqual([run(at([2, 2])).sum, run(at([2, 2]), true).sum, run(at([7, 4])).sum], [6 + 4 * 3, 6 + 4, 6 + 4 * 2])
})

test('Ярмарка: указатель игрока на кольце не даёт даровых кругов', () => {
  // «Чётные» посылают шестёрку с [5, 2] назад на [3, 2] поверху. На обычной дороге она кружила бы, пока не кончатся клетки. На кольце то же самое.
  const s = town({
    land: 'fair', range: 12, dice: bones(6, 5), sides: [{ id: 's9', cells: [[5, 1], [4, 1], [3, 1]], from: [5, 2], into: [3, 2] }],
    pieces: [{ def: 'signEven', cell: [5, 2], street: 's9' }],
  }), l = launch(s, s.tray)
  assert.ok(l.runners[0]!.steps < 60, `шагов ${l.runners[0]!.steps}`)
  // Пятёрка на указатель не смотрит и проезжает свои три круга.
  assert.equal(visits(l.events, 1, [4, 2]), 3)
  assert.equal(l.runners[1]!.range, 13)
})

test('Ярмарка: как дорогу ни тяни, карусель остаётся внутри кольца, а поворот и въезд на месте', () => {
  const { ring } = land('fair'), r = makeRng('кольцо', 'bends'), spot = (): Cell => [int(r, 0, 8), int(r, 0, 5)]
  let state = { ...fresh('fair'), offers: null, picksLeft: 0 } as RunState, moved = 0
  for (let i = 0; i < 260; i++) {
    const cells = core.bendStreet(state, 'main', pick(r, state.board.streets[0]!.cells), spot())
    if (!cells) continue
    const next = core.apply(state, { type: 'pave', street: 'main', cells })
    assert.ok(next.ok, `${JSON.stringify(cells)}`)
    if (cells !== state.board.streets[0]!.cells) moved++
    state = next.state
    assert.ok(encircles(cells, ring!.from, ring!.into, ring!.around))
    assert.ok(graphOf('fair', state.board).ring!.lap >= 8)
  }
  assert.ok(moved > 60, `сдвигов ${moved}`)
  // Здание на кольце гнёт его, но не рвёт. На повороте и въезде строить нельзя.
  for (const at of [[3, 2], [4, 2], [5, 3]] as Cell[]) {
    const s = { ...fresh('fair'), offers: [{ kind: 'building', def: 'forge', level: 1 }] as RunState['offers'], picksLeft: 0 }
    const built = core.apply(s, { type: 'take', offer: 0, at })
    assert.ok(built.ok, String(at))
    assert.ok(graphOf('fair', built.state.board).ring!.lap > 8)
  }
  const s = { ...fresh('fair'), offers: [{ kind: 'building', def: 'forge', level: 1 }] as RunState['offers'], picksLeft: 0 }
  for (const at of [ring!.from, ring!.into]) assert.equal(core.apply(s, { type: 'take', offer: 0, at }).ok, false)
  // Дорога мимо карусели напрямик: такой Ярмарки не бывает.
  assert.equal(core.apply({ ...s, offers: null }, { type: 'pave', street: 'main', cells: [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [4, 5], [5, 5], [6, 5], [7, 5], [8, 5], [8, 4]] }).ok, false)
  assert.equal(core.apply({ ...s, offers: null }, { type: 'liftPiece', at: ring!.from }).ok, false)
})

test('Столица: малая казна считает одинаковые, большая считает стрит, множители перемножаются', () => {
  const both = run({ land: 'capital', dice: bones(1, 2, 3, 4, 5, 5, 5, 5) })
  assert.deepEqual([both.small, both.combo, both.mult], ['four', 'longRun', mult('four') * mult('longRun')])
  assert.equal(both.total, both.sum * mult('four') * mult('longRun'))
  // Без малой казны из тех же кубиков вышло бы одно из двух.
  assert.equal(run({ land: 'capital', dice: bones(1, 2, 3, 4, 5, 5, 5, 5) }, true).mult, Math.max(mult('four'), mult('longRun')))
  // Прежняя привычка ничего не теряет: восемь одинаковых стоят столько же, один стрит не меньше.
  assert.equal(run({ land: 'capital', dice: bones(6, 6, 6, 6, 6, 6, 6, 6) }).mult, mult('eight'))
  assert.equal(run({ land: 'capital', dice: bones(1, 2, 3, 4, 5) }).mult, mult('longRun'))
})

test('Столица: в таблице у комбинации свой множитель и он не прыгает, а пара считается вместе с амулетами', () => {
  const mults = (...pips: number[]) => core.multsOf(town({ land: 'capital', dice: bones(...pips), amulets: ['horseshoe', 'cherries'] }))
  const now = mults(1, 2, 3, 4, 5, 5, 5, 5), other = mults(6, 6, 6, 1, 2, 4, 1, 2), own = (id: string) => mult(id)
  for (const id of ['pair', 'three', 'four', 'shortRun', 'longRun', 'eight']) assert.deepEqual([now[id], other[id]], [own(id), own(id)], id)
  // Прибавки амулетов ложатся поверх произведения: Подкова всегда, Вишни при одинаковых.
  const played = run({ land: 'capital', dice: bones(1, 2, 3, 4, 5, 5, 5, 5), amulets: ['horseshoe', 'cherries'] })
  assert.equal(now['four+longRun'], played.mult)
  assert.ok(played.mult > mult('four') * mult('longRun'))
})

test('Столица: малая казна помнит грань, с которой кубик от неё уехал, большая видит последнюю', () => {
  const street: Cell[] = [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [8, 3], [8, 2]]
  const at = (cell: Cell, dice: Town['dice']): Town => ({ land: 'capital', street, dice, buildings: [['reliquary', cell]] })
  // Реликварий делает из двух первых кубиков шестёрки. После малой казны он достраивает стрит: пять троек она уже сосчитала.
  const dice = bones(3, 3, 3, 3, 2, 4, 5), after = run(at([7, 5], dice)), before = run(at([1, 5], dice))
  assert.deepEqual([after.small, after.combo], ['four', 'longRun'])
  assert.deepEqual([before.small, before.combo], ['twoPairs', 'longRun'])
  const seen = after.events.filter((e): e is Of<'shown'> => e.e === 'shown')
  assert.deepEqual(seen.map((e) => e.pips), [3, 3, 3, 3, 2, 4, 5])
  assert.ok(seen.every((e) => String(e.cell) === '4,4'))
  // Одинаковые, которые вышли уже после малой казны, большая примет как обычно, но стрита при них не будет.
  const late = run({ ...at([7, 5], bones(1, 2, 3, 4, 5, 6)), buildings: [['reliquary', [7, 5], 3]] })
  assert.ok(late.mult <= mult('stairs') * mult('pair'))
  // Дорога ушла от малой казны: считает одна большая.
  const s = town({ land: 'capital', dice: bones(1, 2, 3, 4, 5, 5), street: [[0, 4], [0, 3], [1, 3], [2, 3], [2, 2], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1], [8, 2]] })
  assert.equal(launch(s, s.tray).small, undefined)
})

test('Столица: джокер заменяет в стрите одну грань, семь единиц лестницу не строят', () => {
  const street: Cell[] = [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [8, 3], [8, 2]]
  const at = (...pips: number[]): Town => ({ land: 'capital', street, dice: bones(...pips), buildings: [['jester', [7, 5]]] })
  // Двор стоит после малой казны: она видит семь единиц, а потом все они становятся джокерами.
  const many = run(at(1, 1, 1, 1, 1, 1, 1, 3))
  assert.deepEqual([many.small, many.combo], [undefined, 'eight'])
  // Одна единица достраивает ряд 2, 3, 4, 5, как и обещает подсказка здания.
  const one = run(at(1, 2, 3, 4, 5, 5, 5, 5))
  assert.deepEqual([one.small, one.combo], ['four', 'longRun'])
  // Там, где казна одна, три джокера строят лестницу, как и раньше.
  assert.equal(run({ land: 'suburb', dice: bones(1, 1, 1, 4, 5), buildings: [['jester', [1, 3]]] }).combo, 'longRun')
})

test('Столица: малая казна считает только кубики из лотка, даже когда копии входят в комбинацию', () => {
  const street: Cell[] = [[0, 4], [1, 4], [2, 4], [3, 4], [4, 4], [5, 4], [6, 4], [7, 4], [8, 4], [8, 3], [8, 2]]
  // Мастерские зеркал до малой казны и после неё: копия помнит всё, что было с её кубиком, но малой казне она не кубик.
  for (const at of [[[1, 3], [2, 3]], [[6, 5], [7, 5]]] as [Cell, Cell][]) {
    const l = run({ land: 'capital', street, dice: bones(6, 6, 6, 6, 2, 3, 4, 5), buildings: [['twinhouse', at[0], 3], ['mirrorshop', at[1], 3]], amulets: ['crookedCrown'] })
    assert.ok(l.runners.length > 8, 'копии есть')
    assert.deepEqual([l.small, l.combo], ['four', 'longRun'], String(at))
    assert.equal(l.events.filter((e) => e.e === 'shown').length, 8)
  }
})

test('Столица: Радуга это разные кубики, а не одинаковые грани, и малой казне она не подходит', () => {
  const kinds = ['bone', 'gold', 'jade', 'iron', 'snowball', 'marble', 'bone', 'bone'], hand = (...pips: number[]) => kinds.map((k, i) => [k, pips[i]!] as const)
  const both = run({ land: 'capital', dice: hand(1, 2, 3, 4, 5, 5, 5, 5) })
  assert.deepEqual([both.small, both.combo], ['four', 'longRun'])
  // Одна большая казна принимает Радугу, как и на прежних землях.
  const alone = run({ land: 'capital', dice: hand(1, 1, 2, 2, 4, 4, 5, 6) })
  assert.equal(alone.combo, 'rainbow')
  assert.equal(alone.small, undefined)
})

test('Столица: Ревизор запрещает одинаковые и стрит порознь, запрещённое множителем не становится', () => {
  const after = (...used: string[]) => run({ land: 'capital', dice: bones(1, 2, 3, 4, 5, 5, 5, 5), more: { trials: ['auditor'], usedCombos: used } })
  assert.deepEqual([after().small, after().combo, after().mult], ['four', 'longRun', 48])
  assert.deepEqual([after('four').small, after('four').combo], ['three', 'longRun'])
  assert.deepEqual([after('longRun').small, after('longRun').combo], ['four', 'shortRun'])
  const bare = after('longRun', 'shortRun')
  assert.deepEqual([bare.small, bare.combo, bare.mult], ['four', 'scatter', 6], 'стрита нет, малая казна считает одна')
  // Ход запоминает обе, и второй раз за раунд не пройдёт ни та ни другая.
  const s = town({ land: 'capital', dice: bones(1, 2, 3, 4, 5, 5, 5, 5), more: { trials: ['auditor'], launchesLeft: 3, tribute: 1e9 } }), next = core.apply(s, { type: 'launch' })
  assert.ok(next.ok && next.state.usedCombos.includes('four') && next.state.usedCombos.includes('longRun'))
})

test('Столица: редкую комбинацию малой казны празднуют и награждают один раз', () => {
  const s = town({ land: 'capital', dice: bones(6, 6, 6, 6, 6, 6, 6, 1), more: { launchesLeft: 3, tribute: 1e9 } }), next = core.apply(s, { type: 'launch' })
  assert.ok(next.ok)
  const pomp = pompOf(next.events)!, prize = COMBOS.find((c) => c.id === 'seven')!.prize!
  assert.deepEqual([pomp.combo, pomp.pips, pomp.dice.length, pomp.coins], ['seven', 6, 7, prize.coins])
  assert.equal(next.state.coins - s.coins, prize.coins)
})

test('Столица: свиток хода называет обе казны, и множители сходятся', () => {
  const s = town({ land: 'capital', dice: bones(1, 2, 3, 4, 5, 5, 5, 5), more: { comboLevels: { four: 1 } } }), a = accountOf(s, core.forecast(s).events)!
  assert.deepEqual(a.combo, { id: 'longRun', mult: 64, pair: { small: 'four', mult: 8, other: 8 } })
  assert.equal(a.total, a.sum * a.mult)
  assert.deepEqual([comboName('longRun', 'four'), comboName('scatter', 'four'), comboName('longRun')], ['Каре и Большой стрит', 'Каре', 'Большой стрит'])
})

test('Столица сразу даёт восемь кубиков, остальные земли пять', () => {
  assert.equal(fresh('capital').dice.length, 8)
  assert.equal(core.rulesOf(fresh('capital')).trayMax, 8)
  for (const id of ['suburb', 'river', 'hill', 'harbor', 'fair']) assert.equal(fresh(id).dice.length, 5, id)
})

test('игра на новой земле переживает сохранение и перезагрузку, старые сохранения о новых полях не знают', () => {
  for (const id of ['fair', 'capital']) { const s = JSON.parse(JSON.stringify(fresh(id))) as RunState; assert.ok(intact(s), id); assert.ok(core.apply({ ...s, offers: null, picksLeft: 0 }, { type: 'roll' }).ok, id) }
  const old = { ...fresh('harbor'), land: 'atlantis' }
  assert.equal(intact(old), false)
})

test('кто уже прошёл Гавань, видит Ярмарку открытой сразу после обновления', () => {
  const kept = { version: 2, candles: 3, lit: ['lampSquare', 'riverGate', 'hillGate', 'harborGate'], wins: { suburb: 0, river: 0, hill: 0, harbor: 0 }, runs: 9, seen: [], hints: [], lessons: [], best: { launch: 1, die: 1, arrived: 1 } }
  const box = new Map([['kosti.profile', JSON.stringify({ v: 2, data: kept })]])
  Object.assign(globalThis, { localStorage: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) } })
  const { profile } = new Game(core)
  assert.deepEqual(profile, { ...kept, lit: [...kept.lit, 'fairGate'] })
})

test('у прежних земель нет ни кругов, ни малой казны', () => {
  for (const id of ['suburb', 'river', 'hill', 'harbor']) {
    const s = town({ land: id as 'hill' }), g = graphOf(id, s.board)
    assert.deepEqual([g.ring, g.land.small], [null, -1], id)
    assert.deepEqual(launch(s, s.tray, { plain: true }).events, launch(s, s.tray).events, id)
  }
})
