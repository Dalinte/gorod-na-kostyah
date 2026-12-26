// Примерка чисел без правки файлов: `--patch '{"forge":{"a":[5,8,13]},"hill":{"tributes":[…]}}'`.
import * as content from '../../src/content/index.ts'

type Item = { id?: string; num?: Record<string, unknown> } & Record<string, unknown>
/** Ключ это код предмета или имя таблицы правил. Поля a, b, c попадают в `num`, остальные в сам предмет. */
export function patch(text: string | null) {
  if (!text) return
  const lists = [content.BUILDINGS, content.AMULETS, content.DICE, content.PIECES, content.LANDS, content.COMBOS, content.TRIALS, content.ROADS, content.GUILDS] as unknown as Item[][]
  for (const [key, change] of Object.entries(JSON.parse(text) as Record<string, Record<string, unknown>>)) {
    const found = lists.flatMap((l) => l.filter((x) => x.id === key))
    const table = (content as unknown as Record<string, Item>)[key]
    const step = key.startsWith('step') ? (content.STEPS as unknown as Item[]).find((x) => `step${x.step}` === key) : undefined
    const targets = found.length ? found : step ? [step] : table ? [table] : []
    if (!targets.length) throw new Error(`Нечего менять: ${key}`)
    for (const x of targets) for (const [k, v] of Object.entries(change)) {
      if (x.num && /^[abc]$/.test(k)) x.num[k] = v
      else x[k] = v
    }
  }
}
