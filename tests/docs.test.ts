// Документ с правилами обязан говорить то же, что данные: числа в нём правят руками, и они легко отстают.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { COMBOS, LANDS, LESSONS, PAINT_SETS, ROAD_LEVELS, ROADS, STEPS } from '../src/content/index.ts'

const gdd = readFileSync('docs/GDD.md', 'utf8').replaceAll('\u00a0', ' ')
const spaced = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ')

test('GDD называет те же цели, комбинации, пути, сложности и уроки, что лежат в данных', () => {
  for (const land of LANDS) assert.ok(gdd.includes(land.tributes.map(spaced).join(', ')), `${land.name}: ${land.tributes.map(spaced).join(', ')}`)
  for (const c of COMBOS) if (!c.hidden && c.up) assert.ok(gdd.includes(`| ${c.mult} | +${c.up} |`) && gdd.includes(c.name), c.name)
  assert.ok(gdd.includes(PAINT_SETS.map((p, i) => `${p.count}${i ? '' : ' кубика'} +${p.mult}`).join(', ')), 'наборы краски')
  for (const r of ROADS) { const { name, tributePct: up } = ROAD_LEVELS[r.level]; assert.ok(gdd.includes(`| ${name} | ${[...new Set(up)].map((x) => `${x < 0 ? '−' : '+'}${Math.abs(x)}%`).join(', ')} | ${r.text} |`), r.id) }
  for (const s of STEPS) for (const [pct] of s.text.matchAll(/\d+%/g)) assert.ok(gdd.includes(`цель +${pct}`), `сложность ${s.step}: ${pct}`)
  LESSONS.forEach((l, i) => assert.ok(gdd.includes(`| ${i + 1}. ${l.name} |`), l.name))
})
