// GET /api/stats?from=YYYY-MM-DD&to=YYYY-MM-DD  (Authorization: Bearer <STATS_PASSWORD>)
// Returns one summary per day (finished days from d/<day>.json, today and yesterday live from raw hits if not rolled up yet).
import { getStore } from "@netlify/blobs";
import { dayList, emptyDay, parts, rollDay, sha256hex } from "../lib/stats.mjs";

const fails = new Map(); // ip -> [minute, count]

export default async (req, context) => {
  const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { "content-type": "application/json", "cache-control": "no-store", "x-robots-tag": "noindex" } });
  const pw = process.env.STATS_PASSWORD;
  if (!pw) return json({ error: "STATS_PASSWORD is not set on Netlify" }, 503);
  const ip = context.ip || "0", min = Math.floor(Date.now() / 60000), f = fails.get(ip);
  if (f && f[0] === min && f[1] >= 10) return json({ error: "Too many tries. Wait a minute." }, 429);
  const given = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
  if ((await sha256hex(given)) !== (await sha256hex(pw))) {
    fails.set(ip, f && f[0] === min ? [min, f[1] + 1] : [min, 1]);
    return json({ error: "Wrong password" }, 401);
  }
  const u = new URL(req.url), today = parts().day;
  const ok = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || "");
  const from = ok(u.searchParams.get("from")) ? u.searchParams.get("from") : today;
  const to = ok(u.searchParams.get("to")) ? u.searchParams.get("to") : today;
  const days = dayList(from, to > today ? today : to);
  const yesterday = new Date(Date.parse(today + "T00:00:00Z") - 864e5).toISOString().slice(0, 10);

  const store = getStore("stats");
  const live = async (day) => {
    const { blobs } = await store.list({ prefix: `h/${day}/` });
    const hits = [];
    for (let i = 0; i < blobs.length; i += 50) hits.push(...(await Promise.all(blobs.slice(i, i + 50).map((b) => store.get(b.key, { type: "json" })))));
    return hits.length ? rollDay(day, hits) : null;
  };
  const out = [];
  for (let i = 0; i < days.length; i += 40) {
    out.push(...(await Promise.all(days.slice(i, i + 40).map(async (day) => {
      if (day === today) return (await live(day)) || emptyDay(day);
      const d = await store.get(`d/${day}.json`, { type: "json" });
      if (d) return d;
      return (day === yesterday && (await live(day))) || emptyDay(day);
    }))));
  }
  for (const d of out) delete d.masks; // the page only needs counts
  return json({ today, tz: "Asia/Riyadh", from, to, days: out, generated: new Date().toISOString() });
};

export const config = { path: "/api/stats" };
