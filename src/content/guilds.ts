import type { GuildDef } from '../core/types.ts'

/** Восемь гильдий. На забег игрок берёт две. */
export const GUILDS: readonly GuildDef[] = [
  {
    id: 'smith', name: 'Кузнецы', wave: 1, color: '#C8512B',
    motto: 'Добавляют очки и усиливают грани навсегда.',
    gift: { text: 'Шестёрка каждого кубика приносит на 12 очков больше.', engrave: { pips: 6, add: 12 } },
  },
  {
    id: 'mirror', name: 'Зеркальщики', wave: 1, color: '#7FB2C9',
    motto: 'Делают копии и повторяют чужую работу.',
    gift: { text: 'Один кубик станет зеркальным.', dice: ['mirror'] },
  },
  {
    id: 'cheat', name: 'Шулеры', wave: 1, color: '#6B4A8C',
    motto: 'Любят единицы, переворачивают и перебрасывают кубики.',
    gift: { text: 'Один кубик станет подпиленным.', dice: ['loaded'] },
  },
  {
    id: 'road', name: 'Дорожники', wave: 1, color: '#C99A3B',
    motto: 'Добавляют очки за длинную дорогу и повороты.',
    gift: { text: 'Ты получишь указатель «По кругу» и 2 клетки.', pieces: ['signLoop'], range: 2 },
    pieceWeight: 10,
  },
  {
    id: 'painter', name: 'Красильщики', wave: 2, color: '#B23A6B',
    motto: 'Красят кубики и поднимают множитель.',
    gift: { text: 'Один кубик станет крашеным.', dice: ['painted'] },
  },
  {
    id: 'monk', name: 'Монахи', wave: 2, color: '#D9C27A',
    motto: 'Поднимают грани до шестёрок.',
    gift: { text: 'Один кубик станет мраморным.', dice: ['marble'] },
  },
  {
    id: 'glass', name: 'Стеклодувы', wave: 2, color: '#5FA88F',
    motto: 'Делают хрупкие кубики, которые утраивают очки.',
    gift: { text: 'Один кубик станет стеклянным.', dice: ['glass'] },
  },
  {
    id: 'grave', name: 'Могильщики', wave: 2, color: '#5B6470',
    motto: 'Хоронят кубики, и те возвращаются сильнее.',
    gift: { text: 'Каждая грань приносит на 4 очка больше.', engraveAll: 4 },
  },
]
