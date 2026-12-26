import * as THREE from 'three'
import type { Building, Cell, PlacedPiece, RunState } from '../core/types.ts'
import type { Models } from './models.ts'
import type { Stage } from './stage.ts'
import { ease, tween } from './motion.ts'
import { between, flip, higher, key, lineOf, NORTH, quarter, same, SOUTH, tileModel, tilesOf, yawTo, type Dir, type Ground, type Tile } from './path.ts'

export interface House { id: number; def: string; level: number; cell: Cell; group: THREE.Group; body: THREE.Object3D }

/** Всё, что игрок строит: здания, улица и детали. Держит сцену в согласии с состоянием забега. */
export class City {
  readonly group = new THREE.Group()
  readonly houses = new Map<number, House>()
  /** Мостовая и детали: на время примерки новой улицы призрак прячет её. */
  readonly street = new THREE.Group()
  private readonly stage: Stage
  private readonly models: Models
  private ground!: Ground
  private streetKey = ''

  constructor(stage: Stage, models: Models) {
    this.stage = stage
    this.models = models
    this.group.add(this.street)
  }

  clear() {
    for (const h of this.houses.values()) h.group.removeFromParent()
    this.houses.clear()
    this.street.clear()
    this.streetKey = ''
  }

  sync(run: RunState, ground: Ground, animate: boolean) {
    this.ground = ground
    const alive = new Set(run.board.buildings.map((b) => b.id))
    for (const [id, h] of this.houses) if (!alive.has(id)) { this.houses.delete(id); this.leave(h, animate) }
    for (const b of run.board.buildings) this.place(b, animate)
    this.pave(run)
    this.stage.invalidate()
  }

  /** Здание отвечает кубику: приседает и подпрыгивает. */
  bounce(id: number, power = 1) {
    const h = this.houses.get(id)
    if (!h) return
    void tween(this.stage, 0.34, (k) => {
      const s = Math.sin(k * Math.PI * 2) * (1 - k) * 0.2 * power
      h.body.scale.set(1 - s * 0.6, 1 + s, 1 - s * 0.6)
      h.body.position.y = Math.max(0, Math.sin(k * Math.PI)) * 0.07 * power
    }, ease.linear)
  }

  private place(b: Building, animate: boolean) {
    const old = this.houses.get(b.id)
    if (old && old.level === b.level) {
      if (!same(old.cell, b.cell)) {
        const from = old.group.position.clone(), to = this.ground.at(b.cell)
        old.cell = b.cell
        if (animate) void tween(this.stage, 0.4, (k) => { old.group.position.lerpVectors(from, to, k); old.group.position.y += Math.sin(k * Math.PI) * 0.8 }, ease.inOut)
        else old.group.position.copy(to)
      }
      return
    }
    old?.group.removeFromParent()
    const group = new THREE.Group(), body = this.models.make(b.def)
    group.position.copy(this.ground.at(b.cell))
    group.add(body)
    if (this.models.has('level_' + b.level)) group.add(this.models.make('level_' + b.level))
    this.group.add(group)
    this.houses.set(b.id, { id: b.id, def: b.def, level: b.level, cell: b.cell, group, body })
    if (!animate) return
    const y = group.position.y
    void tween(this.stage, 0.38, (k) => { group.position.y = y + (1 - k) * 1.6; group.scale.setScalar(0.7 + k * 0.3) }, ease.in).then(() => this.bounce(b.id, 1.4))
  }

  private leave(h: House, animate: boolean) {
    if (!animate) { h.group.removeFromParent(); return }
    void tween(this.stage, 0.25, (k) => h.group.scale.setScalar(1 - k)).then(() => h.group.removeFromParent())
  }

  /** Улица собирается заново только когда изменилась. */
  private pave(run: RunState) {
    const now = JSON.stringify([run.board.streets, run.board.pieces, run.land])
    if (now === this.streetKey) return
    this.streetKey = now
    this.street.clear()
    for (const o of roadObjects(run.board, this.ground, this.models)) this.street.add(o)
    for (const p of run.board.pieces) if (p.def !== 'bridge') this.street.add(this.piece(p, run))
  }

  private piece(p: PlacedPiece, run: RunState) {
    const o = this.models.make(p.def)
    const line = run.board.streets.map(lineOf).find((l) => l.some((c) => same(c, p.cell)))!, i = line.findIndex((c) => same(c, p.cell))
    o.position.copy(this.ground.at(p.cell))
    // Указатель стоит в углу клетки лицом к игроку, остальное лежит вдоль улицы.
    if (!p.def.startsWith('sign')) o.rotation.y = yawTo(line[i + 1] ? between(p.cell, line[i + 1]!) : SOUTH)
    return o
  }
}

/** Мостовая из готовых кусков. Нужна и городу, и призраку новой улицы под мышью: `mark` красит кусок по его клетке. */
export function roadObjects(board: Pick<RunState['board'], 'streets' | 'pieces'>, ground: Ground, models: Models, mark?: (o: THREE.Object3D, cell: Cell) => void): THREE.Object3D[] {
  const { tiles, over } = tilesOf(board), out: THREE.Object3D[] = []
  const bridges = new Set(board.pieces.filter((p) => p.def === 'bridge').map((p) => key(p.cell)))
  const put = (name: string, cell: Cell, yaw: number, offset?: Dir, length = 1) => {
    const o = models.make(name)
    o.position.copy(ground.at(cell))
    if (offset) { o.position.x += offset[0] * 0.25; o.position.z += offset[1] * 0.25 }
    o.rotation.y = yaw
    o.scale.z = length
    mark?.(o, cell)
    out.push(o)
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
    if (bridges.has(key(tile.cell)) && !over.has(key(tile.cell))) put('bridge', tile.cell, yawTo(tile.arms[0]!))
    else flat(tile)
  }
  for (const tile of over.values()) put('bridge', tile.cell, yawTo(tile.arms[0]!))
  return out
}

/** На сколько кубик выше мостовой на клетке: горб моста. */
export const hump = (bridge: boolean) => (bridge ? 0.23 : 0)
