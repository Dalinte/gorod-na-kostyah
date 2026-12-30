// Совет после проигранного раунда: только о том, что можно изменить, когда раунд начнётся заново.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { core } from '../src/core/index.ts'
import type { BuildingId, Cell, RunState } from '../src/core/types.ts'
import { adviceOf, study, type Found } from '../src/ui/advice.ts'
import type { Turn } from '../src/ui/turns.ts'

const { state } = core.newRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], seed: 'совет', unlocked: [] })
const lost: RunState = { ...state, phase: 'lost', gathered: 600, tribute: 1000 }
const turn = (combo: string, spare = 0) => ({ combo: { id: combo, mult: 1 }, spare }) as unknown as Turn
const say = (list: readonly Turn[], more: { skips?: number; found?: Partial<Found>; run?: Partial<RunState> } = {}) =>
  adviceOf({ ...lost, ...more.run }, { list, skips: more.skips ?? 0 }, { order: 0, bend: null, ...more.found })

test('совет называет то, что игрок упустил', () => {
  const good = [turn('three'), turn('three'), turn('house')]
  assert.match(say([turn('scatter', 2), turn('three'), turn('three')]).text, /^Трать перебросы/, 'комбинации не вышло, а перебросы остались')
  assert.match(say([turn('scatter'), turn('scatter'), turn('three')]).text, /^Собирай три одинаковых: Сет умножает очки на 2\.$/)
  assert.match(say(good, { skips: 2 }).text, /ты пропустил 2 карты/)
  assert.deepEqual(say(good, { found: { bend: { house: 'forge' as BuildingId, gain: 400 } } }), { sign: 'road', house: 'forge', text: 'Обогни это здание дорогой: ход принесёт на 400 больше.' })
  assert.match(say(good, { found: { order: 100 } }).text, /другой порядок дал бы ещё 100/)
})

test('другого порядка хватило бы: это важнее всего', () =>
  assert.match(say([turn('scatter', 2), turn('scatter', 2), turn('scatter')], { skips: 3, found: { order: 400 } }).text, /другого порядка хватило бы/))

test('упущенного нет: совет зовёт к комбинации постарше', () => {
  assert.equal(say([turn('three'), turn('three')]).text, 'Собирай Малый стрит: множитель вырастет до 3.')
  assert.equal(say([]).text, 'Собирай Сет: множитель вырастет до 2.', 'раунд открыли заново, разбора ходов нет')
  assert.ok(say([turn('three')], { found: { order: 10 } }).sign === 'mult', 'мелочь советом не считается')
})

test('в лавку совет зовёт, только когда раунд начнётся с неё и монет хватает', () => {
  const amulet = { kind: 'amulet', def: 'horseshoe', price: 4, sold: false } as const, shop = { items: [amulet], servicesUsed: [], refreshPrice: 1 }, start = { ...state, round: 1, phase: 'shop', coins: 9, shop } as RunState
  const good = [turn('three'), turn('three')], tip = (run: Partial<RunState>, rolls: readonly RunState[] = []) => adviceOf({ ...lost, start, ...run }, { list: good, skips: 0, rolls }, { order: 0, bend: null }).text
  assert.equal(tip({ coins: 5 }), 'Загляни в лавку: монет хватит ещё на амулет.')
  assert.doesNotMatch(tip({ coins: 3 }), /лавк/, 'не хватит')
  assert.doesNotMatch(tip({ coins: 9 }, [{ ...state, coins: 2 }]), /лавк/, 'монеты пришли уже в раунде: в лавке их не было')
  assert.doesNotMatch(tip({ coins: 5, start: { ...start, shop: { ...shop, items: [{ ...amulet, price: 7 }] } } }), /лавк/, 'такой на полке нет')
  assert.doesNotMatch(tip({ coins: 5, amulets: Array.from({ length: core.rulesOf(state).hooks }, () => ({ id: 'flint', charge: 0 })) as unknown as RunState['amulets'] }), /лавк/, 'вешать некуда')
  assert.doesNotMatch(tip({ coins: 5, start: { ...start, phase: 'build', shop: null } }), /лавк/, 'первый раунд начинается без лавки')
})

test('на земле со своим правилом совет сначала о нём', () => {
  const own = (land: string) => ({ ...core.newRun({ land, step: 0, guilds: ['smith', 'mirror'], seed: 'совет', unlocked: [] }).state, phase: 'lost', gathered: 600, tribute: 1000 }) as RunState
  const ask = (run: RunState, list: readonly Turn[]) => adviceOf(run, { list, skips: 0 }, { order: 0, bend: null })
  const pair = (small: string, id: string, other: number) => ({ combo: { id, mult: 12, pair: { small, mult: 6, other } }, spare: 0 }) as unknown as Turn
  assert.equal(ask(own('capital'), [pair('four', 'scatter', 1), turn('five')]).text, 'Оставляй и одинаковые, и стрит: множители двух казён перемножаются.')
  assert.equal(ask(own('capital'), [pair('four', 'longRun', 8), pair('three', 'stairs', 16)]).text, 'Попробуй ещё раз, кубики выпадут другие.', 'обе казны работали: упрекнуть не в чем')
  const at = (cell: Cell, id: number) => ({ id, def: 'forge', cell, level: 1, counters: [] }) as unknown as RunState['board']['buildings'][number], fair = own('fair'), town = (...cells: Cell[]) => ({ ...fair, board: { ...fair.board, buildings: cells.map(at) } })
  assert.equal(ask(town([1, 3], [7, 4]), [turn('three')]).text, 'Строй у кольца: там здание работает трижды.')
  assert.doesNotMatch(ask(town([2, 2], [4, 1]), [turn('three')]).text, /кольц/, 'здания и так у кольца')
})

test('совет говорит полной фразой', () => {
  const all = [say([turn('scatter', 1)]), say([turn('scatter')]), say([turn('three')], { skips: 1 }), say([turn('three')], { found: { order: 300 } }), say([turn('three')], { found: { order: 500 } }), say([turn('six')], { found: { bend: { house: 'forge' as BuildingId, gain: 900 } } }), say([])]
  for (const { text } of all) { assert.match(text, /^[А-ЯЁ].*\.$/); assert.ok(text.split(/\s+/).length <= 12, text); assert.doesNotMatch(text, /амулет|лавк|улучш| — /i, 'в первом раунде лавки не было') }
})

test('разбор находит лучший порядок и изгиб города, с которого раунд начнётся заново', () => {
  const at = (def: string, cell: Cell, id: number) => ({ id, def, cell, level: 1, counters: [] }) as unknown as RunState['board']['buildings'][number]
  // Кузница в стороне от дороги: её стоит обогнуть. Мастерская копирует первого, а первой лежит единица.
  const street: Cell[] = [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]]
  const start: RunState = { ...state, board: { ...state.board, streets: [{ id: 'main', cells: street }], buildings: [at('forge', [3, 1], 1), at('mirrorshop', [1, 1], 2)] } }
  const rolled: RunState = { ...start, phase: 'tray', tray: start.dice.map((d, i) => ({ die: d.id, face: [0, 5, 5, 5, 2][i]!, freeRerollsLeft: 0 })) }
  const found: Found = { order: 0, bend: null }
  let steps = 0
  for (const _ of study(start, [rolled], found)) steps++
  assert.ok(steps > 60, 'разбор отдаёт управление после каждого шага')
  assert.ok(found.order > 0, 'первой должна ехать шестёрка')
  assert.deepEqual([found.swing?.moved, found.swing?.pips[0], found.swing!.could - found.swing!.was], [0, 6, found.order], 'пример показывает эту самую перестановку')
  assert.ok(found.bend && found.bend.gain > 0, 'дорогу есть куда гнуть')
  // Со второго раунда всё начинается в лавке перед ним: город там тот же, и изгиб тоже.
  const shop: Found = { order: 0, bend: null }
  for (const _ of study({ ...start, phase: 'shop', shop: { items: [], servicesUsed: [], refreshPrice: 1 } }, [], shop));
  assert.deepEqual(shop.bend, found.bend)
  const top = core.bendStreet(start, 'main', [3, 2], [3, 0])
  if (top) assert.ok(found.bend.gain >= core.previewBuild(start, { type: 'pave', street: 'main', cells: top }).after - core.totalOf(start))
})
