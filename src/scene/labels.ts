import * as THREE from 'three'
import type { Stage } from './stage.ts'

/** Живые надписи над сценой: прибавки, очки кубиков, весы. Каждый кадр встают над своей точкой. */
export class Labels {
  private readonly stage: Stage
  private readonly root: HTMLElement
  private readonly pinned = new Map<HTMLElement, () => THREE.Vector3 | null>()
  private readonly free: HTMLElement[] = []

  constructor(stage: Stage, root: HTMLElement) {
    this.stage = stage
    this.root = root
    stage.afterRender.add(() => { for (const [el, at] of this.pinned) this.put(el, at()) })
  }

  /** Держать элемент над точкой, пока не вызовут отмену. */
  pin(el: HTMLElement, at: () => THREE.Vector3 | null): () => void {
    this.root.append(el)
    this.pinned.set(el, at)
    this.put(el, at())
    return () => { this.pinned.delete(el); el.remove() }
  }

  /** Число вылетает вверх и гаснет. */
  pop(text: string, at: THREE.Vector3, kind: string) {
    const el = this.free.pop() ?? document.createElement('div')
    el.className = 'pop ' + kind
    el.textContent = text
    this.root.append(el)
    this.put(el, at)
    el.addEventListener('animationend', () => { el.remove(); this.free.push(el) }, { once: true })
  }

  private put(el: HTMLElement, at: THREE.Vector3 | null) {
    const p = at && this.stage.project(at)
    el.style.visibility = p?.visible ? '' : 'hidden'
    if (p) el.style.translate = `${p.x.toFixed(1)}px ${p.y.toFixed(1)}px`
  }
}
