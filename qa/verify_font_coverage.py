"""Check real WOFF2 cmaps with fontTools, rather than only text manifests."""
from pathlib import Path
from fontTools.ttLib import TTFont
import re
root=Path(__file__).resolve().parents[1]
def chinese(text):
    return set(map(ord,re.findall(r'[\u3000-\u303f\u3400-\u4dbf\u4e00-\u9fff\uf900-\ufaff\uff00-\uffef]',text)))
def check(name, required):
    cmap=TTFont(root/'assets/fonts'/name).getBestCmap()
    missing=required-set(cmap)
    assert not missing, f'{name}: '+''.join(map(chr,sorted(missing)))
files=list((root/'zh').glob('*.html'))+list((root/'assets/data').glob('*.js'))+list((root/'assets/js').glob('*.js'))+[root/'site.config.mjs']
required=chinese(''.join(p.read_text() for p in files))
for name in ['KingHwaOldSong-site.woff2','LuxurEatZhiSong-site.woff2']:
    check(name,required)
core=(root/'assets/js/core.js').read_text()
nav=core[core.index('const luxNavigation'):core.index('const luxHeader')]
home=(root/'zh/index.html').read_text().split('<body',1)[1]
required=chinese(re.sub(r'<[^>]+>','',home)+nav)
for name in ['KingHwaOldSong-home-complete.woff2','LuxurEatZhiSong-home-complete.woff2']:
    check(name,required)
print('Both real site fonts cover every Chinese source character; homepage fonts cover all home text and all navigation labels.')
