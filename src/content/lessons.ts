import type { LessonDef } from '../core/types.ts'

/**
 * Уроки Предместья. В каждом одна новая вещь и задача, которую нельзя решить без неё: это проверяет `tests/lessons.test.ts`.
 * Цели, зёрна, броски и карты подбирает баланс. Слова подсказок не длиннее восьми слов: остальное показывает рука.
 */
export const LESSONS: readonly LessonDef[] = [
  {
    // Две шестёрки на столе. Перебрось остальные, и выпадет третья: сумма удвоится на глазах.
    id: 'throw', name: 'Бросок', seed: 'throw',
    goals: [80], turns: 3, rerolls: 2, range: 14, bend: false,
    rolls: [[6, 6, 4, 3, 1]],
    desk: ['rounds', 'board'],
    steps: [
      { id: 'throw.roll', when: 'runStart', at: 'rollButton', hand: { click: 'rollButton' }, text: 'Брось кубики.', until: 'rolled' },
      { id: 'throw.spare', when: 'rolled', at: 'tray', hand: { click: 'spare' }, text: 'Оставь шестёрки. Выбери остальные.', until: 'chosen' },
      { id: 'throw.reroll', when: 'chosen', at: 'rerollButton', hand: { click: 'rerollButton' }, text: 'Перебрось их.', until: 'rerolled' },
      { id: 'throw.launch', when: 'rerolled', at: 'launchButton', hand: { click: 'launchButton' }, text: 'Запусти кубики в казну.', until: 'launched' },
      { id: 'throw.goal', when: 'scored', at: 'rounds', text: 'Дойди до цели за три хода.', until: 'closed' },
    ],
    retry: 'Собирай одинаковые: три дают вдвое больше.',
  },
  {
    // Без домов сумма пяти кубиков до цели не дотянет. На саму дорогу дом пока не ставится: это следующий урок.
    id: 'house', name: 'Дом', news: 'house', seed: 'house',
    goals: [220], turns: 3, rerolls: 2, range: 14, bend: false,
    cards: [['forge'], ['bakery']],
    desk: ['rounds', 'board', 'offers'],
    steps: [
      { id: 'house.take', when: 'offered', at: 'offers', hand: { drag: 'card', to: 'warm' }, text: 'Поставь Кузницу у дороги.', until: 'taken' },
      { id: 'house.even', when: 'takenAgain', at: 'tray', text: 'Пекарня любит чётные: оставляй их.', until: 'rolled' },
    ],
    retry: 'Ставь дома вплотную к дороге.',
  },
  {
    // Кузница касается дороги одной клеткой. Потянул дорогу вокруг неё: касаний три. Второй дом встаёт прямо на дорогу.
    id: 'bend', name: 'Дорога', news: 'bend', seed: 'bend',
    goals: [500], turns: 3, rerolls: 2, range: 13, bend: true,
    houses: [{ def: 'forge', cell: [3, 1] }],
    cards: [[], ['forge']],
    desk: ['rounds', 'board', 'offers', 'range', 'undo'],
    steps: [
      { id: 'bend.pull', when: 'bendPays', at: 'bend', hand: { drag: 'bend', to: 'bendTo' }, text: 'Обведи дорогу вокруг Кузницы.', until: 'bent' },
      { id: 'bend.over', when: 'offered', at: 'offers', hand: { drag: 'card', to: 'warm' }, text: 'Поставь дом прямо на дорогу.', until: 'taken' },
    ],
    retry: 'Огибай дома дорогой: каждое касание приносит очки.',
  },
  {
    // Обычный раунд: перед каждым ходом выбор из трёх. Незнакомый дом среди карт не больше чем один.
    id: 'cards', name: 'Карты', news: 'cards', seed: 'cards',
    goals: [250, 1200], turns: 3, rerolls: 2, range: 13, bend: true,
    cards: [['forge', 'bakery', 'mill'], ['bakery', 'forge', 'hammer'], ['mill', 'forge', 'junkshop'], ['hammer', 'bakery', 'garden'], ['forge', 'mill', 'junkshop'], ['bakery', 'hammer', 'forge']],
    desk: ['rounds', 'board', 'offers', 'range', 'undo'],
    steps: [
      { id: 'cards.same', when: 'sameCard', at: 'offers', text: 'Такая же карта сделает дом сильнее.', until: 'closed' },
    ],
    retry: 'Бери дома, которым подходят твои кубики.',
  },
  {
    // Дорога уже огибает Дом близнецов. Вразброс он молчит, рядом срабатывает почти на каждом кубике.
    id: 'order', name: 'Порядок', news: 'order', seed: 'order',
    goals: [600], turns: 3, rerolls: 2, range: 13, bend: false,
    houses: [{ def: 'twinhouse', cell: [3, 2] }],
    street: [[0, 2], [1, 2], [2, 2], [2, 1], [3, 1], [4, 1], [4, 2], [5, 2], [6, 2]],
    rolls: [[6, 2, 6, 2, 6], [5, 3, 1, 5, 3]],
    desk: ['rounds', 'board', 'range'],
    steps: [
      { id: 'order.sort', when: 'orderPays', at: 'queue', hand: { drag: 'queue', to: 'queueTo' }, insists: true, text: 'Поставь одинаковые рядом.', until: 'ordered' },
    ],
    retry: 'Перед запуском ставь одинаковые рядом.',
  },
  {
    // Кузница стоит у казны. Копия, сделанная у ворот, проедет мимо неё и тоже соберёт очки, а сделанная в конце не успеет.
    id: 'copy', name: 'Копия', news: 'copy', seed: 'copy',
    goals: [900], turns: 3, rerolls: 2, range: 15, bend: true,
    houses: [{ def: 'forge', cell: [4, 2], level: 2 }],
    street: [[0, 2], [1, 2], [2, 2], [3, 2], [3, 1], [4, 1], [5, 1], [5, 2], [6, 2]],
    cards: [['mirrorshop'], ['twinhouse'], ['mirrorshop']],
    desk: ['rounds', 'board', 'offers', 'range', 'undo'],
    steps: [
      { id: 'copy.place', when: 'offered', at: 'offers', hand: { drag: 'card', to: 'warm' }, text: 'Ставь у ворот: копия соберёт больше.', until: 'taken' },
    ],
    retry: 'Копируй в начале дороги, а не в конце.',
  },
  {
    // Первый раунд лёгкий и приносит монеты, второй рассчитан на амулет.
    id: 'shop', name: 'Лавка', news: 'shop', seed: 'shop',
    goals: [300, 1800], turns: 3, rerolls: 2, range: 15, bend: true,
    houses: [{ def: 'forge', cell: [2, 2] }],
    street: [[0, 2], [1, 2], [1, 1], [2, 1], [3, 1], [3, 2], [4, 2], [5, 2], [6, 2]],
    cards: [['hammer', 'mirrorshop', 'bakery'], ['forge', 'twinhouse', 'mill'], ['bakery', 'mirrorshop', 'gatehouse'], ['forge', 'hammer', 'twinhouse'], ['mirrorshop', 'mill', 'bakery'], ['hammer', 'forge', 'garden']],
    shops: [['horseshoe', 'whistle']],
    desk: ['rounds', 'board', 'offers', 'range', 'undo', 'pace', 'coins', 'hooks'],
    steps: [
      { id: 'shop.buy', when: 'shopOpened', at: 'shop', hand: { click: 'shopItem' }, text: 'Купи амулет на монеты.', until: 'bought' },
    ],
    retry: 'Купи амулет: без него цель не взять.',
  },
]
