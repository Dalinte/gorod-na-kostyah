import './banner.css'
import type { GuildDef, GuildId } from '../core/types.ts'
import { BUILDINGS } from '../content/index.ts'
import { dieFace, faceTip, houseFace, type Face } from './card.ts'
import { dieFigure } from './dieart.ts'
import { h, plural } from './dom.ts'
import { glyph, guildFormula } from './glyph.ts'
import { crest, figure, guild, icon, pip } from './look.ts'
import { tip, type Tip } from './tip.ts'

/** На сборах о вещи хватает бирки и сценки: совет и слова из фразы понадобятся, когда она окажется среди карт. */
export const brief = (face: Face): Tip => ({ ...faceTip(face), about: undefined, words: undefined, best: undefined })

/**
 * Лицо гильдии: герб, чем она занята, три её дома. Одно и то же на сборах, в карточке «Гильдии» и в старом городе.
 * `live`: о доме можно узнать, наведя на него мышь.
 */
export function guildFace(id: GuildId, live: boolean): HTMLElement[] {
  const own = BUILDINGS.filter((b) => b.guild === id && b.rarity === 'common').slice(0, 3)
  return [crest(id), h('b', { class: 'banner-name' }, guild(id).name), guildFormula(id),
    h('span', { class: 'banner-houses' }, own.map((b) => { const el = h('span', null, figure(b.id)); if (live) tip(el, () => brief(houseFace(b.id))); return el }))]
}

/** Знамёна, на которые только смотрят. */
export const banners = (ids: readonly GuildId[], live = false): HTMLElement =>
  h('div', { class: 'flags' }, ids.map((id) => h('div', { class: 'banner fixed on', style: { '--cloth': guild(id).color } }, guildFace(id, live))))

/** Гильдии, которых у игрока ещё нет: маленькие размытые знамёна под замком и подпись, где их взять. Имён нет и в разметке. */
export const shutBanners = (rest: readonly GuildDef[]): HTMLElement => h('div', { class: 'banners-shut' },
  h('div', { class: 'shut-row', 'aria-hidden': 'true' }, rest.map((g) => h('span', { class: 'banner-shut', style: { '--cloth': g.color } }, h('span', { class: 'shut-cloth' }, crest(g.id)), icon('lock')))),
  h('p', null, icon('candle'), `Ещё ${rest.length} ${plural(rest.length, 'откроется', 'откроются', 'откроются')} в старом городе`))

/** Подарок гильдии картинкой: кубик, деталь или прибавка к граням. */
export function giftPicture({ gift: { dice, pieces, range, engrave, engraveAll } }: GuildDef): HTMLElement {
  return h('span', { class: 'gift-pic' }, dice?.map((id) => dieFigure(id)), pieces?.map((id) => figure(id)), range && [h('b', null, `+${range}`), glyph('cells')],
    engrave && [pip(engrave.pips), h('b', null, `+${engrave.add}`), glyph('points')], engraveAll && [glyph('die'), h('b', null, `+${engraveAll}`), glyph('points')])
}

/** Карточка «Подарки»: от какой гильдии, что именно и что это даёт. Особый кубик говорит своими словами. */
export const giftBanners = (ids: readonly GuildId[]): HTMLElement => h('div', { class: 'flags presents' }, ids.map((id) => {
  const g = guild(id), die = g.gift.dice?.[0]
  return h('div', { class: 'banner fixed on', style: { '--cloth': g.color } }, crest(id), h('b', { class: 'banner-name' }, g.name), giftPicture(g), h('p', { class: 'gift-say' }, die ? dieFace(die).text() : g.gift.text))
}))
