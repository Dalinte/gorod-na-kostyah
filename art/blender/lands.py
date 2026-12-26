"""Земли целиком: подставка, трава, вода, обрывы, рощи, домики вокруг.
blender -b --factory-startup -P art/blender/lands.py -- [suburb river hill]
Карта берётся прямо из src/content/lands.ts через node."""
import json, math, os, random, subprocess, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K, parts as T, world as W
from parts import lerp
from mathutils import Vector
from mathutils.bvhtree import BVHTree

STEP = .3                       # высота одной ступени террасы
BASE, TABLE = -.4, -.78         # верх подставки и стол под ней
BED, SURFACE = -.17, -.07       # дно и гладь воды от уровня клетки
RINGS = (0, .1, .3, .325, .55, .8, 1)
ROOFS = ('red', 'red', 'mirror', 'red', 'common', 'slate')


def smooth(a, b, x): t = max(0, min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t)


class Land:
    def __init__(self, d):
        self.d, (self.w, self.h) = d, d['size']; self.river = d['id'] == 'river'
        self.gates = [(x - 1, y) for x, y in d['gates']]; self.treasuries = [(x + 1, y) for x, y in d['treasuries']]
        self.cx, self.cy = (self.w - 1) / 2, -(self.h - 1) / 2; a, b = self.w / 2 + 1, self.h / 2
        self.Ry = b + 2.1; self.Rx = a / math.sqrt(.93 - (b / self.Ry) ** 2); self.spots = []

    def inside(self, x, y): return 0 <= x < self.w and 0 <= y < self.h
    def kind(self, x, y): return self.d['map'][y][x] if self.inside(x, y) else 'o'
    def level(self, x, y):
        x, y = max(0, min(self.w - 1, x)), max(0, min(self.h - 1, y)); return int(self.d['heights'][y][x]) * STEP if self.d.get('heights') else 0
    def wet(self, x, y):
        if self.inside(x, y): return self.kind(x, y) == '~'
        return self.river and -1 < x < self.w and self.kind(x, max(0, min(self.h - 1, y))) == '~'

    # --- поле ------------------------------------------------------------------
    def field(self, m, water):
        for y in range(self.h):
            for x in range(-1, self.w + 1):
                z = self.level(x, y); X, Y = x, -y; own = self.inside(x, y); wet = self.wet(x, y); top = z + (BED if wet else 0)
                near = [((x, y + 1), (X - .5, Y - .5), (X + .5, Y - .5)), ((x + 1, y), (X + .5, Y - .5), (X + .5, Y + .5)), ((x, y - 1), (X + .5, Y + .5), (X - .5, Y + .5)), ((x - 1, y), (X - .5, Y + .5), (X - .5, Y - .5))]
                if wet:
                    m.quad('bed', (X - .5, Y - .5, top), (X + .5, Y - .5, top), (X + .5, Y + .5, top), (X - .5, Y + .5, top)); s = z + SURFACE
                    v = [(X - .5 + i / 2, Y - .5 + j / 2, s) for j in range(3) for i in range(3)]; water.sheet('glass:water', v, [(j * 3 + i, j * 3 + i + 1, j * 3 + i + 4, j * 3 + i + 3) for j in range(2) for i in range(2)], jitter=.09)
                    for (n, a, b) in near:   # берег
                        if self.wet(*n): continue
                        a, b = Vector((*a, 0)), Vector((*b, 0)); inn = Vector((X, Y, 0)) - (a + b) / 2
                        m.quad('bank', (*b.xy, top), (*a.xy, top), (*a.xy, z), (*b.xy, z), jitter=.1)
                        water.quad('glass:foam', *[(p.x, p.y, s + .004) for p in (a, b, b + inn * .11 + (a - b) * .06, a + inn * .13 + (b - a) * .05)])
                        for i in range(4):
                            if random.random() < .75: p = a.lerp(b, (i + random.uniform(.25, .75)) / 4) + inn * .07; W.boulder(m, (p.x, p.y, s - .05), random.uniform(.045, .085), random.choice(('stone', 'stone3')))
                    for i in range(4):   # срезанные углы: берег не повторяет сетку
                        (n1, a, b), (n2, c, e) = near[i], near[(i + 1) % 4]; diag = (n1[0] + n2[0] - x, n1[1] + n2[1] - y)
                        if self.wet(*n1) or self.wet(*n2) or self.wet(*diag): continue
                        p = Vector(b); q, r = p.lerp(Vector(a), .34), p.lerp(Vector(e), .34); mid = (q + r) / 2 + (p - (q + r) / 2) * .22
                        m.sheet('grass', [(*p, z), (*r, z), (*mid, z), (*q, z)], [(0, 1, 2, 3)], jitter=.05)
                        m.sheet('bank', [(*q, top), (*mid, top), (*r, top), (*q, z), (*mid, z), (*r, z)], [(1, 0, 3, 4), (2, 1, 4, 5)], jitter=.1)
                        water.sheet('glass:foam', [(*q, s + .004), (*mid, s + .004), (*r, s + .004)] + [(*(t + (Vector((X, Y)) - p) * .11), s + .004) for t in (q, mid, r)], [(1, 0, 3, 4), (2, 1, 4, 5)])
                    continue
                i = .018 if own else 0; v = [(lerp(X - .5 + i, X + .5 - i, a / 3), lerp(Y - .5 + i, Y + .5 - i, b / 3), z) for b in range(4) for a in range(4)]
                tone = Vector(K.color('grass' if own else 'meadow')) * ((1.05 if (x + y) % 2 else .97) if own else 1)
                m.sheet(tuple(tone), v, [(b * 4 + a, b * 4 + a + 1, b * 4 + a + 5, b * 4 + a + 4) for b in range(3) for a in range(3)], jitter=.07)
                if own:   # чуть заметная граница клетки
                    o = [(X - .5, Y - .5, z), (X + .5, Y - .5, z), (X + .5, Y + .5, z), (X - .5, Y + .5, z)]; q = [v[0], v[3], v[15], v[12]]
                    m.sheet('border', o + q, [(k, (k + 1) % 4, 4 + (k + 1) % 4, 4 + k) for k in range(4)], jitter=0)
                for (n, a, b) in near:   # обрыв террасы
                    if not (0 <= n[1] < self.h and -1 <= n[0] <= self.w): continue
                    low = self.level(*n)
                    if low < z - .01: self.cliff(m, a, b, low, z)

    def cliff(self, m, a, b, low, top, n=3):
        """Подпорная стена от a к b: тёмная основа и камни рядами."""
        a, b = Vector((*a, 0)), Vector((*b, 0)); d = (b - a).normalized(); out = Vector((d.y, -d.x, 0)); rows = max(1, round((top - low) / .1)); H = (top - low - .02) / rows
        m.quad('mortar', (*a.xy, low), (*b.xy, low), (*b.xy, top), (*a.xy, top)); v, f = [], []
        for r in range(rows):
            cuts = [i / n for i in range(n + 1)] if r % 2 == 0 else [0] + [(i + .5) / n for i in range(n)] + [1]
            for s0, s1 in zip(cuts, cuts[1:]):
                p, q = a.lerp(b, s0 + .012), a.lerp(b, s1 - .012); e = out * random.uniform(.015, .035); z0, z1 = low + r * H + .006, low + (r + 1) * H - .004; k = len(v)
                v += [(*(p + e).xy, z0), (*(q + e).xy, z0), (*(q + e).xy, z1), (*(p + e).xy, z1), (*p.xy, z1), (*q.xy, z1)]; f += [(k, k + 1, k + 2, k + 3), (k + 3, k + 2, k + 5, k + 4)]
        m.sheet('stone3', v, f, jitter=.17); e = out * .035   # кромка травы
        m.sheet('border', [(*(a + e).xy, top - .025), (*(b + e).xy, top - .025), (*(b + e).xy, top + .004), (*(a + e).xy, top + .004), (*a.xy, top + .004), (*b.xy, top + .004)], [(0, 1, 2, 3), (3, 2, 5, 4)], jitter=.05)

    # --- вокруг поля -------------------------------------------------------------
    def around(self, m, water):
        x0, x1, y0, y1 = -1.5, self.w + .5, -(self.h - .5), .5; P, C = [], []; walk = []
        nx, ny = (self.w + 2) * 2, self.h * 2
        walk += [((x0 + i / 2, y0), (-1 + i // 2, self.h - 1), (0, 1)) for i in range(nx)] + [((x1, y0 + i / 2), (self.w, self.h - 1 - i // 2), (1, 0)) for i in range(ny)]
        walk += [((x1 - i / 2, y1), (self.w - i // 2, 0), (0, -1)) for i in range(nx)] + [((x0, y1 - i / 2), (-1, i // 2), (-1, 0)) for i in range(ny)]
        n = len(walk); inner = [self.level(*c) for _, c, _ in walk]; wet = [self.river and self.wet(*c) and self.wet(c[0] + o[0], c[1] + o[1]) for _, c, o in walk]
        def spot(i, t):
            x, y = walk[i % n][0]; dx, dy = x - self.cx, y - self.cy; k = 1 / math.sqrt((dx / self.Rx) ** 2 + (dy / self.Ry) ** 2); j = random.uniform(-.02, .02) if t in (.1, .55, .8) else 0   # у стены без разброса, иначе она нависает
            return self.cx + dx * lerp(1, k, t + j), self.cy + dy * lerp(1, k, t + j)
        def height(i, x, y, t):
            hi = (inner[i % n] + inner[(i - 1) % n]) / 2; back = smooth(.25, .75, (y - self.cy) / self.Ry)
            return hi * (1 - smooth(0, 1, t) * .75) + (.34 * back if t > .31 else 0) + (random.uniform(-.025, .035) if 0 < t < 1 else 0) - (1 - back) * .05 * t
        G = [[(*(p := spot(i, t)), height(i, *p, t)) for t in RINGS] for i in range(n)]; last = len(RINGS) - 1
        for i in range(n):   # берега реки вне поля ломаные и почти не расходятся
            if wet[i] == wet[i - 1]: continue
            x0_, sy = G[i][0][0], math.copysign(1, G[i][last][1] - self.cy); turn = 1 if wet[i] else -1
            for j in range(1, last + 1):
                x, y, z = G[i][j]; x += (x0_ - x) * .5 * RINGS[j] + turn * (0, .1, -.12, -.12, .2, -.1, .16)[j]
                if j == last: y = self.cy + sy * self.Ry * math.sqrt(1 - ((x - self.cx) / self.Rx) ** 2)
                G[i][j] = (x, y, z)
        for i in range(n):
            k = (i + 1) % n; a, b = list(G[i]), list(G[k]); a[0], b[0] = (*a[0][:2], inner[i]), (*b[0][:2], inner[i])
            if wet[i]: drop = lambda q, e: (q[0], q[1], q[2] + e); wa, wb = [drop(q, SURFACE) for q in a], [drop(q, SURFACE) for q in b]; la, lb = a, b; a, b = [drop(q, BED) for q in a], [drop(q, BED) for q in b]
            for j in range(last):
                rise = (a[j + 1][2] + b[j + 1][2] - a[j][2] - b[j][2]) / 2; wall = j == 2 and rise > .12
                paint = 'bed' if wet[i] else 'stone3' if wall else 'meadow' if j < 3 else 'grass2'
                m.sheet(paint, [a[j], b[j], b[j + 1], a[j + 1]], [(0, 2, 1), (0, 3, 2)] if (i + j) % 2 else [(0, 3, 1), (1, 3, 2)], jitter=.1)
                if wet[i]:
                    water.sheet('glass:foam' if wall else 'glass:water', [wa[j], wb[j], wb[j + 1], wa[j + 1]], [(0, 2, 1), (0, 3, 2)] if (i + j) % 2 else [(0, 3, 1), (1, 3, 2)], jitter=.09)
                    for side, L in ((i - 1, la), (i + 1, lb)):
                        if wet[side % n]: continue
                        m.quad('bank', (*L[j][:2], L[j][2] + BED), (*L[j + 1][:2], L[j + 1][2] + BED), L[j + 1], L[j], jitter=.12)
                        for s in (.25, .75) if j > 2 else (.5,): p = Vector(L[j]).lerp(Vector(L[j + 1]), s); W.boulder(m, (p.x, p.y, p.z - .09), random.uniform(.06, .1), random.choice(('stone', 'stone3')))
                elif wall:   # гребень каменной стены
                    p, q = Vector(a[3]), Vector(b[3]); c = (p + q) / 2; L = (q - p).length; r = math.degrees(math.atan2(q.y - p.y, q.x - p.x))
                    for e in (-.25, .25): m.box('stone', (L * .47, .12, .1 + rise * .35), at=c + (q - p) * e - Vector((0, 0, rise * .35)), rot=r, bevel=0, jitter=.14)
            if abs(inner[i] - inner[i - 1]) > .01: m.sheet('stone3', [G[i][1], (*G[i][0][:2], inner[i]), (*G[i][0][:2], inner[i - 1])], [(0, 1, 2)])
            e0, e1 = a[last], b[last]; self.cliff_edge(m, e1, e0)
            if not wet[i]:   # низкий парапет по краю
                p, q = Vector(e0), Vector(e1); r = math.degrees(math.atan2(q.y - p.y, q.x - p.x)); c = Vector((self.cx, self.cy, 0)); L = (q - p).length; k = 2 if L > .3 else 1
                for g in range(k):
                    o = p.lerp(q, (g + .5) / k); o += (c - o).normalized() * .05; m.box(random.choice(('stone', 'stone3')), (L / k * .95, .1, random.uniform(.1, .13)), at=(o.x, o.y, min(p.z, q.z) - .03), rot=r, bevel=0, jitter=.14)
            if wet[i]:   # водопад с края стола земли
                o = Vector((e0[0] + e1[0] - 2 * self.cx, e0[1] + e1[1] - 2 * self.cy, 0)).normalized(); p, q = Vector(wa[last]), Vector(wb[last])
                for u, v_, c in ((0, .07, 'glass:foam'), (.07, .13, 'glass:water')): z0, z1 = (0, -.03) if u == 0 else (-.03, None); water.quad(c, *[(*(s + o * e).xy, (s.z + z) if z is not None else BASE + .02) for s, e, z in ((q, u, z0), (p, u, z0), (p, v_, z1), (q, v_, z1))], jitter=.06)
                for s in (.2, .5, .8): c = p.lerp(q, s) + o * .16; water.ball('glass:foam', .07, at=(c.x, c.y, BASE), sides=6, rows=4, squash=.6, jitter=.05)

    def cliff_edge(self, m, a, b):
        """Каменный край земли над деревом подставки. a, b стоят так, что снаружи b слева."""
        a, b = b, a; A, B = Vector((a[0], a[1], 0)), Vector((b[0], b[1], 0)); d = (B - A).normalized(); out = Vector((d.y, -d.x, 0)); rows = 4; v, f = [], []
        m.quad('mortar', (*A.xy, BASE), (*B.xy, BASE), b, a)
        for r in range(rows):
            cuts = (0, .5, 1) if r % 2 else (0, .28, .76, 1)
            for s0, s1 in zip(cuts, cuts[1:]):
                e = out * random.uniform(.02, .06); k = len(v); g = .015
                z = lambda s, t: lerp(BASE, lerp(a[2], b[2], s) - .01, t / rows)
                p, q = A.lerp(B, s0 + g), A.lerp(B, s1 - g); v += [(*(p + e).xy, z(s0, r) + .006), (*(q + e).xy, z(s1, r) + .006), (*(q + e).xy, z(s1, r + 1) - .006), (*(p + e).xy, z(s0, r + 1) - .006), (*p.xy, z(s0, r + 1) - .006), (*q.xy, z(s1, r + 1) - .006)]
                f += [(k, k + 1, k + 2, k + 3), (k + 3, k + 2, k + 5, k + 4)]
        if out.y < .35: m.sheet('stone3', v, f, jitter=.2)   # задний край камере не виден

    def stand(self, m):
        """Деревянный круг с латунным бортом."""
        N = 64; ring = lambda e, z: [(self.cx + math.cos(2 * math.pi * i / N) * (self.Rx + e), self.cy + math.sin(2 * math.pi * i / N) * (self.Ry + e), z) for i in range(N)]
        def band(paint, prof, jitter=.05):
            v, f = [], []
            for e, z in prof: v += ring(e, z)
            for r in range(len(prof) - 1):
                for i in range(N): k = (i + 1) % N; f.append((r * N + i, (r + 1) * N + i, (r + 1) * N + k, r * N + k))
            m.sheet(paint, v, f, jitter=jitter)
        band('wood', [(-.12, BASE), (.24, BASE)], .16); band('metal:brass', [(.24, BASE), (.25, BASE + .05), (.31, BASE + .05), (.33, BASE)]); band('wood', [(.33, BASE), (.42, BASE - .04)], .1)
        band('dark', [(.42, BASE - .04), (.44, BASE - .12)], .1); band('metal:brass', [(.44, BASE - .12), (.455, BASE - .13), (.455, BASE - .18), (.44, BASE - .19)]); band('wood', [(.44, BASE - .19), (.42, TABLE + .05), (.36, TABLE)], .1)

    # --- жильё и зелень -----------------------------------------------------------
    def plant(self, m, tree, pond):
        def ground(x, y): hit = tree.ray_cast(Vector((x, y, 5)), Vector((0, 0, -1))); return hit[0].z if hit[0] else None
        busy = [(x, -y, 1.02) for x, y in self.gates + self.treasuries]; X0, X1, Y0, Y1 = -.5, self.w - .5, -(self.h - .5), .5
        def free(x, y, r):
            if ((x - self.cx) / (self.Rx - r * .8)) ** 2 + ((y - self.cy) / (self.Ry - r * .8)) ** 2 > 1 or (X0 - r < x < X1 + r and Y0 - r < y < Y1 + r): return False
            return all((x - a) ** 2 + (y - b) ** 2 > (r + c) ** 2 for a, b, c in busy)
        def put(x, y, r, fn):
            z = ground(x, y)
            if z is None or not free(x, y, r): return False
            if any(pond and pond.ray_cast(Vector((x + a * r, y + b * r, 5)), Vector((0, 0, -1)))[0] for a, b in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1))): return False
            zs = [ground(x + r * .7 * a, y + r * .7 * b) for a, b in ((1, 0), (-1, 0), (0, 1), (0, -1))]; z = min([z] + [q for q in zs if q is not None]) if r > .25 else z
            busy.append((x, y, r)); fn(x, y, z); return True
        # Домики: сзади рядом, по бокам по одному-два.
        spots = [(self.cx + (i - 2.5) * self.Rx * .29, Y1 + (1.45 if 0 < i < 5 else 1.0) + (.12 if i % 2 else -.12)) for i in range(6)] + [(X0 - 1.25, Y0 + .55), (X1 + 1.3, Y1 - .7), (X0 - 1.2, Y1 - .6), (X1 + 1.25, Y0 + .6)]
        for i, (x, y) in enumerate(spots): put(x, y, .36, lambda x, y, z: cottage(m, (x, y, z), random.uniform(-14, 14), ROOFS[i % len(ROOFS)], random.uniform(.82, 1), i))
        for _ in range(750 if self.d['id'] == 'hill' else 1100):   # у холма много треугольников уходит на обрывы
            a = random.uniform(0, 2 * math.pi); k = random.uniform(.55, .97) if random.random() < .75 else random.uniform(.4, 1); x, y = self.cx + math.cos(a) * self.Rx * k, self.cy + math.sin(a) * self.Ry * k; front = Y0 - y; c = random.random()
            if front > 0:   # спереди только низкое
                if c < .4: put(x, y, .13, lambda x, y, z: m.bush((x, y, z), random.uniform(.07, .1), random.choice(('leaf', 'grass2')), random.choice(('blossom', None, 'cream')), 4))
                elif c < .5: put(x, y, .15, lambda x, y, z: W.boulder(m, (x, y, z), random.uniform(.07, .13)))
                elif c < .72 and front > .55: h = min(.5, front * .42); put(x, y, .19, lambda x, y, z: W.pine(m, (x, y, z), h, h * .3, random.choice(('pine', 'pine2'))))
            else:
                if c < .5: h = random.uniform(.5, .8); put(x, y, .17, lambda x, y, z: W.pine(m, (x, y, z), h, h * .27, random.choice(('pine', 'pine2'))))
                elif c < .64: put(x, y, .2, lambda x, y, z: W.tree(m, (x, y, z), random.uniform(.4, .5), .16, random.choice(('leaf', 'grass2'))))
                elif c < .8: put(x, y, .12, lambda x, y, z: m.bush((x, y, z), random.uniform(.07, .11), 'leaf', random.choice(('blossom', None))))
                elif c < .86: put(x, y, .14, lambda x, y, z: W.boulder(m, (x, y, z), random.uniform(.08, .15)))
        # Рощи и скалы на своих клетках.
        for y in range(self.h):
            for x in range(self.w):
                k = self.kind(x, y); z = self.level(x, y)
                if k in 't^':
                    with m.move((x, -y, z), scale=.95):
                        if k == '^': W.rock(m)
                        else: (W.grove_a if (x + y) % 2 else W.grove_b)(m)
                elif k == '.' and random.random() < .4: a, b = random.choice((-1, 1)) * .4, random.choice((-1, 1)) * .4; m.box('grass2', (.03, .03, .035), at=(x + a, -y + b, z), bevel=0, rot=30, taper=.3)
                elif k == '~' and random.random() < .5:
                    with m.move((x + random.choice((-.3, .3)), -y + .28, z + BED), scale=.55): W.reeds(m)


def cottage(m, at, rot, roof, s, i):
    """Простой домик окраины."""
    with m.move(at, rot, scale=s):
        m.box('stone2', (.62, .5, .3), at=(0, 0, -.18), bevel=0); w, d = (.54, .42) if i % 2 else (.44, .46); h = .3 if i % 3 else .42
        m.timber((w, d, h), at=(0, 0, .12), brace=i % 2 == 0); turn = 0 if i % 2 else 90; m.roof(roof, (w + .14, d + .14, .28) if not turn else (d + .14, w + .14, .3), at=(0, 0, .12 + h), rot=turn, rows=4, cols=5)
        m.win((-.12, -d / 2, .22), (.09, .11)); m.entry((.12, -d / 2, .12), (.12, .2), step=False); m.flue((.12, .1, .2 + h), .3, w=.09)
        if turn: m.win((0, -d / 2, .14 + h), (.08, .1))


if __name__ == '__main__':
    os.makedirs('public/models', exist_ok=True)
    data = json.loads(subprocess.run(['node', '-e', "import('./src/content/lands.ts').then(m => console.log(JSON.stringify(m.LANDS)))"], capture_output=True, text=True, check=True).stdout)
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    for d in data:
        if args and d['id'] not in args: continue
        K.start(palette=dict(T.PALETTE, mortar='#57504a', bed='#3f5f5c', bank='#80745f', foam='#a9d6dd', grass='#728a48', meadow='#637b40', grass2='#566f38', border='#5f783c'), metal=(.55, .36)); K.AO_CELL = .42
        random.seed(d['id'] + '1'); land = Land(d); m, water = T.Town('land'), T.Town('water')
        land.field(m, water); land.around(m, water); land.stand(m); m.bm.normal_update(); water.bm.normal_update(); land.plant(m, BVHTree.FromBMesh(m.bm), BVHTree.FromBMesh(water.bm) if water.bm.faces else None); m.finish(ground=False); water.finish(ao=False)
        if not len(K.MODELS[-1].data.polygons): K.MODELS.pop()   # на холме воды нет
        K.export(f"public/models/land_{d['id']}.glb"); print(f"  подставка: центр ({land.cx}, {land.cy}), полуоси {land.Rx + .44:.2f} × {land.Ry + .44:.2f}, стол на высоте {TABLE}")
