"""Здания игры.  blender -b --factory-startup -P art/blender/buildings.py -- [--whole] [имена]
--whole строит подвижные части на месте: так снимаются картинки карточек и общий лист."""
import json, math, os, random, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import kit as K, parts as T
from parts import building, circle, curve, lerp
import houses_town, houses_guilds, houses_wave2  # noqa: рецепты записывают себя в T.REG

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
T.SPLIT = '--whole' not in args; names = [a for a in args if not a.startswith('--')]
K.start(palette=T.PALETTE, metal=(.55, .36)); K.AO_CELL = .27
T.build(names)
K.export('public/models/buildings.glb' if not names else 'public/models/_part.glb')
if T.SPLIT and not names and T.PARTS: json.dump(T.PARTS, open('public/models/parts.json', 'w'), indent=2)
