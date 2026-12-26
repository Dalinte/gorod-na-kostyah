// Всё, что ядро отдаёт интерфейсу, сцене и ботам.
import { rulesOf } from './rules.ts'
import { apply, newRun } from './run.ts'
import { forecast } from './tray.ts'
import type { CoreApi } from './types.ts'

const later = (): never => { throw new Error('Появится во второй сдаче ядра') }

export const core: CoreApi = {
  newRun, apply, forecast, rulesOf, previewBuild: later, bendStreet: later, sideStreet: later, priceOf: later, applyProfile: later,
}
export type * from './types.ts'
