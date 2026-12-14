"""Build visual-only WOFF2 ranges and first-view fonts from current public HTML.
Requires fontTools[woff] for maintenance; normal theme builds use the generated files.
"""
import argparse
import collections
import concurrent.futures
import hashlib
import html
import json
from pathlib import Path
import re
from fontTools import subset
from fontTools.ttLib import TTFont

parser = argparse.ArgumentParser()
parser.add_argument('--heading-source', required=True)
parser.add_argument('--body-source', required=True)
parser.add_argument('--pages', required=True, type=Path)
parser.add_argument('--critical-only', action='store_true', help='Refresh first-view fonts without rebuilding the complete Unicode ranges.')
args = parser.parse_args()
root = Path(__file__).resolve().parents[1]
output = root / 'theme/assets/fonts/chinese'
output.mkdir(exist_ok=True)
page_text = {}
frequency = collections.Counter()
for page in sorted(args.pages.glob('*.html')):
    source = page.read_text()
    decoded = re.sub(r'\\u([0-9a-fA-F]{4})', lambda m: chr(int(m[1], 16)), source)
    frequency.update(ord(c) for c in decoded if 0x3400 <= ord(c) <= 0x9fff)
    body = source.split('<body', 1)[-1]
    heading = re.search(r'<h1\b[^>]*>(.*?)</h1>', body, re.S)
    header = re.search(r'<header\b.*?</header>', body, re.S)
    paragraphs = re.findall(r'<p\b[^>]*>(.*?)</p>', body[heading.end():heading.end() + 3000], re.S)[:2] if heading else []
    shared = re.search(r'window\.LUXUREAT_SHARED = (.*?);', source)
    cookie = json.loads(shared[1]).get('cookieHtml', '') if shared else ''
    actions = re.findall(r'<a\b[^>]*class="[^"]*lux-home-hero-action[^"]*"[^>]*>(.*?)</a>', body, re.S)
    first_view = (heading[1] if heading else '') + (header[0] if header else '') + ''.join(paragraphs + actions) + cookie
    cookie_actions = ''.join(re.findall(r'<button\b[^>]*>(.*?)</button>', cookie, re.S))
    text = {'heading': (heading[1] if heading else '') + (header[0] if header else '') + ''.join(actions) + cookie_actions, 'body': first_view}
    page_text[page.stem] = {role: {ord(c) for c in html.unescape(re.sub('<[^>]+>', '', value)) if ord(c) > 255} for role, value in text.items()}
    # Keep only glyph coverage from public product cards, never catalogue data.
    if page.stem == 'product':
        catalogue = re.search(r'window\.LUXUREAT_PRODUCT_DATA\s*=\s*', source)
        if catalogue:
            products = json.JSONDecoder().raw_decode(source[catalogue.end():])[0]['products']
            for product in products.values():
                if product.get('category') == 'caviar':
                    page_text['product']['heading'].update(ord(c) for c in product['title'] if ord(c) > 255)
if 'product' in page_text and 'index' in page_text:
    # Preserve coverage of the former index fallback on caviar detail pages.
    page_text['product']['heading'].update(page_text['index']['heading'])
common = [code for code, count in frequency.most_common(2048)]

def unicode_ranges(codes):
    groups = []
    for code in sorted(codes):
        if groups and code == groups[-1][1] + 1:
            groups[-1][1] = code
        else:
            groups.append([code, code])
    return ','.join(f'U+{a:X}' + (f'-{b:X}' if b != a else '') for a, b in groups)

jobs, rules, critical, expected = [], [], {}, {}
for role, source, family, weight in [('heading', args.heading_source, 'KingHwa Old Song Site', 700), ('body', args.body_source, 'LuxurEat ZhiSong Site', 400)]:
    font = TTFont(source)
    cmap = set(font.getBestCmap())
    # Latin uses the existing Spectral face; do not download CJK ranges for ASCII.
    available = {c for c in cmap if c > 255}
    expected[role] = available
    used = set()
    groups = [set(common[i:i + 128]) & available for i in range(0, len(common), 128)]
    used.update(set().union(*groups))
    remaining = sorted(available - used)
    groups += [set(remaining[i:i + 256]) for i in range(0, len(remaining), 256)]
    for index, codes in enumerate(filter(None, groups)):
        if args.critical_only:
            continue
        name = f'{role}-{index:03d}.woff2'
        jobs.append((source, codes, name, role))
        rules.append((family, weight, name, unicode_ranges(codes)))
    for route, characters in page_text.items():
        codes = characters[role]
        name = f'{route}-{role}.woff2'
        critical.setdefault(route, {})[role] = name
        jobs.append((source, codes & available, name, role))

jobs.append((output.parent / 'Spectral-Regular.woff2', set(range(256)) & set(TTFont(output.parent / 'Spectral-Regular.woff2').getBestCmap()), 'latin.woff2', 'latin'))

def build(job):
    source, codes, name, role = job
    font = TTFont(source)
    if role == 'body':
        for record in font['name'].names:
            if record.nameID in (1, 4, 6):
                record.string = 'LuxurEatZhiSongWeb'.encode(record.getEncoding())
    options = subset.Options()
    # Retain site typography, including kerning, ligatures and tabular digits.
    options.layout_features = ['liga', 'locl', 'kern', 'tnum', 'lnum', 'pnum', 'case', 'cpsp'] if role == 'latin' else ['*']
    sub = subset.Subsetter(options)
    sub.populate(unicodes=codes)
    sub.subset(font)
    font.flavor = 'woff2'
    font.save(output / name)
    actual = set(TTFont(output / name).getBestCmap())
    assert codes <= actual, f'Missing glyphs in {name}'
    return (name, (output / name).stat().st_size, unicode_ranges(actual))

with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
    built = list(pool.map(build, jobs))
sizes = {name: size for name, size, coverage in built}
coverage = {name: ranges for name, size, ranges in built if not re.fullmatch(r'(?:heading|body)-\d+\.woff2', name)}
css = []
for family, weight, name, ranges in rules:
    version = hashlib.sha256((output / name).read_bytes()).hexdigest()[:10]
    css.append(f'@font-face{{font-family:"{family}";font-weight:{weight};font-style:normal;font-display:swap;src:url("{name}?v={version}") format("woff2");unicode-range:{ranges}}}')
if args.critical_only:
    existing = json.loads((output / 'manifest.json').read_text())
    existing['critical'].update(critical)
    existing['sizes'].update(sizes)
    existing.setdefault('coverage', {}).update(coverage)
else:
    (output / 'fonts.css').write_text('\n'.join(css) + '\n')
    existing = {'critical': critical, 'sizes': sizes, 'coverage': coverage}
if 'product' in existing['critical'] and 'index' in existing['critical']:
    existing['critical']['product-caviar'] = {'heading': existing['critical']['product']['heading'], 'body': existing['critical']['index']['body']}
(output / 'manifest.json').write_text(json.dumps(existing, indent=2) + '\n')
for role, available in expected.items():
    if args.critical_only:
        continue
    delivered = set()
    for source, codes, name, job_role in jobs:
        if job_role == role and re.fullmatch(role + r'-\d+\.woff2', name):
            assert not delivered & codes, f'Overlapping {role} ranges'
            delivered.update(codes)
    assert delivered == available, f'Incomplete {role} coverage'
print(f'Built and checked {len(sizes)} font files.')
print('First-view inline bytes:', {route: sum(sizes[n] for n in roles.values()) for route, roles in critical.items()})
