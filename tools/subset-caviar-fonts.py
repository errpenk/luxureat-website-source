"""Run after theme:build; --check verifies coverage without rewriting fonts."""
from pathlib import Path
import re
import sys
from fontTools import subset
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1]
pages = [p for p in (root / '.deploy/luxureat-static/pages/zh/product').glob('*.php')
         if 'is-caviar' in p.read_text()]
assert len(pages) == 6, 'Build the six caviar detail pages first.'
text = ''.join(p.read_text() for p in pages)
text += ''.join((root / 'assets/js' / name).read_text()
                for name in ['core.js', 'search.js', 'buy-soon.js', 'content-links.js'])
required = set(map(ord, re.findall(r'[\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]', text)))
for family in ['KingHwaOldSong', 'LuxurEatZhiSong']:
    source = root / 'assets/fonts' / (family + '-site.woff2')
    target = root / 'assets/fonts' / (family + '-caviar-detail.woff2')
    font = TTFont(source)
    cmap = set(font.getBestCmap())
    assert required <= cmap, 'Update the site font before subsetting new characters.'
    if '--check' not in sys.argv:
        options = subset.Options()
        options.hinting = False
        worker = subset.Subsetter(options=options)
        worker.populate(unicodes=required | {code for code in cmap if code < 0x3000})
        worker.subset(font)
        font.flavor = 'woff2'
        font.save(target)
    assert required <= set(TTFont(target).getBestCmap()), f'Regenerate {target.name}.'
    assert target.stat().st_size < source.stat().st_size / 2
    print(f'{target.name}: {target.stat().st_size:,} bytes; all {len(required)} required characters covered.')
