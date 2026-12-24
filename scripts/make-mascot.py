#!/usr/bin/env python3
"""Tapino mascot GIF: black/gold 3D-ish character, cloche hat, NFC waves,
Persian speech bubble with correct shaping (arabic_reshaper + bidi)."""
import math
from PIL import Image, ImageDraw, ImageFont, ImageFilter
import arabic_reshaper
from bidi.algorithm import get_display

W, H = 720, 460
FRAMES = 28
FONT_BOLD = "/usr/share/fonts/truetype/noto/NotoSansArabic-Bold.ttf"
FONT_XB = FONT_BOLD
import os


def fa(text):
    # Pillow here has libraqm: native shaping is correct; reshaper+bidi would double-shape.
    return text

def font(path, size):
    return ImageFont.truetype(path, size)

def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))

def vgrad(size, top, bottom):
    img = Image.new("RGB", size, top)
    d = ImageDraw.Draw(img)
    for y in range(size[1]):
        d.line([(0, y), (size[0], y)], fill=lerp(top, bottom, y / max(1, size[1] - 1)))
    return img

def ellipse_grad(size, top, bottom):
    """Shaded ellipse sprite for 3D-ish volume."""
    img = vgrad(size, top, bottom).convert("RGBA")
    mask = Image.new("L", size, 0)
    ImageDraw.Draw(mask).ellipse([0, 0, size[0] - 1, size[1] - 1], fill=255)
    img.putalpha(mask)
    return img

def rounded(d, box, r, **kw):
    d.rounded_rectangle(box, radius=r, **kw)

def draw_frame(i):
    t = i / FRAMES
    bounce = abs(math.sin(t * math.pi * 2)) * 10
    wave = math.sin(t * math.pi * 4)  # arm wave
    blink = 1 if (i % 14) in (12, 13) else 0

    img = vgrad((W, H), (26, 24, 30), (8, 8, 10)).convert("RGBA")
    d = ImageDraw.Draw(img, "RGBA")
    # gold glow + floor
    glow = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(glow)
    gd.ellipse([60, 60, 420, 420], fill=(245, 166, 35, 46))
    img.alpha_composite(glow.filter(ImageFilter.GaussianBlur(60)))
    d = ImageDraw.Draw(img, "RGBA")
    d.ellipse([110, 398, 380, 432], fill=(0, 0, 0, 130))  # shadow

    cx, base = 245, 405 - bounce  # mascot center x, feet y

    # legs / shoes
    for dx in (-42, 42):
        d.rounded_rectangle([cx + dx - 26, base - 26, cx + dx + 30, base], radius=13, fill=(20, 20, 24, 255), outline=(245, 166, 35, 255), width=3)
    # body: shaded gold capsule
    body = ellipse_grad((190, 210), (255, 205, 92), (196, 118, 8))
    img.alpha_composite(body, (cx - 95, int(base - 235)))
    d = ImageDraw.Draw(img, "RGBA")
    d.ellipse([cx - 95, base - 235, cx + 95, base - 25], outline=(120, 70, 0, 255), width=4)
    # belly highlight
    d.ellipse([cx - 58, base - 150, cx + 58, base - 40], fill=(255, 236, 190, 120))
    # bow tie (waiter vibe)
    d.polygon([(cx, base - 168), (cx - 34, base - 184), (cx - 34, base - 152)], fill=(24, 24, 28, 255))
    d.polygon([(cx, base - 168), (cx + 34, base - 184), (cx + 34, base - 152)], fill=(24, 24, 28, 255))
    d.ellipse([cx - 9, base - 177, cx + 9, base - 159], fill=(245, 166, 35, 255))

    # left arm holding phone with menu
    d.line([(cx - 82, base - 150), (cx - 138, base - 96)], fill=(196, 118, 8, 255), width=26)
    d.ellipse([cx - 154, base - 112, cx - 122, base - 80], fill=(255, 205, 92, 255), outline=(120, 70, 0, 255), width=3)
    rounded(d, [cx - 196, base - 196, cx - 140, base - 92], 12, fill=(16, 16, 20, 255), outline=(245, 166, 35, 255), width=3)
    rounded(d, [cx - 188, base - 186, cx - 148, base - 104], 7, fill=(250, 247, 240, 255))
    for k in range(3):
        y = base - 168 + k * 22
        d.line([(cx - 180, y), (cx - 156, y)], fill=(184, 178, 164, 255), width=5)
    d.ellipse([cx - 176, base - 186, cx - 160, base - 172], fill=(245, 166, 35, 255))

    # right arm waving
    ang = -0.9 + wave * 0.45
    hx = cx + 84 + math.cos(ang) * 78
    hy = base - 158 + math.sin(ang) * 78
    d.line([(cx + 80, base - 150), (hx, hy)], fill=(196, 118, 8, 255), width=26)
    d.ellipse([hx - 20, hy - 20, hx + 20, hy + 20], fill=(255, 205, 92, 255), outline=(120, 70, 0, 255), width=3)
    for k in range(3):  # fingers
        fa_ = ang - 0.5 + k * 0.5
        d.line([(hx, hy), (hx + math.cos(fa_) * 30, hy + math.sin(fa_) * 30)], fill=(255, 205, 92, 255), width=9)

    # head
    head = ellipse_grad((168, 150), (255, 224, 150), (232, 164, 52))
    img.alpha_composite(head, (cx - 84, int(base - 372)))
    d = ImageDraw.Draw(img, "RGBA")
    d.ellipse([cx - 84, base - 372, cx + 84, base - 222], outline=(120, 70, 0, 255), width=4)
    # cheeks
    d.ellipse([cx - 66, base - 282, cx - 34, base - 258], fill=(255, 120, 90, 110))
    d.ellipse([cx + 34, base - 282, cx + 66, base - 258], fill=(255, 120, 90, 110))
    # eyes
    for dx in (-34, 34):
        if blink:
            d.line([(cx + dx - 14, base - 308), (cx + dx + 14, base - 308)], fill=(30, 22, 10, 255), width=6)
        else:
            d.ellipse([cx + dx - 15, base - 326, cx + dx + 15, base - 292], fill=(255, 255, 255, 255))
            d.ellipse([cx + dx - 8, base - 318, cx + dx + 8, base - 298], fill=(30, 22, 10, 255))
            d.ellipse([cx + dx - 3, base - 315, cx + dx + 3, base - 307], fill=(255, 255, 255, 255))
    # brows + smile
    d.arc([cx - 52, base - 342, cx - 16, base - 318], 200, 330, fill=(90, 55, 0, 255), width=6)
    d.arc([cx + 16, base - 342, cx + 52, base - 318], 210, 340, fill=(90, 55, 0, 255), width=6)
    d.arc([cx - 34, base - 300, cx + 34, base - 252], 15, 165, fill=(90, 40, 0, 255), width=7)

    # cloche hat (logo dome) with shine + knob
    dome = ellipse_grad((196, 120), (70, 70, 80), (18, 18, 22))
    dome = dome.crop((0, 0, 196, 62))
    img.alpha_composite(dome, (cx - 98, int(base - 424)))
    d = ImageDraw.Draw(img, "RGBA")
    d.arc([cx - 98, base - 424, cx + 98, base - 304], 180, 360, fill=(245, 166, 35, 255), width=5)
    d.rounded_rectangle([cx - 108, base - 368, cx + 108, base - 354], radius=7, fill=(245, 166, 35, 255))
    d.ellipse([cx - 13, base - 444, cx + 13, base - 418], fill=(255, 190, 69, 255), outline=(120, 70, 0, 255), width=3)
    d.arc([cx - 72, base - 414, cx + 30, base - 340], 190, 300, fill=(255, 255, 255, 150), width=8)

    # NFC waves pulsing near waving hand
    for k in range(3):
        phase = (t * 2 + k / 3) % 1
        r = 26 + phase * 46
        alpha = int(230 * (1 - phase))
        d.arc([hx + 26 - r, hy - 40 - r, hx + 26 + r, hy - 40 + r], -55, 55,
              fill=(255, 190, 69, alpha), width=7)

    # speech bubble (scales in first frames)
    grow = min(1.0, 0.55 + i * 0.16)
    bw, bh = int(356 * grow), int(168 * grow)
    bx, by = W - bw - 26, 34
    rounded(d, [bx, by, bx + bw, by + bh], 28, fill=(255, 252, 244, 255), outline=(245, 166, 35, 255), width=5)
    d.polygon([(bx + 36, by + bh - 6), (bx + 6, by + bh + 42), (bx + 92, by + bh - 4)],
              fill=(255, 252, 244, 255), outline=(245, 166, 35, 255))
    if grow >= 1.0:
        lines = ["منو می‌خوای برای کافه‌ت؟", "بدون هیچ هزینه‌ای", "بسپارش به ما!"]
        sizes = [27, 27, 33]
        y = by + 18
        for line, size in zip(lines, sizes):
            f = font(FONT_XB, size)
            txt = fa(line)
            color = (176, 106, 0) if size == 33 else (28, 26, 21)
            d.text((bx + bw / 2, y), txt, font=f, fill=color + (255,),
                   anchor="ma", direction="rtl", language="fa")
            y += size + 16
    # brand
    f = font("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 25)
    d.text((W - 150, H - 44), "Tapino", font=f, fill=(255, 190, 69, 255))
    d.text((330, H - 44), fa("منوی هوشمند، فقط با یک تپ"), font=font(FONT_BOLD, 22), fill=(245, 242, 234, 255), anchor="ra", direction="rtl", language="fa")
    return img.convert("RGB")

frames = [draw_frame(i) for i in range(FRAMES)]
frames[0].save("/home/hatch/workspace/tapino/assets/tapino-mascot.gif",
               save_all=True, append_images=frames[1:], duration=90, loop=0, optimize=True)
frames[10].save("/tmp/mascot-preview.png")
print("gif frames", len(frames))
