import type { PerLevel, Rarity, Rules, ServiceId } from '../core/types.ts'

/**
 * Основа правил. Амулеты, испытания, здания и ступени прибавляют к ней свои числа.
 * У `departMax` и `visitLimit` 99 значит «без предела».
 */
export const BASE_RULES: Rules = {
  range: 14,
  rerolls: 2,
  launches: 3,
  departMax: 99,
  trayMax: 6,
  hooks: 5,
  picks: 3,
  offerCards: 3,
  shopAmulets: 2,
  shopPrice: 0,
  freeRefreshes: 0,
  roundCoins: 5,
  roundStones: 2,
  roundRange: 1,
  spareCoins: 2,
  tributePct: 0,
  onceLimit: 1,
  visitLimit: 99,
  worthlessPips: 0,
  twinsCanTwin: 0,
  twinsInCombo: 0,
  oneIsSix: 0,
  firstActTwice: 0,
  rowGap: 0,
  paintGain: 0,
  noHelp: 0,
  paleTwins: 0,
  rain: 0,
  hideForecast: 0,
  comboOnce: 0,
  strikeTop: 0,
  immune: 0,
  firm: 0,
  gain: 0,
  comboWeight: 0,
  freeRerolls: 0,
}

/** Числа забега, которые не меняются прибавками. */
export const RUN = {
  startDice: 5,
  startCoins: 4,
  /** Начальных выборов: по зданию от каждой гильдии. */
  startPicks: 2,
  /** Кубики выезжают через столько тактов. */
  departGap: 2,
  /** Больше кубиков на одном запуске не бывает. */
  maxRunners: 60,
  /** Больше мест в лотке не бывает. */
  trayLimit: 8,
  /** Если кубиков стало меньше, в лоток бесплатно ложится костяной. */
  minDice: 3,
  /** Бросок, на котором считается прогноз стройки до первого запуска. */
  sampleRoll: [6, 6, 4, 3, 1],
  skipCoins: 1,
  moveBuildingCoins: 2,
  razeCoins: 1,
  bagOfStones: 5,
} as const

/** Раунды 1–3, 4–6 и 7–9 это три круга сложности: вес редкостей и уровней в предложениях. */
export const RARITY_WEIGHTS: Record<Rarity, PerLevel> = {
  common: [74, 58, 44],
  uncommon: [23, 33, 39],
  rare: [3, 9, 17],
}
export const OFFER_LEVEL_WEIGHTS: readonly [PerLevel, PerLevel, PerLevel] = [
  [100, 0, 0],
  [75, 25, 0],
  [45, 45, 10],
]

/**
 * Как собирается предложение из трёх карт:
 * 1) здание одной из двух гильдий; 2) любое открытое здание; 3) жребий по этим весам.
 */
export const THIRD_CARD_WEIGHTS = { die: 40, piece: 30, stones: 15, building: 15 } as const
/** Здание, которое уже стоит в городе, выпадает чаще, пока не дошло до третьего уровня. */
export const OWNED_WEIGHT = 2

export const PRICES = {
  amulet: { common: 4, uncommon: 6, rare: 8 } satisfies Record<Rarity, number>,
  die: { common: 4, uncommon: 5, rare: 7 } satisfies Record<Rarity, number>,
  decree: 4,
  /** Обновить полки: 1, потом 2, 3 и так далее за одно посещение. */
  refreshShop: 1,
  /** Сменить предложение: 1, потом 2, 3 и так далее за одну стройку. */
  refreshOffers: 1,
  /** Продажа возвращает половину цены, округляя вниз. */
  sellShare: 0.5,
} as const

/** Мастера в лавке. У каждого одна работа за посещение. */
export const SERVICES: Record<ServiceId, {
  name: string; text: string; price: number; priceUp?: number; amount?: number
}> = {
  architect: { name: 'Зодчий', text: 'Поднимает здание на уровень выше.', price: 5, priceUp: 3 },
  engraver: { name: 'Гравёр', text: 'Меняет одну грань: вырезает другие точки или гравирует 10 очков.', price: 3, amount: 10 },
  mason: { name: 'Каменотёс', text: 'Продаёт 4 булыжника.', price: 3, amount: 4 },
  wax: { name: 'Мастер по воску', text: 'Натирает улицу воском: запас хода больше на 1 до конца забега.', price: 4, priceUp: 2, amount: 1 },
  joiner: { name: 'Краснодеревщик', text: 'Добавляет в лоток место для ещё одного кубика. Всего их бывает не больше 8.', price: 6, priceUp: 4, amount: 1 },
  buyer: { name: 'Скупщик', text: 'Забирает один кубик и платит 2 монеты.', price: 0, amount: 2 },
}

/** Свечи в конце забега. */
export const CANDLES = {
  roundWon: 1,
  trialWon: 1,
  runWon: 3,
  /** Первая победа в земле и первая победа на каждой новой ступени. */
  firstWin: 5,
  /** Первый забег приносит не меньше: этого хватает на Дом шулеров. */
  firstRunMin: 4,
} as const
