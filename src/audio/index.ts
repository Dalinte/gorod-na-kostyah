import type { MountSound } from '../app/contract.ts'
import { onSettings, settings } from '../app/settings.ts'
import { behind } from '../core/state.ts'
import type { CityEvent, RunState } from '../core/types.ts'
import { onFeast, onJoy } from '../scene/feastplan.ts'
import { Sound } from './engine.ts'
import { HandSound } from './hands.ts'
import { LaunchSound } from './launch.ts'
import { Lute, type Mood } from './music.ts'
import { midi } from './scale.ts'

const moodOf = (run: RunState | null): Mood =>
  !run || run.phase === 'won' || run.phase === 'lost' ? 'menu' : run.phase === 'shop' || run.phase === 'roads' ? 'shop' : run.trials.length && !behind(run) ? 'trial' : 'build'

/** Звук слушает приложение и сам ничего не решает: кость по камню, голоса гильдий, казна, руки игрока и лютня. */
export const mountSound: MountSound = (app) => {
  const s = new Sound(), lute = new Lute(s), launch = new LaunchSound(app, s), hands = new HandSound(app, s, document.querySelector('#ui'))

  let was = { ...settings }, tried = 0
  onSettings((x) => {
    s.volume('sfx', x.sfx); s.volume('music', x.music)
    // Ползунок сразу отвечает образцом, даже на паузе: иначе громкость пришлось бы угадывать.
    const now = performance.now()
    if ((x.sfx !== was.sfx || x.music !== was.music) && now - tried > 110) {
      tried = now
      if (x.sfx !== was.sfx) s.hit('clack', { gain: 0.24, bus: 'hand' })
      else s.sample(midi(69), 0.3)
    }
    was = { ...x }
  })

  /** Что уже прозвучало через `city`. Исход запуска и начало забега приходят только вместе с состоянием. */
  const heard = new WeakSet<CityEvent>()
  const tell = (e: CityEvent) => { heard.add(e); hands.city(e) }
  /** Идёт праздник Джекпота: победа в раунде и монеты за лишние ходы подождут его конца, как и их лента. */
  let later: { events: CityEvent[]; end: 'won' | 'lost' | null } | null = null
  onFeast((show) => {
    hands.feast(show)
    const kept = later
    later = show ? { events: [], end: null } : null
    if (show || !kept) return
    if (kept.end) lute.end(kept.end)
    else for (const e of kept.events) tell(e)
  })
  onJoy((dice, big) => hands.joy(dice, big))
  app.on('beat', ({ event, skipped }) => launch.hear(event, skipped))
  app.on('city', tell)
  app.on('state', ({ run, events }) => {
    launch.done()
    let end: 'won' | 'lost' | null = null
    for (const e of events) {
      if ('t' in e) continue
      if (e.e === 'runWon') end = 'won'
      if (e.e === 'runLost') end = 'lost'
    }
    // Конец забега звучит один: ни победа в раунде, ни мелочи после него его не перебивают.
    // Монеты приза звенят на самом празднике.
    if (later) { later.end = end; for (const e of events) if (!('t' in e) && !heard.has(e) && !(e.e === 'money' && e.why === 'combo')) later.events.push(e) }
    else if (end) lute.end(end)
    else for (const e of events) if (!('t' in e) && !heard.has(e)) tell(e)
    lute.turn(moodOf(run))
    hands.state(run, !events.length)
  })
  app.on('hand', (hand) => hands.hold(hand.kind))
  app.on('cue', (name) => hands.cue(name))
  app.on('refused', () => hands.refuse())
  app.on('profile', (p) => hands.window(p.lit.length))
  app.on('paused', (on) => s.pause(on))
}
