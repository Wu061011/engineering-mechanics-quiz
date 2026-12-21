from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

BASE = Path('/Users/wuzijun/Documents/engineering-mechanics-quiz')
OUT = BASE / 'assets' / 'icons'
OUT.mkdir(parents=True, exist_ok=True)


def make_icon(size, maskable=False):
    scale = 4
    s = size * scale
    im = Image.new('RGB', (s, s), '#0d6b59')
    d = ImageDraw.Draw(im)
    top = (29, 132, 116)
    bottom = (7, 79, 69)
    for y in range(s):
        t = y / max(1, s - 1)
        col = tuple(int(top[i] * (1 - t) + bottom[i] * t) for i in range(3))
        d.line([(0, y), (s, y)], fill=col)

    glow = Image.new('RGBA', (s, s), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse((-s * 0.35, -s * 0.55, s * 0.8, s * 0.45), fill=(255, 255, 255, 34))
    im = Image.alpha_composite(im.convert('RGBA'), glow)
    d = ImageDraw.Draw(im)

    for r, alpha in ((0.38, 40), (0.47, 26)):
        rr = s * r
        cx = cy = s / 2
        d.ellipse((cx - rr, cy - rr, cx + rr, cy + rr), outline=(255, 255, 255, alpha), width=max(2, s // 150))

    font_size = int(s * (0.47 if maskable else 0.56))
    font = ImageFont.truetype('/System/Library/Fonts/Supplemental/Songti.ttc', font_size, index=0)
    text = '力'
    box = d.textbbox((0, 0), text, font=font)
    tw, th = box[2] - box[0], box[3] - box[1]
    x = (s - tw) / 2 - box[0]
    y = (s - th) / 2 - box[1] - s * 0.015
    d.text((x + s * 0.006, y + s * 0.008), text, font=font, fill=(4, 48, 40, 110))
    d.text((x, y), text, font=font, fill=(255, 253, 246, 255))

    return im.resize((size, size), Image.LANCZOS).convert('RGB')


for size, name in [(180, 'apple-touch-icon.png'), (192, 'icon-192.png'), (512, 'icon-512.png'), (64, 'favicon.png')]:
    make_icon(size).save(OUT / name)
make_icon(512, maskable=True).save(OUT / 'icon-maskable-512.png')
print('icons done')
