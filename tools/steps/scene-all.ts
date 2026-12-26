// Несколько сценариев сцены за одну сборку и одно место в очереди: WHAT="hand ride pace rest" npm run shot -- --steps tools/steps/scene-all.ts --wait 0
import type { Page } from 'playwright-core'
export default async (page: Page, shot: (name: string) => Promise<void>) => {
  for (const name of (process.env.WHAT ?? 'hand ride pace rest').split(' ')) {
    const t = performance.now()
    try { await (await import(`./scene-${name}.ts`)).default(page, shot) } catch (e) { console.log(name, 'не прошёл:', String(e).split('\n')[0]) }
    console.log(`— ${name}: ${((performance.now() - t) / 1000).toFixed(0)} с`)
    await page.goto(new URL(page.url()).origin + '/?state=build')
  }
}
