"""Generate assets/og-image.png (1200x630 social sharing image), comic edition.

Requires Pillow (with FreeType and WOFF2 support). Uses the self-hosted IBM Plex .woff2 files.
Usage: python tools/make_og.py
"""
import os

from PIL import Image, ImageDraw, ImageFont

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FONTS = os.environ.get("FONTS_DIR", os.path.join(ROOT, "assets", "fonts"))
W, H = 1200, 630
PAPER, INK, MUTED, RED, CREAM, YELLOW = (241, 233, 212), (20, 20, 20), (85, 80, 74), (192, 48, 30), (255, 250, 240), (242, 194, 48)


def font(name, size):
    return ImageFont.truetype(os.path.join(FONTS, name), size)


bold = font("ibm-plex-sans-latin-600-normal.woff2", 92)
bold_s = font("ibm-plex-sans-latin-600-normal.woff2", 30)
bold_m = font("ibm-plex-sans-latin-600-normal.woff2", 38)
sans = font("ibm-plex-sans-latin-400-normal.woff2", 30)
mono = font("ibm-plex-mono-latin-500-normal.woff2", 22)

img = Image.new("RGB", (W, H), PAPER)
d = ImageDraw.Draw(img)

# halftone paper
for y in range(0, H, 8):
    for x in range(0, W, 8):
        d.ellipse((x + 3, y + 3, x + 4.6, y + 4.6), fill=(226, 217, 193))

# ink top bar with the name
d.rectangle((0, 0, W, 92), fill=INK)
d.rectangle((0, 92, W, 98), fill=RED)
x = 60
for word, col in (("THE PEOPLE ", CREAM), ("BEHIND", (255, 122, 98)), (" THE DATA", CREAM)):
    d.text((x, 28), word, font=bold_s, fill=col)
    x += d.textlength(word, font=bold_s)
label = "26 DATA PROTECTION LAWS"
d.text((W - 60 - d.textlength(label, font=mono), 34), label, font=mono, fill=(241, 233, 212))

# main panel
def panel(box, fill):
    x0, y0, x1, y1 = box
    d.rectangle((x0 + 8, y0 + 8, x1 + 8, y1 + 8), fill=INK)
    d.rectangle(box, fill=fill, outline=INK, width=4)

panel((60, 140, 760, 560), CREAM)
d.text((96, 170), "DOCUMENT.", font=bold, fill=INK)
d.text((96, 262), "MEASURE.", font=bold, fill=INK)
d.text((96, 354), "FIX.", font=bold, fill=RED)
d.text((96, 478), "Free privacy risk assessment. No account.", font=sans, fill=MUTED)

# breach panel
panel((810, 140, 1140, 560), RED)
for y in range(150, 552, 10):
    for x in range(820, 1132, 10):
        if (x - 820) + (y - 150) > 330:
            d.ellipse((x, y, x + 2.6, y + 2.6), fill=(150, 34, 20))
tag_font = font("ibm-plex-mono-latin-500-normal.woff2", 18)
d.rectangle((840, 170, 840 + 24 + d.textlength("INCIDENT RESPONSE", font=tag_font), 204), fill=YELLOW, outline=INK, width=2)
d.text((852, 175), "INCIDENT RESPONSE", font=tag_font, fill=INK)
for i, line in enumerate(("BREACHED?", "DON'T NOTIFY", "BY REFLEX.")):
    d.text((840, 240 + i * 50), line, font=bold_m, fill=(255, 255, 255))
d.rectangle((960, 440, 1100, 500), outline=(255, 255, 255), width=4)
d.text((982, 448), "72 h", font=bold_m, fill=(255, 255, 255))

out = os.path.join(ROOT, "assets", "og-image.png")
img.save(out, optimize=True)
print("wrote", out)
