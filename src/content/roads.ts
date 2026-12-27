import type { RoadDef } from '../core/types.ts'

/**
 * Развилка перед обычным раундом. Первый путь всегда тихий, остальные выпадают по весу.
 * Награду игрок получает, когда собирает цель этого раунда. Перед испытанием развилки нет.
 */
export const ROADS: readonly RoadDef[] = [
  { id: 'quiet', name: 'Тихая дорога', text: 'Награды не будет.', tributePct: -15, reward: {}, weight: 0 },
  { id: 'fair', name: 'Ярмарка', text: 'Ты получишь монеты.', tributePct: 20, reward: { coins: 6 }, weight: 30 },
  { id: 'quarry', name: 'Каменоломня', text: 'Ты получишь монеты, а кубики проедут дальше.', tributePct: 15, reward: { range: 3, coins: 4 }, weight: 20 },
  { id: 'carvers', name: 'Ряд костерезов', text: 'Ты выберешь кубик из трёх.', tributePct: 20, reward: { dice: 3 }, weight: 20 },
  { id: 'builders', name: 'Двор зодчих', text: 'Ты поднимешь одно здание на уровень.', tributePct: 25, reward: { upgrade: 1 }, weight: 25 },
  { id: 'jewellers', name: 'Квартал ювелиров', text: 'Ты выберешь амулет из трёх.', tributePct: 35, reward: { amulets: 3 }, weight: 25 },
]
