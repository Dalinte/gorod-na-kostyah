import { LESSONS, NEWS } from '../content/index.ts'
import type { NewsId, RunState } from '../core/types.ts'
import type { App, Ui } from './contract.ts'
import { settings } from './settings.ts'

/** Отметка в профиле: эту карточку игрок уже видел. */
export const newsMark = (id: NewsId) => `news:${id}`

/**
 * Новые вещи обычного забега по порядку важности и миг, когда каждая понадобилась.
 * Карточка урока показывается перед ним, если игрок не видел её в конце прошлого.
 */
const FIRST: readonly { id: NewsId; now: (run: RunState) => boolean }[] = [
  { id: 'guilds', now: (r) => r.land === 'suburb' && r.stats.launches === 0 },
  { id: 'fork', now: (r) => r.phase === 'roads' },
  { id: 'trial', now: (r) => r.phase === 'build' && r.trials.length > 0 && r.launch === 1 },
  { id: 'forever', now: (r) => r.dice.some((d) => d.faces.some((f) => f.engraved > 0)) },
  { id: 'dieKind', now: (r) => !!r.offers?.some((o) => o.kind === 'die') || !!r.shop?.items.some((i) => i.kind === 'die') },
  { id: 'piece', now: (r) => !!r.offers?.some((o) => o.kind === 'piece') },
  { id: 'upgrade', now: (r) => !!r.shop?.items.some((i) => i.kind === 'decree') },
]

/**
 * Карточки «Новое». Одна за раз и не больше одной между двумя ходами: остальные подождут следующего случая.
 * Экраны вне забега просят свою карточку сами: `app.news('oldCity')`.
 */
export function mountNews(app: App, ui: Ui): void {
  const seen = (id: NewsId) => app.profile.hints.includes(newsMark(id))
  /** Ход и экран, на котором карточку уже показали. */
  let shown = ''
  let open = false
  const queue: NewsId[] = []

  const tell = async (id: NewsId) => {
    const news = NEWS.find((n) => n.id === id)
    if (open || !news || seen(id)) return
    open = true
    app.sendProfile({ type: 'hint', id: newsMark(id) })
    try { await ui.announce(news) } finally { open = false }
    look()
  }
  const look = () => {
    if (open || app.busy || !settings.hints) return
    const asked = queue.shift()
    if (asked) { void tell(asked); return }
    const run = app.run
    if (!run || run.phase === 'won' || run.phase === 'lost' || run.rewards.length) return
    if (run.lesson) {
      const news = LESSONS.find((l) => l.id === run.lesson)?.news
      if (news && run.stats.launches === 0) void tell(news)
      return
    }
    const here = `${run.seed} ${run.round} ${run.stats.launches} ${run.phase === 'shop' || run.phase === 'roads' ? run.phase : ''}`
    if (here === shown) return
    const next = FIRST.find((x) => !seen(x.id) && x.now(run))
    if (next) { shown = here; void tell(next.id) }
  }
  app.on('state', look)
  app.on('busy', (on) => { if (!on) look() })
  app.on('news', (id) => { if (!seen(id) && !queue.includes(id)) queue.push(id); look() })
}
