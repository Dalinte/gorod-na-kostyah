import type { TutorialStep } from '../core/types.ts'

/** Первый забег: всё заранее известно, дань меньше обычной. */
export const TUTORIAL_RUN = {
  land: 'suburb',
  guilds: ['smith', 'mirror'],
  seed: 'first-dice',
  /** Начальных выборов нет: первое здание появляется после первого запуска. */
  startPicks: 0,
  tributes: [150, 650, 1800],
  firstRoll: [6, 6, 4, 3, 1],
  /** Первые предложения. В самом первом одна карта, дальше три, потом обычный жребий. */
  offers: [
    ['forge'],
    ['hammer', 'market', 'stones'],
    ['mirrorshop', 'gatehouse', 'jade'],
  ],
  trial: 'humpback',
} as const

/** Одна подсказка за раз. Следующая ждёт, пока игрок применит прошлую. */
export const TUTORIAL: readonly TutorialStep[] = [
  { id: 'roll', run: 1, scripted: true, when: 'runStart', at: 'rollButton', text: 'Брось кубики.', until: 'rolled' },
  { id: 'reroll', run: 1, scripted: true, when: 'rolled', at: 'tray', text: 'Две шестёрки уже дают Пару. Выбери остальные кубики и перебрось их.', until: 'rerolled' },
  { id: 'launch', run: 1, when: 'rerolled', at: 'launchButton', text: 'Запусти кубики. Они проедут по улице до казны.', until: 'launched' },
  { id: 'score', run: 1, when: 'scored', at: 'scales', text: 'Казна складывает очки кубиков и умножает сумму на комбинацию.', until: 'closed' },
  { id: 'tribute', run: 1, when: 'closed', at: 'abacus', text: 'За три запуска собери дань. Счёты показывают, сколько осталось.', until: 'closed' },
  { id: 'build', run: 1, scripted: true, when: 'offered', at: 'offers', text: 'Возьми Кузницу и поставь прямо на улицу. Улица обойдёт её сама.', until: 'taken' },
  { id: 'touch', run: 1, scripted: true, when: 'taken', at: 'street', text: 'Теперь каждый кубик проедет мимо Кузницы три раза и три раза получит очки.', until: 'rolled' },
  { id: 'bend', run: 1, when: 'taken', at: 'street', text: 'Потяни улицу мышью, чтобы изогнуть её. Новая клетка берёт булыжник из запаса, снятая возвращает.', until: 'bent' },
  { id: 'orderTwin', run: 1, when: 'rolled', has: 'mirrorshop', at: 'tray', text: 'Первый кубик получит двойника. Перетащи вперёд тот, который хочешь удвоить.', until: 'ordered' },
  { id: 'orderFirst', run: 1, when: 'rolled', has: 'gatehouse', at: 'tray', text: 'Сторожка помогает первому кубику. Перетащи вперёд самый сильный.', until: 'ordered' },
  { id: 'range', run: 1, when: 'firstStall', at: 'range', text: 'Этому кубику не хватило хода. Сократи улицу или добавь запас хода.', until: 'closed' },
  { id: 'shop', run: 1, when: 'shopOpened', at: 'shop', text: 'Купи амулет. Он будет помогать до конца забега.', until: 'bought' },
  { id: 'hooks', run: 1, when: 'hung', at: 'hooks', text: 'Казна читает амулеты слева направо. Их можно менять местами.', until: 'closed' },
  { id: 'trial', run: 1, when: 'trialShown', at: 'trial', text: 'Каждый третий раунд приносит испытание. Прочитай его правило до броска.', until: 'closed' },
  { id: 'candles', run: 1, when: 'runEnded', at: 'oldCity', text: 'За забег ты получил свечи. Зажги ими дом на карте старого города.', until: 'nodeLit' },

  { id: 'offRoad', run: 2, when: 'offered', at: 'offers', text: 'Угольный двор и ратуша полезны и без улицы. Наведи курсор на здание, чтобы увидеть, кому оно поможет.', until: 'closed' },
  { id: 'upgrade', run: 2, when: 'shopOpened', at: 'shop', text: 'Зодчий поднимает здание на уровень. Такое же здание из предложения делает это бесплатно.', until: 'closed' },
  { id: 'roads', run: 2, when: 'roadsShown', at: 'roads', text: 'Выбери дорогу. Чем больше дань, тем лучше награда.', until: 'roadChosen' },
  { id: 'pieces', run: 2, when: 'pieceTaken', at: 'pieceBox', text: 'Положи деталь на улицу. Переставлять детали можно бесплатно.', until: 'closed' },
  { id: 'sign', run: 3, when: 'signLaid', at: 'street', text: 'Протяни от указателя боковую улицу. Если она вернётся назад, получится кольцо.', until: 'closed' },
]
