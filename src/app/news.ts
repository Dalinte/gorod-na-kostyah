import { BUILDINGS, DICE, LANDS, LESSONS, NEWS, PIECES, TRIALS } from '../content/index.ts'
import type { DieKindDef, GuildId, NewsDef, NewsId, NumKey, PieceDef, RunState } from '../core/types.ts'
import { num, plural } from '../ui/dom.ts'
import { numAt } from '../ui/num.ts'
import type { App, Ui } from './contract.ts'
import { settings } from './settings.ts'

/** Столько миллисекунд игрок смотрит на новый экран, прежде чем карточка его накроет. */
const LOOK_ROUND = 1000
/** Как часто смотреть, не вернулся ли игрок за стол. */
const AWAY = 300
/** Отметка в профиле: эту карточку игрок уже видел. */
export const newsMark = (id: NewsId) => `news:${id}`
/** А такую у каждой гильдии своя: подарок новой гильдии игрок ещё не получал. */
const giftMark = (id: GuildId) => `gift:${id}`

/** Дом, который меняет грани навсегда. */
const lasts = (def: string) => !!BUILDINGS.find((b) => b.id === def)?.effects.some((e) => (Array.isArray(e.do) ? e.do : [e.do]).some((a) => a.op === 'engrave'))

/**
 * Новые вещи обычного забега по порядку важности и миг, когда каждая понадобилась.
 * Карточка урока показывается перед ним, если игрок не видел её в конце прошлого.
 */
const FIRST: readonly { id: NewsId; now: (run: RunState) => boolean }[] = [
  { id: 'guilds', now: (r) => r.land === 'suburb' && r.stats.launches === 0 },
  // В лавке перед своим раундом: там к испытанию ещё можно подготовиться. Дальше о нём напоминает печать.
  { id: 'trial', now: (r) => (r.phase === 'shop' ? r.nextTrials.length > 0 && (r.round + 1) % 3 === 0 : r.phase === 'build' && r.trials.length > 0 && r.launch === 1) },
  // До выбора, а не после: иначе игрок берёт такую карту вслепую.
  { id: 'forever', now: (r) => !!r.offers?.some((o) => o.kind === 'building' && lasts(o.def)) },
  { id: 'shop', now: (r) => r.phase === 'shop' },
  // В лавке о товаре говорят его ценник и лента «Новое»: карточка закрыла бы полку, которую игрок ещё не рассмотрел.
  { id: 'dieKind', now: (r) => !!r.offers?.some((o) => o.kind === 'die') },
  { id: 'piece', now: (r) => !!r.offers?.some((o) => o.kind === 'piece') },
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
  const trial = id === 'trial' ? TRIALS.find((t) => t.id === (run?.trials[0] ?? run?.nextTrials[0])) : undefined
  return trial ? { ribbon: 'Испытание', title: trial.name, text: trial.text } : {}
}

/**
 * Карточки «Новое». Одна за раз и не больше одной между двумя ходами: остальные подождут следующего случая.
 * Экраны вне забега просят свою карточку сами: `app.news('oldCity')`.
 */
export function mountNews(app: App, ui: Ui, wait = LOOK_ROUND): void {
  const seen = (id: NewsId) => app.profile.hints.includes(newsMark(id))
  /** Ход и экран, на котором карточку уже показали. */
  let shown = ''
  let open = false
  /** Какой экран сейчас и с какого мига игрок его видит. */
  let screen = '', since = 0, timer: ReturnType<typeof setTimeout> | undefined
  const later = (ms: number) => { clearTimeout(timer); timer = setTimeout(() => look(), ms) }
  /** Игрок за столом. Пока он на заставке или в меню, карточка ждёт, и время на осмотр ещё не пошло. */
  const seated = () => { if (ui.free()) return true; since = performance.now(); later(AWAY); return false }
  const rested = () => {
    const left = wait - (performance.now() - since)
    if (left > 0) later(left)
    return left <= 0
  }
  const queue: NewsId[] = []
  /** Игрок держит карту, тянет дорогу или кубик: карточка не обрывает жест, а ждёт его конца. */
  let pressed = false
  const held = () => pressed || app.hand.kind !== 'empty'

  const tell = async (id: NewsId, guilds?: readonly GuildId[]) => {
    const news = NEWS.find((n) => n.id === id)
    if (open || !news || (seen(id) && !guilds)) return
    open = true
    for (const mark of guilds?.map(giftMark) ?? [newsMark(id)]) app.sendProfile({ type: 'hint', id: mark })
    try { await ui.announce({ ...news, ...detail(id, app.run), ...(guilds ? { guilds } : null) }) } finally { open = false }
    look()
  }
  const look = () => {
    // В уроке карточка обязательна, выключатель подсказок действует только в обычном забеге.
    if (!settings.hints && !app.run?.lesson) { queue.length = 0; return }
    if (open || app.busy || held()) return
    const asked = queue.shift()
    if (asked) { void tell(asked); return }
    const run = app.run
    if (!run || run.phase === 'won' || run.phase === 'lost' || run.rewards.length) return
    if (run.lesson) {
      // Карточка урока открывает его, а лавка представляется, когда открылась.
      const news = run.phase === 'shop' ? 'shop' : run.stats.launches === 0 ? LESSONS.find((l) => l.id === run.lesson)?.news : undefined
      if (news && !seen(news) && seated() && (run.phase !== 'shop' || rested())) void tell(news)
      return
    }
    const here = `${run.seed} ${run.round} ${run.stats.launches} ${run.phase === 'shop' || run.phase === 'roads' ? run.phase : ''}`
    if (here === shown) return
    // Подарок лежит на столе с первой минуты: пока не скажешь, откуда «+12» на шестёрках, его не поймут.
    const gifts = run.stats.launches || run.land === LANDS[0]!.id ? [] : run.guilds.filter((g) => !app.profile.hints.includes(giftMark(g)))
    if (gifts.length) { if (seated() && rested()) { shown = here; void tell('gifts', gifts) } return }
    const next = FIRST.find((x) => !seen(x.id) && x.now(run))
    if (next && seated() && rested()) { shown = here; void tell(next.id) }
  }
  app.on('state', ({ run }) => { const now = `${run?.seed} ${run?.phase} ${run?.round} ${run?.launch}`; if (now !== screen) { screen = now; since = performance.now() } look() })
  app.on('busy', (on) => { if (!on) look() })
  app.on('hand', (hand) => { if (hand.kind === 'empty') look() })
  // Щелчок приходит сразу за отпущенной кнопкой, поэтому смотрим после него.
  globalThis.addEventListener?.('pointerdown', () => { pressed = true }, true)
  for (const end of ['pointerup', 'pointercancel']) globalThis.addEventListener?.(end, () => { pressed = false; setTimeout(look) }, true)
  app.on('news', (id) => { if (!seen(id) && !queue.includes(id)) queue.push(id); look() })
}
