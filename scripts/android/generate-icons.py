import os
import sys
from PIL import Image, ImageDraw, ImageFont

edition = sys.argv[1] if len(sys.argv) > 1 else "player"
src = "src/assets/images/app_icon_1796843962816.jpg"
if not os.path.exists(src):
    print(f"Icon source not found at {src}, keeping default.")
    sys.exit(0)

base = Image.open(src).convert("RGBA")

if edition == "dev":
    overlay = Image.new("RGBA", base.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(overlay)
    w, h = base.size
    band_h = max(16, int(h * 0.28))
    y0 = h - band_h
    draw.rectangle([0, y0, w, h], fill=(212, 154, 56, 238))
    draw.rectangle([0, y0, w, y0 + max(2, h // 48)], fill=(255, 240, 190, 255))
    label = "DEV"
    font_size = max(12, int(band_h * 0.72))
    font = None
    for fp in (
        "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
        "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    ):
        if os.path.exists(fp):
            font = ImageFont.truetype(fp, font_size)
            break
    if font is None:
        font = ImageFont.load_default()
    bbox = draw.textbbox((0, 0), label, font=font)
    tw, th = bbox[2] - bbox[0], bbox[3] - bbox[1]
    tx = (w - tw) / 2 - bbox[0]
    ty = y0 + (band_h - th) / 2 - bbox[1]
    draw.text((tx, ty), label, font=font, fill=(17, 25, 20, 255))
    base = Image.alpha_composite(base, overlay)

densities = {
    "mipmap-mdpi": 48,
    "mipmap-hdpi": 72,
    "mipmap-xhdpi": 96,
    "mipmap-xxhdpi": 144,
    "mipmap-xxxhdpi": 192,
}
res_base = "android/app/src/main/res"
for folder, size in densities.items():
    out_dir = os.path.join(res_base, folder)
    os.makedirs(out_dir, exist_ok=True)
    resized = base.resize((size, size), Image.Resampling.LANCZOS)
    for fname in ("ic_launcher.png", "ic_launcher_round.png"):
        resized.save(os.path.join(out_dir, fname), "PNG")
    # Adaptive foreground padded inside safe zone (~72% of canvas)
    fg = Image.new("RGBA", (size, size), (13, 21, 18, 255))
    inner = int(size * 0.72)
    inner_img = base.resize((inner, inner), Image.Resampling.LANCZOS)
    off = (size - inner) // 2
    fg.paste(inner_img, (off, off), inner_img)
    fg.save(os.path.join(out_dir, "ic_launcher_foreground.png"), "PNG")

print(f"Applied {edition} icon to Android mipmap resources.")
