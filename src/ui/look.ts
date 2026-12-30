import type { AmuletId, BuildingId, ComboId, DieKindId, GuildId, NodeId, Paint, PieceId, Pips, Rarity, RoadId, RunState, ServiceId, TrialId } from '../core/types.ts'
import { AMULETS, BUILDINGS, COMBOS, DICE, GUILDS, LANDS, OLD_CITY, PIECES, ROADS, TRIALS } from '../content/index.ts'
import { h } from './dom.ts'
import { pictureGhost, sheetGhost, url } from './sheets.ts'

// Поиск по коду и картинки к нему. Картинки лежат листами: одна загрузка на весь набор.

const by = <T extends { id: string }>(list: readonly T[]) => {
  const map = new Map(list.map((x) => [x.id, x]))
  return (id: string): T => {
    const found = map.get(id)
    if (!found) throw new Error(`Нет предмета «${id}» в содержимом`)
    return found
  }
}
export const building = by(BUILDINGS)
export const dieKind = by(DICE)
export const piece = by(PIECES)
export const amulet = by(AMULETS)
export const combo = by(COMBOS)
/** «Каре и Большой стрит»: в Столице казны называют обе комбинации, в том порядке, в каком их проезжают кубики. */
export const comboName = (id: ComboId, small?: ComboId): string => (!small ? combo(id).name : id === 'scatter' ? combo(small).name : `${combo(small).name} и ${combo(id).name}`)
export const guild = by(GUILDS)
export const land = by(LANDS)
export const road = by(ROADS)
export const trial = by(TRIALS)
export const node = by(OLD_CITY)

/** Открыта ли в этом забеге возможность со старого города. */
export const hasFeature = (run: RunState, feature: string) => run.unlocked.some((id) => node(id).opens.feature === feature)
/** Комбинации, которые казна признаёт в этом забеге. */
export const openCombos = (unlocked: readonly NodeId[]) => COMBOS.filter((c) => !c.hidden || unlocked.some((id) => node(id).opens.combos?.includes(c.id)))

export const RARITY: Record<Rarity, string> = { common: 'Обычный', uncommon: 'Редкий', rare: 'Легендарный' }
export const RARITY_HE = RARITY

function sprite(sheet: string, cols: number, rows: number, i: number, cls = ''): HTMLElement {
  // Чего нет на листе, то показываем пустой латунной пластиной, а не чужим рисунком.
  if (i < 0) return prop('button', cls)
  const of = `${cols * 100}% ${rows * 100}%`, at = `${cols > 1 ? ((i % cols) / (cols - 1)) * 100 : 0}% ${rows > 1 ? (Math.floor(i / cols) / (rows - 1)) * 100 : 0}%`
  return sheetGhost(h('i', { class: `sp ${cls}`, 'aria-hidden': 'true', style: { 'background-image': `url(${url(sheet)}.webp)`, 'background-size': of, 'background-position': at } }), sheet, of, at)
}

const RESOURCES = ['coin', 'stone', 'boot', 'candle', 'reroll', 'gate', 'lock', 'hourglass'] as const
export const icon = (name: (typeof RESOURCES)[number], cls = '') => sprite('resources', 4, 2, RESOURCES.indexOf(name), cls)

const PROPS = ['wood', 'silver', 'gold', 'bead', 'darkBead', 'hook', 'button', 'scroll'] as const
export const prop = (name: (typeof PROPS)[number], cls = '') => sprite('props', 4, 2, PROPS.indexOf(name), cls)
const TOKENS = ['flag', 'flagWon', 'tent', 'crown', 'skull', 'die', 'hand', 'medal'] as const
/** Предметы полосы пути, рука подсказки и медаль за урок. */
export const token = (name: (typeof TOKENS)[number], cls = '') => sprite('path', 4, 2, TOKENS.indexOf(name), cls)
export const stand = (rarity: Rarity) => prop(({ common: 'wood', uncommon: 'silver', rare: 'gold' } as const)[rarity], 'stand')

const AMULET_ART: readonly AmuletId[] = [
  'horseshoe', 'whistle', 'feather', 'rabbitFoot', 'cherries', 'ropeLadder', 'merchantSeal', 'compass',
  'purse', 'acorn', 'handMirror', 'flint', 'ember', 'cork', 'twine', 'shortBoot',
  'wolfTooth', 'sleighBells', 'donkeyEar', 'handbell', 'candleEnd', 'piggy', 'peacock', 'ashes',
  'mirrorKey', 'skeletonKey', 'jesterCap', 'crookedCrown',
  'brush', 'censer', 'glassEye', 'shovel', 'needle', 'luckyCoin', 'ribbon', 'rosary',
  'skull', 'raven', 'tambourine', 'dominoes', 'spyglass', 'comb', 'hourglass',
]
export function amuletArt(id: AmuletId, cls = '') {
  const i = AMULET_ART.indexOf(id)
  if (i < 0) return prop('button', cls)
  return i < 16 ? sprite('amulets-1', 4, 4, i, cls) : i < 28 ? sprite('amulets-2', 4, 3, i - 16, cls) : sprite('amulets-3', 4, 4, i - 28, cls)
}

const GUILD_ART: readonly GuildId[] = ['smith', 'mirror', 'cheat', 'road', 'painter', 'monk', 'glass', 'grave']
export const crest = (id: GuildId, cls = '') => sprite('guilds', 4, 2, GUILD_ART.indexOf(id), cls)
const TRIAL_ART: readonly TrialId[] = ['collector', 'humpback', 'fog', 'shortDay', 'narrowGate', 'strike', 'auditor', 'glaze', 'heavyHand', 'rain', 'feud', 'paleMoon']
export const seal = (id: TrialId, cls = '') => { const i = TRIAL_ART.indexOf(id); return i < 8 ? sprite('trials', 4, 2, i, cls) : sprite('trials-2', 2, 2, i - 8, cls) }
// Четвёртое место на листе пустует: этого мастера в игре больше нет.
const MASTER_ART: readonly (ServiceId | null)[] = ['architect', 'engraver', 'mason', null, 'joiner', 'buyer']
export const master = (id: ServiceId, cls = '') => sprite('masters', 3, 2, MASTER_ART.indexOf(id), cls)
const ROAD_ART: readonly RoadId[] = ['quiet', 'fair', 'quarry', 'carvers', 'builders', 'jewellers']
/** Большая ярмарка нарисована той же вывеской, что и простая. */
export const roadSign = (id: RoadId, cls = '') => sprite('roads', 3, 2, ROAD_ART.indexOf(id === 'bigFair' ? 'fair' : id), cls)
export const house = (i: number, cls = '') => sprite('houses', 4, 3, i, cls)

// Открытки земель: у новой земли картинка появляется позже правил, до этого показываем изнанку открытки.
const cards = new Set(Object.keys(import.meta.glob('/public/ui/land-*.webp')).map((p) => p.split('/').at(-1)!.slice(5, -5)))
export const landCard = (id: string, cls = '') => (cards.has(id) ? pictureGhost(h('img', { class: cls, src: url(`land-${id}.webp`), alt: '', draggable: 'false' }), `land-${id}.webp`) : h('span', { class: `card-back ${cls}` }))

// Снимки моделей появляются по мере готовности: чего ещё нет, то показываем знаком гильдии.
const thumbs = new Set(Object.keys(import.meta.glob('/public/ui/thumbs/*.webp')).map((p) => p.split('/').at(-1)!.replace('.webp', '')))
export const thumbOf = (id: string): string | null => (thumbs.has(id) ? `thumbs/${id}.webp` : null)
export function figure(id: BuildingId | PieceId, cls = ''): HTMLElement {
  const file = thumbOf(id)
  if (file) return pictureGhost(h('img', { class: `fig ${cls}`, src: url(file), alt: '', draggable: 'false' }), file)
  const def = BUILDINGS.find((b) => b.id === id)
  if (def?.guild) return crest(def.guild, `fig ${cls}`)
  return h('span', { class: `fig fig-plain ${cls}` }, def ? house([8, 9, 6, 7, 10, 5][def.name.length % 6]!) : prop('scroll'))
}

/** Маленькая плоская грань: для подписей, таблицы комбинаций и подсказок. */
const DOTS: Record<Pips, readonly (readonly [number, number])[]> = {
  1: [[12, 12]], 2: [[7, 17], [17, 7]], 3: [[6.5, 17.5], [12, 12], [17.5, 6.5]], 4: [[7, 7], [17, 7], [7, 17], [17, 17]],
  5: [[6.5, 6.5], [17.5, 6.5], [12, 12], [6.5, 17.5], [17.5, 17.5]], 6: [[7, 6], [7, 12], [7, 18], [17, 6], [17, 12], [17, 18]],
}
export function pip(pips: Pips, cls = ''): HTMLElement {
  const box = h('i', { class: `pip ${cls}`, role: 'img', 'aria-label': String(pips) })
  box.innerHTML = `<svg viewBox="0 0 24 24"><rect x="1" y="1" width="22" height="22" rx="5"/>${DOTS[pips].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="${pips === 1 ? 3.4 : 2.5}"/>`).join('')}</svg>`
  return box
}

/** Краски отличаются цветом и формой: круг, ромб, треугольник. */
export const PAINTS: Record<Paint, string> = { red: 'красная', blue: 'синяя', yellow: 'жёлтая' }
const DROPS: Record<Paint, string> = { red: '<circle cx="8" cy="8" r="6"/>', blue: '<path d="M8 .8 15.2 8 8 15.2.8 8z"/>', yellow: '<path d="M8 1.2 15.4 14.4H.6z"/>' }
export function paintDot(color: Paint): HTMLElement {
  const el = h('i', { class: `paint paint-${color}`, role: 'img', 'aria-label': `${PAINTS[color]} краска` })
  el.innerHTML = `<svg viewBox="0 0 16 16">${DROPS[color]}</svg>`
  return el
}

export type { ComboId, DieKindId }
