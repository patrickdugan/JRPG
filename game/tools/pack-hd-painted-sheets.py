#!/usr/bin/env python3
"""Matte 3x2 dark-charcoal painted sprite sheets into 2304x384 transparent RGBA runtime atlases.

Reads 3x2 painted character/boss/enemy sprite sheets on flat dark backgrounds,
removes the exterior background via border-seeded color-distance flood fill
(preserving interior dark garments/armor), normalizes uniform scale across all
6 poses, foot-anchors every cell to (192, 368) inside 384x384 frames, writes
`game/assets/art/hd-painted-v1/sheets/<id>.png`, and updates
`game/assets/art/hd-painted-v1/manifest.json` without modifying existing entries
unless explicitly listed.
"""
from __future__ import annotations

import collections
import hashlib
import json
import math
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[2]
HD_ROOT = REPO / "game" / "assets" / "art" / "hd-painted-v1"
SHEETS_DIR = HD_ROOT / "sheets"
MANIFEST_PATH = HD_ROOT / "manifest.json"
REVIEW_DIR = REPO / "assets" / "art" / "hd-painted-cast-review-v1"

CELL = 384
FOOT_X = 192
FOOT_Y = 368
MAX_W = 356
MAX_H = 344


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def sample_border_bg(img: Image.Image) -> tuple[float, float, float]:
    px = img.load()
    w, h = img.size
    samples = []
    for x in range(0, w, max(1, w // 32)):
        samples.append(px[x, 0][:3])
        samples.append(px[x, h - 1][:3])
    for y in range(0, h, max(1, h // 32)):
        samples.append(px[0, y][:3])
        samples.append(px[w - 1, y][:3])
    samples.sort(key=lambda c: c[0] + c[1] + c[2])
    mid = samples[len(samples) // 2]
    return (float(mid[0]), float(mid[1]), float(mid[2]))


def color_dist(rgb: tuple[int, int, int], bg: tuple[float, float, float]) -> float:
    dr = rgb[0] - bg[0]
    dg = rgb[1] - bg[1]
    db = rgb[2] - bg[2]
    return math.sqrt(dr * dr + dg * dg + db * db)


def matte_cell(cell_rgb: Image.Image, tol: float = 14.0, soft_tol: float = 24.0) -> Image.Image:
    rgba = cell_rgb.convert("RGBA")
    w, h = rgba.size
    px = rgba.load()
    bg = sample_border_bg(rgba)

    visited = bytearray(w * h)
    bg_mask = bytearray(w * h)
    q = collections.deque()

    def try_seed(x: int, y: int) -> None:
        idx = y * w + x
        if visited[idx]:
            return
        if color_dist(px[x, y][:3], bg) <= tol:
            visited[idx] = 1
            bg_mask[idx] = 1
            q.append((x, y))

    for x in range(w):
        try_seed(x, 0)
        try_seed(x, h - 1)
    for y in range(h):
        try_seed(0, y)
        try_seed(w - 1, y)

    while q:
        cx, cy = q.popleft()
        for nx, ny in ((cx - 1, cy), (cx + 1, cy), (cx, cy - 1), (cx, cy + 1)):
            if 0 <= nx < w and 0 <= ny < h:
                nidx = ny * w + nx
                if not visited[nidx]:
                    visited[nidx] = 1
                    if color_dist(px[nx, ny][:3], bg) <= tol:
                        bg_mask[nidx] = 1
                        q.append((nx, ny))

    # Clear confirmed background pixels
    for y in range(h):
        row_off = y * w
        for x in range(w):
            if bg_mask[row_off + x]:
                r, g, b, _ = px[x, y]
                px[x, y] = (r, g, b, 0)

    # Soften 1px halo fringe touching background
    for y in range(1, h - 1):
        row_off = y * w
        for x in range(1, w - 1):
            idx = row_off + x
            if bg_mask[idx]:
                continue
            if (
                bg_mask[idx - 1]
                or bg_mask[idx + 1]
                or bg_mask[idx - w]
                or bg_mask[idx + w]
            ):
                r, g, b, a = px[x, y]
                d = color_dist((r, g, b), bg)
                if d < soft_tol:
                    new_a = int(max(0, min(255, ((d - tol * 0.65) / max(1.0, soft_tol - tol * 0.65)) * 255)))
                    px[x, y] = (r, g, b, new_a)

    return rgba


def find_valley(counts: list[int], lo: int, hi: int) -> int:
    lo = max(1, lo)
    hi = min(len(counts) - 2, hi)
    best_i = (lo + hi) // 2
    best_v = counts[best_i]
    # Prefer the exact center of the widest zero-valley if zero columns exist
    zero_runs = []
    run_start = None
    for i in range(lo, hi + 1):
        if counts[i] == 0:
            if run_start is None:
                run_start = i
        else:
            if run_start is not None:
                zero_runs.append((run_start, i - 1))
                run_start = None
    if run_start is not None:
        zero_runs.append((run_start, hi))
    if zero_runs:
        longest = max(zero_runs, key=lambda r: r[1] - r[0])
        return (longest[0] + longest[1]) // 2
    for i in range(lo, hi + 1):
        if counts[i] < best_v:
            best_v = counts[i]
            best_i = i
    return best_i


def pack_sheet(src_path: Path, dst_path: Path, tol: float = 14.0) -> tuple[int, int]:
    with Image.open(src_path) as im:
        src = im.convert("RGB")
    sw, sh = src.size
    matted_full = matte_cell(src, tol=tol)
    alpha = matted_full.getchannel("A")
    apx = alpha.load()

    # Horizontal valley between top and bottom row
    row_counts = [sum(1 for x in range(sw) if apx[x, y] > 24) for y in range(sh)]
    split_y = find_valley(row_counts, int(sh * 0.42), int(sh * 0.58))

    matted_cells: list[Image.Image] = []
    bboxes: list[tuple[int, int, int, int] | None] = []
    for y0, y1 in ((0, split_y), (split_y, sh)):
        col_counts = [sum(1 for y in range(y0, y1) if apx[x, y] > 24) for x in range(sw)]
        x1 = find_valley(col_counts, int(sw * 0.25), int(sw * 0.45))
        x2 = find_valley(col_counts, int(sw * 0.56), int(sw * 0.76))
        for cx0, cx1 in ((0, x1), (x1, x2), (x2, sw)):
            crop = matted_full.crop((cx0, y0, cx1, y1))
            matted_cells.append(crop)
            bboxes.append(crop.getbbox())

    # Compute uniform scale across all 6 poses so height stays consistent
    max_bw = max((b[2] - b[0]) for b in bboxes if b) or 1
    max_bh = max((b[3] - b[1]) for b in bboxes if b) or 1
    scale = min(MAX_W / max_bw, MAX_H / max_bh)

    strip = Image.new("RGBA", (CELL * 6, CELL), (0, 0, 0, 0))
    for i, (cell_img, bbox) in enumerate(zip(matted_cells, bboxes)):
        if not bbox:
            continue
        trimmed = cell_img.crop(bbox)
        tw = max(1, int(round(trimmed.width * scale)))
        th = max(1, int(round(trimmed.height * scale)))
        # Clamp individual wide attack pose if needed
        if tw > MAX_W or th > MAX_H:
            s2 = min(MAX_W / trimmed.width, MAX_H / trimmed.height)
            tw = max(1, int(round(trimmed.width * s2)))
            th = max(1, int(round(trimmed.height * s2)))
        resized = trimmed.resize((tw, th), Image.Resampling.LANCZOS)
        dx = i * CELL + (FOOT_X - tw // 2)
        dy = FOOT_Y - th
        dx = max(i * CELL + 2, min((i + 1) * CELL - tw - 2, dx))
        dy = max(2, min(CELL - th - 2, dy))
        strip.alpha_composite(resized, (dx, dy))

    dst_path.parent.mkdir(parents=True, exist_ok=True)
    strip.save(dst_path, format="PNG", optimize=True)
    return strip.size


def register_actor(
    actor_id: str,
    src_path: Path,
    *,
    group: str,
    poses: list[str],
    draw_height: int,
    boss_forms_only: bool = False,
    tol: float = 14.0,
    copy_review_original: bool = True,
) -> dict:
    dst = SHEETS_DIR / f"{actor_id}.png"
    w, h = pack_sheet(src_path, dst, tol=tol)
    if copy_review_original:
        REVIEW_DIR.mkdir(parents=True, exist_ok=True)
        rev = REVIEW_DIR / f"{actor_id}-six-poses-original.png"
        with Image.open(src_path) as im:
            im.convert("RGB").resize((1536, 1024), Image.Resampling.LANCZOS).save(rev, format="PNG", optimize=True)

    manifest = json.loads(MANIFEST_PATH.read_text(encoding="utf-8"))
    rec = {
        "file": f"sheets/{actor_id}.png",
        "width": w,
        "height": h,
        "foot": [FOOT_X, FOOT_Y],
        "drawHeight": draw_height,
        "facing": "right",
        "group": group,
        "poses": poses,
        "sha256": sha256_file(dst),
    }
    if boss_forms_only:
        rec["bossFormsOnly"] = True
    manifest["actors"][actor_id] = rec
    MANIFEST_PATH.write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return rec


if __name__ == "__main__":
    # Self-test on Tithe Hound if present
    th = REPO / "assets/art/hd-painted-boss-review-v1/tithe-hound/tithe-hound-six-poses-original.png"
    if th.exists():
        rec = register_actor(
            "tithe-hound",
            th,
            group="enemy",
            poses=["idle", "move", "windup", "active", "hurt", "defeat"],
            draw_height=172,
            tol=26.0,
            copy_review_original=False,
        )
        print("Packed tithe-hound:", rec["sha256"][:12], rec["width"], "x", rec["height"])
