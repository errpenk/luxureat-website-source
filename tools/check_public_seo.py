"""Read-only deployment check, run manually with Python 3 and curl.

    python3 tools/check_public_seo.py / /en/ > /tmp/seo-before.json
    python3 tools/check_public_seo.py --baseline /tmp/seo-before.json

Supply canonical paths, never a full URL. Do not commit the local report.
Each requested page must be in the public sitemap. No redirects or retries.
An intentional SEO edit needs a new baseline after editorial verification.
"""
import argparse
import hashlib
from html.parser import HTMLParser
import json
from pathlib import Path
import re
import subprocess
import sys
import tempfile
import time
from urllib.parse import urlsplit
from xml.etree import ElementTree

ORIGIN = "https://luxureat.cn"


def public_path(path):
    parsed = urlsplit(path)
    if not path.startswith("/") or path.startswith("//") or parsed.path != path or ".." in path.split("/"):
        raise ValueError(f"Expected a canonical path, got {path!r}")
    return path


def fetch(path):
    url = ORIGIN + public_path(path)
    with tempfile.TemporaryDirectory() as tmp:
        body, headers = Path(tmp) / "body", Path(tmp) / "headers"
        stats = subprocess.check_output([
            "curl", "--disable", "--globoff", "--silent", "--show-error", "--compressed",
            "--max-time", "25", "--dump-header", str(headers), "--output", str(body),
            "--write-out", "%{http_code} %{time_starttransfer}", url,
        ], text=True)
        status, elapsed = stats.split()
        print(f"{status} {elapsed}s {path}", file=sys.stderr, flush=True)
        if status != "200":
            raise ValueError(f"HTTP {status} at {path}")
        return body.read_bytes(), headers.read_text(encoding="latin1"), float(elapsed)


def sitemap(xml):
    pages = {}
    for entry in ElementTree.fromstring(xml).findall("{*}url"):
        url = entry.findtext("{*}loc", "")
        if not url.startswith(ORIGIN + "/") or url in pages:
            raise ValueError(f"Invalid or duplicate sitemap URL {url}")
        peers = [(e.get("hreflang"), e.get("href")) for e in entry.findall("{*}link")
                 if e.get("rel") == "alternate"]
        if len(peers) != len(dict(peers)):
            raise ValueError(f"Repeated language at {url}")
        pages[url] = dict(peers)
    if not pages:
        raise ValueError("Empty sitemap")
    for url, peers in pages.items():
        own = [lang for lang, link in peers.items() if link == url and lang]
        if not own:
            raise ValueError(f"Missing self alternate at {url}")
        for peer in peers.values():
            if any(pages.get(peer, {}).get(lang) != url for lang in own):
                raise ValueError(f"Missing reciprocal alternate at {url}")
    return pages


class Head(HTMLParser):
    def __init__(self):
        super().__init__()
        self.fields = {"canonical": [], "alternate": [], "robots": [], "description": [], "title": []}
        self.title = False

    def handle_starttag(self, tag, attrs):
        values = dict(attrs)
        if tag == "title":
            self.title = True
        if tag == "link":
            rel = (values.get("rel") or "").lower().split()
            if "canonical" in rel:
                self.fields["canonical"].append(values.get("href"))
            if "alternate" in rel and values.get("hreflang"):
                self.fields["alternate"].append([values["hreflang"], values.get("href")])
        if tag == "meta":
            name = (values.get("name") or "").lower()
            content = values.get("content") or ""
            if name in ("robots", "googlebot", "bingbot", "baiduspider"):
                self.fields["robots"].append([name, content])
            if name == "description":
                self.fields["description"].append(content)

    def handle_data(self, data):
        if self.title:
            self.fields["title"].append(data)

    def handle_endtag(self, tag):
        if tag == "title":
            self.title = False


def inspect(path, peers, body, headers):
    parser = Head()
    parser.feed(body.decode("utf-8").partition("</head>")[0])
    parser.close()
    fields = parser.fields
    policies = [v for _, v in fields["robots"]] + re.findall(r"^x-robots-tag:(.*)$", headers, re.I | re.M)
    if any(re.search(r"\b(noindex|none)\b", rule, re.I) for rule in policies):
        raise ValueError(f"Indexing blocked at {path}")
    if fields["canonical"] != [ORIGIN + path] or not "".join(fields["title"]).strip():
        raise ValueError(f"Missing title or wrong canonical at {path}")
    alts = fields["alternate"]
    if len(alts) != len(dict(alts)) or any(dict(alts).get(k) != v for k, v in peers.items()):
        raise ValueError(f"Incorrect hreflang at {path}")
    return {k: hashlib.sha256(json.dumps(v, ensure_ascii=False).encode()).hexdigest()
            for k, v in fields.items()}


def check(paths, baseline=None):
    if not paths or len(paths) != len(set(paths)):
        raise ValueError("Provide at least one path without duplicates")
    for path in paths:
        public_path(path)
    if baseline is not None and set(paths) != set(baseline["pages"]):
        raise ValueError("Different page selection from baseline")
    xml, _, _ = fetch("/sitemap.xml")
    pages = sitemap(xml)
    report = {"sitemap_urls": len(pages), "pages": {}}
    for path in paths:
        if ORIGIN + path not in pages:
            raise ValueError(f"Missing from sitemap: {path}")
        time.sleep(4)
        body, headers, elapsed = fetch(path)
        fields = inspect(path, pages[ORIGIN + path], body, headers)
        if baseline is not None:
            old = baseline["pages"][path]["fields"]
            diff = [k for k in fields if fields[k] != old.get(k)]
            if diff:
                raise ValueError(f"SEO fields changed at {path}: {diff}")
        report["pages"][path] = {"ttfb_seconds": elapsed, "fields": fields}
    return report


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    cli.add_argument("paths", nargs="*")
    cli.add_argument("--baseline", type=Path)
    args = cli.parse_args()
    try:
        previous = json.loads(args.baseline.read_text()) if args.baseline else None
        paths = args.paths or (list(previous["pages"]) if previous else ["/", "/en/"])
        print(json.dumps(check(paths, previous), indent=2))
    except (OSError, ValueError, KeyError, ElementTree.ParseError, subprocess.CalledProcessError) as error:
        sys.exit(f"Stopped: {error}")
