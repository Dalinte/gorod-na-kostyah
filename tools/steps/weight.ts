// Вес и нагрузка готовой сборки. PART=load: сколько ехать до заставки на обычном интернете. PART=rest: что делает игра, пока игрок думает.
//   npm run build && PART=load npm run shot -- --skip-build --steps tools/steps/weight.ts --wait 0
import type { Page } from 'playwright-core'

export default async (page: Page) => {
  const cdp = await page.context().newCDPSession(page), run = <T>(code: string) => page.evaluate(code) as Promise<T>
  const ready = () => page.waitForFunction('window.ready === true', undefined, { timeout: 60000 })
  if ((process.env.PART ?? 'load') === 'load') {
    for (const [name, mbit, latency] of [['обычный интернет, 20 Мбит/с', 20, 40], ['медленный, 4 Мбит/с', 4, 90]] as const) {
      await cdp.send('Network.enable')
      await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
      await cdp.send('Network.emulateNetworkConditions', { offline: false, latency, downloadThroughput: (mbit * 1e6) / 8, uploadThroughput: 1e6 })
      const t = Date.now()
      await page.reload({ waitUntil: 'commit' })
      await page.waitForFunction('document.querySelector("#boot p")', undefined, { timeout: 60000 })
      const first = Date.now() - t
      await ready()
      const files = await run<[string, number][]>('performance.getEntriesByType("resource").map((r) => [r.name.split("/").at(-1), r.encodedBodySize])')
      console.log(`${name}: кубик загрузки через ${(first / 1000).toFixed(1)} с, заставка через ${((Date.now() - t) / 1000).toFixed(1)} с, файлов ${files.length}, ${(files.reduce((a, f) => a + f[1], 0) / 1048576).toFixed(2)} МБ`)
      console.log('  тяжелее всех:', files.sort((a, b) => b[1] - a[1]).slice(0, 6).map(([n, b]) => `${n} ${(b / 1024).toFixed(0)} КБ`).join(', '))
    }
    return
  }
  await ready()
  await run('(() => { window.frames = 0; const r = scene.stage?.renderer ?? scene.parts?.stage?.renderer; const old = r.render.bind(r); r.render = (...a) => { frames++; return old(...a) } })()')
  await cdp.send('Performance.enable')
  const busy = async () => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === 'TaskDuration')!.value
  const watch = async (what: string, seconds: number) => {
    const a = await busy(); await run('frames = 0'); await page.waitForTimeout(seconds * 1000)
    console.log(`${what}: ${((await run<number>('frames')) / seconds).toFixed(1)} кадра в секунду, страница занята ${(((await busy()) - a) / seconds * 100).toFixed(1)}% времени`)
  }
  await watch('заставка, картинки готовятся', 3)
  await page.waitForTimeout(6000)
  await watch('заставка, всё готово', 2)
  await run('game.startRun({ land: "harbor", step: 0, guilds: ["painter", "glass"], tutorial: false, seed: "вес" })')
  await page.getByRole('button', { name: 'Продолжить забег' }).click().catch(() => {})
  await page.waitForTimeout(1500)
  await page.mouse.move(700, 420); await page.mouse.move(705, 424)
  await watch('стройка, мышь только что двигалась', 5)
  await page.waitForTimeout(8000)
  await watch('игрок думает', 5)
  await page.waitForTimeout(44000)
  await watch('минута без мыши', 5)
}
