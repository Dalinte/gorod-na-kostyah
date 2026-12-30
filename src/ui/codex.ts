import './codex.css'
import type { App } from '../app/contract.ts'
import type { GuildId, Level } from '../core/types.ts'
import { AMULETS, BUILDINGS, DICE, GUILDS, OPEN_FROM_START, PIECES, TERMS, TRIALS } from '../content/index.ts'
import { amuletFace, dieFace, houseFace, pieceFace, type Face } from './card.ts'
import { demo, hasDemo } from './demo.ts'
import { h } from './dom.ts'
import { formula, glyph } from './glyph.ts'
import { crest, dieKind, icon, node, pip, seal, stand } from './look.ts'
import type { Screens } from './screens.ts'
import { plain } from './text.ts'

/** Страница книги: рисунок в списке и рассказ о предмете. `guild`: чей это дом, `null` общий. */
interface Entry { id: string; name: string; art: () => HTMLElement; guild?: GuildId | null; story: () => (Node | null)[] }
interface Chapter { name: string; entries: readonly Entry[] }

const LEVELS: readonly Level[] = [1, 2, 3]
const advice = (best?: string) => (best ? h('p', { class: 'tip-best' }, h('b', null, 'Как лучше: '), best[0]!.toLowerCase() + best.slice(1)) : null)
const live = (id: string) => (hasDemo(id) ? h('div', { class: 'codex-demo' }, demo(id)) : null)
const big = (face: Face) => h('div', { class: 'codex-big' }, stand(face.rarity), face.figure())
/** Карта предмета, живая сценка и совет. */
const story = (face: Face, rows: (Node | null)[], extra?: Node) => [big(face), h('h2', null, face.name), ...rows, h('p', { class: 'card-text' }, face.text()), extra ?? null, live(face.id), advice(face.best)]
const row = (face: Face) => h('span', { class: 'card-row' }, face.row())

const CHAPTERS: readonly Chapter[] = [
  { name: 'Здания', entries: [...GUILDS.map((g) => g.id), null].flatMap((g) => BUILDINGS.filter((b) => b.guild === g).map((b): Entry => {
    const face = houseFace(b.id)
    return { id: b.id, name: b.name, art: face.figure, guild: b.guild, story: () => story(face, LEVELS.map((l) => h('div', { class: 'codex-level' }, h('span', { role: 'img', 'aria-label': `Уровень ${l}` }, LEVELS.slice(0, l).map(() => glyph('level'))), formula(b, l)))) }
  })) },
  { name: 'Кубики', entries: DICE.map((d): Entry => { const face = dieFace(d.id); return { id: d.id, name: d.name, art: face.figure, story: () => story(face, [row(face)], h('p', { class: 'codex-faces' }, (dieKind(d.id).faces ?? [1, 2, 3, 4, 5, 6]).map((p) => pip(p as 1)))) } }) },
  { name: 'Амулеты', entries: AMULETS.map((a): Entry => { const face = amuletFace(a.id); return { id: a.id, name: a.name, art: face.figure, story: () => story(face, ([1, 2] as const).map((l) => h('div', { class: 'codex-level' }, h('span', { role: 'img', 'aria-label': l > 1 ? 'Улучшенный' : 'Обычный' }, l > 1 && glyph('level')), formula(a, l)))) } }) },
  { name: 'Детали', entries: PIECES.map((p): Entry => { const face = pieceFace(p.id); return { id: p.id, name: p.name, art: face.figure, story: () => story(face, [row(face)]) } }) },
  { name: 'Испытания', entries: TRIALS.map((t): Entry => ({ id: t.id, name: t.name, art: () => seal(t.id, 'fig'), story: () => [h('div', { class: 'codex-big seal' }, seal(t.id, 'fig')), h('h2', null, t.name), h('span', { class: 'card-row' }, formula(t)), h('p', { class: 'card-text' }, t.text)] })) },
  { name: 'Слова', entries: TERMS.map((t): Entry => ({ id: `term:${t.id}`, name: t.name, art: () => (t.glyph ? glyph(t.glyph) : h('span')), story: () => [h('div', { class: 'codex-sign' }, t.glyph && glyph(t.glyph)), h('h2', null, t.name), h('p', { class: 'card-text' }, plain(t.text))] })) },
]

/** Слово открыто, если его уже видели в тексте знакомого предмета или на ленте его карты. */
function wordsOf(met: ReadonlySet<string>): Set<string> {
  const said = [...BUILDINGS, ...DICE, ...AMULETS, ...PIECES].filter((x) => met.has(x.id)).flatMap((x) => x.text).join(' ')
  const ribbons = [...BUILDINGS.filter((b) => met.has(b.id)).map((b) => houseFace(b.id)), ...DICE.filter((d) => met.has(d.id)).map((d) => dieFace(d.id))].flatMap((face) => face.words ?? [])
  // «Ещё одно» пишут на карте любого дома, который уже вырос до предела. «Проезд» в описаниях не назван, но его значок стоит в строке у многих зданий.
  const another = BUILDINGS.some((b) => met.has(b.id)) ? ['another', 'pass'] : []
  const star = met.has('star') ? ['star'] : []
  return new Set([...[...said.matchAll(/\[\[([^\]|]+)/g)].map((m) => m[1]!), ...ribbons, ...another, ...star].map((id) => `term:${id}`))
}

/** Гильдии, о которых игрок уже знает: открыты с начала, зажжены в старом городе, строят нынешний город или встретились домом. */
const guildsOf = (app: App, met: ReadonlySet<string>) => new Set<GuildId>([
  ...OPEN_FROM_START.guilds, ...app.profile.lit.flatMap((id) => node(id).opens.guild ?? []), ...(app.run?.lesson ? [] : app.run?.guilds ?? []), ...BUILDINGS.flatMap((b) => (b.guild && met.has(b.id) ? [b.guild] : [])),
])

/** Чего игрок ещё не встречал: размытый рисунок в своей ячейке под замком. Без замка казалось бы, что картинка не загрузилась. Имени нет и в разметке, иначе его прочёл бы поиск по странице. */
function shut(art: HTMLElement, ...more: Node[]): HTMLElement {
  for (const el of [art, ...art.querySelectorAll('*')]) for (const name of ['aria-label', 'role', 'title']) el.removeAttribute(name)
  return h('span', { class: 'codex-item shut', 'aria-hidden': 'true' }, art, more, icon('lock', 'codex-lock'))
}

/**
 * Справочник это раскрытая книга: слева страница с рисунками, справа рассказ о выбранном.
 * Как в альбоме, у каждого предмета своё место: встретил, и размытый рисунок проявился. Только здесь игра говорит о том, что ещё впереди.
 */
export function openCodex(app: App, screens: Screens) {
  const run = app.run, met = new Set<string>([...app.profile.seen, ...(run ? [...run.board.buildings.map((b) => b.def), ...run.dice.map((d) => d.kind), ...run.amulets.map((a) => a.id), ...run.pieceBox, ...run.board.pieces.map((p) => p.def), ...run.trials, ...(run.offers ?? []).map((o) => o.def)] : [])])
  for (const w of wordsOf(met)) met.add(w)
  const guilds = guildsOf(app, met), first = (c: Chapter) => c.entries.find((e) => met.has(e.id)), count = (c: Chapter) => c.entries.filter((e) => met.has(e.id)).length
  let chapter = CHAPTERS[0]!, chosen = first(chapter)
  const tabs = h('div', { class: 'codex-tabs', role: 'tablist' }), left = h('div', { class: 'sheet page page-left' }), right = h('div', { class: 'sheet page page-right' })
  const tell = () => right.replaceChildren(...(chosen ? chosen.story().filter((x): x is Node => !!x) : [h('p', { class: 'codex-empty' }, 'Встретишь в игре, и рассказ появится здесь.')]))
  const item = (e: Entry, words: boolean) => {
    if (!met.has(e.id)) return words ? shut(e.art(), h('i', { class: 'codex-smudge' })) : shut(e.art())
    const el = h('button', { class: `codex-item${e === chosen ? ' on' : ''}`, type: 'button', 'aria-label': e.name, onclick: () => { chosen = e; left.querySelector('.codex-item.on')?.classList.remove('on'); el.classList.add('on'); tell() } }, e.art(), words && h('span', null, e.name))
    return el
  }
  const paint = () => {
    tabs.replaceChildren(...CHAPTERS.map((c) => h('button', { class: `codex-tab${c === chapter ? ' on' : ''}`, type: 'button', role: 'tab', 'aria-selected': c === chapter, onclick: () => { chapter = c; chosen = first(c); paint() } }, c.name, h('small', null, `${count(c)} из ${c.entries.length}`))))
    const words = chapter.name === 'Слова', grid = (list: readonly Entry[]) => h('div', { class: `codex-grid${words ? ' words' : ''}` }, list.map((e) => item(e, words)))
    const of = (id: GuildId | null) => chapter.entries.filter((e) => e.guild === id), known = GUILDS.filter((g) => guilds.has(g.id)), rest = GUILDS.filter((g) => !guilds.has(g.id))
    left.replaceChildren(h('div', { class: 'codex-scroll' }, chapter.entries[0]!.guild === undefined ? grid(chapter.entries) : [
      ...known.flatMap((g) => [h('h3', null, crest(g.id), g.name), grid(of(g.id))]), h('h3', null, 'Общие'), grid(of(null)),
      // Чужие дома лежат вместе: имени у их гильдий для игрока ещё нет.
      ...(rest.length ? [h('h3', null, 'Другие гильдии', h('span', { class: 'codex-crests', 'aria-hidden': 'true' }, rest.map((g) => crest(g.id)))), grid(rest.flatMap((g) => of(g.id)))] : []),
    ]))
    tell()
  }
  paint()
  const el = h('div', { class: 'veil' }, h('div', { class: 'codex' }, tabs, h('div', { class: 'book' }, left, right), h('button', { class: 'patch codex-close', type: 'button', onclick: () => screens.close(el) }, 'Закрыть')))
  screens.show(el)
}
