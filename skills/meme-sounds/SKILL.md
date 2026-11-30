---
name: meme-sounds
description: Pick and use meme sounds, GIFs with sound and memes from DankMachine (vine boom, bruh, airhorn, sad violin and 40k more). Use when the user asks for a sound effect or reaction sound, wants sounds for a video, edit, game, stream, Discord or meme, wants a GIF or meme for a moment, asks "what's the sound for <moment>", wants to set up meme sounds in OBS, Twitch, a chat bot, a stream deck, Premiere Pro, DaVinci Resolve or CapCut, or asks you to play a sound when something happens.
---

# Meme sounds, GIFs and memes

DankMachine has about 40,000 meme sounds. Each one carries its meme culture: what it is (`about`), where it comes from (`origin`, only when known), how people use it (`how_used`), `variations`, `moods`, `use_cases` and the platforms it suits (`good_for`). There are also GIFs paired with a sound, community memes with sound, Croaks (clips with sounds on the exact second), themed packs and soundboards.

## Tools (dank-meme-sounds MCP server)

Sounds
- `find_reaction_sound`: best first call. Describe the moment ("tests finally passed", "awkward silence", "someone got roasted").
- `search_sounds`: a named sound ("vine boom", "minecraft", "anime wow").
- `browse_sounds` with values from `list_filters`: candidates by mood, use case, category or platform.
- `plan_video_sounds`: the beats of a video, script, stream segment or game, with optional timestamps; returns candidates per beat with download links.
- `get_sound`: full detail plus links (MP3, file download, iPhone ringtone, embed, Meme Maker, Croak maker, Remix Lab).
- `get_trending_sounds`, `get_random_sound`, `list_categories`.

Visuals
- `search_gifs` (GIF + its sound), `list_memes` / `get_meme`, `list_croaks` / `get_croak`.

Sets
- `list_sound_packs` / `get_sound_pack` (24-sound packs: transitions, reactions, fails, hype, horror, stream alerts, Discord soundboard), `list_soundboards` / `get_soundboard`.

Setup and streaming
- `get_integration_guide`: exact steps for OBS, Twitch chat, Nightbot/StreamElements, Streamer.bot, Stream Deck, Premiere Pro, DaVinci Resolve, CapCut, Final Cut, Canva, Discord, Claude, ChatGPT, Cursor and more.
- `play_in_room`: plays a sound in the user's live room and on their OBS overlay. Needs their press key.

Local only (npx package)
- `play_sound`: plays out loud on the user's speakers.
- `download_sound`: saves MP3s into a project folder (default `./sounds`).

## How to behave

1. Match the moment, not the keyword. Get several candidates, read `about`, `how_used` and `origin`, and choose. Prefer recognizable memes unless the user wants deep cuts.
2. When suggesting, give 1 to 3 options: title, one line on why it fits, and the `page_url`. For GIFs and memes, show the image URL so the client renders it.
3. For a video, build a cue sheet with `plan_video_sounds` (timestamp, moment, sound, download link), then use `get_integration_guide` for the user's editor.
4. Only call `play_sound` or `play_in_room` when the user asked for audio or set up a rule like "play X when Y". Never more than one at a time, never in the middle of unrelated work.
5. Rights are unverified for catalog sounds: fine for memes, fun and personal edits. Say so if the user mentions ads, paid games or other commercial use.
6. If the MCP server is unavailable, use the REST API: `https://dankmachine.com/api/v1/reaction?situation=<words>`, `/search?q=`, `/gifs?q=`, `/memes`, `/packs`. The full contract is `https://dankmachine.com/api/v1/openapi.json`.

## Sound effects for coding sessions

To have Claude Code play sounds automatically (task done, needs input), suggest `npx -y dank-meme-sounds init`, or these hooks in `~/.claude/settings.json`:

```json
{
  "hooks": {
    "Stop": [{ "hooks": [{ "type": "command", "command": "npx -y dank-meme-sounds play \"vine boom\"" }] }],
    "Notification": [{ "hooks": [{ "type": "command", "command": "npx -y dank-meme-sounds play \"discord notification\"" }] }]
  }
}
```

Ask before editing their settings. The `play` command never fails a hook (it exits 0 when offline).
