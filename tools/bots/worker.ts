// Поток: получает заказы, играет, отвечает. Правку чисел применяет до первого забега.
import { parentPort, workerData } from 'node:worker_threads'
import { play, type Order } from './play.ts'
import { patch } from './patch.ts'

patch((workerData as { patch: string | null }).patch)
parentPort!.on('message', (o: Order | null) => {
  if (!o) return parentPort!.close()
  parentPort!.postMessage(play(o))
})
