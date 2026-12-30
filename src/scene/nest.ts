import * as THREE from 'three'
import { DIE } from './die.ts'

/**
 * Гнездо: углубление в сукне по форме кубика. Дно лотка нарисовано на странице, поэтому углубление лежит на нём наклейкой:
 * тёмная дальняя стенка, тень у левого края и светлая кромка снизу. Наклонную камеру и сдвиг к краям ряда даёт сама плоскость.
 */
export type NestLook = 'under' | 'free' | 'fresh'

/** Проём чуть шире кубика: вокруг стоящего видна кромка. Наклейка больше проёма: на ней ещё шов и отсвет. */
export const HOLE = DIE * 1.1
const SHEET = DIE * 1.42, S = 256
const maps = new Map<NestLook, THREE.CanvasTexture>()

function draw(look: NestLook): THREE.CanvasTexture {
  const canvas = Object.assign(document.createElement('canvas'), { width: S, height: S }), c = canvas.getContext('2d')!
  const w = (HOLE / SHEET) * S, a = (S - w) / 2, r = w * 0.17, fresh = look === 'fresh', open = look !== 'under'
  const hole = (grow = 0) => { c.beginPath(); c.roundRect(a - grow, a - grow, w + grow * 2, w + grow * 2, r + grow) }
  if (fresh) { c.save(); c.shadowColor = '#ffb93a'; c.shadowBlur = 24; c.fillStyle = '#ffce69'; for (let i = 0; i < 2; i++) { hole(2); c.fill() } c.restore() }
  // Шов вокруг свободного места: такой же, каким прошит сам лоток.
  if (open) { c.save(); c.strokeStyle = fresh ? '#ffedb8' : '#e2a76c'; c.globalAlpha = fresh ? 1 : 0.9; c.lineWidth = 3.8; c.setLineDash([12, 8]); c.lineCap = 'round'; hole(9); c.stroke(); c.restore() }
  c.save(); hole(); c.clip()
  const floor = c.createLinearGradient(0, a, 0, a + w)
  floor.addColorStop(0, '#1b0207'); floor.addColorStop(1, open ? '#4a0a17' : '#380610')
  c.fillStyle = floor; c.fillRect(0, 0, S, S)
  // Дальняя стенка: её видно целиком, свет падает на неё спереди.
  const wall = w * 0.15, back = c.createLinearGradient(0, a, 0, a + wall)
  back.addColorStop(0, open ? '#8a2136' : '#6d1526'); back.addColorStop(1, '#430a16')
  c.fillStyle = back; c.fillRect(0, a, S, wall)
  // Тень от кромки: сверху и слева, как у всего, что вдавлено в стол.
  c.shadowColor = 'rgba(0,0,0,.95)'; c.shadowBlur = 20; c.shadowOffsetX = 7; c.shadowOffsetY = wall * 0.45; c.strokeStyle = '#000'; c.lineWidth = 8
  hole(5); c.stroke()
  // Новое место подсвечено изнутри: свет стоит у ближнего края и не мешает видеть, что это углубление.
  if (fresh) { c.shadowColor = '#0000'; const glow = c.createRadialGradient(S / 2, a + w * 0.95, 4, S / 2, a + w * 0.8, w * 0.78); glow.addColorStop(0, 'rgba(255,196,92,.62)'); glow.addColorStop(1, 'rgba(255,170,60,0)'); c.fillStyle = glow; c.fillRect(0, 0, S, S) }
  c.restore()
  // Кромка: тёмная линия проёма и отсвет на его ближнем крае.
  c.lineWidth = 3; c.strokeStyle = 'rgba(12,0,3,.85)'; hole(); c.stroke()
  const shine = c.createLinearGradient(a, a, a + w, a + w)
  shine.addColorStop(open ? 0.3 : 0.45, 'rgba(255,170,150,0)'); shine.addColorStop(1, fresh ? 'rgba(255,240,190,1)' : open ? 'rgba(244,150,140,.85)' : 'rgba(226,120,120,.6)')
  c.lineWidth = open ? 3.4 : 2.6; c.strokeStyle = shine; hole(3); c.stroke()
  const map = new THREE.CanvasTexture(canvas)
  map.colorSpace = THREE.SRGBColorSpace
  map.anisotropy = 8
  return map
}
const mapOf = (look: NestLook) => { let m = maps.get(look); if (!m) maps.set(look, (m = draw(look))); return m }

const sheet = new THREE.PlaneGeometry(SHEET, SHEET).rotateX(-Math.PI / 2)

export class Nest {
  readonly mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>
  /** Где гнездо и какого оно размера: единица это место под целый кубик. */
  x = 0
  size = 0
  private look: NestLook = 'under'

  constructor() {
    this.mesh = new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ map: mapOf('under'), transparent: true, depthWrite: false, toneMapped: false }))
    // Ниже теней и света: и то и другое ложится поверх гнезда.
    this.mesh.renderOrder = -3
    this.mesh.position.y = -0.016
  }
  show(look: NestLook) { if (look === this.look) return; this.look = look; this.mesh.material.map = mapOf(look) }
  put() { this.mesh.position.x = this.x; this.mesh.scale.setScalar(Math.max(0.001, this.size)); this.mesh.visible = this.size > 0.02 }
  dispose() { this.mesh.removeFromParent(); this.mesh.material.dispose() }
}
