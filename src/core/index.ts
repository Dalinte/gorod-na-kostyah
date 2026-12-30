// Всё, что ядро отдаёт интерфейсу, сцене и ботам.
import { previewBuild } from './preview.ts'
import { applyProfile } from './profile.ts'
import { rulesOf } from './rules.ts'
import { apply, newRun } from './run.ts'
import { priceOf } from './shop.ts'
import { bendStreet, sideStreet } from './street.ts'
import { tributeOf } from './round.ts'
import { forecast, multsOf, outcome } from './tray.ts'
import type { CoreApi } from './types.ts'

export const core: CoreApi = { newRun, apply, forecast, previewBuild, bendStreet, sideStreet, rulesOf, priceOf, applyProfile, tributeOf, totalOf: (state) => outcome(state).total, multsOf }
export { sizeOf as diceFor } from './combos.ts'
export { candlesFor, newProfile, nodeReady } from './profile.ts'
export { byFaces, repeated, repeats, type Echoed } from './echo.ts'
export { roadPct, trialsOf } from './round.ts'
export { hooksFull } from './rules.ts'
export type * from './types.ts'
