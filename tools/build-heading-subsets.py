"""Generate optional KingHwa subsets from public Chinese page snapshots.
Only unique glyph sets are retained, never text, routes or page identifiers.
"""
import argparse
import hashlib
import io
import json
from pathlib import Path
import re
from fontTools import subset
from fontTools.ttLib import TTFont

parser = argparse.ArgumentParser()
parser.add_argument('--pages', required=True, type=Path)
parser.add_argument('--heading-source', required=True, type=Path)
args = parser.parse_args()
target = Path(__file__).resolve().parents[1] / 'theme/assets/fonts/chinese/headings'
source = args.heading_source.read_bytes()
available = TTFont(io.BytesIO(source)).getBestCmap()
sets = set()

def missing_glyphs(html):
    marker = re.search(r'<style data-lux-critical-fonts data-lux-heading-glyphs="([^"]+)"', html)
    if marker:
        return marker[1]
    # Support existing snapshots from before the font readiness gate was removed.
    script = re.search(r'<script data-lux-font-wait>(.*?)</script>', html, re.S)
    if script:
        start = script[1].split('Promise.all(', 1)[1]
        requests, _ = json.JSONDecoder().raw_decode(start)
        for face, text in requests:
            if face == '700 16px "KingHwa Current View"':
                return text
    return ''


for page in args.pages.glob('*.html'):
    text = missing_glyphs(page.read_text())
    chars = ''.join(sorted({c for c in text if ord(c) > 255}))
    if 0 < len(chars) <= 32 and all(ord(c) in available for c in chars):
        sets.add(chars)
if not sets:
    raise ValueError('No matching public font requests')

target.mkdir(exist_ok=True)
built = set()
for chars in sorted(sets):
    font = TTFont(io.BytesIO(source), recalcTimestamp=False)
    options = subset.Options()
    options.layout_features = ['*']
    worker = subset.Subsetter(options)
    worker.populate(text=chars)
    worker.subset(font)
    font.flavor = 'woff2'
    data = io.BytesIO()
    font.save(data)
    if len(data.getvalue()) > 18000:
        continue
    assert set(TTFont(data).getBestCmap()) == set(map(ord, chars))
    path = target / (hashlib.sha256(chars.encode()).hexdigest() + '.woff2')
    path.write_bytes(data.getvalue())
    built.add(path)
if built:
    for old in target.glob('*.woff2'):
        if old not in built and re.fullmatch('[a-f0-9]{64}', old.stem):
            old.unlink()
print(f'Generated {len(built)} bounded KingHwa glyph sets.')
