"""Build the deployable site into dist/.

Usage:
    python tools/build.py --url https://your-domain.tld [--email contact@...] [--allow-todo]
    (or set the SITE_URL and CONTACT_EMAIL environment variables, e.g. in Cloudflare Pages)

* Copies only the public files (index.html, 404.html, assets/, src/) — never data/, tools/, deploy/.
* Replaces __SITE_URL__ placeholders and the siteUrl / contactEmail values in src/config.js.
* Generates the static pages (laws/, guides/) with tools/build_pages.mjs (requires Node.js).
* Writes robots.txt and sitemap.xml (home page and every static page).
* Writes _headers (security headers for Cloudflare Pages; same policy as deploy/Caddyfile.dpra).
* Refuses to build while src/config.js still contains TODO values (unless --allow-todo).
"""
import argparse
import datetime
import os
import re
import shutil
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
PUBLIC = ["index.html", "404.html", "assets", "src"]

# Security headers for Cloudflare Pages (keep in sync with deploy/Caddyfile.dpra and tools/serve.py).
HEADERS = """/*
  Strict-Transport-Security: max-age=31536000; includeSubDomains
  Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'none'; frame-ancestors 'none'
  X-Content-Type-Options: nosniff
  X-Frame-Options: DENY
  Referrer-Policy: no-referrer
  Permissions-Policy: camera=(), microphone=(), geolocation=(), payment=(), usb=()
  Cross-Origin-Opener-Policy: same-origin
  Cache-Control: no-cache
"""


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--url", default=os.environ.get("SITE_URL"), help="Public base URL (or SITE_URL env var)")
    ap.add_argument("--email", default=os.environ.get("CONTACT_EMAIL") or None, help="Contact e-mail, overrides src/config.js (or CONTACT_EMAIL env var)")
    ap.add_argument("--allow-todo", action="store_true", help="Build even if TODO placeholders remain")
    a = ap.parse_args()
    if not a.url:
        sys.exit("Give --url or set the SITE_URL environment variable")
    url = a.url.rstrip("/")
    if not re.match(r"^https://[a-z0-9.-]+\.[a-z]{2,}$", url):
        sys.exit("--url must look like https://example.com")

    # Empty dist/ (keep the folder itself: a local server may be running in it on Windows).
    os.makedirs(DIST, exist_ok=True)
    for name in os.listdir(DIST):
        p = os.path.join(DIST, name)
        shutil.rmtree(p) if os.path.isdir(p) else os.remove(p)
    for p in PUBLIC:
        src = os.path.join(ROOT, p)
        dst = os.path.join(DIST, p)
        if os.path.isdir(src):
            shutil.copytree(src, dst, ignore=shutil.ignore_patterns("__pycache__", "*.map"))
        else:
            shutil.copy2(src, dst)

    # Static content pages (laws/, guides/) generated from the knowledge base.
    subprocess.run(["node", os.path.join(ROOT, "tools", "build_pages.mjs"), DIST], check=True)
    with open(os.path.join(DIST, "pages.txt"), encoding="utf-8") as fh:
        page_paths = [p.strip() for p in fh if p.strip()]
    os.remove(os.path.join(DIST, "pages.txt"))

    # Placeholders in every HTML file
    for base, _, files in os.walk(DIST):
        for name in files:
            if not name.endswith(".html"):
                continue
            f = os.path.join(base, name)
            with open(f, encoding="utf-8") as fh:
                t = fh.read().replace("__SITE_URL__", url)
            with open(f, "w", encoding="utf-8") as fh:
                fh.write(t)

    # Search engine ownership verification (Google Search Console, Bing Webmaster Tools): set the
    # GOOGLE_SITE_VERIFICATION / BING_SITE_VERIFICATION environment variables to the "content" value
    # of the HTML tag each service gives you. Added to the home page only.
    verif = [("google-site-verification", os.environ.get("GOOGLE_SITE_VERIFICATION")),
             ("msvalidate.01", os.environ.get("BING_SITE_VERIFICATION"))]
    # Accept either the bare code or the whole <meta ...> tag pasted as is.
    def code(v):
        if not v:
            return None
        m = re.search(r'content\s*=\s*["\']?([A-Za-z0-9_\-]+)', v)
        v = (m.group(1) if m else v).strip()
        return v if re.match(r"^[A-Za-z0-9_\-]+$", v) else None
    tags = "".join(f'  <meta name="{n}" content="{code(v)}">\n' for n, v in verif if code(v))
    if any(v and not code(v) for _, v in verif):
        print("WARNING: a site verification variable was ignored (unrecognised format)")
    if tags:
        home = os.path.join(DIST, "index.html")
        with open(home, encoding="utf-8") as fh:
            t = fh.read()
        with open(home, "w", encoding="utf-8") as fh:
            fh.write(t.replace("</head>", tags + "</head>", 1))

    # Config values
    cfg = os.path.join(DIST, "src", "config.js")
    with open(cfg, encoding="utf-8") as fh:
        t = fh.read()
    t = re.sub(r"siteUrl: '[^']*'", f"siteUrl: '{url}'", t)
    if a.email:
        t = re.sub(r"contactEmail: '[^']*'", f"contactEmail: '{a.email}'", t)
    with open(cfg, "w", encoding="utf-8") as fh:
        fh.write(t)
    if re.search(r"'[^'\n]*TODO[^'\n]*'", t):
        msg = "src/config.js still contains TODO values (contact e-mail?). Use --email or edit config.js."
        if not a.allow_todo:
            os.remove(os.path.join(DIST, "index.html"))  # leave no deployable build behind
            sys.exit("ERROR: " + msg)
        print("WARNING: " + msg)

    today = datetime.date.today().isoformat()
    with open(os.path.join(DIST, "robots.txt"), "w", encoding="utf-8") as fh:
        fh.write(f"User-agent: *\nAllow: /\nSitemap: {url}/sitemap.xml\n")
    with open(os.path.join(DIST, "sitemap.xml"), "w", encoding="utf-8") as fh:
        fh.write(
            '<?xml version="1.0" encoding="UTF-8"?>\n'
            '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
            f"  <url><loc>{url}/</loc><lastmod>{today}</lastmod></url>\n"
            + "".join(f"  <url><loc>{url}{p}</loc><lastmod>{today}</lastmod></url>\n" for p in page_paths)
            + "</urlset>\n"
        )

    with open(os.path.join(DIST, "_headers"), "w", encoding="utf-8") as fh:
        fh.write(HEADERS)

    n = sum(len(fs) for _, _, fs in os.walk(DIST))
    print(f"Built {n} files into {DIST} for {url}")


if __name__ == "__main__":
    main()
