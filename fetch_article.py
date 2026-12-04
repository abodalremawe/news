#!/usr/bin/env python3
"""Extract the readable text (paragraphs) of a news article page. Standard library only.
Returns a list of paragraph strings, or None when nothing sensible was found."""
import re, html, urllib.request
from html.parser import HTMLParser

UA = {"User-Agent": "curl/8.0", "Accept-Language": "ar,en;q=0.5"}   # some CDNs refuse browser-like or bot-like agents
VOID = {"br", "img", "hr", "input", "meta", "link", "source", "area", "base", "col", "embed", "param", "track", "wbr"}
# source host -> regex for the class of the container that holds the article body ("main" = the <main> tag)
CONTAINERS = [("skynewsarabia.com", r"sna_content_body"), ("aitnews.com", r"entry-content"),
              ("aljazeera.net", r"wysiwyg"), ("arabhardware.net", r"post-content"),
              ("bbc.com", "main"), ("france24.com", r"t-content--article")]
SKIP_CLS = re.compile(r"related|share|social|newsletter|promo|advert|\bad\b|caption|banner|subscribe|tags|author|comment", re.I)

class P(HTMLParser):
    def __init__(self, cont):
        super().__init__(convert_charrefs=True)
        self.cont, self.depth, self.start = cont, 0, None
        self.skip, self.in_p, self.buf, self.out = [], False, [], []
    def handle_starttag(self, tag, attrs):
        if tag in VOID: return
        cls = dict(attrs).get("class") or ""
        if self.start is None:
            if (self.cont == "main" and tag == "main") or (self.cont != "main" and re.search(self.cont, cls)):
                self.start = self.depth
        self.depth += 1
        if self.start is None: return
        if tag in ("script", "style", "figure", "aside", "nav", "form", "button", "svg", "iframe") or SKIP_CLS.search(cls):
            self.skip.append(self.depth)
        if tag == "p" and not self.skip:
            self.in_p, self.buf = True, []
    def handle_endtag(self, tag):
        if tag in VOID: return
        if self.skip and self.skip[-1] == self.depth: self.skip.pop()
        if tag == "p" and self.in_p:
            t = re.sub(r"\s+", " ", "".join(self.buf)).strip()
            if t: self.out.append(t)
            self.in_p = False
        self.depth -= 1
        if self.start is not None and self.depth <= self.start: self.start = -1 if False else None; self.done = True
    def handle_data(self, d):
        if self.in_p and not self.skip: self.buf.append(d)

def extract(link):
    host = re.sub(r"^https?://(www\.)?", "", link).split("/")[0]
    cont = next((c for h, c in CONTAINERS if host.endswith(h)), None)
    if not cont: return None
    ua = {"User-Agent": "Mozilla/5.0 (compatible; ArabicNewsApp/1.0)", "Accept-Language": "ar,en;q=0.5"} if host.endswith("skynewsarabia.com") else UA
    req = urllib.request.Request(link, headers=ua)
    h = urllib.request.urlopen(req, timeout=20).read(1500000).decode("utf-8", "replace")
    p = P(cont); p.feed(h)
    paras = [t for t in p.out if len(t) > 25 and not re.search(r"^(اقرأ أيضا|اقرأ أيضاً|المزيد|شاهد|للمزيد|تابعونا|The post)", t)]
    return paras if sum(map(len, paras)) > 250 else None

if __name__ == "__main__":
    import sys, json
    for l in sys.argv[1:]:
        r = extract(l); print(l[:70], "->", None if r is None else (len(r), sum(map(len, r)))); 
        if r: print("  FIRST:", r[0][:120]); print("  LAST:", r[-1][:120])
