import type { BuildingDef } from '../core/types.ts'
import { BUILDINGS_2 } from './buildings2.ts'

/**
 * Здания первой волны: 14 общих и 4 гильдии по 9. Вторая волна лежит в `buildings2.ts`.
 * Новое здание это новая строка. Числа в тексте берутся из `num`.
 */

// ───────── Общие ─────────
const town: BuildingDef[] = [
  {
    id: 'market', name: 'Рынок', guild: null, rarity: 'common', tags: ['trade'],
    num: { a: [8, 6, 4] },
    effects: [{ on: 'pass', if: { nth: 'a' }, do: { op: 'coins', add: 1 } }],
    text: 'Каждый {a}-й проезд приносит монету.',
    tip: 'Поставь его внутрь изгиба: считается каждый проезд, а не каждый кубик.',
  },
  {
    id: 'mill', name: 'Мельница', guild: null, rarity: 'common',
    num: { a: [4, 6, 10], b: [5, 8, 13] },
    effects: [
      { on: 'pass', do: { op: 'points', add: 'a' } },
      { on: 'pass', if: { terrain: 'water' }, do: { op: 'points', add: 'b' } },
    ],
    text: 'Добавляет кубику {a:очко|очка|очков}, а если стоит у воды, ещё {b}.',
    tip: 'Найди клетку между улицей и водой и подведи к ней улицу.',
  },
  {
    id: 'bakery', name: 'Пекарня', guild: null, rarity: 'common', tags: ['fire'],
    num: { a: [8, 13, 21] },
    effects: [{ on: 'pass', if: { pips: [2, 4, 6] }, do: { op: 'points', add: 'a' } }],
    text: 'Чётной грани добавляет {a:очко|очка|очков}.',
    tip: 'Оставляй чётные грани при броске, и пекарня сработает на каждом кубике.',
  },
  {
    id: 'junkshop', name: 'Лавка старьёвщика', guild: null, rarity: 'common',
    num: { a: [8, 13, 21] },
    effects: [{ on: 'pass', if: { pips: [1, 2, 3] }, do: { op: 'points', add: 'a' } }],
    text: '[[small|Мелкой]] грани добавляет {a:очко|очка|очков}.',
    tip: 'Спасает неудачный бросок и дружит с шулерами.',
  },
  {
    id: 'gatehouse', name: 'Сторожка', guild: null, rarity: 'common',
    num: { a: [22, 36, 58] },
    effects: [{ on: 'pass', if: { order: 'first' }, do: { op: 'points', add: 'a' } }],
    text: '[[first|Первому кубику]] добавляет {a:очко|очка|очков}.',
    tip: 'Растит один сильный кубик. Отправляй первым того, кого дальше умножат.',
  },
  {
    id: 'school', name: 'Школа', guild: null, rarity: 'common',
    num: { a: [22, 36, 58] },
    effects: [{ on: 'pass', if: { prev: 'next' }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет {a:очко|очка|очков}, если грань на 1 больше, чем у [[prev|предыдущего кубика]].',
    tip: 'Собирай ряд и выпускай кубики по возрастанию.',
  },
  {
    id: 'garden', name: 'Сад', guild: null, rarity: 'common',
    num: { a: [4, 6, 10] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'emptySides', times: 'a' } } }],
    text: 'Добавляет по {a:очку|очка|очков} за каждую пустую клетку рядом с собой.',
    tip: 'Силён, пока города мало. Береги вокруг него пустое место.',
  },
  {
    id: 'sevens', name: 'Дом Семи', guild: null, rarity: 'uncommon',
    num: { a: [32, 52, 84] },
    effects: [{ on: 'pass', if: { prev: 'seven' }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет {a:очко|очка|очков}, если грани этого и [[prev|предыдущего кубика]] в сумме дают 7.',
    tip: 'Чередуй в очереди 6 и 1, 5 и 2, 4 и 3.',
  },
  {
    id: 'chapel', name: 'Часовня', guild: null, rarity: 'uncommon',
    num: { a: [1, 2, 3] },
    effects: [{ on: 'pass', once: true, do: { op: 'face', add: 'a' } }],
    text: '[[once|Однажды]] поднимает грань на {a}. Шестёрку не меняет.',
    tip: 'Ставь ближе к воротам: дальше все здания увидят новую грань.',
  },
  {
    id: 'belfry', name: 'Колокольня', guild: null, rarity: 'uncommon',
    num: { a: [5, 8, 13] },
    effects: [{ on: 'act', do: { op: 'points', add: 'a' } }],
    text: 'Когда срабатывает [[near|соседнее]] здание, добавляет кубику {a:очко|очка|очков}.',
    tip: 'Ей не нужна улица. Поставь её между двумя-четырьмя занятыми зданиями.',
  },
  {
    id: 'barn', name: 'Амбар', guild: null, rarity: 'uncommon',
    num: { a: [5, 8, 13] },
    effects: [
      { on: 'pass', do: { op: 'charge', add: 'a' } },
      { on: 'pass', if: { order: 'last' }, do: [{ op: 'points', add: { per: 'charge' } }, { op: 'discharge' }] },
    ],
    text: 'Копит по {a:очку|очка|очков} с каждого проезда и отдаёт всё [[last|последнему кубику]].',
    tip: 'Собирает силу всего запуска в одном кубике. Дальше поставь здание, которое умножает.',
  },
  {
    id: 'theatre', name: 'Театр', guild: null, rarity: 'uncommon',
    num: { a: [18, 30, 48] },
    effects: [{ on: 'pass', if: { newFace: true }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет {a:очко|очка|очков} грани, которой в этом запуске здесь ещё не было.',
    tip: 'Любит ряды и разные грани. С одинаковыми кубиками почти молчит.',
  },
  {
    id: 'townhall', name: 'Ратуша', guild: null, rarity: 'uncommon',
    num: { a: [2, 1, 1], b: [1, 1, 2] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'buildings', each: 'a', times: 'b' } } }],
    text: [
      'Добавляет по 1 очку за каждые 2 здания в городе.',
      'Добавляет по 1 очку за каждое здание в городе.',
      'Добавляет по {b:очку|очка|очков} за каждое здание в городе.',
    ],
    tip: 'Растёт вместе с городом. К концу забега обгоняет почти всех.',
  },
  {
    id: 'weighhouse', name: 'Весовая', guild: null, rarity: 'uncommon', tags: ['trade'],
    num: { a: [8, 6, 4], b: [3, 5, 8] },
    effects: [{ on: 'pass', if: { nth: 'a' }, perLaunch: 'b', do: { op: 'mult', add: 1 } }],
    text: 'Каждый {a}-й проезд увеличивает [[mult|множитель]] на 1, но не больше чем на {b} за запуск.',
    tip: 'Ставь там, где проезжают чаще всего: на кольце или у толпы двойников.',
  },
]

// ───────── Кузнецы: очки копятся и остаются навсегда ─────────
const smith: BuildingDef[] = [
  {
    id: 'forge', name: 'Кузница', guild: 'smith', rarity: 'common', tags: ['fire'],
    num: { a: [4, 10, 18] },
    effects: [{ on: 'pass', do: { op: 'points', add: 'a' } }],
    text: 'Добавляет кубику {a:очко|очка|очков}.',
    tip: 'Работает на любом кубике. Огни её улицей с трёх сторон.',
  },
  {
    id: 'furnace', name: 'Горн', guild: 'smith', rarity: 'common', tags: ['fire'],
    num: { a: [1, 2, 3], b: [11, 20, 33] },
    effects: [
      { on: 'pass', do: { op: 'points', add: { base: 'a', per: 'charge', each: 2, times: 'a', max: 'b' } } },
      { on: 'pass', do: { op: 'charge', add: 1 } },
    ],
    text: 'Добавляет {a:очко|очка|очков}. За каждые 2 проезда [[heat|раскаляется]] ещё на {a}, но не больше {b}.',
    tip: 'Чем больше проездов за запуск, тем он горячее. Кольцо и двойники раскаляют его добела.',
  },
  {
    id: 'hammer', name: 'Молотобойня', guild: 'smith', rarity: 'common',
    num: { a: [4, 10, 20] },
    effects: [{ on: 'pass', if: { pips: [4, 5, 6] }, do: { op: 'points', add: { base: 'a', per: 'pips' } } }],
    text: '[[big|Крупной]] грани добавляет столько очков, сколько на ней точек, и ещё {a}.',
    tip: 'Оставляй при броске шестёрки и пятёрки: на них она сильнее Кузницы.',
  },
  {
    id: 'coalyard', name: 'Угольный двор', guild: 'smith', rarity: 'common',
    num: { a: [6, 9, 15] },
    effects: [{ on: 'always', to: 'neighbours', do: { op: 'boost', add: 'a' } }],
    text: '[[near|Соседние]] здания добавляют на {a:очко|очка|очков} больше.',
    tip: 'Ему не нужна улица. Помогает любым зданиям, которые добавляют очки.',
  },
  {
    id: 'engraver', name: 'Гравёрная', guild: 'smith', rarity: 'uncommon',
    num: { a: [35, 55, 90] },
    effects: [{ on: 'pass', if: { order: 'first' }, once: true, do: { op: 'engrave', add: 'a' } }],
    text: '[[first|Первому кубику]] навсегда [[engrave|гравирует]] {a:очко|очка|очков} на выпавшей грани.',
    tip: 'Построй рано и выпускай первым один и тот же кубик.',
  },
  {
    id: 'quench', name: 'Закалочная', guild: 'smith', rarity: 'uncommon',
    num: { a: [10, 18, 30], b: 20 },
    effects: [{ on: 'pass', if: { minPoints: 'b' }, do: { op: 'points', add: { base: 'a', per: 'points', each: 'b' } } }],
    text: 'Кубику, у которого не меньше {b} очков, добавляет {a:очко|очка|очков} и ещё по 1 за каждые {b} его очков.',
    tip: 'Место ей в конце улицы, после всех, кто добавляет очки: сильный кубик растёт быстрее слабого.',
  },
  {
    id: 'mint', name: 'Монетный двор', guild: 'smith', rarity: 'uncommon', tags: ['trade'],
    num: { a: [1, 2, 3], b: 20 },
    effects: [{ on: 'pass', if: { minPoints: 'b' }, once: true, perLaunch: 'a', do: { op: 'coins', add: 1 } }],
    text: [
      'Первый кубик, у которого не меньше {b} очков, приносит монету.',
      'Первые {a} кубика, у которых не меньше {b} очков, приносят по монете.',
      'Первые {a} кубика, у которых не меньше {b} очков, приносят по монете.',
    ],
    tip: 'Один сильный кубик за запуск уже кормит лавку.',
  },
  {
    id: 'brander', name: 'Клеймильня', guild: 'smith', rarity: 'rare',
    num: { a: [10, 17, 27] },
    effects: [{ on: 'pass', once: true, do: { op: 'engrave', add: 'a' } }],
    text: 'Навсегда [[engrave|гравирует]] {a:очко|очка|очков} на выпавшей грани каждого кубика.',
    tip: 'С каждым запуском весь запас становится ценнее. Чем раньше, тем лучше.',
  },
  {
    id: 'blast', name: 'Домна', guild: 'smith', rarity: 'rare', tags: ['fire'],
    num: { a: [18, 45, 95] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'points', each: 3, max: 'a' } } }],
    text: 'Добавляет треть очков кубика, но не больше {a}.',
    tip: 'Ставь в конец улицы и огибай: каждый проезд считает треть заново.',
  },
]

// ───────── Зеркальщики: двойники и повторы ─────────
const mirror: BuildingDef[] = [
  {
    id: 'mirrorshop', name: 'Зеркальная мастерская', guild: 'mirror', rarity: 'common',
    num: { a: [1, 2, 3] },
    effects: [{ on: 'pass', once: true, perLaunch: 'a', do: { op: 'twin' } }],
    text: [
      '[[first|Первый кубик]] получает [[twin|двойника]].',
      'Первые {a} кубика получают по [[twin|двойнику]].',
      'Первые {a} кубика получают по [[twin|двойнику]].',
    ],
    tip: 'Двойник везёт половину очков своего кубика, но в комбинацию не входит. Первым пускай самый дорогой.',
  },
  {
    id: 'twinhouse', name: 'Дом близнецов', guild: 'mirror', rarity: 'common',
    num: { a: [6, 10, 16] },
    effects: [{ on: 'pass', if: { prev: 'same' }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет {a:очко|очка|очков}, если грань такая же, как у [[prev|предыдущего кубика]].',
    tip: 'Ставь равные грани рядом. Двойник едет сразу за своим кубиком и всегда подходит.',
  },
  {
    id: 'gallery', name: 'Галерея', guild: 'mirror', rarity: 'common',
    num: { a: [3, 4, 6], b: [12, 20, 32] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'twins', times: 'a', max: 'b' } } }],
    text: 'Добавляет по {a:очку|очка|очков} за каждого [[twin|двойника]] в этом запуске, но не больше {b}.',
    tip: 'Ставь после всех зданий, которые делают двойников.',
  },
  {
    id: 'portraitist', name: 'Портретист', guild: 'mirror', rarity: 'common',
    num: { a: [4, 8, 14] },
    effects: [
      { on: 'pass', if: { order: 'last' }, do: { op: 'face', set: 'prev' } },
      { on: 'pass', if: { prev: 'same' }, do: { op: 'points', add: 'a' } },
    ],
    text: '[[last|Последнему кубику]] придаёт грань [[prev|предыдущего]]. Каждый раз, когда грани совпали, добавляет {a:очко|очка|очков}.',
    tip: 'Превращает Пару в Тройню: последним ставь лишний кубик, а перед ним одну из одинаковых граней.',
  },
  {
    id: 'crooked', name: 'Кривое зеркало', guild: 'mirror', rarity: 'uncommon',
    num: { a: [8, 6, 4], b: [3, 5, 7] },
    effects: [{ on: 'pass', if: { nth: 'a' }, perLaunch: 'b', do: { op: 'twin', flip: true } }],
    text: 'Каждый {a}-й проезд даёт кубику [[twin|двойника]] с [[flip|обратной гранью]], но не больше {b} за запуск.',
    tip: 'Считает проезды, поэтому любит изгибы. Делает из единиц шестёрки.',
  },
  {
    id: 'echo', name: 'Дом эха', guild: 'mirror', rarity: 'uncommon',
    num: { a: [2, 1, 1], b: [0, 0, 8] },
    effects: [{ on: 'pass', if: { nth: 'a' }, do: { op: 'repeat' } }, { on: 'pass', do: { op: 'points', add: 'b' } }],
    text: [
      'На каждом {a}-м проезде повторяет действие здания, которое сработало на кубике перед ним.',
      'Повторяет действие здания, которое сработало на кубике перед ним.',
      'Повторяет действие здания, которое сработало на кубике перед ним, и добавляет {b:очко|очка|очков}.',
    ],
    tip: 'Поставь сразу после самого сильного здания.',
  },
  {
    id: 'optician', name: 'Оптик', guild: 'mirror', rarity: 'uncommon',
    num: { a: [1.5, 1.75, 2] },
    effects: [{ on: 'pass', if: { twin: true }, once: true, do: { op: 'points', mul: 'a' } }],
    text: [
      '[[once|Однажды]] увеличивает очки [[twin|двойника]] в {a} раза.',
      '[[once|Однажды]] увеличивает очки [[twin|двойника]] в {a} раза.',
      '[[once|Однажды]] удваивает очки [[twin|двойника]].',
    ],
    tip: 'Место ему у самой казны, когда двойники уже набрали очки.',
  },
  {
    id: 'hall', name: 'Зеркальный зал', guild: 'mirror', rarity: 'rare',
    num: { a: [2, 1, 1], b: [0, 0, 5] },
    effects: [
      { on: 'always', to: 'neighbours', do: { op: 'encore', nth: 'a' } },
      { on: 'always', to: 'neighbours', do: { op: 'boost', add: 'b' } },
    ],
    text: [
      'Каждое {a}-е срабатывание [[near|соседних]] зданий повторяется.',
      '[[near|Соседние]] здания срабатывают дважды.',
      '[[near|Соседние]] здания срабатывают дважды и добавляют на {b:очко|очка|очков} больше.',
    ],
    tip: 'Окружи его зданиями, мимо которых ездят чаще всего.',
  },
  {
    id: 'factory', name: 'Фабрика двойников', guild: 'mirror', rarity: 'rare',
    num: { a: [5, 4, 3] },
    effects: [{ on: 'pass', if: { nth: 'a' }, once: true, do: { op: 'twin', evenTwins: true } }],
    text: [
      'Каждый {a}-й кубик получает [[twin|двойника]], даже если он сам двойник.',
      'Каждый {a}-й кубик получает [[twin|двойника]], даже если он сам двойник.',
      'Каждый {a}-й кубик получает [[twin|двойника]], даже если он сам двойник.',
    ],
    tip: 'Ставь в конец: она удваивает всю толпу, которую собрали до неё.',
  },
]

// ───────── Шулеры: единицы, переворот, порядок и перебросы ─────────
const cheat: BuildingDef[] = [
  {
    id: 'den', name: 'Притон', guild: 'cheat', rarity: 'common',
    num: { a: [9, 15, 26] },
    effects: [{ on: 'pass', if: { pips: [1] }, do: { op: 'points', add: 'a' } }],
    text: 'Единице добавляет {a:очко|очка|очков}.',
    tip: 'Перебрасывай до единиц и огибай его улицей.',
  },
  {
    id: 'tumbler', name: 'Дом кувырка', guild: 'cheat', rarity: 'common',
    num: { a: [4, 7, 12] },
    effects: [{ on: 'pass', do: [{ op: 'face', flip: true }, { op: 'points', add: 'a' }] }],
    text: 'Переворачивает кубик на [[flip|обратную грань]] и добавляет {a:очко|очка|очков}.',
    tip: 'Один проезд меняет грань, второй возвращает её. Считай, с какой стороны выедет кубик.',
  },
  {
    id: 'grinder', name: 'Точильня', guild: 'cheat', rarity: 'common',
    num: { a: [8, 14, 22] },
    effects: [{ on: 'pass', if: { pips: [2, 3, 4, 5, 6] }, do: [{ op: 'face', add: -1 }, { op: 'points', add: 'a' }] }],
    text: 'Стачивает грань на 1 и добавляет {a:очко|очка|очков}. Единицу не трогает.',
    tip: 'Огни её улицей, и двойки с тройками доедут до Притона единицами.',
  },
  {
    id: 'cardtable', name: 'Шулерский стол', guild: 'cheat', rarity: 'common',
    num: { a: [14, 23, 37] },
    effects: [{ on: 'pass', if: { prev: 'lower' }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет {a:очко|очка|очков}, если грань меньше, чем у [[prev|предыдущего кубика]].',
    tip: 'Выпускай кубики по убыванию.',
  },
  {
    id: 'gambling', name: 'Игорный дом', guild: 'cheat', rarity: 'uncommon',
    num: { a: [4, 7, 12] },
    effects: [
      { on: 'always', do: { op: 'rule', rule: 'rerolls', add: 1 } },
      { on: 'pass', do: { op: 'points', add: { per: 'rerollsLeft', times: 'a' } } },
    ],
    text: 'Даёт ещё один переброс. Добавляет кубику по {a:очку|очка|очков} за каждый неистраченный переброс.',
    tip: 'Каждый бросок это выбор: искать комбинацию или беречь перебросы ради очков.',
  },
  {
    id: 'pawnshop', name: 'Ломбард', guild: 'cheat', rarity: 'uncommon', tags: ['trade'],
    num: { a: [1, 2, 3] },
    effects: [{ on: 'pass', if: { order: 'first' }, once: true, do: [{ op: 'points', mul: 0.5 }, { op: 'coins', add: 'a' }] }],
    text: '[[first|Первый кубик]] оставляет здесь половину очков и приносит {a:монету|монеты|монет}.',
    tip: 'Ставь у самых ворот и пускай вперёд слабый кубик.',
  },
  {
    id: 'filer', name: 'Краплёный цех', guild: 'cheat', rarity: 'uncommon',
    num: { a: [25, 40, 65] },
    effects: [{ on: 'pass', if: { order: 'first' }, once: true, do: { op: 'engrave', pips: 1, add: 'a' } }],
    text: '[[first|Первому кубику]] навсегда стачивает выпавшую грань до единицы и [[engrave|гравирует]] на ней {a:очко|очка|очков}.',
    tip: 'За несколько раундов делает кубик, на котором одни единицы.',
  },
  {
    id: 'snakeeyes', name: 'Змеиные глаза', guild: 'cheat', rarity: 'rare',
    num: { a: [4, 6, 8], b: [1, 2, 3] },
    effects: [{ on: 'pass', if: { pips: [1] }, once: true, perLaunch: 'a', do: { op: 'mult', add: 'b' } }],
    text: 'Первые {a:единица|единицы|единиц} увеличивают [[mult|множитель]] на {b} каждая.',
    tip: 'Двойники единиц тоже считаются.',
  },
  {
    id: 'jester', name: 'Шутовской двор', guild: 'cheat', rarity: 'rare',
    num: { a: [8, 20, 40] },
    effects: [{ on: 'pass', if: { pips: [1] }, once: true, do: [{ op: 'wild' }, { op: 'points', add: 'a' }] }],
    text: 'Единица становится [[wild|джокером]] и получает {a:очко|очка|очков}.',
    tip: 'Две единицы и три шестёрки доедут как пять одинаковых.',
  },
]

// ───────── Дорожники: длина, повороты и кольца ─────────
const road: BuildingDef[] = [
  {
    id: 'stable', name: 'Конюшня', guild: 'road', rarity: 'common',
    num: { a: [3, 5, 8] },
    effects: [{ on: 'pass', once: true, do: { op: 'range', add: 'a' } }],
    text: '[[once|Однажды]] даёт кубику {a:ход|хода|ходов}.',
    tip: 'Каждый лишний ход это ещё одна клетка изгиба.',
  },
  {
    id: 'milestone', name: 'Верстовая башня', guild: 'road', rarity: 'common',
    num: { a: [3, 2, 1] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'steps', each: 'a' } } }],
    text: [
      'Добавляет по 1 очку за каждые 3 клетки, которые проехал кубик.',
      'Добавляет по 1 очку за каждые 2 клетки, которые проехал кубик.',
      'Добавляет по 1 очку за каждую клетку, которую проехал кубик.',
    ],
    tip: 'Место ей у самой казны, в конце длинной улицы.',
  },
  {
    id: 'tavern', name: 'Трактир', guild: 'road', rarity: 'common',
    num: { a: [6, 10, 16] },
    effects: [{ on: 'pass', if: { turning: true }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет кубику {a:очко|очка|очков}, если улица рядом поворачивает.',
    tip: 'Ставь снаружи угла. Извилистая улица кормит несколько трактиров.',
  },
  {
    id: 'pavers', name: 'Мостовая артель', guild: 'road', rarity: 'common',
    num: { a: [4, 3, 2], b: [8, 6, 4] },
    effects: [
      { on: 'pass', do: { op: 'points', add: { per: 'streetCells', each: 'a' } } },
      { on: 'pass', if: { nth: 'b' }, do: { op: 'stones', add: 1 } },
    ],
    text: 'Добавляет по 1 очку за каждые {a} клетки улицы. Каждый {b}-й проезд приносит булыжник.',
    tip: 'Сама кормит себя: булыжники удлиняют улицу, а длинная улица приносит больше очков.',
  },
  {
    id: 'fountain', name: 'Фонтан', guild: 'road', rarity: 'uncommon',
    num: { a: [3, 4, 6], b: [12, 20, 32] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'visits', times: 'a', max: 'b' } } }],
    text: 'Добавляет {a:очко|очка|очков}. С каждым новым проездом того же кубика добавка растёт ещё на {a}, пока не дойдёт до {b}.',
    tip: 'Обогни его улицей с трёх сторон, а если есть кольцо, поставь внутрь него.',
  },
  {
    id: 'post', name: 'Почтовая станция', guild: 'road', rarity: 'uncommon',
    num: { a: [3, 2, 1] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'range', each: 'a' } } }],
    text: [
      'Добавляет по 1 очку за каждые 3 [[range|хода]], которые остались у кубика.',
      'Добавляет по 1 очку за каждые 2 [[range|хода]], которые остались у кубика.',
      'Добавляет по 1 очку за каждый [[range|ход]], который остался у кубика.',
    ],
    tip: 'Ставь у ворот, пока запас хода полон.',
  },
  {
    id: 'inn', name: 'Постоялый двор', guild: 'road', rarity: 'uncommon',
    num: { a: [14, 21, 32] },
    effects: [
      { on: 'pass', do: { op: 'points', add: { base: 'a', per: 'range', times: -1 } } },
      { on: 'stall', do: { op: 'sum', add: { per: 'points' } } },
    ],
    text: 'Добавляет {a:очко|очка|очков}, но на 1 меньше за каждый оставшийся [[range|ход]]. [[stall|Застрявший]] рядом кубик отдаёт казне все очки.',
    tip: 'Любит усталых: ставь в конце длинной улицы, где ход почти кончился.',
  },
  {
    id: 'turntable', name: 'Поворотный круг', guild: 'road', rarity: 'rare',
    num: { a: [3, 5, 7] },
    effects: [{ on: 'pass', once: true, do: [{ op: 'range', add: 'a' }, { op: 'back', cells: 'a' }] }],
    text: '[[once|Однажды]] возвращает кубик на {a:клетку|клетки|клеток} назад и даёт ему столько же [[range|ходов]].',
    tip: 'Ставь сразу за самым плотным кварталом: кубик проедет его ещё раз.',
  },
  {
    id: 'arch', name: 'Триумфальная арка', guild: 'road', rarity: 'rare',
    num: { a: [1.5, 1.75, 2], b: 3 },
    effects: [{ on: 'pass', if: { visit: 'b' }, once: true, do: { op: 'points', mul: 'a' } }],
    text: [
      'Увеличивает в {a} раза очки кубика, который проезжает мимо в {b}-й раз.',
      'Увеличивает в {a} раза очки кубика, который проезжает мимо в {b}-й раз.',
      'Удваивает очки кубика, который проезжает мимо в {b}-й раз.',
    ],
    tip: 'Обогни её с трёх сторон или поставь у кольца.',
  },
]

export const BUILDINGS: readonly BuildingDef[] = [...town, ...smith, ...mirror, ...cheat, ...road, ...BUILDINGS_2]
