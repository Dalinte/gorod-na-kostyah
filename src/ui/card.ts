import './card.css'
import type { AmuletId, BuildingId, BuildingTag, ComboId, DieKindId, Level, Offer, PieceId, Rarity, RunState } from '../core/types.ts'
import { dieFigure } from './dieart.ts'
import { betterOf } from './better.ts'
import { h } from './dom.ts'
import { comboFormula, formula, glyph } from './glyph.ts'
import type { MarkId } from './glyphart.ts'
import { amulet, amuletArt, building, combo, dieKind, figure, piece, prop, stand } from './look.ts'
import { describe } from './text.ts'
import type { Tip } from './tip.ts'

// Одно лицо у каждого предмета: рисунок, имя, строка значков, короткая фраза. Так он выглядит в коробке с картами,
// на полке лавки, в награде, в подсказке города и в справочнике. По наведению рядом играет сценка с советом.

export type RibbonTone = 'fresh' | 'level' | 'jump' | 'unique' | 'more' | 'quiet'
export interface Face {
  id: string
  /** Уровень дома: его числа показывает сценка. */
  level?: Level
  /** Игрок видит эту вещь впервые. */
  fresh?: boolean
  /** Это улучшение того, что уже есть, а не новая вещь: на карте одна фраза о том, что станет лучше. Описание самой вещи раскрывает подсказка. */
  better?: string
  /** На сколько уровней поднимет улучшение: столько же стрелок стоит за рисунком. */
  by?: number
  name: string
  rarity: Rarity
  figure: () => HTMLElement
  /** Строка значков. */
  row: () => HTMLElement
  text: () => Node[]
  /** Текст с разметкой терминов. */
  about: string
  /** Как лучше: одна фраза. */
  best?: string
  ribbons: readonly (readonly [text: string, tone: RibbonTone])[]
  /** Слова с лент, которые карта поясняет по наведению. */
  words?: readonly string[]
  /** Метка дома, на которую смотрит что-то из вещей игрока: огонь или торговля. */
  marks?: readonly MarkId[]
}

const FRESH = ['Новое', 'fresh'] as const, UNIQUE = ['Уникальный', 'unique'] as const, BETTER = ['Улучшение', 'level'] as const
const lineOf = (text: string | readonly string[], level: Level) => (typeof text === 'string' ? text : text[level - 1]!)

/** Огонь и торговлю показываем, только когда у игрока есть на что они подействуют: иначе это лишний вопрос. */
const CARES: Record<BuildingTag, { mark: MarkId; dice: readonly DieKindId[]; amulets: readonly AmuletId[] }> = {
  fire: { mark: 'fire', dice: ['wood'], amulets: ['ember', 'ashes'] }, trade: { mark: 'trade', dice: [], amulets: ['merchantSeal'] },
}
const marksOf = (id: BuildingId, run: RunState | null | undefined): readonly MarkId[] => (building(id).tags ?? []).flatMap((tag) => {
  const c = CARES[tag]
  return run && (run.dice.some((d) => c.dice.includes(d.kind)) || run.amulets.some((a) => c.amulets.includes(a.id))) ? [c.mark] : []
})

/** Дом: какого уровня он станет и каким был. `run`: по вещам игрока видно, какие метки дома ему важны. */
export function houseFace(id: BuildingId, level: Level = 1, was?: Level, fresh = false, run?: RunState | null): Face {
  const def = building(id), unique = def.rarity !== 'common' && !was && level === 1
  return {
    id, level, name: def.name, rarity: def.rarity, figure: () => figure(id), row: () => formula(def, level, was), text: () => describe(def, level, was), about: lineOf(def.text, level), best: def.tip,
    marks: marksOf(id, run), fresh, ...(was ? { better: betterOf(def, was, level), by: level - was } : {}),
    // Карта второго уровня поднимает здание сразу на два: без слов кажется, что числа врут.
    ribbons: [...(fresh ? [FRESH] : []), ...(was ? [BETTER, ...(level - was > 1 ? [[`+${level - was} уровня`, 'jump'] as const] : [])] : level > 1 ? [[`Уровень ${level}`, 'level'] as const] : unique ? [UNIQUE] : [])], ...(unique ? { words: ['unique'] } : {}),
  }
}
/** `full`: лоток полон, новый кубик ляжет вместо одного из твоих. false: место есть, кубиков станет больше. В справочнике о лотке молчим. */
export function dieFace(id: DieKindId, fresh = false, full?: boolean): Face {
  const def = dieKind(id), room = full === undefined ? [] : [full ? (['Замена', 'quiet'] as const) : (['+1 кубик', 'more'] as const)]
  // Больше двух лент карта не вмещает: у нового уникального о редкости расскажет подсказка.
  return { id, name: def.name, rarity: def.rarity, figure: () => dieFigure(id), row: () => formula(def), text: () => describe(def), about: def.text, best: def.tip, fresh, ribbons: [...(fresh ? [FRESH] : []), ...room, ...(def.unique && !full && !(fresh && room.length) ? [UNIQUE] : [])], ...(def.unique ? { words: ['uniqueDie'] } : {}) }
}
export function pieceFace(id: PieceId, fresh = false): Face {
  const def = piece(id)
  return { id, name: def.name, rarity: def.rarity, figure: () => figure(id), row: () => formula(def), text: () => describe(def), about: def.text, best: def.tip, fresh, ribbons: fresh ? [FRESH] : [] }
}
export function amuletFace(id: AmuletId, fresh = false): Face {
  const def = amulet(id)
  return { id, name: def.name, rarity: def.rarity, figure: () => amuletArt(id, 'fig'), row: () => formula(def), text: () => describe(def), about: def.text, fresh, ribbons: fresh ? [FRESH] : [] }
}
/** Улучшение комбинации: множитель до него и после. */
export function comboFace(id: ComboId, was: number, now: number): Face {
  const def = combo(id)
  return { id, name: def.name, rarity: 'common', figure: () => prop('scroll', 'fig'), row: () => comboFormula(def, was, now), text: () => [], about: '', better: 'Множитель растёт до конца игры.', ribbons: [BETTER] }
}

/** Такая карта поднимет дом или поставит второй. Числа рядом говорят, что выгоднее сейчас, а совет, чем одно отличается от другого. */
const GROW = 'Улучшай, когда свободных клеток мало. Второе здание займёт ещё одну.'

/** Карта обещает то, что встанет на самом деле: надстроит дом, которому есть куда расти, или построит новый. */
export function offerFace(offer: Offer, run: RunState | null, trayMax: number): Face {
  switch (offer.kind) {
    case 'building': {
      const grow = (run?.board.buildings ?? []).filter((b) => b.def === offer.def && b.level < 3).sort((a, b) => b.level - a.level)[0]
      const face = houseFace(offer.def, Math.min(3, (grow?.level ?? 0) + offer.level) as Level, grow?.level, !!offer.fresh, run)
      // Такой дом уже вырос до предела: эта карта ставит второй, а не ухудшает первый.
      if (grow) return building(offer.def).rarity === 'common' ? { ...face, best: GROW } : face
      return !run?.board.buildings.some((b) => b.def === offer.def) ? face : { ...face, ribbons: [['Ещё одно', 'quiet'], ...face.ribbons], words: ['another', ...(face.words ?? [])] }
    }
    case 'die': return dieFace(offer.def, !!offer.fresh, !!run && run.dice.length >= trayMax)
    case 'piece': return pieceFace(offer.def, !!offer.fresh)
  }
}

export const ribbons = (face: Face): HTMLElement | null => (face.ribbons.length ? h('span', { class: 'ribs' }, face.ribbons.map(([text, tone]) => h('b', { class: `rib ${tone}` }, tone === 'level' && glyph('level'), text))) : null)
const markRow = (face: Face) => (face.marks?.length ? h('span', { class: 'card-marks' }, face.marks.map((m) => glyph(m))) : null)
/** Широкие стрелки вверх за домом, на месте подставки: улучшение его поднимает. Сколько стрелок, на столько уровней. */
export const lift = (by = 1) => {
  const el = h('i', { class: 'card-lift' }), arrow = (y: number, fill: string) => `<path d="M4 ${40 + y} 80 ${3 + y}l76 37v${by > 1 ? 17 : 24}L80 ${(by > 1 ? 20 : 27) + y} 4 ${(by > 1 ? 57 : 64) + y}z" fill="${fill}"/>`
  el.innerHTML = `<svg viewBox="0 0 160 82" stroke="#2a1a10" stroke-width="3.6" stroke-linejoin="round">${by > 1 ? arrow(22, '#f2a93a') + arrow(0, '#ffd75e') : arrow(9, '#fcc845')}</svg>`
  return el
}
/** Рисунок на подставке: дерево, серебро или золото говорят о редкости. У улучшения вместо подставки стрелки вверх. */
export const cardFig = (face: Face): HTMLElement => h('span', { class: 'card-fig' }, face.better ? lift(face.by) : stand(face.rarity), face.figure())
/** Чем карта отличается от обычной: впервые она здесь или улучшает то, что уже стоит. */
export const cardKind = (face: Face): string => `${face.fresh ? ' new' : ''}${face.better ? ' grow' : ''}`
/** Бумага карты: ленты, имя, строка значков и фраза. */
export const cardTag = (face: Face, cls = 'card-tag', ...more: (Node | string | null | false | undefined)[]): HTMLElement =>
  h('span', { class: `sheet ${cls}${face.better ? ' grow' : ''}` }, ribbons(face), markRow(face), h('span', { class: 'card-name' }, face.name), h('span', { class: 'card-row' }, face.row()), h('span', { class: 'card-text' }, face.better ?? face.text()), more)

/** Что раскрывается рядом с картой: сценка, совет и слова из фразы. У улучшения ещё и описание: на самой карте его нет. */
export const cardTip = (face: Face, foot?: string): Tip => ({ ...(face.better && face.about ? { lead: () => face.text() } : {}), demo: face.id, level: face.level, best: face.best, about: face.about, words: face.words, foot })
/** Подсказка там, где самой карты нет: сначала карта, потом сценка. */
export const faceTip = (face: Face, more?: Tip): Tip => ({
  body: () => h('div', { class: 'tip-face' }, ribbons(face), markRow(face), h('span', { class: 'card-name' }, face.name), h('span', { class: 'card-row' }, face.row()), h('p', { class: 'card-text' }, face.text()), more?.body?.()),
  demo: face.id, level: face.level, best: face.best, about: face.about, words: face.words, late: true, foot: more?.foot,
})
