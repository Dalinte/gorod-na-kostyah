import assert from 'node:assert/strict'
import { test } from 'node:test'
import { PAINT_SETS } from '../src/content/index.ts'
import { core } from '../src/core/index.ts'
import { launch } from '../src/core/launch.ts'
import type { Cell, LaunchEvent, RunState } from '../src/core/types.ts'
import { ALL_NODES, num, town, type Town } from './play.ts'

const LINE: Cell[] = [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]]
const run = (t: Town) => core.forecast(town({ street: LINE, ...t }))
type Of<E extends string> = Extract<LaunchEvent, { e: E }>
const only = <E extends LaunchEvent['e']>(t: Town, e: E) => run(t).events.filter((x): x is Of<E> => x.e === e)
const bones = (...pips: number[]) => pips.map((p) => ['bone', p] as const)
const plain = (t: Town) => run(t).runners.map((r) => r.points)

test('красильня красит не больше трёх, вторая докрашивает остальных, набор прибавляет к множителю', () => {
  const dice = bones(6, 5, 4, 2, 1)
  const one = run({ dice, buildings: [['redDye', [1, 1]]] })
  assert.deepEqual(one.runners.map((r) => r.paints.join()), ['red', 'red', 'red', '', ''])
  assert.deepEqual(one.runners.map((r) => r.points), [6, 5, 4].map((p) => p + num('redDye', 'b')).concat(2, 1))
  assert.equal(only({ dice, buildings: [['redDye', [1, 1]]] }, 'paintSet')[0]!.add, PAINT_SETS[0]!.mult)
  const two = only({ dice, buildings: [['redDye', [1, 1]], ['redDye', [2, 1]]] }, 'paintSet')[0]!
  const five = PAINT_SETS.find((x) => x.count === 5)!.mult
  assert.deepEqual([two.color, two.runners.length, two.add], ['red', 5, five])
  assert.equal(only({ dice, buildings: [['redDye', [1, 1]], ['redDye', [2, 1]]], amulets: ['ribbon'] }, 'paintSet')[0]!.add, 2 * five)
})

test('краски складываются: Палитра платит за каждую, Набойная ищет общую с предыдущим', () => {
  const both: Town = { dice: bones(6, 5), buildings: [['redDye', [1, 1]], ['blueDye', [2, 1]], ['palette', [4, 1]]] }
  assert.deepEqual(run(both).runners.map((r) => r.paints.join()), ['red,blue', 'red,blue'])
  assert.deepEqual(plain(both), [6, 5].map((p) => p + num('redDye', 'b') + 2 * num('palette')))
  assert.deepEqual(plain({ dice: bones(6, 5), buildings: [['redDye', [1, 1]], ['pattern', [4, 1]]] }), [6 + num('redDye', 'b'), 5 + num('redDye', 'b') + num('pattern')])
  assert.deepEqual(plain({ dice: bones(6, 5), buildings: [['pattern', [4, 1]]] }), [6, 5])
})

test('Алтарь забирает последний кубик в казну, Погост хоронит и гравирует, могилы считаются', () => {
  const altar: Town = { dice: bones(6, 6, 6, 3), buildings: [['altar', [3, 1]]] }
  const f = run(altar)
  assert.deepEqual(f.runners.map((r) => r.fate), ['arrived', 'arrived', 'arrived', 'left'])
  assert.deepEqual([f.sum, f.mult, f.combo], [21, 2 + num('altar'), 'three'])
  const s = town({ street: LINE, dice: bones(6, 5, 3), buildings: [['graveyard', [3, 1]]] }), l = launch(s, s.tray)
  const buried = l.dice.find((d) => d.buried)!
  assert.equal(l.graves, 1)
  assert.equal(buried.faces.find((x) => x.pips === 3)!.engraved, num('graveyard'))
  assert.equal(l.dice.length, 3, 'кубик остаётся в запасе')
  const next: RunState = { ...s, dice: l.dice, graves: 9 }
  assert.equal(launch({ ...next, board: { ...next.board, buildings: [{ id: 90, def: 'gravedigger', cell: [2, 1], level: 1, counters: [] }] } }, next.tray).runners[0]!.points, 6 + num('gravedigger', 'b') + 9 * num('gravedigger'))
})

test('стекло на один запуск: утраивает, бьётся на седьмом срабатывании и возвращается в лоток', () => {
  assert.deepEqual(plain({ dice: bones(6, 5), buildings: [['glassworks', [5, 1]]] }), [6 * num('glass'), 5])
  const wall: Town['buildings'] = [['glassworks', [0, 1]], ...([1, 2, 3, 4, 5, 6] as const).flatMap((x) => [['forge', [x, 1]], ['forge', [x, 3]]] as [string, Cell][]).filter(([, c]) => !(c[0] === 5 && c[1] === 3))]
  const s = town({ street: LINE, dice: bones(6, 5, 4), buildings: wall }), l = launch(s, s.tray)
  assert.equal(l.runners[0]!.state, 4)
  assert.deepEqual([l.dice.length, l.lost.length, l.graves], [3, 0, 1])
  assert.equal(launch({ ...s, board: { ...s.board, buildings: [...s.board.buildings, { id: 91, def: 'bellows', cell: [0, 0], level: 3, counters: [] }] } }, s.tray).runners[0]!.state, 2)
})

test('осколки: Люстра, Лавка осколков, Калейдоскоп, Склеп', () => {
  const forges = ([1, 2, 3, 4, 5, 6] as const).flatMap((x) => [['forge', [x, 1]], ['forge', [x, 3]]] as [string, Cell][]).filter(([, c]) => !(c[0] === 5 && c[1] === 3))
  const base: Town = { dice: [['glass', 6], ['bone', 5], ['bone', 4]], buildings: [...forges] }
  assert.equal(run(base).runners[0]!.fate, 'broken')
  const lamp = run({ ...base, buildings: [...forges, ['chandelier', [0, 0]]] }), dark = run(base)
  assert.equal(lamp.runners[1]!.points - dark.runners[1]!.points, num('chandelier'))
  assert.equal(run({ ...base, buildings: [...forges, ['shardshop', [0, 0]]] }).coins, num('shardshop'))
  assert.equal(run({ ...base, buildings: [...forges, ['kaleidoscope', [0, 0]]] }).runners.filter((r) => r.die === null).length >= num('kaleidoscope', 'b'), true)
  const s = town({ street: LINE, ...base }), saved = town({ street: LINE, ...base, buildings: [...forges, ['crypt', [0, 0]]] })
  assert.deepEqual([launch(s, s.tray).dice.length, launch(saved, saved.tray).dice.length], [2, 3])
})

test('Ладанка с пеплом выпускает первый кубик деревянным и бережёт только его, а с Отмычкой огонь не утраивает дважды', () => {
  const s = (amulets: string[]) => town({ street: LINE, dice: [['wood', 6], ['wood', 5], ['wood', 4], ['bone', 3]], buildings: [['forge', [3, 1]]], amulets })
  assert.equal(launch(s([]), s([]).tray).dice.length, 1)
  const l = launch(s(['ashes']), s(['ashes']).tray)
  assert.deepEqual([l.dice.map((d) => d.kind), l.graves], [['wood', 'bone'], 3])
  assert.deepEqual(launch(s(['skeletonKey']), s(['skeletonKey']).tray).runners.map((r) => r.points), launch(s([]), s([]).tray).runners.map((r) => r.points))
  const bone = (amulets: string[]) => town({ street: LINE, dice: bones(6, 5), buildings: [['forge', [3, 1]]], amulets })
  const plain = launch(bone([]), bone([]).tray), burnt = launch(bone(['ashes']), bone(['ashes']).tray)
  assert.equal(burnt.runners[0]!.points, plain.runners[0]!.points * 3)
  assert.equal(burnt.runners[1]!.points, plain.runners[1]!.points)
  assert.deepEqual([burnt.dice.map((d) => d.kind), burnt.graves], [['bone', 'bone'], 1])
})

test('редкие стечения: Зеркальный ключ, Стеклянный глаз, Витражная, Мавзолей, часы и монета', () => {
  const shops: Town = { dice: bones(6), buildings: [['mirrorshop', [1, 1]], ['mirrorshop', [3, 1], 2]] }
  assert.deepEqual([run(shops).runners.length, run({ ...shops, amulets: ['mirrorKey'] }).runners.length], [3, 4])
  const forges = ([1, 2, 3, 4, 5, 6] as const).flatMap((x) => [['forge', [x, 1]], ['forge', [x, 3]]] as [string, Cell][]).filter(([, c]) => !(c[0] === 5 && c[1] === 3))
  const crash: Town = { dice: [['glass', 6], ['bone', 5]], buildings: forges }
  assert.equal(run({ ...crash, amulets: ['glassEye'] }).mult - run(crash).mult, num('glassEye'))
  assert.equal(run({ dice: [['glass', 6], ['bone', 5]], amulets: ['glassEye'] }).mult - run({ dice: [['glass', 6], ['bone', 5]] }).mult, num('glassEye'))
  const late: Town = { ...crash, buildings: [...forges.slice(0, -2), ['stainedglass', [6, 1]]] }
  assert.ok(run(late).events.some((e) => e.e === 'act' && e.building === Math.max(...town({ street: LINE, ...late }).board.buildings.map((b) => b.id))))
  assert.equal(run({ dice: bones(6, 5), buildings: [['mausoleum', [1, 1]]], more: { graves: 13 } }).mult, 1 + Math.floor(13 / num('mausoleum')))
  assert.equal(core.rulesOf(town({ amulets: ['hourglass'] })).launches, 4)
})

test('Скит любит тишину, двор одиночество, Дом обета бросок без перебросов', () => {
  assert.deepEqual(plain({ dice: bones(6), buildings: [['hermitage', [1, 1]]] }), [6 + num('hermitage')])
  assert.deepEqual(plain({ dice: bones(6), buildings: [['forge', [0, 1]], ['forge', [1, 3]], ['forge', [2, 1]], ['hermitage', [4, 1]]] }), [6 + 3 * num('forge')])
  assert.deepEqual(plain({ dice: bones(6), buildings: [['cloister', [1, 1]]] }), [6 + num('cloister')])
  assert.deepEqual(plain({ dice: bones(6), buildings: [['cloister', [1, 1]], ['market', [2, 1]]] }), [6])
  assert.deepEqual(plain({ dice: bones(6), buildings: [['vow', [1, 1]]], more: { rerollsUsed: 1 } }), [6])
})

test('кубики второй волны: снежный растёт, мраморный держит грань, звонкий делится, крашеный подходит любому набору', () => {
  assert.deepEqual(plain({ dice: [['snowball', 4]] }), [4 + LINE.length * num('snowball')])
  assert.deepEqual(run({ dice: [['marble', 1]], buildings: [['tumbler', [2, 1]]] }).runners.map((r) => [r.pips, r.points]), [[1, 1 + num('marble') + num('tumbler')]])
  assert.deepEqual(plain({ dice: [['bellDie', 6], ['bone', 5]] }), [6, 5 + num('bellDie')])
  assert.equal(only({ dice: [['painted', 6], ['painted', 5], ['painted', 4]] }, 'paintSet')[0]!.add, PAINT_SETS[0]!.mult)
})

test('испытания второй волны и Щербатый гребень', () => {
  const twins: Town = { dice: bones(6, 5), buildings: [['mirrorshop', [1, 1]]] }
  assert.equal(run(twins).sum - run({ ...twins, more: { trials: ['paleMoon'] } }).sum, 6)
  const help: Town = { dice: bones(6), buildings: [['forge', [1, 1]], ['coalyard', [2, 1]], ['belfry', [1, 0]]] }
  assert.deepEqual([plain(help), plain({ ...help, more: { trials: ['feud'] } })], [[6 + num('forge') + num('coalyard') + num('belfry')], [6 + num('forge')]])
  assert.equal(run({ dice: [['painted', 6], ['painted', 5], ['painted', 4]], more: { trials: ['rain'] } }).events.some((e) => e.e === 'paintSet'), false)
  assert.equal(run({ dice: bones(1, 2, 4, 5) }).combo, 'scatter')
  assert.equal(run({ dice: bones(1, 2, 4, 5), amulets: ['comb'] }).combo, 'shortRun')
})

test('Гавань: кубики выезжают из двух ворот по очереди, обе улицы ведут в казну и гнутся', () => {
  const { state } = core.newRun({ land: 'harbor', step: 0, guilds: ['smith', 'road'], seed: 'bay', unlocked: ALL_NODES })
  assert.deepEqual(state.board.streets.map((s) => s.id), ['main', 'second'])
  const f = core.forecast({ ...state, phase: 'tray', offers: null, picksLeft: 0, tray: state.sample })
  const first = f.events.filter((e): e is Of<'move'> => e.e === 'move' && e.from === null).map((e) => String(e.to))
  assert.deepEqual(first, ['0,1', '0,4', '0,1', '0,4', '0,1'])
  assert.ok(f.runners.every((r) => r.fate === 'arrived'))
  const cells = core.bendStreet(state, 'second', [1, 4], [1, 3])!
  assert.ok(cells)
  assert.equal(core.apply(state, { type: 'pave', street: 'second', cells }).ok, true)
  // Главная не может уйти из-под слияния: вторая улица повисла бы в воздухе.
  const away = state.board.streets[0]!.cells.filter((c) => String(c) !== '2,1')
  assert.equal(core.apply(state, { type: 'pave', street: 'main', cells: away }).ok, false)
})
