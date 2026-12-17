"""Isolate punctuation after a full font build, preserving existing WOFF2 URLs."""
import unicodedata
import hashlib
import json
from pathlib import Path
import re
from fontTools import subset
from fontTools.ttLib import TTFont

base = Path(__file__).resolve().parents[1] / 'theme/assets/fonts/chinese'
manifest = json.loads((base / 'manifest.json').read_text())
css = (base / 'fonts.css').read_text().splitlines()


def ranges(codes):
    groups = []
    for c in sorted(codes):
        if groups and groups[-1][1] == c - 1:
            groups[-1][1] = c
        else:
            groups.append([c,c])
    return ','.join(f'U+{a:X}' + (f'-{b:X}' if b != a else '') for a,b in groups)


# The full font remains available to old stylesheets. New CSS partitions
# unicode-range, so punctuation alone doesn't fetch a block of unrelated glyphs.
for role in ('heading', 'body'):
    for idx, (lo, hi) in enumerate(((0x2000,0x206F),(0x3000,0x303F),(0xFF01,0xFF60))):
        name = f'{role}-{900+idx}.woff2'
        if any(f'"{name}?' in line for line in css):
            continue
        for i,line in enumerate(css):
            match = re.search(r'url\("(' + role + r'-\d{3}\.woff2)\?v=[a-f0-9]+"\)',line)
            if not match:
                continue
            coverage = line.split('unicode-range:')[1].rstrip('}')
            if not any(int(a,16) <= hi and int(b or a,16) >= lo for a,b in re.findall(r'U\+([A-F0-9]+)(?:-([A-F0-9]+))?',coverage)):
                continue
            font = TTFont(base / match[1], recalcTimestamp=False)
            codes = set(font.getBestCmap())
            assert coverage == ranges(codes)
            selected = codes.intersection(range(lo,hi+1))
            if lo == 0xFF01:
                selected = {c for c in selected if unicodedata.category(chr(c)).startswith('P') or c in (0xFF5C,0xFF5E)}
            if not selected or len(selected)==len(codes):
                continue
            options = subset.Options()
            options.layout_features = ['*']
            worker = subset.Subsetter(options)
            worker.populate(unicodes=selected)
            worker.subset(font)
            font.save(base / name)
            assert set(TTFont(base / name).getBestCmap()) == selected
            data = (base / name).read_bytes()
            manifest['sizes'][name] = len(data)
            version = hashlib.sha256(data).hexdigest()[:10]
            css[i] = line.replace(coverage+'}', ranges(codes-selected)+'}')
            css.append(line.replace(match[0], f'url("{name}?v={version}")').replace(coverage+'}',ranges(selected)+'}'))
            print(match[1],name,len(data))
            break
(base / 'fonts.css').write_text('\n'.join(css)+'\n')
(base / 'manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
