// Живая игра для проверки руками: браузер остаётся открытым, действия приходят по одному, в ответ кадр.
//   /srv/projects/city-builder/tools/heavy node tools/live.ts start     открыть на три минуты (в фоне), сохранение остаётся на следующий раз
//   node tools/live.ts do "click 640 400" "wait 600"                    подействовать и получить кадр .shots/live-NN.png
// Действия: click x y, right x y, move x y, drag x1 y1 x2 y2, key Space, wait мс. stop закрывает игру раньше срока.
import { createServer, request } from 'node:http'
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { open } from './browser.ts'

const PORT = '.shots/live.port', SAVE = '.shots/live-save.json', LIFE = Number(process.env.LIFE ?? 175) * 1000
const [what = 'start', ...acts] = process.argv.slice(2)
mkdirSync('.shots', { recursive: true })

if (what !== 'start') {
  if (!existsSync(PORT)) { console.error('Игра закрыта. Открой её: heavy node tools/live.ts start'); process.exit(1) }
  const req = request({ host: '127.0.0.1', port: Number(readFileSync(PORT, 'utf8')), method: 'POST' }, (res) => { res.setEncoding('utf8'); res.on('data', (d) => process.stdout.write(d)) })
  req.on('error', () => { console.error('Игра уже закрылась. Открой её снова: сохранение на месте'); process.exit(1) })
  req.end(JSON.stringify(what === 'stop' ? ['stop'] : acts))
} else {
  const s = await open({ size: [1366, 768], skipBuild: process.env.BUILD !== '1' })
  // Порт каждый раз новый, а хранилище привязано к адресу: переносим сохранение сами.
  if (existsSync(SAVE)) { await s.page.evaluate(`for (const [k, v] of Object.entries(${readFileSync(SAVE, 'utf8')})) localStorage.setItem(k, v)`); await s.page.reload({ waitUntil: 'load' }) }
  await s.page.waitForFunction('window.ready === true', undefined, { timeout: 30000 })
  const until = Date.now() + LIFE
  let count = existsSync('.shots/live.count') ? Number(readFileSync('.shots/live.count', 'utf8')) : 0
  const close = async () => {
    server.close()
    writeFileSync(SAVE, JSON.stringify(await s.page.evaluate('({ ...localStorage })')))
    rmSync(PORT, { force: true })
    await s.finish()
    console.log('Игра закрыта, сохранение записано', s.errors.length ? '\nЗамечания браузера:\n' + [...new Set(s.errors)].join('\n') : '')
    process.exit(0)
  }
  const act = async (line: string) => {
    const [name, ...rest] = line.split(' '), n = rest.map(Number), m = s.page.mouse
    if (name === 'click') { await m.move(n[0]!, n[1]!, { steps: 4 }); await s.page.waitForTimeout(60); await m.down(); await m.up() }
    else if (name === 'right') await m.click(n[0]!, n[1]!, { button: 'right' })
    else if (name === 'move') await m.move(n[0]!, n[1]!, { steps: 6 })
    else if (name === 'drag') { await m.move(n[0]!, n[1]!, { steps: 3 }); await m.down(); await m.move(n[2]!, n[3]!, { steps: 14 }); await s.page.waitForTimeout(120); await m.up() }
    else if (name === 'key') await s.page.keyboard.press(rest[0]!)
    else if (name === 'wait') await s.page.waitForTimeout(Math.min(9000, n[0]!))
    else return `Не знаю действия «${line}»`
    await s.page.waitForTimeout(80)
    return ''
  }
  let turn: Promise<unknown> = Promise.resolve()
  const server = createServer((req, res) => {
    let body = ''
    req.on('data', (d) => { body += d })
    req.on('end', () => { turn = turn.then(async () => {
      const lines = JSON.parse(body) as string[], said: string[] = []
      if (lines[0] === 'stop') { res.end('Закрываю\n'); return close() }
      for (const line of lines) { const no = await act(line).catch((e) => String(e)); if (no) said.push(no) }
      await s.page.waitForTimeout(350)
      const path = `.shots/live-${String(++count).padStart(3, '0')}.png`
      writeFileSync('.shots/live.count', String(count))
      await s.page.screenshot({ path })
      if (s.errors.length) said.push('Замечания браузера: ' + [...new Set(s.errors)].slice(-3).join('; '))
      res.end(`${[...said, path, `осталось ${Math.max(0, Math.round((until - Date.now()) / 1000))} с`].join('\n')}\n`)
    }) })
  })
  await new Promise<void>((ok) => server.listen(0, '127.0.0.1', ok))
  const address = server.address()
  writeFileSync(PORT, String(typeof address === 'object' && address ? address.port : 0))
  console.log(`Игра открыта на ${LIFE / 1000} с`)
  setTimeout(() => { void turn.then(close) }, LIFE)
}
