// POST /api/hit: one page view or event from assets/hit.js. Every answer is an empty 204.
import { getStore } from "@netlify/blobs";
import { isBot, makeHit, parts, sha256hex } from "../lib/stats.mjs";

const recent = new Map(); // ip -> [minute, count]; per function instance

export default async (req, context) => {
  const none = new Response(null, { status: 204, headers: { "cache-control": "no-store" } });
  try {
    if (req.method !== "POST") return none;
    const H = req.headers, ua = H.get("user-agent") || "";
    if (isBot(ua) || H.get("dnt") === "1" || H.get("sec-gpc") === "1" || /prefetch|prerender/i.test(H.get("sec-purpose") || H.get("purpose") || "")) return none;
    const site = H.get("sec-fetch-site");
    if (site && site !== "same-origin") return none;
    const origin = H.get("origin");
    if (origin && new URL(origin).host !== new URL(req.url).host) return none;
    const ip = context.ip || H.get("x-nf-client-connection-ip") || "0";
    const min = Math.floor(Date.now() / 60000), r = recent.get(ip);
    if (r && r[0] === min) { if (++r[1] > 60) return none; } else recent.set(ip, [min, 1]);
    if (recent.size > 5000) recent.clear();
    const text = await req.text();
    if (text.length > 1024) return none;
    const body = JSON.parse(text);
    if (!body || typeof body !== "object") return none;

    const { day, hour } = parts();
    const store = getStore("stats");
    // the day's salt: made by the first visit of the day, deleted by the rollup after midnight
    let salt = await store.get(`salt/${day}`);
    if (!salt) {
      await store.set(`salt/${day}`, [...crypto.getRandomValues(new Uint8Array(32))].map((x) => x.toString(16).padStart(2, "0")).join(""), { onlyIfNew: true });
      salt = await store.get(`salt/${day}`);
    }
    const visitor = (await sha256hex(salt + ip + ua)).slice(0, 16);
    const hit = makeHit(body, { hour, visitor, country: context.geo?.country?.name || context.geo?.country?.code, city: context.geo?.city });
    if (!hit) return none;
    await store.setJSON(`h/${day}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}`, hit);
  } catch { /* stats must never break the site */ }
  return none;
};

export const config = { path: "/api/hit" };
