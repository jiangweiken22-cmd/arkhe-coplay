from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).parent / "covers"
OUT.mkdir(exist_ok=True)
W, H = 1200, 675
FONT = "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc"
REG = "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc"

def font(size, bold=True):
    return ImageFont.truetype(FONT if bold else REG, size)

def base(color):
    im = Image.new("RGB", (W, H), color)
    d = ImageDraw.Draw(im)
    d.text((54, 38), "ARKHE COPLAY / ORIGINAL INTERACTIVE", font=font(20), fill=colors["ink"] if color != colors["dark"] else colors["paper"])
    return im, d

def label(d, text, xy, bg, fg):
    x, y = xy
    box = d.textbbox((0, 0), text, font=font(20))
    d.rounded_rectangle((x, y, x + box[2] + 30, y + 42), 20, fill=bg)
    d.text((x + 15, y + 6), text, font=font(20), fill=fg)

def title(d, lines, xy, fg, size=84):
    x, y = xy
    for line in lines:
        d.text((x, y), line, font=font(size), fill=fg, stroke_width=0)
        y += int(size * 1.15)

colors = {"dark": "#0a0a0a", "lime": "#b7ff2e", "paper": "#fafafa", "ink": "#171a15"}

im, d = base(colors["dark"])
for x, y, word, angle in [(800, 90, "OKR", -8), (990, 230, "周报", 7), (730, 340, "复盘", 4), (960, 500, "会议", -5)]:
    d.rounded_rectangle((x, y, x + 150, y + 90), 8, fill=colors["paper"])
    d.text((x + 25, y + 20), word, font=font(34), fill=colors["ink"])
d.rounded_rectangle((730, 420, 840, 550), 30, fill=colors["lime"])
d.rectangle((755, 465, 775, 485), fill=colors["ink"])
d.rectangle((795, 465, 815, 485), fill=colors["ink"])
label(d, "芽芽宇宙 / EP01", (56, 125), colors["lime"], colors["ink"])
title(d, ["周报", "逃离计划"], (52, 195), colors["paper"], 105)
d.text((58, 515), "周五 17:59，不接任何一份‘简单改改’。", font=font(26, False), fill="#bdc5b5")
im.save(OUT / "weekly-escape.png")

im, d = base("#f2f0e8")
d.rectangle((720, 95, 1090, 565), fill=colors["lime"])
d.rectangle((692, 68, 1062, 538), fill="#fffdf6", outline=colors["ink"], width=3)
for y in range(145, 465, 66):
    d.line((745, y, 1000, y), fill="#a4a79d", width=3)
d.ellipse((760, 190, 950, 380), fill="#181a16")
d.text((803, 230), "改", font=font(84), fill=colors["paper"])
label(d, "芽芽宇宙 / EP02", (56, 115), colors["ink"], colors["paper"])
title(d, ["甲方意见", "分拣所"], (52, 200), colors["ink"], 88)
d.text((58, 520), "把‘正常推进’和‘今天就要’分开。", font=font(26, False), fill="#5c6157")
im.save(OUT / "client-sorter.png")

im, d = base("#bce5df")
d.ellipse((880, 85, 1030, 235), fill="#fff3a6")
d.rectangle((0, 500, W, H), fill="#816149")
d.rounded_rectangle((805, 205, 840, 535), 16, fill="#285e42")
for box, color in [((690, 265, 825, 340), "#4d8b50"), ((830, 315, 980, 395), "#4d8b50"), ((690, 390, 825, 465), "#4d8b50")]:
    d.ellipse(box, fill=color)
d.ellipse((720, 320, 790, 390), fill="#ff8066")
d.ellipse((895, 390, 965, 460), fill="#ff8066")
label(d, "小满的天台 / DAY 06", (56, 115), "#18332f", "#efffbd")
title(d, ["天台", "种菜日记"], (52, 195), "#18332f", 100)
d.text((58, 520), "照顾是持续的小动作，不是一次用力过猛。", font=font(26, False), fill="#18332f")
im.save(OUT / "rooftop-garden.png")

im, d = base("#15132a")
d.ellipse((870, 80, 1030, 240), fill="#ffe66d")
d.rectangle((680, 265, 1100, 610), fill="#211d3c", outline="#5e567f", width=3)
d.rectangle((720, 305, 1060, 550), fill="#f8f4ff")
d.line((890, 305, 890, 550), fill="#5e567f", width=3)
d.line((720, 425, 1060, 425), fill="#5e567f", width=3)
d.ellipse((840, 350, 940, 450), fill="#ffe66d")
d.text((866, 367), "夜", font=font(50), fill="#15132a")
label(d, "城市夜行记录 / 23:47", (56, 115), "#b7ff2e", "#15132a")
title(d, ["情绪", "便利店"], (52, 195), "#f8f4ff", 100)
d.text((58, 520), "这里没有‘想开点’，只有认真听完一句话。", font=font(26, False), fill="#aaa2c9")
im.save(OUT / "night-store.png")

print("generated", len(list(OUT.glob('*.png'))), "covers")
