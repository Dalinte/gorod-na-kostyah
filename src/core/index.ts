// Всё, что ядро отдаёт интерфейсу, сцене и ботам.
import { previewBuild } from './preview.ts'
import { applyProfile } from './profile.ts'
import { rulesOf } from './rules.ts'
import { apply, newRun } from './run.ts'
import { priceOf } from './shop.ts'
import { bendStreet, sideStreet } from './street.ts'
import { forecast } from './tray.ts'
import type { CoreApi } from './types.ts'

export const core: CoreApi = { newRun, apply, forecast, previewBuild, bendStreet, sideStreet, rulesOf, priceOf, applyProfile }
export { candlesFor, newProfile, nodeReady } from './profile.ts'
export { trialsOf } from './round.ts'
export type * from './types.ts'
