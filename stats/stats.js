/* Ceevora visitor stats dashboard. Reads /api/stats (password) or, with ?demo=1, made-up sample data. */
const $ = (s) => document.querySelector(s);
const DEMO = new URLSearchParams(location.search).has("demo");
const TZ = "Asia/Riyadh";
const NAMES = { "/": "Home", "/cafe-pos": "Café POS", "/restaurant-pos": "Restaurant POS", "/bakery-pos": "Bakery POS", "/retail-pos": "Retail POS",
  "/offline-pos": "Offline POS", "/inventory-management": "Inventory management", "/multi-branch-pos": "Multi-branch POS",
  "/ai-report-builder": "AI Report Builder", "/zatca-e-invoicing": "ZATCA e-invoicing guide", "/404": "Page not found" };
const EVN = { demo_sent: "Demo requests sent", demo_click: "Book a demo clicks", whatsapp_click: "WhatsApp clicks", video_open: "Video tour opened", email_click: "Email link clicks", lang_switch: "Language switches" };
const WD = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const WDL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MAPS = ["pages", "entryPages", "lang", "sources", "campaigns", "countries", "cities", "devices", "events"];
const RANGES = [["today", "Today"], ["yesterday", "Yesterday"], ["7", "Last 7 days"], ["30", "Last 30 days"], ["week", "This week"], ["month", "This month"],
  ["lastmonth", "Last month"], ["year", "This year"], ["12m", "Last 12 months"], ["custom", "Custom"]];

// ---------- dates (all Riyadh calendar days, as YYYY-MM-DD) ----------
const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
const addDays = (s, n) => { const d = new Date(s + "T12:00:00Z"); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const span = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5) + 1;
const weekday = (s) => new Date(s + "T12:00:00Z").getUTCDay();
const fmt = (s, o = { day: "numeric", month: "short", year: "numeric" }) => new Date(s + "T12:00:00Z").toLocaleDateString("en-GB", { timeZone: "UTC", ...o });
const hourName = (h) => { const f = (x) => `${x % 12 || 12} ${x < 12 ? "am" : "pm"}`; return `${f(h)} to ${f((h + 1) % 24)}`; };
const num = (n) => Math.round(n).toLocaleString("en-GB");

function rangeFor(key, t, from, to) {
  const ym = t.slice(0, 7), y = t.slice(0, 4);
  switch (key) {
    case "today": return { from: t, to: t, label: "Today so far" };
    case "yesterday": { const d = addDays(t, -1); return { from: d, to: d, label: "Yesterday" }; }
    case "7": return { from: addDays(t, -6), to: t, label: "Last 7 days" };
    case "30": return { from: addDays(t, -29), to: t, label: "Last 30 days" };
    case "week": return { from: addDays(t, -weekday(t)), to: t, label: "This week" }; // Saudi week starts Sunday
    case "month": return { from: ym + "-01", to: t, label: fmt(t, { month: "long", year: "numeric" }) + " so far" };
    case "lastmonth": { const end = addDays(ym + "-01", -1); return { from: end.slice(0, 7) + "-01", to: end, label: fmt(end, { month: "long", year: "numeric" }) }; }
    case "year": return { from: y + "-01-01", to: t, label: y + " so far" };
    case "12m": return { from: addDays(t, -364), to: t, label: "Last 12 months" };
    default: return { from, to, label: from === to ? fmt(from) : `${fmt(from)} to ${fmt(to)}` };
  }
}

// ---------- data ----------
let pw = sessionStorage.getItem("statsPw") || "";
async function fetchDays(from, to) {
  if (DEMO) return demoDays(from, to);
  const r = await fetch(`/api/stats?from=${from}&to=${to}`, { headers: { authorization: "Bearer " + pw }, cache: "no-store" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) { const e = new Error(j.error || (r.status === 404 ? "Stats are not switched on for this site yet." : `Could not load stats (${r.status})`)); e.status = r.status; throw e; }
  return j.days;
}

function sum(days) {
  const S = { views: 0, uniques: 0, entries: 0, hours: Array(24).fill(0), uHours: Array(24).fill(0), week: Array(7).fill(0), weekDays: Array(7).fill(0),
    heat: Array.from({ length: 7 }, () => Array(24).fill(0)), days };
  for (const k of MAPS) S[k] = {};
  for (const d of days) {
    S.views += d.views; S.uniques += d.uniques; S.entries += d.entries;
    const w = weekday(d.day); S.week[w] += d.views; S.weekDays[w]++;
    for (let h = 0; h < 24; h++) { S.hours[h] += d.hours[h]; S.uHours[h] += d.uHours[h]; S.heat[w][h] += d.hours[h]; }
    for (const k of MAPS) for (const [n, v] of Object.entries(d[k] || {})) S[k][n] = (S[k][n] || 0) + v;
  }
  return S;
}
const ev = (S, k) => S.events[k] || 0;
const weekAvg = (S) => S.week.map((v, i) => (S.weekDays[i] ? Math.round(v / S.weekDays[i]) : 0));
const topN = (o, n = 10) => Object.entries(o).sort((a, b) => b[1] - a[1]).slice(0, n);
const argmax = (a) => a.reduce((m, v, i) => (v > a[m] ? i : m), 0);

function metrics(S) {
  return [
    ["Page views", S.views],
    ["Visitors", S.uniques, "counted once a day"],
    ["Visits", S.entries, "arrivals from outside"],
    ["Pages per visit", S.entries ? S.views / S.entries : 0, "", 1],
    ["Demo requests", ev(S, "demo_sent"), "form sent"],
    ["Book a demo clicks", ev(S, "demo_click")],
    ["WhatsApp clicks", ev(S, "whatsapp_click")],
    ["Visitor to demo", S.uniques ? (100 * ev(S, "demo_sent")) / S.uniques : 0, "% of visitors", 1, "%"],
  ];
}
function change(c, p) {
  if (!p) return c ? { t: "New", cls: "up" } : { t: "No change", cls: "flat" };
  const x = ((c - p) / p) * 100;
  if (Math.abs(x) < 0.5) return { t: "No change", cls: "flat" };
  return { t: `${x > 0 ? "+" : ""}${Math.round(x)}% vs before`, cls: x > 0 ? "up" : "down" };
}
const show = (v, dp, unit = "") => (dp ? v.toFixed(dp) : num(v)) + unit;

function callouts(R) {
  const S = R.cur, out = [];
  if (S.days.length > 1 && S.views) { const d = S.days.reduce((m, x) => (x.views > m.views ? x : m)); out.push(["Busiest day", fmt(d.day, { weekday: "short", day: "numeric", month: "short" }), `${num(d.views)} page views`]); }
  if (S.views) out.push(["Busiest hour", hourName(argmax(S.hours)), "Riyadh time"]);
  if (S.days.length >= 7 && S.views) { const avg = weekAvg(S); out.push(["Best day of the week", WDL[argmax(avg)], `${num(Math.max(...avg))} page views on an average ${WDL[argmax(avg)]}`]); }
  const src = topN(S.sources, 1)[0]; if (src) out.push(["Top source", src[0], `${num(src[1])} visits`]);
  const pg = topN(S.pages, 1)[0]; if (pg) out.push(["Most viewed page", NAMES[pg[0]] || pg[0], `${num(pg[1])} views`]);
  return out;
}

// trend points: hours for one day, days up to ~3 months, then months
function trend(R) {
  const S = R.cur;
  if (S.days.length === 1) {
    const last = S.days[0].day === today() ? Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(new Date())) + 1 : 24;
    return { unit: "hour", pts: S.hours.slice(0, last).map((v, h) => ({ l: `${h % 12 || 12}${h < 12 ? "a" : "p"}`, full: hourName(h), a: v, b: S.uHours[h] })) };
  }
  if (S.days.length <= 92) return { unit: "day", pts: S.days.map((d) => ({ l: fmt(d.day, { day: "numeric", month: "short" }), full: fmt(d.day, { weekday: "short", day: "numeric", month: "short" }), a: d.views, b: d.uniques })) };
  const m = new Map();
  for (const d of S.days) { const k = d.day.slice(0, 7); const x = m.get(k) || { a: 0, b: 0 }; x.a += d.views; x.b += d.uniques; m.set(k, x); }
  return { unit: "month", pts: [...m].map(([k, x]) => ({ l: fmt(k + "-15", { month: "short" }), full: fmt(k + "-15", { month: "long", year: "numeric" }), a: x.a, b: x.b })) };
}

// ---------- SVG charts ----------
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const nice = (m) => { if (m <= 4) return 4; const p = 10 ** Math.floor(Math.log10(m)), s = [1, 2, 2.5, 5, 10].find((x) => x * p * 4 >= m); return s * p * 4; };

function lineSVG(pts) {
  const W = 1000, H = 260, L = 44, B = 28, T = 10, max = nice(Math.max(1, ...pts.map((p) => Math.max(p.a, p.b))));
  const n = pts.length, x = (i) => L + (n === 1 ? (W - L) / 2 : (i * (W - L - 10)) / (n - 1)), y = (v) => T + (H - T - B) * (1 - v / max);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Page views and visitors over time">`;
  for (let g = 0; g <= 4; g++) { const v = (max / 4) * g; s += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#e1e9e8"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`; }
  const path = (k) => pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join("");
  s += `<path d="${path("a")}L${x(n - 1)},${y(0)}L${x(0)},${y(0)}Z" fill="rgba(31,159,127,.12)"/>`;
  s += `<path d="${path("a")}" fill="none" stroke="#0d6b57" stroke-width="2.5" stroke-linejoin="round"/><path d="${path("b")}" fill="none" stroke="#c9a24a" stroke-width="2" stroke-dasharray="5 4" stroke-linejoin="round"/>`;
  const every = Math.ceil(n / 12);
  pts.forEach((p, i) => {
    if (i % every === 0 || i === n - 1) s += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle">${esc(p.l)}</text>`;
    if (n <= 120) s += `<circle cx="${x(i)}" cy="${y(p.a)}" r="${n > 40 ? 2 : 3.5}" fill="#0d6b57"/>`;
    s += `<rect x="${x(i) - (W - L) / n / 2}" y="${T}" width="${(W - L) / n}" height="${H - T - B}" fill="transparent"><title>${esc(p.full)}: ${num(p.a)} page views, ${num(p.b)} visitors</title></rect>`;
  });
  return s + "</svg>" + `<div class="legend"><span><i style="background:#0d6b57"></i>Page views</span><span><i style="background:#c9a24a"></i>Visitors</span></div>`;
}

function barSVG(vals, labels, fulls, W = 1000) {
  const H = W < 1000 ? 260 : 220, L = 40, B = 26, T = 8, max = nice(Math.max(1, ...vals)), n = vals.length, bw = (W - L) / n, hi = argmax(vals);
  const y = (v) => T + (H - T - B) * (1 - v / max);
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img">`;
  for (let g = 0; g <= 4; g++) { const v = (max / 4) * g; s += `<line x1="${L}" x2="${W}" y1="${y(v)}" y2="${y(v)}" stroke="#e1e9e8"/><text x="${L - 8}" y="${y(v) + 4}" text-anchor="end">${num(v)}</text>`; }
  vals.forEach((v, i) => {
    const bx = L + i * bw + bw * 0.15, h = y(0) - y(v);
    s += `<rect x="${bx}" y="${y(v)}" width="${bw * 0.7}" height="${Math.max(h, v ? 2 : 0)}" rx="4" fill="${i === hi && v ? "#0d6b57" : "#8fd1bd"}"><title>${esc(fulls[i])}: ${num(v)}</title></rect>`;
    if (n <= 12 || i % (W < 1000 ? 4 : 3) === 0) s += `<text x="${bx + bw * 0.35}" y="${H - 8}" text-anchor="middle">${esc(labels[i])}</text>`;
  });
  return s + "</svg>";
}

function heatSVG(heat) {
  const W = 1000, L = 44, T = 18, cw = (W - L) / 24, ch = 26, H = T + ch * 7 + 4, max = Math.max(1, ...heat.flat());
  let s = `<svg viewBox="0 0 ${W} ${H}" role="img">`;
  for (let h = 0; h < 24; h += 3) s += `<text x="${L + h * cw + cw / 2}" y="12" text-anchor="middle">${h % 12 || 12}${h < 12 ? "am" : "pm"}</text>`;
  heat.forEach((row, w) => {
    s += `<text x="${L - 8}" y="${T + w * ch + ch / 2 + 4}" text-anchor="end">${WD[w]}</text>`;
    row.forEach((v, h) => { const a = v ? 0.12 + 0.88 * (v / max) : 0.04; s += `<rect x="${L + h * cw + 1}" y="${T + w * ch + 1}" width="${cw - 2}" height="${ch - 2}" rx="4" fill="rgba(13,107,87,${a.toFixed(3)})"><title>${WDL[w]}, ${hourName(h)}: ${num(v)} page views</title></rect>`; });
  });
  return s + "</svg>";
}

function listHTML(entries, name = (k) => k) {
  if (!entries.length) return `<p class="empty">Nothing yet.</p>`;
  const max = Math.max(1, ...entries.map((e) => e[1]));
  return entries.map(([k, v]) => `<div class="bar-row"><i style="width:${(100 * v) / max}%"></i><span title="${esc(k)}">${esc(name(k))}</span><b>${num(v)}</b></div>`).join("");
}
const pageName = (p) => (NAMES[p] ? `${NAMES[p]}` : p);
const evName = (k) => EVN[k] || k;
const devLang = (S) => [...topN(S.devices).map(([k, v]) => [k[0].toUpperCase() + k.slice(1), v]), ...topN(S.lang).map(([k, v]) => [k === "ar" ? "Arabic pages" : "English pages", v])];

// ---------- page ----------
let state = { key: "today" }, R = null, timer = 0;

// shortcut: yesterday's visitors and actions are scaled by its share of page views up to this hour; exact per-hour uniques would need the raw masks
function sameTime(R) {
  const P = R.prev, h = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  const upTo = P.hours.slice(0, h + 1).reduce((a, b) => a + b, 0), f = P.views ? upTo / P.views : 0;
  P.views = upTo; P.uniques = Math.round(P.uniques * f); P.entries = Math.round(P.entries * f);
  for (const k in P.events) P.events[k] = Math.round(P.events[k] * f);
  R.prevLabel = `yesterday up to ${hourName(h).split(" to ")[1]}`;
}

function render() {
  const S = R.cur, P = R.prev;
  $("#title").textContent = R.range.label;
  $("#sub").textContent = `${R.range.from === R.range.to ? fmt(R.range.from, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : `${fmt(R.range.from)} to ${fmt(R.range.to)}`} · compared with ${R.prevLabel || `${fmt(R.prevRange.from)} to ${fmt(R.prevRange.to)}`}`;
  const pm = metrics(P);
  $("#cards").innerHTML = metrics(S).map(([k, v, hint, dp, unit], i) => { const c = change(v, pm[i][1]); return `<div class="card"><div class="k">${k}</div><div class="v">${show(v, dp, unit)}</div><div class="c ${c.cls}">${c.t}</div>${hint ? `<div class="k">${hint}</div>` : ""}</div>`; }).join("");
  $("#calls").innerHTML = callouts(R).map(([k, b, s]) => `<div class="call"><span>${k}</span><b>${esc(b)}</b><span>${esc(s)}</span></div>`).join("");
  const t = trend(R);
  $("#trendTitle").textContent = t.unit === "hour" ? "Visits by hour" : t.unit === "day" ? "Visits by day" : "Visits by month";
  $("#trend").innerHTML = lineSVG(t.pts);
  $("#hours").innerHTML = barSVG(S.hours, S.hours.map((_, h) => `${h % 12 || 12}${h < 12 ? "a" : "p"}`), S.hours.map((_, h) => hourName(h)), 520);
  $("#week").innerHTML = barSVG(weekAvg(S), WD, WDL, 520);
  $("#heat").innerHTML = heatSVG(S.heat);
  $("#pages").innerHTML = listHTML(topN(S.pages), pageName);
  $("#entries").innerHTML = listHTML(topN(S.entryPages), pageName);
  $("#sources").innerHTML = listHTML(topN(S.sources));
  $("#camps").innerHTML = listHTML(topN(S.campaigns));
  $("#countries").innerHTML = listHTML(topN(S.countries));
  $("#cities").innerHTML = listHTML(topN(S.cities));
  $("#events").innerHTML = listHTML(topN(S.events), evName);
  $("#devlang").innerHTML = listHTML(devLang(S));
  $("#live").hidden = R.range.to !== today();
}

async function load() {
  const t = today(), rg = rangeFor(state.key, t, state.from, state.to), n = span(rg.from, rg.to);
  const prevRange = { from: addDays(rg.from, -n), to: addDays(rg.from, -1) };
  $("#app").classList.add("loading");
  try {
    const days = await fetchDays(prevRange.from, rg.to);
    const cut = days.findIndex((d) => d.day >= rg.from);
    R = { range: rg, prevRange, cur: sum(days.slice(cut < 0 ? days.length : cut)), prev: sum(days.slice(0, cut < 0 ? days.length : cut)) };
    if (rg.from === t && rg.to === t) sameTime(R);
    render();
  } catch (e) {
    if (e.status === 401) return signOut(e.message);
    $("#sub").textContent = e.message;
  } finally { $("#app").classList.remove("loading"); }
  clearTimeout(timer);
  if (R && R.range.to === t) timer = setTimeout(load, 60000); // today keeps itself fresh
}

function start() {
  $("#login").hidden = true; $("#app").hidden = false;
  for (const id of ["csvBtn", "pdfBtn"]) $("#" + id).hidden = false;
  $("#outBtn").hidden = DEMO;
  $("#demoNote").hidden = !DEMO;
  $("#ranges").innerHTML = RANGES.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${k === state.key}">${l}</button>`).join("");
  load();
}
function signOut(msg) { sessionStorage.removeItem("statsPw"); pw = ""; $("#app").hidden = true; $("#login").hidden = false; for (const id of ["csvBtn", "pdfBtn", "outBtn", "live"]) $("#" + id).hidden = true; $("#loginErr").textContent = msg || ""; }

$("#ranges").addEventListener("click", (e) => {
  const b = e.target.closest("button"); if (!b) return;
  for (const x of $("#ranges").children) x.setAttribute("aria-pressed", x === b);
  $("#custom").hidden = b.dataset.k !== "custom";
  if (b.dataset.k === "custom") { const t = today(); $("#to").value ||= t; $("#from").value ||= addDays(t, -13); $("#to").max = $("#from").max = t; return; }
  state = { key: b.dataset.k }; load();
});
$("#go").onclick = () => { let f = $("#from").value, t = $("#to").value; if (!f || !t) return; if (f > t) [f, t] = [t, f]; state = { key: "custom", from: f, to: t }; load(); };
$("#login").onsubmit = async (e) => {
  e.preventDefault(); pw = $("#pw").value; $("#loginErr").textContent = "";
  const b = $("#login button"); b.disabled = true; b.textContent = "Opening…";
  try { await fetchDays(today(), today()); sessionStorage.setItem("statsPw", pw); start(); } catch (err) { $("#loginErr").textContent = err.message; }
  finally { b.disabled = false; b.textContent = "Open"; }
};
$("#outBtn").onclick = () => signOut();
$("#csvBtn").onclick = () => {
  const rows = [["date", "weekday", "page_views", "visitors", "visits", "demo_requests", "demo_clicks", "whatsapp_clicks"]];
  for (const d of R.cur.days) rows.push([d.day, WD[weekday(d.day)], d.views, d.uniques, d.entries, d.events?.demo_sent || 0, d.events?.demo_click || 0, d.events?.whatsapp_click || 0]);
  download(new Blob([rows.map((r) => r.join(",")).join("\n")], { type: "text/csv" }), `Ceevora-Visitor-Stats-${R.range.from}-to-${R.range.to}.csv`);
};
$("#pdfBtn").onclick = async () => {
  const b = $("#pdfBtn"); b.disabled = true; b.textContent = "Making PDF…";
  try { download(new Blob([await makePDF(R)], { type: "application/pdf" }), `Ceevora-Visitor-Stats-${R.range.from}-to-${R.range.to}.pdf`); }
  catch (e) { alert("Could not make the PDF: " + e.message); }
  finally { b.disabled = false; b.textContent = "Download PDF"; }
};
function download(blob, name) { const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1000); }

if (DEMO || pw) start(); else $("#pw").focus();

// ---------- PDF (pdf-lib, drawn by hand so it stays sharp and small) ----------
async function makePDF(R) {
  const { PDFDocument, StandardFonts, rgb } = PDFLib;
  const doc = await PDFDocument.create();
  doc.setTitle(`Ceevora visitor stats: ${R.range.label}`); doc.setAuthor("Ceevora POS"); doc.setCreator("ceevora.com/stats");
  const F = await doc.embedFont(StandardFonts.Helvetica), FB = await doc.embedFont(StandardFonts.HelveticaBold);
  let logo = null; try { logo = await doc.embedPng(await (await fetch("../assets/icon-192.png")).arrayBuffer()); } catch {}
  const C = { brand: rgb(0.051, 0.42, 0.341), deep: rgb(0.043, 0.149, 0.161), ink: rgb(0.063, 0.157, 0.165), ink2: rgb(0.357, 0.435, 0.439), line: rgb(0.882, 0.914, 0.91),
    mint: rgb(0.561, 0.82, 0.741), gold: rgb(0.788, 0.635, 0.29), red: rgb(0.702, 0.255, 0.184), white: rgb(1, 1, 1), soft: rgb(0.957, 0.969, 0.965) };
  const W = 595.28, H = 841.89, M = 40, S = R.cur;
  const clean = (s) => String(s).normalize("NFC").replace(/[–—]/g, "-").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/…/g, "...").replace(/[^\x20-\x7e\xa0-\xff]/g, "?");
  const pages = [];
  let pg, y;
  const newPage = () => { pg = doc.addPage([W, H]); pages.push(pg); y = H - M; };
  const text = (t, x, yy, o = {}) => pg.drawText(clean(t), { x, y: yy, size: o.size || 10, font: o.bold ? FB : F, color: o.color || C.ink });
  const width = (t, size = 10, bold) => (bold ? FB : F).widthOfTextAtSize(clean(t), size);
  const right = (t, xr, yy, o = {}) => text(t, xr - width(t, o.size || 10, o.bold), yy, o);
  const fit = (t, max, size = 10, bold) => { t = clean(t); while (t.length > 3 && width(t, size, bold) > max) t = t.slice(0, -2); return t; };
  const ensure = (h) => { if (y - h < M + 20) newPage(); };
  const heading = (t, sub) => { ensure(40); text(t, M, y - 14, { size: 13, bold: true }); if (sub) text(sub, M + width(t, 13, true) + 8, y - 14, { size: 9, color: C.ink2 }); y -= 26; };

  // page 1: header band
  newPage();
  pg.drawRectangle({ x: 0, y: H - 112, width: W, height: 112, color: C.deep });
  if (logo) pg.drawImage(logo, { x: M, y: H - 82, width: 40, height: 40 });
  text("Ceevora POS", M + 52, H - 56, { size: 18, bold: true, color: C.white });
  text("Visitor stats report", M + 52, H - 74, { size: 11, color: C.mint });
  right(R.range.label, W - M, H - 56, { size: 14, bold: true, color: C.white });
  right(R.range.from === R.range.to ? fmt(R.range.from, { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : `${fmt(R.range.from)} to ${fmt(R.range.to)}`, W - M, H - 74, { size: 10, color: C.mint });
  right(`Compared with ${R.prevLabel || `${fmt(R.prevRange.from)} to ${fmt(R.prevRange.to)}`}`, W - M, H - 90, { size: 8.5, color: C.mint });
  y = H - 136;
  if (DEMO) { text("SAMPLE DATA - not real visits", M, y, { size: 10, bold: true, color: C.red }); y -= 18; }

  // headline cards, 4 x 2
  const pm = metrics(R.prev), cw = (W - 2 * M - 3 * 10) / 4, chh = 62;
  metrics(S).forEach(([k, v, , dp, unit], i) => {
    const cx = M + (i % 4) * (cw + 10), cy = y - Math.floor(i / 4) * (chh + 10) - chh;
    pg.drawRectangle({ x: cx, y: cy, width: cw, height: chh, color: C.soft, borderColor: C.line, borderWidth: 0.8 });
    text(fit(k, cw - 16, 8.5), cx + 10, cy + chh - 16, { size: 8.5, color: C.ink2 });
    text(show(v, dp, unit), cx + 10, cy + chh - 38, { size: 18, bold: true });
    const c = change(v, pm[i][1]);
    text(c.t, cx + 10, cy + 9, { size: 8, bold: true, color: c.cls === "up" ? C.brand : c.cls === "down" ? C.red : C.ink2 });
  });
  y -= 2 * chh + 10 + 22;

  // call-outs
  const calls = callouts(R);
  if (calls.length) {
    const kw = (W - 2 * M - 10 * (calls.length - 1)) / calls.length;
    calls.forEach(([k, b, s], i) => {
      const cx = M + i * (kw + 10);
      pg.drawRectangle({ x: cx, y: y - 52, width: kw, height: 52, color: C.deep });
      text(fit(k, kw - 14, 7.5), cx + 8, y - 15, { size: 7.5, color: C.mint });
      text(fit(b, kw - 14, 10, true), cx + 8, y - 30, { size: 10, bold: true, color: C.white });
      text(fit(s, kw - 14, 7), cx + 8, y - 43, { size: 7, color: C.mint });
    });
    y -= 74;
  }

  // charts
  const axis = (x0, y0, w, h, max) => { for (let g = 0; g <= 4; g++) { const yy = y0 + (h * g) / 4; pg.drawLine({ start: { x: x0, y: yy }, end: { x: x0 + w, y: yy }, thickness: 0.5, color: C.line }); right(num((max / 4) * g), x0 - 4, yy - 3, { size: 7, color: C.ink2 }); } };
  const line = (pts) => {
    const h = 170, x0 = M + 30, w = W - 2 * M - 30, y0 = y - h - 14, max = nice(Math.max(1, ...pts.map((p) => Math.max(p.a, p.b)))), n = pts.length;
    axis(x0, y0, w, h, max);
    const px = (i) => x0 + (n === 1 ? w / 2 : (i * w) / (n - 1)), py = (v) => y0 + (h * v) / max;
    for (const [k, col, th] of [["a", C.brand, 1.8], ["b", C.gold, 1.3]]) for (let i = 1; i < n; i++) pg.drawLine({ start: { x: px(i - 1), y: py(pts[i - 1][k]) }, end: { x: px(i), y: py(pts[i][k]) }, thickness: th, color: col, dashArray: k === "b" ? [3, 2] : undefined });
    if (n <= 62) pts.forEach((p, i) => pg.drawCircle({ x: px(i), y: py(p.a), size: n > 31 ? 1.2 : 2, color: C.brand }));
    const every = Math.ceil(n / 10);
    pts.forEach((p, i) => { if (i % every === 0 || i === n - 1) { const t = clean(p.l); text(t, px(i) - width(t, 7) / 2, y0 - 12, { size: 7, color: C.ink2 }); } });
    pg.drawRectangle({ x: x0, y: y0 - 28, width: 8, height: 8, color: C.brand }); text("Page views", x0 + 12, y0 - 27, { size: 8, color: C.ink2 });
    pg.drawRectangle({ x: x0 + 80, y: y0 - 28, width: 8, height: 8, color: C.gold }); text("Visitors", x0 + 92, y0 - 27, { size: 8, color: C.ink2 });
    y = y0 - 44;
  };
  const bars = (vals, labels) => {
    const h = 120, x0 = M + 30, w = W - 2 * M - 30, y0 = y - h - 10, max = nice(Math.max(1, ...vals)), n = vals.length, bw = w / n, hi = argmax(vals);
    axis(x0, y0, w, h, max);
    vals.forEach((v, i) => {
      if (v) pg.drawRectangle({ x: x0 + i * bw + bw * 0.15, y: y0, width: bw * 0.7, height: Math.max(1, (h * v) / max), color: i === hi ? C.brand : C.mint });
      if (n <= 12 || i % 2 === 0) { const t = labels[i]; text(t, x0 + i * bw + bw / 2 - width(t, 7) / 2, y0 - 11, { size: 7, color: C.ink2 }); }
    });
    y = y0 - 26;
  };
  const t = trend(R);
  heading(t.unit === "hour" ? "Visits by hour" : t.unit === "day" ? "Visits by day" : "Visits by month");
  line(t.pts);

  ensure(170); heading("By hour of day", "Riyadh time"); bars(S.hours, S.hours.map((_, h) => `${h % 12 || 12}${h < 12 ? "a" : "p"}`));
  ensure(170); heading("By day of week", "average page views per day"); bars(weekAvg(S), WD);

  // heat map
  ensure(220); heading("When people visit", "page views, day of week by hour");
  { const x0 = M + 30, cw2 = (W - 2 * M - 30) / 24, ch2 = 18, max = Math.max(1, ...S.heat.flat());
    for (let h = 0; h < 24; h += 3) text(`${h % 12 || 12}${h < 12 ? "am" : "pm"}`, x0 + h * cw2 + 1, y - 2, { size: 6.5, color: C.ink2 });
    S.heat.forEach((row, w) => {
      const yy = y - 10 - (w + 1) * ch2;
      text(WD[w], M, yy + 5, { size: 7.5, color: C.ink2 });
      row.forEach((v, h) => { const a = v ? 0.12 + 0.88 * (v / max) : 0.04; pg.drawRectangle({ x: x0 + h * cw2 + 0.8, y: yy, width: cw2 - 1.6, height: ch2 - 1.6, color: C.brand, opacity: a }); });
    });
    y -= 10 + 7 * ch2 + 20; }

  // tables, two columns
  const tables = [["Top pages", topN(S.pages), pageName], ["Where visits start", topN(S.entryPages), pageName], ["Sources", topN(S.sources)], ["Ad campaigns (utm)", topN(S.campaigns)],
    ["Countries", topN(S.countries)], ["Cities", topN(S.cities)], ["Actions", topN(S.events), evName], ["Devices and language", devLang(S)]];
  const colW = (W - 2 * M - 20) / 2;
  for (let i = 0; i < tables.length; i += 2) {
    const pair = tables.slice(i, i + 2), rows = Math.max(...pair.map((p) => Math.max(1, p[1].length)));
    ensure(30 + rows * 15);
    const top0 = y;
    pair.forEach(([title, list, name = (k) => k], j) => {
      const x = M + j * (colW + 20); let yy = top0;
      text(title, x, yy - 12, { size: 11, bold: true }); yy -= 22;
      if (!list.length) { text("Nothing yet.", x, yy - 8, { size: 8.5, color: C.ink2 }); return; }
      const max = Math.max(1, ...list.map((e) => e[1]));
      for (const [k, v] of list) {
        pg.drawRectangle({ x, y: yy - 11, width: (colW * v) / max, height: 13, color: C.brand, opacity: 0.1 });
        text(fit(name(k), colW - 50, 8.5), x + 4, yy - 7, { size: 8.5 });
        right(num(v), x + colW - 4, yy - 7, { size: 8.5, bold: true });
        yy -= 15;
      }
    });
    y = top0 - 22 - rows * 15 - 16;
  }
  ensure(40);
  const note = ["Visitors are counted once per day: someone who visits on two days counts twice. Visits are arrivals from outside the site.",
    "No cookies and no IP addresses are stored. Bots, link previews and browsers that ask not to be tracked are not counted. Times are Riyadh (UTC+3)."];
  note.forEach((l, i) => text(l, M, y - 10 - i * 11, { size: 7.5, color: C.ink2 }));

  const gen = new Date().toLocaleString("en-GB", { timeZone: TZ, day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
  pages.forEach((p, i) => { p.drawText(clean(`Generated ${gen} Riyadh time · ceevora.com`), { x: M, y: 22, size: 7.5, font: F, color: C.ink2 });
    const s = `Page ${i + 1} of ${pages.length}`; p.drawText(s, { x: W - M - F.widthOfTextAtSize(s, 7.5), y: 22, size: 7.5, font: F, color: C.ink2 }); });
  return doc.save();
}

// ---------- sample data for ?demo=1 ----------
function demoDays(from, to) {
  const out = [], pages = Object.keys(NAMES).filter((p) => p !== "/404"), src = ["google", "direct", "instagram", "whatsapp", "linkedin", "bing", "tiktok"];
  const cities = [["Riyadh", "Saudi Arabia"], ["Jeddah", "Saudi Arabia"], ["Dammam", "Saudi Arabia"], ["Mecca", "Saudi Arabia"], ["Medina", "Saudi Arabia"], ["Dubai", "United Arab Emirates"], ["Doha", "Qatar"], ["Toronto", "Canada"]];
  let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const t = today(), nowH = Number(new Intl.DateTimeFormat("en-GB", { timeZone: TZ, hour: "2-digit", hourCycle: "h23" }).format(new Date()));
  for (let day = from; day <= to; day = addDays(day, 1)) {
    seed = Number(day.replace(/-/g, "")) % 2147483646 + 1;
    const grow = 1 + (Date.parse(day) - Date.parse("2026-12-01")) / (864e5 * 120), w = weekday(day), base = (w === 5 ? 0.6 : w === 4 ? 0.85 : 1) * 60 * Math.max(0.3, grow);
    const d = { day, views: 0, uniques: 0, entries: 0, hours: Array(24).fill(0), uHours: Array(24).fill(0), pages: {}, entryPages: {}, lang: {}, sources: {}, campaigns: {}, countries: {}, cities: {}, devices: {}, events: {} };
    for (let h = 0; h < 24; h++) {
      if (day === t && h > nowH) break;
      const shape = Math.exp(-((h - 11) ** 2) / 10) + 0.8 * Math.exp(-((h - 21) ** 2) / 8) + 0.05;
      const v = Math.round(base * shape * (0.6 + rnd() * 0.8) / 3), u = Math.round(v * (0.55 + rnd() * 0.15));
      d.hours[h] = v; d.uHours[h] = u; d.views += v;
    }
    d.uniques = Math.round(d.views * 0.58); d.entries = Math.round(d.uniques * 1.08);
    const spread = (o, keys, n, skew = 1.6) => { for (let i = 0; i < n; i++) { const k = keys[Math.floor(rnd() ** skew * keys.length)]; o[k] = (o[k] || 0) + 1; } };
    spread(d.pages, pages, d.views); spread(d.entryPages, pages, d.entries, 2.2); spread(d.sources, src, d.entries);
    spread(d.lang, ["ar", "en"], d.views, 1.3); spread(d.devices, ["mobile", "desktop", "tablet"], d.views, 1.8);
    for (let i = 0; i < d.entries; i++) { const c = cities[Math.floor(rnd() ** 2.4 * cities.length)]; d.countries[c[1]] = (d.countries[c[1]] || 0) + 1; const k = `${c[0]}, ${c[1]}`; d.cities[k] = (d.cities[k] || 0) + 1; }
    const camp = Math.round(d.entries * 0.12); if (camp) { d.campaigns["instagram / paid / ramadan-launch"] = Math.ceil(camp * 0.6); d.campaigns["google / cpc / cafe-pos"] = Math.floor(camp * 0.4); }
    d.events = { demo_click: Math.round(d.uniques * 0.06), demo_sent: Math.round(d.uniques * 0.022), whatsapp_click: Math.round(d.uniques * 0.03), video_open: Math.round(d.uniques * 0.05), lang_switch: Math.round(d.uniques * 0.02) };
    out.push(d);
  }
  return out;
}
