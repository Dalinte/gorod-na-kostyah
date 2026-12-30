import type { LandId } from '../core/types.ts'

// Как поле ложится на картинку живой сценки. По этим же числам `tools/demoart.ts` снимает модели,
// поэтому дома, дорога и кубики сходятся клетка к клетке.

/** Наклон камеры: почти как на столе. Клетка на картинке ниже, чем шире. */
export const PITCH = 0.95
export const DEEP = Math.sin(PITCH), HIGH = Math.cos(PITCH)

/** Прямоугольник картинки в клетках поля вокруг середины клетки. Вверх это плюс. */
export interface View { l: number; r: number; t: number; b: number }
/** Строки поля с `from` по `to`, ворота и казна по краям. Сверху место крышам и числам. */
const rows = (cols: number, from: number, to: number): View => ({ l: -1.3, r: cols + 0.3, t: (0.5 - from) * DEEP + 0.62, b: -(to + 0.5) * DEEP - 0.06 })
/** Где играют сценку: какие строки поля видны, где стоят ворота и казна, как зовут картинки земли. */
export interface Place { view: View; gate: readonly [x: number, y: number]; treasury: readonly [x: number, y: number]; field: string; gates: string }
/** Почти все сценки идут в Предместье. Земля со своим правилом показывает его у себя. */
export const PLACES: Readonly<Record<string, Place>> = {
  suburb: { view: rows(7, 1, 3), gate: [-1, 2], treasury: [7, 2], field: 'field', gates: 'gates' },
  fair: { view: rows(9, 2, 5), gate: [-1, 4], treasury: [9, 4], field: 'field-fair', gates: 'gates-fair' },
  // Ворота Столицы остались за краем: справа от большой казны нужно место для её дощечки.
  capital: { view: { ...rows(9, 2, 5), l: 0.7, r: 11.4 }, gate: [-1, 4], treasury: [9, 2], field: 'field-capital', gates: 'gates-capital' },
}
export const placeOf = (land: LandId): Place => PLACES[land]!
/** Кусок мостовой и дом вместе с тенью. */
export const SLAB: View = { l: -0.54, r: 0.54, t: 0.58, b: -0.5 }
export const HOUSE: View = { l: -0.66, r: 1.06, t: 1.34, b: -0.54 }
/** Точек на клетку: у поля и дороги, у домов. */
export const FLAT = 144, TALL = 128

/** Куда на картинке попадает точка поля: клетки от левого верхнего угла. */
export const spot = (v: View, x: number, y: number, up = 0) => ({ x: x - v.l, y: v.t + y * DEEP - up * HIGH })
export const wideOf = (v: View) => v.r - v.l
export const tallOf = (v: View) => v.t - v.b

/** Куски мостовой на листе: из каких сторон выходит дорога. */
export const ROADS = ['ew', 'ns', 'es', 'ne', 'nw', 'sw', 'esw', 'new', 'nes', 'nsw', 'nesw', 'over-ew', 'over-ns'] as const
/** Строки листов с кубиками. */
export const DICE_ROWS = {
  dice: ['bone', 'copy', 'dye:red', 'dye:blue', 'dye:yellow', 'dye:all'],
  kinds: ['wood', 'gold', 'loaded', 'jade', 'nimble', 'iron', 'mirror', 'lead', 'glass', 'ice', 'double', 'snowball', 'marble', 'bellDie', 'painted'],
} as const

/** Плита звезды: поперечник в клетках, как в городе. */
export const PLATE = 0.92
/** Карусель Ярмарки: лист кадров, на каждом она повёрнута чуть дальше. */
export const RIDE = { cols: 6, rows: 4, px: 84 }
/** Ребро кубика на картинке в клетках. Крупнее, чем на столе: сценка маленькая, а грань должна читаться. */
export const DIE_SIDE = 0.55
