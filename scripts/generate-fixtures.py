"""Synthesise an original, copyright-free test music library for Tingyu Music.

The generated files live under tests/fixtures/library and are only used by the
automated tests and screenshot runs; they are not bundled with the installer.
"""
from __future__ import annotations

import math
import shutil
import subprocess
import sys
import wave
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "tests" / "fixtures" / "library"
FFMPEG = ROOT / "resources" / "bin" / "ffmpeg.exe"
if not FFMPEG.exists():
    # Public-source checkouts do not commit the 64 MB ffmpeg binary; npm's
    # optional @ffmpeg-installer/win32-x64 dependency provides the same build.
    FFMPEG = ROOT / "node_modules" / "@ffmpeg-installer" / "win32-x64" / "ffmpeg.exe"
COVERS = ROOT / "tests" / "fixtures" / "covers"
FONT_CJK = Path("C:/Windows/Fonts/msyh.ttc")
FONT_BOLD = Path("C:/Windows/Fonts/msyhbd.ttc")


def synth_track(seconds: float, sample_rate: int, seed: int) -> np.ndarray:
    """Original slow ambient chord sketch; returns float32 [n, 2] in roughly -14 dBFS."""
    rng = np.random.default_rng(seed)
    n = int(seconds * sample_rate)
    t = np.arange(n, dtype=np.float32) / sample_rate
    # A handful of gentle minor/lydian voicings keep each album coherent.
    roots = [130.81, 146.83, 110.0, 164.81, 98.0, 123.47]
    root = roots[seed % len(roots)]
    ratios = [1.0, 1.5, 2.0, 2.378, 3.0, 4.0]
    left = np.zeros(n, dtype=np.float32)
    right = np.zeros(n, dtype=np.float32)
    for i, ratio in enumerate(ratios):
        freq = root * ratio * (1 + rng.uniform(-0.0008, 0.0008))
        lfo = 0.55 + 0.45 * np.sin(2 * np.pi * (0.045 + i * 0.007) * t + i * 1.13 + rng.uniform(-0.4, 0.4))
        envelope = np.sin(np.pi * np.clip(t / seconds, 0, 1)) ** 0.7
        phase = rng.uniform(0, 2 * math.pi)
        tone = (np.sin(2 * np.pi * freq * t + phase) + 0.18 * np.sin(2 * np.pi * freq * 2.002 * t)) * lfo
        pan = 0.5 + 0.28 * math.sin(i * 1.9 + seed)
        amp = 0.14 / (1 + i * 0.6) * envelope
        left += tone * amp * (1 - pan)
        right += tone * amp * pan
    # Slow moving pentatonic bell arpeggio, left/right offset for a sense of space.
    scale = [root * r for r in (2, 2.378, 3, 3.56, 4, 4.756, 6)]
    step = seconds / 16.0
    for k in range(16):
        note = scale[(k * 3 + seed) % len(scale)]
        start = k * step + 0.35
        length = min(3.4, seconds - start)
        if length <= 0.1:
            continue
        m = int(length * sample_rate)
        tt = np.arange(m, dtype=np.float32) / sample_rate
        env = np.exp(-tt * 1.8) * (1 - np.exp(-tt * 70))
        bell = (np.sin(2 * np.pi * note * tt) + 0.32 * np.sin(2 * np.pi * note * 2.76 * tt) * np.exp(-tt * 2.2)) * env
        pan = 0.28 + 0.44 * ((k * 5) % 7) / 6.0
        s = int(start * sample_rate)
        e = min(n, s + m)
        left[s:e] += bell[:e - s] * 0.085 * (1 - pan)
        right[s:e] += bell[:e - s] * 0.085 * pan
    # Airy, extremely quiet noise bed, low-pass filtered for a warm top end.
    noise = rng.normal(0, 1, n).astype(np.float32)
    kernel = np.ones(64, dtype=np.float32) / 64
    noise = np.convolve(noise, kernel, mode="same") * 0.017
    left += noise
    right += noise * 0.92
    # Fade in/out.
    fade = int(sample_rate * 1.6)
    ramp = np.ones(n, dtype=np.float32)
    ramp[:fade] = np.linspace(0, 1, fade, dtype=np.float32) ** 1.4
    ramp[-fade:] = np.linspace(1, 0, fade, dtype=np.float32) ** 1.5
    stereo = np.stack([left * ramp, right * ramp], axis=1)
    peak = float(np.max(np.abs(stereo)))
    if peak > 0:
        stereo *= 0.44 / peak
    return stereo


def write_wav24(path: Path, stereo: np.ndarray, sample_rate: int) -> None:
    pcm = np.clip(stereo, -1, 1)
    ints = np.round(pcm * 8388607).astype(np.int32)
    raw = np.empty((ints.shape[0], 2, 3), dtype=np.uint8)
    shifted = ints & 0xFFFFFF
    raw[:, :, 0] = shifted & 0xFF
    raw[:, :, 1] = (shifted >> 8) & 0xFF
    raw[:, :, 2] = (shifted >> 16) & 0xFF
    with wave.open(str(path), "wb") as wav:
        wav.setnchannels(2)
        wav.setsampwidth(3)
        wav.setframerate(sample_rate)
        wav.writeframes(raw.tobytes())


def make_cover(album: str, artist: str, palette: tuple[str, str, str], index: int, target: Path) -> None:
    size = 640
    top, bottom, glow = palette
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / size
    c1 = np.array([int(top[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32)
    c2 = np.array([int(bottom[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32)
    c3 = np.array([int(glow[i:i + 2], 16) for i in (1, 3, 5)], dtype=np.float32)
    mix = np.clip(0.55 * y + 0.45 * x, 0, 1)[..., None]
    base = c1 * (1 - mix) + c2 * mix
    bloom = np.exp(-(((x - 0.72) / 0.43) ** 2 + ((y - 0.26) / 0.44) ** 2))[..., None]
    base = base * (1 - 0.8 * bloom) + c3 * (0.8 * bloom)
    base = np.clip(base, 0, 255).astype(np.uint8)
    img = Image.fromarray(base, "RGB").convert("RGBA")
    layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    if index == 0:
        # Setting-sun orbs and layered hills
        draw.ellipse([345, 54, 602, 311], fill=(255, 218, 154, 205))
        draw.ellipse([365, 74, 582, 291], fill=(255, 145, 113, 92))
        for i, (base_y, col) in enumerate([(420, (54, 32, 90, 210)), (468, (35, 23, 70, 235)), (520, (20, 14, 48, 250))]):
            pts = [(0, size)]
            for px in range(0, size + 1, 8):
                py = base_y + 34 * math.sin(px / 105.0 + i * 1.3) + 14 * math.sin(px / 39.0 + i)
                pts.append((px, py))
            pts.append((size, size))
            draw.polygon(pts, fill=col)
    elif index == 1:
        # Night city: moon, window lights, diagonal light trails.
        draw.ellipse([394, 70, 542, 218], fill=(222, 239, 255, 224))
        for i in range(6):
            h = 140 + i * 34
            left = 70 + i * 88
            draw.rounded_rectangle([left, 570 - h, left + 58, 570], radius=9, fill=(11, 24, 54, 185 + i * 8))
            for r in range(int(h / 32)):
                for c in range(2):
                    if (i + r + c) % 3:
                        draw.rectangle([left + 11 + c * 22, 570 - h + 18 + r * 29, left + 22 + c * 22, 570 - h + 30 + r * 29], fill=(254, 204, 118, 206))
        draw.line([(0, 502), (640, 392)], fill=(76, 218, 240, 120), width=5)
        draw.line([(0, 532), (640, 422)], fill=(255, 95, 130, 120), width=3)
    else:
        # Ocean-blue concentric ripples and a pearl moon.
        for r in range(280, 40, -26):
            draw.ellipse([470 - r, 296 - r, 470 + r, 296 + r], outline=(118, 234, 255, 70), width=5)
        draw.ellipse([424, 250, 516, 342], fill=(218, 247, 255, 225))
        for i in range(9):
            yy = 411 + i * 20
            pts = [(px, yy + 9 * math.sin(px / 33.0 + i * 0.8)) for px in range(0, 641, 8)]
            draw.line(pts, fill=(159, 244, 255, 110 - i * 9), width=4)
    layer = layer.filter(ImageFilter.GaussianBlur(0.4))
    img = Image.alpha_composite(img, layer)
    # Typography block.
    text_layer = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    td = ImageDraw.Draw(text_layer)
    try:
        title_font = ImageFont.truetype(str(FONT_BOLD if FONT_BOLD.exists() else FONT_CJK), 48)
        artist_font = ImageFont.truetype(str(FONT_CJK), 23)
        tiny_font = ImageFont.truetype(str(FONT_CJK), 16)
        if FONT_CJK.exists():
            td.text((44, 44), album, font=title_font, fill=(255, 255, 255, 238), stroke_width=0)
            td.text((46, 108), artist, font=artist_font, fill=(255, 255, 255, 190))
            td.text((46, 588), "ARIA   ·   LOSSLESS EDITION", font=tiny_font, fill=(255, 255, 255, 165))
    except Exception:
        pass
    img = Image.alpha_composite(img, text_layer).convert("RGB")
    img.save(target, "JPEG", quality=90)


TRACKS = [
    # folder, filename, title, artist, album, year, track, ext, sr, bit_depth, codec, seconds, cover, seed
    ("微光收集者", "01 - 晨雾里.flac", "晨雾里", "林间电台", "微光收集者", 2024, 1, "flac", 96000, 24, "flac", 34, True, 3),
    ("微光收集者", "02 - 微风经过.flac", "微风经过", "林间电台", "微光收集者", 2024, 2, "flac", 44100, 16, "flac", 42, True, 7),
    ("微光收集者", "03 - 灯火晚安.m4a", "灯火晚安", "林间电台", "微光收集者", 2024, 3, "m4a", 96000, 24, "alac", 36, True, 11),
    ("微光收集者", "04 - 写给明天.wav", "写给明天", "林间电台", "微光收集者", 2024, 4, "wav", 48000, 24, "pcm_s24le", 31, False, 17),
    ("城市夜航", "01 - 霓虹潮汐.flac", "霓虹潮汐", "北纬三十度", "城市夜航", 2023, 1, "flac", 96000, 24, "flac", 47, True, 23),
    ("城市夜航", "02 - 零点的桥.wv", "零点的桥", "北纬三十度", "城市夜航", 2023, 2, "wv", 96000, 24, "wavpack", 40, False, 29),
    ("城市夜航", "03 - 南方来信.aiff", "南方来信", "北纬三十度", "城市夜航", 2023, 3, "aiff", 96000, 24, "pcm_s24be", 38, False, 31),
    ("城市夜航", "04 - 慢慢醒来.tta", "慢慢醒来", "北纬三十度", "城市夜航", 2023, 4, "tta", 44100, 16, "tta", 45, False, 37),
    ("Blue Echoes", "01 - Blue Hour.m4a", "Blue Hour", "Solaris", "Blue Echoes", 2022, 1, "m4a", 96000, 24, "alac", 52, True, 41),
    ("Blue Echoes", "02 - Salt and Starlight.flac", "Salt and Starlight", "Solaris", "Blue Echoes", 2022, 2, "flac", 96000, 24, "flac", 40, True, 43),
    ("Blue Echoes", "03 - Paper Moon.mp3", "Paper Moon", "Solaris", "Blue Echoes", 2022, 3, "mp3", 44100, 16, "libmp3lame", 35, False, 47),
]
COVER_PALETTES = [
    ("#241a42", "#6b315f", "#ffb060"),
    ("#08182e", "#143a5a", "#5bdcf3"),
    ("#062534", "#216a87", "#a9f2ff"),
]


def run_ffmpeg(args: list[str]) -> None:
    result = subprocess.run([str(FFMPEG), "-hide_banner", "-loglevel", "error", "-y", *args], capture_output=True)
    if result.returncode != 0:
        sys.stderr.write(result.stderr.decode("utf-8", "replace")[-3000:])
        raise SystemExit(f"ffmpeg failed ({result.returncode})")


def main():
    if not FFMPEG.exists():
        raise SystemExit(f"ffmpeg not found: {FFMPEG}")
    OUT.mkdir(parents=True, exist_ok=True)
    COVERS.mkdir(parents=True, exist_ok=True)
    for idx, album in enumerate(["微光收集者", "城市夜航", "Blue Echoes"]):
        artist = ["林间电台", "北纬三十度", "Solaris"][idx]
        make_cover(album, artist, COVER_PALETTES[idx], idx, COVERS / f"cover-{idx}.jpg")
    temp = ROOT / ".testdata" / "fixtures-tmp"
    temp.mkdir(parents=True, exist_ok=True)
    try:
        for (folder, filename, title, artist, album, year, track, ext, sr, bits, codec, seconds, has_cover, seed) in TRACKS:
            dest = OUT / folder / filename
            dest.parent.mkdir(parents=True, exist_ok=True)
            if dest.exists():
                print("exists", dest.name)
                continue
            print(f"generating {filename} ({seconds}s, {sr} Hz, {bits}-bit)…", flush=True)
            stereo = synth_track(seconds, sr, seed)
            source = temp / f"source-{seed}.wav"
            write_wav24(source, stereo, sr)
            cover = COVERS / f"cover-{['微光收集者', '城市夜航', 'Blue Echoes'].index(album)}.jpg"
            args = ["-i", str(source)]
            if has_cover and ext in ("flac", "m4a", "mp3"):
                args += ["-i", str(cover)]
            args += ["-map", "0:a:0"]
            if has_cover and ext in ("flac", "m4a", "mp3"):
                args += ["-map", "1:v:0", "-c:v", "copy", "-disposition:v:0", "attached_pic"]
            args += ["-metadata", f"title={title}", "-metadata", f"artist={artist}", "-metadata", f"album={album}", "-metadata", f"date={year}", "-metadata", f"track={track}", "-metadata", "genre=Ambient"]
            if ext == "flac":
                args += ["-c:a", "flac", "-sample_fmt", "s32" if bits == 24 else "s16", "-compression_level", "5"]
                if bits == 24:
                    args += ["-bits_per_raw_sample", "24"]
            elif ext == "m4a":
                args += ["-c:a", "alac", "-sample_fmt", "s32p" if bits == 24 else "s16p"]
            elif ext == "wav":
                args += ["-c:a", "pcm_s24le"]
            elif ext == "aiff":
                args += ["-c:a", "pcm_s24be"]
            elif ext == "wv":
                args += ["-c:a", "wavpack", "-sample_fmt", "s32p" if bits == 24 else "s16p"]
            elif ext == "tta":
                args += ["-c:a", "tta", "-sample_fmt", "s16"]
            elif ext == "mp3":
                args += ["-c:a", "libmp3lame", "-b:a", "256k", "-ar", "44100", "-sample_fmt", "s16p"]
            args += ["-map_metadata", "-1", "-metadata", f"title={title}", "-metadata", f"artist={artist}", "-metadata", f"album={album}", "-metadata", f"date={year}", "-metadata", f"track={track}", "-metadata", "genre=Ambient", str(dest)]
            # FLAC picture blocks are created by the flac muxer from attached_pic in FFmpeg 4.1 only
            # in newer builds; retry without attached_pic if that path fails.
            try:
                run_ffmpeg(args)
            except SystemExit:
                fallback = [a for a in args]
                # If cover embedding is not supported by this old FFmpeg build, strip the second input and picture mapping.
                if "-i" in fallback and str(cover) in fallback:
                    rebuilt = []
                    skip = False
                    for a in args:
                        if a == str(cover):
                            skip = False
                            continue
                        if a == "-i" and skip:
                            skip = False
                            continue
                        rebuilt.append(a)
                    # Simpler: rebuild without cover by slicing at the second input.
                    base_args = ["-i", str(source), "-map", "0:a:0", "-map_metadata", "-1", "-metadata", f"title={title}", "-metadata", f"artist={artist}", "-metadata", f"album={album}", "-metadata", f"date={year}", "-metadata", f"track={track}", "-metadata", "genre=Ambient"]
                    tail_index = args.index("-i", 2) if args.count("-i") >= 1 else None
                    # Remove picture arguments by regenerating codec segment.
                    codec_start = next(i for i, a in enumerate(args) if a.startswith("-c:a") or a.startswith("--c:a"))
                    codec_segment = args[codec_start:-1]
                    codec_segment = [a for a in codec_segment if a not in ("-c:v", "copy", "-disposition:v:0", "attached_pic")]
                    # Drop the map of the picture and any attached picture tokens.
                    rebuilt = base_args + [a for a in codec_segment if a not in ("-map", "1:v:0") and a != "1:v:0"] + [str(dest)]
                    # codec_segment may still have leftover "-map 1:v:0" tokens cleaned below.
                    cleaned = []
                    skip_next = False
                    for i, a in enumerate(rebuilt):
                        if skip_next:
                            skip_next = False
                            continue
                        if a == "-map" and i + 1 < len(rebuilt) and rebuilt[i + 1] == "1:v:0":
                            skip_next = True
                            continue
                        cleaned.append(a)
                    run_ffmpeg(cleaned)
            source.unlink(missing_ok=True)
        # Extra small file used to exercise metadata fallbacks / unusual names.
        special = OUT / "单曲" / "Aria - 夜与海 (Demo).flac"
        special.parent.mkdir(parents=True, exist_ok=True)
        special.unlink(missing_ok=True)
        source = temp / "source-special.wav"
        write_wav24(source, synth_track(15, 44100, 59), 44100)
        run_ffmpeg(["-i", str(source), "-map", "0:a:0", "-map_metadata", "-1", "-c:a", "flac", "-sample_fmt", "s16", str(special)])
        source.unlink(missing_ok=True)
        print("fixtures ready:", OUT)
    finally:
        shutil.rmtree(temp, ignore_errors=True)


if __name__ == "__main__":
    main()
