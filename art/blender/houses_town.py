"""Четырнадцать общих зданий. Крыши из некрашеного дерева."""
import math, random
from parts import building, circle, curve, lerp

PRETZEL = [(-.4, -.95), (-.22, -.45), (.2, .1), (.62, .62), (1, .5), (1.08, -.05), (.72, -.62), (0, -.82), (-.72, -.62), (-1.08, -.05), (-1, .5), (-.62, .62), (-.2, .1), (.22, -.45), (.4, -.95)]


@building('market')
def market(m):
    m.plot('cobble', stones=5)
    for x in (-.37, .37):
        m.box('wood', (.04, .04, .5), at=(x, -.12, 0), bevel=0); m.box('wood', (.04, .04, .72), at=(x, .34, 0), bevel=0)
    m.box('wood2', (.74, .03, .4), at=(0, .34, .02), bevel=0)
    m.awning('red', 'cream', .86, .56, .24, (0, .38, .76), stripes=7, lip=.05)
    for x, c, n, r in ((-.25, 'apple', 9, .05), (.23, 'pumpkin', 6, .068)):
        m.box('wood', (.36, .3, .13), at=(x, -.25, .02), bevel=.008); m.box('dark', (.31, .25, .01), at=(x, -.25, .146), bevel=0)
        for i in range(n):
            q = 3; px, py, l = ((i % q - 1) * .1, (i // q) * .1 - .1, 0) if n == 9 else ((i % 3 - 1) * .1, (i // 3) * .13 - .065, 0)
            m.ball(c, r, at=(x + px, -.25 + py, .175), sides=6, rows=4, squash=.85, jitter=.12)
        m.ball(c, r * 1.15, at=(x, -.24, .175 + r * 1.3), sides=6, rows=4, squash=.85); m.box('green', (.014, .014, .03), at=(x, -.24, .175 + r * 2.1), bevel=0)
    m.sack((.36, -.02, .02), r=.06, h=.13)


@building('mill')
def mill(m):
    m.plot('grass2', stones=0, tufts=2)
    m.box('stone2', (.6, .3, .05), at=(.1, -.27, 0), bevel=.01); m.box('glass:water2', (.54, .24, .01), at=(.1, -.27, .046), bevel=0)
    m.plinth((.5, .42), .14, at=(-.16, .19, 0)); m.timber((.46, .38, .3), at=(-.16, .19, .14), studs=(-.05,))
    m.roof('common', (.62, .54, .3), at=(-.16, .19, .44), rows=4, cols=6)
    m.win((-.29, 0, .22)); m.flue((-.33, .28, .56), .24)
    m.box('wood', (.05, .3, .05), at=(.13, -.1, .33), bevel=0)
    m.box('wood', (.045, .045, .36), at=(.13, -.4, .02), bevel=0)
    with m.part('wheel', (.13, -.22, .39), 'y', 'spin') as w: w.waterwheel(.36, .17, 12)


@building('bakery')
def bakery(m):
    m.plot('cobble', stones=6)
    m.plinth((.72, .4), .06, at=(0, .2, 0)); m.timber((.68, .36, .32), at=(0, .2, .06)); m.roof('common', (.82, .5, .26), at=(0, .2, .38), cols=7)
    m.lathe('brick', [(.24, .02), (.27, .14), (.25, .28), (.17, .39), (.09, .45)], 10, at=(-.17, -.14, 0), jitter=.09)
    m.flue((-.17, -.1, .4), .42, w=.13, paint='brick', glow=True)
    m.extrude('stone', [(-.13, 0), (.13, 0)] + circle(.13, 6, start=0, end=180, z=.1), .06, at=(-.17, -.4, .05)); m.extrude('glow:fire', [(-.09, 0), (.09, 0)] + circle(.09, 6, start=0, end=180, z=.09), .02, at=(-.17, -.425, .06))
    m.entry((.2, .02, .04), (.14, .22), arch=True)
    with m.move((.17, -.03, .6), tilt=(-24, 0)): m.tube('bread', [(x * .22, 0, z * .2) for x, z in curve(PRETZEL, 2)], lambda t: .024 + .03 * math.sin(math.pi * t), 5, jitter=.05)
    m.box('wood', (.03, .03, .2), at=(.17, .0, .3), bevel=0)
    m.box('wood', (.22, .13, .09), at=(.26, -.3, .02), bevel=0)
    for i in range(3): m.ball('bread', .045, at=(.2 + i * .065, -.3, .13), sides=5, rows=3, squash=.75)


@building('chapel')
def chapel(m):
    m.plot('grass2', stones=0, tufts=4); m.steps('stone', .3, 2, .025, .05, at=(0, -.33, 0))
    m.plinth((.5, .7), .06, at=(0, .06, 0)); m.box('white', (.44, .56, .32), at=(0, .12, .06), bevel=0)
    m.roof('slate', (.64, .58, .28), at=(0, .13, .38), rot=90, wall='white', rows=4, cols=6)
    m.box('white', (.27, .24, .72), at=(0, -.2, .04), bevel=0); m.quoins((.27, .24), .7, at=(0, -.2, .06), n=5, s=.05)
    m.coneroof('slate', .185, .46, at=(0, -.2, .76), sides=4, rows=5, flare=1.08, tip=None)
    m.box('metal:brass', (.018, .018, .1), at=(0, -.2, 1.15), bevel=0); m.box('metal:brass', (.07, .018, .018), at=(0, -.2, 1.195), bevel=0)
    o = [(-.09, 0), (.09, 0), (.09, .2), (.055, .3), (0, .37), (-.055, .3), (-.09, .2)]
    m.extrude('stone', [(x * 1.28, z * 1.09 - .012) for x, z in o], .03, at=(0, -.32, .33))
    y = -.338; c = [('glow:redglow', (0, 3)), ('glow:blueglow', (3, 6))]
    ctr = (0, y, .33 + .17); ring = [(x, y, .33 + z) for x, z in o]; cols = ['glow:hot', 'glow:blueglow', 'glow:redglow', 'glow:hot', 'glow:redglow', 'glow:blueglow', 'glow:fire']
    for i in range(7): m.sheet(cols[i], [ctr, ring[i], ring[(i + 1) % 7]], [(0, 1, 2)])
    m.disc('glow:hot', .034, .01, at=(ctr[0], y - .004, ctr[2]), n=8)
    m.entry((0, -.32, .05), (.12, .19), arch=True, step=False)
    for x in (-.22, .22): m.win((x, .02, .12), (.06, .16), rot=90 if x > 0 else -90, frame='stone', arch=True, cross=False)
    m.bush((.32, -.28, .02), .07, 'leaf', 'blossom'); m.bush((-.32, -.26, .02), .08, 'leaf')
