import type { StepDef } from '../core/types.ts'

/** Ступени сложности. Открываются в каждой земле отдельно после победы, каждая добавляется к прошлым. */
export const STEPS: readonly StepDef[] = [
  {
    step: 1, name: 'Тяжёлая дань',
    text: 'Каждый раунд требует на 15% больше дани.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'tributePct', add: 15 } }],
  },
  {
    step: 2, name: 'Скупая лавка',
    text: 'Всё в лавке дороже на 1 монету.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'shopPrice', add: 1 } }],
  },
  {
    step: 3, name: 'Худая мостовая',
    text: 'Раунд приносит на 1 булыжник меньше.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'roundStones', add: -1 } }],
  },
  {
    step: 4, name: 'Пустой карман',
    text: 'Ты начинаешь забег с четырьмя кубиками.',
    effects: [],
    start: { dice: 4 },
  },
  {
    step: 5, name: 'Двойное испытание',
    text: 'В последнем раунде действуют сразу два испытания, а дань растёт ещё на 15%.',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'tributePct', add: 15 } }],
    doubleLastTrial: true,
  },
]
