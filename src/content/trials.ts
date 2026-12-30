import type { TrialDef } from '../core/types.ts'

/** Испытания ждут в каждом третьем раунде. Каждое бьёт по своей привычке игрока. */
export const TRIALS: readonly TrialDef[] = [
  {
    id: 'collector', name: 'Сборщик', fromAct: 1,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'worthlessPips', add: 6 } }],
    text: 'Шестёрки не приносят очков, но считаются в комбинации.',
  },
  {
    id: 'humpback', name: 'Горбатый мост', fromAct: 1,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'range', add: -4 } }],
    text: 'Кубики проедут на 4 клетки меньше.',
  },
  {
    id: 'fog', name: 'Туман', fromAct: 1,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'hideForecast', add: 1 } }],
    text: 'Итог броска не виден. Считай сам.',
  },
  {
    id: 'shortDay', name: 'Короткий день', fromAct: 1,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'launches', add: -1 } }],
    text: 'В раунде на один ход меньше.',
  },
  {
    id: 'narrowGate', name: 'Узкие ворота', fromAct: 1,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'departMax', add: -94 } }],
    text: 'Выезжают только первые 5 кубиков.',
  },
  {
    id: 'strike', name: 'Забастовка', fromAct: 2,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'strikeTop', add: 1 } }],
    text: 'Самое занятое здание закроется на следующий ход.',
  },
  {
    id: 'auditor', name: 'Ревизор', fromAct: 2,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'comboOnce', add: 1 } }],
    text: 'Каждую комбинацию можно собрать только раз за раунд. Потом Ревизор её запретит.',
  },
  {
    // О касаниях оно спрашивает того, кто уже строит карусели: раньше третьего круга его правило ничего не меняет.
    id: 'glaze', name: 'Гололёд', fromAct: 3,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'visitLimit', add: -97 } }],
    text: 'Здание замечает кубик максимум дважды.',
  },
  {
    id: 'heavyHand', name: 'Тяжёлая рука', fromAct: 1,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'rerolls', add: -99 } }],
    text: 'Перебрасывать кубики нельзя.',
  },
  {
    id: 'rain', name: 'Ливень', fromAct: 2, against: 'lasting',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'rain', add: 1 } }],
    text: 'Прибавки навсегда и краски не работают.',
  },
  {
    id: 'feud', name: 'Раздор', fromAct: 2,
    effects: [{ on: 'always', do: { op: 'rule', rule: 'noHelp', add: 1 } }],
    text: 'Соседние здания не помогают друг другу.',
  },
  {
    id: 'paleMoon', name: 'Бледная луна', fromAct: 2, against: 'twin',
    effects: [{ on: 'always', do: { op: 'rule', rule: 'paleTwins', add: 1 } }],
    text: 'Копии не приносят очков.',
  },
]
