import * as THREE from 'three'
import type { Pips } from '../core/types.ts'
import { h } from '../ui/dom.ts'
import { DIE, DieView } from './die.ts'
import { DUST } from './faces.ts'
import type { Fx } from './fx.ts'
import type { Labels } from './labels.ts'
import type { Stage } from './stage.ts'

/** Кубик в ожидании крупнее городского: на пустом столе он один. */
const SCALE = 2, EDGE = DIE * SCALE, STEP = 0.5
/** Переваливается по кругу: вправо, от зрителя, влево, к зрителю. */
const ROUND: readonly (readonly [number, number])[] = [[1, 0], [0, -1], [-1, 0], [0, 1]]

/** Пока дома едут по сети, по тёмному столу перекатывается кубик: игра жива, город в пути. */
export class Wait {
  private readonly stage: Stage
  private readonly fx: Fx
  private readonly labels: Labels
  private readonly note = h('div', { class: 'waiting', role: 'status' }, h('span', null, 'Расставляем город на столе'))
  private readonly centre = new THREE.Vector3()
  private die: DieView | null = null
  private stop: (() => void) | null = null
  private unpin: (() => void) | null = null

  constructor(stage: Stage, fx: Fx, labels: Labels) { this.stage = stage; this.fx = fx; this.labels = labels }

  get on() { return this.stop !== null }

  /** `at` это точка стола, вокруг которой ходит кубик. */
  show(at: THREE.Vector3) {
    if (this.stop) return
    this.centre.copy(at)
    const die = (this.die = new DieView({ kind: 'bone', faces: ([1, 2, 3, 4, 5, 6] as Pips[]).map((pips) => ({ pips, engraved: 0 })) }))
    die.lay(4)
    die.object.scale.setScalar(SCALE)
    this.stage.scene.add(die.object)
    const from = at.clone().add(new THREE.Vector3(-EDGE / 2, 0, EDGE / 2)), base = die.object.quaternion.clone(), axis = new THREE.Vector3(), way = new THREE.Vector3()
    let t = 0, side = 0, thud = false
    const place = () => {
      const [x, z] = ROUND[side]!, k = Math.min(1, t / (STEP * 0.72)), tilt = (k ** 1.6 * Math.PI) / 2
      way.set(x, 0, z)
      // Кубик опирается на ребро: медленно переваливается и быстро падает на грань.
      die.object.position.copy(from).addScaledVector(way, (0.5 - Math.SQRT1_2 * Math.cos(tilt + Math.PI / 4)) * EDGE)
      die.object.position.y = at.y + (EDGE / 2) * (Math.cos(tilt) + Math.sin(tilt))
      die.object.quaternion.setFromAxisAngle(axis.set(z, 0, -x), tilt).multiply(base)
      if (k >= 1 && !thud) { thud = true; this.fx.burst(DUST, 3, way.copy(die.object.position).setY(at.y + 0.03), undefined, -99, 0.9) }
    }
    place()
    this.stop = this.stage.animate((dt) => {
      t += dt
      if (t >= STEP) {
        t = STEP; place()
        base.copy(die.object.quaternion); from.addScaledVector(way.set(ROUND[side]![0], 0, ROUND[side]![1]), EDGE)
        t = 0; thud = false; side = (side + 1) % ROUND.length
      }
      place()
    })
    this.unpin = this.labels.pin(this.note, () => this.centre)
  }

  hide() {
    this.stop?.(); this.unpin?.(); this.die?.dispose()
    this.stop = this.unpin = this.die = null
  }
}
