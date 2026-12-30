// Стол после «Продолжить»: имя комбинации стоит в рамке доски, а полоса пути не достаёт до амулетов. TALL=1 холм, пятый раунд.
import type { Page } from 'playwright-core'
export default async (p: Page, shot: (name: string) => Promise<void>) => {
  const run = <T = unknown>(code: string) => p.evaluate(code) as Promise<T>, pause = (ms: number) => p.waitForTimeout(ms), ready = () => p.waitForFunction('window.ready === true && !!window.ui', undefined, { timeout: 30000 })
  const box = () => p.evaluate(() => { const at = (q: string) => { const r = document.querySelector(q)!.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right)] as const }, n = at('.score-combo'), s = at('.score'), way = at('.path'), rail = at('.hooks'); return { имя: document.querySelector<HTMLElement>('.score-combo')!.innerText, слева: n[0] - s[0], справа: s[1] - n[1], путь: way, амулеты: rail, просвет: rail[0] - way[1], палаток: document.querySelectorAll('.path .sp, .path .glyph').length } })
  const tall = !!process.env.TALL, land = tall ? 'hill' : 'river'
  await ready(); await run(`localStorage.setItem('kosti.settings', JSON.stringify({ speed: 2, music: 0, sfx: 0, hints: false, calm: false })); localStorage.setItem('kosti.profile', JSON.stringify({ v: 2, data: { ...game.profile, runs: 5, wins: { suburb: 0, river: 0 }, lit: ['lampSquare', 'riverGate', 'hillGate', 'changers'], lessons: ['throw','house','bend','cards','order','copy','shop'], hints: ['news:town','news:guilds','news:oldCity','news:gifts','news:trial','gift:smith','gift:mirror'] } }))`); await p.reload(); await ready()
  await run(`game.startRun({ land: '${land}', step: 0, guilds: ['smith', 'mirror'], seed: 'ширина' })`); await pause(500)
  for (let i = 0; i < 9 && await run('game.run.rewards.length > 0 || !!game.run.offers'); i++) { await run('game.run.rewards.length ? game.send({ type: "takeReward", option: 0 }) || game.send({ type: "takeReward" }) : game.send({ type: "skipOffer" })'); await pause(120) }
  await run('game.send({ type: "roll" })'); await pause(900)
  const more = tall ? "round: 5, tribute: 23800, gathered: 12345, trials: ['auditor'], usedCombos: ['eight']" : "trials: ['auditor'], usedCombos: ['eight']"
  await run(`(() => { const r = game.run, die = r.dice[0], dice = Array.from({ length: 8 }, (_, i) => ({ ...die, id: 900 + i })), box = JSON.parse(localStorage.getItem('kosti.run')); localStorage.setItem('kosti.run', JSON.stringify({ ...box, data: { ...r, dice, tray: dice.map((d) => ({ ...r.tray[0], die: d.id, face: 5 })), ${more} } })) })()`); await p.reload(); await ready()
  const say = async (when: string) => { const b = await box(); console.log(b.слева >= 8 && b.справа >= 8 ? 'да ' : 'НЕТ', when, JSON.stringify(b)) }
  await p.getByRole('button', { name: 'Продолжить' }).first().click(); await pause(1500); await say('после «Продолжить»'); await shot(`fit-${land}`)
  await p.getByRole('button', { name: 'Меню' }).first().click(); await pause(400); await p.getByRole('button', { name: 'Главное меню' }).click(); await pause(800); await p.getByRole('button', { name: 'Старый город' }).click(); await pause(900); await p.getByRole('button', { name: 'Продолжить' }).click(); await pause(1300); await say('после старого города')
  await run('dispatchEvent(new Event("resize"))'); await pause(400); await say('после пересчёта')
}
