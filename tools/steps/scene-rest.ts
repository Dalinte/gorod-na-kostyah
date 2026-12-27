// Покой: город на столе, меню, спокойная картинка. Сколько кадров рисуется в каждом случае.
import type { Page } from 'playwright-core'
export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const base = new URL(page.url()).origin
  const open = async (query: string) => { await page.goto(`${base}/${query}`); await page.waitForFunction('window.ready === true && scene.parts.labels.glyphs.size > 0', undefined, { timeout: 30000 }); await page.waitForTimeout(900) }
  const rate = async (what: string) => console.log(what.padEnd(34), await page.evaluate(`new Promise((done) => { let n = 0; const hook = () => n++; scene.stage.afterRender.add(hook); setTimeout(() => { scene.stage.afterRender.delete(hook); done(n / 1.5) }, 1500) })`), 'кадров в секунду')
  await open('?state=build')
  await page.waitForTimeout(1500)
  await shot('rest-build')
  await rate('стройка, окно активно')
  await open('?state=tray')
  await shot('rest-tray')
  await page.evaluate('window.dispatchEvent(new Event("blur")); document.hasFocus = () => false; window.dispatchEvent(new Event("blur"))')
  await rate('окно потеряло фокус')
  // Спокойная картинка: ход проходит целиком, а в покое сцена не рисует ничего.
  await page.evaluate('localStorage.setItem("kosti.settings", JSON.stringify({ calm: true }))')
  await open('?fixture=launch-rich')
  console.log('спокойный ход, с:', await page.evaluate(`new Promise((done) => { const t = performance.now(); game.on('busy', (on) => { if (!on) done(((performance.now() - t) / 1000).toFixed(2)) }); game.send({ type: 'launch' }) })`))
  await shot('rest-calm')
  await page.waitForTimeout(3800)
  await rate('спокойная картинка в покое')
  await page.evaluate('localStorage.removeItem("kosti.settings")')
  await open('')
  await rate('заставка поверх стола')
  await page.evaluate('document.querySelectorAll(".place-screen").forEach(e => e.style.opacity = 0)')
  await page.waitForTimeout(400)
  await page.evaluate('scene.stage.renderNow()')
  await shot('rest-menu')
}
