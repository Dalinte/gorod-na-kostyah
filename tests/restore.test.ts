import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import type { RunState } from '../src/core/types.ts'
import { fromFirst, intact, itemsOf } from '../src/app/restore.ts'

const states = JSON.parse(readFileSync('tests/fixtures/states.json', 'utf8')) as Record<string, RunState>

test('сохранённый забег продолжается, пока игра знает в нём каждый предмет', () => {
  for (const [name, run] of Object.entries(states)) assert.ok(intact(run), name)
  const run = states.build!
  assert.ok(itemsOf(run).size > 5)
  assert.ok(!intact({ ...run, board: { ...run.board, buildings: run.board.buildings.map((b, i) => (i ? b : { ...b, def: 'снесённое' as never })) } }))
  assert.ok(!intact({ ...run, guilds: ['smith', 'пекари' as never] }))
  assert.ok(!intact({ version: 2 } as RunState))
})

test('профиль первой версии переезжает целиком, уроков в нём ещё нет', () => {
  const old = { version: 1, candles: 9, lit: ['lampSquare', 'cheatHouse'], wins: { suburb: 2 }, runs: 7, seen: ['forge'], hints: ['roll'], tutorial: 'done', best: { launch: 900, die: 60, arrived: 8 } }
  assert.deepEqual(fromFirst(old, 1), { ...old, version: 2, lessons: [] })
  assert.equal(fromFirst(old, 0), null)
})
