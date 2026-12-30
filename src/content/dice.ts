import type { DieKindDef } from '../core/types.ts'

/** Виды кубиков первой волны. Без `faces` кубик обычный: 1, 2, 3, 4, 5, 6. */
export const DICE: readonly DieKindDef[] = [
  {
    id: 'bone', name: 'Костяной кубик', rarity: 'common', num: {}, effects: [],
    text: 'Приносит столько очков, сколько на нём точек.',
    tip: 'Лучший кубик, чтобы усиливать грани.',
  },
  {
    id: 'wood', name: 'Деревянный кубик', rarity: 'common', num: { a: 6, b: 3 }, leans: 'fire',
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'range', add: 'a' } },
      // Сгореть дважды нельзя даже с Отмычкой: вдвоём с ней огонь умножал очки на девять, и один ход собирал три цели раунда.
      { on: 'act', if: { tag: 'fire', unburnt: true }, once: true, do: [{ op: 'points', mul: 'b' }, { op: 'burn' }] },
    ],
    text: 'Едет дальше. [[fire|Огонь]] утраивает очки и сжигает его.',
    tip: 'Держи подальше от огня или сожги последним ходом.',
  },
  {
    id: 'gold', name: 'Золотой кубик', rarity: 'common', num: { a: 1 },
    effects: [{ on: 'arrive', do: { op: 'coins', add: 'a' } }],
    text: 'Приносит монету, когда доедет.',
    tip: 'Бери пораньше: он быстро окупится.',
  },
  {
    id: 'loaded', name: 'Подпиленный кубик', rarity: 'common', faces: [1, 1, 1, 6, 6, 6], num: {}, effects: [],
    text: 'Выпадает только 1 или 6.',
    tip: 'Собирай им одинаковые грани.',
  },
  {
    id: 'jade', name: 'Нефритовый кубик', rarity: 'common', num: { a: 3 },
    effects: [{ on: 'turn', do: { op: 'points', add: 'a' } }],
    text: 'Получает очки на каждом повороте.',
    tip: 'Сделай дорогу извилистой.',
  },
  {
    id: 'nimble', name: 'Вёрткий кубик', rarity: 'common', num: { a: 2 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'freeRerolls', add: 'a' } }],
    text: 'Его одного перебрасывай {a:раз|раза|раз} бесплатно.',
    tip: 'Добирай им последнюю грань комбинации.',
  },
  {
    id: 'iron', name: 'Железный кубик', rarity: 'uncommon', num: { a: 9 },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'immune', add: 1 } },
      { on: 'pass', do: { op: 'points', add: 'a' } },
    ],
    text: 'Здания не меняют его, но каждое добавляет очки.',
    tip: 'Не важно, что выпало: веди мимо зданий.',
  },
  {
    id: 'mirror', name: 'Зеркальный кубик', rarity: 'uncommon', unique: true, num: {},
    effects: [{ on: 'depart', do: { op: 'face', set: 'ahead' } }],
    text: 'Повторяет грань кубика перед ним.',
    tip: 'Ставь сразу за нужной гранью.',
  },
  {
    id: 'lead', name: 'Свинцовый кубик', rarity: 'uncommon', num: { a: -4, b: 1 },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'range', add: 'a' } },
      { on: 'always', do: { op: 'rule', rule: 'gain', add: 'b' } },
    ],
    text: 'Едет меньше, но получает вдвое больше.',
    tip: 'Веди по короткой дороге мимо сильных зданий.',
  },
  {
    id: 'glass', name: 'Стеклянный кубик', rarity: 'uncommon', num: { a: 3, b: 7 }, leans: 'glass',
    effects: [
      { on: 'act', if: { minActs: 'b' }, do: { op: 'break' } },
      { on: 'arrive', do: { op: 'points', mul: 'a' } },
    ],
    text: 'Утраивает очки в конце дороги. Бьётся на {b}-м здании.',
    tip: 'Веди мимо немногих сильных зданий.',
  },
  {
    id: 'ice', name: 'Ледяной кубик', rarity: 'uncommon', num: { a: 24, b: -1 },
    effects: [
      { on: 'depart', do: { op: 'points', add: 'a' } },
      { on: 'step', do: { op: 'points', add: 'b' } },
    ],
    text: 'Выезжает с очками и тает по дороге.',
    tip: 'Веди по короткой дороге.',
  },
  {
    id: 'double', name: 'Сросшийся кубик', rarity: 'rare', unique: true, num: { a: 1 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'comboWeight', add: 'a' } }],
    text: 'Считается за два кубика в комбинации.',
    tip: 'Для Сета хватит его и ещё одного кубика.',
  },
  {
    id: 'snowball', name: 'Снежный кубик', rarity: 'common', num: { a: 1 },
    effects: [{ on: 'step', do: { op: 'points', add: 'a' } }],
    text: 'Получает очки на каждой клетке.',
    tip: 'Чем длиннее дорога, тем он больше.',
  },
  {
    id: 'marble', name: 'Мраморный кубик', rarity: 'common', num: { a: 18, b: 1 },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'firm', add: 'b' } },
      { on: 'depart', do: { op: 'points', add: 'a' } },
    ],
    text: 'Выезжает с очками. Его грань не меняется.',
    tip: 'Держит комбинацию, когда здания меняют грани.',
  },
  {
    id: 'bellDie', name: 'Звонкий кубик', rarity: 'uncommon', num: { a: 8 },
    effects: [{ on: 'arrive', to: 'street', do: { op: 'points', add: 'a' } }],
    text: 'Доедет и добавит очки остальным.',
    tip: 'Ставь его первым.',
  },
  {
    id: 'painted', name: 'Крашеный кубик', rarity: 'uncommon', num: {}, leans: 'paint',
    effects: [{ on: 'depart', do: { op: 'paint', color: 'all' } }],
    text: 'Выезжает сразу в трёх [[paint|красках]].',
    tip: 'Подходит к кубикам любой краски.',
  },
]
