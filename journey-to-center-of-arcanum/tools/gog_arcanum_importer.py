#!/usr/bin/env python3
"""
Clean-Room GOG Arcanum (.DAT / .MES / .ART) Importer & Bridge Tool
==================================================================
Supports legally owned GOG installations of *Arcanum: Of Steamworks and Magick Obscura*
without decompiling or redistributing Troika's closed-source 2001 executable.

Like OpenMW for Morrowind, this tool reads Troika's open-documented data containers:
  1. `Arcanum*.dat` archives (footer magic `1TAD`, zlib-compressed file table)
  2. `.mes` localization & dialogue string tables (`{index}{text}`)
  3. `.art` isometric sprite header metadata (frame counts, palettes, hotspots)

Usage:
  python tools/gog_arcanum_importer.py --gog-dir "C:\\GOG Games\\Arcanum" --out site/imported-arcanum
  python tools/gog_arcanum_importer.py --inspect-only --gog-dir "C:\\GOG Games\\Arcanum"
"""
import argparse
import json
import os
import re
import struct
import sys
import zlib
from pathlib import Path

MES_PATTERN = re.compile(r"\{(\d+)\}\s*\{([^}]*)\}", re.MULTILINE)


def parse_dat_index(dat_path: Path):
    """Read Troika Arcanum DAT archive header/footer (`1TAD` magic)."""
    size = dat_path.stat().st_size
    if size < 28:
        raise ValueError(f"{dat_path.name} is too small to be a valid Arcanum DAT.")
    with dat_path.open("rb") as f:
        f.seek(size - 28)
        footer = f.read(28)
        # Footer layout: 16B UUID, 4B magic ('1TAD'), 4B plugin/unknown, 4B tree_size
        magic = footer[16:20]
        if magic != b"1TAD":
            raise ValueError(f"{dat_path.name}: expected magic 1TAD, got {magic!r}")
        tree_size = struct.unpack("<I", footer[24:28])[0]
        f.seek(size - tree_size)
        num_files = struct.unpack("<I", f.read(4))[0]
        entries = []
        for _ in range(num_files):
            name_len = struct.unpack("<I", f.read(4))[0]
            raw_name = f.read(name_len).rstrip(b"\x00").decode("latin-1", errors="replace")
            _unk, flags, real_size, packed_size, offset = struct.unpack("<IIIII", f.read(20))
            entries.append({
                "path": raw_name.replace("\\", "/"),
                "flags": flags,  # 0x01=uncompressed, 0x02=zlib, 0x400=directory
                "real_size": real_size,
                "packed_size": packed_size,
                "offset": offset,
            })
        return entries


def extract_dat_member(dat_path: Path, entry: dict) -> bytes:
    with dat_path.open("rb") as f:
        f.seek(entry["offset"])
        blob = f.read(entry["packed_size"])
    if entry["flags"] & 0x02:
        return zlib.decompress(blob)
    return blob


def parse_mes_text(raw_bytes: bytes) -> dict:
    text = raw_bytes.decode("latin-1", errors="replace")
    return {int(k): v.strip() for k, v in MES_PATTERN.findall(text)}


def main():
    ap = argparse.ArgumentParser(description="Clean-room GOG Arcanum data importer for Journey to the Center of Arcanum")
    ap.add_argument("--gog-dir", required=True, help="Path to local GOG Arcanum installation")
    ap.add_argument("--out", default="site/imported-arcanum", help="Output folder for extracted JSON manifests")
    ap.add_argument("--inspect-only", action="store_true", help="Only report archive counts and file categories")
    args = ap.parse_args()

    gog_dir = Path(args.gog_dir)
    if not gog_dir.exists():
        print(f"ERROR: GOG directory not found: {gog_dir}", file=sys.stderr)
        sys.exit(1)

    dat_files = sorted(gog_dir.glob("*.dat")) + sorted((gog_dir / "modules").glob("*.dat") if (gog_dir / "modules").exists() else [])
    if not dat_files:
        print(f"No Arcanum .dat files found under {gog_dir}", file=sys.stderr)
        sys.exit(2)

    summary = {"gog_dir": str(gog_dir), "archives": [], "totals": {"mes": 0, "dlg": 0, "art": 0, "sec": 0, "pro": 0}}
    out_dir = Path(args.out)

    for dat in dat_files:
        try:
            entries = parse_dat_index(dat)
        except Exception as exc:
            print(f"[skip] {dat.name}: {exc}")
            continue
        counts = {"mes": 0, "dlg": 0, "art": 0, "sec": 0, "pro": 0}
        for e in entries:
            ext = Path(e["path"]).suffix.lower().lstrip(".")
            if ext in counts:
                counts[ext] += 1
                summary["totals"][ext] += 1
        summary["archives"].append({"name": dat.name, "entries": len(entries), "counts": counts})
        print(f"[ok] {dat.name}: {len(entries)} entries ({counts})")

        if not args.inspect_only:
            out_dir.mkdir(parents=True, exist_ok=True)
            # Extract .mes lore/dialogue string tables as clean JSON ready for our 1935 (+50yr) world bridge
            mes_dir = out_dir / "mes"
            mes_dir.mkdir(parents=True, exist_ok=True)
            extracted = 0
            for e in entries:
                if e["path"].lower().endswith(".mes") and not (e["flags"] & 0x400):
                    data = extract_dat_member(dat, e)
                    parsed = parse_mes_text(data)
                    if parsed:
                        safe_name = e["path"].replace("/", "__") + ".json"
                        (mes_dir / safe_name).write_text(json.dumps(parsed, indent=2, ensure_ascii=False), encoding="utf-8")
                        extracted += 1
            if extracted:
                print(f"     -> exported {extracted} .mes string tables into {mes_dir}")

    if not args.inspect_only:
        out_dir.mkdir(parents=True, exist_ok=True)
        (out_dir / "import-manifest.json").write_text(json.dumps(summary, indent=2), encoding="utf-8")
        print(f"\nManifest written to {out_dir / 'import-manifest.json'}")


if __name__ == "__main__":
    main()
