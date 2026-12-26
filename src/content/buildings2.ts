import type { BuildingDef } from '../core/types.ts'

/** Здания второй волны: красильщики, монахи, стеклодувы и могильщики. */

// ───────── Красильщики: краски и одноцветные наборы ─────────
const painter: BuildingDef[] = [
  {
    id: 'redDye', name: 'Алая красильня', guild: 'painter', rarity: 'common',
    num: { a: [3, 4, 6], b: [4, 7, 12] },
    effects: [{ on: 'pass', if: { lacks: 'red' }, perLaunch: 'a', do: [{ op: 'paint', color: 'red' }, { op: 'points', add: 'b' }] }],
    text: '[[paint|Красит]] в красный {a:кубик|кубика|кубиков} за запуск и добавляет каждому {b:очко|очка|очков}.',
    tip: 'Три красных кубика в казне уже прибавляют 2 к множителю. Вторая такая же красильня докрасит остальных.',
  },
  {
    id: 'blueDye', name: 'Лазурная красильня', guild: 'painter', rarity: 'common',
    num: { a: [4, 5, 7], b: [2, 3, 4] },
    effects: [{ on: 'pass', if: { lacks: 'blue' }, perLaunch: 'a', do: [{ op: 'paint', color: 'blue' }, { op: 'range', add: 'b' }] }],
    text: '[[paint|Красит]] в синий {a:кубик|кубика|кубиков} за запуск и даёт каждому {b:ход|хода|ходов}.',
    tip: 'Красит и удлиняет дорогу разом. Место ей у ворот.',
  },
  {
    id: 'yellowDye', name: 'Шафрановая красильня', guild: 'painter', rarity: 'common', tags: ['trade'],
    num: { a: [3, 4, 6], b: [1, 2, 3] },
    effects: [
      { on: 'pass', if: { lacks: 'yellow' }, perLaunch: 1, do: { op: 'coins', add: 'b' } },
      { on: 'pass', if: { lacks: 'yellow' }, perLaunch: 'a', do: { op: 'paint', color: 'yellow' } },
    ],
    text: '[[paint|Красит]] в жёлтый {a:кубик|кубика|кубиков} за запуск. Первый из них приносит {b:монету|монеты|монет}.',
    tip: 'Кормит лавку в каждом запуске и собирает свой набор.',
  },
  {
    id: 'dryer', name: 'Сушильня', guild: 'painter', rarity: 'common',
    num: { a: [6, 10, 16] },
    effects: [{ on: 'pass', if: { painted: true }, do: { op: 'points', add: 'a' } }],
    text: 'Крашеному кубику добавляет {a:очко|очка|очков}.',
    tip: 'Ставь после красилен и огибай улицей.',
  },
  {
    id: 'palette', name: 'Палитра', guild: 'painter', rarity: 'uncommon',
    num: { a: [4, 6, 10] },
    effects: [{ on: 'pass', do: { op: 'points', add: { per: 'paints', times: 'a' } } }],
    text: 'Добавляет по {a:очку|очка|очков} за каждую [[paint|краску]] на кубике.',
    tip: 'Не бойся красить один кубик дважды: краски не смешиваются, а складываются.',
  },
  {
    id: 'pattern', name: 'Набойная мастерская', guild: 'painter', rarity: 'uncommon',
    num: { a: [9, 14, 23] },
    effects: [{ on: 'pass', if: { prev: 'paint' }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет {a:очко|очка|очков}, если на кубике есть краска [[prev|предыдущего]].',
    tip: 'Держи кубики одной краски рядом в очереди.',
  },
  {
    id: 'signpainter', name: 'Вывесочник', guild: 'painter', rarity: 'uncommon',
    num: { a: [3, 5, 8], b: [10, 16, 26] },
    effects: [{ on: 'pass', perLaunch: 'a', do: [{ op: 'paint', color: 'prev' }, { op: 'points', add: 'b' }] }],
    text: '{a:раз|раза|раз} за запуск красит кубик в краски [[prev|предыдущего]] и добавляет ему {b:очко|очка|очков}.',
    tip: 'Ставь после красильни: докрасит тех, на кого ей не хватило краски.',
  },
  {
    id: 'rainbowHouse', name: 'Радужный дом', guild: 'painter', rarity: 'rare',
    num: { a: [3, 5, 8], b: [10, 16, 26] },
    effects: [{ on: 'pass', once: true, perLaunch: 'a', do: [{ op: 'paint', color: 'all' }, { op: 'points', add: 'b' }] }],
    text: 'Первые {a:кубик|кубика|кубиков} получают все три [[paint|краски]] и по {b:очку|очка|очков}.',
    tip: 'Такой кубик подходит в любой набор, а Палитра платит за него втройне.',
  },
  {
    id: 'tapestry', name: 'Гобеленовая', guild: 'painter', rarity: 'rare',
    num: { a: [4, 3, 2], b: [4, 7, 12] },
    effects: [{ on: 'pass', if: { painted: true, nth: 'a' }, perLaunch: 'b', do: { op: 'mult', add: 1 } }],
    text: 'Каждый {a}-й проезд крашеного кубика увеличивает [[mult|множитель]] на 1, но не больше чем на {b} за запуск.',
    tip: 'Огни её с трёх сторон или поставь у кольца.',
  },
]

// ───────── Монахи: шестёрки, тишина и жертвы ─────────
const monk: BuildingDef[] = [
  {
    id: 'candleshop', name: 'Свечная лавка', guild: 'monk', rarity: 'common', tags: ['fire'],
    num: { a: [10, 17, 28] },
    effects: [{ on: 'pass', if: { pips: [6] }, do: { op: 'points', add: 'a' } }],
    text: 'Шестёрке добавляет {a:очко|очка|очков}.',
    tip: 'Подними грани до шестёрок и огибай её улицей.',
  },
  {
    id: 'oratory', name: 'Молельня', guild: 'monk', rarity: 'common',
    num: { a: [4, 8, 14] },
    effects: [{ on: 'pass', if: { pips: [1, 2, 3, 4, 5] }, do: [{ op: 'face', add: 1 }, { op: 'points', add: 'a' }] }],
    text: 'Поднимает грань на 1 и добавляет {a:очко|очка|очков}. Шестёрку не трогает.',
    tip: 'Огни её улицей, и тройка выедет шестёркой.',
  },
  {
    id: 'hermitage', name: 'Скит', guild: 'monk', rarity: 'common',
    num: { a: [12, 20, 32], b: 2 },
    effects: [{ on: 'pass', if: { maxActs: 'b' }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет {a:очко|очка|очков} кубику, на котором сработало не больше {b} зданий.',
    tip: 'Любит тишину. Ставь его первым на улице.',
  },
  {
    id: 'cloister', name: 'Монастырский двор', guild: 'monk', rarity: 'common',
    num: { a: [8, 14, 23] },
    effects: [{ on: 'pass', if: { alone: true }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет {a:очко|очка|очков}, если рядом с ним нет других зданий.',
    tip: 'Обведи его улицей, и чужим зданиям не останется места.',
  },
  {
    id: 'altar', name: 'Алтарь', guild: 'monk', rarity: 'uncommon', tags: ['fire'],
    num: { a: [3, 6, 10] },
    effects: [{ on: 'pass', if: { order: 'last' }, do: [{ op: 'leave', give: 1 }, { op: 'mult', add: 'a' }] }],
    text: '[[last|Последний кубик]] остаётся здесь. Казна получает его очки, а [[mult|множитель]] растёт на {a}.',
    tip: 'Ставь последним кубик, который не нужен комбинации. Чем ближе алтарь к казне, тем больше тот накопит.',
  },
  {
    id: 'vespers', name: 'Вечерний звон', guild: 'monk', rarity: 'uncommon',
    num: { a: [5, 8, 13] },
    effects: [{ on: 'arrive', if: { pips: [6] }, to: 'street', do: { op: 'points', add: 'a' } }],
    text: 'Когда в казну въезжает шестёрка, все кубики на улице получают {a:очко|очка|очков}.',
    tip: 'Улица ему не нужна. Пускай шестёрки вперёд, а сильный кубик последним.',
  },
  {
    id: 'vow', name: 'Дом обета', guild: 'monk', rarity: 'uncommon',
    num: { a: [15, 24, 38] },
    effects: [{ on: 'pass', if: { noReroll: true }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет {a:очко|очка|очков}, если ты не перебрасывал кубики.',
    tip: 'С часовней и молельней хорош любой бросок, и перебросы не нужны.',
  },
  {
    id: 'cathedral', name: 'Собор', guild: 'monk', rarity: 'rare',
    num: { a: [4, 6, 8], b: [1, 2, 3] },
    effects: [{ on: 'pass', if: { pips: [6] }, once: true, perLaunch: 'a', do: { op: 'mult', add: 'b' } }],
    text: 'Первые {a:шестёрка|шестёрки|шестёрок} увеличивают [[mult|множитель]] на {b} каждая.',
    tip: 'Двойники шестёрок тоже считаются.',
  },
  {
    id: 'reliquary', name: 'Реликварий', guild: 'monk', rarity: 'rare',
    num: { a: [3, 5, 8] },
    effects: [{ on: 'pass', if: { pips: [1, 2, 3, 4, 5] }, once: true, perLaunch: 'a', do: { op: 'face', add: 5 } }],
    text: '{a:кубик|кубика|кубиков} за запуск становятся шестёрками.',
    tip: 'Ставь у ворот: дальше все здания увидят шестёрки, а в казне соберётся Пятерня.',
  },
]

// ───────── Стеклодувы: хрупкое стекло и осколки ─────────
const glass: BuildingDef[] = [
  {
    id: 'glassworks', name: 'Стеклодувня', guild: 'glass', rarity: 'common', tags: ['fire'],
    num: { a: [1, 2, 3] },
    effects: [{ on: 'pass', once: true, perLaunch: 'a', do: { op: 'kind', to: 'glass' } }],
    text: [
      '[[first|Первый кубик]] до конца запуска становится [[glass|стеклянным]].',
      'Первые {a} кубика до конца запуска становятся [[glass|стеклянными]].',
      'Первые {a} кубика до конца запуска становятся [[glass|стеклянными]].',
    ],
    tip: 'Ставь ближе к казне: стекло утроит то, что кубик уже набрал, и не успеет разбиться.',
  },
  {
    id: 'annealer', name: 'Печь отжига', guild: 'glass', rarity: 'common', gentle: true,
    num: { a: [8, 13, 21] },
    effects: [{ on: 'pass', if: { kind: 'glass' }, do: { op: 'points', add: 'a' } }],
    text: '[[glass|Стеклянному]] кубику добавляет {a:очко|очка|очков} и не трескает его.',
    tip: 'Единственное здание, которое стекло любит с трёх сторон.',
  },
  {
    id: 'shardshop', name: 'Лавка осколков', guild: 'glass', rarity: 'common', tags: ['trade'],
    num: { a: [1, 2, 3] },
    effects: [
      { on: 'arrive', if: { kind: 'glass' }, perLaunch: 1, do: { op: 'coins', add: 'a' } },
      { on: 'broken', perLaunch: 1, do: { op: 'coins', add: 'a' } },
    ],
    text: 'Первый доехавший [[glass|стеклянный]] кубик и первый разбитый приносят по {a:монете|монеты|монет}.',
    tip: 'Улица ей не нужна. Кубик, ставший стеклом на один запуск, бьётся без потерь.',
  },
  {
    id: 'bottlery', name: 'Бутылочная', guild: 'glass', rarity: 'common', gentle: true,
    num: { a: [8, 13, 21], b: 4 },
    effects: [{ on: 'pass', if: { minActs: 'b' }, do: { op: 'points', add: 'a' } }],
    text: 'Кубику, на котором сработало не меньше {b} зданий, добавляет {a:очко|очка|очков} и не трескает его.',
    tip: 'Место ей во второй половине улицы. Стекло мимо неё едет спокойно.',
  },
  {
    id: 'chandelier', name: 'Люстра', guild: 'glass', rarity: 'uncommon',
    num: { a: [4, 7, 11] },
    effects: [
      { on: 'arrive', if: { kind: 'glass' }, to: 'street', do: { op: 'points', add: 'a' } },
      { on: 'broken', to: 'street', do: { op: 'points', add: 'a' } },
    ],
    text: 'Когда [[glass|стеклянный]] кубик доезжает или разбивается, все кубики на улице получают {a:очко|очка|очков}.',
    tip: 'Пускай стекло вперёд: пока едут остальные, каждый осколок им на пользу.',
  },
  {
    id: 'stainedglass', name: 'Витражная', guild: 'glass', rarity: 'uncommon',
    num: { a: [7, 11, 18] },
    effects: [
      { on: 'arrive', if: { kind: 'glass' }, do: { op: 'charge', add: 'a' } },
      { on: 'broken', do: { op: 'charge', add: 'a' } },
      { on: 'pass', do: { op: 'points', add: { per: 'charge' } } },
    ],
    text: 'Добавляет по {a:очку|очка|очков} за каждый [[glass|стеклянный]] кубик, который в этом запуске уже доехал или разбился.',
    tip: 'Пускай стекло вперёд: Витражная платит всем, кто едет следом.',
  },
  {
    id: 'bellows', name: 'Меха', guild: 'glass', rarity: 'uncommon',
    num: { a: [4, 7, 12] },
    effects: [{ on: 'always', do: { op: 'tune', of: 'glass', key: 'b', add: 'a' } }],
    text: '[[glass|Стеклянный]] кубик выдерживает на {a:срабатывание|срабатывания|срабатываний} больше.',
    tip: 'Улица им не нужна. Дают стеклу проехать длинный квартал.',
  },
  {
    id: 'crystalPalace', name: 'Хрустальный дворец', guild: 'glass', rarity: 'rare',
    num: { a: [1, 1.5, 2], b: [4, 4.5, 5] },
    effects: [{ on: 'always', do: { op: 'tune', of: 'glass', key: 'a', add: 'a' } }],
    text: '[[glass|Стеклянный]] кубик умножает свои очки в казне не на 3, а на {b}.',
    tip: 'Улица ему не нужна. С ним даже один целый кубик решает раунд.',
  },
  {
    id: 'kaleidoscope', name: 'Калейдоскоп', guild: 'glass', rarity: 'rare',
    num: { a: [2, 3, 4], b: [2, 3, 4] },
    effects: [{ on: 'broken', perLaunch: 'a', do: { op: 'twin', evenTwins: true, count: 'b' } }],
    text: '{a:раз|раза|раз} за запуск из разбитого кубика вылетают [[twin|{b:двойник|двойника|двойников}]].',
    tip: 'Двойники стекла тоже стеклянные и тоже бьются.',
  },
]

// ───────── Могильщики: кубики, которые возвращаются сильнее ─────────
const grave: BuildingDef[] = [
  {
    id: 'graveyard', name: 'Погост', guild: 'grave', rarity: 'common',
    num: { a: [40, 65, 100] },
    effects: [{ on: 'pass', if: { order: 'last' }, do: [{ op: 'engrave', add: 'a' }, { op: 'leave', give: 1 }] }],
    text: '[[last|Последний кубик]] остаётся здесь и отдаёт казне свои очки. На его выпавшей грани навсегда [[engrave|гравируется]] {a:очко|очка|очков}.',
    tip: 'Каждый запуск растит один кубик. Ставь последним тот, чью грань хочешь вырастить.',
  },
  {
    id: 'gravedigger', name: 'Дом могильщика', guild: 'grave', rarity: 'common',
    num: { a: [1, 2, 3], b: [4, 8, 14] },
    effects: [{ on: 'pass', do: { op: 'points', add: { base: 'b', per: 'graves', times: 'a' } } }],
    text: 'Добавляет {b:очко|очка|очков} и ещё по {a} за каждую [[grave|могилу]] в городе.',
    tip: 'Построй рано: могилы копятся весь забег.',
  },
  {
    id: 'coffinmaker', name: 'Гробовщик', guild: 'grave', rarity: 'common', tags: ['trade'],
    num: { a: [1, 2, 3] },
    effects: [{ on: 'grave', perLaunch: 1, do: { op: 'coins', add: 'a' } }],
    text: 'Первая новая [[grave|могила]] за запуск приносит {a:монету|монеты|монет}.',
    tip: 'Улица ему не нужна. С Погостом платит в каждом запуске.',
  },
  {
    id: 'wake', name: 'Поминальная', guild: 'grave', rarity: 'common',
    num: { a: [12, 20, 32], b: [20, 50, 120] },
    effects: [{ on: 'pass', if: { maxPoints: 'b' }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет {a:очко|очка|очков} кубику, у которого их не больше {b}.',
    tip: 'Ставь у самых ворот, пока все кубики слабы.',
  },
  {
    id: 'crypt', name: 'Склеп', guild: 'grave', rarity: 'uncommon',
    num: { a: [1, 2, 3], b: [3, 5, 8] },
    effects: [{ on: 'grave', perLaunch: 'a', do: [{ op: 'revive' }, { op: 'mult', add: 'b' }] }],
    text: '{a:раз|раза|раз} за запуск новая [[grave|могила]] прибавляет {b} к [[mult|множителю]], а пропавший кубик возвращается в лоток.',
    tip: 'Улица ему не нужна. Жги дерево и бей стекло без потерь, а Погост даст могилу в каждом запуске.',
  },
  {
    id: 'bonecarver', name: 'Костяная мастерская', guild: 'grave', rarity: 'uncommon',
    num: { a: [20, 32, 50] },
    effects: [{ on: 'pass', if: { order: 'last' }, once: true, do: { op: 'engrave', pips: 'prev', add: 'a' } }],
    text: '[[last|Последнему кубику]] навсегда вырезает на выпавшей грани точки [[prev|предыдущего]] и [[engrave|гравирует]] {a} очков.',
    tip: 'За несколько раундов делает кубик, на котором одни шестёрки. Или одни единицы.',
  },
  {
    id: 'chapelOfRest', name: 'Усыпальница', guild: 'grave', rarity: 'uncommon',
    num: { a: [15, 24, 38] },
    effects: [{ on: 'pass', if: { buried: true }, do: { op: 'points', add: 'a' } }],
    text: 'Добавляет {a:очко|очка|очков} кубику, который уже лежал в [[grave|могиле]].',
    tip: 'Похорони по разу каждый кубик, и она заработает на всех.',
  },
  {
    id: 'mausoleum', name: 'Мавзолей', guild: 'grave', rarity: 'rare',
    num: { a: [3, 2, 1] },
    effects: [{ on: 'pass', if: { order: 'first' }, once: true, do: { op: 'mult', add: { per: 'graves', each: 'a' } } }],
    text: [
      '[[first|Первый кубик]] увеличивает [[mult|множитель]] на 1 за каждые [[grave|{a:могилу|могилы|могил}]] в городе.',
      '[[first|Первый кубик]] увеличивает [[mult|множитель]] на 1 за каждые [[grave|{a:могилу|могилы|могил}]] в городе.',
      '[[first|Первый кубик]] увеличивает [[mult|множитель]] на 1 за каждую [[grave|могилу]] в городе.',
    ],
    tip: 'К концу забега могил набирается два-три десятка.',
  },
  {
    id: 'hearse', name: 'Катафалк', guild: 'grave', rarity: 'rare',
    num: { a: [2, 3, 4] },
    effects: [{ on: 'grave', do: { op: 'sum', add: { per: 'points', times: 'a' } } }],
    text: 'Кубик, который разбился или остался на улице, отдаёт казне в {a} раза больше своих очков.',
    tip: 'Улица ему не нужна. С ним Погост и растит кубик, и кормит казну.',
  },
]

export const BUILDINGS_2: readonly BuildingDef[] = [...painter, ...monk, ...glass, ...grave]
