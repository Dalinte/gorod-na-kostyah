import type { ComboDef } from '../core/types.ts'

/** Набор одной краски среди доехавших кубиков прибавляет к множителю. Берётся самый большой. */
export const PAINT_SETS: readonly { count: number; mult: number }[] = [
  { count: 3, mult: 2 }, { count: 4, mult: 4 }, { count: 5, mult: 7 }, { count: 6, mult: 10 }, { count: 7, mult: 15 }, { count: 8, mult: 21 },
]

/**
 * Комбинации от слабой к сильной. Казна сама берёт ту, что даёт больше очков.
 * Имена не совпадают с гранями: «тройка» это грань, «Тройня» это три одинаковые.
 */
export const COMBOS: readonly ComboDef[] = [
  { id: 'scatter', name: 'Россыпь', needs: 'Ничего не совпало', sample: [1, 3, 4, 6], mult: 1, up: 1, shape: { any: true } },
  { id: 'pair', name: 'Пара', needs: '2 одинаковые грани', sample: [5, 5], mult: 2, up: 1, shape: { same: 2 } },
  { id: 'twoPair', name: 'Две пары', needs: '2 и 2 одинаковые', sample: [3, 3, 6, 6], mult: 3, up: 1, shape: { pairs: 2 } },
  { id: 'three', name: 'Тройня', needs: '3 одинаковые грани', sample: [4, 4, 4], mult: 4, up: 1, shape: { same: 3 } },
  { id: 'shortRun', name: 'Короткий ряд', needs: '4 грани подряд', sample: [2, 3, 4, 5], mult: 5, up: 2, shape: { run: 4 } },
  { id: 'house', name: 'Полный дом', needs: 'Тройня и пара', sample: [6, 6, 6, 2, 2], mult: 5, up: 2, shape: { house: true } },
  { id: 'longRun', name: 'Длинный ряд', needs: '5 граней подряд', sample: [1, 2, 3, 4, 5], mult: 8, up: 3, shape: { run: 5 } },
  { id: 'four', name: 'Четверня', needs: '4 одинаковые грани', sample: [2, 2, 2, 2], mult: 7, up: 2, shape: { same: 4 } },
  { id: 'five', name: 'Пятерня', needs: '5 одинаковых граней', sample: [6, 6, 6, 6, 6], mult: 10, up: 3, shape: { same: 5 } },
  { id: 'six', name: 'Шестерня', needs: '6 одинаковых граней', sample: [5, 5, 5, 5, 5, 5], mult: 14, up: 4, shape: { same: 6 } },
  { id: 'rainbow', name: 'Радуга', needs: '6 разных видов кубиков', sample: [1, 2, 3, 4, 5, 6], mult: 8, up: 3, shape: { kinds: 6 }, hidden: true },
  { id: 'stairs', name: 'Лестница', needs: 'Все шесть граней', sample: [1, 2, 3, 4, 5, 6], mult: 16, up: 4, shape: { run: 6 }, hidden: true },
  { id: 'snakes', name: 'Змеиный клубок', needs: 'Доехали одни единицы, не меньше 4', sample: [1, 1, 1, 1], mult: 13, up: 4, shape: { all: 1, min: 4 }, hidden: true },
  { id: 'seven', name: 'Семья', needs: '7 одинаковых граней', sample: [3, 3, 3, 3, 3, 3, 3], mult: 20, up: 5, shape: { same: 7 }, hidden: true },
]
