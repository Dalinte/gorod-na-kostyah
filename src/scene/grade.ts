import * as THREE from 'three'
import type { Stage } from './stage.ts'

/**
 * Тёплая середина и тёмные края от свечи видны всегда, поэтому их считает сам материал последней строкой,
 * вместе с дымкой. Отдельный проход красил бы весь экран второй раз. Место точки на экране приходит из вершин.
 * Материалы без дымки и прозрачные огни этого не получают: им темнеть не надо.
 */
{
  const c = THREE.ShaderChunk, only = (code: string) => `\n#if defined( USE_FOG ) && defined( OPAQUE )\n${code}\n#endif\n`
  c.fog_pars_vertex += '\n#ifdef USE_FOG\nvarying vec3 vOnScreen;\n#endif\n'
  c.fog_vertex += '\n#ifdef USE_FOG\nvOnScreen = gl_Position.xyw;\n#endif\n'
  c.fog_pars_fragment += '\n#ifdef USE_FOG\nvarying vec3 vOnScreen;\n#endif\n'
  c.fog_fragment += only(/* glsl */`{
    vec2 at = vOnScreen.xy / vOnScreen.z;
    float edge = smoothstep(.62, 1.42, length(vec2(at.x * 1.02, (at.y - .06) * 1.06)));
    // Свеча слева сверху: туда теплее, вправо вниз холоднее и темнее.
    float lean = clamp(.5 + (at.x - at.y * .8) * .3, 0., 1.);
    gl_FragColor.rgb *= mix(vec3(1.05, .99, .95), vec3(.93, .95, 1.02), lean) * mix(vec3(1.), vec3(.24, .16, .13), edge);
  }`)
}

/** Полутьма под меню и круг света в миг счёта. Карточка на весь экран умножает готовую картинку и живёт, только пока нужна. */
export class Grade {
  private readonly uniforms = {
    uAspect: { value: 1 }, uDim: { value: 0 }, uSpot: { value: new THREE.Vector3(0, 0, 1) }, uFocus: { value: 0 },
  }
  private readonly stage: Stage
  private dimTo = 0
  private focusTo = 0
  private running = false
  private readonly mesh: THREE.Mesh

  constructor(stage: Stage) {
    this.stage = stage
    const mesh = this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
      uniforms: this.uniforms, depthTest: false, depthWrite: false, transparent: true,
      blending: THREE.CustomBlending, blendSrc: THREE.DstColorFactor, blendDst: THREE.ZeroFactor,
      vertexShader: 'varying vec2 vAt; void main() { vAt = position.xy; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: /* glsl */`
        varying vec2 vAt; uniform float uAspect, uDim, uFocus; uniform vec3 uSpot;
        void main() {
          float off = smoothstep(uSpot.z, uSpot.z * 2.3, length(vec2(vAt.x * uAspect, vAt.y) - vec2(uSpot.x * uAspect, uSpot.y)));
          vec3 c = mix(vec3(1.), vec3(.46, .4, .42), off * uFocus) * mix(vec3(1.), vec3(.42, .36, .4), uDim);
          gl_FragColor = vec4(c, 1.);
        }`,
    }))
    mesh.frustumCulled = false
    mesh.renderOrder = 8
    mesh.visible = false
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

  private show() { this.mesh.visible = this.uniforms.uDim.value > 0.002 || this.uniforms.uFocus.value > 0.002 }
  private wake() {
    this.show()
    this.stage.invalidate()
    if (this.running) return
    this.running = true
    this.stage.animate((dt) => {
      const { uDim, uFocus } = this.uniforms, k = 1 - Math.exp(-dt * 5)
      uDim.value += (this.dimTo - uDim.value) * k
      uFocus.value += (this.focusTo - uFocus.value) * k
      this.show()
      if (Math.abs(uDim.value - this.dimTo) + Math.abs(uFocus.value - this.focusTo) > 0.004) return true
      uDim.value = this.dimTo; uFocus.value = this.focusTo
      this.show()
      return (this.running = false)
    })
  }
}
