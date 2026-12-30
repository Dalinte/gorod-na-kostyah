import { BUILDINGS, TERMS } from '../content/index.ts'
import { landDef, openOf } from '../core/defs.ts'
import { core } from '../core/index.ts'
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
/** В Столице у этих слов своя оговорка: стрит нельзя собрать из одних джокеров, а копий малая казна не видит и с Кривой короной. */
const CAPITAL: Partial<Record<string, { when: (run: RunState) => boolean; say: string }>> = {
  wild: { when: () => true, say: 'Заменяет любую грань в комбинации. В стрите большой казны заменит только одну.' },
  copy: { when: (run) => core.rulesOf(run).twinsInCombo > 0, say: 'Едет следом и начинает с половины очков. Малая казна её не считает.' },
}
const own = (run: RunState | null, id: string) => { const x = CAPITAL[id]; return run && x && !run.lesson && landDef(run.land).small && x.when(run) ? { text: x.say } : null }
export const setupTerms = (now: () => RunState | null) => defineTerms(Object.fromEntries(TERMS.map((t) => {
  const live = LIVE[t.id]
  return [t.id, { title: t.name, text: t.text, glyph: t.glyph, ...(live ? { live: () => { const body = placesOf(now(), live.tag); return body && { text: live.say, body } } } : CAPITAL[t.id] ? { live: () => own(now(), t.id) } : null) }]
})))
