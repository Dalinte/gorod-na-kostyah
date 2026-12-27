import type { NewsDef } from '../core/types.ts'

/**
 * Карточки «Новое». Каждую игрок видит один раз, в миг, когда вещь понадобилась. Когда именно, решает `src/app/news.ts`:
 * он же подставляет, какой кубик, какая деталь и какое испытание пришли.
 */
export const NEWS: readonly NewsDef[] = [
  // ───────── Уроки ─────────
  { id: 'house', title: 'Дом', glyph: 'house', demo: 'house', text: 'Дом у дороги помогает каждому кубику.' },
  { id: 'bend', title: 'Дорога', glyph: 'road', demo: 'bend', text: 'Обогни дом: три касания вместо одного.' },
  { id: 'cards', title: 'Карты', glyph: 'fresh', demo: 'raise', text: 'Бери одну из трёх. Такая же усилит дом.' },
  { id: 'order', title: 'Порядок', glyph: 'first', demo: 'twinhouse', text: 'Левый кубик едет первым. Меняй их местами.' },
  { id: 'copy', title: 'Копия', glyph: 'copy', demo: 'mirrorshop', text: 'Копия везёт половину очков. В комбинацию не входит.' },
  { id: 'coins', title: 'Монеты', glyph: 'coin', text: 'Успел раньше? Лишние ходы приносят монеты.' },
  // Последний урок показывает лавку, когда она открылась, а не заранее.
  { id: 'shop', title: 'Лавка', glyph: 'amulet', demo: 'horseshoe', text: 'Купи амулет. Он помогает каждый ход.' },
  // ───────── Первый свободный город и дальше ─────────
  { id: 'guilds', title: 'Гильдии', glyph: 'house', demo: 'guilds', text: 'Твой первый город строят две гильдии.' },
  { id: 'trial', title: 'Испытание', glyph: 'trial', text: 'Этот раунд меняет одно правило.' },
  { id: 'dieKind', title: 'Особый кубик', glyph: 'die', text: 'У него своё правило.' },
  { id: 'oldCity', title: 'Старый город', glyph: 'candle', text: 'Зажги дом свечами, и он откроет новое.' },
  { id: 'choice', title: 'Две гильдии', glyph: 'house', text: 'Выбери, чьи дома будут приходить.' },
  { id: 'difficulty', title: 'Сложность', glyph: 'crown', text: 'Победа открыла игру посложнее.' },
  { id: 'piece', title: 'Деталь дороги', glyph: 'road', text: 'Положи её на любую клетку дороги.' },
  { id: 'forever', title: 'Навсегда', glyph: 'forever', demo: 'engraver', text: 'Грань приносит больше до конца забега.' },
  { id: 'upgrade', title: 'Улучшение', glyph: 'mult', text: 'Комбинация дороже до конца забега.' },
]
