#!/usr/bin/env python3
"""Compile the 48x48 Suikoden II / Chrono Trigger Imperial Pixel Tileset Suite v2.

Produces three drop-in 3x-density (48x48 px per cell) runtime atlases matching
the exact layout contracts of world-tileset-suite-v1, field-prop-suite-v1, and
field-terrain-suite while preserving legacy v1 assets byte-identical:

  1. game/assets/art/world-tileset-suite-v2/imperial-topdown-tiles-v2.png
     (768x384, 16 cols x 8 rows of 48x48 RGBA) + manifest.json
  2. game/assets/art/field-prop-suite-v2/imperial-field-props-v2.png
     (768x1248, 16 cols x 26 rows of 48x48 RGBA, all 216 frames) + manifest.json
  3. game/assets/art/field-terrain-suite-v2/imperial-field-terrain-v2.png
     (240x192, 5 cols x 4 rows of 48x48 RGBA, all 19 terrain tags) + manifest.json

Usage:
  python game/tools/build-imperial-tileset-v2.py --sources-dir <dir-with-master-plates>
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter

REPO = Path(__file__).resolve().parents[2]
CELL = 48

THEME_ORDER = [
    "takamine-rain-village",
    "hoshigawa-river-ward",
    "sodegaura-relay-road",
    "kagura-ash-pass",
    "kurohana-black-castle",
    "hidden-archive-chapel",
    "oni-forge",
    "black-bell-engine",
]

FAMILY_ORDER = ["village", "river", "relay", "ash", "castle", "archive", "forge", "engine"]

TILE_ROLES = [
    "floor-a", "floor-b", "floor-detail", "path",
    "wall", "wall-cap", "edge-north", "edge-south",
    "edge-west", "edge-east", "outer-corner", "inner-corner",
    "hazard-or-liquid", "prop-base", "threshold", "foreground-occluder",
]

FAMILY_PROPS = {
    "village": ["cedar-canopy", "pine-canopy", "stone-lantern", "rice-sacks", "firewood-stack", "water-jar", "fire-bell-frame", "hydrangea-shrub", "boulder"],
    "river": ["crates", "barrels", "net-rack", "water-jar", "cedar-canopy", "notice-board", "rice-sacks", "beached-skiff", "stone-lantern"],
    "relay": ["handcart", "notice-board", "rice-sacks", "crates", "barrels", "pine-canopy", "stone-lantern", "firewood-stack", "water-jar"],
    "ash": ["boulder", "ash-cairn", "pine-canopy", "rice-sacks", "handcart", "crates", "barrels", "firewood-stack", "stone-lantern"],
    "castle": ["lacquer-screen", "stone-lantern", "registry-desk", "prisoner-lattice", "crates", "notice-board", "pine-canopy", "water-jar", "barrels"],
    "archive": ["registry-desk", "scroll-shelf", "prisoner-lattice", "crates", "rice-sacks", "water-jar", "stone-lantern", "cedar-canopy", "barrels"],
    "forge": ["forge-anvil", "coal-bin", "crates", "barrels", "boulder", "prisoner-lattice", "water-jar", "handcart", "firewood-stack"],
    "engine": ["gear-housing", "pipe-valve", "fire-bell-frame", "crates", "coal-bin", "barrels", "forge-anvil", "boulder", "registry-desk"],
}

FAMILY_WIDE_PROPS = {
    "village": ["drying-rack", "lumber-stack"],
    "river": ["drying-rack", "cargo-stack"],
    "relay": ["market-stall", "freight-cart"],
    "ash": ["rock-pile", "freight-cart"],
    "castle": ["checkpoint-barrier", "cargo-stack"],
    "archive": ["long-shelf", "cargo-stack"],
    "forge": ["quench-trough", "freight-cart"],
    "engine": ["bellows-machine", "cargo-stack"],
}

TALL_PROPS = [
    "cedar", "pine", "dead-pine", "watch-post",
    "fire-bell-tower", "chimney", "pipe-stack", "lacquer-lantern",
]

TERRAIN_IDS = [
    "stone", "wet-stone", "shallow-puddle", "paper-litter", "cracked-board",
    "swing-beam-lane", "water", "storm-water", "cold-pool", "ash-field",
    "ember-ash", "umbral-ash", "bell-node", "furnace-grate", "legal-seal",
    "flowing-water", "high-gallery", "archive-floor", "dry-lantern",
]

# Harmonized ambient tint + accent palette per regional family (matches ART-001 & headline art)
THEME_STYLE = {
    "takamine-rain-village": {
        "tint": (0.86, 0.90, 0.98),
        "roof_edge": (28, 36, 52),
        "beam": (58, 40, 28),
        "trim": (166, 134, 66),
        "glow": (250, 206, 112),
        "shadow": (10, 14, 24),
        "threshold_frame": (84, 96, 114),
    },
    "hoshigawa-river-ward": {
        "tint": (0.84, 0.94, 0.97),
        "roof_edge": (34, 64, 72),
        "beam": (132, 42, 34),
        "trim": (196, 74, 54),
        "glow": (252, 212, 124),
        "shadow": (8, 16, 26),
        "threshold_frame": (74, 108, 116),
    },
    "sodegaura-relay-road": {
        "tint": (0.98, 0.93, 0.85),
        "roof_edge": (92, 68, 40),
        "beam": (84, 54, 34),
        "trim": (176, 62, 52),
        "glow": (255, 216, 126),
        "shadow": (20, 15, 12),
        "threshold_frame": (134, 110, 82),
    },
    "kagura-ash-pass": {
        "tint": (0.86, 0.85, 0.86),
        "roof_edge": (46, 46, 52),
        "beam": (52, 46, 44),
        "trim": (214, 108, 44),
        "glow": (252, 152, 68),
        "shadow": (14, 12, 16),
        "threshold_frame": (82, 78, 80),
    },
    "kurohana-black-castle": {
        "tint": (0.84, 0.80, 0.90),
        "roof_edge": (24, 24, 36),
        "beam": (138, 34, 34),
        "trim": (214, 174, 78),
        "glow": (255, 216, 124),
        "shadow": (10, 8, 18),
        "threshold_frame": (162, 132, 64),
    },
    "hidden-archive-chapel": {
        "tint": (0.92, 0.91, 0.86),
        "roof_edge": (46, 54, 74),
        "beam": (92, 72, 52),
        "trim": (162, 154, 126),
        "glow": (252, 208, 116),
        "shadow": (14, 16, 22),
        "threshold_frame": (144, 140, 122),
    },
    "oni-forge": {
        "tint": (0.95, 0.84, 0.78),
        "roof_edge": (44, 36, 36),
        "beam": (64, 42, 34),
        "trim": (232, 114, 42),
        "glow": (255, 146, 58),
        "shadow": (16, 10, 10),
        "threshold_frame": (122, 76, 54),
    },
    "black-bell-engine": {
        "tint": (0.85, 0.86, 0.98),
        "roof_edge": (30, 38, 56),
        "beam": (154, 124, 62),
        "trim": (176, 122, 232),
        "glow": (184, 138, 252),
        "shadow": (8, 10, 22),
        "threshold_frame": (158, 128, 68),
    },
}


def find_latest(sources_dir: Path, prefix: str) -> Path:
    matches = sorted(sources_dir.glob(f"{prefix}*.jpg")) + sorted(sources_dir.glob(f"{prefix}*.png"))
    if not matches:
        raise FileNotFoundError(f"Missing plate matching '{prefix}*' in {sources_dir}")
    return matches[-1]


def crisp_pixel_resize(im: Image.Image, size: tuple[int, int], sharpen: float = 1.35) -> Image.Image:
    """Downscale rich source art to exact native 32-bit pixel dimensions cleanly."""
    if im.mode != "RGBA":
        im = im.convert("RGBA")
    out = im.resize(size, Image.Resampling.LANCZOS)
    if sharpen > 1.0:
        rgb = out.convert("RGB")
        rgb = ImageEnhance.Sharpness(rgb).enhance(sharpen)
        r, g, b = rgb.split()
        a = out.split()[3]
        out = Image.merge("RGBA", (r, g, b, a))
    return out


def quantize_32bit_pixel(im: Image.Image, colors: int = 44) -> Image.Image:
    """Snap RGB colors onto a rich 32-bit Suikoden/Chrono Trigger pixel palette while preserving crisp alpha."""
    rgba = im.convert("RGBA")
    alpha = rgba.split()[3]
    rgb = rgba.convert("RGB")
    q = rgb.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert("RGB")
    r, g, b = q.split()
    return Image.merge("RGBA", (r, g, b, alpha))


def equalize_tile_illumination(rgb_im: Image.Image, flatten: float = 0.72, target_mean: tuple[float, float, float] | None = None) -> Image.Image:
    """Remove low-frequency corner-to-corner illumination slope so tiled floors never show checkerboard waves.

    Preserves 100% of crisp local stone bevels, mortar joints, moss specks, and woodgrain
    while unifying global luminance and matching target_mean across floor variants.
    """
    w, h = rgb_im.size
    blur = rgb_im.filter(ImageFilter.GaussianBlur(radius=max(6, w // 4)))
    px = rgb_im.load()
    bp = blur.load()
    sr = sg = sb = 0.0
    n = w * h
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            sr += r
            sg += g
            sb += b
    mr, mg, mb = sr / n, sg / n, sb / n
    tr, tg, tb = target_mean if target_mean is not None else (mr, mg, mb)

    out = Image.new("RGB", (w, h))
    op = out.load()
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            br, bg, bb = bp[x, y]
            nr = r - flatten * (br - mr) + (tr - mr)
            ng = g - flatten * (bg - mg) + (tg - mg)
            nb = b - flatten * (bb - mb) + (tb - mb)
            op[x, y] = (
                max(0, min(255, int(round(nr)))),
                max(0, min(255, int(round(ng)))),
                max(0, min(255, int(round(nb)))),
            )
    return out


def image_mean_rgb(im: Image.Image) -> tuple[float, float, float]:
    rgb = im.convert("RGB")
    px = rgb.load()
    w, h = rgb.size
    sr = sg = sb = 0.0
    for y in range(h):
        for x in range(w):
            r, g, b = px[x, y]
            sr += r
            sg += g
            sb += b
    n = max(1, w * h)
    return (sr / n, sg / n, sb / n)


def make_seamless_tile(
    crop: Image.Image,
    size: int = CELL,
    colors: int = 44,
    contrast: float = 1.06,
    brightness: float = 0.96,
    flatten: float = 0.72,
    target_mean: tuple[float, float, float] | None = None,
) -> Image.Image:
    """Turn a cropped material patch into a 100% seamless, non-checkerboarded 48x48 32-bit pixel tile."""
    base = crisp_pixel_resize(crop, (size, size), sharpen=1.45).convert("RGB")
    if brightness != 1.0:
        base = ImageEnhance.Brightness(base).enhance(brightness)
    if contrast != 1.0:
        base = ImageEnhance.Contrast(base).enhance(contrast)
    if flatten > 0.0 or target_mean is not None:
        base = equalize_tile_illumination(base, flatten=flatten, target_mean=target_mean)

    # Toroidal half-shift + smooth radial/edge diamond cross-blend eliminates boundary seams
    half = size // 2
    shifted = Image.new("RGB", (size, size))
    shifted.paste(base.crop((half, half, size, size)), (0, 0))
    shifted.paste(base.crop((0, half, half, size)), (half, 0))
    shifted.paste(base.crop((half, 0, size, half)), (0, half))
    shifted.paste(base.crop((0, 0, half, half)), (half, half))

    bp = base.load()
    sp = shifted.load()
    out = Image.new("RGBA", (size, size))
    op = out.load()
    for y in range(size):
        dy = min(y, size - 1 - y) / max(1.0, (size - 1) * 0.5)
        for x in range(size):
            dx = min(x, size - 1 - x) / max(1.0, (size - 1) * 0.5)
            w = min(dx, dy)
            t = max(0.0, min(1.0, (w - 0.04) / 0.36))
            t = t * t * (3.0 - 2.0 * t)
            r0, g0, b0 = bp[x, y]
            r1, g1, b1 = sp[x, y]
            op[x, y] = (
                int(round(r0 * t + r1 * (1.0 - t))),
                int(round(g0 * t + g1 * (1.0 - t))),
                int(round(b0 * t + b1 * (1.0 - t))),
                255,
            )
    return quantize_32bit_pixel(out, colors=colors)


def make_horizontal_seamless(crop: Image.Image, width: int, height: int, colors: int = 48) -> Image.Image:
    """Resize a wall/roof band and ensure left/right edges tile seamlessly horizontally."""
    base = crisp_pixel_resize(crop, (width, height), sharpen=1.45).convert("RGB")
    half = width // 2
    shifted = Image.new("RGB", (width, height))
    shifted.paste(base.crop((half, 0, width, height)), (0, 0))
    shifted.paste(base.crop((0, 0, half, height)), (half, 0))
    bp, sp = base.load(), shifted.load()
    out = Image.new("RGBA", (width, height))
    op = out.load()
    for y in range(height):
        for x in range(width):
            dx = min(x, width - 1 - x) / max(1.0, (width - 1) * 0.5)
            t = max(0.0, min(1.0, (dx - 0.04) / 0.28))
            t = t * t * (3.0 - 2.0 * t)
            r0, g0, b0 = bp[x, y]
            r1, g1, b1 = sp[x, y]
            op[x, y] = (
                int(round(r0 * t + r1 * (1.0 - t))),
                int(round(g0 * t + g1 * (1.0 - t))),
                int(round(b0 * t + b1 * (1.0 - t))),
                255,
            )
    return quantize_32bit_pixel(out, colors=colors)


def tint_rgba(im: Image.Image, tint: tuple[float, float, float], strength: float = 0.24) -> Image.Image:
    """Subtle regional atmospheric tint so shared props harmonize with each biome."""
    out = im.convert("RGBA").copy()
    px = out.load()
    tr, tg, tb = tint
    s = strength
    for y in range(out.height):
        for x in range(out.width):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            nr = min(255, int(round(r * ((1.0 - s) + s * tr))))
            ng = min(255, int(round(g * ((1.0 - s) + s * tg))))
            nb = min(255, int(round(b * ((1.0 - s) + s * tb))))
            px[x, y] = (nr, ng, nb, a)
    return out


def remove_white_backdrop(cell_im: Image.Image, thresh: int = 236, chroma_max: int = 24) -> Image.Image:
    """Flood-fill remove pure white studio backdrop from border, plus soft defringe of white halos."""
    rgba = cell_im.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    def is_bg(r: int, g: int, b: int) -> bool:
        mx = max(r, g, b)
        mn = min(r, g, b)
        return mn >= thresh and (mx - mn) <= chroma_max

    visited = [[False] * w for _ in range(h)]
    q: collections.deque[tuple[int, int]] = collections.deque()
    for x in range(w):
        for y in (0, h - 1):
            if is_bg(*px[x, y][:3]):
                visited[y][x] = True
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y][x] and is_bg(*px[x, y][:3]):
                visited[y][x] = True
                q.append((x, y))

    while q:
        cx, cy = q.popleft()
        px[cx, cy] = (0, 0, 0, 0)
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_bg(r, g, b):
                    visited[ny][nx] = True
                    q.append((nx, ny))

    # Defringe 1px near-white JPEG halo pixels adjacent to transparency
    fringe = []
    for y in range(h):
        for x in range(w):
            r, g, b, a = px[x, y]
            if a == 0:
                continue
            adj_clear = any(
                0 <= nx < w and 0 <= ny < h and px[nx, ny][3] == 0
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1))
            )
            if adj_clear and min(r, g, b) >= 198 and (max(r, g, b) - min(r, g, b)) <= 36:
                fringe.append((x, y))
    for x, y in fringe:
        px[x, y] = (0, 0, 0, 0)

    # Also clear subtle interior pure-white enclosed gaps (e.g., ladder rungs, net holes)
    # Only if very bright neutral white (>245) to keep parchment scrolls & glowing flames intact
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a > 0 and min(r, g, b) >= 247 and (max(r, g, b) - min(r, g, b)) <= 8:
                px[x, y] = (0, 0, 0, 0)

    bbox = rgba.getbbox()
    return rgba.crop(bbox) if bbox else rgba


def slice_4x2_sheet(path: Path, names: list[str]) -> dict[str, Image.Image]:
    """Slice a clean 4-column x 2-row isolated white-backed prop/building sheet."""
    im = Image.open(path).convert("RGBA")
    cw = im.width // 4
    ch = im.height // 2
    out: dict[str, Image.Image] = {}
    for idx, name in enumerate(names):
        col = idx % 4
        row = idx // 4
        # Slight inset avoids any edge bleed from neighbors
        pad_x = max(2, int(cw * 0.02))
        pad_y = max(2, int(ch * 0.02))
        cell = im.crop((col * cw + pad_x, row * ch + pad_y, (col + 1) * cw - pad_x, (row + 1) * ch - pad_y))
        out[name] = remove_white_backdrop(cell)
    return out


def fit_sprite_in_canvas(
    sprite: Image.Image,
    target_w: int,
    target_h: int,
    pad_x: int = 2,
    pad_top: int = 2,
    pad_bottom: int = 3,
    shadow: bool = True,
    quantize_colors: int = 56,
) -> Image.Image:
    """Fit a matted RGBA sprite cleanly into target dimensions with crisp pixel art and grounded shadow."""
    avail_w = max(8, target_w - pad_x * 2)
    avail_h = max(8, target_h - pad_top - pad_bottom)
    sw, sh = sprite.size
    scale = min(avail_w / max(1, sw), avail_h / max(1, sh))
    nw = max(4, int(round(sw * scale)))
    nh = max(4, int(round(sh * scale)))
    resized = crisp_pixel_resize(sprite, (nw, nh), sharpen=1.35)
    # Clean semi-transparent alpha fringe after Lanczos downscale for razor-sharp pixel silhouette
    px = resized.load()
    for y in range(nh):
        for x in range(nw):
            r, g, b, a = px[x, y]
            if a < 105:
                px[x, y] = (0, 0, 0, 0)
            elif a < 220:
                # Darken anti-aliased silhouette edge slightly into dark ink outline
                px[x, y] = (int(r * 0.55), int(g * 0.55), int(b * 0.62), 255)
            else:
                px[x, y] = (r, g, b, 255)
    resized = quantize_32bit_pixel(resized, colors=quantize_colors)

    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    ox = (target_w - nw) // 2
    oy = target_h - pad_bottom - nh
    if shadow:
        sd = ImageDraw.Draw(canvas)
        sx0 = max(2, ox + int(nw * 0.08))
        sx1 = min(target_w - 2, ox + int(nw * 0.96))
        sy0 = max(0, target_h - pad_bottom - max(5, int(nh * 0.14)))
        sy1 = min(target_h - 1, target_h - 1)
        sd.ellipse((sx0, sy0, sx1, sy1), fill=(8, 10, 18, 118))
    canvas.alpha_composite(resized, (ox, oy))
    return canvas


def draw_bevel_border_role(role: str, shadow_rgb: tuple[int, int, int], trim_rgb: tuple[int, int, int]) -> Image.Image:
    """Create 48x48 transparent alpha-blended directional cast shadow & stone-curb bevel border tiles.

    Matches exact 3x scaling of FIELD_TILE_BORDER_BANDS (north: 9px, south: 3px,
    west: 6px, east: 3px, innerCorner: 6px) with soft Chrono Trigger / Suikoden II
    ground-contact shading so rich stone textures remain visible beneath shadows!
    """
    im = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    sr, sg, sb = shadow_rgb
    tr, tg, tb = trim_rgb

    if role == "edge-north":
        # Rich 9px architectural cast shadow from southern face of building/wall onto walkable floor
        alphas = [215, 190, 162, 134, 106, 80, 56, 36, 18]
        for y, a in enumerate(alphas):
            d.line((0, y, CELL - 1, y), fill=(sr, sg, sb, a))
        # Crisp 1px damp mortar contact line at y=0
        d.line((0, 0, CELL - 1, 0), fill=(max(0, sr - 4), max(0, sg - 4), max(0, sb - 4), 235))
    elif role == "edge-south":
        # Subtle 3px upper rim shadow along the northern edge of a wall below
        for dy, a in enumerate([52, 118, 195]):
            y = CELL - 3 + dy
            d.line((0, y, CELL - 1, y), fill=(sr, sg, sb, a))
    elif role == "edge-west":
        # 6px cast shadow along eastern side of a wall to the west
        for x, a in enumerate([200, 158, 116, 78, 44, 20]):
            d.line((x, 0, x, CELL - 1), fill=(sr, sg, sb, a))
    elif role == "edge-east":
        # 3px ambient crease toward a wall on the east
        for dx, a in enumerate([48, 108, 185]):
            x = CELL - 3 + dx
            d.line((x, 0, x, CELL - 1), fill=(sr, sg, sb, a))
    elif role == "outer-corner":
        # Deep ambient occlusion shadow in concave wall corners
        for y in range(CELL):
            for x in range(CELL):
                # Dense near all four corners so slicing any corner rect produces smooth AO
                dx = min(x, CELL - 1 - x)
                dy = min(y, CELL - 1 - y)
                dist = math.hypot(dx, dy)
                a = int(max(0, min(225, 225 - dist * 24)))
                if a > 0:
                    im.putpixel((x, y), (sr, sg, sb, a))
    elif role == "inner-corner":
        # Convex diagonal corner drop shadow
        for y in range(CELL):
            for x in range(CELL):
                dx = min(x, CELL - 1 - x)
                dy = min(y, CELL - 1 - y)
                dist = math.hypot(dx, dy)
                a = int(max(0, min(195, 195 - dist * 30)))
                if a > 0:
                    im.putpixel((x, y), (sr, sg, sb, a))
    elif role == "foreground-occluder":
        # Ornate dark eaves / foreground lantern post silhouette trim for top-layer depth
        d.rectangle((0, 0, CELL - 1, 14), fill=(sr, sg, sb, 235))
        d.line((0, 14, CELL - 1, 14), fill=(tr, tg, tb, 190))
        d.line((0, 15, CELL - 1, 15), fill=(sr, sg, sb, 140))
    return im


def make_threshold_tile(floor_base: Image.Image, style: dict) -> Image.Image:
    """Create an inviting 48x48 carved Japanese stone stair / doorway threshold over the regional floor."""
    im = floor_base.copy()
    d = ImageDraw.Draw(im)
    fr, fg, fb = style["threshold_frame"]
    sr, sg, sb = style["shadow"]
    tr, tg, tb = style["trim"]

    # Recessed shadowed doorway apron blending into the real stone texture
    d.rectangle((4, 5, CELL - 5, CELL - 4), fill=(sr, sg, sb, 92))
    # Three weathered stone treads with organic bevel highlights & mortar cracks
    for idx, step_y in enumerate((9, 20, 31)):
        sh = 9
        tone_shift = idx * 8
        r = min(255, max(16, fr - 12 + tone_shift))
        g = min(255, max(16, fg - 12 + tone_shift))
        b = min(255, max(16, fb - 10 + tone_shift))
        d.rectangle((8, step_y, CELL - 9, step_y + sh), fill=(r, g, b, 195), outline=(sr, sg, sb, 225))
        d.line((9, step_y + 1, CELL - 10, step_y + 1), fill=(min(255, r + 42), min(255, g + 40), min(255, b + 38), 205))
        d.line((9, step_y + sh - 1, CELL - 10, step_y + sh - 1), fill=(sr, sg, sb, 185))
        # Subtle vertical stone block joint
        jx = 20 + (idx % 2) * 8
        d.line((jx, step_y + 1, jx, step_y + sh - 1), fill=(sr, sg, sb, 140))
    # Flanking carved stone/lacquer gate posts with antique gold finials
    for px0 in (4, CELL - 10):
        d.rectangle((px0, 4, px0 + 5, CELL - 5), fill=(max(18, fr - 18), max(18, fg - 18), max(20, fb - 16), 240), outline=(sr, sg, sb, 255))
        d.line((px0 + 1, 5, px0 + 1, CELL - 6), fill=(min(255, fr + 36), min(255, fg + 34), min(255, fb + 32), 210))
        d.rectangle((px0 + 1, 6, px0 + 4, 10), fill=(tr, tg, tb, 245))
        d.rectangle((px0 + 1, CELL - 11, px0 + 4, CELL - 7), fill=(tr, tg, tb, 235))
    return im


def make_prop_base_tile(floor_base: Image.Image, style: dict) -> Image.Image:
    """Subtle shaded stone ground tile underneath props and buildings (never looks like a flat box)."""
    im = floor_base.copy()
    overlay = Image.new("RGBA", (CELL, CELL), (*style["shadow"], 44))
    im.alpha_composite(overlay)
    return im


def compose_building_strip(
    roof_src: Image.Image,
    wall_src: Image.Image,
    style: dict,
    width_cells: int,
    height_cells: int,
    variant: str,
) -> Image.Image:
    """Compose crisp 48px-per-cell Japanese machiya/palace/foundry strip pieces from real Nano Banana art."""
    w = width_cells * CELL
    h = height_cells * CELL
    im = Image.new("RGBA", (w, h), (0, 0, 0, 0))

    roof_h = int(h * 0.56) if height_cells == 1 else int(h * 0.54)
    wall_h = h - roof_h - 3  # Leave 3px at bottom for grounded contact shadow

    roof_tex = make_horizontal_seamless(roof_src, w, roof_h, colors=48)
    wall_tex = make_horizontal_seamless(wall_src, w, wall_h, colors=48)

    # Shift wall sample horizontally by variant so adjacent strip pieces vary naturally
    shift_map = {"left": 0, "mid-a": 12, "mid-b": 28, "mid-c": 20, "right": 36}
    sx = shift_map.get(variant, 0) % max(1, w)
    if sx:
        shifted_w = Image.new("RGBA", (w, wall_h))
        shifted_w.paste(wall_tex.crop((sx, 0, w, wall_h)), (0, 0))
        shifted_w.paste(wall_tex.crop((0, 0, sx, wall_h)), (w - sx, 0))
        wall_tex = shifted_w

    # Ground contact shadow band
    d = ImageDraw.Draw(im)
    sr, sg, sb = style["shadow"]
    br, bg, bb = style["beam"]
    tr, tg, tb = style["trim"]
    gr, gg, gb = style["glow"]
    rr, rg, rb = style["roof_edge"]

    d.rectangle((1 if variant == "left" else 0, h - 4, w - (2 if variant == "right" else 1), h - 1), fill=(sr, sg, sb, 145))

    # Paste wall facade and roof
    im.paste(wall_tex, (0, roof_h))
    im.paste(roof_tex, (0, 0))

    # Roof ridge crest along top edge
    d.rectangle((0, 0, w - 1, 3), fill=(rr, rg, rb, 255))
    d.line((0, 1, w - 1, 1), fill=(min(255, rr + 48), min(255, rg + 48), min(255, rb + 52), 255))
    d.line((0, 4, w - 1, 4), fill=(sr, sg, sb, 210))

    # Eave underside overhang shadow + cornice fascia beam
    d.rectangle((0, roof_h - 3, w - 1, roof_h), fill=(br, bg, bb, 255))
    d.line((0, roof_h - 3, w - 1, roof_h - 3), fill=(tr, tg, tb, 210))
    d.rectangle((0, roof_h + 1, w - 1, roof_h + 4), fill=(sr, sg, sb, 175))

    # Stone plinth foundation along bottom of wall
    plinth_y = roof_h + wall_h - 4
    d.rectangle((0, plinth_y, w - 1, roof_h + wall_h - 1), fill=(max(16, rr), max(18, rg), max(22, rb), 255))
    d.line((0, plinth_y, w - 1, plinth_y), fill=(min(255, rr + 40), min(255, rg + 40), min(255, rb + 42), 230))
    d.line((0, roof_h + wall_h - 1, w - 1, roof_h + wall_h - 1), fill=(sr, sg, sb, 255))

    # Left / Right upturned gable end trim & vertical timber corner pillar
    if variant == "left":
        d.rectangle((0, 0, 2, h - 4), fill=(sr, sg, sb, 240))
        d.rectangle((2, 0, 5, roof_h), fill=(rr, rg, rb, 255))
        d.line((3, 1, 3, roof_h - 2), fill=(tr, tg, tb, 225))
        d.rectangle((2, roof_h, 6, roof_h + wall_h - 1), fill=(br, bg, bb, 255))
        d.line((2, roof_h, 2, roof_h + wall_h - 1), fill=(sr, sg, sb, 255))
        # Tiny upturned gold/bronze eave finial
        d.rectangle((1, roof_h - 5, 5, roof_h - 2), fill=(tr, tg, tb, 255))
    elif variant == "right":
        d.rectangle((w - 3, 0, w - 1, h - 4), fill=(sr, sg, sb, 240))
        d.rectangle((w - 6, 0, w - 3, roof_h), fill=(rr, rg, rb, 255))
        d.line((w - 4, 1, w - 4, roof_h - 2), fill=(tr, tg, tb, 225))
        d.rectangle((w - 7, roof_h, w - 3, roof_h + wall_h - 1), fill=(br, bg, bb, 255))
        d.line((w - 3, roof_h, w - 3, roof_h + wall_h - 1), fill=(sr, sg, sb, 255))
        d.rectangle((w - 6, roof_h - 5, w - 2, roof_h - 2), fill=(tr, tg, tb, 255))

    # Doorway accent on mid-c (1-tall) or mid-b (2-tall)
    if (height_cells == 1 and variant == "mid-c") or (height_cells == 2 and variant == "mid-b"):
        dw = 18
        dh = min(wall_h - 4, 24 if height_cells == 2 else 15)
        dx0 = (w - dw) // 2
        dy0 = roof_h + wall_h - dh - 1
        d.rectangle((dx0 - 2, dy0 - 2, dx0 + dw + 1, dy0 + dh), fill=(br, bg, bb, 255), outline=(sr, sg, sb, 255))
        # Glowing interior or warm wooden sliding door with noren/brass handles
        d.rectangle((dx0, dy0, dx0 + dw - 1, dy0 + dh - 1), fill=(max(20, br - 22), max(14, bg - 18), max(12, bb - 14), 255))
        # Upper warm shoji transom glow
        d.rectangle((dx0 + 2, dy0 + 2, dx0 + dw - 3, dy0 + max(4, dh // 2)), fill=(gr, gg, gb, 235))
        # Shoji wood mullions
        d.line((dx0 + dw // 2, dy0, dx0 + dw // 2, dy0 + dh - 1), fill=(br, bg, bb, 255))
        d.line((dx0 + 2, dy0 + max(3, dh // 4), dx0 + dw - 3, dy0 + max(3, dh // 4)), fill=(br, bg, bb, 230))
        # Brass door bosses
        d.point((dx0 + dw // 2 - 2, dy0 + dh - 5), fill=(tr, tg, tb, 255))
        d.point((dx0 + dw // 2 + 2, dy0 + dh - 5), fill=(tr, tg, tb, 255))
        if height_cells == 2:
            # Small gilded roof crest / medallion on roof ridge
            cx = w // 2
            cy = roof_h // 2
            d.ellipse((cx - 5, cy - 5, cx + 5, cy + 5), fill=(tr, tg, tb, 255), outline=(sr, sg, sb, 255))
            d.ellipse((cx - 2, cy - 2, cx + 2, cy + 2), fill=(gr, gg, gb, 255))

    return im


def compose_vertical_wall(roof_src: Image.Image, wall_src: Image.Image, style: dict, part: str) -> Image.Image:
    """Create 48x48 north-south Japanese tiled garden/castle perimeter wall (tsukiji-bei)."""
    im = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
    d = ImageDraw.Draw(im)
    sr, sg, sb = style["shadow"]
    br, bg, bb = style["beam"]
    tr, tg, tb = style["trim"]
    rr, rg, rb = style["roof_edge"]

    # Wall column sits centered horizontally (x=10..38) with soft cast shadow to the right
    x0, x1 = 10, 37
    y0 = 4 if part == "wall-top" else 0
    y1 = CELL - 5 if part == "wall-bottom" else CELL - 1

    # Cast shadow on eastern flank
    d.rectangle((x1 + 1, y0 + 2, min(CELL - 2, x1 + 6), min(CELL - 1, y1 + 3)), fill=(sr, sg, sb, 120))
    # Tiled cap strip running north-south
    cap = crisp_pixel_resize(roof_src, (x1 - x0 + 1, y1 - y0 + 1), sharpen=1.4)
    im.paste(cap, (x0, y0))
    # Ridge spine & flanking beams
    mid_x = (x0 + x1) // 2
    d.rectangle((mid_x - 2, y0, mid_x + 2, y1), fill=(rr, rg, rb, 255))
    d.line((mid_x, y0, mid_x, y1), fill=(tr, tg, tb, 210))
    d.line((x0, y0, x0, y1), fill=(sr, sg, sb, 255))
    d.line((x1, y0, x1, y1), fill=(sr, sg, sb, 255))
    if part == "wall-top":
        d.rectangle((x0 - 1, y0, x1 + 1, y0 + 4), fill=(br, bg, bb, 255), outline=(sr, sg, sb, 255))
        d.line((x0 + 1, y0 + 1, x1 - 1, y0 + 1), fill=(tr, tg, tb, 230))
    elif part == "wall-bottom":
        # Show front masonry/plaster wall face at the southern end cap
        face_h = 14
        face = crisp_pixel_resize(wall_src, (x1 - x0 - 1, face_h), sharpen=1.3)
        im.paste(face, (x0 + 1, y1 - face_h + 1))
        d.rectangle((x0, y1 - face_h, x1, y1 - face_h + 2), fill=(br, bg, bb, 255))
        d.line((x0, y1, x1, y1), fill=(sr, sg, sb, 255))
        d.rectangle((x0 + 1, y1 + 1, x1 + 3, CELL - 1), fill=(sr, sg, sb, 145))
    return im


def build_world_tileset_v2(plates: dict[str, Image.Image], out_dir: Path) -> dict:
    """Compile the 768x384 (16x8 of 48x48) regional top-down tileset v2."""
    th = plates["takamine_hoshigawa"]
    sk = plates["sodegaura_kagura"]
    ka = plates["kurohana_archive"]
    fe = plates["forge_engine"]

    # Carefully curated exact source crops from the 4 verified 1024x1024 Nano Banana plates
    theme_crops = {
        "takamine-rain-village": {
            "floor-a": th.crop((16, 16, 236, 236)),
            "floor-b": th.crop((248, 224, 488, 464)),
            "floor-detail": th.crop((32, 260, 252, 480)),
            "path": th.crop((128, 36, 356, 264)),
            "roof": th.crop((524, 56, 1012, 332)),
            "wall": th.crop((524, 336, 1012, 496)),
            "liquid": th.crop((344, 536, 504, 720)),
        },
        "hoshigawa-river-ward": {
            "floor-a": th.crop((8, 532, 168, 740)),
            "floor-b": th.crop((8, 748, 168, 996)),
            "floor-detail": th.crop((12, 620, 164, 830)),
            "path": th.crop((188, 636, 326, 864)),
            "roof": th.crop((618, 564, 1012, 684)),
            "wall": th.crop((610, 710, 1012, 860)),
            "liquid": th.crop((348, 720, 508, 980)),
        },
        "sodegaura-relay-road": {
            "floor-a": sk.crop((76, 200, 198, 468)),
            "floor-b": sk.crop((16, 12, 194, 174)),
            "floor-detail": sk.crop((220, 224, 444, 404)),
            "path": sk.crop((260, 12, 464, 168)),
            "roof": sk.crop((520, 12, 646, 114)),
            "wall": sk.crop((520, 186, 980, 254)),
            "liquid": th.crop((350, 540, 504, 700)),
        },
        "kagura-ash-pass": {
            "floor-a": sk.crop((12, 532, 230, 720)),
            "floor-b": sk.crop((28, 800, 220, 960)),
            "floor-detail": sk.crop((268, 524, 448, 668)),
            "path": sk.crop((44, 572, 208, 728)),
            "roof": sk.crop((520, 520, 900, 624)),
            "wall": sk.crop((520, 888, 1012, 1012)),
            "liquid": sk.crop((292, 656, 460, 824)),
        },
        "kurohana-black-castle": {
            "floor-a": ka.crop((56, 24, 194, 240)),
            "floor-b": ka.crop((296, 62, 460, 226)),
            "floor-detail": ka.crop((296, 314, 460, 472)),
            "path": ka.crop((52, 248, 196, 460)),
            "roof": ka.crop((534, 44, 718, 170)),
            "wall": ka.crop((524, 418, 1004, 504)),
            "liquid": ka.crop((188, 372, 282, 496)),
        },
        "hidden-archive-chapel": {
            "floor-a": ka.crop((34, 540, 246, 756)),
            "floor-b": ka.crop((34, 620, 246, 820)),
            "floor-detail": ka.crop((306, 570, 466, 718)),
            "path": ka.crop((306, 826, 466, 968)),
            "roof": ka.crop((524, 536, 742, 636)),
            "wall": ka.crop((524, 642, 742, 748)),
            "liquid": th.crop((348, 560, 504, 730)),
        },
        "oni-forge": {
            "floor-a": fe.crop((260, 18, 480, 238)),
            "floor-b": fe.crop((260, 268, 480, 488)),
            "floor-detail": fe.crop((20, 268, 240, 488)),
            "path": fe.crop((264, 140, 476, 352)),
            "roof": fe.crop((520, 24, 766, 148)),
            "wall": fe.crop((520, 152, 766, 264)),
            "liquid": fe.crop((8, 140, 248, 380)),
        },
        "black-bell-engine": {
            "floor-a": fe.crop((262, 524, 492, 754)),
            "floor-b": fe.crop((26, 548, 236, 758)),
            "floor-detail": fe.crop((262, 772, 492, 1002)),
            "path": fe.crop((264, 532, 486, 754)),
            "roof": fe.crop((714, 902, 1012, 938)),
            "wall": fe.crop((714, 948, 1012, 1016)),
            "liquid": fe.crop((78, 668, 212, 802)),
        },
    }

    sheet = Image.new("RGBA", (16 * CELL, 8 * CELL), (0, 0, 0, 0))
    cached_theme_assets: dict[str, dict[str, Image.Image]] = {}

    for row, theme_id in enumerate(THEME_ORDER):
        crops = theme_crops[theme_id]
        style = THEME_STYLE[theme_id]

        # Equalize illumination & unify floor-a / floor-b / floor-detail mean RGB so large
        # courtyards read as one continuous Suikoden/Chrono Trigger plaza with zero patch seams!
        floor_a = make_seamless_tile(crops["floor-a"], CELL, colors=44, brightness=0.84, contrast=1.06, flatten=0.78)
        base_mean = image_mean_rgb(floor_a)
        subtle_b_mean = (base_mean[0] * 0.96, base_mean[1] * 0.96, base_mean[2] * 0.97)
        subtle_d_mean = (base_mean[0] * 0.99, base_mean[1] * 0.99, base_mean[2] * 1.00)
        floor_b = make_seamless_tile(crops["floor-b"], CELL, colors=44, brightness=0.84, contrast=1.06, flatten=0.78, target_mean=subtle_b_mean)
        floor_detail = make_seamless_tile(crops["floor-detail"], CELL, colors=48, brightness=0.86, contrast=1.10, flatten=0.65, target_mean=subtle_d_mean)
        path_tile = make_seamless_tile(crops["path"], CELL, colors=44, brightness=0.92, contrast=1.08, flatten=0.68)

        # Wall face (south-facing visible wall) + wall cap (tiled roof mass top)
        wall_face = compose_building_strip(crops["roof"], crops["wall"], style, 1, 1, "mid-a")
        wall_cap = make_seamless_tile(crops["roof"], CELL, colors=44, brightness=0.92, contrast=1.10, flatten=0.55)

        # Liquid / hazard
        liquid = make_seamless_tile(crops["liquid"], CELL, colors=48, brightness=0.96, contrast=1.16, flatten=0.45)
        if theme_id == "kurohana-black-castle":
            # Enrich obsidian umbral-crimson courtyard seepage with soft organic mist dapples
            mist = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
            md = ImageDraw.Draw(mist)
            for (mx, my, rx, ry, col) in [
                (14, 12, 12, 6, (132, 34, 54, 72)),
                (34, 22, 13, 6, (112, 42, 92, 68)),
                (18, 36, 14, 6, (148, 38, 62, 74)),
                (36, 38, 10, 5, (92, 32, 78, 60)),
            ]:
                md.ellipse((mx - rx, my - ry, mx + rx, my + ry), fill=col)
            mist = mist.filter(ImageFilter.GaussianBlur(radius=1.4))
            liquid.alpha_composite(mist)
            liquid = quantize_32bit_pixel(liquid, colors=44)

        prop_base = make_prop_base_tile(floor_a, style)
        threshold = make_threshold_tile(path_tile, style)

        role_tiles = {
            "floor-a": floor_a,
            "floor-b": floor_b,
            "floor-detail": floor_detail,
            "path": path_tile,
            "wall": wall_face,
            "wall-cap": wall_cap,
            "edge-north": draw_bevel_border_role("edge-north", style["shadow"], style["trim"]),
            "edge-south": draw_bevel_border_role("edge-south", style["shadow"], style["trim"]),
            "edge-west": draw_bevel_border_role("edge-west", style["shadow"], style["trim"]),
            "edge-east": draw_bevel_border_role("edge-east", style["shadow"], style["trim"]),
            "outer-corner": draw_bevel_border_role("outer-corner", style["shadow"], style["trim"]),
            "inner-corner": draw_bevel_border_role("inner-corner", style["shadow"], style["trim"]),
            "hazard-or-liquid": liquid,
            "prop-base": prop_base,
            "threshold": threshold,
            "foreground-occluder": draw_bevel_border_role("foreground-occluder", style["shadow"], style["trim"]),
        }

        for col, role in enumerate(TILE_ROLES):
            sheet.paste(role_tiles[role], (col * CELL, row * CELL))

        cached_theme_assets[theme_id] = {
            "roof_src": crops["roof"],
            "wall_src": crops["wall"],
            "floor_a": floor_a,
        }

    out_dir.mkdir(parents=True, exist_ok=True)
    png_path = out_dir / "imperial-topdown-tiles-v2.png"
    sheet.save(png_path, format="PNG", optimize=True)
    sha = hashlib.sha256(png_path.read_bytes()).hexdigest()

    manifest = {
        "schema": "bbc-imperial-tileset/2",
        "id": "world-tileset-suite-v2:top-down",
        "file": png_path.name,
        "sha256": sha,
        "tileWidth": CELL,
        "tileHeight": CELL,
        "columns": 16,
        "rows": 8,
        "width": sheet.width,
        "height": sheet.height,
        "scaleFromV1": 3,
        "borderBands": {"north": 9, "south": 3, "west": 6, "east": 3, "innerCorner": 6},
        "themeOrder": THEME_ORDER,
        "roles": TILE_ROLES,
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return {"manifest": manifest, "theme_assets": cached_theme_assets}


def compose_combo_wide(a: Image.Image, b: Image.Image, target_w: int = CELL * 2, target_h: int = CELL) -> Image.Image:
    """Arrange two bespoke single sprites cleanly into a cohesive 96x48 wide prop cluster."""
    canvas = Image.new("RGBA", (target_w, target_h), (0, 0, 0, 0))
    left = fit_sprite_in_canvas(a, int(target_w * 0.56), target_h, pad_x=2, pad_top=2, pad_bottom=3, shadow=True)
    right = fit_sprite_in_canvas(b, int(target_w * 0.56), target_h, pad_x=2, pad_top=2, pad_bottom=3, shadow=True)
    canvas.alpha_composite(left, (0, 0))
    canvas.alpha_composite(right, (target_w - right.width, 0))
    return canvas


def build_field_props_v2(
    plates: dict[str, Image.Image],
    theme_assets: dict[str, dict[str, Image.Image]],
    out_dir: Path,
) -> dict:
    """Compile the 768x1248 (16x26 of 48x48) imperial architectural & prop atlas v2 (all 216 frames)."""
    props: dict[str, Image.Image] = {}
    props.update(slice_4x2_sheet(
        plates["props_nature_lanterns_path"],
        ["cedar", "pine", "dead-pine", "stone-lantern", "lacquer-lantern", "hydrangea-shrub", "boulder", "water-jar"],
    ))
    props.update(slice_4x2_sheet(
        plates["props_village_harbor_path"],
        ["rice-sacks", "crates", "barrels", "handcart", "firewood-stack", "net-rack", "beached-skiff", "notice-board"],
    ))
    props.update(slice_4x2_sheet(
        plates["props_imperial_archive_path"],
        ["lacquer-screen", "registry-desk", "scroll-shelf", "prisoner-lattice", "checkpoint-barrier", "market-stall", "watch-post", "fire-bell-tower"],
    ))
    props.update(slice_4x2_sheet(
        plates["props_forge_engine_path"],
        ["forge-anvil", "coal-bin", "quench-trough", "chimney", "gear-housing", "pipe-valve", "pipe-stack", "bellows-machine"],
    ))
    landmarks = slice_4x2_sheet(
        plates["landmarks_buildings_path"],
        ["village", "river", "relay", "ash", "castle", "archive", "forge", "engine"],
    )

    # Specialized single-cell variants derived cleanly from the bespoke sprites
    props["cedar-canopy"] = props["cedar"]
    props["pine-canopy"] = props["pine"]
    props["fire-bell-frame"] = props["fire-bell-tower"]
    # Ash cairn = stacked volcanic boulders with pale ash dusting
    b_im = props["boulder"].copy()
    props["ash-cairn"] = ImageEnhance.Brightness(b_im).enhance(0.92)

    sheet = Image.new("RGBA", (16 * CELL, 26 * CELL), (0, 0, 0, 0))
    family_to_theme = dict(zip(FAMILY_ORDER, THEME_ORDER))

    for fam_idx, family in enumerate(FAMILY_ORDER):
        theme_id = family_to_theme[family]
        style = THEME_STYLE[theme_id]
        t_assets = theme_assets[theme_id]
        roof_src = t_assets["roof_src"]
        wall_src = t_assets["wall_src"]
        band_y = fam_idx * 3 * CELL

        # 1. Strip-1 pieces (48x48 each): cols 0..3 row 0 + col 3 row 1 (mid-c)
        for col, variant in [(0, "left"), (1, "mid-a"), (2, "mid-b"), (3, "right")]:
            piece = compose_building_strip(roof_src, wall_src, style, 1, 1, variant)
            sheet.paste(piece, (col * CELL, band_y))
        sheet.paste(compose_building_strip(roof_src, wall_src, style, 1, 1, "mid-c"), (3 * CELL, band_y + CELL))

        # 2. North-south perimeter wall pieces (48x48 each): cols 0..2 row 1
        for col, part in [(0, "wall-top"), (1, "wall-mid"), (2, "wall-bottom")]:
            sheet.paste(compose_vertical_wall(roof_src, wall_src, style, part), (col * CELL, band_y + CELL))

        # 3. Strip-2 pieces (48x96 each): cols 4..7 rows 0..1
        for col, variant in [(4, "left"), (5, "mid-a"), (6, "mid-b"), (7, "right")]:
            piece2 = compose_building_strip(roof_src, wall_src, style, 1, 2, variant)
            sheet.paste(piece2, (col * CELL, band_y))

        # 4. Landmark building blocks (2x2=96x96, 3x2=144x96, 3x3=144x144) from bespoke Nano Banana Landmarks!
        lm = landmarks[family]
        # 2x2 pavilion (cols 8..9, rows 0..1)
        b22 = fit_sprite_in_canvas(lm, CELL * 2, CELL * 2, pad_x=2, pad_top=2, pad_bottom=3, shadow=True, quantize_colors=64)
        sheet.paste(b22, (8 * CELL, band_y))
        # 3x2 grand wide hall (cols 10..12, rows 0..1): central landmark pavilion flanked by matching architectural side wings!
        b32 = Image.new("RGBA", (CELL * 3, CELL * 2), (0, 0, 0, 0))
        left_wing = compose_building_strip(roof_src, wall_src, style, 1, 2, "left")
        right_wing = compose_building_strip(roof_src, wall_src, style, 1, 2, "right")
        b32.alpha_composite(left_wing, (0, 6))
        b32.alpha_composite(right_wing, (CELL * 2, 6))
        center_pav = fit_sprite_in_canvas(lm, int(CELL * 2.15), CELL * 2, pad_x=1, pad_top=1, pad_bottom=3, shadow=True, quantize_colors=68)
        b32.alpha_composite(center_pav, ((CELL * 3 - center_pav.width) // 2, 0))
        sheet.paste(b32, (10 * CELL, band_y))
        # 3x3 grand regional landmark (cols 13..15, rows 0..2)
        b33 = fit_sprite_in_canvas(lm, CELL * 3, CELL * 3, pad_x=2, pad_top=2, pad_bottom=4, shadow=True, quantize_colors=72)
        sheet.paste(b33, (13 * CELL, band_y))

        # 5. Nine single-cell 48x48 props (band row 2, cols 0..8)
        for col, prop_name in enumerate(FAMILY_PROPS[family]):
            raw = props[prop_name]
            tinted = tint_rgba(raw, style["tint"], strength=0.18)
            cell_im = fit_sprite_in_canvas(tinted, CELL, CELL, pad_x=2, pad_top=2, pad_bottom=3, shadow=True, quantize_colors=52)
            sheet.paste(cell_im, (col * CELL, band_y + 2 * CELL))

        # 6. Two wide 96x48 props (band row 2, cols 9..10 and 11..12)
        for w_idx, wide_name in enumerate(FAMILY_WIDE_PROPS[family]):
            wx = (9 + w_idx * 2) * CELL
            if wide_name in props:
                tinted = tint_rgba(props[wide_name], style["tint"], strength=0.16)
                w_im = fit_sprite_in_canvas(tinted, CELL * 2, CELL, pad_x=3, pad_top=2, pad_bottom=3, shadow=True, quantize_colors=60)
            elif wide_name == "drying-rack":
                w_im = fit_sprite_in_canvas(tint_rgba(props["net-rack"], style["tint"], 0.16), CELL * 2, CELL, pad_x=4, pad_top=2, pad_bottom=3)
            elif wide_name == "lumber-stack":
                w_im = compose_combo_wide(tint_rgba(props["firewood-stack"], style["tint"], 0.18), tint_rgba(props["firewood-stack"], style["tint"], 0.24))
            elif wide_name == "cargo-stack":
                w_im = compose_combo_wide(tint_rgba(props["crates"], style["tint"], 0.18), tint_rgba(props["barrels"], style["tint"], 0.18))
            elif wide_name == "freight-cart":
                w_im = fit_sprite_in_canvas(tint_rgba(props["handcart"], style["tint"], 0.16), CELL * 2, CELL, pad_x=4, pad_top=2, pad_bottom=3)
            elif wide_name == "rock-pile":
                w_im = compose_combo_wide(tint_rgba(props["boulder"], style["tint"], 0.18), tint_rgba(props["ash-cairn"], style["tint"], 0.24))
            elif wide_name == "long-shelf":
                w_im = compose_combo_wide(tint_rgba(props["scroll-shelf"], style["tint"], 0.16), tint_rgba(props["scroll-shelf"], style["tint"], 0.22))
            else:
                w_im = compose_combo_wide(props["crates"], props["rice-sacks"])
            sheet.paste(w_im, (wx, band_y + 2 * CELL))

    # 7. Shared tall 48x96 landmarks in bottom band (rows 24..25, cols 0..7)
    tall_y = 24 * CELL
    for col, tall_name in enumerate(TALL_PROPS):
        raw = props[tall_name]
        t_im = fit_sprite_in_canvas(raw, CELL, CELL * 2, pad_x=1, pad_top=2, pad_bottom=4, shadow=True, quantize_colors=60)
        sheet.paste(t_im, (col * CELL, tall_y))

    out_dir.mkdir(parents=True, exist_ok=True)
    png_path = out_dir / "imperial-field-props-v2.png"
    sheet.save(png_path, format="PNG", optimize=True)
    sha = hashlib.sha256(png_path.read_bytes()).hexdigest()

    manifest = {
        "schema": "bbc-imperial-field-props/2",
        "id": "field-prop-suite-v2",
        "file": png_path.name,
        "sha256": sha,
        "cell": CELL,
        "columns": 16,
        "rows": 26,
        "width": sheet.width,
        "height": sheet.height,
        "scaleFromV1": 3,
        "frameCount": 216,
        "familyOrder": FAMILY_ORDER,
        "tallProps": TALL_PROPS,
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def feathered_oval_mask(size: int, inset: int = 3, blur: float = 2.4) -> Image.Image:
    m = Image.new("L", (size, size), 0)
    md = ImageDraw.Draw(m)
    md.ellipse((inset, inset, size - 1 - inset, size - 1 - inset), fill=235)
    return m.filter(ImageFilter.GaussianBlur(radius=blur))


def build_field_terrain_v2(plates: dict[str, Image.Image], out_dir: Path) -> dict:
    """Compile the 240x192 (5x4 of 48x48 RGBA) high-craft terrain overlay atlas v2."""
    th = plates["takamine_hoshigawa"]
    sk = plates["sodegaura_kagura"]
    ka = plates["kurohana_archive"]
    fe = plates["forge_engine"]
    nature_props = slice_4x2_sheet(
        plates["props_nature_lanterns_path"],
        ["cedar", "pine", "dead-pine", "stone-lantern", "lacquer-lantern", "hydrangea-shrub", "boulder", "water-jar"],
    )

    sheet = Image.new("RGBA", (5 * CELL, 4 * CELL), (0, 0, 0, 0))

    for idx, tid in enumerate(TERRAIN_IDS):
        tile = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
        d = ImageDraw.Draw(tile)

        if tid == "stone":
            # Crisp subtle wet-slate joint patina
            d.line((0, 23, 47, 23), fill=(10, 14, 24, 48))
            d.line((23, 0, 23, 23), fill=(10, 14, 24, 42))
            d.line((35, 24, 35, 47), fill=(10, 14, 24, 42))
            d.line((1, 24, 22, 24), fill=(154, 184, 212, 26))
        elif tid == "wet-stone":
            # Authentic rain-glazed sheen sampled from Takamine wet slate
            wet = crisp_pixel_resize(th.crop((54, 88, 178, 212)), (CELL, CELL), sharpen=1.3).convert("RGBA")
            wpx = wet.load()
            for y in range(CELL):
                for x in range(CELL):
                    r, g, b, _ = wpx[x, y]
                    lum = (r * 3 + g * 5 + b * 2) // 10
                    # Keep only glossy wet highlights & puddle edges as translucent sheen
                    a = max(0, min(145, (lum - 74) * 3))
                    wpx[x, y] = (min(255, r + 26), min(255, g + 34), min(255, b + 46), a)
            tile.alpha_composite(wet)
        elif tid == "shallow-puddle":
            # Genuine rain-rippled puddle cropped directly from Takamine flagstones!
            pud = crisp_pixel_resize(th.crop((56, 174, 172, 258)), (42, 34), sharpen=1.35).convert("RGBA")
            mask = Image.new("L", (42, 34), 0)
            ImageDraw.Draw(mask).ellipse((2, 2, 39, 31), fill=225)
            mask = mask.filter(ImageFilter.GaussianBlur(radius=1.8))
            pud.putalpha(mask)
            tile.alpha_composite(pud, (3, 7))
        elif tid == "paper-litter":
            # Three scattered Edo calligraphy ledger sheets with brush strokes & drop shadows
            for (px, py, pw, ph, rot) in [(6, 8, 16, 12, -12), (25, 22, 17, 13, 10), (11, 29, 13, 10, 6)]:
                sheet_im = Image.new("RGBA", (pw + 4, ph + 4), (0, 0, 0, 0))
                sd = ImageDraw.Draw(sheet_im)
                sd.rectangle((3, 3, pw + 2, ph + 2), fill=(10, 12, 20, 115))
                sd.rectangle((1, 1, pw, ph), fill=(236, 222, 188, 242), outline=(104, 84, 58, 240))
                sd.line((4, 4, pw - 3, 4), fill=(52, 44, 38, 185))
                sd.line((4, 7, pw - 5, 7), fill=(68, 56, 46, 165))
                if ph > 10:
                    sd.rectangle((pw - 5, ph - 5, pw - 2, ph - 2), fill=(176, 46, 42, 215))
                sheet_im = sheet_im.rotate(rot, expand=True, resample=Image.Resampling.NEAREST)
                tile.alpha_composite(sheet_im, (px, py))
        elif tid == "cracked-board":
            # Real weathered cedar dock planks from Hoshigawa with jagged fracture!
            planks = crisp_pixel_resize(th.crop((192, 650, 320, 778)), (42, 36), sharpen=1.4).convert("RGBA")
            pd = ImageDraw.Draw(planks)
            pd.rectangle((0, 0, 41, 35), outline=(24, 15, 10, 230))
            pd.line([(18, 1), (22, 11), (16, 19), (24, 27), (20, 34)], fill=(10, 7, 5, 250), width=2)
            pd.line([(20, 2), (24, 11), (18, 19), (26, 27)], fill=(168, 124, 82, 175), width=1)
            tile.alpha_composite(planks, (3, 6))
        elif tid == "swing-beam-lane":
            # Cautionary inlaid cedar-and-brass pendulum rail track
            d.rectangle((0, 14, 47, 33), fill=(36, 22, 18, 150))
            d.line((0, 14, 47, 14), fill=(214, 168, 76, 215), width=2)
            d.line((0, 33, 47, 33), fill=(214, 168, 76, 215), width=2)
            for cx in range(4, 46, 10):
                d.line((cx, 17, cx + 5, 30), fill=(198, 134, 62, 155), width=2)
        elif tid == "water":
            # Crisp moonlit canal ripple crests & raindrop rings sampled from Hoshigawa water
            wat = crisp_pixel_resize(th.crop((352, 740, 496, 884)), (CELL, CELL), sharpen=1.3).convert("RGBA")
            wpx = wat.load()
            for y in range(CELL):
                for x in range(CELL):
                    r, g, b, _ = wpx[x, y]
                    lum = (r * 3 + g * 5 + b * 2) // 10
                    a = max(0, min(185, (lum - 68) * 3))
                    wpx[x, y] = (min(255, r + 24), min(255, g + 36), min(255, b + 44), a)
            tile.alpha_composite(wat)
        elif tid == "storm-water":
            # Electrified turquoise-and-gold storm eddies
            d.line([(4, 12), (14, 9), (24, 15), (36, 10), (44, 14)], fill=(124, 228, 246, 190), width=2)
            d.line([(6, 24), (17, 20), (28, 27), (42, 22)], fill=(254, 226, 118, 220), width=2)
            d.line([(8, 36), (20, 33), (32, 38), (44, 34)], fill=(132, 224, 244, 170), width=2)
            for (sx, sy) in [(16, 19), (28, 27), (38, 21)]:
                d.ellipse((sx - 2, sy - 2, sx + 2, sy + 2), fill=(255, 248, 196, 215))
        elif tid == "cold-pool":
            # Deep alpine spring water with mossy frost rim
            pool = crisp_pixel_resize(th.crop((352, 760, 492, 900)), (40, 40), sharpen=1.3).convert("RGBA")
            pool = tint_rgba(pool, (0.78, 1.06, 1.24), strength=0.45)
            pool.putalpha(feathered_oval_mask(40, inset=2, blur=1.5))
            d.ellipse((4, 4, 43, 43), outline=(168, 224, 246, 195), width=2)
            tile.alpha_composite(pool, (4, 4))
        elif tid == "ash-field":
            # Real wind-drifted volcanic ash extracted from Kagura plate!
            ash = crisp_pixel_resize(sk.crop((376, 780, 504, 908)), (CELL, CELL), sharpen=1.3).convert("RGBA")
            apx = ash.load()
            for y in range(CELL):
                for x in range(CELL):
                    r, g, b, _ = apx[x, y]
                    lum = (r + g + b) // 3
                    a = max(0, min(190, (lum - 86) * 3))
                    apx[x, y] = (min(255, r + 14), min(255, g + 14), min(255, b + 18), a)
            tile.alpha_composite(ash)
        elif tid == "ember-ash":
            # Real molten volcanic fissures extracted from Kagura plate!
            emb = crisp_pixel_resize(sk.crop((306, 668, 446, 808)), (CELL, CELL), sharpen=1.4).convert("RGBA")
            epx = emb.load()
            for y in range(CELL):
                for x in range(CELL):
                    r, g, b, _ = epx[x, y]
                    warmth = r - b
                    a = max(0, min(245, (warmth - 22) * 4))
                    epx[x, y] = (min(255, r + 20), min(255, g + 8), b, a)
            tile.alpha_composite(emb)
        elif tid == "umbral-ash":
            # Organic drifting violet-indigo umbral ash & glowing chrysanthemum motes
            mist = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
            md = ImageDraw.Draw(mist)
            for (cx, cy, rx, ry, col) in [
                (14, 14, 11, 5, (112, 74, 174, 118)),
                (33, 22, 12, 6, (142, 94, 212, 110)),
                (18, 35, 13, 5, (98, 62, 158, 122)),
            ]:
                md.ellipse((cx - rx, cy - ry, cx + rx, cy + ry), fill=col)
            mist = mist.filter(ImageFilter.GaussianBlur(radius=1.8))
            tile.alpha_composite(mist)
            for (ux, uy, r) in [(11, 13, 2), (31, 18, 2), (22, 34, 2), (37, 32, 1), (16, 26, 1)]:
                d.ellipse((ux - r - 1, uy - r - 1, ux + r + 1, uy + r + 1), fill=(176, 128, 246, 95))
                d.ellipse((ux - r, uy - r, ux + r, uy + r), fill=(228, 196, 255, 225))
        elif tid == "bell-node":
            # Real ornate gilded astronomical bell seal extracted from Black Bell Engine plate!
            dial = crisp_pixel_resize(fe.crop((34, 560, 224, 750)), (44, 44), sharpen=1.45).convert("RGBA")
            dial.putalpha(feathered_oval_mask(44, inset=1, blur=0.8))
            tile.alpha_composite(dial, (2, 2))
            # Subtle glowing violet core
            d.ellipse((19, 19, 28, 28), fill=(196, 148, 255, 190), outline=(242, 206, 118, 240))
        elif tid == "furnace-grate":
            # Real riveted cast-iron grate cropped from Oni Forge with molten furnace underlight!
            grate = crisp_pixel_resize(fe.crop((148, 24, 216, 92)), (42, 42), sharpen=1.45).convert("RGBA")
            gpx = grate.load()
            for y in range(42):
                for x in range(42):
                    r, g, b, _ = gpx[x, y]
                    # Make the dark holes inside the iron grate glow molten orange!
                    if max(r, g, b) < 38 and 6 <= x <= 35 and 6 <= y <= 35:
                        gpx[x, y] = (248, 128, 38, 235)
            d.rectangle((2, 2, 45, 45), fill=(26, 14, 12, 230))
            tile.alpha_composite(grate, (3, 3))
        elif tid == "legal-seal":
            # Weathered crimson-lacquer imperial seal inlaid in gilded stone frame
            d.rectangle((6, 6, 41, 41), fill=(48, 24, 24, 215), outline=(218, 178, 86, 240), width=2)
            d.rectangle((9, 9, 38, 38), fill=(148, 34, 34, 225), outline=(242, 204, 116, 215), width=1)
            d.line((15, 16, 32, 16), fill=(248, 222, 158, 230), width=2)
            d.line((23, 16, 23, 32), fill=(248, 222, 158, 230), width=2)
            d.line((16, 24, 31, 24), fill=(248, 222, 158, 220), width=2)
            d.line((15, 31, 32, 31), fill=(248, 222, 158, 230), width=2)
        elif tid == "flowing-water":
            # Directional rushing stream foam streaks
            for y in (9, 20, 31, 40):
                d.line([(2, y), (14, y - 3), (26, y + 2), (38, y - 2), (46, y + 1)], fill=(178, 232, 250, 175), width=2)
                d.line([(4, y + 3), (18, y + 1), (32, y + 4), (44, y + 2)], fill=(34, 88, 124, 130), width=1)
        elif tid == "high-gallery":
            # Carved dark-cedar & stone balustrade rail using real cedar planks
            wood = crisp_pixel_resize(th.crop((196, 650, 320, 740)), (44, 36), sharpen=1.35).convert("RGBA")
            tile.alpha_composite(wood, (2, 6))
            d.rectangle((2, 6, 45, 41), outline=(18, 12, 10, 245), width=2)
            d.rectangle((2, 6, 45, 11), fill=(116, 72, 42, 250))
            d.line((3, 7, 44, 7), fill=(218, 178, 92, 230))
            for bx in range(9, 40, 8):
                d.rectangle((bx, 11, bx + 2, 38), fill=(24, 16, 12, 215))
        elif tid == "archive-floor":
            # Warm herringbone walnut parquet insert from Kurohana Archive with brass corner studs
            parq = crisp_pixel_resize(ka.crop((312, 582, 456, 710)), (40, 40), sharpen=1.35)
            d.rectangle((3, 3, 44, 44), fill=(24, 16, 12, 220), outline=(188, 152, 78, 230))
            tile.alpha_composite(parq, (4, 4))
            for (cx, cy) in [(6, 6), (40, 6), (6, 40), (40, 40)]:
                d.rectangle((cx, cy, cx + 2, cy + 2), fill=(238, 202, 112, 245))
        elif tid == "dry-lantern":
            # Soft radial warm lantern glow halo + genuine carved mossy stone toro lantern!
            halo = Image.new("RGBA", (CELL, CELL), (0, 0, 0, 0))
            for y in range(CELL):
                for x in range(CELL):
                    dist = math.hypot(x - 23.5, y - 22.0)
                    a = int(max(0, min(110, 110 * (max(0.0, 1.0 - dist / 23.0) ** 1.6))))
                    if a > 0:
                        halo.putpixel((x, y), (252, 202, 102, a))
            tile.alpha_composite(halo)
            lan = fit_sprite_in_canvas(nature_props["stone-lantern"], CELL, CELL, pad_x=4, pad_top=2, pad_bottom=3, shadow=True, quantize_colors=48)
            tile.alpha_composite(lan, (0, 0))

        col = idx % 5
        row = idx // 5
        sheet.paste(tile, (col * CELL, row * CELL))

    out_dir.mkdir(parents=True, exist_ok=True)
    png_path = out_dir / "imperial-field-terrain-v2.png"
    sheet.save(png_path, format="PNG", optimize=True)
    sha = hashlib.sha256(png_path.read_bytes()).hexdigest()

    manifest = {
        "schema": "bbc-imperial-field-terrain/2",
        "id": "field-terrain-overlay-suite-v2",
        "file": png_path.name,
        "sha256": sha,
        "frameWidth": CELL,
        "frameHeight": CELL,
        "columns": 5,
        "rows": 4,
        "width": sheet.width,
        "height": sheet.height,
        "scaleFromV1": 3,
        "terrainIds": TERRAIN_IDS,
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser(description="Compile the 48x48 Imperial Pixel Tileset Suite v2.")
    parser.add_argument("--sources-dir", required=True, type=Path, help="Directory containing the 9 master pixel-art plates.")
    args = parser.parse_args()

    src = args.sources_dir
    plates = {
        "takamine_hoshigawa": Image.open(find_latest(src, "imperial_tiles_takamine_hoshigawa")).convert("RGB"),
        "sodegaura_kagura": Image.open(find_latest(src, "imperial_tiles_sodegaura_kagura")).convert("RGB"),
        "kurohana_archive": Image.open(find_latest(src, "imperial_tiles_kurohana_archive")).convert("RGB"),
        "forge_engine": Image.open(find_latest(src, "imperial_tiles_forge_engine")).convert("RGB"),
        "props_nature_lanterns_path": find_latest(src, "imperial_props_nature_lanterns"),
        "props_village_harbor_path": find_latest(src, "imperial_props_village_harbor"),
        "props_imperial_archive_path": find_latest(src, "imperial_props_imperial_archive_v2"),
        "props_forge_engine_path": find_latest(src, "imperial_props_forge_engine"),
        "landmarks_buildings_path": find_latest(src, "imperial_landmarks_buildings"),
    }

    world_res = build_world_tileset_v2(plates, REPO / "game" / "assets" / "art" / "world-tileset-suite-v2")
    props_manifest = build_field_props_v2(plates, world_res["theme_assets"], REPO / "game" / "assets" / "art" / "field-prop-suite-v2")
    terrain_manifest = build_field_terrain_v2(plates, REPO / "game" / "assets" / "art" / "field-terrain-suite-v2")

    summary = {
        "worldTilesV2": {k: world_res["manifest"][k] for k in ("file", "width", "height", "sha256")},
        "fieldPropsV2": {k: props_manifest[k] for k in ("file", "width", "height", "sha256")},
        "fieldTerrainV2": {k: terrain_manifest[k] for k in ("file", "width", "height", "sha256")},
    }
    print(json.dumps(summary, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
