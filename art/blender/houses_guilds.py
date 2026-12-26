"""Четыре гильдии по девять зданий: кузнецы, зеркальщики, шулеры, дорожники."""
import math, random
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
