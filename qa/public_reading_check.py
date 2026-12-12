from concurrent.futures import ThreadPoolExecutor
from urllib.parse import urljoin, urlsplit
from xml.etree import ElementTree as ET
import json
import re
import threading
import time
import requests
from bs4 import BeautifulSoup
from playwright.sync_api import sync_playwright

base = 'https://luxureat.cn'
sessions = threading.local()

def get(url):
    if not hasattr(sessions, 'client'):
        sessions.client = requests.Session()
        sessions.client.headers['User-Agent'] = 'LuxurEatSiteAudit/1.0 (+https://luxureat.cn/)'
    for attempt in range(4):
        response = sessions.client.get(url, timeout=(9, 20))
        if response.status_code < 500:
            break
        title = BeautifulSoup(response.content[:10000], 'html.parser').title
        if attempt == 0:
            print('Transient response', response.status_code, urlsplit(url).path, str(title)[:150], response.headers.get('server'), flush=True)
        sessions.client.close()
        if attempt < 3:
            time.sleep(2 ** attempt)
    response.raise_for_status()
    return response.content

tree = ET.fromstring(get(base + '/sitemap.xml'))
pages = [(e.findtext('{*}loc'), e.findtext('{*}lastmod')) for e in tree.findall('{*}url')]
pages = [(u, t) for u, t in pages if u and urlsplit(u).netloc == 'luxureat.cn' and re.fullmatch(r'/(?:en/)?(?:blog|news|product)/[\w-]+/', urlsplit(u).path)]

def check(row):
    url, lastmod = row
    try:
        page = BeautifulSoup(get(url), 'html.parser')
        nodes = []
        for script in page.select('script[type="application/ld+json"]'):
            graph = json.loads(script.string)
            nodes.extend(graph.get('@graph', [graph]))
        info = next((node for node in nodes if node.get('@id') == url + '#webpage'), {})
        crumb = next((node for node in nodes if node.get('@type') == 'BreadcrumbList'), {})
        links = [urljoin(url, a['href']) for a in page.select('main .lux-reader-article-links a[href]')]
        items = crumb.get('itemListElement') or [{}]
        return dict(url=url, lastmod=lastmod, name=info.get('name'), modified=info.get('dateModified'), published=info.get('datePublished'), breadcrumb=items[-1].get('name'), links=links)
    except Exception as error:
        return dict(url=url, error=str(error))

with ThreadPoolExecutor(3) as pool:
    result = list(pool.map(check, pages))
with open('result-pages.json', 'w') as f:
    json.dump(result, f, ensure_ascii=False)
print('Read', len(result), 'pages', sum('error' in row for row in result), 'errors')

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    tests = []
    for mobile in [False, True]:
        try:
            candidate = next(row for row in result if row.get('links') and ('/en/' in row['url']) == mobile and any(re.search(r'/blog/[a-z0-9-]+/$', u) for u in row['links']))
            target = next(u for u in candidate['links'] if re.search(r'/blog/[a-z0-9-]+/$', u))
            ctx = browser.new_context(viewport={'width': 390 if mobile else 1280, 'height': 844}, is_mobile=mobile, has_touch=mobile, reduced_motion='reduce')
            p = ctx.new_page()
            p.goto(candidate['url'], wait_until='domcontentloaded')
            link = p.locator('main .lux-reader-article-links a').filter(visible=True)
            index = next(i for i, href in enumerate(link.evaluate_all('(links)=>links.map(a=>a.href)')) if href == target)
            a = link.nth(index)
            a.evaluate("a=>a.scrollIntoView({block:'center',behavior:'instant'})")
            before = a.bounding_box()['y']
            a.click()
            reader = p.locator('.lux-reader:visible')
            reader.locator('#lux-reader-title').wait_for(timeout=30000)
            reader.locator('button[data-reader-close]').click()
            p.wait_for_url(candidate['url'], timeout=25000)
            p.wait_for_function('(args)=>Array.from(document.querySelectorAll("main .lux-reader-article-links a")).some(a=>a.href===args.url && Math.abs(a.getBoundingClientRect().top-args.offset)<12)',arg={'url':target,'offset':before},timeout=15000)
            tests.append(dict(mobile=mobile, page=candidate['url'], target=target, before=before, after=a.bounding_box()['y']))
            ctx.close()
        except Exception as e:
            tests.append(dict(mobile=mobile,error=str(e)))
    print(tests)
    with open('result-browser.json','w') as f:
        json.dump(tests,f)

if any('error' in row for row in result + tests):
    raise SystemExit(1)
