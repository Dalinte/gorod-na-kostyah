import './banner.css'
import type { GuildId } from '../core/types.ts'
import { BUILDINGS } from '../content/index.ts'
import { faceTip, houseFace } from './card.ts'
import { h } from './dom.ts'
import { guildFormula } from './glyph.ts'
import { crest, figure, guild } from './look.ts'
import { tip } from './tip.ts'

/**
 * Лицо гильдии: герб, чем она занята, три её дома. Одно и то же на сборах, в карточке «Гильдии» и в старом городе.
 * `live`: о доме можно узнать, наведя на него мышь.
 */
export function guildFace(id: GuildId, live: boolean): HTMLElement[] {
  const own = BUILDINGS.filter((b) => b.guild === id && b.rarity === 'common').slice(0, 3)
  return [crest(id), h('b', { class: 'banner-name' }, guild(id).name), guildFormula(id),
    h('span', { class: 'banner-houses' }, own.map((b) => { const el = h('span', null, figure(b.id)); if (live) tip(el, () => faceTip(houseFace(b.id))); return el }))]
}

/** Знамёна, на которые только смотрят. */
export const banners = (ids: readonly GuildId[], live = false): HTMLElement =>
  h('div', { class: 'flags' }, ids.map((id) => h('div', { class: 'banner fixed on', style: { '--cloth': guild(id).color } }, guildFace(id, live))))
