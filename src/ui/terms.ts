import { BUILDINGS, TERMS } from '../content/index.ts'
import { openOf } from '../core/defs.ts'
import type { BuildingTag, RunState } from '../core/types.ts'
import { h } from './dom.ts'
import { figure } from './look.ts'
import { defineTerms } from './tip.ts'

/** В игре слова «Огонь» и «Торговля» показывают сами здания: какие бывают в этом забеге и какие уже стоят. */
const LIVE: Partial<Record<string, { tag: BuildingTag; say: string }>> = { fire: { tag: 'fire', say: 'Горит в этих зданиях:' }, trade: { tag: 'trade', say: 'Это такие здания:' } }
function placesOf(run: RunState | null, tag: BuildingTag): HTMLElement | null {
  if (!run) return null
  const open = openOf(run.unlocked).buildings, here = new Set(run.board.buildings.map((b) => b.def)), list = BUILDINGS.filter((b) => b.tags?.includes(tag) && (here.has(b.id) || (open.has(b.id) && (!b.guild || run.guilds.includes(b.guild)))))
  return list.length ? h('span', { class: 'term-places' }, list.sort((a, b) => Number(here.has(b.id)) - Number(here.has(a.id))).map((b) => h('span', { class: here.has(b.id) ? 'here' : '' }, figure(b.id), b.name))) : null
}
export const setupTerms = (now: () => RunState | null) => defineTerms(Object.fromEntries(TERMS.map((t) => {
  const live = LIVE[t.id]
  return [t.id, { title: t.name, text: t.text, glyph: t.glyph, ...(live ? { live: () => { const body = placesOf(now(), live.tag); return body && { text: live.say, body } } } : null) }]
})))
