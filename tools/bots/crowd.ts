// Много забегов сразу: заказы разбирают потоки, медленный забег никого не ждёт.
import { Worker } from 'node:worker_threads'
import type { Order, Outcome } from './play.ts'

export function crowd(orders: readonly Order[], threads: number, patch: string | null, tick?: (done: number) => void): Promise<Outcome[]> {
  return new Promise((resolve, reject) => {
    const out: Outcome[] = new Array(orders.length)
    let next = 0, done = 0
    if (!orders.length) return resolve(out)
    for (let i = 0; i < Math.min(threads, orders.length); i++) {
      const w = new Worker(new URL('./worker.ts', import.meta.url), { workerData: { patch } })
      let now = -1
      const give = () => {
        if (next >= orders.length) return void w.postMessage(null)
        now = next++
        w.postMessage(orders[now])
      }
      w.on('message', (x: Outcome) => {
        out[now] = x
        done++
        tick?.(done)
        if (done === orders.length) resolve(out)
        give()
      })
      w.on('error', reject)
      give()
    }
  })
}
