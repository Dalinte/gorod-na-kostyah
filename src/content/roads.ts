import type { PerLevel, RoadDef, RoadLevel } from '../core/types.ts'

/**
 * Три цели на развилке: лёгкая, средняя и сложная. Насколько цель ниже или выше обычной, решает только трудность:
 * игрок сравнивает три числа, а не шесть. Чем выше цель, тем крупнее награда: у средней мелочь, у сложной вещь, которая меняет город.
 * Числа по кругам: раунды 1–3, 4–6 и 7–9. Сильный город растёт быстрее целей, поэтому сложная цель к концу игры отрывается дальше.
 */
export const ROAD_LEVELS: Record<RoadLevel, { name: string; tributePct: PerLevel }> = {
  easy: { name: 'Лёгкий', tributePct: [-15, -15, -15] },
  normal: { name: 'Средний', tributePct: [25, 25, 25] },
  hard: { name: 'Сложный', tributePct: [75, 100, 150] },
}

/**
 * Развилка перед обычным раундом: по одной цели каждой трудности, награду выбирает жребий по весу.
 * Её игрок получает, когда собирает цель этого раунда. Перед испытанием развилки нет.
 */
export const ROADS: readonly RoadDef[] = [
  { id: 'quiet', level: 'easy', text: 'Награды не будет.', reward: {}, weight: 1 },
  { id: 'fair', level: 'normal', text: 'Ты получишь 4 монеты.', reward: { coins: 4 }, weight: 40 },
  { id: 'quarry', level: 'normal', text: 'Ты получишь 2 монеты. Кубики проедут на 2 клетки дальше.', reward: { range: 2, coins: 2 }, weight: 25 },
  { id: 'carvers', level: 'normal', text: 'Ты выберешь кубик из двух.', reward: { dice: 2 }, weight: 35 },
  { id: 'bigFair', level: 'hard', text: 'Ты получишь 12 монет.', reward: { coins: 12 }, weight: 25 },
  { id: 'builders', level: 'hard', text: 'Ты улучшишь одно здание и получишь 4 монеты.', reward: { upgrade: 1, coins: 4 }, weight: 35 },
  { id: 'jewellers', level: 'hard', text: 'Ты выберешь амулет из трёх. Ещё получишь 3 монеты.', reward: { amulets: 3, coins: 3 }, weight: 40 },
]
