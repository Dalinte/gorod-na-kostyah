// Плёнка броска: кадры лотка через каждые 60 мс в одной картинке .shots/ui-film.png. Показывает, как кубики летят и ложатся.
import { writeFileSync } from 'node:fs'
import type { Page } from 'playwright-core'

export default async (p: Page) => {
  await p.goto(new URL(p.url()).origin + '/?state=tray'); await p.waitForFunction('window.ready === true'); await p.waitForTimeout(900)
  await p.evaluate(() => {
    const dice = document.querySelector<HTMLCanvasElement>('.tray-dice')!, w = 480, h = Math.round((w * dice.height) / dice.width), film = document.createElement('canvas')
    film.width = w * 4; film.height = h * 5
    const c = film.getContext('2d')!; c.fillStyle = '#4a121c'; c.fillRect(0, 0, film.width, film.height)
    ;(document.querySelectorAll<HTMLElement>('.seat')[0]!).click()
    document.querySelectorAll<HTMLElement>('.seat').forEach((s, i) => { if (i > 0) s.click() })
    ;(document.querySelector<HTMLElement>('.again')!).click()
    let n = 0, next = performance.now()
    const start = next
    const step = () => {
      if (performance.now() >= next && n < 20) { c.drawImage(dice, (n % 4) * w, Math.floor(n / 4) * h, w, h); c.fillStyle = '#ffd970'; c.font = '20px sans-serif'; c.fillText(`${Math.round(performance.now() - start)} мс`, (n % 4) * w + 8, Math.floor(n / 4) * h + 22); n++; next += 60 }
      if (n < 20) requestAnimationFrame(step); else (window as unknown as { film: string }).film = film.toDataURL('image/png')
    }
    requestAnimationFrame(step)
  })
  await p.waitForFunction('window.film', undefined, { timeout: 15000 })
  writeFileSync('.shots/ui-film.png', Buffer.from((await p.evaluate('window.film') as string).split(',')[1]!, 'base64'))
}
