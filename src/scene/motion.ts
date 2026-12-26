import type { Stage } from './stage.ts'

export const ease = {
  linear: (t: number) => t,
  out: (t: number) => 1 - (1 - t) ** 3,
  in: (t: number) => t ** 3,
  inOut: (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2),
  /** Перелёт с возвратом: появление, прыжок после срабатывания. */
  back: (t: number) => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2,
}

/** Плавное изменение от 0 до 1 за seconds. Ждать через await. */
export function tween(stage: Stage, seconds: number, step: (k: number) => void, curve = ease.out): Promise<void> {
  return new Promise((done) => {
    let t = 0
    step(0)
    stage.animate((dt) => {
      t += dt
      const k = seconds <= 0 ? 1 : Math.min(1, t / seconds)
      step(curve(k))
      if (k >= 1) { done(); return false }
    })
  })
}

export const wait = (stage: Stage, seconds: number) => tween(stage, seconds, () => {}, ease.linear)
