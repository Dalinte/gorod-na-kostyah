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

test('совет говорит полной фразой и не поминает лавку: она уже позади', () => {
  const all = [say([turn('scatter', 1)]), say([turn('scatter')]), say([turn('three')], { skips: 1 }), say([turn('three')], { found: { order: 300 } }), say([turn('three')], { found: { order: 500 } }), say([turn('six')], { found: { bend: { house: 'forge' as BuildingId, gain: 900 } } }), say([])]
  for (const { text } of all) { assert.match(text, /^[А-ЯЁ].*\.$/); assert.ok(text.split(/\s+/).length <= 12, text); assert.doesNotMatch(text, /амулет|лавк|улучш| — /i) }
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
  const top = core.bendStreet(start, 'main', [3, 2], [3, 0])
  if (top) assert.ok(found.bend.gain >= core.previewBuild(start, { type: 'pave', street: 'main', cells: top }).after - core.totalOf(start))
})
