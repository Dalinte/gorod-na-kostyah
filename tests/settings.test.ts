import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { test } from 'node:test'

// Игры этого адреса делят одно хранилище браузера. Соседняя могла выключить подсказки под общим именем.
const box = new Map([['settings', JSON.stringify({ hints: false, music: 0 })]])
Object.assign(globalThis, { localStorage: { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) } })

test('настройки соседней игры нас не касаются, свои лежат под своим именем', async () => {
  const { set, settings } = await import('../src/app/settings.ts')
  assert.equal(settings.hints, true)
  assert.equal(settings.music, 0.5)
  set({ music: 0.2 })
  assert.equal(JSON.parse(box.get('kosti.settings')!).music, 0.2)
  assert.deepEqual(JSON.parse(box.get('settings')!), { hints: false, music: 0 }, 'чужая запись цела')
})

test('каждое имя в хранилище начинается с kosti.', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => f.endsWith('.ts'))
  const names = files.flatMap((f) => [...readFileSync(`src/${f}`, 'utf8').matchAll(/(?:slot(?:<[^>]*>)?|localStorage\.(?:get|set|remove)Item)\(\s*'([^']+)'|const KEY = '([^']+)'/g)].map((m) => m[1] ?? m[2]!))
  assert.ok(names.length >= 5, names.join(' '))
  for (const name of names) assert.match(name, /^kosti\./)
})

test('скоростей стало две: прежние ×2 и ×4 читаются как быстрая, испорченная запись как обычная', async () => {
  let turn = 0
  const open = async (kept: string) => { box.set('kosti.settings', kept); return (await import(`../src/app/settings.ts?${++turn}`)).settings as { speed: number; music: number } }
  for (const [was, now] of [[1, 1], [2, 2], [4, 2]]) assert.equal((await open(JSON.stringify({ speed: was, music: 0.3 }))).speed, now, `было ×${was}`)
  assert.equal((await open(JSON.stringify({ speed: 4, music: 0.3 }))).music, 0.3, 'остальное на месте')
  for (const kept of ['{}', '{', '{"speed":"быстро"}', '{"speed":null}']) assert.equal((await open(kept)).speed, 1, kept)
})
