"""Вторая волна: красильщики, монахи, стеклодувы, могильщики, по девять зданий."""
import math, random
from mathutils import Vector
from parts import building, circle, curve, lerp

RAINBOW = ('red', '#d9782b', 'gold', '#4f8f4a', '#3f77a8')
JEWELS = ('glow:#e8584a', 'glow:#f0b040', 'glow:#5fc49a', 'glow:#5aa8d8', 'glow:#b06ac0', 'glow:hot')


def cloth(m, paint, x0, x1, top, low, y, wave=.03, n=6, blow=0, phase=0, trim=None):
    """Полотно на верёвке: складки волной, blow относит низ к зрителю."""
    v = []
    for r, t in enumerate((0, .5, 1)):
        for i in range(n + 1): u = i / n; v.append((lerp(x0, x1, u) + blow * .25 * t * t, y + math.sin(u * math.pi * 3 + phase + t) * wave * (.4 + t) - blow * t * t, lerp(top, low, t) + abs(blow) * .3 * t * t))
    k = n + 1; m.sheet(paint, v, [(r * k + i + k, r * k + i + k + 1, r * k + i + 1, r * k + i) for r in range(2) for i in range(n)], jitter=.09)
    if trim: m.sheet(trim, [(x, yy - .004, z + .05) for x, yy, z in v[2 * k:]] + [(x, yy - .004, z) for x, yy, z in v[2 * k:]], [(k + i, k + i + 1, i + 1, i) for i in range(n)])


def vat(m, x, y, r, h, dye, sides=12, z=.02):
    with m.move((x, y, z)):
        m.lathe('wood2', [(r * .9, 0), (r, h), (r * .88, h), (r * .86, h * .8)], sides, jitter=.16); m.cyl(dye, r * .87, .008, at=(0, 0, h * .86), sides=sides)
        for k in (.18, .7): m.sheet('metal:iron', [(math.cos(2 * math.pi * i / sides) * r * q, math.sin(2 * math.pi * i / sides) * r * q, h * (k + d)) for d, q in ((0, .945 + k * .08), (.13, .955 + k * .08)) for i in range(sides)], [(i, (i + 1) % sides, sides + (i + 1) % sides, sides + i) for i in range(sides)])


def brush(m, length, r, paint, wood='wood2'):
    """Кисть стоит на конце черенка, щетина вверху."""
    m.lathe(wood, [(r * .35, 0), (r * .6, length * .3), (r * .45, length * .62)], 7); m.lathe('metal:gold', [(r * .6, length * .6), (r * .85, length * .74)], 8); m.lathe('dark', [(r * .85, length * .74), (r * 1.1, length * .82)], 8); m.lathe(paint, [(r * 1.1, length * .82), (r * .95, length * .9), (0, length)], 8, jitter=.1)


def bell(b, r, h, paint='metal:copper'): b.lathe(paint, [(r, -h), (r * .98, -h * .9), (r * .74, -h * .65), (r * .62, -h * .3), (r * .4, -h * .1), (0, 0)], 10, jitter=.06); b.ball('metal:iron', r * .26, at=(0, 0, -h * 1.03), sides=5, rows=3)


def fire(m, at, r, h, c=('glow:ember', 'glow:fire', 'glow:hot')):
    with m.move(at):
        for a, k in ((0, 1), (2.2, .68), (4.1, .74), (5.4, .5)): m.lathe(c[0], [(r * .35 * k, 0), (r * .62 * k, h * .28 * k), (0, h * k)], 6, at=(math.cos(a) * r * (0 if a == 0 else .5), math.sin(a) * r * (0 if a == 0 else .5), 0), jitter=.05)
        m.lathe(c[1], [(r * .3, 0), (r * .48, h * .2), (0, h * .7)], 6, at=(0, -r * .32, 0)); m.lathe(c[2], [(r * .2, 0), (r * .3, h * .14), (0, h * .42)], 6, at=(0, -r * .6, 0))


def blob(m, paint, r, at, tilt=(0, 0), flat=True, seed=0):
    """Клякса краски."""
    o = [(math.cos(2 * math.pi * i / 9) * r * (1 + .25 * math.sin(i * 2.4 + seed)), math.sin(2 * math.pi * i / 9) * r * (1 + .25 * math.sin(i * 2.4 + seed))) for i in range(9)]; m.extrude(paint, o, .012, at=at, flat=flat, tilt=tilt, jitter=.02)


# ───────── Красильщики ─────────
@building('redDye')
def red_dye(m):
    m.plot('cobble', stones=3); vat(m, -.02, .1, .27, .28, 'red')
    for x in (-.4, .4): m.box('wood', (.05, .05, 1.0), at=(x, .14, .02), bevel=0); m.beam('wood', (x, -.1, .02), (x, .14, .5), .035, bevel=0)
    m.box('wood', (.9, .05, .05), at=(0, .14, 1.0), bevel=0)
    for i, (x0, x1, l) in enumerate(((-.36, -.14, .36), (-.12, .13, .3), (.15, .36, .4))): cloth(m, 'red' if i != 1 else '#c94a3a', x0, x1, 1.02, l, .1, .03, 5, .05, i)
    vat(m, -.27, -.27, .13, .17, '#d9574a', 9); vat(m, .25, -.26, .14, .18, 'dye', 9); m.beam('wood2', (.2, -.24, .14), (.36, -.3, .5), .025, bevel=0)


@building('blueDye')
def blue_dye(m):
    m.plot('cobble', stones=4)
    for t, (w, z, h) in enumerate(((.66, .02, .42), (.5, .47, .36), (.34, .86, .28))):
        for x in (-1, 1):
            for y in (-1, 1): m.box('wood', (.04, .04, h), at=(x * w / 2, .06 + y * w * .38, z), bevel=0)
        m.box('wood2', (w + .1, w * .76 + .1, .03), at=(0, .06, z + h), bevel=0); m.box('wood', (w + .08, .035, .035), at=(0, .05 - w * .38, z + h - .035), bevel=0); n = 4 - t
        for i in range(n): a = -w / 2 + .03 + i * (w - .06) / n; cloth(m, ('#3f6fb0', '#5b93cc', '#2f5590')[(i + t) % 3], a, a + (w - .06) / n - .02, z + h - .01, z + .05, .035 - w * .38, .018, 3, .05, i)
    m.box('dye', (.46, .4, .05), at=(0, .06, 1.17), bevel=0)
    vat(m, .33, -.3, .1, .14, '#3f6fb0', 8)


@building('yellowDye')
def yellow_dye(m):
    m.plot('cobble', stones=0, tufts=2); vat(m, 0, -.1, .31, .3, '#e8b31e', 14)
    for a in range(0, 360, 60): x, y = math.sin(math.radians(a + 30)) * .33, .16 + math.cos(math.radians(a + 30)) * .24; m.box('wood', (.03, .03, .62), at=(x, y, .02), bevel=0)
    n = 12; R = ((.4, .6), (.3, .7), (.05, .98)); v = [(math.cos(2 * math.pi * i / n) * r, .16 + math.sin(2 * math.pi * i / n) * r * .74, z) for r, z in R for i in range(n)] + [(math.cos(2 * math.pi * i / n) * .4, .16 + math.sin(2 * math.pi * i / n) * .4 * .74, .54) for i in range(n)]
    for q, c in ((0, 'dye'), (1, '#ecc24a')): m.sheet(c, v, [f for i in range(q, n, 2) for f in ((i, (i + 1) % n, n + (i + 1) % n, n + i), (n + i, n + (i + 1) % n, 2 * n + (i + 1) % n, 2 * n + i), (3 * n + i, 3 * n + (i + 1) % n, (i + 1) % n, i))], jitter=.05)
    m.ball('metal:gold', .05, at=(0, .16, 1.0), sides=7, rows=4)
    with m.part('paddle', (0, -.12, .3), 'z', 'spin') as p, p.move(tilt=(12, 30)): p.box('wood2', (.05, .05, .78), at=(0, 0, -.1), bevel=0); p.box('wood2', (.2, .05, .24), at=(0, 0, .6), bevel=.01, taper=.8); p.box('#e8b31e', (.205, .056, .1), at=(0, 0, .59), bevel=0)


@building('dryer')
def dryer(m):
    m.plot('grass2', stones=0, tufts=3); C = ('dye', '#e8b31e', '#4a86bd', '#5a9a5a', 'cream', '#d9782b', '#8a5aa8', 'red')
    for r, (y, h) in enumerate(((.32, .98), (.04, .74), (-.24, .5))):
        for x in (-.4, .4): m.box('wood', (.045, .045, h), at=(x, y, .02), bevel=0); m.ball('dye', .035, at=(x, y, h + .04), sides=5, rows=3)
        m.beam('sack', (-.4, y, h - .02), (.4, y, h - .02), .014, bevel=0)
        for i, (a, b) in enumerate(((-.36, -.12), (-.1, .12), (.14, .36))): cloth(m, C[(r * 3 + i * 2 + r) % 8], a, b, h - .02, h - .34 - .05 * (i % 2), y, .025, 4, .12, i + r, 'cream' if i == 1 else None)
    m.box('wood2', (.2, .15, .1), at=(.24, -.36, .02), rot=8, bevel=0); m.ball('dye', .07, at=(.24, -.36, .13), sides=6, rows=4, squash=.6)


@building('palette')
def palette(m):
    m.plot('cobble', stones=4); m.lathe('wall', [(.29, .02), (.28, .42)], 12, at=(0, .08, 0)); m.lathe('stone2', [(.31, .02), (.31, .09)], 12, at=(0, .08, 0), jitter=.12)
    m.entry((0, -.2, .05), (.14, .23), arch=True)
    for s in (-1, 1): m.win((s * .18, -.145, .2), (.08, .11), rot=s * 38)
    with m.move((0, .06, .55), tilt=(26, 0)):   # палитра
        o = [(math.cos(math.radians(a)) * .45 * k, math.sin(math.radians(a)) * .4 * k) for a, k in ((0, 1), (25, 1), (50, 1), (75, 1), (100, 1), (125, 1), (150, 1), (175, 1), (200, 1), (225, .98), (250, .86), (268, .66), (285, .74), (305, .95), (332, 1))]; m.extrude('#d8ab6e', o, .06, flat=True, bevel=.012, jitter=.03)
        for i, (c, a) in enumerate((('red', 200), ('#e8b31e', 160), ('#4f9a55', 118), ('#3f77b8', 78), ('dye', 38), ('cream', 0))): m.lathe(c, [(.085, .055), (.075, .085), (0, .1)], 8, at=(math.cos(math.radians(a)) * .3, math.sin(math.radians(a)) * .255, 0), jitter=.05)
        m.cyl('dark', .06, .064, at=(.1, -.13, 0), sides=9)
    with m.move((.08, .0, .6), tilt=(10, 38)), m.move((0, 0, -.16)): brush(m, .78, .085, 'dye')


@building('pattern')
def pattern(m):
    m.plot('cobble', stones=0, tufts=2); m.plinth((.8, .34), .06, at=(0, .24, 0)); m.timber((.76, .3, .36), at=(0, .24, .06), brace=False, studs=(-.13, .13)); m.roof('dye', (.86, .44, .26), at=(0, .24, .42), rows=4, cols=8)
    for s in (-1, 1): m.box('wood', (.07, .2, .5), at=(s * .39, -.06, .02), bevel=0)
    with m.move((0, -.08, .42)):   # валик с ромбами
        with m.move(rot=90): m.disc('cream', .2, .66, n=12, jitter=.03); m.disc('metal:brass', .07, .9, n=7)
        for i in range(12):
            a = 2 * math.pi * (i + .5) / 12
            for x in ((-.24, -.08, .08, .24) if i % 2 else (-.16, 0, .16)):
                n = Vector((0, math.cos(a), math.sin(a))); t = Vector((0, -math.sin(a), math.cos(a))); c = n * .197; e = Vector((1, 0, 0)); m.sheet('dye' if i % 2 else '#3f77a8', [c + Vector((x, 0, 0)) + p for p in (e * .055, t * .04, -e * .055, -t * .04)], [(0, 1, 2, 3)], jitter=.02)
    pts = [(-.18, .24), (-.29, .2), (-.33, .1), (-.38, .045), (-.43, .035)]; v = [(x, y, z) for y, z in pts for x in (-.27, .27)]; m.sheet('cream', v, [(2 * i + 2, 2 * i + 3, 2 * i + 1, 2 * i) for i in range(4)], jitter=.02)
    for i in range(3):
        (y0, z0), (y1, z1) = pts[i], pts[i + 1]; ym, zm = (y0 + y1) / 2 - .006, (z0 + z1) / 2 + .006
        for x in (-.18, 0, .18): m.sheet('dye' if (i + (x == 0)) % 2 else '#3f77a8', [(x - .06, ym, zm), (x, y1 - .006, z1 + .006), (x + .06, ym, zm), (x, y0 - .006, z0 + .006)], [(0, 1, 2, 3)], jitter=.02)


@building('signpainter')
def signpainter(m):
    m.plot('cobble', stones=0, tufts=2); m.plinth((.66, .36), .05, at=(-.08, .22, 0)); m.box('cream', (.62, .3, .72), at=(-.08, .24, .05), bevel=0, jitter=.02); m.roof('dye', (.72, .38, .16), at=(-.08, .24, .77), rows=2, cols=7, wall='cream')
    for i, (c, x, z, r) in enumerate((('red', -.27, .62, .105), ('#e8b31e', -.07, .5, .115), ('#3f77a8', .12, .64, .1), ('#4f9a55', -.27, .37, .095), ('dye', .12, .38, .09))):   # пятна на стене
        o = [(math.cos(2 * math.pi * k / 9) * r * (1 + .25 * math.sin(k * 2.4 + i)), math.sin(2 * math.pi * k / 9) * r * (1 + .25 * math.sin(k * 2.4 + i))) for k in range(9)]; m.extrude(c, [(x + p, z + q) for p, q in o], .012, at=(0, .085, 0), jitter=.02); m.box(c, (.03, .012, r * 1.3), at=(x + r * .3, .083, z - r * 1.7), bevel=0)
    for x in (-.4, -.08, .24): m.box('wood', (.03, .03, .34), at=(x, -.12, .02), bevel=0)   # леса
    m.box('wood2', (.7, .16, .025), at=(-.08, -.06, .2), bevel=0)
    m.beam('wood', (-.4, -.135, .05), (-.08, -.135, .2), .022, bevel=0)
    for x, c in ((-.3, 'red'), (.12, '#3f77a8')): m.lathe('metal:iron', [(.035, 0), (.042, .07)], 7, at=(x, -.08, .225)); m.cyl(c, .036, .004, at=(x, -.08, .293), sides=7)
    with m.move((.34, -.2, .02), tilt=(6, -5)): brush(m, 1.16, .115, '#e8b31e', 'dye')


@building('rainbowHouse')
def rainbow_house(m):
    m.plot('grass2', stones=0, tufts=3); m.plinth((.5, .4), .06, at=(0, .18, 0)); m.timber((.46, .36, .32), at=(0, .18, .06)); m.roof('dye', (.58, .46, .26), at=(0, .18, .38), cols=6); m.entry((-.09, .0, .05), (.13, .21)); m.win((.11, .0, .14), (.11, .13))
    n = 14   # радуга
    for i, c in enumerate(RAINBOW):
        R, r = .46 - i * .042, .46 - (i + 1) * .042; a, b = circle(R, n, R * 1.45, 0, 180), circle(r, n, R * 1.45 - .046, 0, 180); d = .035
        v = [(x, y, z) for y in (-d, d) for x, z in a] + [(x, y, z) for y in (-d, d) for x, z in b]; k = n + 1; f = [(j, j + 1, 2 * k + j + 1, 2 * k + j)[::-1] for j in range(n)]
        if i == 0: f += [(j, k + j, k + j + 1, j + 1) for j in range(n)]
        if i == 4: f += [(2 * k + j, 2 * k + j + 1, 3 * k + j + 1, 3 * k + j) for j in range(n)]
        with m.move((0, -.25, .02), tilt=(-13, 0)): m.sheet(c, v, f, jitter=.03)
    for s in (-1, 1):
        for dx, dy, r in ((0, 0, .085), (-.06, -.05, .06), (.05, -.06, .055)): m.ball('cream', r, at=(s * .35 + dx, -.27 + dy, .07), sides=7, rows=4, jitter=.04)


@building('tapestry')
def tapestry(m):
    m.plot('cobble', stones=4); m.box('stone2', (.56, .4, .9), at=(0, .2, .02), bevel=0); m.hiproof('dye', (.7, .54, .2), at=(0, .2, .92), ridge=.2, rows=3, cols=6)
    for s in (-1, 1): m.box('wood', (.07, .12, .96), at=(s * .34, -.08, .02), bevel=0)
    for z in (.1, .9):
        with m.move((0, -.09, z), 90): m.disc('wood2', .05, .78, n=8)
    m.quad('cream', (-.28, -.15, .1), (.28, -.15, .1), (.28, -.15, .9), (-.28, -.15, .9)); y = -.153   # гобелен: город, солнце, кайма
    for i in range(7):
        for x in (-.25, .25): m.sheet('dye' if i % 2 else 'gold', [(x - .03, y, .15 + i * .117), (x, y, .105 + i * .117), (x + .03, y, .15 + i * .117), (x, y, .2 + i * .117)], [(0, 1, 2, 3)])
    m.quad('#3f77a8', (-.21, y, .42), (.21, y, .42), (.21, y, .84), (-.21, y, .84)); m.quad('#4f8f4a', (-.21, y, .14), (.21, y, .14), (.21, y, .42), (-.21, y, .42)); m.disc('gold', .075, .004, at=(.09, y - .002, .72), n=10)
    for i, (x, w, h, c) in enumerate(((-.13, .1, .2, 'red'), (0, .11, .28, 'cream'), (.13, .1, .17, 'dye'))): m.sheet(c, [(x - w / 2, y - .004, .36), (x + w / 2, y - .004, .36), (x + w / 2, y - .004, .36 + h), (x, y - .004, .43 + h), (x - w / 2, y - .004, .36 + h)], [(0, 1, 2, 3, 4)])
    for i in range(5): m.sheet('gold' if i % 2 else 'cream', [(-.17 + i * .085 - .03, y - .004, .24), (-.17 + i * .085, y - .004, .19), (-.17 + i * .085 + .03, y - .004, .24), (-.17 + i * .085, y - .004, .29)], [(0, 1, 2, 3)])
    for i, c in enumerate(('red', '#3f77a8', 'gold')): m.lathe(c, [(.03, 0), (.055, .05), (.03, .1)], 7, at=(-.3 + i * .12, -.32, .02))


# ───────── Монахи ─────────
@building('candleshop')
def candleshop(m):
    m.plot('cobble', stones=4); m.plinth((.72, .46), .06, at=(0, .12, 0)); m.timber((.68, .42, .28), at=(0, .12, .06)); m.roof('monk', (.82, .56, .24), at=(0, .12, .34), cols=7); m.entry((-.17, -.09, .05), (.14, .21)); m.win((.13, -.09, .13), (.14, .13))
    with m.move((.1, .1, 0)):
        m.lathe('metal:brass', [(.2, .46), (.23, .52), (.21, .54), (.16, .54)], 12); m.lathe('#f0dfb6', [(.15, .5), (.145, .93), (.11, .96), (.05, .93)], 12, jitter=.03)
        for a, l in ((-1.9, .26), (-1.2, .15), (-.5, .22), (-2.7, .18)): m.lathe('#f6e8c6', [(0, -l), (.04, -l + .05), (.026, 0)], 5, at=(math.cos(a) * .14, math.sin(a) * .14, .94), jitter=.03)
        m.box('black', (.018, .018, .06), at=(0, 0, .93), bevel=0)
    with m.part('flame', (.1, .1, .97), 'z', 'pump') as f: f.lathe('glow:fire', [(0, 0), (.075, .08), (.05, .17), (0, .28)], 8); f.lathe('glow:hot', [(0, .01), (.045, .06), (0, .17)], 7, at=(0, -.04, 0))
    for i in range(4): m.lathe('#f0dfb6', [(.025, 0), (.025, .1 + .03 * (i % 2))], 6, at=(.12 + i * .075, -.32, .02)); m.lathe('glow:fire', [(.012, 0), (0, .045)], 4, at=(.12 + i * .075, -.32, .12 + .03 * (i % 2)))


@building('oratory')
def oratory(m):
    m.plot('cobble', stones=0, tufts=3); m.lathe('stone', [(.42, .02), (.41, .07), (.37, .07), (.36, .12)], 14, jitter=.07); m.lathe('wall', [(.24, .12), (.24, .52)], 12)
    for i, a in m.ring(9, .32, 20): m.lathe('white', [(.04, .12), (.028, .16), (.026, .46), (.04, .5)], 6)
    m.lathe('white', [(.37, .5), (.38, .57), (.33, .58), (.31, .64)], 14); m.dome('metal:gold', .32, at=(0, 0, .63), sides=14, rows=5, squash=.95, jitter=.07); m.lathe('metal:gold', [(.05, .92), (.06, .97), (.02, 1.0), (.018, 1.12)], 7); m.box('metal:gold', (.1, .02, .02), at=(0, 0, 1.07), bevel=0)
    m.entry((0, -.25, .12), (.15, .26), arch=True, paint='wood', step=False); m.steps('stone', .24, 2, .035, .04, at=(0, -.33, .02))


@building('hermitage')
def hermitage(m):
    m.plot('grass2', stones=0, tufts=4); m.lathe('stone3', [(.24, .02), (.17, .12), (.12, .3), (.12, .46), (.18, .58), (.2, .64)], 8, at=(.06, -.02, 0), jitter=.2)
    for x, y, r in ((-.27, -.1, .1), (.32, -.22, .11), (.36, .12, .08)): m.ball('stone3', r, at=(x, y, r * .8), sides=6, rows=4, jitter=.16)
    m.box('wood', (.5, .46, .035), at=(.06, .06, .63), bevel=0); [m.beam('wood', (.06 + s * .1, -.04, .4), (.06 + s * .22, -.12, .63), .035, bevel=0) for s in (-1, 1)]; m.timber((.34, .32, .22), at=(.08, .09, .665), brace=False); m.roof('monk', (.52, .48, .28), at=(.08, .09, .88), rot=90, rows=4, cols=4); m.entry((.03, -.07, .665), (.1, .16), step=False); m.win((.17, -.07, .73), (.07, .08)); m.lantern((-.16, -.12, .86), .05, hook=(-.16, -.02, .88)); m.box('wood', (.025, .025, .24), at=(-.16, -.02, .66), bevel=0)
    for s in (-1, 1): m.beam('wood2', (-.17 + s * .07, -.4, .02), (-.1 + s * .06, -.18, .74), .03, bevel=0)   # лестница
    for i in range(8): t = (i + .7) / 8.4; m.box('wood2', (.15, .025, .022), at=(lerp(-.17, -.1, t), lerp(-.4, -.18, t), lerp(.02, .74, t)), bevel=0)


@building('cloister')
def cloister(m):
    m.plot('cobble', stones=0, tufts=0); m.box('grass2', (.46, .46, .03), at=(0, 0, .02), bevel=0)
    def wing(L, h, arches, back=False):   # галерея вдоль X, аркада на -Y
        m.box('wall2', (L, .03, h), at=(0, .06, .02), bevel=0); w = L / arches
        for i in range(arches):
            with m.move((-L / 2 + w * (i + .5), -.07, .02)):
                a = circle(w * .34, 6, start=0, end=180, z=h * .5); o = [(w / 2, h * .5), (w / 2, h), (w * .25, h), (0, h), (-w * .25, h), (-w / 2, h), (-w / 2, h * .5)]
                m.sheet('white', [(x, 0, z) for x, z in a + o], [(j, j + 7, j + 8, j + 1) for j in range(6)])
                for s in (-1, 1): m.nub('white', (w * .16, .05, h * .52), at=(s * w * .42, .02, 0))
        m.slope('monk', (-L / 2 - .02, -.11, h + .01), (L / 2 + .02, -.11, h + .01), (L / 2 + .02, .09, h + .13), (-L / 2 - .02, .09, h + .13), 2, 7)
    with m.move((0, .34, 0)): wing(.84, .3, 5)
    with m.move((-.33, 0, 0), 90): wing(.6, .3, 3)
    with m.move((.33, 0, 0), -90): wing(.6, .3, 3)
    with m.move((0, -.33, 0)): wing(.84, .17, 5)
    m.lathe('wood', [(.06, .02), (.035, .3), (.045, .5)], 6)
    for x, y, z, r in ((0, 0, .68, .2), (.14, -.04, .56, .13), (-.14, .0, .58, .13), (.02, -.12, .55, .12)): m.ball('leaf', r, at=(x, y, z), sides=7, rows=5, jitter=.14, squash=.88)


@building('altar')
def altar(m):
    m.plot('cobble', stones=0, tufts=3)
    for i in range(4): w = .82 - i * .18; m.box('white' if i % 2 == 0 else 'stone', (w, w * .92, .085), at=(0, .02, .02 + i * .085), bevel=0, jitter=.05)
    m.sheet('monk', [(-.1, -.36, .108), (.1, -.36, .108), (.1, -.28, .194), (-.1, -.28, .194), (-.1, -.2, .28), (.1, -.2, .28), (-.1, -.11, .366), (.1, -.11, .366)], [(0, 1, 2, 3), (3, 2, 5, 4), (4, 5, 7, 6)])
    m.lathe('metal:gold', [(.09, .36), (.05, .41), (.05, .47), (.13, .52), (.27, .62), (.29, .68), (.25, .68), (.2, .62)], 12, at=(0, .02, 0), jitter=.06)
    with m.part('flame', (0, .02, .64), 'z', 'pump') as f: fire(f, (0, 0, 0), .24, .46)
    for x in (-.34, .34): m.lathe('metal:gold', [(.05, .1), (.02, .14), (.02, .34), (.06, .38)], 7, at=(x, -.3, 0)); m.lathe('glow:fire', [(.035, 0), (.045, .04), (0, .14)], 6, at=(x, -.3, .38))


@building('vespers')
def vespers(m):
    m.plot('grass2', stones=0, tufts=3); m.box('stone2', (.84, .34, .1), at=(0, .06, .02), bevel=.008)
    for x in (-.38, -.127, .127, .38): m.box('wood', (.045, .05, .62), at=(x, .06, .12), bevel=0)
    for s in (-1, 1): m.beam('wood', (s * .42, -.14, .1), (s * .38, .06, .52), .035, bevel=0)
    m.box('wood', (.84, .07, .06), at=(0, .06, .7), bevel=0); m.box('wood2', (.8, .05, .04), at=(0, .06, .2), bevel=0); m.roof('monk', (.88, .38, .22), at=(0, .08, .78), rows=3, cols=9, wall='wood2')
    with m.part('bells', (0, .02, .72), 'x', 'swing') as b:
        for x, r, h in ((-.255, .105, .26), (0, .125, .34), (.255, .09, .22)):
            with b.move((x, 0, 0)): bell(b, r, h, 'metal:gold' if x == 0 else 'metal:copper')
    m.beam('sack', (0, -.1, .38), (0, -.18, .1), .016, bevel=0); m.bush((.34, -.28, .02), .07, 'leaf', 'cream'); m.bush((-.33, -.3, .02), .06, 'leaf')


@building('vow')
def vow(m):
    m.plot('cobble', stones=4); m.box('stone2', (.72, .52, .5), at=(0, .12, .02), bevel=0); m.quoins((.72, .52), .5, at=(0, .12, .02), n=5, s=.09); m.hiproof('monk', (.82, .58, .3), at=(0, .13, .52), ridge=.3, rows=4, cols=7)
    m.box('wood', (.36, .04, .42), at=(0, -.15, .03), bevel=0)
    for z in (.1, .34): m.box('metal:iron', (.42, .06, .045), at=(0, -.15, z), bevel=0)
    with m.move((0, -.28, .13), tilt=(-14, 0)):   # замок
        m.tube('metal:steel', [(-.105, 0, .16), (-.105, 0, .22)] + [(x, 0, z) for x, z in circle(.105, 6, start=180, end=0, z=.23)][1:-1] + [(.105, 0, .22), (.105, 0, .16)], .032, 6); m.box('gold', (.34, .13, .28), at=(0, 0, -.1), bevel=.025); m.disc('black', .042, .01, at=(0, -.068, .07), n=9); m.extrude('black', [(-.018, -.05), (.018, -.05), (.012, .06), (-.012, .06)], .01, at=(0, -.068, 0))
        for x in (-.13, .13):
            for z in (-.07, .14): m.box('metal:brass', (.03, .02, .03), at=(x, -.066, z), bevel=0)


@building('cathedral')
def cathedral(m):
    m.plot('cobble', stones=0, tufts=0); m.steps('stone', .3, 2, .025, .04, at=(0, -.3, .02)); m.box('stone2', (.84, .66, .05), at=(0, .06, .02), bevel=0); m.box('white', (.42, .5, .46), at=(0, .14, .06), bevel=0); m.roof('monk', (.6, .5, .26), at=(0, .15, .52), rot=90, rows=4, cols=5, wall='white')
    for s in (-1, 1):
        with m.move((s * .3, -.08, 0)): m.box('white', (.22, .26, .76), at=(0, 0, .06), bevel=0); m.quoins((.22, .26), .74, at=(0, 0, .07), n=2, s=.05); m.coneroof('monk', .165, .38, at=(0, 0, .82), sides=4, rows=4, tip='metal:gold'); m.win((0, -.13, .52), (.08, .18), frame='stone', arch=True, cross=False); m.win((0, -.13, .2), (.07, .16), frame='stone', arch=True, cross=False)
    m.box('white', (.4, .1, .72), at=(0, -.15, .06), bevel=0)
    with m.move((0, -.22, .56), tilt=(-12, 0)):   # роза
        m.annulus('metal:gold', .21, .172, .05, 16); n = 12
        for r0, r1, k in ((.0, .07, 0), (.07, .175, 1)):
            for i in range(n):
                a, b = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n; q = [(math.cos(t) * r, -.012, math.sin(t) * r) for r, t in ((r0, a), (r1, a), (r1, b), (r0, b))]; m.sheet(JEWELS[(i * (2 if k else 1) + k) % 6], q[1:] + q[:1] if r0 else q[:3], [(0, 1, 2, 3)] if r0 else [(0, 1, 2)], jitter=.03)
        for i in range(6):
            with m.move(tilt=(0, 60 * i)): m.box('stone', (.012, .02, .175), at=(0, -.014, 0), bevel=0)
    m.entry((0, -.205, .06), (.16, .24), arch=True, paint='wood', step=False)


@building('reliquary')
def reliquary(m):
    m.plot('cobble', stones=3); m.box('leather', (.8, .6, .06), at=(0, .05, .02), bevel=.01)
    for x in (-.3, .3):
        for y in (-.14, .26): m.lathe('metal:gold', [(.055, .08), (.03, .13), (.06, .2), (.045, .24)], 6, at=(x, y, 0))
    m.box('gold', (.74, .52, .3), at=(0, .06, .23), bevel=0, jitter=.03); m.box('metal:brass', (.79, .57, .045), at=(0, .06, .22), bevel=0); m.box('metal:brass', (.79, .57, .04), at=(0, .06, .5), bevel=0)
    for i, c in enumerate(('red', '#3f77a8', '#4f9a55')): m.ball(c, .062, at=(-.23 + i * .23, -.21, .38), sides=8, rows=4, squash=1.15, jitter=.05); m.annulus('metal:brass', .085, .06, .02, 7, at=(-.23 + i * .23, -.205, .38))
    m.box('glow:hot', (.68, .46, .05), at=(0, .06, .52), bevel=0)
    with m.move((0, .32, .56), tilt=(-24, 0)), m.move((0, -.26, 0)):   # приоткрытая крышка
        y, z = .28, .22; m.poly('gold', [(s * .39, a, b) for s in (-1, 1) for a, b in ((-y, 0), (y, 0), (y * .6, z), (-y * .6, z))], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], bevel=.01); m.box('metal:brass', (.82, .6, .035), at=(0, 0, -.01), bevel=0); m.box('metal:brass', (.07, .36, .02), at=(0, 0, z), bevel=0); m.ball('red', .05, at=(0, 0, z + .04), sides=7, rows=4)
    for i in range(5): x = -.28 + i * .14; m.sheet('glow:hot', [(x - .025, -.21, .56), (x + .025, -.21, .56), (x * 1.18 + .012, -.3, .72 + .05 * (i % 2)), (x * 1.18 - .012, -.3, .72 + .05 * (i % 2))], [(0, 1, 2, 3)])


# ───────── Стеклодувы ─────────
@building('glassworks')
def glassworks(m):
    m.plot('cobble', stones=3, tufts=1); m.lathe('brick', [(.28, .02), (.29, .2), (.2, .36), (.1, .42)], 11, at=(-.14, .12, 0), jitter=.14); m.extrude('stone', [(-.13, 0), (.13, 0)] + circle(.13, 6, start=0, end=180, z=.1), .08, at=(-.14, -.15, .03)); m.extrude('glow:fire', [(-.09, 0), (.09, 0)] + circle(.09, 6, start=0, end=180, z=.09), .02, at=(-.14, -.192, .04)); m.flue((-.3, .3, .1), .7, w=.12, paint='brick', glow=True)
    m.lathe('glass', [(.3, .3), (.3, .34)], 11, at=(-.14, .12, 0))
    m.tube('metal:iron', [(-.12, -.02, .36), (.0, -.04, .5), (.09, -.05, .62)], .028, 6); m.lathe('metal:brass', [(.045, 0), (.045, .06)], 7, at=(.07, -.05, .58), tilt=(0, 40))
    with m.move((.2, -.06, .84)): bubble(m, .27)
    m.box('wood', (.24, .18, .14), at=(.27, -.3, .02), bevel=0)
    for i in range(3): m.lathe('glass:glass', [(.03, 0), (.034, .06), (.012, .09), (.014, .12)], 6, at=(.2 + i * .07, -.3, .16))


def bubble(m, r, c=('glow:#7cc7ad', 'glow:#8fd6bd', 'glow:#a9e4cf', 'glow:#6db79d')):
    """Стеклянный шар: светлые полосы и блик вместо прозрачности."""
    n, k = 12, 6; P = lambda i, j: (math.cos(2 * math.pi * i / n) * r * math.sin(math.pi * j / k), math.sin(2 * math.pi * i / n) * r * math.sin(math.pi * j / k), r * math.cos(math.pi * j / k))
    for j in range(k): m.sheet(c[(0, 2, 1, 1, 0, 3)[j]], [P(i, q) for q in (j, j + 1) for i in range(n)], [(n + i, n + (i + 1) % n, (i + 1) % n, i) for i in range(n)] if 0 < j < k - 1 else [(n + i, n + (i + 1) % n, i) for i in range(n)] if j == 0 else [(n + i, (i + 1) % n, i) for i in range(n)], jitter=.05)
    for a, e, w, h in ((-125, 38, .24, .2), (-60, -20, .1, .1)): q = Vector((math.cos(math.radians(a)) * math.cos(math.radians(e)), math.sin(math.radians(a)) * math.cos(math.radians(e)), math.sin(math.radians(e)))) * r * 1.0; u = Vector((0, 0, 1)).cross(q).normalized(); v = q.cross(u).normalized(); q *= 1.03; m.sheet('glow:#e6fbf3', [q - u * r * w, q - v * r * h, q + u * r * w, q + v * r * h], [(0, 1, 2, 3)])


@building('annealer')
def annealer(m):
    m.plot('cobble', stones=0, tufts=1); n = 7; A = [(.2 * math.cos(math.pi * i / n), .1 + .26 * math.sin(math.pi * i / n)) for i in range(n + 1)]; o = [(.2, 0)] + A + [(-.2, 0)]; k = len(o)
    with m.move((0, .2, .02)):
        m.poly('brick', [(sx * .4, y, z) for sx in (-1, 1) for y, z in o], [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)] + [(k - 1, 0, k, 2 * k - 1)], jitter=.14)
        for x in (-.38, -.13, .13, .38): m.poly('glass', [(x + sx * .035, y * 1.07, z * 1.05) for sx in (-1, 1) for y, z in o], [tuple(range(k)), tuple(range(2 * k - 1, k - 1, -1))] + [(i, i + 1, k + i + 1, k + i) for i in range(k - 1)] + [(k - 1, 0, k, 2 * k - 1)], jitter=.04)
    for x in (-.255, 0, .255): m.extrude('glow:ember', [(-.06, 0), (.06, 0)] + circle(.06, 5, start=0, end=180, z=.05), .02, at=(x, -.0, .07)); m.extrude('glow:hot', [(-.03, 0), (.03, 0)] + circle(.03, 5, start=0, end=180, z=.03), .02, at=(x, -.008, .072))
    m.flue((.26, .26, .32), .36, w=.12, paint='brick', glow=True)
    C = ('glow:#6fbf9f', 'glow:#d98a4a', 'glow:#5aa0c8', 'glow:#8fd6bd', 'glow:#c9608a')
    for r, (y, z) in enumerate(((-.16, .24), (-.3, .1))):   # полки с бутылями
        m.box('wood2', (.8, .13, .03), at=(0, y, z), bevel=0)
        for x in (-.37, .37): m.box('wood', (.03, .1, z), at=(x, y, .02), bevel=0)
        for i in range(7 - r): x = -.33 + i * (.66 / (6 - r)); h = .15 + .05 * ((i + r) % 2); m.lathe(C[(i * 2 + r) % 5], [(.036, 0), (.04, h * .55), (.014, h * .72), (.016, h)], 6, at=(x, y, z + .03), jitter=.08)


@building('shardshop')
def shardshop(m):
    m.plot('cobble', stones=3)
    for x in (-.38, .38): m.box('wood', (.04, .04, .56), at=(x, .06, .02), bevel=0); m.box('wood', (.04, .04, .78), at=(x, .38, .02), bevel=0)
    m.box('wood2', (.76, .03, .5), at=(0, .38, .02), bevel=0); m.awning('glass', 'cream', .86, .4, .18, (0, .42, .82), stripes=7); m.box('wood', (.8, .24, .16), at=(0, -.18, .02), bevel=0); m.box('glass', (.82, .02, .1), at=(0, -.305, .06), bevel=0)
    C = ('glow:#7cc7ad', 'glow:#b9efdc', 'glow:#5fa88f', 'glow:#8fd0ea', 'glow:#e6fbf3', 'glow:#e0a0c0')
    for i in range(26):   # груда осколков
        a = i * 2.4; k = math.sqrt(i / 26); h = .36 * (1 - k * .75) * random.uniform(.8, 1.15); r = random.uniform(.05, .08); m.lathe(C[i % 6], [(r, 0), (r * .8, h * .5), (0, h)], 4, at=(math.cos(a) * .32 * k, -.17 + math.sin(a) * .13 * k, .17), tilt=(-math.sin(a) * 34 * k, math.cos(a) * 42 * k), rot=0, jitter=.1)
    for x, y in ((-.36, -.38), (.1, -.39), (.38, -.37)): m.lathe(C[1], [(.03, 0), (0, .09)], 3, at=(x, y, .02), tilt=(20, 24))


@building('bottlery')
def bottlery(m):
    m.plot('cobble', stones=4); c = 'glow:#4f9a7c'
    with m.move((0, .06, 0)):
        m.lathe('glass', [(.34, .02), (.35, .06), (.35, .5), (.3, .64), (.16, .76), (.11, .84)], 12, jitter=.07); m.lathe('#4a8f77', [(.11, .83), (.105, 1.0)], 10); m.lathe('#7cc7ad', [(.14, .98), (.14, 1.05), (.1, 1.06)], 10); m.lathe('wood2', [(.085, 1.04), (.1, 1.18)], 9, jitter=.1)
        for s, w in ((-1, .05), (-.72, .022)): a = math.radians(-90 + s * 38); m.quad('glow:#c8f0e0', *[(math.cos(a + t) * .358, math.sin(a + t) * .358, z) for t, z in ((-w, .34), (w, .34), (w, .56), (-w, .56))])
        with m.move((0, -.345, .4), tilt=(0, 0)): m.box('cream', (.3, .03, .16), at=(0, .0, -.06), bevel=0); m.extrude('glass', [(-.04, -.05), (.04, -.05), (.045, .02), (.015, .04), (.015, .075), (-.015, .075), (-.015, .04), (-.045, .02)], .012, at=(0, -.02, .01))
        m.entry((0, -.345, .03), (.15, .22), arch=True, paint='wood2'); m.win((.24, -.262, .16), (.09, .12), rot=42, arch=True, cross=False); m.win((-.24, -.262, .16), (.09, .12), rot=-42, arch=True, cross=False)
    for x, h in ((.36, .2), (-.36, .16)): m.lathe('#7cc7ad', [(.045, 0), (.048, h * .55), (.018, h * .75), (.02, h)], 7, at=(x, -.3, .02))


@building('chandelier')
def chandelier(m):
    m.plot('cobble', stones=0, tufts=2); m.lathe('stone', [(.42, .02), (.41, .08)], 8, turn=.5, jitter=.08); m.cyl('slate', .34, .012, at=(0, 0, .075), sides=8)
    P = [(math.cos(math.pi / 4 * (i + .5)) * .37, math.sin(math.pi / 4 * (i + .5)) * .37) for i in range(8)]
    for i, (x, y) in enumerate(P):
        if y > -.2 or abs(x) > .3: m.lathe('white', [(.035, .08), (.024, .13), (.024, .66), (.038, .7)], 6, at=(x, y, 0))
        a = (x, y, .72); m.beam('glass', a, (x * .62, y * .62, .98), .036, bevel=0); m.beam('glass', (x * .62, y * .62, .98), (0, 0, 1.1), .036, bevel=0); b = P[(i + 1) % 8]; m.beam('white', a, (b[0], b[1], .72), .045, bevel=0)
        if y > .1: c = P[(i + 1) % 8]; m.sheet('glow:#6db79d', [(x, y, .72), (c[0], c[1], .72), (c[0] * .62, c[1] * .62, .98), (x * .62, y * .62, .98)], [(0, 1, 2, 3)]) if c[1] > .1 else None
    m.ball('metal:gold', .05, at=(0, 0, 1.12), sides=7, rows=4)
    with m.part('lamp', (0, -.02, 1.06), 'y', 'swing') as l:
        l.box('metal:gold', (.02, .02, .2), at=(0, 0, -.2), bevel=0)
        for r, z, n in ((.29, -.46, 10), (.16, -.26, 6)):
            l.tube('metal:gold', [(math.cos(2 * math.pi * i / 12) * r, math.sin(2 * math.pi * i / 12) * r, z) for i in range(12)], .028, 4, closed=True)
            for i in range(n): a = 2 * math.pi * i / n; x, y = math.cos(a) * r, math.sin(a) * r; l.lathe(('glow:#e6fbf3', 'glow:#5fc49a')[i % 2], [(0, -.2), (.05, -.09), (0, 0)], 4, at=(x, y, z - .01)); l.lathe('glow:fire', [(.032, 0), (0, .11)], 4, at=(x, y, z + .015)) if i % 2 == 0 else None
        for i in range(4): a = math.pi / 2 * i + .4; l.beam('metal:gold', (0, 0, -.06), (math.cos(a) * .29, math.sin(a) * .29, -.46), .018, bevel=0)
        l.lathe('glow:#d9f6ec', [(0, -.8), (.1, -.62), (.07, -.5), (0, -.44)], 6)


@building('stainedglass')
def stainedglass(m):
    m.plot('cobble', stones=4); m.plinth((.72, .54), .06, at=(0, .12, 0)); W, H, T = .33, .42, .84; y = -.13
    m.box('wall2', (.68, .5, H), at=(0, .12, .06), bevel=0); m.roof('glass', (.66, .84, .46), at=(0, .13, H + .05), rot=90, rows=5, cols=6, wall='wall2', over=.07)
    m.extrude('dark', [(-W, .08), (W, .08), (W, H + .03), (0, T + .06), (-W, H + .03)], .05, at=(0, y - .01, 0)); y -= .04
    g = 5; top = lambda x: H + .02 + (T - H) * (1 - abs(x) / .3); rows = (.1, .24, .38, .52, .68)   # витраж во всю стену
    for i in range(g):
        x0, x1 = -.3 + i * .12, -.3 + (i + 1) * .12
        for j in range(5):
            z0 = rows[j]; z1 = rows[j + 1] if j < 4 else 9; q = [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]; q = [(x, min(z, top(x))) for x, z in q]
            if min(top(x0), top(x1)) <= z0 and max(top(x0), top(x1)) <= z0 + .02: continue
            c = [sum(p[k] for p in q) / 4 for k in (0, 1)]; q = [(lerp(c[0], x, .88), lerp(c[1], max(z, z0), .9)) for x, z in q]
            for t in (0, 1): tri = (q[0], q[1], q[2 if (i + j) % 2 else 3]) if t == 0 else (q[(0 if (i + j) % 2 else 1)], q[2], q[3]); m.sheet(JEWELS[(i * 2 + j * 3 + t * 2) % 6], [(x, y, z) for x, z in tri], [(0, 1, 2)], jitter=.05)
    m.annulus('metal:gold', .13, .1, .03, 12, at=(0, y, .5)); m.disc('glow:hot', .1, .02, at=(0, y - .002, .5), n=12); m.disc('glow:#e8584a', .045, .02, at=(0, y - .008, .5), n=8)
    m.bush((.36, -.32, .02), .06, 'leaf', 'blossom'); m.bush((-.36, -.32, .02), .06, 'leaf')


LEAF = [(-.46, -.03), (-.4, -.1), (-.24, -.2), (-.02, -.24), (.16, -.17), (.3, -.06), (.3, .06), (.16, .17), (-.02, .24), (-.24, .2), (-.4, .1), (-.46, .03)]


@building('bellows')
def bellows(m):
    m.plot('cobble', stones=0, tufts=2)
    for x in (-.24, .16):
        for s in (-1, 1): m.beam('wood', (x - .1, s * .26, .02), (x, s * .2, .34), .045, bevel=0); m.beam('wood', (x + .1, s * .26, .02), (x, s * .2, .34), .045, bevel=0)
        m.box('wood', (.06, .5, .05), at=(x, 0, .32), bevel=0)
    m.extrude('wood2', LEAF, .05, at=(0, 0, .37), flat=True, jitter=.05); n = len(LEAF)
    for k in range(3):   # кожаные складки
        lo, hi = .42 + k * .06, .42 + (k + 1) * .06; f = lambda x, z: z + (z - .42) * (.3 - x) * 1.1; mid = 1.0 if k % 2 else .86; v = [(x * .93, y * .93, f(x, lo)) for x, y in LEAF] + [(x * 1.04, y * 1.1, f(x, (lo + hi) / 2)) for x, y in LEAF] + [(x * .93, y * .93, f(x, hi)) for x, y in LEAF]; m.sheet('leather' if k != 1 else '#8a2c3a', v, [(r * n + i, r * n + (i + 1) % n, (r + 1) * n + (i + 1) % n, (r + 1) * n + i) for r in (0, 1) for i in range(n)], jitter=.08)
    m.lathe('metal:brass', [(.09, 0), (.06, .06), (.035, .17), (.05, .19)], 9, at=(.27, 0, .47), tilt=(0, 96))
    with m.part('top', (.3, 0, .6), 'y', 'swing') as t, t.move(tilt=(0, 11.5)):
        t.extrude('glass', [(x - .3, y) for x, y in LEAF], .055, flat=True, bevel=.008, jitter=.05); t.extrude('wood2', [(x * .72 - .32, y * .7) for x, y in LEAF], .02, at=(0, 0, .055), flat=True)
        for i in range(8): a = math.pi / 4 * i; t.box('metal:brass', (.03, .03, .03), at=(-.35 + math.cos(a) * .25, math.sin(a) * .18, .05), bevel=0)
        t.box('wood', (.24, .07, .06), at=(-.68, 0, 0), bevel=0); t.disc('metal:brass', .05, .16, n=7)
    m.lathe('stone', [(.09, .02), (.08, .24), (.12, .26), (.1, .33)], 8, at=(.33, -.27, 0)); fire(m, (.33, -.27, .3), .08, .2)


@building('crystalPalace')
def crystal_palace(m):
    m.plot('grass2', stones=0, tufts=0); m.box('white', (.84, .56, .07), at=(0, .08, .02), bevel=0); G = ('glow:#8fd6bd', 'glow:#a9e4cf', 'glow:#7cc7ad', 'glow:#c4f0e2')
    def vault(L, r, h0, hz, n=6):   # стеклянный свод вдоль X
        o = [(-r, .09)] + [(-r * math.cos(math.pi * i / n), h0 + hz * math.sin(math.pi * i / n)) for i in range(n + 1)] + [(r, .09)]; k = max(2, round(L / .14))
        for i in range(len(o) - 1):
            (y0, z0), (y1, z1) = o[i], o[i + 1]
            for j in range(k): x0, x1 = -L / 2 + L * j / k, -L / 2 + L * (j + 1) / k; m.sheet(G[(i * 3 + j * 2 + i * j) % 4], [(x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1)], [(0, 1, 2, 3)], jitter=.04)
        for e in (-1, 1): m.sheet(G[1], [(e * L / 2, y, z) for y, z in o], [tuple(range(len(o)))[::e]] if e > 0 else [tuple(range(len(o)))[::-1]])
        for j in range(0, k + 1, 1 if k < 4 else 2):
            x = -L / 2 + L * j / k
            for p, q in zip(o, o[1:len(o) // 2 + 2]): m.beam('white', (x, p[0] * 1.01, p[1]), (x, q[0] * 1.01, q[1] + .004), .02, bevel=0)
    with m.move((0, .1, 0)): vault(.8, .22, .3, .2)
    with m.move((0, .06, 0), 90): vault(.62, .2, .5, .36)
    y = -.255; m.annulus('white', .15, .125, .03, 12, at=(0, y, .52)); m.disc('glow:#f0fff8', .125, .02, at=(0, y, .52), n=12); m.extrude('white', [(-.1, 0), (.1, 0)] + circle(.1, 6, start=0, end=180, z=.18), .03, at=(0, y - .004, .08)); m.extrude('leaf', [(-.07, 0), (.07, 0)] + circle(.07, 6, start=0, end=180, z=.17), .03, at=(0, y - .01, .08)); m.lathe('metal:gold', [(.035, .85), (.04, .9), (0, 1.04)], 7, at=(0, .06, 0))
    for x, c in ((-.33, 'blossom'), (-.21, 'red'), (.21, 'gold'), (.33, 'blossom')): m.bush((x, -.29, .02), .055, 'leaf', c, 3)


@building('kaleidoscope')
def kaleidoscope(m):
    m.plot('cobble', stones=3); m.box('wood', (.56, .5, .07), at=(0, .06, .02), bevel=.01)
    for s in (-1, 1): m.beam('wood', (s * .25, -.1, .08), (s * .29, -.0, .56), .06, bevel=0); m.beam('wood', (s * .25, .24, .08), (s * .29, .04, .56), .06, bevel=0); m.lathe('metal:brass', [(.06, 0), (.06, .06)], 8, at=(s * .28, .02, .56), tilt=(0, 90 * s))
    with m.move((0, .0, .58), tilt=(-24, 0)):
        with m.move(tilt=(90, 0)):   # труба вдоль Y: торец на -Y
            m.lathe('glass', [(.2, -.4), (.23, -.36), (.25, .2)], 12, jitter=.06); m.lathe('metal:brass', [(.29, .16), (.31, .2), (.31, .27)], 14); m.lathe('metal:brass', [(.262, -.12), (.262, -.05)], 12); m.lathe('metal:gold', [(.12, -.46), (.21, -.4)], 10)
        y = -.275; n = 12; m.disc('dark', .285, .01, at=(0, y + .004, 0), n=16)
        for ring, (r0, r1) in enumerate(((0, .1), (.1, .19), (.19, .275))):   # узор из повторяющихся лепестков
            for i in range(n):
                a, b, c = (2 * math.pi * (i + k) / n for k in (0, .5, 1)); p = lambda r, t: (math.cos(t) * r, y - .004, math.sin(t) * r)
                if r0: m.sheet(JEWELS[(ring * 2 + i % 2) % 6], [p(r0, b), p(r1, c), p(r1, a)], [(0, 2, 1)], jitter=.02); m.sheet(JEWELS[(ring * 2 + 2 + (i % 2) * 3) % 6], [p(r1, a), p(r0, b), p(r0, b - 2 * math.pi / n)], [(0, 1, 2)], jitter=.02)
                else: m.sheet(JEWELS[(i % 2) * 3 + 1 if i % 2 else 5], [p(0, 0), p(r1, a), p(r1, c)], [(0, 1, 2)], jitter=.02)


# ───────── Могильщики ─────────
def tomb(m, at, w=.14, h=.24, kind=0, rot=0, tilt=(0, 0), paint='stone3'):
    with m.move(at, rot, tilt):
        if kind == 0: m.extrude(paint, [(-w / 2, 0), (w / 2, 0)] + circle(w / 2, 6, start=0, end=180, z=h - w / 2), .05, jitter=.06); m.box('stone2', (w * .5, .06, .02), at=(0, 0, h * .6), bevel=0); m.box('stone2', (.02, .06, h * .3), at=(0, 0, h * .45), bevel=0)
        else: m.box(paint, (.045, .045, h), bevel=0, jitter=.06); m.box(paint, (w, .045, .045), at=(0, 0, h * .62), bevel=0, jitter=.06)
        m.box('stone2', (w * 1.3, .09, .03), bevel=0)


@building('graveyard')
def graveyard(m):
    m.plot('#5b6b45', stones=0, tufts=0)
    trunk = curve([(.12, .16, .02), (.16, .16, .3), (.06, .14, .52), (.14, .12, .78)], 2); m.tube('#4a3a30', trunk, lambda t: .075 * (1 - t) + .022, 6, jitter=.12)   # кривое дерево
    for pts, r in (([(.12, .15, .34), (.28, .12, .5), (.38, .08, .52), (.42, .06, .66)], .036), ([(.08, .14, .5), (-.1, .12, .62), (-.2, .1, .82), (-.32, .08, .84)], .036), ([(.12, .13, .68), (.26, .1, .84), (.27, .08, .98)], .028), ([(.13, .12, .76), (.04, .1, .92), (.08, .08, 1.04)], .026), ([(-.14, .11, .7), (-.28, .08, .68)], .02)): q = curve(pts, 2); m.tube('#4a3a30', q, lambda t, r=r: r * (1 - t * .75), 5)
    tomb(m, (-.24, .12, .02), .19, .34, 0, 6, (0, -5)); tomb(m, (-.26, -.18, .02), .15, .25, 0, -8, (0, 7)); tomb(m, (.0, -.14, .02), .17, .3, 1, 4, (0, -8)); tomb(m, (.25, -.17, .02), .16, .24, 0, 6, (0, 6))
    m.box('earth', (.15, .16, .04), at=(.25, -.27, .02), bevel=0, taper=.8); m.box('earth', (.14, .14, .035), at=(-.02, -.25, .02), bevel=0, taper=.8)
    for a, b in (((-.41, -.4), (-.1, -.4)), ((.12, -.4), (.41, -.4)), ((-.41, -.4), (-.41, .4)), ((.41, -.4), (.41, .4)), ((-.41, .4), (.41, .4))):   # ограда
        L = math.dist(a, b); n = round(L / .1)
        for i in range(n + 1): x, y = lerp(a[0], b[0], i / n), lerp(a[1], b[1], i / n); m.poly('black', [(x - .013, y - .013, .02), (x + .013, y - .013, .02), (x + .013, y + .013, .02), (x - .013, y + .013, .02), (x, y, .23)], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)])
        for z in (.09, .17): m.beam('black', (*a, z), (*b, z), .014, bevel=0)
    for x in (-.1, .12): m.box('stone2', (.06, .06, .28), at=(x, -.4, .02), bevel=0); m.ball('stone', .035, at=(x, -.4, .32), sides=6, rows=3)


@building('gravedigger')
def gravedigger(m):
    m.plot('earth', stones=0, tufts=3)
    with m.move((-.12, .14, .01), tilt=(0, 8)): m.box('stone2', (.52, .42, .07), bevel=0); m.timber((.48, .38, .32), at=(0, 0, .06), wall='wall2', brace=False); m.roof('grave', (.62, .52, .34), at=(0, 0, .38), rows=4, cols=6); m.entry((-.1, -.19, .06), (.13, .22), step=False); m.win((.11, -.19, .16), (.12, .12)); m.flue((.14, .1, .52), .26)
    with m.move((.28, -.12, .0), tilt=(-6, 1)):   # лопата
        m.box('wood2', (.055, .055, .72), at=(0, 0, .1), bevel=0); m.box('wood2', (.2, .055, .05), at=(0, 0, .02), bevel=0)
        m.extrude('metal:steel', [(-.13, .74), (.13, .74), (.145, .98), (.08, 1.12), (0, 1.17), (-.08, 1.12), (-.145, .98)], .045, bevel=.01); m.extrude('metal:iron', [(-.035, .7), (.035, .7), (.02, .95), (-.02, .95)], .07)
    m.pile('earth', .17, .15, at=(-.18, -.27, .02), sides=7, lumps=4, size=.05); m.box('wood', (.035, .035, .52), at=(.06, -.33, .02), bevel=0); m.box('wood', (.13, .03, .03), at=(.02, -.33, .52), bevel=0); m.lantern((-.03, -.33, .5), .075)


COFFIN = [(-.17, 0), (.17, 0), (.32, .72), (.17, 1.04), (-.17, 1.04), (-.32, .72)]


@building('coffinmaker')
def coffinmaker(m):
    m.plot('cobble', stones=4)
    with m.move((0, .06, .02), tilt=(-9, 0)):
        m.extrude('grave', [(x * 1.08, z * 1.03) for x, z in COFFIN], .26, at=(0, .09, 0), bevel=.012, jitter=.03); m.extrude('#7a5230', [(x * .9, .05 + z * .9) for x, z in COFFIN], .06, at=(0, -.05, 0), jitter=.05)
        for i in range(1, 5): m.box('dark', (.012, .012, .8), at=(-.24 + i * .096, -.082, .12), bevel=0)
        m.box('metal:gold', (.05, .03, .34), at=(0, -.09, .56), bevel=0); m.box('metal:gold', (.2, .03, .05), at=(0, -.09, .74), bevel=0)
        m.entry((0, -.085, .0), (.15, .27), paint='wood', step=False)
        for s in (-1, 1): m.win((s * .15, -.085, .4), (.07, .1))
    for i, (x, h) in enumerate(((.3, .62), (.36, .52), (.41, .44))): m.beam('wood2', (x, -.2 + i * .03, .02), (x - .06, .12, h), .05, bevel=0)
    with m.move((-.31, -.24, .02), 78): m.extrude('wood2', [(-.045, -.17), (.045, -.17), (.09, .06), (.045, .17), (-.045, .17), (-.09, .06)], .08, flat=True, bevel=.006)
    m.box('sack', (.1, .06, .03), at=(.2, -.36, .02), rot=20, bevel=0)


@building('wake')
def wake(m):
    m.plot('cobble', stones=0, tufts=2)
    for x in (-.4, .4): m.box('dark', (.04, .04, .74), at=(x, .36, .02), bevel=0); m.box('dark', (.04, .04, .6), at=(x, .06, .02), bevel=0)
    m.box('grave', (.8, .02, .5), at=(0, .37, .2), bevel=0); m.awning('black', 'grave', .88, .34, .14, (0, .4, .78), stripes=6, lip=.06)
    m.box('cream', (.84, .32, .025), at=(0, -.14, .29), bevel=0, jitter=.02); m.sheet('cream', [(-.42, -.302, .3), (.42, -.302, .3), (.42, -.31, .12), (-.42, -.31, .12)], [(3, 2, 1, 0)]); m.sheet('grave', [(-.42, -.306, .19), (.42, -.306, .19), (.42, -.313, .13), (-.42, -.313, .13)], [(3, 2, 1, 0)])
    for x in (-.36, .36): m.box('wood', (.05, .26, .27), at=(x, -.14, .02), bevel=0)
    for x in (-.2, .2): m.lathe('bread', [(.1, 0), (.125, .05), (.09, .08), (0, .1)], 10, at=(x, -.18, .315), jitter=.1); m.lathe('red', [(.04, .09), (0, .115)], 6, at=(x, -.18, .315))
    m.lathe('leather', [(.05, 0), (.06, .07), (.025, .12), (.03, .17)], 8, at=(0, -.08, .315))
    for x, h in ((-.35, .2), (-.04, .26), (.09, .2), (.35, .22)): m.lathe('metal:brass', [(.04, 0), (.015, .03)], 6, at=(x, -.12 if abs(x) > .2 else -.2, .315)); m.lathe('#f0dfb6', [(.022, .02), (.02, h)], 6, at=(x, -.12 if abs(x) > .2 else -.2, .315)); m.lathe('glow:fire', [(.012, 0), (.026, .035), (0, .1)], 5, at=(x, -.12 if abs(x) > .2 else -.2, .315 + h))
    for x in (-.24, .02, .27): m.box('wood', (.16, .09, .13), at=(x, -.38, .02), bevel=0)


@building('crypt')
def crypt(m):
    m.plot('#5b6b45', stones=0, tufts=2); m.box('stone2', (.78, .3, .44), at=(0, .26, .02), bevel=0); m.roof('grave', (.86, .42, .2), at=(0, .26, .46), rows=3, cols=8, wall='stone3')
    for x in (-.32, .32): m.lathe('stone', [(.055, 0), (.038, .05), (.036, .36), (.055, .42)], 7, at=(x, .08, .02))
    m.extrude('black', [(-.13, 0), (.13, 0)] + circle(.13, 6, start=0, end=180, z=.2), .02, at=(0, .1, .02)); m.extrude('glow:#4fc47a', [(-.09, 0), (.09, 0)] + circle(.09, 6, start=0, end=180, z=.17), .02, at=(0, .092, .02))
    m.box('stone3', (.62, .34, .2), at=(-.02, -.2, .02), bevel=.01, jitter=.06); m.box('glow:#5fe08c', (.54, .26, .012), at=(-.02, -.2, .218), bevel=0); m.box('glow:#b6ffc8', (.34, .12, .014), at=(.08, -.22, .222), bevel=0)
    with m.move((-.13, -.17, .235), 16, tilt=(0, -7)): m.box('stone', (.62, .37, .07), bevel=.012); m.box('stone2', (.36, .05, .02), at=(0, 0, .07), bevel=0); m.box('stone2', (.05, .18, .02), at=(.08, 0, .07), bevel=0)
    for i in range(3): m.sheet('glow:#7fe8a0', [(.1 + i * .08, -.2, .23), (.13 + i * .08, -.2, .23), (.17 + i * .09, -.22, .46 + .07 * (i % 2)), (.15 + i * .09, -.22, .46 + .07 * (i % 2))], [(0, 1, 2, 3)])


@building('bonecarver')
def bonecarver(m):
    m.plot('earth', stones=0, tufts=2); m.plinth((.7, .44), .06, at=(0, .16, 0), blocks=2); m.timber((.66, .4, .26), at=(0, .16, .06), wall='wall2'); m.roof('grave', (.74, .5, .24), at=(0, .16, .32), rows=3, cols=7)
    for i in range(5):   # рёбра
        x = -.32 + i * .16; q = curve([(x, -.2, .24), (x, -.21, .4), (x, -.1, .6), (x, .13, .74)], 2); m.tube('bone', q, lambda t: .018 + .022 * t, 4, jitter=.04)
    with m.move((0, .15, .74), 90): m.disc('bone', .05, .78, n=7, jitter=.05)
    for i in range(5): m.ball('bone', .07, at=(-.36 + i * .18, .15, .76), sides=5, rows=3, jitter=.05)
    m.entry((-.2, -.045, .05), (.13, .2))
    with m.move((.14, -.24, .02), 14):   # кубик-череп
        m.box('bone', (.34, .3, .26), at=(0, 0, .1), bevel=.035); m.box('bone', (.24, .24, .1), at=(0, -.0, .02), bevel=0)
        for s in (-1, 1): m.disc('black', .058, .012, at=(s * .082, -.152, .23), n=8); m.disc('glow:#5fe08c', .018, .014, at=(s * .082, -.154, .23), n=6)
        m.sheet('black', [(-.028, -.156, .13), (.028, -.156, .13), (0, -.156, .18)], [(0, 1, 2)])
        for i in range(4): m.box('black', (.014, .012, .06), at=(-.075 + i * .05, -.121, .03), bevel=0)
        for x, y in ((-.08, -.07), (.08, .07), (0, 0)): m.cyl('black', .026, .005, at=(x, y, .36), sides=7)
    for x, y, r in ((-.3, -.32, 20), (-.18, -.36, -30)): m.beam('bone', (x - .07, y, .045), (x + .07, y + .03, .045), .03, bevel=0); m.ball('bone', .028, at=(x - .08, y, .045), sides=5, rows=3); m.ball('bone', .028, at=(x + .08, y + .03, .045), sides=5, rows=3)


@building('chapelOfRest')
def chapel_of_rest(m):
    m.plot('cobble', stones=0, tufts=2); m.box('stone', (.82, .78, .06), at=(0, 0, .02), bevel=.008); m.box('stone3', (.72, .68, .05), at=(0, .02, .08), bevel=0)
    for x in (-.29, .29):
        for y in (-.24, .28): m.lathe('stone', [(.06, .13), (.042, .18), (.038, .58), (.06, .64)], 7, at=(x, y, 0))
    m.box('stone', (.74, .68, .06), at=(0, .02, .64), bevel=.008); m.lathe('stone2', [(.33, .7), (.32, .76)], 12, at=(0, .02, 0)); m.dome('grave', .31, at=(0, .02, .75), sides=12, rows=4, squash=.85, jitter=.14); m.lathe('metal:silver', [(.05, 1.0), (.03, 1.05), (.03, 1.1), (0, 1.2)], 7, at=(0, .02, 0))
    with m.move((0, -.16, .13)):   # саркофаг выдвинут к ступеням
        m.box('stone2', (.24, .5, .05), bevel=0); m.box('white', (.2, .46, .15), at=(0, 0, .05), bevel=0); m.poly('white', [(sx * .12, y, z) for sx, z in ((-1, .2), (1, .2), (.5, .27), (-.5, .27)) for y in (-.25, .25)], [(0, 2, 4, 6), (7, 5, 3, 1), (0, 1, 3, 2), (2, 3, 5, 4), (4, 5, 7, 6), (6, 7, 1, 0)]); m.box('metal:silver', (.04, .3, .015), at=(0, 0, .27), bevel=0); m.box('metal:silver', (.12, .04, .015), at=(0, .06, .27), bevel=0)
    for x in (-.31, .31): m.lathe('glow:blueglow', [(.03, 0), (.04, .04), (0, .13)], 6, at=(x, -.36, .16)); m.lathe('metal:iron', [(.03, .08), (.05, .16)], 7, at=(x, -.36, 0))


@building('mausoleum')
def mausoleum(m):
    m.plot('#4d5548', stones=0, tufts=2)
    for i in range(5): w = .84 - i * .145; m.box('grave' if i % 2 else 'stone2', (w, w, .13), at=(0, .02, .02 + i * .13), bevel=0, taper=.95, jitter=.07)
    m.box('stone', (.3, .3, .36), at=(0, -.27, .02), bevel=0); m.extrude('stone', [(-.19, 0), (.19, 0), (0, .12)], .34, at=(0, -.27, .38)); m.extrude('black', [(-.09, 0), (.09, 0), (.07, .27), (-.07, .27)], .02, at=(0, -.425, .03)); m.extrude('glow:#3f8fd8', [(-.05, 0), (.05, 0), (.035, .18), (-.035, .18)], .02, at=(0, -.43, .03)) 
    m.lathe('metal:iron', [(.07, .67), (.05, .71), (.16, .8), (.14, .8), (.1, .76)], 9, at=(0, .02, 0)); fire(m, (0, .02, .76), .15, .42, ('glow:#3f8fe0', 'glow:#6fc0f5', 'glow:#d5f2ff'))
    for s in (-1, 1): m.lathe('glow:#6fc0f5', [(.03, 0), (.04, .04), (0, .15)], 6, at=(s * .3, -.33, .18))


@building('hearse')
def hearse(m):
    m.plot('cobble', stones=4); m.box('black', (.66, .34, .28), at=(0, .02, .2), bevel=.012); m.box('metal:silver', (.7, .37, .025), at=(0, .02, .2), bevel=0); m.box('grave', (.7, .37, .025), at=(0, .02, .46), bevel=0)
    for x in (-.16, .16): m.box('glow:#8f7a4a', (.24, .02, .17), at=(x, -.152, .26), bevel=0); m.box('grave', (.06, .025, .17), at=(x - .1, -.155, .26), bevel=0); m.box('grave', (.06, .025, .17), at=(x + .1, -.155, .26), bevel=0)
    for x in (-.3, .3):
        for y in (-.12, .16): m.tube('black', [(x, y, .47), (x, y, .72)], .02, 5)
    m.box('black', (.74, .42, .045), at=(0, .02, .71), bevel=.008)   # балдахин с бахромой
    for i in range(7): m.sheet('grave' if i % 2 else 'black', [(-.37 + i * .1057, -.195, .74), (-.37 + (i + 1) * .1057, -.195, .74), (-.37 + (i + .5) * .1057, -.2, .6)], [(0, 2, 1)])
    m.poly('grave', [(s * .3, y, z) for s in (-1, 1) for y, z in ((-.13, .755), (.17, .755), (.02, .86))], [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], bevel=0)
    for x, y in ((-.34, -.18), (.34, -.18), (-.34, .22), (.34, .22)): m.lathe('grave', [(.02, .75), (.045, .82), (.0, .92)], 6, at=(x, y, 0))
    for x in (-.23, .23):
        with m.move((x, -.2, .17)): m.wheel(.155, .035, 6, paint='black', spoke='grave', hub='metal:silver', n=12)
        with m.move((x, .22, .17)): m.disc('black', .15, .03, n=10)
    with m.move((.02, .0, .86), -24, scale=1.25):   # ворон
        m.lathe('black', [(0, -.02), (.06, .05), (.07, .1), (.04, .17), (0, .2)], 7, tilt=(-28, 0)); m.ball('black', .05, at=(0, -.1, .19), sides=7, rows=4); m.cone('metal:gold', .02, .08, at=(0, -.14, .185), sides=4, tilt=(100, 0)); m.extrude('#3a3f4a', [(-.03, 0), (.03, 0), (.05, .16), (-.05, .16)], .015, at=(0, .06, .06), tilt=(-60, 0))
        for s in (-1, 1): m.extrude('#3a3f4a', [(s * .03, .16), (s * .22, .2), (s * .2, .12), (s * .15, .1), (s * .13, .05), (s * .05, .04)], .015, at=(0, .01, 0)); m.ball('glow:redglow', .012, at=(s * .035, -.13, .205), sides=4, rows=3)
    m.beam('wood', (-.33, .02, .22), (-.44, -.1, .06), .03, bevel=0)
