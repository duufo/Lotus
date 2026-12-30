"""Run from the project root with Python 3.10+ and the collectibles ZIP path."""
import hashlib
import json
import re
import struct
import sys
import zipfile
from collections import defaultdict, Counter
from pathlib import Path

archive = zipfile.ZipFile(sys.argv[1])
out = Path('collectibles')
out.mkdir(exist_ok=True)
groups = defaultdict(dict)
names = defaultdict(set)
stills = {}
seen = {}
for entry in archive.infolist():
    path = entry.filename.split('/')
    if not entry.filename.endswith(('.png', '.webm')):
        continue
    category, folder, mode, filename = path[-4:]
    data = archive.read(entry)
    digest = hashlib.sha256(data).hexdigest()[:20]
    file = digest + Path(filename).suffix
    stem = Path(filename).stem
    index = 0
    position = ''
    if category == 'Avatar_Decorations' and mode == 'Animated':
        kind, key, name = 'ornament', digest, stem.split('_a_')[0]
    elif category == 'Profile_Effects':
        if mode == 'Static':
            if '_reducedMotionSrc_' in stem:
                stills['effect', stem.split('_')[-1]] = file
                (out / file).write_bytes(data)
            continue
        name, layer = stem.rsplit('_layer_', 1)
        index, key, _ = layer.split('_')
        index = int(index)
        kind = 'effect'
    elif category == 'Profile_Borders' and '_layer_' in stem:
        name, order = stem.rsplit('_layer_', 1)
        kind, key, index = 'frame', name, int(order)
        width, height = struct.unpack('>II', data[16:24])
        position = 'full' if height > width else 'top' if height > 500 else 'bottom'
    elif category == 'Nameplates' and mode in ('Video', 'Static'):
        name, key = stem.rsplit('_', 1)
        if not key.isdigit():
            continue
        kind = 'nameplate'
        if mode == 'Static':
            stills[kind, key] = file
            (out / file).write_bytes(data)
            continue
    else:
        continue
    group = kind, key
    names[group].add(name.removesuffix(' Bundle'))
    layer = dict(file=file, position=position)
    if kind == 'frame':
        layer['height'] = height
    if kind == 'effect':
        offset = data.find(b'acTL')
        layer['once'] = offset > 0 and struct.unpack_from('>I', data, offset + 8)[0] == 1
    assert index not in groups[group] or groups[group][index] == layer
    groups[group][index] = layer
    if file not in seen:
        (out / file).write_bytes(data)
        seen[file] = True

items = []
for group, files in groups.items():
    kind, key = group
    name = min(names[group], key=lambda s: (len(s), s))
    layers = [files[i] for i in sorted(files)]
    identity = layers[0]['file'][:20] if kind == 'frame' else key
    items.append(dict(kind=kind, id=f'nitro-{kind}-{identity}', name=name,
                      media=layers, still=stills.get(group)))
items.sort(key=lambda i: (i['kind'], i['name'].casefold()))
assert len({i['id'] for i in items}) == len(items)
Path('src/profile/collectibles.json').write_text(json.dumps(items, ensure_ascii=False, indent=1), encoding='utf8')
print(Counter(i['kind'] for i in items))
