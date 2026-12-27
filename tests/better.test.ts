// Фраза на карте улучшения говорит о том же, что и числа строкой выше.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BUILDINGS } from '../src/content/index.ts'
import type { BuildingDef, Level } from '../src/core/types.ts'
import { betterOf } from '../src/ui/better.ts'
import { rowOf } from '../src/ui/glyphrow.ts'

const ups: readonly (readonly [Level, Level])[] = [[1, 2], [2, 3], [1, 3]]
const every = (check: (def: BuildingDef, was: Level, now: Level, text: string) => void) => { for (const b of BUILDINGS) for (const [was, now] of ups) check(b, was, now, betterOf(b, was, now)) }

test('у каждого дома и уровня есть короткая фраза с глаголом', () => every((b, was, now, text) => {
  assert.match(text, /^[А-ЯЁ][а-яё ]+\.$/, `${b.name} ${was}→${now}: «${text}»`)
  assert.ok(text.split(' ').length <= 6, `${b.name}: «${text}»`)
  assert.notEqual(text, 'Станет сильнее.', `${b.name} ${was}→${now}: не сказано, что именно`)
}))

/** Чего касается фраза: этот значок обязан стоять в строке. */
const ABOUT: readonly (readonly [RegExp, readonly string[]])[] = [
  [/множитель/, ['mult']], [/монет|платить/, ['coin']], [/копий/, ['copy']], [/Покрасит/, ['red', 'blue', 'yellow', 'paint', 'dyes']], [/проедет/, ['cells']], [/[Сс]текл/, ['glass']],
  [/очк/, ['points']], [/Усилит грань/, ['forever']], [/Повторит|дважды/, ['repeat']], [/Вернёт кубик/, ['back']],
]
test('фраза и строка значков говорят об одном', () => every((b, was, now, text) => {
  const row = rowOf(b, now, was), marks = new Set(row.flatMap((t) => (t.is === 'mark' ? [t.id as string] : [])))
  assert.ok(row.some((t) => (t.is === 'n' && t.was) || ('fresh' in t && t.fresh)), `${b.name} ${was}→${now}: в строке не видно перемены`)
  for (const [said, signs] of ABOUT) if (said.test(text)) { assert.ok(signs.some((s) => marks.has(s)), `${b.name} ${was}→${now}: «${text}», а в строке ${[...marks]}`); return }
}))
