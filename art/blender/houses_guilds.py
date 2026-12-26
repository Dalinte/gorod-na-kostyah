"""Четыре гильдии по девять зданий: кузнецы, зеркальщики, шулеры, дорожники."""
import math, random
from mathutils import Vector
from parts import building, circle, curve, lerp

ANVIL = [(-.2, 0), (.2, 0), (.2, .07), (.1, .1), (.08, .2), (.16, .25), (.3, .27), (.3, .38), (-.2, .38), (-.46, .34), (-.3, .26), (-.1, .22), (-.08, .2), (-.1, .1), (-.2, .07)]


# ───────── Кузнецы ─────────
@building('forge')
def forge(m):
    m.plot('stone2', stones=5, tufts=2)
    m.box('stone2', (.76, .06, .42), at=(0, .36, .02), bevel=0); m.box('stone2', (.3, .26, .4), at=(-.22, .22, .02), bevel=.01); m.quoins((.3, .26), .36, at=(-.22, .22, .03), n=4)
    m.box('black', (.2, .02, .2), at=(-.22, .085, .12), bevel=0); m.flames((-.22, .07, .13), .085, .19)
    for x in (-.36, .36): m.box('wood', (.045, .045, .5), at=(x, -.02, .02), bevel=0)
    m.box('wood', (.045, .045, .44), at=(.36, .34, .02), bevel=0); m.beam('wood', (.36, -.02, .34), (.2, -.02, .5), .03, bevel=0); m.beam('wood', (-.4, -.02, .5), (.4, -.02, .5), .04, bevel=0)
    m.roof('smith', (.86, .5, .24), at=(0, .18, .5), cols=8, wall='wall2'); m.flue((-.24, .28, .58), .4, w=.14, glow=True)
    m.lathe('wood', [(.17, .02), (.15, .16)], 9, at=(.08, -.25, 0), jitter=.08); m.lathe('metal:iron', [(.168, .1), (.166, .135)], 9, at=(.08, -.25, 0))
    m.extrude('metal:steel', [(x * .9, z * .92) for x, z in ANVIL], .17, at=(.1, -.25, .16), bevel=.012)
    m.barrel((-.32, -.24, .02), .065, .14)

@building('furnace')
def furnace(m):
    m.plot('stone2', stones=4, tufts=1)
    m.lathe('stone', [(.38, .02), (.4, .12), (.38, .3), (.3, .48), (.18, .62), (.14, .74), (.14, .92), (.17, .95)], 12, at=(0, .04, 0), jitter=.14); m.lathe('smith', [(.18, .76), (.18, .84)], 10, at=(0, .04, 0), jitter=.1); m.lathe('smith', [(.405, .1), (.41, .17)], 12, at=(0, .04, 0), jitter=.1)
    m.cyl('glow:hot', .12, .012, at=(0, .04, .945), sides=10); m.flames((0, .04, .93), .1, .2)
    o = [(-.17, 0), (.17, 0)] + circle(.17, 7, start=0, end=180, z=.13)
    m.extrude('dark', [(x * 1.22, z * 1.13) for x, z in o], .1, at=(0, -.33, .05)); m.extrude('glow:ember', o, .02, at=(0, -.385, .06)); m.extrude('glow:fire', [(x * .76, z * .78) for x, z in o], .02, at=(0, -.392, .062)); m.extrude('glow:hot', [(x * .46, z * .5) for x, z in o], .02, at=(0, -.399, .064))
    for a, z, h in ((-52, .3, .13), (48, .34, .15), (-30, .46, .1), (28, .5, .1)):   # трещины с жаром
        r = .385 if z < .4 else .315; m.box('glow:ember', (.022, .03, h), at=(math.sin(math.radians(a)) * r * .97, .04 - math.cos(math.radians(a)) * r * .97, z - .02), rot=a, tilt=(-28, 12), bevel=0)


@building('hammer')
def hammer(m):
    m.plot('stone2', stones=5, tufts=1)
    m.box('stone2', (.8, .22, .32), at=(0, .3, .02), bevel=0); m.roof('smith', (.86, .34, .16), at=(0, .3, .34), rows=3, cols=8)
    m.lathe('stone', [(.2, .02), (.18, .1)], 10, at=(.22, -.2, 0)); m.box('metal:iron', (.26, .26, .1), at=(.22, -.2, .1), bevel=.012); m.box('glow:fire', (.13, .11, .045), at=(.22, -.2, .2), bevel=0)
    for y in (-.32, -.06):   # козлы
        m.beam('wood', (-.42, y, .02), (-.27, y, .42), .05, bevel=0); m.beam('wood', (-.1, y, .02), (-.25, y, .42), .05, bevel=0)
    m.box('metal:iron', (.05, .36, .05), at=(-.26, -.19, .37), bevel=0)
    with m.part('head', (-.26, -.19, .4), 'y', 'swing') as h, h.move(tilt=(0, 46)):
        h.box('wood2', (.075, .075, .78), at=(0, 0, -.14), bevel=0)
        with h.move((0, 0, .52)): h.box('metal:steel', (.46, .25, .23), at=(0, 0, 0), bevel=.02); h.box('smith', (.1, .265, .245), at=(0, 0, -.007), bevel=0); h.box('metal:iron', (.05, .27, .25), at=(.225, 0, -.01), bevel=0)


@building('coalyard')
def coalyard(m):
    m.plot('#4a443f', stones=0, tufts=0)
    m.box('wood', (.5, .24, .26), at=(-.14, .3, .02), bevel=0); m.sheet('black', [(-.34, .178, .03), (.06, .178, .03), (.06, .178, .24), (-.34, .178, .24)], [(0, 1, 2, 3)]); m.slope('smith', (-.44, .1, .27), (.16, .1, .27), (.16, .42, .42), (-.44, .42, .42), 3, 6); m.box('wood', (.6, .03, .4), at=(-.14, .42, .02), bevel=0)
    m.pile('coal', .27, .5, at=(.17, .08, .02), sides=8, lumps=9, size=.085); m.pile('coal', .21, .3, at=(-.22, -.14, .02), sides=8, lumps=7, size=.075)
    for x, y, z in ((.2, -.06, .28), (.09, .0, .4), (-.2, -.24, .16), (.3, .06, .2)): m.box('glow:ember', (.04, .04, .03), at=(x, y, z), rot=30, bevel=0)
    with m.move((.11, -.32, .1), 10):   # тачка
        m.poly('wood2', [(-.12, -.07, 0), (.12, -.07, 0), (.12, .07, 0), (-.12, .07, 0), (-.18, -.11, .14), (.17, -.11, .14), (.17, .11, .14), (-.18, .11, .14)], [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]); m.lathe('coal', [(.12, .13), (.08, .2), (0, .23)], 6, jitter=.2)
        for s in (-1, 1): m.beam('wood', (-.1, s * .06, .0), (.3, s * .09, .1), .024, bevel=0)
        with m.move((-.17, 0, -.01)): m.wheel(.075, .03, 4, n=8)
    m.beam('wood2', (.36, -.1, .02), (.3, .06, .52), .025, bevel=0); m.box('metal:iron', (.11, .03, .14), at=(.295, .07, .5), bevel=0)


@building('engraver')
def engraver(m):
    m.plot('cobble', stones=4); m.plinth((.66, .46), .06, at=(0, .12, 0)); m.timber((.62, .42, .3), at=(0, .12, .06)); m.roof('smith', (.78, .56, .24), at=(0, .12, .36), cols=7)
    m.entry((-.16, -.09, .05), (.14, .22)); m.win((.14, -.09, .14), (.14, .13))
    with m.move((-.12, -.04, .68), tilt=(-30, 58)):   # резец через всю крышу
        m.lathe('wood2', [(.02, -.4), (.075, -.37), (.085, -.27), (.05, -.16), (.045, -.12)], 8); m.lathe('metal:brass', [(.055, -.13), (.055, -.08)], 8); m.poly('metal:steel', [(-.045, -.045, -.08), (.045, -.045, -.08), (.045, .045, -.08), (-.045, .045, -.08), (-.045, -.045, .28), (.045, -.045, .4), (.045, .045, .4), (-.045, .045, .28)], [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)])
    with m.move((.17, -.24, .4), tilt=(-26, -20)):   # лупа
        m.tube('metal:gold', [(x, 0, z) for x, z in circle(.17, 14, z=.12)], .028, 5, closed=True); m.disc('glow:sky', .165, .012, at=(0, 0, .12), n=14); m.quad('glow:#dff4fb', (-.11, -.012, .08), (-.06, -.012, .05), (.05, -.012, .22), (0, -.012, .24)); m.box('wood', (.05, .05, .25), at=(0, 0, -.3), bevel=0)


@building('quench')
def quench(m):
    m.plot('stone2', stones=4, tufts=1)
    m.lathe('wood2', [(.32, .02), (.36, .3), (.33, .3), (.32, .24)], 14, at=(0, -.03, 0), jitter=.14); m.lathe('metal:iron', [(.338, .07), (.342, .115)], 14, at=(0, -.03, 0)); m.lathe('metal:iron', [(.362, .23), (.366, .275)], 14, at=(0, -.03, 0)); m.cyl('glow:#5fb0c9', .325, .01, at=(0, -.03, .245), sides=14)
    m.box('glow:ember', (.07, .07, .26), at=(-.14, -.17, .2), tilt=(18, -20), bevel=0)
    for a in (50, 130, 230, 310): x, y = math.sin(math.radians(a)) * .37, .02 + math.cos(math.radians(a)) * .33; m.box('wood', (.04, .04, .6), at=(x, y, .02), bevel=0)
    m.lathe('metal:copper', [(.36, .58), (.35, .62), (.2, .74), (.09, .8), (.09, .9), (.12, .92), (.08, .92)], 12, at=(0, .03, 0), jitter=.09); m.lathe('smith', [(.375, .56), (.375, .61)], 12, at=(0, .03, 0))
    for x, z, r in ((.0, .97, .08), (.06, 1.06, .1), (-.03, 1.14, .1)): m.ball('#cfd6d8', r, at=(x, .03, z), sides=7, rows=4, jitter=.05)
    for x, y, r in ((-.2, -.3, .07), (.14, -.32, .09), (.27, -.2, .07)): m.ball('#cfd6d8', r, at=(x, y, .38), sides=6, rows=4, jitter=.05)


@building('mint')
def mint(m):
    m.plot('cobble', stones=4); m.box('wood', (.8, .48, .4), at=(0, .12, .04), bevel=.01)
    n = 7; o = [(.26 * math.cos(math.pi * i / n), .24 * math.sin(math.pi * i / n)) for i in range(n + 1)]; v = [(sx * .42, y, z) for sx in (-1, 1) for y, z in o]   # крышка сундука
    with m.move((0, .12, .46)): m.poly('smith', v, [tuple(range(n + 1)), tuple(range(2 * n + 1, n, -1))] + [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)] + [(n, 0, n + 1, 2 * n + 1)], jitter=.1)
    for x in (-.36, .36):
        m.box('metal:brass', (.07, .51, .42), at=(x, .12, .035), bevel=0); w = [(.275 * math.cos(math.pi * i / n), .255 * math.sin(math.pi * i / n)) for i in range(n + 1)]
        with m.move((x, .12, .46)): m.poly('metal:brass', [(sx * .035, y, z) for sx in (-1, 1) for y, z in w], [tuple(range(n + 1)), tuple(range(2 * n + 1, n, -1))] + [(i, i + 1, n + 2 + i, n + 1 + i) for i in range(n)] + [(n, 0, n + 1, 2 * n + 1)])
    m.box('metal:brass', (.86, .53, .05), at=(0, .12, .43), bevel=0)
    with m.move((0, -.2, .4), tilt=(-20, 0)): m.disc('gold', .27, .07, n=16); m.annulus('metal:brass', .27, .225, .09, 16); m.extrude('#a9772a', [(-.12, -.09), (.12, -.09), (.15, .09), (.06, .0), (0, .13), (-.06, .0), (-.15, .09)], .09)

    for i, (x, y, k) in enumerate(((.3, -.3, 4), (-.3, -.3, 3), (.2, -.36, 2), (-.2, -.37, 1))): m.cyl('metal:gold', .06, .026 * k, at=(x, y, .02), sides=9, jitter=.1)


@building('brander')
def brander(m):
    m.plot('stone2', stones=3, tufts=1)
    m.box('brick', (.42, .34, .74), at=(0, .24, .02), bevel=0, jitter=.05); m.quoins((.42, .34), .7, at=(0, .24, .03), n=7, s=.065); m.hiproof('smith', (.54, .46, .3), at=(0, .24, .76), ridge=0, rows=5, cols=5); m.win((0, .07, .56), (.12, .14), arch=True)
    for s in (-1, 1): m.beam('wood', (s * .15, .1, .74), (s * .07, -.26, .84), .05, bevel=0); m.beam('wood', (s * .16, .08, .5), (s * .08, -.18, .8), .04, bevel=0)
    m.box('wood', (.24, .09, .08), at=(0, -.24, .8), bevel=0)
    m.lathe('stone', [(.24, .02), (.22, .12)], 8, at=(0, -.2, 0)); m.box('metal:iron', (.3, .3, .05), at=(0, -.2, .12), bevel=.008)
    with m.part('iron', (0, -.22, .8), 'z', 'pump') as p:
        p.box('metal:iron', (.05, .05, .36), at=(0, 0, -.3), bevel=0); p.box('metal:iron', (.2, .2, .05), at=(0, 0, -.35), bevel=0); p.box('glow:ember', (.31, .31, .07), at=(0, 0, -.42), bevel=0); p.box('glow:fire', (.33, .33, .025), at=(0, 0, -.44), bevel=0); p.lathe('metal:brass', [(.04, 0), (.05, .08), (0, .12)], 6, at=(0, 0, .04))
    m.barrel((.34, -.26, .02), .06, .13)


@building('blast')
def blast(m):
    m.plot('stone2', stones=0, tufts=1)
    m.lathe('brick', [(.31, .02), (.33, .3), (.27, .6), (.2, .92), (.2, 1.06), (.24, 1.1), (.18, 1.1)], 10, at=(0, .12, 0), jitter=.16)
    for z, r in ((.28, .335), (.56, .285), (.86, .22)): m.lathe('metal:iron', [(r, z), (r - .005, z + .045)], 10, at=(0, .12, 0))
    m.cyl('glow:fire', .18, .01, at=(0, .12, 1.085), sides=10); m.lathe('glow:ember', [(.12, 0), (.1, .05), (0, .15)], 6, at=(0, .12, 1.09)); m.lathe('smith', [(.255, 1.0), (.255, 1.06)], 10, at=(0, .12, 0))
    m.extrude('stone', [(-.13, 0), (.13, 0), (.13, .2), (.07, .28), (-.07, .28), (-.13, .2)], .1, at=(0, -.2, .1)); m.extrude('glow:hot', [(-.08, 0), (.08, 0), (.08, .15), (.04, .2), (-.04, .2), (-.08, .15)], .02, at=(0, -.252, .13))
    m.poly('stone2', [(x, y, z) for x in (-.13, .13) for y, z in ((-.2, .02), (-.42, .02), (-.42, .06), (-.2, .15))], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]); m.sheet('glow:fire', [(-.075, -.24, .16), (-.09, -.36, .105), (.09, -.36, .105), (.075, -.24, .16), (-.12, -.43, .075), (.12, -.43, .075)], [(0, 1, 2, 3), (1, 4, 5, 2)]); m.sheet('glow:hot', [(-.03, -.24, .165), (-.03, -.43, .082), (.03, -.43, .082), (.03, -.24, .165)], [(0, 1, 2, 3)])
    m.box('wood', (.16, .3, .05), at=(-.36, .1, .5), bevel=0); m.beam('wood', (-.42, -.02, .02), (-.34, -.02, .5), .035, bevel=0); m.beam('wood', (-.42, .22, .02), (-.34, .22, .5), .035, bevel=0); m.box('wood', (.12, .16, .14), at=(.34, -.24, .02), bevel=0); m.pile('coal', .08, .08, at=(.34, -.24, .15), sides=6, lumps=3)


# ───────── Зеркальщики ─────────
def mirror(m, rx, rz, at, lean=-14, d=.03, frame='metal:gold', r=.035, n=18, shine=True):
    """Овальное зеркало в золотой раме, слегка запрокинуто к камере."""
    with m.move(at, tilt=(lean, 0)):
        m.tube(frame, [(x, 0, z) for x, z in circle(rx, n, rz)], r, 5, closed=True); o = circle(rx, n, rz)
        m.sheet('glow:sky', [(x, -.005, z) for x, z in o], [tuple(range(n))]); m.disc('wood', rx, .02, at=(0, .014, 0), n=n, rz=rz)
        if shine:
            for x0, w in ((-.45, .3), (.05, .12)): m.quad('glow:#dff4fb', *[(rx * a, -.009, rz * b) for a, b in ((x0 - .3, -.62), (x0 - .3 + w, -.62), (x0 + .32 + w, .62), (x0 + .32, .62))])


@building('mirrorshop')
def mirrorshop(m):
    m.plot('cobble', stones=4)
    m.plinth((.76, .42), .07, at=(0, .2, 0)); m.timber((.72, .38, .36), at=(0, .2, .07)); m.roof('mirror', (.86, .54, .3), at=(0, .2, .43), cols=8)
    m.flue((.3, .3, .56), .24)
    for x in (-.29, .29): m.win((x, .01, .19), (.08, .13))
    mirror(m, .22, .34, (0, -.16, .42), lean=-16, r=.042)
    m.box('metal:gold', (.4, .16, .05), at=(0, -.22, .02), bevel=.01)
    with m.move((0, -.16, .42), tilt=(-16, 0)): m.ball('metal:gold', .05, at=(0, 0, .39), sides=6, rows=4)

@building('twinhouse')
def twinhouse(m):
    m.plot('cobble', stones=4); m.plinth((.84, .5), .06, at=(0, .1, 0), blocks=0)
    for s in (-1, 1):
        x = s * .205; m.timber((.39, .46, .42), at=(x, .1, .06), mid=.24, sides=False, brace=False); m.roof('mirror', (.62, .46, .36), at=(x, .1, .48), rot=90, rows=4, cols=4, over=.07)
        m.entry((x - s * .07, -.13, .05), (.13, .19), paint='mirror'); m.win((x + s * .09, -.13, .11), (.08, .1)); m.win((x, -.13, .33), (.11, .1)); m.flue((x + s * .12, .22, .66), .2, w=.075)
        m.bush((s * .36, -.28, .02), .065, 'leaf')


@building('gallery')
def gallery(m):
    m.plot('cobble', stones=0, tufts=2); m.box('stone', (.86, .62, .05), at=(0, .08, .02), bevel=.008); m.box('stone', (.82, .5, .04), at=(0, .12, .07), bevel=0)
    m.box('wall2', (.76, .1, .4), at=(0, .34, .11), bevel=0); m.box('white', (.84, .5, .05), at=(0, .14, .52), bevel=.006); m.roof('mirror', (.86, .52, .2), at=(0, .14, .57), rows=4, cols=9, wall='white')
    for i in range(4): x = -.36 + i * .24; m.lathe('white', [(.045, 0), (.03, .04), (.027, .36), (.045, .41)], 7, at=(x, -.05, .11))
    for i, (w, h) in enumerate(((.18, .3), (.2, .36), (.18, .3))):   # пустые рамы
        with m.move((-.27 + i * .27, -.27, .05), tilt=(-16, 0)):
            for s in (-1, 1): m.box('metal:gold', (.045, .05, h + .045), at=(s * w / 2, 0, 0), bevel=0)
            for z in (0, h): m.box('metal:gold', (w, .05, .045), at=(0, 0, z), bevel=0)
            m.ball('metal:brass', .032, at=(0, 0, h + .06), sides=5, rows=3)


@building('portraitist')
def portraitist(m):
    m.plot('cobble', stones=4); m.plinth((.7, .46), .06, at=(0, .16, 0)); m.timber((.66, .42, .28), at=(0, .16, .06)); m.entry((-.2, -.05, .05), (.13, .21))
    m.slope('mirror', (-.4, -.12, .33), (.4, -.12, .33), (.36, .05, .66), (-.36, .05, .66), 4, 8); m.slope('mirror', (.4, -.12, .33), (.4, .42, .33), (.36, .3, .66), (.36, .05, .66), 4, 5); m.slope('mirror', (-.4, .42, .33), (-.4, -.12, .33), (-.36, .05, .66), (-.36, .3, .66), 4, 5)
    m.box('dark', (.76, .5, .03), at=(0, .15, .31), bevel=0); m.slope('mirror', (-.37, .03, .67), (.37, .03, .67), (.3, .18, .74), (-.3, .18, .74), 1, 7); m.box('mirror', (.72, .27, .05), at=(0, .18, .64), bevel=0); m.flue((.28, .28, .6), .26)
    a, b, c, d = [Vector(p) for p in ((-.02, -.115, .38), (.3, -.115, .38), (.3, .025, .64), (-.02, .025, .64))]; n = Vector((0, -.033, .017)); m.quad('glow:sky', *[p + n for p in (a, b, c, d)])
    for p, q in ((a, b), (b, c), (d, c), (a, d), ((a + b) / 2, (c + d) / 2), ((a + d) / 2, (b + c) / 2)): m.beam('cream', p + n, q + n, .024, bevel=0)
    with m.move((.17, -.29, .02), tilt=(-14, 0)):   # мольберт
        for s in (-1, 1): m.beam('wood', (s * .16, 0, 0), (s * .04, 0, .54), .03, bevel=0)
        m.box('wood', (.34, .06, .03), at=(0, -.02, .12), bevel=0); m.box('metal:gold', (.32, .025, .36), at=(0, -.02, .15), bevel=0); m.box('#cdb98c', (.27, .03, .31), at=(0, -.024, .175), bevel=0); m.disc('#c98f68', .06, .008, at=(0, -.043, .36), n=8, rz=.075); m.extrude('leather', [(-.11, 0), (.11, 0), (.06, .1), (-.06, .1)], .008, at=(0, -.042, .185)); m.disc('dark', .068, .006, at=(0, -.041, .39), n=8, rz=.06)
    for i, c in enumerate(('red', 'mirror', 'gold')): m.lathe(c, [(.032, 0), (.035, .06)], 6, at=(-.3 + i * .09, -.33, .02))


@building('crooked')
def crooked(m):
    m.plot('cobble', stones=4)
    with m.warp(lambda p: Vector((p.x + .1 * math.sin((p.z - .05) * 6.6), p.y, p.z)) if p.z > .03 else p):
        with m.move((-.03, .14, 0)):
            m.box('stone2', (.5, .42, .08), at=(0, 0, .02), bevel=0)
            for i in range(5):
                z = .1 + i * .13; m.box('wall', (.44, .38, .13), at=(0, 0, z), bevel=0)
                for s in (-1, 1): m.nub('wood', (.035, .035, .13), at=(s * .21, -.18, z))
                if i in (0, 2): m.nub('wood', (.46, .035, .03), at=(0, -.18, z))
            m.roof('mirror', (.6, .5, .36), at=(0, 0, .75), rows=5, cols=6); m.entry((-.09, -.19, .1), (.13, .2), step=False); m.win((.1, -.19, .4), (.11, .13)); m.win((-.1, -.19, .55), (.1, .12)); m.flue((.13, .1, .9), .22)
    pts = [(.115 * math.sin(math.radians(a)) * 1.15 + .035 * math.sin((-math.cos(math.radians(a))) * 4), 0, -.24 * math.cos(math.radians(a))) for a in range(0, 360, 20)]
    with m.move((.25, -.24, .3), tilt=(-15, 0)):   # кривое зеркало
        m.tube('metal:gold', pts, .03, 5, closed=True); m.sheet('glow:sky', [(x, -.004, z) for x, _, z in pts] + [(.0, -.004, 0)], [(i, (i + 1) % 18, 18) for i in range(18)]); m.quad('glow:#dff4fb', (-.05, -.01, -.1), (-.01, -.01, -.12), (.06, -.01, .08), (.02, -.01, .1))
    m.box('metal:gold', (.18, .12, .05), at=(.25, -.27, .02), bevel=0)


@building('echo')
def echo(m):
    m.plot('grass2', stones=0, tufts=3); m.plinth((.62, .46), .06, at=(0, .14, 0)); m.timber((.58, .42, .26), at=(0, .14, .06)); m.roof('mirror', (.74, .56, .22), at=(0, .14, .32), cols=7); m.entry((-.16, -.07, .05), (.13, .2)); m.win((.13, -.07, .13), (.13, .12))
    m.lathe('wood', [(.09, .48), (.07, .56)], 8, at=(.12, .2, 0)); m.tube('metal:copper', curve([(.12, .2, .54), (.18, .26, .66), (.12, .26, .74), (.0, .16, .73)], 3), lambda t: .028 + .03 * t, 7)
    with m.move((0, .14, .72), 8, tilt=(58, 0)): m.lathe('metal:copper', [(.055, -.02), (.08, .1), (.14, .22), (.24, .32), (.37, .38), (.35, .39), (.21, .33), (.09, .22), (.0, .12)], 14, jitter=.09); m.tube('metal:gold', [(math.cos(a * math.pi / 7) * .365, math.sin(a * math.pi / 7) * .365, .39) for a in range(14)], .022, 4, closed=True); m.cyl('black', .06, .01, at=(0, 0, .195), sides=10)
    m.box('metal:brass', (.03, .03, .3), at=(-.02, -.05, .44), bevel=0)


@building('optician')
def optician(m):
    m.plot('cobble', stones=5); m.lathe('stone2', [(.31, .02), (.3, .1)], 12, at=(0, .1, 0), jitter=.12); m.lathe('wall', [(.27, .1), (.26, .66)], 12, at=(0, .1, 0)); m.lathe('wood', [(.29, .62), (.3, .68)], 12, at=(0, .1, 0)); m.coneroof('mirror', .34, .4, at=(0, .1, .67), sides=12, rows=5)
    m.entry((-.0, -.18, .04), (.13, .19), step=True)
    with m.move((0, -.21, .5), tilt=(-20, 0)):   # линза
        m.tube('metal:brass', [(x, 0, z) for x, z in circle(.25, 18)], .042, 6, closed=True); R = [(.24, 0), (.18, -.045), (.09, -.072)]; n = 14; v = [(math.cos(2 * math.pi * i / n) * r, y, math.sin(2 * math.pi * i / n) * r) for r, y in R for i in range(n)] + [(0, -.08, 0)]
        for k, c in ((0, 'glow:#5b9fc4'), (1, 'glow:blueglow')): m.sheet(c, v, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for i in range(n)])
        m.sheet('glow:#d3eef7', v, [(2 * n + i, 2 * n + (i + 1) % n, 3 * n) for i in range(n)]); m.quad('glow:#eefafd', (-.15, -.07, .06), (-.1, -.075, .05), (-.05, -.075, .13), (-.09, -.07, .15))
        for a in (0, 90, 180, 270): m.ball('metal:gold', .035, at=(math.cos(math.radians(a + 45)) * .27, 0, math.sin(math.radians(a + 45)) * .27), sides=5, rows=3)
    m.beam('metal:brass', (.24, -.18, .38), (.3, .1, .3), .035, bevel=0); m.bush((-.33, -.24, .02), .07, 'leaf')


@building('hall')
def hall(m):
    m.plot('cobble', stones=0, tufts=0); m.lathe('stone', [(.42, .02), (.41, .08)], 8, turn=.5, jitter=.08); m.lathe('mirror', [(.38, .08), (.37, .24)], 8, turn=.5, jitter=.06); m.lathe('metal:gold', [(.4, .23), (.4, .28), (.37, .29)], 8, turn=.5)
    P = lambda i, j: (math.cos(math.pi * 2 * (i + .5) / 8) * .385 * math.cos(math.pi / 2 * j / 4.4), math.sin(math.pi * 2 * (i + .5) / 8) * .385 * math.cos(math.pi / 2 * j / 4.4), .28 + .55 * math.sin(math.pi / 2 * j / 4.4)); tones = ('glow:#6fb3d0', 'glow:#a4d9ec', 'glow:#5594b4', 'glow:#c9ebf5', 'glow:#86c3dc')
    for i in range(8):
        for j in range(4): a, b, c, d = P(i, j), P(i + 1, j), P(i + 1, j + 1), P(i, j + 1); m.sheet(tones[(i * 2 + j * 3) % 5], [a, b, c, d], [(0, 1, 2)]); m.sheet(tones[(i * 2 + j * 3 + 2) % 5], [a, b, c, d], [(0, 2, 3)])
        for j in range(4): m.beam('metal:gold', P(i, j), P(i, j + 1), .024, bevel=0)
    m.lathe('metal:gold', [(.07, .81), (.08, .85), (.03, .9), (.05, .96), (0, 1.06)], 8)
    m.extrude('metal:gold', [(-.12, 0), (.12, 0), (.12, .22), (0, .33), (-.12, .22)], .08, at=(0, -.38, .04)); m.extrude('glow:glow', [(-.075, 0), (.075, 0), (.075, .18), (0, .25), (-.075, .18)], .02, at=(0, -.42, .05)); m.steps('stone', .26, 1, .03, .05, at=(0, -.4, .0))


@building('factory')
def factory(m):
    m.plot('cobble', stones=0, tufts=0); m.box('stone2', (.84, .54, .06), at=(0, .12, .02), bevel=.008); m.box('brick2', (.8, .5, .36), at=(0, .12, .06), bevel=0, jitter=.04)
    for s in (-1, 1):   # пилообразная крыша, две трубы, двое ворот
        for k in (0, 1): x0 = -.4 + (.4 if s > 0 else 0) + k * .2; m.poly('mirror', [(x, y, z) for y in (-.15, .39) for x, z in ((x0, .42), (x0 + .2, .42), (x0 + .2, .58))], [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], jitter=.12); m.quad('glow:glow', (x0 + .202, -.1, .44), (x0 + .202, .34, .44), (x0 + .202, .34, .56), (x0 + .202, -.1, .56))
        x = s * .2; m.lathe('brick', [(.095, .4), (.075, 1.06), (.1, 1.08), (.1, 1.14), (.06, 1.14)], 8, at=(x, .2, 0), jitter=.14); m.lathe('cream', [(.092, .86), (.09, .93)], 8, at=(x, .2, 0)); m.cyl('black', .062, .01, at=(x, .2, 1.13), sides=8)
        m.extrude('stone', [(q * 1.25, z * 1.1) for q, z in [(-.12, 0), (.12, 0)] + circle(.12, 6, start=0, end=180, z=.13)], .05, at=(x, -.14, .06)); m.extrude('mirror', [(-.12, 0), (.12, 0)] + circle(.12, 6, start=0, end=180, z=.13), .03, at=(x, -.16, .06)); m.box('dark', (.014, .02, .24), at=(x, -.17, .06), bevel=0)
        m.box('metal:brass', (.03, .02, .03), at=(x + .03, -.175, .17), bevel=0); m.box('wood', (.13, .12, .11), at=(s * .33, -.32, .02), rot=s * 8, bevel=0)
    m.nub('stone', (.05, .04, .36), at=(0, -.14, .06))


# ───────── Шулеры ─────────
@building('tumbler')
def tumbler(m):
    m.plot('grass2', stones=0, tufts=4)
    with m.move((0, .02, .97), tilt=(0, 7)), m.move(scale=(1, 1, -1)):
        m.box('earth', (.6, .54, .05), at=(0, 0, -.05), bevel=.01); m.plinth((.6, .54), .09)
        m.timber((.54, .46, .38), at=(0, 0, .08), studs=(.03,)); m.roof('trick', (.74, .66, .44), at=(0, 0, .46), rows=5, cols=7, wall='trick')
        m.entry((-.12, -.23, .08), (.14, .24)); m.win((.16, -.23, .2), (.1, .13))
        m.flue((.2, .16, .62), .2)
    for x, h in ((-.2, .06), (.02, .09), (.2, .05)): m.ball('grass', h, at=(x, .05 * (-1) ** int(x * 10), .985 + x * -.12), sides=6, rows=4, squash=.6, jitter=.1)
    m.box('stone', (.24, .3, .07), at=(-.02, .02, .0), rot=8, bevel=.01)
    m.beam('wood', (-.36, -.2, .02), (-.2, -.1, .5), .035, bevel=0); m.beam('wood', (.38, -.18, .02), (.22, -.1, .46), .035, bevel=0)

@building('den')
def den(m):
    m.plot('earth', stones=0, tufts=3); m.box('stone2', (.76, .5, .16), at=(0, .14, .02), bevel=.01); m.quoins((.76, .5), .16, at=(0, .14, .02), n=2, s=.08); m.roof('trick', (.86, .62, .28), at=(0, .14, .18), rows=4, cols=8, wall='wall2')
    m.box('stone', (.32, .3, .22), at=(-.18, -.2, .02), bevel=0); m.box('black', (.24, .28, .2), at=(-.18, -.225, .035), bevel=0)
    m.extrude('trick', [(-.2, 0), (.2, 0), (0, .15)], .34, at=(-.18, -.2, .24), jitter=.1); m.entry((-.18, -.355, .03), (.17, .19), paint='leather', step=False)
    with m.move((.2, -.22, .44), tilt=(-22, 0)): m.box('wood', (.4, .05, .4), at=(0, .01, -.2), bevel=.008); m.box('bone', (.33, .06, .33), at=(0, -.01, -.165), bevel=.02); m.disc('black', .068, .012, at=(0, -.045, 0), n=12)
    m.box('wood', (.04, .04, .3), at=(.2, -.17, .0), bevel=0)
    m.box('wood', (.035, .035, .74), at=(-.4, -.32, .02), bevel=0); m.box('wood', (.2, .03, .03), at=(-.31, -.32, .72), bevel=0); m.lathe('glow:redglow', [(.05, 0), (.095, .06), (.095, .12), (.05, .18)], 8, at=(-.24, -.32, .5)); m.lathe('metal:gold', [(.055, 0), (.055, .025)], 8, at=(-.24, -.32, .675)); m.lathe('metal:gold', [(.055, 0), (.055, .025)], 8, at=(-.24, -.32, .485))


@building('grinder')
def grinder(m):
    m.plot('cobble', stones=4)
    for x in (-.36, .36): m.box('wood', (.045, .045, .74), at=(x, .3, .02), bevel=0); m.box('wood', (.045, .045, .62), at=(x, .06, .02), bevel=0)
    m.box('wood2', (.72, .03, .4), at=(0, .31, .02), bevel=0); m.slope('trick', (-.42, .0, .62), (.42, .0, .62), (.42, .38, .82), (-.42, .38, .82), 3, 8); m.quad('dark', (.42, .0, .6), (-.42, .0, .6), (-.42, .38, .8), (.42, .38, .8)); m.box('wood', (.86, .04, .04), at=(0, .36, .78), bevel=0)
    for y in (-.3, -.02): m.beam('wood', (-.24, y, .02), (-.05, y, .36), .045, bevel=0); m.beam('wood', (.14, y, .02), (-.05, y, .36), .045, bevel=0)
    with m.part('wheel', (-.05, -.16, .4), 'y', 'spin') as w: w.annulus('stone', .33, .19, .15, 14, jitter=.16); w.disc('stone3', .2, .13, n=14); w.disc('trick', .1, .17, n=8); w.disc('metal:brass', .05, .34, n=6); w.box('stone2', (.05, .155, .2), at=(0, 0, .1), bevel=0)
    with m.move((.27, -.2, .4), tilt=(0, -28)): m.box('metal:steel', (.05, .035, .34), at=(0, 0, -.02), bevel=0, taper=(.3, 1)); m.box('metal:gold', (.14, .05, .03), at=(0, 0, -.05), bevel=0); m.box('leather', (.04, .04, .12), at=(0, 0, -.17), bevel=0)
    for i in range(10): a = 20 + i * 13; r = .1 + .11 * (i % 3); m.box('glow:' + ('hot', 'fire', 'glow')[i % 3], (.03, .03, .03), at=(.26 + math.cos(math.radians(a)) * r * .7, -.25, .56 + math.sin(math.radians(a)) * r), rot=45, bevel=0)
    m.barrel((.32, -.32, .02), .065, .13)


@building('cardtable')
def cardtable(m):
    m.plot('cobble', stones=0, tufts=2)
    m.lathe('wood', [(.18, .02), (.07, .08), (.07, .24), (.2, .3)], 8, at=(0, -.06, 0)); m.lathe('wood', [(.38, .28), (.4, .3), (.4, .35), (.36, .36)], 18, at=(0, -.06, 0), jitter=.08); m.cyl('#2a7a55', .365, .362, at=(0, -.06, 0), sides=18)
    for i, (a, s) in enumerate(((-34, 'red'), (-8, 'black'), (18, 'red'))):   # веер карт
        with m.move((-.06, -.32, .366 + i * .005), rot=-a), m.move((0, .13, 0)): m.box('cream', (.15, .22, .008), bevel=0, jitter=.01); m.extrude(s, [(0, -.055), (.04, 0), (0, .055), (-.04, 0)], .003, at=(0, 0, .008), flat=True)
    m.dice(.085, at=(.2, -.16, .364), rot=25, face=1, side=2); m.dice(.085, at=(.24, -.02, .364), rot=-15, face=1, side=3)
    for x, y, k, c in ((-.25, .0, 3, 'red'), (-.17, .08, 5, 'gold'), (-.28, -.12, 2, 'trick')): m.cyl(c, .04, .016 * k, at=(x, y, .364), sides=8, jitter=.1)
    m.beam('wood', (.12, .34, .02), (.1, .13, .84), .035, bevel=0)   # зонт
    with m.move((.1, .12, .82), tilt=(-16, 0)):
        n = 10; R = .35; ring = lambda r, z: [(math.cos(2 * math.pi * i / n) * r, math.sin(2 * math.pi * i / n) * r, z) for i in range(n)]; v = ring(R, 0) + ring(R * .6, .13) + [(0, 0, .2)] + ring(R * 1.0, -.05)
        for q, c in ((0, 'trick'), (1, 'cream')): m.sheet(c, v, [f for i in range(q, n, 2) for f in ((i, (i + 1) % n, n + (i + 1) % n, n + i), (n + i, n + (i + 1) % n, 2 * n), (2 * n + 1 + i, 2 * n + 1 + (i + 1) % n, (i + 1) % n, i))], jitter=.03)
        m.sheet('dark', ring(R, 0), [tuple(reversed(range(n)))]); m.ball('metal:gold', .035, at=(0, 0, .22), sides=6, rows=4)


SECTORS = ('red', 'cream', 'trick', 'gold', 'green', 'cream', 'red', 'gold', 'trick', 'cream', 'green', 'gold')


@building('gambling')
def gambling(m):
    m.plot('cobble', stones=0, tufts=0); m.box('stone2', (.82, .5, .06), at=(0, .14, .02), bevel=.008)
    for i in range(6): m.box(('red', 'cream', 'trick', 'gold', 'cream', 'green')[i], (.13, .44, .44), at=(-.325 + i * .13, .14, .08), bevel=0)
    m.roof('trick', (.86, .56, .28), at=(0, .14, .52), cols=8, wall='gold'); m.steps('stone', .3, 2, .03, .05, at=(0, -.1, .02))
    for s in (-1, 1): m.box('metal:gold', (.05, .05, .5), at=(s * .39, -.09, .06), bevel=0); m.ball('glow:redglow' if s < 0 else 'glow:glow', .05, at=(s * .39, -.09, .6), sides=6, rows=4)
    m.box('wood', (.1, .14, .34), at=(0, -.2, .02), bevel=0)
    with m.part('wheel', (0, -.24, .5), 'y', 'spin') as w:
        n = 12; r = .3; P = [(math.cos(2 * math.pi * i / n) * r, -.03, math.sin(2 * math.pi * i / n) * r) for i in range(n)]
        for i in range(n): w.sheet(SECTORS[i], [(0, -.034, 0), P[i], P[(i + 1) % n]], [(0, 1, 2)], jitter=.01)
        w.annulus('metal:gold', .33, .285, .07, 12); w.disc('wood', .3, .03, at=(0, .015, 0), n=12); w.disc('metal:gold', .07, .1, n=8)
        for i in range(n): a = 2 * math.pi * i / n; w.box('metal:brass', (.03, .1, .03), at=(math.cos(a) * .31, 0, math.sin(a) * .31 - .015), bevel=0)
    m.extrude('glow:redglow', [(-.05, .08), (0, -.06), (.05, .08)], .05, at=(0, -.27, .87))


@building('pawnshop')
def pawnshop(m):
    m.plot('cobble', stones=5); m.plinth((.46, .5), .06, at=(0, .14, 0)); m.timber((.42, .46, .38), at=(0, .14, .06), brace=False); m.timber((.46, .5, .26), at=(0, .13, .44), wall='wall2', studs=(0,)); m.roof('trick', (.64, .58, .4), at=(0, .13, .7), rot=90, rows=4, cols=4, over=.06)
    m.entry((-.1, -.09, .05), (.13, .22), paint='trick'); m.win((.1, -.09, .13), (.12, .16)); m.win((-.1, -.12, .52), (.09, .11)); m.win((.1, -.12, .52), (.09, .11)); m.flue((.15, .28, .8), .26)
    m.box('metal:iron', (.05, .3, .04), at=(0, -.24, .73), bevel=0); m.box('metal:iron', (.44, .04, .04), at=(0, -.35, .73), bevel=0)   # три шара
    for x, z in ((-.18, .56), (.18, .56), (0, .4)): m.beam('metal:iron', (x, -.35, .74), (x, -.35, z), .016, bevel=0); m.ball('metal:gold', .125, at=(x, -.34, z), sides=9, rows=5, jitter=.05)
    m.box('wood', (.18, .13, .13), at=(.32, -.3, .02), rot=-10, bevel=0); m.lathe('metal:brass', [(.03, 0), (.05, .06), (.03, .1), (.045, .12)], 7, at=(.32, -.3, .15))


@building('filer')
def filer(m):
    m.plot('cobble', stones=3); m.plinth((.76, .3), .05, at=(0, .26, 0)); m.timber((.72, .26, .3), at=(0, .26, .05), brace=False, studs=(-.12, .12)); m.roof('trick', (.84, .4, .22), at=(0, .26, .35), rows=3, cols=8); m.win((-.25, .13, .15), (.12, .12)); m.win((.25, .13, .15), (.12, .12))
    m.box('wood', (.5, .26, .17), at=(-.12, -.2, .02), bevel=.008)   # тиски с кубиком
    m.dice(.24, at=(-.12, -.2, .2), rot=0, face=1, side=6); m.box('metal:iron', (.07, .28, .2), at=(-.29, -.2, .18), bevel=.008); m.box('metal:iron', (.07, .28, .2), at=(.05, -.2, .18), bevel=.008); m.tube('metal:steel', [(.06, -.2, .27), (.24, -.2, .27)], .03, 6); m.box('metal:steel', (.03, .03, .22), at=(.22, -.2, .16), bevel=0)
    with m.move((.1, -.16, .58), rot=-14, tilt=(0, 66)):   # напильник
        m.box('metal:silver', (.05, .16, .62), at=(0, 0, -.34), bevel=0, taper=(1, .75))
        for i in range(7): m.box('metal:iron', (.06, .15 - i * .005, .014), at=(0, 0, -.27 + i * .075), bevel=0, tilt=(20, 0))
        m.lathe('metal:brass', [(.05, -.38), (.05, -.33)], 7); m.lathe('leather', [(.03, -.58), (.06, -.54), (.055, -.42), (.035, -.37)], 7)
    for i in range(6): m.box('bone', (.03, .025, .02), at=(-.3 + i * .11, -.36 + .03 * (i % 2), .02), rot=i * 40, bevel=0)


@building('snakeeyes')
def snakeeyes(m):
    m.plot('stone2', stones=3, tufts=2); m.lathe('stone2', [(.27, .02), (.25, .1)], 10, at=(0, .08, 0), jitter=.12); m.lathe('#77706b', [(.21, .1), (.19, .76)], 10, at=(0, .08, 0), jitter=.12); m.lathe('stone', [(.22, .74), (.25, .8)], 10, at=(0, .08, 0)); m.coneroof('trick', .28, .36, at=(0, .08, .8), sides=10, rows=5)
    m.entry((0, -.13, .04), (.13, .2), arch=True, paint='trick', step=False)
    pts = [(math.sin(math.radians(a)) * r, .08 - math.cos(math.radians(a)) * r, z) for a, r, z in [(70 + i * 30, .33 - .055 * min(1, i / 12), .07 + max(0, i - 3) * .028) for i in range(23)]]; e = Vector(pts[-1]); pts = pts + [(.07, -.22, .68), (.0, -.3, .7)]
    m.tube('snake', pts, lambda t: .012 + .062 * min(1, t * 4) - .014 * max(0, t - .85) * 6, 6, jitter=.16)
    with m.move((0, -.3, .7), tilt=(14, 0)):
        m.poly('snake', [(-.06, .08, -.05), (.06, .08, -.05), (.11, -.02, -.05), (.06, -.15, -.05), (-.06, -.15, -.05), (-.11, -.02, -.05), (-.05, .08, .06), (.05, .08, .06), (.08, -.02, .08), (.04, -.14, .02), (-.04, -.14, .02), (-.08, -.02, .08)], [(5, 4, 3, 2, 1, 0), (6, 7, 8, 9, 10, 11)] + [(i, (i + 1) % 6, 6 + (i + 1) % 6, 6 + i) for i in range(6)])
        for s in (-1, 1): m.ball('glow:redglow', .04, at=(s * .062, -.055, .065), sides=6, rows=4); m.beam('red', (0, -.12, -.02), (s * .03, -.18, -.045), .012, bevel=0)


@building('jester')
def jester(m):
    m.plot('grass2', stones=0, tufts=0); n = 12; R = ((.4, .02), (.36, .24), (.29, .42), (.2, .56)); v = [(math.cos(2 * math.pi * (i + .5) / n) * r, math.sin(2 * math.pi * (i + .5) / n) * r, z) for r, z in R for i in range(n)]
    for q, c in ((0, 'trick'), (1, 'gold')): m.sheet(c, v, [(k * n + i, k * n + (i + 1) % n, (k + 1) * n + (i + 1) % n, (k + 1) * n + i) for k in range(3) for i in range(q, n, 2)], jitter=.04)
    for i, a in m.ring(12, .4, 15): m.ball('metal:gold', .024, at=(0, 0, .03), sides=5, rows=3)
    m.lathe('metal:gold', [(.3, .4), (.31, .44), (.28, .46)], 12)
    for pts, c in (([(-.06, 0, .5), (-.18, -.02, .74), (-.32, -.05, .8), (-.4, -.08, .62)], 'trick'), ([(.06, 0, .5), (.18, -.02, .74), (.32, -.05, .8), (.4, -.08, .62)], 'gold'), ([(0, .02, .5), (0, .02, .8), (-.02, -.06, 1.02), (-.0, -.22, .98)], 'red')):
        q = curve(pts, 3); m.tube(c, q, lambda t: .15 * (1 - t) ** .75 + .025, 7, jitter=.07); m.ball('metal:gold', .068, at=q[-1], sides=8, rows=5)
    m.extrude('black', [(-.11, 0), (.11, 0), (0, .3)], .02, at=(0, -.37, .03), tilt=(-14, 0))
    for s in (-1, 1): m.extrude('red', [(0, .33), (s * .16, 0), (s * .06, 0)], .03, at=(0, -.385, .03), tilt=(-14, 0))


# ───────── Дорожники ─────────
@building('fountain')
def fountain(m):
    m.plot('cobble', stones=0, tufts=0)
    m.lathe('stone', [(.41, .02), (.42, .13), (.36, .15), (.34, .09)], 14, jitter=.08); m.cyl('glass:water2', .345, .1, sides=14)
    for i, _ in m.ring(14, .395, 13): m.box('road', (.09, .055, .02), at=(0, 0, .14), bevel=0, jitter=.12)
    m.lathe('stone', [(.12, .09), (.08, .2), (.09, .34)], 8); m.lathe('stone', [(.09, .33), (.25, .4), (.26, .44), (.22, .44)], 12, jitter=.07); m.cyl('glass:water2', .222, .02, at=(0, 0, .418), sides=12)
    m.lathe('stone', [(.06, .42), (.055, .6)], 8); m.lathe('stone', [(.05, .58), (.15, .64), (.155, .67), (.12, .67)], 10, jitter=.07); m.cyl('glass:water2', .125, .02, at=(0, 0, .648), sides=10)
    for i, a in m.ring(6, 0, 15): m.tube('glass:sky', [(0, -.25, .43), (0, -.29, .38), (0, -.305, .1)], [.022, .026, .03], 4)
    for i, a in m.ring(4, 0, 45): m.tube('glass:sky', [(0, -.145, .66), (0, -.18, .62), (0, -.19, .43)], [.016, .02, .022], 4)
    with m.move((0, 0, .66), rot=-20):
        m.lathe('road', [(.05, 0), (.06, .05)], 8); m.lathe('metal:brass', [(.05, .05), (.075, .12), (.05, .24), (0, .3)], 7, tilt=(-12, 0)); m.ball('metal:brass', .055, at=(0, -.07, .33), sides=7, rows=4); m.cone('metal:gold', .028, .06, at=(0, -.11, .32), sides=5, tilt=(110, 0))
        for s in (-1, 1): m.extrude('metal:brass', [(0, 0), (s * .1, .06), (s * .26, .3), (s * .13, .27), (s * .03, .16)], .02, at=(0, .03, .12), bevel=0); m.cone('metal:brass', .016, .04, at=(s * .03, -.06, .37), sides=4)

@building('stable')
def stable(m):
    m.plot('earth', stones=0, tufts=2); m.plinth((.84, .34), .05, at=(0, .24, 0)); m.box('wall2', (.8, .3, .3), at=(0, .24, .05), bevel=0); m.roof('road', (.88, .44, .24), at=(0, .24, .35), rows=4, cols=9)
    for i in range(4): m.nub('wood', (.04, .03, .3), at=(-.38 + i * .253, .09, .05))
    for x in (-.255, -.0, .255): m.box('black', (.17, .015, .22), at=(x, .088, .05), bevel=0); m.nub('wood2', (.19, .03, .11), at=(x, .085, .05), jitter=.1)
    H = [(.02, 0), (.24, .0), (.25, .2), (.21, .36), (.14, .47), (.13, .55), (.08, .48), (-.02, .43), (-.17, .29), (-.21, .21), (-.17, .15), (-.09, .16), (.0, .22), (.05, .14)]   # лошадиная голова
    with m.move((-.16, -.17, .1), tilt=(-10, 0)):
        with m.move(scale=(1.25, 1, 1.25)): m.extrude('#8a5230', H, .13, bevel=.012, jitter=.05); m.extrude('dark', [(.25, .02), (.31, .06), (.29, .22), (.24, .4), (.16, .54), (.13, .5), (.2, .36), (.23, .2)], .09); m.disc('black', .022, .15, at=(.03, 0, .37), n=6); m.beam('road', (-.1, -.07, .17), (-.06, -.07, .37), .024, bevel=0); m.beam('road', (-.08, -.07, .27), (.2, -.07, .3), .024, bevel=0); m.disc('black', .012, .14, at=(-.17, 0, .23), n=5)
    m.box('wood', (.36, .16, .09), at=(.03, -.17, .02), bevel=0)
    m.lathe('straw', [(.13, .02), (.17, .09), (.13, .2), (.12, .2), (.07, .32), (0, .4)], 8, at=(.29, -.24, 0), jitter=.24); m.beam('wood', (.4, -.34, .02), (.3, -.2, .46), .02, bevel=0)


@building('milestone')
def milestone(m):
    m.plot('grass2', stones=0, tufts=4); m.lathe('stone', [(.27, .02), (.26, .1), (.22, .12)], 8, jitter=.1)
    for i in range(6): r0, r1 = .19 - i * .013, .19 - (i + 1) * .013; m.lathe('road' if i % 2 else 'cream', [(r0, .12 + i * .125), (r1, .245 + i * .125)], 10, jitter=.05)
    m.lathe('stone2', [(.15, .87), (.15, .91), (.08, .93)], 8); m.entry((0, -.2, .1), (.11, .18), step=False, arch=True); m.box('metal:brass', (.03, .03, .1), at=(0, 0, .92), bevel=0)
    with m.part('arrow', (0, 0, 1.0), 'z', 'spin') as a, a.move((0, -.02, .06), tilt=(-30, 0)): a.extrude('metal:gold', [(-.32, -.045), (.1, -.045), (.1, -.13), (.36, 0), (.1, .13), (.1, .045), (-.32, .045), (-.38, .1), (-.3, 0), (-.38, -.1)], .06, bevel=.008)
    for i, (z, d, c) in enumerate(((.62, 1, 'wood2'), (.44, -1, 'wood2'))): m.extrude(c, [(d * -.1, -.05), (d * .22, -.05), (d * .3, 0), (d * .22, .05), (d * -.1, .05)], .03, at=(0, -.185 + i * .0, z))
    m.bush((-.3, -.26, .02), .08, 'leaf', 'blossom'); m.bush((.31, .22, .02), .08, 'leaf')


@building('tavern')
def tavern(m):
    m.plot('cobble', stones=4); m.plinth((.8, .36), .06, at=(0, .22, 0), blocks=0); m.timber((.76, .32, .32), at=(0, .22, .06), brace=False); m.roof('road', (.86, .44, .24), at=(0, .22, .38), rows=3, cols=7)
    m.timber((.34, .4, .4), at=(-.22, -.03, .02), sides=False); m.roof('road', (.52, .44, .26), at=(-.22, -.03, .42), rot=90, rows=3, cols=4)
    m.win((-.3, -.23, .15), (.085, .13)); m.win((-.14, -.23, .15), (.085, .13)); m.entry((.17, .06, .05), (.16, .24), arch=True)
    m.box('wood', (.06, .06, .3), at=(.17, -.16, .02), bevel=0); m.box('wood', (.36, .3, .04), at=(.18, -.18, .3), bevel=0)
    with m.move((.15, -.18, .34), tilt=(-6, 0)):   # кружка
        m.lathe('wood2', [(.17, 0), (.18, .33)], 9, jitter=.2)
        for z in (.05, .24): m.lathe('gold', [(.186, z), (.189, z + .05)], 9, jitter=.03)
        m.tube('gold', [(.16, 0, .06), (.27, 0, .07), (.295, 0, .165), (.27, 0, .26), (.16, 0, .27)], .03, 4)
        m.lathe('#efe3c6', [(.17, .3), (.2, .34), (.17, .4), (.08, .43), (0, .42)], 9, jitter=.03); m.ball('#efe3c6', .1, at=(-.05, -.02, .41), sides=7, rows=4, jitter=.03); m.lathe('#efe3c6', [(0, .16), (.035, .2), (.04, .34)], 5, at=(-.09, -.16, 0), jitter=.03)


@building('pavers')
def pavers(m):
    m.plot('earth', stones=0, tufts=2)
    def heap(x, y, n, s):
        for l in range(n):
            for i in range(n - l):
                for j in range(2 if l < n - 1 else 1): m.box(random.choice(('stone', 'stone3', 'cobble')), (s * .93, s * .93, s * .9), at=(x + (i - (n - l - 1) / 2) * s, y + (j - .5) * s, .02 + l * s * .92), rot=random.uniform(-7, 7), bevel=0, jitter=.16)
    heap(-.2, .2, 4, .12); heap(.3, .3, 2, .11)
    for x in (.12, .4): m.box('wood', (.035, .035, .62), at=(x, .4, .02), bevel=0); m.box('wood', (.035, .035, .52), at=(x, .1, .02), bevel=0)
    m.awning('road', 'cream', .38, .4, .12, (.26, .42, .66), stripes=5)
    with m.move((.17, -.22, .2)):   # каток
        n = 12
        with m.move(rot=90): m.disc('stone', .185, .34, n=14, jitter=.08); m.annulus('metal:iron', .16, .12, .355, 14); m.disc('metal:brass', .05, .4, n=6)
        for s in (-1, 1): m.beam('wood', (s * .195, 0, 0), (s * .1, -.0, .33), .035, bevel=0)
        m.box('wood', (.26, .04, .04), at=(0, 0, .31), bevel=0)
    with m.move((-.24, -.22, .1), -15):   # тачка с булыжником
        m.box('wood2', (.28, .2, .09), at=(0, 0, 0), bevel=0, taper=1.25); m.box('road', (.29, .03, .03), at=(0, -.115, .05), bevel=0)
        for x, y in ((-.07, -.03), (.05, .03), (.08, -.05), (-.04, .06)): m.box('stone', (.085, .08, .08), at=(x, y, .08), rot=x * 300, bevel=0, jitter=.14)
        with m.move((-.17, 0, -.01)): m.wheel(.08, .035, 4, n=8)
        for s in (-1, 1): m.beam('wood', (.1, s * .08, .03), (.3, s * .1, .08), .026, bevel=0)


@building('post')
def post(m):
    m.plot('cobble', stones=3); m.plinth((.6, .4), .06, at=(-.1, .2, 0), blocks=3); m.timber((.56, .36, .34), at=(-.1, .2, .06)); m.roof('road', (.7, .5, .28), at=(-.1, .2, .4), cols=6); m.win((-.28, .02, .17), (.1, .12)); m.entry((-.06, .02, .05), (.13, .22))
    with m.move((-.12, -.1, .68), tilt=(-26, 0)):   # рожок
        c = [(math.cos(math.radians(a)) * .15, -.0 - i * .0045, math.sin(math.radians(a)) * .15) for i, a in enumerate(range(150, 150 - 531, -36))]; m.tube('metal:gold', [(-.33, 0, .13), (-.22, 0, .14)] + c, .025, 6); e = Vector(c[-1])
        with m.move(e, tilt=(0, 78)): m.lathe('metal:gold', [(.026, 0), (.04, .1), (.07, .18), (.13, .25), (.12, .255), (.05, .18)], 9); m.cyl('black', .06, .01, at=(0, 0, .19), sides=8)
        m.extrude('red', [(-.03, 0), (.03, 0), (.05, -.13), (0, -.1), (-.05, -.13)], .012, at=(0, -.03, -.15))
    with m.move((.2, -.25, .08)):   # дилижанс
        m.box('road', (.34, .2, .2), at=(0, 0, .03), bevel=.012, taper=1.08); m.box('dark', (.4, .25, .03), at=(0, 0, .23), bevel=0); m.box('leather', (.16, .14, .07), at=(.04, 0, .26), bevel=0)
        for x in (-.09, .08): m.quad('glow:glow', (x - .05, -.112, .12), (x + .05, -.112, .12), (x + .05, -.114, .2), (x - .05, -.114, .2))
        for x, r in ((-.12, .085), (.13, .085)):
            with m.move((x, -.12, .02)): m.wheel(r, .025, 4, n=9)
        m.box('wood', (.1, .18, .04), at=(-.22, 0, .07), bevel=0)


@building('inn')
def inn(m):
    m.plot('cobble', stones=5); m.plinth((.66, .48), .06, at=(0, .14, 0), blocks=0)
    for i in range(3):
        z = .06 + i * .27; m.timber((.6, .42, .27), at=(0, .15, z), brace=False, studs=(-.1, .1), w=.026)
        if i:   # галерея
            m.box('wood', (.7, .16, .025), at=(0, -.12, z), bevel=0); m.box('road', (.7, .02, .025), at=(0, -.195, z + .09), bevel=0)
            for k in range(5): m.nub('wood2', (.02, .02, .09), at=(-.34 + k * .17, -.195, z + .01))
            for x in (-.34, .34): m.box('wood', (.028, .028, .27), at=(x, -.19, z - .27), bevel=0)
        for x in (-.2, 0, .2):
            if i or x: m.win((x, -.06, z + .08), (.1, .135), sill=False, cross=False)
    m.entry((0, -.06, .05), (.15, .21), arch=True); m.roof('road', (.76, .62, .3), at=(0, .13, .87), rows=4, cols=6); m.flue((.24, .26, .98), .2); m.lantern((.28, -.24, .3), .06, hook=(.28, -.19, .32))


@building('turntable')
def turntable(m):
    m.plot('stone2', stones=0, tufts=1); m.lathe('stone', [(.42, .02), (.42, .1), (.39, .11), (.38, .07)], 16, jitter=.12); m.cyl('dark', .38, .075, sides=16)
    with m.part('disk', (0, 0, .1), 'z', 'spin') as d:
        n = 16; d.lathe('wood', [(.35, -.01), (.37, .0), (.37, .05), (.34, .055)], n, jitter=.12)
        for i in range(7): x = -.27 + i * .09; h = math.sqrt(max(0, .345 ** 2 - (abs(x) + .042) ** 2)); d.box('wood2', (.082, 2 * h, .012), at=(x, 0, .05), bevel=0, jitter=.18)
        for i in range(2):   # стрелки по кругу
            a0 = 180 * i + 25; o = [(math.cos(math.radians(a0 + 100 * k / 6)) * .29, math.sin(math.radians(a0 + 100 * k / 6)) * .29) for k in range(7)] + [(math.cos(math.radians(a0 + 100 - 100 * k / 6)) * .22, math.sin(math.radians(a0 + 100 - 100 * k / 6)) * .22) for k in range(7)]; d.extrude('road', o, .012, at=(0, 0, .06), flat=True, jitter=.02)
            t = math.radians(a0 + 100); u = math.radians(a0 + 128); d.extrude('road', [(math.cos(t) * .34, math.sin(t) * .34), (math.cos(u) * .255, math.sin(u) * .255), (math.cos(t) * .17, math.sin(t) * .17)], .012, at=(0, 0, .06), flat=True, jitter=.02)
        d.lathe('metal:brass', [(.09, .055), (.08, .11), (.04, .13), (.035, .2)], 10); d.beam('wood', (0, 0, .16), (.25, .0, .46), .045, bevel=0); d.ball('red', .055, at=(.26, 0, .48), sides=8, rows=5); d.gear('metal:brass', .12, 10, .025, at=(0, 0, .085))
    m.box('wood', (.05, .05, .5), at=(-.36, .36, .02), bevel=0); m.lantern((-.29, .33, .5), .06, hook=(-.36, .36, .52))


@building('arch')
def arch(m):
    m.plot('cobble', stones=0, tufts=0)
    for s in (-1, 1): m.box('stone', (.26, .42, .07), at=(s * .28, .1, .02), bevel=.008); m.box('white', (.22, .36, .46), at=(s * .28, .1, .09), bevel=.006); m.lathe('stone', [(.045, 0), (.033, .04), (.03, .38), (.048, .42)], 8, at=(s * .28, -.12, .09))
    h = .17; a = circle(h, 8, start=0, end=180, z=.34); o = [(.39, .34)] + [(.39, .7), (.39, .7), (.2, .7), (0, .7), (-.2, .7), (-.39, .7), (-.39, .7)] + [(-.39, .34)]
    for y, flip in ((-.08, False), (.28, True)): f = [(i, i + 9, i + 10, i + 1) for i in range(8)]; m.sheet('white', [(x, y, z) for x, z in a + o], [t[::-1] for t in f] if flip else f)
    m.sheet('stone3', [(x, y, z) for x, z in a for y in (-.08, .28)], [(2 * i, 2 * i + 2, 2 * i + 3, 2 * i + 1) for i in range(8)])
    for s in (-1, 1): q = [(s * .39, -.08, .34), (s * .39, .28, .34), (s * .39, .28, .7), (s * .39, -.08, .7)]; m.sheet('white', q, [(0, 1, 2, 3)] if s > 0 else [(3, 2, 1, 0)])

    m.box('white', (.86, .46, .05), at=(0, .1, .69), bevel=.006); m.box('road', (.7, .02, .09), at=(0, -.09, .575), bevel=0)
    for i in range(7):
        with m.move((0, -.09, .34), tilt=(0, 78 - 26 * i)): m.box('stone' if i % 2 else 'road', (.065, .04, .07), at=(0, 0, h), bevel=0)
    with m.move((0, .06, .74), rot=0):   # колесница: конь и повозка с возничим
        for x in (.12, .27):
            m.beam('metal:gold', (x, -.03, .0), (x + (.03 if x > .2 else -.02), -.03, .17), .03, bevel=0); m.beam('metal:gold', (x + .03, .05, .0), (x - .01, .05, .17), .03, bevel=0)
        m.poly('metal:gold', [(x, y, z) for y in (-.06, .08) for x, z in ((.08, .15), (.3, .15), (.32, .27), (.08, .25))], [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)], bevel=.01)
        m.extrude('metal:gold', [(.24, .22), (.34, .2), (.36, .36), (.43, .32), (.44, .37), (.36, .45), (.29, .44)], .09); m.extrude('metal:brass', [(.2, .24), (.27, .45), (.31, .47), (.29, .25)], .04)
        with m.move((-.16, -.12, .11)): m.wheel(.115, .035, 6, paint='metal:gold', spoke='metal:gold', hub='metal:brass', n=12)
        m.poly('metal:brass', [(x, y, z) for y in (-.09, .11) for x, z in ((-.3, .1), (-.04, .1), (.0, .27), (-.06, .2), (-.3, .17))], [(0, 1, 2, 3, 4), (9, 8, 7, 6, 5)] + [(i, 5 + i, 5 + (i + 1) % 5, (i + 1) % 5) for i in range(5)]); m.box('metal:brass', (.18, .03, .03), at=(.0, .0, .15), bevel=0)
        m.lathe('metal:gold', [(.06, .14), (.05, .3), (.065, .37), (0, .4)], 7, at=(-.15, .01, 0)); m.ball('metal:gold', .045, at=(-.15, .01, .44), sides=7, rows=4); m.beam('metal:gold', (-.12, -.02, .35), (.08, -.02, .3), .022, bevel=0)
