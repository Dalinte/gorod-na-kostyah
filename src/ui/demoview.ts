// Как поле ложится на картинку живой сценки. По этим же числам `tools/demoart.ts` снимает модели,
// поэтому дома, дорога и кубики сходятся клетка к клетке.

/** Наклон камеры: почти как на столе. Клетка на картинке ниже, чем шире. */
export const PITCH = 0.95
export const DEEP = Math.sin(PITCH), HIGH = Math.cos(PITCH)

/** Прямоугольник картинки в клетках поля вокруг середины клетки. Вверх это плюс. */
export interface View { l: number; r: number; t: number; b: number }
/** Предместье: три средние строки, ворота и казна по краям. Сверху место крышам и числам. */
export const FIELD: View = { l: -1.3, r: 7.3, t: -0.5 * DEEP + 0.62, b: -3.5 * DEEP - 0.06 }
/** Кусок мостовой и дом вместе с тенью. */
export const SLAB: View = { l: -0.54, r: 0.54, t: 0.58, b: -0.5 }
export const HOUSE: View = { l: -0.66, r: 1.06, t: 1.34, b: -0.54 }
/** Точек на клетку: у поля и дороги, у домов. */
export const FLAT = 144, TALL = 128

/** Куда на картинке попадает точка поля: клетки от левого верхнего угла. */
export const spot = (x: number, y: number, up = 0) => ({ x: x - FIELD.l, y: FIELD.t + y * DEEP - up * HIGH })
export const WIDE = FIELD.r - FIELD.l, TALLNESS = FIELD.t - FIELD.b

/** Куски мостовой на листе: из каких сторон выходит дорога. */
export const ROADS = ['ew', 'ns', 'es', 'ne', 'nw', 'sw', 'esw', 'new', 'nes', 'nsw', 'nesw', 'over-ew', 'over-ns'] as const
/** Строки листов с кубиками. */
export const DICE_ROWS = {
  dice: ['bone', 'copy', 'dye:red', 'dye:blue', 'dye:yellow', 'dye:all'],
  kinds: ['wood', 'gold', 'loaded', 'jade', 'nimble', 'iron', 'mirror', 'lead', 'glass', 'ice', 'double', 'snowball', 'marble', 'bellDie', 'painted'],
} as const

/** Плита звезды: поперечник в клетках, как в городе. */
export const PLATE = 0.92
/** Ребро кубика на картинке в клетках. Крупнее, чем на столе: сценка маленькая, а грань должна читаться. */
export const DIE_SIDE = 0.55
