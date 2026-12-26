// Собирает docs/CONTENT.md из src/content: npm run docs
import { writeFileSync } from 'node:fs'
import {
  AMULETS, BUILDINGS, COMBOS, DICE, GUILDS, LANDS, OLD_CITY, OPEN_FROM_START, PIECES, ROADS, SERVICES, STEPS, TERMS, TRIALS,
} from '../src/content/index.ts'
import type { NumTable, Rarity, Text } from '../src/core/types.ts'

export function section(title: string, head: string[], rows: (string | number)[][]) {
  return `## ${title} (${rows.length})\n\n| ${head.join(' | ')} |\n|${head.map(() => '---').join('|')}|\n${rows.map((r) => `| ${r.join(' | ')} |`).join('\n')}\n`
}

export const write = (name: string, parts: string[]) =>
  writeFileSync('docs/CONTENT.md', `# ${name}: содержимое\n\nФайл собран командой \`npm run docs\`, руками не правится.\n\n${parts.join('\n')}`)

const RARITY: Record<Rarity, string> = { common: 'простое', uncommon: 'знатное', rare: 'легендарное' }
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

const guilds = [{ id: null, name: 'Общие здания' }, ...GUILDS.filter((g) => g.wave === 1)]
write('Город на костях', [
  ...guilds.map((g) => section(g.id ? `Здания: ${g.name.toLowerCase()}` : g.name, ['Здание', 'Код', 'Редкость', 'Метка', 'Что делает (уровни 1 / 2 / 3)', 'Совет', 'Открыто'],
    BUILDINGS.filter((b) => b.guild === g.id).map((b) => [b.name, `\`${b.id}\``, RARITY[b.rarity], tags(b.tags), describe(b.text, b.num), b.tip, opens('buildings', b.id)]))),
  section('Кубики', ['Кубик', 'Код', 'Редкость', 'Что делает', 'Совет', 'Открыт'],
    DICE.map((d) => [d.name, `\`${d.id}\``, RARITY[d.rarity], describe(d.text, d.num), d.tip, opens('dice', d.id)])),
  section('Детали улицы', ['Деталь', 'Код', 'Редкость', 'Что делает', 'Совет', 'Открыта'],
    PIECES.map((p) => [p.name, `\`${p.id}\``, RARITY[p.rarity], describe(p.text, p.num), p.tip, opens('pieces', p.id)])),
  section('Амулеты', ['Амулет', 'Код', 'Редкость', 'Что делает', 'Открыт'],
    AMULETS.map((a) => [a.name, `\`${a.id}\``, RARITY[a.rarity], describe(a.text, a.num), opens('amulets', a.id)])),
  section('Комбинации', ['Комбинация', 'Код', 'Что нужно', 'Множитель', 'Указ', 'Открыта'],
    COMBOS.map((c) => [c.name, `\`${c.id}\``, c.needs, c.mult, `+${c.up}`, c.hidden ? OLD_CITY.find((n) => n.opens.combos?.includes(c.id))?.name ?? 'нет' : 'сразу'])),
  section('Гильдии', ['Гильдия', 'Код', 'Чем занимается', 'Подарок'],
    GUILDS.filter((g) => g.wave === 1).map((g) => [g.name, `\`${g.id}\``, g.motto, g.gift.text])),
  section('Земли', ['Земля', 'Код', 'Поле', 'Раундов', 'Ход', 'Булыжники', 'Дань'],
    LANDS.map((l) => [l.name, `\`${l.id}\``, l.size.join('×'), l.tributes.length, `+${l.range}`, l.stones, l.tributes.map((t) => t.toLocaleString('ru-RU')).join(', ')])),
  section('Испытания', ['Испытание', 'Код', 'Правило', 'С круга'], TRIALS.map((t) => [t.name, `\`${t.id}\``, t.text, t.fromAct])),
  section('Развилка', ['Дорога', 'Код', 'Что даёт', 'Вес'], ROADS.map((r) => [r.name, `\`${r.id}\``, r.text, r.weight])),
  section('Мастера', ['Мастер', 'Работа', 'Цена', 'Дорожает на'], Object.values(SERVICES).map((s) => [s.name, s.text, s.price, s.priceUp ?? ''])),
  section('Ступени', ['Ступень', 'Имя', 'Правило'], STEPS.map((s) => [s.step, s.name, s.text])),
  section('Старый город', ['Дом', 'Код', 'Что открывает', 'Свечи', 'Рядом с', 'После победы'],
    OLD_CITY.map((n) => [n.name, `\`${n.id}\``, n.text, n.cost, n.needs.map((id) => OLD_CITY.find((x) => x.id === id)!.name).join(', '), LANDS.find((l) => l.id === n.afterWin)?.name ?? ''])),
  section('Словарь', ['Слово', 'Подсказка'], TERMS.map((t) => [t.name, t.text])),
])
