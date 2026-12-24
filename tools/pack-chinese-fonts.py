"""Repack the existing Unicode shards with fontTools[woff] for faster cold loads.

Pass a directory of route.json glyph inventories from rendered public pages.
Each maps menu-heading and {top,shared,rest}-{heading,body} to arrays of Unicode code points
(union of mobile and desktop). Use detail.json for additional reader glyphs.
No WordPress text, HTML or URL goes in the theme. Unknown glyphs still use
the original shards. Run after rebuilding the base first-view fonts.

With --guide-only, provide guide.json with four code point arrays called
start-heading, start-body, order-heading and order-body. Collect h2/h3 text
separately from body text, covering all recommendations and contact controls.
"""
import argparse
import hashlib
import json
from functools import lru_cache
from pathlib import Path
from tempfile import TemporaryDirectory

from fontTools import subset
from fontTools.merge import Merger
from fontTools.ttLib import TTFont

root = Path(__file__).resolve().parents[1] / 'theme/assets/fonts/chinese'


@lru_cache(None)
def source(path):
    return TTFont(path, recalcTimestamp=False)


def signature(font, code):
    glyph = font.getBestCmap()[code]
    return font['hmtx'][glyph], font['glyf'][glyph].getCoordinates(font['glyf'])[:2]


def build(role, codes, name, manifest):
    # Subset before merging to keep both the drawing instructions and layout
    # tables of the original faces, without needing the full desktop fonts.
    sources = {}
    with TemporaryDirectory() as tmp:
        parts = []
        for path in sorted(root.glob(role + '-[0-9][0-9][0-9].woff2')):
            wanted = codes.intersection(source(path).getBestCmap())
            if not wanted:
                continue
            sources.update(dict.fromkeys(wanted, source(path)))
            font = TTFont(path, recalcTimestamp=False)
            options = subset.Options()
            options.layout_features = ['*']
            worker = subset.Subsetter(options)
            worker.populate(unicodes=wanted)
            worker.subset(font)
            font.flavor = None
            parts.append(Path(tmp) / path.name)
            font.save(parts[-1])
        font = Merger().merge(parts)
        font.flavor = 'woff2'
        font.recalcTimestamp = False
        target = root / name
        font.save(target)
    result = TTFont(target)
    assert set(result.getBestCmap()) == set(sources)
    for code, original in sources.items():
        assert signature(original, code) == signature(result, code), (name, code)
    manifest['sizes'][name] = target.stat().st_size
    manifest['coverage'][name] = ','.join(f'U+{c:X}' for c in sorted(sources))
    manifest['versions'][name] = hashlib.sha256(target.read_bytes()).hexdigest()[:10]
    print(name, len(sources), target.stat().st_size, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('inventories', type=Path)
    parser.add_argument('--guide-only', action='store_true',
                        help='Build only the start and order glyphs in guide.json.')
    args = parser.parse_args()
    file = root / 'manifest.json'
    manifest = json.loads(file.read_text())
    if args.guide_only:
        manifest.setdefault('versions', {})
        guide = json.loads((args.inventories / 'guide.json').read_text())
        for role in ('heading', 'body'):
            start = set(guide['start-' + role])
            order = set(guide['order-' + role]) - start
            build(role, start, 'guide-start-' + role + '.woff2', manifest)
            build(role, order, 'guide-order-' + role + '.woff2', manifest)
        file.write_text(json.dumps(manifest, indent=2) + '\n')
        return
    manifest['versions'] = {name: version for name, version in manifest.get('versions', {}).items()
                            if name.startswith('guide-')}
    routes = set(manifest['critical']) - {'product-caviar'}
    pages = {key: json.loads((args.inventories / (key + '.json')).read_text())
             for key in sorted(routes | {'detail'})}
    for role in ('heading', 'body'):
        shared = set().union(*(p['shared-' + role] for p in pages.values()))
        if role == 'body':
            # The phone menu changes its text only after activation.
            shared.update(map(ord, '关闭'))
        build(role, shared, 'shared-' + role + '.woff2', manifest)
        if role == 'heading':
            menu = set().union(*(p['menu-heading'] for p in pages.values())) - shared
            build(role, menu, 'menu-heading.woff2', manifest)
            # Keep overlapping page glyphs in the route pack. The menu
            # range is narrowed at render time for these landing pages.
        readers = set()
        for key, page in pages.items():
            top = set(page['top-' + role])
            rest = set(page['rest-' + role])
            readers.update(top | rest)
            if key == 'detail':
                continue
            name = manifest['critical'][key][role]
            original = set(TTFont(root / name).getBestCmap())
            # The catalogue heading is also embedded on product detail pages.
            # Keep list-only filter labels in the external catalogue pack.
            if key == 'product' and role == 'heading':
                rest.update(top)
                top.clear()
            if top - original:
                build(role, original | top, name, manifest)
                assert original <= set(TTFont(root / name).getBestCmap())
            build(role, rest - top - original - shared, key + '-more-' + role + '.woff2', manifest)
        if role == 'heading':
            readers.difference_update(menu)
        build(role, readers - shared, 'reader-' + role + '.woff2', manifest)
    file.write_text(json.dumps(manifest, indent=2) + '\n')


if __name__ == '__main__':
    main()
