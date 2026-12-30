import type { PieceDef } from '../core/types.ts'
import { STARS } from './rules.ts'

/** Детали дороги. Лежат на её клетках, переставляются бесплатно. */
export const PIECES: readonly PieceDef[] = [
  {
    id: 'ramp', name: 'Горка', rarity: 'common', num: { a: 3 },
    effects: [{ on: 'always', do: { op: 'rule', rule: 'range', add: 'a' } }],
    text: 'Все кубики проедут дальше.',
    tip: 'Клади на любую клетку: она удлиняет путь всем.',
  },
  {
    id: 'bump', name: 'Ухаб', rarity: 'common', num: { a: 6 }, leans: 'road',
    effects: [{ on: 'pass', do: [{ op: 'range', add: -1 }, { op: 'points', add: 'a' }] }],
    text: 'Отнимает клетку, но добавляет очки.',
    tip: 'Клади, если клеток хватает.',
  },
  {
    id: 'signLoop', name: 'Указатель «По кругу»', rarity: 'rare', num: {}, leans: 'road',
    // Две клетки за каждый проезд: большое кольцо выгоднее двух клеток, между которыми кубик мечется туда и обратно.
    effects: [{ on: 'pass', do: { op: 'range', add: -2 } }],
    sign: { loop: true },
    text: 'Пускает кубик по кругу, пока хватает [[cells|клеток]].',
    tip: 'Веди вторую дорогу назад, мимо лучших зданий.',
  },
  {
    id: 'signEven', name: 'Указатель «Чётные»', rarity: 'common', num: {}, leans: 'road', effects: [],
    sign: { pips: [2, 4, 6] },
    text: 'Открывает вторую дорогу. На неё сворачивают чётные грани.',
    tip: 'Поставь Пекарню у второй дороги.',
  },
  {
    id: 'signSmall', name: 'Указатель «Мелочь»', rarity: 'common', num: {}, leans: 'road', effects: [],
    sign: { pips: [1, 2, 3] },
    text: 'Открывает вторую дорогу. На неё сворачивают мелкие грани.',
    tip: 'Поставь Лавку старьёвщика у второй дороги.',
  },
  {
    id: 'signTurns', name: 'Указатель «По очереди»', rarity: 'common', num: {}, leans: 'road', effects: [],
    sign: { every: 2 },
    text: 'Открывает вторую дорогу. На неё сворачивает каждый второй кубик.',
    tip: 'Порядком в лотке решай, кто куда поедет.',
  },
  {
    id: 'bridge', name: 'Мост', rarity: 'common', num: {}, effects: [], bridge: true, leans: 'road',
    text: 'Ведёт дорогу над водой или другой дорогой.',
    tip: 'Обведи здание с четырёх сторон.',
  },
  {
    id: 'square', name: 'Площадь', rarity: 'rare', num: { a: 1 },
    effects: [{ on: 'always', to: 'sides', do: { op: 'encore', nth: 'a' } }],
    text: 'Здания рядом срабатывают здесь дважды.',
    tip: 'Клади туда, где дорога касается двух зданий.',
  },
]

/** Звезда на поле. Это не деталь игрока: её кладёт сама игра, а `a` каждый раунд своё, см. `STARS`. */
export const STAR: PieceDef = {
  id: 'star', name: 'Звезда', rarity: 'common', num: { a: STARS.worth[0] },
  effects: [{ on: 'pass', do: { op: 'points', add: 'a' } }],
  text: 'Каждый кубик, который проедет по ней, получит очки.',
  tip: 'Протяни сюда дорогу.',
}

/** Поворот на новый круг: лежит на Ярмарке с самого начала, игрок его не трогает. */
export const RING_SIGN: PieceDef = {
  id: 'ring', name: 'Карусель', rarity: 'common', num: {}, effects: [], sign: { laps: true },
  text: 'Кубики проезжают кольцо три раза.',
  tip: 'Строй у кольца: там здание работает трижды.',
}
