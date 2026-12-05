// node --test netlify/lib/stats.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { cleanPath, cleanRef, isBot, makeHit, parts, rollDay, dayList } from "./stats.mjs";
import { rollup } from "../functions/stats-rollup.mjs";

test("paths: Arabic folds into the same page, files and admin are skipped", () => {
  assert.deepEqual(cleanPath("/ar/cafe-pos/"), { path: "/cafe-pos", lang: "ar" });
  assert.deepEqual(cleanPath("/"), { path: "/", lang: "en" });
  assert.deepEqual(cleanPath("/ar/"), { path: "/", lang: "ar" });
  assert.deepEqual(cleanPath("/ceevora-pos-site/zatca-e-invoicing/"), { path: "/zatca-e-invoicing", lang: "en" });
  assert.equal(cleanPath("/style.css"), null);
  assert.equal(cleanPath("/stats/"), null);
  assert.equal(cleanPath("/../etc"), null);
});

test("sources and bots", () => {
  assert.equal(cleanRef("www.google.com.sa"), "google");
  assert.equal(cleanRef("l.instagram.com"), "instagram");
  assert.equal(cleanRef("internal"), "internal");
  assert.equal(cleanRef(""), "direct");
  assert.equal(cleanRef("<script>"), "direct");
  assert.ok(isBot("Mozilla/5.0 (compatible; Googlebot/2.1)"));
  assert.ok(isBot(""));
  assert.ok(!isBot("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1"));
});

test("Riyadh is UTC+3", () => {
  assert.deepEqual(parts(new Date("2026-12-04T21:30:00Z")), { day: "2026-12-05", hour: 0 });
  assert.deepEqual(dayList("2026-12-30", "2027-01-02"), ["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
});

test("a day rolls up: uniques by hour, entries only for first pages, events apart from views", () => {
  const h = (b, hour, v) => makeHit(b, { hour, visitor: v, country: "Saudi Arabia", city: "Riyadh" });
  const hits = [
    h({ t: "v", p: "/", r: "www.google.com", d: "mobile" }, 9, "a"),
    h({ t: "v", p: "/cafe-pos/", r: "internal", d: "mobile" }, 9, "a"),
    h({ t: "e", e: "demo_click", p: "/cafe-pos/", r: "internal" }, 9, "a"),
    h({ t: "v", p: "/ar/", r: "direct", d: "desktop", source: "Instagram", campaign: "Ramadan" }, 14, "b"),
    h({ t: "v", p: "/", r: "internal" }, 15, "a"),
    h({ t: "e", e: "not_allowed", p: "/" }, 15, "a"),
  ];
  assert.equal(hits[5], null);
  const d = rollDay("2026-12-04", hits);
  assert.equal(d.views, 4);
  assert.equal(d.uniques, 2);
  assert.equal(d.entries, 2);
  assert.equal(d.hours[9], 2);
  assert.equal(d.uHours[9], 1);
  assert.equal(d.uHours[15], 1);
  assert.deepEqual(d.events, { demo_click: 1 });
  assert.deepEqual(d.sources, { google: 1, instagram: 1 });
  assert.deepEqual(d.campaigns, { "instagram / ramadan": 1 });
  assert.deepEqual(d.lang, { en: 3, ar: 1 });
  assert.deepEqual(d.pages, { "/": 3, "/cafe-pos": 1 });
  assert.equal(JSON.stringify(d).includes('"a"'), false, "no visitor ids in the day file");
});

test("rollup writes day files, deletes raw hits and old salts, keeps today", async () => {
  const m = new Map();
  const store = {
    async list({ prefix }) { return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
    async get(k) { return m.has(k) ? JSON.parse(m.get(k)) : null; },
    async setJSON(k, v) { m.set(k, JSON.stringify(v)); },
    async delete(k) { m.delete(k); },
  };
  const hit = (v, hour) => makeHit({ t: "v", p: "/", r: "direct" }, { hour, visitor: v });
  await store.setJSON("h/2026-12-03/1", hit("x", 10));
  await store.setJSON("h/2026-12-03/2", hit("y", 11));
  await store.setJSON("h/2026-12-04/1", hit("x", 1));
  await store.setJSON("salt/2026-12-03", "s1");
  await store.setJSON("salt/2026-12-04", "s2");
  assert.deepEqual(await rollup(store, "2026-12-04"), ["2026-12-03"]);
  assert.equal((await store.get("d/2026-12-03.json")).uniques, 2);
  assert.equal(m.has("h/2026-12-03/1"), false);
  assert.equal(m.has("h/2026-12-04/1"), true);
  assert.equal(m.has("salt/2026-12-03"), false);
  assert.equal(m.has("salt/2026-12-04"), true);
  // a late hit for the 3rd adds on top
  await store.setJSON("h/2026-12-03/3", hit("z", 23));
  await rollup(store, "2026-12-04");
  const d = await store.get("d/2026-12-03.json");
  assert.equal(d.views, 3);
  assert.equal(d.uniques, 3);
});
