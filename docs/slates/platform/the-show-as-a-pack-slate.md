# The show as a pack — carve the broadcast out of the kernel

> **Status: OPEN** — captured 2026-12-06 in review of the broadcast build (MR !791).
> **Maturity:** sketched · 2026-12-06
> **Size:** a build (a carve-out, kernel-led; no player-visible change)
> **Seeds:** the owner, reviewing !791: *"I'm realizing we should have tried to do all this as a content pack … so much
> of this is platform level code to support a single livestreamer's stream format. sure anyone can use rodney but I
> suspect most people that clone our game to run it privately are not gonna care about any of this stuff."*

## The test

**A private copy of the game boots and plays with the show pack absent, and nothing of the show is in it** — no
`rodney` or `program` verb, no Rodney app in the store, no alert or ticker rows, no show logic in the kernel. With the
pack installed, every transcript line of the broadcast and stream-arrival builds is unchanged. Lens 2 (an author's
instance carries only what it uses) and lens 5 (the platform outlives one show's format) decide it.

## Where it starts from (after !791)

!791's step 7 already did the hard half at the **object** level: the show's state is the per-person **Rodney app**
(`RodneyApp` = `BroadcastRecordMixin(BroadcastMixin(App))`), kept on the line only while installed; the body names no
app (D53 struck, D60: the line raises generic app hooks). What remains is the **module** level: where the code lives.

## The cut line

| moves to the pack (`/system/show/…` or similar — the root is the build's decision) | stays in the kernel (genuinely platform) |
|---|---|
| `RodneyApp`, `BroadcastMixin`, `BroadcastRecordMixin` (→ the pack's `src/lib/`) | the line, apps, the app-state slot and app hooks (W7b, D60) |
| value classes `BroadcastLog`, `Crawl`, `AlertQueue`, `AlertPreset`, `SignalWatch`, `Program`'s show-only parts | `watch` / `tune`, `StreamerTarget`, the embed — any viewer of any stream |
| the `rodney` and `program` views + controllers; the broadcast desk; the on-air sign | the platform relays (Twitch EventSub reader, Kick webhooks, YouTube live chat) **as transports**: chat into the game, retraction |
| rows: ticker and alert presets, the `conversion` goal panel, the lower-third panels, the reason rows, the four kinds (`broadcast-log`, `stream-arrival`, `ticker-preset`, `alert-preset`) | account linking (`/auth/*/link`, Settings' three Link buttons) — linking serves identity, not only the show |
| the crawl's sources, alert wording, support intake's *effects* (tally, alert, follow line), the goal count, the first-arrival record | the overlay token socket as a transport (a token scoped to a principal, a socket that carries envelopes) |
| `tools/clips`, `/showpost`, `packages/rodney` stay where they are (owner tooling and a separate package already) — they would declare the pack as their server dependency | `DocumentApi` filing transports, as a mechanism |

## What blocks a plain move

A capability pack may ship classes, controllers, `lib/` substrate and rows — **never an Api, a logic singleton or
backend code** (CLAUDE.md § Module categories). Today the show's logic lives in exactly those:

1. **`StreamLogic` is ~2,340 lines of five concerns** (api-normalization-slate § 8.11 item 1): relay · program ·
   the overlay's reads · the show's record · its announcements. The split follows those lines: a kernel **stream
   service** (relay, tokens, the overlay socket, programs-as-channels) and the **show's logic**, which must become
   pack-shaped — methods on the pack's own classes (the app, a show-wide singleton the pack owns as a row), not an Api.
2. **The backend fans show events.** `BroadcastFeed` knows alerts, crawl passes, goal metrics and tallies;
   `inbound/overlay.ts` knows `obs-status` and `crawl-next`; `StreamRoutes` serves the broadcast log. The kernel side
   needs a **generic envelope seam**: a pack registers the overlay message kinds it answers and the state it adds to
   the show, and the feed carries them without knowing their meaning (the `TravelNode` precedent: the kernel owns the
   shape, the `tpa` pack the network).
3. **Kernel callers into the show** — `Avatar.announceFirstArrival` → `StreamApi.noteArrival` (left in !791 by
   choice; the owner was asked); `TipController` → `StreamApi.noteTip`; the court's verdict line → the crawl; the
   relays → `dispatchSupport`. Each becomes a kernel **event** the pack listens to (a first arrival, a tip, a verdict,
   a platform support event), so the kernel never names the show.
4. **Wire types** — the show's envelopes in `@saxonberg/types` (and Rodney's hand mirror, § 8.11 item 3) move with
   the pack or become pack-declared.

## Open questions

- **The root.** `/system/…` (*true whether or not anyone participates*) does not fit a show; a show is practised.
  Probably its own root kind or a `/trade/broadcasting` — decide by the namespace-axes table.
- **Programs.** Is a program (the show's standing record, its channels, its calendar) platform — anyone may run a
  channel the game relays — or the show's? Linking and relays say platform; agenda, segments and the log say show.
- **Is the envelope seam one more head?** It must replace the feed's show-specific branches, not sit beside them (C2).
- **CalendarMixin** is the same pattern on the body (exchange.md, deferred) — the calendar app's move is a smaller,
  separate one and can go first as the rehearsal for the app-hook seam.

## Cross-references

- [livestream.md](../../subsystems/livestream.md), [streaming.md](../../subsystems/streaming.md),
  [exchange.md](../../subsystems/exchange.md), [content-packs.md](../../subsystems/content-packs.md) (the capability
  rung, `trade-shopkeeping` — the first carve-out), [fasttravel.md](../../subsystems/fasttravel.md) (`TravelNode`)
- [pack-seams-slate.md](./pack-seams-slate.md) (sockets and graft points), [streamer-registry-slate.md](./streamer-registry-slate.md)
- api-normalization-slate § 8.11 (StreamLogic's five concerns, the transports, the wire mirror)
