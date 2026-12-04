#!/usr/bin/env python3
"""Pull Arabic RSS feeds and write news.json. Standard library only."""
import json, re, sys, html, hashlib, urllib.request, xml.etree.ElementTree as ET
from email.utils import parsedate_to_datetime
from datetime import datetime, timezone

UA = {"User-Agent": "Mozilla/5.0 (compatible; ArabicNewsApp/1.0)"}
# (source name, url, default section, filter)  filter: None | ("sport",) | ("not_sport",)
SOURCES = [
    ("الجزيرة نت", "https://www.aljazeera.net/aljazeerarss/a7c186be-1baa-4bd4-9d80-a84db769f779/73d0e1b4-532f-45ef-b7e0-85cd67a2d7c4", "world", None),
    ("بي بي سي عربي", "https://feeds.bbci.co.uk/arabic/rss.xml", "world", None),
    ("فرانس 24", "https://www.france24.com/ar/rss", "world", "not_sport"),
    ("سكاي نيوز عربية", "https://www.skynewsarabia.com/web/rss", "world", "split_sport"),
    ("فرانس 24 رياضة", "https://www.france24.com/ar/%D8%B1%D9%8A%D8%A7%D8%B6%D8%A9/rss", "sports", None),
    ("البوابة التقنية", "https://aitnews.com/feed/", "tech", None),
    ("عرب هاردوير", "https://www.arabhardware.net/feed", "tech", None),
]
AI_WORDS = ["الذكاء الاصطناعي", "ذكاء اصطناعي", "الذكاء الإصطناعي", "تشات جي بي تي", "ChatGPT", "OpenAI", "أوبن إيه آي", "أنثروبيك", "جيميني", "ديب سيك", "DeepSeek", "نموذج لغوي", "روبوت", "Copilot", "كوبايلوت", "Claude", "كلود", "GPT"]
KEEP = 40

def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    return urllib.request.urlopen(req, timeout=25).read()

def clean(t):
    t = html.unescape(re.sub(r"<[^>]+>", " ", t or ""))
    t = re.sub(r"\s+", " ", t).strip()
    t = re.sub(r"^The post .*$", "", t)
    t = re.sub(r"\s*appeared first on .*$", "", t)
    return t.strip()

def find_img(it):
    """Return an image URL from enclosure / media:* / thumbnail / embedded <img>."""
    cands = []
    for e in it.iter():
        tag = e.tag.split("}")[-1].lower()
        if tag in ("enclosure", "content", "thumbnail"):
            u = e.get("url") or (e.text or "").strip()
            t = (e.get("type") or e.get("medium") or "").lower()
            if u and (not t or "image" in t or tag == "thumbnail" or re.search(r"\.(jpe?g|png|webp)", u, re.I)):
                cands.append(u)
    raw = ET.tostring(it, encoding="unicode")
    for m in re.finditer(r'<img[^>]+src=["\']([^"\']+)', html.unescape(raw)):
        cands.append(m.group(1))
    for u in cands:
        u = u.strip()
        if u.startswith("//"):
            u = "https:" + u
        u = re.sub(r"^http://", "https://", u)
        if u.startswith("https://") and not re.search(r"(pixel|spacer|blank|logo|1x1|\.gif)", u, re.I):
            return u
    return ""

def upsize(u):
    u = re.sub(r"/images/v1/(\d{4}/\d{2}/\d{2}/\d+)/\d+/\d+/", r"/images/v1/\1/640/360/", u)
    u = u.replace("/ace/ws/240/", "/ace/ws/480/")
    u = re.sub(r"resize=\d+%2C\d+", "resize=640%2C480", u)
    return u

def og_image(link):
    try:
        h = urllib.request.urlopen(urllib.request.Request(link, headers=UA), timeout=12).read(300000).decode("utf8", "ignore")
        m = re.search(r'<meta[^>]+property=["\']og:image["\'][^>]+content=["\']([^"\']+)', h) or re.search(r'<meta[^>]+content=["\']([^"\']+)["\'][^>]+property=["\']og:image', h)
        if m and "Breaking-News" not in m.group(1):
            u = html.unescape(m.group(1)).strip()
            return upsize(re.sub(r"^http://", "https://", u)) if u.startswith("http") else ""
    except Exception:
        pass
    return ""

def when(s):
    try:
        d = parsedate_to_datetime(s)
        if d.tzinfo is None:
            d = d.replace(tzinfo=timezone.utc)
        return d.astimezone(timezone.utc)
    except Exception:
        return None

def main():
    items, status = {}, []
    for name, url, sec, flt in SOURCES:
        try:
            root = ET.fromstring(fetch(url))
            n = 0
            for it in root.iter("item"):
                title = clean(it.findtext("title"))
                link = (it.findtext("link") or "").strip()
                d = when(it.findtext("pubDate"))
                if not title or not link or not d:
                    continue
                cats = " ".join(clean(c.text) for c in it.findall("category"))
                is_sport = "/sport" in link or "رياضة" in cats
                s = sec
                if flt == "not_sport" and is_sport:
                    continue
                if flt == "split_sport" and is_sport:
                    s = "sports"
                desc = clean(it.findtext("description"))[:220]
                text = title + " " + cats + " " + desc
                if s in ("tech", "world") and any(w.lower() in text.lower() for w in AI_WORDS) and s == "tech":
                    s = "ai"
                key = hashlib.md5(link.encode()).hexdigest()[:12]
                items[key] = {"id": key, "sec": s, "title": title, "summary": desc, "link": link,
                              "image": upsize(find_img(it)), "source": name, "time": d.strftime("%Y-%m-%dT%H:%M:%SZ")}
                n += 1
            status.append({"source": name, "ok": True, "n": n})
        except Exception as e:
            status.append({"source": name, "ok": False, "err": type(e).__name__})
    if not any(s["ok"] for s in status):
        print("all feeds failed", status); sys.exit(1)
    out, per = [], {}
    for it in sorted(items.values(), key=lambda x: x["time"], reverse=True):
        per[it["sec"]] = per.get(it["sec"], 0) + 1
        if per[it["sec"]] <= KEEP:
            out.append(it)
    # keep old items if a section came back thin
    try:
        old = json.load(open("news.json", encoding="utf-8"))
        have = {i["id"] for i in out}
        for i in old.get("items", []):
            if i["id"] not in have and per.get(i["sec"], 0) < KEEP:
                out.append(i); per[i["sec"]] = per.get(i["sec"], 0) + 1
        out.sort(key=lambda x: x["time"], reverse=True)
    except Exception:
        old = {}
    prev = {i["id"]: i for i in old.get("items", [])} if old else {}
    budget = 20
    for it in out:
        if it.get("image"):
            continue
        p = prev.get(it["id"])
        if p is not None and "image" in p:
            it["image"] = p["image"]  # already tried before
            continue
        if budget > 0:
            budget -= 1
            it["image"] = og_image(it["link"])
        else:
            it.pop("image", None)  # try again next run
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    # matches: refresh at most every 15 min; keep the previous list if the source fails
    matches, matches_at = old.get("matches", []), old.get("matches_at")
    try:
        mage = (datetime.now(timezone.utc) - datetime.strptime(matches_at, "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)).total_seconds()
    except Exception:
        mage = 10 ** 9
    if mage > 15 * 60:
        try:
            import fetch_matches
            nm = fetch_matches.build(matches)
            if nm:
                matches, matches_at = nm, now
                print("matches", len(nm))
            else:
                print("matches: source returned nothing, kept previous")
        except Exception as e:
            print("matches failed:", e)
    # full article text for the in-app reader: articles.json {id: {"p": [paragraphs], "n": tries}}; only new items are fetched
    try:
        import fetch_article
        try: arts = json.load(open("articles.json", encoding="utf-8"))
        except Exception: arts = {}
        ids = {i["id"] for i in out}
        arts = {k: v for k, v in arts.items() if k in ids}
        abudget = int(__import__("os").environ.get("ART_BUDGET", "15"))
        for it in out:
            a = arts.get(it["id"])
            if a and (a.get("p") or a.get("n", 0) >= 4): continue
            if abudget <= 0: break
            abudget -= 1; __import__("time").sleep(1)
            try: ps = fetch_article.extract(it["link"])
            except Exception: ps = None
            arts[it["id"]] = {"p": ps or [], "n": (a or {}).get("n", 0) + (0 if ps else 1)}
        new_txt = json.dumps(arts, ensure_ascii=False, separators=(",", ":"))
        try: old_txt = open("articles.json", encoding="utf-8").read()
        except Exception: old_txt = ""
        if new_txt != old_txt:
            open("articles.json", "w", encoding="utf-8").write(new_txt)
            print("articles", sum(1 for v in arts.values() if v["p"]), "with text of", len(arts))
    except Exception as e:
        print("articles failed:", e)
    data = {"generated_at": now, "feeds": status, "items": out, "matches": matches, "matches_at": matches_at}
    # skip rewrite if nothing changed and heartbeat is recent
    try:
        same = old.get("items") == out and old.get("matches") == matches
        age = (datetime.now(timezone.utc) - datetime.strptime(old["generated_at"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)).total_seconds()
        if same and age < 25 * 60:
            print("no change"); return
    except Exception:
        pass
    json.dump(data, open("news.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print("wrote", len(out), "items", status)

main()
