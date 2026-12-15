import argparse
import json
import re
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Dict, List, Tuple

ROOT_DIR = Path(__file__).resolve().parent
CITY_DATA_PATH = ROOT_DIR / "city_data.json"
WEB_CITY_DATA_PATH = ROOT_DIR / "web" / "city_data.json"
MIRROR_DIR = Path("F:/StartupCity")

ROOF_COLORS = ["#0F172A", "#1E3A8A", "#991B1B", "#065F46", "#B45309", "#0E7490"]
ACCENT_COLORS = ["#22C55E", "#3B82F6", "#EF4444", "#10B981", "#F59E0B", "#06B6D4"]


def parse_daily_comments(raw_text: str) -> List[Tuple[str, str]]:
    """Parse raw comment lines into (brand_name, category) pairs."""
    entries: List[Tuple[str, str]] = []
    for raw_line in raw_text.splitlines():
        line = raw_line.strip()
        if not line:
            continue
        # Strip leading numbering/bullets like "1.", "1)", "-", "*"
        line = re.sub(r"^(?:\d+[.)]\s*|[-*•]\s*)", "", line).strip()
        if not line:
            continue

        if "|" in line:
            brand, cat = [part.strip() for part in line.split("|", 1)]
        elif " - " in line:
            brand, cat = [part.strip() for part in line.split(" - ", 1)]
        elif " — " in line:
            brand, cat = [part.strip() for part in line.split(" — ", 1)]
        else:
            brand, cat = line, "Local Business & Startup"

        if brand:
            entries.append((brand, cat or "Local Business & Startup"))
    return entries


def update_city_for_day(day: int, entries: List[Tuple[str, str]], voice_file: str) -> Dict:
    city = json.loads(CITY_DATA_PATH.read_text(encoding="utf-8"))
    plots = city["plots"]
    available = [p for p in plots if not p.get("occupied")]

    if not entries:
        raise ValueError("No valid brand entries found in daily input.")
    if len(entries) > len(available):
        print(f"Warning: {len(entries)} brands provided, only {len(available)} empty plots remain. Taking first {len(available)}.")
        entries = entries[: len(available)]

    existing_built = sum(1 for p in plots if p.get("occupied"))
    added_names: List[str] = []

    for idx, (brand, category) in enumerate(entries):
        plot = available[idx]
        color_idx = (existing_built + idx) % len(ROOF_COLORS)
        plot["occupied"] = True
        plot["signboard"] = False
        plot["brand_name"] = brand
        plot["category"] = category
        plot["tagline"] = f"{category} • Built in Day {day:02d}"
        plot["status"] = f"DAY {day:02d} NEW"
        plot["roof_color"] = ROOF_COLORS[color_idx]
        plot["accent_color"] = ACCENT_COLORS[color_idx]
        plot["plot_label"] = f"PLOT #{plot['plot_number']:02d}"
        plot["episode_added"] = day
        added_names.append(brand)

    total_built = sum(1 for p in plots if p.get("occupied"))
    total_plots = city.get("total_plots", len(plots))

    city["episode"] = day
    city["episode_title"] = f"Day {day:02d} • {total_built} Offices Built"
    city["city_header"] = f"Startupz City — Day {day:02d}"

    next_day = day + 1
    city.setdefault("episodes", {})[str(day)] = {
        "episode": day,
        "voice_file": voice_file,
        "shots": [
            {"id": "shot_1", "start_s": 0.0, "end_s": 5.0, "line1": "Welcome back to", "line2": "", "italic": "Startupz City.", "camera": "aerial_overview", "show_pins": True},
            {"id": "shot_2", "start_s": 5.0, "end_s": 10.5, "line1": "Every brand.", "line2": "Its own", "italic": "office.", "camera": "hq_glide", "show_pins": True},
            {"id": "shot_3", "start_s": 10.5, "end_s": 16.5, "line1": f"Day {day:02d}.", "line2": f"{total_built}", "italic": "offices.", "camera": "hq_orbit", "show_pins": True},
            {"id": "shot_4", "start_s": 16.5, "end_s": 21.5, "line1": "Is your brand", "line2": "", "italic": "next?", "camera": "empty_plots", "show_pins": False},
            {"id": "shot_5", "start_s": 21.5, "end_s": 29.0, "line1": "Comment your", "line2": "", "italic": "brand name.", "camera": "signboard_zoom", "show_pins": False, "show_cta_pills": True},
            {"id": "shot_6", "start_s": 29.0, "end_s": 33.8, "line1": "See you in", "line2": "", "italic": f"Part {next_day}.", "camera": "boulevard_pull", "show_pins": False},
            {"id": "shot_7", "start_s": 33.8, "end_s": 38.5, "line1": "Follow", "line2": "", "italic": "SihuSpot.", "camera": "archway_outro", "show_pins": False, "show_outro_card": True},
        ],
    }

    CITY_DATA_PATH.write_text(json.dumps(city, indent=2), encoding="utf-8")
    shutil.copy2(CITY_DATA_PATH, WEB_CITY_DATA_PATH)

    if (MIRROR_DIR / "web").exists():
        shutil.copy2(CITY_DATA_PATH, MIRROR_DIR / "web" / "city_data.json")

    print(f"[Day {day:02d}] Added {len(added_names)} brands ({total_built}/{total_plots} offices built): {', '.join(added_names)}")
    return city


def git_push_update(day: int) -> None:
    subprocess.run(["git", "add", "city_data.json", "web/city_data.json"], cwd=ROOT_DIR, check=True)
    subprocess.run(["git", "commit", "-m", f"feat: Day {day:02d} Startupz City expansion"], cwd=ROOT_DIR, check=True)
    remotes = subprocess.run(["git", "remote"], cwd=ROOT_DIR, capture_output=True, text=True, check=True).stdout.strip()
    if remotes:
        subprocess.run(["git", "push", "origin", "main"], cwd=ROOT_DIR, check=True)
        print(f"[Git] Pushed Day {day:02d} update to origin/main.")
    else:
        print("[Git] Committed locally (no remote configured yet).")


def main() -> None:
    parser = argparse.ArgumentParser(description="Startupz City 1-Step Daily Ingestion -> Website + Reel")
    parser.add_argument("--day", type=int, required=True, help="Episode / Day number (e.g. 2)")
    parser.add_argument("--input", type=str, help="Path to text file with daily commented brands")
    parser.add_argument("--text", type=str, help="Inline raw comments string")
    parser.add_argument("--voice", type=str, help="Path to ElevenLabs audio (default: assets/part_XX_voice.mp3)")
    parser.add_argument("--skip-render", action="store_true", help="Update city_data.json & web only without rendering MP4")
    parser.add_argument("--push", action="store_true", help="Auto-commit and push to GitHub")
    args = parser.parse_args()

    if args.input:
        raw = Path(args.input).read_text(encoding="utf-8")
    elif args.text:
        raw = args.text
    else:
        raise ValueError("Provide either --input <file> or --text '<comments>'")

    voice_rel = args.voice or f"assets/part_{args.day:02d}_voice.mp3"
    entries = parse_daily_comments(raw)
    update_city_for_day(args.day, entries, voice_rel)

    if args.push:
        git_push_update(args.day)

    if not args.skip_render:
        subprocess.run(
            [sys.executable, str(ROOT_DIR / "video_engine" / "render_episode.py"), "--episode", str(args.day)],
            cwd=ROOT_DIR,
            check=True,
        )
        out_mp4 = ROOT_DIR / "output" / f"startupz_city_part_{args.day:02d}.mp4"
        if out_mp4.exists() and (MIRROR_DIR / "video_output").exists():
            shutil.copy2(out_mp4, MIRROR_DIR / "video_output" / out_mp4.name)
            print(f"[Mirror] Copied {out_mp4.name} to {MIRROR_DIR / 'video_output'}")


if __name__ == "__main__":
    main()
