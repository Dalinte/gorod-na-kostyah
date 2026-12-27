import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'

export interface StageOptions {
  background?: THREE.ColorRepresentation | null
  /** Сила мягкого отражённого света от окружения. */
  ambient?: number
  /** Своё окружение вместо светлой комнаты: сцена из светящихся плоскостей, её видно в латуни и стекле. */
  room?: THREE.Scene
  sun?: { color?: THREE.ColorRepresentation; intensity?: number; position?: [number, number, number]; area?: number; mapSize?: number }
  exposure?: number
  fov?: number
  /** Сама убавляет точность картинки, если видеокарта не успевает. */
  adaptive?: boolean
}

type Task = (dt: number, time: number) => boolean | void

/**
 * Мягкая тень: четыре выборки по повёрнутому квадрату вместо пяти со случайным поворотом на каждой точке.
 * Край такой же мягкий и без шума, а видеокарте не нужны десять синусов.
 */
THREE.ShaderChunk.shadowmap_pars_fragment = THREE.ShaderChunk.shadowmap_pars_fragment.replace(/float phi = interleavedGradientNoise[\s\S]*?\) \* 0\.2;/, `
  vec4 near = shadowCoord.xyxy + vec4(-.62, -.25, .62, .25) * radius.xyxy, side = shadowCoord.xyxy + vec4(.25, -.62, -.25, .62) * radius.xyxy;
  shadow = (texture(shadowMap, vec3(near.xy, shadowCoord.z)) + texture(shadowMap, vec3(near.zw, shadowCoord.z)) + texture(shadowMap, vec3(side.xy, shadowCoord.z)) + texture(shadowMap, vec3(side.zw, shadowCoord.z))) * .25;`)

/** Ниже этой чёткости цифры на гранях уже мутнеют. */
const LEAST = 0.7

/**
 * Рендер, свет, размер окна и цикл кадров.
 * Кадр рисуется, только когда что-то меняется: вызови invalidate() после разовой правки
 * или держи движение через animate(). Живой фон (огни, вода, дым) идёт через breathe(): не чаще
 * 30 кадров в секунду и только пока включён lively. В покое не просыпаемся вообще.
 */
export class Stage {
  readonly canvas: HTMLCanvasElement
  readonly renderer: THREE.WebGLRenderer
  readonly scene = new THREE.Scene()
  readonly camera: THREE.PerspectiveCamera
  readonly sun: THREE.DirectionalLight
  maxPixelRatio = 2
  /** Сколько миллисекунд отдыхать между кадрами фона: 24 это 30 кадров в секунду, 57 это 15. */
  rest = 24
  /** Часы игры: идут со скоростью игры и стоят на паузе. По ним живут частицы. */
  readonly clock = { value: 0 }
  /** Часы фона: идут ровно, пока сцена рисуется. */
  readonly breath = { value: 0 }
  /** Вызывается перед кадром и после него: камера, подписи поверх сцены. */
  readonly beforeRender = new Set<(dt: number) => void>()
  readonly afterRender = new Set<() => void>()
  private readonly tasks = new Set<Task>()
  private readonly ambient = new Set<(dt: number) => void>()
  private readonly resizeHooks = new Set<(w: number, h: number) => void>()
  private dirty = true
  private queued = false
  /** Ожидание следующего кадра фона: любое настоящее движение его обрывает. */
  private nap = 0
  private asleep = true
  private last = 0
  private time = 0
  private pace = 1
  private alive = false
  private byHand = false
  private slowUntil = 0
  private slowBy = 1
  private readonly adaptive: boolean
  /** Средняя длина кадра в движении, нынешняя чёткость и когда её попробовать вернуть. */
  private load = 1 / 60
  private measured = 0
  private ratio = 1
  private retry = 0
  private patience = 20000
  /** Видеокарта слабая даже на низкой чёткости. */
  private lame = false
  private odd = false

  constructor(canvas: HTMLCanvasElement, o: StageOptions = {}) {
    this.canvas = canvas
    this.adaptive = !!o.adaptive
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: o.background === null, powerPreference: 'high-performance' })
    this.renderer.outputColorSpace = THREE.SRGBColorSpace
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.renderer.toneMappingExposure = o.exposure ?? 1
    this.renderer.shadowMap.enabled = true
    this.renderer.shadowMap.type = THREE.PCFShadowMap
    // Тени пересчитываются, только когда движутся предметы: фон их не трогает.
    this.renderer.shadowMap.autoUpdate = false
    if (o.background !== null) this.scene.background = new THREE.Color(o.background ?? '#101218')

    const pmrem = new THREE.PMREMGenerator(this.renderer)
    this.scene.environment = pmrem.fromScene(o.room ?? new RoomEnvironment(), 0.04).texture
    this.scene.environmentIntensity = o.ambient ?? 0.55
    pmrem.dispose()

    const s = o.sun ?? {}
    this.sun = new THREE.DirectionalLight(s.color ?? '#ffe2b8', s.intensity ?? 3)
    this.sun.position.set(...(s.position ?? [6, 12, 8]))
    this.sun.castShadow = true
    this.sun.shadow.mapSize.setScalar(s.mapSize ?? 2048)
    this.sun.shadow.bias = -0.0004
    this.sun.shadow.normalBias = 0.03
    this.sun.shadow.radius = 4
    const a = s.area ?? 10, cam = this.sun.shadow.camera
    cam.left = cam.bottom = -a; cam.right = cam.top = a; cam.near = 0.5; cam.far = 60
    this.scene.add(this.sun, this.sun.target)

    this.camera = new THREE.PerspectiveCamera(o.fov ?? 32, 1, 0.1, 200)
    new ResizeObserver(() => this.resize()).observe(canvas)
    document.addEventListener('visibilitychange', () => this.wake())
    this.resize()
    this.wake()
  }

  /** Множитель времени для всех анимаций сцены. Ноль это пауза. */
  get speed() { return this.pace }
  set speed(v: number) { this.pace = v; this.wake() }

  /** Живёт ли фон. Выключен в покое, под чужим окном и по настройке. */
  get lively() { return this.alive }
  set lively(on: boolean) { if (this.alive !== on) { this.alive = on; this.wake() } }

  invalidate() { this.dirty = true; this.wake() }

  /** Функция вызывается каждый кадр, пока не вернёт false. Возвращает отмену. */
  animate(task: Task): () => void {
    this.tasks.add(task)
    this.wake()
    return () => { if (this.tasks.delete(task)) this.invalidate() }
  }

  /** Движение фона. Вместе с игрой рисуется каждый кадр, в покое не чаще 30 раз в секунду. */
  breathe(task: (dt: number) => void) { this.ambient.add(task) }

  /** Замедлить игру на миг удара. Несколько ударов подряд не складываются. */
  hold(seconds: number, by = 0.08) {
    const until = performance.now() + seconds * 1000
    this.slowBy = this.slowUntil > performance.now() ? Math.min(this.slowBy, by) : by
    this.slowUntil = Math.max(this.slowUntil, until)
  }

  onResize(hook: (w: number, h: number) => void) { this.resizeHooks.add(hook); hook(this.canvas.clientWidth, this.canvas.clientHeight) }

  /** Точка сцены в пикселях окна: сюда ставятся подписи интерфейса. */
  project(point: THREE.Vector3): { x: number; y: number; visible: boolean } {
    const v = probe.copy(point).project(this.camera)
    return { x: ((v.x + 1) / 2) * this.canvas.clientWidth, y: ((1 - v.y) / 2) * this.canvas.clientHeight, visible: v.z < 1 }
  }

  /** Обратно к project: точка сцены на высоте `height`, которую видно в этих пикселях окна. */
  unproject(x: number, y: number, height: number): THREE.Vector3 {
    const eye = this.camera.position, way = new THREE.Vector3((x / this.canvas.clientWidth) * 2 - 1, 1 - (y / this.canvas.clientHeight) * 2, 0.5).unproject(this.camera).sub(eye)
    return way.multiplyScalar((height - eye.y) / way.y).add(eye)
  }

  renderNow(shadows = true) {
    this.renderer.shadowMap.needsUpdate = shadows
    this.renderer.render(this.scene, this.camera)
    this.dirty = false
    for (const hook of this.afterRender) hook()
  }

  /** Ручной ход для снимков: кадры идут только по step(). */
  set manual(on: boolean) { this.byHand = on; this.wake() }
  step(dt: number, draw = true) { this.run(dt * this.pace, dt, true); if (draw) this.renderNow() }

  private resize() {
    const w = this.canvas.clientWidth || innerWidth, h = this.canvas.clientHeight || innerHeight
    // Новое окно начинаем с полной чёткости.
    this.ratio = Math.min(devicePixelRatio, this.maxPixelRatio)
    this.renderer.setPixelRatio(this.ratio)
    this.renderer.setSize(w, h, false)
    this.camera.aspect = w / h
    this.camera.updateProjectionMatrix()
    for (const hook of this.resizeHooks) hook(w, h)
    this.invalidate()
  }

  private get playing() { return this.tasks.size > 0 && this.pace > 0 }

  private wake() {
    if (this.nap) { clearTimeout(this.nap); this.nap = 0 }
    if (this.queued || this.byHand) return
    this.queued = true
    requestAnimationFrame(this.frame)
  }

  private run(dt: number, real: number, playing: boolean) {
    if (playing) {
      this.time += dt
      for (const task of [...this.tasks]) if (task(dt, this.time) === false) this.tasks.delete(task)
    }
    this.clock.value += playing ? dt : real
    this.breath.value += real
    if (this.alive) for (const task of this.ambient) task(real)
    for (const hook of this.beforeRender) hook(real)
  }

  /**
   * Кадры в движении долго тяжелее нормы: чёткость плавно убывает, а когда убавлять уже нечего, тени считаются через кадр.
   * Помеха могла быть чужой и уйти, поэтому изредка пробуем вернуть чёткость, каждый раз ждём вдвое дольше.
   */
  private weigh(real: number) {
    this.load += (real - this.load) * 0.05
    if (++this.measured < 45) return
    const full = Math.min(devicePixelRatio, this.maxPixelRatio), now = performance.now()
    if (this.load > 0.0205) {
      if (this.ratio > LEAST) this.sharpen(Math.max(LEAST, this.ratio * Math.max(0.85, Math.sqrt(0.0165 / this.load))))
      else if (this.load > 0.0225) this.lame = true
      this.retry = now + this.patience
    } else if (this.ratio < full && this.load < 0.0175 && now > this.retry) {
      this.patience *= 2; this.retry = now + this.patience
      this.sharpen(Math.min(full, this.ratio * 1.15))
    } else return
    this.measured = 0
    this.load = 1 / 60
  }
  private sharpen(ratio: number) { this.ratio = ratio; this.renderer.setPixelRatio(ratio); this.invalidate() }

  private frame = (now: number) => {
    this.queued = false
    if (document.hidden || this.byHand) { this.asleep = true; return }
    const playing = this.playing, breathing = this.alive && this.ambient.size > 0 && this.pace > 0
    if (playing || breathing || this.dirty) {
      // После сна прошлый кадр был давно: движение начинается с обычного шага, а не с рывка.
      const real = this.asleep ? 1 / 60 : Math.min(0.05, (now - this.last) / 1000)
      this.last = now
      const slow = now < this.slowUntil ? this.slowBy : 1
      this.odd = !this.odd
      // На слабой видеокарте тени в движении считаются через кадр: глаз этого не ловит.
      const moved = (playing && (!this.lame || this.odd)) || (this.dirty && !playing)
      this.run(real * this.pace * slow, real, playing)
      this.renderNow(moved)
      if (this.adaptive && playing && !this.asleep) this.weigh(real)
    }
    this.asleep = false
    if (this.playing || this.dirty) this.wake()
    else if (breathing) this.nap = window.setTimeout(() => { this.nap = 0; this.wake() }, this.rest)
    else this.asleep = true
  }
}
const probe = new THREE.Vector3()

/** Луч из мыши в сцену: ближайший объект из списка или null. */
export class Picker {
  private readonly ray = new THREE.Raycaster()
  private readonly point = new THREE.Vector2()
  private readonly stage: Stage
  constructor(stage: Stage) { this.stage = stage }
  at(e: { clientX: number; clientY: number }, targets: THREE.Object3D[]): THREE.Intersection | null {
    const r = this.stage.canvas.getBoundingClientRect()
    this.point.set(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1)
    this.ray.setFromCamera(this.point, this.stage.camera)
    return this.ray.intersectObjects(targets, true)[0] ?? null
  }
}
