import * as THREE from 'three'
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js'
import type { DieKindDef, DieKindId, Pips } from '../core/types.ts'
import { wasPips, type Cut } from '../scene/remade.ts'
import { DICE } from '../content/index.ts'
import { DIE, DieView } from '../scene/die.ts'
import { h } from './dom.ts'
import { pip } from './look.ts'
import { dieGhost } from './sheets.ts'

// Портреты кубиков для карт, лавки и справочника. Снимаются один раз с тех же трёхмерных кубиков, что лежат в лотке.
const SIDE = 224
/** Каждый портрет готов сам по себе: первые видны сразу, остальных никто не ждёт. */
const shots = new Map(DICE.map((d) => {
  let give!: (src: string) => void
  const src = new Promise<string>((ok) => { give = ok })
  return [d.id, { src, give }] as const
}))
/** Готовые портреты: такой встаёт сразу. */
const taken = new Map<DieKindId, string>()
let started = false

const pause = () => new Promise((ok) => setTimeout(ok))
const cast = (def: DieKindDef) => new DieView({ kind: def.id, faces: (def.faces ?? [1, 2, 3, 4, 5, 6]).map((pips) => ({ pips: pips as Pips, engraved: 0 })) })

/** Есть ли на снимке свет. Костяной кубик светлый: чёрным он выходит, только когда сбилась видеокарта. */
function lit(shot: HTMLCanvasElement): boolean {
  const c = Object.assign(document.createElement('canvas'), { width: 8, height: 8 }).getContext('2d')!
  c.drawImage(shot, 0, 0, 8, 8)
  return c.getImageData(0, 0, 8, 8).data.some((x, i) => i % 4 < 3 && x > 80)
}

/** Снять все портреты. false: первый вышел чёрным, и в этом контексте другого уже не выйдет. `last`: берём, что есть. */
async function shoot(last: boolean): Promise<boolean> {
  await pause()
  const canvas = Object.assign(document.createElement('canvas'), { width: SIDE, height: SIDE })
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true })
  renderer.setSize(SIDE, SIDE, false)
  renderer.toneMapping = THREE.NeutralToneMapping
  const scene = new THREE.Scene(), pmrem = new THREE.PMREMGenerator(renderer)
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture
  scene.environmentIntensity = 0.8
  const sun = new THREE.DirectionalLight('#ffdca8', 3.2)
  sun.position.set(-3, 8, 5)
  scene.add(sun)
  const camera = new THREE.PerspectiveCamera(18, 1, 0.1, 20)
  camera.position.set(0, 1.62, 1.75)
  camera.lookAt(0, 0, 0)
  // Программ видеокарты всего две, для плотных и прозрачных кубиков: собираем обе в стороне, чтобы кадр игры не замер.
  const samples = DICE.filter((d) => d.id === 'bone' || d.id === 'glass').map(cast)
  scene.add(...samples.map((v) => v.object))
  await renderer.compileAsync(scene, camera)
  for (const v of samples) v.dispose()
  let good = true
  // Костяной кубик в списке первый: по нему и видно, удалась ли съёмка.
  for (const def of DICE) {
    const view = cast(def)
    view.lay(def.id === 'loaded' ? 0 : 4, 0.52)
    view.object.scale.setScalar(def.id === 'double' ? 1.02 : 1.2)
    view.object.position.y = -DIE * 0.02
    scene.add(view.object)
    renderer.render(scene, camera)
    good = last || def.id !== 'bone' || lit(canvas)
    if (good) {
      const src = canvas.toDataURL('image/webp', 0.92)
      taken.set(def.id, src)
      shots.get(def.id)!.give(src)
    }
    view.dispose()
    if (!good) break
    await pause()
  }
  scene.environment.dispose()
  pmrem.dispose()
  renderer.dispose()
  renderer.forceContextLoss()
  return good
}

export function warmDice() {
  if (started) return
  started = true
  // Движок Safari, занятый масками силуэтов, может отдать чёрный кадр: снимаем заново, но не больше пяти раз.
  void (async () => { for (let i = 1; !(await shoot(i === 5)); i++) await new Promise((ok) => setTimeout(ok, 400)) })()
}

export function dieFigure(kind: DieKindId, cls = ''): HTMLElement {
  const img = h('img', { class: `fig fig-die ${cls}`, alt: '', draggable: 'false' }), ready = taken.get(kind)
  if (ready) { img.src = ready; return img }
  warmDice()
  const shot = shots.get(kind)
  if (shot) dieGhost(img, shot.src.then((src) => { img.src = src }))
  return img
}

/** Грань кубика рисунком. Переделанная латунная, и сверху на ней видно, какой она была, как и на самом кубике. `alone`: прежняя уже стоит рядом. */
export function faceOf(die: Cut, i: number, alone = false): HTMLElement {
  const f = die.faces[i]!, was = wasPips(die, i), now = pip(f.pips, `${f.gold ? 'gold' : ''}${was ? ' cut' : ''}`)
  return was && !alone ? h('span', { class: 'face-cut' }, now, pip(was, 'was')) : now
}
