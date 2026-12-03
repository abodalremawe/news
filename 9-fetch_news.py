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
    return re.sub(r"\s+", " ", t).strip()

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
                              "source": name, "time": d.strftime("%Y-%m-%dT%H:%M:%SZ")}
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
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    data = {"generated_at": now, "feeds": status, "items": out}
    # skip rewrite if nothing changed and heartbeat is recent
    try:
        same = old.get("items") == out
        age = (datetime.now(timezone.utc) - datetime.strptime(old["generated_at"], "%Y-%m-%dT%H:%M:%SZ").replace(tzinfo=timezone.utc)).total_seconds()
        if same and age < 25 * 60:
            print("no change"); return
    except Exception:
        pass
    json.dump(data, open("news.json", "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print("wrote", len(out), "items", status)

main()
