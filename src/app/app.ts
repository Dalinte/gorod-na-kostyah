import type { Command, CoreApi, LaunchForecast, LessonId, NewRun, NewsId, ProfileState, RunState } from '../core/types.ts'
import { LESSONS } from '../content/index.ts'
import type { App, AppEvents, Cue, Hand, Scene } from './contract.ts'
import { fromFirst, intact, itemsOf } from './restore.ts'
import { slot } from './save.ts'

const profileSlot = slot<ProfileState>('kosti.profile', 2, fromFirst)
// Забеги первой версии шли по другим правилам: продолжить их нельзя.
const runSlot = slot<RunState>('kosti.run', 2)

export const newProfile = (): ProfileState => ({
  version: 2, candles: 0, lit: ['lampSquare'], wins: {}, runs: 0, seen: [], hints: [], lessons: [],
  best: { launch: 0, die: 0, arrived: 0 },
})

/** Приложение: один забег, один профиль, отмена и рассылка событий. Правил игры здесь нет, они в ядре. */
export class Game implements App {
  run: RunState | null = null
  profile: ProfileState
  hand: Hand = { kind: 'empty' }
  busy = false
  paused = false
  private scene: Scene | null = null
  private readonly core: CoreApi
  private readonly keep: boolean
  private past: RunState[] = []
  private guess: { of: RunState; value: LaunchForecast } | null = null
  private locks = 0
  private readonly listeners = new Map<keyof AppEvents, Set<(value: never) => void>>()

  /** keep: false отключает сохранение, это нужно для снимков и проверок. */
  constructor(core: CoreApi, keep = true) {
    this.core = core
    this.keep = keep
    const saved = keep ? profileSlot.load() : null
    this.profile = saved ? core.applyProfile(saved, { type: 'gates' }).profile : newProfile()
  }

  /** Подключить сцену и показать сохранённый забег, если он есть. */
  start(scene: Scene, state?: RunState) {
    this.scene = scene
    const saved = this.keep ? runSlot.load() : null
    this.run = state ?? (saved && intact(saved) ? this.opened(saved) : null)
    scene.show(this.run)
    this.emit('state', { run: this.run, events: [] })
  }

  get canUndo() { return this.past.length > 0 && !this.busy }

  send(command: Command): boolean {
    const before = this.run
    if (!before || this.busy) return false
    const result = this.core.apply(before, command)
    if (!result.ok) { this.emit('refused', { refusal: result.refusal, command }); return false }
    this.past = result.undo === 'keep' ? [...this.past, before] : []
    this.hold({ kind: 'empty' })
    // Забег сохраняется сразу: перезагрузка посреди анимации не вернёт запуск назад.
    this.store(result.state)
    const settle = () => {
      // Дом в старом городе могли зажечь, пока ехали кубики.
      this.run = this.opened(result.state)
      if (this.run !== result.state) this.store(this.run)
      this.meet(this.run)
      this.emit('state', { run: this.run, events: result.events })
    }
    if (command.type === 'launch') {
      // Сбой картинки не должен отнимать запуск: город показывается сразу в конечном виде, забег идёт дальше.
      const played = this.scene!.play(before, result.events, result.state, (event, skipped) => this.emit('beat', { event, skipped }))
        .catch((e) => { console.error(e); this.scene!.show(result.state) })
      this.lock(played.then(settle))
    } else {
      for (const event of result.events) if (!('t' in event)) this.emit('city', event)
      // Переигранный раунд возвращает прежний город целиком: показываем его сразу, играть тут нечего.
      if (command.type === 'replayRound') { this.scene!.show(result.state); settle(); return true }
      const played = this.scene!.play(before, result.events, result.state, () => {})
      settle()
      void played
    }
    return true
  }

  undo(): boolean {
    const last = this.past.at(-1)
    if (!last || this.busy) return false
    this.past = this.past.slice(0, -1)
    this.run = last
    this.store(last)
    this.hold({ kind: 'empty' })
    this.scene!.show(last)
    this.emit('state', { run: last, events: [] })
    return true
  }

  hold(hand: Hand) {
    if (hand.kind === 'empty' && this.hand.kind === 'empty') return
    this.hand = hand
    this.emit('hand', hand)
  }

  hover(what: AppEvents['hover']) { this.emit('hover', what) }
  weighed: App['weighed'] = (offer, best, raise) => { this.emit('weighed', { offer, best, raise }) }
  pick(building: number) { this.emit('pick', { building }) }

  pause(on: boolean) {
    if (this.paused === on) return
    this.paused = on
    this.emit('paused', on)
  }

  cue(name: Cue) { this.emit('cue', name) }
  news(id: NewsId) { this.emit('news', id) }

  lock(until: Promise<unknown>) {
    if (this.locks++ === 0) { this.busy = true; this.emit('busy', true) }
    void until.finally(() => { if (--this.locks === 0) { this.busy = false; this.emit('busy', false) } })
  }

  forecast() {
    if (!this.run || this.run.phase !== 'tray') return null
    if (this.guess?.of !== this.run) this.guess = { of: this.run, value: this.core.forecast(this.run) }
    return this.guess.value
  }
  tryOrder: App['tryOrder'] = (dice) => { const r = this.core.apply(this.run!, { type: 'order', dice }); return r.ok ? this.core.totalOf(r.state) : 0 }
  tryAmulets: App['tryAmulets'] = (order) => { const run = this.run!; return this.core.totalOf({ ...run, amulets: order.map((i) => run.amulets[i]!) }) }
  worth() { return this.run?.sample.length ? this.core.totalOf({ ...this.run, phase: 'build' }) : 0 }
  loss: App['loss'] = (before, without) => {
    const board = 'building' in without ? { ...before.board, buildings: before.board.buildings.filter((b) => b.id !== without.building) } : before.board
    const amulets = 'amulet' in without ? before.amulets.filter((a) => a.id !== without.amulet) : before.amulets
    return this.core.totalOf(before) - this.core.totalOf({ ...before, board, amulets })
  }
  shares(before: RunState) {
    const { buildings } = before.board, alone = this.core.totalOf({ ...before, board: { ...before.board, buildings: [] } })
    const lost = buildings.map((b) => Math.max(0, this.loss(before, { building: b.id }))), sum = lost.reduce((a, b) => a + b, 0), whole = Math.max(0, this.core.totalOf(before) - alone)
    // Два дома усиливают друг друга, и потери без каждого вместе больше итога. Делим сам итог, а остаток от округления отдаём самым большим дробям.
    const exact = lost.map((x) => (sum ? (whole * x) / sum : 0)), parts = exact.map(Math.floor)
    const rest = exact.map((x, i) => [x - parts[i]!, i] as const).sort((a, b) => b[0] - a[0]).slice(0, sum ? whole - parts.reduce((a, b) => a + b, 0) : 0)
    for (const [, i] of rest) parts[i]!++
    return new Map(buildings.map((b, i) => [b.id, parts[i]!]))
  }
  mults() { return this.core.multsOf(this.run!) }
  tribute: App['tribute'] = (round, road) => this.core.tributeOf(this.run!, round, road ?? null)
  preview: App['preview'] = (command, as = this.run!) => this.core.previewBuild(as, command)
  bend: App['bend'] = (street, grab, to) => (this.run ? this.core.bendStreet(this.run, street, grab, to) : null)
  sideStreet: App['sideStreet'] = (from, into) => (this.run ? this.core.sideStreet(this.run, from, into) : null)
  rules() { return this.core.rulesOf(this.run!) }
  price: App['price'] = (what) => this.core.priceOf(this.run!, what)

  startRun(setup: Omit<NewRun, 'unlocked' | 'known' | 'seed'> & { seed?: string }) {
    const seed = setup.seed ?? Math.random().toString(36).slice(2, 8)
    const { state, events } = this.core.newRun({ ...setup, seed, unlocked: this.profile.lit, known: this.profile.seen })
    // Карта из прошлой игры в новой уже другая.
    this.hold({ kind: 'empty' })
    this.past = []
    this.run = state
    this.store(state)
    this.meet(state)
    this.scene!.show(state)
    this.emit('state', { run: state, events })
  }

  /** Сколько раз урок проигран: следующая попытка бросает другие кубики. */
  private readonly tries = new Map<LessonId, number>()
  startLesson(id: LessonId) { this.startRun({ land: 'suburb', step: 0, guilds: ['smith', 'mirror'], lesson: id, attempt: this.tries.get(id) ?? 0 }) }
  nextLesson() { return LESSONS.find((l) => !this.profile.lessons.includes(l.id))?.id ?? null }

  /** Забег, который бросили посередине, кончается как сданный: свечи за пройденные раунды уже заработаны. */
  private ended(run: RunState): RunState { return run.phase === 'won' || run.phase === 'lost' ? run : { ...run, phase: 'lost' } }
  candles() { return this.run ? this.core.applyProfile(this.profile, { type: 'finishRun', run: this.ended(this.run) }).candles : 0 }

  leaveRun() {
    if (!this.run) return
    const { lesson, phase } = this.run, done = this.core.applyProfile(this.profile, { type: 'finishRun', run: this.ended(this.run) })
    if (lesson && phase === 'lost') this.tries.set(lesson, (this.tries.get(lesson) ?? 0) + 1)
    this.hold({ kind: 'empty' })
    this.setProfile(done.profile)
    this.run = null
    this.past = []
    if (this.keep) runSlot.clear()
    this.scene!.show(null)
    this.emit('state', { run: null, events: [] })
  }

  sendProfile: App['sendProfile'] = (command) => this.setProfile(this.core.applyProfile(this.profile, command).profile)

  on<K extends keyof AppEvents>(event: K, listen: (value: AppEvents[K]) => void): () => void {
    const set = this.listeners.get(event) ?? new Set()
    this.listeners.set(event, set)
    set.add(listen as (value: never) => void)
    return () => { set.delete(listen as (value: never) => void) }
  }

  private emit<K extends keyof AppEvents>(event: K, value: AppEvents[K]) {
    // Сбой одного слушателя не отнимает у игрока ход: звук замолчит, а город достроится.
    for (const listen of [...(this.listeners.get(event) ?? [])]) try { (listen as (value: AppEvents[K]) => void)(value) } catch (e) { console.error(e) }
  }
  /** Всё, что игрок увидел в забеге, открывается в справочнике. */
  private meet(run: RunState) {
    const known = new Set(this.profile.seen), fresh = [...itemsOf(run)].filter((id) => !known.has(id))
    if (fresh.length) this.sendProfile({ type: 'seen', ids: fresh })
  }
  private store(run: RunState) { if (this.keep) runSlot.save(run) }
  private setProfile(profile: ProfileState) {
    this.profile = profile
    if (this.keep) profileSlot.save(profile)
    this.emit('profile', profile)
    const run = this.run && this.opened(this.run)
    if (!run || run === this.run) return
    this.past = this.past.map((x) => this.opened(x))
    this.run = run
    this.store(run)
    this.emit('state', { run, events: [] })
  }
  /** Дом, зажжённый посреди игры, действует в ней сразу, и после «Переиграть раунд» тоже. Уроков старый город не касается, а законченная игра уже не меняется. */
  private opened(run: RunState): RunState {
    if (run.lesson || run.phase === 'won' || run.phase === 'lost' || this.profile.lit.every((id) => run.unlocked.includes(id))) return run
    const unlocked = [...new Set([...run.unlocked, ...this.profile.lit])]
    return { ...run, unlocked, ...(run.start ? { start: { ...run.start, unlocked } } : null), ...(run.first ? { first: { ...run.first, unlocked } } : null) }
  }
}
