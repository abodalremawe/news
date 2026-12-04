#!/usr/bin/env python3
"""Scrape today's and this week's football fixtures (Arabic) from filgoal.com into matches.json.
Only data printed on the source page is used. A missing channel stays null (shown as unknown in the app)."""
import json, re, html, sys, time, urllib.request
from datetime import datetime, timedelta, timezone
from zoneinfo import ZoneInfo

UA = {"User-Agent": "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36",
      "Accept-Language": "ar,en;q=0.8"}
SRC_TZ = ZoneInfo("Africa/Cairo")  # filgoal prints kickoff in Cairo time (verified against UTC kickoff of a Premier League match)
DAYS = 8
BACK = 2            # re-read the last days too, so final scores get captured
KEEP_DAYS = 30      # finished matches older than the window are kept this long
BASE = "https://www.filgoal.com/matches?date="

def fetch(url):
    req = urllib.request.Request(url, headers=UA)
    return urllib.request.urlopen(req, timeout=25).read().decode("utf-8", "replace")

def clean(t):
    return re.sub(r"\s+", " ", html.unescape(re.sub(r"<[^>]+>", " ", t or ""))).strip()

def parse_day(page, date_s):
    i = page.find('id="match-list-viewer"')
    seg = page[i:] if i >= 0 else ""
    out = []
    for blk in re.split(r'<div class="mc-block"', seg)[1:]:
        m = re.search(r"<h6[^>]*>\s*<span>([^<]+)</span>", blk)
        comp = clean(m.group(1)) if m else ""
        for card in re.split(r'<div class="cin_cntnr">', blk)[1:]:
            link = re.search(r'<a href="(/matches/(\d+)/[^"]*)"', card)
            f = re.search(r'<div class="f">(.*?)</div>', card, re.S)
            s = re.search(r'<div class="s">(.*?)</div>', card, re.S)
            mid = re.search(r'<div class="m">(.*?)</div>', card, re.S)
            if not (link and f and s):
                continue
            def team(x):
                nm = re.search(r"<strong>(.*?)</strong>", x, re.S)
                lg = re.search(r'<img[^>]*src="([^"]+)"', x)
                sc = re.search(r"<b>\s*<text>(.*?)</text>", x, re.S)
                logo = lg.group(1) if lg else ""
                if logo.startswith("//"): logo = "https:" + logo
                score = clean(sc.group(1)) if sc else ""
                return clean(nm.group(1)) if nm else "", logo, score
            hn, hl, hs = team(f.group(1)); an, al, as_ = team(s.group(1))
            status = clean(re.search(r'class="status[^"]*">(.*?)</span>', mid.group(1), re.S).group(1)) if mid and re.search(r'class="status', mid.group(1)) else ""
            aux = re.search(r'<div class="match-aux">(.*?)</div>', card, re.S)
            stadium = channel = dt = ""
            if aux:
                for sp in re.findall(r"<span>(.*?)</span>", aux.group(1), re.S):
                    txt = clean(sp)
                    if "fb_field" in sp: stadium = txt
                    elif "fb_screen" in sp: channel = txt
                    elif "fb_calendar" in sp: dt = txt
            kick = None
            mm = re.search(r"(\d{2})-(\d{2})-(\d{4})\s*-\s*(\d{1,2}):(\d{2})", dt)
            if mm:
                d, mo, y, hh, mi = map(int, mm.groups())
                kick = datetime(y, mo, d, hh, mi, tzinfo=SRC_TZ).astimezone(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            out.append({"id": link.group(2), "comp": comp, "home": hn, "away": an, "homeLogo": hl, "awayLogo": al,
                        "homeScore": hs, "awayScore": as_, "status": status, "stadium": stadium,
                        "channel": channel or None, "kickoff": kick})
    return out

NON_FOOTBALL = re.compile(r"كرة\s*(الطائرة|طائرة|السلة|اليد)|كرة السلة|كرة اليد")
DETAIL_BUDGET = 40

def logo_id(u):
    m = re.search(r"/Team/\w+/(\d+)\.", u or "")
    return m.group(1) if m else ""

def detail_occasion(mid):
    """Competition + stage as printed in the match page heading, e.g. 'دوري أبطال أوروبا - مرحلة الدوري'."""
    h = fetch("https://www.filgoal.com/matches/" + mid)
    m = re.search(r"<title>(.*?)</title>", h, re.S)
    m = re.search(r"في بطولة (.+)$", clean(m.group(1))) if m else None
    return m.group(1).strip() if m else ""

# --- Jordanian Pro League: filgoal does not list it, so it comes from 365scores' public JSON ---
J_API = "https://webws.365scores.com/web/games/%s/?appTypeId=5&langId=1&timezoneName=UTC&userCountryId=6&competitions=565&showOdds=false"
J_NAMES = {8276: "الفيصلي", 8275: "الوحدات", 8281: "الرمثا", 8277: "شباب الأردن", 8283: "الجزيرة",
           8285: "الحسين إربد", 15387: "السلط", 8282: "العربي", 76783: "دوقرة", 8279: "البقعة"}
J_COMP = "الدوري الأردني للمحترفين"

def jordan(now_utc):
    out = []
    for kind in ("results", "fixtures"):
        req = urllib.request.Request(J_API % kind, headers=UA)
        d = json.loads(urllib.request.urlopen(req, timeout=25).read().decode("utf-8"))
        for g in d.get("games", []):
            h, a = g["homeCompetitor"], g["awayCompetitor"]
            if h["id"] not in J_NAMES or a["id"] not in J_NAMES:
                print("jordan: unknown team, skipped", h["name"], a["name"], file=sys.stderr); continue
            k = datetime.fromisoformat(g["startTime"]).astimezone(timezone.utc)
            if k < now_utc - timedelta(days=KEEP_DAYS) or k > now_utc + timedelta(days=DAYS):
                continue
            hs, as_ = h.get("score", -1), a.get("score", -1)
            has = g.get("statusGroup") in (3, 4) and hs >= 0 and as_ >= 0
            out.append({"i": "j%d" % g["id"], "c": J_COMP, "o": J_COMP, "h": J_NAMES[h["id"]], "a": J_NAMES[a["id"]],
                        "hl": "", "al": "", "hs": str(int(hs)) if has else "", "as": str(int(as_)) if has else "",
                        "s": "", "st": "", "ch": None, "k": k.strftime("%Y-%m-%dT%H:%M:%SZ")})
    return out

def build(prev):
    """prev: list of previously stored (compact) matches. Returns the new compact list or None if the source failed."""
    prev_by = {p["i"]: p for p in (prev or [])}
    today = datetime.now(SRC_TZ).date()
    seen, rows, ok_days = set(), [], 0
    for k in range(-BACK, DAYS):
        d = (today + timedelta(days=k)).isoformat()
        try:
            for mt in parse_day(fetch(BASE + d), d):
                if mt["id"] in seen or not mt["kickoff"] or NON_FOOTBALL.search(mt["comp"]):
                    continue
                seen.add(mt["id"]); rows.append(mt)
            ok_days += 1
        except Exception as e:
            print("matches day failed", d, e, file=sys.stderr)
        time.sleep(0.4)
    if ok_days == 0 or not rows:
        return None
    now_utc = datetime.now(timezone.utc)
    budget = DETAIL_BUDGET
    out = []
    for mt in sorted(rows, key=lambda m: m["kickoff"]):
        p = prev_by.get(mt["id"], {})
        occ = p.get("o") or ""
        if not occ and budget > 0:
            budget -= 1
            try: occ = detail_occasion(mt["id"])
            except Exception: occ = ""
            time.sleep(0.3)
        out.append({"i": mt["id"], "c": mt["comp"], "o": occ or mt["comp"], "h": mt["home"], "a": mt["away"],
                    "hl": logo_id(mt["homeLogo"]), "al": logo_id(mt["awayLogo"]),
                    "hs": mt["homeScore"], "as": mt["awayScore"], "s": mt["status"], "st": mt["stadium"],
                    "ch": mt["channel"], "k": mt["kickoff"]})
    try:
        jm = jordan(now_utc)
        have = {m["i"] for m in out}
        out += [m for m in jm if m["i"] not in have]
        print("jordan matches", len(jm), file=sys.stderr)
    except Exception as e:
        print("jordan failed, keeping previous ones", e, file=sys.stderr)
        out += [p for p in (prev or []) if str(p["i"]).startswith("j")]
    # keep older finished matches (history) so results stay findable
    win_start = (now_utc - timedelta(days=BACK + 1)).strftime("%Y-%m-%dT%H:%M:%SZ")
    cut = (now_utc - timedelta(days=KEEP_DAYS)).strftime("%Y-%m-%dT%H:%M:%SZ")
    have = {m["i"] for m in out}
    out += [p for p in (prev or []) if p["i"] not in have and cut <= p["k"] < win_start]
    out.sort(key=lambda m: m["k"])
    return out

if __name__ == "__main__":
    r = build([])
    json.dump(r, open("matches_test.json", "w", encoding="utf-8"), ensure_ascii=False)
    print(len(r or []))
