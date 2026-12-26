import type { TrialDef } from '../core/types.ts'

/** Испытания ждут в каждом третьем раунде. Каждое бьёт по своей привычке игрока. */
export const TRIALS: readonly TrialDef[] = [
  {
    id: 'collector', name: 'Сборщик', fromAct: 1,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'worthlessPips', add: 6 } }],
    text: 'Шестёрки не приносят очков, но в комбинацию входят.',
  },
  {
    id: 'humpback', name: 'Горбатый мост', fromAct: 1,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'range', add: -4 } }],
    text: 'Запас хода каждого кубика меньше на 4.',
  },
  {
    id: 'fog', name: 'Туман', fromAct: 1,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'hideForecast', add: 1 } }],
    text: 'Прогноз не виден. Считай сам.',
  },
  {
    id: 'shortDay', name: 'Короткий день', fromAct: 1,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'launches', add: -1 } }],
    text: 'В этом раунде только два запуска.',
  },
  {
    id: 'narrowGate', name: 'Узкие ворота', fromAct: 1,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'departMax', add: -94 } }],
    text: 'За запуск выезжают только первые 5 кубиков.',
  },
  {
    id: 'strike', name: 'Забастовка', fromAct: 2,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'strikeTop', add: 1 } }],
    text: 'Здание, которое сработало чаще всех, в следующем запуске закрыто.',
  },
  {
    id: 'auditor', name: 'Ревизор', fromAct: 2,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'comboOnce', add: 1 } }],
    text: 'Комбинация, которая в этом раунде уже была, даёт множитель 1.',
  },
  {
    id: 'glaze', name: 'Гололёд', fromAct: 2,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'visitLimit', add: -97 } }],
    text: 'Здание замечает один и тот же кубик не больше двух раз за запуск.',
  },
  {
    id: 'heavyHand', name: 'Тяжёлая рука', fromAct: 1,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'rerolls', add: -99 } }],
    text: 'Перебрасывать кубики нельзя.',
  },
  {
    id: 'rain', name: 'Ливень', fromAct: 2,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'rain', add: 1 } }],
    text: 'Гравировка и наборы краски ничего не приносят.',
  },
  {
    id: 'feud', name: 'Раздор', fromAct: 2,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'noHelp', add: 1 } }],
    text: 'Здания не помогают соседям и не отвечают им.',
  },
  {
    id: 'paleMoon', name: 'Бледная луна', fromAct: 2,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'paleTwins', add: 1 } }],
    text: 'Двойники не приносят очков.',
  },
]
