import type { App } from '../app/contract.ts'
import type { Level, Rarity } from '../core/types.ts'
import { AMULETS, BUILDINGS, DICE, GUILDS, PIECES, TERMS, TRIALS } from '../content/index.ts'
import { dieFigure } from './dieart.ts'
import { h } from './dom.ts'
import { RARITY, RARITY_HE, amuletArt, figure, guild, pip, seal, stand } from './look.ts'
import type { Screens } from './screens.ts'
import { describe, plain } from './text.ts'

interface Entry { id: string; name: string; art: (() => HTMLElement) | null; rarity: Rarity; kind: string; body: () => Node[]; tip?: string; group?: string }
interface Chapter { name: string; entries: Entry[]; open?: true }

const LEVELS: readonly Level[] = [1, 2, 3]
const line = (...kids: (Node | string)[]) => h('p', null, kids)

const CHAPTERS: readonly Chapter[] = [
  { name: 'Здания', entries: [null, ...GUILDS.map((g) => g.id)].flatMap((g) => BUILDINGS.filter((b) => b.guild === g).map((b): Entry => ({
    id: b.id, name: b.name, art: () => figure(b.id), rarity: b.rarity, kind: `${b.guild ? guild(b.guild).name : 'Общее здание'}. ${RARITY[b.rarity]}`, group: b.guild ? guild(b.guild).name : 'Общие здания',
    body: () => LEVELS.map((l) => h('div', { class: 'codex-level' }, h('b', null, `${l}-й уровень`), h('p', null, describe(b, l)))), tip: b.tip,
  }))) },
  { name: 'Кубики', entries: DICE.map((d): Entry => ({ id: d.id, name: d.name, art: () => dieFigure(d.id), rarity: d.rarity, kind: RARITY_HE[d.rarity], tip: d.tip, body: () => [line(...describe(d)), h('p', { class: 'codex-faces' }, (d.faces ?? [1, 2, 3, 4, 5, 6]).map((p) => pip(p as 1)))] })) },
  { name: 'Амулеты', entries: AMULETS.map((a): Entry => ({ id: a.id, name: a.name, art: () => amuletArt(a.id, 'fig'), rarity: a.rarity, kind: RARITY_HE[a.rarity], body: () => [line(...describe(a))] })) },
  { name: 'Детали', entries: PIECES.map((p): Entry => ({ id: p.id, name: p.name, art: () => figure(p.id), rarity: p.rarity, kind: 'Деталь улицы', tip: p.tip, body: () => [line(...describe(p))] })) },
  { name: 'Испытания', open: true, entries: TRIALS.map((t): Entry => ({ id: t.id, name: t.name, art: () => seal(t.id, 'fig'), rarity: 'common', kind: 'Правило каждого третьего раунда', body: () => [line(t.text)] })) },
  { name: 'Слова', open: true, entries: TERMS.map((t): Entry => ({ id: `term:${t.id}`, name: t.name, art: null, rarity: 'common', kind: 'Слово из описаний', body: () => [line(plain(t.text))] })) },
]

/** Справочник это раскрытая книга: слева страница с фигурками, справа рассказ о выбранной. Чего игрок не встречал, то видно силуэтом. */
export function openCodex(app: App, screens: Screens) {
  const run = app.run, met = new Set<string>([...app.profile.seen, ...(run ? [...run.board.buildings.map((b) => b.def), ...run.dice.map((d) => d.kind), ...run.amulets.map((a) => a.id), ...run.pieceBox, ...run.board.pieces.map((p) => p.def), ...(run.offers ?? []).flatMap((o) => ('def' in o ? [o.def] : []))] : [])])
  let chapter = CHAPTERS[0]!, chosen: Entry | null = null
  const knows = (e: Entry) => !!chapter.open || met.has(e.id)
  const tabs = h('div', { class: 'codex-tabs', role: 'tablist' }), left = h('div', { class: 'sheet page page-left' }), right = h('div', { class: 'sheet page page-right' })
  const story = () => {
    if (!chosen) { right.replaceChildren(h('p', { class: 'codex-empty' }, 'Здесь появится всё, что ты встретишь в забегах.')); return }
    const e = chosen, known = knows(e)
    right.replaceChildren(...(e.art ? [h('div', { class: `codex-big${known ? '' : ' unseen'}` }, stand(e.rarity), e.art())] : []), h('h2', null, known ? e.name : 'Ещё не встречалось'), h('p', { class: 'kind' }, known ? e.kind : 'Рассказ появится, когда ты увидишь эту вещь в забеге.'),
      ...(known ? [...e.body(), ...(e.tip ? [h('p', { class: 'codex-tip' }, h('b', null, 'Совет. '), e.tip)] : [])] : []))
  }
  const paint = () => {
    tabs.replaceChildren(...CHAPTERS.map((c) => h('button', { class: `codex-tab${c === chapter ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': c === chapter, onclick: () => { chapter = c; chosen = c.entries.find((e) => c.open || met.has(e.id)) ?? null; paint() } }, c.name)))
    const found = chapter.entries.filter(knows).length, groups = [...new Set(chapter.entries.map((e) => e.group ?? ''))]
    left.replaceChildren(h('div', { class: 'codex-head' }, h('h2', null, chapter.name), !chapter.open && h('span', null, `Открыто ${found} из ${chapter.entries.length}`)), h('div', { class: 'codex-scroll' }, groups.map((g) => [g && h('h3', null, g),
      h('div', { class: `codex-grid${chapter.entries[0]!.art ? '' : ' words'}` }, chapter.entries.filter((e) => (e.group ?? '') === g).map((e) => h('button', { class: `codex-item${knows(e) ? '' : ' unseen'}${e === chosen ? ' on' : ''}`, type: 'button', 'aria-label': knows(e) ? e.name : 'Ещё не встречалось', onclick: (ev: Event) => { chosen = e; left.querySelector('.codex-item.on')?.classList.remove('on'); (ev.currentTarget as HTMLElement).classList.add('on'); story() } }, e.art ? e.art() : e.name)))])))
    story()
  }
  chosen = chapter.entries.find(knows) ?? null
  paint()
  const el = h('div', { class: 'veil' }, h('div', { class: 'codex' }, tabs, h('div', { class: 'book' }, left, right), h('button', { class: 'patch codex-close', type: 'button', onclick: () => screens.close(el) }, 'Закрыть книгу')))
  screens.show(el)
}
