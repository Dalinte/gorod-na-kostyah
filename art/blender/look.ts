// Снимки витрины моделей: собирает только models.html во временную папку и не зависит от игры и общей dist.
//   heavy node art/blender/look.ts "имя|запрос|2560x1440" …      снимок кладёт в .shots/имя.png
import { createServer } from 'node:http'
import { existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { build } from 'vite'
import { open } from '../../tools/browser.ts'

const out = mkdtempSync(join(tmpdir(), 'look-'))
await build({ configFile: false, base: './', logLevel: 'error', build: { target: 'es2023', outDir: out, copyPublicDir: false, minify: false, chunkSizeWarningLimit: 5000, rollupOptions: { input: 'models.html' } } })
const types: Record<string, string> = { html: 'text/html', js: 'text/javascript', css: 'text/css' }
const server = createServer(async (req, res) => {
  const path = new URL(req.url!, 'http://x').pathname.slice(1), file = [join(out, path), join('public', path)].find((f) => existsSync(f))
  if (!file || path.includes('..')) return void res.writeHead(404).end()
  res.writeHead(200, { 'content-type': types[path.split('.').at(-1)!] ?? 'application/octet-stream' }).end(await readFile(file))
})
await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
const url = `http://127.0.0.1:${(server.address() as { port: number }).port}/`
const s = await open({ url, page: 'models.html?set=none' })
mkdirSync('.shots', { recursive: true })
for (const arg of process.argv.slice(2)) {
  const [name, query, size = '2560x1440'] = arg.split('|'), [width, height] = size.split('x').map(Number)
  await s.page.setViewportSize({ width: width!, height: height! })
  await s.page.goto(url + 'models.html' + query)
  await s.page.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  await s.page.waitForTimeout(250)
  await s.page.screenshot({ path: resolve('.shots', name + '.png') })
  console.log(name, await s.page.title())
}
if (s.errors.length) console.log([...new Set(s.errors)].join('\n'))
await s.finish(); server.closeAllConnections(); server.close(); rmSync(out, { recursive: true })
