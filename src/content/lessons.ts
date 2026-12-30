import type { Cell, LessonDef } from '../core/types.ts'

/**
 * Уроки Предместья. Каждый начинается с показа: одно новое, рука ведёт один раз, ошибиться трудно. Дальше задача, и в ней руки нет:
 * неверное решение проигрывает, верное выигрывает, а почему, видно на поле. Что пробует игрок, перебирает `tests/lessons.test.ts`.
 *
 * Случая в уроке нет: что выпадет, записано строками `rolls`, и новая попытка даёт те же кубики. За ход не больше одного нового.
 * Слова подсказки не длиннее восьми и говорят, что нажать, а не как выиграть.
 */

/** Дорога с одним карманом: клетку (3, 2) она обходит с трёх сторон. */
const BEND: readonly Cell[] = [[0, 2], [1, 2], [2, 2], [2, 1], [3, 1], [4, 1], [4, 2], [5, 2], [6, 2]]
/** Три кармана подряд, от ворот к казне: (1, 2), (3, 1) и (5, 2). */
const WAVES: readonly Cell[] = [[0, 2], [0, 1], [1, 1], [2, 1], [2, 2], [3, 2], [4, 2], [4, 1], [5, 1], [6, 1], [6, 2]]
/** Пятнадцать клеток: пустой крюк у ворот и крюк вокруг клетки (4, 1). Кубики встают на втором. */
const LONG: readonly Cell[] = [[0, 2], [1, 2], [1, 3], [1, 4], [2, 4], [2, 3], [2, 2], [3, 2], [3, 1], [3, 0], [4, 0], [5, 0], [5, 1], [5, 2], [6, 2]]

export const LESSONS: readonly LessonDef[] = [
  {
    id: 'throw', name: 'Бросок', desk: ['rounds'],
    rounds: [
      {
        goal: 50,
        turns: [
          { rolls: [[6, 5, 3, 2, 1]] },
          // Две пятёрки. Перебрось остальные, и выпадет третья: сумма удвоится на глазах.
          { rolls: [[5, 5, 3, 6, 1], [3, 1, 5, 2, 4], [4, 2, 6, 3, 1]], desk: ['board'] },
        ],
        steps: [
          { id: 'throw.roll', when: 'runStart', at: 'rollButton', hand: { click: 'rollButton' }, text: 'Брось кубики.', until: 'rolled' },
          { id: 'throw.launch', when: 'rolled', turn: 1, at: 'launchButton', hand: { click: 'launchButton' }, text: 'Запусти кубики в казну.', until: 'launched' },
          { id: 'throw.goal', when: 'scored', at: 'rounds', text: 'Набери 50 очков за два хода.', until: 'closed' },
          { id: 'throw.spare', when: 'spare', turn: 2, at: 'spares', hand: { click: 'spare' }, text: 'Оставь пятёрки. Выбери три остальных кубика.', until: 'chosen' },
          { id: 'throw.reroll', when: 'chosen', turn: 2, at: 'rerollButton', hand: { click: 'rerollButton' }, text: 'Перебрось все три сразу.', until: 'rerolled' },
        ],
      },
      {
        // Мелкая пара рядом с шестёркой и пятёркой. Оставил крупные: не больше 36. Оставил двойки: приходят третья и четвёртая.
        goal: 60, puzzle: true,
        turns: [{ rolls: [[6, 2, 5, 2, 4], [6, 1, 2, 1, 4], [5, 1, 2, 4, 2]] }],
        help: [
          { id: 'throw.help.spare', when: 'spare', at: 'spares', hand: { click: 'spare' }, insists: true, text: 'Оставь двойки. Выбери три остальных кубика.', until: 'chosen' },
          { id: 'throw.help.reroll', when: 'chosen', at: 'rerollButton', hand: { click: 'rerollButton' }, insists: true, text: 'Перебрось их.', until: 'rerolled' },
        ],
      },
    ],
  },
  {
    id: 'house', name: 'Здание', desk: ['rounds', 'board', 'offers'],
    rounds: [
      {
        // Дорога прямая, и у неё все места одинаковы. Без Кузницы до цели не дойти.
        goal: 70, news: 'house', town: {},
        turns: [{ rolls: [[4, 4, 4, 6, 1]], cards: ['forge'] }],
        steps: [{ id: 'house.take', when: 'offered', card: 'forge', at: 'offers', hand: { drag: 'card', to: { cell: [3, 1] } }, text: 'Поставь Кузницу у дороги.', until: 'taken' }],
      },
      {
        // Та же карта, а дорога с изгибом. У прямого места касание одно, у поворота два, в кармане три.
        goal: 130, puzzle: true, town: { street: BEND },
        turns: [{ rolls: [[2, 2, 2, 5, 3]], cards: ['forge'], desk: ['undo'] }],
        help: [{ id: 'house.help.take', when: 'offered', at: 'offers', hand: { drag: 'card', to: { cell: [3, 2] } }, text: 'Поставь Кузницу сюда: три касания.', until: 'taken' }],
      },
      {
        // Выпал готовый Сет пятёрок, а Пекарня прибавляет чётным. Пятёрки приносят не больше 147, чётные от 207.
        goal: 180, news: 'bakery', puzzle: true, town: { street: BEND },
        turns: [{ rolls: [[5, 4, 5, 2, 5], [4, 1, 6, 6, 1], [2, 1, 4, 6, 4]], cards: ['bakery'], keep: [2, 4, 6] }],
        help: [
          { id: 'house.help.bakery', when: 'offered', at: 'offers', hand: { drag: 'card', to: { cell: [3, 2] } }, text: 'Поставь Пекарню сюда: три касания.', until: 'taken' },
          { id: 'house.help.even', when: 'spare', at: 'spares', hand: { click: 'spare' }, insists: true, text: 'Оставь чётные. Выбери остальные кубики.', until: 'chosen' },
          { id: 'house.help.reroll', when: 'chosen', at: 'rerollButton', hand: { click: 'rerollButton' }, insists: true, text: 'Перебрось их.', until: 'rerolled' },
        ],
      },
    ],
  },
  {
    id: 'bend', name: 'Дорога', desk: ['rounds', 'board', 'offers', 'undo'],
    rounds: [
      {
        // Кузница касается дороги одной клеткой. Потянул дорогу вокруг неё: касаний три.
        goal: 140, news: 'bend', bend: true, town: { houses: [{ def: 'forge', cell: [3, 1] }] },
        turns: [{ rolls: [[3, 3, 3, 6, 1]] }],
        steps: [{ id: 'bend.pull', when: 'bendPays', at: 'bend', hand: { drag: 'bend', to: 'bendTo' }, text: 'Потяни дорогу вокруг Кузницы.', until: 'bent' }],
      },
      {
        // Кузница уже обведена, но дорога на две клетки длиннее, чем проедет кубик. Кубики встают у самой Кузницы, и рука тянется спрямить там, а лишний здесь пустой крюк.
        goal: 140, puzzle: true, bend: true, town: { street: LONG, houses: [{ def: 'forge', cell: [4, 1] }] },
        turns: [{ rolls: [[4, 4, 4, 5, 2]], desk: ['range'] }],
        steps: [{ id: 'bend.range', when: 'nextRound', at: 'range', text: 'Кубик проедет максимум 13 клеток.', until: 'closed' }],
        help: [{ id: 'bend.help.cut', when: 'tooLong', at: { cell: [1, 4] }, hand: { drag: { cell: [1, 4] }, to: { cell: [1, 2] } }, text: 'Выпрями дорогу здесь: рядом нет зданий.', until: 'bent' }],
      },
    ],
  },
  {
    id: 'order', name: 'Порядок', desk: ['rounds', 'board', 'offers', 'undo'],
    rounds: [
      {
        // В первом ходу одинаковые легли рядом сами: видно, что делает здание. Во втором один кубик стоит между ними.
        goal: 170, news: 'order', town: { street: BEND, houses: [{ def: 'twinhouse', cell: [3, 2] }] },
        turns: [{ rolls: [[6, 6, 3, 2, 2]] }, { rolls: [[5, 5, 3, 5, 1]] }],
        steps: [{ id: 'order.sort', when: 'orderPays', turn: 2, at: 'queue', hand: { drag: 'queue', to: 'queueTo' }, insists: true, text: 'Перетащи кубик: порядок можно менять.', until: 'ordered' }],
      },
      {
        goal: 290, puzzle: true, town: { street: WAVES, houses: [{ def: 'twinhouse', cell: [3, 1] }] },
        turns: [{ rolls: [[6, 2, 6, 2, 6]], desk: ['pace'] }],
        help: [{ id: 'order.help.sort', when: 'orderPays', at: 'queue', hand: { drag: 'queue', to: 'queueTo' }, insists: true, text: 'Поставь одинаковые рядом.', until: 'ordered' }],
      },
    ],
  },
  {
    id: 'copy', name: 'Копия', desk: ['rounds', 'board', 'offers', 'undo', 'pace'],
    rounds: [
      {
        // Кузница стоит у казны: почти отовсюду копия успеет к ней и привезёт своё.
        goal: 100, news: 'copy', town: { street: WAVES, houses: [{ def: 'forge', cell: [5, 2] }] },
        turns: [{ rolls: [[6, 4, 3, 3, 1]], cards: ['mirrorshop'] }],
      },
      {
        // Все грани разные, поэтому Дому близнецов нужна копия. Он прибавит ей, только если стоит дальше мастерской.
        goal: 300, puzzle: true, town: { street: WAVES },
        turns: [{ rolls: [[4, 6, 2, 5, 3]], cards: ['twinhouse', 'mirrorshop'], picks: 2 }],
        help: [
          { id: 'copy.help.first', when: 'offered', card: 'mirrorshop', at: { card: 'mirrorshop' }, hand: { drag: { card: 'mirrorshop' }, to: { cell: [1, 2] } }, insists: true, text: 'Копируй раньше: поставь мастерскую у ворот.', until: 'taken' },
          { id: 'copy.help.then', when: 'offered', card: 'twinhouse', at: { card: 'twinhouse' }, hand: { drag: { card: 'twinhouse' }, to: { cell: [3, 1] } }, insists: true, text: 'Дом близнецов поставь дальше: он увидит копию.', until: 'taken' },
        ],
      },
    ],
  },
  {
    id: 'cards', name: 'Карты', desk: ['rounds', 'board', 'offers', 'undo', 'pace'],
    rounds: [
      {
        // Три знакомых здания: любое поможет, но одного хода мало. Во втором те же карты, и одна из них уже стоит в городе.
        goal: 100, news: 'cards', town: { street: BEND },
        turns: [{ rolls: [[5, 5, 3, 2, 1]], cards: ['forge', 'bakery', 'twinhouse'] }, { rolls: [[4, 4, 4, 6, 2]], cards: ['forge', 'bakery', 'twinhouse'] }],
        steps: [{ id: 'cards.same', when: 'sameCard', turn: 2, at: 'sameCard', hand: { drag: 'sameCard', to: 'sameHouse' }, text: 'Перетащи карту на такое же здание: оно улучшится.', until: 'taken' }],
      },
      {
        // Улучшить можно оба, но у Кузницы три касания, а у Пекарни одно. Мельница новая и оттого заманчивая, а встанет только туда, где касаний два.
        goal: 320, puzzle: true, town: { street: BEND, houses: [{ def: 'forge', cell: [3, 2] }, { def: 'bakery', cell: [3, 0] }] },
        turns: [{ rolls: [[5, 2, 5, 3, 5]], cards: ['bakery', 'mill', 'forge'] }],
        help: [{ id: 'cards.help.raise', when: 'offered', card: 'forge', at: { card: 'forge' }, hand: { drag: { card: 'forge' }, to: { cell: [3, 2] } }, text: 'Улучши Кузницу: у неё три касания.', until: 'taken' }],
      },
    ],
  },
  {
    id: 'shop', name: 'Лавка', desk: ['rounds', 'board', 'offers', 'undo', 'pace', 'coins'],
    rounds: [
      {
        // Хватает одного хода из трёх: два лишних приносят монеты.
        goal: 100, news: 'coins', town: { street: BEND, houses: [{ def: 'twinhouse', cell: [3, 2], level: 2 }] },
        turns: [{ rolls: [[5, 5, 5, 2, 1]] }, { rolls: [[6, 6, 6, 4, 1]] }, { rolls: [[4, 4, 4, 3, 1]] }],
        shop: ['horseshoe', 'cherries'],
      },
      {
        // Подкова помогает любому броску, но слабо. Вишни сильны на одинаковых, а их и просит Дом близнецов: город тот же, что в прошлом раунде.
        goal: 330, puzzle: true,
        turns: [{ rolls: [[4, 5, 4, 3, 1], [6, 1, 5, 2, 2], [1, 5, 5, 3, 4]] }],
        help: [
          { id: 'shop.help.buy', when: 'shopOpened', at: 'shop', hand: { click: { ware: 'cherries' } }, text: 'Купи Вишни: они прибавляют за одинаковые грани.', until: 'bought' },
          { id: 'shop.help.spare', when: 'spare', at: 'spares', hand: { click: 'spare' }, insists: true, text: 'Оставь четвёрки. Выбери остальные кубики.', until: 'chosen' },
          { id: 'shop.help.reroll', when: 'chosen', at: 'rerollButton', hand: { click: 'rerollButton' }, insists: true, text: 'Перебрось их.', until: 'rerolled' },
          { id: 'shop.help.sort', when: 'orderPays', at: 'queue', hand: { drag: 'queue', to: 'queueTo' }, insists: true, text: 'Поставь одинаковые рядом.', until: 'ordered' },
        ],
      },
    ],
  },
]
