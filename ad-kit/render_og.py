"""Render the link-preview cards: python ad-kit/render_og.py  (needs python -m http.server 8765 in the repo root).
Renders at 2x and downsizes so text is crisp; JPEG kept under ~300 KB for WhatsApp."""
from io import BytesIO
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

ASSETS = Path(__file__).parent.parent / "assets"
with sync_playwright() as p:
    b = p.chromium.launch()
    for lang in ("en", "ar"):
        pg = b.new_page(viewport={"width": 1200, "height": 630}, device_scale_factor=2)
        pg.goto(f"http://localhost:8765/ad-kit/og.html?lang={lang}")
        pg.wait_for_load_state("networkidle"); pg.evaluate("document.fonts.ready")
        assert pg.evaluate("[...document.images].every(i => i.complete && i.naturalWidth > 0)"), "image failed to load"
        im = Image.open(BytesIO(pg.screenshot())).convert("RGB").resize((1200, 630), Image.LANCZOS)
        out = ASSETS / f"og-{lang}.jpg"
        im.save(out, quality=88, optimize=True, progressive=True)
        print(out.name, out.stat().st_size // 1024, "KB")
        pg.close()
    b.close()
