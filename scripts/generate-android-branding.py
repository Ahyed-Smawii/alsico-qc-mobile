"""Generates the Android launcher icons and splash screens from the existing
ALSICO QC brand badge and wordmark (no external assets or network access).

Usage: python scripts/generate-android-branding.py
"""

from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent.parent
RES = ROOT / "android" / "app" / "src" / "main" / "res"
FONTS = Path("C:/Windows/Fonts")
FONT_BOLD = FONTS / "segoeuib.ttf"
FONT_SEMIBOLD = FONTS / "seguisb.ttf" if (FONTS / "seguisb.ttf").exists() else FONT_BOLD

NAVY = (22, 34, 53)          # #162235 — top navigation / brand background
ORANGE = (217, 97, 28)       # #D9611C — .qc-brand-badge
ORANGE_SOFT = (224, 122, 59) # #E07A3B — "QC" highlight
WHITE = (255, 255, 255)
SUB_MUTED = (194, 204, 218)  # #C2CCDA — subtitle

DENSITIES = {
    "mdpi": 1.0,
    "hdpi": 1.5,
    "xhdpi": 2.0,
    "xxhdpi": 3.0,
    "xxxhdpi": 4.0,
}

SPLASH_SIZES = {
    "drawable/splash.png": (480, 320),
    "drawable-land-mdpi/splash.png": (480, 320),
    "drawable-land-hdpi/splash.png": (800, 480),
    "drawable-land-xhdpi/splash.png": (1280, 720),
    "drawable-land-xxhdpi/splash.png": (1600, 960),
    "drawable-land-xxxhdpi/splash.png": (1920, 1280),
    "drawable-port-mdpi/splash.png": (320, 480),
    "drawable-port-hdpi/splash.png": (480, 800),
    "drawable-port-xhdpi/splash.png": (720, 1280),
    "drawable-port-xxhdpi/splash.png": (960, 1600),
    "drawable-port-xxxhdpi/splash.png": (1280, 1920),
}


def font_for_height(font_path, glyph, target_height):
    size = max(8, int(target_height * 1.4))
    while size > 4:
        font = ImageFont.truetype(str(font_path), size)
        box = font.getbbox(glyph)
        height = box[3] - box[1]
        if height <= target_height:
            return font
        size -= 1
    return ImageFont.truetype(str(font_path), 8)


def draw_centered_glyph(draw, center, glyph, font, fill):
    box = draw.textbbox((0, 0), glyph, font=font)
    x = center[0] - (box[0] + box[2]) / 2
    y = center[1] - (box[1] + box[3]) / 2
    draw.text((x, y), glyph, font=font, fill=fill)


def make_badge_image(size, round_shape=False, with_background=True):
    scale = 4
    canvas = Image.new("RGBA", (size * scale, size * scale), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    full = size * scale
    if with_background:
        if round_shape:
            draw.ellipse((0, 0, full - 1, full - 1), fill=ORANGE)
        else:
            draw.rounded_rectangle((0, 0, full - 1, full - 1), radius=int(full * 0.22), fill=ORANGE)
    glyph = "A"
    target = full * (0.60 if with_background and not round_shape else 0.58)
    font = font_for_height(FONT_BOLD, glyph, target)
    draw_centered_glyph(draw, (full / 2, full / 2), glyph, font, WHITE)
    return canvas.resize((size, size), Image.LANCZOS)


def save_png(image, relative_path):
    path = RES / relative_path
    path.parent.mkdir(parents=True, exist_ok=True)
    image.save(path, optimize=True)
    return path


def make_adaptive_foreground(size):
    scale = 4
    canvas = Image.new("RGBA", (size * scale, size * scale), (0, 0, 0, 0))
    draw = ImageDraw.Draw(canvas)
    full = size * scale
    glyph = "A"
    target = full * (48 / 108)
    font = font_for_height(FONT_BOLD, glyph, target)
    draw_centered_glyph(draw, (full / 2, full / 2), glyph, font, WHITE)
    return canvas.resize((size, size), Image.LANCZOS)


def measured_tracked_width(draw, text, font, tracking):
    width = 0.0
    for index, char in enumerate(text):
        width += draw.textlength(char, font=font)
        if index < len(text) - 1:
            width += tracking
    return width


def draw_tracked(draw, x, baseline_anchor_y, text, font, fill, tracking):
    cursor = x
    for char in text:
        draw.text((cursor, baseline_anchor_y), char, font=font, fill=fill)
        cursor += draw.textlength(char, font=font) + tracking


def draw_wordmark(draw, center_y, min_dim, title_size, sub_size):
    title = "ALSICO"
    accent = "QC"
    gap_size = max(10, round(min_dim * 0.072))
    title_font = ImageFont.truetype(str(FONT_BOLD), title_size)
    accent_font = ImageFont.truetype(str(FONT_BOLD), title_size)
    sub_font = ImageFont.truetype(str(FONT_SEMIBOLD), sub_size)
    gap_font = ImageFont.truetype(str(FONT_BOLD), gap_size)
    title_track = title_size * 0.035
    sub_track = max(1.0, sub_size * 0.14)

    title_box = title_font.getbbox(title)
    title_h = title_box[3] - title_box[1]
    sub_box = sub_font.getbbox("CONTRÔLE FINAL")
    sub_h = sub_box[3] - sub_box[1]

    width_title = measured_tracked_width(draw, title, title_font, title_track)
    width_gap = draw.textlength(" ", font=gap_font)
    width_accent = measured_tracked_width(draw, accent, accent_font, title_track)
    total_title_width = width_title + width_gap + width_accent
    start_x = (draw.im.size[0] - total_title_width) / 2

    # Pillow positions glyphs by their font ascender box, so offset by the bbox
    # top to center the visible glyphs on title_center_y.
    title_y = center_y - (title_box[1] + title_box[3]) / 2
    draw_tracked(draw, start_x, title_y, title, title_font, WHITE, title_track)
    draw_tracked(
        draw,
        start_x + width_title + width_gap,
        title_y,
        accent,
        accent_font,
        ORANGE_SOFT,
        title_track,
    )

    title_glyph_bottom = title_y + title_box[3]
    sub_gap = max(6, min_dim * 0.030)
    sub_y = title_glyph_bottom + sub_gap - sub_box[1]
    sub_text = "CONTRÔLE FINAL"
    sub_width = measured_tracked_width(draw, sub_text, sub_font, sub_track)
    sub_x = (draw.im.size[0] - sub_width) / 2
    draw_tracked(draw, sub_x, sub_y, sub_text, sub_font, SUB_MUTED, sub_track)
    return title_glyph_bottom + sub_gap + sub_h


def make_splash(width, height):
    scale = 2
    image = Image.new("RGB", (width * scale, height * scale), NAVY)
    draw = ImageDraw.Draw(image)
    w, h = image.size
    min_dim = min(w, h)
    badge_size = round(min_dim * 0.22)
    badge = make_badge_image(badge_size, round_shape=False, with_background=True)
    title_size = max(24, round(min_dim * 0.105))
    sub_size = max(11, round(min_dim * 0.030))
    title_box = ImageFont.truetype(str(FONT_BOLD), title_size).getbbox("ALSICO")
    sub_box = ImageFont.truetype(str(FONT_SEMIBOLD), sub_size).getbbox("CONTRÔLE FINAL")
    title_h = title_box[3] - title_box[1]
    sub_h = sub_box[3] - sub_box[1]
    gap_badge = round(min_dim * 0.065)
    gap_sub = round(min_dim * 0.030)
    total_height = badge_size + gap_badge + title_h + gap_sub + sub_h
    top = round((h - total_height) / 2)

    image.paste(badge, (round((w - badge_size) / 2), top), badge)
    title_center_y = top + badge_size + gap_badge + title_h / 2
    draw_wordmark(draw, title_center_y, min_dim, title_size, sub_size)
    return image.resize((width, height), Image.LANCZOS)


def main():
    for density, factor in DENSITIES.items():
        legacy = round(48 * factor)
        foreground = round(108 * factor)
        save_png(make_badge_image(legacy), f"mipmap-{density}/ic_launcher.png")
        save_png(make_badge_image(legacy, round_shape=True), f"mipmap-{density}/ic_launcher_round.png")
        save_png(make_adaptive_foreground(foreground), f"mipmap-{density}/ic_launcher_foreground.png")
    for relative_path, (width, height) in SPLASH_SIZES.items():
        save_png(make_splash(width, height).convert("RGB"), relative_path)
    print("Android branding resources generated.")


if __name__ == "__main__":
    main()
