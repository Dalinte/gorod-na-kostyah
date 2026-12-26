import type { DieKindDef } from '../core/types.ts'

/** Виды кубиков первой волны. Без `faces` кубик обычный: 1, 2, 3, 4, 5, 6. */
export const DICE: readonly DieKindDef[] = [
  {
    id: 'bone', name: 'Костяной кубик', rarity: 'common', num: {}, effects: [],
    text: 'Обычный кубик. С него начинается каждый забег.',
    tip: 'Лучшая заготовка для гравировки: ему ничто не мешает.',
  },
  {
    id: 'wood', name: 'Деревянный кубик', rarity: 'common', num: { a: 6, b: 3 },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'range', add: 'a' } },
      { on: 'act', if: { tag: 'fire' }, once: true, do: [{ op: 'points', mul: 'b' }, { op: 'burn' }] },
    ],
    text: 'Проезжает на {a:клетку|клетки|клеток} больше. У [[fire|огня]] загорается: утраивает очки и сгорает после запуска.',
    tip: 'Держи его подальше от огня или сожги в решающем запуске.',
  },
  {
    id: 'gold', name: 'Золотой кубик', rarity: 'common', num: { a: 1 },
    effects: [{ on: 'arrive', do: { op: 'coins', add: 'a' } }],
    text: 'Приносит {a:монету|монеты|монет}, когда доезжает до казны.',
    tip: 'Чем раньше купишь, тем больше он вернёт.',
  },
  {
    id: 'loaded', name: 'Подпиленный кубик', rarity: 'common', faces: [1, 1, 1, 6, 6, 6], num: {}, effects: [],
    text: 'Выпадает только единицей или шестёркой.',
    tip: 'Нужен шулерам, Дому Семи и всем, кто собирает одинаковые грани.',
  },
  {
    id: 'jade', name: 'Нефритовый кубик', rarity: 'common', num: { a: 3 },
    effects: [{ on: 'turn', do: { op: 'points', add: 'a' } }],
    text: 'Получает {a:очко|очка|очков} на каждом повороте улицы.',
    tip: 'Чем извилистее улица, тем он дороже.',
  },
  {
    id: 'nimble', name: 'Вёрткий кубик', rarity: 'common', num: { a: 2 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'freeRerolls', add: 'a' } }],
    text: 'Его одного можно перебросить бесплатно {a:раз|раза|раз} за запуск.',
    tip: 'Добирает ту грань, которой не хватает комбинации.',
  },
  {
    id: 'iron', name: 'Железный кубик', rarity: 'uncommon', num: { a: 9 },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'immune', add: 1 } },
      { on: 'pass', do: { op: 'points', add: 'a' } },
    ],
    text: 'Здания на него не действуют. Вместо этого каждый проезд мимо здания даёт ему {a:очко|очка|очков}.',
    tip: 'Ему всё равно, какая выпала грань. Важно только, мимо скольких зданий он проедет.',
  },
  {
    id: 'mirror', name: 'Зеркальный кубик', rarity: 'uncommon', num: {},
    effects: [{ on: 'depart', do: { op: 'face', set: 'ahead' } }],
    text: 'Выезжая, повторяет грань, с которой выехал кубик перед ним.',
    tip: 'Ставь его за самой нужной гранью.',
  },
  {
    id: 'lead', name: 'Свинцовый кубик', rarity: 'uncommon', num: { a: -4, b: 1 },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'range', add: 'a' } },
      { on: 'always', do: { op: 'rule', rule: 'gain', add: 'b' } },
    ],
    text: 'Проезжает на 4 клетки меньше. Здания добавляют ему вдвое больше очков.',
    tip: 'Лучший кубик для короткой улицы с сильными зданиями.',
  },
  {
    id: 'glass', name: 'Стеклянный кубик', rarity: 'uncommon', num: { a: 3, b: 7 },
    effects: [
      { on: 'act', if: { minActs: 'b' }, do: { op: 'break' } },
      { on: 'arrive', do: { op: 'points', mul: 'a' } },
    ],
    text: 'Утраивает свои очки в казне. Разбивается навсегда, если за запуск на нём сработает {b} зданий.',
    tip: 'Отправляй его по тихой улице с немногими сильными зданиями.',
  },
  {
    id: 'ice', name: 'Ледяной кубик', rarity: 'uncommon', num: { a: 24, b: -1 },
    effects: [
      { on: 'depart', do: { op: 'points', add: 'a' } },
      { on: 'step', do: { op: 'points', add: 'b' } },
    ],
    text: 'Выезжает с {a} лишними очками и теряет по одному на каждой клетке.',
    tip: 'Силён на короткой улице и там, где очки умножают у самых ворот.',
  },
  {
    id: 'double', name: 'Сросшийся кубик', rarity: 'rare', num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'comboWeight', add: 'a' } }],
    text: 'В комбинации считается за два кубика.',
    tip: 'С ним любая грань сразу становится парой.',
  },
  {
    id: 'snowball', name: 'Снежный кубик', rarity: 'common', num: { a: 1 },
    effects: [{ on: 'step', do: { op: 'points', add: 'a' } }],
    text: 'Получает {a:очко|очка|очков} на каждой клетке улицы.',
    tip: 'Чем длиннее улица, тем больше он вырастет.',
  },
  {
    id: 'marble', name: 'Мраморный кубик', rarity: 'common', num: { a: 18, b: 1 },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'firm', add: 'b' } },
      { on: 'depart', do: { op: 'points', add: 'a' } },
    ],
    text: 'Выезжает с {a} лишними очками. Здания не меняют его грань.',
    tip: 'Доедет той гранью, которой выпал: опора для комбинации среди кувырков и точилен.',
  },
  {
    id: 'bellDie', name: 'Звонкий кубик', rarity: 'uncommon', num: { a: 8 },
    effects: [{ on: 'arrive', to: 'street', do: { op: 'points', add: 'a' } }],
    text: 'Когда въезжает в казну, все кубики на улице получают {a:очко|очка|очков}.',
    tip: 'Ставь его первым, а за ним всю толпу.',
  },
  {
    id: 'painted', name: 'Крашеный кубик', rarity: 'uncommon', num: {},
    effects: [{ on: 'depart', do: { op: 'paint', color: 'all' } }],
    text: 'Выезжает сразу в трёх [[paint|красках]].',
    tip: 'Подходит в набор любой краски и кормит Палитру.',
  },
]
