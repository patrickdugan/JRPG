#!/usr/bin/env python3
"""Build assets/production/jrpg-internal-teaser.mp4 from shipped game art.

Creates an 18-second 1280x720 30fps H.264/AAC internal visual teaser aligning
world mood, combat staging, party silhouettes, boss presence, and audio intent
directly from committed production plates and runtime sprite atlases.
"""
from __future__ import annotations

import math
import shutil
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[1]
ART = REPO / "game" / "assets" / "art"
OUT_MP4 = ROOT / "jrpg-internal-teaser.mp4"

W, H = 1280, 720
FPS = 30
DURATION_S = 18
TOTAL_FRAMES = FPS * DURATION_S
FONT = ImageFont.load_default()

INK = (9, 11, 23, 255)
GOLD = (226, 196, 119, 255)
PAPER = (242, 232, 207, 255)
MUTED = (176, 180, 202, 255)


def cover_crop(img: Image.Image, tw: int, th: int, zoom: float = 1.0, pan_x: float = 0.5, pan_y: float = 0.5) -> Image.Image:
    iw, ih = img.size
    scale = max(tw / iw, th / ih) * zoom
    nw, nh = int(round(iw * scale)), int(round(ih * scale))
    resized = img.resize((nw, nh), Image.Resampling.LANCZOS)
    x0 = int(round((nw - tw) * pan_x))
    y0 = int(round((nh - th) * pan_y))
    return resized.crop((x0, y0, x0 + tw, y0 + th))


def draw_bar_caption(frame: Image.Image, kicker: str, headline: str, sub: str, alpha: float) -> None:
    overlay = Image.new("RGBA", frame.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay, "RGBA")
    a = max(0, min(255, int(round(220 * alpha))))
    d.rectangle((0, H - 126, W, H), fill=(8, 10, 20, a))
    d.line((0, H - 126, W, H - 126), fill=(226, 196, 119, a), width=2)
    ta = max(0, min(255, int(round(255 * alpha))))
    d.text((48, H - 104), kicker, fill=(226, 196, 119, ta), font=FONT)
    d.text((48, H - 80), headline, fill=(242, 232, 207, ta), font=FONT)
    d.text((48, H - 56), sub, fill=(176, 180, 202, ta), font=FONT)
    frame.alpha_composite(overlay)


def synth_audio(wav_path: Path) -> None:
    sr = 44100
    n_samples = sr * DURATION_S
    bell_times = [0.2, 4.0, 8.0, 12.2, 16.0]
    chord_freqs = [110.0, 130.81, 164.81, 220.0]  # A minor somber drone
    frames = bytearray()
    for i in range(n_samples):
        t = i / sr
        env = min(1.0, t / 0.8) * min(1.0, max(0.0, (DURATION_S - t) / 1.2))
        val = 0.0
        for idx, f in enumerate(chord_freqs):
            val += (0.065 / (idx + 1)) * math.sin(math.tau * f * t + 0.12 * math.sin(0.6 * t))
        for bt in bell_times:
            dt = t - bt
            if 0.0 <= dt < 3.6:
                decay = math.exp(-dt * 1.45)
                val += 0.16 * decay * math.sin(math.tau * 220.0 * dt)
                val += 0.09 * decay * math.sin(math.tau * 440.0 * dt)
                val += 0.05 * math.exp(-dt * 2.8) * math.sin(math.tau * 659.25 * dt)
        sample = max(-0.92, min(0.92, val * env))
        frames += struct.pack("<h", int(sample * 32767))
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(bytes(frames))


def main() -> int:
    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg is required on PATH")

    keyframe = Image.open(ROOT / "bells-takamine-keyframe-v1.png").convert("RGBA")
    world_shot = Image.open(REPO / "assets/concepts/bells-world-story-target-v1.png").convert("RGBA")
    party_plate = Image.open(ROOT / "bells-party-roster-v1.png").convert("RGBA")
    boss_plate = Image.open(ROOT / "bells-enemy-bosses-v1.png").convert("RGBA")
    party_spr = Image.open(ART / "party-combat-suite/party-combat-actions.png").convert("RGBA")
    boss_spr = Image.open(ART / "boss-combat-suite/boss-combat-atlas.png").convert("RGBA")

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        wav_path = tmp_dir / "score.wav"
        synth_audio(wav_path)

        for f in range(TOTAL_FRAMES):
            t = f / FPS
            frame = Image.new("RGBA", (W, H), INK)

            if t < 4.0:
                p = t / 4.0
                bg = cover_crop(keyframe, W, H, zoom=1.02 + 0.07 * p, pan_x=0.52, pan_y=0.48)
                frame.alpha_composite(bg)
                fade = min(1.0, t / 0.5) * min(1.0, (4.0 - t) / 0.4)
                draw_bar_caption(
                    frame,
                    "SHOT 01  ·  WORLD & ATMOSPHERE",
                    "BELLS OF THE BLACK CHRYSANTHEMUM — EARLY EDO GOTHIC ACTION JRPG",
                    "Takamine Bell Gate keyframe · rain, bronze bells, and hidden testimony.",
                    fade,
                )
            elif t < 8.0:
                p = (t - 4.0) / 4.0
                bg = cover_crop(world_shot, W, H, zoom=1.03 + 0.06 * p, pan_x=0.45 + 0.1 * p, pan_y=0.5)
                frame.alpha_composite(bg)
                fade = min(1.0, (t - 4.0) / 0.4) * min(1.0, (8.0 - t) / 0.4)
                draw_bar_caption(
                    frame,
                    "SHOT 02  ·  CHAPTER EXPLORATION & STORYWORLD",
                    "11 CHAPTERS  ·  60 CAMPAIGN SCENES  ·  40 BRANCHING STORYWORLD SCENES",
                    "Exact-tile exploration across 48 authored levels, 16 NPC roles, and 20 scene panoramas.",
                    fade,
                )
            elif t < 12.5:
                p = (t - 8.0) / 4.5
                bg = cover_crop(party_plate, W, H, zoom=1.04 + 0.05 * p, pan_x=0.5, pan_y=0.42)
                shade = Image.new("RGBA", (W, H), (8, 9, 18, 96))
                frame.alpha_composite(bg)
                frame.alpha_composite(shade)
                # Animated 7-party sprite parade along lower band
                col = int((f // 4) % 6)
                for idx in range(7):
                    spr = party_spr.crop((col * 48, idx * 64, (col + 1) * 48, (idx + 1) * 64))
                    spr_z = spr.resize((96, 128), Image.Resampling.NEAREST)
                    frame.alpha_composite(spr_z, (132 + idx * 148, 432))
                fade = min(1.0, (t - 8.0) / 0.4) * min(1.0, (12.5 - t) / 0.4)
                draw_bar_caption(
                    frame,
                    "SHOT 03  ·  COMMITTED ACTION COMBAT & PARTY",
                    "7 PLAYABLE FIGHTERS  ·  TAG SWITCHING  ·  POISE & TELEGRAPH COUNTERPLAY",
                    "Fixed-step side-view action combat with committed animations, visible cooldowns, and duo combos.",
                    fade,
                )
            elif t < 16.0:
                p = (t - 12.5) / 3.5
                bg = cover_crop(boss_plate, W, H, zoom=1.03 + 0.07 * p, pan_x=0.5, pan_y=0.46)
                shade = Image.new("RGBA", (W, H), (8, 9, 18, 108))
                frame.alpha_composite(bg)
                frame.alpha_composite(shade)
                # Showcase 5 signature bosses cycling combat frames
                bcol = int((f // 5) % 5)
                for i, brow in enumerate([0, 1, 4, 7, 9]):
                    bs = boss_spr.crop((bcol * 112, brow * 128, (bcol + 1) * 112, (brow + 1) * 128))
                    bs_z = bs.resize((168, 192), Image.Resampling.NEAREST)
                    frame.alpha_composite(bs_z, (128 + i * 212, 368))
                fade = min(1.0, (t - 12.5) / 0.35) * min(1.0, (16.0 - t) / 0.35)
                draw_bar_caption(
                    frame,
                    "SHOT 04  ·  TEN CANONICAL BOSSES & 18 OBJECTIVE FAMILIES",
                    "NONLETHAL SURRENDERS  ·  ESCORT RESCUES  ·  PHASED ENCOUNTERS",
                    "23 authored encounters across 20 side-view stages from Takamine to Kurohana Observatory.",
                    fade,
                )
            else:
                p = (t - 16.0) / 2.0
                fade = min(1.0, p / 0.35) * min(1.0, max(0.0, (2.0 - p) / 0.45))
                d = ImageDraw.Draw(frame, "RGBA")
                ta = int(round(255 * fade))
                d.rectangle((240, 250, W - 240, 470), fill=(16, 19, 34, ta), outline=(226, 196, 119, ta), width=2)
                d.text((310, 305), "BELLS OF THE BLACK CHRYSANTHEMUM", fill=(226, 196, 119, ta), font=FONT)
                d.text((310, 342), "CARRY THE SEALED LETTER. LISTEN WHEN THE MOUNTAINS ANSWER.", fill=(242, 232, 207, ta), font=FONT)
                d.text((310, 382), "INTERNAL ANIMATION & VISUAL ALIGNMENT TEASER  ·  ALPHA BUILD", fill=(176, 180, 202, ta), font=FONT)

            frame.convert("RGB").save(tmp_dir / f"frame_{f:04d}.png")

        cmd = [
            "ffmpeg", "-y",
            "-framerate", str(FPS),
            "-i", str(tmp_dir / "frame_%04d.png"),
            "-i", str(wav_path),
            "-c:v", "libx264",
            "-pix_fmt", "yuv420p",
            "-crf", "23",
            "-preset", "medium",
            "-c:a", "aac",
            "-b:a", "128k",
            "-movflags", "+faststart",
            "-shortest",
            str(OUT_MP4),
        ]
        subprocess.run(cmd, check=True, capture_output=True)
    print(f"Built {OUT_MP4} ({OUT_MP4.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
