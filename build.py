"""Bake the text into the pages so they paint and index before JS runs.
Run after editing strings or index.html:  python build.py
- index.html      English (rewritten in place)
- ar/index.html   Arabic, right-to-left, its own URL (/ar/) so search engines and AI assistants read real Arabic HTML."""
import html, json, re
from pathlib import Path

SITE = "https://ceevora.com/"
STR = json.loads(open("strings.js", encoding="utf-8").read().split("=", 1)[1].rstrip().rstrip(";"))
AR_W = (960, 1600, 2400, 3840)


def bake(page, S):
    def fill(m):
        key = m.group(3)
        if key not in S:
            raise SystemExit(f"missing string: {key}")
        return f"{m.group(1)}{html.escape(S[key], quote=False)}</{m.group(2)}>"
    # elements with data-t="key" whose content is plain text (no child tags)
    page, n = re.subn(r'(<(\w+)\b[^>]*\bdata-t="([^"]+)"[^>]*>)[^<]*</\2>', fill, page)
    # aria-labels and placeholders that app.js would otherwise set
    page = re.sub(r'(data-t-label="([^"]+)"[^>]*?aria-label=")[^"]*"', lambda m: m.group(1) + html.escape(S.get(m.group(2), ""), quote=True) + '"', page)
    page = re.sub(r'(data-t-ph="([^"]+)"[^>]*?placeholder=")[^"]*"', lambda m: m.group(1) + html.escape(S.get(m.group(2), ""), quote=True) + '"', page)
    return page, n


def meta(page, attr, name, value):
    return re.sub(rf'(<meta {attr}="{re.escape(name)}" content=")[^"]*"', lambda m: m.group(1) + html.escape(value, quote=True) + '"', page)


src = open("index.html", encoding="utf-8").read()
# both pages point at each other with real URLs
src = re.sub(r'<link rel="alternate" hreflang="ar" href="[^"]*">', f'<link rel="alternate" hreflang="ar" href="{SITE}ar/">', src)

en, n = bake(src, STR["en"])
open("index.html", "w", encoding="utf-8", newline="\n").write(en)

A = STR["ar"]
ar, _ = bake(src, A)
ar = ar.replace('<html lang="en" dir="ltr">', '<html lang="ar" dir="rtl" data-root="../">', 1)
ar = re.sub(r"<title>[^<]*</title>", f"<title>{html.escape(A['siteTitle'], quote=False)}</title>", ar, count=1)
for attr, name, val in [("name", "description", A["metaDesc"]), ("property", "og:title", A["siteTitle"]), ("property", "og:description", A["metaDesc"]),
                        ("name", "twitter:title", A["siteTitle"]), ("name", "twitter:description", A["metaDesc"]), ("property", "og:url", SITE + "ar/"),
                        ("property", "og:locale", "ar_SA"), ("property", "og:locale:alternate", "en_US"), ("property", "og:image", SITE + "assets/og-ar.jpg?v=3"),
                        ("name", "twitter:image", SITE + "assets/og-ar.jpg?v=3"), ("property", "og:image:alt", "شاشة الكاشير ولوحة التحكم في سيڤورا POS")]:
    ar = meta(ar, attr, name, val)
ar = re.sub(r'<link rel="canonical" href="[^"]*">', f'<link rel="canonical" href="{SITE}ar/">', ar)


# Arabic screenshots from the first paint (no English image fetched first)
def ar_img(m):
    tag, k = m.group(0), m.group(1)
    tag = re.sub(r'\bsrc="[^"]*"', f'src="assets/ar/cevora-{k}-1600.webp"', tag)
    tag = re.sub(r'\bsrcset="[^"]*"', 'srcset="' + ", ".join(f"assets/ar/cevora-{k}-{w}.webp {w}w" for w in AR_W) + '"', tag)
    return tag.replace('data-l="en"', 'data-l="ar"')
ar = re.sub(r'<img\b[^>]*\bsrc="assets/cevora-(\w+?)(?:-960)?\.webp"[^>]*>', ar_img, ar)


# Arabic film on the Arabic page
ar = ar.replace('embed/eZoAXbNy2o8?playsinline=1&amp;rel=0&amp;hl=en" title="Ceevora POS tour"', 'embed/uksfEbsd5pk?playsinline=1&amp;rel=0&amp;hl=ar" title="شاهد سيڤورا POS أثناء العمل"')
assert 'uksfEbsd5pk?playsinline' in ar, "Arabic video embed not set"

# one folder down: prefix every relative URL with ../ (in-page #anchors, absolute and data: URLs untouched)
def up(u):
    return u if re.match(r"^(#|/|[a-z][a-z0-9+.-]*:)", u) else "../" + u
ar = re.sub(r'\b(src|href|poster)="([^"]+)"', lambda m: f'{m.group(1)}="{up(m.group(2))}"', ar)
ar = re.sub(r'\b(srcset|imagesrcset)="([^"]+)"', lambda m: f'{m.group(1)}="' + ", ".join(up(p.strip()) for p in m.group(2).split(",")) + '"', ar)
Path("ar").mkdir(exist_ok=True)
open("ar/index.html", "w", encoding="utf-8", newline="\n").write(ar)
print(f"filled {n} elements; wrote index.html and ar/index.html")
