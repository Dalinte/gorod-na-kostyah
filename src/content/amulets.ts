import type { AmuletDef, Effect } from '../core/types.ts'

/** Число или фраза обычного амулета и улучшенного. Выше улучшить нельзя, третье место в таблице повторяет второе. */
const up = <T>(plain: T, better: T) => [plain, better, better] as const
/**
 * Амулет, который меняет правило, числом не вырастить: второй переброс или лишние копии прибавляли ходу до 20%, а остальные улучшения около 8%.
 * Поэтому такому амулету улучшение добавляет множитель, а само правило остаётся прежним.
 */
const GILD = up(0, 3)
const gild: Effect = { on: 'score', do: { op: 'mult', add: 'c' } }

/**
 * Амулеты первой волны. При подсчёте срабатывают слева направо.
 * Улучшают амулет один раз, когда новому места нет. Одно улучшение прибавляет ходу примерно 8%, замер в `docs/BALANCE.md`.
 */
export const AMULETS: readonly AmuletDef[] = [
  // ───────── Обычные ─────────
  {
    id: 'horseshoe', name: 'Подкова', rarity: 'common', num: { a: up(1, 4) },
    effects: [{ on: 'score', do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает [[mult|множитель]].',
  },
  {
    id: 'whistle', name: 'Свисток', rarity: 'common', num: { a: up(25, 90) },
    effects: [{ on: 'depart', if: { order: 'first' }, do: { op: 'points', add: 'a' } }],
    text: 'Усиливает [[first|первый кубик]].',
  },
  {
    id: 'feather', name: 'Перо', rarity: 'common', num: { a: up(2, 4) },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'range', add: 'a' } }],
    text: 'Кубики проедут дальше.',
  },
  {
    id: 'rabbitFoot', name: 'Заячья лапка', rarity: 'common', num: { a: 1, c: GILD },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'rerolls', add: 'a' } }, gild],
    text: up('Даёт ещё один переброс.', 'Даёт ещё один переброс и увеличивает множитель.'),
  },
  {
    id: 'cherries', name: 'Вишни', rarity: 'common', num: { a: up(3, 6) },
    // И Фулл-хаус, и Каре: пока вишни усиливали один Сет, четыре одинаковых оказывались хуже трёх.
    effects: [{ on: 'score', if: { combo: ['three', 'house', 'four', 'five', 'six', 'seven', 'eight', 'snakes'] }, do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает множитель, если одинаковых три или больше.',
  },
  {
    id: 'ropeLadder', name: 'Верёвочная лестница', rarity: 'common', num: { a: up(3, 7) },
    effects: [{ on: 'score', if: { combo: ['shortRun', 'longRun', 'stairs'] }, do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает множитель любого стрита.',
  },
  {
    id: 'merchantSeal', name: 'Купеческая печать', rarity: 'common', num: { a: up(30, 70) },
    effects: [{ on: 'act', if: { tag: 'trade' }, do: { op: 'sum', add: 'a' } }],
    text: '[[trade|Торговые]] здания приносят ещё и очки.',
  },
  {
    id: 'compass', name: 'Компас', rarity: 'common', num: { a: up(1, 3) },
    effects: [{ on: 'turn', do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки на каждом повороте.',
  },
  {
    id: 'purse', name: 'Кошель', rarity: 'common', num: { a: up(5, 4), b: up(4, 6) },
    effects: [{ on: 'roundEnd', do: { op: 'coins', add: { per: 'coins', each: 'a', max: 'b' } } }],
    text: 'После раунда даёт монету за каждые {a}. Максимум {b}.',
  },
  {
    id: 'acorn', name: 'Жёлудь', rarity: 'common', num: { a: up(15, 35) },
    effects: [
      { on: 'launchEnd', do: { op: 'charge', add: 'a' } },
      { on: 'score', do: { op: 'sum', add: { per: 'charge' } } },
    ],
    text: 'Растёт с каждым ходом.',
  },

  // ───────── Редкие ─────────
  {
    id: 'handMirror', name: 'Карманное зеркальце', rarity: 'uncommon', num: { a: up(50, 110) },
    effects: [{ on: 'twin', do: { op: 'points', add: 'a' } }],
    text: 'Усиливает каждую новую [[copy|копию]].',
  },
  {
    id: 'flint', name: 'Огниво', rarity: 'uncommon', num: { a: up(2, 3) },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'firstActTwice', add: 'a' } }],
    text: up('Первая работа каждого здания за ход утраивается.', 'Первая работа здания за ход повторяется четырежды.'),
  },
  {
    id: 'ember', name: 'Уголёк', rarity: 'uncommon', num: { a: up(11, 20) },
    effects: [{ on: 'always', to: 'city', do: { op: 'boost', add: 'a', tag: 'fire' } }],
    text: 'Усиливает здания с [[fire|огнём]].',
  },
  {
    id: 'cork', name: 'Пробка', rarity: 'uncommon', num: { a: up(2, 3) },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'range', add: 'a' } },
      { on: 'stall', do: { op: 'sum', add: { per: 'points', times: 'a' } } },
    ],
    text: up('Кто [[stall|не доехал]], приносит вдвое больше.', 'Кто [[stall|не доехал]], приносит втрое больше.'),
  },
  {
    id: 'twine', name: 'Клубок', rarity: 'uncommon', num: { a: up(5, 3) },
    effects: [{ on: 'score', do: { op: 'mult', add: { per: 'streetCells', each: 'a' } } }],
    text: 'Каждые {a:клетка|клетки|клеток} дороги увеличивают множитель на 1.',
  },
  {
    // Начальную дорогу Реки и Холма он награждал даром, поэтому прибавка небольшая, а один изгиб разрешён. В Гавани две дороги вместе не короче 18 клеток.
    id: 'shortBoot', name: 'Стоптанный сапог', rarity: 'uncommon', num: { a: up(1.5, 1.7) }, useless: ['harbor', 'fair'],
    effects: [{ on: 'score', if: { maxStreet: 14 }, do: { op: 'mult', mul: 'a' } }],
    text: 'Увеличивает множитель на короткой дороге.',
  },
  {
    id: 'wolfTooth', name: 'Волчий клык', rarity: 'uncommon', num: { a: up(2, 2.3) },
    effects: [{ on: 'score', if: { maxArrived: 5 }, do: { op: 'mult', mul: 'a' } }],
    text: 'Умножает множитель, если доехало мало кубиков.',
  },
  {
    id: 'sleighBells', name: 'Бубенцы', rarity: 'uncommon', num: { a: up(3, 2), b: up(7, 12) },
    effects: [{ on: 'score', do: { op: 'mult', add: { per: 'arrived', each: 'a', max: 'b' } } }],
    text: 'Каждый {a}-й доехавший кубик увеличивает множитель на 1. Максимум +{b}.',
  },
  {
    id: 'donkeyEar', name: 'Ослиное ухо', rarity: 'uncommon', num: { a: up(6, 10) },
    effects: [{ on: 'score', if: { noReroll: true }, do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает множитель, если ты не перебрасывал.',
  },
  {
    id: 'handbell', name: 'Колокольчик', rarity: 'uncommon', num: { a: up(3, 6) },
    effects: [{ on: 'arrive', to: 'street', do: { op: 'points', add: 'a' } }],
    text: 'Доехавший кубик добавляет очки тем, кто ещё едет.',
  },
  {
    id: 'candleEnd', name: 'Огарок', rarity: 'uncommon', num: { a: up(1.5, 2) },
    effects: [{ on: 'score', if: { lastLaunch: true }, do: { op: 'mult', mul: 'a' } }],
    text: 'Усиливает третий, последний ход раунда.',
  },
  {
    id: 'piggy', name: 'Свинья-копилка', rarity: 'uncommon', num: { a: up(1, 2) },
    effects: [{ on: 'depart', do: { op: 'points', add: { per: 'coins', times: 'a' } } }],
    text: 'Каждый кубик получает очки за твои монеты.',
  },
  {
    id: 'peacock', name: 'Павлинье перо', rarity: 'uncommon', num: { a: up(-2, 0) },
    effects: [{ on: 'score', do: { op: 'mult', add: { base: 'a', per: 'arrivedKinds' } } }],
    text: up('Увеличивает множитель за разные кубики. Начинает с третьего.', 'Каждый вид кубиков увеличивает множитель на 1.'),
  },
  {
    id: 'ashes', name: 'Ладанка с пеплом', rarity: 'uncommon', num: { a: 6, b: up(0, 50) }, leans: 'fire',
    effects: [
      { on: 'depart', if: { order: 'first' }, do: [{ op: 'points', add: 'b' }, { op: 'kind', to: 'wood' }, { op: 'range', add: 'a' }] },
      // Бережёт только первый. Пока она возвращала всех, горели сразу три кубика, каждый ход и даром.
      { on: 'grave', if: { order: 'first' }, do: { op: 'revive' } },
    ],
    text: up('[[first|Первый кубик]] становится [[wood|деревянным]]. Он сгорит и вернётся.', '[[first|Первый кубик]] становится [[wood|деревянным]] и получает очки. Он сгорит и вернётся.'),
  },

  // ───────── Легендарные ─────────
  {
    id: 'mirrorKey', name: 'Зеркальный ключ', rarity: 'rare', num: { a: 1, b: 2, c: GILD },
    effects: [
      { on: 'turn', once: true, perLaunch: 'b', do: { op: 'twin' } },
      { on: 'always', do: { op: 'rule', rule: 'twinsCanTwin', add: 'a' } },
      gild,
    ],
    text: up('[[copy|Копирует]] {b:кубик|кубика|кубиков} на повороте. Копии тоже копируются.', '[[copy|Копирует]] {b:кубик|кубика|кубиков} на повороте и увеличивает множитель. Копии тоже копируются.'),
  },
  {
    id: 'skeletonKey', name: 'Отмычка', rarity: 'rare', num: { a: 1, c: GILD },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'onceLimit', add: 'a' } }, gild],
    text: up('Всё, что [[once|раз за ход]], сработает дважды.', 'Всё, что [[once|раз за ход]], сработает дважды. Ещё увеличивает множитель.'),
  },
  {
    id: 'jesterCap', name: 'Шутовской колпак', rarity: 'rare', num: { a: 1, c: GILD },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'oneIsSix', add: 'a' } }, gild],
    text: up('В комбинации 1 и 6 считаются одинаковыми.', 'В комбинации 1 и 6 считаются одинаковыми. Ещё увеличивает множитель.'),
  },
  {
    id: 'crookedCrown', name: 'Кривая корона', rarity: 'rare', num: { a: 1, c: GILD },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'twinsInCombo', add: 'a' } }, gild],
    text: up('[[copy|Копии]] входят в комбинацию.', '[[copy|Копии]] входят в комбинацию. Ещё увеличивает множитель.'),
  },

  // ───────── Вторая волна ─────────
  {
    id: 'brush', name: 'Кисточка', rarity: 'common', num: { a: up(15, 35) },
    effects: [{ on: 'arrive', if: { painted: true }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки [[paint|крашеным]] кубикам в конце дороги.',
  },
  {
    id: 'censer', name: 'Кадило', rarity: 'common', num: { a: up(18, 50) },
    effects: [{ on: 'arrive', if: { pips: [6] }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки шестёркам в конце дороги.',
  },
  {
    id: 'glassEye', name: 'Стеклянный глаз', rarity: 'common', num: { a: 1, b: up(3, 6) },
    effects: [
      { on: 'arrive', if: { kind: 'glass' }, perLaunch: 'b', do: { op: 'mult', add: 'a' } },
      { on: 'broken', do: { op: 'mult', add: 'a' } },
    ],
    text: '[[glass|Стекло]] увеличивает множитель, целое и разбитое.',
  },
  {
    id: 'shovel', name: 'Лопатка', rarity: 'common', num: { a: up(3, 5) },
    effects: [{ on: 'grave', perLaunch: 'a', do: { op: 'coins', add: 1 } }],
    text: 'Приносит монету за [[grave|могилу]]. Максимум {a} за ход.',
  },
  {
    id: 'needle', name: 'Игла', rarity: 'common', num: { a: up(35, 110) },
    effects: [{ on: 'depart', if: { order: 'last' }, do: { op: 'points', add: 'a' } }],
    text: 'Усиливает [[last|последний кубик]].',
  },
  {
    id: 'luckyCoin', name: 'Счастливая монета', rarity: 'common', num: { a: up(3, 5) },
    effects: [{ on: 'roundEnd', do: { op: 'coins', add: 'a' } }],
    text: 'Приносит монеты после раунда.',
  },
  {
    id: 'ribbon', name: 'Радужная лента', rarity: 'uncommon', num: { a: 1, c: GILD },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'paintGain', add: 'a' } }, gild],
    text: up('Удваивает прибавку за [[paint|краску]].', 'Удваивает прибавку за [[paint|краску]] и увеличивает множитель.'),
  },
  {
    id: 'rosary', name: 'Чётки', rarity: 'uncommon', num: { a: up(40, 90), b: 5 },
    effects: [{ on: 'arrive', if: { maxActs: 'b' }, do: { op: 'points', add: 'a' } }],
    text: 'Усиливает кубик, если сработало мало зданий.',
  },
  {
    id: 'skull', name: 'Черепок', rarity: 'uncommon', num: { a: 2, c: GILD },
    effects: [{ on: 'score', do: { op: 'mult', add: { per: 'graves', each: 'a' } } }, gild],
    text: up('Каждые {a} [[grave|могилы]] увеличивают множитель на 1.', 'Каждые {a} [[grave|могилы]] увеличивают множитель на 1. Ещё {c} он прибавит сразу.'),
  },
  {
    id: 'raven', name: 'Вороново перо', rarity: 'uncommon', num: { a: up(35, 90) },
    effects: [{ on: 'depart', if: { buried: true }, do: { op: 'points', add: 'a' } }],
    text: 'Усиливает кубики из [[grave|могилы]].',
  },
  {
    id: 'tambourine', name: 'Бубен', rarity: 'uncommon', num: { a: up(25, 15), b: up(5, 9) },
    effects: [{ on: 'act', if: { nth: 'a' }, perLaunch: 'b', do: { op: 'mult', add: 1 } }],
    text: 'Каждая {a}-я работа зданий увеличивает множитель на 1. Максимум {b}.',
  },
  {
    id: 'dominoes', name: 'Домино', rarity: 'uncommon', num: { a: up(2, 3) },
    effects: [{ on: 'arrive', if: { order: 'last' }, do: { op: 'points', mul: 'a' } }],
    text: 'Умножает очки [[last|последнего кубика]].',
  },
  {
    id: 'spyglass', name: 'Подзорная труба', rarity: 'uncommon', num: { a: up(2, 1), b: up(1, 2) },
    effects: [{ on: 'arrive', do: { op: 'points', add: { per: 'steps', each: 'a', times: 'b' } } }],
    text: up('Добавляет очко за каждые {a} клетки пути.', 'Добавляет {b:очко|очка|очков} за каждую клетку пути.'),
  },
  {
    id: 'comb', name: 'Щербатый гребень', rarity: 'rare', num: { a: 1, b: up(6, 10) },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'rowGap', add: 'a' } },
      { on: 'score', if: { combo: ['shortRun', 'longRun', 'stairs'] }, do: { op: 'mult', add: 'b' } },
    ],
    text: 'Стрит может пропустить грань. Его множитель растёт.',
  },
  {
    id: 'hourglass', name: 'Песочные часы', rarity: 'rare', num: { a: 1, b: up(15, 5) },
    effects: [{ on: 'always', do: [{ op: 'rule', rule: 'launches', add: 'a' }, { op: 'rule', rule: 'tributePct', add: 'b' }] }],
    text: 'Даёт ещё один ход, но поднимает цель.',
  },
]
