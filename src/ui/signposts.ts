import type { App, Scene } from '../app/contract.ts'
import type { RunState } from '../core/types.ts'
import { h } from './dom.ts'
import { onStep } from './pulse.ts'

const NAMES = [['gate', 'Ворота'], ['treasury', 'Казна']] as const

/** В уроках над воротами и казной висят их имена: подсказки говорят о них словами. Дальше игрок знает их сам. */
export class Signposts {
  readonly el: HTMLElement
  private readonly app: App
  private readonly scene: Scene
  private readonly posts = NAMES.map(([what, name]) => ({ what, el: h('span', { class: 'post' }, name), at: '' }))
  private stop: (() => void) | null = null

  constructor(app: App, scene: Scene) {
    this.app = app
    this.scene = scene
    this.el = h('div', { class: 'posts', 'aria-hidden': 'true' }, this.posts.map((p) => p.el))
  }

  /** Во время хода над казной стоит её счёт, и имена уходят. */
  update(run: RunState) {
    const on = !!run.lesson && !this.app.busy && (run.phase === 'build' || run.phase === 'tray')
    this.el.classList.toggle('on', on)
    if (on === !!this.stop) return
    this.stop?.()
    this.stop = on ? onStep(() => this.follow()) : null
    if (on) this.follow()
  }

  /** Камера чуть ходит за мышью: имена едут за ней по редким часам, а плавность даёт переход в стилях. */
  private follow() {
    for (const p of this.posts) {
      const r = this.scene.place(p.what), at = r ? `translate(${Math.round(r.x + (r.w ?? 0) / 2)}px, ${Math.round(r.y)}px) translate(-50%, -100%)` : ''
      if (at === p.at) continue
      p.at = at
      p.el.classList.toggle('hide', !at)
      p.el.style.transform = at
    }
  }
}
