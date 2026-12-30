import type { AmuletId, BuildingId, Cell, DieKindId, LandId, Level, PieceId, Pips } from '../core/types.ts'

/**
 * Живые сценки: маленькое Предместье, где один и тот же предмет ставят сначала плохо, а потом хорошо.
 * Для большинства предметов обстановку выводит из эффектов `src/ui/demoplan.ts`. Здесь те, где нужна рука.
 * Подписи это два противоположных условия, понятных без правил: «Вдали от воды» и «У воды», «Одно касание» и «Три касания».
 * Обе отвечают на один вопрос: где стоит, сколько касаний, какие грани, есть ли вещь.
 * Очки считает ядро. `tests/demo.test.ts` проверяет, что предмет сработал и что умелая попытка принесла больше.
 *
 * Дорога идёт слева направо по второй строке, видны строки с первой по третью. Дома удобнее ставить над дорогой, в первой строке.
 *
 * Своё правило земли показываем на ней самой: `land` ставит её поле, начальную дорогу, кольцо и обе казны. Видны строки со второй по пятую.
 */
export type DemoDie = Pips | { pips: Pips; kind?: DieKindId; engraved?: number; buried?: true }

export interface DemoTry {
  /** Условие этой попытки: одно, два или три слова. */
  say: string
  /** Земля со своим правилом. Обычно сценка идёт в Предместье. */
  land?: LandId
  houses?: readonly (readonly [def: BuildingId, x: number, y: number, level?: Level])[]
  /** Дорога, если она не прямая. */
  street?: readonly Cell[]
  /** Боковая дорога от указателя: он стоит на клетке `from`. */
  side?: { sign: PieceId; from: Cell; cells: readonly Cell[]; into: Cell }
  pieces?: readonly (readonly [def: PieceId, x: number, y: number])[]
  /** Звёзды на поле и сколько очков даёт каждая. Они лежат на траве, пока дорога до них не дотянулась. */
  stars?: readonly (readonly [x: number, y: number, worth: number])[]
  /** Кубики в порядке очереди. */
  dice: readonly DemoDie[]
  /** Следующие ходы: что выпало на тех же кубиках. Дома, дорога и порядок прежние. */
  then?: readonly (readonly Pips[])[]
  amulets?: readonly AmuletId[]
  /** Какой из них улучшен. */
  raised?: AmuletId
  /** Сколько клеток проедет кубик. Обычно хватает с запасом. */
  range?: number
  coins?: number
  graves?: number
  rerollsLeft?: number
  /** Игрок уже перебрасывал. Последний ход раунда. */
  rerolled?: true
  last?: true
}

export interface DemoDef {
  id: string
  /** Что показывает табличка казны: очки, монеты или итог с множителем. */
  shows: 'points' | 'coins' | 'total'
  plain: DemoTry
  smart: DemoTry
}

/** Дорога огибает дом на клетке (3, 1) с трёх сторон. */
export const AROUND: readonly Cell[] = [[0, 2], [1, 2], [1, 1], [2, 1], [2, 2], [3, 2], [4, 2], [4, 1], [5, 1], [5, 2], [6, 2]]
export const STRAIGHT: readonly Cell[] = [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [5, 2], [6, 2]]
/** Дорога по первой строке: нижние две строки свободны под город. */
const OVER: readonly Cell[] = [[0, 2], [0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [6, 2]]
/** Дорога в обход: прямой путь по второй строке остаётся указателю. */
const LOOP: readonly Cell[] = [[0, 2], [1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [5, 2], [6, 2]]

export const DEMOS: readonly DemoDef[] = [
  // ───────── Карточки «Новое» ─────────
  {
    id: 'house', shows: 'points',
    plain: { say: 'Далеко от дороги', houses: [['forge', 2, 3]], street: OVER, dice: [5, 3, 2] },
    smart: { say: 'У дороги', houses: [['forge', 3, 1]], dice: [5, 3, 2] },
  },
  {
    id: 'bend', shows: 'points',
    plain: { say: 'Одно касание', houses: [['forge', 3, 1]], dice: [5, 3, 2] },
    smart: { say: 'Три касания', houses: [['forge', 3, 1]], street: AROUND, dice: [5, 3, 2] },
  },
  {
    // Звезда лежит на том же месте, дорога во второй попытке изогнута к ней. Очков столько, сколько у первой звезды в жизни игрока: он встретит её во втором раунде.
    id: 'star', shows: 'points',
    plain: { say: 'Мимо звезды', stars: [[3, 1, 15]], dice: [5, 3, 2] },
    smart: { say: 'Через звезду', stars: [[3, 1, 15]], street: [[0, 2], [1, 2], [2, 2], [2, 1], [3, 1], [4, 1], [4, 2], [5, 2], [6, 2]], dice: [5, 3, 2] },
  },
  {
    id: 'guilds', shows: 'points',
    plain: { say: 'Одна гильдия', houses: [['forge', 4, 1, 2]], dice: [6, 4] },
    smart: { say: 'Две гильдии', houses: [['mirrorshop', 1, 1, 2], ['forge', 4, 1, 2]], dice: [6, 4] },
  },

  // ───────── Земли со своим правилом ─────────
  {
    // Кузница та же и касание у неё одно. У кольца кубики проедут мимо неё три раза.
    id: 'fair', shows: 'points',
    plain: { say: 'Вдали от кольца', land: 'fair', houses: [['forge', 1, 3]], dice: [5, 3, 2] },
    smart: { say: 'У кольца', land: 'fair', houses: [['forge', 2, 2]], dice: [5, 3, 2] },
  },
  {
    // Четыре шестёрки в обеих попытках одни и те же, точек почти поровну. Вся разница в том, что соберёт большая казна.
    id: 'capital', shows: 'total',
    plain: { say: 'Без стрита', land: 'capital', dice: [6, 6, 6, 6, 5, 5, 4, 1] },
    smart: { say: 'Со стритом', land: 'capital', dice: [6, 6, 6, 6, 5, 4, 3, 2] },
  },

  // ───────── Общие здания ─────────
  {
    id: 'chapel', shows: 'points',
    plain: { say: 'В конце дороги', houses: [['hammer', 3, 1], ['chapel', 5, 1]], dice: [5, 3, 3] },
    smart: { say: 'В начале дороги', houses: [['chapel', 1, 1], ['hammer', 3, 1]], dice: [5, 3, 3] },
  },
  {
    id: 'townhall', shows: 'points',
    plain: { say: 'Маленький город', houses: [['townhall', 3, 2], ['market', 1, 2]], street: OVER, dice: [5, 3, 2] },
    smart: { say: 'Большой город', houses: [['townhall', 3, 2], ['market', 1, 2], ['coalyard', 5, 2], ['bakery', 2, 3], ['garden', 3, 3], ['mirrorshop', 4, 3]], street: OVER, dice: [5, 3, 2] },
  },

  // ───────── Кузнецы ─────────
  {
    id: 'engraver', shows: 'points',
    plain: { say: '6 больше не выпала', houses: [['engraver', 3, 1]], dice: [6, 3, 2], then: [[3, 4, 1]] },
    smart: { say: '6 выпала снова', houses: [['engraver', 3, 1]], dice: [6, 3, 2], then: [[6, 4, 1]] },
  },
  {
    id: 'brander', shows: 'points',
    plain: { say: 'Выпали новые грани', houses: [['brander', 3, 1]], dice: [6, 5, 4], then: [[3, 2, 1]] },
    smart: { say: 'Выпали те же грани', houses: [['brander', 3, 1]], dice: [6, 5, 4], then: [[6, 5, 4]] },
  },

  // ───────── Зеркальщики ─────────
  {
    id: 'mirrorshop', shows: 'points',
    plain: { say: 'В конце дороги', houses: [['forge', 3, 1], ['mirrorshop', 6, 1]], street: AROUND, dice: [6] },
    smart: { say: 'В начале дороги', houses: [['mirrorshop', 0, 1], ['forge', 3, 1]], street: AROUND, dice: [6] },
  },
  {
    id: 'gallery', shows: 'points',
    plain: { say: 'Копий ещё нет', houses: [['gallery', 1, 1], ['mirrorshop', 3, 1, 3]], dice: [5, 4, 3] },
    smart: { say: 'Копии уже едут', houses: [['mirrorshop', 1, 1, 3], ['gallery', 4, 1]], dice: [5, 4, 3] },
  },
  {
    id: 'crooked', shows: 'points',
    plain: { say: 'Одно касание', houses: [['crooked', 3, 1]], dice: [2, 1, 1] },
    smart: { say: 'Три касания', houses: [['crooked', 3, 1]], street: AROUND, dice: [2, 1, 1] },
  },
  {
    id: 'portraitist', shows: 'points',
    plain: { say: 'Шестёрка последняя', houses: [['portraitist', 3, 1]], dice: [5, 1, 6] },
    smart: { say: 'Единица последняя', houses: [['portraitist', 3, 1]], dice: [5, 6, 1] },
  },
  {
    id: 'echo', shows: 'points',
    plain: { say: 'До Кузницы', houses: [['echo', 1, 1], ['forge', 3, 1, 2]], dice: [6, 5, 4, 3] },
    smart: { say: 'После Кузницы', houses: [['forge', 3, 1, 2], ['echo', 5, 1]], dice: [6, 5, 4, 3] },
  },
  {
    id: 'optician', shows: 'points',
    plain: { say: 'В начале дороги', houses: [['mirrorshop', 1, 1, 3], ['optician', 2, 1], ['forge', 4, 1, 2]], dice: [6, 5, 4] },
    smart: { say: 'В конце дороги', houses: [['mirrorshop', 1, 1, 3], ['forge', 3, 1, 2], ['optician', 5, 1]], dice: [6, 5, 4] },
  },
  {
    id: 'hall', shows: 'points',
    plain: { say: 'Далеко от соседа', houses: [['forge', 2, 1, 2], ['hall', 5, 1]], dice: [5, 4, 3, 2] },
    smart: { say: 'Рядом с соседом', houses: [['forge', 2, 1, 2], ['hall', 3, 1]], dice: [5, 4, 3, 2] },
  },
  {
    id: 'factory', shows: 'points',
    plain: { say: 'В начале дороги', houses: [['factory', 0, 1], ['mirrorshop', 2, 1, 3], ['forge', 4, 1, 2]], dice: [6, 5, 4] },
    smart: { say: 'В конце дороги', houses: [['mirrorshop', 1, 1, 3], ['forge', 3, 1, 2], ['factory', 5, 1]], dice: [6, 5, 4] },
  },

  // ───────── Шулеры ─────────
  {
    id: 'gambling', shows: 'points',
    plain: { say: 'Без перебросов', houses: [['gambling', 3, 1]], street: AROUND, dice: [5, 3, 2], rerollsLeft: 0 },
    smart: { say: 'Три переброса', houses: [['gambling', 3, 1]], street: AROUND, dice: [5, 3, 2], rerollsLeft: 3 },
  },
  {
    id: 'grinder', shows: 'points',
    plain: { say: 'После Притона', houses: [['den', 3, 1], ['grinder', 5, 1]], dice: [2, 2, 1] },
    smart: { say: 'Перед Притоном', houses: [['grinder', 1, 1], ['den', 3, 1]], dice: [2, 2, 1] },
  },
  {
    id: 'pawnshop', shows: 'points',
    plain: { say: 'В конце дороги', houses: [['forge', 3, 1, 2], ['pawnshop', 5, 1]], dice: [6, 5, 4] },
    smart: { say: 'В начале дороги', houses: [['pawnshop', 1, 1], ['forge', 3, 1, 2]], dice: [4, 5, 6] },
  },
  {
    id: 'filer', shows: 'points',
    plain: { say: '1 больше не выпала', houses: [['filer', 3, 1]], dice: [6, 3, 2], then: [[3, 4, 2]] },
    smart: { say: '1 выпала снова', houses: [['filer', 3, 1]], dice: [6, 3, 2], then: [[1, 4, 2]] },
  },
  {
    id: 'snakeeyes', shows: 'total',
    plain: { say: 'Другие грани', houses: [['forge', 1, 1, 2], ['snakeeyes', 4, 1]], dice: [6, 5, 4] },
    smart: { say: 'Единицы', houses: [['forge', 1, 1, 2], ['snakeeyes', 4, 1]], dice: [1, 1, 1] },
  },
  {
    id: 'jester', shows: 'total',
    plain: { say: 'Без единицы', houses: [['jester', 3, 1]], dice: [6, 6, 3] },
    smart: { say: 'С единицей', houses: [['jester', 3, 1]], dice: [6, 6, 1] },
  },

  // ───────── Дорожники ─────────
  {
    id: 'stable', shows: 'points',
    plain: { say: 'В конце дороги', houses: [['forge', 3, 1], ['stable', 6, 1]], street: AROUND, dice: [5, 3, 2], range: 8 },
    smart: { say: 'В начале дороги', houses: [['stable', 0, 1], ['forge', 3, 1]], street: AROUND, dice: [5, 3, 2], range: 8 },
  },
  {
    id: 'milestone', shows: 'points',
    plain: { say: 'В начале дороги', houses: [['milestone', 0, 1], ['forge', 3, 1]], street: AROUND, dice: [5, 3, 2] },
    smart: { say: 'В конце дороги', houses: [['forge', 3, 1], ['milestone', 6, 1]], street: AROUND, dice: [5, 3, 2] },
  },
  {
    id: 'post', shows: 'points',
    plain: { say: 'В конце дороги', houses: [['post', 5, 1]], dice: [5, 3, 2], range: 14 },
    smart: { say: 'В начале дороги', houses: [['post', 1, 1]], dice: [5, 3, 2], range: 14 },
  },
  {
    id: 'inn', shows: 'points',
    plain: { say: 'В начале дороги', houses: [['inn', 0, 1], ['forge', 3, 1]], street: AROUND, dice: [5, 3, 2], range: 11 },
    smart: { say: 'В конце дороги', houses: [['forge', 3, 1], ['inn', 6, 1]], street: AROUND, dice: [5, 3, 2], range: 11 },
  },
  {
    id: 'turntable', shows: 'points',
    plain: { say: 'До Кузницы', houses: [['turntable', 0, 1], ['forge', 3, 1, 2]], street: AROUND, dice: [5, 3, 2] },
    smart: { say: 'После Кузницы', houses: [['forge', 3, 1, 2], ['turntable', 6, 1]], street: AROUND, dice: [5, 3, 2] },
  },

  // ───────── Красильщики ─────────
  {
    id: 'redDye', shows: 'total',
    plain: { say: 'Два красных', houses: [['redDye', 3, 1]], dice: [6, 5] },
    smart: { say: 'Три красных', houses: [['redDye', 3, 1]], dice: [6, 5, 4] },
  },
  {
    id: 'blueDye', shows: 'total',
    plain: { say: 'Два синих', houses: [['blueDye', 3, 1]], dice: [6, 5] },
    smart: { say: 'Три синих', houses: [['blueDye', 3, 1]], dice: [6, 5, 4] },
  },
  {
    id: 'yellowDye', shows: 'total',
    plain: { say: 'Два жёлтых', houses: [['yellowDye', 3, 1]], dice: [6, 5] },
    smart: { say: 'Три жёлтых', houses: [['yellowDye', 3, 1]], dice: [6, 5, 4] },
  },
  {
    id: 'dryer', shows: 'points',
    plain: { say: 'До красильни', houses: [['dryer', 3, 1], ['redDye', 6, 1]], street: AROUND, dice: [5, 3, 2] },
    smart: { say: 'После красильни', houses: [['redDye', 0, 1], ['dryer', 3, 1]], street: AROUND, dice: [5, 3, 2] },
  },
  {
    id: 'palette', shows: 'points',
    plain: { say: 'Одна краска', houses: [['redDye', 1, 1], ['palette', 5, 1]], dice: [5, 3, 2] },
    smart: { say: 'Две краски', houses: [['redDye', 1, 1], ['blueDye', 3, 1], ['palette', 5, 1]], dice: [5, 3, 2] },
  },
  {
    id: 'pattern', shows: 'points',
    plain: { say: 'До красильни', houses: [['pattern', 1, 1], ['redDye', 4, 1]], dice: [5, 3, 2] },
    smart: { say: 'После красильни', houses: [['redDye', 1, 1], ['pattern', 4, 1]], dice: [5, 3, 2] },
  },
  {
    id: 'signpainter', shows: 'total',
    plain: { say: 'Крашеный последний', houses: [['signpainter', 3, 1]], dice: [5, 4, { kind: 'painted', pips: 6 }] },
    smart: { say: 'Крашеный первый', houses: [['signpainter', 3, 1]], dice: [{ kind: 'painted', pips: 6 }, 5, 4] },
  },
  {
    id: 'rainbowHouse', shows: 'total',
    plain: { say: 'Два кубика', houses: [['rainbowHouse', 3, 1]], dice: [6, 5] },
    smart: { say: 'Три кубика', houses: [['rainbowHouse', 3, 1]], dice: [6, 5, 4] },
  },
  {
    id: 'tapestry', shows: 'total',
    plain: { say: 'Одно касание', houses: [['redDye', 1, 1], ['tapestry', 3, 1]], dice: [5, 3, 2] },
    smart: { say: 'Три касания', houses: [['redDye', 0, 1], ['tapestry', 3, 1]], street: AROUND, dice: [5, 3, 2] },
  },

  // ───────── Монахи ─────────
  {
    id: 'oratory', shows: 'points',
    plain: { say: 'В конце дороги', houses: [['candleshop', 3, 1], ['oratory', 5, 1]], dice: [5, 5, 6] },
    smart: { say: 'В начале дороги', houses: [['oratory', 1, 1], ['candleshop', 3, 1]], dice: [5, 5, 6] },
  },
  {
    id: 'hermitage', shows: 'points',
    plain: { say: 'В конце дороги', houses: [['forge', 3, 1], ['hermitage', 6, 1]], street: AROUND, dice: [5, 3, 2] },
    smart: { say: 'В начале дороги', houses: [['hermitage', 0, 1], ['forge', 3, 1]], street: AROUND, dice: [5, 3, 2] },
  },
  {
    id: 'altar', shows: 'total',
    plain: { say: 'В начале дороги', houses: [['altar', 0, 1], ['forge', 3, 1, 2]], street: AROUND, dice: [6, 5, 4] },
    smart: { say: 'В конце дороги', houses: [['forge', 3, 1, 2], ['altar', 6, 1]], street: AROUND, dice: [6, 5, 4] },
  },
  {
    id: 'vespers', shows: 'points',
    plain: { say: 'Шестёрка последняя', houses: [['vespers', 3, 1]], dice: [3, 2, 6] },
    smart: { say: 'Шестёрка первая', houses: [['vespers', 3, 1]], dice: [6, 3, 2] },
  },
  {
    id: 'vow', shows: 'points',
    plain: { say: 'После переброса', houses: [['vow', 3, 1]], dice: [5, 3, 2], rerolled: true },
    smart: { say: 'Без переброса', houses: [['vow', 3, 1]], dice: [5, 3, 2] },
  },
  {
    id: 'reliquary', shows: 'points',
    plain: { say: 'В конце дороги', houses: [['candleshop', 3, 1], ['reliquary', 5, 1]], dice: [4, 3, 2] },
    smart: { say: 'В начале дороги', houses: [['reliquary', 1, 1], ['candleshop', 3, 1]], dice: [4, 3, 2] },
  },

  // ───────── Стеклодувы ─────────
  {
    id: 'glassworks', shows: 'points',
    plain: { say: 'В начале дороги', houses: [['glassworks', 0, 1], ['forge', 3, 1], ['bakery', 3, 3], ['forge', 4, 3], ['forge', 6, 1]], street: AROUND, dice: [6, 4] },
    smart: { say: 'В конце дороги', houses: [['forge', 0, 1], ['forge', 3, 1], ['bakery', 3, 3], ['forge', 4, 3], ['glassworks', 6, 1]], street: AROUND, dice: [6, 4] },
  },
  {
    id: 'annealer', shows: 'points',
    plain: { say: 'До Стеклодувни', houses: [['annealer', 3, 1], ['glassworks', 6, 1, 2]], street: AROUND, dice: [5, 3, 2] },
    smart: { say: 'После Стеклодувни', houses: [['glassworks', 0, 1, 2], ['annealer', 3, 1]], street: AROUND, dice: [5, 3, 2] },
  },
  {
    id: 'shardshop', shows: 'coins',
    plain: { say: 'Без стекла', houses: [['shardshop', 3, 1]], dice: [5, 3, 2] },
    smart: { say: 'Со стеклом', houses: [['shardshop', 3, 1]], dice: [{ kind: 'glass', pips: 5 }, 3, 2] },
  },
  {
    id: 'bottlery', shows: 'points',
    plain: { say: 'В начале дороги', houses: [['bottlery', 0, 1], ['forge', 3, 1], ['forge', 6, 1]], street: AROUND, dice: [5, 3, 2] },
    smart: { say: 'В конце дороги', houses: [['forge', 0, 1], ['forge', 3, 1], ['bottlery', 6, 1]], street: AROUND, dice: [5, 3, 2] },
  },
  {
    id: 'chandelier', shows: 'points',
    plain: { say: 'Стекло последнее', houses: [['chandelier', 3, 1]], dice: [4, 3, { kind: 'glass', pips: 6 }] },
    smart: { say: 'Стекло первое', houses: [['chandelier', 3, 1]], dice: [{ kind: 'glass', pips: 6 }, 4, 3] },
  },
  {
    id: 'stainedglass', shows: 'points',
    plain: { say: 'Стекло последнее', houses: [['stainedglass', 5, 1]], dice: [4, 3, { kind: 'glass', pips: 6 }] },
    smart: { say: 'Стекло первое', houses: [['stainedglass', 5, 1]], dice: [{ kind: 'glass', pips: 6 }, 4, 3] },
  },
  {
    id: 'bellows', shows: 'points',
    plain: { say: 'Без Мехов', houses: [['forge', 0, 1], ['forge', 3, 1], ['forge', 6, 1]], street: AROUND, dice: [{ kind: 'glass', pips: 6 }, 3] },
    smart: { say: 'С Мехами', houses: [['forge', 0, 1], ['forge', 3, 1], ['forge', 6, 1], ['bellows', 3, 3]], street: AROUND, dice: [{ kind: 'glass', pips: 6 }, 3] },
  },
  {
    id: 'crystalPalace', shows: 'points',
    plain: { say: 'Без Дворца', houses: [['forge', 1, 1, 2]], dice: [{ kind: 'glass', pips: 6 }, { kind: 'glass', pips: 4 }] },
    smart: { say: 'С Дворцом', houses: [['forge', 1, 1, 2], ['crystalPalace', 4, 1]], dice: [{ kind: 'glass', pips: 6 }, { kind: 'glass', pips: 4 }] },
  },
  {
    id: 'kaleidoscope', shows: 'points',
    plain: { say: 'Без Калейдоскопа', houses: [['forge', 0, 1], ['forge', 3, 1], ['forge', 6, 1]], street: AROUND, dice: [{ kind: 'glass', pips: 6 }, 3] },
    smart: { say: 'С Калейдоскопом', houses: [['forge', 0, 1], ['forge', 3, 1], ['forge', 6, 1], ['kaleidoscope', 3, 3]], street: AROUND, dice: [{ kind: 'glass', pips: 6 }, 3] },
  },

  // ───────── Могильщики ─────────
  {
    id: 'graveyard', shows: 'points',
    plain: { say: '6 больше не выпала', houses: [['graveyard', 4, 1]], dice: [5, 3, 6], then: [[4, 2, 3]] },
    smart: { say: '6 выпала снова', houses: [['graveyard', 4, 1]], dice: [5, 3, 6], then: [[4, 2, 6]] },
  },
  {
    id: 'gravedigger', shows: 'points',
    plain: { say: 'Без могил', houses: [['gravedigger', 3, 1]], street: AROUND, dice: [5, 3, 2] },
    smart: { say: 'Восемь могил', houses: [['gravedigger', 3, 1]], street: AROUND, dice: [5, 3, 2], graves: 8 },
  },
  {
    id: 'coffinmaker', shows: 'coins',
    plain: { say: 'Без Погоста', houses: [['coffinmaker', 2, 1]], dice: [5, 3, 2] },
    smart: { say: 'С Погостом', houses: [['coffinmaker', 2, 1], ['graveyard', 4, 1]], dice: [5, 3, 2] },
  },
  {
    id: 'crypt', shows: 'total',
    plain: { say: 'Без Погоста', houses: [['crypt', 2, 1]], dice: [5, 3, 2] },
    smart: { say: 'С Погостом', houses: [['crypt', 2, 1], ['graveyard', 4, 1]], dice: [5, 3, 2] },
  },
  {
    id: 'bonecarver', shows: 'points',
    plain: { say: 'Шестёрка последняя', houses: [['bonecarver', 3, 1]], dice: [3, 1, 6] },
    smart: { say: 'Единица последняя', houses: [['bonecarver', 3, 1]], dice: [3, 6, 1] },
  },
  {
    id: 'chapelOfRest', shows: 'points',
    plain: { say: 'Обычные кубики', houses: [['chapelOfRest', 3, 1]], dice: [5, 3, 2] },
    smart: { say: 'Кубики из могилы', houses: [['chapelOfRest', 3, 1]], dice: [{ pips: 5, buried: true }, { pips: 3, buried: true }, { pips: 2, buried: true }] },
  },
  {
    id: 'mausoleum', shows: 'total',
    plain: { say: 'Мало могил', houses: [['mausoleum', 3, 1]], dice: [5, 3, 2], graves: 4 },
    smart: { say: 'Много могил', houses: [['mausoleum', 3, 1]], dice: [5, 3, 2], graves: 20 },
  },
  {
    id: 'hearse', shows: 'points',
    plain: { say: 'Без Погоста', houses: [['forge', 1, 1, 2], ['hearse', 3, 1]], dice: [5, 3, 6] },
    smart: { say: 'С Погостом', houses: [['forge', 1, 1, 2], ['hearse', 3, 1], ['graveyard', 5, 1]], dice: [5, 3, 6] },
  },

  // ───────── Кубики ─────────
  {
    id: 'loaded', shows: 'total',
    plain: { say: 'Костяные', houses: [['forge', 3, 1]], dice: [4, 2, 5] },
    smart: { say: 'Подпиленные', houses: [['forge', 3, 1]], dice: [{ kind: 'loaded', pips: 6 }, { kind: 'loaded', pips: 6 }, { kind: 'loaded', pips: 6 }] },
  },
  {
    id: 'nimble', shows: 'total',
    plain: { say: 'Без переброса', houses: [['forge', 3, 1]], dice: [5, 5, { kind: 'nimble', pips: 2 }] },
    smart: { say: 'С перебросом', houses: [['forge', 3, 1]], dice: [5, 5, { kind: 'nimble', pips: 5 }] },
  },
  {
    id: 'mirror', shows: 'total',
    plain: { say: 'До шестёрки', houses: [['forge', 3, 1]], dice: [{ kind: 'mirror', pips: 3 }, { kind: 'mirror', pips: 2 }, 6] },
    smart: { say: 'После шестёрки', houses: [['forge', 3, 1]], dice: [6, { kind: 'mirror', pips: 3 }, { kind: 'mirror', pips: 2 }] },
  },
  {
    id: 'double', shows: 'total',
    plain: { say: 'Без Сросшегося', houses: [['forge', 3, 1]], dice: [5, 5, 2] },
    smart: { say: 'Со Сросшимся', houses: [['forge', 3, 1]], dice: [{ kind: 'double', pips: 5 }, 5, 2] },
  },

  // ───────── Детали дороги ─────────
  {
    id: 'ramp', shows: 'points',
    plain: { say: 'Без Горки', houses: [['forge', 3, 1]], street: AROUND, dice: [5, 3, 2], range: 9 },
    smart: { say: 'С Горкой', houses: [['forge', 3, 1]], street: AROUND, pieces: [['ramp', 1, 2]], dice: [5, 3, 2], range: 9 },
  },
  {
    id: 'signLoop', shows: 'points',
    plain: { say: 'Прямо', houses: [['forge', 3, 3]], dice: [5, 3], range: 32 },
    smart: { say: 'По кругу', houses: [['forge', 3, 3]], side: { sign: 'signLoop', from: [4, 2], cells: [[4, 1], [3, 1], [2, 1]], into: [2, 2] }, dice: [5, 3], range: 32 },
  },
  {
    id: 'signEven', shows: 'points',
    plain: { say: 'Без указателя', houses: [['bakery', 3, 3]], street: LOOP, dice: [6, 3, 2] },
    smart: { say: 'С указателем', houses: [['bakery', 3, 3]], street: LOOP, side: { sign: 'signEven', from: [1, 2], cells: [[2, 2], [3, 2], [4, 2]], into: [5, 2] }, dice: [6, 3, 2] },
  },
  {
    id: 'signSmall', shows: 'points',
    plain: { say: 'Без указателя', houses: [['junkshop', 3, 3]], street: LOOP, dice: [6, 3, 2] },
    smart: { say: 'С указателем', houses: [['junkshop', 3, 3]], street: LOOP, side: { sign: 'signSmall', from: [1, 2], cells: [[2, 2], [3, 2], [4, 2]], into: [5, 2] }, dice: [6, 3, 2] },
  },
  {
    id: 'signTurns', shows: 'points',
    plain: { say: 'Без указателя', houses: [['forge', 3, 3, 2]], street: LOOP, dice: [6, 5, 3, 2] },
    smart: { say: 'С указателем', houses: [['forge', 3, 3, 2]], street: LOOP, side: { sign: 'signTurns', from: [1, 2], cells: [[2, 2], [3, 2], [4, 2]], into: [5, 2] }, dice: [6, 5, 3, 2] },
  },
  {
    id: 'bridge', shows: 'points',
    plain: { say: 'Без моста', houses: [['forge', 5, 1]], dice: [5, 3, 2] },
    smart: { say: 'По мосту', houses: [['forge', 5, 2]], street: [[0, 2], [1, 2], [2, 2], [3, 2], [4, 2], [4, 3], [5, 3], [6, 3], [6, 2]], pieces: [['bridge', 5, 3]], dice: [5, 3, 2] },
  },

  // ───────── Амулеты ─────────
  {
    id: 'feather', shows: 'points',
    plain: { say: 'Без Пера', houses: [['forge', 3, 1]], street: AROUND, dice: [5, 3, 2], range: 9 },
    smart: { say: 'С Пером', houses: [['forge', 3, 1]], street: AROUND, dice: [5, 3, 2], range: 9, amulets: ['feather'] },
  },
  {
    id: 'rabbitFoot', shows: 'total',
    plain: { say: 'Два переброса', houses: [['forge', 3, 1]], dice: [5, 5, 2] },
    smart: { say: 'Три переброса', houses: [['forge', 3, 1]], dice: [5, 5, 5], amulets: ['rabbitFoot'] },
  },
  {
    id: 'cherries', shows: 'total',
    plain: { say: 'Без Вишен', houses: [['forge', 3, 1]], dice: [5, 5, 5] },
    smart: { say: 'С Вишнями', houses: [['forge', 3, 1]], dice: [5, 5, 5], amulets: ['cherries'] },
  },
  {
    id: 'ropeLadder', shows: 'total',
    plain: { say: 'Без Лестницы', houses: [['forge', 3, 1]], dice: [2, 3, 4, 5] },
    smart: { say: 'С Лестницей', houses: [['forge', 3, 1]], dice: [2, 3, 4, 5], amulets: ['ropeLadder'] },
  },
  {
    id: 'merchantSeal', shows: 'points',
    plain: { say: 'Без Печати', houses: [['market', 3, 1, 2]], street: AROUND, dice: [5, 3, 2] },
    smart: { say: 'С Печатью', houses: [['market', 3, 1, 2]], street: AROUND, dice: [5, 3, 2], amulets: ['merchantSeal'] },
  },
  {
    id: 'compass', shows: 'points',
    plain: { say: 'Без поворотов', houses: [['forge', 3, 1]], dice: [5, 3, 2], amulets: ['compass'] },
    smart: { say: 'С поворотами', houses: [['forge', 3, 1]], street: AROUND, dice: [5, 3, 2], amulets: ['compass'] },
  },
  {
    id: 'acorn', shows: 'points',
    plain: { say: 'Без Жёлудя', houses: [['forge', 3, 1]], dice: [5, 3, 2], then: [[4, 3, 1], [6, 2, 1]] },
    smart: { say: 'С Жёлудем', houses: [['forge', 3, 1]], dice: [5, 3, 2], then: [[4, 3, 1], [6, 2, 1]], amulets: ['acorn'] },
  },
  {
    id: 'handMirror', shows: 'points',
    plain: { say: 'Без Зеркальца', houses: [['mirrorshop', 1, 1], ['forge', 4, 1]], dice: [6, 4] },
    smart: { say: 'С Зеркальцем', houses: [['mirrorshop', 1, 1], ['forge', 4, 1]], dice: [6, 4], amulets: ['handMirror'] },
  },
  {
    id: 'cork', shows: 'points',
    plain: { say: 'Без Пробки', houses: [['forge', 3, 1]], street: AROUND, dice: [5, 3, 2], range: 7 },
    smart: { say: 'С Пробкой', houses: [['forge', 3, 1]], street: AROUND, dice: [5, 3, 2], range: 7, amulets: ['cork'] },
  },
  {
    id: 'shortBoot', shows: 'total',
    plain: { say: 'Без Сапога', houses: [['forge', 3, 1]], dice: [5, 5, 5] },
    smart: { say: 'С Сапогом', houses: [['forge', 3, 1]], dice: [5, 5, 5], amulets: ['shortBoot'] },
  },
  {
    id: 'candleEnd', shows: 'total',
    plain: { say: 'Без Огарка', houses: [['forge', 3, 1]], dice: [5, 5, 5], last: true },
    smart: { say: 'С Огарком', houses: [['forge', 3, 1]], dice: [5, 5, 5], last: true, amulets: ['candleEnd'] },
  },
  {
    id: 'piggy', shows: 'points',
    plain: { say: 'Две монеты', houses: [['forge', 3, 1]], dice: [5, 3, 2], coins: 2, amulets: ['piggy'] },
    smart: { say: 'Десять монет', houses: [['forge', 3, 1]], dice: [5, 3, 2], coins: 10, amulets: ['piggy'] },
  },
  {
    id: 'peacock', shows: 'total',
    plain: { say: 'Один вид', houses: [['forge', 3, 1]], dice: [5, 3, 2, 6], amulets: ['peacock'] },
    smart: { say: 'Четыре вида', houses: [['forge', 3, 1]], dice: [5, { kind: 'gold', pips: 3 }, { kind: 'jade', pips: 2 }, { kind: 'marble', pips: 6 }], amulets: ['peacock'] },
  },
  {
    id: 'mirrorKey', shows: 'points',
    plain: { say: 'Без Ключа', houses: [['forge', 3, 1]], street: AROUND, dice: [6, 4] },
    smart: { say: 'С Ключом', houses: [['forge', 3, 1]], street: AROUND, dice: [6, 4], amulets: ['mirrorKey'] },
  },
  {
    id: 'skeletonKey', shows: 'points',
    plain: { say: 'Без Отмычки', houses: [['chapel', 3, 1], ['hammer', 6, 1]], street: AROUND, dice: [4, 3, 2] },
    smart: { say: 'С Отмычкой', houses: [['chapel', 3, 1], ['hammer', 6, 1]], street: AROUND, dice: [4, 3, 2], amulets: ['skeletonKey'] },
  },
  {
    id: 'jesterCap', shows: 'total',
    plain: { say: 'Без Колпака', houses: [['forge', 3, 1]], dice: [6, 1, 6] },
    smart: { say: 'С Колпаком', houses: [['forge', 3, 1]], dice: [6, 1, 6], amulets: ['jesterCap'] },
  },
  {
    id: 'crookedCrown', shows: 'total',
    plain: { say: 'Без Короны', houses: [['mirrorshop', 1, 1], ['forge', 4, 1]], dice: [5, 5, 3] },
    smart: { say: 'С Короной', houses: [['mirrorshop', 1, 1], ['forge', 4, 1]], dice: [5, 5, 3], amulets: ['crookedCrown'] },
  },
  {
    id: 'brush', shows: 'points',
    plain: { say: 'Без Кисточки', houses: [['redDye', 3, 1]], dice: [5, 3, 2] },
    smart: { say: 'С Кисточкой', houses: [['redDye', 3, 1]], dice: [5, 3, 2], amulets: ['brush'] },
  },
  {
    id: 'censer', shows: 'points',
    plain: { say: 'Без шестёрок', houses: [['forge', 3, 1]], dice: [5, 3, 2], amulets: ['censer'] },
    smart: { say: 'Три шестёрки', houses: [['forge', 3, 1]], dice: [6, 6, 6], amulets: ['censer'] },
  },
  {
    id: 'glassEye', shows: 'total',
    plain: { say: 'Без Глаза', houses: [['forge', 3, 1]], dice: [{ kind: 'glass', pips: 5 }, { kind: 'glass', pips: 3 }] },
    smart: { say: 'С Глазом', houses: [['forge', 3, 1]], dice: [{ kind: 'glass', pips: 5 }, { kind: 'glass', pips: 3 }], amulets: ['glassEye'] },
  },
  {
    id: 'shovel', shows: 'coins',
    plain: { say: 'Без Лопатки', houses: [['graveyard', 4, 1]], dice: [5, 3, 2] },
    smart: { say: 'С Лопаткой', houses: [['graveyard', 4, 1]], dice: [5, 3, 2], amulets: ['shovel'] },
  },
  {
    id: 'ribbon', shows: 'total',
    plain: { say: 'Без Ленты', houses: [['redDye', 3, 1]], dice: [6, 5, 4] },
    smart: { say: 'С Лентой', houses: [['redDye', 3, 1]], dice: [6, 5, 4], amulets: ['ribbon'] },
  },
  {
    id: 'skull', shows: 'total',
    plain: { say: 'Мало могил', houses: [['forge', 3, 1]], dice: [5, 3, 2], graves: 2, amulets: ['skull'] },
    smart: { say: 'Много могил', houses: [['forge', 3, 1]], dice: [5, 3, 2], graves: 9, amulets: ['skull'] },
  },
  {
    id: 'raven', shows: 'points',
    plain: { say: 'Обычные кубики', houses: [['forge', 3, 1]], dice: [5, 3, 2], amulets: ['raven'] },
    smart: { say: 'Кубики из могилы', houses: [['forge', 3, 1]], dice: [{ pips: 5, buried: true }, { pips: 3, buried: true }, { pips: 2, buried: true }], amulets: ['raven'] },
  },
  {
    id: 'tambourine', shows: 'total',
    plain: { say: 'Без Бубна', houses: [['forge', 0, 1], ['forge', 3, 1], ['forge', 6, 1]], street: AROUND, dice: [6, 5, 3, 2] },
    smart: { say: 'С Бубном', houses: [['forge', 0, 1], ['forge', 3, 1], ['forge', 6, 1]], street: AROUND, dice: [6, 5, 3, 2], amulets: ['tambourine'] },
  },
  {
    id: 'comb', shows: 'total',
    plain: { say: 'Без Гребня', houses: [['forge', 3, 1]], dice: [2, 3, 5, 6] },
    smart: { say: 'С Гребнем', houses: [['forge', 3, 1]], dice: [2, 3, 5, 6], amulets: ['comb'] },
  },
]
