# Go-live slate — what the owner needs to stream from their own platform

> **Status: DESIGNING** (opened 2026-11-29). The single index for going live: every need, what ships, what is designed
> elsewhere, what is missing, and the owner's priority. Each topic is designed here one at a time and points out to the
> slate that owns it. Feeds [demand-slate § 6b](../society/demand-slate.md) (the build order) and the roadmap.

The owner, 2026-11-29: *"I wanna make sure all of this is slated for sure … I kind of need you to drive me through it
all."* The reality of launch: **no viewers to start**, so the stream's value is first its **VODs and clips**.

## What ships (surveyed 2026-11-29)

- **Stream control** — `rodney` (start/live/away/back/end, segment, agenda, next, pin/skip, token) and `program`
  (title, channel, schedule); scene switching through OBS; a control token for the Stream Deck
  ([livestream.md](../../subsystems/livestream.md)).
- **Overlays** (`packages/rodney`) — standby and live; live has the sidebar (topic, agenda, unified chat) and a
  rotating lower third of ten panel documents. ⚠ On the real feed the world, money and wiki panels are null (mock
  only); followers, subs and the goal are hardcoded zero — the goal bar exists and nothing feeds it.
- **The overlay crawl** carries only *"Welcome, X!"* first arrivals (`StreamEventEnvelope.kind` is `new-player`).
- **Platform events** — Twitch and Kick subscribe to chat only; no follows, subs, bits or raids.
- **Show prep** — `/showprep` writes `docs/shows/DATE.md` and the assets; nothing loads it into the game.
- **Giveaways** — zorkmids yes (`reserve override`, logged mint; `treasury appropriate`); standing cannot be granted.
- **Moderation** — entirely unbuilt; designed in [moderation-slate](../society/moderation-slate.md).
- **The MCP** — designed ([game-mcp-slate](./game-mcp-slate.md)), blocked on personal access tokens.

## The topics, in the order we design them

| # | topic | priority (the owner) | owns it / designed in | state |
|---|---|---|---|---|
| 1 | **Clips and VODs** — marking clippable moments live, the cut list, audience help later | ⭐ critical — *"this is actually really important"* | here; [shows/README](../../shows/README.md) chapter command | to design |
| 2 | **Ticker content** — fresh, varied, never the same lines on repeat; arbitrary lines; presets | ⭐ critical — *"any and all ticker content"* | here; broadcast-ready-slate | to design |
| 3 | **Alerts** — platform + game events, sounds, the interrupt; Streamlabs assets | for go-live | here; broadcast-ready-slate § Alerts | to design |
| 4 | **Moderation go-live + automod** — the four tools, and an automod system that includes the slur filter | for go-live | moderation-slate § 19, § 25 | designed; automod to widen |
| 5 | **Hiring mods** — review applications, follow-up, hire, onboard, fire | for go-live | moderation-slate § 25c–g | partly designed |
| 6 | **Court** — the owner as sole judge and clerk: docket, summons, court-day overlay, verdict | for go-live | moderation-slate § 14a | partly designed |
| 7 | **The night before** — the rundown into the game, the chapter button, the MCP as the prep agent's hands | for go-live | shows/README; game-mcp-slate | to design |
| 8 | **Donations and goals** — the goal bar fed by the offering; the money panel on the real feed | for go-live | giving-slate (build 0b) | designed |
| 9 | **Giving back** — a show purse, rewards for being in the game, a standing reserve (held) | for go-live | here; standing-mint-slate Open 4 | to design |
| 10 | **Go-live notifications** (Discord, socials) | soon after go-live | here | to design |
| 11 | **Title and category sync** to Twitch / YouTube from `program` | soon after go-live | here | to design |
| 12 | **Polls** (also court day's advisory jury) | soon after go-live | here | to design |
| — | **Raids and shoutouts** | later — *"raiding without any viewers is pointless"* | — | parked |
| — | **Music** | not ours — *"I'll deal with the music on my end"* | — | out |

## Stale docs found by the survey

- [banking.md](../../subsystems/banking.md) still describes `reserve mint`; it is gone (`reserve override` and
  `treasury appropriate` replaced it).
- broadcast-ready-slate's *Left* still names `streamChannels`, the `streamers` gate and `stream channel kick`, and its
  rehearsal names the `BROADCAST_TOKEN` changeover — retired by stream arrival (MR !655).

## 1. ⭐ Clips and VODs (2026-11-29) **[DECIDED — the owner, and lens 2 where marked]**

With no viewers at launch, the stream's value is its VODs, and *"no ones going to watch a 2 hour vod"* — so the
clips are farmed from it, and the owner needs live controls to say where the clippable content is.

1. **A mark looks back.** You notice a moment after it happened, so one press marks a **window** — about 60 s before
   the press to 15 s after.
2. **`rodney mark [label]` — one act, two buttons** (lens 2 decided; the owner: *"whatever you think I need"*):
   - **mark** — a moment worth clipping; the label is optional and rarely used. Whether it is a long clip or a Short
     is decided in post, not with a third button.
   - **cut** — a different kind: something to remove from the VOD (a slip, something on screen that should not be).
   Each records the stream-relative and local-recording time, drops a **Twitch stream marker** (so the VOD carries
   it), and tags the current segment.
3. **Signals mark moments with nobody pressing** — chat-rate spikes and in-game **reaction spikes** (the feed already
   carries reaction deltas). Ranked below a human mark.
4. **`/showpost` reads all of it** — the owner's marks, the signals, the chapter log, any Twitch clips viewers made —
   into a **ranked cut list** with timecodes for Descript, and the Shorts candidates.
5. **Later, the audience marks** — `clip` from inside the game, or a command in Twitch chat. Marks from several people
   in one window are a **hotspot**, a stronger signal than one.
6. ⭐ **A viewer's mark earns consumer standing only when the clip is harvested** — the owner: *"oh yes consumer
   standing for sure but maybe only if the clip is actually harvested so people dont just clipspam."* An unharvested
   mark earns nothing but still counts as a signal. The act, not the amount: one credit per harvested clip per
   viewer. **[LEAN]** A cap on marks per viewer per show, so a mark stays a judgment.
7. **Clipping and editing are later jobs** — the owner: *"clipping and an editor could definitely be later jobs. we'd
   want to talk about what trades they employ."* ⚠ **Gap:** no media-production Discipline exists (the roster has
   printing and papermaking, nothing for video) — which trade a clipper and an editor practise is its own
   conversation. They would sit in Bobalu Smallberries Productions, paid like the show mods.

## 2. ⭐ Ticker content — its job is to bring people in (2026-11-29) **[DECIDED — the owner]**

The owner: *"most of the content on screen right now should be geared toward getting people off twitch and into
saxonberg. until the person does that we can't do anything else with them so really that's the main lens Im using to
prioritize the ticker content."* So the ticker is ranked by **conversion**, not by source:

1. **The ticker's job is the door.** A line earns its place by giving a watcher a reason to come in, or the way in.
2. **What converts, roughly in order:**
   - **proof there is somebody in there** — first arrivals (*"Welcome, X — straight from the stream!"*, shipped: the
     payoff line, and the conversion we can count), players online, who is in the lounge;
   - **something you can do inside that you cannot do from chat** — the open job (*"Market run for Dave's Bar · pays
     3z"*), free pizza and the show on every screen in the lounge, the open offering, court day's jury;
   - **the way in** — panterasbox.com and what happens when you arrive, riding with the lines above rather than as a
     slogan on its own.
3. **Everything else waits.** World news, the build, evergreen facts — the homepage sessions' sources are all relevant
   and are not nailed down now; they fill in as they earn their place by the same lens.
4. **Unchanged:** never repeat inside a window, never invent a line (*real or absent*), your own line
   (`rodney ticker "<line>"`) and the presets (BRB, starting soon) stay.

## 3. ⭐ Alerts — the fancy one is for a linked account (2026-11-29) **[DECIDED — the owner, and lens 2 where marked]**

The owner: *"the twitch event isn't the thing that matters. its if their twitch event is connected to a saxonberg
player account … the point is make an account and you get the fancy animation. do it on twitch without an account and
you just get something basic. same goes for youtube or kick or patreon."*

1. ⭐ **The tier is the link, not the platform.** An event from an external identity **linked** to a Saxonberg account
   (the shipped linking — `external-linked` in [streaming.md](../../subsystems/streaming.md)) gets the full alert: the
   animation, the sound, the character's name. **Unlinked** gets something basic. Twitch, YouTube, Kick and Patreon
   alike. An act done inside the game is from an account by definition.
2. ⭐ **The basic alert carries the door** — it names what linking would have given (*"link your Twitch at
   panterasbox.com"*), and [giving-slate](../society/giving-slate.md) already **holds** unlinked support until the
   account is linked, so the basic alert can say the standing is waiting.
3. **Presets are data** (lens 2) — one file per event kind, each with its words, sound, animation and duration, in a
   linked and an unlinked form; Streamlabs sounds may become assets.
4. **The interrupt** briefly takes the lower third (broadcast-ready-slate § Alerts), then the rotation resumes.
5. **One queue** — alerts close together play in order, never on top of each other; a burst (a gift-sub train)
   collapses into one.
6. **Needs:** the platform event subscriptions (follows, subs, bits, raids, YouTube and Kick equivalents, Patreon) —
   today Twitch and Kick subscribe to chat only.
7. **[LEAN — not ruled]** No scaling with the amount: one alert per act, the same size, matching *the act, not the
   amount*.
