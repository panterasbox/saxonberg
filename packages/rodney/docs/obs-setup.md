# OBS setup — the show's scenes

How OBS is set up for the weekly stream. The design is
[broadcast-ready-slate](../../../docs/slates/platform/broadcast-ready-slate.md);
this is the hands-on half. Written against **OBS 32.1.2 on Windows** with
obs-websocket 5.7.3 (built in) and Elgato's Stream Deck plugin installed.

## The canvas

1920 × 1080, 60 fps. Every number below follows from one rule: a 1520-wide
16:9 content area.

```
x=0                                  x=1520      x=1920
┌────────────────────────────────────┬───────────┐ y=0
│ DISPLAY CAPTURE  1520 × 855        │ sidebar   │
│                                    │ (Rodney)  │
├────────────────────────────────────┼───────────┤ y=855
│ lower third (Rodney) 1520 × 225    │ CAMERA    │
│                                    │ 400 × 225 │
└────────────────────────────────────┴───────────┘ y=1080
```

⭐ The camera block is exactly 400 × 225 — 16:9 — so the camera fills the
corner with no crop.

A 2560 × 1440 monitor scales to 1520 × 855 exactly (× 0.59375); any other
16:9 monitor scales cleanly too.

## ⚠⚠ The privacy rule

**A privacy cover is the absence of a source, never a layer over it.** If the
overlay page fails to load, a cover drawn by it fails too — so the scenes that
must not show the desktop, the camera or the microphone simply **do not
contain** them. Put the **microphone in the scenes as a source**, not as a
global audio device, for the same reason: Away has no mic because Away does
not contain one.

## 1. Sources, made once

Create each once, then add it to scenes with **Add → Existing** (so every
scene shares the same source and its settings).

| source | type | settings |
|---|---|---|
| `Desktop` | Display Capture | the shared monitor; capture cursor on |
| `Camera` | Video Capture Device | your camera; 1280×720 or 1920×1080 |
| `Mic` | Audio Input Capture | your microphone |
| `Rodney Standby` | Browser | `http://localhost:5200/standby.html`, 1920 × 1080 |
| `Rodney Live` | Browser | `http://localhost:5200/live.html`, 1920 × 1080 — transparent where the display and camera show through |

Both browser sources: **Shutdown source when not visible: off**; **Refresh
browser when scene becomes active: off**; **Page permissions: Advanced access
to OBS** — ⭐ this is what lets the overlay switch scenes. Add `?mock` to
either URL to see it filled with canned chat and show data and no server.

**The feed.** Both URLs need your token: in the game type `rodney token`
and put the token it shows (once) in `packages/rodney/.env.local` as
`VITE_BROADCAST_TOKEN`, with `VITE_SAXONBERG_WS` (§ 6 for the demo's
address).

**Scene switching.** Add `&switch` to the **Rodney Standby** URL only (it is
in Starting, Away and Ending, and with *Shutdown source when not visible*
off it keeps running under Live): the overlay then follows the game —
`rodney start` → Starting, `rodney live`/`back` → Live, `rodney away …` →
Away, `rodney end` → Ending, and a reason row may name its own scene. If
the source lacks Advanced access, set obs-websocket instead (Tools →
WebSocket Server Settings) and give Rodney `VITE_OBS_WS_URL`
(`ws://localhost:4455`) and `VITE_OBS_WS_PASSWORD`; with neither, the page
switches nothing and says so in its top-left corner. ⭐ A dropped feed
changes nothing: the scene holds, and Rodney never goes Live on its own —
the Elgato Privacy button still cuts with the server down.

**Show profiles.** `?show=<key>` picks the show (default `saxonberg`, the only
one so far). A music stream — a Keysight capture, the camera on the player,
chat — is a scene of its own, designed separately.

Settings → Audio: set **Mic/Auxiliary Audio** to *Disabled* (the `Mic`
source replaces it). Keep Desktop Audio only if you want system sound on
stream — it carries every notification chime.

## 2. Scenes

| scene | contains, bottom to top | position |
|---|---|---|
| **Starting** | `Rodney Standby` | full canvas |
| **Live** | `Desktop` · `Camera` · `Mic` · `Rodney Live` | Desktop at 0,0 sized 1520×855 · Camera at 1520,855 sized 400×225 · Rodney Live full canvas on top |
| **Away** | `Rodney Standby` | full canvas — ⛔ no Desktop, no Camera, no Mic |
| **Ending** | `Camera` · `Mic` · `Rodney Standby` | Camera as in Live |

To place exactly: right-click a source → **Transform → Edit Transform**, type
the position and size, bounding box *Scale to inner bounds*.

## 3. Output — one encode, two platforms

Settings → Output → **Output Mode: Advanced**, Streaming tab:

- Encoder **NVIDIA NVENC H.264**, rate control **CBR**, **6000 Kbps**,
  keyframe interval **2 s**, preset *Quality*.
- Audio: AAC 160.

Settings → Stream: Twitch, as today.

**YouTube alongside:** install **Aitum Multistream** (OBS forum →
Resources; take the build for OBS 32), then in its dock add a YouTube
destination with the stream key and **share the main encoder** — one encode,
two outputs. ⚠ Keep YouTube at the same quality as Twitch: Twitch's
simulcast terms require it not look better elsewhere.

## 4. Stream Deck — the hard cuts

Elgato's **OBS Studio** actions, which talk to OBS and nothing else, so they
work with the game server down:

| button | action |
|---|---|
| ⭐ **Privacy** | Scene → **Away** |
| Back | Scene → **Live** |
| Mic | Mute → `Mic` |
| Go live | Start/Stop Stream |

The game-command buttons (`rodney away bathroom`, `rodney away privacy`,
`rodney back`, `rodney next`) go through pblive with a control token
(`rodney token --control` in the game) — they run `rodney …` as you and
nothing else.

## 5. Before the first show

- ⚠⚠ **Read Twitch's current simulcasting terms** — conditions are quality
  parity and not sending viewers away from Twitch. ⚠ Whether a **combined
  chat** may appear on the Twitch stream is disputed in the secondary sources
  (penalties reportedly dropped February 2026; the written rule reportedly
  unchanged) — the overlay's unified chat depends on the answer.
- Start Rodney: `pnpm --filter @saxonberg/rodney dev` from the repo root.
- A private test stream to each platform; check the camera corner, the
  scene cuts and the Privacy button.

## 6. The broadcast log, alerts and the clips

What the broadcast build added: marks and cuts timed against the OBS
recording, alerts with sound, follows on the crawl, and the after-show clip
tool. Each needs one thing set up once.

### OBS's websocket — the recording time

A mark's **recording time** comes from OBS itself: Rodney's live page holds
one obs-websocket connection, asks OBS every 5 s whether it is recording and
how far in, and reports it to the game. The browser-source API has no
timecode, so without the websocket every mark says *Rodney isn't connected
to OBS* and has no recording time (its clip would have to come from the
stream's own VOD).

1. OBS → **Tools → WebSocket Server Settings**: enable it, port **4455**,
   a password.
2. In `packages/rodney/.env.local`:

   ```
   VITE_OBS_WS_URL=ws://localhost:4455
   VITE_OBS_WS_PASSWORD=<that password>
   ```

   (The same two lines are the scene-switching fallback in § 1.)

### OBS's recording

Settings → Output → **Recording**: a fixed **Recording Path** (it is
`OBS_RECORDINGS_DIR` below), format **mkv** or **mp4**, sharing the stream
encoder (keyframe interval 2 s, § 3). ⭐ The keyframe interval matters: a
cut is widened outward to the keyframes around it so nothing inside it
survives, and 2 s keeps that tight. Start the recording before `rodney
start` and keep **one recording per show** — `tools/clips` takes the newest
file whose span covers the log; with two, name the right one
(`tools/clips --recording <file>`).

### Twitch follows

A follow is a crawl line, never an alert, and a count on the community
panel. Twitch tells it only to someone allowed to read the channel's
followers, so the streamer grants it once: open the game's **Settings →
Link Twitch** after running `rodney` in that session (the link then asks
Twitch for permission to read your followers, `moderator:read:followers`).
The direct address is

    https://<the demo's host>/auth/twitch/link?scope=moderator:read:followers

Without the grant, follows are simply absent. Subs, gifts, raids and bits
need nothing from you.

### Sounds

The alerts' sounds ship with Rodney in `public/media/sound/` (each with its
license and source in `SOURCES.yaml`). Audition them on the live page with
`rodney alert <kind>` (`sub`, `gift`, `bits`, `raid`, `member`, `superchat`,
`arrival`, `verdict`, `tip`; `--unlinked` for the basic form). Let OBS hear
the `Rodney Live` source: its **Control audio via OBS** box on, and the
source not muted in the mixer.

### The clip tool — `clips.env`

`tools/clips` runs on this machine after the show (`/showpost` runs it). It
reads `~/.config/saxonberg/clips.env`:

```
SAXONBERG_URL=https://<the demo's host>
SAXONBERG_CONTROL_TOKEN=<rodney token --control, shown once>
OBS_RECORDINGS_DIR=<OBS's Recording Path>
YT_CLIENT_ID=<the Google desktop client's ID>
YT_CLIENT_SECRET=<its secret>
```

`chmod 600` it — the control token runs `rodney …` as you. The tool fetches
your broadcast log with it (`GET /api/stream/log`), and nothing else may
read the log. The two `YT_` keys are needed only for `--upload`.

### The Google desktop OAuth client — for `--upload`

`tools/clips --upload` holds its **own** Google permission, for
`youtube.upload` only (the game keeps only a read-only YouTube token and
never sees this one).

1. Google Cloud Console → a project for the show → **APIs & Services →
   Library** → enable **YouTube Data API v3**.
2. **OAuth consent screen**: External; add yourself as a test user; add the
   scope `https://www.googleapis.com/auth/youtube.upload`.
3. **Credentials → Create credentials → OAuth client ID → Desktop app**.
   Put its ID and secret in `clips.env`.
4. The first `tools/clips --upload` prints a Google address and opens it;
   allow it once. The refresh token is kept in
   `~/.config/saxonberg/youtube-upload.json` (mode 600). Delete that file to
   ask again.

⚠ Check two Google rules before the first real upload (they are Google's,
and they move): a consent screen left in **Testing** issues refresh tokens
that expire after about a week (publish the consent screen, or expect to
allow it again); and videos uploaded through an **unverified** API project
have been locked to private until the project passes YouTube's API audit —
the tool uploads private drafts either way, but publishing them later may
need that audit.

## 7. Driving the demo on AWS — the topology

The owner runs the show against the **demo instance on AWS** (the box in
[deployment.md](../../../docs/deployment.md) behind Caddy; its host is the
one in `deploy/dev/Caddyfile`). Everything on the owner's machine dials
**out**; nothing dials in.

```
 owner's machine                                      AWS (Lightsail box)
 ─────────────────                                    ───────────────────
 OBS ── ws://localhost:4455 ──▶ Rodney's pages
          (ObsLink)              (OBS browser sources)
                                   │
                                   └── wss://<demo host>/?broadcast=<token> ─▶ Caddy :443 ─▶ server :2010
 Stream Deck / pblive ── wss://<demo host>/?control=<token> ───────────────▶   (the same)
 tools/clips ── https://<demo host>/api/stream/log (Bearer control token) ──▶   (the same)
 tools/clips ── https://www.googleapis.com (upload) ──▶ YouTube
                                                      Kick ── https://<demo host>/webhooks/kick ─▶ Caddy
                                                      server ── wss ─▶ Twitch EventSub (outbound)
                                                      server ── https ─▶ YouTube live chat (outbound)
```

- **Rodney's pages** run on the owner's machine (`pnpm --filter
  @saxonberg/rodney dev`, the OBS browser sources at `localhost:5200`) and
  connect out to the demo: `VITE_SAXONBERG_WS=wss://<demo host>` and
  `VITE_BROADCAST_TOKEN` = a `rodney token` issued on the demo, as the
  owner's character.
- **ObsLink** talks to OBS on the same machine (`ws://localhost:4455`).
- **`tools/clips`** reads the local recording and calls out over HTTPS to the
  demo and to Google. Its one-time Google consent listens on `127.0.0.1` for
  the moment of consent only.
- **No inbound port on the owner's machine.**

**Server side — no security-group change.** Caddy terminates TLS on 443
(already open to players) and reverse-proxies every path to the server, so
`/api/stream/log` and Kick's `/webhooks/kick` are already admitted. Twitch's
EventSub socket and YouTube's live-chat read are outbound from the box. What
Kick does need is configuration, not a port: `KICK_WEBHOOK_URL` =
`https://<demo host>/webhooks/kick` in the demo's SSM tree, and the same URL
registered as the webhook in the Kick developer app (deployment.md §
Configuration). Without it Kick stays transport-dormant — no chat and no
support events from Kick, and nothing else breaks.
