import './banner.css'
import type { BuildingDef, BuildingId, GuildDef, GuildId } from '../core/types.ts'
import { BUILDINGS, OPEN_FROM_START } from '../content/index.ts'
import { dieFace, faceTip, houseFace, pieceFace, type Face } from './card.ts'
import { dieFigure } from './dieart.ts'
import { h, plural } from './dom.ts'
import { glyph, guildFormula } from './glyph.ts'
import { crest, figure, guild, icon, pip } from './look.ts'
import { tip, type Tip } from './tip.ts'

/** На сборах о вещи хватает бирки и сценки: совет и слова из фразы понадобятся, когда она окажется среди карт. На листке и карточке подсказка встаёт сбоку от них. */
export const brief = (face: Face): Tip => ({ ...faceTip(face), about: undefined, words: undefined, best: undefined, beside: '.slip, .news-card' })

/** Здания, которые приходят вместе с гильдией. О тех, что откроет её чердак, молчим. */
export const housesOf = (id: GuildId): readonly BuildingDef[] => BUILDINGS.filter((b) => b.guild === id && (OPEN_FROM_START.buildings as readonly BuildingId[]).includes(b.id))

/**
 * Лицо гильдии: герб, чем она занята, три её дома. Одно и то же на сборах, в карточке «Гильдии» и в старом городе.
 * `live`: о доме можно узнать, наведя на него мышь. `all`: показать все здания, которые она принесёт.
 */
export function guildFace(id: GuildId, live: boolean, all = false): HTMLElement[] {
  const own = all ? housesOf(id) : BUILDINGS.filter((b) => b.guild === id && b.rarity === 'common').slice(0, 3)
  return [crest(id), h('b', { class: 'banner-name' }, guild(id).name), guildFormula(id),
    h('span', { class: `banner-houses${live ? ' live' : ''}` }, own.map((b) => { const el = h('span', null, figure(b.id)); if (live) tip(el, () => brief(houseFace(b.id))); return el }))]
}

/** Знамёна, на которые только смотрят. */
export const banners = (ids: readonly GuildId[]): HTMLElement =>
  h('div', { class: 'flags' }, ids.map((id) => h('div', { class: 'banner fixed on', style: { '--cloth': guild(id).color } }, guildFace(id, false))))
/** Знамя с подробностями: все здания гильдии и подарок, о каждом расскажет наведение. */
export const fullBanner = (id: GuildId): HTMLElement =>
  h('div', { class: 'flags full' }, h('div', { class: 'banner fixed on', style: { '--cloth': guild(id).color } }, guildFace(id, true, true), giftOf(guild(id))))

/** Здания новой гильдии маленькими картами: рисунок, имя и что делает значками. Фразу и сценку покажет наведение. */
export const crew = (id: GuildId): HTMLElement[] => housesOf(id).map((b) => {
  const face = houseFace(b.id), el = h('div', { class: 'sheet crew-card' }, face.figure(), h('b', null, face.name), h('span', { class: 'card-row' }, face.row()))
  tip(el, () => brief(face))
  return el
})

/** Гильдии, которых у игрока ещё нет: маленькие размытые знамёна под замком и подпись, где их взять. Имён нет и в разметке. */
export const shutBanners = (rest: readonly GuildDef[]): HTMLElement => h('div', { class: 'banners-shut' },
  h('div', { class: 'shut-row', 'aria-hidden': 'true' }, rest.map((g) => h('span', { class: 'banner-shut', style: { '--cloth': g.color } }, h('span', { class: 'shut-cloth' }, crest(g.id)), icon('lock')))),
  h('p', null, icon('candle'), `Ещё ${rest.length} ${plural(rest.length, 'откроется', 'откроются', 'откроются')} в старом городе`))

/** Подарок гильдии картинкой: кубик, деталь или прибавка к граням. */
export function giftPicture({ gift: { dice, pieces, range, engrave, engraveAll } }: GuildDef): HTMLElement {
  return h('span', { class: 'gift-pic' }, dice?.map((id) => dieFigure(id)), pieces?.map((id) => figure(id)), range && [h('b', null, `+${range}`), glyph('cells')],
    engrave && [pip(engrave.pips), h('b', null, `+${engrave.add}`), glyph('points')], engraveAll && [glyph('die'), h('b', null, `+${engraveAll}`), glyph('points')])
}

/** Подарок биркой: что это, скажет подпись, а подробности наведение. */
export function giftOf(g: GuildDef): HTMLElement {
  const { dice, pieces } = g.gift, el = h('span', { class: 'guild-gift' }, h('small', null, 'Подарок'), giftPicture(g))
  tip(el, () => (dice?.[0] ? brief(dieFace(dice[0])) : pieces?.[0] ? brief(pieceFace(pieces[0])) : { title: 'Подарок', text: g.gift.text, beside: '.slip, .news-card' }))
  return el
}

/** Карточка «Подарки»: от какой гильдии, что именно и что это даёт. Особый кубик говорит своими словами. */
export const giftBanners = (ids: readonly GuildId[]): HTMLElement => h('div', { class: 'flags presents' }, ids.map((id) => {
  const g = guild(id), die = g.gift.dice?.[0]
  return h('div', { class: 'banner fixed on', style: { '--cloth': g.color } }, crest(id), h('b', { class: 'banner-name' }, g.name), giftPicture(g), h('p', { class: 'gift-say' }, die ? dieFace(die).text() : g.gift.text))
}))
