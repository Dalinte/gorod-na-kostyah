"""Улица, ворота, казна, детали и мелочь.  blender -b --factory-startup -P art/blender/world.py -- [имена]"""
import math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K, parts as T
from parts import building, circle, curve, lerp
from mathutils import Vector

TOP, HALF, CURB, CURB_H = .05, .28, .34, .09   # договор со сценой: верх мостовой, полширины, край бортика, его высота


# ───────── Мостовая ─────────
def pave(m, pt, U, V, nu, nv, top=TOP, paint='paving', gap=.05, skip=None, jitter=.17):
    """Плиты по клеткам развёртки. pt(u, v) переводит развёртку в (x, y); ряды сдвинуты как кирпичи."""
    v, f = [], []
    for r in range(nv):
        v0, v1 = lerp(*V, (r + gap / 2) / nv), lerp(*V, (r + 1 - gap / 2) / nv)
        cuts = [i / nu for i in range(nu + 1)] if r % 2 == 0 else [0] + [(i + .5) / nu for i in range(nu)] + [1]
        for a, b in zip(cuts, cuts[1:]):
            u0, u1 = lerp(*U, a) + gap * .06, lerp(*U, b) - gap * .06
            if skip and skip(*pt((u0 + u1) / 2, (v0 + v1) / 2)): continue
            q = [pt(u0, v0), pt(u1, v0), pt(u1, v1), pt(u0, v1)]; h = top + random.uniform(-.003, .002)
            if sum(q[i][0] * q[(i + 1) % 4][1] - q[(i + 1) % 4][0] * q[i][1] for i in range(4)) < 0: q.reverse()
            k = len(v); v += [(x, y, h) for x, y in q]; f.append((k, k + 1, k + 2, k + 3))
    m.sheet(paint, v, f, jitter=jitter)


def curb(m, pt, U, V, n, paint='kerb'):
    """Бортик камнями вдоль V."""
    for i in range(n):
        g = .008; a, b = lerp(*V, i / n) , lerp(*V, (i + 1) / n); a, b = (a + g * (b - a) * 2, b - g * (b - a) * 2); h = CURB_H + random.uniform(-.006, .0)
        q = [pt(U[0], a), pt(U[1], a), pt(U[1], b), pt(U[0], b)]
        c = [sum(p[k] for p in q) / 4 for k in (0, 1)]; t = [(lerp(c[0], x, .9), lerp(c[1], y, .95)) for x, y in q]
        m.poly(paint, [(x, y, 0) for x, y in q] + [(x, y, h) for x, y in t], [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7), (3, 2, 1, 0)], jitter=.13)


def bed(m, outline, h=.044): m.extrude('mortar', outline, h, flat=True, jitter=0)


ID = lambda x, y: (x, y)
SWAP = lambda x, y: (y, x)


@building('road_straight')
def road_straight(m):
    bed(m, [(-CURB, -.5), (CURB, -.5), (CURB, .5), (-CURB, .5)]); pave(m, ID, (-HALF, HALF), (-.5, .5), 3, 6)
    for s in (-1, 1): curb(m, ID, (s * HALF, s * CURB), (-.5, .5), 5)


def turn(m, low=.044):
    P = lambda r, a: (.5 + r * math.cos(math.radians(a)), -.5 + r * math.sin(math.radians(a))); N = 8
    arc = [P(.5 + CURB, 180 - 90 * i / N) for i in range(N + 1)] + [P(.5 - CURB, 90 + 90 * i / N) for i in range(N + 1)]
    v = [(x, y, low) for x, y in arc]; m.sheet('mortar', v, [(i + 1, i, 2 * N + 1 - i, 2 * N - i) for i in range(N)], jitter=0)
    pave(m, P, (.5 - HALF, .5 + HALF), (180, 90), 3, 5)
    curb(m, P, (.5 - CURB, .5 - HALF), (180, 90), 3); curb(m, P, (.5 + HALF, .5 + CURB), (180, 90), 8)


def turn_slope(m, rise):
    """Поворот со спуском: rise(доля пути от -Y к +X) это высота; под дорогой каменная стенка."""
    part = lambda x, y: max(0, min(1, (180 - math.degrees(math.atan2(y + .5, x - .5))) / 90))
    with m.warp(lambda p: Vector((p.x, p.y, p.z + rise(part(p.x, p.y)) if p.z > .001 else 0))): turn(m, .028)
    N = 8
    for r, s in ((.5 + CURB, 1), (.5 - CURB, -1)):
        v = []
        for i in range(N + 1): a = math.radians(180 - 90 * i / N); x, y = .5 + r * math.cos(a), -.5 + r * math.sin(a); v += [(x, y, 0), (x, y, .05 + rise(i / N))]
        f = [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(N)]; m.sheet('stone3', v, f if s > 0 else [q[::-1] for q in f], jitter=.17)


@building('road_turn')
def road_turn(m): turn(m)


@building('road_turn_up')
def road_turn_up(m): turn_slope(m, lambda t: .3 * t)


@building('road_turn_down')
def road_turn_down(m): turn_slope(m, lambda t: .3 * (1 - t))


def stub(m, side):
    """Ответвление к краю клетки: side 1 это +X, -1 это -X."""
    pave(m, lambda u, v: (side * v, u), (-HALF, HALF), (HALF, .5), 3, 1)
    for s in (-1, 1): curb(m, lambda u, v: (side * v, u), (s * HALF, s * CURB), (CURB, .5), 1); curb(m, ID, (side * HALF, side * CURB), (s * HALF, s * .5), 1)


@building('road_join')
def road_join(m):
    bed(m, [(-CURB, -.5), (CURB, -.5), (CURB, -CURB), (.5, -CURB), (.5, CURB), (CURB, CURB), (CURB, .5), (-CURB, .5)])
    pave(m, ID, (-HALF, HALF), (-.5, .5), 3, 6); curb(m, ID, (-HALF, -CURB), (-.5, .5), 5); stub(m, 1)


@building('road_cross')
def road_cross(m):
    bed(m, [(-CURB, -.5), (CURB, -.5), (CURB, -CURB), (.5, -CURB), (.5, CURB), (CURB, CURB), (CURB, .5), (-CURB, .5), (-CURB, CURB), (-.5, CURB), (-.5, -CURB), (-CURB, -CURB)])
    pave(m, ID, (-HALF, HALF), (-.5, -.2), 3, 2); pave(m, ID, (-HALF, HALF), (.2, .5), 3, 2)
    ring = lambda r, a: (r * math.cos(math.radians(a)), r * math.sin(math.radians(a)))
    m.cyl('mortar', .22, .046, sides=12); pave(m, ring, (.1, .21), (0, 360), 1, 8, top=.052, paint='stone3'); m.cyl('stone', .085, .053, sides=8)
    for s in (-1, 1): pave(m, ID, (s * .2, s * HALF), (-.2, .2), 1, 2); stub(m, s)


@building('road_slope')
def road_slope(m):
    with m.warp(lambda p: Vector((p.x, p.y, p.z + (p.y + .5) * .3 if p.z > .001 else 0))):
        m.poly('stone2', [(sx * CURB, y, z) for y in (-.5, .5) for sx, z in ((-1, 0), (1, 0), (1, .043), (-1, .043))], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], jitter=0)
        pave(m, ID, (-HALF, HALF), (-.5, .5), 3, 6)
        for s in (-1, 1): curb(m, lambda x, y: (x, y), (s * HALF, s * CURB), (-.5, .5), 5)
    for s in (-1, 1):
        for i in range(5):
            y = -.32 + i * .17; h = (y + .5) * .3
            for z in range(int(h / .085) + 1): m.box(random.choice(('stone', 'stone3')), (.03, .15, .07), at=(s * (CURB + .004), y + (.04 if z % 2 else 0) - .02, z * .085), bevel=0, jitter=.12)


def hump(y): return .23 * (.5 + .5 * math.cos(2 * math.pi * max(-.5, min(.5, y))))


@building('bridge')
def bridge(m):
    N = 10; ys = [-.5 + i / N for i in range(N + 1)]
    with m.warp(lambda p: Vector((p.x, p.y, p.z + hump(p.y)))):
        pave(m, ID, (-HALF, HALF), (-.5, .5), 3, 10, jitter=.15)
        m.sheet('mortar', [(s * CURB, y, .044) for y in ys for s in (-1, 1)], [(2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2) for i in range(N)], jitter=0)
        for s in (-1, 1):
            curb(m, ID, (s * HALF, s * CURB), (-.5, .5), 10)
            for y in (-.42, -.2, 0, .2, .42): m.box('stone', (.075, .075, .13), at=(s * .315, y, .03), bevel=0)
    under = lambda y: max(0, .175 * math.sqrt(max(0, 1 - (y / .3) ** 2))) if abs(y) < .3 else 0
    for s in (-1, 1):   # боковые стены с аркой
        q = [-.5, -.4, -.3, -.27, -.2, -.1, 0, .1, .2, .27, .3, .4, .5]; x = s * CURB; v = []
        for y in q: v += [(x, y, under(y)), (x, y, .046 + hump(y))]
        f = [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(q) - 1)]; m.sheet('stone3', v, f if s > 0 else [t[::-1] for t in f], jitter=.08)
        for i in range(7):   # клинья арки
            a = math.radians(15 + 25 * i); a2 = math.radians(15 + 25 * i); m.box('stone', (.02, .075, .05), at=(s * (CURB + .006), math.cos(a) * .315, math.sin(a) * .19 - .01), bevel=0, tilt=(0, 0), jitter=.12)
    q = [-.3, -.27, -.2, -.1, 0, .1, .2, .27, .3]; v = [(s * CURB, y, under(y)) for y in q for s in (-1, 1)]; m.sheet('stone2', v, [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(8)])


# ───────── Ворота и казна ─────────
def blocks(m, w, d, h, at=(0, 0, 0), rows=5, cols=3, paint='stone', back='stone2', sides=True, jitter=.13):
    """Стена из крупных камней: тёмная основа, на лице и боках выпуклые плиты."""
    with m.move(at):
        m.box(back, (w, d, h), bevel=0); g = .012
        faces = [((0, -d / 2, 0), 0, w)] + ([((w / 2, 0, 0), 90, d), ((-w / 2, 0, 0), -90, d)] if sides else [])
        for p, rot, L in faces:
            n = max(1, round(cols * L / w)); v, f = [], []
            for r in range(rows):
                cuts = [i / n for i in range(n + 1)] if r % 2 == 0 else [0] + [(i + .5) / n for i in range(n)] + [1]
                for a, b in zip(cuts, cuts[1:]):
                    x0, x1, z0, z1 = -L / 2 + a * L + g / 2, -L / 2 + b * L - g / 2, h * r / rows + g / 2, h * (r + 1) / rows - g / 2; k = len(v); e = .008
                    v += [(x0, -.014, z0), (x1, -.014, z0), (x1, -.014, z1), (x0, -.014, z1), (x0, 0, z1), (x1, 0, z1)]; f += [(k, k + 1, k + 2, k + 3), (k + 3, k + 2, k + 5, k + 4)]
            with m.move(p, rot): m.sheet(paint, v, f, jitter=jitter)


def merlons(m, w, d, z, at=(0, 0), n=3, s=.07, h=.08, paint='stone'):
    for i in range(n):
        for k in range(n):
            if i in (0, n - 1) or k in (0, n - 1): m.box(paint, (s, s, h), at=(at[0] + lerp(-w / 2 + s / 2, w / 2 - s / 2, i / (n - 1)), at[1] + lerp(-d / 2 + s / 2, d / 2 - s / 2, k / (n - 1)), z), bevel=0, jitter=.1)


def archface(m, half, spring, W, H, depth, at, rot, paint='stone', back='stone2'):
    """Стена с полукруглым проёмом лицом к -Y после поворота rot: контур буквой П и клинья."""
    with m.move(at, rot):
        a = circle(half, 8, start=0, end=180, z=spring); d = depth / 2
        top = [(W / 2, 0), (W / 2, H), (-W / 2, H), (-W / 2, 0)]
        out = [(W / 2, spring)] + [(max(-W / 2, min(W / 2, math.cos(math.pi * i / 8) * 9)) if i not in (4,) else 0, H) for i in range(1, 8)] + [(-W / 2, spring)]
        for y, flip in ((-d, False), (d, True)):
            v = [(x, y, z) for x, z in a] + [(x, y, z) for x, z in out]; f = [(i, i + 9, i + 10, i + 1) for i in range(8)]
            m.sheet(back, v, [t[::-1] for t in f] if flip else f)
            for s in (-1, 1): q = [(s * half, y, 0), (s * W / 2, y, 0), (s * W / 2, y, spring), (s * half, y, spring)]; m.sheet(back, q, [(0, 1, 2, 3)] if (s > 0) != flip else [(3, 2, 1, 0)])
        g = [(half, 0)] + a + [(-half, 0)]; m.sheet('stone3', [(x, y, z) for x, z in g for y in (-d, d)], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(len(g) - 1)])
        m.sheet(paint, [(-W / 2, -d, H), (W / 2, -d, H), (W / 2, d, H), (-W / 2, d, H)], [(0, 1, 2, 3)])
        for i in range(9):   # клинья вокруг проёма
            with m.move((0, -d, spring), tilt=(0, 90 - 180 * (i + .5) / 9)): m.box('stone' if i % 2 else 'white', (.095, .05, .085 if i != 4 else .12), at=(0, 0, half - .005), bevel=0, taper=(1.15, 1), jitter=.08)
        for s in (-1, 1):
            for k in range(3): m.box('stone' if k % 2 else 'white', (.08, .05, spring / 3 - .012), at=(s * (half + .035), -d, spring * k / 3), bevel=0, jitter=.08)


@building('gate')
def gate(m):
    # Проём смотрит на +X, башни стоят к югу и северу от него.
    m.extrude('cobble', [(-.55, -.62), (.42, -.62), (.5, -.5), (.5, .5), (.42, .62), (-.55, .62), (-.65, .5), (-.65, -.5)], .03, flat=True, bevel=.008)
    bed(m, [(-.45, -HALF), (.5, -HALF), (.5, HALF), (-.45, HALF)]); pave(m, SWAP, (-HALF, HALF), (-.12, .06), 3, 1, paint='glow:#ffb452'); pave(m, SWAP, (-HALF, HALF), (.06, .2), 3, 1, paint='glow:#e8953f'); pave(m, SWAP, (-HALF, HALF), (.2, .35), 3, 1, paint='#e0a05a'); pave(m, SWAP, (-HALF, HALF), (.35, .5), 3, 1, paint='#b39372')
    for s in (-1, 1): curb(m, SWAP, (s * HALF, s * CURB), (.3, .5), 1)
    for s, x, w, h in ((-1, -.06, .3, .64), (1, .05, .38, 1.12)):   # южная башня ниже и отступает: проём видно с юга
        y = s * .49; blocks(m, w, .3, h, at=(x, y, .02), rows=round(h / .14), cols=3)
        m.box('stone2', (w + .08, .38, .05), at=(x, y, h), bevel=.008); m.box('stone', (w + .08, .38, .05), at=(x, y, h + .05), bevel=.008); merlons(m, w + .08, .38, h + .1, at=(x, y), n=3, s=.09, h=.09)
    archface(m, .3, .34, .72, .82, .3, (.05, 0, .02), 90); m.box('stone', (.36, .66, .05), at=(.05, 0, .82), bevel=.006)
    for y in (-.18, 0, .18): m.box('stone', (.09, .1, .08), at=(.18, y, .87), bevel=0, jitter=.1); m.box('stone', (.09, .1, .08), at=(-.08, y, .87), bevel=0, jitter=.1)
    # Свет внутри: горящая стена в глубине и тёплые бока.
    a = [(-.28, .05), (.28, .05)] + circle(.28, 8, start=0, end=180, z=.34)
    with m.move((-.125, 0, 0), 90): m.sheet('glow:fire', [(x, 0, z) for x, z in a], [tuple(range(len(a)))]); m.sheet('glow:glow', [(x * .72, -.006, .05 + (z - .05) * .74) for x, z in a], [tuple(range(len(a)))]); m.sheet('glow:hot', [(x * .42, -.012, .05 + (z - .05) * .46) for x, z in a], [tuple(range(len(a)))])
    blocks(m, .44, .78, .62, at=(-.36, 0, .02), rows=5, cols=3); m.roof('red', (.86, .54, .26), at=(-.37, 0, .63), rot=90, rows=4, cols=6)
    # Южный бок: окно, знамёна по сторонам проёма, факелы.
    m.drape('leather', (.262, .49, .8), (.17, .46), rot=90)
    with m.move((.27, .49, .6), 90): m.disc('metal:gold', .045, .012, at=(0, -.008, 0), n=8)
    m.drape('leather', (-.06, -.665, .58), (.18, .4)); m.disc('metal:gold', .05, .012, at=(-.06, -.674, .4), n=8)
    m.lantern((.33, .345, .5), .05, hook=(.2, .345, .52)); m.lantern((.3, -.36, .5), .05, hook=(.18, -.36, .52))


BEAM = (0, -.37, 1.02)   # ось качания весов


@building('treasury')
def treasury(m):
    # Вход смотрит на -X, весы стоят с юга, чтобы их видела камера.
    m.extrude('cobble', [(-.42, -.6), (.56, -.6), (.65, -.5), (.65, .5), (.56, .62), (-.42, .62), (-.5, .5), (-.5, -.5)], .03, flat=True, bevel=.008)
    bed(m, [(-.5, -HALF), (.2, -HALF), (.2, HALF), (-.5, HALF)]); pave(m, SWAP, (-HALF, HALF), (-.5, 0), 3, 3); pave(m, SWAP, (-HALF, HALF), (0, .22), 3, 2, paint='metal:brass')
    for s in (-1, 1): curb(m, SWAP, (s * HALF, s * CURB), (-.5, -.2), 2)
    for y, h in ((.47, .98), (-.33, .62)):
        blocks(m, .3, .2 if y < 0 else .3, h, at=(-.02, y, .02), rows=8 if y > 0 else 5, cols=2); d = .28 if y < 0 else .38; m.box('stone3', (.38, d, .05), at=(-.02, y, h + .02), bevel=.008)
        m.hiproof('trick', (.36, d - .02, .14 if y < 0 else .3), at=(-.02, y, h + .07), ridge=0, rows=3, cols=3, trim='metal:brass'); m.ball('metal:gold', .035, at=(-.02, y, h + (.22 if y < 0 else .38)), sides=6, rows=4)
    archface(m, .26, .32, .66, .74, .26, (-.02, .03, .02), -90); m.box('stone3', (.34, .72, .05), at=(-.02, .03, .75), bevel=.008)
    for y in (-.12, .03, .18): m.box('stone', (.09, .09, .07), at=(-.13, y, .8), bevel=0, jitter=.1)
    blocks(m, .52, .9, .66, at=(.36, .08, .02), rows=5, cols=3); m.box('stone3', (.58, .98, .05), at=(.36, .08, .68), bevel=.008); m.hiproof('trick', (.56, .96, .2), at=(.36, .08, .73), ridge=0, rows=4, cols=5, trim='metal:brass')
    m.lathe('stone', [(.2, 0), (.2, .14), (.22, .16)], 10, at=(.36, .1, .78)); m.dome('metal:brass', .205, at=(.36, .1, .94), sides=10, rows=4, squash=.95, jitter=.08); m.lathe('metal:gold', [(.04, 0), (.05, .05), (.015, .09), (0, .18)], 7, at=(.36, .1, 1.12))
    a = [(-.24, .05), (.24, .05)] + circle(.24, 8, start=0, end=180, z=.32)
    with m.move((.095, .03, 0), -90): m.sheet('glow:glow', [(x, 0, z) for x, z in a], [tuple(range(len(a)))]); m.sheet('glow:hot', [(x * .6, -.006, .05 + (z - .05) * .62) for x, z in a], [tuple(range(len(a)))])
    m.drape('trick', (-.185, .47, .82), (.17, .44), rot=-90)
    # Стойка весов
    x, y, z = BEAM; m.lathe('stone', [(.15, .02), (.15, .07), (.1, .09), (.09, .14)], 10, at=(x, y - .06, 0)); m.lathe('metal:brass', [(.075, .13), (.03, .2), (.024, .55), (.04, .58), (.024, .62), (.022, z - .04), (.045, z - .02), (.03, z + .04), (0, z + .13)], 9, at=(x, y - .06, 0))
    m.box('metal:brass', (.05, .1, .05), at=(x, y - .03, z - .025), bevel=.006)
    # Сундук и монеты
    with m.move((.44, -.5, .03), 12): m.box('wood', (.24, .15, .11), bevel=.006); m.box('metal:gold', (.21, .12, .03), at=(0, 0, .105), bevel=0); m.box('wood', (.24, .04, .15), at=(0, .085, .1), tilt=(-15, 0), bevel=0); m.box('metal:brass', (.04, .16, .115), at=(0, 0, 0), bevel=0)
    for i in range(9): m.cyl('metal:gold', .035, .016 * (1 + i % 3), at=(-.3 + (i * .37 % 1) * .62, -.52 + (i * .61 % 1) * .06, .03), sides=8, jitter=.1)
    m.win((.36, -.385, .3), (.13, .2), frame='white', arch=True); m.lantern((-.21, -.34, .5), .045)


@building('scale_beam')
def scale_beam(m):
    arm = curve([(-.4, 0, .02), (-.34, 0, .075), (-.2, 0, .035), (0, 0, .02), (.2, 0, .035), (.34, 0, .075), (.4, 0, .02)], 3); m.tube('metal:gold', arm, lambda t: .017 + .017 * math.sin(math.pi * t), 6)
    m.disc('metal:gold', .06, .06, n=10); m.disc('metal:brass', .036, .08, n=8)
    for s in (-1, 1): m.ball('metal:gold', .03, at=(s * .4, 0, .02), sides=7, rows=4)


@building('scale_pan')
def scale_pan(m):
    for i in range(3):
        a = math.radians(90 + 120 * i); m.beam('metal:brass', (0, 0, 0), (math.cos(a) * .155, math.sin(a) * .155, -.36), .01, bevel=0)
    m.lathe('metal:gold', [(0, -.43), (.09, -.415), (.15, -.38), (.17, -.35), (.155, -.35), (.13, -.375), (0, -.4)], 14, jitter=.05); m.ball('metal:gold', .018, sides=6, rows=4)


# ───────── Детали улицы ─────────
@building('ramp')
def ramp(m):
    for i in range(6):
        y0 = -.27 + i * .09; z0, z1 = i * .022, (i + 1) * .022; m.poly('wood2', [(x, y, z) for x in (-.23, .23) for y, z in ((y0 + .005, .05 + z0), (y0 + .085, .05 + z1), (y0 + .085, .072 + z1), (y0 + .005, .072 + z0))], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], jitter=.14)
    for s in (-1, 1): m.poly('wood', [(s * .235 + d, y, z) for d in (-.015, .015) for y, z in ((-.28, .05), (.27, .05), (.27, .205), (-.28, .075))], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]); m.box('metal:brass', (.036, .036, .02), at=(s * .235, .24, .19), bevel=0)
    m.box('road', (.44, .02, .09), at=(0, .268, .07), bevel=0)
    for k in (0, 1): m.sheet('road', [(-.12, -.14 + k * .16, .101 + k * .039), (0, -.06 + k * .16, .121 + k * .039), (.12, -.14 + k * .16, .101 + k * .039), (.12, -.08 + k * .16, .116 + k * .039), (0, 0 + k * .16, .136 + k * .039), (-.12, -.08 + k * .16, .116 + k * .039)], [(0, 1, 4, 5), (1, 2, 3, 4)])


@building('bump')
def bump(m):
    N = 10; prof = [(1, 0), (.8, .035), (.5, .062), (.2, .075)]; v, f = [(0, 0, .127)], []
    for r, h in prof: v += [(math.cos(2 * math.pi * i / N) * .24 * r, math.sin(2 * math.pi * i / N) * .3 * r, .05 + h) for i in range(N)]
    for k in range(3):
        for i in range(N): j = (i + 1) % N; f.append((1 + k * N + i, 1 + k * N + j, 1 + k * N + N + j, 1 + k * N + N + i))
    f += [(1 + 3 * N + i, 1 + 3 * N + (i + 1) % N, 0) for i in range(N)]; m.sheet('stone3', v, f, jitter=.26)
    with m.move((.03, -.03, .126), 25, tilt=(5, 4)):
        m.box('wood2', (.24, .1, .016), at=(0, -.05, -.012), bevel=0, jitter=.1); m.box('wood2', (.24, .08, .016), at=(.02, .05, -.012), bevel=0, jitter=.2)
        for x in (-.09, .1): m.box('metal:iron', (.02, .02, .01), at=(x, -.05, .003), bevel=0); m.box('metal:iron', (.02, .02, .01), at=(x + .02, .05, .003), bevel=0)


@building('square')
def square(m):
    P = lambda r, a: (r * math.cos(math.radians(a)), r * math.sin(math.radians(a)))
    m.cyl('mortar', .278, .053, sides=20); pave(m, P, (.215, .272), (0, 360), 1, 16, top=.058, paint='road'); pave(m, P, (.12, .208), (0, 360), 1, 12, top=.058, paint='white')
    for i in range(8):
        a = 45 * i; r = .115; m.sheet('smith' if i % 2 else 'road', [(0, 0, .058), (*P(.05, a - 22), .058), (*P(r, a), .058), (*P(.05, a + 22), .058)], [(0, 1, 2, 3)], jitter=.05)


def post(m, w=.3, h=.22):
    """Столб в углу клетки и доска, повёрнутая к камере. Возвращает высоту середины доски."""
    m.lathe('stone', [(.06, 0), (.05, .06)], 7, at=(.41, .41, 0)); m.box('wood', (.045, .045, .74), at=(.41, .41, 0), bevel=0); m.lathe('metal:brass', [(.035, 0), (.04, .03), (0, .07)], 6, at=(.41, .41, .74))
    return m.move((.34, .38, .56), tilt=(-18, 0))


def plank(m, w=.32, h=.25): m.box('road', (w + .03, .026, h + .03), at=(0, 0, -h / 2 - .015), bevel=.006); m.box('dark', (w, .03, h), at=(0, -.004, -h / 2), bevel=0)


@building('signLoop')
def sign_loop(m):
    with post(m):
        plank(m, .27, .27); o = [(x, -.024, z) for x, z in circle(.08, 12, start=110, end=400)]; m.tube('cream', o, .015, 5); m.extrude('cream', [(-.045, 0), (.045, 0), (0, .07)], .02, at=(.063, -.026, .045), tilt=(0, -50))


def dots(m, spots, r=.03):
    m.box('cream', (.2, .012, .2), at=(0, -.02, -.1), bevel=0)
    for x, z in spots: m.disc('black', r, .008, at=(x, -.028, z), n=9)


@building('signEven')
def sign_even(m):
    with post(m): plank(m, .26, .26); dots(m, [(-.05, .05), (.05, -.05)])


@building('signSmall')
def sign_small(m):
    with post(m): plank(m, .26, .26); dots(m, [(0, 0)], .038)


@building('signTurns')
def sign_turns(m):
    ctx = post(m)
    with ctx:
        for s, z in ((1, .07), (-1, -.09)):
            o = [(-.15, -.062), (.1, -.062), (.19, 0), (.1, .062), (-.15, .062)]; m.extrude('road', [(s * x, z + q) for x, q in o], .03, bevel=0); m.extrude('dark', [(s * x, z + q) for x, q in [(-.1, -.018), (.06, -.018), (.06, -.042), (.13, 0), (.06, .042), (.06, .018), (-.1, .018)]], .008, at=(0, -.018, 0))


# ───────── Поле ─────────
def pine(m, at, h=.5, r=.15, paint='pine'):
    x, y, z = at; m.lathe('wood', [(r * .16, 0), (r * .14, h * .25)], 5, at=at); p = random.uniform(0, 1)
    for i in range(3): k = 1 - i * .26; m.lathe(paint, [(r * k, 0), (0, h * .44)], 7, at=(x, y, z + h * (.14 + i * .22)), turn=p + i * .4, jitter=.12)


def tree(m, at, h=.42, r=.15, paint='leaf'):
    x, y, z = at; m.lathe('wood', [(r * .2, 0), (r * .13, h * .5)], 5, at=at); m.ball(paint, r, at=(x, y, z + h * .66), sides=7, rows=4, jitter=.12, squash=.9); m.ball(paint, r * .68, at=(x + r * .62, y - r * .2, z + h * .52), sides=6, rows=4, jitter=.12); m.ball(paint, r * .6, at=(x - r * .6, y - r * .1, z + h * .56), sides=6, rows=4, jitter=.12)


def boulder(m, at, r, paint='stone3', squash=.75):
    v = m.ball(paint, r, at=(at[0], at[1], at[2] + r * squash * .55), sides=6, rows=4, squash=squash, jitter=.12, rot=random.uniform(0, 60)); seen = set()
    for f in v:
        for q in f.verts:
            if q not in seen: seen.add(q); q.co += Vector([random.uniform(-.16, .16) * r for _ in range(3)])


@building('grove_a')
def grove_a(m):
    for x, y, h, r in ((-.22, .2, .62, .19), (.2, .26, .52, .17), (.02, -.06, .56, .18), (-.27, -.24, .4, .15), (.28, -.2, .44, .16)): pine(m, (x, y, 0), h, r, random.choice(('pine', 'pine2')))
    m.bush((.04, -.36, 0), .07, 'leaf')


@building('grove_b')
def grove_b(m):
    for x, y, h, r in ((-.2, .18, .5, .19), (.22, .12, .44, .17), (-.02, -.24, .38, .15)): tree(m, (x, y, 0), h, r)
    pine(m, (.05, .36, 0), .56, .15); m.bush((.3, -.28, 0), .075, 'leaf', 'blossom'); m.bush((-.32, -.22, 0), .065, 'grass2'); boulder(m, (.34, -.05, 0), .06)


@building('rock')
def rock(m):
    boulder(m, (-.08, .08, 0), .3, squash=1.05); boulder(m, (.22, -.06, 0), .2); boulder(m, (-.24, -.2, 0), .14, 'stone'); boulder(m, (.1, -.3, 0), .09, 'stone'); m.bush((.32, .2, 0), .08, 'grass2')


@building('reeds')
def reeds(m):
    for i in range(12):
        a, r = i * 2.4, .06 + .16 * ((i * .618) % 1); x, y = math.cos(a) * r, math.sin(a) * r; h = random.uniform(.2, .36); dx = random.uniform(-.05, .05)
        m.beam('leaf', (x, y, 0), (x + dx, y, h), .014, bevel=0)
        if i % 2: m.lathe('wood', [(.016, 0), (.018, .06), (0, .075)], 5, at=(x + dx, y, h - .01))


def frame(m, paint, h, w=.05, size=.48, blocks_=0, jitter=.05):
    for i in range(4):
        with m.move(rot=90 * i):
            if blocks_:
                for k in range(blocks_): L = 2 * size / blocks_; m.box(paint, (L - .012, w, h * random.uniform(.85, 1)), at=(-size + L * (k + .5), -size + w / 2, 0), bevel=0, jitter=.16)
            else: m.box(paint, (2 * size - w * 1.02, w, h), at=(-w / 2, -size + w / 2, 0), bevel=0, jitter=jitter)


@building('level_1')
def level_1(m):
    frame(m, 'wood2', .032, .04)
    for x in (-1, 1):
        for y in (-1, 1): m.box('wood', (.06, .06, .045), at=(x * .45, y * .45, 0), bevel=0)


@building('level_2')
def level_2(m): frame(m, 'stone', .05, .055, blocks_=6)


@building('level_3')
def level_3(m):
    frame(m, 'metal:brass', .045, .045); frame(m, 'leather', .052, .014, .465)
    for x in (-1, 1):
        for y in (-1, 1): m.lathe('metal:gold', [(.045, 0), (.045, .045), (.02, .06)], 8, at=(x * .435, y * .435, 0))
    m.box('metal:brass', (.018, .018, .42), at=(.435, .435, .04), bevel=0); m.extrude('red', [(0, .27), (-.17, .345), (0, .42)], .012, at=(.43, .435, .04))


@building('terrace')
def terrace(m):
    blocks(m, 1, .12, .3, at=(0, 0, 0), rows=3, cols=4, sides=False); m.box('grass', (1, .16, .02), at=(0, .01, .29), bevel=0)


@building('candle')
def candle(m):
    m.lathe('metal:brass', [(.26, 0), (.3, .03), (.29, .06), (.1, .07), (.06, .12), (.09, .17), (.06, .22), (.1, .28), (.17, .31), (.17, .35), (.13, .35)], 14); m.tube('metal:brass', [(x + .33, 0, z + .1) for x, z in circle(.08, 10)], .018, 5, closed=True)
    m.lathe('cream', [(.12, .33), (.118, .95), (.095, .99), (.05, .965)], 12, jitter=.03)
    for a, l in ((0, .2), (1.6, .34), (3.1, .16), (4.4, .27)): m.lathe('cream', [(0, -l), (.03, -l + .03), (.02, 0)], 5, at=(math.cos(a) * .112, math.sin(a) * .112, .98), jitter=.03)
    m.box('black', (.014, .014, .07), at=(0, 0, .96), bevel=0); m.lathe('glow:fire', [(0, 0), (.045, .06), (.03, .13), (0, .23)], 7, at=(0, 0, 1.0)); m.lathe('glow:hot', [(0, 0), (.03, .04), (0, .13)], 6, at=(0, -.024, 1.01))


@building('inkwell')
def inkwell(m):
    m.lathe('leather', [(.24, 0), (.27, .05), (.25, .2), (.13, .27), (.12, .32), (.15, .34), (.15, .37), (.1, .37)], 12); m.lathe('metal:brass', [(.275, .05), (.28, .085), (.265, .1)], 12); m.lathe('metal:brass', [(.155, .335), (.165, .36), (.15, .38), (.1, .38)], 12); m.cyl('black', .1, .01, at=(0, 0, .36), sides=10)
    q = [Vector(p) for p in curve([(0, 0, .3), (.08, 0, .62), (.24, .02, .95), (.46, .04, 1.2)], 4)]; m.tube('cream', q, lambda t: .013 * (1 - t * .6), 5); v, f = [], []
    for i, p in enumerate(q[3:]):
        t = i / (len(q) - 4); w = .1 * math.sin(math.pi * min(1, t * .85 + .12)) ** .7; v += [(p.x - w, p.y - .01, p.z + w * .55), (p.x, p.y, p.z), (p.x + w, p.y - .01, p.z - w * .55)]
        if i: k = 3 * i; f += [(k - 3, k - 2, k + 1, k), (k - 2, k - 1, k + 2, k + 1)]
    m.sheet('cream', v, f, jitter=.07)


@building('coins')
def coins(m):
    for i, (x, y, n) in enumerate(((0, 0, 7), (.2, -.08, 4), (-.12, -.2, 5), (.08, -.28, 2), (-.22, .06, 3))):
        for k in range(n): m.cyl('metal:gold', .1, .026, at=(x + random.uniform(-.008, .008), y + random.uniform(-.008, .008), k * .029), sides=12, jitter=.09)


if __name__ == '__main__':
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    K.start(palette=dict(T.PALETTE, mortar='#4b4640', paving='#8f8b86', kerb='#726e6a'), metal=(.55, .36)); T.build(args, limit=0); K.export('public/models/world.glb')
