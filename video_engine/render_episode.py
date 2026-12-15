import argparse
import asyncio
import functools
import http.server
import json
import subprocess
import threading
import time
from pathlib import Path

from playwright.sync_api import sync_playwright

from voice_engine import build_episode_audio

BASE_DIR = Path(__file__).resolve().parent
ROOT_DIR = BASE_DIR.parent
OUTPUT_DIR = ROOT_DIR / "output"
CITY_DATA_PATH = ROOT_DIR / "city_data.json"


def start_local_server() -> tuple[http.server.ThreadingHTTPServer, int]:
    class QuietHandler(http.server.SimpleHTTPRequestHandler):
        def log_message(self, format, *args):
            pass

    handler = functools.partial(QuietHandler, directory=str(ROOT_DIR))
    httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = httpd.server_address[1]
    t = threading.Thread(target=httpd.serve_forever, daemon=True)
    t.start()
    return httpd, port


def render_episode(episode_num: int) -> Path:
    city_data = json.loads(CITY_DATA_PATH.read_text(encoding="utf-8"))
    ep_key = str(episode_num)
    if ep_key not in city_data.get("episodes", {}):
        raise ValueError(f"Episode {episode_num} not found in city_data.json")

    episode_obj = city_data["episodes"][ep_key]
    build_dir = BASE_DIR / "build" / f"ep_{episode_num:02d}"
    build_dir.mkdir(parents=True, exist_ok=True)
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)

    print(f"[1/3] Mastering narration & daytime SFX to -14 LUFS for Episode {episode_num}...", flush=True)
    manifest = asyncio.run(build_episode_audio(episode_obj, build_dir))
    fps = int(manifest["fps"])
    total_frames = int(manifest["total_frames"])
    duration_s = float(manifest["duration_s"])
    audio_path = Path(manifest["audio_path"])
    print(
        f"      Audio: {manifest['tier']} | Duration: {duration_s:.2f}s | "
        f"Frames: {total_frames} @ {fps}fps | LUFS: {manifest['lufs_stats'].get('input_i')}",
        flush=True,
    )

    out_mp4 = OUTPUT_DIR / f"startupz_city_part_{episode_num:02d}.mp4"
    print(f"[2/3] Rendering {total_frames} Three.js frames (1080x1920 @ {fps}fps)...", flush=True)

    ffmpeg_cmd = [
        "ffmpeg", "-y", "-v", "error",
        "-f", "image2pipe",
        "-vcodec", "mjpeg",
        "-framerate", str(fps),
        "-i", "-",
        "-i", str(audio_path),
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-profile:v", "high",
        "-level", "4.2",
        "-crf", "17",
        "-preset", "medium",
        "-r", str(fps),
        "-c:a", "aac",
        "-b:a", "192k",
        "-ar", "48000",
        "-movflags", "+faststart",
        "-shortest",
        str(out_mp4),
    ]

    httpd, port = start_local_server()
    t0 = time.time()
    proc = subprocess.Popen(ffmpeg_cmd, stdin=subprocess.PIPE)
    assert proc.stdin is not None

    try:
        with sync_playwright() as p:
            browser = p.chromium.launch(
                headless=True,
                args=["--use-gl=angle", "--use-angle=swiftshader"],
            )
            page = browser.new_page(viewport={"width": 1080, "height": 1920}, device_scale_factor=1)
            page.goto(f"http://127.0.0.1:{port}/video_engine/scene.html", wait_until="networkidle")
            page.evaluate(
                "([city, ep]) => window.initScene(city, ep)",
                [city_data, episode_obj],
            )

            for f_idx in range(total_frames):
                t_sec = f_idx / fps
                page.evaluate("(t) => window.renderFrame(t)", t_sec)
                frame_bytes = page.screenshot(type="jpeg", quality=95)
                proc.stdin.write(frame_bytes)

                if (f_idx + 1) % 300 == 0 or f_idx + 1 == total_frames:
                    elapsed = time.time() - t0
                    pct = (f_idx + 1) * 100.0 / total_frames
                    print(f"      Rendered {f_idx + 1}/{total_frames} ({pct:.1f}%) in {elapsed:.1f}s", flush=True)

            browser.close()
    finally:
        httpd.shutdown()

    proc.stdin.close()
    ret = proc.wait()
    if ret != 0:
        raise RuntimeError(f"FFmpeg exited with code {ret}")

    print(f"[3/3] Exported: {out_mp4}", flush=True)
    return out_mp4


def main() -> None:
    parser = argparse.ArgumentParser(description="Startupz City 1080x1920 @ 60fps Episode Renderer")
    parser.add_argument("--episode", type=int, default=1, help="Episode number to render (default: 1)")
    args = parser.parse_args()
    render_episode(args.episode)


if __name__ == "__main__":
    main()
