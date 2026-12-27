import * as THREE from 'three'
import type { Cell, RunState } from '../core/types.ts'
import { banks } from './bridge.ts'
import type { Models } from './models.ts'
import { flip, higher, key, NORTH, quarter, same, STEP, tileModel, tilesOf, WEST, yawTo, type Dir, type Ground, type Tile } from './path.ts'

/** Кусок мостовой: модель, клетка и поворот. */
export interface Slab { id: string; name: string; cell: Cell; at: THREE.Vector3; yaw: number; long: number }

/** Дорога идёт через клетку прямо. */
const straight = (tile: Tile | undefined) => !!tile && tile.arms.length === 2 && same(tile.arms[0]!, flip(tile.arms[1]!))
/** Мосты с горбом: дорога переезжает их прямо. Где она поворачивает, вместо моста лежит плоская площадка. */
export function archesOf(board: Pick<RunState['board'], 'streets' | 'pieces'>): Set<string> {
  const { tiles, over } = tilesOf(board)
  return new Set(board.pieces.filter((p) => p.def === 'bridge').map((p) => key(p.cell)).filter((k) => over.has(k) || straight(tiles.get(k))))
}

/** Мостовая из готовых кусков. Нужна и городу, и призраку новой дороги под мышью. */
export function slabsOf(board: Pick<RunState['board'], 'streets' | 'pieces'>, ground: Ground): Slab[] {
  const { tiles, over } = tilesOf(board), out: Slab[] = []
  const arches = archesOf(board), corners = new Set(board.pieces.filter((p) => p.def === 'bridge' && !arches.has(key(p.cell)) && tiles.has(key(p.cell))).map((p) => key(p.cell)))
  const put = (name: string, cell: Cell, yaw: number, offset?: Dir, long = 1) => {
    const at = ground.at(cell)
    if (offset) { at.x += offset[0] * 0.25; at.z += offset[1] * 0.25 }
    out.push({ id: `${name}|${key(cell)}|${Math.round(yaw * 100)}|${offset?.join() ?? ''}`, name, cell, at, yaw, long })
  }
  const flat = (tile: Tile) => {
    const up = tile.arms.filter((d) => higher(ground, tile.cell, d))
    if (!up.length) { const m = tileModel(tile.arms); put(m.name, tile.cell, m.yaw); return }
    // Склон лежит на нижней клетке и занимает её целиком, прямой или поворотом.
    if (up.length === 1 && tile.arms.length === 2) {
      const high = up[0]!, low = tile.arms.find((d) => !same(d, high))!
      if (same(low, flip(high))) put('road_slope', tile.cell, yawTo(high) - yawTo(NORTH))
      else if (same(high, quarter(low))) put('road_turn_up', tile.cell, yawTo(low))
      else put('road_turn_down', tile.cell, yawTo(high))
      return
    }
    // Ложбина или развилка на склоне: каждая сторона своей половинкой.
    for (const d of tile.arms) {
      if (up.some((u) => same(u, d))) put('road_slope', tile.cell, yawTo(d) - yawTo(NORTH), d, 0.5)
      else put('road_straight', tile.cell, yawTo(d), d, 0.5)
    }
  }
  for (const tile of tiles.values()) {
    if (arches.has(key(tile.cell)) && !over.has(key(tile.cell))) { put('bridge', tile.cell, yawTo(tile.arms[0]!)); continue }
    flat(tile)
    // Дорога поворачивает прямо на мосту: под мостовой лежит настил во всю клетку, перила у него только с закрытых сторон.
    if (corners.has(key(tile.cell))) { const m = tileModel(tile.arms); put(m.name.replace('road', 'deck'), tile.cell, m.yaw) }
  }
  for (const tile of over.values()) put('bridge', tile.cell, yawTo(tile.arms[0]!))
  // Дорога через мост ещё не идёт: он всё равно виден и стоит поперёк реки.
  for (const p of board.pieces) if (p.def === 'bridge' && !tiles.has(key(p.cell))) put('bridge', p.cell, yawTo(banks(ground.land, p.cell) ?? WEST))
  return out
}

const WHITE = new THREE.Color(1, 1, 1), FAR = new THREE.Color(0.52, 0.075, 0.05)
interface Laid extends Slab { age: number; still: boolean }
interface Stack { meshes: THREE.InstancedMesh[]; slabs: Laid[] }
const ROOM = 80
const matrix = new THREE.Matrix4(), turn = new THREE.Quaternion(), place = new THREE.Vector3(), size = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0)

/** Все куски мостовой одной дороги: по одному вызову отрисовки на вид куска. Новые ложатся друг за другом. */
export class Paving {
  readonly group = new THREE.Group()
  /** Камень лёг на место: здесь летит пыль. */
  onLand: ((at: THREE.Vector3) => void) | null = null
  private readonly models: Models
  private readonly material: THREE.Material | null
  private readonly stacks = new Map<string, Stack>()

  private readonly fall: number
  private readonly high: number

  /** `material` перекрашивает мостовую целиком: светящаяся дорога под мышью. `fall` и `high`: сколько секунд и с какой высоты ложится камень. */
  constructor(models: Models, material: THREE.Material | null = null, fall = 0.2, high = STEP * 1.5) { this.models = models; this.material = material; this.fall = fall; this.high = high }

  get slabs(): Laid[] { return [...this.stacks.values()].flatMap((s) => s.slabs) }

  /** `gap`: через сколько секунд ложится следующий новый кусок. Ноль: все сразу. */
  lay(slabs: readonly Slab[], gap = 0, wait = 0) {
    const old = new Map(this.slabs.map((s) => [s.id, s])), next = new Map<string, Laid[]>()
    let line = 0
    for (const s of slabs) {
      const was = old.get(s.id), list = next.get(s.name) ?? []
      list.push(was ?? { ...s, age: gap ? -wait - gap * line++ : this.fall, still: false })
      next.set(s.name, list)
    }
    for (const name of new Set([...this.stacks.keys(), ...next.keys()])) {
      const stack = this.stack(name)
      stack.slabs = next.get(name) ?? []
      for (const s of stack.slabs) s.still = false
      for (const m of stack.meshes) { m.count = Math.min(ROOM, stack.slabs.length); m.visible = m.count > 0 }
    }
    this.dye()
    this.update(0)
  }

  clear() { this.lay([]) }

  private far: ReadonlySet<string> = new Set()
  /** Сюда обычный кубик не доедет: эти камни тёмно-красные. */
  shade(far: ReadonlySet<string>) { this.far = far; this.dye() }
  private dye() {
    for (const { meshes, slabs } of this.stacks.values()) for (const m of meshes) {
      slabs.forEach((s, i) => { if (i < ROOM) m.setColorAt(i, this.far.has(key(s.cell)) ? FAR : WHITE) })
      m.instanceColor!.needsUpdate = true
    }
  }

  /** Пока хоть один кусок летит, отвечает true. */
  update(dt: number): boolean {
    let moving = false
    for (const stack of this.stacks.values()) {
      let wrote = false
      stack.slabs.forEach((s, i) => {
        if (s.still || i >= ROOM) return
        const before = s.age
        s.age += dt
        const k = Math.max(0, Math.min(1, s.age / this.fall))
        if (k >= 1) { s.still = true; if (before < this.fall) this.onLand?.(s.at) }
        else moving = true
        // Кусок падает с ладони высоты и чуть подскакивает: камень тяжёлый, но живой.
        place.copy(s.at); place.y += (1 - k * k) * this.high
        const grow = s.age <= 0 ? 0 : 0.72 + 0.28 * k
        matrix.compose(place, turn.setFromAxisAngle(Y, s.yaw), size.set(grow, grow, grow * s.long))
        for (const m of stack.meshes) m.setMatrixAt(i, matrix)
        wrote = true
      })
      if (wrote) for (const m of stack.meshes) m.instanceMatrix.needsUpdate = true
    }
    return moving
  }

  private stack(name: string): Stack {
    let s = this.stacks.get(name)
    if (!s) {
      s = { slabs: [], meshes: this.models.meshes(name).map((m) => {
        const mesh = new THREE.InstancedMesh(m.geometry, this.material ?? m.material, ROOM)
        mesh.receiveShadow = true
        mesh.renderOrder = 1
        mesh.castShadow = name === 'bridge' || name.startsWith('deck') || name.includes('slope') || name.includes('up') || name.includes('down')
        mesh.frustumCulled = false
        // Краска камней есть с самого начала: иначе первая красная клетка пересобрала бы программу видеокарты.
        mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(ROOM * 3).fill(1), 3)
        this.group.add(mesh)
        return mesh
      }) }
      this.stacks.set(name, s)
    }
    return s
  }
}
