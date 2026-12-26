// Записать звук игры без ушей и сцены, быстрее настоящего времени, и измерить громкость.
//   /srv/projects/city-builder/tools/heavy node tools/steps/audio-render.ts                  запуски и музыка
//   … audio-render.ts launch-rich music-shop                                                  только эти записи
//   OUT=/tmp/папка куда сложить WAV и спектрограммы
import { execFile } from 'node:child_process'
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { build } from 'vite'
import type { CityEvent, GameEvent, RunState } from '../../src/core/types.ts'
import { open } from '../browser.ts'
import type { Job, Report } from './audio-page.ts'

const run = promisify(execFile)
const OUT = process.env.OUT ?? '/tmp/kosti-audio'
mkdirSync(OUT, { recursive: true })
const json = (name: string) => JSON.parse(readFileSync(`tests/fixtures/${name}.json`, 'utf8'))
const states = json('states') as Record<string, RunState>
const launch = (name: string, more: Partial<Job> = {}): Job => ({ seconds: 13, launch: { ...(json(name) as { before: RunState; events: GameEvent[]; after: RunState }), at: 1 }, ...more })
const music = (run: RunState | null, more: Partial<Job> = {}): Job => ({ seconds: 120, fps: 6, settings: { sfx: 0 }, states: [{ at: 0, run }], ...more })
const alone = { music: 0 }, build1 = { ...states.build!, trials: [] }, trial = { ...states.build!, trials: ['x'] } as unknown as RunState
/** Все события рук подряд, раз в полторы секунды. */
const hands = (): Job => {
  const run = states.build!, b = run.board.buildings[0]!, street = run.board.streets[0]!, tray = states.tray!.tray
  const list = [
    { e: 'rolled', dice: tray, rerolled: [] }, { e: 'rolled', dice: tray, rerolled: [tray[0]!.die] }, { e: 'built', building: b }, { e: 'moved', building: b.id, from: [2, 2], to: [5, 3] }, { e: 'raised', building: b.id, level: 2 },
    { e: 'razed', building: b.id, coins: 1 }, { e: 'paved', street, stones: 3 }, { e: 'pieceLaid', piece: { def: 'hill', cell: [3, 3] } }, { e: 'dieGained', die: run.dice[0]!, instead: null }, { e: 'faceChanged', die: 1, face: 1, to: { pips: 6 } },
    { e: 'amuletHung', index: 0, amulet: { id: 'x', charge: 0 } }, { e: 'decree', combo: 'pair', level: 2 }, { e: 'money', coins: 6, stones: 0, why: 'round' }, { e: 'money', coins: -4, stones: 0, why: 'buy' },
    { e: 'roundWon', round: 1, launchesSpared: 0 }, { e: 'roundStarted', round: 2, tribute: 100, trials: [] }, { e: 'shopOpened', shop: states.shop!.shop! },
  ] as unknown as CityEvent[]
  return { seconds: list.length * 1.6 + 1, settings: alone, states: [{ at: 0, run }], city: list.map((event, i) => ({ at: 0.3 + i * 1.6, event })) }
}

const JOBS: Record<string, () => Job> = {
  ...Object.fromEntries(['simple', 'rich', 'crowd', 'wave2'].flatMap((n) => [
    [`launch-${n}`, () => launch('launch-' + n)], [`launch-${n}-sfx`, () => launch('launch-' + n, { settings: alone })], [`launch-${n}-x4`, () => launch('launch-' + n, { settings: { speed: 4 }, seconds: 7 })], [`launch-${n}-max`, () => launch('launch-' + n, { settings: { music: 1, sfx: 1 } })],
  ])),
  'launch-crowd-x2': () => launch('launch-crowd', { settings: { speed: 2 }, seconds: 9 }),
  'launch-crowd-skip': () => launch('launch-crowd', { skip: 2.5, seconds: 7 }),
  'music-menu': () => music(null), 'music-build': () => music(build1), 'music-shop': () => music(states.shop!), 'music-trial': () => music(trial),
  'music-turns': () => music(null, { seconds: 48, states: [{ at: 0, run: null }, { at: 10, run: build1 }, { at: 20, run: states.shop! }, { at: 30, run: trial }], pause: [{ at: 40, on: true }, { at: 43, on: false }] }),
  'end-won': () => music(build1, { seconds: 16, states: [{ at: 0, run: build1 }, { at: 4, run: states.won!, events: [{ e: 'runWon' }] }] }),
  'end-lost': () => music(build1, { seconds: 16, states: [{ at: 0, run: build1 }, { at: 4, run: states.lost!, events: [{ e: 'runLost', missing: 5 }] }] }),
  cues: () => ({ seconds: 5, settings: alone, states: [{ at: 0, run: build1 }], cue: [{ at: 0.5, name: 'slide' }, { at: 1.1, name: 'slide' }, { at: 1.7, name: 'slide' }, { at: 3, name: 'scroll' }] }),
  hands, mute: () => launch('launch-rich', { settings: { music: 0, sfx: 0 }, seconds: 3 }),
}
const asked = process.argv.slice(2), names = asked.length ? Object.keys(JOBS).filter((n) => asked.some((a) => n === a || (a.endsWith('*') && n.startsWith(a.slice(0, -1))))) : Object.keys(JOBS).filter((n) => /^launch-[a-z0-9]+$|^music-|^end-/.test(n))

const made = await build({ configFile: false, logLevel: 'warn', build: { write: false, minify: false, lib: { entry: 'tools/steps/audio-page.ts', formats: ['iife'], name: 'audioPage' } } })
const code = (Array.isArray(made) ? made[0]! : made as { output: { code?: string }[] }).output.map((o) => ('code' in o ? o.code : '')).join('\n')
const s = await open({ url: 'about:blank' })
let bad = 0
const lines = new Map<string, string>()
/** Одна запись на своей странице: у звука игры общие часы и слушатели, поэтому страницы не делим. */
async function record(name: string) {
  const context = await s.page.context().browser()!.newContext(), page = await context.newPage()
  page.on('pageerror', (e) => s.errors.push(name + ': ' + e.message))
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') s.errors.push(name + ': ' + m.text()) })
  await page.setContent('<div id="ui"></div>')
  await page.addScriptTag({ content: code })
  const info = await page.evaluate(async (job) => {
    const w = window as unknown as { render(j: unknown): Promise<Report>; got: Report }
    w.got = await w.render(job)
    return { voices: w.got.voices, made: w.got.made, length: w.got.wave[0]!.length }
  }, JOBS[name]!())
  const parts: Buffer[] = [], SLICE = 480000
  for (let from = 0; from < info.length; from += SLICE) parts.push(Buffer.from(await page.evaluate(([a, b]) => {
    const [l, r] = (window as unknown as { got: Report }).got.wave as [Float32Array, Float32Array], n = Math.min(l.length, b!) - a!, out = new Float32Array(n * 2)
    for (let i = 0; i < n; i++) { out[i * 2] = l[a! + i]!; out[i * 2 + 1] = r[a! + i]! }
    const bytes = new Uint8Array(out.buffer); let text = ''
    for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768))
    return btoa(text)
  }, [from, from + SLICE]), 'base64'))
  await context.close()
  const raw = join(OUT, name + '.f32'), wav = join(OUT, name + '.wav')
  writeFileSync(raw, Buffer.concat(parts))
  await run('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'f32le', '-ar', '48000', '-ac', '2', '-i', raw, '-c:a', 'pcm_f32le', wav])
  rmSync(raw)
  const [, measured] = await Promise.all([
    run('ffmpeg', ['-y', '-loglevel', 'error', '-i', wav, '-lavfi', 'showspectrumpic=s=1600x600:stop=10000:scale=log:drange=80', join(OUT, name + '.png')]),
    run('ffmpeg', ['-hide_banner', '-nostats', '-i', wav, '-af', 'ebur128=peak=true:framelog=quiet', '-f', 'null', '-']),
  ])
  const text = measured.stderr, loud = Number(/I:\s+(-?[\d.]+|-inf) LUFS/.exec(text)?.[1]), peak = Number(/Peak:\s+(-?[\d.]+|-inf) dBFS/.exec(text)?.[1])
  if (peak > -1) bad++
  lines.set(name, `${name.padEnd(20)} ${loud.toFixed(1).padStart(6)} LUFS   пик ${peak.toFixed(1).padStart(6)} dBTP   голосов ${String(info.voices).padStart(2)} из 48, всего ${info.made}`)
}
try {
  const rest = [...names]
  await Promise.all([0, 1, 2].map(async () => { for (let n = rest.shift(); n; n = rest.shift()) await record(n) }))
} finally { await s.finish() }
for (const n of names) if (lines.has(n)) console.log(lines.get(n))
if (s.errors.length) { bad++; console.log('Замечания браузера:\n' + [...new Set(s.errors)].join('\n')) }
process.exit(bad ? 1 : 0)
