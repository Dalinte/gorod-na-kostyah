// Снимки интерфейса за одну сборку: UI="tray build shop@1366x768" npm run shot -- --steps tools/steps/ui-shots.ts --wait 0
// Имя состояния это ?mock=…, после двоеточия идёт действие из списка ниже: "tray:board", после @ размер окна.
import type { Page } from 'playwright-core'
import { AMULETS, BUILDINGS, DICE, PIECES } from '../../src/content/index.ts'

const ACTS: Record<string, (p: Page) => Promise<void>> = {
  board: async (p) => { await p.keyboard.press('Tab') },
  pick: async (p) => { for (const i of [2, 4]) await p.locator('.seat').nth(i).click() },
  hover: async (p) => { await p.locator('.seat').nth(1).hover() },
  drag: async (p) => { const b = (await p.locator('.seat').nth(4).boundingBox())!; await p.mouse.move(b.x + b.width / 2, b.y + 110); await p.mouse.down(); await p.mouse.move(b.x - 160, b.y + 95, { steps: 12 }) },
  roll: async (p) => { await p.keyboard.press('Space'); await p.waitForTimeout(330) },
  card: async (p) => { await p.locator('.card').first().hover() },
  take: async (p) => { await p.locator('.card').first().click() },
  launch: async (p) => { await p.keyboard.press('Space'); await p.waitForTimeout(2600) },
  amulet: async (p) => { await p.locator('.charm').nth(1).hover() },
  sell: async (p) => { await p.locator('.charm').nth(1).click() },
  esc: async (p) => { await p.keyboard.press('Escape') },
  // Профиль посередине игры: часть домов горит, свечей хватает не на всё.
  city: async (p) => { await p.evaluate(() => { const g = (window as unknown as { game: { profile: object; setProfile(x: object): void; leaveRun(): void } }).game; g.setProfile({ ...g.profile, runs: 6, tutorial: 'done', candles: 7, wins: { suburb: 1 }, lit: ['lampSquare', 'riverGate', 'cheatHouse', 'boneCarver', 'jeweller', 'smithLoft', 'treasurer', 'signWorkshop'], seen: ['forge', 'market', 'mill', 'hammer', 'bakery', 'mirrorshop', 'coalyard', 'quench', 'tavern', 'den', 'bone', 'gold', 'jade', 'mirror', 'horseshoe', 'purse', 'ramp'] }); g.leaveRun() }); await p.waitForTimeout(900) },
  // Подменяет прогноз: краски, огонь, застрявший и оставшийся кубик разом, чтобы проверить тесноту бирок.
  paints: async (p) => { await p.evaluate(() => { const g = (window as unknown as { game: { forecast(): { runners: object[]; events: object[] } | null; emit(e: string, v: unknown): void } }).game, real = g.forecast.bind(g); g.forecast = () => { const f = real(); return f && { ...f, runners: f.runners.map((r, i) => ({ ...r, paints: [['red'], ['red', 'blue'], ['red', 'blue', 'yellow'], [], ['yellow']][i % 5], burns: i === 2 || i === 3, points: 1240 + i * 977, fate: i === 5 ? 'left' : i === 6 ? 'stalled' : (r as { fate: string }).fate })), events: [...f.events, { t: 999, e: 'paintSet', color: 'red', runners: [0, 1, 2], add: 2, mult: 9 }] } }; g.emit('busy', false) }) },
  // Запуск замирает на первом шаге подсчёта, который сделал амулет: видно, как он вздрагивает.
  jolt: async (p) => {
    await p.evaluate(() => { const w = window as unknown as { game: { on(e: string, f: (v: { event: { e: string; source?: { by: string } } }) => void): void; pause(on: boolean): void }; frozen?: boolean }; w.game.on('beat', ({ event }) => { if (w.frozen || event.e !== 'scoreStep' || event.source?.by !== 'amulet') return; w.frozen = true; setTimeout(() => { for (const a of document.querySelector('.charm.jolt .sp')?.getAnimations() ?? []) { a.pause(); a.currentTime = 165 } w.game.pause(true) }, 30) }) })
    await p.keyboard.press('KeyF'); await p.keyboard.press('KeyF'); await p.keyboard.press('Space'); await p.waitForFunction('window.frozen', undefined, { timeout: 25000 })
  },
  // Справочник, в котором открыто всё: «tray:city:seen:codex:dice».
  seen: async (p) => { await p.evaluate((seen) => { const g = (window as unknown as { game: { profile: object; setProfile(x: object): void } }).game; g.setProfile({ ...g.profile, seen }) }, [...AMULETS, ...BUILDINGS, ...DICE, ...PIECES].map((x) => x.id)) },
  dice: async (p) => { await p.getByRole('tab', { name: 'Кубики' }).click() },
  charms: async (p) => { await p.getByRole('tab', { name: 'Амулеты' }).click() },
  // Испытание «Туман»: прогноза не должно быть ни в лотке, ни на счётах, ни на весах.
  fog: async (p) => { await p.evaluate(() => { const g = (window as unknown as { game: { run: object; emit(e: string, v: unknown): void } }).game; g.run = { ...g.run, trials: ['fog'] }; g.emit('state', { run: g.run, events: [] }) }) },
  light: async (p) => { await p.locator('.home.open:not(.poor)').first().click(); await p.locator('.slip .plate').click(); await p.waitForTimeout(500) },
  house: async (p) => { await p.locator('.home.open').first().click() },
  setup: async (p) => { await p.getByRole('button', { name: 'Собраться в забег' }).click() },
  codex: async (p) => { await p.getByRole('button', { name: 'Справочник' }).first().click() },
  settings: async (p) => { await p.getByRole('button', { name: 'Настройки' }).first().click() },
  architect: async (p) => { await p.locator('.smith').nth(0).click() },
  engraver: async (p) => { await p.locator('.smith').nth(1).click() },
  buyer: async (p) => { await p.locator('.smith').nth(5).click() },
}

/** Снимки идут в три вкладки одного браузера: сборка одна, а ждать втрое меньше. */
export default async function (first: Page, _shot: (name: string) => Promise<void>) {
  const base = new URL(first.url()).origin, queue = (process.env.UI ?? 'tray build start').split(/\s+/).filter(Boolean), problems = new Set<string>()
  const work = async (page: Page) => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const [state, size = '1920x1080'] = item.split('@') as [string, string?], [mock, ...acts] = state.split(':') as [string, ...string[]]
      const [width, height] = size.split('x').map(Number) as [number, number]
      await page.setViewportSize({ width, height })
      // real-shop открывает настоящее состояние из tests/fixtures/states.json, launch-rich настоящую запись запуска.
      await page.goto(`${base}/${mock === 'title' ? '' : mock.startsWith('real-') ? `?state=${mock.slice(5)}` : mock.startsWith('launch-') ? `?fixture=${mock}` : `?mock=${mock}`}`)
      await page.waitForFunction('window.ready === true', undefined, { timeout: 20000 })
      await page.waitForTimeout(700)
      for (const act of acts) {
        const run = ACTS[act]
        if (run) await run(page)
        else await page.evaluate((name) => (window as unknown as { shotAct?: (n: string) => void }).shotAct?.(name), act)
        await page.waitForTimeout(act === 'roll' ? 0 : 450)
      }
      // Портреты кубиков снимаются после загрузки: ждём, пока проявятся все, что на экране.
      await page.waitForFunction(() => !document.querySelector('.fig-die.wait'), undefined, { timeout: 9000 }).catch(() => problems.add(`${item}: портреты кубиков не готовы`))
      await page.waitForTimeout(220)
      const path = `.shots/ui-${[mock, ...acts].join('-')}${size === '1920x1080' ? '' : size === '1366x768' ? '-1366' : `-${size}`}.png`
      await page.screenshot({ path })
      console.log(path)
      await page.mouse.up()
    }
  }
  const more = await Promise.all(Array.from({ length: Math.min(2, queue.length - 1) }, () => first.context().browser()!.newPage()))
  for (const page of more) {
    page.on('pageerror', (e) => problems.add('Ошибка: ' + e.message))
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.add(m.type() + ': ' + m.text()) })
    page.on('response', (r) => { if (r.status() >= 400) problems.add(r.status() + ': ' + r.url()) })
  }
  await Promise.all([first, ...more].map(work))
  if (problems.size) console.log('Замечания вкладок:\n' + [...problems].join('\n'))
}
