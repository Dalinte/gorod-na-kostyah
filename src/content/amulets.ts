import type { AmuletDef } from '../core/types.ts'

/** Амулеты первой волны. При подсчёте срабатывают слева направо. */
export const AMULETS: readonly AmuletDef[] = [
  // ───────── Обычные ─────────
  {
    id: 'horseshoe', name: 'Подкова', rarity: 'common', num: { a: 1 },
    effects: [{ on: 'score', do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает [[mult|множитель]].',
  },
  {
    id: 'whistle', name: 'Свисток', rarity: 'common', num: { a: 25 },
    effects: [{ on: 'depart', if: { order: 'first' }, do: { op: 'points', add: 'a' } }],
    text: 'Усиливает [[first|первый кубик]].',
  },
  {
    id: 'feather', name: 'Перо', rarity: 'common', num: { a: 2 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'range', add: 'a' } }],
    text: 'Кубики проедут дальше.',
  },
  {
    id: 'rabbitFoot', name: 'Заячья лапка', rarity: 'common', num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'rerolls', add: 'a' } }],
    text: 'Даёт ещё один переброс.',
  },
  {
    id: 'cherries', name: 'Вишни', rarity: 'common', num: { a: 3 },
    // И Фулл-хаус, и Каре: пока вишни усиливали один Сет, четыре одинаковых оказывались хуже трёх.
    effects: [{ on: 'score', if: { combo: ['three', 'house', 'four', 'five', 'six', 'seven', 'eight', 'snakes'] }, do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает множитель за одинаковые грани.',
  },
  {
    id: 'ropeLadder', name: 'Верёвочная лестница', rarity: 'common', num: { a: 3 },
    effects: [{ on: 'score', if: { combo: ['shortRun', 'longRun', 'stairs'] }, do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает множитель любого стрита.',
  },
  {
    id: 'merchantSeal', name: 'Купеческая печать', rarity: 'common', num: { a: 30 },
    effects: [{ on: 'act', if: { tag: 'trade' }, do: { op: 'sum', add: 'a' } }],
    text: '[[trade|Торговые]] здания приносят ещё и очки.',
  },
  {
    id: 'compass', name: 'Компас', rarity: 'common', num: { a: 1 },
    effects: [{ on: 'turn', do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки на каждом повороте.',
  },
  {
    id: 'purse', name: 'Кошель', rarity: 'common', num: { a: 5, b: 4 },
    effects: [{ on: 'roundEnd', do: { op: 'coins', add: { per: 'coins', each: 'a', max: 'b' } } }],
    text: 'После раунда даёт монету за каждые {a}. Максимум {b}.',
  },
  {
    id: 'acorn', name: 'Жёлудь', rarity: 'common', num: { a: 15 },
    effects: [
      { on: 'launchEnd', do: { op: 'charge', add: 'a' } },
      { on: 'score', do: { op: 'sum', add: { per: 'charge' } } },
    ],
    text: 'Растёт с каждым ходом.',
  },

  // ───────── Редкие ─────────
  {
    id: 'handMirror', name: 'Карманное зеркальце', rarity: 'uncommon', num: { a: 50 },
    effects: [{ on: 'twin', do: { op: 'points', add: 'a' } }],
    text: 'Усиливает каждую новую [[copy|копию]].',
  },
  {
    id: 'flint', name: 'Огниво', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'firstActTwice', add: 'a' } }],
    text: 'Первая работа каждого здания за ход утраивается.',
  },
  {
    id: 'ember', name: 'Уголёк', rarity: 'uncommon', num: { a: 11 },
    effects: [{ on: 'always', to: 'city', do: { op: 'boost', add: 'a', tag: 'fire' } }],
    text: 'Усиливает здания с [[fire|огнём]].',
  },
  {
    id: 'cork', name: 'Пробка', rarity: 'uncommon', num: { a: 2 },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'range', add: 'a' } },
      { on: 'stall', do: { op: 'sum', add: { per: 'points', times: 'a' } } },
    ],
    text: 'Кто [[stall|не доехал]], приносит вдвое больше.',
  },
  {
    id: 'twine', name: 'Клубок', rarity: 'uncommon', num: { a: 5 },
    effects: [{ on: 'score', do: { op: 'mult', add: { per: 'streetCells', each: 'a' } } }],
    text: 'Каждые {a} клеток дороги увеличивают множитель на 1.',
  },
  {
    // Начальную дорогу Реки и Холма он награждал даром, поэтому прибавка небольшая, а один изгиб разрешён. В Гавани две дороги вместе не короче 18 клеток.
    id: 'shortBoot', name: 'Стоптанный сапог', rarity: 'uncommon', num: { a: 1.5 }, useless: ['harbor', 'fair'],
    effects: [{ on: 'score', if: { maxStreet: 14 }, do: { op: 'mult', mul: 'a' } }],
    text: 'Увеличивает множитель на короткой дороге.',
  },
  {
    id: 'wolfTooth', name: 'Волчий клык', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'score', if: { maxArrived: 5 }, do: { op: 'mult', mul: 'a' } }],
    text: 'Удваивает множитель, если доехало мало кубиков.',
  },
  {
    id: 'sleighBells', name: 'Бубенцы', rarity: 'uncommon', num: { a: 3, b: 7 },
    effects: [{ on: 'score', do: { op: 'mult', add: { per: 'arrived', each: 'a', max: 'b' } } }],
    text: 'Каждый {a}-й доехавший кубик увеличивает множитель на 1. Максимум +{b}.',
  },
  {
    id: 'donkeyEar', name: 'Ослиное ухо', rarity: 'uncommon', num: { a: 6 },
    effects: [{ on: 'score', if: { noReroll: true }, do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает множитель, если ты не перебрасывал.',
  },
  {
    id: 'handbell', name: 'Колокольчик', rarity: 'uncommon', num: { a: 3 },
    effects: [{ on: 'arrive', to: 'street', do: { op: 'points', add: 'a' } }],
    text: 'Доехавший кубик добавляет очки тем, кто ещё едет.',
  },
  {
    id: 'candleEnd', name: 'Огарок', rarity: 'uncommon', num: { a: 1.5 },
    effects: [{ on: 'score', if: { lastLaunch: true }, do: { op: 'mult', mul: 'a' } }],
    text: 'Усиливает третий, последний ход раунда.',
  },
  {
    id: 'piggy', name: 'Свинья-копилка', rarity: 'uncommon', num: { a: 1 },
    effects: [{ on: 'depart', do: { op: 'points', add: { per: 'coins', times: 'a' } } }],
    text: 'Каждый кубик получает очки за твои монеты.',
  },
  {
    id: 'peacock', name: 'Павлинье перо', rarity: 'uncommon', num: { a: -2 },
    effects: [{ on: 'score', do: { op: 'mult', add: { base: 'a', per: 'arrivedKinds' } } }],
    text: 'Увеличивает множитель за разные кубики. Начинает с третьего.',
  },
  {
    id: 'ashes', name: 'Ладанка с пеплом', rarity: 'uncommon', num: { a: 6 }, leans: 'fire',
    effects: [
      { on: 'depart', if: { order: 'first' }, do: [{ op: 'kind', to: 'wood' }, { op: 'range', add: 'a' }] },
      // Бережёт только первый. Пока она возвращала всех, горели сразу три кубика, каждый ход и даром.
      { on: 'grave', if: { order: 'first' }, do: { op: 'revive' } },
    ],
    text: '[[first|Первый кубик]] становится [[wood|деревянным]]. Он сгорит и вернётся.',
  },

  // ───────── Легендарные ─────────
  {
    id: 'mirrorKey', name: 'Зеркальный ключ', rarity: 'rare', num: { a: 1, b: 2 },
    effects: [
      { on: 'turn', once: true, perLaunch: 'b', do: { op: 'twin' } },
      { on: 'always', do: { op: 'rule', rule: 'twinsCanTwin', add: 'a' } },
    ],
    text: '[[copy|Копирует]] {b:кубик|кубика|кубиков} на повороте. Копии тоже копируются.',
  },
  {
    id: 'skeletonKey', name: 'Отмычка', rarity: 'rare', num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'onceLimit', add: 'a' } }],
    text: 'Всё, что [[once|раз за ход]], сработает дважды.',
  },
  {
    id: 'jesterCap', name: 'Шутовской колпак', rarity: 'rare', num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'oneIsSix', add: 'a' } }],
    text: '1 и 6 считаются одной гранью.',
  },
  {
    id: 'crookedCrown', name: 'Кривая корона', rarity: 'rare', num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'twinsInCombo', add: 'a' } }],
    text: '[[copy|Копии]] входят в комбинацию.',
  },

  // ───────── Вторая волна ─────────
  {
    id: 'brush', name: 'Кисточка', rarity: 'common', num: { a: 15 },
    effects: [{ on: 'arrive', if: { painted: true }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки [[paint|крашеным]] кубикам в конце дороги.',
  },
  {
    id: 'censer', name: 'Кадило', rarity: 'common', num: { a: 18 },
    effects: [{ on: 'arrive', if: { pips: [6] }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки шестёркам в конце дороги.',
  },
  {
    id: 'glassEye', name: 'Стеклянный глаз', rarity: 'common', num: { a: 1, b: 3 },
    effects: [
      { on: 'arrive', if: { kind: 'glass' }, perLaunch: 'b', do: { op: 'mult', add: 'a' } },
      { on: 'broken', do: { op: 'mult', add: 'a' } },
    ],
    text: '[[glass|Стекло]] увеличивает множитель, целое и разбитое.',
  },
  {
    id: 'shovel', name: 'Лопатка', rarity: 'common', num: { a: 3 },
    effects: [{ on: 'grave', perLaunch: 'a', do: { op: 'coins', add: 1 } }],
    text: 'Приносит монету за [[grave|могилу]]. Максимум {a} за ход.',
  },
  {
    id: 'needle', name: 'Игла', rarity: 'common', num: { a: 35 },
    effects: [{ on: 'depart', if: { order: 'last' }, do: { op: 'points', add: 'a' } }],
    text: 'Усиливает [[last|последний кубик]].',
  },
  {
    id: 'luckyCoin', name: 'Счастливая монета', rarity: 'common', num: { a: 3 },
    effects: [{ on: 'roundEnd', do: { op: 'coins', add: 'a' } }],
    text: 'Приносит монеты после раунда.',
  },
  {
    id: 'ribbon', name: 'Радужная лента', rarity: 'uncommon', num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'paintGain', add: 'a' } }],
    text: 'Удваивает прибавку за [[paint|краску]].',
  },
  {
    id: 'rosary', name: 'Чётки', rarity: 'uncommon', num: { a: 40, b: 5 },
    effects: [{ on: 'arrive', if: { maxActs: 'b' }, do: { op: 'points', add: 'a' } }],
    text: 'Усиливает кубик, если сработало мало зданий.',
  },
  {
    id: 'skull', name: 'Черепок', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'score', do: { op: 'mult', add: { per: 'graves', each: 'a' } } }],
    text: 'Каждые {a} [[grave|могилы]] увеличивают множитель на 1.',
  },
  {
    id: 'raven', name: 'Вороново перо', rarity: 'uncommon', num: { a: 35 },
    effects: [{ on: 'depart', if: { buried: true }, do: { op: 'points', add: 'a' } }],
    text: 'Усиливает кубики из [[grave|могилы]].',
  },
  {
    id: 'tambourine', name: 'Бубен', rarity: 'uncommon', num: { a: 25, b: 5 },
    effects: [{ on: 'act', if: { nth: 'a' }, perLaunch: 'b', do: { op: 'mult', add: 1 } }],
    text: 'Каждая {a}-я работа зданий увеличивает множитель на 1. Максимум {b}.',
  },
  {
    id: 'dominoes', name: 'Домино', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'arrive', if: { order: 'last' }, do: { op: 'points', mul: 'a' } }],
    text: 'Удваивает очки [[last|последнего кубика]].',
  },
  {
    id: 'spyglass', name: 'Подзорная труба', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'arrive', do: { op: 'points', add: { per: 'steps', each: 'a' } } }],
    text: 'Добавляет очко за каждые {a} клетки пути.',
  },
  {
    id: 'comb', name: 'Щербатый гребень', rarity: 'rare', num: { a: 1, b: 6 },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'rowGap', add: 'a' } },
      { on: 'score', if: { combo: ['shortRun', 'longRun', 'stairs'] }, do: { op: 'mult', add: 'b' } },
    ],
    text: 'Стрит может пропустить грань. Его множитель растёт.',
  },
  {
    id: 'hourglass', name: 'Песочные часы', rarity: 'rare', num: { a: 1, b: 15 },
    effects: [{ on: 'always', do: [{ op: 'rule', rule: 'launches', add: 'a' }, { op: 'rule', rule: 'tributePct', add: 'b' }] }],
    text: 'Даёт ещё один ход, но поднимает цель.',
  },
]
