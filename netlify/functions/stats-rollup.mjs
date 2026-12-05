// Every night at 00:10 Riyadh: fold each finished day's raw hits into d/<day>.json, delete the raw hits
// and every salt older than today (after that nobody can link yesterday's visitors to an address).
import { getStore } from "@netlify/blobs";
import { parts, rollDay } from "../lib/stats.mjs";

export async function rollup(store, today = parts().day) {
  const { blobs } = await store.list({ prefix: "h/" });
  const byDay = new Map();
  for (const b of blobs) {
    const day = b.key.slice(2, 12);
    if (day < today) (byDay.get(day) || byDay.set(day, []).get(day)).push(b.key);
  }
  for (const [day, keys] of byDay) {
    const old = await store.get(`d/${day}.json`, { type: "json" });
    const hits = [];
    for (let i = 0; i < keys.length; i += 50) hits.push(...(await Promise.all(keys.slice(i, i + 50).map((k) => store.get(k, { type: "json" })))));
    const d = rollDay(day, hits);
    if (old) merge(d, old); // a late hit after an earlier rollup
    await store.setJSON(`d/${day}.json`, d);
    for (let i = 0; i < keys.length; i += 50) await Promise.all(keys.slice(i, i + 50).map((k) => store.delete(k)));
  }
  const { blobs: salts } = await store.list({ prefix: "salt/" });
  await Promise.all(salts.filter((s) => s.key.slice(5) < today).map((s) => store.delete(s.key)));
  return [...byDay.keys()];
}

// Counts add up; uniques cannot be joined across two rollups of one day, so the masks are kept side by side.
function merge(d, o) {
  for (const k of ["views", "entries"]) d[k] += o[k];
  for (let i = 0; i < 24; i++) { d.hours[i] += o.hours[i]; d.uHours[i] += o.uHours[i]; }
  d.masks = d.masks.concat(o.masks).sort((a, b) => a - b); d.uniques = d.masks.length;
  for (const k of ["pages", "entryPages", "lang", "sources", "campaigns", "countries", "cities", "devices", "events"])
    for (const [n, v] of Object.entries(o[k])) d[k][n] = (d[k][n] || 0) + v;
}

export default async () => { await rollup(getStore("stats")); };
export const config = { schedule: "10 21 * * *" }; // 21:10 UTC = 00:10 Riyadh
