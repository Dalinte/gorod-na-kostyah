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
    m.lathe('brick', [(.24, .02), (.27, .14), (.25, .28), (.17, .39), (.09, .45)], 9, at=(-.17, -.14, 0), jitter=.09)
    m.flue((-.17, -.1, .4), .42, w=.13, paint='brick', glow=True)
    m.extrude('stone', [(-.13, 0), (.13, 0)] + circle(.13, 6, start=0, end=180, z=.1), .06, at=(-.17, -.4, .05)); m.extrude('glow:fire', [(-.09, 0), (.09, 0)] + circle(.09, 6, start=0, end=180, z=.09), .02, at=(-.17, -.425, .06))
    m.entry((.2, .02, .04), (.14, .22), arch=True)
    with m.move((.17, -.03, .6), tilt=(-24, 0)): m.tube('bread', [(x * .22, 0, z * .2) for x, z in curve(PRETZEL, 2)], lambda t: .024 + .03 * math.sin(math.pi * t), 5, jitter=.05)
    m.box('wood', (.03, .03, .2), at=(.17, .0, .3), bevel=0)
    m.box('wood', (.22, .13, .09), at=(.26, -.3, .02), bevel=0)
    for i in range(2): m.ball('bread', .045, at=(.2 + i * .065, -.3, .13), sides=5, rows=3, squash=.75)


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


@building('junkshop')
def junkshop(m):
    m.plot('earth', stones=0, tufts=3)
    with m.move((0, .12, .02), tilt=(0, -5)):
        m.timber((.66, .44, .34), wall='wall2', studs=(-.1, .12), brace=False); m.roof('common', (.78, .56, .16), at=(0, 0, .34), rows=3, cols=6)
        m.entry((-.18, -.22, 0), (.15, .24), step=False); m.win((.2, -.22, .12), (.12, .1))
        for x, y, z, s, c, r in ((-.2, -.05, .43, .2, 'wood', 20), (.02, .06, .47, .24, 'slate', -15), (.24, -.02, .4, .17, 'red', 35), (-.06, -.02, .66, .16, 'sack', 50), (.1, .02, .7, .13, 'copper', 12)): m.box(c, (s, s * .8, s * .85), at=(x, y, z), rot=r, bevel=0, jitter=.12)
        m.box('metal:copper', (.05, .05, .34), at=(-.26, .06, .5), tilt=(0, -25), bevel=0)
        with m.move((.14, -.17, .58), tilt=(-28, 0)): m.wheel(.2, .045, 8)
        m.lathe('metal:iron', [(.03, 0), (.09, .1), (.1, .12), (.07, .12)], 7, at=(-.08, -.02, .81))
    m.barrel((.34, -.28, .02), .065, .14); m.box('wood', (.2, .14, .12), at=(-.28, -.31, .02), rot=14, bevel=0)
    with m.move((.12, -.33, .1), 10, tilt=(-70, 0)): m.wheel(.09, .03, 4, n=10)


@building('gatehouse')
def gatehouse(m):
    m.plot('cobble', stones=6)
    with m.move((-.17, .1, .02)):
        for i in range(6): m.box('red' if i % 2 else 'cream', (.34, .34, .115), at=(0, 0, .115 * i), bevel=0)
        m.entry((0, -.17, 0), (.15, .3), step=False, arch=True); m.win((0, -.172, .43), (.14, .12))
        m.hiproof('common', (.48, .48, .26), at=(0, 0, .69), ridge=0, rows=4, cols=4); m.ball('metal:brass', .04, at=(0, 0, .97), sides=6, rows=4)
    m.box('stone2', (.13, .13, .24), at=(.12, -.24, .02), bevel=.01)
    with m.move((.12, -.24, .24), tilt=(0, 38)):
        for i in range(5): m.box('cream' if i % 2 else 'red', (.06, .06, .105), at=(0, 0, -.1 + i * .1), bevel=0)
        m.box('stone', (.13, .1, .11), at=(0, 0, -.2), bevel=0)
    m.box('wood', (.035, .035, .62), at=(.34, .14, .02), bevel=0); m.lantern((.26, .1, .62), .085, hook=(.34, .14, .64))


@building('school')
def school(m):
    m.plot('cobble', stones=5)
    m.plinth((.82, .36), .06, at=(0, .2, 0), blocks=0); m.timber((.78, .32, .28), at=(0, .2, .06), brace=False, studs=(-.13,)); m.roof('common', (.86, .46, .22), at=(0, .2, .34), cols=6, rows=3)
    m.box('wood', (.2, .2, .1), at=(0, .2, .5), bevel=0)
    for x in (-.07, .07): m.box('wood', (.03, .16, .17), at=(x, .2, .6), bevel=0)
    m.hiproof('red', (.26, .28, .13), at=(0, .2, .77), ridge=0, rows=2, cols=3); m.lathe('metal:gold', [(.055, 0), (.05, .03), (.035, .1), (0, .12)], 8, at=(0, .15, .62))
    m.win((-.29, .04, .15), (.1, .12))
    with m.move((0, -.2, .02), tilt=(-20, 0)):   # счёты
        for x in (-.37, .37): m.box('wood2', (.055, .06, .5), at=(x, 0, 0), bevel=0)
        for z in (0, .46): m.box('wood2', (.8, .06, .055), at=(0, 0, z), bevel=0)
        m.box('dark', (.7, .015, .42), at=(0, .03, .04), bevel=0)
        for r, (z, k, c) in enumerate(((.14, 3, 'red'), (.255, 2, 'gold'), (.37, 4, 'mirror'))):
            m.box('metal:brass', (.7, .012, .012), at=(0, -.02, z), bevel=0)
            for i in range(5): x = -.3 + i * .085 if i < k else .3 - (4 - i) * .085; m.lathe(c, [(.03, -.028), (.054, 0), (.03, .028)], 5, at=(x, -.02, z), tilt=(0, 90))


@building('garden')
def garden(m):
    m.plot('grass2', stones=0, tufts=0); m.lathe('stone', [(.27, .02), (.27, .07)], 12, at=(0, .02, 0), jitter=.08)
    for i, a in m.ring(6, .22, 30): m.box('white', (.035, .035, .36), at=(0, 0, .07), bevel=0)
    m.coneroof('green', .3, .27, at=(0, .0, .43), sides=12, rows=4); m.lathe('white', [(.27, .4), (.29, .44)], 12)
    m.lathe('red', [(.09, .07), (.1, .17)], 6); m.steps('stone', .2, 2, .025, .05, at=(0, -.26, .02))
    for x, y, h, r, c in ((-.31, -.2, .4, .125, 'blossom'), (.32, -.15, .44, .13, 'blossom'), (-.3, .26, .58, .14, '#c9738a'), (.29, .29, .54, .14, 'blossom')):
        m.lathe('wood', [(.026, 0), (.018, h * .6)], 5, at=(x, y, 0)); m.ball(c, r, at=(x, y, h * .78), sides=7, rows=4, jitter=.14, squash=.85); m.ball(c, r * .62, at=(x - .075, y - .06, h * .62), sides=6, rows=3, jitter=.14)
    for x, c in ((-.17, 'red'), (.17, 'gold'), (-.24, 'gold'), (.25, 'red'), (.12, 'blossom')): m.bush((x, -.36, .02), .045, 'leaf', c, 3)


@building('sevens')
def sevens(m):
    m.plot('cobble', stones=4); m.plinth((.82, .5), .06, at=(0, .12, 0))
    for s, wall, trim, roof in ((-1, 'cream', 'wood', 'common'), (1, '#5a3426', 'cream', 'wood')):
        m.box(wall, (.385, .44, .62), at=(s * .195, .12, .06), bevel=0); m.hiproof(roof, (.43, .54, .2), at=(s * .2, .12, .68), ridge=0, rows=4, cols=4, trim='dark')
        for x in (0, .385): m.nub(trim, (.03, .03, .62), at=(s * (.012 + x * .95), -.1, .06))
        for z in (.06, .65): m.nub(trim, (.385, .03, .03), at=(s * .195, -.1, z))
    for i in range(3):
        for x in (-.28, -.12): m.win((x, -.1, .12 + i * .185), (.105, .105), frame='wood', round_=True, cross=False)
    m.win((.195, -.1, .26), (.24, .24), frame='cream', round_=True, cross=False)


@building('belfry')
def belfry(m):
    m.plot('grass2', stones=0, tufts=3); m.plinth((.42, .42), .1); m.box('wall2', (.34, .34, .42), at=(0, 0, .08), taper=.92, bevel=0); m.quoins((.34, .34), .4, at=(0, 0, .09), n=5, s=.06)
    m.entry((0, -.175, .1), (.13, .2), arch=True); m.box('wood', (.46, .46, .05), at=(0, 0, .49), bevel=.006)
    for x in (-.2, .2):
        for y in (-.2, .2): m.box('wood', (.045, .045, .48), at=(x, y, .53), bevel=0)
    m.box('wood', (.46, .05, .05), at=(0, 0, .96), bevel=0); m.hiproof('common', (.52, .46, .24), at=(0, .02, 1.0), ridge=0, rows=4, cols=4)
    with m.part('bell', (0, -.03, .95), 'y', 'swing') as b: b.lathe('metal:copper', [(.2, -.38), (.205, -.35), (.165, -.27), (.135, -.14), (.1, -.05), (0, -.015)], 12, jitter=.06); b.lathe('metal:gold', [(.207, -.36), (.19, -.31)], 12); b.ball('metal:iron', .05, at=(0, 0, -.39), sides=6, rows=4)
    m.bush((.32, -.26, .02), .08, 'leaf')


@building('barn')
def barn(m):
    m.plot('earth', stones=0, tufts=3); W, H = .33, .36; prof = [(-W, 0), (W, 0), (W, H), (.24, .58), (0, .72), (-.24, .58), (-W, H)]
    m.extrude('red', prof, .52, at=(0, .14, .02), jitter=.04)
    for a, b in ((2, 3), (3, 4), (5, 4), (6, 5)):   # ломаная крыша
        (x0, z0), (x1, z1) = prof[a], prof[b]; o = .03 if a in (2, 6) else 0; dx, dz = (x0 - x1) * o * 3, (z0 - z1) * o * 3; p, q = (x0 + dx, z0 + dz + .02), (x1, z1 + .02); y0, y1 = -.17, .43
        if x0 > 0: m.slope('common', (p[0], y0, p[1]), (p[0], y1, p[1]), (q[0], y1, q[1]), (q[0], y0, q[1]), 2, 6)
        else: m.slope('common', (p[0], y1, p[1]), (p[0], y0, p[1]), (q[0], y0, q[1]), (q[0], y1, q[1]), 2, 6)
        m.beam('cream', (p[0], y0, p[1]), (q[0], y0, q[1]), .035, bevel=0)
    m.box('black', (.34, .02, .34), at=(0, -.122, .02), bevel=0); m.box('cream', (.4, .025, .035), at=(0, -.125, .35), bevel=0); m.win((0, -.122, .47), (.12, .12), frame='cream')
    for s in (-1, 1):   # распахнутые ворота
        with m.move((s * .18, -.125, .02), rot=s * 62):
            with m.move((s * .1, 0, 0)):
                m.box('red', (.19, .025, .33), bevel=0)
                for z in (.01, .29): m.nub('cream', (.19, .01, .03), at=(0, -.016, z))
                m.beam('cream', (-.08, -.018, .02), (.08, -.018, .3), .024, bevel=0)
    for x, y, z in ((-.09, -.26, .02), (.07, -.27, .02), (-.01, -.36, .02), (.17, -.34, .02), (-.17, -.35, .02), (0, -.28, .13), (-.09, -.33, .12), (.09, -.33, .12)): m.sack((x, y, z), .078, .14, 'sack' if x < .05 else '#c9ad7c')


@building('theatre')
def theatre(m):
    m.plot('cobble', stones=0, tufts=2); m.box('wood', (.82, .7, .1), at=(0, .04, .02), bevel=.008); m.box('wood2', (.74, .22, .015), at=(0, -.2, .12), bevel=0)
    m.box('leather', (.72, .05, .5), at=(0, .2, .12), bevel=0); m.sheet('glow:glow', [(-.2, .17, .14), (.2, .17, .14), (.14, .17, .42), (-.14, .17, .42)], [(0, 1, 2, 3)])
    for s in (-1, 1):
        m.box('wood', (.08, .36, .58), at=(s * .37, .06, .12), bevel=0); m.box('metal:gold', (.1, .05, .04), at=(s * .37, -.13, .66), bevel=0)
        for i in range(4): m.lathe('red', [(.05, 0), (.036, .22), (.045, .46)], 5, at=(s * (.3 - i * .06), -.08 + i * .015, .13), jitter=.1)
    for i in range(6): m.lathe('red', [(0, -.12), (.068, -.05), (.062, 0)], 6, at=(-.29 + i * .116, -.11, .68), jitter=.1)
    m.box('wood', (.84, .4, .05), at=(0, .06, .68), bevel=.006); m.roof('red', (.86, .44, .16), at=(0, .08, .73), rows=3, cols=8)
    for s, c in ((-1, 'gold'), (1, 'silver')):   # две маски
        with m.move((s * .2, -.2, .86), tilt=(-24, s * 12)):
            o = [(-.16, .13), (-.15, -.03), (-.09, -.15), (0, -.2), (.09, -.15), (.15, -.03), (.16, .13), (.08, .16), (0, .14), (-.08, .16)]; m.extrude('metal:' + c, o[::-1], .05, bevel=.01, jitter=.02)
            for x in (-1, 1): m.extrude('black', [(x * .105, .055 + s * x * 0), (x * .065, .085 if s < 0 else .05), (x * .03, .045), (x * .065, .025)], .012, at=(0, -.028, 0))
            q = [(-.08, -.05), (0, -.085), (.08, -.05), (.05, -.12), (0, -.14), (-.05, -.12)] if s < 0 else [(-.08, -.125), (-.05, -.075), (0, -.055), (.05, -.075), (.08, -.125), (0, -.09)]; m.extrude('black', q, .012, at=(0, -.028, 0))


@building('townhall')
def townhall(m):
    m.plot('cobble', stones=0, tufts=0); m.steps('stone', .56, 5, .032, .05, at=(0, -.13, .02)); m.box('stone2', (.82, .5, .16), at=(0, .14, .02), bevel=.008)
    m.box('wall', (.76, .4, .3), at=(0, .15, .18), bevel=0); m.quoins((.76, .4), .3, at=(0, .15, .18), n=3)
    m.hiproof('common', (.86, .52, .2), at=(0, .15, .48), ridge=.6, rows=3, cols=7)
    m.box('wall', (.3, .3, .86), at=(0, .03, .18), bevel=0); m.quoins((.3, .3), .84, at=(0, .03, .18), n=5, s=.06); m.box('stone', (.37, .37, .04), at=(0, .03, 1.0), bevel=0); m.coneroof('slate', .245, .2, at=(0, .03, 1.03), sides=4, rows=3, tip=None)
    m.entry((0, -.12, .18), (.16, .25), arch=True, step=False)
    with m.move((0, -.13, .76), tilt=(-10, 0)):   # часы
        m.disc('metal:gold', .155, .03, n=14); m.disc('cream', .125, .02, at=(0, -.012, 0), n=14); m.box('black', (.02, .012, .1), at=(0, -.026, -.01), bevel=0); m.box('black', (.02, .012, .07), at=(0, -.026, 0), tilt=(0, 65), bevel=0)
        for a in range(0, 360, 90): m.box('black', (.016, .01, .025), at=(math.cos(math.radians(a)) * .1, -.024, math.sin(math.radians(a)) * .1 - .012), bevel=0)
    for s in (-1, 1): m.win((s * .27, -.05, .24), (.09, .15), frame='stone', arch=True)
    for s in (-1, 1): m.box('wood', (.018, .018, .56), at=(s * .24, -.03, .5), bevel=0); m.extrude('red', [(0, .34), (s * .2, .36), (s * .155, .44), (s * .2, .53), (0, .55)], .012, at=(s * .24, -.03, .5))


@building('weighhouse')
def weighhouse(m):
    m.plot('cobble', stones=4)
    m.box('stone2', (.8, .4, .06), at=(0, .2, .02), bevel=.008)
    for x in (-.34, .34):
        m.lathe('stone', [(.045, 0), (.032, .05), (.032, .36), (.05, .4)], 6, at=(x, .05, .08)); m.box('stone', (.06, .06, .4), at=(x, .35, .08), bevel=0)
    m.hiproof('common', (.86, .5, .26), at=(0, .2, .48), ridge=.5, rows=3, cols=7); m.box('sack', (.2, .16, .16), at=(-.12, .25, .08), bevel=0); m.barrel((.14, .24, .08), .08, .18)
    m.lathe('stone', [(.13, .02), (.12, .08), (.07, .1)], 8, at=(0, -.24, 0)); m.lathe('metal:brass', [(.05, .1), (.028, .16), (.024, .74), (.05, .78), (.02, .82), (0, .9)], 8, at=(0, -.24, 0))
    with m.part('beam', (0, -.27, .74), 'y', 'swing') as b:
        b.tube('metal:gold', curve([(-.33, 0, .0), (-.2, 0, .05), (0, 0, .015), (.2, 0, .05), (.33, 0, .0)], 2), lambda t: .016 + .018 * math.sin(math.pi * t), 5); b.disc('metal:gold', .055, .06, n=8)
        for s in (-1, 1):
            for a in (30, 150, 270): b.beam('metal:brass', (s * .33, 0, 0), (s * .33 + math.cos(math.radians(a)) * .125, math.sin(math.radians(a)) * .125, -.4), .011, bevel=0)
            b.lathe('metal:gold', [(0, -.47), (.1, -.44), (.14, -.395), (.12, -.395), (0, -.43)], 9, at=(s * .33, 0, 0))
        b.box('metal:iron', (.09, .09, .11), at=(-.33, 0, -.43), bevel=0, taper=.7); b.sack((.33, 0, -.43), .07, .13)
