#!/usr/bin/env python3
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageEnhance
import math

APP = Path(__file__).resolve().parents[2]
OUT = APP / "db" / "seed-content" / "covers"
GAMES = APP / "db" / "seed-content" / "open-games"
OUT.mkdir(exist_ok=True)
W, H = 1200, 675
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
REG = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"
LIME = "#b7ff2e"
DARK = "#0a0a0a"


def font(size, bold=True):
    return ImageFont.truetype(FONT if bold else REG, size)


def header(im, license_name, dark=False):
    d = ImageDraw.Draw(im)
    ink = "#f7f7f2" if dark else "#171a15"
    d.text((52, 35), "PLAYSEED / GITHUB OPEN SOURCE", font=font(19), fill=ink)
    box = d.textbbox((0, 0), license_name, font=font(18))
    d.rectangle((W - box[2] - 85, 28, W - 42, 70), fill=LIME)
    d.text((W - box[2] - 64, 36), license_name, font=font(18), fill=DARK)
    return d


def footer(d, author, dark=False):
    d.text((54, 606), f"ORIGINAL AUTHOR / {author}", font=font(17, False), fill="#d5d5ce" if dark else "#4d5148")


# 2048 — original grid language, redrawn as a platform cover.
im = Image.new("RGB", (W, H), "#faf8ef")
d = header(im, "MIT")
d.text((55, 142), "2048", font=font(142), fill="#776e65")
d.text((60, 320), "移动、合并、再算一步。", font=font(30, False), fill="#776e65")
d.text((60, 372), "经典数字益智 · 完整开源原作", font=font(22, False), fill="#8f877c")
bx, by, cell, gap = 695, 105, 102, 14
d.rounded_rectangle((bx - 18, by - 18, bx + 4 * cell + 3 * gap + 18, by + 4 * cell + 3 * gap + 18), 12, fill="#bbada0")
values = [[2, 4, 8, 16], [32, 64, 128, 256], [512, 1024, 2048, 0], [4, 8, 16, 32]]
palette = {0: "#cdc1b4", 2: "#eee4da", 4: "#ede0c8", 8: "#f2b179", 16: "#f59563", 32: "#f67c5f", 64: "#f65e3b", 128: "#edcf72", 256: "#edcc61", 512: "#edc850", 1024: "#edc53f", 2048: "#edc22e"}
for row in range(4):
    for col in range(4):
        value = values[row][col]
        x, y = bx + col * (cell + gap), by + row * (cell + gap)
        d.rounded_rectangle((x, y, x + cell, y + cell), 5, fill=palette[value])
        if value:
            f = font(34 if value >= 1024 else 43)
            box = d.textbbox((0, 0), str(value), font=f)
            d.text((x + (cell - box[2]) / 2, y + (cell - box[3]) / 2 - box[1]), str(value), font=f, fill="#f9f6f2" if value > 4 else "#776e65")
footer(d, "GABRIELE CIRULLI")
im.save(OUT / "open-2048.png")

# Hextris — geometric neon composition.
im = Image.new("RGB", (W, H), "#111526")
d = header(im, "GPL-3.0+", dark=True)
d.text((55, 150), "HEXTRIS", font=font(95), fill="#f4f4ef")
d.text((60, 288), "旋转六边形，让同色块相遇。", font=font(28, False), fill="#c5c8d4")
d.text((60, 340), "旋转消除 · 原作规则完整保留", font=font(22, False), fill="#7f879f")
center = (895, 342)
colors = ["#e74c3c", "#f1c40f", "#3498db", "#2ecc71", "#9b59b6", "#e67e22"]
for radius, color, width in [(235, "#333b55", 5), (185, "#48516d", 3), (105, "#69728c", 4)]:
    points = [(center[0] + math.cos(math.pi / 3 * i) * radius, center[1] + math.sin(math.pi / 3 * i) * radius) for i in range(6)]
    d.polygon(points, outline=color, width=width)
for i, color in enumerate(colors):
    angle = math.pi / 3 * i
    next_angle = math.pi / 3 * ((i + 1) % 6)
    outer = [(center[0] + math.cos(angle) * 185, center[1] + math.sin(angle) * 185), (center[0] + math.cos(next_angle) * 185, center[1] + math.sin(next_angle) * 185)]
    inner = [(center[0] + math.cos(next_angle) * 155, center[1] + math.sin(next_angle) * 155), (center[0] + math.cos(angle) * 155, center[1] + math.sin(angle) * 155)]
    d.polygon(outer + inner, fill=color)
for x, y, color in [(760, 68, "#3498db"), (870, 50, "#f1c40f"), (1000, 82, "#e74c3c")]:
    d.rectangle((x, y, x + 52, y + 52), fill=color)
footer(d, "LOGAN ENGSTROM & CONTRIBUTORS", dark=True)
im.save(OUT / "open-hextris.png")

# Clumsy Bird — uses the preserved GPL upstream background, bird and pipe art.
bg = Image.open(GAMES / "clumsy-bird" / "data" / "img" / "bg.png").convert("RGB").resize((W, H), Image.Resampling.LANCZOS)
im = ImageEnhance.Brightness(bg).enhance(0.8)
d = header(im, "GPL-3.0", dark=True)
d.rectangle((38, 120, 670, 425), fill="#071a2bd9")
d.text((55, 142), "CLUMSY", font=font(92), fill="#ffffff")
d.text((55, 250), "BIRD", font=font(92), fill=LIME)
d.text((60, 375), "点一下，飞一点。穿过下一道间隙。", font=font(25, False), fill="#ffffff")
bird_sheet = Image.open(GAMES / "clumsy-bird" / "data" / "img" / "clumsy.png").convert("RGBA")
bird = bird_sheet.crop((0, 0, 85, 60)).resize((255, 180), Image.Resampling.NEAREST).rotate(10, expand=True, resample=Image.Resampling.BICUBIC)
im.paste(bird, (820, 245), bird)
pipe = Image.open(GAMES / "clumsy-bird" / "data" / "img" / "pipe.png").convert("RGBA")
pipe = pipe.crop((0, 0, 148, 700)).resize((125, 590), Image.Resampling.NEAREST)
im.paste(pipe, (1080, 240), pipe)
d = ImageDraw.Draw(im)
footer(d, "ELLISON LEÃO & CONTRIBUTORS", dark=True)
im.save(OUT / "open-clumsy-bird.png")

# Tower Game — uses the preserved MIT upstream block art and palette.
im = Image.new("RGB", (W, H), "#f95240")
d = ImageDraw.Draw(im)
for x in range(0, W, 80):
    d.line((x, 0, x - 260, H), fill="#ee4d3d", width=2)
d = header(im, "MIT", dark=True)
d.rectangle((38, 118, 685, 440), fill="#171a15")
d.text((55, 137), "TOWER", font=font(102), fill="#ffffff")
d.text((55, 254), "GAME", font=font(102), fill=LIME)
d.text((60, 390), "看准一瞬，把塔再堆高一层。", font=font(26, False), fill="#ffffff")
block = Image.open(GAMES / "tower-game" / "assets" / "block.png").convert("RGBA")
hook = Image.open(GAMES / "tower-game" / "assets" / "hook.png").convert("RGBA")
hook = hook.resize((45, 310), Image.Resampling.LANCZOS)
im.paste(hook, (885, 60), hook)
for i, (x, y, angle) in enumerate([(810, 365, 0), (840, 300, -3), (815, 235, 4), (850, 170, -7)]):
    item = block.resize((230, 164), Image.Resampling.LANCZOS).rotate(angle, expand=True, resample=Image.Resampling.BICUBIC)
    im.paste(item, (x, y), item)
d = ImageDraw.Draw(im)
footer(d, "BMQB, INC. / IAMKUN", dark=True)
im.save(OUT / "open-tower-game.png")

# Series mosaic.
im = Image.new("RGB", (W, H), DARK)
for i, name in enumerate(["open-2048.png", "open-hextris.png", "open-clumsy-bird.png", "open-tower-game.png"]):
    cover = Image.open(OUT / name).convert("RGB").resize((600, 338), Image.Resampling.LANCZOS)
    im.paste(cover, ((i % 2) * 600, (i // 2) * 338))
overlay = Image.new("RGBA", (W, H), (0, 0, 0, 150))
im = Image.alpha_composite(im.convert("RGBA"), overlay).convert("RGB")
d = ImageDraw.Draw(im)
d.rectangle((185, 160, 1015, 510), fill="#0a0a0aee", outline=LIME, width=3)
d.text((235, 198), "GITHUB / OPEN SOURCE", font=font(24), fill=LIME)
d.text((230, 260), "开源游戏馆", font=font(82), fill="#ffffff")
d.text((235, 390), "4 REAL GAMES · 4 LICENSES · SOURCE INCLUDED", font=font(22), fill="#d7d7d0")
d.text((235, 442), "玩芽负责策展与适配，原作归属清晰可查。", font=font(23, False), fill="#d7d7d0")
im.save(OUT / "open-source-series.png")

print("generated", *["open-2048.png", "open-hextris.png", "open-clumsy-bird.png", "open-tower-game.png", "open-source-series.png"])
