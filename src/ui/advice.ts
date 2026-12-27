import { graphOf, idx } from '../core/board.ts'
import type { GlyphId, RunState } from '../core/types.ts'
import { plural } from './dom.ts'

export interface Advice { sign: GlyphId; text: string }

/** Сколько клеток дороги касается дома в среднем: у прямой дороги одна, у изогнутой три. */
export function touchesPerHouse(run: RunState): number {
  const { land, paved } = graphOf(run.land, run.board), houses = run.board.buildings
  return houses.length ? houses.reduce((n, b) => n + land.near[idx(land, b.cell)]!.filter((c) => c >= 0 && paved[c]).length, 0) / houses.length : 0
}

/**
 * Что сделать иначе в следующий раз: самое слабое место проигранного города. Мерка это то, что к такому раунду бывает у толкового бота.
 * Слабых мест нет: не хватило множителя.
 */
export function adviceOf(run: RunState): Advice {
  const { round } = run, houses = run.board.buildings.length
  const [weak] = ([
    [houses / (1.5 + 1.4 * round), { sign: 'house', text: `Строй больше: ты поставил ${houses} ${plural(houses, 'дом', 'дома', 'домов')}.` }],
    [touchesPerHouse(run) / 2, { sign: 'road', text: 'Огибай дома дорогой: три касания лучше одного.' }],
    [run.amulets.length / Math.min(4, 0.7 * (round - 1)), { sign: 'amulet', text: 'Покупай амулеты: они помогают каждый ход.' }],
    [run.dice.length / Math.min(7, 5 + 0.4 * (round - 1)), { sign: 'die', text: 'Добавляй кубики: соберёшь комбинацию старше.' }],
  ] as [number, Advice][]).sort((a, b) => a[0] - b[0])
  return weak![0] < 0.85 ? weak![1] : { sign: 'mult', text: 'Усиливай комбинацию, которую собираешь чаще всего.' }
}
