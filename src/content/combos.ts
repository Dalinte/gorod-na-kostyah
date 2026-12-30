import type { ComboDef, ComboId } from '../core/types.ts'

/** Набор одной краски среди доехавших кубиков прибавляет к множителю. Берётся самый большой. */
export const PAINT_SETS: readonly { count: number; mult: number }[] = [
  { count: 3, mult: 1 }, { count: 4, mult: 3 }, { count: 5, mult: 5 }, { count: 6, mult: 8 }, { count: 7, mult: 12 }, { count: 8, mult: 17 },
]

/**
 * Комбинации от слабой к сильной. Казна сама берёт ту, что даёт больше очков.
 * Пару и Две пары собирает почти любой бросок, поэтому дают они чуть-чуть, а настоящий множитель начинается с Сета.
 */
export const COMBOS: readonly ComboDef[] = [
  { id: 'scatter', name: 'Нет комбинации', needs: 'Ничего не совпало', sample: [1, 3, 4, 6], mult: 1, up: 0, shape: { any: true } },
  { id: 'pair', name: 'Пара', needs: '2 одинаковые', sample: [3, 3], mult: 1.2, up: 0, shape: { same: 2 } },
  { id: 'twoPairs', name: 'Две пары', needs: '2 и 2', sample: [5, 5, 2, 2], mult: 1.5, up: 0, shape: { pairs: true } },
  { id: 'three', name: 'Сет', needs: '3 одинаковые', sample: [4, 4, 4], mult: 2, up: 1, shape: { same: 3 } },
  { id: 'shortRun', name: 'Малый стрит', needs: '4 подряд', sample: [2, 3, 4, 5], mult: 3, up: 1, shape: { run: 4 } },
  { id: 'house', name: 'Фулл-хаус', needs: '3 и 2', sample: [6, 6, 6, 2, 2], mult: 4, up: 2, shape: { house: true } },
  { id: 'four', name: 'Каре', needs: '4 одинаковые', sample: [2, 2, 2, 2], mult: 6, up: 2, shape: { same: 4 } },
  { id: 'longRun', name: 'Большой стрит', needs: '5 подряд', sample: [1, 2, 3, 4, 5], mult: 8, up: 3, shape: { run: 5 } },
  { id: 'rainbow', name: 'Радуга', needs: '6 разных видов', sample: [1, 2, 3, 4, 5, 6], mult: 8, up: 3, shape: { kinds: 6 }, hidden: true },
  { id: 'five', name: 'Покер', needs: '5 одинаковых', sample: [6, 6, 6, 6, 6], mult: 12, up: 4, shape: { same: 5 } },
  { id: 'snakes', name: 'Все единицы', needs: 'Не меньше 4', sample: [1, 1, 1, 1], mult: 14, up: 4, shape: { all: 1, min: 4 }, hidden: true, leans: 'cheat' },
  { id: 'stairs', name: 'Королевский стрит', needs: '6 подряд', sample: [1, 2, 3, 4, 5, 6], mult: 16, up: 4, shape: { run: 6 }, hidden: true },
  { id: 'six', name: 'Большой покер', needs: '6 одинаковых', sample: [5, 5, 5, 5, 5, 5], mult: 20, up: 5, shape: { same: 6 } },
  // Две редкие комбинации открыты всем: игрок собрал восемь одинаковых и увидел, что игра их не знает. На них нужны семь и восемь кубиков, поэтому новичок их не видит.
  // Без помощи зданий семь из восьми выпадают в 4% ходов, все восемь в 0,4%: за такое полагается приз.
  { id: 'seven', name: 'Королевский покер', needs: '7 одинаковых', sample: [3, 3, 3, 3, 3, 3, 3], mult: 30, up: 6, shape: { same: 7 }, prize: { coins: 3 } },
  { id: 'eight', name: 'Джекпот', needs: '8 одинаковых', sample: [6, 6, 6, 6, 6, 6, 6, 6], mult: 45, up: 8, shape: { same: 8 }, prize: { coins: 8, amulets: 3 } },
]

/** Ради этих не останавливаются: есть чем перебрасывать, значит, стоит искать Сет. */
export const WEAK_COMBOS: ReadonlySet<ComboId> = new Set(['scatter', 'pair', 'twoPairs'])
