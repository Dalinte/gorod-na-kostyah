"""Детали города поверх kit.py: черепица, фахверк, вывески, колёса, трубы по кривой, подвижные части.

Рецепт здания:  @building('mill')  def mill(m): m.plot(); m.timber(...); m.roof(...)
Сборка:         build(REG, names) собирает модели и проверяет размеры.
Подвижная часть: with m.part('wheel', at=(...), axis='y', kind='spin') as w: w.box(...)
"""
import math, os, random, sys
from contextlib import contextmanager
from mathutils import Matrix, Vector
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K

PALETTE = dict(
    wall='#ead9b5', wall2='#cfb58a', white='#e6dcc6', stone='#a39c8f', stone2='#7c766c', stone3='#8a8378', brick='#a3573c', brick2='#7f3f2e',
    wood='#6d4629', wood2='#a9774a', dark='#3b2418', black='#2a2422', thatch='#c7a45a',
    smith='#c8512b', mirror='#5f9cbd', trick='#6b4a8c', road='#c99a3b', dye='#9a3059', monk='#d9c27a', glass='#5fa88f', grave='#5b6470', common='#99683a', slate='#5b6170', red='#a83a2c', green='#1f5b3f', leather='#6e1f2b', cream='#ecdcb8',
    brass='#d2a545', gold='#e0b23e', iron='#5a5c66', steel='#9aa0aa', copper='#c4713f', silver='#b9cfdb', metal='#c9a24b',
    glow='#ffc766', fire='#ff9a3c', ember='#ff5f26', hot='#ffd98a', redglow='#ff4a32', sky='#a9dcef', blueglow='#8fd0ea',
    grass='#758f48', grass2='#66803f', leaf='#4d7a3c', pine='#3f6b3a', pine2='#345a34', blossom='#d98a9c', water='#4e8fa8', water2='#7fc0d2', earth='#8a6a45', cobble='#8f887b',
    apple='#b5342a', pumpkin='#d9782b', straw='#d2ac55', sack='#b99a6b', bone='#e8dcc0', coal='#25232a', bread='#b0692c', snake='#5d8f3f')

PARTS, SPLIT = {}, False


def lerp(a, b, t): return a + (b - a) * t


def curve(pts, n=4, closed=False):
    """Плавная кривая через точки, n отрезков между соседними."""
    p = [Vector(q) for q in pts]; out = []; c = len(p)
    g = (lambda i: p[i % c]) if closed else (lambda i: p[max(0, min(c - 1, i))])
    for i in range(c if closed else c - 1):
        a, b, d, e = g(i - 1), g(i), g(i + 1), g(i + 2)
        for k in range(n):
            t = k / n; out.append(.5 * (2 * b + (d - a) * t + (2 * a - 5 * b + 4 * d - e) * t * t + (3 * b - a - 3 * d + e) * t ** 3))
    if not closed: out.append(p[-1])
    return out


def circle(r, n=16, rz=None, start=0, end=360, z=0):
    """Точки дуги в плоскости XZ, лицом к -Y."""
    full = abs(end - start) >= 360; k = n if full else n + 1
    return [(r * math.cos(math.radians(start + (end - start) * i / n)), z + (rz or r) * math.sin(math.radians(start + (end - start) * i / n))) for i in range(k)]


class Town(K.Model):
    # --- листы и кривые --------------------------------------------------------
    def sheet(self, paint, verts, faces, **k): return self.poly(paint, verts, faces, recalc=False, **k)

    def quad(self, paint, a, b, c, d, **k): return self.sheet(paint, [a, b, c, d], [(0, 1, 2, 3)], **k)

    def tube(self, paint, pts, r, sides=6, closed=False, **k):
        """Труба по кривой. r число, список или функция от доли пути."""
        p = [Vector(q) for q in pts]; n = len(p); T = []
        for i in range(n):
            a, b = (p[(i - 1) % n], p[(i + 1) % n]) if closed else (p[max(0, i - 1)], p[min(n - 1, i + 1)]); T.append((b - a).normalized())
        u = T[0].orthogonal().normalized(); v, f = [], []
        for i in range(n):
            u = (u - T[i] * u.dot(T[i])).normalized(); w = T[i].cross(u)
            q = r(i / max(1, n - 1)) if callable(r) else r[i] if isinstance(r, (list, tuple)) else r
            v += [p[i] + (u * math.cos(2 * math.pi * s / sides) + w * math.sin(2 * math.pi * s / sides)) * q for s in range(sides)]
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            for s in range(sides): t = (s + 1) % sides; f.append((i * sides + s, i * sides + t, j * sides + t, j * sides + s))
        if not closed: f += [tuple(reversed(range(sides))), tuple(range((n - 1) * sides, n * sides))]
        return self.poly(paint, v, f, **k)

    def disc(self, paint, r, depth=.02, at=(0, 0, 0), n=14, rz=None, **k): return self.extrude(paint, circle(r, n, rz), depth, at=at, **k)

    def annulus(self, paint, R, r, depth, n=14, at=(0, 0, 0), Rz=None, rz=None, **k):
        """Плоское кольцо лицом к -Y."""
        o, i = circle(R, n, Rz), circle(r, n, rz); d = depth / 2
        v = [(x, -d, z) for x, z in o] + [(x, -d, z) for x, z in i] + [(x, d, z) for x, z in o] + [(x, d, z) for x, z in i]; f = []
        for a in range(n):
            b = (a + 1) % n; f += [(a, b, n + b, n + a), (2 * n + b, 2 * n + a, 3 * n + a, 3 * n + b), (b, a, 2 * n + a, 2 * n + b), (n + a, n + b, 3 * n + b, 3 * n + a)]
        return self.poly(paint, v, f, at=at, **k)

    @contextmanager
    def warp(self, fn):
        """Гнёт всё, что построено внутри: fn(Vector) возвращает новую точку."""
        old = set(self.bm.verts)
        yield self
        for v in self.bm.verts:
            if v not in old: v.co = fn(v.co.copy())

    def nub(self, paint, size, at=(0, 0, 0), rot=0, **k):
        """Дешёвый накладной брусок: без дна и без задней грани."""
        x, y, z = size[0] / 2, size[1] / 2, size[2]; v = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0), (-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)]
        return self.sheet(paint, v, [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (3, 0, 4, 7)], at=at, rot=rot, **k)

    # --- крыши -----------------------------------------------------------------
    def slope(self, paint, a, b, c, d, rows=4, cols=6, lift=.016, jitter=.2, thick=.02):
        """Скат черепицей: a, b низ слева направо, если смотреть снаружи; c, d верх справа налево."""
        lips = []; a, b, c, d = map(Vector, (a, b, c, d)); n = (b - a).cross((c + d) / 2 - (a + b) / 2).normalized(); v, f = [], []
        P = lambda s, t: a.lerp(b, s).lerp(d.lerp(c, s), t); W = (b - a).length
        for r in range(rows):
            t0, t1 = r / rows, (r + 1) / rows; w = (P(1, t0) - P(0, t0)).length; q = max(1, round(cols * w / W))
            cuts = [i / q for i in range(q + 1)] if r % 2 == 0 or q < 2 else [0] + [(i + .5) / q for i in range(q)] + [1]
            for s0, s1 in zip(cuts, cuts[1:]):
                k = len(v); low = -n * (thick if r == 0 else 0)
                v += [P(s0, t0) + n * lift, P(s1, t0) + n * lift, P(s1, t1), P(s0, t1), P(s0, t0) + low, P(s1, t0) + low]
                f.append((k, k + 1, k + 2, k + 3)); lips.append((k + 4, k + 5, k + 1, k))
        self.sheet(paint, v, f, jitter=jitter); self.sheet(tuple(x * .45 for x in K.color(paint)), v, lips)

    def roof(self, paint, size, at=(0, 0, 0), rot=0, wall='wall', rows=4, cols=6, trim='wood', over=.05, back=None):
        """Двускатная черепичная крыша, конёк вдоль X. rot=90 поворачивает фронтон к зрителю."""
        x, y, z = size[0] / 2, size[1] / 2, size[2]
        with self.move(at, rot):
            self.slope(paint, (-x, -y, 0), (x, -y, 0), (x, 0, z), (-x, 0, z), rows, cols)
            if back or (back is None and rot): self.slope(paint, (x, y, 0), (-x, y, 0), (-x, 0, z), (x, 0, z), rows, cols)
            else: self.quad(paint, (x, y, 0), (-x, y, 0), (-x, 0, z), (x, 0, z))
            for s in (-1, 1): self.quad('dark', (s * x, s * y, -.018), (-s * x, s * y, -.018), (-s * x, 0, z - .02), (s * x, 0, z - .02))
            if wall:
                X, Y = x - over, y * .94
                self.poly(wall, [(sx * X, q, h) for sx in (-1, 1) for q, h in ((-Y, -.01), (Y, -.01), (0, z * .95))], [(0, 1, 2), (5, 4, 3), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)])
            for sx in (-1, 1):
                for sy in (-1, 1): self.beam(trim, (sx * x, sy * y * 1.02, -.006), (sx * x, 0, z + .006), .03, bevel=0)
            self.box(trim, (2 * x + .03, .034, .03), at=(0, 0, z - .008), bevel=0)

    def hiproof(self, paint, size, at=(0, 0, 0), rot=0, ridge=.35, rows=4, cols=6, trim='wood'):
        """Вальмовая черепичная крыша; ridge=0 даёт шатёр."""
        x, y, z = size[0] / 2, size[1] / 2, size[2]; r = x * ridge; c = [(-x, -y, 0), (x, -y, 0), (x, y, 0), (-x, y, 0)]; L, R = (-r, 0, z), (r, 0, z)
        with self.move(at, rot):
            self.slope(paint, c[0], c[1], R, L, rows, cols); self.slope(paint, c[2], c[3], L, R, rows, cols)
            side = max(2, round(cols * y / x)); self.slope(paint, c[1], c[2], R, R, rows, side); self.slope(paint, c[3], c[0], L, L, rows, side)
            self.quad('dark', *[(p[0], p[1], -.018) for p in reversed(c)])
            for p, q in zip(c, (L, R, R, L)): self.beam(trim, p, (q[0], q[1], q[2] + .006), .026, bevel=0)
            if r > .01: self.box(trim, (2 * r + .03, .03, .028), at=(0, 0, z - .008), bevel=0)

    def coneroof(self, paint, r, height, at=(0, 0, 0), sides=10, rows=4, flare=1.12, tip='metal:brass', lip=.012, jitter=.1):
        """Острая крыша башни рядами черепицы."""
        p = [(0, 0)]
        for i in range(rows):
            k0, k1 = 1 - i / rows, 1 - (i + 1) / rows; p += [(r * k0 * (flare if i == 0 else 1) + lip, height * i / rows), (r * k1 + .001, height * (i + 1) / rows)]
        self.lathe(paint, p, sides, at, jitter=jitter, turn=.5)
        if tip: self.ball(tip, r * .13 + .008, at=(at[0], at[1], at[2] + height), sides=6, rows=4)

    # --- стены -----------------------------------------------------------------
    def timber(self, size, at=(0, 0, 0), rot=0, wall='wall', wood='wood', studs=(), brace=True, w=.03, sides=True, mid=None):
        """Фахверковый этаж: стена, стойки по углам, обвязка, раскосы. studs это места стоек на фасаде по X."""
        x, y, z = size[0] / 2, size[1] / 2, size[2]; e = .006
        with self.move(at, rot):
            self.nub(wall, size)
            for sx in (-1, 1):
                for sy in (-1, 1): self.nub(wood, (w, w, z), at=(sx * (x - w / 2 + e), sy * (y - w / 2 + e), 0))
            for h in (0, z - w) + ((mid,) if mid else ()):
                self.nub(wood, (size[0], w, w), at=(0, -y + w / 2 - e, h))
                if sides:
                    for sx in (-1, 1): self.nub(wood, (w, size[1], w), at=(sx * (x - w / 2 + e), 0, h))
            for s in studs: self.nub(wood, (w * .8, w, z), at=(s, -y + w / 2 - e, 0))
            if brace:
                for sx in (-1, 1): self.beam(wood, (sx * (x - .01), -y + w / 2 - e, z * .45), (sx * (x - z * .5), -y + w / 2 - e, z - .01), w * .8, bevel=0)

    def plinth(self, size, h=.07, at=(0, 0, 0), paint='stone2', blocks=7):
        """Каменное основание с выступающими камнями спереди и справа."""
        x, y = size[0] / 2, size[1] / 2
        with self.move(at):
            self.box(paint, (size[0], size[1], h), bevel=.01)
            for i in range(blocks):
                s = random.uniform(.05, .09); t = (i + random.uniform(.2, .8)) / blocks
                if t < .62: p = (lerp(-x, x, t / .62) * .9, -y, random.uniform(0, h * .45))
                else: p = (x, lerp(-y, y, (t - .62) / .38) * .9, random.uniform(0, h * .45))
                self.nub(random.choice(('stone', 'stone3')), (s if t < .62 else .025, .025 if t < .62 else s, h * .5), at=p, jitter=.08)

    def quoins(self, size, h, at=(0, 0, 0), paint='stone', n=4, s=.055):
        """Угловые камни каменной стены спереди."""
        for sx in (-1, 1):
            for i in range(n): k = s * (1 if i % 2 else .7); self.nub(paint, (k, k, h / n * .86), at=(at[0] + sx * (size[0] / 2 - k / 2 + .008), at[1] - size[1] / 2 + k / 2 - .008, at[2] + h * i / n), jitter=.08)

    def plot(self, paint='cobble', w=.86, d=.86, stones=7, h=.022, tufts=3, at=(0, 0)):
        """Дворик под зданием: низкая плита со срезанными углами, плитки и трава по краям."""
        x, y, c = w / 2, d / 2, .1; self.extrude(paint, [(x - c, -y), (x, -y + c), (x, y - c), (x - c, y), (-x + c, y), (-x, y - c), (-x, -y + c), (-x + c, -y)], h, at=(*at, 0), flat=True, bevel=.006)
        for i in range(stones):
            s = random.uniform(.07, .13); px = lerp(-x, x, (i + random.uniform(.3, .7)) / stones) * .84; self.nub(paint, (s, s * random.uniform(.6, .9), h + .006), at=(at[0] + px, at[1] + random.uniform(-y * .86, -y * .62), 0), rot=random.uniform(-12, 12), jitter=.16)
        for i in range(tufts):
            a = random.uniform(0, 6.28); self.ball('grass2', random.uniform(.03, .05), at=(at[0] + math.copysign(x - .05, math.cos(a)), at[1] + math.sin(a) * (y - .06), h), sides=5, rows=3, squash=.8, jitter=.1)

    # --- окна, двери, мелочь ---------------------------------------------------
    def win(self, at, size=(.08, .11), rot=0, frame='wood', pane='glow:glow', arch=False, round_=False, sill=True, cross=True):
        """Дешёвое окно на стене, которая смотрит на -Y. at это середина низа."""
        w, h = size; e = -.014
        with self.move(at, rot):
            if round_ or arch:
                o = circle(w / 2, 10, z=w / 2) if round_ else [(-w / 2, 0), (w / 2, 0)] + circle(w / 2, 6, start=0, end=180, z=h - w / 2)
                c = (0, w / 2) if round_ else (0, h * .45); k = 1 + .034 / w
                self.extrude(frame, [((x - c[0]) * k, c[1] + (z - c[1]) * (1 + .034 / (w if round_ else h))) for x, z in o], .024, jitter=.04)
                self.sheet(pane, [(x, e, z) for x, z in o], [tuple(range(len(o)))])
            else:
                self.nub(frame, (w + .03, .024, h + .03), at=(0, 0, -.015))
                self.quad(pane, (-w / 2, e, 0), (w / 2, e, 0), (w / 2, e, h), (-w / 2, e, h))
                if sill: self.nub(frame, (w + .05, .04, .014), at=(0, -.008, -.02))
            if cross:
                t = .005; H = w if round_ else h
                self.quad(frame, (-t, e - .003, 0), (t, e - .003, 0), (t, e - .003, H), (-t, e - .003, H)); self.quad(frame, (-w / 2, e - .003, H * .5 - t), (w / 2, e - .003, H * .5 - t), (w / 2, e - .003, H * .5 + t), (-w / 2, e - .003, H * .5 + t))

    def entry(self, at, size=(.13, .21), rot=0, paint='wood2', frame='dark', arch=False, step=True):
        """Дверь из трёх досок в раме."""
        w, h = size
        with self.move(at, rot):
            if arch:
                o = [(-w / 2, 0), (w / 2, 0)] + circle(w / 2, 6, start=0, end=180, z=h - w / 2)
                self.extrude(frame, [(x * 1.25, z * 1.08) for x, z in o], .03); self.extrude(paint, o, .03, at=(0, -.008, 0))
            else:
                self.nub(frame, (w * 1.28, .03, h * 1.1))
                for i in (-1, 0, 1): self.nub(paint, (w * .31, .03, h), at=(i * w / 3, -.008, 0), jitter=.1)
            self.box('metal:brass', (.018, .018, .018), at=(w * .3, -.03, h * .45), bevel=0)
            if step: self.box('stone', (w * 1.5, .07, .02), at=(0, -.045, 0), bevel=0)

    def flue(self, at, h=.24, w=.09, paint='stone2', cap='dark', glow=False):
        """Каменная труба с шапкой."""
        with self.move(at):
            self.box(paint, (w, w, h), bevel=0, taper=.9)
            for z in (.25, .6): self.nub('stone', (w * .5, w * 1.04, h * .16), at=(w * .2, 0, h * z), jitter=.1)
            self.box(paint, (w * 1.25, w * 1.25, .03), at=(0, 0, h), bevel=0); self.box('glow:ember' if glow else cap, (w * .6, w * .6, .012), at=(0, 0, h + .026), bevel=0)

    def lantern(self, at, s=.04, glow='glow:glow', hook=None, post=0):
        """Фонарь висит под точкой at; hook это точка крепления, post высота столба под фонарём."""
        with self.move(at):
            self.box(glow, (s, s, s * 1.3), at=(0, 0, -s * 1.6), bevel=0); self.box('dark', (s * 1.35, s * 1.35, s * .3), at=(0, 0, -s * .3), bevel=0, taper=.4); self.box('dark', (s * 1.2, s * 1.2, s * .2), at=(0, 0, -s * 1.75), bevel=0)
            if post: self.box('wood', (.022, .022, post), at=(0, 0, -s * 1.75 - post), bevel=0)
        if hook: self.beam('dark', hook, at, .014, bevel=0)

    def awning(self, c1, c2, width, depth, drop, at, rot=0, stripes=6, lip=.035):
        """Полосатый навес: задний край на at, спускается к -Y. Под навесом тёмная изнанка."""
        x = width / 2; w = width / stripes
        with self.move(at, rot):
            for i in range(stripes):
                a, b = -x + i * w, -x + (i + 1) * w; m_ = (a + b) / 2
                self.sheet(c1 if i % 2 == 0 else c2, [(a, 0, 0), (b, 0, 0), (a, -depth * .55, -drop * .4), (b, -depth * .55, -drop * .4), (a, -depth, -drop), (b, -depth, -drop), (a, -depth - .006, -drop - lip * .6), (b, -depth - .006, -drop - lip * .6), (m_, -depth - .006, -drop - lip * 1.3)],
                           [(2, 3, 1, 0), (4, 5, 3, 2), (6, 8, 7, 5, 4)], jitter=.02)
            self.quad('dark', (x, -depth, -drop - .012), (-x, -depth, -drop - .012), (-x, 0, -.012), (x, 0, -.012))

    def board(self, at, size=(.2, .14), rot=0, paint='dark', frame='metal:brass', d=.02):
        """Доска вывески лицом к -Y, центр на at. Знак кладут поверх, на y = -d."""
        with self.move(at, rot): self.box(frame, (size[0] + .025, d * .8, size[1] + .025), at=(0, 0, -size[1] / 2 - .0125), bevel=0); self.box(paint, (size[0], d, size[1]), at=(0, -.004, -size[1] / 2), bevel=0)

    def pennant(self, paint, at, h=.3, w=.13, pole='wood', dir=1):
        """Флажок на древке."""
        with self.move(at): self.box(pole, (.014, .014, h), bevel=0); self.extrude(paint, [(0, h * .6), (w * dir, h * .78), (0, h * .98)], .01)

    def drape(self, paint, at, size=(.1, .24), rot=0, trim='metal:brass'):
        """Полотнище с раздвоенным низом, at это середина верха."""
        w, h = size
        with self.move(at, rot): self.extrude(paint, [(-w / 2, 0), (w / 2, 0), (w / 2, -h), (0, -h * .82), (-w / 2, -h)], .012); self.box(trim, (w * 1.25, .022, .016), bevel=0)

    def wheel(self, r, w=.05, spokes=8, rim=.16, paint='wood', spoke='wood2', hub='dark', n=16):
        """Колесо лицом к -Y, центр в начале координат."""
        self.annulus(paint, r, r * (1 - rim), w, n, jitter=.08)
        for i in range(spokes // 2):
            with self.move(tilt=(0, 360 * i / spokes)): self.box(spoke, (r * .1, w * .5, r * 1.8), at=(0, 0, -r * .9), bevel=0)
        self.disc(hub, r * .18, w * 1.4, n=8)

    def waterwheel(self, r, w=.14, paddles=12):
        for s in (-1, 1): self.annulus('wood2', r * .92, r * .74, .022, paddles, at=(0, s * w / 2, 0), jitter=.1)
        for i in range(paddles):
            with self.move(tilt=(0, 360 * i / paddles)): self.box('wood', (.022, w * .98, r * .3), at=(0, 0, r * .7), bevel=0, jitter=.1)
        for s in (-1, 1):
            for i in range(3):
                with self.move((0, s * w / 2, 0), tilt=(0, 60 * i + 15)): self.box('wood', (.032, .024, r * 1.64), at=(0, 0, -r * .82), bevel=0)
        self.disc('dark', r * .14, w * 1.35, n=8); self.disc('metal:brass', r * .07, w * 1.55, n=6)

    def dice(self, s, at=(0, 0, 0), rot=0, tilt=(0, 0), face=6, side=1, paint='bone', pip='black'):
        """Кубик: точки сверху и спереди."""
        P = {1: [(0, 0)], 2: [(-1, -1), (1, 1)], 3: [(-1, -1), (0, 0), (1, 1)], 4: [(-1, -1), (1, 1), (-1, 1), (1, -1)], 5: [(-1, -1), (1, 1), (-1, 1), (1, -1), (0, 0)], 6: [(-1, y) for y in (-1, 0, 1)] + [(1, y) for y in (-1, 0, 1)]}
        with self.move(at, rot, tilt):
            self.box(paint, (s, s, s), bevel=s * .1); q = s * .27; r = s * (.13 if face == 1 else .1)
            for x, y in P[face]: self.cyl(pip, r, .004, at=(x * q, y * q, s), sides=7)
            for x, z in P[side]: self.disc(pip, s * (.15 if side == 1 else .1), .006, at=(x * q, -s / 2, s / 2 + z * q), n=7)

    def pile(self, paint, r, h, at=(0, 0, 0), sides=8, lumps=6, size=.04, lump=None):
        """Куча: гранёный холмик и комки по нему."""
        with self.move(at):
            self.lathe(paint, [(r, 0), (r * .72, h * .5), (r * .3, h * .9), (0, h)], sides, jitter=.14)
            for i in range(lumps): a = 2.4 * i; k = .35 + .5 * ((i * .618) % 1); self.box(lump or paint, (size, size, size), at=(math.cos(a) * r * k, math.sin(a) * r * k, h * (1 - k) * .95), rot=i * 40, bevel=0, jitter=.16)

    def bush(self, at, r=.08, paint='leaf', flowers=None, n=4):
        self.ball(paint, r, at=(at[0], at[1], at[2] + r * .55), sides=7, rows=4, squash=.85, jitter=.1)
        if flowers:
            for i in range(n): a = 2.4 * i + .7; self.box(flowers, (r * .34, r * .34, r * .3), at=(at[0] + math.cos(a) * r * .72, at[1] + math.sin(a) * r * .72 - r * .1, at[2] + r * (.78 + .25 * (i % 2))), rot=i * 31, bevel=0, taper=.6)

    def barrel(self, at=(0, 0, 0), r=.055, height=.13, paint='wood', hoop='metal:metal'):
        with self.move(at):
            self.lathe(paint, [(r * .8, 0), (r, height * .5), (r * .8, height)], 8, jitter=.1)
            for z in (.16, .7):
                p = lambda q, h: [(math.cos(math.pi * i / 4) * r * q, math.sin(math.pi * i / 4) * r * q, height * h) for i in range(8)]
                self.sheet(hoop, p(.98, z) + p(.98, z + .14), [(i, (i + 1) % 8, 8 + (i + 1) % 8, 8 + i) for i in range(8)])

    def sack(self, at, r=.06, h=.11, paint='sack', rot=0): self.lathe(paint, [(r * .7, 0), (r, h * .35), (r * .8, h * .75), (r * .3, h * .88), (r * .45, h)], 7, at, rot=rot, jitter=.06)

    def flames(self, at, r=.08, h=.16):
        """Огонь: три языка."""
        with self.move(at):
            for i, (dx, k, c) in enumerate(((0, 1, 'fire'), (-.55, .65, 'ember'), (.55, .75, 'ember'), (.08, .55, 'hot'))): self.lathe('glow:' + c, [(r * .3 * k, 0), (r * .6 * k, h * .3 * k), (0, h * k)], 5, at=(dx * r, -.4 * r if c == 'hot' else 0, 0), jitter=.05)

    # --- подвижные части -------------------------------------------------------
    @contextmanager
    def part(self, name, at, axis, kind):
        """Часть здания со своей осью. При SPLIT уходит отдельным узлом <здание>__<часть>, иначе строится на месте."""
        if not SPLIT:
            with self.move(at): yield self
            return
        assert len(self.stack) == 1, 'часть объявляют вне move()'
        node = f'{self.name}__{name}'; p = Town(node); yield p; p.finish(ground=False)
        PARTS[self.name] = dict(node=node, at=[round(at[0], 4), round(at[2], 4), round(-at[1], 4)], axis={'x': 'x', 'y': 'z', 'z': 'y'}[axis], kind=kind)


REG = {}


def building(name):
    def put(fn): REG[name] = fn; return fn
    return put


def build(names=None, limit=1500, ground=True):
    """Собирает рецепты. Случайность у каждой модели своя: правка одной не меняет другие."""
    bad = []
    for name, fn in REG.items():
        if names and name not in names: continue
        random.seed(name); m = Town(name); fn(m); m.finish(ground=ground); ob = next(o for o in K.MODELS if o.name == name)
        xs, ys, zs = zip(*(v.co for v in ob.data.vertices)); t = K.triangles(ob)
        if limit and (t > limit or min(xs) < -.495 or max(xs) > .495 or min(ys) < -.495 or max(ys) > .495 or max(zs) > 1.26 or max(zs) < .48 or min(zs) < -.03): bad.append(f'  {name}: x {min(xs):.2f}…{max(xs):.2f}, y {min(ys):.2f}…{max(ys):.2f}, z {min(zs):.2f}…{max(zs):.2f}, треугольников {t}')
    print('ВНЕ РАЗМЕРА:\n' + '\n'.join(bad) if bad else 'Размеры в порядке')
