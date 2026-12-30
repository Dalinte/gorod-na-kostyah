import type { PerLevel, Rarity, Rules, ServiceId } from '../core/types.ts'

/**
 * Основа правил. Амулеты, испытания и дома прибавляют к ней свои числа.
 * У `departMax` и `visitLimit` 99 значит «без предела».
 */
export const BASE_RULES: Rules = {
  range: 14,
  rerolls: 2,
  launches: 3,
  departMax: 99,
  trayMax: 6,
  hooks: 5,
  offerCards: 3,
  shopAmulets: 2,
  shopPrice: 0,
  freeRefreshes: 0,
  roundCoins: 5,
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

/**
 * Звёзды на поле. Каждый раунд они лежат на новых клетках, и кубик, который проехал через звезду, получает `worth` этого раунда.
 * Здание на дороге гнёт её само, а к звезде дорогу ведут руками: без них изгиб рукой ничего не добавлял даже сильному игроку.
 * `reach`: сколько клеток от дороги до каждой звезды, первая близко, вторая подальше. `apart`: сколько между ними.
 */
export const STARS = { worth: [8, 15, 22, 33, 45, 57, 75, 110, 140], reach: [[1, 2], [2, 3]], apart: 3 } as const

/** Числа забега, которые не меняются прибавками. */
export const RUN = {
  startDice: 5,
  startCoins: 4,
  /** Начальных выборов: по дому от каждой гильдии. */
  startPicks: 2,
  /** Кубики выезжают через столько тактов. */
  departGap: 2,
  /** Больше кубиков за один ход не бывает. */
  maxRunners: 60,
  /** Больше мест в лотке не бывает. */
  trayLimit: 8,
  /** Если кубиков стало меньше, в лоток бесплатно ложится костяной. */
  minDice: 3,
  /** Бросок, на котором считается прогноз стройки до первого хода. */
  sampleRoll: [6, 6, 4, 3, 1],
  skipCoins: 1,
  /** Вместо амулета, когда места заняты, а свои уже улучшены. */
  amuletCoins: 6,
  moveBuildingCoins: 2,
  razeCoins: 1,
} as const

/** Раунды 1–3, 4–6 и 7–9 это три круга сложности: вес редкостей и уровней среди карт. */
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
 * Как собираются три карты:
 * 1) дом одной из двух гильдий; 2) любой открытый дом; 3) жребий по этим весам.
 * Деталь дороги нужна Дорожникам, у них её вес вдесятеро больше (`pieceWeight`). Остальные брали каждую седьмую, поэтому к ним она приходит вчетверо реже прежнего.
 */
export const THIRD_CARD_WEIGHTS = { die: 45, piece: 6, building: 25 } as const
/** Дом, который уже стоит в городе, выпадает чаще, пока не дошёл до третьего уровня. */
export const OWNED_WEIGHT = 2

export const PRICES = {
  amulet: { common: 4, uncommon: 6, rare: 8 } satisfies Record<Rarity, number>,
  die: { common: 4, uncommon: 5, rare: 7 } satisfies Record<Rarity, number>,
  decree: 4,
  /** Обновить полки: 1, потом 2, 3 и так далее за одно посещение. */
  refreshShop: 1,
  /** Сменить карты: 1, потом 2, 3 и так далее за одну стройку. */
  refreshOffers: 1,
} as const

/** Мастера в лавке. У каждого одна работа за посещение. */
export const SERVICES: Record<ServiceId, {
  name: string; text: string; price: number; priceUp?: number; amount?: number
}> = {
  architect: { name: 'Зодчий', text: 'Поднимает здание на уровень.', price: 5, priceUp: 3 },
  engraver: { name: 'Гравёр', text: 'Меняет одну грань навсегда.', price: 3, amount: 20 },
  mason: { name: 'Каменотёс', text: 'Кубики проедут дальше.', price: 4, priceUp: 2, amount: 2 },
  joiner: { name: 'Краснодеревщик', text: 'Добавляет пустое место в лоток.', price: 6, priceUp: 4, amount: 1 },
  buyer: { name: 'Скупщик', text: 'Покупает твой кубик.', price: 0, amount: 2 },
}

/**
 * За прилавком двое, каждый раз другие: все мастера рядом с полкой это слишком большой выбор.
 * Числа это вес: Зодчий нужен чаще всех. Скупщика здесь нет: продавать кубик незачем, его помнят только старые сохранения. В первой земле мастера приходят по одному, в этом порядке.
 */
export const COUNTER = { seats: 2, weight: { architect: 3, engraver: 2, mason: 2, joiner: 2 } as Partial<Record<ServiceId, number>>, first: ['architect', 'mason'] as readonly ServiceId[] } as const
/** Сколько незнакомого приходит разом: за ход одно, за раунд не больше двух. Так просил игрок. Считаются вещи среди карт, звёзды на поле и испытание. */
export const FRESH = { turn: 1, round: 2 } as const
/** Кубик, с которого новичок узнаёт, что кубики бывают разные: он лежит среди карт во втором ходу первого своего города, а если раунд собран раньше, во втором ходу второго раунда. */
export const FIRST_DIE = 'jade'

/** Дом, который новичок зажигает первым: пока он не горит, остальные ждут. */
export const FIRST_NODE = 'changers'
/** Свечи в конце забега. */
export const CANDLES = {
  roundWon: 1,
  trialWon: 1,
  runWon: 3,
  /** Первая победа в земле. */
  firstWin: 5,
  /** Первый забег приносит не меньше: этого хватает на Меняльный ряд и ещё на любой дом у площади. */
  firstRunMin: 7,
} as const
