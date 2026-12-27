// Слабая видеокарта: кадры долго длиннее 20 мс, и чёткость сцены плавно идёт до 0,7. Помеха ушла, чёткость возвращается.
//   npm run quick -- --query "?fixture=launch-simple" --steps tools/steps/scene-sharp.ts --wait 0
import type { Page } from 'playwright-core'

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  await page.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  const log = await page.evaluate(() => {
    const s = (window as unknown as { scene: { stage: { manual: boolean; weigh(real: number): void; ratio: number; lame: boolean; retry: number; canvas: HTMLCanvasElement; renderNow(): void } } }).scene.stage, out: string[] = []
    s.manual = true
    const run = (real: number, frames: number) => { const seen = [s.ratio]; for (let i = 0; i < frames; i++) { s.weigh(real); if (seen.at(-1) !== s.ratio) seen.push(s.ratio) } return seen.map((r) => r.toFixed(2)).join(' → ') }
    out.push('ровные 16,7 мс: ' + run(1 / 60, 600))
    out.push('долгие 28 мс: ' + run(0.028, 600) + `, холст ${s.canvas.width}×${s.canvas.height}, тени через кадр: ${s.lame}`)
    out.push('снова 16,7 мс сразу: ' + run(1 / 60, 600))
    s.retry = 0
    out.push('снова 16,7 мс позже: ' + run(1 / 60, 600))
    s.retry = 0
    run(1 / 60, 600); s.retry = 0; run(1 / 60, 600)
    out.push(`в конце чёткость ${s.ratio.toFixed(2)}`)
    run(0.028, 600); s.renderNow()
    return out
  })
  for (const line of log) console.log(line)
  await page.waitForTimeout(100); await shot('sharp-low')
  if (!/→ 0\.70, холст 1344×756/.test(log[1]!) || log[0] !== 'ровные 16,7 мс: 1.00' || log[2] !== 'снова 16,7 мс сразу: 0.70' || !/^снова 16,7 мс позже: 0\.70 → 0\.8/.test(log[3]!) || log[4] !== 'в конце чёткость 1.00') throw new Error('Чёткость ведёт себя не так')
}
