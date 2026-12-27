import type { StepDef } from '../core/types.ts'

/** Ступени сложности. Открываются в каждой земле отдельно после победы, каждая добавляется к прошлым. */
export const STEPS: readonly StepDef[] = [
  {
    step: 1, name: 'Тяжёлая дань',
    text: 'Каждый раунд требует на 30% больше дани.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'tributePct', add: 30 } }],
  },
  {
    step: 2, name: 'Скупая лавка',
    text: 'Всё в лавке дороже на 1 монету.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'shopPrice', add: 1 } }],
  },
  {
    step: 3, name: 'Худая мостовая',
    text: 'Ты начинаешь с 3 булыжниками меньше, раунд приносит на 1 меньше, а дань растёт ещё на 25%.',
    effects: [{ on: 'always', do: [{ op: 'rule', rule: 'roundStones', add: -1 }, { op: 'rule', rule: 'tributePct', add: 25 }] }],
    start: { stones: -3 },
  },
  {
    step: 4, name: 'Пустой карман',
    text: 'Ты начинаешь забег с четырьмя кубиками.',
    effects: [],
    start: { dice: 4 },
  },
  {
    step: 5, name: 'Двойное испытание',
    text: 'В последнем раунде действуют сразу два испытания, а дань растёт ещё на 35%.',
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
    text: 'Запас хода каждого кубика меньше на 2.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'range', add: -2 } }],
  },
  {
    step: 8, name: 'Пустая казна',
    text: 'Раунд приносит на 2 монеты меньше.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'roundCoins', add: -2 } }],
  },
  {
    step: 9, name: 'Сломанный крючок',
    text: 'Крючков для амулетов на один меньше.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'hooks', add: -1 } }],
  },
  {
    step: 10, name: 'Королевская дань',
    text: 'Каждый раунд требует ещё на 20% больше дани.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'tributePct', add: 20 } }],
  },
]
