# StallSpot daily reels

`make_reel.py` turns a JSON story into a 1080×1920, 30 fps MP4 for Instagram/Facebook Reels and YouTube Shorts:
cartoon characters (a vendor and an organizer) at a market stall, on light brand colours (cream, yellow, coral, red, sage;
navy only as text ink), with motion graphics, word-synced captions, a voiceover, an original music loop and sound effects.
Everything is drawn and synthesised in code: no stock footage, no licensed music, no photos of real people or other brands.

```
python3 make_reel.py 2026-12-12-request-to-booking.json out/reel.mp4             # full render with audio (~1 min)
python3 make_reel.py 2026-12-12-request-to-booking.json x.mp4 --stills stills/   # one PNG per scene, to check layout first
```

Setup: `pip install --break-system-packages cairocffi kokoro-onnx soundfile numpy pillow`, then download the voice model
(`kokoro-v1.0.onnx`, `voices-v1.0.bin`) from https://github.com/thewh1teagle/kokoro-onnx/releases/tag/model-files-v1.0
into `$KOKORO_DIR` (default `~/kokoro`). Default voice `af_heart`; Indian-accented options: `hf_alpha`, `hf_beta`, `hm_omega`.

Scene types: `story`, `twist`, `steps`, `handoff`, `win`, `board`, `stat`, `cta` (see the docstring). Each scene has a `vo`
line (spoken and captioned; `say` overrides the spelling for the voice, e.g. "U P I") and the scene stretches to fit it.
Each day's spec is kept here as `YYYY-MM-DD-<topic>.json` with its caption, so every published claim can be traced to its data.

Content rules (owner, 12 Dec 2026): mix of market trends, vendor stories and StallSpot how-tos told as a short story with
characters; facts only from the Buzz market tracker, StallSpot's own data or pages actually read; characters are clearly
cartoons, never presented as real vendors; no real people or brands' artwork; no dark backgrounds; owner approves every post
before it goes out (Buffer draft → one tap).

## Story reels (`make_story.py`, from 17 Dec 2026)

Short documentary-style stories about markets, events and brands: a hook claim, a few beats of history or numbers,
a poll that asks for comments, then a follow card. Warm dark "archive desk" look, real photos with slow push-ins,
typewriter notes, word-by-word captions (`*word*` yellow, `_word_` italic). Specs live in `stories/`.

```
python3 make_story.py stories/2026-12-17-numaish-50-stalls.json x.mp4 --stills stills/   # layout check
python3 make_story.py stories/2026-12-17-numaish-50-stalls.json out/numaish.mp4          # full render (~3 min)
```

Extra fonts (Google Fonts, OFL/Apache): Unbounded, Instrument Serif, Special Elite in `~/.fonts`.
Photo rules: free-licence (Unsplash, images.unsplash.com only) or sent to us by the brand/organiser with permission;
never photos taken from Instagram, Google Images or other brands' pages. Every fact is listed in the spec's `source`.

Voice (18 Dec 2026): stories can be Hindi (`"lang": "hi"`, voice `hm_psi`, Devanagari in `say`, Hinglish captions in `vo`).
Each scene is spoken in one take with light processing, a small room and breaths. The offline voice still sounds
synthetic; the human-sounding options are a recorded voice, or ElevenLabs v3 / other speech models on the Vercel AI Gateway
(needs `ai-gateway.vercel.sh` allowed in claude.ai Settings › Capabilities).

## Script style: sound like an influencer (owner, 18 Dec 2026, applies to every reel from now on)

Narrate like a creator talking to their followers, not a narrator reading a script:
- First person, direct address: "Dekho guys…", "Main bataun?", "Suno, ye interesting hai". Hinglish is the default
  (Hindi voice, `"lang": "hi"`, Devanagari `say`, Hinglish `vo` captions) unless the owner asks for English.
- Every video OPENS WITH A CATCHY QUESTION (owner, 18 Dec 2026): the first spoken line is a question that makes
  people want the answer ("Kya aapne kabhi aisa mela dekha hai…?", "Ruko ruko, ye pata tha?"), never a statement of fact.
- Short lines, quick pace (`"speed": 1.08`–`1.12`), reactions between facts ("Crazy na?", "Socho zara!"), one personal
  opinion line ("Mera favourite part?"), and a casual close ("Comment karo", "Save kar lo", "Follow karo StallSpot").
- Facts stay facts: the influencer tone changes how things are said, never what is claimed. No invented numbers,
  quotes, testimonials or "I went there" claims; the narrator is StallSpot, not a real person, and never imitates a
  real celebrity's voice.

Voice (owner, 18 Dec 2026): ElevenLabs through the Vercel AI Gateway is the narrator for story reels. Specs carry
`"tts": {"engine": "elevenlabs", "model": "elevenlabs/eleven-v3", "voice": "<voice id>"}`; default voice Raghav
(`4BoDaQ6aygOP6fpsUmJe`, Hindi library, "Calm, Confident and Engaging"). Alternatives: Aaditya `DQuoFsZ3oda1diTerwpq`
(calm, conversational), Viraj `3AMU7jXQuQa3oRvRqUmb` (rich, confident, expressive), Raunak M `oHxj8sUpVpscBK7Mmroq`
(reel voice). Needs `AI_GATEWAY_API_KEY` and `ai-gateway.vercel.sh` allowed in claude.ai Settings › Capabilities;
`--offline` falls back to the built-in voice. Never clone or imitate a real creator's or celebrity's voice.
