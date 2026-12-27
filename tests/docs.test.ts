// Документ с правилами обязан говорить то же, что данные: числа в нём правят руками, и они легко отстают.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { COMBOS, LANDS, PAINT_SETS, ROADS, STEPS, TUTORIAL_RUN } from '../src/content/index.ts'

const gdd = readFileSync('docs/GDD.md', 'utf8').replaceAll('\u00a0', ' ')
const spaced = (n: number) => String(n).replace(/\B(?=(\d{3})+$)/g, ' ')

test('GDD называет те же дань, комбинации, дороги и ступени, что лежат в данных', () => {
  for (const land of LANDS) assert.ok(gdd.includes(land.tributes.map(spaced).join(', ')), `${land.name}: ${land.tributes.map(spaced).join(', ')}`)
  for (const c of COMBOS) if (!c.hidden && c.up) assert.ok(gdd.includes(`| ${c.mult} | +${c.up} |`) && gdd.includes(c.name), c.name)
  assert.ok(gdd.includes(PAINT_SETS.map((p, i) => `${p.count}${i ? '' : ' кубика'} +${p.mult}`).join(', ')), 'наборы краски')
  for (const r of ROADS) assert.ok(gdd.includes(`| ${r.name} | ${r.tributePct < 0 ? '−' : '+'}${Math.abs(r.tributePct)}% |`), r.name)
  for (const s of STEPS) for (const [pct] of s.text.matchAll(/\d+%/g)) assert.ok(gdd.includes(`+${pct} дани`) || gdd.includes(`дань +${pct}`), `ступень ${s.step}: ${pct}`)
  assert.equal(TUTORIAL_RUN.tributes.length, LANDS.find((l) => l.id === TUTORIAL_RUN.land)!.tributes.length)
})
