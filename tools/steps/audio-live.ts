// Записать настоящий запуск в настоящей игре и сверить его с записью без сцены.
//   npm run shot -- --query "?fixture=launch-crowd" --steps tools/steps/audio-live.ts
// Пробует звук до первого нажатия, паузу, скрытую вкладку и новый забег. WAV ложится в /tmp/kosti-audio/live.wav
import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, rmSync, writeFileSync } from 'node:fs'
import type { Page } from 'playwright-core'

export default async (page: Page) => {
  const OUT = '/tmp/kosti-audio'
  mkdirSync(OUT, { recursive: true })
  // Подслушиваем последний узел перед колонками, в самой игре для этого ничего нет.
  await page.evaluate(() => {
    const w = window as unknown as { taps: number; made: number; pcm: Float32Array[]; ctx?: AudioContext; rate: number }
    w.taps = 0; w.made = 0; w.pcm = []
    const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode, create = AudioContext.prototype.createBufferSource
    AudioContext.prototype.createBufferSource = function () { w.made++; return create.call(this) }
    ;(AudioNode.prototype as unknown as { connect: unknown }).connect = function (this: AudioNode, ...a: [AudioNode]) {
      if (a[0] instanceof AudioDestinationNode && this.context instanceof AudioContext) {
        w.taps++; w.ctx = this.context; w.rate = this.context.sampleRate
        const code = 'registerProcessor("tap", class extends AudioWorkletProcessor { process([i]) { if (i[0]) this.port.postMessage([i[0].slice(), (i[1] ?? i[0]).slice()]); return true } })'
        void this.context.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))).then(() => {
          const tap = new AudioWorkletNode(w.ctx!, 'tap', { numberOfOutputs: 0 })
          tap.port.onmessage = (e: MessageEvent<[Float32Array, Float32Array]>) => { const [l, r] = e.data, both = new Float32Array(l.length * 2); for (let i = 0; i < l.length; i++) { both[i * 2] = l[i]!; both[i * 2 + 1] = r[i]! } w.pcm.push(both) }
          connect.call(this, tap)
        })
      }
      return connect.apply(this, a)
    }
  })
  const look = () => page.evaluate(() => { const w = window as unknown as { taps: number; made: number; ctx?: AudioContext; pcm: Float32Array[] }; const last = w.pcm.slice(-60); return { taps: w.taps, made: w.made, state: w.ctx?.state ?? 'нет', loud: Math.max(0, ...last.flatMap((p) => [...p].map(Math.abs))) } })
  console.log('До нажатия:', JSON.stringify(await look()))
  await page.evaluate(() => { const w = window as unknown as { made: number; first: number; ticks: number; ctx?: AudioContext; t: number }; w.first = 0; w.ticks = 0; addEventListener('pointerdown', () => { const t0 = performance.now(); const id = setInterval(() => { w.ticks++; w.t = w.ctx?.currentTime ?? -1; if (w.made && !w.first) { w.first = Math.round(performance.now() - t0); clearInterval(id) } }, 20) }) })
  await page.mouse.click(5, 5)
  await page.waitForTimeout(500)
  console.log('После нажатия:', JSON.stringify(await look()))
  await page.waitForFunction('made > 0', undefined, { timeout: 5000 })
  console.log('Первая нота через, мс:', await page.evaluate('first'), 'тиков', await page.evaluate('ticks'), 'часы звука', await page.evaluate('t'))
  if (process.env.SHORT) return
  await page.evaluate('game.send({ type: "launch" })')
  await page.waitForFunction('!game.busy', undefined, { timeout: 25000 })
  await page.waitForTimeout(2500)
  console.log('После запуска:', JSON.stringify(await look()))
  await page.evaluate('game.pause(true)')
  await page.waitForTimeout(4000)
  console.log('На паузе:', JSON.stringify(await look()))
  await page.evaluate('game.pause(false)')
  await page.waitForTimeout(1200)
  console.log('После паузы:', JSON.stringify(await look()))
  const hide = (on: boolean) => page.evaluate((v) => { Object.defineProperty(document, 'hidden', { configurable: true, value: v }); document.dispatchEvent(new Event('visibilitychange')) }, on)
  await hide(true)
  await page.waitForTimeout(700)
  console.log('Вкладка скрыта:', JSON.stringify(await look()))
  await hide(false)
  await page.evaluate('game.leaveRun(); game.startRun({ land: "suburb", step: 0, guilds: ["smith", "mirror"], tutorial: false })').catch((e) => console.log('Новый забег не начался:', String(e)))
  await page.waitForTimeout(1500)
  console.log('Новый забег:', JSON.stringify(await look()))
  const [data, rate] = await page.evaluate(() => {
    const w = window as unknown as { pcm: Float32Array[]; rate: number }, all = new Float32Array(w.pcm.reduce((n, p) => n + p.length, 0))
    let at = 0
    for (const p of w.pcm) { all.set(p, at); at += p.length }
    const bytes = new Uint8Array(all.buffer); let text = ''
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return [btoa(text), w.rate] as const
  })
  writeFileSync(OUT + '/live.f32', Buffer.from(data, 'base64'))
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', String(rate), '-ac', '2', '-i', OUT + '/live.f32', '-c:a', 'pcm_f32le', OUT + '/live.wav'])
  rmSync(OUT + '/live.f32')
  execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', OUT + '/live.wav', '-lavfi', 'showspectrumpic=s=1600x600:stop=10000:scale=log:drange=80', OUT + '/live.png'])
  const text = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', OUT + '/live.wav', '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-'], { encoding: 'utf8' }).stderr
  console.log('Живая запись:', /I:\s+\S+ LUFS/.exec(text)?.[0], /Peak:\s+\S+ dBFS/.exec(text)?.[0])
}
