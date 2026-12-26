// Игрок быстрее моделей: жмёт «Начать игру» и «Продолжить забег», пока город ещё едет. Потом сбой сети и её возвращение.
//   npm run shot -- --steps tools/steps/scene-early.ts --wait 0
import type { Page } from 'playwright-core'

interface State { phase?: string; busy: boolean; city: boolean; die: boolean; failed: boolean; gathered?: number }

export default async (page: Page, shot: (name: string) => Promise<void>) => {
  // Страницу перезагружаем посреди загрузки: оборванные запросы здесь не ошибка.
  page.removeAllListeners('requestfailed')
  const run = <T>(code: string) => page.evaluate(code) as Promise<T>, pause = (ms: number) => page.waitForTimeout(ms)
  const opened = () => page.waitForFunction('window.opened === true', undefined, { timeout: 30000 })
  const arrived = () => page.waitForFunction('!!window.scene?.place("gate")', undefined, { timeout: 30000 })
  const look = () => run<State>('({ phase: game.run?.phase, busy: game.busy, city: !!scene.place("gate"), die: !!document.querySelector(".waiting"), failed: !!document.querySelector("#boot.bad"), gathered: game.run?.gathered })')
  let bad = 0
  const check = async (what: string, want: Partial<State>) => {
    const s = await look(), good = (Object.keys(want) as (keyof State)[]).every((k) => s[k] === want[k])
    if (!good) bad++
    console.log((good ? 'да ' : 'НЕТ') + ' ' + what.padEnd(40), JSON.stringify(s))
  }
  const start = page.getByRole('button', { name: 'Начать игру' }), again = page.getByRole('button', { name: 'Продолжить забег' })
  const reload = async () => { const t = Date.now(); await page.reload({ waitUntil: 'domcontentloaded' }); await opened(); return ((Date.now() - t) / 1000).toFixed(1) + ' с' }
  /** Модели стоят, пока сценарий не откроет им дорогу: так проверка не зависит от скорости машины. `lost`: сеть их не отдаёт. */
  let lost = false, go = () => {}, road = Promise.resolve()
  const block = () => { road = new Promise<void>((ok) => { go = ok }) }
  await page.route('**/*.glb', async (route) => { if (lost) return route.abort(); await road; await route.continue().catch(() => {}) })
  const travel = { city: false, die: true, failed: false }, here = { city: true, die: false, failed: false }

  await run('localStorage.clear()')
  block()
  console.log('заставка через', await reload())
  await check('заставка, модели в пути', { city: false, die: false })
  await start.click()
  await pause(250); await check('стол пуст, город в пути', { city: false, failed: false }); await shot('early-dark')
  await pause(700); await check('ждём, кубик катится', travel); await shot('early-wait')
  // Пока город едет, лоток уже работает: бросаем и просим запуск. Он дождётся города.
  await page.keyboard.press('Space'); await page.waitForFunction('game.run.phase === "tray" && !game.busy', undefined, { timeout: 9000 }); await check('бросили кубики', { ...travel, phase: 'tray' })
  await page.keyboard.press('Space'); await pause(250); await check('запуск ждёт города', { ...travel, busy: true })
  go()
  await arrived(); await pause(900); await check('город приехал, запуск идёт', { ...here, busy: true }); await shot('early-arrived')
  await page.waitForFunction('!game.busy', undefined, { timeout: 15000 }); await check('запуск кончился', { ...here, gathered: 40 })

  block()
  console.log('сохранённый забег, заставка через', await reload())
  await again.click(); await pause(1100); await check('«Продолжить забег», город в пути', travel); await shot('early-resume')
  go()
  await arrived(); await pause(900); await check('город приехал', { ...here, gathered: 40 }); await shot('early-resumed')
  const slip = await run<[number, number]>('(() => { const r = document.querySelector(".tally").getBoundingClientRect(), t = scene.place("treasury"); return [Math.round(r.x + r.width / 2), Math.round(t.x + t.w / 2)] })()')
  if (Math.abs(slip[0] - slip[1]) > 40) bad++
  console.log(Math.abs(slip[0] - slip[1]) > 40 ? 'НЕТ' : 'да ', 'бирка счёта встала над казной:', slip.join(' и '))

  // Дальше сеть рвём нарочно, поэтому жалобы страницы тоже не считаем.
  page.removeAllListeners('console')
  lost = true
  await reload(); await pause(1800); await check('сеть пропала, в меню это не мешает', { city: false, die: false, failed: false })
  lost = false
  await again.click(); await arrived(); await check('сеть вернулась до начала игры', here)
  lost = true
  await reload(); await again.click(); const t = Date.now()
  await page.waitForSelector('#boot.bad', { timeout: 9000 }); console.log('экран сбоя через', ((Date.now() - t) / 1000).toFixed(1), 'с:', await page.locator('#boot p').textContent())
  await pause(700); await check('город ждут, а сети нет', { city: false, failed: true }); await shot('early-failed')
  if (!(await page.locator('#boot button').isVisible())) { bad++; console.log('НЕТ кнопки «Обновить страницу»') }
  if (bad) throw new Error(`Не сошлось: ${bad}`)
}
