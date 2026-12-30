import type { Action, Effect, Level, NumKey, NumTable, RuleId } from '../core/types.ts'

// Одна фраза на карте улучшения: что станет лучше. Числа «8 → 13» стоят строкой выше, здесь только слова к ним.
// Собирается из `effects`, как и строка значков, поэтому не расходится с тем, что делает ядро.

/** Правила, у которых улучшение растит само число. */
const RULES: Partial<Record<RuleId, string>> = { range: 'Кубики проедут ещё дальше.', firstActTwice: 'Первая работа повторится ещё раз.', tributePct: 'Поднимет цель меньше.' }

/** О чём говорить первым, если растёт сразу несколько чисел: сначала то, ради чего дом берут. */
const ORDER: readonly Action['op'][] = ['twin', 'paint', 'kind', 'repeat', 'encore', 'engrave', 'mult', 'boost', 'tune', 'back', 'range', 'face', 'coins', 'points', 'charge', 'sum', 'revive']

/** `was` это уровень дома сейчас, `now` каким он станет. */
export function betterOf(def: { effects: readonly Effect[]; num: NumTable }, was: Level, now: Level): string {
  const at = (key: NumKey, level: Level) => { const v = def.num[key] ?? 0; return typeof v === 'number' ? v : v[level - 1]! }
  const key = (v: unknown): v is NumKey => v === 'a' || v === 'b' || v === 'c', grows = (v: unknown) => key(v) && at(v, was) !== at(v, now), born = (v: unknown) => key(v) && at(v, was) === 0 && at(v, now) > 0
  const found: { op: Action['op']; say: string }[] = []
  for (const e of def.effects) for (const a of (Array.isArray(e.do) ? e.do : [e.do]) as readonly Action[]) {
    const often = grows(e.if?.nth), more = grows(e.perLaunch), own = Object.values(a).some((v) => grows(v) || (typeof v === 'object' && v !== null && Object.values(v).some(grows)))
    if (often || more || own) found.push({ op: a.op, say: phrase(a, { often, more, every: often && key(e.if?.nth) && at(e.if!.nth as NumKey, now) === 1, born: 'add' in a && born(a.add) }) })
  }
  return found.sort((a, b) => ORDER.indexOf(a.op) - ORDER.indexOf(b.op))[0]?.say ?? 'Станет сильнее.'
}

/** `often`: сработает чаще. `more`: больше раз за ход. `every`: теперь каждый раз. `born`: раньше этого не было. */
function phrase(a: Action, up: { often: boolean; more: boolean; every: boolean; born: boolean }): string {
  switch (a.op) {
    case 'points': return a.mul !== undefined ? 'Умножит очки сильнее.' : up.born ? 'Ещё и добавит очки.' : 'Добавит больше очков.'
    case 'charge': return 'Накопит больше очков.'
    case 'sum': return 'Казна получит больше очков.'
    case 'coins': return up.often ? 'Будет приносить монеты чаще.' : 'Принесёт больше монет.'
    case 'mult': return up.born ? 'Ещё и увеличит множитель.' : 'Увеличит множитель сильнее.'
    case 'rule': return RULES[a.rule] ?? 'Станет сильнее.'
    case 'face': return up.more ? 'Превратит больше кубиков.' : 'Поднимет грань выше.'
    case 'range': return 'Кубик проедет ещё дальше.'
    case 'back': return 'Вернёт кубик ещё дальше.'
    case 'twin': return 'Сделает больше копий.'
    case 'repeat': return 'Повторит здание каждый раз.'
    case 'encore': return 'Соседи сработают дважды каждый раз.'
    case 'boost': return up.born ? 'Ещё и усилит соседей.' : 'Усилит соседей ещё больше.'
    case 'engrave': return 'Усилит грань ещё больше.'
    case 'paint': return 'Покрасит больше кубиков.'
    case 'kind': return 'Сделает стеклянными больше кубиков.'
    case 'revive': return 'Вернёт больше кубиков.'
    case 'tune': return a.key === 'b' ? 'Стекло выдержит больше зданий.' : 'Стекло умножит очки сильнее.'
    default: return 'Станет сильнее.'
  }
}
