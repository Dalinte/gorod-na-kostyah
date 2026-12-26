import * as THREE from 'three'
import type { LandDef } from '../core/types.ts'
import { Ground, STEP } from './path.ts'
import type { Models } from './models.ts'
import type { Stage } from './stage.ts'

/** Полосы экрана, которые занимает интерфейс, в долях окна 1920×1080. Город помещается между ними. */
const FREE = { top: 120 / 1080, bottom: 290 / 1080, side: 200 / 1920 }
const VIEW = new THREE.Vector3(0, Math.sin(0.89), Math.cos(0.89))

/** Стол, земля, свет и камера. */
export class World {
  readonly stage: Stage
  readonly group = new THREE.Group()
  ground: Ground | null = null
  private readonly models: Models
  private readonly table: THREE.Mesh
  private readonly loaded = new Set<string>()
  private readonly center = new THREE.Vector3()
  private size = new THREE.Vector3(9, 1, 6)

  constructor(stage: Stage, models: Models) {
    this.stage = stage
    this.models = models
    this.table = new THREE.Mesh(new THREE.PlaneGeometry(60, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: wood(), roughness: 0.62 }))
    this.table.receiveShadow = true
    this.table.position.y = -0.4
    // Холодный заполняющий свет справа и тёплый отблеск свечей слева.
    const fill = new THREE.DirectionalLight('#5b6b8c', 0.7)
    fill.position.set(8, 6, -3)
    const candle = new THREE.PointLight('#ff9a3c', 26, 16, 1.7)
    candle.position.set(-4, 2.6, 6.5)
    stage.scene.add(this.table, this.group, fill, candle)
    stage.scene.fog = new THREE.Fog('#1e1410', 16, 34)
    stage.onResize(() => this.frame())
  }

  async show(land: LandDef | null) {
    if (this.ground?.land.id === land?.id) return
    this.group.clear()
    this.ground = land && new Ground(land)
    if (!land) { this.stage.invalidate(); return }
    const url = `./models/land_${land.id}.glb`
    if (!this.loaded.has(url)) {
      try { await this.models.load([url], undefined, `${land.id}:`) } catch { console.info(`Земля «${land.id}» пока без модели`) }
      this.loaded.add(url)
    }
    if (this.models.has(`${land.id}:land`)) {
      const base = this.models.make(`${land.id}:land`)
      this.group.add(base)
      if (this.models.has(`${land.id}:water`)) this.group.add(this.models.make(`${land.id}:water`))
      this.table.position.y = new THREE.Box3().setFromObject(base).min.y
    } else this.group.add(plain(this.ground!))
    const [w, h] = land.size
    this.center.set((w - 1) / 2, 0, (h - 1) / 2)
    this.size.set(w + 2.4, 1, h + 0.8)
    this.group.add(this.stand('gate', [land.gates[0]![0] - 1, land.gates[0]![1]]), this.stand('treasury', [land.treasuries[0]![0] + 1, land.treasuries[0]![1]]))
    this.frame()
  }

  private stand(name: string, cell: readonly [number, number]) {
    const o = this.models.make(name)
    o.position.copy(this.ground!.at(cell))
    return o
  }

  /** Камера отъезжает, пока поле не поместится в свободную середину экрана. */
  frame() {
    const { camera } = this.stage, corner = new THREE.Vector3()
    const w = this.stage.canvas.clientWidth || innerWidth, h = this.stage.canvas.clientHeight || innerHeight
    camera.clearViewOffset()
    const fx = 1 - 2 * FREE.side, fy = 1 - FREE.top - FREE.bottom
    let near = 4, far = 60
    for (let i = 0; i < 24; i++) {
      const d = (near + far) / 2
      camera.position.copy(this.center).addScaledVector(VIEW, d)
      camera.lookAt(this.center)
      camera.updateMatrixWorld()
      let fits = true
      for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) {
        corner.set(this.center.x + x * this.size.x, z < 0 ? STEP * 2 + 0.7 : 0, this.center.z + z * this.size.z).project(camera)
        if (Math.abs(corner.x) > fx || Math.abs(corner.y) > fy) fits = false
      }
      if (fits) far = d
      else near = d
    }
    camera.setViewOffset(w, h, 0, ((FREE.bottom - FREE.top) / 2) * h, w, h)
    this.stage.sun.target.position.copy(this.center)
    this.stage.sun.position.set(this.center.x - 7, 11, this.center.z - 2)
    this.stage.invalidate()
  }
}

/** Доски стола с тёмными краями: рисуем сами, чтобы не везти картинку. */
function wood(): THREE.Texture {
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 }), g = c.getContext('2d')!
  let seed = 11
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 8; i++) {
    const y = i * 128
    g.fillStyle = `hsl(${20 + rnd() * 6} ${42 + rnd() * 10}% ${13 + rnd() * 4}%)`
    g.fillRect(0, y, 1024, 128)
    for (let k = 0; k < 26; k++) {
      g.strokeStyle = `rgba(${rnd() > 0.5 ? '0,0,0' : '190,120,70'},${0.05 + rnd() * 0.1})`
      g.lineWidth = 0.6 + rnd() * 2.2
      const a = y + rnd() * 128
      g.beginPath(); g.moveTo(0, a); g.bezierCurveTo(340, a + (rnd() - 0.5) * 26, 680, a + (rnd() - 0.5) * 26, 1024, a); g.stroke()
    }
    g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, y, 1024, 3)
  }
  const t = new THREE.CanvasTexture(c)
  t.colorSpace = THREE.SRGBColorSpace
  t.wrapS = t.wrapT = THREE.RepeatWrapping
  t.repeat.set(5, 3.4)
  t.anisotropy = 8
  return t
}

/** Простая земля на время, пока модели нет. */
function plain(ground: Ground): THREE.Object3D {
  const group = new THREE.Group(), [w, h] = ground.land.size
  const colors: Record<string, string> = { '.': '#7b9a4a', '~': '#4e8fa8', t: '#3f6b3a', '^': '#8a8378' }
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const kind = ground.land.map[y]![x]!, top = ground.level([x, y]) * STEP - (kind === '~' ? 0.06 : 0)
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.98, top + 0.4, 0.98), new THREE.MeshStandardMaterial({ color: colors[kind], roughness: 0.95 }))
    box.position.set(x, (top - 0.4) / 2, y)
    box.receiveShadow = box.castShadow = true
    group.add(box)
    if (kind === 't' || kind === '^') {
      const bush = new THREE.Mesh(kind === 't' ? new THREE.ConeGeometry(0.34, 0.8, 7) : new THREE.IcosahedronGeometry(0.34, 0), new THREE.MeshStandardMaterial({ color: colors[kind], flatShading: true }))
      bush.position.set(x, top + (kind === 't' ? 0.4 : 0.2), y)
      bush.castShadow = true
      group.add(bush)
    }
  }
  return group
}
