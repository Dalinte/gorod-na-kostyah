// Всё, что ядро отдаёт интерфейсу, сцене и ботам.
import { COMBOS } from '../content/index.ts'
import { sizeOf } from './combos.ts'
import { openOf } from './defs.ts'
import { previewBuild } from './preview.ts'
import { applyProfile } from './profile.ts'
import { rulesOf } from './rules.ts'
import { apply, newRun } from './run.ts'
import { priceOf } from './shop.ts'
import { bendStreet, sideStreet } from './street.ts'
import { tributeOf } from './round.ts'
import { forecast, outcome } from './tray.ts'
import type { CoreApi } from './types.ts'

/** Заготовка: амулеты сюда добавит вкладка «Правила». */
const multsOf: CoreApi['multsOf'] = (state) => Object.fromEntries(COMBOS.filter((c) => openOf(state.unlocked).combos.has(c.id) && sizeOf(c) <= state.dice.length).map((c) => [c.id, c.mult + c.up * (state.comboLevels[c.id] ?? 0)]))

export const core: CoreApi = { newRun, apply, forecast, previewBuild, bendStreet, sideStreet, rulesOf, priceOf, applyProfile, tributeOf, totalOf: (state) => outcome(state).total, multsOf }
export { sizeOf as diceFor } from './combos.ts'
export { candlesFor, newProfile, nodeReady } from './profile.ts'
export { trialsOf } from './round.ts'
export type * from './types.ts'
