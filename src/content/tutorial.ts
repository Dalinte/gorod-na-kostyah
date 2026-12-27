import type { TutorialStep } from '../core/types.ts'

/** Первый забег: всё заранее известно, дань меньше обычной. */
export const TUTORIAL_RUN = {
  land: 'suburb',
  guilds: ['smith', 'mirror'],
  seed: 'first-dice',
  /** Начальных выборов нет: первое здание появляется после первого запуска. */
  startPicks: 0,
  tributes: [150, 900, 3500],
  firstRoll: [6, 6, 4, 3, 1],
  /** Первые предложения. В самом первом одна карта, дальше три, потом обычный жребий. */
  offers: [
    ['forge'],
    ['hammer', 'market', 'stones'],
    ['mirrorshop', 'portraitist', 'jade'],
  ],
  trial: 'humpback',
} as const

/**
 * Одна подсказка за раз. Следующая ждёт, пока игрок применит прошлую.
 * Предметы из `brings` въезжают на стол вместе со своей подсказкой, когда что въезжает, решает `src/ui/desk.ts`.
 */
export const TUTORIAL: readonly TutorialStep[] = [
  { id: 'roll', run: 1, scripted: true, when: 'runStart', at: 'rollButton', text: 'Брось кубики.', until: 'rolled' },
  { id: 'reroll', run: 1, scripted: true, when: 'rolled', at: 'tray', text: 'Две шестёрки уже дают Пару. Выбери остальные кубики и перебрось их.', until: 'rerolled' },
  { id: 'order', run: 1, when: 'orderPays', at: 'queue', insists: true, text: 'Порядок решает. Перетащи {кубик} {место}.', until: 'ordered' },
  { id: 'launch', run: 1, when: 'rerolled', at: 'launchButton', text: 'Запусти кубики. Они проедут по улице до казны.', until: 'launched' },
  { id: 'score', run: 1, when: 'scored', at: 'scales', text: 'Казна складывает очки кубиков и умножает сумму на комбинацию.', until: 'closed' },
  { id: 'tribute', run: 1, when: 'scored', at: 'rounds', brings: ['rounds'], text: 'За три запуска собери дань. Счёты показывают, сколько осталось.', until: 'closed' },
  { id: 'build', run: 1, scripted: true, when: 'offered', at: 'offers', brings: ['offers', 'stones'], text: 'Возьми Кузницу и поставь прямо на улицу. Улица обойдёт её сама.', until: 'taken' },
  { id: 'warm', run: 1, when: 'warmHand', at: 'warm', text: 'Чем теплее клетка, тем больше прибавка.', until: 'taken' },
  { id: 'touch', run: 1, scripted: true, when: 'taken', at: 'street', text: 'Улица касается Кузницы тремя клетками, поэтому каждый кубик получит её очки три раза.', until: 'rolled' },
  { id: 'why', run: 1, when: 'worked', at: 'scales', text: 'Наведи курсор на табличку казны, чтобы увидеть, откуда взялись очки.', until: 'closed' },
  { id: 'bend', run: 1, when: 'takenAgain', at: 'street', brings: ['range'], text: 'Потяни улицу мышью, чтобы изогнуть её. Новая клетка берёт булыжник из запаса, снятая возвращает.', until: 'bent' },
  { id: 'range', run: 1, when: 'firstStall', at: 'range', text: 'Этому кубику не хватило хода. Сократи улицу или добавь запас хода.', until: 'closed' },
  { id: 'trial', run: 1, when: 'trialShown', at: 'trial', text: 'Каждый третий раунд приносит испытание. Прочитай его правило и подготовься заранее.', until: 'closed' },
  { id: 'architect', run: 1, when: 'shopOpened', master: 'architect', at: 'architect', text: 'Зодчий поднимает здание на уровень. Такое же здание из предложения делает это бесплатно.', until: 'closed' },
  { id: 'mason', run: 1, when: 'shopOpened', master: 'mason', at: 'mason', text: 'Каменотёс продаёт булыжники. Ими удлиняют улицу.', until: 'closed' },
  { id: 'engraver', run: 1, when: 'shopOpened', master: 'engraver', at: 'engraver', text: 'Гравёр меняет одну грань кубика. Работа останется до конца забега.', until: 'closed' },
  { id: 'shop', run: 1, when: 'shopOpened', at: 'shop', text: 'Купи амулет. Он будет помогать до конца забега.', until: 'bought' },
  { id: 'hooks', run: 1, when: 'hung', at: 'hooks', text: 'Казна читает амулеты слева направо. Ставь левее те, что прибавляют, а правее те, что умножают.', until: 'closed' },
  { id: 'candles', run: 1, when: 'runEnded', at: 'oldCity', text: 'За забег ты получил свечи. Зажги ими дом на карте старого города.', until: 'nodeLit' },

  { id: 'offRoad', run: 2, when: 'offered', cards: ['coalyard', 'townhall'], at: 'offers', text: '{карта} приносит пользу и вдали от улицы. Наведи курсор на здание в городе, чтобы увидеть, кому оно поможет.', until: 'closed' },
  { id: 'wax', run: 2, when: 'shopOpened', master: 'wax', at: 'wax', text: 'Мастер по воску прибавляет каждому кубику ход до конца забега.', until: 'closed' },
  { id: 'joiner', run: 2, when: 'shopOpened', master: 'joiner', at: 'joiner', text: 'Краснодеревщик добавляет в лоток место для нового кубика.', until: 'closed' },
  { id: 'buyer', run: 2, when: 'shopOpened', master: 'buyer', at: 'buyer', text: 'Скупщик забирает лишний кубик и платит за него.', until: 'closed' },
  { id: 'roads', run: 2, when: 'roadsShown', at: 'roads', text: 'Выбери дорогу. Чем больше дань, тем лучше награда.', until: 'roadChosen' },
  { id: 'pieces', run: 2, when: 'pieceTaken', at: 'pieceBox', text: 'Положи деталь на улицу. Переставлять детали можно бесплатно.', until: 'closed' },
  { id: 'sign', run: 3, when: 'signLaid', at: 'street', text: 'Протяни от указателя боковую улицу. Если она вернётся назад, получится кольцо.', until: 'closed' },
]
