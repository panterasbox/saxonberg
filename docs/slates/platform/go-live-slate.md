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
