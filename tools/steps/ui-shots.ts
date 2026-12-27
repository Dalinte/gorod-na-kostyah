// Снимки стола и экранов вокруг: UI="tray crowd news@1366x768" npm run quick -- --steps tools/steps/ui-shots.ts --wait 0
// Имя берётся из списка ниже, размер после @. Имени нет в списке: это состояние из tests/fixtures/states.json. OUT меняет папку.
import { mkdirSync } from 'node:fs'
import type { Page } from 'playwright-core'
import { LESSONS, NEWS } from '../../src/content/index.ts'

type Game = { run: Record<string, unknown> | null; profile: object; setProfile(x: object): void; emit(e: string, v: unknown): void; startLesson(id: string): void; startRun(s: object): void }
interface Tools { open(query: string): Promise<void>; patch(more: string): Promise<void>; lesson(id: string): Promise<void>; profile(more: object): Promise<void>; free(): Promise<unknown>; snap(more?: string): Promise<void> }
const DONE = { hints: NEWS.map((n) => `news:${n.id}`), lessons: LESSONS.map((l) => l.id), runs: 3 }

/** Миг, когда рука подсказки нажимает или ведёт. */
const press = (p: Page, step = 'press') => p.waitForFunction((s) => document.querySelector<HTMLElement>('.guide-hand')?.dataset.step === s, step, { timeout: 8000 })

const SHOTS: Record<string, (p: Page, t: Tools) => Promise<void>> = {
  // ───────── Лоток и формула ─────────
  simple: async (_, t) => { await t.open('?fixture=launch-simple'); await t.snap() },
  // Копия в лотке: урок, где дом стоит у ворот, и полный лоток.
  copy: async (p, t) => { await t.lesson('copy'); await p.evaluate(() => { const g = (window as unknown as { game: { send(c: object): boolean } }).game; g.send({ type: 'take', offer: 0, at: [1, 1] }) }); await p.waitForTimeout(900); await p.keyboard.press('Space'); await t.free(); await p.waitForTimeout(900); await t.snap() },
  crowd: async (_, t) => { await t.open('?fixture=launch-crowd'); await t.snap() },
  rich: async (_, t) => { await t.open('?fixture=launch-rich'); await t.snap() },
  wave2: async (_, t) => { await t.open('?fixture=launch-wave2'); await t.snap() },
  pick: async (p, t) => { await t.open('?state=tray'); for (const i of [1, 3]) await p.locator('.seat').nth(i).click(); await p.waitForTimeout(400); await t.snap() },
  marks: async (_, t) => { await t.open('?fixture=launch-rich'); await t.patch("{ amulets: [{ id: 'whistle', charge: 0 }, { id: 'needle', charge: 0 }, { id: 'horseshoe', charge: 0 }] }"); await t.snap() },
  fog: async (_, t) => { await t.open('?state=tray'); await t.patch("{ trials: ['fog'] }"); await t.snap() },
  short: async (_, t) => { await t.open('?fixture=launch-simple'); await t.patch('{ extraRules: { range: -3 } }'); await t.snap() },
  cherries: async (p, t) => { await t.open('?fixture=launch-simple'); await t.patch("{ unlocked: ['lampSquare'], amulets: [{ id: 'cherries', charge: 0 }], comboLevels: { four: 1 }, tray: r.tray.map((x, i) => ({ ...x, face: [5, 5, 5, 2, 1][i] })) }"); await p.locator('.dock .combo-row').first().hover(); await p.waitForTimeout(600); await t.snap() },
  // Из чего сложилось число над кубиком и над копией; пара, за которую не платят.
  parts: async (p, t) => { await t.open('?fixture=launch-simple'); await t.patch("{ board: { ...r.board, buildings: [...r.board.buildings, { id: 99, def: 'mirrorshop', cell: [1, 1], level: 1, counters: [] }] } }"); await p.locator('.seat .tag').first().hover(); await p.waitForTimeout(600); await t.snap(); await p.mouse.move(700, 300); await p.locator('.twin.on').hover(); await p.waitForTimeout(600); await t.snap('copy') },
  pair: async (_, t) => { await t.open('?fixture=launch-simple'); await t.patch('{ tray: r.tray.map((x, i) => ({ ...x, face: [5, 5, 3, 3, 0][i] })) }'); await t.snap() },
  numbers: async (_, t) => { await t.open('?fixture=launch-crowd'); await t.patch("{ land: 'hill', round: 7, tribute: 510000, gathered: 86400, comboLevels: { seven: 2 }, nextTrials: ['auditor'] }"); await t.snap() },
  // ───────── Полоса пути ─────────
  nine: async (_, t) => { await t.open('?state=build'); await t.patch("{ land: 'hill', round: 4, launch: 2, launchesLeft: 2, gathered: 9400, tribute: 22000, offers: null, picksLeft: 0, trials: [] }"); await t.snap() },
  launch: async (p, t) => { await t.open('?state=tray'); await p.keyboard.press('Space'); await p.waitForTimeout(2100); await t.snap() },
  scroll: async (p, t) => { await t.open('?fixture=launch-rich'); await p.keyboard.press('Space'); await p.waitForTimeout(300); await p.keyboard.press('Space'); await t.free(); await p.waitForTimeout(700); await p.locator('button.path-turn').last().hover(); await p.waitForTimeout(900); await t.snap() },
  spare: async (_, t) => { await t.open('?state=build'); await t.patch('{ gathered: r.tribute + 40, launch: 1, launchesLeft: 2, picksLeft: 1 }'); await t.snap() },
  round: async (_, t) => { await t.open('?state=build'); await t.patch('{ gathered: 0, launch: 1, launchesLeft: 3, picksLeft: 0 }'); await t.snap() },
  goal: async (p, t) => { await t.open('?state=build'); await t.patch('{ offers: null, picksLeft: 0 }'); await p.keyboard.press('Space'); await p.waitForTimeout(430); await t.snap(); await p.waitForTimeout(1500); await t.snap('shop') },
  // Последний ход, прогноза мало: под целью стоит, сколько не хватает.
  lack: async (p, t) => { await t.open('?state=tray'); await t.patch('{ launch: 3, launchesLeft: 1, gathered: 700, tribute: g.forecast().total + 1940 }'); await p.locator('.path-goal').hover(); await p.waitForTimeout(500); await t.snap() },
  // ───────── Карты ─────────
  // Рядом новый дом, улучшение и обычная карта.
  grow: async (p, t) => { await t.open('?state=build'); await t.patch("{ offers: [{ kind: 'building', def: 'belfry', level: 1, fresh: true }, { kind: 'building', def: r.board.buildings.find((b) => b.level < 3).def, level: 1 }, { kind: 'building', def: 'bakery', level: 1 }] }"); await p.waitForTimeout(700); await t.snap(); await p.locator('.card').nth(1).hover(); await p.waitForTimeout(1500); await t.snap('tip') },
  // ───────── Уроки и «Новое» ─────────
  first: async (p, t) => { await t.lesson('throw'); await p.keyboard.press('Space'); await t.free(); await p.waitForTimeout(900); await press(p); await t.snap() },
  bend: async (p, t) => { await t.lesson('bend'); await p.waitForTimeout(1500); await press(p, 'move'); await p.waitForTimeout(500); await t.snap() },
  card: async (p, t) => { await t.lesson('house'); await p.waitForTimeout(1200); await press(p); await t.snap() },
  desk: async (p, t) => { await t.lesson('shop'); await p.waitForTimeout(900); await t.snap(); await p.evaluate(() => { const g = (window as unknown as { game: Game }).game, r = g.run as { tribute: number }; g.run = { ...g.run, gathered: r.tribute, launch: 2, launchesLeft: 2, offers: null, picksLeft: 0, stats: { ...(g.run!.stats as object), launches: 1 } }; g.emit('state', { run: g.run, events: [] }) }); await p.waitForTimeout(500); await p.keyboard.press('Space'); await p.locator('.shop.on').waitFor(); await press(p); await t.snap('shop') },
  last: async (p, t) => { await t.lesson('shop'); await t.patch("{ phase: 'won', round: 2, launch: 2, launchesLeft: 2, gathered: r.tribute + 300, offers: null, picksLeft: 0 }"); await p.waitForTimeout(1600); await t.snap() },
  won: async (p, t) => { await t.lesson('throw'); await t.patch('{ tribute: 15 }'); await p.keyboard.press('Space'); await t.free(); await p.keyboard.press('Space'); await p.waitForTimeout(250); await p.keyboard.press('Space'); await t.free(); await p.locator('.lesson-end.on').waitFor(); await p.waitForTimeout(2300); await t.snap() },
  lost: async (p, t) => { await t.lesson('bend'); await t.patch('{ launchesLeft: 1, launch: 3 }'); await p.keyboard.press('Space'); await t.free(); await p.keyboard.press('Space'); await p.waitForTimeout(250); await p.keyboard.press('Space'); await t.free(); await p.locator('.lesson-end.on').waitFor(); await p.waitForTimeout(2300); await t.snap() },
  news: async (p, t) => { await t.open('?state=tray'); await p.evaluate((news) => { void (window as unknown as { ui?: { announce(n: unknown): Promise<void> } }).ui?.announce(news) }, NEWS.find((n) => n.id === 'copy')!); await p.waitForTimeout(3600); await t.snap() },
  guilds: async (p, t) => { await t.open('?state=tray'); await p.evaluate((news) => { void (window as unknown as { ui?: { announce(n: unknown): Promise<void> } }).ui?.announce(news) }, NEWS.find((n) => n.id === 'guilds')!); await p.waitForTimeout(900); await t.snap() },
  coins: async (p, t) => { await t.open('?state=tray'); await p.evaluate((news) => { void (window as unknown as { ui?: { announce(n: unknown): Promise<void> } }).ui?.announce(news) }, NEWS.find((n) => n.id === 'coins')!); await p.waitForTimeout(1700); await t.snap() },
  // Первая секунда карточки: оба итога уже видны, кубики ещё стоят.
  second: async (p, t) => { await t.open('?state=tray'); await p.evaluate((news) => { void (window as unknown as { ui?: { announce(n: unknown): Promise<void> } }).ui?.announce(news) }, NEWS.find((n) => n.id === 'bend')!); await p.waitForTimeout(900); await t.snap() },
  unique: async (p, t) => { await t.open('?state=build'); await t.patch("{ offers: [{ kind: 'building', def: 'engraver', level: 1, fresh: true }, { kind: 'building', def: 'hammer', level: 1 }, { kind: 'building', def: 'crooked', level: 1 }] }"); await p.locator('.card').first().hover(); await p.waitForTimeout(1500); await t.snap() },
  // ───────── Лавка и награды ─────────
  shop: async (p, t) => { await t.open('?state=build'); await t.patch("{ offers: null, picksLeft: 0, gathered: r.tribute + 10, launch: 2, launchesLeft: 2, coins: 30, amulets: [{ id: 'cherries', charge: 0 }, { id: 'luckyCoin', charge: 0 }] }"); await p.keyboard.press('Space'); await p.locator('.shop.on').waitFor(); await t.patch("{ shop: { ...r.shop, items: r.shop.items.map((x) => x.kind === 'decree' ? { ...x, combo: 'three' } : x) } }"); await p.locator('.ware').last().click(); await p.waitForTimeout(700); await p.mouse.move(700, 620); await t.snap() },
  upgrade: async (p, t) => { await t.open('?state=shop'); await t.patch("{ rewards: [{ kind: 'upgrade' }] }"); await p.waitForTimeout(800); await t.snap() },
  roads: async (p, t) => { await t.open('?state=roads'); await p.waitForTimeout(800); await t.snap() },
  // ───────── Экраны вокруг ─────────
  title: async (_, t) => { await t.open(''); await t.snap() },
  setup: async (p, t) => { await t.open(''); await t.profile({ candles: 7, wins: { suburb: 2 }, lit: ['lampSquare', 'riverGate', 'cheatHouse', 'roadHouse'] }); await p.getByRole('button', { name: 'Играть' }).click(); await p.waitForTimeout(1400); await t.snap() },
  city: async (p, t) => { await t.open(''); await t.profile({ candles: 5, wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate', 'cheatHouse', 'jeweller'] }); await p.getByRole('button', { name: 'Старый город' }).click(); await p.waitForTimeout(900); await p.locator('.home.open:not(.poor)').first().click(); await p.waitForTimeout(500); await t.snap() },
  gains: async (p, t) => {
    await t.open(''); await t.profile({ candles: 16, wins: { suburb: 0 }, lit: ['lampSquare', 'riverGate'] }); await p.getByRole('button', { name: 'Старый город' }).click(); await p.waitForTimeout(900)
    for (const name of ['Дом шулеров', 'Ювелир', 'Костерезная', 'Мастерская дорог', 'Дом казначея', 'Кузнечный чердак']) { await p.mouse.move(20, 540); await p.waitForTimeout(250); await p.locator(`.home[aria-label^="${name}"]`).hover(); await p.waitForTimeout(500); await t.snap(name.split(' ').at(-1)!.toLowerCase()) }
    await p.locator('.home[aria-label^="Ювелир"]').click(); await p.waitForTimeout(500); await t.snap('open')
  },
  // Проигранный раунд: пример перестановки в совете и две двери.
  again: async (p, t) => {
    await t.open('?fixture=launch-simple'); await t.patch("{ board: { ...r.board, buildings: [{ id: 99, def: 'twinhouse', cell: [3, 2], level: 3, counters: [] }] } }")
    await t.patch("{ tray: r.tray.map((x, i) => ({ ...x, face: [5, 2, 5, 0, 5][i] })), launch: 3, launchesLeft: 1, gathered: 460, tribute: 640, start: { ...r, phase: 'build', tray: [], launch: 1, launchesLeft: 3, gathered: 0 } }")
    await p.keyboard.press('Space'); await p.waitForTimeout(350); await p.keyboard.press('Space'); await t.free(); await p.waitForTimeout(1900); await p.keyboard.press('Space'); await p.waitForTimeout(1600); await t.snap()
  },
  codex: async (p, t) => { await t.open('?state=build'); await p.evaluate(() => { const g = (window as unknown as { game: Game }).game; g.setProfile({ ...g.profile, runs: 1, seen: ['forge', 'furnace', 'hammer', 'mirrorshop', 'twinhouse', 'gallery', 'bakery', 'mill', 'garden', 'school', 'bone', 'gold', 'horseshoe', 'cherries', 'collector', 'ramp'] }) }); await p.keyboard.press('Escape'); await p.waitForTimeout(300); await p.getByRole('button', { name: 'Справочник' }).click(); await p.waitForTimeout(1000); await t.snap() },
  options: async (p, t) => { await t.open('?state=tray'); await p.keyboard.press('Escape'); await p.waitForTimeout(400); await p.getByRole('button', { name: 'Настройки' }).click(); await p.waitForTimeout(600); await t.snap() },
  end: async (p, t) => { await t.open('?state=won'); await p.waitForTimeout(3300); await t.snap('won'); await t.open('?state=lost'); await p.waitForTimeout(3300); await t.snap('lost') },
  menu: async (p, t) => { await t.open('?state=tray'); await p.keyboard.press('Tab'); await p.waitForTimeout(500); await t.snap('board'); await p.keyboard.press('Tab'); await p.waitForTimeout(350); await p.keyboard.press('Escape'); await p.waitForTimeout(500); await t.snap('pause') },
}

/** Снимки идут в две вкладки одного браузера: сборка одна, а ждать вдвое меньше. */
export default async function (first: Page) {
  const base = new URL(first.url()).origin, out = process.env.OUT ?? '.shots', queue = (process.env.UI ?? 'simple crowd build').split(/\s+/).filter(Boolean), problems = new Set<string>()
  mkdirSync(out, { recursive: true })
  const work = async (p: Page) => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      const [name, size = '1920x1080'] = item.split('@') as [string, string?], [width, height] = size.split('x').map(Number) as [number, number]
      const t: Tools = {
        async open(query) { await p.goto(`${base}/${query}`, { timeout: 30000 }); await p.waitForFunction('window.ready === true', undefined, { timeout: 25000 }); await p.waitForTimeout(550) },
        async patch(more) { await p.evaluate(`(() => { const g = window.game, r = g.run; g.run = { ...r, ...(${more}) }; g.emit('state', { run: g.run, events: [] }) })()`); await p.waitForTimeout(450) },
        async lesson(id) { await t.open(''); await p.evaluate(([lesson, hints]) => { const g = (window as unknown as { game: Game }).game; g.setProfile({ ...g.profile, hints }); g.startLesson(lesson as string) }, [id, DONE.hints] as const); await p.waitForTimeout(750) },
        async profile(more) { await p.evaluate((x) => { const g = (window as unknown as { game: Game }).game; g.run = null; g.setProfile({ ...g.profile, ...x }); g.emit('state', { run: null, events: [] }) }, { ...DONE, ...more }); await p.waitForTimeout(250) },
        free: () => p.waitForFunction('!window.game.busy', undefined, { timeout: 12000 }),
        async snap(more) {
          // Портреты кубиков снимаются после загрузки: ждём, пока проявятся все, что на экране.
          await p.waitForFunction(() => !document.querySelector('.fig-die.wait'), undefined, { timeout: 6000 }).catch(() => problems.add(`${item}: портреты кубиков не готовы`))
          const path = `${out}/ui-${name}${more ? `-${more}` : ''}${size === '1920x1080' ? '' : `-${width}`}.png`
          await p.screenshot({ path }); console.log(path)
        },
      }
      await p.setViewportSize({ width, height }); await p.mouse.move(width / 2, height * 0.42)
      try { await (SHOTS[name] ?? (async () => { await t.open(`?state=${name}`); await t.snap() }))(p, t) } catch (e) { problems.add(`${item}: ${String(e).split('\n')[0]}`) }
    }
  }
  const more = await Promise.all(Array.from({ length: Math.min(1, queue.length - 1) }, () => first.context().browser()!.newPage()))
  for (const p of more) { p.on('pageerror', (e) => problems.add('Ошибка: ' + e.message)); p.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') problems.add(m.type() + ': ' + m.text()) }) }
  await Promise.all([first, ...more].map(work))
  if (problems.size) console.log('Замечания:\n' + [...problems].join('\n'))
}
