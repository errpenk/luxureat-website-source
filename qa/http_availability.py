from concurrent.futures import ThreadPoolExecutor
from collections import Counter
import requests, json, time, threading, re, hashlib
from datetime import datetime, timezone
from html import unescape
from urllib.parse import urlsplit
from xml.etree import ElementTree as ET

base = 'https://luxureat.cn'
old = json.load(open('previous/result-pages.json'))
failed = [row['url'] for row in old if 'error' in row and urlsplit(row['url']).netloc=='luxureat.cn']
sample = [failed[int(i*(len(failed)-1)/8)] for i in range(9)]
body_markers = ['critical error','Allowed memory size','Maximum execution time','Fatal error','Internal Server Error','mod_security','Resource Limit','WP Super Cache','End of script output','Too Many Requests','FastCGI','CloudLinux','WordPress','Imunify','LiteSpeed','Apache','nginx','PHP','temporarily unavailable']
def check(url):
    if not hasattr(local,'session'):
        local.session=requests.Session()
    start=time.monotonic()
    try:
        r=local.session.get(url,timeout=(8,18))
        s=r.text
        headers={k:r.headers[k][:180] for k in ['Server','Retry-After','Content-Type','Content-Encoding','X-Request-ID','X-Cache','X-Powered-By','Cache-Control'] if k in r.headers}
        row=dict(at=datetime.now(timezone.utc).isoformat(),path=urlsplit(url).path,status=r.status_code,seconds=round(time.monotonic()-start,2),bytes=len(r.content),headers=headers)
        if r.status_code>=400:
            row['markers']=[k for k in body_markers if k.lower() in s.lower()]
            row['body_sha256']=hashlib.sha256(r.content).hexdigest()
        else: row['complete']=('</html>' in s.lower() and bool(re.search(r'<h1\b',s,re.I))) if '/robots.txt' not in url else bool('User-agent:' in s)
        return row
    except requests.RequestException as e: return dict(path=urlsplit(url).path,status=0,error=type(e).__name__)
sitemap=requests.get(base+'/sitemap.xml',timeout=15)
sitemap.raise_for_status()
urls=[e.text for e in ET.fromstring(sitemap.content).findall('{*}url/{*}loc') if urlsplit(e.text).netloc=='luxureat.cn']
urls=list(dict.fromkeys(failed+urls))
local=threading.local()
out=[]
with ThreadPoolExecutor(4) as pool:
    for position in range(0,len(urls),16):
        rows=list(pool.map(check,urls[position:position+16]))
        out.extend(rows)
        if sum(r['status']!=200 for r in rows)>=5:
            print('Paused after repeated failures in this batch',flush=True)
            break
json.dump(out,open('result-availability.json','w'))
print('Pages checked',len(out),'sitemap count',len(urls),'HTTP',dict(Counter(r['status'] for r in out)),flush=True)
