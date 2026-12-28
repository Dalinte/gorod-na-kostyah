// Слова игрока: короткие фразы по словарю из docs/TEXTS.md. Всё, что можно показать значком, показывает значок.
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { test } from 'node:test'
import * as content from '../src/content/index.ts'
import { DEMOS } from '../src/content/demos.ts'
import { HINTS } from '../src/content/hints.ts'
import type { NodeDef, Text } from '../src/core/types.ts'

const { AMULETS, BUILDINGS, DICE, GUILDS, LANDS, OLD_CITY, PIECES, REFUSALS, ROADS, SERVICES, STEPS, TERMS, TRIALS } = content

/** Слова, которых в игре больше нет: корень и чем его заменили. */
const GONE: readonly (readonly [RegExp, string])[] = [
  [/забег/i, 'игра'], [/улиц/i, 'дорога'], // «Перед запуском» можно: это нажатие кнопки, а не единица счёта.
  [/(^|[^а-яё])запуск(а|е|и|ов|ам|ами|ах)?(?![а-яё])/i, 'ход'], [/запас\S* хода/i, 'клетки'], [/двойник/i, 'копия'], [/гравиров|гравиру/i, 'навсегда'],
  [/булыжник/i, 'их больше нет'], [/однажды/i, 'раз за ход'], [/знатн/i, 'редкий'], [/(^|[^а-яё])дан(ь|и|ью)(?![а-яё])/i, 'цель'], [/ступен/i, 'сложность'],
  [/(^|[^а-яё])указ(а|у|ом|е|ы|ов|ам)?(?![а-яё])/i, 'улучшение'], [/крюч(ок|к)/i, 'место для амулета'], [/застр(я|ев|ял)/i, 'не доехать'], [/предложени/i, 'карты'], [/обратн\S+ гран/i, 'перевернуть'],
]
/** В городе стоят здания. «Дом» остался в именах («Дом близнецов», «Игорный дом») и в старом городе, где свечами зажигают окна. */
const HOUSE = /(?<![а-яё])(?<!Игорный |Радужный |под )дом(а|у|ом|е|ы|ов|ам|ами|ах)?(?![а-яё])/, LAMPS = /^content\.OLD_CITY|src\/ui\/oldcity|свеч|Свечи/
const wrong = (text: string, at = ''): readonly [RegExp, string] | undefined => GONE.find(([re]) => re.test(text)) ?? (HOUSE.test(text) && !LAMPS.test(at) && !LAMPS.test(text) ? [HOUSE, 'здание'] : undefined)

/** Все строки с русскими буквами внутри данных. */
function strings(value: unknown, at = ''): { at: string; text: string }[] {
  if (typeof value === 'string') return /[а-яё]/i.test(value) ? [{ at, text: value }] : []
  if (Array.isArray(value)) return value.flatMap((v, i) => strings(v, `${at}[${(v as { id?: string })?.id ?? i}]`))
  return value && typeof value === 'object' ? Object.entries(value).flatMap(([k, v]) => strings(v, `${at}.${k}`)) : []
}
const shown = (t: string) => t.replace(/\[\[\w+\|([^\]]+)\]\]/g, '$1').replace(/\{[abc]:[^|}]*\|([^|}]*)\|[^}]*\}/g, '3 $1').replace(/\{[abc]\}/g, '3')
const phrases = (t: string) => shown(t).split(/(?<=[.!?])\s+/).filter(Boolean)
const words = (t: string) => t.split(/\s+/).filter((w) => /[а-яё\d]/i.test(w)).length
const each = (t: Text): readonly string[] => (typeof t === 'string' ? [t] : t)

test('в содержимом нет слов, от которых игра отказалась', () => {
  const all = [...strings(content, 'content'), ...strings(DEMOS, 'demos'), ...strings(HINTS, 'hints')]
  assert.ok(all.length > 500)
  for (const { at, text } of all) { const bad = wrong(text, at); assert.ok(!bad, `${at}: «${text}». Теперь это «${bad?.[1]}»`) }
})

test('описание это фраза до восьми слов, вторая строка только для второго правила', () => {
  const list: [string, string][] = [
    ...[...BUILDINGS, ...DICE, ...PIECES, ...AMULETS].flatMap((x) => each(x.text).map((t): [string, string] => [x.name, t])),
    ...[...TRIALS, ...OLD_CITY, ...LANDS].map((x): [string, string] => [x.name, x.text]), ...ROADS.map((x): [string, string] => [x.id, x.text]), ...STEPS.map((x): [string, string] => [x.name, x.text]),
    ...GUILDS.flatMap((g): [string, string][] => [[g.name, g.motto], [g.name, g.gift.text]]), ...Object.values(SERVICES).map((s): [string, string] => [s.name, s.text]),
    ...Object.entries(REFUSALS).map(([k, t]): [string, string] => [k, t]),
  ]
  for (const [name, text] of list) {
    const parts = phrases(text)
    assert.ok(parts.length <= 2, `${name}: фраз ${parts.length}. «${shown(text)}»`)
    for (const p of parts) assert.ok(words(p) <= 8, `${name}: слов ${words(p)}. «${p}»`)
    assert.ok(/[.!?]$/.test(text) && /^[А-ЯЁ0-9]/.test(shown(text)), `${name}: «${text}»`)
    assert.ok(!/ [—–-] /.test(text), `${name}: тире вместо глагола`)
  }
})

test('совет не длиннее двенадцати слов, пояснение слова это одна короткая мысль', () => {
  for (const x of [...BUILDINGS, ...DICE, ...PIECES]) assert.ok(words(x.tip) <= 12 && /[.!?]$/.test(x.tip), `${x.name}: ${words(x.tip)}. «${x.tip}»`)
  for (const t of TERMS) { assert.ok(t.glyph, `${t.name}: нет значка`); assert.ok(words(t.text) <= 11 && phrases(t.text).length <= 2, `${t.name}: «${t.text}»`) }
})

test('дом старого города называет столько вещей, сколько открывает', () => {
  const count = { один: 1, два: 2, три: 3, четыре: 4, пять: 5 } as Record<string, number>
  const said = (n: NodeDef, noun: RegExp) => { const m = n.text.match(new RegExp(`(один|два|три|четыре|пять) (легендарных? )?${noun.source}`)); return m ? count[m[1]!] : undefined }
  for (const n of OLD_CITY) for (const [noun, list] of [[/здания/, n.opens.buildings], [/амулет/, n.opens.amulets]] as const) {
    const told = said(n, noun)
    if (told !== undefined && !/вместо|из трёх/.test(n.text)) assert.equal(told, list?.length, `${n.name}: «${n.text}»`)
    if (list?.length) assert.ok(told, `${n.name}: не сказано, сколько. «${n.text}»`)
  }
})

/** Строки в кавычках из кода: то, что может увидеть игрок. */
function literals(dir: string): { at: string; text: string }[] {
  return readdirSync(dir).filter((f) => f.endsWith('.ts')).flatMap((f) => readFileSync(`${dir}/${f}`, 'utf8').split('\n').flatMap((line, i) => {
    const code = line.replace(/^\s*(\*|\/\/|\/\*).*$/, '').replace(/\s\/\/ .*$/, '')
    return [...code.matchAll(/'((?:[^'\\]|\\.)*[а-яёА-ЯЁ](?:[^'\\]|\\.)*)'|`((?:[^`\\]|\\.)*[а-яёА-ЯЁ](?:[^`\\]|\\.)*)`/g)].map((m) => ({ at: `${dir}/${f}:${i + 1}`, text: m[1] ?? m[2]! }))
  }))
}
for (const dir of ['src/ui', 'src/app', 'src/scene']) test(`в ${dir} нет слов, от которых игра отказалась`, () => {
  const bad = literals(dir).flatMap((x) => { const w = wrong(x.text, x.at); return w ? [`${x.at}: «${x.text}» → ${w[1]}`] : [] })
  assert.deepEqual(bad, [])
})
