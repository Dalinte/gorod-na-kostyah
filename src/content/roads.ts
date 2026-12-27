import type { RoadDef } from '../core/types.ts'

/**
 * Развилка перед обычным раундом. Первая дорога всегда тихая, остальные выпадают по весу.
 * Награду игрок получает, когда собирает дань этого раунда. Перед испытанием развилки нет.
 */
export const ROADS: readonly RoadDef[] = [
  { id: 'quiet', name: 'Тихая улица', text: 'Дань снизится на 15%, но награды не будет.', tributePct: -15, reward: {}, weight: 0 },
  { id: 'fair', name: 'Ярмарка', text: 'Дань вырастет на 20%. В награду получишь 6 монет.', tributePct: 20, reward: { coins: 6 }, weight: 30 },
  { id: 'quarry', name: 'Каменоломня', text: 'Дань вырастет на 15%. В награду получишь 4 монеты, а кубики проедут на 3 клетки дальше.', tributePct: 15, reward: { range: 3, coins: 4 }, weight: 20 },
  { id: 'carvers', name: 'Улица костерезов', text: 'Дань вырастет на 20%. В награду выберешь кубик из трёх.', tributePct: 20, reward: { dice: 3 }, weight: 20 },
  { id: 'builders', name: 'Двор зодчих', text: 'Дань вырастет на 25%. В награду одно здание поднимется на уровень.', tributePct: 25, reward: { upgrade: 1 }, weight: 25 },
  { id: 'jewellers', name: 'Квартал ювелиров', text: 'Дань вырастет на 35%. В награду выберешь амулет из трёх.', tributePct: 35, reward: { amulets: 3 }, weight: 25 },
]
