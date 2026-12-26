import { PIECES, TUTORIAL } from '../content/index.ts'
import type { RunState, TutorialAnchor, TutorialMoment, TutorialStep } from '../core/types.ts'
import { Guide } from '../ui/guide.ts'
import type { App, Scene, Ui } from './contract.ts'
import { onSettings } from './settings.ts'

/**
 * Обучение: слушает игру, называет её моменты и показывает подсказки из src/content/tutorial.ts.
 * Подсказка ждёт, пока её предмет окажется на экране, и уходит, когда игрок сделал нужное или пошёл дальше.
 */
export function mountTutorial(app: App, ui: Ui, scene: Scene): Guide {
  const guide = new Guide([...app.profile.hints], (seen) => {
    for (const id of seen) if (!app.profile.hints.includes(id)) app.sendProfile({ type: 'hint', id })
  })
  onSettings((s) => { guide.enabled = s.hints })

  const phaseOf: Partial<Record<TutorialAnchor, readonly RunState['phase'][]>> = {
    tray: ['tray'], rollButton: ['build'], launchButton: ['tray'], street: ['build'], offers: ['build'], pieceBox: ['build'], shop: ['shop'], roads: ['roads'],
  }
  const at = (step: TutorialStep) => () => {
    const run = app.run, phases = phaseOf[step.at]
    if (app.busy || (phases && !(run && phases.includes(run.phase)))) return null
    return step.at === 'street' ? scene.place('street') : ui.place(step.at)
  }
  const has = (id: string) => !!app.run && (app.run.board.buildings.some((b) => b.def === id) || app.run.amulets.some((a) => a.id === id))

  const say = (moment: TutorialMoment) => {
    guide.did(moment)
    // Игрок бросил кубики, не потянув улицу: подсказка о ней уже отслужила.
    if (moment === 'rolled') guide.did('bent')
    if (moment === 'launched') guide.did('ordered')
    const run = Math.min(3, app.profile.runs + 1)
    guide.add(...TUTORIAL.filter((s) => s.when === moment && s.run <= run && (!s.scripted || app.run?.tutorial) && (!s.has || has(s.has)))
      .map((s) => ({ id: s.id, text: s.text, at: at(s), until: s.until === 'closed' ? undefined : s.until })))
  }

  let last: RunState | null = app.run
  app.on('beat', ({ event }) => {
    if (event.e === 'depart' && event.t === 0) say('launched')
    if (event.e === 'stall') say('firstStall')
    if (event.e === 'total') say('scored')
  })
  app.on('city', (e) => {
    if (e.e === 'rolled') say(e.rerolled.length ? 'rerolled' : 'rolled')
    if (e.e === 'built' || e.e === 'raised' || e.e === 'dieGained') say('taken')
    if (e.e === 'paved' && last?.board.buildings.length === app.run?.board.buildings.length) say('bent')
    if (e.e === 'pieceGained') { say('taken'); say('pieceTaken') }
    if (e.e === 'pieceLaid' && PIECES.find((p) => p.id === e.piece.def)?.sign) say('signLaid')
    if (e.e === 'amuletHung') { say('bought'); say('hung') }
    if (e.e === 'shopOpened') say('shopOpened')
    if (e.e === 'roadsShown') say('roadsShown')
    if (e.e === 'roundStarted') { if (e.trials.length) say('trialShown'); if (e.round > 1) say('roadChosen') }
  })
  app.on('state', ({ run }) => {
    if (run && !last) say('runStart')
    if (run?.phase === 'tray' && last?.phase === 'tray' && run.tray.map((t) => t.die).join() !== last.tray.map((t) => t.die).join()) say('ordered')
    if (run?.offers && run.offers !== last?.offers) say('offered')
    if (run && run.gathered >= run.tribute && last && last.gathered < last.tribute) say('tributeDone')
    if ((run?.phase === 'won' || run?.phase === 'lost') && run.phase !== last?.phase) say('runEnded')
    last = run
  })
  let lit = app.profile.lit.length
  app.on('profile', (p) => { if (p.lit.length > lit) say('nodeLit'); lit = p.lit.length })
  if (app.run?.round === 1 && app.run.launch === 1) say('runStart')
  return guide
}
