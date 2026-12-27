/**
 * Страница для `audio-render.ts`: настоящий звук игры, но часы идут внутри OfflineAudioContext.
 * Приложение подставное: рассылает события записанного запуска по партитуре сцены.
 */
import { mountSound } from '../../src/audio/index.ts'
import type { App, AppEvents } from '../../src/app/contract.ts'
import { paceOf, set, type Settings } from '../../src/app/settings.ts'
import { core } from '../../src/core/index.ts'
import type { CityEvent, GameEvent, LaunchEvent, RunState } from '../../src/core/types.ts'
import { newProfile } from '../../src/app/app.ts'
import { score } from '../../src/scene/score.ts'

export interface Job {
  settings?: Partial<Settings>
  seconds: number
  /** Запуск: город до броска, журнал и город после. */
  launch?: { before: RunState; events: GameEvent[]; after: RunState; at: number }
  /** Пропуск пробелом через столько секунд. */
  skip?: number
  /** Состояния забега по времени: музыка меняет настроение. */
  states?: { at: number; run: RunState | null; events?: GameEvent[] }[]
  city?: { at: number; event: CityEvent }[]
  cue?: { at: number; name: AppEvents['cue'] }[]
  pause?: { at: number; on: boolean }[]
  /** Кадров в секунду: для музыки хватает десяти. */
  fps?: number
}
export interface Report { voices: number; made: number; wave: Float32Array[] }

export async function render(job: Job): Promise<Report> {
  const rate = 48000, ctx = new OfflineAudioContext(2, Math.ceil(job.seconds * rate), rate), timers: { run: () => void; every: number; next: number }[] = []
  const hold = ctx.suspend.bind(ctx), go = ctx.resume.bind(ctx)
  Object.defineProperties(ctx, { state: { value: 'running' }, resume: { value: async () => {} }, suspend: { value: async () => {} } })
  let made = 0, live: { from: number; to: number }[] = [], voices = 0
  const create = ctx.createBufferSource.bind(ctx)
  ctx.createBufferSource = () => {
    const node = create(), start = node.start.bind(node), stop = node.stop.bind(node), one = { from: 0, to: 0 }
    node.start = (at = 0) => { made++; one.from = at; one.to = at + node.buffer!.duration / node.playbackRate.value; live.push(one); start(at) }
    node.stop = (at = 0) => { one.to = at; stop(at) }
    return node
  }
  Object.assign(window, {
    AudioContext: function () { return ctx },
    setInterval: (run: () => void, every: number) => { timers.push({ run, every: every / 1000, next: 0 }); return timers.length },
  })
  performance.now = () => ctx.currentTime * 1000

  const listeners = new Map<string, ((v: never) => void)[]>()
  const app = {
    run: job.launch?.before ?? job.states?.[0]?.run ?? null, profile: newProfile(), hand: { kind: 'empty' }, busy: false, paused: false,
    forecast: () => (app.run?.phase === 'tray' ? core.forecast(app.run) : null),
    on: (k: string, f: (v: never) => void) => { listeners.set(k, [...(listeners.get(k) ?? []), f]); return () => {} },
  } as unknown as { -readonly [K in keyof App]: App[K] }
  const emit = <K extends keyof AppEvents>(k: K, v: AppEvents[K]) => { for (const f of listeners.get(k) ?? []) (f as (v: AppEvents[K]) => void)(v) }
  if (job.settings) set(job.settings)
  mountSound(app)
  dispatchEvent(new PointerEvent('pointerdown'))

  const cues: { at: number; run: () => void }[] = []
  for (const s of job.states ?? []) cues.push({ at: s.at, run: () => { app.run = s.run; emit('state', { run: s.run, events: s.events ?? [] }) } })
  for (const c of job.city ?? []) cues.push({ at: c.at, run: () => emit('city', c.event) })
  for (const c of job.cue ?? []) cues.push({ at: c.at, run: () => emit('cue', c.name) })
  for (const p of job.pause ?? []) cues.push({ at: p.at, run: () => emit('paused', p.on) })
  if (job.launch) {
    const { before, events, after, at } = job.launch, plan = score(events.filter((e): e is LaunchEvent => 't' in e)), speed = paceOf(job.settings?.speed), cut = job.skip ?? Infinity
    cues.push({ at: 0, run: () => emit('state', { run: before, events: [] }) })
    for (const c of plan.cues) { const time = c.time / speed, skipped = time > cut; cues.push({ at: at + Math.min(time, cut), run: () => emit('beat', { event: c.event, skipped }) }) }
    cues.push({ at: at + Math.min(plan.end / speed, cut), run: () => { app.run = after; emit('state', { run: after, events }) } })
  }
  cues.sort((a, b) => a.at - b.at)

  const step = 1 / (job.fps ?? 60)
  const frame = async () => {
    const now = ctx.currentTime
    while (cues[0] && cues[0].at <= now + 1e-6) cues.shift()!.run()
    for (const t of timers) if (now >= t.next) { t.next = now + t.every; t.run() }
    await Promise.resolve(); await Promise.resolve()
    live = live.filter((v) => v.to > now)
    voices = Math.max(voices, live.filter((v) => v.from <= now).length)
    void go()
  }
  for (let t = 0; t < job.seconds - step; t += step) void hold(t).then(frame)
  const out = await ctx.startRendering()
  return { voices, made, wave: [out.getChannelData(0), out.getChannelData(1)] }
}
Object.assign(window, { render })
