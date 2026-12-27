import { DICE, LESSONS, NEWS, PIECES, TRIALS } from '../content/index.ts'
import type { DieKindDef, NewsDef, NewsId, NumKey, PieceDef, RunState } from '../core/types.ts'
import { num, plural } from '../ui/dom.ts'
import { numAt } from '../ui/num.ts'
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

/** Фраза предмета без разметки: числа на месте, от термина осталось слово. */
const say = (def: DieKindDef | PieceDef) => def.text
  .replace(/\{([abc])(?::([^|}]+)\|([^|}]+)\|([^}]+))?\}/g, (_, key: NumKey, one?: string, few?: string, many?: string) => { const n = numAt(def.num, key, 1); return one ? `${num(n)} ${plural(n, one, few!, many!)}` : num(n) })
  .replace(/\[\[([^\]|]+)\|?([^\]]*)\]\]/g, (_, key: string, shown: string) => shown || key)
/** Какой именно кубик, какая деталь, какое испытание пришли: карточка показывает их, а не слова вообще. */
function detail(id: NewsId, run: RunState | null): Partial<NewsDef> {
  const cards = [...(run?.offers ?? []), ...(run?.shop?.items ?? [])]
  const def = id === 'dieKind' ? DICE.find((d) => cards.some((c) => c.kind === 'die' && c.def === d.id)) : id === 'piece' ? PIECES.find((p) => cards.some((c) => c.kind === 'piece' && c.def === p.id)) : undefined
  if (def) return { title: def.name, demo: def.id, text: say(def) }
  const trial = id === 'trial' ? TRIALS.find((t) => t.id === run?.trials[0]) : undefined
  return trial ? { title: trial.name, text: trial.text } : {}
}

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
    try { await ui.announce({ ...news, ...detail(id, app.run) }) } finally { open = false }
    look()
  }
  const look = () => {
    // В уроке карточка обязательна, выключатель подсказок действует только в обычном забеге.
    if (!settings.hints && !app.run?.lesson) { queue.length = 0; return }
    if (open || app.busy) return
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
