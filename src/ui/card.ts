import './card.css'
import type { AmuletId, BuildingId, ComboId, DieKindId, Level, Offer, PieceId, Rarity, RunState } from '../core/types.ts'
import { dieFigure } from './dieart.ts'
import { h } from './dom.ts'
import { comboFormula, formula } from './glyph.ts'
import { amulet, amuletArt, building, combo, dieKind, figure, piece, prop, stand } from './look.ts'
import { describe } from './text.ts'
import type { Tip } from './tip.ts'

// Одно лицо у каждого предмета: рисунок, имя, строка значков, короткая фраза. Так он выглядит в коробке с картами,
// на полке лавки, в награде, в подсказке города и в справочнике. По наведению рядом играет сценка с советом.

export type RibbonTone = 'fresh' | 'level' | 'unique' | 'quiet'
export interface Face {
  id: string
  /** Уровень дома: его числа показывает сценка. */
  level?: Level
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
}

const FRESH = ['Новое', 'fresh'] as const, UNIQUE = ['Уникальный', 'unique'] as const
const lineOf = (text: string | readonly string[], level: Level) => (typeof text === 'string' ? text : text[level - 1]!)

/** Дом: какого уровня он станет и каким был. */
export function houseFace(id: BuildingId, level: Level = 1, was?: Level, fresh = false): Face {
  const def = building(id)
  return {
    id, level, name: def.name, rarity: def.rarity, figure: () => figure(id), row: () => formula(def, level, was), text: () => describe(def, level, was), about: lineOf(def.text, level), best: def.tip,
    ribbons: [...(fresh ? [FRESH] : []), ...(was || level > 1 ? [[`Уровень ${level}`, 'level'] as const] : def.rarity !== 'common' ? [UNIQUE] : [])],
  }
}
/** `full`: лоток полон, новый кубик ляжет вместо одного из твоих. */
export function dieFace(id: DieKindId, fresh = false, full = false): Face {
  const def = dieKind(id)
  return { id, name: def.name, rarity: def.rarity, figure: () => dieFigure(id), row: () => formula(def), text: () => describe(def), about: def.text, best: def.tip, ribbons: [...(fresh ? [FRESH] : []), ...(full ? [['Замена', 'quiet'] as const] : [])] }
}
export function pieceFace(id: PieceId, fresh = false): Face {
  const def = piece(id)
  return { id, name: def.name, rarity: def.rarity, figure: () => figure(id), row: () => formula(def), text: () => describe(def), about: def.text, best: def.tip, ribbons: fresh ? [FRESH] : [] }
}
export function amuletFace(id: AmuletId, fresh = false): Face {
  const def = amulet(id)
  return { id, name: def.name, rarity: def.rarity, figure: () => amuletArt(id, 'fig'), row: () => formula(def), text: () => describe(def), about: def.text, ribbons: fresh ? [FRESH] : [] }
}
/** Улучшение комбинации. `mult`: какой у неё множитель сейчас. */
export function comboFace(id: ComboId, mult: number): Face {
  const def = combo(id)
  return { id, name: def.name, rarity: 'common', figure: () => prop('scroll', 'fig'), row: () => comboFormula(def, mult), text: () => [document.createTextNode('Дороже до конца забега.')], about: '', ribbons: [['Улучшение', 'quiet']] }
}

/** Карта обещает то, что встанет на самом деле: надстроит дом, которому есть куда расти, или построит новый. */
export function offerFace(offer: Offer, run: RunState | null, trayMax: number): Face {
  switch (offer.kind) {
    case 'building': {
      const grow = (run?.board.buildings ?? []).filter((b) => b.def === offer.def && b.level < 3).sort((a, b) => b.level - a.level)[0]
      return houseFace(offer.def, Math.min(3, (grow?.level ?? 0) + offer.level) as Level, grow?.level, !!offer.fresh)
    }
    case 'die': return dieFace(offer.def, !!offer.fresh, !!run && run.dice.length >= trayMax)
    case 'piece': return pieceFace(offer.def, !!offer.fresh)
  }
}

export const ribbons = (face: Face): HTMLElement | null => (face.ribbons.length ? h('span', { class: 'ribs' }, face.ribbons.map(([text, tone]) => h('b', { class: `rib ${tone}` }, text))) : null)
/** Рисунок на подставке: дерево, серебро или золото говорят о редкости. */
export const cardFig = (face: Face): HTMLElement => h('span', { class: 'card-fig' }, stand(face.rarity), face.figure())
/** Бумага карты: ленты, имя, строка значков и фраза. */
export const cardTag = (face: Face, cls = 'card-tag', ...more: (Node | string | null | false | undefined)[]): HTMLElement =>
  h('span', { class: `sheet ${cls}` }, ribbons(face), h('span', { class: 'card-name' }, face.name), h('span', { class: 'card-row' }, face.row()), h('span', { class: 'card-text' }, face.text()), more)

/** Что раскрывается рядом с картой: сценка, совет и слова из фразы. */
export const cardTip = (face: Face, foot?: string): Tip => ({ demo: face.id, level: face.level, best: face.best, about: face.about, foot })
/** Подсказка там, где самой карты нет: сначала карта, потом сценка. */
export const faceTip = (face: Face, more?: Tip): Tip => ({
  body: () => h('div', { class: 'tip-face' }, ribbons(face), h('span', { class: 'card-name' }, face.name), h('span', { class: 'card-row' }, face.row()), h('p', { class: 'card-text' }, face.text()), more?.body?.()),
  demo: face.id, level: face.level, best: face.best, about: face.about, late: true, foot: more?.foot,
})
