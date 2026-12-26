"""Земля с улицей и зданиями одним узлом, чтобы посмотреть всё вместе. Временный файл, в коммит не идёт.
blender -b --factory-startup -P art/blender/preview.py -- suburb [without]"""
import bpy, json, math, os, subprocess, sys
args = sys.argv[sys.argv.index('--') + 1:]; land = args[0]
data = json.loads(subprocess.run(['node', '-e', "import('./src/content/lands.ts').then(m => console.log(JSON.stringify(m.LANDS)))"], capture_output=True, text=True, check=True).stdout)
d = next(x for x in data if x['id'] == land); bpy.ops.wm.read_factory_settings(use_empty=True)
for f in (f'land_{land}', 'world', 'buildings'): bpy.ops.import_scene.gltf(filepath=f'public/models/{f}.glb')
src = {o.name: o for o in bpy.data.objects if o.type == 'MESH'}; out = [src[k] for k in ('land', 'water') if k in src]
H = lambda x, y: .3 * int(d['heights'][max(0, min(d['size'][1] - 1, y))][max(0, min(d['size'][0] - 1, x))]) if d.get('heights') else 0
def put(name, x, y, rot=0, z=None, dx=0, dy=0, dz=0):
    o = src[name].copy(); o.data = src[name].data.copy(); bpy.context.scene.collection.objects.link(o); o.rotation_mode = 'XYZ'; o.rotation_euler = (0, 0, math.radians(rot)); o.location = (x + dx, -y + dy, (H(x, y) if z is None else z) + dz); out.append(o)
s = [tuple(p) for p in d['street']]; g, t = d['gates'][0], d['treasuries'][0]; path = [(g[0] - 1, g[1])] + s + [(t[0] + 1, t[1])]; two = [tuple(p) for p in d['second']['cells']] if d.get('second') else []; joint = None
if two: joint = tuple(d['second']['into']); g2 = d['gates'][1]; path2 = [(g2[0] - 1, g2[1])] + two + [joint]; put('gate', *path2[0])
for a, b, c in list(zip(path, path[1:], path[2:])) + (list(zip(path2, path2[1:], path2[2:])) if two else []):
    if b == joint:   # развилка: три стороны
        q = {(p[0] - b[0], b[1] - p[1]) for p in (a, c, two[-1])}
        for r in range(4):
            if {(round(math.cos(math.radians(k + 90 * r))), round(math.sin(math.radians(k + 90 * r)))) for k in (-90, 0, 90)} == q: put('road_join', *b, 90 * r)
        continue
    i, o = (a[0] - b[0], b[1] - a[1]), (c[0] - b[0], b[1] - c[1]); up = H(*c) - H(*b), H(*a) - H(*b)
    if list(b) in d.get('bridges', []): put('bridge', *b, 90)
    elif i[0] == -o[0] and i[1] == -o[1]:
        if up[0] > .1: put('road_slope', *b, math.degrees(math.atan2(o[1], o[0])) - 90)
        elif up[1] > .1: put('road_slope', *b, math.degrees(math.atan2(i[1], i[0])) - 90)
        else: put('road_straight', *b, 90 if i[0] else 0)
    else:
        for r in range(4):
            q = {(round(math.cos(math.radians(k + 90 * r))), round(math.sin(math.radians(k + 90 * r)))) for k in (-90, 0)}
            if q == {i, o}:
                first = (round(math.cos(math.radians(90 * r - 90))), round(math.sin(math.radians(90 * r - 90)))); lo, hi = up if o == first else up[::-1]   # подъём у начала и конца дуги
                put('road_turn_down' if lo > .1 else 'road_turn_up' if hi > .1 else 'road_turn', *b, 90 * r)
put('gate', *path[0]); put('treasury', *path[-1]); B = (0, -.37, 1.02)
put('scale_beam', *path[-1], dx=B[0], dy=B[1], dz=B[2])
for k in (-1, 1): put('scale_pan', *path[-1], dx=B[0] + k * .4, dy=B[1], dz=B[2])
if len(args) < 2:
    names = [n for n in src if n in open('src/content/buildings.ts').read()and n not in ('gate', 'treasury', 'land', 'water', 'rock') and '__' not in n and "id: '%s'" % n in open('src/content/buildings.ts').read()]
    free = [(x, y) for y, r in enumerate(d['map']) for x, c in enumerate(r) if c == '.' and (x, y) not in s + two]; free.sort(key=lambda c: min(abs(c[0] - a) + abs(c[1] - b) for a, b in s))
    for n, c in zip(names, free): put(n, *c)
for o in bpy.data.objects: o.select_set(o in out)
bpy.context.view_layer.objects.active = out[0]; bpy.ops.object.join(); out[0].name = 'preview'
for v in out[0].data.vertices: v.co.z += .8   # пол витрины лежит на нуле, а подставка ниже
mats = out[0].data.materials; first = {}
for i, mt in enumerate(mats): b = mt.name.split('.')[0]; first.setdefault(b, mt); mats[i] = first[b]
for b, mt in first.items(): mt.name = b
for o in list(bpy.data.objects):
    if o != out[0]: bpy.data.objects.remove(o)
bpy.ops.export_scene.gltf(filepath=os.path.abspath(f'public/models/_preview_{land}.glb'), export_format='GLB', export_vertex_color='ACTIVE', export_animations=False)
