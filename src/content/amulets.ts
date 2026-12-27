import type { AmuletDef } from '../core/types.ts'

/** Амулеты первой волны. При подсчёте срабатывают слева направо. */
export const AMULETS: readonly AmuletDef[] = [
  // ───────── Простые ─────────
  {
    id: 'horseshoe', name: 'Подкова', rarity: 'common', num: { a: 2 },
    effects: [{ on: 'score', do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает [[mult|множитель]] на {a}.',
  },
  {
    id: 'whistle', name: 'Свисток', rarity: 'common', num: { a: 25 },
    effects: [{ on: 'depart', if: { order: 'first' }, do: { op: 'points', add: 'a' } }],
    text: '[[first|Первый кубик]] выезжает с {a} лишними очками.',
  },
  {
    id: 'feather', name: 'Перо', rarity: 'common', num: { a: 2 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'range', add: 'a' } }],
    text: 'Увеличивает [[range|запас хода]] каждого кубика на {a}.',
  },
  {
    id: 'rabbitFoot', name: 'Заячья лапка', rarity: 'common', num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'rerolls', add: 'a' } }],
    text: 'Даёт ещё один переброс.',
  },
  {
    id: 'cherries', name: 'Две вишни', rarity: 'common', num: { a: 7 },
    effects: [{ on: 'score', if: { combo: ['pair', 'twoPair'] }, do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает [[mult|множитель]] на {a}, если собралась Пара или Две пары.',
  },
  {
    id: 'ropeLadder', name: 'Верёвочная лестница', rarity: 'common', num: { a: 7 },
    effects: [{ on: 'score', if: { combo: ['shortRun', 'longRun', 'stairs'] }, do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает [[mult|множитель]] на {a}, если собрался ряд.',
  },
  {
    id: 'merchantSeal', name: 'Купеческая печать', rarity: 'common', num: { a: 30 },
    effects: [{ on: 'act', if: { tag: 'trade' }, do: { op: 'sum', add: 'a' } }],
    text: 'Когда срабатывает [[trade|торговое]] здание, добавляет в казну {a} очков.',
  },
  {
    id: 'compass', name: 'Компас', rarity: 'common', num: { a: 1 },
    effects: [{ on: 'turn', do: { op: 'points', add: 'a' } }],
    text: 'Каждый кубик получает {a:очко|очка|очков} на каждом повороте.',
  },
  {
    id: 'purse', name: 'Кошель', rarity: 'common', num: { a: 5, b: 4 },
    effects: [{ on: 'roundEnd', do: { op: 'coins', add: { per: 'coins', each: 'a', max: 'b' } } }],
    text: 'После раунда приносит монету за каждые {a} монет в запасе, но не больше {b}.',
  },
  {
    id: 'acorn', name: 'Жёлудь', rarity: 'common', num: { a: 10 },
    effects: [
      { on: 'launchEnd', do: { op: 'charge', add: 'a' } },
      { on: 'score', do: { op: 'sum', add: { per: 'charge' } } },
    ],
    text: 'Добавляет в казну очки. С каждым запуском растёт ещё на {a}.',
  },

  // ───────── Знатные ─────────
  {
    id: 'handMirror', name: 'Карманное зеркальце', rarity: 'uncommon', num: { a: 50 },
    effects: [{ on: 'twin', do: { op: 'points', add: 'a' } }],
    text: 'Новый [[twin|двойник]] получает {a} очков.',
  },
  {
    id: 'flint', name: 'Огниво', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'firstActTwice', add: 'a' } }],
    text: 'Каждое здание срабатывает трижды в первый раз за запуск.',
  },
  {
    id: 'ember', name: 'Уголёк', rarity: 'uncommon', num: { a: 11 },
    effects: [{ on: 'always', to: 'city', do: { op: 'boost', add: 'a', tag: 'fire' } }],
    text: 'Здания с [[fire|огнём]] добавляют на {a:очко|очка|очков} больше.',
  },
  {
    id: 'cork', name: 'Пробка', rarity: 'uncommon', num: { a: 2 },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'range', add: 'a' } },
      { on: 'stall', do: { op: 'sum', add: { per: 'points', times: 'a' } } },
    ],
    text: 'Увеличивает [[range|запас хода]] на {a}. [[stall|Застрявший]] кубик отдаёт казне вдвое больше своих очков.',
  },
  {
    id: 'twine', name: 'Клубок', rarity: 'uncommon', num: { a: 5 },
    effects: [{ on: 'score', do: { op: 'mult', add: { per: 'streetCells', each: 'a' } } }],
    text: 'Увеличивает [[mult|множитель]] на 1 за каждые {a} клеток улицы.',
  },
  {
    // В Гавани две улицы вместе не короче 18 клеток.
    id: 'shortBoot', name: 'Стоптанный сапог', rarity: 'uncommon', num: { a: 2 }, useless: ['harbor'],
    effects: [{ on: 'score', if: { maxStreet: 12 }, do: { op: 'mult', mul: 'a' } }],
    text: 'Удваивает [[mult|множитель]], если во всей улице не больше 12 клеток.',
  },
  {
    id: 'wolfTooth', name: 'Волчий клык', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'score', if: { maxArrived: 5 }, do: { op: 'mult', mul: 'a' } }],
    text: 'Удваивает [[mult|множитель]], если до казны доехало не больше пяти кубиков.',
  },
  {
    id: 'sleighBells', name: 'Бубенцы', rarity: 'uncommon', num: { a: 3, b: 7 },
    effects: [{ on: 'score', do: { op: 'mult', add: { per: 'arrived', each: 'a', max: 'b' } } }],
    text: 'Увеличивает [[mult|множитель]] на 1 за каждые {a} доехавших кубика, но не больше чем на {b}.',
  },
  {
    id: 'donkeyEar', name: 'Ослиное ухо', rarity: 'uncommon', num: { a: 6 },
    effects: [{ on: 'score', if: { noReroll: true }, do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает [[mult|множитель]] на {a}, если ты не перебрасывал кубики.',
  },
  {
    id: 'handbell', name: 'Колокольчик', rarity: 'uncommon', num: { a: 3 },
    effects: [{ on: 'arrive', to: 'street', do: { op: 'points', add: 'a' } }],
    text: 'Когда кубик въезжает в казну, все, кто ещё едет по улице, получают {a} очка.',
  },
  {
    id: 'candleEnd', name: 'Огарок', rarity: 'uncommon', num: { a: 1.5 },
    effects: [{ on: 'score', if: { lastLaunch: true }, do: { op: 'mult', mul: 'a' } }],
    text: 'В последнем запуске раунда увеличивает [[mult|множитель]] в {a} раза.',
  },
  {
    id: 'piggy', name: 'Свинья-копилка', rarity: 'uncommon', num: { a: 1 },
    effects: [{ on: 'depart', do: { op: 'points', add: { per: 'coins', times: 'a' } } }],
    text: 'Каждый кубик выезжает с лишним очком за каждую монету в запасе.',
  },
  {
    id: 'peacock', name: 'Павлинье перо', rarity: 'uncommon', num: { a: -2 },
    effects: [{ on: 'score', do: { op: 'mult', add: { base: 'a', per: 'arrivedKinds' } } }],
    text: 'Увеличивает [[mult|множитель]] на 1 за каждый вид кубиков в казне, начиная с третьего.',
  },
  {
    id: 'ashes', name: 'Ладанка с пеплом', rarity: 'uncommon', num: { a: 6 },
    effects: [
      { on: 'depart', if: { order: 'first' }, do: [{ op: 'kind', to: 'wood' }, { op: 'range', add: 'a' }] },
      { on: 'grave', do: { op: 'revive' } },
    ],
    text: '[[first|Первый кубик]] выезжает [[wood|деревянным]] и едет на {a:клетку|клетки|клеток} дальше. Сгоревшие и разбитые кубики возвращаются в лоток.',
  },

  // ───────── Легендарные ─────────
  {
    id: 'mirrorKey', name: 'Зеркальный ключ', rarity: 'rare', num: { a: 1, b: 2 },
    effects: [
      { on: 'turn', once: true, perLaunch: 'b', do: { op: 'twin' } },
      { on: 'always', do: { op: 'rule', rule: 'twinsCanTwin', add: 'a' } },
    ],
    text: 'Первые {b} кубика получают по [[twin|двойнику]] на первом повороте. Двойников можно делать и из двойников.',
  },
  {
    id: 'skeletonKey', name: 'Отмычка', rarity: 'rare', num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'onceLimit', add: 'a' } }],
    text: 'Всё, что действует [[once|однажды]], действует на каждый кубик дважды.',
  },
  {
    id: 'jesterCap', name: 'Шутовской колпак', rarity: 'rare', num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'oneIsSix', add: 'a' } }],
    text: 'В комбинации единица и шестёрка считаются одной гранью.',
  },
  {
    id: 'crookedCrown', name: 'Кривая корона', rarity: 'rare', num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'twinsInCombo', add: 'a' } }],
    text: '[[twin|Двойники]] входят в комбинацию вместе с остальными кубиками.',
  },

  // ───────── Вторая волна ─────────
  {
    id: 'brush', name: 'Кисточка', rarity: 'common', num: { a: 15 },
    effects: [{ on: 'arrive', if: { painted: true }, do: { op: 'points', add: 'a' } }],
    text: '[[paint|Крашеный]] кубик получает в казне {a} очков.',
  },
  {
    id: 'censer', name: 'Кадило', rarity: 'common', num: { a: 18 },
    effects: [{ on: 'arrive', if: { pips: [6] }, do: { op: 'points', add: 'a' } }],
    text: 'Шестёрка получает в казне {a} очков.',
  },
  {
    id: 'glassEye', name: 'Стеклянный глаз', rarity: 'common', num: { a: 1, b: 3 },
    effects: [
      { on: 'arrive', if: { kind: 'glass' }, perLaunch: 'b', do: { op: 'mult', add: 'a' } },
      { on: 'broken', do: { op: 'mult', add: 'a' } },
    ],
    text: 'Первые {b} доехавших [[glass|стеклянных]] кубика и каждый разбитый увеличивают [[mult|множитель]] на {a}.',
  },
  {
    id: 'shovel', name: 'Лопатка', rarity: 'common', num: { a: 2 },
    effects: [{ on: 'grave', perLaunch: 'a', do: { op: 'coins', add: 1 } }],
    text: 'Приносит монету за новую [[grave|могилу]], но не больше {a} за запуск.',
  },
  {
    id: 'needle', name: 'Игла', rarity: 'common', num: { a: 35 },
    effects: [{ on: 'depart', if: { order: 'last' }, do: { op: 'points', add: 'a' } }],
    text: '[[last|Последний кубик]] выезжает с {a} лишними очками.',
  },
  {
    id: 'luckyCoin', name: 'Счастливая монета', rarity: 'common', num: { a: 3 },
    effects: [{ on: 'roundEnd', do: { op: 'coins', add: 'a' } }],
    text: 'После раунда приносит {a:монету|монеты|монет}.',
  },
  {
    id: 'ribbon', name: 'Радужная лента', rarity: 'uncommon', num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'paintGain', add: 'a' } }],
    text: 'Набор одной [[paint|краски]] прибавляет к множителю вдвое больше.',
  },
  {
    id: 'rosary', name: 'Чётки', rarity: 'uncommon', num: { a: 40, b: 5 },
    effects: [{ on: 'arrive', if: { maxActs: 'b' }, do: { op: 'points', add: 'a' } }],
    text: 'Кубик, на котором сработало не больше {b} зданий, получает в казне {a} очков.',
  },
  {
    id: 'skull', name: 'Черепок', rarity: 'uncommon', num: { a: 3 },
    effects: [{ on: 'score', do: { op: 'mult', add: { per: 'graves', each: 'a' } } }],
    text: 'Увеличивает [[mult|множитель]] на 1 за каждые [[grave|{a:могилу|могилы|могил}]] в городе.',
  },
  {
    id: 'raven', name: 'Вороново перо', rarity: 'uncommon', num: { a: 35 },
    effects: [{ on: 'depart', if: { buried: true }, do: { op: 'points', add: 'a' } }],
    text: 'Кубик, который лежал в [[grave|могиле]], выезжает с {a} лишними очками.',
  },
  {
    id: 'tambourine', name: 'Бубен', rarity: 'uncommon', num: { a: 25, b: 5 },
    effects: [{ on: 'act', if: { nth: 'a' }, perLaunch: 'b', do: { op: 'mult', add: 1 } }],
    text: 'Каждое {a}-е срабатывание зданий увеличивает [[mult|множитель]] на 1, но не больше чем на {b} за запуск.',
  },
  {
    id: 'dominoes', name: 'Домино', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'arrive', if: { order: 'last' }, do: { op: 'points', mul: 'a' } }],
    text: '[[last|Последний кубик]] удваивает свои очки в казне.',
  },
  {
    id: 'spyglass', name: 'Подзорная труба', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'arrive', do: { op: 'points', add: { per: 'steps', each: 'a' } } }],
    text: 'Кубик получает в казне по 1 очку за каждые {a} клетки, которые проехал.',
  },
  {
    id: 'comb', name: 'Щербатый гребень', rarity: 'rare', num: { a: 1, b: 6 },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'rowGap', add: 'a' } },
      { on: 'score', if: { combo: ['shortRun', 'longRun', 'stairs'] }, do: { op: 'mult', add: 'b' } },
    ],
    text: 'В ряду можно пропустить одну грань. Любой ряд увеличивает [[mult|множитель]] ещё на {b}.',
  },
  {
    id: 'hourglass', name: 'Песочные часы', rarity: 'rare', num: { a: 1, b: 15 },
    effects: [{ on: 'always', do: [{ op: 'rule', rule: 'launches', add: 'a' }, { op: 'rule', rule: 'tributePct', add: 'b' }] }],
    text: 'Даёт ещё один запуск в каждом раунде, но поднимает дань на {b}%.',
  },
]
