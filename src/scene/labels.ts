import * as THREE from 'three'
import type { Pips } from '../core/types.ts'
import { faceSvg, glyphSvg, type MarkId } from '../ui/glyphart.ts'
import { ease } from './motion.ts'
import type { Box } from './spread.ts'
import type { Stage } from './stage.ts'

/**
 * Числа и значки над кубиками, домами и клетками. Рисует их видеокарта одним вызовом, поэтому шестьдесят кубиков
 * не заставляют браузер перевёрстывать страницу, а надписи замирают на паузе вместе со сценой.
 * Важные надписи встают первыми, остальные подвигаются или гаснут, но не ложатся друг на друга.
 */
export interface Label {
  /** Точка сцены, над которой стоит надпись. */
  readonly at: THREE.Vector3
  text: string
  /** Высота букв в rem: 1 rem это 16 точек на 1920×1080. */
  size: number
  color: string
  /** Насколько выше точки, в rem. */
  lift: number
  /** Чем больше, тем раньше занимает место. */
  rank: number
  /** Мгновенный толчок размера, сам возвращается к нулю. */
  bump: number
  on: boolean
  /** Стоит точно на своей точке и никому не уступает: число на клетке, сапог на границе. */
  still: boolean
  /** Плотность от 0 до 1: второстепенное число бледнее главного. */
  ink: number
  /** Пролетает мимо: места не занимает, и остальные надписи её не сторонятся. */
  loose: boolean
}
interface Held extends Label { width: number; measured: string; shift: number; show: number; life: number; age: number; key: string }

interface Pin { at: () => THREE.Vector3 | null; body: HTMLElement; w: number; h: number }

/** Буквы нужны только большим числам: «1,25 млн». Остальное говорят значки. */
const CHARS = '0123456789+−-×.,→ млнрдт', FONT = 92, CELL_W = 112, CELL_H = 136, SHEET = 1024, COLS = Math.floor(SHEET / CELL_W)
/** Значки внутри надписей: тот же рисунок, что на картах и табличках. `true`: перечёркнут. */
const PICS = [
  ['points'], ['mult'], ['coin'], ['cells'], ['cells', true], ['copy'], ['forever'], ['wild'], ['glass'], ['wood'], ['grave'], ['die'], ['level'], ['flip'], ['faceUp'], ['faceDown'], ['repeat'], ['house'],
  ['stone'],
  // Грани с точками: костяная и вырезанная в латуни.
  ['f1'], ['f2'], ['f3'], ['f4'], ['f5'], ['f6'], ['cut1'], ['cut2'], ['cut3'], ['cut4'], ['cut5'], ['cut6'],
] as const satisfies readonly (readonly [MarkId | 'stone' | `${'f' | 'cut'}${Pips}`, true?])[]
type PicId = (typeof PICS)[number][0]
/** Значок одним знаком: `'+4 ' + pic('points')`. Камень мостовой это одно касание, два подряд встают вплотную, как под табличкой здания: `pic('stone').repeat(2)`. */
export const pic = (id: PicId, off = false): string => String.fromCharCode(0xe000 + PICS.findIndex(([x, o]) => x === id && !!o === off))
/** Шаг камней на листе: их тёмные швы ложатся друг на друга. */
const STONE = 95
/** Сторона значка на листе и его верх: середина значка стоит на середине цифр. */
const PIC = 100, PIC_TOP = 18
/** Докуда сверху достаёт интерфейс, в rem. */
const ROOF = 7.6
/** Высота таблички казны вместе с крупным итогом, в rem. */
const TALLEST = 12.5
const BASE = 100, PAD = 9, MAX = 720, STRIDE = 12
interface Glyph { u: number; v: number; w: number; left: number; advance: number; art?: true }

export class Labels {
  private readonly stage: Stage
  private readonly root: HTMLElement
  private readonly pinned = new Map<HTMLElement, Pin>()
  private readonly live: Held[] = []
  private readonly placed: { x: number; y: number; w: number; h: number }[] = []
  private readonly glyphs = new Map<string, Glyph>()
  private readonly data = new Float32Array(MAX * STRIDE)
  private readonly buffer = new THREE.InstancedInterleavedBuffer(this.data, STRIDE)
  private readonly geometry = new THREE.InstancedBufferGeometry()
  private readonly mesh: THREE.Mesh
  private readonly sheet = Object.assign(document.createElement('canvas'), { width: SHEET, height: SHEET })
  private readonly size = { value: new THREE.Vector2(1, 1) }
  private count = 0
  private rem = 16
  /** Места, занятые табличками страницы: они лежат поверх сцены, и слово под ними пропало бы. */
  avoid: () => readonly Box[] = () => []

  constructor(stage: Stage, root: HTMLElement) {
    this.stage = stage
    this.root = root
    this.buffer.setUsage(THREE.DynamicDrawUsage)
    const g = this.geometry
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]), 3))
    g.setIndex([0, 2, 1, 0, 3, 2])
    ;['box', 'uvs', 'ink'].forEach((name, i) => g.setAttribute(name, new THREE.InterleavedBufferAttribute(this.buffer, 4, i * 4)))
    const map = new THREE.CanvasTexture(this.sheet)
    map.generateMipmaps = true
    map.minFilter = THREE.LinearMipmapLinearFilter
    map.anisotropy = 4
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: { uMap: { value: map }, uSize: this.size }, vertexShader: VERTEX, fragmentShader: FRAGMENT, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
    }))
    this.mesh.frustumCulled = false
    this.mesh.renderOrder = 60
    this.mesh.visible = false
    stage.scene.add(this.mesh)
    stage.onResize((w, h) => { this.size.value.set(w, h); this.rem = Math.min(30, Math.max(10, Math.min(w / 120, h / 67.5))) })
    stage.beforeRender.add((dt) => this.arrange(dt))
    stage.afterRender.add(() => { for (const [el, pin] of this.pinned) this.put(el, pin) })
    void this.carve(map)
  }

  /** Постоянная надпись: очки кубика, число пачки. Живёт, пока её не снимут через drop. `once`: видна сразу, а не проявляется. */
  hang(size: number, color: string, rank = 0, once = false): Label {
    const l: Held = { at: new THREE.Vector3(), text: '', size, color, lift: 0, rank, bump: 0, on: true, still: false, ink: 1, loose: false, width: 0, measured: '', shift: 0, show: once ? 1 : 0, life: 0, age: 0, key: '' }
    this.live.push(l)
    this.keep()
    return l
  }
  drop(label: Label) { const i = this.live.indexOf(label as Held); if (i >= 0) this.live.splice(i, 1) }

  /** Короткая надпись вылетает вверх и гаснет. Прибавки одного места (`key`) складываются в одно число. */
  pop(text: string, at: THREE.Vector3, o: { color?: string; size?: number; life?: number; rank?: number; key?: string; lift?: number } = {}): Label {
    const same = o.key ? this.live.find((l) => l.key === o.key && l.age < l.life * 0.72) : undefined
    const l = same ?? (this.hang(o.size ?? 1.9, '#ffe9b0') as Held)
    if (!same) { l.at.copy(at); l.show = 1; l.lift = o.lift ?? 0 }
    l.text = text; l.color = o.color ?? '#ffe9b0'; l.size = o.size ?? 1.9; l.rank = o.rank ?? 5; l.life = o.life ?? 0.8; l.key = o.key ?? ''
    // Число, которое ещё растёт, не улетает: держим его на месте и подталкиваем.
    l.age = same ? Math.min(l.age, 0.12) : 0
    l.bump = same ? 0.3 : 0.55
    this.keep()
    return l
  }
  /** Сколько уже показывает растущая прибавка этого места: к ней добавится новая. */
  growing(key: string): string | null { return this.live.find((l) => l.key === key && l.age < l.life * 0.72)?.text ?? null }

  /** Держать элемент страницы над точкой сцены, пока не вызовут отмену. `body` даёт размер: по нему табличка сторонится интерфейса. */
  pin(el: HTMLElement, at: () => THREE.Vector3 | null, body = el): () => void {
    this.root.append(el)
    this.pinned.set(el, { at, body, w: 0, h: 0 })
    new ResizeObserver(() => { const p = this.pinned.get(el); if (p) { p.w = body.offsetWidth; p.h = body.offsetHeight; this.stage.invalidate() } }).observe(body)
    return () => { this.pinned.delete(el); el.remove() }
  }

  /** Записка об испытании справа сверху. В раунде испытания она раскрыта и выше, поэтому меряем её саму: место на странице, а не на экране, потому что она ещё выезжает из-за края. */
  private notice: HTMLElement | null = null
  private corner = { left: Infinity, bottom: 0 }
  private seek() {
    this.notice = document.querySelector('.trial')
    if (this.notice) new ResizeObserver(() => { const { offsetLeft: left, offsetTop: top, offsetHeight: tall } = this.notice!; this.corner = tall ? { left, bottom: top + tall } : { left: Infinity, bottom: 0 }; this.stage.invalidate() }).observe(this.notice)
  }

  private put(el: HTMLElement, { at, w, h }: Pin) {
    const point = at(), p = point && this.stage.project(point)
    if (p) {
      // Сверху справа висит записка об испытании, сверху по всей ширине идёт полоса интерфейса.
      if (!this.notice) this.seek()
      p.y = Math.max(p.y, (ROOF + 0.4) * this.rem + h)
      // Считаем по самой высокой табличке, с итогом: иначе она отпрыгивала бы от записки посреди счёта.
      const beside = p.y - Math.max(h, TALLEST * this.rem) < this.corner.bottom + 0.6 * this.rem
      p.x = Math.min(p.x, (beside ? this.corner.left - 0.7 * this.rem : this.size.value.x - 5 * this.rem) - w / 2)
    }
    const visible = p?.visible ? '' : 'hidden', move = p ? `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px` : ''
    if (el.style.visibility !== visible) el.style.visibility = visible
    if (p && el.style.translate !== move) el.style.translate = move
  }

  private restless = false
  private running = false
  /** Пока надпись летит, проявляется или подвигается, сцене нужны кадры. Неподвижные надписи её не будят. */
  private keep() {
    this.restless = true
    if (this.running) return
    this.running = true
    this.stage.animate(() => { if (this.restless) return true; return (this.running = false) })
  }

  /** Каждый кадр: возраст, место на экране, споры за место и буквы в буфер. */
  private arrange(real: number) {
    const live = this.live, dt = real * Math.max(this.stage.speed, 0)
    this.restless = false
    if (!live.length) { if (this.mesh.visible) { this.mesh.visible = false; this.count = 0 } return }
    for (let i = live.length - 1; i >= 0; i--) {
      const l = live[i]!
      l.bump *= Math.exp(-dt * 13)
      if (l.life > 0 && (l.age += dt) >= l.life) live.splice(i, 1)
    }
    live.sort((a, b) => b.rank - a.rank)
    this.count = 0
    let used = 0
    for (const b of this.avoid()) this.take(used++, b.x, b.y, b.w, b.h)
    for (const l of live) {
      if (l.text !== l.measured) { l.measured = l.text; l.width = this.measure(l.text) }
      const p = this.stage.project(l.at), k = l.life > 0 ? l.age / l.life : 0
      const h = l.size * this.rem, w = (l.width / FONT) * h, rise = l.life > 0 ? ease.out(Math.min(1, k * 1.6)) * 1.5 * this.rem : 0
      // Верхняя полоса занята интерфейсом: надпись заднего ряда не уходит под него.
      const x = p.x, y = Math.max(ROOF * this.rem + h * 0.8, p.y - l.lift * this.rem - rise)
      let want = 0, room = l.on && l.text !== '' && p.visible
      if (room && !l.still) for (let round = 0; round < 3; round++) {
        const hit = this.clash(x, y - want, w, h, used)
        if (!hit) break
        want = y - (hit.y - hit.h * 0.5 - h * 0.46)
        if (want > (l.life > 0 ? 3.4 : 1.5) * this.rem) { room = l.life > 0; break }
      }
      l.shift += (want - l.shift) * Math.min(1, dt * 16)
      const target = room ? (l.life > 0 ? 1 - Math.max(0, (k - 0.72) / 0.28) : 1) : 0
      l.show += (target - l.show) * Math.min(1, dt * 18)
      if (l.life > 0 || l.bump > 0.01 || Math.abs(target - l.show) > 0.02 || Math.abs(want - l.shift) > 0.5) this.restless = true
      if (room && !l.loose) this.take(used++, x, y - want, w, h * 0.86)
      if (l.show > 0.02) this.write(l, x, y - l.shift, h * (1 + l.bump) * (l.life > 0 ? Math.min(1, 0.55 + k * 6) : 1), l.show * l.ink)
    }
    this.mesh.visible = this.count > 0
    this.geometry.instanceCount = this.count
    if (!this.count) return
    this.buffer.clearUpdateRanges()
    this.buffer.addUpdateRange(0, this.count * STRIDE)
    this.buffer.needsUpdate = true
  }

  private take(i: number, x: number, y: number, w: number, h: number) { const box = (this.placed[i] ??= { x: 0, y: 0, w: 0, h: 0 }); box.x = x; box.y = y; box.w = w; box.h = h }
  private clash(x: number, y: number, w: number, h: number, used: number) {
    for (let i = 0; i < used; i++) { const b = this.placed[i]!; if (Math.abs(b.x - x) < (b.w + w) / 2 && Math.abs(b.y - y) < (b.h + h * 0.86) / 2) return b }
    return null
  }

  /** Где надпись стоит на экране прямо сейчас: середина и стороны. */
  box(l: Label): Box { const p = this.stage.project(l.at), h = l.size * this.rem * 0.86; return { x: p.x, y: p.y - l.lift * this.rem - h / 2, w: this.wide(l), h } }
  /** Сколько точек в одном rem. */
  get unit() { return this.rem }
  /** Ширина надписи в пикселях: по ней её обходят таблички. */
  wide(l: Label): number { return (this.measure(l.text) / FONT) * l.size * this.rem }
  private measure(text: string) { let w = 0; for (const ch of text) w += this.glyphs.get(ch === '\u00a0' ? ' ' : ch)?.advance ?? 0; return w }

  private write(l: Held, x: number, y: number, h: number, alpha: number) {
    const k = h / FONT, c = shade(l.color), d = this.data
    let pen = x - (l.width / 2) * k
    for (const ch of l.text) {
      const g = this.glyphs.get(ch === '\u00a0' ? ' ' : ch)
      if (!g) continue
      if (ch !== ' ' && ch !== '\u00a0' && this.count < MAX) {
        const o = this.count++ * STRIDE
        d[o] = pen + (g.advance / 2 - g.w / 2) * k; d[o + 1] = y + (CELL_H - BASE) * k; d[o + 2] = g.w * k; d[o + 3] = CELL_H * k
        d[o + 4] = (g.u + g.left) / SHEET; d[o + 5] = g.v / SHEET; d[o + 6] = g.w / SHEET; d[o + 7] = CELL_H / SHEET
        d[o + 8] = c[0]; d[o + 9] = c[1]; d[o + 10] = c[2]
        // Значок несёт свои краски: об этом говорит двойка поверх прозрачности.
        d[o + 11] = g.art ? 2 + alpha : alpha
      }
      pen += g.advance * k
    }
  }

  /** Лист знаков: белая буква с тёмной обводкой, за буквами цветные значки. Рисуем через SVG, только он умеет ровные цифры этого шрифта. */
  private async carve(map: THREE.Texture) {
    const c = this.sheet.getContext('2d', { willReadFrequently: true })!
    const spot = (i: number) => ({ x: (i % COLS) * CELL_W, y: Math.floor(i / COLS) * CELL_H })
    try {
      const faces = await Promise.all(['latin', 'cyrillic'].map(async (part) => {
        const blob = await (await fetch(`${import.meta.env.BASE_URL}ui/fonts/alegreya-sans-${part}-800-normal.woff2`)).blob()
        const url = await new Promise<string>((ok) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.readAsDataURL(blob) })
        return `@font-face{font-family:G${part};font-weight:800;src:url(${url}) format("woff2")}`
      }))
      const texts = [...CHARS].map((ch, i) => { const p = spot(i); return `<text x="${p.x + 18}" y="${p.y + BASE}">${ch}</text>` }).join('')
      const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET}" height="${SHEET}"><style>${faces.join('')}text{font:800 ${FONT}px Glatin,Gcyrillic,sans-serif;font-variant-numeric:lining-nums tabular-nums;fill:#fff;stroke:#000;stroke-width:17px;stroke-linejoin:round;paint-order:stroke}</style>${texts}</svg>`
      const img = new Image()
      img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
      await img.decode()
      // Шрифт внутри картинки оживает чуть позже самой картинки: рисуем, пока не проступят буквы.
      for (let i = 0; ; i++) {
        c.drawImage(img, 0, 0)
        const ink = c.getImageData(0, 0, CELL_W * 2, CELL_H).data
        if (ink.some((v) => v > 120)) break
        if (i > 40) throw new Error('Шрифт не проступил')
        await new Promise((ok) => setTimeout(ok, 40))
      }
      c.clearRect(0, 0, SHEET, SHEET)
      c.drawImage(img, 0, 0)
    } catch {
      c.font = `800 ${FONT}px "Alegreya Sans", sans-serif`; c.lineJoin = 'round'; c.lineWidth = 17
      ;[...CHARS].forEach((ch, i) => { const p = spot(i); c.strokeStyle = '#000'; c.strokeText(ch, p.x + 18, p.y + BASE); c.fillStyle = '#fff'; c.fillText(ch, p.x + 18, p.y + BASE) })
    }
    // Ширину букв берём с самого листа: так она верна для любого шрифта.
    const px = c.getImageData(0, 0, SHEET, SHEET).data
    let digit = 0
    ;[...CHARS].forEach((ch, i) => {
      const p = spot(i)
      let from = CELL_W, to = 0
      for (let x = 0; x < CELL_W; x++) for (let y = 0; y < CELL_H; y += 2) if (px[((p.y + y) * SHEET + p.x + x) * 4]! > 120) { from = Math.min(from, x); to = Math.max(to, x) }
      const ink = Math.max(0, to - from + 1), left = Math.max(0, from - PAD)
      if (ch >= '0' && ch <= '9') digit = Math.max(digit, ink)
      this.glyphs.set(ch, ch === ' ' ? { u: 0, v: 0, w: 0, left: 0, advance: 24 } : { u: p.x, v: p.y, left, w: Math.min(CELL_W - left, ink + PAD * 2), advance: ink + 7 })
    })
    for (let n = 0; n < 10; n++) this.glyphs.get(String(n))!.advance = digit + 6
    // Тёмная кайма отделяет значок от пёстрого города, под прозрачной половиной копии её нет.
    const rim = '<filter id="rim" x="-10%" y="-10%" width="120%" height="120%"><feMorphology in="SourceAlpha" operator="dilate" radius="4" result="fat"/><feFlood flood-color="#21130a"/><feComposite in2="fat" operator="in"/><feComposite in2="SourceAlpha" operator="out" result="edge"/><feMerge><feMergeNode in="edge"/><feMergeNode in="SourceGraphic"/></feMerge></filter>'
    const slab = '<linearGradient id="slab" x1="0" y1="0" x2=".26" y2="1"><stop stop-color="#f7e8ca"/><stop offset=".55" stop-color="#dcc7a0"/><stop offset="1" stop-color="#c2aa82"/></linearGradient>'
    const facePips = (id: string) => Number(/^(?:f|cut)([1-6])$/.exec(id)?.[1] ?? 0) as Pips | 0
    const drawn = (id: PicId) => { const pips = facePips(id); return pips ? faceSvg(pips).replace('#fbf1dc', id.startsWith('cut') ? '#f2c14e' : '#fbf1dc') : glyphSvg(id as MarkId) }
    const put = (id: PicId, x: number, y: number, side: number) => drawn(id).replace('<svg ', `<svg x="${x}" y="${y}" width="${side}" height="${side}" `)
    const art = PICS.map(([id, off], i) => {
      const p = spot(CHARS.length + i), x = p.x + (CELL_W - PIC) / 2, y = p.y + PIC_TOP
      // Тот же камень, что в signs.css: светлая плитка в общем тёмном шве.
      if (id === 'stone') return `<g transform="translate(${p.x} ${p.y + PIC_TOP})"><rect x="2" width="108" height="100" rx="20" fill="#23160d"/><rect x="14" y="13" width="84" height="74" rx="10" fill="#97805b"/><rect x="14" y="13" width="84" height="66" rx="10" fill="#fff6e0"/><rect x="14" y="19" width="84" height="60" rx="9" fill="url(#slab)"/></g>`
      if (!off) return `<g filter="url(#rim)">${put(id, x, y, PIC)}</g>`
      // «Нельзя» рисуем дорожным знаком: на камнях и в толпе он виден издалека.
      const c = PIC / 2, d = 29
      return `<g transform="translate(${x} ${y})" filter="url(#rim)"><circle cx="${c}" cy="${c}" r="42" fill="#fbf1dc" stroke="#cf2f1c" stroke-width="11"/>${put(id, 22, 20, 58)}<path d="M${c - d} ${c + d}L${c + d} ${c - d}" stroke="#cf2f1c" stroke-width="10"/></g>`
    }).join('')
    const page = new Image()
    page.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${SHEET}" height="${SHEET}">${rim}${slab}${art}</svg>`)
    await page.decode().then(() => c.drawImage(page, 0, 0), () => {})
    PICS.forEach(([id, off], i) => { const p = spot(CHARS.length + i); this.glyphs.set(pic(id, off), { u: p.x, v: p.y, left: 0, w: CELL_W, advance: id === 'stone' ? STONE : PIC + 6, art: true }) })
    for (const l of this.live) l.measured = ''
    map.needsUpdate = true
    this.stage.invalidate()
  }
}

const shades = new Map<string, readonly [number, number, number]>()
function shade(css: string) {
  let c = shades.get(css)
  if (!c) { const k = new THREE.Color().setStyle(css, THREE.LinearSRGBColorSpace); shades.set(css, (c = [k.r, k.g, k.b])) }
  return c
}

const VERTEX = /* glsl */`
attribute vec4 box, uvs, ink;
uniform vec2 uSize;
varying vec2 vUv; varying vec4 vInk;
void main() {
  vec2 px = box.xy + vec2(position.x, position.y - 1.) * box.zw;
  gl_Position = vec4(px.x / uSize.x * 2. - 1., 1. - px.y / uSize.y * 2., 0., 1.);
  vUv = vec2(uvs.x + position.x * uvs.z, 1. - (uvs.y + position.y * uvs.w));
  vInk = ink;
}`
const FRAGMENT = /* glsl */`
uniform sampler2D uMap;
varying vec2 vUv; varying vec4 vInk;
void main() {
  vec4 m = texture2D(uMap, vUv);
  if (vInk.a > 1.5) { m.a *= vInk.a - 2.; if (m.a < .01) discard; gl_FragColor = m; return; }
  float a = clamp((m.a - .5) * 1.35 + .5, 0., 1.) * vInk.a;
  if (a < .01) discard;
  gl_FragColor = vec4(mix(vec3(.13, .075, .04), vInk.rgb, clamp(m.r * 1.15, 0., 1.)), a);
}`
