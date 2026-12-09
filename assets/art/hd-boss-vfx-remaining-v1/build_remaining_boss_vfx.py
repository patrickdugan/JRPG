#!/usr/bin/env python3
"""Deterministic HD presentation VFX for the remaining 4 canonical JRPG bosses.

Complements game/assets/art/hd-boss-vfx-v1 (6 bosses) by completing all 10
canonical bosses with matching 256x256 x 12-frame RGBA PNG strips (3072x256),
editable SVG vector sources, a contact sheet, and SHA-256 manifest receipts:
  - tithe-hound  (Consume Ink / Ledger Maul)
  - mateus       (Crimson Litany / Blood Ward)
  - captain-kaji (Crane Surge / Chain Haul)
  - kurozane     (Black Chrysanthemum / Blood Eclipse)
"""
from __future__ import annotations

import argparse
import hashlib
import io
import json
import math
import random
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
SVG_DIR = ROOT / "vector-sources"
MANIFEST_PATH = ROOT / "manifest.json"
CONTACT_PATH = ROOT / "contact-sheet.png"

N = 12
SIZE = 256
AA = 2
STAGES = ("windup", "active")
SCHEMA = "bbc-hd-boss-vfx-remaining/1"

BOSSES = {
    "tithe-hound": {
        "label": "Tithe Hound",
        "signature": "Consume Ink",
        "strike": "Ledger Maul",
        "color": (236, 154, 72),
        "dark": (72, 34, 88),
        "mode": "ink-maul",
    },
    "mateus": {
        "label": "Father Mateus Avelar",
        "signature": "Crimson Litany",
        "strike": "Blood Ward",
        "color": (224, 72, 92),
        "dark": (108, 28, 66),
        "mode": "litany",
    },
    "captain-kaji": {
        "label": "Captain Kaji",
        "signature": "Crane Surge",
        "strike": "Chain Haul",
        "color": (122, 206, 224),
        "dark": (48, 86, 128),
        "mode": "storm-chain",
    },
    "kurozane": {
        "label": "Shogun Kurozane",
        "signature": "Black Chrysanthemum",
        "strike": "Blood Eclipse",
        "color": (196, 126, 245),
        "dark": (146, 36, 62),
        "mode": "chrysanthemum",
    },
}


def sha(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def pt(v: float) -> int:
    return int(round(v * AA))


def xy_box(cx: float, cy: float, rx: float, ry: float) -> tuple[int, int, int, int]:
    return (pt(cx - rx), pt(cy - ry), pt(cx + rx), pt(cy + ry))


def core_glow(draw: ImageDraw.ImageDraw, cx: float, cy: float, r: float, color: tuple[int, int, int], alpha: float) -> None:
    for k in range(7, 0, -1):
        rr = r * (0.38 + k * 0.19)
        draw.ellipse(xy_box(cx, cy, rr, rr), fill=(*color, int(alpha * (1 - k / 8) ** 1.6)))


def draw_frame(boss: str, stage: str, frame: int) -> Image.Image:
    spec = BOSSES[boss]
    phase = frame / (N - 1)
    strength = (0.3 + 0.7 * phase) if stage == "windup" else (1.0 - 0.22 * phase)
    base = Image.new("RGBA", (SIZE * AA, SIZE * AA), (0, 0, 0, 0))
    haze = Image.new("RGBA", base.size, (0, 0, 0, 0))
    h = ImageDraw.Draw(haze, "RGBA")
    ink = ImageDraw.Draw(base, "RGBA")
    color, dark = spec["color"], spec["dark"]
    rng = random.Random(f"{boss}:{stage}:{frame}")
    cx, cy = 128.0, 122.0
    mode = spec["mode"]

    if mode == "ink-maul":
        core_glow(h, cx, cy, 42 + 28 * phase, dark, 155 * strength)
        core_glow(h, cx + 10 * phase, cy, 24 + 16 * phase, color, 175 * strength)
        arcs = 3 if stage == "windup" else 5
        for i in range(arcs):
            offset = (i - (arcs - 1) / 2) * 18
            pts = []
            for s in range(9):
                t = s / 8
                x = 42 + t * 172 if stage == "active" else 76 + t * 108 * phase
                y = cy + offset + math.sin(t * math.pi + phase * 3.0 + i) * (14 if stage == "active" else 9)
                pts.append((pt(x), pt(y)))
            ink.line(pts, fill=(*color, int(230 * strength)), width=pt(4 if stage == "active" else 2.5))
            ink.line(pts, fill=(*dark, int(190 * strength)), width=pt(2))
        for _ in range(14):
            ang = rng.uniform(0, math.tau)
            dist = rng.uniform(18, 92 * (0.4 + 0.6 * phase))
            px, py = cx + math.cos(ang) * dist, cy + math.sin(ang) * dist * 0.72
            r = rng.uniform(2, 5.5)
            ink.ellipse(xy_box(px, py, r, r), fill=(*color, int(210 * strength)))

    elif mode == "litany":
        core_glow(h, cx, cy, 48 + 26 * phase, dark, 160 * strength)
        core_glow(h, cx, cy, 22 + 22 * phase, color, 185 * strength)
        ring_r = (78 - 32 * phase) if stage == "windup" else (30 + 76 * phase)
        ink.ellipse(xy_box(cx, cy, ring_r, ring_r * 0.84), outline=(*color, int(235 * strength)), width=pt(3.5))
        ink.ellipse(xy_box(cx, cy, ring_r * 0.72, ring_r * 0.6), outline=(255, 226, 214, int(185 * strength)), width=pt(2))
        # Twin seal diamond nodes
        for side in (-1, 1):
            nx = cx + side * (56 * (1 - 0.35 * phase) if stage == "windup" else 42 + 54 * phase)
            ny = cy - 10 + side * 6 * math.sin(phase * math.tau)
            diamond = [(pt(nx), pt(ny - 14)), (pt(nx + 10), pt(ny)), (pt(nx), pt(ny + 14)), (pt(nx - 10), pt(ny))]
            ink.polygon(diamond, fill=(*dark, int(210 * strength)), outline=(*color, int(240 * strength)))
        if stage == "active":
            ink.line((pt(24), pt(cy), pt(232), pt(cy)), fill=(*color, int(245 * strength)), width=pt(7))
            ink.line((pt(28), pt(cy), pt(228), pt(cy)), fill=(255, 236, 226, int(220 * strength)), width=pt(2.5))

    elif mode == "storm-chain":
        core_glow(h, cx, cy, 44 + 24 * phase, dark, 145 * strength)
        core_glow(h, cx, cy - 12, 26 + 20 * phase, color, 175 * strength)
        # Storm hook chain arcs + harbor surge waves
        links = 7
        for i in range(links):
            t = i / (links - 1)
            lx = 46 + t * 164 if stage == "active" else 56 + t * (90 + 50 * phase)
            ly = cy - 36 * math.sin(t * math.pi + phase * 1.4)
            ink.ellipse(xy_box(lx, ly, 10, 6), outline=(218, 236, 244, int(225 * strength)), width=pt(2.5))
        for w in range(3):
            wy = cy + 28 + w * 14
            pts = [
                (pt(28 + s * 22), pt(wy + math.sin(s * 0.9 + phase * math.tau + w) * (10 if stage == "active" else 5)))
                for s in range(10)
            ]
            ink.line(pts, fill=(*color, int(215 * strength)), width=pt(3 if stage == "active" else 2))

    elif mode == "chrysanthemum":
        core_glow(h, cx, cy, 52 + 34 * phase, dark, 170 * strength)
        core_glow(h, cx, cy, 30 + 26 * phase, color, 190 * strength)
        petals = 16
        spin = phase * (0.6 if stage == "windup" else 1.4)
        outer = (36 + 54 * phase) if stage == "windup" else (58 + 52 * phase)
        for p in range(petals):
            ang = (p / petals) * math.tau + spin
            dx, dy = math.cos(ang), math.sin(ang)
            nx, ny = -dy, dx
            w = 7.5 if p % 2 == 0 else 5.0
            length = outer if p % 2 == 0 else outer * 0.78
            poly = [
                (pt(cx + dx * 12), pt(cy + dy * 12)),
                (pt(cx + dx * length * 0.55 + nx * w), pt(cy + dy * length * 0.55 + ny * w)),
                (pt(cx + dx * length), pt(cy + dy * length)),
                (pt(cx + dx * length * 0.55 - nx * w), pt(cy + dy * length * 0.55 - ny * w)),
            ]
            fill_col = color if p % 2 == 0 else dark
            ink.polygon(poly, fill=(*fill_col, int(210 * strength)), outline=(245, 224, 255, int(190 * strength)))
        ink.ellipse(xy_box(cx, cy, 18, 18), fill=(18, 12, 28, int(240 * strength)), outline=(240, 212, 122, int(235 * strength)), width=pt(2.5))

    blurred = haze.filter(ImageFilter.GaussianBlur(radius=4 * AA))
    merged = Image.alpha_composite(blurred, base)
    return merged.resize((SIZE, SIZE), Image.Resampling.LANCZOS)


def build_svg_source(boss: str, stage: str) -> bytes:
    spec = BOSSES[boss]
    c = f"rgb({spec['color'][0]},{spec['color'][1]},{spec['color'][2]})"
    d = f"rgb({spec['dark'][0]},{spec['dark'][1]},{spec['dark'][2]})"
    cells = []
    for i in range(N):
        phase = i / (N - 1)
        ox = i * SIZE + 128
        oy = 122
        r = 26 + 52 * phase if stage == "active" else 74 - 30 * phase
        cells.append(
            f'  <g transform="translate({ox},{oy})">'
            f'<circle r="{r:.1f}" fill="none" stroke="{c}" stroke-width="3" opacity="{0.45 + 0.5 * phase:.2f}"/>'
            f'<circle r="{r * 0.62:.1f}" fill="none" stroke="{d}" stroke-width="2" opacity="0.7"/>'
            f"</g>"
        )
    svg = (
        f'<svg xmlns="http://www.w3.org/2000/svg" width="{SIZE * N}" height="{SIZE}" viewBox="0 0 {SIZE * N} {SIZE}">\n'
        f'  <title>{spec["label"]} — {stage} vector guide ({spec["signature"]} / {spec["strike"]})</title>\n'
        + "\n".join(cells)
        + "\n</svg>\n"
    )
    return svg.encode("utf-8")


def encode_png(image: Image.Image) -> bytes:
    buf = io.BytesIO()
    image.save(buf, format="PNG", optimize=True)
    return buf.getvalue()


def build_all() -> dict[Path, bytes]:
    files: dict[Path, bytes] = {}
    boss_entries = {}
    contact = Image.new("RGBA", (1024, 412), (11, 13, 24, 255))
    cdraw = ImageDraw.Draw(contact, "RGBA")
    font = ImageFont.load_default()
    cdraw.text((20, 14), "REMAINING 4 BOSSES HD PRESENTATION VFX (10/10 BOSS COVERAGE COMPLETION)", fill=(226, 196, 119, 255), font=font)

    for b_idx, (boss_id, spec) in enumerate(BOSSES.items()):
        stage_entries = {}
        for s_idx, stage in enumerate(STAGES):
            strip = Image.new("RGBA", (SIZE * N, SIZE), (0, 0, 0, 0))
            frame_hashes = []
            for frame_idx in range(N):
                cell = draw_frame(boss_id, stage, frame_idx)
                strip.alpha_composite(cell, (frame_idx * SIZE, 0))
                frame_hashes.append(sha(cell.tobytes()))
            if len(set(frame_hashes)) != N:
                raise RuntimeError(f"Non-unique VFX frames for {boss_id}/{stage}")
            png_bytes = encode_png(strip)
            png_name = f"{boss_id}-{stage}.png"
            files[ROOT / png_name] = png_bytes
            svg_name = f"vector-sources/{boss_id}-{stage}.svg"
            files[SVG_DIR / f"{boss_id}-{stage}.svg"] = build_svg_source(boss_id, stage)
            stage_entries[stage] = {
                "file": png_name,
                "svgSource": svg_name,
                "sha256": sha(png_bytes),
                "frames": N,
                "dimensions": [SIZE * N, SIZE],
                "cell": [SIZE, SIZE],
                "decodedFrameSHA256": frame_hashes,
            }
            # Put key preview frame on contact sheet
            preview_frame = strip.crop((7 * SIZE, 0, 8 * SIZE, SIZE)).resize((112, 112), Image.Resampling.LANCZOS)
            px = 24 + b_idx * 248 + s_idx * 120
            py = 66 + (0 if s_idx == 0 else 0)
            py_row = 64 if s_idx == 0 else 212
            px_col = 24 + b_idx * 248
            cdraw.rectangle((px_col, py_row, px_col + 232, py_row + 132), fill=(20, 22, 36, 255), outline=(68, 76, 104, 255))
            cdraw.text((px_col + 10, py_row + 8), f"{spec['label']} | {stage}", fill=(242, 232, 207, 255), font=font)
            contact.alpha_composite(preview_frame, (px_col + 60, py_row + 18))
        boss_entries[boss_id] = {
            "label": spec["label"],
            "strike": spec["strike"],
            "signature": spec["signature"],
            "stages": stage_entries,
        }

    cdraw.text((24, 376), "Completes 10/10 canonical boss VFX alongside game/assets/art/hd-boss-vfx-v1 (6 bosses).", fill=(168, 173, 194, 255), font=font)
    files[CONTACT_PATH] = encode_png(contact)
    manifest = {
        "schema": SCHEMA,
        "provenance": "deterministic source-authored RGBA presentation VFX",
        "gameplayAuthority": "none",
        "frameSize": [SIZE, SIZE],
        "framesPerStage": N,
        "stageCount": len(BOSSES) * len(STAGES),
        "totalCells": len(BOSSES) * len(STAGES) * N,
        "bosses": boss_entries,
    }
    files[MANIFEST_PATH] = (json.dumps(manifest, indent=2) + "\n").encode("utf-8")
    return files


def main() -> int:
    parser = argparse.ArgumentParser()
    parser.add_argument("--check", action="store_true")
    args = parser.parse_args()
    expected = build_all()
    if args.check:
        for path, data in expected.items():
            if not path.exists() or path.read_bytes() != data:
                raise SystemExit(f"Missing or stale: {path}")
        print(json.dumps({"ok": True, "mode": "check", "bosses": len(BOSSES), "cells": len(BOSSES) * len(STAGES) * N}))
        return 0
    SVG_DIR.mkdir(parents=True, exist_ok=True)
    for path, data in expected.items():
        path.write_bytes(data)
    print(json.dumps({"ok": True, "mode": "build", "bosses": len(BOSSES), "cells": len(BOSSES) * len(STAGES) * N}))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
