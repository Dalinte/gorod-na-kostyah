#!/usr/bin/env python3
"""Готовит картинки интерфейса: чистит альфу, режет листы и кладёт webp в public/ui.

    /srv/projects/city-builder/tools/heavy python3 art/images/cut.py [имя ...]

Одиночная вещь обрезается по краям и уменьшается до нужной ширины.
Лист режется по сетке, каждый предмет ставится в середину своей клетки, клетки складываются в ровный лист.
"""
import os, sys
import numpy as np
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.normpath(os.path.join(HERE, '../../public/ui'))

# имя: ширина в игре (вещь занимает её целиком)
SINGLE = {'tray': 1500, 'offerbox': 1700, 'rack': 1400, 'piecebox': 700, 'ribbon': 900}
# имя: столбцы, строки, клетка в пикселях, доля клетки под предмет
SHEET = {
    'props': (4, 2, 256, .94), 'path': (4, 2, 256, .96), 'amulets_1': (4, 4, 224, .96), 'amulets_2': (4, 3, 224, .96), 'amulets_3': (4, 4, 224, .96), 'trials_2': (2, 2, 224, .96), 'guilds': (4, 2, 288, .96),
    'resources': (4, 2, 160, .96), 'masters': (3, 2, 420, 1), 'roads': (3, 2, 460, .98), 'trials': (4, 2, 224, .96), 'houses': (4, 3, 320, .98),
}
# листы пластин: каждая пластина отдельным файлом, их тянет border-image
PLATES = {'panels': (2, 2, ['panel-paper', 'panel-brass', 'panel-wood', 'panel-leather'], 640)}
# непрозрачные картины: ширина и качество
SCENE = {'shop': (1920, 82), 'oldcity': (1920, 80), 'title': (1920, 84), 'victory': (1920, 82), 'defeat': (1920, 82),
         'land_suburb': (900, 84), 'land_river': (900, 84), 'land_hill': (900, 84), 'land_harbor': (900, 84), 'land_fair': (900, 84), 'land_capital': (900, 84)}


def load(name):
    im = Image.open(os.path.join(HERE, name + '.png')).convert('RGBA')
    a = np.asarray(im).astype(np.float32)
    alpha = np.clip((a[..., 3] - 26) / (236 - 26), 0, 1)
    rgb = a[..., :3]
    # Цвет края берём у непрозрачных соседей: у вырезанного фона по краю остаётся цветная кайма.
    solid = alpha >= .97
    fill, known = rgb * solid[..., None], solid.astype(np.float32)
    for _ in range(4):
        s, k = np.zeros_like(fill), np.zeros_like(known)
        for dy, dx in ((0, 1), (0, -1), (1, 0), (-1, 0), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            s += np.roll(fill, (dy, dx), (0, 1)); k += np.roll(known, (dy, dx), (0, 1))
        new = (known == 0) & (k > 0)
        fill[new] = s[new] / k[new][:, None]; known[new] = 1
    soft = (alpha > 0) & ~solid & (known > 0)
    rgb = np.where(soft[..., None], fill, rgb)
    return Image.fromarray(np.dstack([rgb, alpha * 255]).round().clip(0, 255).astype(np.uint8), 'RGBA')


def box(im, floor=8):
    a = np.asarray(im)[..., 3] > 40
    rows, cols = np.where(a.sum(1) > floor)[0], np.where(a.sum(0) > floor)[0]
    return (int(cols[0]), int(rows[0]), int(cols[-1]) + 1, int(rows[-1]) + 1) if len(rows) and len(cols) else None


def save(im, name, q=88):
    os.makedirs(OUT, exist_ok=True)
    path = os.path.join(OUT, name + '.webp')
    im.save(path, 'WEBP', quality=q, alpha_quality=92, method=5)
    print(f'{name}.webp', im.size, os.path.getsize(path) // 1024, 'КБ')


def cuts(profile, count):
    """Линии сетки: рядом с ровной линией ищем самое пустое место."""
    n = len(profile); step = n / count; lines = [0]
    for i in range(1, count):
        lo, hi = int(step * i - step * .16), int(step * i + step * .16)
        part = profile[lo:hi]; low = np.where(part <= part.min() + 1e-6)[0]
        lines.append(lo + int(low[np.argmin(abs(low - (step * i - lo)))]))
    return lines + [n]


def cells(im, cols, rows):
    a = np.asarray(im)[..., 3].astype(np.float32) / 255
    ys = cuts(a.sum(1), rows)
    for r in range(rows):
        band = a[ys[r]:ys[r + 1]]
        xs = cuts(band.sum(0), cols)
        for c in range(cols):
            yield im.crop((xs[c], ys[r], xs[c + 1], ys[r + 1]))


def fit(im, w, h):
    k = min(w / im.width, h / im.height)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.LANCZOS)


def main(names):
    for name in names:
        if not os.path.exists(os.path.join(HERE, name + '.png')):
            print('нет файла', name); continue
        if name in SCENE:
            w, q = SCENE[name]; im = Image.open(os.path.join(HERE, name + '.png'))
            if name.startswith('land'): im = load(name); im = im.crop(box(im))
            else: im = im.convert('RGB')
            save(im.resize((w, round(im.height * w / im.width)), Image.LANCZOS), name.replace('_', '-'), q)
        elif name in SINGLE:
            im = load(name); im = im.crop(box(im)); w = SINGLE[name]
            save(im.resize((w, round(im.height * w / im.width)), Image.LANCZOS), name)
        elif name in PLATES:
            cols, rows, parts, w = PLATES[name]
            for part, cell in zip(parts, cells(load(name), cols, rows)):
                cell = cell.crop(box(cell))
                if part == 'panel-paper':
                    # Чистая бумага без кожи и уголков: фон для подсказок и бирок.
                    x, y = cell.width, cell.height; save(cell.crop((round(x * .1), round(y * .14), round(x * .9), round(y * .86))).convert('RGB').resize((512, 230), Image.LANCZOS), 'paper', 84)
                save(cell.resize((w, round(cell.height * w / cell.width)), Image.LANCZOS), part, 90)
        elif name in SHEET:
            cols, rows, side, share = SHEET[name]
            out = Image.new('RGBA', (cols * side, rows * side))
            for i, cell in enumerate(cells(load(name), cols, rows)):
                b = box(cell, 3)
                if not b: continue
                part = fit(cell.crop(b), side * share, side * share)
                out.paste(part, ((i % cols) * side + (side - part.width) // 2, (i // cols) * side + (side - part.height) // 2))
            save(out, name.replace('_', '-'))


main(sys.argv[1:] or [*SINGLE, *SHEET, *PLATES, *SCENE])
