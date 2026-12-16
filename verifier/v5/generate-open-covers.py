#!/usr/bin/env python3
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

APP = Path(__file__).resolve().parents[2]
OUT = APP / "db" / "seed-content" / "covers"
GAMES = APP / "db" / "seed-content" / "open-games"
OUT.mkdir(exist_ok=True)
W, H = 1200, 675
LIME = "#ee9833"
DARK = "#0a0a0a"


def font(size, bold=True):
    candidates = (
        [
            "/System/Library/Fonts/PingFang.ttc",
            "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
            "/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc",
        ]
        if bold
        else [
            "/System/Library/Fonts/PingFang.ttc",
            "/System/Library/Fonts/Supplemental/Arial.ttf",
            "/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc",
        ]
    )
    for path in candidates:
        if Path(path).exists():
            try:
                return ImageFont.truetype(path, size)
            except Exception:
                continue
    return ImageFont.load_default()


# Pure MIT Series mosaic (2048 + Tower Game only; zero GPL artwork).
im = Image.new("RGB", (W, H), DARK)
for i, name in enumerate(["open-2048.png", "open-tower-game.png"]):
    cover = Image.open(OUT / name).convert("RGB").resize((600, H), Image.Resampling.LANCZOS)
    im.paste(cover, (i * 600, 0))
overlay = Image.new("RGBA", (W, H), (0, 0, 0, 155))
im = Image.alpha_composite(im.convert("RGBA"), overlay).convert("RGB")
d = ImageDraw.Draw(im)
d.rectangle((185, 160, 1015, 510), fill="#0a0a0aee", outline=LIME, width=3)
d.text((235, 198), "GITHUB / MIT OPEN SOURCE", font=font(24), fill=LIME)
d.text((230, 260), "开源游戏馆", font=font(82), fill="#ffffff")
d.text((235, 390), "2 MIT GAMES · SOURCE & LICENSE INCLUDED", font=font(22), fill="#d7d7d0")
d.text((235, 442), "Arkhe Coplay 策展与沙箱适配，原作归属清晰可查。", font=font(23, False), fill="#d7d7d0")
im.save(OUT / "open-source-series.png")

print("generated pure-MIT open-source-series.png")
