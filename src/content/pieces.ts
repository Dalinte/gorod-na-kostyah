import type { PieceDef } from '../core/types.ts'

/** Детали улицы. Лежат на её клетках, переставляются бесплатно. */
export const PIECES: readonly PieceDef[] = [
  {
    id: 'ramp', name: 'Горка', rarity: 'common', num: { a: 3 },
    effects: [{ on: 'pass', once: true, do: { op: 'range', add: 'a' } }],
    text: '[[once|Однажды]] даёт кубику {a:ход|хода|ходов}.',
    tip: 'Лежит на самой улице и не отнимает клетку у зданий.',
  },
  {
    id: 'bump', name: 'Ухаб', rarity: 'common', num: { a: 6 },
    effects: [{ on: 'pass', do: [{ op: 'range', add: -1 }, { op: 'points', add: 'a' }] }],
    text: 'Отнимает 1 ход и добавляет кубику {a:очко|очка|очков}.',
    tip: 'Тратит лишний ход с пользой.',
  },
  {
    id: 'signLoop', name: 'Указатель «По кругу»', rarity: 'uncommon', num: {}, effects: [],
    sign: { loop: true },
    text: 'Кубик сворачивает, если ему хватит хода вернуться и доехать до казны.',
    tip: 'Веди боковую улицу назад, и получится кольцо.',
  },
  {
    id: 'signEven', name: 'Указатель «Чётные»', rarity: 'common', num: {}, effects: [],
    sign: { pips: [2, 4, 6] },
    text: 'Чётная грань сворачивает на боковую улицу.',
    tip: 'Поверни чётные грани к Пекарне, а остальные пусти прямо.',
  },
  {
    id: 'signSmall', name: 'Указатель «Мелочь»', rarity: 'common', num: {}, effects: [],
    sign: { pips: [1, 2, 3] },
    text: '[[small|Мелкая]] грань сворачивает на боковую улицу.',
    tip: 'Построй мелким граням отдельный квартал.',
  },
  {
    id: 'signTurns', name: 'Указатель «По очереди»', rarity: 'common', num: {}, effects: [],
    sign: { every: 2 },
    text: 'Каждый второй кубик сворачивает на боковую улицу.',
    tip: 'Делит поток, а порядком в очереди ты решаешь, кто куда поедет.',
  },
  {
    id: 'bridge', name: 'Мост', rarity: 'common', num: {}, effects: [], bridge: true,
    text: 'Проводит улицу прямо над водой или над другой улицей.',
    tip: 'Петля с мостом обходит здание со всех четырёх сторон.',
  },
  {
    id: 'square', name: 'Площадь', rarity: 'rare', num: { a: 1 },
    effects: [{ on: 'always', to: 'sides', do: { op: 'encore', nth: 'a' } }],
    text: 'Здания рядом с этой клеткой срабатывают на ней дважды.',
    tip: 'Клади туда, где улица касается двух лучших зданий.',
  },
]
