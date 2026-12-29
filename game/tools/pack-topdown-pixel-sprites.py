#!/usr/bin/env python3
"""Pack Nano Banana top-down pixel sprite turnarounds & portrait sheets into
deterministic PlayStation-density runtime RGBA atlases + SHA-256 manifests.

Outputs:
  - game/assets/art/boss-field-suite-v1/boss-field-atlas-v1.png  (768x800, 12x10 of 64x80)
  - game/assets/art/npc-field-suite-v2/npc-field-atlas-v2.png    (768x1600, 12x20 of 64x80)
  - game/assets/art/boss-npc-portraits-v1/boss-npc-portraits-v1.png (512x128, 8x2 of 64x64)
"""
from __future__ import annotations

import argparse
import collections
import hashlib
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw

REPO = Path(__file__).resolve().parents[2]
GAME_ART = REPO / "game" / "assets" / "art"


def matte_white_bg(img: Image.Image, tol: float = 28.0, soft_tol: float = 46.0) -> Image.Image:
    """Border-seeded flood-fill alpha matting tuned for pure-white sprite sheets."""
    rgba = img.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()

    # Sample border average (almost pure white ~254,254,254)
    br, bg, bb = 255.0, 255.0, 255.0

    def dist(r: int, g: int, b: int) -> float:
        return ((r - br) ** 2 + (g - bg) ** 2 + (b - bb) ** 2) ** 0.5

    visited = bytearray(w * h)
    q: collections.deque[tuple[int, int]] = collections.deque()

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if dist(r, g, b) <= soft_tol:
                visited[y * w + x] = 1
                q.append((x, y))
    for y in range(h):
        for x in (0, w - 1):
            if not visited[y * w + x]:
                r, g, b, _ = px[x, y]
                if dist(r, g, b) <= soft_tol:
                    visited[y * w + x] = 1
                    q.append((x, y))

    while q:
        cx, cy = q.popleft()
        r, g, b, _ = px[cx, cy]
        d = dist(r, g, b)
        if d <= tol:
            px[cx, cy] = (0, 0, 0, 0)
            for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
                if 0 <= nx < w and 0 <= ny < h and not visited[ny * w + nx]:
                    nr, ng, nb, _ = px[nx, ny]
                    if dist(nr, ng, nb) <= soft_tol:
                        visited[ny * w + nx] = 1
                        q.append((nx, ny))
        else:
            # Soft fringe cleanup: make near-white edge pixels transparent for binary crispness
            px[cx, cy] = (0, 0, 0, 0)

    # Also clear interior enclosed pure-white gaps (between legs / arms / staffs)
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a > 0 and r >= 246 and g >= 246 and b >= 246:
                # Only punch out if at least 2 neighbors are also very bright white
                bright_nb = 0
                for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
                    nr, ng, nb, na = px[nx, ny]
                    if na == 0 or (nr >= 244 and ng >= 244 and nb >= 244):
                        bright_nb += 1
                if bright_nb >= 3:
                    px[x, y] = (0, 0, 0, 0)

    return rgba


def find_valley_splits(alpha_proj: list[int], count: int) -> list[tuple[int, int]]:
    """Split a 1D non-zero alpha projection into `count` clean cell intervals."""
    length = len(alpha_proj)
    step = length / count
    bounds = [0]
    for i in range(1, count):
        center = int(round(i * step))
        lo = max(bounds[-1] + 8, int(round(center - step * 0.28)))
        hi = min(length - 8, int(round(center + step * 0.28)))
        best_x = center
        best_val = alpha_proj[center]
        # Prefer widest zero run nearest center
        zero_xs = [x for x in range(lo, hi + 1) if alpha_proj[x] == 0]
        if zero_xs:
            # Find middle of the longest contiguous zero valley
            runs: list[tuple[int, int]] = []
            rs = zero_xs[0]
            prev = zero_xs[0]
            for x in zero_xs[1:]:
                if x == prev + 1:
                    prev = x
                else:
                    runs.append((rs, prev))
                    rs = x
                    prev = x
            runs.append((rs, prev))
            longest = max(runs, key=lambda pair: (pair[1] - pair[0], -abs((pair[0] + pair[1]) / 2 - center)))
            best_x = (longest[0] + longest[1]) // 2
        else:
            for x in range(lo, hi + 1):
                if alpha_proj[x] < best_val:
                    best_val = alpha_proj[x]
                    best_x = x
        bounds.append(best_x)
    bounds.append(length)
    return [(bounds[i], bounds[i + 1]) for i in range(count)]


def fit_sprite_to_cell(
    crop: Image.Image,
    cell_w: int = 64,
    cell_h: int = 80,
    target_h: int = 66,
    foot_y: int = 76,
    max_w: int = 58,
) -> Image.Image:
    bbox = crop.getbbox()
    out = Image.new("RGBA", (cell_w, cell_h), (0, 0, 0, 0))
    if not bbox:
        return out
    trimmed = crop.crop(bbox)
    tw, th = trimmed.size
    scale = min(max_w / max(1, tw), target_h / max(1, th))
    nw = max(1, int(round(tw * scale)))
    nh = max(1, int(round(th * scale)))
    # Crisp pixel-art downsample: LANCZOS on RGB + crisp thresholded alpha so zero fuzzy fringe
    resized = trimmed.resize((nw, nh), Image.Resampling.LANCZOS)
    rpx = resized.load()
    for y in range(nh):
        for x in range(nw):
            r, g, b, a = rpx[x, y]
            if a < 120:
                rpx[x, y] = (0, 0, 0, 0)
            else:
                rpx[x, y] = (r, g, b, 255)
    # Subtle 1px dark outline cleanup around opaque pixels only if edge is very bright
    ox = (cell_w - nw) // 2
    oy = max(2, foot_y - nh)
    out.alpha_composite(resized, (ox, oy))
    return out


def make_step_variant(cell: Image.Image, mode: str) -> Image.Image:
    """Create crisp pixel-art walk/gesture animation frames from a 64x80 idle frame."""
    w, h = cell.size
    out = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    # Find actual vertical sprite bounds so torso/leg split aligns with the real legs
    bbox = cell.getbbox()
    if not bbox:
        return out
    _, y0, _, y1 = bbox
    sprite_h = max(1, y1 - y0)
    split_y = min(h - 4, max(y0 + 8, int(round(y1 - sprite_h * 0.22))))
    mid_x = w // 2

    upper = cell.crop((0, 0, w, min(h, split_y + 2)))
    left_leg = cell.crop((0, split_y, mid_x, h))
    right_leg = cell.crop((mid_x, split_y, w, h))

    def safe_blit(src: Image.Image, dx: int, dy: int) -> None:
        sx0 = max(0, -dx)
        sy0 = max(0, -dy)
        tx = max(0, dx)
        ty = max(0, dy)
        sw = min(src.width - sx0, w - tx)
        sh = min(src.height - sy0, h - ty)
        if sw > 0 and sh > 0:
            out.alpha_composite(src.crop((sx0, sy0, sx0 + sw, sy0 + sh)), (tx, ty))

    if mode == "step-a":
        # Draw legs first, then upper body with 2px overlap so there is zero horizontal seam
        safe_blit(left_leg, -1, split_y - 1)
        safe_blit(right_leg, mid_x + 1, split_y)
        safe_blit(upper, 0, -1)
    elif mode == "step-b":
        safe_blit(left_leg, 1, split_y)
        safe_blit(right_leg, mid_x - 1, split_y - 1)
        safe_blit(upper, 0, -1)
    elif mode == "gesture":
        safe_blit(left_leg, 0, split_y)
        safe_blit(right_leg, mid_x, split_y)
        safe_blit(upper, 1, -1)
    else:
        return cell.copy()
    return out


def extract_4_views(sheet_path: Path) -> list[Image.Image]:
    raw = Image.open(sheet_path).convert("RGBA")
    matted = matte_white_bg(raw)
    w, h = matted.size
    alpha = matted.getchannel("A")
    apx = alpha.load()
    col_proj = [sum(1 for y in range(h) if apx[x, y] > 32) for x in range(w)]
    x_spans = find_valley_splits(col_proj, 4)
    return [matted.crop((x0, 0, x1, h)) for x0, x1 in x_spans]


def extract_4x4_grid(sheet_path: Path) -> list[list[Image.Image]]:
    raw = Image.open(sheet_path).convert("RGBA")
    matted = matte_white_bg(raw)
    w, h = matted.size
    alpha = matted.getchannel("A")
    apx = alpha.load()
    row_proj = [sum(1 for x in range(w) if apx[x, y] > 32) for y in range(h)]
    y_spans = find_valley_splits(row_proj, 4)
    rows: list[list[Image.Image]] = []
    for y0, y1 in y_spans:
        strip = matted.crop((0, y0, w, y1))
        sw, sh = strip.size
        sa = strip.getchannel("A").load()
        col_proj = [sum(1 for y in range(sh) if sa[x, y] > 32) for x in range(sw)]
        x_spans = find_valley_splits(col_proj, 4)
        rows.append([strip.crop((x0, 0, x1, sh)) for x0, x1 in x_spans])
    return rows


def extract_boss_views(spec: str | dict) -> list[Image.Image]:
    """Support either a 4-view white-bg turnaround sheet, an enemy-v3 atlas row, or a 6-pose HD RGBA sheet."""
    if isinstance(spec, str):
        return extract_4_views(Path(spec))
    kind = spec.get("kind")
    if kind == "enemy_v3_row":
        atlas = Image.open(spec["path"]).convert("RGBA")
        row = int(spec["row"])
        # enemy-field-atlas-v3: 80x80 cells; idle cols for north=0, east=9, south=18, west=27
        return [
            atlas.crop((col * 80, row * 80, (col + 1) * 80, (row + 1) * 80))
            for col in (0, 9, 18, 27)
        ]
    if kind == "hd_sheet":
        sheet = Image.open(spec["path"]).convert("RGBA")
        # 6 poses of 384x384 RGBA -> compose 4 distinct directional views (N, E, S, W)
        poses = [sheet.crop((i * 384, 0, (i + 1) * 384, 384)) for i in range(6)]
        p_n = poses[spec.get("northPose", 4)]
        p_e = poses[spec.get("eastPose", 1)]
        p_s = poses[spec.get("southPose", 0)]
        p_w = poses[spec.get("westPose", 2)].transpose(Image.Transpose.FLIP_LEFT_RIGHT) if spec.get("flipWest", True) else poses[spec.get("westPose", 2)]
        return [p_n, p_e, p_s, p_w]
    return extract_4_views(Path(spec["path"]))


def pack_boss_atlas(boss_inputs: dict) -> dict:
    boss_order = [
        "ashen-bailiff",
        "tithe-hound",
        "captain-kaji",
        "widow-of-fog",
        "furnace-abbot",
        "ujiro",
        "bell-warden-chiyo",
        "lady-enma",
        "yearless-bell",
        "kurozane",
    ]
    atlas = Image.new("RGBA", (768, 800), (0, 0, 0, 0))
    entries = []
    for row_idx, boss_id in enumerate(boss_order):
        views = extract_boss_views(boss_inputs[boss_id])
        target_h = 72 if boss_id in ("furnace-abbot", "yearless-bell", "kurozane", "lady-enma") else 66
        max_w = 62 if boss_id in ("tithe-hound", "yearless-bell", "kurozane", "lady-enma") else 58
        row_hashes = []
        for dir_idx, view in enumerate(views):
            idle = fit_sprite_to_cell(view, 64, 80, target_h=target_h, foot_y=76, max_w=max_w)
            step_a = make_step_variant(idle, "step-a")
            step_b = make_step_variant(idle, "step-b")
            for p_idx, cell in enumerate((idle, step_a, step_b)):
                col = dir_idx * 3 + p_idx
                atlas.alpha_composite(cell, (col * 64, row_idx * 80))
                row_hashes.append(hashlib.sha256(cell.tobytes()).hexdigest()[:16])
        entries.append({"id": boss_id, "row": row_idx, "frameCount": 12, "uniqueFrames": len(set(row_hashes))})

    out_dir = GAME_ART / "boss-field-suite-v1"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_png = out_dir / "boss-field-atlas-v1.png"
    atlas.save(out_png, format="PNG", optimize=True)
    sha = hashlib.sha256(out_png.read_bytes()).hexdigest()

    manifest = {
        "schema": "bbc-boss-field-atlas/1",
        "file": "boss-field-atlas-v1.png",
        "sha256": sha,
        "width": 768,
        "height": 800,
        "columns": 12,
        "rows": 10,
        "cellWidth": 64,
        "cellHeight": 80,
        "directions": ["north", "east", "south", "west"],
        "phases": ["idle", "step-a", "step-b"],
        "bosses": entries,
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def pack_npc_v2_atlas(npc_sheets: list[Path]) -> dict:
    role_order = [
        "speaker", "interviewee", "confined-person", "courier",
        "dock-worker", "ferry-captain", "market-seller", "trade-broker",
        "print-organizer", "port-clerk", "physician", "resident",
        "former-retainer", "caretaker", "net-mender", "post-keeper",
        "headman", "collector", "clerk", "network-elder",
    ]
    all_rows: list[list[Image.Image]] = []
    for sp in npc_sheets:
        all_rows.extend(extract_4x4_grid(sp))
    assert len(all_rows) == 20, f"Expected 20 NPC rows, got {len(all_rows)}"

    atlas = Image.new("RGBA", (768, 1600), (0, 0, 0, 0))
    entries = []
    for row_idx, (role_id, views) in enumerate(zip(role_order, all_rows)):
        row_hashes = []
        for dir_idx, view in enumerate(views):
            idle = fit_sprite_to_cell(view, 64, 80, target_h=62, foot_y=76, max_w=54)
            step = make_step_variant(idle, "step-a")
            gesture = make_step_variant(idle, "gesture")
            for p_idx, cell in enumerate((idle, step, gesture)):
                col = dir_idx * 3 + p_idx
                atlas.alpha_composite(cell, (col * 64, row_idx * 80))
                row_hashes.append(hashlib.sha256(cell.tobytes()).hexdigest()[:16])
        entries.append({"role": role_id, "row": row_idx, "frameCount": 12, "uniqueFrames": len(set(row_hashes))})

    out_dir = GAME_ART / "npc-field-suite-v2"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_png = out_dir / "npc-field-atlas-v2.png"
    atlas.save(out_png, format="PNG", optimize=True)
    sha = hashlib.sha256(out_png.read_bytes()).hexdigest()

    manifest = {
        "schema": "bbc-npc-field-atlas/2",
        "file": "npc-field-atlas-v2.png",
        "sha256": sha,
        "width": 768,
        "height": 1600,
        "columns": 12,
        "rows": 20,
        "cellWidth": 64,
        "cellHeight": 80,
        "directions": ["north", "east", "south", "west"],
        "phases": ["idle", "step", "gesture"],
        "roles": entries,
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def pack_portrait_atlas(sheet1: Path, sheet2: Path) -> dict:
    portrait_order = [
        "ashen-bailiff", "tithe-hound", "captain-kaji", "widow-of-fog",
        "furnace-abbot", "ujiro", "bell-warden-chiyo", "lady-enma",
        "yearless-bell", "kurozane", "sayo", "headman",
        "collector", "clerk", "network-elder", "witness",
    ]
    atlas = Image.new("RGBA", (512, 128), (20, 24, 38, 255))
    crops: list[Image.Image] = []
    for sheet_path in (sheet1, sheet2):
        im = Image.open(sheet_path).convert("RGBA")
        w, h = im.size
        cw, ch = w / 4.0, h / 2.0
        for r in range(2):
            for c in range(4):
                x0 = int(round(c * cw))
                y0 = int(round(r * ch))
                x1 = int(round((c + 1) * cw))
                y1 = int(round((r + 1) * ch))
                cell = im.crop((x0, y0, x1, y1))
                # Center-square crop tightly around the character bust
                side = min(cell.width, cell.height)
                sx0 = (cell.width - side) // 2
                sy0 = (cell.height - side) // 2
                sq = cell.crop((sx0, sy0, sx0 + side, sy0 + side)).resize((64, 64), Image.Resampling.LANCZOS)
                crops.append(sq)

    entries = []
    for idx, (pid, tile) in enumerate(zip(portrait_order, crops)):
        col = idx % 8
        row = idx // 8
        atlas.paste(tile, (col * 64, row * 64))
        entries.append({"id": pid, "column": col, "row": row})

    out_dir = GAME_ART / "boss-npc-portraits-v1"
    out_dir.mkdir(parents=True, exist_ok=True)
    out_png = out_dir / "boss-npc-portraits-v1.png"
    atlas.save(out_png, format="PNG", optimize=True)
    sha = hashlib.sha256(out_png.read_bytes()).hexdigest()

    manifest = {
        "schema": "bbc-boss-npc-portraits/1",
        "file": "boss-npc-portraits-v1.png",
        "sha256": sha,
        "width": 512,
        "height": 128,
        "columns": 8,
        "rows": 2,
        "cellWidth": 64,
        "cellHeight": 64,
        "portraits": entries,
    }
    (out_dir / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--config", required=True, help="JSON file mapping input paths for bosses, npcs, and portraits")
    args = parser.parse_args()
    cfg = json.loads(Path(args.config).read_text(encoding="utf-8-sig"))

    res = {}
    if "bosses" in cfg:
        res["bosses"] = pack_boss_atlas(cfg["bosses"])
    if "npcs" in cfg:
        res["npcs"] = pack_npc_v2_atlas([Path(p) for p in cfg["npcs"]])
    if "portraits" in cfg:
        res["portraits"] = pack_portrait_atlas(Path(cfg["portraits"][0]), Path(cfg["portraits"][1]))

    print(json.dumps({
        k: {"file": v["file"], "sha256": v["sha256"][:16], "dims": [v["width"], v["height"]]}
        for k, v in res.items()
    }, indent=2))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
