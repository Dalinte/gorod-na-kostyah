// Первый забег глазами новичка: настоящие нажатия, кадр после каждого шага. npm run shot -- --steps tools/steps/first-run.ts --wait 1500
import type { Page } from 'playwright-core'
export default async (page: Page, shot: (name: string) => Promise<void>) => {
  const run = (code: string) => page.evaluate(code), idle = () => page.waitForFunction('!game.busy', undefined, { timeout: 20000 })
  let n = 0
  const step = async (note: string) => {
    n++
    const hint = await page.locator('.hint.on p').textContent().catch(() => null)
    console.log(`${n}. ${note} | подсказка: ${hint ?? '—'} | ${await run('JSON.stringify([game.run?.phase, "раунд " + game.run?.round, "запуск " + game.run?.launch, "собрано " + game.run?.gathered + " из " + game.run?.tribute, "зданий " + game.run?.board.buildings.length])')}`)
    await shot('first-' + String(n).padStart(2, '0'))
  }
  const ok = async () => { const b = page.locator('.hint.on .hint-ok'); if (await b.count()) { await b.click(); await page.waitForTimeout(500) } }
  const cell = async (x: number, y: number, dy = 0) => {
    const p = (await run(`(() => { const p = scene.place({ cell: [${x}, ${y}] }); return [p.x + p.w / 2, p.y + p.h + ${dy}] })()`)) as [number, number]
    await page.mouse.move(p[0], p[1], { steps: 5 }); await page.waitForTimeout(250)
  }
  await page.getByRole('button', { name: 'Начать игру' }).click()
  await page.waitForTimeout(1500); await step('начали')
  await page.keyboard.press('Space'); await page.waitForTimeout(1500); await step('бросили')
  for (const i of [2, 3, 4]) await page.locator('.seat').nth(i).click()
  await page.keyboard.press('r'); await page.waitForTimeout(1500); await step('перебросили')
  await page.keyboard.press('Space'); await page.waitForTimeout(400); await idle(); await page.waitForTimeout(700); await step('запустили')
  await ok(); await ok(); await page.waitForTimeout(300); await step('закрыли подсказки')
  await page.locator('.card').first().click(); await page.waitForTimeout(300)
  await cell(3, 2, 10); await step('Кузница над улицей')
  await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(1100); await step('поставили')
  await page.keyboard.press('Space'); await page.waitForTimeout(1500); await page.keyboard.press('Space'); await page.waitForTimeout(400); await idle(); await page.waitForTimeout(700); await step('второй запуск')
}
