// Картинки живых сценок из моделей: public/ui/demo/*.webp. Запуск: heavy node tools/demoart.ts [имя …]
// Дома и детали лежат по одному файлу, сценка берёт только свои. Поле, мостовая и кубики общие.
import { mkdirSync, writeFileSync } from 'node:fs'
import { build } from 'vite'
import { open } from './browser.ts'

const only = process.argv.slice(2)
await build({ logLevel: 'warn', mode: 'work', build: { rollupOptions: { input: 'tools/demoart.html' } } })
const s = await open({ page: 'tools/demoart.html', size: [800, 600], skipBuild: true })
await s.page.waitForFunction('window.shots', undefined, { timeout: 60000 })
const names = ((await s.page.evaluate('window.shots')) as string[]).filter((n) => !only.length || only.includes(n))
mkdirSync('public/ui/demo', { recursive: true })
let bytes = 0
for (const name of names) {
  const url = (await s.page.evaluate((n) => (window as unknown as { take: (n: string) => string }).take(n), name)) as string, file = Buffer.from(url.split(',')[1]!, 'base64')
  writeFileSync(`public/ui/demo/${name}.webp`, file)
  bytes += file.length
}
await s.finish()
console.log(`Готово: ${names.length} картинок, ${Math.round(bytes / 1024)} КБ`)
if (s.errors.length) console.log([...new Set(s.errors)].slice(0, 12).join('\n'))
