#!/usr/bin/env python3
"""Build assets/production/jrpg-internal-teaser.mp4 from HD painted art & stages.

Creates a 24-second 1280x720 30fps H.264/AAC internal visual teaser showcasing:
- Takamine Bell Gate keyframe & recovered July world illustration
- Side-view action combat over crisp pixel-art stages using HD painted 6-pose
  party, enemy, and boss sprites (zero blocky stick-figure fallbacks)
- All 7 playable party fighters in HD painted form
- Canonical bosses layered with 12-frame RGBA HD boss VFX strips
- Shogun Kurozane's 3-phase transformation at Kurohana Observatory
- Illustrated journal folio plates (ILL-001..ILL-012) & Alpha title card
"""
from __future__ import annotations

import array
import math
import shutil
import struct
import subprocess
import tempfile
import wave
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageEnhance, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent
REPO = ROOT.parents[1]
GAME_ART = REPO / "game" / "assets" / "art"
HD_SHEETS = GAME_ART / "hd-painted-v1" / "sheets"
STAGES = GAME_ART / "action-stage-backdrop-suite-v1" / "backdrops"
BOSS_VFX_CORE = GAME_ART / "hd-boss-vfx-v1"
BOSS_VFX_REM = REPO / "assets" / "art" / "hd-boss-vfx-remaining-v1"
JOURNAL_DIR = REPO / "assets" / "art" / "journal-illustrations-v1"
OUT_MP4 = ROOT / "jrpg-internal-teaser.mp4"

W, H = 1280, 720
FPS = 30
DURATION_S = 24
TOTAL_FRAMES = FPS * DURATION_S

INK = (9, 11, 22, 255)
GOLD = (228, 198, 122, 255)
CRIMSON = (196, 62, 62, 255)
PAPER = (244, 235, 212, 255)
MUTED = (182, 188, 210, 255)


def load_font(candidates: list[str], size: int) -> ImageFont.FreeTypeFont | ImageFont.ImageFont:
    search_dirs = [
        Path(r"C:\Windows\Fonts"),
        Path("/usr/share/fonts/truetype/dejavu"),
        Path("/usr/share/fonts/truetype/liberation"),
    ]
    for name in candidates:
        for base in search_dirs:
            p = base / name
            if p.exists():
                try:
                    return ImageFont.truetype(str(p), size)
                except OSError:
                    pass
    return ImageFont.load_default()


FONT_KICKER = load_font(["segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"], 15)
FONT_HEAD = load_font(["georgiab.ttf", "cambriab.ttf", "DejaVuSerif-Bold.ttf"], 28)
FONT_SUB = load_font(["segoeui.ttf", "arial.ttf", "DejaVuSans.ttf"], 17)
FONT_HUD = load_font(["segoeuib.ttf", "arialbd.ttf", "DejaVuSans-Bold.ttf"], 14)
FONT_TAG = load_font(["georgiab.ttf", "DejaVuSerif-Bold.ttf"], 14)
FONT_TITLE_LG = load_font(["georgiab.ttf", "DejaVuSerif-Bold.ttf"], 40)
FONT_TITLE_SUB = load_font(["georgiai.ttf", "georgia.ttf", "DejaVuSerif.ttf"], 22)


def cover_crop(img: Image.Image, tw: int, th: int, zoom: float = 1.0, pan_x: float = 0.5, pan_y: float = 0.5, resample: Image.Resampling = Image.Resampling.LANCZOS) -> Image.Image:
    iw, ih = img.size
    scale = max(tw / iw, th / ih) * zoom
    nw, nh = int(round(iw * scale)), int(round(ih * scale))
    resized = img.resize((nw, nh), resample)
    x0 = max(0, min(nw - tw, int(round((nw - tw) * pan_x))))
    y0 = max(0, min(nh - th, int(round((nh - th) * pan_y))))
    return resized.crop((x0, y0, x0 + tw, y0 + th))


def make_vignette(w: int, h: int, strength: int = 115) -> Image.Image:
    vig = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(vig, "RGBA")
    # Subtle top and side darkening for atmospheric focus
    for i in range(90):
        a = int(strength * (1.0 - i / 90.0) ** 1.7)
        d.line((0, i, w, i), fill=(5, 7, 15, a))
    for i in range(110):
        a = int(strength * 0.72 * (1.0 - i / 110.0) ** 1.8)
        d.line((i, 0, i, h), fill=(5, 7, 15, a))
        d.line((w - 1 - i, 0, w - 1 - i, h), fill=(5, 7, 15, a))
    return vig


VIGNETTE = make_vignette(W, H, 120)


def draw_bar_caption(frame: Image.Image, kicker: str, headline: str, sub: str, alpha: float) -> None:
    if alpha <= 0.01:
        return
    overlay = Image.new("RGBA", frame.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(overlay, "RGBA")
    a_bg = max(0, min(255, int(round(224 * alpha))))
    a_line = max(0, min(255, int(round(215 * alpha))))
    a_txt = max(0, min(255, int(round(255 * alpha))))
    bar_top = H - 118
    d.rectangle((0, bar_top, W, H), fill=(7, 9, 18, a_bg))
    d.line((0, bar_top, W, bar_top), fill=(228, 198, 122, a_line), width=2)
    d.text((48, bar_top + 14), kicker, fill=(228, 198, 122, a_txt), font=FONT_KICKER)
    d.text((48, bar_top + 38), headline, fill=(244, 235, 212, a_txt), font=FONT_HEAD)
    d.text((48, bar_top + 76), sub, fill=(182, 188, 210, a_txt), font=FONT_SUB)
    frame.alpha_composite(overlay)


def draw_battle_hud(
    frame: Image.Image,
    left_label: str,
    left_hp: float,
    right_label: str,
    right_hp: float,
    stage_badge: str,
    alpha: float = 1.0,
) -> None:
    if alpha <= 0.01:
        return
    ov = Image.new("RGBA", frame.size, (0, 0, 0, 0))
    d = ImageDraw.Draw(ov, "RGBA")
    a = int(round(225 * alpha))
    at = int(round(255 * alpha))

    # Left party bar
    d.rounded_rectangle((36, 20, 412, 74), radius=6, fill=(10, 13, 24, a), outline=(228, 198, 122, int(175 * alpha)), width=1)
    d.text((50, 27), left_label, fill=(244, 235, 212, at), font=FONT_HUD)
    d.rectangle((50, 50, 396, 62), fill=(28, 32, 48, at))
    d.rectangle((50, 50, 50 + int(346 * max(0.0, min(1.0, left_hp))), 62), fill=(116, 192, 146, at))

    # Center stage badge (auto-sized to fit text cleanly)
    bbox = d.textbbox((0, 0), stage_badge, font=FONT_HUD)
    tw = bbox[2] - bbox[0]
    half_w = max(172, tw // 2 + 24)
    d.rounded_rectangle((W // 2 - half_w, 22, W // 2 + half_w, 62), radius=6, fill=(10, 13, 24, int(205 * alpha)), outline=(228, 198, 122, int(130 * alpha)), width=1)
    d.text(((W - tw) // 2, 33), stage_badge, fill=(228, 198, 122, at), font=FONT_HUD)

    # Right boss/enemy bar
    d.rounded_rectangle((868, 20, 1244, 74), radius=6, fill=(10, 13, 24, a), outline=(196, 62, 62, int(205 * alpha)), width=1)
    d.text((882, 27), right_label, fill=(244, 235, 212, at), font=FONT_HUD)
    d.rectangle((882, 50, 1228, 62), fill=(36, 22, 28, at))
    fill_w = int(346 * max(0.0, min(1.0, right_hp)))
    d.rectangle((1228 - fill_w, 50, 1228, 62), fill=(198, 66, 66, at))

    frame.alpha_composite(ov)


_SPRITE_CACHE: dict[tuple, tuple[Image.Image, Image.Image, float]] = {}


def paste_hd_pose(
    canvas: Image.Image,
    sheet: Image.Image,
    pose_idx: int,
    foot_x: float,
    foot_y: float,
    draw_h: float,
    flip: bool = False,
    shadow_scale: float = 1.0,
    opacity: float = 1.0,
) -> None:
    scale = draw_h / 368.0
    key = (id(sheet), pose_idx, round(draw_h, 1), flip, round(shadow_scale, 2), round(opacity, 2))
    cached = _SPRITE_CACHE.get(key)
    if cached is None:
        cell = sheet.crop((pose_idx * 384, 0, (pose_idx + 1) * 384, 384))
        if flip:
            cell = cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        tw = max(1, int(round(384 * scale)))
        th = max(1, int(round(384 * scale)))
        spr = cell.resize((tw, th), Image.Resampling.LANCZOS)

        sh_w = int(round(draw_h * 0.52 * shadow_scale))
        sh_h = max(8, int(round(draw_h * 0.085 * shadow_scale)))
        sh = Image.new("RGBA", (sh_w + 16, sh_h + 16), (0, 0, 0, 0))
        sd = ImageDraw.Draw(sh, "RGBA")
        sd.ellipse((8, 8, sh_w + 8, sh_h + 8), fill=(4, 5, 12, int(145 * opacity)))
        sh = sh.filter(ImageFilter.GaussianBlur(radius=4))

        if opacity < 0.99:
            r, g, b, a = spr.split()
            a = a.point(lambda v: int(v * opacity))
            spr = Image.merge("RGBA", (r, g, b, a))
        cached = (spr, sh, scale)
        _SPRITE_CACHE[key] = cached

    spr, sh, scale = cached
    tw, th = spr.size
    canvas.alpha_composite(sh, (int(round(foot_x - sh.width / 2)), int(round(foot_y - sh.height / 2))))

    px = int(round(foot_x - 192 * scale))
    py = int(round(foot_y - 368 * scale))
    # Safely clip when partially off-screen
    cx0 = max(0, px)
    cy0 = max(0, py)
    sx0 = max(0, -px)
    sy0 = max(0, -py)
    sx1 = min(tw, W - px)
    sy1 = min(th, H - py)
    if sx1 > sx0 and sy1 > sy0:
        canvas.alpha_composite(spr.crop((sx0, sy0, sx1, sy1)), (cx0, cy0))


_VFX_CACHE: dict[tuple, Image.Image] = {}


def paste_vfx(
    canvas: Image.Image,
    strip: Image.Image,
    frame_idx: int,
    cx: float,
    cy: float,
    size: int,
    flip: bool = False,
    opacity: float = 0.92,
) -> None:
    idx = frame_idx % 12
    key = (id(strip), idx, size, flip, round(opacity, 2))
    cell = _VFX_CACHE.get(key)
    if cell is None:
        cell = strip.crop((idx * 256, 0, (idx + 1) * 256, 256))
        if flip:
            cell = cell.transpose(Image.Transpose.FLIP_LEFT_RIGHT)
        cell = cell.resize((size, size), Image.Resampling.LANCZOS)
        if opacity < 0.99:
            r, g, b, a = cell.split()
            a = a.point(lambda v: int(v * opacity))
            cell = Image.merge("RGBA", (r, g, b, a))
        _VFX_CACHE[key] = cell
    px = int(round(cx - size / 2))
    py = int(round(cy - size / 2))
    cx0, cy0 = max(0, px), max(0, py)
    sx0, sy0 = max(0, -px), max(0, -py)
    sx1, sy1 = min(size, W - px), min(size, H - py)
    if sx1 > sx0 and sy1 > sy0:
        canvas.alpha_composite(cell.crop((sx0, sy0, sx1, sy1)), (cx0, cy0))


def render_stage(stage_img: Image.Image, pan_x: float = 0.5, shake_x: int = 0, shake_y: int = 0) -> Image.Image:
    # Crisp nearest-neighbor scale of 480x270 pixel art slightly zoomed for subtle pan/shake
    bg = cover_crop(stage_img, W, H, zoom=1.04, pan_x=pan_x, pan_y=0.5, resample=Image.Resampling.NEAREST)
    if shake_x or shake_y:
        shifted = Image.new("RGBA", (W, H), INK)
        shifted.paste(bg, (shake_x, shake_y))
        bg = shifted
    bg.alpha_composite(VIGNETTE)
    return bg


def draw_flash(canvas: Image.Image, color: tuple[int, int, int], strength: float) -> None:
    if strength <= 0.01:
        return
    ov = Image.new("RGBA", canvas.size, (color[0], color[1], color[2], int(round(255 * strength))))
    canvas.alpha_composite(ov)


def synth_audio(wav_path: Path) -> None:
    sr = 44100
    n_samples = sr * DURATION_S
    buf = array.array("f", [0.0]) * n_samples
    tau = math.tau

    # Warm dark A-minor drone
    c0, c1, c2, c3 = 110.0 * tau / sr, 130.81 * tau / sr, 164.81 * tau / sr, 220.0 * tau / sr
    s0, s1 = int(16.8 * sr), int(21.2 * sr)
    sin = math.sin
    exp = math.exp
    for i in range(n_samples):
        swell = 1.35 if s0 <= i <= s1 else 1.0
        buf[i] = swell * (
            0.055 * sin(c0 * i)
            + 0.0275 * sin(c1 * i)
            + 0.0183 * sin(c2 * i)
            + 0.0137 * sin(c3 * i)
        )

    # Inharmonic bronze bell partials (added only to active slices)
    bell_events = [
        (0.15, 220.0, 0.20),
        (3.80, 246.94, 0.16),
        (8.20, 220.0, 0.17),
        (12.40, 196.0, 0.18),
        (14.60, 220.0, 0.14),
        (16.80, 164.81, 0.24),
        (18.20, 146.83, 0.22),
        (19.60, 130.81, 0.26),
        (21.20, 220.0, 0.20),
    ]
    for bt, bf, amp in bell_events:
        start = int(bt * sr)
        end = min(n_samples, start + int(3.8 * sr))
        w1 = tau * bf / sr
        w2 = w1 * 2.0
        w3 = w1 * 2.756
        w4 = w1 * 3.98
        inv_sr = 1.0 / sr
        for j in range(end - start):
            dt = j * inv_sr
            buf[start + j] += (
                amp * exp(-dt * 1.25) * sin(w1 * j)
                + amp * 0.52 * exp(-dt * 1.85) * sin(w2 * j)
                + amp * 0.28 * exp(-dt * 2.60) * sin(w3 * j)
                + amp * 0.14 * exp(-dt * 3.80) * sin(w4 * j)
            )

    # Low taiko thump during combat shots (4.1s to 21.0s)
    tt = 4.1
    while tt < 21.0:
        start = int(tt * sr)
        end = min(n_samples, start + int(0.26 * sr))
        inv_sr = 1.0 / sr
        for j in range(end - start):
            dt = j * inv_sr
            pitch = 78.0 - 26.0 * (dt / 0.26)
            buf[start + j] += 0.14 * exp(-dt * 11.5) * sin(tau * pitch * dt)
        tt += 0.55 if tt < 16.8 else 0.42

    # Master fade-in/out and 16-bit PCM pack
    fade_in = int(0.7 * sr)
    fade_out = int(1.4 * sr)
    pcm = array.array("h", [0]) * n_samples
    for i in range(n_samples):
        env = 1.0
        if i < fade_in:
            env = i / fade_in
        elif i > n_samples - fade_out:
            env = (n_samples - i) / fade_out
        v = buf[i] * env
        if v > 0.92:
            v = 0.92
        elif v < -0.92:
            v = -0.92
        pcm[i] = int(v * 32767)

    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def main() -> int:
    if not shutil.which("ffmpeg"):
        raise SystemExit("ffmpeg is required on PATH")

    # Load key plates & July world art
    keyframe = Image.open(ROOT / "bells-takamine-keyframe-v1.png").convert("RGBA")
    july_world = Image.open(GAME_ART / "july-illustrations-v1" / "world-story-july-source-v1.png").convert("RGBA")

    # Load crisp pixel-art side-view action stages
    st_cedars = Image.open(STAGES / "c1-flooded-cedars.png").convert("RGBA")
    st_bell = Image.open(STAGES / "tkm-bell-chamber.png").convert("RGBA")
    st_docks = Image.open(STAGES / "sdg-rain-docks.png").convert("RGBA")
    st_furnace = Image.open(STAGES / "kgr-archive-furnace.png").convert("RGBA")
    st_obs = Image.open(STAGES / "krh-observatory.png").convert("RGBA")

    # Load HD painted 6-pose runtime sheets (2304x384 RGBA)
    party_ids = ["ren", "aya", "lise", "mateus", "genta", "kiku", "miyo"]
    party_labels = ["REN", "AYA", "NIKOLA", "MATEUS", "GENTA", "KIKU", "MIYO"]
    sheets = {
        actor_id: Image.open(HD_SHEETS / f"{actor_id}.png").convert("RGBA")
        for actor_id in [
            *party_ids,
            "tithe-hound",
            "cinder-hound",
            "bell-moth",
            "tithe-enforcer",
            "captain-kaji",
            "bell-warden-chiyo",
            "lady-enma",
            "yearless-bell",
            "kurozane",
        ]
    }

    # Load 12-frame RGBA HD boss VFX strips (3072x256)
    vfx = {
        "tithe-windup": Image.open(BOSS_VFX_REM / "tithe-hound-windup.png").convert("RGBA"),
        "tithe-active": Image.open(BOSS_VFX_REM / "tithe-hound-active.png").convert("RGBA"),
        "kaji-active": Image.open(BOSS_VFX_REM / "captain-kaji-active.png").convert("RGBA"),
        "chiyo-active": Image.open(BOSS_VFX_CORE / "bell-warden-chiyo-active.png").convert("RGBA"),
        "enma-active": Image.open(BOSS_VFX_CORE / "lady-enma-active.png").convert("RGBA"),
        "bell-active": Image.open(BOSS_VFX_CORE / "yearless-bell-active.png").convert("RGBA"),
        "kuro-windup": Image.open(BOSS_VFX_REM / "kurozane-windup.png").convert("RGBA"),
        "kuro-active": Image.open(BOSS_VFX_REM / "kurozane-active.png").convert("RGBA"),
    }

    # Journal folio illustrations for closing card
    ill_cards = [
        Image.open(JOURNAL_DIR / "ILL-001-night-census-ledger.png").convert("RGBA"),
        Image.open(JOURNAL_DIR / "ILL-003-takamine-bell-gate.png").convert("RGBA"),
        Image.open(JOURNAL_DIR / "ILL-012-open-archive-returned-seals.png").convert("RGBA"),
    ]

    with tempfile.TemporaryDirectory() as tmp:
        tmp_dir = Path(tmp)
        wav_path = tmp_dir / "score.wav"
        synth_audio(wav_path)

        cmd = [
            "ffmpeg", "-y",
            "-f", "rawvideo",
            "-vcodec", "rawvideo",
            "-s", f"{W}x{H}",
            "-pix_fmt", "rgb24",
            "-r", str(FPS),
            "-i", "-",
            "-i", str(wav_path),
            "-c:v", "libx264",
            "-pix_fmt", "yuv420p",
            "-crf", "21",
            "-preset", "medium",
            "-c:a", "aac",
            "-b:a", "128k",
            "-movflags", "+faststart",
            "-shortest",
            str(OUT_MP4),
        ]
        log_path = tmp_dir / "ffmpeg.log"
        log_f = log_path.open("wb")
        try:
            proc = subprocess.Popen(cmd, stdin=subprocess.PIPE, stdout=subprocess.DEVNULL, stderr=log_f)
        except Exception:
            log_f.close()
            raise
        assert proc.stdin is not None

        for f in range(TOTAL_FRAMES):
            t = f / FPS
            frame = Image.new("RGBA", (W, H), INK)

            # ------------------------------------------------------------------
            # SHOT 01 (0.0s - 3.8s): WORLD KEYFRAME -> JULY WORLD ILLUSTRATION
            # ------------------------------------------------------------------
            if t < 3.8:
                p = t / 3.8
                bg1 = cover_crop(keyframe, W, H, zoom=1.02 + 0.08 * p, pan_x=0.52, pan_y=0.47)
                if t > 1.9:
                    blend = min(1.0, (t - 1.9) / 0.65)
                    bg2 = cover_crop(july_world, W, H, zoom=1.03 + 0.06 * ((t - 1.9) / 1.9), pan_x=0.48 + 0.06 * blend, pan_y=0.48)
                    bg = Image.blend(bg1, bg2, blend)
                else:
                    bg = bg1
                frame.alpha_composite(bg)
                frame.alpha_composite(VIGNETTE)
                fade = min(1.0, t / 0.45) * min(1.0, (3.8 - t) / 0.35)
                draw_bar_caption(
                    frame,
                    "SHOT 01  ·  EARLY EDO GOTHIC ACTION JRPG",
                    "BELLS OF THE BLACK CHRYSANTHEMUM",
                    "Takamine Bell Gate & recovered July world art · 11 chapters, 60 campaign scenes, 20 stages.",
                    fade,
                )

            # ------------------------------------------------------------------
            # SHOT 02 (3.8s - 8.2s): IN-GAME ACTION COMBAT — FLOODED CEDARS
            # ------------------------------------------------------------------
            elif t < 8.2:
                lt = t - 3.8
                p = lt / 4.4
                # Impact shake when Ren & Nikola active thrust hits (~2.35s - 2.65s into shot)
                hit_window = 2.25 <= lt <= 2.65
                sx = int(round(5 * math.sin(lt * 55))) if hit_window else 0
                sy = int(round(3 * math.cos(lt * 48))) if hit_window else 0
                bg = render_stage(st_cedars, pan_x=0.42 + 0.16 * p, shake_x=sx, shake_y=sy)
                frame.alpha_composite(bg)

                # Party combat choreography (facing right)
                ren_pose = 0 if lt < 0.7 else (1 if lt < 1.35 else (2 if lt < 2.0 else (3 if lt < 3.2 else 4)))
                ren_x = 340 + 135 * min(1.0, max(0.0, (lt - 0.65) / 1.45))
                nik_pose = 0 if lt < 1.0 else (4 if lt < 1.8 else (2 if lt < 2.3 else 3))
                nik_x = 225 + 60 * min(1.0, max(0.0, (lt - 1.6) / 1.2))
                aya_pose = 0 if lt < 1.2 else (2 if lt < 2.1 else (3 if lt < 3.4 else 0))

                # Enemy choreography (facing left via flip=True)
                th_pose = 0 if lt < 0.9 else (2 if lt < 1.9 else (3 if lt < 2.45 else (5 if lt < 3.3 else 1)))
                th_x = 815 - 65 * min(1.0, max(0.0, (lt - 1.5) / 0.9)) + (28 if 2.45 <= lt < 3.3 else 0)
                ch_pose = 1 if lt < 1.4 else (2 if lt < 2.5 else (5 if lt < 3.2 else 3))
                te_pose = 0 if lt < 1.1 else (4 if lt < 2.2 else (2 if lt < 3.1 else 3))
                bm_pose = int((lt * 3.0) % 4)

                # Grounded characters back-to-front
                paste_hd_pose(frame, sheets["bell-moth"], bm_pose, 1085, 435 + 14 * math.sin(lt * 4.5), 170, flip=True, shadow_scale=0.6)
                paste_hd_pose(frame, sheets["tithe-enforcer"], te_pose, 1075, 588, 255, flip=True)
                paste_hd_pose(frame, sheets["cinder-hound"], ch_pose, 955, 594, 198, flip=True)
                paste_hd_pose(frame, sheets["aya"], aya_pose, 128, 584, 218, flip=False)
                paste_hd_pose(frame, sheets["lise"], nik_pose, nik_x, 588, 238, flip=False)
                paste_hd_pose(frame, sheets["ren"], ren_pose, ren_x, 592, 228, flip=False)
                paste_hd_pose(frame, sheets["tithe-hound"], th_pose, th_x, 592, 248, flip=True)

                # Tithe Hound HD VFX overlay during windup/active
                if 1.1 <= lt < 2.0:
                    paste_vfx(frame, vfx["tithe-windup"], int((lt - 1.1) * 14), th_x - 36, 482, 270, flip=True, opacity=0.88)
                elif 2.0 <= lt < 3.0:
                    paste_vfx(frame, vfx["tithe-active"], int((lt - 2.0) * 16), th_x - 95, 475, 310, flip=True, opacity=0.95)

                if 2.25 <= lt <= 2.48:
                    draw_flash(frame, (255, 226, 168), 0.24 * (1.0 - (lt - 2.25) / 0.23))

                fade = min(1.0, lt / 0.35) * min(1.0, (4.4 - lt) / 0.35)
                enemy_hp = 1.0 if lt < 2.3 else max(0.42, 1.0 - 0.58 * min(1.0, (lt - 2.3) / 0.6))
                draw_battle_hud(frame, "REN  ·  NIKOLA  ·  AYA", 0.88, "TITHE HOUND PACK", enemy_hp, "CH. 1  ·  FLOODED CEDARS", fade)
                draw_bar_caption(
                    frame,
                    "SHOT 02  ·  IN-GAME ACTION COMBAT  ·  HD PAINTED SPRITES",
                    "COMMITTED SIDE-VIEW COMBAT OVER PIXEL-ART STAGES",
                    "HD painted Ren, Nikola & Aya vs Tithe Hound, Cinder Hound, Bell Moth & Tithe Enforcer.",
                    fade,
                )

            # ------------------------------------------------------------------
            # SHOT 03 (8.2s - 12.4s): ALL 7 PLAYABLE FIGHTERS PARADE
            # ------------------------------------------------------------------
            elif t < 12.4:
                lt = t - 8.2
                p = lt / 4.2
                bg = render_stage(st_bell, pan_x=0.5 + 0.08 * math.sin(p * math.pi))
                frame.alpha_composite(bg)

                ov_tags = Image.new("RGBA", (W, H), (0, 0, 0, 0))
                td = ImageDraw.Draw(ov_tags, "RGBA")
                fade = min(1.0, lt / 0.35) * min(1.0, (4.2 - lt) / 0.35)

                # All 7 heroes evenly spaced across Takamine Bell Chamber floor
                xs = [118, 290, 462, 640, 818, 990, 1162]
                heights = [232, 226, 244, 246, 250, 226, 230]
                for idx, (pid, label, hx, hh) in enumerate(zip(party_ids, party_labels, xs, heights)):
                    # Wave of combat poses across the party (idle -> move -> windup -> active -> guard)
                    wave_phase = lt * 1.45 - idx * 0.22
                    if wave_phase < 0.35:
                        pose = 0
                    elif wave_phase < 1.1:
                        pose = 1
                    elif wave_phase < 2.0:
                        pose = 2
                    elif wave_phase < 3.1:
                        pose = 3
                    else:
                        pose = 4
                    paste_hd_pose(frame, sheets[pid], pose, hx, 566, hh, flip=False)
                    # Clean nameplate pill below feet (above bottom caption bar)
                    bb = td.textbbox((0, 0), label, font=FONT_TAG)
                    tw = bb[2] - bb[0]
                    td.rounded_rectangle(
                        (hx - tw // 2 - 10, 572, hx + tw // 2 + 10, 594),
                        radius=4,
                        fill=(10, 13, 24, int(205 * fade)),
                        outline=(228, 198, 122, int(175 * fade)),
                        width=1,
                    )
                    td.text((hx - tw // 2, 575), label, fill=(244, 235, 212, int(255 * fade)), font=FONT_TAG)

                frame.alpha_composite(ov_tags)
                draw_bar_caption(
                    frame,
                    "SHOT 03  ·  SEVEN PLAYABLE FIGHTERS  ·  TAG SWITCHING & DUO COMBOS",
                    "FULL HD PAINTED PARTY ROSTER (6 POSES × 384PX PER FIGHTER)",
                    "Ren, Aya, Nikola, Mateus, Genta, Kiku & Miyo wired directly into game/assets/art/hd-painted-v1/.",
                    fade,
                )

            # ------------------------------------------------------------------
            # SHOT 04 (12.4s - 16.8s): CANONICAL BOSSES & 12-FRAME RGBA HD VFX
            # ------------------------------------------------------------------
            elif t < 16.8:
                lt = t - 12.4
                fade = min(1.0, lt / 0.3) * min(1.0, (4.4 - lt) / 0.3)

                if lt < 2.2:
                    # Cut 4A: Rain Docks — Mateus & Genta vs Captain Kaji & Bell Warden Chiyo
                    cp = lt / 2.2
                    bg = render_stage(st_docks, pan_x=0.45 + 0.1 * cp)
                    frame.alpha_composite(bg)

                    m_pose = 2 if lt < 0.8 else 3
                    g_pose = 4 if lt < 1.0 else 3
                    k_pose = 2 if lt < 0.9 else 3
                    c_pose = 2 if lt < 1.1 else 4

                    paste_hd_pose(frame, sheets["genta"], g_pose, 215, 586, 255, flip=False)
                    paste_hd_pose(frame, sheets["mateus"], m_pose, 375, 590, 248, flip=False)
                    paste_hd_pose(frame, sheets["bell-warden-chiyo"], c_pose, 1045, 586, 278, flip=True)
                    paste_hd_pose(frame, sheets["captain-kaji"], k_pose, 835, 592, 286, flip=True)

                    if lt >= 0.75:
                        paste_vfx(frame, vfx["kaji-active"], int((lt - 0.75) * 14), 720, 445, 310, flip=True, opacity=0.92)
                    if lt >= 0.95:
                        paste_vfx(frame, vfx["chiyo-active"], int((lt - 0.95) * 14), 970, 420, 290, flip=True, opacity=0.90)

                    draw_battle_hud(frame, "MATEUS  ·  GENTA", 0.82, "CAPTAIN KAJI  &  BELL WARDEN CHIYO", 0.74 - 0.14 * cp, "SODEGAURA RAIN DOCKS", fade)
                else:
                    # Cut 4B: Archive Furnace — Miyo & Kiku vs Lady Enma & The Yearless Bell
                    ct = lt - 2.2
                    cp = ct / 2.2
                    bg = render_stage(st_furnace, pan_x=0.52 - 0.08 * cp)
                    frame.alpha_composite(bg)

                    mi_pose = 2 if ct < 0.7 else 3
                    ki_pose = 1 if ct < 0.6 else (2 if ct < 1.2 else 3)
                    en_pose = 2 if ct < 0.75 else (3 if ct < 1.6 else 4)
                    yb_pose = 2 if ct < 0.8 else 3

                    paste_hd_pose(frame, sheets["kiku"], ki_pose, 200, 584, 232, flip=False)
                    paste_hd_pose(frame, sheets["miyo"], mi_pose, 355, 588, 236, flip=False)
                    paste_hd_pose(frame, sheets["yearless-bell"], yb_pose, 1055, 584, 305, flip=False)
                    # Lady Enma pose 3-4 fan arc already sweeps left!
                    paste_hd_pose(frame, sheets["lady-enma"], en_pose, 795, 588, 294, flip=False)

                    if ct >= 0.55:
                        paste_vfx(frame, vfx["enma-active"], int((ct - 0.55) * 15), 710, 435, 315, flip=True, opacity=0.92)
                    if ct >= 0.70:
                        paste_vfx(frame, vfx["bell-active"], int((ct - 0.70) * 15), 1045, 425, 315, flip=False, opacity=0.94)

                    draw_battle_hud(frame, "MIYO  ·  KIKU", 0.79, "LADY ENMA  &  THE YEARLESS BELL", 0.68 - 0.18 * cp, "KAGURA ARCHIVE FURNACE", fade)

                draw_bar_caption(
                    frame,
                    "SHOT 04  ·  TEN CANONICAL BOSSES  ·  LAYERED HD BOSS VFX",
                    "TELEGRAPH COUNTERPLAY, SURRENDERS & PHASED BOSS FIGHTS",
                    "Captain Kaji, Bell Warden Chiyo, Lady Enma & The Yearless Bell with 12-frame RGBA attack strips.",
                    fade,
                )

            # ------------------------------------------------------------------
            # SHOT 05 (16.8s - 21.2s): SHOGUN KUROZANE THREE-PHASE CLIMAX
            # ------------------------------------------------------------------
            elif t < 21.2:
                lt = t - 16.8
                p = lt / 4.4
                # Dramatic phase flashes at 1.4s (Bell Armor) and 2.8s (Dawn Demon)
                phase_shake = (1.38 <= lt <= 1.62) or (2.78 <= lt <= 3.08)
                sx = int(round(7 * math.sin(lt * 65))) if phase_shake else 0
                sy = int(round(4 * math.cos(lt * 58))) if phase_shake else 0
                bg = render_stage(st_obs, pan_x=0.5, shake_x=sx, shake_y=sy)
                frame.alpha_composite(bg)

                if lt < 1.4:
                    k_pose = 0 if lt < 0.7 else 1
                    phase_tag = "PHASE I  ·  COURT COMMAND"
                    boss_hp = 0.96 - 0.18 * (lt / 1.4)
                elif lt < 2.8:
                    k_pose = 2 if lt < 2.1 else 3
                    phase_tag = "PHASE II  ·  BELL ARMOR BLOOD ECLIPSE"
                    boss_hp = 0.72 - 0.28 * ((lt - 1.4) / 1.4)
                else:
                    k_pose = 4 if lt < 4.05 else 5
                    phase_tag = "PHASE III  ·  DAWN BLACK CHRYSANTHEMUM DEMON"
                    boss_hp = max(0.08, 0.42 - 0.34 * ((lt - 2.8) / 1.6))

                ren_p = 4 if lt < 1.4 else (2 if lt < 2.8 else 3)
                nik_p = 0 if lt < 1.4 else (4 if lt < 2.7 else 3)

                paste_hd_pose(frame, sheets["lise"], nik_p, 215, 584, 242, flip=False)
                paste_hd_pose(frame, sheets["ren"], ren_p, 382, 586, 232, flip=False)
                paste_hd_pose(frame, sheets["kurozane"], k_pose, 885, 588, 355, flip=True)

                if 1.4 <= lt < 2.8:
                    paste_vfx(frame, vfx["kuro-windup"], int((lt - 1.4) * 15), 855, 415, 340, flip=True, opacity=0.90)
                elif lt >= 2.8:
                    paste_vfx(frame, vfx["kuro-active"], int((lt - 2.8) * 16), 715, 415, 330, flip=True, opacity=0.94)

                if 1.38 <= lt <= 1.62:
                    draw_flash(frame, (210, 56, 68), 0.32 * (1.0 - (lt - 1.38) / 0.24))
                elif 2.78 <= lt <= 3.08:
                    draw_flash(frame, (245, 198, 118), 0.36 * (1.0 - (lt - 2.78) / 0.30))

                fade = min(1.0, lt / 0.35) * min(1.0, (4.4 - lt) / 0.35)
                draw_battle_hud(frame, "REN  ·  NIKOLA", 0.64, "SHOGUN KUROZANE", boss_hp, phase_tag, fade)
                draw_bar_caption(
                    frame,
                    "SHOT 05  ·  FINAL ENCOUNTER  ·  KUROHANA OBSERVATORY",
                    "SHOGUN KUROZANE — THREE-PHASE BOSS TRANSFORMATION",
                    "Court Command -> Bell Armor Blood Eclipse -> Dawn Demon Form · 23 authored encounters.",
                    fade,
                )

            # ------------------------------------------------------------------
            # SHOT 06 (21.2s - 24.0s): JOURNAL FOLIO + ALPHA TITLE CARD
            # ------------------------------------------------------------------
            else:
                lt = t - 21.2
                p = lt / 2.8
                fade = min(1.0, lt / 0.45) * min(1.0, max(0.0, (2.8 - lt) / 0.55))

                # Softly darkened keyframe + 3 journal folio cards peeking along top edge
                bg = cover_crop(keyframe, W, H, zoom=1.06 + 0.04 * p, pan_x=0.5, pan_y=0.5)
                frame.alpha_composite(bg)
                frame.alpha_composite(Image.new("RGBA", (W, H), (7, 9, 18, 192)))

                card_positions = [(145, 62), (490, 48), (835, 62)]
                for card_img, (cx, cy) in zip(ill_cards, card_positions):
                    thumb = cover_crop(card_img, 300, 172, zoom=1.02)
                    r, g, b, a = thumb.split()
                    a = a.point(lambda v: int(v * 0.58 * fade))
                    thumb = Image.merge("RGBA", (r, g, b, a))
                    frame.alpha_composite(thumb, (cx, cy))
                    ov_b = Image.new("RGBA", (W, H), (0, 0, 0, 0))
                    bd = ImageDraw.Draw(ov_b, "RGBA")
                    bd.rectangle((cx, cy, cx + 300, cy + 172), outline=(228, 198, 122, int(130 * fade)), width=1)
                    frame.alpha_composite(ov_b)

                # Central gold-framed title lockup
                ov = Image.new("RGBA", (W, H), (0, 0, 0, 0))
                d = ImageDraw.Draw(ov, "RGBA")
                ta = int(round(255 * fade))
                d.rounded_rectangle(
                    (150, 266, W - 150, 560),
                    radius=10,
                    fill=(11, 14, 26, int(235 * fade)),
                    outline=(228, 198, 122, int(220 * fade)),
                    width=2,
                )

                title = "BELLS OF THE BLACK CHRYSANTHEMUM"
                tb = d.textbbox((0, 0), title, font=FONT_TITLE_LG)
                d.text(((W - (tb[2] - tb[0])) // 2, 316), title, fill=(228, 198, 122, ta), font=FONT_TITLE_LG)

                tagline = "Carry the sealed letter. Listen when the mountains answer."
                sb = d.textbbox((0, 0), tagline, font=FONT_TITLE_SUB)
                d.text(((W - (sb[2] - sb[0])) // 2, 386), tagline, fill=(244, 235, 212, ta), font=FONT_TITLE_SUB)

                d.line((320, 444, W - 320, 444), fill=(228, 198, 122, int(140 * fade)), width=1)

                meta = "ALPHA BUILD  ·  19 HD PAINTED ACTORS  ·  10 BOSSES  ·  12 JOURNAL PLATES"
                mb = d.textbbox((0, 0), meta, font=FONT_KICKER)
                d.text(((W - (mb[2] - mb[0])) // 2, 474), meta, fill=(182, 188, 210, ta), font=FONT_KICKER)

                frame.alpha_composite(ov)

            proc.stdin.write(frame.convert("RGB").tobytes())

        proc.stdin.close()
        rc = proc.wait()
        log_f.close()
        if rc != 0:
            raise RuntimeError(f"ffmpeg failed ({rc}): {log_path.read_text(encoding='utf-8', errors='replace')[-2000:]}")

    print(f"Built {OUT_MP4} ({OUT_MP4.stat().st_size} bytes)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
