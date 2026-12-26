import type { GuildDef } from '../core/types.ts'

/** Восемь гильдий. На забег игрок берёт две. Вторая волна пока только названа. */
export const GUILDS: readonly GuildDef[] = [
  {
    id: 'smith', name: 'Кузнецы', wave: 1, color: '#C8512B',
    motto: 'Добавляют очки и гравируют грани навсегда.',
    gift: { text: 'На шестёрке каждого твоего кубика уже выгравировано 3 очка.', engrave: { pips: 6, add: 3 } },
  },
  {
    id: 'mirror', name: 'Зеркальщики', wave: 1, color: '#7FB2C9',
    motto: 'Делают двойников и повторяют чужие действия.',
    gift: { text: 'Один костяной кубик заменён зеркальным.', dice: ['mirror'] },
  },
  {
    id: 'cheat', name: 'Шулеры', wave: 1, color: '#6B4A8C',
    motto: 'Любят единицы, переворачивают кубики и дают перебросы.',
    gift: { text: 'Один костяной кубик заменён подпиленным.', dice: ['loaded'] },
  },
  {
    id: 'road', name: 'Дорожники', wave: 1, color: '#C99A3B',
    motto: 'Удлиняют улицу, пускают кубики по кругу и платят за каждый поворот.',
    gift: { text: 'Ты начинаешь с указателем «По кругу» и четырьмя лишними булыжниками.', pieces: ['signLoop'], stones: 4 },
    pieceWeight: 2,
  },
  { id: 'painter', name: 'Красильщики', wave: 2, color: '#B23A6B', motto: 'Красят кубики и собирают одноцветные наборы.', gift: { text: '' } },
  { id: 'monk', name: 'Монахи', wave: 2, color: '#D9C27A', motto: 'Поднимают грани до шестёрок и требуют жертв.', gift: { text: '' } },
  { id: 'glass', name: 'Стеклодувы', wave: 2, color: '#5FA88F', motto: 'Делают хрупкие кубики с большим множителем.', gift: { text: '' } },
  { id: 'grave', name: 'Могильщики', wave: 2, color: '#5B6470', motto: 'Возвращают разбитые кубики.', gift: { text: '' } },
]
