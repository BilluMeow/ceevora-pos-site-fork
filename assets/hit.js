/* Ceevora visitor stats beacon: one small POST per page view to this site's own /api/hit. No cookies, no storage.
   Only runs on ceevora.com and Netlify previews; skipped when the browser asks not to be tracked. */
(function () {
  var host = location.hostname;
  if (!/(^|\.)ceevora\.com$|\.netlify\.app$/.test(host)) return;
  if (navigator.doNotTrack === "1" || window.doNotTrack === "1" || navigator.globalPrivacyControl) return;
  function send(t, e) {
    var w = innerWidth, ref = "";
    try { ref = document.referrer ? new URL(document.referrer).hostname : ""; } catch (x) {}
    var b = { t: t, p: location.pathname, d: w < 768 ? "mobile" : w < 1100 ? "tablet" : "desktop", r: ref === host ? "internal" : ref || "direct" };
    if (e) b.e = e;
    if (t === "v") {
      var q = new URLSearchParams(location.search);
      ["source", "medium", "campaign"].forEach(function (k) { var v = q.get("utm_" + k); if (v) b[k] = v.slice(0, 60); });
    }
    var s = JSON.stringify(b);
    try { if (navigator.sendBeacon && navigator.sendBeacon("/api/hit", new Blob([s], { type: "application/json" }))) return; } catch (x) {}
    fetch("/api/hit", { method: "POST", body: s, keepalive: true, headers: { "content-type": "application/json" } }).catch(function () {});
  }
  window.ceevoraTrack = function (e) { send("e", e); };
  // clicks worth counting, on every page
  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest("a,button");
    if (!a) return;
    var href = a.getAttribute("href") || "";
    if (/#contact$/.test(href)) send("e", "demo_click");
    else if (a.id === "wa" || /wa\.me|whatsapp/.test(href)) send("e", "whatsapp_click");
    else if (a.id === "watchBtn" || href === "#video") send("e", "video_open");
    else if (/^mailto:/.test(href)) send("e", "email_click");
    else if (a.id === "langBtn" || a.classList.contains("lang")) send("e", "lang_switch");
  }, true);
  if (document.prerendering) document.addEventListener("prerenderingchange", function () { send("v"); }, { once: true });
  else send("v");
})();
