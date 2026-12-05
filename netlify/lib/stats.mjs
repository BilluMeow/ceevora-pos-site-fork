// Visitor stats: shared by the hit, rollup and stats functions (Netlify Functions + Netlify Blobs).
// No cookies, no stored IPs or user agents. A visitor id is sha256(daily salt + ip + ua), lives one day,
// and the finished day file keeps only one 24-bit "hours seen" mask per visitor, with no id.
export const TZ = "Asia/Riyadh";
export const EVENTS = ["demo_click", "demo_sent", "whatsapp_click", "video_open", "email_click", "lang_switch"];

const BOT_UA =
  /bot\b|bot\/|bot;|crawl|spider|slurp|mediapartners|adsbot|googleother|google-inspectiontool|facebookexternalhit|facebot|meta-externalagent|embedly|quora link preview|whatsapp|telegram|skypeuripreview|bingpreview|yandex|baidu|duckduck|petalbot|bytespider|gptbot|chatgpt|claude|anthropic|perplexity|ccbot|applebot|amazonbot|semrush|ahrefs|mj12|dotbot|lighthouse|pagespeed|gtmetrix|pingdom|uptime|monitor|statuscake|headlesschrome|phantomjs|puppeteer|playwright|selenium|prerender|curl\/|wget\/|python|httpx|go-http-client|java\/|okhttp|node-fetch|undici|axios\//i;

export const isBot = (ua) => !ua || !ua.trim() || BOT_UA.test(ua);

/** Riyadh calendar date and hour for a moment. */
export function parts(date = new Date()) {
  const f = new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
  const o = Object.fromEntries(f.formatToParts(date).map((p) => [p.type, p.value]));
  return { day: `${o.year}-${o.month}-${o.day}`, hour: Number(o.hour) };
}

/** "/ar/cafe-pos/" -> { path: "/cafe-pos", lang: "ar" }. null when it is not a page we count. */
export function cleanPath(raw) {
  if (typeof raw !== "string" || raw.length > 300) return null;
  let p = raw.toLowerCase().split(/[?#]/)[0].replace(/\/{2,}/g, "/");
  if (p.includes("..") || /[\x00-\x1f]/.test(p)) return null;
  p = p.replace(/^\/ceevora-pos-site(?=\/|$)/, ""); // GitHub Pages preview prefix
  p = p.replace(/\/index\.html$/, "/");
  if (/\.[a-z0-9]{1,8}$/.test(p)) return null; // files are not page views
  let lang = "en";
  if (p === "/ar" || p.startsWith("/ar/")) { lang = "ar"; p = p.slice(3); }
  p = p.replace(/\/+$/, "") || "/";
  if (p.startsWith("/stats") || p.startsWith("/api")) return null;
  return { path: p.slice(0, 160), lang };
}

const HOST_RE = /^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
/** Referrer host as the browser sent it -> a clean source name. */
export function cleanRef(r) {
  if (r === "internal") return "internal";
  if (typeof r !== "string" || !r || r === "direct") return "direct";
  const h = r.toLowerCase().replace(/^www\./, "").replace(/^m\./, "").replace(/^l\./, "").replace(/^lm\./, "");
  if (!HOST_RE.test(h)) return "direct";
  if (/(^|\.)google\./.test(h)) return "google";
  if (/(^|\.)bing\.com$/.test(h)) return "bing";
  if (/(^|\.)(facebook|fb)\.com$/.test(h)) return "facebook";
  if (/(^|\.)instagram\.com$/.test(h)) return "instagram";
  if (/(^|\.)(t\.co|x\.com|twitter\.com)$/.test(h)) return "x";
  if (/(^|\.)linkedin\.com$|^lnkd\.in$/.test(h)) return "linkedin";
  if (/(^|\.)(youtube\.com|youtu\.be)$/.test(h)) return "youtube";
  if (/(^|\.)tiktok\.com$/.test(h)) return "tiktok";
  if (/(^|\.)snapchat\.com$/.test(h)) return "snapchat";
  if (/(^|\.)whatsapp\.(com|net)$|^wa\.me$/.test(h)) return "whatsapp";
  if (/chatgpt\.com$|openai\.com$|perplexity\.ai$|claude\.ai$|gemini\.google\.com$/.test(h)) return "ai assistants";
  return h.slice(0, 80);
}

const tag = (v) => (typeof v === "string" ? v.toLowerCase().replace(/[^a-z0-9 _.-]/g, "").trim().slice(0, 60) : "");
const inc = (o, k, n = 1) => { if (k) o[k] = (o[k] || 0) + n; };

export const emptyDay = (day) => ({
  day, views: 0, uniques: 0, entries: 0, hours: Array(24).fill(0), uHours: Array(24).fill(0), masks: [],
  pages: {}, entryPages: {}, lang: {}, sources: {}, campaigns: {}, countries: {}, cities: {}, devices: {}, events: {},
});

/** Fold the raw hits of one day into a day summary. Ids are used for counting and then dropped. */
export function rollDay(day, hits) {
  const d = emptyDay(day), seen = new Map();
  for (const h of hits) {
    if (!h || typeof h.h !== "number") continue;
    seen.set(h.v, (seen.get(h.v) || 0) | (1 << h.h));
    if (h.t === "e") { inc(d.events, h.e); continue; }
    d.views++; d.hours[h.h]++;
    inc(d.pages, h.p); inc(d.lang, h.l); inc(d.devices, h.d);
    if (h.r !== "internal") { // first page of a visit
      d.entries++; inc(d.entryPages, h.p); inc(d.sources, h.src || h.r);
      if (h.camp) inc(d.campaigns, h.camp);
      inc(d.countries, h.c || "Unknown"); inc(d.cities, h.city ? `${h.city}, ${h.c || "?"}` : "Unknown");
    }
  }
  d.masks = [...seen.values()].sort((a, b) => a - b);
  d.uniques = d.masks.length;
  for (const m of d.masks) for (let i = 0; i < 24; i++) if (m & (1 << i)) d.uHours[i]++;
  return d;
}

/** What one accepted request becomes (the blob value). */
export function makeHit(body, { hour, visitor, country, city }) {
  const pg = cleanPath(body.p);
  if (!pg) return null;
  const t = body.t === "e" ? "e" : "v";
  if (t === "e" && !EVENTS.includes(body.e)) return null;
  const r = cleanRef(body.r);
  const src = tag(body.source) || (r === "internal" ? "" : r);
  const camp = [tag(body.source), tag(body.medium), tag(body.campaign)].filter(Boolean).join(" / ");
  const d = ["mobile", "tablet", "desktop"].includes(body.d) ? body.d : "desktop";
  return { t, e: t === "e" ? body.e : undefined, p: pg.path, l: pg.lang, r, src, camp, d, h: hour, v: visitor, c: country || "", city: (city || "").slice(0, 60) };
}

export async function sha256hex(s) {
  const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s));
  return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
}

export function dayList(from, to) {
  const out = [], d = new Date(from + "T00:00:00Z"), end = new Date(to + "T00:00:00Z");
  while (d <= end && out.length < 800) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
  return out;
}
