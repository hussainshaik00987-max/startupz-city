import asyncio
import json
import os
import re
import subprocess
import tempfile
import wave
from pathlib import Path
from typing import Any, Dict, List, Tuple

import edge_tts
import numpy as np
from dotenv import load_dotenv

load_dotenv()

SAMPLE_RATE = 48000
BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent
PHONETICS_PATH = BASE_DIR / "tenglish_phonetics.json"


def load_phonetics() -> Dict[str, str]:
    if PHONETICS_PATH.exists():
        return json.loads(PHONETICS_PATH.read_text(encoding="utf-8"))
    return {}


def write_wav(path: Path, samples: np.ndarray, sr: int = SAMPLE_RATE) -> None:
    samples_clipped = np.clip(samples, -1.0, 1.0)
    pcm = (samples_clipped * 32767.0).astype(np.int16)
    with wave.open(str(path), "wb") as wf:
        wf.setnchannels(2 if pcm.ndim == 2 else 1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(pcm.tobytes())


def read_wav_mono(path: Path) -> Tuple[np.ndarray, int]:
    with wave.open(str(path), "rb") as wf:
        sr = wf.getframerate()
        nch = wf.getnchannels()
        frames = wf.readframes(wf.getnframes())
    data = np.frombuffer(frames, dtype=np.int16).astype(np.float32) / 32768.0
    if nch > 1:
        data = data.reshape(-1, nch).mean(axis=1)
    return data, sr


def any_audio_to_wav_mono(src_path: Path, dst_wav: Path, sr: int = SAMPLE_RATE) -> np.ndarray:
    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(src_path),
            "-ac", "1", "-ar", str(sr),
            str(dst_wav),
        ],
        check=True,
    )
    data, _ = read_wav_mono(dst_wav)
    return data


def synthesize_daytime_sfx_bed(total_dur_s: float, shots: List[Dict[str, Any]]) -> np.ndarray:
    """Synthesize uplifting modern ambient corporate/tech pad + subtle UI pop/whoosh SFX."""
    n = int(total_dur_s * SAMPLE_RATE)
    t = np.linspace(0, total_dur_s, n, endpoint=False, dtype=np.float32)

    # Uplifting modern corporate/tech ambient chord progression (Cmaj7 -> Am7 -> Fmaj7 -> G6)
    chords = [
        (130.81, 164.81, 196.00, 246.94),
        (110.00, 130.81, 164.81, 196.00),
        (87.31,  130.81, 164.81, 220.00),
        (98.00,  146.83, 196.00, 246.94),
    ]
    bar_s = 4.0
    pad = np.zeros(n, dtype=np.float32)
    bar_idx = ((t / bar_s).astype(np.int32)) % len(chords)
    bar_phase = (t % bar_s) / bar_s
    bar_env = np.sin(np.pi * bar_phase) ** 0.45

    for idx, ch in enumerate(chords):
        mask = (bar_idx == idx).astype(np.float32)
        chord_sig = sum(np.sin(2 * np.pi * f * t + fi * 0.5) for fi, f in enumerate(ch)) / len(ch)
        pad += mask * bar_env * chord_sig

    # Gentle warm pulse shimmer
    pulse_lfo = 0.72 + 0.28 * np.sin(2 * np.pi * 2.0 * t)
    sfx = (0.34 * pad * pulse_lfo).astype(np.float32)
    rng = np.random.default_rng(42)

    def add_whoosh(center_s: float, dur_s: float = 0.50, amp: float = 0.22):
        s_idx = max(0, int((center_s - dur_s * 0.4) * SAMPLE_RATE))
        e_idx = min(n, int((center_s + dur_s * 0.6) * SAMPLE_RATE))
        if e_idx <= s_idx:
            return
        lt = np.linspace(0, 1, e_idx - s_idx, dtype=np.float32)
        env = np.sin(np.pi * lt) ** 2
        noise = rng.normal(0, 1, e_idx - s_idx).astype(np.float32)
        k2 = np.ones(32, dtype=np.float32) / 32.0
        filtered = np.convolve(noise, k2, mode="same")
        sfx[s_idx:e_idx] += amp * env * filtered

    def add_pop_chime(start_s: float, base_freq: float = 659.25, amp: float = 0.24):
        dur_s = 0.55
        s_idx = max(0, int(start_s * SAMPLE_RATE))
        e_idx = min(n, int((start_s + dur_s) * SAMPLE_RATE))
        if e_idx <= s_idx:
            return
        lt = np.linspace(0, dur_s, e_idx - s_idx, dtype=np.float32)
        env = np.exp(-lt * 6.5) * np.minimum(1.0, lt / 0.012)
        sig = 0.65 * np.sin(2 * np.pi * base_freq * lt) + 0.35 * np.sin(2 * np.pi * base_freq * 1.5 * lt)
        sfx[s_idx:e_idx] += amp * env * sig

    for idx, sh in enumerate(shots):
        st = float(sh["start_s"])
        if idx > 0:
            add_whoosh(st, amp=0.20)
        if sh.get("show_pins") or sh.get("show_outro_card"):
            add_pop_chime(st + 0.08, base_freq=587.33 + idx * 55, amp=0.22)

    left = sfx
    right = np.roll(sfx, 160)
    return np.stack([left, right], axis=1)


def master_audio_ffmpeg(vo_raw_wav: Path, sfx_raw_wav: Path, final_wav: Path) -> Dict[str, Any]:
    """Master VO + SFX ducked -24dB to exact -14 LUFS stereo."""
    vo_mastered = vo_raw_wav.parent / "vo_mastered.wav"
    mixed_pre = vo_raw_wav.parent / "mixed_pre.wav"

    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(vo_raw_wav),
            "-af", "highpass=f=80,acompressor=threshold=-18dB:ratio=2.5:attack=5:release=60,alimiter=limit=0.86",
            "-ac", "2", "-ar", str(SAMPLE_RATE),
            str(vo_mastered),
        ],
        check=True,
    )

    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(vo_mastered),
            "-i", str(sfx_raw_wav),
            "-filter_complex", "[1:a]volume=-21dB[sfx];[0:a][sfx]amix=inputs=2:duration=first:normalize=0[out]",
            "-map", "[out]",
            "-ac", "2", "-ar", str(SAMPLE_RATE),
            str(mixed_pre),
        ],
        check=True,
    )

    probe = subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(mixed_pre),
            "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json",
            "-f", "null", "-",
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    m = re.search(r"\{[\s\S]*\}", probe.stderr)
    measured = json.loads(m.group(0)) if m else {}

    if measured:
        ln_filter = (
            f"loudnorm=I=-14:TP=-1.5:LRA=7:linear=true:"
            f"measured_I={measured['input_i']}:"
            f"measured_TP={measured['input_tp']}:"
            f"measured_LRA={measured['input_lra']}:"
            f"measured_thresh={measured['input_thresh']}:"
            f"offset={measured['target_offset']}"
        )
    else:
        ln_filter = "loudnorm=I=-14:TP=-1.5:LRA=7"

    subprocess.run(
        [
            "ffmpeg", "-y", "-v", "error",
            "-i", str(mixed_pre),
            "-af", ln_filter,
            "-ac", "2", "-ar", str(SAMPLE_RATE),
            str(final_wav),
        ],
        check=True,
    )

    verify = subprocess.run(
        [
            "ffmpeg", "-y", "-i", str(final_wav),
            "-af", "loudnorm=I=-14:TP=-1.5:LRA=7:print_format=json",
            "-f", "null", "-",
        ],
        capture_output=True,
        text=True,
        check=True,
    )
    vm = re.search(r"\{[\s\S]*\}", verify.stderr)
    return json.loads(vm.group(0)) if vm else {}


async def build_episode_audio(episode_data: Dict[str, Any], out_dir: Path) -> Dict[str, Any]:
    out_dir.mkdir(parents=True, exist_ok=True)
    shots = episode_data["shots"]

    voice_rel = episode_data.get("voice_file", "")
    voice_path = (ROOT_DIR / voice_rel) if voice_rel else None
    if voice_path and not voice_path.exists():
        # Check .mp3 fallback if .wav wasn't found
        alt = voice_path.with_suffix(".mp3")
        if alt.exists():
            voice_path = alt

    vo_raw_wav = out_dir / "vo_raw.wav"
    sfx_raw_wav = out_dir / "sfx_raw.wav"
    final_wav = out_dir / "master_audio.wav"

    if voice_path and voice_path.exists():
        tier_used = f"Custom Creator Narration ({voice_path.name})"
        vo_mono = any_audio_to_wav_mono(voice_path, vo_raw_wav, SAMPLE_RATE)
        # Add 0.28s tail so final outro card breathes cleanly
        tail = np.zeros(int(0.28 * SAMPLE_RATE), dtype=np.float32)
        vo_mono = np.concatenate([vo_mono, tail])
        write_wav(vo_raw_wav, vo_mono)
    else:
        raise FileNotFoundError(f"Expected custom narration track at {voice_path}")

    total_dur_s = len(vo_mono) / SAMPLE_RATE
    # Ensure final shot end_s matches exact audio duration
    shots[-1]["end_s"] = round(total_dur_s, 3)

    sfx_stereo = synthesize_daytime_sfx_bed(total_dur_s, shots)
    write_wav(sfx_raw_wav, sfx_stereo)
    lufs_stats = master_audio_ffmpeg(vo_raw_wav, sfx_raw_wav, final_wav)

    fps = 60
    total_frames = int(np.ceil(total_dur_s * fps))
    manifest = {
        "tier": tier_used,
        "duration_s": round(total_dur_s, 3),
        "fps": fps,
        "total_frames": total_frames,
        "lufs_stats": lufs_stats,
        "shots": shots,
        "audio_path": str(final_wav),
    }
    (out_dir / "audio_manifest.json").write_text(json.dumps(manifest, indent=2), encoding="utf-8")
    return manifest


if __name__ == "__main__":
    city = json.loads((ROOT_DIR / "city_data.json").read_text(encoding="utf-8"))
    ep = city["episodes"]["1"]
    res = asyncio.run(build_episode_audio(ep, BASE_DIR / "build" / "ep_01"))
    print("Audio built:", res["tier"], "| Duration:", res["duration_s"], "| LUFS:", res["lufs_stats"].get("input_i"))
