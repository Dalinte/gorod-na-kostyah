import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  AMULETS, BASE_RULES, BUILDINGS, COMBOS, DICE, GUILDS, HINTS, LANDS, LESSONS, NEWS, OLD_CITY, OPEN_FROM_START, PAINT_SETS, PIECES, REFUSALS, ROADS, STEPS, TERMS,
  TRIALS,
} from '../src/content/index.ts'
import type { Action, Effect, NumTable, Text } from '../src/core/types.ts'

const terms = new Set(TERMS.map((t) => t.id))
const things = [
  ...BUILDINGS.map((x) => ({ what: 'здание', perLevel: true, ...x })),
  ...DICE.map((x) => ({ what: 'кубик', perLevel: false, ...x })),
  ...PIECES.map((x) => ({ what: 'деталь', perLevel: false, ...x })),
  ...AMULETS.map((x) => ({ what: 'амулет', perLevel: false, ...x })),
]
const lines = (t: Text): readonly string[] => (typeof t === 'string' ? [t] : t)
const actions = (e: Effect): readonly Action[] => (Array.isArray(e.do) ? e.do : [e.do]) as readonly Action[]

function letters(value: unknown, out: Set<string>): Set<string> {
  if (typeof value === 'string' && /^[abc]$/.test(value)) out.add(value)
  else if (Array.isArray(value)) for (const v of value) letters(v, out)
  else if (value && typeof value === 'object') for (const [k, v] of Object.entries(value)) if (k !== 'key') letters(v, out)
  return out
}

test('объём содержимого совпадает с замыслом', () => {
  const guild = (g: string | null) => BUILDINGS.filter((b) => b.guild === g).length
  assert.equal(guild(null), 14)
  assert.equal(GUILDS.length, 8)
  for (const g of GUILDS) {
    const list = BUILDINGS.filter((b) => b.guild === g.id)
    assert.deepEqual(['common', 'uncommon', 'rare'].map((k) => list.filter((b) => b.rarity === k).length), [4, 3, 2], g.id)
  }
  assert.equal(DICE.length, 16)
  assert.equal(AMULETS.length, 43)
  assert.equal(TRIALS.length, 12)
  assert.equal(LANDS.length, 4)
  assert.equal(STEPS.length, 10)
})

/** Всё, что игра говорит новичку: шаги уроков, подсказки забега, карточки «Новое», совет после неудачи. */
const said = [...LESSONS.flatMap((l) => [...l.steps.map((x) => x.text), l.retry]), ...HINTS.map((x) => x.text), ...NEWS.map((x) => x.text)]

test('коды не повторяются', () => {
  for (const list of [BUILDINGS, DICE, PIECES, AMULETS, COMBOS, TRIALS, LANDS, ROADS, OLD_CITY, TERMS, GUILDS, LESSONS, NEWS, [...HINTS, ...LESSONS.flatMap((l) => l.steps)]]) {
    const ids = list.map((x) => x.id)
    assert.equal(new Set(ids).size, ids.length, ids.join(' '))
  }
  const names = things.map((x) => x.name)
  assert.equal(new Set(names).size, names.length, 'имена предметов различаются')
})

test('числа в тексте и эффектах берутся из num', () => {
  for (const x of things) {
    const num = x.num as NumTable
    for (const key of letters(x.effects, new Set())) assert.ok(key in num, `${x.id}: эффекту нужно число ${key}`)
    for (const [key, v] of Object.entries(num)) {
      if (!x.perLevel) assert.equal(typeof v, 'number', `${x.id}: ${key} не зависит от уровня`)
    }
    for (const line of lines(x.text)) {
      for (const [, key, forms] of line.matchAll(/\{([abc])(?::([^}]*))?\}/g)) {
        assert.ok(key in num, `${x.id}: в тексте нет числа ${key}`)
        if (forms !== undefined) assert.equal(forms.split('|').length, 3, `${x.id}: три формы слова`)
      }
      for (const [, term] of line.matchAll(/\[\[(\w+)\|[^\]]+\]\]/g)) assert.ok(terms.has(term), `${x.id}: нет термина ${term}`)
      const shown = line.replace(/\{[abc](?::[^|}]*\|[^|}]*\|([^}]*))?\}/g, (_, f) => (f ? `10 ${f}` : '10')).replace(/\[\[\w+\|([^\]]+)\]\]/g, '$1')
      assert.ok(shown.length <= 125, `${x.id}: описание длиннее двух строк (${shown.length})`)
      assert.ok(/[.]$/.test(shown), `${x.id}: описание кончается точкой`)
      assert.ok(!/ [—–-] /.test(shown), `${x.id}: в описании тире`)
    }
  }
})

test('описания с числами на каждом уровне читаются как обычная фраза', () => {
  const plural = (n: number, f: string[]) => (!Number.isInteger(n) ? f[1] : n % 100 > 10 && n % 100 < 20 ? f[2] : n % 10 === 1 ? f[0] : n % 10 > 1 && n % 10 < 5 ? f[1] : f[2])
  for (const x of things) for (const level of x.perLevel ? [0, 1, 2] : [0]) {
    const line = lines(x.text)[Math.min(level, lines(x.text).length - 1)]!
    const text = line.replace(/\{([abc])(?::([^}]*))?\}/g, (_, k: 'a', forms?: string) => {
      const v = (x.num as NumTable)[k]!, n = typeof v === 'number' ? v : v[level]!
      return String(n) + (forms ? ' ' + plural(n, forms.split('|')) : '')
    }).replace(/\[\[\w+\|([^\]]+)\]\]/g, '$1')
    assert.ok(/^[А-ЯЁ0-9]/.test(text), text)
    assert.ok(!/\d [А-ЯЁ]/.test(text), `большая буква после числа: ${text}`)
    assert.ok(!/[a-z{}[\]|]/.test(text), `осталась разметка: ${text}`)
    assert.ok(!/(^|[^\d.])[234] (могил|кубиков|очков|раз|клеток|монет|ходов|двойников)(?![а-яё])/.test(text), `склонение: ${text}`)
    assert.ok(!/(^|[^\d.])[5-9] (могилы|кубика|очка|раза|клетки|монеты|хода|двойника)(?![а-яё])/.test(text), `склонение: ${text}`)
  }
})

test('подсказки об огне и торговле называют все такие здания', () => {
  for (const tag of ['fire', 'trade'] as const) {
    const text = TERMS.find((t) => t.id === tag)!.text
    for (const b of BUILDINGS) if (b.tags?.includes(tag)) for (const word of b.name.split(' ')) {
      assert.ok(text.includes(word.slice(0, 4)), `${tag}: в подсказке нет «${b.name}»`)
    }
  }
})

test('подсказка о краске называет те же прибавки, что и таблица', () => {
  const text = TERMS.find((t) => t.id === 'paint')!.text
  for (const [count, word] of [[4, 'четыре'], [5, 'пять'], [6, 'шесть']] as const) {
    assert.ok(text.includes(`${word} ${PAINT_SETS.find((s) => s.count === count)!.mult}`), `${word}: в подсказке другое число`)
  }
})

test('тексты для игрока: законченные фразы без тире вместо глагола', () => {
  const all = [
    ...BUILDINGS.map((x) => x.tip), ...DICE.map((x) => x.tip), ...PIECES.map((x) => x.tip), ...TRIALS.map((x) => x.text),
    ...STEPS.map((x) => x.text), ...ROADS.map((x) => x.text), ...OLD_CITY.map((x) => x.text), ...TERMS.map((x) => x.text),
    ...LANDS.map((x) => x.text), ...said, ...Object.values(REFUSALS),
    ...GUILDS.flatMap((x) => [x.motto, x.gift.text]),
  ]
  for (const t of all) {
    assert.ok(/[.!?]$/.test(t), t)
    assert.ok(!/ [—–-] /.test(t), t)
    assert.ok(t.length <= 150, `${t.length}: ${t}`)
  }
})

test('правила в эффектах существуют', () => {
  const all = [...things.flatMap((x) => x.effects), ...TRIALS.flatMap((x) => x.effects), ...STEPS.flatMap((x) => x.effects)]
  for (const e of all) for (const a of actions(e)) if (a.op === 'rule') assert.ok(a.rule in BASE_RULES, a.rule)
})

test('всё содержимое открывается: сразу или домом старого города', () => {
  const open = { buildings: new Set<string>(OPEN_FROM_START.buildings), dice: new Set<string>(OPEN_FROM_START.dice), pieces: new Set<string>(OPEN_FROM_START.pieces), amulets: new Set<string>(OPEN_FROM_START.amulets) }
  for (const n of OLD_CITY) for (const k of ['buildings', 'dice', 'pieces', 'amulets'] as const) for (const id of n.opens[k] ?? []) {
    assert.ok(!open[k].has(id), `${id} открывается дважды`)
    open[k].add(id)
  }
  assert.deepEqual([...open.buildings].sort(), BUILDINGS.map((b) => b.id).sort())
  assert.deepEqual([...open.dice, 'bone'].sort(), DICE.map((b) => b.id).sort())
  assert.deepEqual([...open.pieces].sort(), PIECES.map((b) => b.id).sort())
  assert.deepEqual([...open.amulets].sort(), AMULETS.map((b) => b.id).sort())
  const combos = OLD_CITY.flatMap((n) => n.opens.combos ?? [])
  assert.deepEqual([...combos].sort(), COMBOS.filter((c) => c.hidden).map((c) => c.id).sort())
})

test('каждый дом старого города достижим', () => {
  const ids = new Set(OLD_CITY.map((n) => n.id))
  for (const n of OLD_CITY) for (const k of n.needs) assert.ok(ids.has(k), `${n.id}: нет дома ${k}`)
  const lit = new Set(OLD_CITY.filter((n) => n.needs.length === 0).map((n) => n.id))
  for (let i = 0; i < OLD_CITY.length; i++) for (const n of OLD_CITY) if (n.needs.some((k) => lit.has(k))) lit.add(n.id)
  assert.equal(lit.size, ids.size)
})

test('карты земель собраны верно', () => {
  for (const l of LANDS) {
    const [w, h] = l.size
    assert.equal(l.map.length, h, l.id)
    for (const row of [...l.map, ...(l.heights ?? [])]) assert.equal(row.length, w, `${l.id}: ${row}`)
    if (l.heights) assert.equal(l.heights.length, h)
    const bridges = new Set((l.bridges ?? []).map(String))
    l.street.forEach((c, i) => {
      const ground = l.map[c[1]][c[0]]
      assert.ok(ground === '.' || (ground === '~' && bridges.has(String(c))), `${l.id}: улица на клетке ${c} (${ground})`)
      if (i === 0) return
      const p = l.street[i - 1]
      assert.equal(Math.abs(c[0] - p[0]) + Math.abs(c[1] - p[1]), 1, `${l.id}: разрыв улицы у ${c}`)
    })
    assert.equal(new Set(l.street.map(String)).size, l.street.length, `${l.id}: улица пересекает себя`)
    assert.deepEqual(l.street[0], l.gates[0])
    assert.deepEqual(l.street.at(-1), l.treasuries[0])
    assert.ok(l.tributes.every((t, i) => i === 0 || t > l.tributes[i - 1]))
    assert.equal(l.tributes.length % 3, 0, `${l.id}: последний раунд это испытание`)
  }
})

test('уроки ссылаются на настоящие предметы и карточки', () => {
  const ids = new Set<string>(things.map((x) => x.id)), news = new Set(NEWS.map((x) => x.id))
  for (const l of LESSONS) {
    for (const id of [...(l.cards ?? []).flat(), ...(l.shops ?? []).flat(), ...(l.houses ?? []).map((h) => h.def)]) assert.ok(ids.has(id), `${l.name}: ${id}`)
    assert.equal(!!l.news, l !== LESSONS[0], `${l.name}: карточка новой вещи`)
    if (l.news) assert.ok(news.has(l.news), l.news)
  }
})

test('подсказки и карточки коротки: до восьми слов', () => {
  for (const t of said) assert.ok(t.split(/\s+/).length <= 8, `${t.split(/\s+/).length}: ${t}`)
})

test('амулет не предлагают в земле, где его условие невыполнимо', () => {
  for (const a of AMULETS) for (const e of a.effects) {
    const most = e.if?.maxStreet
    if (most === undefined) continue
    // Короче начальной улицу не сделать: её концы закреплены.
    for (const l of LANDS) assert.equal(!!a.useless?.includes(l.id), l.street.length + (l.second?.cells.length ?? 0) > most, `${a.name}, ${l.name}`)
  }
})
