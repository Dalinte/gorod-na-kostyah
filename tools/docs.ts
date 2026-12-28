// Собирает docs/CONTENT.md из src/content: npm run docs
import { writeFileSync } from 'node:fs'
import {
  AMULETS, BASE_RULES, BUILDINGS, COMBOS, DICE, GUILDS, LANDS, OLD_CITY, OPEN_FROM_START, PIECES, ROAD_LEVELS, ROADS, SERVICES, STEPS, TERMS, TRIALS,
} from '../src/content/index.ts'
import type { Level, NumTable, Rarity, Text } from '../src/core/types.ts'
import { rowWords } from '../src/ui/glyphart.ts'
import { rowOf, type Rowed } from '../src/ui/glyphrow.ts'

export function section(title: string, head: string[], rows: (string | number)[][]) {
  return `## ${title} (${rows.length})\n\n| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}\n`
}

export const write = (name: string, parts: string[]) =>
  writeFileSync('docs/CONTENT.md', `# ${name}: содержимое\n\nФайл собран командой \`npm run docs\`, руками не правится.\n\n${parts.join('\n')}`)

const RARITY: Record<Rarity, string> = { common: 'обычный', uncommon: 'редкий', rare: 'легендарный' }
/** Строка значков словами: в ней все числа. У домов три уровня через черту. */
const signs = (def: Rowed, levels: readonly Level[] = [1]) => levels.map((l) => rowWords(rowOf(def, l))).join(' / ')
const show = (n: number) => String(n).replace('.', ',')
const plural = (n: number, one: string, few: string, many: string) => {
  if (!Number.isInteger(n)) return few
  const a = Math.abs(n) % 100, b = a % 10
  return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many
}

/** Описание для чтения: числа всех уровней через черту, без разметки терминов. */
function describe(text: Text, num: NumTable = {}): string {
  const fill = (line: string, level: number | null) => line
    .replace(/\{([abc])(?::([^|}]*)\|([^|}]*)\|([^}]*))?\}/g, (_, key: 'a', one?: string, few?: string, many?: string) => {
      const v = num[key]!, list = typeof v === 'number' ? [v] : level === null ? [...v] : [v[level]!]
      const word = one === undefined ? '' : ` ${plural(list.at(-1)!, one, few!, many!)}`
      return `${[...new Set(list)].map(show).join(' / ')}${word}`
    })
    .replace(/\[\[\w+\|([^\]]+)\]\]/g, '$1')
  return typeof text === 'string' ? fill(text, null) : text.map((line, i) => `${i + 1}: ${fill(line, i)}`).join('<br>')
}

type Kind = 'buildings' | 'dice' | 'pieces' | 'amulets'
const opens = (kind: Kind, id: string) =>
  (OPEN_FROM_START[kind] as readonly string[]).includes(id) || id === 'bone' ? 'сразу' : OLD_CITY.find((n) => n.opens[kind]?.includes(id))?.name ?? 'нет'
const tags = (list?: readonly string[]) => (list ?? []).map((t) => (t === 'fire' ? 'огонь' : 'торговля')).join(', ')

const guilds = [{ id: null, name: 'Общие дома' }, ...GUILDS]
write('Город на костях', [
  ...guilds.map((g) => section(g.id ? `Дома: ${g.name.toLowerCase()}` : g.name, ['Дом', 'Код', 'Редкость', 'Метка', 'Значки (уровни 1 / 2 / 3)', 'Фраза', 'Как лучше', 'Открыт'],
    BUILDINGS.filter((b) => b.guild === g.id).map((b) => [b.name, `\`${b.id}\``, RARITY[b.rarity], tags(b.tags), signs(b, [1, 2, 3]), describe(b.text, b.num), b.tip, opens('buildings', b.id)]))),
  section('Кубики', ['Кубик', 'Код', 'Редкость', 'Значки', 'Фраза', 'Как лучше', 'Открыт'],
    DICE.map((d) => [d.name, `\`${d.id}\``, RARITY[d.rarity], signs(d), describe(d.text, d.num), d.tip, opens('dice', d.id)])),
  section('Детали дороги', ['Деталь', 'Код', 'Редкость', 'Значки', 'Фраза', 'Как лучше', 'Открыта'],
    PIECES.map((p) => [p.name, `\`${p.id}\``, RARITY[p.rarity], signs(p), describe(p.text, p.num), p.tip, opens('pieces', p.id)])),
  section('Амулеты', ['Амулет', 'Код', 'Редкость', 'Значки', 'Фраза', 'Открыт'],
    AMULETS.map((a) => [a.name, `\`${a.id}\``, RARITY[a.rarity], signs(a), describe(a.text, a.num), opens('amulets', a.id)])),
  section('Комбинации', ['Комбинация', 'Код', 'Что нужно', 'Множитель', 'Улучшение', 'Открыта'],
    COMBOS.map((c) => [c.name, `\`${c.id}\``, c.needs, c.mult, `+${c.up}`, c.hidden ? OLD_CITY.find((n) => n.opens.combos?.includes(c.id))?.name ?? 'нет' : 'сразу'])),
  section('Гильдии', ['Гильдия', 'Код', 'Чем занимается', 'Подарок'],
    GUILDS.map((g) => [g.name, `\`${g.id}\``, g.motto, g.gift.text])),
  section('Земли', ['Земля', 'Код', 'Поле', 'Раундов', 'Клеток', 'Цель'],
    LANDS.map((l) => [l.name, `\`${l.id}\``, l.size.join('×'), l.tributes.length, BASE_RULES.range + l.range, l.tributes.map((t) => t.toLocaleString('ru-RU')).join(', ')])),
  section('Испытания', ['Испытание', 'Код', 'Значки', 'Правило', 'С круга'], TRIALS.map((t) => [t.name, `\`${t.id}\``, signs(t), t.text, t.fromAct])),
  section('Развилка', ['Трудность', 'Код', 'Цель', 'Награда', 'Вес'], ROADS.map((r) => { const { name, tributePct: up } = ROAD_LEVELS[r.level]; return [name, `\`${r.id}\``, [...new Set(up)].map((x) => `${x < 0 ? '−' : '+'}${Math.abs(x)}%`).join(', '), r.text, r.weight] })),
  section('Мастера', ['Мастер', 'Работа', 'Цена', 'Дорожает на'], Object.values(SERVICES).map((s) => [s.name, s.text, s.price, s.priceUp ?? ''])),
  section('Сложность', ['Номер', 'Имя', 'Правило'], STEPS.map((s) => [s.step, s.name, s.text])),
  section('Старый город', ['Дом', 'Код', 'Что открывает', 'Свечи', 'Рядом с', 'После победы'],
    OLD_CITY.map((n) => [n.name, `\`${n.id}\``, n.text, n.cost, n.needs.map((id) => OLD_CITY.find((x) => x.id === id)!.name).join(', '), LANDS.find((l) => l.id === n.afterWin)?.name ?? ''])),
  section('Слова с пояснением', ['Слово', 'Пояснение'], TERMS.map((t) => [t.name, t.text])),
])
