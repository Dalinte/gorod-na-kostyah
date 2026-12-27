import type { StepDef } from '../core/types.ts'

/** Сложность. Открывается в каждой земле отдельно после победы, каждая добавляется к прошлым. */
export const STEPS: readonly StepDef[] = [
  {
    step: 1, name: 'Высокая цель',
    text: 'Цель растёт на 30%.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'tributePct', add: 30 } }],
  },
  {
    step: 2, name: 'Скупая лавка',
    text: 'Всё в лавке дороже на 1 монету.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'shopPrice', add: 1 } }],
  },
  {
    step: 3, name: 'Худые сапоги',
    text: 'Кубики проедут на 2 клетки меньше. Цель растёт ещё на 25%.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'tributePct', add: 25 } }],
    start: { range: -2 },
  },
  {
    step: 4, name: 'Пустой карман',
    text: 'Ты начинаешь с четырьмя кубиками.',
    effects: [],
    start: { dice: 4 },
  },
  {
    step: 5, name: 'Двойное испытание',
    text: 'В последнем раунде ждут два испытания. Цель растёт ещё на 35%.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'tributePct', add: 35 } }],
    doubleLastTrial: true,
  },
  {
    step: 6, name: 'Жадные мастера',
    text: 'Всё в лавке дороже ещё на 1 монету.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'shopPrice', add: 1 } }],
  },
  {
    step: 7, name: 'Усталые кубики',
    text: 'Кубики проедут ещё на 2 клетки меньше.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'range', add: -2 } }],
  },
  {
    step: 8, name: 'Пустая казна',
    text: 'Раунд приносит на 2 монеты меньше.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'roundCoins', add: -2 } }],
  },
  {
    step: 9, name: 'Тесная вешалка',
    text: 'Для амулетов остаётся на одно место меньше.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'hooks', add: -1 } }],
  },
  {
    step: 10, name: 'Королевская цель',
    text: 'Цель растёт ещё на 20%.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'tributePct', add: 20 } }],
  },
]
