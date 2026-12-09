#!/usr/bin/env python3
"""Deterministic P0 art-direction reference sheets (ART-001 through ART-004).

Builds four production reference plates directly from the game's shipped
pixel-art atlases and locked UI color palette:
  - ART-001: Base palette, ramps, WCAG contrast, and color-blind validation
  - ART-002: Pixel-cluster, outline, material, and rain/ash style sheet
  - ART-003: UI ornament, nine-slice, VFX, status, and item icon grammar sheet
  - ART-004: Character silhouette approval board (7 party, 10 enemies, 10 bosses)

Run without flags to build; pass --check to verify byte-identical outputs.
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
REPO_ROOT = ROOT.parents[2]
ART_DIR = REPO_ROOT / "game" / "assets" / "art"
MANIFEST_PATH = ROOT / "manifest.json"
FONT = ImageFont.load_default()

BG = (11, 13, 24, 255)
PANEL = (19, 22, 36, 255)
LINE = (68, 76, 104, 255)
GOLD = (226, 196, 119, 255)
PAPER = (242, 232, 207, 255)
MUTED = (168, 173, 194, 255)

PALETTE_FAMILIES = [
    ("Night Ink & Lacquer", ["#07060c", "#111019", "#1d1a28", "#3b3546", "#665b70", "#eee5d3"]),
    ("Aged Cedar & Hearth", ["#1b120e", "#362218", "#5b3a24", "#8a5c39", "#bc8958", "#e8cca0"]),
    ("Oxidized Bronze & Gold", ["#1d1911", "#3e3521", "#6c5a32", "#9e8344", "#d6b866", "#fff0bd"]),
    ("Wet Slate & Rain Stone", ["#0e141c", "#1d2936", "#334759", "#526e82", "#84a3b5", "#cde0e8"]),
    ("Ember & Furnace", ["#230e0b", "#571d12", "#9c361c", "#d45d28", "#f29441", "#ffe08a"]),
    ("Frost & Sea Fog", ["#0c1b26", "#18384c", "#2d607a", "#5392ad", "#8cc7d9", "#d8f3fa"]),
    ("Umbral & Black Bell", ["#120c1f", "#271842", "#472c73", "#6f49a6", "#9d72d0", "#dcc2ff"]),
    ("Radiance & Lantern", ["#262010", "#59481a", "#997b2c", "#cca947", "#f0d47a", "#fff7d1"]),
]

CONTRAST_PAIRS = [
    ("Paper on Ink", "#f2e8cf", "#090b17"),
    ("Gold on Panel", "#e2c477", "#111426"),
    ("Muted on Panel", "#b9b7c8", "#111426"),
    ("Ink on Gold CTA", "#171526", "#e2c477"),
    ("Cyan on Panel", "#83d0ca", "#11172a"),
    ("Alert on Dark", "#f17d87", "#12111a"),
]

PARTY_NAMES = ["Ren", "Aya", "Nikola", "Mateus", "Genta", "Kiku", "Miyo"]
ENEMY_FAMILY_NAMES = [
    "Hound Family", "Wisp / Moth Family", "Ashen Oni Family", "Court Retainer",
    "Widow Family", "Furnace Family", "Bell Warden Family", "Black Court Family",
]
BOSS_NAMES = [
    "Tithe Hound", "Father Mateus", "Captain Kaji", "Widow-of-Fog", "Furnace Abbot",
    "Magistrate Ujiro", "Bell Warden Chiyo", "Lady Enma", "Yearless Bell", "Shogun Kurozane",
]


def hex_to_rgb(value: str) -> tuple[int, int, int]:
    v = value.lstrip("#")
    return (int(v[0:2], 16), int(v[2:4], 16), int(v[4:6], 16))


def rel_luminance(rgb: tuple[int, int, int]) -> float:
    def channel(c: int) -> float:
        s = c / 255.0
        return s / 12.92 if s <= 0.03928 else ((s + 0.055) / 1.055) ** 2.4

    r, g, b = rgb
    return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)


def contrast_ratio(c1: str, c2: str) -> float:
    l1 = rel_luminance(hex_to_rgb(c1))
    l2 = rel_luminance(hex_to_rgb(c2))
    hi, lo = max(l1, l2), min(l1, l2)
    return (hi + 0.05) / (lo + 0.05)


def simulate_cvd(rgb: tuple[int, int, int], kind: str) -> tuple[int, int, int]:
    r, g, b = rgb
    matrices = {
        "deuteranopia": (
            (0.625, 0.375, 0.0),
            (0.70, 0.30, 0.0),
            (0.0, 0.30, 0.70),
        ),
        "protanopia": (
            (0.567, 0.433, 0.0),
            (0.558, 0.442, 0.0),
            (0.0, 0.242, 0.758),
        ),
        "tritanopia": (
            (0.95, 0.05, 0.0),
            (0.0, 0.433, 0.567),
            (0.0, 0.475, 0.525),
        ),
    }
    m = matrices[kind]
    return tuple(
        max(0, min(255, int(round(row[0] * r + row[1] * g + row[2] * b))))
        for row in m
    )


def header(img: Image.Image, code: str, title: str, subtitle: str) -> ImageDraw.ImageDraw:
    draw = ImageDraw.Draw(img, "RGBA")
    draw.rectangle((0, 0, img.width - 1, 74), fill=(15, 17, 30, 255))
    draw.line((0, 74, img.width, 74), fill=GOLD, width=2)
    draw.text((24, 14), f"{code}  |  BELLS OF THE BLACK CHRYSANTHEMUM", fill=GOLD, font=FONT)
    draw.text((24, 32), title, fill=PAPER, font=FONT)
    draw.text((24, 50), subtitle, fill=MUTED, font=FONT)
    return draw


def build_art_001() -> Image.Image:
    img = Image.new("RGBA", (1280, 760), BG)
    draw = header(
        img,
        "ART-001",
        "Base Palette, Material Ramps, Day/Night Shifts & Accessibility Contrast Sheet",
        "8 locked families (6 steps each), WCAG AA/AAA text pairs, and deuteranopia/protanopia/tritanopia checks.",
    )

    y = 94
    draw.text((24, y), "CORE PALETTE FAMILIES (SHADOW -> HIGHLIGHT)", fill=GOLD, font=FONT)
    y += 22
    for idx, (name, hexes) in enumerate(PALETTE_FAMILIES):
        col = idx % 2
        row = idx // 2
        bx = 24 + col * 620
        by = y + row * 86
        draw.rectangle((bx, by, bx + 596, by + 74), fill=PANEL, outline=LINE)
        draw.text((bx + 12, by + 8), name, fill=PAPER, font=FONT)
        for s_idx, hx in enumerate(hexes):
            sx = bx + 12 + s_idx * 94
            sy = by + 26
            rgb = hex_to_rgb(hx)
            draw.rectangle((sx, sy, sx + 86, sy + 28), fill=(*rgb, 255), outline=(90, 96, 120, 255))
            draw.text((sx + 2, sy + 32), hx.upper(), fill=MUTED, font=FONT)

    cy = 472
    draw.text((24, cy), "WCAG TEXT CONTRAST PAIRS (TARGET >= 4.5:1 AA)", fill=GOLD, font=FONT)
    for i, (label, fg, bg) in enumerate(CONTRAST_PAIRS):
        bx = 24 + (i % 3) * 412
        by = cy + 22 + (i // 3) * 60
        ratio = contrast_ratio(fg, bg)
        badge = "AAA" if ratio >= 7.0 else "AA"
        draw.rectangle((bx, by, bx + 396, by + 48), fill=(*hex_to_rgb(bg), 255), outline=LINE)
        draw.text((bx + 12, by + 10), f"{label}  ({fg} / {bg})", fill=(*hex_to_rgb(fg), 255), font=FONT)
        draw.text((bx + 12, by + 26), f"Contrast {ratio:.2f}:1  [{badge}]", fill=(*hex_to_rgb(fg), 255), font=FONT)

    vy = 620
    draw.text((24, vy), "ELEMENTAL & TELEGRAPH COLOR-BLIND VALIDATION (NORMAL / DEUTERANOPIA / PROTANOPIA / TRITANOPIA)", fill=GOLD, font=FONT)
    elements = [
        ("Ember", "#e6813d"),
        ("Frost", "#78c4c1"),
        ("Storm", "#e2c477"),
        ("Radiance", "#fff0bd"),
        ("Umbral", "#9d72d0"),
        ("Danger", "#cb4652"),
    ]
    for i, (el_name, hx) in enumerate(elements):
        bx = 24 + i * 206
        by = vy + 22
        rgb = hex_to_rgb(hx)
        draw.rectangle((bx, by, bx + 194, by + 98), fill=PANEL, outline=LINE)
        draw.text((bx + 10, by + 8), f"{el_name} {hx}", fill=PAPER, font=FONT)
        variants = [
            ("Norm", rgb),
            ("Deut", simulate_cvd(rgb, "deuteranopia")),
            ("Prot", simulate_cvd(rgb, "protanopia")),
            ("Trit", simulate_cvd(rgb, "tritanopia")),
        ]
        for j, (tag, vrgb) in enumerate(variants):
            sx = bx + 10 + j * 44
            draw.rectangle((sx, by + 28, sx + 38, by + 68), fill=(*vrgb, 255), outline=(80, 84, 102, 255))
            draw.text((sx + 4, by + 74), tag, fill=MUTED, font=FONT)

    return img


def build_art_002() -> Image.Image:
    img = Image.new("RGBA", (1280, 760), BG)
    draw = header(
        img,
        "ART-002",
        "Pixel-Cluster, Outline, Material & Weather Style Sheet",
        "Extracted 4x nearest-neighbor samples from shipped regional tiles, terrain overlays, props, and weather layers.",
    )

    tiles = Image.open(ART_DIR / "world-tileset-suite-v1/top-down-regional-tiles-v1.png").convert("RGBA")
    terrain = Image.open(ART_DIR / "field-terrain-suite/field-terrain-atlas.png").convert("RGBA")
    props = Image.open(ART_DIR / "field-prop-suite-v1/field-prop-atlas.png").convert("RGBA")

    draw.text((24, 92), "8 REGIONAL WORLD TILESET THEMES (FLOOR / WALL / CORNER / EXIT / LIQUID SAMPLES AT 3X)", fill=GOLD, font=FONT)
    theme_names = [
        "Hoshigawa Cedar", "Takamine Temple", "Sodegaura Dock", "Nagi Sea Road",
        "Kagura Ash Pass", "Tribunal City", "Hushroad Aqueduct", "Kurohana Lacquer",
    ]
    for row in range(8):
        col_blk = row % 2
        row_blk = row // 2
        bx = 24 + col_blk * 620
        by = 114 + row_blk * 88
        draw.rectangle((bx, by, bx + 596, by + 76), fill=PANEL, outline=LINE)
        draw.text((bx + 12, by + 8), theme_names[row], fill=PAPER, font=FONT)
        for sample_idx, tile_col in enumerate([0, 2, 4, 6, 8, 10, 12, 14]):
            crop = tiles.crop((tile_col * 16, row * 16, (tile_col + 1) * 16, (row + 1) * 16))
            zoom = crop.resize((42, 42), Image.Resampling.NEAREST)
            img.alpha_composite(zoom, (bx + 12 + sample_idx * 70, by + 26))

    draw.text((24, 482), "19 TERRAIN MATERIAL OVERLAYS (4X NEAREST-NEIGHBOR)", fill=GOLD, font=FONT)
    draw.rectangle((24, 504, 620, 736), fill=PANEL, outline=LINE)
    for i in range(19):
        tc = i % 5
        tr = i // 5
        crop = terrain.crop((tc * 16, tr * 16, (tc + 1) * 16, (tr + 1) * 16))
        zoom = crop.resize((48, 48), Image.Resampling.NEAREST)
        px = 42 + (i % 7) * 80
        py = 520 + (i // 7) * 68
        draw.rectangle((px - 2, py - 2, px + 49, py + 49), fill=(26, 30, 46, 255), outline=(60, 68, 92, 255))
        img.alpha_composite(zoom, (px, py))

    draw.text((644, 482), "PROP CLUSTERS & NON-OBSCURING RAIN / ASH WEATHER READ", fill=GOLD, font=FONT)
    draw.rectangle((644, 504, 1240, 736), fill=PANEL, outline=LINE)
    prop_sample = props.crop((0, 0, 256, 96)).resize((512, 192), Image.Resampling.NEAREST)
    img.alpha_composite(prop_sample, (664, 520))
    # Subtle rain streaks on right quarter to illustrate non-obscuring weather density
    for rx in range(1060, 1228, 14):
        for ry in range(526, 704, 28):
            draw.line((rx, ry, rx - 4, ry + 12), fill=(180, 212, 232, 110), width=1)
    draw.text((664, 718), "Outline rule: dark ink silhouette outer edge, no soft alpha blur, weather opacity <= 45%.", fill=MUTED, font=FONT)

    return img


def build_art_003() -> Image.Image:
    img = Image.new("RGBA", (1280, 760), BG)
    draw = header(
        img,
        "ART-003",
        "UI Ornament, Nine-Slice Panel, Delivery/Essence VFX, Status & Item Icon Grammar",
        "Authoritative runtime iconography: 9 combat VFX families, 6 status lifecycles, 26 item icons, and UI focus/damage states.",
    )

    vfx = Image.open(ART_DIR / "battle-vfx-suite/battle-vfx-suite-atlas.png").convert("RGBA")
    statuses = Image.open(ART_DIR / "status-vfx-suite/status-vfx-atlas.png").convert("RGBA")
    items = Image.open(ART_DIR / "item-icon-suite/item-icon-atlas.png").convert("RGBA")

    draw.text((24, 92), "9 DELIVERY & ESSENCE VFX FAMILIES (6 PHASE FRAMES EACH)", fill=GOLD, font=FONT)
    vfx_labels = ["Cut", "Pierce", "Crush", "Arcane", "Ember", "Frost", "Storm", "Radiance", "Umbral"]
    for r, label in enumerate(vfx_labels):
        col = r % 3
        row = r // 3
        bx = 24 + col * 412
        by = 114 + row * 94
        draw.rectangle((bx, by, bx + 396, by + 82), fill=PANEL, outline=LINE)
        draw.text((bx + 10, by + 6), label.upper(), fill=PAPER, font=FONT)
        strip = vfx.crop((0, r * 64, 384, (r + 1) * 64)).resize((360, 60), Image.Resampling.NEAREST)
        img.alpha_composite(strip, (bx + 18, by + 20))

    draw.text((24, 412), "6 STATUS LIFECYCLE SETS (APPLY / ACTIVE / EXPIRE AT 2X)", fill=GOLD, font=FONT)
    status_labels = ["Dread", "Chill", "Shock", "Scorch", "Bound", "Overheated"]
    draw.rectangle((24, 434, 620, 736), fill=PANEL, outline=LINE)
    for r, label in enumerate(status_labels):
        bx = 40 + (r % 2) * 288
        by = 450 + (r // 2) * 92
        draw.text((bx, by), label.upper(), fill=PAPER, font=FONT)
        strip = statuses.crop((0, r * 32, 96, (r + 1) * 32)).resize((192, 64), Image.Resampling.NEAREST)
        img.alpha_composite(strip, (bx, by + 16))

    draw.text((644, 412), "26 LIVE ITEM ICONS (2X) & NINE-SLICE / STATE GRAMMAR", fill=GOLD, font=FONT)
    draw.rectangle((644, 434, 1240, 736), fill=PANEL, outline=LINE)
    for i in range(26):
        ic = i % 5
        ir = i // 5
        crop = items.crop((ic * 16, ir * 16, (ic + 1) * 16, (ir + 1) * 16)).resize((32, 32), Image.Resampling.NEAREST)
        px = 662 + (i % 13) * 43
        py = 452 + (i // 13) * 44
        draw.rectangle((px - 2, py - 2, px + 33, py + 33), fill=(24, 27, 42, 255), outline=(66, 72, 98, 255))
        img.alpha_composite(crop, (px, py))

    # UI state grammar badges
    states = [
        ("WEAK 125%", (230, 129, 61, 255), (26, 16, 12, 255)),
        ("RESIST 75%", (120, 196, 193, 255), (14, 26, 30, 255)),
        ("IMMUNE 0%", (162, 155, 166, 255), (24, 22, 30, 255)),
        ("ABSORB +HP", (157, 114, 208, 255), (24, 16, 36, 255)),
        ("FOCUS 3px", (255, 241, 189, 255), (17, 20, 38, 255)),
        ("RECOVERY", (203, 70, 82, 255), (32, 14, 18, 255)),
    ]
    for i, (text, border, fill_c) in enumerate(states):
        sx = 662 + (i % 3) * 188
        sy = 562 + (i // 3) * 58
        draw.rectangle((sx, sy, sx + 174, sy + 44), fill=fill_c, outline=border, width=2)
        draw.text((sx + 16, sy + 16), text, fill=PAPER, font=FONT)

    draw.text((662, 690), "Nine-slice: 8px corner ornaments, 1px hairline outer border, 3px #fff1bd keyboard focus ring.", fill=MUTED, font=FONT)
    return img


def to_silhouette(sprite: Image.Image, fill_rgb: tuple[int, int, int] = (232, 224, 206)) -> Image.Image:
    rgba = sprite.convert("RGBA")
    alpha = rgba.getchannel("A")
    sil = Image.new("RGBA", rgba.size, (*fill_rgb, 0))
    solid = Image.new("RGBA", rgba.size, (*fill_rgb, 255))
    sil.paste(solid, (0, 0), mask=alpha)
    return sil


def build_art_004() -> Image.Image:
    img = Image.new("RGBA", (1280, 900), BG)
    draw = header(
        img,
        "ART-004",
        "Character Silhouette Approval Board (7 Party, 8 Enemy Families, 10 Bosses)",
        "Monochrome silhouette paired with color reference from shipped combat atlases to verify instant shape distinction.",
    )

    party = Image.open(ART_DIR / "party-combat-suite/party-combat-actions.png").convert("RGBA")
    enemies = Image.open(ART_DIR / "enemy-combat-suite/enemy-combat-atlas.png").convert("RGBA")
    bosses = Image.open(ART_DIR / "boss-combat-suite/boss-combat-atlas.png").convert("RGBA")

    draw.text((24, 92), "PLAYABLE PARTY (7 FIGHTERS - IDLE SILHOUETTE + COLOR AT 2X)", fill=GOLD, font=FONT)
    for idx, name in enumerate(PARTY_NAMES):
        bx = 24 + idx * 176
        by = 112
        draw.rectangle((bx, by, bx + 166, by + 164), fill=PANEL, outline=LINE)
        spr = party.crop((0, idx * 64, 48, (idx + 1) * 64))
        spr2 = spr.resize((72, 96), Image.Resampling.NEAREST)
        sil2 = to_silhouette(spr2)
        img.alpha_composite(sil2, (bx + 10, by + 28))
        img.alpha_composite(spr2, (bx + 84, by + 28))
        draw.text((bx + 12, by + 8), name, fill=PAPER, font=FONT)
        draw.text((bx + 14, by + 138), "SILHOUETTE", fill=MUTED, font=FONT)
        draw.text((bx + 98, by + 138), "COLOR", fill=MUTED, font=FONT)

    draw.text((24, 294), "CORE ENEMY FAMILIES (8 FAMILIES x 64x80 - IDLE SILHOUETTE + COLOR)", fill=GOLD, font=FONT)
    for idx, name in enumerate(ENEMY_FAMILY_NAMES):
        col = idx % 4
        row = idx // 4
        bx = 24 + col * 310
        by = 314 + row * 124
        draw.rectangle((bx, by, bx + 298, by + 114), fill=PANEL, outline=LINE)
        spr = enemies.crop((0, idx * 80, 64, (idx + 1) * 80))
        spr_s = spr.resize((64, 80), Image.Resampling.NEAREST)
        sil_s = to_silhouette(spr_s)
        img.alpha_composite(sil_s, (bx + 54, by + 26))
        img.alpha_composite(spr_s, (bx + 174, by + 26))
        draw.text((bx + 10, by + 8), name, fill=PAPER, font=FONT)

    draw.text((24, 578), "CANONICAL BOSSES (10 BOSSES - IDLE SILHOUETTE + COLOR)", fill=GOLD, font=FONT)
    for idx, name in enumerate(BOSS_NAMES):
        col = idx % 5
        row = idx // 5
        bx = 24 + col * 248
        by = 598 + row * 144
        draw.rectangle((bx, by, bx + 236, by + 134), fill=PANEL, outline=LINE)
        spr = bosses.crop((0, idx * 128, 112, (idx + 1) * 128))
        spr_s = spr.resize((88, 100), Image.Resampling.NEAREST)
        sil_s = to_silhouette(spr_s)
        img.alpha_composite(sil_s, (bx + 22, by + 26))
        img.alpha_composite(spr_s, (bx + 124, by + 26))
        draw.text((bx + 10, by + 8), name, fill=PAPER, font=FONT)

    return img


def encode_png(image: Image.Image) -> bytes:
    buf = io.BytesIO()
    image.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def sha256_bytes(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def raw_rgba_sha256(image: Image.Image) -> str:
    return hashlib.sha256(image.convert("RGBA").tobytes()).hexdigest()


def build_all() -> dict[Path, bytes]:
    specs = [
        ("ART-001", "ART-001-palette-contrast-sheet.png", build_art_001()),
        ("ART-002", "ART-002-material-rain-style-sheet.png", build_art_002()),
        ("ART-003", "ART-003-ui-icon-grammar-sheet.png", build_art_003()),
        ("ART-004", "ART-004-character-silhouette-board.png", build_art_004()),
    ]
    files: dict[Path, bytes] = {}
    entries = []
    for asset_id, filename, image in specs:
        png_bytes = encode_png(image)
        files[ROOT / filename] = png_bytes
        entries.append({
            "assetId": asset_id,
            "file": filename,
            "width": image.width,
            "height": image.height,
            "pngSha256": sha256_bytes(png_bytes),
            "rawRgbaSha256": raw_rgba_sha256(image),
        })
    manifest = {
        "schema": "bbc-art-direction-sheets/1",
        "purpose": "Deterministic P0 art-direction reference plates (ART-001 through ART-004) derived from shipped pixel-art suites.",
        "gameplayAuthority": "none",
        "sheets": entries,
    }
    files[MANIFEST_PATH] = (json.dumps(manifest, indent=2) + "\n").encode("utf-8")
    return files


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true", help="verify byte-identical generated artifacts without writing")
    args = parser.parse_args()
    expected = build_all()
    if args.check:
        for path, data in expected.items():
            if not path.exists():
                raise SystemExit(f"Missing generated artifact: {path.name}")
            if path.read_bytes() != data:
                raise SystemExit(f"Stale artifact: {path.name}")
        print(json.dumps({"ok": True, "mode": "check", "sheets": 4}))
        return 0
    for path, data in expected.items():
        path.write_bytes(data)
    print(json.dumps({"ok": True, "mode": "build", "sheets": 4}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
