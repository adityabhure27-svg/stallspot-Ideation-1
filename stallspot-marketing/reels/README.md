# StallSpot daily reels

`make_reel.py` turns a JSON scene list into a 1080×1920, 30 fps MP4 for Instagram/Facebook Reels and YouTube Shorts.
Everything is drawn in code with the brand colours, Inter and the official logo: no stock footage, no music, no photos of people.

```
python3 make_reel.py 2026-12-12-december-rush.json out/reel.mp4             # render (≈10 s)
python3 make_reel.py 2026-12-12-december-rush.json x.mp4 --stills stills/   # one PNG per scene, to check layout first
```

Scene types: `hook`, `stat`, `list`, `tip`, `cta` (see the docstring). Each day's spec is kept here as `YYYY-MM-DD-<topic>.json`
with its caption, so every published claim can be traced to its data.

Content rules (owner, 12 Dec 2026): mix of market trends, vendor stories and StallSpot how-tos; facts only from the Buzz
market tracker, StallSpot's own data or pages actually read; no real people or brands' artwork without consent; owner
approves every post before it goes out (Buffer draft → one tap).
