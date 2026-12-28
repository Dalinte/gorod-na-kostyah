import * as THREE from 'three'
import type { Stage } from './stage.ts'

/**
 * Свет свечи поверх картинки: тёплая середина, тёмные края, полутьма под меню и круг света в миг счёта.
 * Одна карточка на весь экран, которая умножает готовую картинку. Огни и искры рисуются после неё и не тускнеют.
 */
export class Grade {
  private readonly uniforms = {
    uAspect: { value: 1 }, uEdge: { value: 1 }, uDim: { value: 0 }, uSpot: { value: new THREE.Vector3(0, 0, 1) }, uFocus: { value: 0 }, uTint: { value: new THREE.Vector3(1, 1, 1) },
  }
  private readonly stage: Stage
  private dimTo = 0
  private focusTo = 0
  private readonly tintTo = new THREE.Vector3(1, 1, 1)
  private running = false

  constructor(stage: Stage) {
    this.stage = stage
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */`
        varying vec2 vAt; uniform float uAspect, uEdge, uDim, uFocus; uniform vec3 uSpot, uTint;
        void main() {
          vec2 p = vec2(vAt.x * uAspect, vAt.y);
          float far = length(vec2(vAt.x * 1.02, (vAt.y - .06) * 1.06));
          float edge = smoothstep(.62, 1.42, far);
          // Свеча слева сверху: туда теплее, вправо вниз холоднее и темнее.
          float lean = clamp(.5 + (vAt.x - vAt.y * .8) * .3, 0., 1.);
          vec3 c = mix(vec3(1.05, .99, .95), vec3(.93, .95, 1.02), lean);
          c *= mix(vec3(1.), vec3(.24, .16, .13), edge * uEdge);
          float off = smoothstep(uSpot.z, uSpot.z * 2.3, length(p - vec2(uSpot.x * uAspect, uSpot.y)));
          c *= mix(vec3(1.), vec3(.46, .4, .42), off * uFocus);
          c *= mix(vec3(1.), vec3(.42, .36, .4), uDim) * uTint;
          gl_FragColor = vec4(c, 1.);
        }`,
    }))
    mesh.frustumCulled = false
    mesh.renderOrder = 8
    stage.scene.add(mesh)
    stage.onResize((w, h) => { this.uniforms.uAspect.value = w / Math.max(1, h) })
  }

  /** Полутьма: под меню и заставкой. */
  dim(to: number, now = false) { this.dimTo = to; if (now) this.uniforms.uDim.value = to; this.wake() }

  /** Круг света вокруг точки экрана, остальное темнеет. Ноль гасит круг. */
  focus(to: number, at?: { x: number; y: number }, radius = 0.42) {
    this.focusTo = to
    if (at) this.uniforms.uSpot.value.set((at.x / this.stage.canvas.clientWidth) * 2 - 1, 1 - (at.y / this.stage.canvas.clientHeight) * 2, radius)
    this.wake()
  }

  /** Погода испытания красит весь город: луна холодным, закат рыжим. */
  tint(to: readonly [number, number, number]) { this.tintTo.set(...to); this.wake() }

  private wake() {
    this.stage.invalidate()
    if (this.running) return
    this.running = true
    this.stage.animate((dt) => {
      const { uDim, uFocus, uTint } = this.uniforms, k = 1 - Math.exp(-dt * 5)
      uTint.value.lerp(this.tintTo, 1 - Math.exp(-dt * 2))
      uDim.value += (this.dimTo - uDim.value) * k
      uFocus.value += (this.focusTo - uFocus.value) * k
      if (Math.abs(uDim.value - this.dimTo) + Math.abs(uFocus.value - this.focusTo) + uTint.value.distanceTo(this.tintTo) > 0.004) return true
      uDim.value = this.dimTo; uFocus.value = this.focusTo; uTint.value.copy(this.tintTo)
      return (this.running = false)
    })
  }
}
