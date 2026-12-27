// Готовая сборка в Firefox и в движке Safari до публикации: заставка, первый бросок, запуск, ошибки. Кадры в .shots/<браузер>-*.png
//   heavy xvfb-run -a node tools/browsers.ts firefox        heavy --quick node tools/browsers.ts webkit
// Рисует процессор, поэтому скорость здесь ничего не говорит об игре.
import { mkdirSync } from 'node:fs'
import { firefox, webkit } from 'playwright-core'
import { serve } from './browser.ts'

const kind = process.argv[2] ?? 'firefox', { url, close } = await serve()
process.env.PLAYWRIGHT_SKIP_VALIDATE_HOST_REQUIREMENTS = '1'
mkdirSync('.shots', { recursive: true })
const browser = await (kind === 'webkit' ? webkit : firefox).launch({ timeout: 30000, headless: !process.env.DISPLAY, ...(kind === 'firefox' ? { firefoxUserPrefs: { 'webgl.force-enabled': true, 'media.volume_scale': '0' } } : {}) })
const page = await browser.newPage({ viewport: { width: 1366, height: 768 } }), notes = new Set<string>()
page.on('pageerror', (e) => notes.add('Ошибка: ' + e.message))
page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') notes.add(m.type() + ': ' + m.text().slice(0, 220)) })
let code = 0
try {
  await page.goto(url, { waitUntil: 'load', timeout: 60000 })
  const go = page.getByRole('button', { name: 'Начать игру' }).first()
  await go.waitFor({ state: 'visible', timeout: 60000 })
  await go.click()
  await page.waitForFunction('!!scene.place("treasury")', undefined, { timeout: 60000 })
  await page.waitForTimeout(1500)
  await page.screenshot({ path: `.shots/${kind}-start.png` })
  for (const type of ['roll', 'launch']) { await page.waitForFunction('!game.busy', undefined, { timeout: 20000 }); await page.evaluate(`game.send({ type: "${type}" })`); await page.waitForTimeout(700) }
  await page.evaluate('scene.skip()')
  await page.waitForFunction('!game.busy', undefined, { timeout: 30000 })
  await page.waitForTimeout(800)
  await page.screenshot({ path: `.shots/${kind}-launch.png` })
  console.log(kind, browser.version(), 'после запуска:', await page.evaluate('[game.run.phase, game.run.launch, game.run.gathered].join(" ")'))
} catch (e) { code = 1; console.log('СБОЙ', String(e).split('\n').slice(0, 6).join(' | ')); await page.screenshot({ path: `.shots/${kind}-error.png` }).catch(() => {}) }
console.log(notes.size ? 'замечания:\n  ' + [...notes].slice(0, 10).join('\n  ') : 'ошибок нет')
await browser.close(); await close()
process.exit(code)
