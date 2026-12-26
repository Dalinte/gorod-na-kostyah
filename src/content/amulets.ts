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
    id: 'whistle', name: 'Свисток', rarity: 'common', num: { a: 14 },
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
    id: 'cherries', name: 'Две вишни', rarity: 'common', num: { a: 5 },
    effects: [{ on: 'score', if: { combo: ['pair', 'twoPair'] }, do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает [[mult|множитель]] на {a}, если собралась Пара или Две пары.',
  },
  {
    id: 'ropeLadder', name: 'Верёвочная лестница', rarity: 'common', num: { a: 7 },
    effects: [{ on: 'score', if: { combo: ['shortRun', 'longRun', 'stairs'] }, do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает [[mult|множитель]] на {a}, если собрался ряд.',
  },
  {
    id: 'merchantSeal', name: 'Купеческая печать', rarity: 'common', num: { a: 25 },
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
    id: 'acorn', name: 'Жёлудь', rarity: 'common', num: { a: 5 },
    effects: [
      { on: 'launchEnd', do: { op: 'charge', add: 'a' } },
      { on: 'score', do: { op: 'sum', add: { per: 'charge' } } },
    ],
    text: 'Добавляет в казну очки. С каждым запуском растёт ещё на {a}.',
  },

  // ───────── Знатные ─────────
  {
    id: 'handMirror', name: 'Карманное зеркальце', rarity: 'uncommon', num: { a: 7 },
    effects: [{ on: 'twin', do: { op: 'points', add: 'a' } }],
    text: 'Новый [[twin|двойник]] получает {a} очков.',
  },
  {
    id: 'flint', name: 'Огниво', rarity: 'uncommon', num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'firstActTwice', add: 'a' } }],
    text: 'Каждое здание срабатывает дважды в первый раз за запуск.',
  },
  {
    id: 'ember', name: 'Уголёк', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'always', to: 'city', do: { op: 'boost', add: 'a', tag: 'fire' } }],
    text: 'Здания с [[fire|огнём]] добавляют на {a} очка больше.',
  },
  {
    id: 'cork', name: 'Пробка', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'stall', do: { op: 'sum', add: { per: 'points', each: 'a' } } }],
    text: '[[stall|Застрявший]] кубик отдаёт казне половину очков.',
  },
  {
    id: 'twine', name: 'Клубок', rarity: 'uncommon', num: { a: 5 },
    effects: [{ on: 'score', do: { op: 'mult', add: { per: 'streetCells', each: 'a' } } }],
    text: 'Увеличивает [[mult|множитель]] на 1 за каждые {a} клеток улицы.',
  },
  {
    id: 'shortBoot', name: 'Стоптанный сапог', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'score', if: { maxStreet: 14 }, do: { op: 'mult', mul: 'a' } }],
    text: 'Удваивает [[mult|множитель]], если во всей улице не больше 14 клеток.',
  },
  {
    id: 'wolfTooth', name: 'Волчий клык', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'score', if: { maxArrived: 3 }, do: { op: 'mult', mul: 'a' } }],
    text: 'Удваивает [[mult|множитель]], если до казны доехало не больше трёх кубиков.',
  },
  {
    id: 'sleighBells', name: 'Бубенцы', rarity: 'uncommon', num: { a: 3 },
    effects: [{ on: 'score', do: { op: 'mult', add: { per: 'arrived', each: 'a' } } }],
    text: 'Увеличивает [[mult|множитель]] на 1 за каждые {a} доехавших кубика.',
  },
  {
    id: 'donkeyEar', name: 'Ослиное ухо', rarity: 'uncommon', num: { a: 6 },
    effects: [{ on: 'score', if: { noReroll: true }, do: { op: 'mult', add: 'a' } }],
    text: 'Увеличивает [[mult|множитель]] на {a}, если ты не перебрасывал кубики.',
  },
  {
    id: 'handbell', name: 'Колокольчик', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'arrive', to: 'street', do: { op: 'points', add: 'a' } }],
    text: 'Когда кубик въезжает в казну, все, кто ещё едет по улице, получают {a} очка.',
  },
  {
    id: 'candleEnd', name: 'Огарок', rarity: 'uncommon', num: { a: 2 },
    effects: [{ on: 'score', if: { lastLaunch: true }, do: { op: 'mult', mul: 'a' } }],
    text: 'Удваивает [[mult|множитель]] в последнем запуске раунда.',
  },
  {
    id: 'piggy', name: 'Свинья-копилка', rarity: 'uncommon', num: { a: 4 },
    effects: [{ on: 'depart', do: { op: 'points', add: { per: 'coins', each: 'a' } } }],
    text: 'Каждый кубик выезжает с лишним очком за каждые {a} монеты в запасе.',
  },
  {
    id: 'peacock', name: 'Павлинье перо', rarity: 'uncommon', num: { a: 1 },
    effects: [{ on: 'score', do: { op: 'mult', add: { per: 'arrivedKinds', times: 'a' } } }],
    text: 'Увеличивает [[mult|множитель]] на 1 за каждый вид кубиков в казне.',
  },
  {
    id: 'ashes', name: 'Ладанка с пеплом', rarity: 'uncommon', num: { a: 6 },
    effects: [{ on: 'lost', do: { op: 'coins', add: 'a' } }],
    text: 'Приносит {a} монет, когда кубик сгорает или разбивается.',
  },

  // ───────── Легендарные ─────────
  {
    id: 'mirrorKey', name: 'Зеркальный ключ', rarity: 'rare', num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'twinsCanTwin', add: 'a' } }],
    text: 'Разрешает делать [[twin|двойников]] из двойников.',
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
]
