import { Bank, type Hit, type Take, type Tuned } from './bank.ts'
import { room } from './waves.ts'

/** Шины. `world` это город и лоток, `hand` нажатия: они слышны и на паузе, `music` лютня, `probe` её образец для ползунка. */
export type Bus = 'world' | 'hand' | 'music' | 'probe'
export interface Play {
  gain?: number
  /** Через сколько секунд. */
  at?: number
  pan?: number
  rate?: number
  bus?: Bus
  /** Кого не прогонять, когда голосов слишком много: 0 мелочь, 1 обычный, 2 главный. */
  rank?: 0 | 1 | 2
  /** Чей это звук: праздник, который пропустили щелчком, замолкает целиком, см. `quiet`. */
  tag?: string
}
interface Speaker { source: AudioBufferSourceNode; gain: GainNode; start: number; end: number; rank: number; bus: Bus; tag?: string }

const VOICES = 48
/** Выравнивание громкости: ползунок в единицу не должен упираться в ограничитель. */
const TRIM = { music: 2.8, sfx: 1 }

/**
 * Звук без файлов. Каждый голос это готовая волна, громкость и место между ушами: три дешёвых узла.
 * Дальше шины: музыка уступает запуску, на паузе всё, кроме нажатий, стихает, в конце стоит ограничитель.
 */
export class Sound {
  private readonly bank = new Bank()
  private ctx: AudioContext | null = null
  private inputs!: Record<Bus, GainNode>
  private duck!: GainNode
  private gates!: readonly GainNode[]
  private volumes!: Record<'music' | 'sfx', GainNode>
  private levels = { music: 0, sfx: 0 }
  private speakers: Speaker[] = []
  private awake = 0
  private touched = false
  private held = false

  constructor() {
    // Браузер разрешает звук только после первого действия игрока.
    const touch = () => { this.touched = true; this.wake() }
    addEventListener('pointerdown', touch, { capture: true })
    addEventListener('keydown', touch, { capture: true })
    document.addEventListener('visibilitychange', () => { if (document.hidden) void this.ctx?.suspend(); else this.wake() })
    // Когда звучать нечему, звуковая карта отдыхает.
    setInterval(() => { if (this.ctx?.state === 'running' && this.idle) void this.ctx.suspend() }, 1000)
  }

  /** Игрок ещё ничего не нажал или весь звук выключен. */
  get silent() { return !this.ctx }
  get now() { return this.ctx?.currentTime ?? 0 }
  get paused() { return this.held }
  heard(bus: Bus) { return this.levels[bus === 'music' || bus === 'probe' ? 'music' : 'sfx'] > 0 }

  volume(k: 'music' | 'sfx', slider: number) {
    // Квадрат: ухо слышит громкость не линейно, и без него ползунок работал бы только у левого края.
    this.levels[k] = slider * slider
    if (this.levels.music + this.levels.sfx > 0) { this.bank.warm(); if (this.touched) this.wake() }
    if (this.ctx) this.volumes[k].gain.setTargetAtTime(this.levels[k] * TRIM[k], this.ctx.currentTime, 0.04)
  }

  /** Пауза: город и музыка плавно стихают, нажатия остаются. */
  pause(on: boolean) {
    this.held = on
    if (!this.ctx) return
    this.wake()
    for (const g of this.gates) g.gain.setTargetAtTime(on ? 0 : 1, this.ctx.currentTime, on ? 0.05 : 0.12)
  }

  /** Насколько тише музыка сейчас: 1 в полный голос. `seconds` это плавность. */
  hush(level: number, seconds: number, after = 0) {
    if (!this.ctx) return
    const g = this.duck.gain, t = this.ctx.currentTime
    g.cancelScheduledValues(t)
    g.setTargetAtTime(level, t + after, seconds / 3)
  }

  hit(name: Hit, o: Play = {}) { if (this.can(o.bus)) this.play(this.bank.hit(name), o) }
  note(voice: Tuned, freq: number, o: Play = {}) { if (this.can(o.bus)) this.play(this.bank.note(voice, freq), o) }

  /** Образец громкости музыки: идёт мимо паузы. */
  sample(freq: number, gain: number) { if (this.can('music')) this.play(this.bank.note('lute', freq), { gain, bus: 'probe' }) }

  private can(bus: Bus = 'world') { return !!this.ctx && this.heard(bus) && !document.hidden }

  private play(take: Take, o: Play) {
    const ctx = this.ctx!, bus = o.bus ?? 'world', rate = take.rate * (o.rate ?? 1), start = ctx.currentTime + Math.max(0, o.at ?? 0), rank = o.rank ?? 1
    if (!this.room(rank, start)) return
    this.wake()
    const source = ctx.createBufferSource(), gain = ctx.createGain(), pan = ctx.createStereoPanner()
    source.buffer = take.buffer; source.playbackRate.value = rate
    gain.gain.value = o.gain ?? 0.2; pan.pan.value = Math.max(-0.75, Math.min(0.75, o.pan ?? 0))
    source.connect(gain).connect(pan).connect(this.inputs[bus])
    source.start(start)
    const end = start + take.buffer.duration / rate
    this.speakers.push({ source, gain, start, end, rank, bus, tag: o.tag })
    this.awake = Math.max(this.awake, end)
  }

  /** Есть ли место для ещё одного голоса в миг `start`. Сейчас место уступит самый старый из неважных, на будущее мелочь просто не ставим. */
  private room(rank: number, start: number): boolean {
    const now = this.ctx!.currentTime
    this.speakers = this.speakers.filter((s) => s.end > now)
    const busy = this.speakers.filter((s) => s.start <= start + 0.01 && s.end > start)
    if (busy.length < VOICES - 4) return true
    if (start > now + 0.05) return rank === 2 && busy.length < VOICES
    const worst = busy.filter((s) => s.rank < rank || (s.rank === rank && s.start < now - 0.25)).sort((a, b) => a.rank - b.rank || a.end - b.end)[0]
    if (!worst) return false
    worst.gain.gain.setTargetAtTime(0, now, 0.003)
    worst.source.stop(now + 0.015)
    this.speakers.splice(this.speakers.indexOf(worst), 1)
    return true
  }

  /** Паузы внутри музыки не в счёт: такты идут по часам звука, останавливать их нельзя. */
  private get idle() { return (this.held || !this.levels.music) && this.ctx!.currentTime > this.awake + 1.5 }

  /** Оборвать музыку на полуслове: её место займёт финальная фраза. */
  cut(seconds: number) { this.drop(seconds, (s) => s.bus === 'music') }
  /** Замолчать тем, кто звучит под этой меткой, и тем, кому ещё предстояло. */
  quiet(tag: string, seconds: number) { this.drop(seconds, (s) => s.tag === tag) }
  private drop(seconds: number, whose: (s: Speaker) => boolean) {
    const now = this.now
    for (const s of this.speakers) {
      if (!whose(s) || s.end <= now) continue
      if (s.start > now) s.source.stop()
      else { s.gain.gain.setTargetAtTime(0, now, seconds / 4); s.source.stop(now + seconds) }
    }
    this.speakers = this.speakers.filter((s) => !whose(s))
  }

  private wake() {
    if (!this.touched || document.hidden || this.levels.music + this.levels.sfx <= 0) return
    if (!this.ctx) this.build()
    if (this.ctx!.state !== 'running') void this.ctx!.resume()
  }

  private build() {
    const ctx = (this.ctx = new AudioContext({ latencyHint: 'interactive' })), gain = (to: AudioNode, value = 1) => { const g = ctx.createGain(); g.gain.value = value; g.connect(to); return g }
    // Ограничитель держит редкие пики, мягкий изгиб после него не пускает выше -1 дБ ничего.
    const roof = ctx.createWaveShaper(), curve = new Float32Array(2049), KNEE = 0.62, TOP = 0.84
    for (let i = 0; i < curve.length; i++) { const x = (i / 1024 - 1) * 2, a = Math.abs(x); curve[i] = Math.sign(x) * (a < KNEE ? a : KNEE + (TOP - KNEE) * Math.tanh((a - KNEE) / (TOP - KNEE))) }
    roof.curve = curve; roof.oversample = '2x'
    roof.connect(ctx.destination)
    const limit = ctx.createDynamicsCompressor()
    limit.threshold.value = -9; limit.knee.value = 4; limit.ratio.value = 14; limit.attack.value = 0.002; limit.release.value = 0.16
    // Браузер сам поднимает громкость после сжатия примерно на 5 дБ, уровни в игре подобраны уже с этим. Половина нужна изгибу: он принимает от -2 до 2.
    const makeup = ctx.createGain(); makeup.gain.value = 0.5
    limit.connect(makeup).connect(roof)
    const master = gain(limit), hall = ctx.createConvolver(), left = room(3), air = ctx.createBuffer(2, left.length, ctx.sampleRate)
    air.copyToChannel(left, 0); air.copyToChannel(room(4).subarray(0, left.length), 1)
    hall.buffer = air
    hall.connect(master)
    const music = gain(master, this.levels.music * TRIM.music), sfx = gain(master, this.levels.sfx * TRIM.sfx)
    music.connect(gain(hall, 0.34)); sfx.connect(gain(hall, 0.16))
    const world = gain(sfx, this.held ? 0 : 1), song = gain(music, this.held ? 0 : 1)
    this.volumes = { music, sfx }
    this.gates = [world, song]
    this.duck = gain(song)
    this.inputs = { world, hand: gain(sfx), music: this.duck, probe: gain(music) }
  }
}
