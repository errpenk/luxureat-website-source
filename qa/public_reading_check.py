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

products = [u for u, t in pages if '/product/' in u]
def product_evidence(url):
    html = BeautifulSoup(get(url), 'html.parser')
    return url, [a['href'] for a in html.select('main .lux-reader-article-links a[href]')]
with ThreadPoolExecutor(3) as pool:
    records = dict(pool.map(product_evidence, products))
destinations = sorted({urljoin(u, h) for u, hrefs in records.items() for h in hrefs if re.fullmatch(r'/(?:en/)?(?:blog|recipe)/[a-z0-9-]+/', urlsplit(urljoin(u,h)).path) and urlsplit(urljoin(u,h)).netloc == 'luxureat.cn'})
def target_evidence(url):
    page = BeautifulSoup(get(url), 'html.parser')
    canonical = page.select_one('link[rel="canonical"]')
    return url, dict(canonical=canonical['href'] if canonical else None, heading=bool(page.select_one('main h1')))
with ThreadPoolExecutor(3) as pool:
    targets = dict(pool.map(target_evidence, destinations))
with open('result-links.json','w') as f:
    json.dump(dict(products=records, targets=targets), f)
print('Product pages',len(records),'unique readable detail pages',len(targets))
