// Снимки земель за одну сборку: node tools/shot.ts --page models.html --query "?set=_preview_suburb" --steps art/blender/lands_shot.ts
import type { Page } from 'playwright-core'
export default async (page: Page, shot: (name: string) => Promise<void>) => {
  await page.setViewportSize({ width: 2560, height: 1440 })
  for (const set of ['_preview_suburb', '_preview_river', '_preview_hill', 'buildings']) {
    await page.goto(page.url().replace(/\?.*/, '') + `?set=${set}&cols=10&step=1.4`)
    await page.waitForFunction('window.ready === true')
    await page.waitForTimeout(250)
    await shot('pv' + set.replace('_preview', ''))
    console.log(set, await page.title())
  }
}
