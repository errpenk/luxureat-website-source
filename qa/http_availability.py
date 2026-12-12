from concurrent.futures import ThreadPoolExecutor
from collections import Counter
import requests, json, time, threading, re, os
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
        row=dict(path=urlsplit(url).path,status=r.status_code,seconds=round(time.monotonic()-start,2),bytes=len(r.content),headers=headers)
        if r.status_code>=400:
            row['markers']=[k for k in body_markers if k.lower() in s.lower()]
            row['generic_error_text']=re.sub(r'\s+',' ',unescape(re.sub(r'<[^>]+>',' ',s))).strip()[:450] if len(s)<4500 and not re.search(r'(?:password|secret|token|/home/|/var/|stack trace|SQLSTATE|authorization)',s,re.I) else ''
        else: row['complete']=('</html>' in s.lower() and bool(re.search(r'<h1\b',s,re.I))) if '/robots.txt' not in url else bool('User-agent:' in s)
        return row
    except requests.RequestException as e: return dict(path=urlsplit(url).path,status=0,error=type(e).__name__)
out=[]
for workers,urls in [(1,sample[:4]+[base+'/robots.txt']),(4,sample+[base+'/robots.txt']),(1,sample[-2:])]:
    local=threading.local()
    with ThreadPoolExecutor(workers) as pool: rows=list(pool.map(check,urls))
    out.append(dict(workers=workers,rows=rows));print(workers,Counter(r['status'] for r in rows),[r for r in rows if r['status']>=400][:2],flush=True)
    time.sleep(2)
json.dump(out,open('result-availability.json','w'))
