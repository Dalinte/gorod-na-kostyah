import type { BuildingDef } from '../core/types.ts'
import { BUILDINGS_2 } from './buildings2.ts'

/**
 * Дома первой волны: 14 общих и 4 гильдии по 9. Вторая волна лежит в `buildings2.ts`.
 * Новый дом это новая строка. Что он делает, показывают значки из `effects`, фраза не длиннее восьми слов.
 * Число в тексте берётся из `num`, совет `tip` говорит, куда ставить и что бросать.
 */

// ───────── Общие ─────────
const town: BuildingDef[] = [
  {
    id: 'market', name: 'Рынок', guild: null, rarity: 'common', tags: ['trade'],
    num: { a: [8, 6, 4] },
    effects: [{ on: 'pass', if: { nth: 'a' }, do: { op: 'coins', add: 1 } }],
    text: 'Каждый {a}-й кубик, который едет мимо, приносит монету.',
    tip: 'Ставь у изгиба дороги: считается каждое касание.',
  },
  {
    id: 'mill', name: 'Мельница', guild: null, rarity: 'common', opener: true,
    num: { a: [4, 6, 10], b: [5, 8, 13] },
    effects: [
      { on: 'pass', do: { op: 'points', add: 'a' } },
      { on: 'pass', if: { terrain: 'water' }, do: { op: 'points', add: 'b' } },
    ],
    text: 'Добавляет очки. У воды ещё больше.',
    tip: 'Ставь на клетку рядом с водой.',
  },
  {
    id: 'bakery', name: 'Пекарня', guild: null, rarity: 'common', tags: ['fire'], opener: true,
    num: { a: [8, 13, 21] },
    effects: [{ on: 'pass', if: { pips: [2, 4, 6] }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки чётным граням.',
    tip: 'Оставляй чётные грани, остальные перебрасывай.',
  },
  {
    id: 'junkshop', name: 'Лавка старьёвщика', guild: null, rarity: 'common', opener: true,
    num: { a: [8, 13, 21] },
    effects: [{ on: 'pass', if: { pips: [1, 2, 3] }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки мелким граням.',
    tip: 'Выручает при плохом броске: оставляй 1, 2 и 3.',
  },
  {
    id: 'gatehouse', name: 'Сторожка', guild: null, rarity: 'common', opener: true,
    num: { a: [22, 36, 58] },
    effects: [{ on: 'pass', if: { order: 'first' }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки [[first|первому кубику]].',
    tip: 'Ставь у изгиба дороги, вперёд пускай лучший кубик.',
  },
  {
    id: 'school', name: 'Школа', guild: null, rarity: 'common',
    num: { a: [22, 36, 58] },
    effects: [{ on: 'pass', if: { prev: 'next' }, do: { op: 'points', add: 'a' } }],
    text: 'Нужна грань на 1 больше [[prev|прошлой]].',
    tip: 'Ставь кубики по возрастанию: 3, 4, 5.',
  },
  {
    id: 'garden', name: 'Сад', guild: null, rarity: 'common', opener: true,
    num: { a: [4, 6, 10] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'emptySides', times: 'a' } } }],
    text: 'Добавляет очки за пустые клетки рядом.',
    tip: 'Не строй рядом: место вокруг приносит очки.',
  },
  {
    id: 'sevens', name: 'Дом Семи', guild: null, rarity: 'uncommon',
    num: { a: [32, 52, 84] },
    effects: [{ on: 'pass', if: { prev: 'seven' }, do: { op: 'points', add: 'a' } }],
    text: 'Нужны две грани подряд с суммой 7.',
    tip: 'Ставь рядом 6 и 1, 5 и 2, 4 и 3.',
  },
  {
    id: 'chapel', name: 'Часовня', guild: null, rarity: 'uncommon',
    // Грань растёт только на 1, на любом уровне. Когда третий уровень поднимал на 3, шестёрками приезжали почти все кубики, и Большой покер выходил каждый ход.
    num: { a: [0, 14, 32] },
    effects: [{ on: 'pass', once: true, do: [{ op: 'face', add: 1 }, { op: 'points', add: 'a' }] }],
    text: [
      'Поднимает грань на 1 [[once|раз за ход]].',
      'Поднимает грань на 1 [[once|раз за ход]]. Добавляет очки.',
      'Поднимает грань на 1 [[once|раз за ход]]. Добавляет очки.',
    ],
    tip: 'Ставь в начале дороги: дальше здания увидят новую грань.',
  },
  {
    id: 'belfry', name: 'Колокольня', guild: null, rarity: 'uncommon',
    num: { a: [5, 8, 13] },
    effects: [{ on: 'act', do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки, когда срабатывает [[near|сосед]].',
    tip: 'Ставь вплотную к двум или трём зданиям.',
  },
  {
    id: 'barn', name: 'Амбар', guild: null, rarity: 'uncommon',
    num: { a: [5, 8, 13] },
    effects: [
      { on: 'pass', do: { op: 'charge', add: 'a' } },
      { on: 'pass', if: { order: 'last' }, do: [{ op: 'points', add: { per: 'charge' } }, { op: 'discharge' }] },
    ],
    text: 'Копит очки и отдаёт [[last|последнему кубику]].',
    tip: 'Ставь у изгиба дороги: каждое касание копит очки.',
  },
  {
    id: 'theatre', name: 'Театр', guild: null, rarity: 'uncommon',
    num: { a: [18, 30, 48] },
    effects: [{ on: 'pass', if: { newFace: true }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки каждой новой грани.',
    tip: 'Бросай разные грани: одинаковых он не замечает.',
  },
  {
    id: 'townhall', name: 'Ратуша', guild: null, rarity: 'uncommon',
    num: { a: [2, 1, 1], b: [1, 1, 2] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'buildings', each: 'a', times: 'b' } } }],
    text: 'Растёт вместе с городом.',
    tip: 'Строй больше зданий: каждое прибавляет ей силы.',
  },
  {
    id: 'weighhouse', name: 'Весовая', guild: null, rarity: 'uncommon', tags: ['trade'],
    num: { a: [8, 6, 4], b: [3, 5, 8] },
    effects: [{ on: 'pass', if: { nth: 'a' }, perLaunch: 'b', do: { op: 'mult', add: 1 } }],
    text: 'Каждый {a}-й [[pass|проезд]] увеличивает [[mult|множитель]] на 1. Максимум {b} за ход.',
    tip: 'Ставь на изгибе дороги: считается каждое касание.',
  },
]

// ───────── Кузнецы: очки копятся и остаются навсегда ─────────
const smith: BuildingDef[] = [
  {
    id: 'forge', name: 'Кузница', guild: 'smith', rarity: 'common', tags: ['fire'], opener: true,
    num: { a: [4, 10, 18] },
    effects: [{ on: 'pass', do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки каждому кубику.',
    tip: 'Ставь у изгиба дороги: каждое касание приносит очки.',
  },
  {
    id: 'furnace', name: 'Горн', guild: 'smith', rarity: 'common', tags: ['fire'], opener: true,
    num: { a: [1, 2, 3], b: [11, 20, 33] },
    effects: [
      { on: 'pass', do: { op: 'points', add: { base: 'a', per: 'charge', each: 2, times: 'a', max: 'b' } } },
      { on: 'pass', do: { op: 'charge', add: 1 } },
    ],
    text: '[[heat|Раскаляется]]: каждый проезд приносит больше прошлого. Остывает после хода.',
    tip: 'Ставь у изгиба дороги: чем больше проездов, тем жарче.',
  },
  {
    id: 'hammer', name: 'Молотобойня', guild: 'smith', rarity: 'common', opener: true,
    num: { a: [9, 15, 25] },
    effects: [{ on: 'pass', if: { pips: [4, 5, 6] }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки крупным граням.',
    tip: 'Оставляй шестёрки, пятёрки и четвёрки.',
  },
  {
    id: 'coalyard', name: 'Угольный двор', guild: 'smith', rarity: 'common',
    num: { a: [6, 9, 15] },
    effects: [{ on: 'always', to: 'neighbours', do: { op: 'boost', add: 'a' } }],
    text: 'Усиливает [[near|соседние]] здания.',
    tip: 'Ставь вплотную к Кузнице. Дорога ему не нужна.',
  },
  {
    id: 'engraver', name: 'Гравёрная', guild: 'smith', rarity: 'uncommon',
    num: { a: [45, 70, 115] },
    effects: [{ on: 'pass', if: { order: 'first' }, once: true, do: { op: 'engrave', add: 'a' } }],
    text: 'Усиливает грань [[first|первого кубика]] [[forever|навсегда]].',
    tip: 'Перебрасывай первый кубик до той же грани.',
  },
  {
    id: 'quench', name: 'Закалочная', guild: 'smith', rarity: 'uncommon',
    num: { a: [10, 18, 30], b: 20 },
    effects: [{ on: 'pass', if: { minPoints: 'b' }, do: { op: 'points', add: { base: 'a', per: 'points', each: 'b' } } }],
    text: 'Добавляет очки кубику, который уже набрал {b}.',
    tip: 'Ставь в конце дороги, после других зданий.',
  },
  {
    id: 'mint', name: 'Монетный двор', guild: 'smith', rarity: 'uncommon', tags: ['trade'],
    num: { a: [1, 2, 3], b: 20 },
    effects: [{ on: 'pass', if: { minPoints: 'b' }, once: true, perLaunch: 'a', do: { op: 'coins', add: 1 } }],
    text: [
      'Приносит монету за первый сильный кубик.',
      'Приносит монеты за {a} сильных кубика.',
      'Приносит монеты за {a} сильных кубика.',
    ],
    tip: 'Ставь в конце дороги: там кубики уже сильные.',
  },
  {
    id: 'brander', name: 'Клеймильня', guild: 'smith', rarity: 'rare',
    num: { a: [10, 17, 27] },
    effects: [{ on: 'pass', once: true, do: { op: 'engrave', add: 'a' } }],
    text: 'Усиливает каждую выпавшую грань [[forever|навсегда]].',
    tip: 'Строй пораньше: каждый ход делает грани сильнее.',
  },
  {
    id: 'blast', name: 'Домна', guild: 'smith', rarity: 'rare', tags: ['fire'],
    num: { a: [18, 45, 95] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'points', each: 3, max: 'a' } } }],
    text: 'Добавляет треть очков кубика. Максимум {a}.',
    tip: 'Ставь в конце дороги, на изгибе.',
  },
]

// ───────── Зеркальщики: копии и повторы ─────────
const mirror: BuildingDef[] = [
  {
    id: 'mirrorshop', name: 'Зеркальная мастерская', guild: 'mirror', rarity: 'common', opener: true,
    num: { a: [1, 2, 3] },
    effects: [{ on: 'pass', once: true, perLaunch: 'a', do: { op: 'twin' } }],
    text: [
      '[[copy|Копирует]] [[first|первый кубик]].',
      '[[copy|Копирует]] первые {a} кубика.',
      '[[copy|Копирует]] первые {a} кубика.',
    ],
    tip: 'Ставь в начале дороги: копия соберёт очки по пути.',
  },
  {
    id: 'twinhouse', name: 'Дом близнецов', guild: 'mirror', rarity: 'common', opener: true,
    num: { a: [6, 10, 16] },
    effects: [{ on: 'pass', if: { prev: 'same' }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки, если одинаковые кубики едут подряд.',
    tip: 'Ставь одинаковые кубики рядом в лотке.',
  },
  {
    id: 'gallery', name: 'Галерея', guild: 'mirror', rarity: 'common', opener: true,
    num: { a: [3, 4, 6], b: [15, 26, 42], c: [3, 6, 10] },
    effects: [{ on: 'pass', do: { op: 'points', add: { base: 'c', per: 'twins', times: 'a', max: 'b' } } }],
    text: 'Добавляет очки, с каждой [[copy|копией]] больше. Максимум {b}.',
    tip: 'Ставь после здания, которое копирует.',
  },
  {
    id: 'portraitist', name: 'Портретист', guild: 'mirror', rarity: 'uncommon',
    num: { a: [5, 14, 30] },
    effects: [{ on: 'pass', if: { order: 'last' }, do: [{ op: 'face', set: 'prev' }, { op: 'points', add: 'a' }] }],
    text: '[[last|Последний кубик]] повторяет [[prev|прошлый]] и получает очки.',
    tip: 'Последним ставь лишний кубик: он станет как предпоследний.',
  },
  {
    id: 'crooked', name: 'Кривое зеркало', guild: 'mirror', rarity: 'uncommon',
    num: { a: [8, 6, 4], b: [3, 5, 7] },
    effects: [{ on: 'pass', if: { nth: 'a' }, perLaunch: 'b', do: { op: 'twin', flip: true } }],
    text: 'Каждый {a}-й проезд даёт [[flip|перевёрнутую]] [[copy|копию]]. Максимум {b} за ход.',
    tip: 'Ставь на изгибе и бросай единицы: копии станут шестёрками.',
  },
  {
    id: 'echo', name: 'Дом эха', guild: 'mirror', rarity: 'common',
    num: { a: [2, 1, 1], b: [0, 0, 8] },
    effects: [{ on: 'pass', if: { nth: 'a' }, do: { op: 'repeat' } }, { on: 'pass', do: { op: 'points', add: 'b' } }],
    text: [
      'Через раз повторяет последнее сработавшее здание.',
      'Повторяет последнее сработавшее здание.',
      'Повторяет последнее сработавшее здание. Добавляет очки.',
    ],
    tip: 'Ставь сразу после самого сильного здания.',
  },
  {
    id: 'optician', name: 'Оптик', guild: 'mirror', rarity: 'uncommon',
    num: { a: [1.5, 1.75, 2] },
    effects: [{ on: 'pass', if: { twin: true }, once: true, do: { op: 'points', mul: 'a' } }],
    text: 'Умножает очки [[copy|копии]] [[once|раз за ход]].',
    tip: 'Ставь в конце дороги: копии уже набрали очки.',
  },
  {
    id: 'hall', name: 'Зеркальный зал', guild: 'mirror', rarity: 'rare',
    num: { a: [2, 1, 1], b: [0, 0, 5] },
    effects: [
      { on: 'always', to: 'neighbours', do: { op: 'encore', nth: 'a' } },
      { on: 'always', to: 'neighbours', do: { op: 'boost', add: 'b' } },
    ],
    text: [
      '[[near|Соседние]] здания через раз срабатывают дважды.',
      '[[near|Соседние]] здания срабатывают дважды.',
      '[[near|Соседние]] здания срабатывают дважды и сильнее.',
    ],
    tip: 'Окружи его лучшими зданиями.',
  },
  {
    id: 'factory', name: 'Фабрика копий', guild: 'mirror', rarity: 'rare',
    num: { a: [5, 4, 3] },
    effects: [{ on: 'pass', if: { nth: 'a' }, once: true, do: { op: 'twin', evenTwins: true } }],
    text: '[[copy|Копирует]] каждый {a}-й кубик, даже копию.',
    tip: 'Ставь в конце дороги, когда кубиков уже много.',
  },
]

// ───────── Шулеры: единицы, переворот, порядок и перебросы ─────────
const cheat: BuildingDef[] = [
  {
    id: 'den', name: 'Притон', guild: 'cheat', rarity: 'common', opener: true,
    num: { a: [9, 15, 26] },
    effects: [{ on: 'pass', if: { pips: [1] }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки единицам.',
    tip: 'Перебрасывай до единиц и ставь на изгибе дороги.',
  },
  {
    id: 'tumbler', name: 'Дом кувырка', guild: 'cheat', rarity: 'common', opener: true,
    num: { a: [4, 7, 12] },
    effects: [{ on: 'pass', do: [{ op: 'face', flip: true }, { op: 'points', add: 'a' }] }],
    text: '[[flip|Переворачивает]] кубик и добавляет очки.',
    tip: 'Считай касания: второе вернёт прежнюю грань.',
  },
  {
    id: 'grinder', name: 'Точильня', guild: 'cheat', rarity: 'common', opener: true,
    // Очки за каждое касание, а грань только раз: иначе у изгиба все кубики доезжали единицами.
    num: { a: [6, 11, 18] },
    effects: [{ on: 'pass', if: { pips: [2, 3, 4, 5, 6] }, once: true, do: { op: 'face', add: -1 } }, { on: 'pass', do: { op: 'points', add: 'a' } }],
    text: 'Стачивает грань на 1 [[once|раз за ход]]. Добавляет очки.',
    tip: 'Ставь у изгиба: очки приносит каждое касание.',
  },
  {
    id: 'cardtable', name: 'Шулерский стол', guild: 'cheat', rarity: 'common', opener: true,
    num: { a: [14, 23, 37] },
    effects: [{ on: 'pass', if: { prev: 'lower' }, do: { op: 'points', add: 'a' } }],
    text: 'Нужна грань меньше [[prev|прошлой]].',
    tip: 'Ставь кубики по убыванию: 5, 3, 1.',
  },
  {
    id: 'gambling', name: 'Игорный дом', guild: 'cheat', rarity: 'uncommon', opener: true,
    num: { a: [4, 7, 12] },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'rerolls', add: 1 } },
      { on: 'pass', do: { op: 'points', add: { per: 'rerollsLeft', times: 'a' } } },
    ],
    text: 'Даёт переброс. Добавляет очки за каждый оставшийся переброс.',
    tip: 'Запускай раньше: сбережённый переброс приносит очки.',
  },
  {
    id: 'pawnshop', name: 'Ломбард', guild: 'cheat', rarity: 'uncommon', tags: ['trade'],
    num: { a: [1, 2, 3] },
    effects: [{ on: 'pass', if: { order: 'first' }, once: true, do: [{ op: 'points', mul: 0.5 }, { op: 'coins', add: 'a' }] }],
    text: '[[first|Первый кубик]] меняет половину очков на монеты.',
    tip: 'Ставь в начале дороги, вперёд пускай слабый кубик.',
  },
  {
    id: 'filer', name: 'Краплёный цех', guild: 'cheat', rarity: 'uncommon',
    num: { a: [32, 50, 80] },
    effects: [{ on: 'pass', if: { order: 'first' }, once: true, do: { op: 'engrave', pips: 1, add: 'a' } }],
    text: 'Делает грань [[first|первого кубика]] единицей [[forever|навсегда]].',
    tip: 'Собирай единицы: они нужны Притону.',
  },
  {
    id: 'snakeeyes', name: 'Змеиные глаза', guild: 'cheat', rarity: 'rare',
    num: { a: [4, 6, 8], b: [1, 2, 3] },
    effects: [{ on: 'pass', if: { pips: [1] }, once: true, perLaunch: 'a', do: { op: 'mult', add: 'b' } }],
    text: 'Единицы увеличивают [[mult|множитель]]. Максимум {a} за ход.',
    tip: 'Перебрасывай до единиц. Копии тоже считаются.',
  },
  {
    id: 'jester', name: 'Шутовской двор', guild: 'cheat', rarity: 'rare',
    num: { a: [8, 20, 40] },
    effects: [{ on: 'pass', if: { pips: [1] }, once: true, do: [{ op: 'wild' }, { op: 'points', add: 'a' }] }],
    text: 'Единица становится [[wild|джокером]].',
    tip: 'Оставь одну единицу: она заменит любую грань.',
  },
]

// ───────── Дорожники: длина, повороты и кольца ─────────
const road: BuildingDef[] = [
  {
    id: 'stable', name: 'Конюшня', guild: 'road', rarity: 'common',
    num: { a: [3, 5, 8] },
    // Раньше клетки давал проезд, и указатель, который кубик встречал до Конюшни, о них ещё не знал: игрок поставил её у круга, а кубики на круг не свернули.
    effects: [{ on: 'always', do: { op: 'rule', rule: 'range', add: 'a' } }],
    text: 'Все кубики проедут дальше.',
    tip: 'Ставь в стороне: место у дороги нужнее другим зданиям.',
  },
  {
    id: 'milestone', name: 'Верстовая башня', guild: 'road', rarity: 'common', opener: true,
    num: { a: [3, 2, 1] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'steps', each: 'a' } } }],
    text: 'Добавляет очки за пройденный путь.',
    tip: 'Ставь в конце дороги. Чем она длиннее, тем лучше.',
  },
  {
    id: 'tavern', name: 'Трактир', guild: 'road', rarity: 'common',
    num: { a: [6, 10, 16] },
    effects: [{ on: 'pass', if: { turning: true }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет очки на повороте дороги.',
    tip: 'Ставь там, где дорога поворачивает.',
  },
  {
    id: 'pavers', name: 'Мостовая артель', guild: 'road', rarity: 'common', opener: true,
    num: { a: [4, 3, 2], b: 2 },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'streetCells', each: 'a', times: 'b' } } }],
    text: 'Добавляет очки за длину дороги.',
    tip: 'Удлиняй дорогу и ставь артель на изгибе.',
  },
  {
    id: 'fountain', name: 'Фонтан', guild: 'road', rarity: 'uncommon', opener: true,
    num: { a: [3, 4, 6], b: [12, 20, 32] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'visits', times: 'a', max: 'b' } } }],
    text: 'Каждый новый проезд кубика приносит больше.',
    tip: 'Ставь на дорогу: она обогнёт его с трёх сторон.',
  },
  {
    id: 'post', name: 'Почтовая станция', guild: 'road', rarity: 'uncommon', opener: true,
    num: { a: [3, 2, 1] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'range', each: 'a' } } }],
    text: 'Добавляет очки за оставшиеся [[cells|клетки]].',
    tip: 'Ставь в начале дороги, пока клеток много.',
  },
  {
    id: 'inn', name: 'Постоялый двор', guild: 'road', rarity: 'uncommon',
    num: { a: [14, 21, 32] },
    effects: [
      { on: 'pass', do: { op: 'points', add: { base: 'a', per: 'range', times: -1 } } },
      { on: 'stall', do: { op: 'sum', add: { per: 'points' } } },
    ],
    text: 'Любит усталые кубики. Принимает и тех, кто [[stall|не доехал]].',
    tip: 'Ставь в конце дороги, где клетки почти кончились.',
  },
  {
    id: 'turntable', name: 'Поворотный круг', guild: 'road', rarity: 'rare',
    num: { a: [3, 5, 7] },
    effects: [{ on: 'pass', once: true, do: [{ op: 'range', add: 'a' }, { op: 'back', cells: 'a' }] }],
    text: 'Возвращает кубик назад по дороге [[once|раз за ход]].',
    tip: 'Ставь сразу после лучших зданий: кубик проедет их снова.',
  },
  {
    id: 'arch', name: 'Триумфальная арка', guild: 'road', rarity: 'rare',
    num: { a: [1.5, 1.75, 2], b: 3 },
    effects: [{ on: 'pass', if: { visit: 'b' }, once: true, do: { op: 'points', mul: 'a' } }],
    text: 'Умножает очки на третьем проезде.',
    tip: 'Ставь на дорогу: она обогнёт её с трёх сторон.',
  },
]

export const BUILDINGS: readonly BuildingDef[] = [...town, ...smith, ...mirror, ...cheat, ...road, ...BUILDINGS_2]
