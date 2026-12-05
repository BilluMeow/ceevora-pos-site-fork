# Ceevora POS website

Static marketing site for Ceevora POS (point of sale for Saudi Arabia). One page, English and Arabic, no build step.

- `index.html` – page structure
- `style.css` – styles, including the liquid-glass material (nav, hero buttons, chips, video card, ZATCA panel, demo form)
- `app.js` – language switch, screenshot gallery, business-type tabs, FAQ, demo form (opens an email draft to info@ceevora.com)
- `strings.js` – every English and Arabic string
- `assets/` – product screenshots (WebP) and logo; `assets/ar/` holds the Arabic (right-to-left) versions shown on the Arabic page, rendered by `~/ceevora-video/siteshots.py` from the same Arabic rebuilds as the Arabic film

## Settings (config.js)
Everything the team needs to switch on lives in `config.js`. Empty values keep a feature hidden:

| Setting | What it turns on |
| --- | --- |
| `whatsapp` | Floating WhatsApp chat button with a ready-made message |
| `youtubeId` / `youtubeIdAr` | The marketing video in the "Watch the tour" pop-up; Arabic visitors get the Arabic one |
| `plans` | The "Compare plans" table (see the example in config.js) |
| `demoUrl` | "Try the live demo" button in the hero |
| `gaId` | Google Analytics 4, loaded only after the visitor accepts the cookie notice; demo requests are logged as `generate_lead` |
| `pricing` | Real SAR estimates in the quote builder (otherwise it says "custom quote") |
| `customers` | "Shops running on Ceevora" section. Real customers with permission only |

## Links for ads
- Arabic ads: link to `https://notyousha.github.io/ceevora-pos-site/ar/` (the Arabic page has its own address; old `?lang=ar` links and phones set to Arabic are sent there automatically).
- Add UTM tags so each demo request email says which ad brought the visitor, e.g. `ar/?utm_source=instagram&utm_campaign=video1`.

## Ad kit (ad-kit/)
Ready-made ad images in Arabic and English: `ceevora-story-*.jpg` (1080x1920, Instagram/TikTok/Snapchat stories), `ceevora-square-*.jpg` (1080x1080 feed), `ceevora-wide-*.jpg` (1200x628, link previews / YouTube). To change the wording, edit `ad-kit/ad.html`, start `python -m http.server 8765` in the repo root and run `python ad-kit/render.py`.

## Using your own domain
1. In the repo: Settings → Pages → Custom domain → enter e.g. `www.ceevora.com`, save, tick "Enforce HTTPS".
2. At the domain registrar: add a CNAME record `www` → `notyousha.github.io`.
3. For the bare domain (`ceevora.com`) add A records to 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153.
4. Update the `canonical`, `og:url` and `og:image` links at the top of `index.html` to the new domain.

## Demo form email
The form sends requests to info@ceevora.com through FormSubmit (formsubmit.co). The very first submission sends an activation email to that inbox; click "Activate Form" once and every request after that arrives as a normal email. If sending fails, the visitor's email app opens with the details instead. The address is `email` in `config.js`.

Countries, cities and dialling codes are in `COUNTRIES` in `app.js`.

## Editing text
All English and Arabic text is in `strings.js`. After changing it (or `index.html`), run `python build.py`: it writes the English text into `index.html` and builds the Arabic page `ar/index.html` (right to left, Arabic title and description, own address). Never edit `ar/index.html` by hand.

## Search engines and AI assistants
- `sitemap.xml` lists both pages; `llms.txt` describes Ceevora in plain facts for AI assistants (keep it in step with the site).
- The `*.txt` file named like a long hex string is the IndexNow key (instant indexing on Bing and others). Ping after changes:
  `curl -X POST https://api.indexnow.org/indexnow -H "Content-Type: application/json" -d '{"host":"notyousha.github.io","key":"<key>","keyLocation":"https://notyousha.github.io/ceevora-pos-site/<key>.txt","urlList":["https://notyousha.github.io/ceevora-pos-site/","https://notyousha.github.io/ceevora-pos-site/ar/"]}'`

## Marketing video
The films are hosted on the site itself in `assets/video/` (`video` in `config.js`): `ceevora-en-*` (88 s) and `ceevora-ar-*` (104 s), each as `-1080.mp4` (Full HD), `-720.mp4` (used on slow or data-saver connections) and `-poster.jpg`. Arabic visitors get the Arabic film.

The "Watch the tour" button and the video card play it in a pop-up. Nothing downloads until someone presses play. On phones it opens full screen; Android also turns it to landscape. iPhones do not let websites force landscape, so they open the full-screen player and follow the phone's rotation.

To replace a film, export it from `~/ceevora-video` (see its README) and re-encode with the same names. A YouTube ID in `youtubeId` is only used if `video` is removed.

## Running locally
`python -m http.server` in this folder, then open http://localhost:8000.

## Landing pages (pages.py)
Nine search landing pages (business types, features, ZATCA guide) in English and Arabic. Edit the PAGES list in pages.py, then run `python build.py && python pages.py`. It also refreshes the home footers, sitemap.xml and llms.txt.

## Visitor stats (/stats/)
Same idea as ICNL's admin stats, built for a static site: `assets/hit.js` (on every page) sends one small POST per page view to `/api/hit`
(Netlify Function, stored in Netlify Blobs). No cookies, no IP addresses or user agents stored; a visitor id lives one day.
A nightly function (`stats-rollup`, 00:10 Riyadh) folds each day into `d/<day>.json`. `/stats/` (password = Netlify env `STATS_PASSWORD`)
shows today, yesterday, 7/30 days, this week/month/year, last month, last 12 months or any range, against the period before:
page views, visitors, visits, demo requests and clicks, WhatsApp clicks, visitor-to-demo rate, busiest day/hour/weekday, hourly and
weekday charts, a weekday-by-hour heat map, top and entry pages, sources, utm ad campaigns, countries, cities, devices and language,
plus CSV and a PDF report. `/stats/?demo=1` shows it with sample data.
- Only counts on ceevora.com and *.netlify.app. Bots, link previews, Do Not Track / GPC browsers and prefetches are skipped.
- Needs a CLI deploy (`bash deploy.sh`): drag-and-drop zips cannot carry functions.
- Tests: `npm test`.
