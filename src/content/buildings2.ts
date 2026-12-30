import type { BuildingDef } from '../core/types.ts'

/** Дома второй волны: красильщики, монахи, стеклодувы и могильщики. */

// ───────── Красильщики: краски и одноцветные наборы ─────────
const painter: BuildingDef[] = [
  {
    id: 'redDye', name: 'Алая красильня', guild: 'painter', rarity: 'common', opener: true,
    num: { a: [3, 4, 6], b: [4, 7, 12] },
    effects: [{ on: 'pass', if: { lacks: 'red' }, perLaunch: 'a', do: [{ op: 'paint', color: 'red' }, { op: 'points', add: 'b' }] }],
    text: '[[paint|Красит]] {a:кубик|кубика|кубиков} в красный.',
    tip: 'Довези три красных кубика до конца дороги.',
  },
  {
    id: 'blueDye', name: 'Лазурная красильня', guild: 'painter', rarity: 'common', opener: true,
    num: { a: [4, 5, 7], b: [2, 3, 4] },
    effects: [{ on: 'pass', if: { lacks: 'blue' }, perLaunch: 'a', do: [{ op: 'paint', color: 'blue' }, { op: 'range', add: 'b' }] }],
    text: '[[paint|Красит]] {a:кубик|кубика|кубиков} в синий.',
    tip: 'Ставь в начале дороги: синие кубики едут дальше.',
  },
  {
    id: 'yellowDye', name: 'Шафрановая красильня', guild: 'painter', rarity: 'common', tags: ['trade'], opener: true,
    num: { a: [3, 4, 6], b: [1, 2, 3] },
    effects: [
      { on: 'pass', if: { lacks: 'yellow' }, perLaunch: 1, do: { op: 'coins', add: 'b' } },
      { on: 'pass', if: { lacks: 'yellow' }, perLaunch: 'a', do: { op: 'paint', color: 'yellow' } },
    ],
    text: '[[paint|Красит]] в жёлтый. Первый приносит монеты.',
    tip: 'Довези три жёлтых кубика до конца дороги.',
  },
  {
    id: 'dryer', name: 'Сушильня', guild: 'painter', rarity: 'common',
    num: { a: [6, 10, 16] },
    effects: [{ on: 'pass', if: { painted: true }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки [[paint|крашеным]] кубикам.',
    tip: 'Ставь после красильни, на изгибе дороги.',
  },
  {
    id: 'palette', name: 'Палитра', guild: 'painter', rarity: 'uncommon',
    num: { a: [4, 6, 10] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'paints', times: 'a' } } }],
    text: 'Добавляет очки за каждую [[paint|краску]].',
    tip: 'Ставь после двух разных красилен.',
  },
  {
    id: 'pattern', name: 'Набойная мастерская', guild: 'painter', rarity: 'uncommon',
    num: { a: [9, 14, 23] },
    effects: [{ on: 'pass', if: { prev: 'paint' }, do: { op: 'points', add: 'a' } }],
    text: 'Нужна та же [[paint|краска]], что у [[prev|прошлого]].',
    tip: 'Ставь рядом кубики одной краски.',
  },
  {
    id: 'signpainter', name: 'Вывесочник', guild: 'painter', rarity: 'uncommon',
    num: { a: [3, 5, 8], b: [10, 16, 26] },
    effects: [{ on: 'pass', perLaunch: 'a', do: [{ op: 'paint', color: 'prev' }, { op: 'points', add: 'b' }] }],
    text: '[[paint|Красит]] кубик так же, как [[prev|прошлый]].',
    tip: 'Первым пускай крашеный кубик: остальные станут такими же.',
  },
  {
    id: 'rainbowHouse', name: 'Радужный дом', guild: 'painter', rarity: 'rare',
    num: { a: [3, 5, 8], b: [10, 16, 26] },
    effects: [{ on: 'pass', once: true, perLaunch: 'a', do: [{ op: 'paint', color: 'all' }, { op: 'points', add: 'b' }] }],
    text: '[[paint|Красит]] {a:кубик|кубика|кубиков} во все краски.',
    tip: 'Довези три таких кубика до конца дороги.',
  },
  {
    id: 'tapestry', name: 'Гобеленовая', guild: 'painter', rarity: 'rare',
    num: { a: [4, 3, 2], b: [4, 7, 12] },
    effects: [{ on: 'pass', if: { painted: true, nth: 'a' }, perLaunch: 'b', do: { op: 'mult', add: 1 } }],
    text: 'Каждый {a}-й [[paint|крашеный]] кубик увеличивает множитель на 1. Максимум {b} за ход.',
    tip: 'Крась кубики раньше и ставь на изгибе дороги.',
  },
]

// ───────── Монахи: шестёрки, тишина и жертвы ─────────
const monk: BuildingDef[] = [
  {
    id: 'candleshop', name: 'Свечная лавка', guild: 'monk', rarity: 'common', tags: ['fire'], opener: true,
    num: { a: [10, 17, 28] },
    effects: [{ on: 'pass', if: { pips: [6] }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки шестёркам.',
    tip: 'Перебрасывай до шестёрок и ставь на изгибе дороги.',
  },
  {
    id: 'oratory', name: 'Молельня', guild: 'monk', rarity: 'common', opener: true,
    // Очки за каждое касание, а грань только раз: иначе у изгиба шестёрками доезжали почти все кубики.
    num: { a: [4, 8, 14] },
    effects: [{ on: 'pass', if: { pips: [1, 2, 3, 4, 5] }, once: true, do: { op: 'face', add: 1 } }, { on: 'pass', do: { op: 'points', add: 'a' } }],
    text: 'Поднимает грань на 1 [[once|раз за ход]]. Добавляет очки.',
    tip: 'Ставь у изгиба: очки приносит каждое касание.',
  },
  {
    id: 'hermitage', name: 'Скит', guild: 'monk', rarity: 'common', opener: true,
    num: { a: [12, 20, 32], b: 2 },
    effects: [{ on: 'pass', if: { maxActs: 'b' }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки, пока сработало мало зданий.',
    tip: 'Ставь в начале дороги, раньше других зданий.',
  },
  {
    id: 'cloister', name: 'Монастырский двор', guild: 'monk', rarity: 'common', opener: true,
    num: { a: [8, 14, 23] },
    effects: [{ on: 'pass', if: { alone: true }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки, если рядом нет зданий.',
    tip: 'Не строй вплотную к нему.',
  },
  {
    id: 'altar', name: 'Алтарь', guild: 'monk', rarity: 'uncommon', tags: ['fire'],
    num: { a: [3, 6, 10] },
    effects: [{ on: 'pass', if: { order: 'last' }, do: [{ op: 'leave', give: 1 }, { op: 'mult', add: 'a' }] }],
    text: '[[last|Последний кубик]] остаётся здесь. Казна получает его очки.',
    tip: 'Ставь в конце дороги. Последним пускай лишний кубик.',
  },
  {
    id: 'vespers', name: 'Вечерний звон', guild: 'monk', rarity: 'uncommon',
    num: { a: [5, 8, 13] },
    effects: [{ on: 'arrive', if: { pips: [6] }, to: 'street', do: { op: 'points', add: 'a' } }],
    text: 'Доехавшая шестёрка добавляет очки тем, кто ещё едет.',
    tip: 'Пускай шестёрки первыми. Дорога ему не нужна.',
  },
  {
    id: 'vow', name: 'Дом обета', guild: 'monk', rarity: 'uncommon',
    num: { a: [20, 32, 50] },
    effects: [{ on: 'pass', if: { noReroll: true }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки, если ты не перебрасывал.',
    tip: 'Запускай сразу после броска.',
  },
  {
    id: 'cathedral', name: 'Собор', guild: 'monk', rarity: 'rare',
    num: { a: [4, 6, 8], b: [1, 2, 3] },
    effects: [{ on: 'pass', if: { pips: [6] }, once: true, perLaunch: 'a', do: { op: 'mult', add: 'b' } }],
    text: 'Шестёрки увеличивают [[mult|множитель]]. Максимум {a} за ход.',
    tip: 'Перебрасывай до шестёрок. Копии тоже считаются.',
  },
  {
    id: 'reliquary', name: 'Реликварий', guild: 'monk', rarity: 'rare',
    num: { a: [2, 3, 4] },
    effects: [{ on: 'pass', if: { pips: [1, 2, 3, 4, 5] }, once: true, perLaunch: 'a', do: { op: 'face', add: 5 } }],
    text: 'Превращает {a:кубик|кубика|кубиков} в шестёрки.',
    tip: 'Ставь в начале дороги: дальше здания увидят шестёрки.',
  },
]

// ───────── Стеклодувы: хрупкое стекло и осколки ─────────
const glass: BuildingDef[] = [
  {
    id: 'glassworks', name: 'Стеклодувня', guild: 'glass', rarity: 'common', tags: ['fire'], opener: true,
    num: { a: [1, 2, 3] },
    effects: [{ on: 'pass', once: true, perLaunch: 'a', do: { op: 'kind', to: 'glass' } }],
    text: [
      '[[first|Первый кубик]] становится [[glass|стеклянным]] на ход.',
      'Первые {a} кубика становятся [[glass|стеклянными]] на ход.',
      'Первые {a} кубика становятся [[glass|стеклянными]] на ход.',
    ],
    tip: 'Ставь в конце дороги: стекло не успеет разбиться.',
  },
  {
    id: 'annealer', name: 'Печь отжига', guild: 'glass', rarity: 'common', gentle: true, opener: true,
    num: { a: [5, 8, 13], b: [3, 5, 8] },
    effects: [
      { on: 'pass', do: { op: 'points', add: 'b' } },
      { on: 'pass', if: { kind: 'glass' }, do: { op: 'points', add: 'a' } },
    ],
    text: 'Добавляет очки, [[glass|стеклу]] больше. Не бьёт его.',
    tip: 'Ставь после Стеклодувни, на изгибе дороги.',
  },
  {
    id: 'shardshop', name: 'Лавка осколков', guild: 'glass', rarity: 'common', tags: ['trade'],
    num: { a: [1, 2, 3] },
    effects: [
      { on: 'arrive', if: { kind: 'glass' }, perLaunch: 1, do: { op: 'coins', add: 'a' } },
      { on: 'broken', perLaunch: 1, do: { op: 'coins', add: 'a' } },
    ],
    text: 'Приносит монеты за [[glass|стекло]], целое и разбитое.',
    tip: 'Бери стеклянные кубики. Дорога ей не нужна.',
  },
  {
    id: 'bottlery', name: 'Бутылочная', guild: 'glass', rarity: 'common', gentle: true,
    num: { a: [8, 13, 21], b: 4 },
    effects: [{ on: 'pass', if: { minActs: 'b' }, do: { op: 'points', add: 'a' } }],
    text: 'Ждёт, пока сработают {b} здания. [[glass|Стекло]] не бьёт.',
    tip: 'Ставь в конце дороги, после других зданий.',
  },
  {
    id: 'chandelier', name: 'Люстра', guild: 'glass', rarity: 'uncommon',
    num: { a: [3, 6, 10] },
    effects: [
      { on: 'arrive', if: { kind: 'glass' }, to: 'street', do: { op: 'points', add: 'a' } },
      { on: 'broken', to: 'street', do: { op: 'points', add: 'a' } },
    ],
    text: 'Доехавшее [[glass|стекло]] добавляет очки тем, кто ещё едет.',
    tip: 'Пускай стекло первым. Дорога ей не нужна.',
  },
  {
    id: 'stainedglass', name: 'Витражная', guild: 'glass', rarity: 'uncommon', opener: true,
    num: { a: [6, 10, 16], b: [4, 7, 11] },
    effects: [
      { on: 'arrive', if: { kind: 'glass' }, do: { op: 'charge', add: 'a' } },
      { on: 'broken', do: { op: 'charge', add: 'a' } },
      { on: 'pass', do: { op: 'points', add: { base: 'b', per: 'charge' } } },
    ],
    text: 'Добавляет очки. За доехавшее и разбитое [[glass|стекло]] больше.',
    tip: 'Ставь в конце дороги, а стекло пускай первым.',
  },
  {
    id: 'bellows', name: 'Меха', guild: 'glass', rarity: 'uncommon',
    num: { a: [4, 7, 12] },
    effects: [{ on: 'always', do: { op: 'tune', of: 'glass', key: 'b', add: 'a' } }],
    text: '[[glass|Стекло]] выдержит ещё {a:здание|здания|зданий}.',
    tip: 'Ставь где угодно: дорога им не нужна.',
  },
  {
    id: 'crystalPalace', name: 'Хрустальный дворец', guild: 'glass', rarity: 'rare',
    num: { a: [0.5, 1, 1.5], b: [3.5, 4, 4.5] },
    effects: [{ on: 'always', do: { op: 'tune', of: 'glass', key: 'a', add: 'a' } }],
    text: '[[glass|Стекло]] умножает очки сильнее.',
    tip: 'Ставь где угодно: дорога ему не нужна.',
  },
  {
    id: 'kaleidoscope', name: 'Калейдоскоп', guild: 'glass', rarity: 'rare',
    num: { a: [2, 3, 4], b: [2, 3, 4] },
    effects: [{ on: 'broken', perLaunch: 'a', do: { op: 'twin', evenTwins: true, count: 'b' } }],
    text: 'Из разбитого [[glass|стекла]] вылетают [[copy|копии]].',
    tip: 'Бей стекло пораньше: копии проедут больше зданий.',
  },
]

// ───────── Могильщики: кубики, которые возвращаются сильнее ─────────
const grave: BuildingDef[] = [
  {
    id: 'graveyard', name: 'Погост', guild: 'grave', rarity: 'common',
    num: { a: [50, 80, 125] },
    effects: [{ on: 'pass', if: { order: 'last' }, do: [{ op: 'engrave', add: 'a' }, { op: 'leave', give: 1 }] }],
    text: '[[last|Последний кубик]] остаётся здесь. Его грань растёт [[forever|навсегда]].',
    tip: 'Последним ставь кубик, чью грань хочешь вырастить.',
  },
  {
    id: 'gravedigger', name: 'Дом могильщика', guild: 'grave', rarity: 'common', opener: true,
    num: { a: [1, 2, 3], b: [6, 10, 17] },
    effects: [{ on: 'pass', do: { op: 'points', add: { base: 'b', per: 'graves', times: 'a' } } }],
    text: 'Добавляет очки. За каждую [[grave|могилу]] ещё больше.',
    tip: 'Строй пораньше: могилы копятся всю игру.',
  },
  {
    id: 'coffinmaker', name: 'Гробовщик', guild: 'grave', rarity: 'common', tags: ['trade'],
    num: { a: [2, 3, 4] },
    effects: [{ on: 'grave', perLaunch: 1, do: { op: 'coins', add: 'a' } }],
    text: 'Приносит монеты за новую [[grave|могилу]].',
    tip: 'Построй ещё Погост. Дорога ему не нужна.',
  },
  {
    id: 'wake', name: 'Поминальная', guild: 'grave', rarity: 'common', opener: true,
    num: { a: [12, 20, 32], b: [20, 50, 120] },
    effects: [{ on: 'pass', if: { maxPoints: 'b' }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки слабым кубикам.',
    tip: 'Ставь в начале дороги, пока кубики слабые.',
  },
  {
    id: 'crypt', name: 'Склеп', guild: 'grave', rarity: 'uncommon',
    num: { a: [1, 2, 3], b: [4, 6, 10] },
    effects: [{ on: 'grave', perLaunch: 'a', do: [{ op: 'revive' }, { op: 'mult', add: 'b' }] }],
    text: 'Возвращает погибший кубик и увеличивает [[mult|множитель]].',
    tip: 'Построй ещё Погост: он даёт могилу каждый ход.',
  },
  {
    id: 'bonecarver', name: 'Костяная мастерская', guild: 'grave', rarity: 'uncommon', opener: true,
    num: { a: [20, 32, 50] },
    effects: [{ on: 'pass', if: { order: 'last' }, once: true, do: { op: 'engrave', pips: 'prev', add: 'a' } }],
    text: 'Вырезает [[last|последнему]] грань [[prev|прошлого]] [[forever|навсегда]].',
    tip: 'Последним ставь слабый кубик, а перед ним шестёрку.',
  },
  {
    id: 'chapelOfRest', name: 'Усыпальница', guild: 'grave', rarity: 'uncommon',
    num: { a: [22, 35, 55] },
    effects: [{ on: 'pass', if: { buried: true }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки кубику из [[grave|могилы]].',
    tip: 'Похорони каждый кубик хотя бы раз.',
  },
  {
    id: 'mausoleum', name: 'Мавзолей', guild: 'grave', rarity: 'rare',
    num: { a: [4, 3, 2] },
    effects: [{ on: 'pass', if: { order: 'first' }, once: true, do: { op: 'mult', add: { per: 'graves', each: 'a' } } }],
    text: '[[first|Первый кубик]] увеличивает множитель за [[grave|могилы]].',
    tip: 'Строй в конце игры, когда могил много.',
  },
  {
    id: 'hearse', name: 'Катафалк', guild: 'grave', rarity: 'rare',
    num: { a: [2, 3, 4] },
    effects: [{ on: 'grave', do: { op: 'sum', add: { per: 'points', times: 'a' } } }],
    text: 'Погибший кубик отдаёт больше очков.',
    tip: 'Построй ещё Погост. Дорога ему не нужна.',
  },
]

export const BUILDINGS_2: readonly BuildingDef[] = [...painter, ...monk, ...glass, ...grave]
