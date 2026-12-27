// Чёткость меняется посреди хода: в том же кадре холст обязан быть нарисован, а не стёрт. Раньше экран гас на кадр каждый раз, когда игре становилось тяжело.
//   npm run quick -- --query '?state=tray' --steps tools/steps/scene-blink.ts --wait 0
import type { Page } from 'playwright-core'
export default async (p: Page) => {
  await p.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  const r = await p.evaluate(`(async () => {
    const stage = scene.stage; stage.adaptive = true; const c = document.querySelector('#scene'), gl = c.getContext('webgl2'), out = []
    const px = () => { const b = new Uint8Array(4 * 25); gl.readPixels(Math.floor(c.width * .4), Math.floor(c.height * .5), 5, 5, gl.RGBA, gl.UNSIGNED_BYTE, b); return Math.max(...b.filter((_, i) => i % 4 < 3)) }
    game.send({ type: 'launch' }); await new Promise((ok) => setTimeout(ok, 700))
    for (let i = 0; i < 3 && game.busy; i++) {
      const was = c.width; stage.load = 0.05; stage.measured = 100
      await new Promise((ok) => { let n = 0; const look = () => { if (++n > 90) { out.push([was, 0, 0]); ok(0) } else if (c.width !== was) { out.push([was, c.width, px()]); ok(0) } else requestAnimationFrame(look) }; requestAnimationFrame(look) })
      await new Promise((ok) => setTimeout(ok, 250))
    }
    return out
  })()`)
  for (const [a, b, light] of r as number[][]) console.log(`${a} → ${b}: ${light ? 'нарисован, яркость ' + light : 'СТЁРТ'}`)
}
