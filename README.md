# Startupz City — SIHU Digital Studio (`@SihuSpot`)

Interactive 3D Business City Web Showcase (`web/`) + Automated `1080x1920 @ 60fps` Reels Engine (`video_engine/`), powered by a single `city_data.json` source of truth.

## 1-Step Daily Workflow (`Day X Video Data`)

1. Place your ElevenLabs narration track at `assets/part_02_voice.mp3` (or `.wav`).
2. Run `process_daily_data.py` with the commented brand names & categories:

```bash
python process_daily_data.py --day 2 --text "1. Deccan Brew - Specialty Cafe
2. MedPlus Care | Healthcare Clinic" --push
```

This automatically:
- Parses the new brands into the next available plots in `city_data.json` (preserving all previous days).
- Syncs `web/city_data.json` and pushes to GitHub (`--push`) so Vercel auto-updates the live site.
- Renders `output/startupz_city_part_02.mp4` (`1080x1920 @ 60fps`, `-14 LUFS`).

## Funnel Links (`city_data.json`)

Update `instagram_profile_url` and `whatsapp_community_url` at the top of `city_data.json`:
- **Claim Your Business** (header, drawer, and `"Your Brand Here"` plots) -> opens `instagram_profile_url` directly in a new tab.
- **Join Startup Community** -> opens `whatsapp_community_url` directly in a new tab.

## GitHub + Vercel Deployment

```bash
git remote add origin https://github.com/<YOUR_USERNAME>/startupz-city.git
git push -u origin main
```

Then import the repository in Vercel (or run `vercel --prod` after `vercel login`). `vercel.json` automatically copies `city_data.json` into `web/` and serves `web/`.
