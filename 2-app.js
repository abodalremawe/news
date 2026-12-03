(function () {
  var SECS = [["all", "الكل"], ["ai", "ذكاء اصطناعي"], ["sports", "رياضة"], ["tech", "تقنية"], ["world", "العالم"]];
  var LABEL = { ai: "ذكاء اصطناعي", sports: "رياضة", tech: "تقنية", world: "العالم" };
  var POLL_MS = 60000, FRESH_MIN = 60;
  var nf = new Intl.NumberFormat("ar-EG");
  var cur = "all", data = null, fetchOk = false, lastOk = 0;
  var seen = {}; try { seen = JSON.parse(localStorage.getItem("seen") || "{}"); } catch (e) {}
  var firstRun = Object.keys(seen).length === 0;
  var $ = function (id) { return document.getElementById(id); };

  function ago(iso) {
    var m = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
    if (m < 1) return "الآن";
    if (m < 60) return "قبل " + nf.format(m) + (m <= 10 ? " دقائق" : " دقيقة");
    var h = Math.floor(m / 60);
    if (h < 24) return "قبل " + nf.format(h) + (h === 1 ? " ساعة" : h === 2 ? " ساعتين" : h <= 10 ? " ساعات" : " ساعة");
    var d = Math.floor(h / 24);
    return "قبل " + nf.format(d) + (d === 1 ? " يوم" : d === 2 ? " يومين" : d <= 10 ? " أيام" : " يوماً");
  }
  function tabs() {
    $("tabs").innerHTML = "";
    SECS.forEach(function (s) {
      var b = document.createElement("button");
      b.className = "tab" + (s[0] === cur ? " on" : ""); b.textContent = s[1];
      b.onclick = function () { cur = s[0]; tabs(); render(); };
      $("tabs").appendChild(b);
    });
  }
  function esc(t) { var d = document.createElement("div"); d.textContent = t; return d.innerHTML; }
  function render() {
    if (!data) { $("list").innerHTML = '<div class="empty">لا توجد أخبار بعد</div>'; return; }
    var its = data.items.filter(function (i) { return cur === "all" || i.sec === cur || (cur === "tech" && i.sec === "ai"); });
    if (!its.length) { $("list").innerHTML = '<div class="empty">لا توجد أخبار في هذا القسم الآن</div>'; return; }
    $("list").innerHTML = its.map(function (i) {
      var img = i.image ? '<div class="thumb"><img loading="lazy" decoding="async" referrerpolicy="no-referrer" alt="" src="' + esc(i.image) + '"></div>' : "";
      return '<a class="card" target="_blank" rel="noopener" href="' + esc(i.link) + '"><div class="body"><div class="meta"><span class="tag">' + (LABEL[i.sec] || "") + '</span><span>' + ago(i.time) + '</span>' + (i._new ? '<span class="new">جديد</span>' : "") + '</div><div class="h">' + esc(i.title) + '</div>' + (i.summary ? '<div class="p">' + esc(i.summary) + '</div>' : "") + '<div class="src">' + esc(i.source) + '</div></div>' + img + '</a>';
    }).join("");
    Array.prototype.forEach.call($("list").querySelectorAll(".thumb img"), function (im) {
      im.addEventListener("error", function () { var t = im.parentNode; if (t && t.parentNode) t.parentNode.removeChild(t); });
    });
  }
  function status() {
    var pill = $("pill"), warn = $("warn"), sub = $("sub");
    var online = navigator.onLine !== false && fetchOk;
    if (!online) {
      pill.className = "st off"; $("pilltxt").textContent = "انقطع الاتصال";
      warn.hidden = false; warn.className = "warn";
      warn.textContent = "لا يوجد اتصال. الأخبار المعروضة قديمة وسيتم التحديث تلقائياً عند عودة الاتصال.";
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
  function load() {
    return fetch("news.json?t=" + Date.now(), { cache: "no-store" }).then(function (r) {
      if (!r.ok) throw new Error(r.status); return r.json();
    }).then(function (d) {
      fetchOk = true; lastOk = Date.now();
      var fresh = 0;
      d.items.forEach(function (i) {
        i._new = !firstRun && !seen[i.id];
        if (i._new) fresh++;
      });
      if (data && fresh > (data.items.filter(function (i) { return i._new; }).length)) toast("وصل خبر جديد");
      data = d; render(); status();
      setTimeout(function () { d.items.forEach(function (i) { seen[i.id] = 1; }); try { localStorage.setItem("seen", JSON.stringify(seen)); } catch (e) {} firstRun = false; }, 15000);
    }).catch(function () { fetchOk = false; status(); });
  }
  window.addEventListener("online", load);
  window.addEventListener("offline", function () { fetchOk = false; status(); });
  document.addEventListener("visibilitychange", function () { if (!document.hidden) load(); });
  setInterval(function () { if (!document.hidden) load(); else status(); }, POLL_MS);
  setInterval(function () { if (data) { render(); status(); } }, 30000);
  tabs(); load();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js");
})();
