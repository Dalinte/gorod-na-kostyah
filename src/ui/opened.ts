import type { NodeDef } from '../core/types.ts'
import { COMBOS, GUILDS } from '../content/index.ts'
import { plural } from './dom.ts'

type Words = readonly [one: string, few: string, many: string]
const count = (n: number, w: Words) => `${n} ${plural(n, ...w)}`
const AMULETS: Words = ['амулет', 'амулета', 'амулетов']

/** Что открыл дом старого города, одной фразой: «Открыта гильдия Шулеры», «Открыты 3 здания». Дом, который меняет правило, говорит о нём своими словами. */
export function openedSay({ opens: o, text }: NodeDef): string {
  const guild = GUILDS.find((g) => g.id === o.guild), more = o.amulets?.length ?? 0
  if (guild) return `Открыта гильдия ${guild.name}${more ? ` и ${count(more, AMULETS)}` : ''}`
  const things: readonly (readonly [readonly unknown[] | undefined, Words])[] = [
    [o.buildings, ['здание', 'здания', 'зданий']], [o.dice, ['кубик', 'кубика', 'кубиков']], [o.pieces, ['деталь дороги', 'детали дороги', 'деталей дороги']],
    [o.amulets, AMULETS], [o.combos, ['комбинация', 'комбинации', 'комбинаций']],
  ]
  // Одну вещь называем по имени, несколько считаем.
  if (o.combos?.length === 1) return `Открыта комбинация ${COMBOS.find((c) => c.id === o.combos![0])!.name}`
  const [list, words] = things.find(([x]) => x?.length) ?? []
  // Вещей здесь две и больше: «Открыты 3», но «Открыто 5».
  return list && words ? `${plural(list.length, 'Открыт', 'Открыты', 'Открыто')} ${count(list.length, words)}` : text
}
