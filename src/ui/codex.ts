import './codex.css'
import type { App } from '../app/contract.ts'
import type { Level } from '../core/types.ts'
import { AMULETS, BUILDINGS, DICE, GUILDS, PIECES, TERMS, TRIALS } from '../content/index.ts'
import { amuletFace, dieFace, houseFace, pieceFace, type Face } from './card.ts'
import { demo, hasDemo } from './demo.ts'
import { h } from './dom.ts'
import { formula, glyph } from './glyph.ts'
import { dieKind, guild, pip, seal, stand } from './look.ts'
import type { Screens } from './screens.ts'
import { plain } from './text.ts'

/** Страница книги: рисунок в списке и рассказ о предмете. */
interface Entry { id: string; name: string; art: () => HTMLElement; group?: string; story: () => (Node | null)[] }
interface Chapter { name: string; entries: Entry[] }

const LEVELS: readonly Level[] = [1, 2, 3]
const advice = (best?: string) => (best ? h('p', { class: 'tip-best' }, h('b', null, 'Как лучше: '), best[0]!.toLowerCase() + best.slice(1)) : null)
const live = (id: string) => (hasDemo(id) ? h('div', { class: 'codex-demo' }, demo(id)) : null)
const big = (face: Face) => h('div', { class: 'codex-big' }, stand(face.rarity), face.figure())
/** Карта предмета, живая сценка и совет. */
const story = (face: Face, rows: (Node | null)[], extra?: Node) => [big(face), h('h2', null, face.name), ...rows, h('p', { class: 'card-text' }, face.text()), extra ?? null, live(face.id), advice(face.best)]
const row = (face: Face) => h('span', { class: 'card-row' }, face.row())

const CHAPTERS: readonly Chapter[] = [
  { name: 'Дома', entries: [null, ...GUILDS.map((g) => g.id)].flatMap((g) => BUILDINGS.filter((b) => b.guild === g).map((b): Entry => {
    const face = houseFace(b.id)
    return { id: b.id, name: b.name, art: face.figure, group: b.guild ? guild(b.guild).name : 'Общие', story: () => story(face, LEVELS.map((l) => h('div', { class: 'codex-level' }, h('span', { role: 'img', 'aria-label': `Уровень ${l}` }, LEVELS.slice(0, l).map(() => glyph('level'))), formula(b, l)))) }
  })) },
  { name: 'Кубики', entries: DICE.map((d): Entry => { const face = dieFace(d.id); return { id: d.id, name: d.name, art: face.figure, story: () => story(face, [row(face)], h('p', { class: 'codex-faces' }, (dieKind(d.id).faces ?? [1, 2, 3, 4, 5, 6]).map((p) => pip(p as 1)))) } }) },
  { name: 'Амулеты', entries: AMULETS.map((a): Entry => { const face = amuletFace(a.id); return { id: a.id, name: a.name, art: face.figure, story: () => story(face, [row(face)]) } }) },
  { name: 'Детали', entries: PIECES.map((p): Entry => { const face = pieceFace(p.id); return { id: p.id, name: p.name, art: face.figure, story: () => story(face, [row(face)]) } }) },
  { name: 'Испытания', entries: TRIALS.map((t): Entry => ({ id: t.id, name: t.name, art: () => seal(t.id, 'fig'), story: () => [h('div', { class: 'codex-big seal' }, seal(t.id, 'fig')), h('h2', null, t.name), h('span', { class: 'card-row' }, formula(t)), h('p', { class: 'card-text' }, t.text)] })) },
  { name: 'Слова', entries: TERMS.map((t): Entry => ({ id: `term:${t.id}`, name: t.name, art: () => (t.glyph ? glyph(t.glyph) : h('span')), story: () => [h('div', { class: 'codex-sign' }, t.glyph && glyph(t.glyph)), h('h2', null, t.name), h('p', { class: 'card-text' }, plain(t.text))] })) },
]

/** Слово открыто, если его уже видели в тексте знакомого предмета или на ленте его карты. */
function wordsOf(met: ReadonlySet<string>): Set<string> {
  const said = [...BUILDINGS, ...DICE, ...AMULETS, ...PIECES].filter((x) => met.has(x.id)).flatMap((x) => x.text).join(' ')
  const ribbons = [...BUILDINGS.filter((b) => met.has(b.id)).map((b) => houseFace(b.id)), ...DICE.filter((d) => met.has(d.id)).map((d) => dieFace(d.id))].flatMap((face) => face.words ?? [])
  return new Set([...[...said.matchAll(/\[\[([^\]|]+)/g)].map((m) => m[1]!), ...ribbons].map((id) => `term:${id}`))
}

/** Справочник это раскрытая книга: слева страница с рисунками, справа рассказ о выбранном. В ней только то, что игрок уже встречал. */
export function openCodex(app: App, screens: Screens) {
  const run = app.run, met = new Set<string>([...app.profile.seen, ...(run ? [...run.board.buildings.map((b) => b.def), ...run.dice.map((d) => d.kind), ...run.amulets.map((a) => a.id), ...run.pieceBox, ...run.board.pieces.map((p) => p.def), ...run.trials, ...(run.offers ?? []).map((o) => o.def)] : [])])
  for (const w of wordsOf(met)) met.add(w)
  const book = CHAPTERS.map((c) => ({ ...c, entries: c.entries.filter((e) => met.has(e.id)) })).filter((c) => c.entries.length)
  let chapter = book[0], chosen = chapter?.entries[0]
  const tabs = h('div', { class: 'codex-tabs', role: 'tablist' }), left = h('div', { class: 'sheet page page-left' }), right = h('div', { class: 'sheet page page-right' })
  const tell = () => right.replaceChildren(...(chosen ? chosen.story().filter((x): x is Node => !!x) : [h('p', { class: 'codex-empty' }, 'Здесь появится всё, что ты встретишь.')]))
  const paint = () => {
    tabs.replaceChildren(...book.map((c) => h('button', { class: `codex-tab${c === chapter ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': c === chapter, onclick: () => { chapter = c; chosen = c.entries[0]; paint() } }, c.name)))
    const groups = [...new Set((chapter?.entries ?? []).map((e) => e.group ?? ''))], words = chapter?.name === 'Слова'
    left.replaceChildren(h('div', { class: 'codex-scroll' }, groups.map((g) => [g && h('h3', null, g),
      h('div', { class: `codex-grid${words ? ' words' : ''}` }, chapter!.entries.filter((e) => (e.group ?? '') === g).map((e) => h('button', { class: `codex-item${e === chosen ? ' on' : ''}`, type: 'button', 'aria-label': e.name, onclick: (ev: Event) => { chosen = e; left.querySelector('.codex-item.on')?.classList.remove('on'); (ev.currentTarget as HTMLElement).classList.add('on'); tell() } }, e.art(), words && h('span', null, e.name))))])))
    tell()
  }
  paint()
  const el = h('div', { class: 'veil' }, h('div', { class: 'codex' }, tabs, h('div', { class: 'book' }, left, right), h('button', { class: 'patch codex-close', type: 'button', onclick: () => screens.close(el) }, 'Закрыть')))
  screens.show(el)
}
