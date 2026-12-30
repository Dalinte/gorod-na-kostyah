import type { LessonDef } from '../core/types.ts'

/**
 * Уроки Предместья. В каждом одна новая вещь и задача, которую нельзя решить без неё: это проверяет `tests/lessons.test.ts`.
 * Цели, зёрна, броски и карты подбирает баланс: цель берёт каждый, кто слушает подсказки, какие бы кубики он ни оставлял (`tests/habits.test.ts`).
 * У каждой попытки своё зерно: проиграл, и «Ещё раз» бросает другие кубики. Слова подсказок не длиннее восьми слов: остальное показывает рука.
 */
export const LESSONS: readonly LessonDef[] = [
  {
    // Две шестёрки на столе. Перебрось остальные, и выпадет третья: сумма удвоится на глазах.
    id: 'throw', name: 'Бросок', seeds: ['throw-161', 'throw-38', 'throw-136'],
    goals: [100], turns: 3, rerolls: 2, range: 13, bend: false,
    rolls: [[6, 6, 4, 3, 1]],
    desk: ['rounds', 'board'],
    steps: [
      { id: 'throw.roll', when: 'runStart', at: 'rollButton', hand: { click: 'rollButton' }, text: 'Брось кубики.', until: 'rolled' },
      { id: 'throw.spare', when: 'rolled', at: 'spares', hand: { click: 'spare' }, text: 'Оставь шестёрки. Выбери три остальных кубика.', until: 'chosen' },
      { id: 'throw.reroll', when: 'chosen', at: 'rerollButton', hand: { click: 'rerollButton' }, text: 'Перебрось все три сразу.', until: 'rerolled' },
      { id: 'throw.launch', when: 'rerolled', at: 'launchButton', hand: { click: 'launchButton' }, text: 'Запусти кубики в казну.', until: 'launched' },
      { id: 'throw.goal', when: 'scored', at: 'rounds', text: 'Дойди до цели за три хода.', until: 'closed' },
    ],
    retry: 'Собирай одинаковые: три дают вдвое больше.',
  },
  {
    // Без домов сумма пяти кубиков до цели не дотянет. На саму дорогу дом пока не ставится: это следующий урок.
    // У поворота дом касается дороги дважды: две клетки лучше остальных, и выбор места настоящий.
    id: 'house', name: 'Здание', news: 'house', seeds: ['house-22', 'house-30', 'house-17'],
    goals: [270], turns: 3, rerolls: 2, range: 13, bend: false,
    street: [[0, 2], [1, 2], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [5, 2], [6, 2]],
    cards: [['forge'], ['bakery']],
    desk: ['rounds', 'board', 'offers'],
    steps: [
      { id: 'house.take', when: 'offered', card: 'forge', at: 'offers', hand: { drag: 'card', to: 'warm' }, text: 'Поставь Кузницу у дороги.', until: 'taken' },
      { id: 'house.even', when: 'takenAgain', at: 'tray', text: 'Пекарня любит чётные: оставляй их.', until: 'rerolled' },
    ],
    retry: 'Ставь здание у изгиба: дорога коснётся его дважды.',
  },
  {
    // Кузница касается дороги одной клеткой. Потянул дорогу вокруг неё: касаний три. Пекарня встаёт прямо на дорогу.
    id: 'bend', name: 'Дорога', news: 'bend', seeds: ['bend-15', 'bend-101', 'bend-73'],
    goals: [420], turns: 3, rerolls: 2, range: 13, bend: true,
    houses: [{ def: 'forge', cell: [3, 1] }],
    cards: [[], ['bakery']],
    desk: ['rounds', 'board', 'offers', 'range', 'undo'],
    steps: [
      { id: 'bend.pull', when: 'bendPays', at: 'bend', hand: { drag: 'bend', to: 'bendTo' }, text: 'Обведи дорогу вокруг Кузницы.', until: 'bent' },
      { id: 'bend.range', when: 'bent', at: 'range', text: 'Кубик проедет максимум 13 клеток.', until: 'closed' },
      { id: 'bend.over', when: 'offered', card: 'bakery', at: 'offers', hand: { drag: 'card', to: 'warm' }, text: 'Поставь Пекарню прямо на дорогу: дорога её обогнёт.', until: 'taken' },
    ],
    retry: 'Огибай здания дорогой: каждое касание приносит очки.',
  },
  {
    // Обычный раунд: перед каждым ходом выбор из трёх. Незнакомое здание среди карт не больше чем одно.
    // Кузница уже стоит у изгиба, три касания, и такая же карта лежит среди первых трёх: здесь улучшить её выгоднее, чем поставить вторую, и подсказка не спорит с числами.
    id: 'cards', name: 'Карты', news: 'cards', seeds: ['cards-5', 'cards-68', 'cards-77'],
    goals: [800, 2300], turns: 3, rerolls: 2, range: 13, bend: true,
    houses: [{ def: 'forge', cell: [3, 2] }],
    street: [[0, 2], [1, 2], [2, 2], [2, 1], [3, 1], [4, 1], [4, 2], [5, 2], [6, 2]],
    cards: [['forge', 'bakery', 'mill'], ['bakery', 'forge', 'hammer'], ['mill', 'forge', 'junkshop'], ['hammer', 'bakery', 'garden'], ['forge', 'mill', 'junkshop'], ['bakery', 'hammer', 'forge']],
    desk: ['rounds', 'board', 'offers', 'range', 'undo'],
    steps: [
      { id: 'cards.round', when: 'nextRound', at: 'rounds', text: 'Теперь цель больше.', until: 'closed' },
      { id: 'cards.same', when: 'sameCard', at: 'sameCard', hand: { drag: 'sameCard', to: 'sameHouse' }, text: 'Перетащи карту на такое же здание: оно улучшится.', until: 'taken' },
    ],
    retry: 'Бери здания, которым подходят твои кубики.',
  },
  {
    // Дорога уже огибает Дом близнецов. Вразброс он молчит, рядом срабатывает почти на каждом кубике.
    id: 'order', name: 'Порядок', news: 'order', seeds: ['order-550', 'order-315', 'order-213'],
    goals: [530], turns: 3, rerolls: 2, range: 13, bend: false,
    houses: [{ def: 'twinhouse', cell: [3, 2], level: 2 }],
    street: [[0, 2], [1, 2], [2, 2], [2, 1], [3, 1], [4, 1], [4, 2], [5, 2], [6, 2]],
    rolls: [[6, 2, 6, 2, 6], [5, 3, 1, 5, 3], [4, 1, 6, 4, 1]],
    desk: ['rounds', 'board', 'range'],
    steps: [
      { id: 'order.sort', when: 'orderPays', at: 'queue', hand: { drag: 'queue', to: 'queueTo' }, insists: true, text: 'Поставь одинаковые рядом: Дом близнецов добавит очки.', until: 'ordered' },
    ],
    retry: 'Перед запуском ставь одинаковые рядом.',
  },
  {
    // Дом близнецов стоит у казны и платит за одинаковые грани подряд. Копия едет сразу за своим кубиком, поэтому сделанная
    // у ворот получит всё, а сделанная в конце к нему опоздает. Без копий ему нужны одинаковые кубики рядом.
    id: 'copy', name: 'Копия', news: 'copy', seeds: ['copy-1075', 'copy-819', 'copy-584'],
    goals: [820], turns: 3, rerolls: 2, range: 13, bend: true,
    houses: [{ def: 'twinhouse', cell: [4, 2], level: 3 }],
    street: [[0, 2], [1, 2], [2, 2], [3, 2], [3, 1], [4, 1], [5, 1], [5, 2], [6, 2]],
    cards: [['mirrorshop'], ['mirrorshop'], ['mirrorshop']],
    desk: ['rounds', 'board', 'offers', 'range', 'undo'],
    steps: [
      { id: 'copy.place', when: 'offered', card: 'mirrorshop', at: 'offers', hand: { drag: 'card', to: 'warm' }, text: 'Поставь у ворот: копия соберёт очки по пути.', until: 'taken' },
    ],
    retry: 'Копируй в начале дороги, а не в конце.',
  },
  {
    // Первый раунд лёгкий и приносит монеты, второй рассчитан на амулет. В нём каждый бросок начинается с двух одинаковых: на Сете оба амулета сильны.
    id: 'shop', name: 'Лавка', news: 'coins', seeds: ['shop-536', 'shop-381', 'shop-568'],
    goals: [1500, 5300], turns: 3, rerolls: 2, range: 13, bend: true,
    houses: [{ def: 'forge', cell: [2, 2], level: 3 }, { def: 'bakery', cell: [4, 1], level: 2 }],
    street: [[0, 2], [1, 2], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2], [6, 2]],
    cards: [['hammer', 'mirrorshop', 'bakery'], ['forge', 'twinhouse', 'mill'], ['bakery', 'mirrorshop', 'gatehouse'], ['forge', 'hammer', 'twinhouse'], ['mirrorshop', 'mill', 'bakery'], ['hammer', 'forge', 'garden']],
    rolls: [[], [], [], [5, 5, 4, 2, 1], [6, 3, 6, 2, 1], [4, 2, 4, 3, 1]],
    shops: [['horseshoe', 'cherries']],
    desk: ['rounds', 'board', 'offers', 'range', 'undo', 'coins'],
    steps: [
      { id: 'shop.buy', when: 'shopOpened', at: 'shop', hand: { click: 'shopItem' }, text: 'Купи амулет на монеты.', until: 'bought' },
    ],
    retry: 'Купи амулет: без него цель не взять.',
    // Проиграл второй раунд: амулет уже куплен и остаётся.
    retryLater: 'Амулет уже помогает. Собирай Сет или Каре.',
  },
]
