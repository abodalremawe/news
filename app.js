(function () {
  var SECS = [["all", "الكل"], ["ai", "ذكاء اصطناعي"], ["sports", "رياضة"], ["tech", "تقنية"], ["world", "العالم"]];
  var LABEL = { ai: "ذكاء اصطناعي", sports: "رياضة", tech: "تقنية", world: "العالم" };
  var MF = [["all", "كل المباريات"], ["arab", "عربية"], ["eu", "أوروبية"], ["nat", "منتخبات"], ["other", "أخرى"]];
  var LOGO = "https://semedia.filgoal.com/Photos/Team/Medium/";
  var POLL_MS = 60000, FRESH_MIN = 60;
  var nf = new Intl.NumberFormat("ar-EG");
  var cur = "all", view = "news", mday = 0, mfilt = "all", data = null, fetchOk = false, lastOk = 0, loaded = false;
  var seen = {}; try { seen = JSON.parse(localStorage.getItem("seen") || "{}"); } catch (e) {}
  var firstRun = Object.keys(seen).length === 0;
  var $ = function (id) { return document.getElementById(id); };
  function esc(t) { var d = document.createElement("div"); d.textContent = t == null ? "" : String(t); return d.innerHTML; }

  function ago(iso) {
    var m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (m < 1) return "الآن";
    if (m < 60) return "قبل " + nf.format(m) + (m <= 10 ? " دقائق" : " دقيقة");
    var h = Math.floor(m / 60);
    if (h < 24) return "قبل " + nf.format(h) + (h === 1 ? " ساعة" : h === 2 ? " ساعتين" : h <= 10 ? " ساعات" : " ساعة");
    var d = Math.floor(h / 24);
    return "قبل " + nf.format(d) + (d === 1 ? " يوم" : d === 2 ? " يومين" : d <= 10 ? " أيام" : " يوماً");
  }
  function chips(el, list, curKey, fn, cls) {
    el.innerHTML = "";
    list.forEach(function (s) {
      var b = document.createElement("button");
      b.className = "chip" + (cls ? " " + cls : "") + (s[0] === curKey ? " on" : "");
      b.innerHTML = esc(s[1]) + (s[2] ? '<span class="d">' + esc(s[2]) + "</span>" : "");
      b.onclick = function () { fn(s[0]); };
      el.appendChild(b);
    });
  }
  function tabs() { chips($("tabs"), SECS, cur, function (k) { cur = k; tabs(); render(); }); }

  /* ---------- news ---------- */
  function skeleton(n) { var s = ""; for (var i = 0; i < n; i++) s += '<div class="sk"></div>'; return s; }
  function render() {
    if (!data) { $("list").innerHTML = loaded ? '<div class="empty">لا توجد أخبار بعد</div>' : skeleton(5); return; }
    var its = data.items.filter(function (i) { return cur === "all" || i.sec === cur || (cur === "tech" && i.sec === "ai"); });
    if (!its.length) { $("list").innerHTML = '<div class="empty">لا توجد أخبار في هذا القسم الآن</div>'; return; }
    $("list").innerHTML = its.map(function (i, n) {
      var img = i.image ? '<div class="thumb"><img loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="' + esc(i.image) + '"></div>' : "";
      return '<a class="card" data-id="' + esc(i.id) + '" style="--i:' + Math.min(n, 12) + '" href="' + esc(i.link) + '"><div class="body"><div class="meta"><span class="tag">' + (LABEL[i.sec] || "") + '</span><span>' + ago(i.time) + '</span>' + (i._new ? '<span class="new">جديد</span>' : "") + '</div><div class="h">' + esc(i.title) + '</div>' + (i.summary ? '<div class="p">' + esc(i.summary) + '</div>' : "") + '<div class="src">' + esc(i.source) + '</div></div>' + img + '</a>';
    }).join("");
    Array.prototype.forEach.call($("list").querySelectorAll(".thumb img"), function (im) {
      im.addEventListener("load", function () { im.className = "ld"; });
      if (im.complete && im.naturalWidth) im.className = "ld";
      im.addEventListener("error", function () { var t = im.parentNode; if (t && t.parentNode) t.parentNode.removeChild(t); });
    });
  }

  /* ---------- matches ---------- */
  var RX_NAT = /تصفيات|كأس العالم(?! للأندية)|كأس الأمم|أمم|ودية|منتخب|اليورو|كأس العرب|كأس الخليج|كأس آسيا|تحت\s*\d+|الأولمبي|دوري الأمم|الكونكاكاف الذهبية/;
  var RX_EU = /أوروبا|الأوروبي|الإنجليزي|الانجليزي|الإسباني|الاسباني|الإيطالي|الايطالي|الألماني|الالماني|الفرنسي|الاسكتلندي|السويسري|البرتغالي|الهولندي|التركي|البلجيكي|اليوناني|كأس إيطاليا|كأس إنجلترا|كأس إسبانيا|كأس ألمانيا|كأس فرنسا|كأس سويسرا|كأس الرابطة|كأس الاتحاد الإنجليزي|السوبر الأوروبي/;
  var RX_AR = /السعودي|الأردني|المصري|الإماراتي|قطر|العراق|البحريني|التونسية|الجزائرية|المغربية|الكويتي|العماني|اللبناني|السوري|الليبي|السوداني|الفلسطيني|اليمني|العربية|كأس مصر|كأس عاصمة مصر|كأس الملك|الخليج|إفريقيا|الكونفدرالية|آسيا|السوبر المصري|السوبر السعودي|كأس العرش/;
  function cat(c) { c = c || ""; if (RX_NAT.test(c)) return "nat"; if (RX_EU.test(c)) return "eu"; if (RX_AR.test(c)) return "arab"; return "other"; }
  function dkey(d) { return d.getFullYear() + "-" + (d.getMonth() + 1) + "-" + d.getDate(); }
  function days() {
    var out = [], t = new Date();
    for (var i = -7; i < 8; i++) {
      var d = new Date(t.getFullYear(), t.getMonth(), t.getDate() + i);
      var w = i === 0 ? "اليوم" : i === 1 ? "غداً" : i === -1 ? "أمس" : d.toLocaleDateString("ar", { weekday: "long" });
      out.push([i, w, d.toLocaleDateString("ar", { day: "numeric", month: "short" }), dkey(d)]);
    }
    return out;
  }
  function logo(id, flag, name) {
    var ini = esc((name || "?").charAt(0));
    if (!id) return '<div class="lgo">' + ini + "</div>";
    return '<div class="lgo' + (flag ? " flag" : "") + '" data-i="' + ini + '"><img loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="' + LOGO + id + '.png"></div>';
  }
  function timeStr(d) { return d.toLocaleTimeString("ar", { hour: "numeric", minute: "2-digit" }); }
  function matchCard(m, n) {
    var k = new Date(m.k), now = Date.now(), el = (now - k.getTime()) / 60000;
    var flag = cat(m.c) === "nat";
    var hasScore = /^\d+$/.test(m.hs || "") && /^\d+$/.test(m["as"] || "");
    var mid, past = false;
    if (hasScore) {
      mid = '<div class="sc">' + esc(m.hs) + " - " + esc(m["as"]) + '</div><div class="stt' + (el >= 0 && el < 150 ? " live" : "") + '">' + (el >= 0 && el < 150 ? "جارية" : "انتهت") + "</div>";
      past = el >= 150;
    } else if (el < 0) {
      mid = '<div class="tmv">' + esc(timeStr(k)) + '</div><div class="stt">' + (el > -60 ? "تبدأ بعد " + nf.format(Math.ceil(-el)) + " د" : "موعد البداية") + "</div>";
    } else if (el < 150) {
      mid = '<div class="tmv">' + esc(timeStr(k)) + '</div><div class="stt live">بدأت، النتيجة غير متوفرة</div>';
    } else {
      mid = '<div class="tmv">' + esc(timeStr(k)) + '</div><div class="stt">مضى موعدها، النتيجة غير متوفرة</div>'; past = true;
    }
    var tv = '<svg width="14" height="14" viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="12" rx="2" fill="none" stroke="currentColor" stroke-width="2"/><path d="M8 21h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    var ch = m.ch ? '<span class="ch">' + tv + esc(m.ch) + "</span>" : '<span class="ch un">' + tv + "القناة: غير معروفة</span>";
    return '<div class="m' + (past ? " past" : "") + '" style="--i:' + Math.min(n, 14) + '"><div class="mt"><div class="tm">' + logo(m.hl, flag, m.h) + "<span>" + esc(m.h) + "</span></div><div class=\"ctr\">" + mid + '</div><div class="tm">' + logo(m.al, flag, m.a) + "<span>" + esc(m.a) + '</span></div></div><div class="chr">' + ch + '</div><div class="occ">المناسبة: ' + esc(m.o || m.c) + (m.st ? " · " + esc(m.st) : "") + "</div></div>";
  }
  function renderMatches() {
    var ds = days();
    chips($("days"), ds, mday, function (k) { mday = k; renderMatches(); }, "day");
    var onc = $("days").querySelector(".on"); if (onc && onc.scrollIntoView) { try { onc.scrollIntoView({ inline: "center", block: "nearest" }); } catch (e) {} }
    chips($("mfilter"), MF, mfilt, function (k) { mfilt = k; renderMatches(); });
    var box = $("mlist");
    if (!data || !data.matches) { box.innerHTML = loaded ? '<div class="empty">قائمة المباريات غير متوفرة بعد</div>' : skeleton(4); $("mfoot").textContent = ""; return; }
    var key = ds.filter(function (x) { return x[0] === mday; })[0][3];
    var ms = data.matches.filter(function (m) {
      return dkey(new Date(m.k)) === key && (mfilt === "all" || cat(m.c) === mfilt);
    });
    if (!ms.length) { box.innerHTML = '<div class="empty">لا توجد مباريات في هذا اليوم ضمن هذا التصنيف</div>'; }
    else {
      if (mday === 0) { var nowT = Date.now(); ms = ms.filter(function (m) { return new Date(m.k).getTime() >= nowT - 150 * 60000; }).concat(ms.filter(function (m) { return new Date(m.k).getTime() < nowT - 150 * 60000; })); }
      var groups = [], idx = {};
      ms.forEach(function (m) { if (!(m.c in idx)) { idx[m.c] = groups.length; groups.push({ c: m.c, l: [] }); } groups[idx[m.c]].l.push(m); });
      var n = 0;
      box.innerHTML = groups.map(function (g) {
        return '<div class="lg">' + esc(g.c) + "</div>" + g.l.map(function (m) { return matchCard(m, n++); }).join("");
      }).join("");
      Array.prototype.forEach.call(box.querySelectorAll(".lgo img"), function (im) {
        im.addEventListener("error", function () { var p = im.parentNode; p.textContent = p.getAttribute("data-i") || ""; });
      });
    }
    $("mfoot").innerHTML = "مصدر المباريات: موقع في الجول (FilGoal)، والدوري الأردني من 365Scores.<br>نتائج المباريات المنتهية تُحفظ 30 يوماً وتجدها في أيام «أمس» وما قبله.<br>الأوقات تُعرض حسب توقيت جهازك. القناة الناقلة تظهر فقط عندما يذكرها المصدر، وإلا تُكتب «غير معروفة».<br>" + (data.matches_at ? "آخر تحديث للمباريات " + ago(data.matches_at) : "");
  }


  /* ---------- chat ---------- */
  var FIREBASE_CFG = {apiKey:"AIzaSyAVNfQ22PtIEfdTk1yPl9hBR3Enhmw35aU",authDomain:"akhbar-awal-bi-awal.firebaseapp.com",databaseURL:"https://akhbar-awal-bi-awal-default-rtdb.europe-west1.firebasedatabase.app",projectId:"akhbar-awal-bi-awal",appId:"1:276713521939:web:03a6ea10de2f837052d0e6"};
  var chatInit = false, chatDb = null, chatName = "", chatCid = "", chatLastSend = 0, chatCount = 0;
  try { chatName = localStorage.getItem("chatname") || ""; } catch (e) {}
  try { chatCid = localStorage.getItem("chatcid") || ""; } catch (e) {}
  if (!chatCid) { chatCid = "c" + Math.random().toString(36).slice(2) + Date.now().toString(36); try { localStorage.setItem("chatcid", chatCid); } catch (e) {} }
  var CH_COLORS = ["#2563eb", "#7c3aed", "#db2777", "#ea580c", "#16a34a", "#0891b2", "#b45309", "#dc2626"];
  function nameColor(n) { var h = 0; for (var i = 0; i < n.length; i++) h = (h * 31 + n.charCodeAt(i)) >>> 0; return CH_COLORS[h % CH_COLORS.length]; }
  function chatNoteName() {
    var b = $("chname");
    b.textContent = chatName ? "اسمك: " + chatName + " (تغيير)" : "اختر اسماً للمشاركة";
  }
  function chatTime(ts) { return new Date(ts).toLocaleTimeString("ar", { hour: "numeric", minute: "2-digit" }); }
  function chatBubble(m) {
    var own = m.cid && m.cid === chatCid;
    return '<div class="cmsg' + (own ? " own" : "") + '" style="--i:0"><div class="cmh"><span class="cmn" style="color:' + nameColor(String(m.name || "")) + '">' + esc(m.name) + '</span><span class="cmt">' + (m.ts ? chatTime(m.ts) : "") + '</span></div><div class="cmb">' + esc(m.text) + "</div></div>";
  }
  function chatScroll() {
    var c = $("clist"), nearBottom = (c.scrollHeight - c.scrollTop - c.clientHeight) < 220;
    if (nearBottom || chatCount < 20) window.scrollTo(0, document.body.scrollHeight);
  }
  function chatSetStatus(on, txt) {
    var d = $("cdot");
    d.className = "cdot " + (on ? "on" : "off");
    if (txt) $("cnote-t").textContent = txt;
  }
  function chatAskName() {
    $("clist").innerHTML = '<div class="cask"><div class="cask-t">أهلاً بك في الشات العام</div><div class="cask-p">كل من يفتح التطبيق يستطيع القراءة والكتابة هنا. اختر اسماً يظهر مع رسائلك:</div><input id="cask-in" type="text" maxlength="30" placeholder="اسمك في الشات"><button id="cask-go" class="cask-go" type="button">حفظ والدخول</button></div>';
    $("cform").style.display = "none";
    function save() {
      var v = $("cask-in").value.trim().slice(0, 30);
      if (!v) { $("cask-in").focus(); return; }
      chatName = v; try { localStorage.setItem("chatname", v); } catch (e) {}
      chatNoteName(); chatStart();
    }
    $("cask-go").onclick = save;
    $("cask-in").addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); save(); } });
  }
  function chatStart() {
    $("cform").style.display = "";
    if (chatInit) { return; }
    if (typeof firebase === "undefined") { $("clist").innerHTML = '<div class="empty">تعذر تحميل الشات. تحقق من الاتصال وأعد فتح التطبيق.</div>'; return; }
    chatInit = true;
    $("clist").innerHTML = '<div class="empty">جارٍ الاتصال بالشات...</div>';
    try {
      if (!firebase.apps.length) firebase.initializeApp(FIREBASE_CFG);
      chatDb = firebase.database();
      chatDb.ref(".info/connected").on("value", function (snap) {
        var on = !!snap.val();
        chatSetStatus(on, on ? "شات عام لكل مستخدمي التطبيق" : "الشات غير متصل الآن");
      });
      var first = true;
      chatDb.ref("messages").limitToLast(120).on("child_added", function (snap) {
        var m = snap.val(); if (!m || !m.text) return;
        if (first) { $("clist").innerHTML = ""; first = false; }
        var div = document.createElement("div");
        div.innerHTML = chatBubble(m);
        $("clist").appendChild(div.firstChild);
        chatCount++;
        chatScroll();
      });
    } catch (e) {
      $("clist").innerHTML = '<div class="empty">حدث خطأ في تشغيل الشات</div>';
    }
  }
  function chatSend(e) {
    e.preventDefault();
    var inp = $("cinput"), t = inp.value.trim();
    if (!t) return;
    if (!chatName) { chatAskName(); return; }
    if (!chatDb) { toast("الشات غير متصل بعد"); return; }
    var now = Date.now();
    if (now - chatLastSend < 2000) { toast("مهلة قصيرة بين الرسائل"); return; }
    chatLastSend = now;
    var msg = { name: chatName, text: t.slice(0, 500), ts: firebase.database.ServerValue.TIMESTAMP, cid: chatCid };
    inp.value = "";
    chatDb.ref("messages").push(msg, function (err) { if (err) { toast("لم تُرسل الرسالة، حاول مجدداً"); inp.value = t; } });
    inp.focus();
  }

  /* ---------- status / loading ---------- */
  function status() {
    var pill = $("pill"), warn = $("warn"), sub = $("sub");
    var online = navigator.onLine !== false && fetchOk;
    if (!online) {
      pill.className = "st off"; $("pilltxt").textContent = "انقطع الاتصال";
      warn.hidden = false; warn.className = "warn";
      warn.textContent = "لا يوجد اتصال. المعروض قديم وسيتم التحديث تلقائياً عند عودة الاتصال.";
      sub.textContent = data ? "آخر تحديث للأخبار " + ago(data.generated_at) : "لم تُحمَّل أخبار بعد";
      return;
    }
    var min = (Date.now() - new Date(data.generated_at).getTime()) / 60000;
    if (min > FRESH_MIN) {
      pill.className = "st late"; $("pilltxt").textContent = "متصل، التحديث متأخر";
      warn.hidden = false; warn.className = "warn late";
      warn.textContent = "التطبيق متصل لكن مصدر الأخبار لم يتحدث منذ " + ago(data.generated_at).replace("قبل ", "") + ".";
    } else {
      pill.className = "st ok"; $("pilltxt").textContent = "متصل الآن"; warn.hidden = true;
    }
    sub.textContent = "آخر تحديث للأخبار " + ago(data.generated_at) + " · آخر فحص " + ago(new Date(lastOk).toISOString());
  }
  function toast(t) { var e = $("toast"); e.textContent = t; e.hidden = false; setTimeout(function () { e.hidden = true; }, 4000); }
  function paint() { if (view === "news") render(); else if (view === "matches") renderMatches(); }
  function load() {
    return fetch("news.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error(r.status); return r.json();
    }).then(function (d) {
      fetchOk = true; lastOk = Date.now(); loaded = true;
      var fresh = 0;
      d.items.forEach(function (i) { i._new = !firstRun && !seen[i.id]; if (i._new) fresh++; });
      if (data && fresh > (data.items.filter(function (i) { return i._new; }).length)) toast("وصل خبر جديد");
      data = d; paint(); status();
      setTimeout(function () { d.items.forEach(function (i) { seen[i.id] = 1; }); try { localStorage.setItem("seen", JSON.stringify(seen)); } catch (e) {} firstRun = false; }, 15000);
    }).catch(function () { fetchOk = false; loaded = true; status(); if (!data) paint(); });
  }

  /* ---------- in-app reader ---------- */
  var arts = null, artsP = null;
  function loadArts() {
    if (arts) return Promise.resolve(arts);
    if (!artsP) artsP = fetch("articles.json?t=" + Date.now()).then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) { arts = j; return j; }).catch(function () { artsP = null; return {}; });
    return artsP;
  }
  function openReader(id) {
    var it = (data && data.items || []).filter(function (x) { return x.id === id; })[0];
    if (!it) return;
    var rd = $("reader");
    var head = '<div class="rd-top"><button class="rd-back" id="rd-x" aria-label="رجوع">‹ رجوع</button></div><article class="rd-art"><div class="rd-meta">' + esc(it.source) + " · " + ago(it.time) + '</div><h1>' + esc(it.title) + "</h1>" +
      (it.image ? '<img class="rd-img" referrerpolicy="no-referrer" alt="" src="' + esc(it.image) + '" onerror="this.remove()">' : "");
    var src = '<a class="rd-src" target="_blank" rel="noopener" href="' + esc(it.link) + '">فتح الخبر في موقع ' + esc(it.source) + "</a>";
    rd.innerHTML = head + '<div id="rd-body"><div class="sk"></div><div class="sk"></div></div>' + '<div class="rd-note">النص مأخوذ من موقع ' + esc(it.source) + " وحقوقه لأصحابه.</div>" + src + "</article>";
    rd.hidden = false; rd.scrollTop = 0; document.body.classList.add("rd-open");
    history.pushState({ rd: 1 }, "");
    $("rd-x").onclick = function () { history.back(); };
    loadArts().then(function (a) {
      var b = $("rd-body"); if (!b || rd.hidden) return;
      var p = a[id] && a[id].p;
      if (p && p.length) b.innerHTML = p.map(function (t) { return "<p>" + esc(t) + "</p>"; }).join("");
      else b.innerHTML = (it.summary ? "<p>" + esc(it.summary) + "…</p>" : "") + '<p class="rd-miss">النص الكامل غير متوفر داخل التطبيق لهذا الخبر (الموقع لم يسمح بجلبه أو لم يُجلب بعد). يمكنك فتحه في موقع المصدر بالزر أدناه.</p>';
    });
  }
  function closeReader() { var rd = $("reader"); if (rd && !rd.hidden) { rd.hidden = true; rd.innerHTML = ""; document.body.classList.remove("rd-open"); } }
  window.addEventListener("popstate", closeReader);
  setTimeout(loadArts, 2500);
  $("list").addEventListener("click", function (e) {
    var a = e.target.closest ? e.target.closest("a.card") : null;
    if (!a) return;
    e.preventDefault(); openReader(a.getAttribute("data-id"));
  });
  function show(v) {
    view = v;
    $("v-news").hidden = v !== "news"; $("v-matches").hidden = v !== "matches"; $("v-chat").hidden = v !== "chat";
    $("nb-news").className = v === "news" ? "on" : ""; $("nb-matches").className = v === "matches" ? "on" : ""; $("nb-chat").className = v === "chat" ? "on" : "";
    window.scrollTo(0, 0); paint();
    if (v === "chat") { chatNoteName(); if (!chatName) chatAskName(); else chatStart(); }
  }
  $("nb-news").onclick = function () { show("news"); };
  $("nb-matches").onclick = function () { show("matches"); };
  $("nb-chat").onclick = function () { show("chat"); };
  $("cform").addEventListener("submit", chatSend);
  $("chname").onclick = function () { chatName = ""; try { localStorage.removeItem("chatname"); } catch (e) {} chatNoteName(); chatAskName(); };
  window.addEventListener("online", load);
  window.addEventListener("offline", function () { fetchOk = false; status(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });
  setInterval(function () { if (!document.hidden) load(); else status(); }, POLL_MS);
  setInterval(function () { if (data) { paint(); status(); } }, 30000);
  tabs(); render(); load();
  if (location.hash === "#matches") show("matches");
  if (location.hash === "#chat") show("chat");
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
})();
