# The broadcast — requirements

**Kind:** feature
**Leads from:** content-facing kernel work. The first consumer is the owner's weekly show, which goes live from this build.
**Scope estimate:** about 6 waves and a 18-step blocking drive. The shared mechanisms that change are the overlay feed
(a new alert kind and a reworked crawl), `rodney next`, the platform relays (new event subscriptions) and account linking.
Touched: the platform pack, Rodney, the client Settings, and the clip tooling with `/showpost`. The plan owes a consumer census of the overlay feed and the
relays.

This build covers everything on screen during a show that the owner doesn't do by hand, and the controls that steer it.
Its jobs, in the go-live slate's order:

- **The VOD is the product** (§ 1). Marks made live, plus signals nobody pressed for, turn a two-hour VOD into a ranked
  cut list.
- **The ticker is the door** (§ 2). Lines are chosen by whether they bring a watcher in, and none repeats inside a
  window.
- **The fancy alert is for a linked account** (§ 3). Alerts come in tiers by link, wear one of three brands, interrupt
  the lower third and wait in one queue.
- **Goals are rotation panels** (§ 8a). The first is the conversion goal.

Seeded by [go-live-slate](../slates/platform/go-live-slate.md) § 1, § 2, § 3, § 8a and its build-list row *The
broadcast*. The chapter button (§ 7.3, `rodney next` widened) joins from *Show night* because it shares the log.
⭐ **Clips live on YouTube, not Twitch** (the owner, 2026-12-05), cut from the local recording; see *Surface decisions*. The engineering reuse ledger is at go-live-slate § *Reuse ledger for the broadcast*.

## What already exists

- **Rodney's live overlay** has these parts:
  - a sidebar with topic, agenda and unified chat;
  - a lower third that rotates panel documents (`about`, `community`, `compact`, `court-day`, `fact`, `gitlab`,
    `join`, `money`, `poll`, `what`, `wiki`, `world`);
  - a crawl under the lower third.

  `rodney pin`, `rodney skip` and `rodney unpin` steer the rotation. A copy-only panel needs no code.
- **The crawl** carries only two kinds of line:
  - *"Welcome, X — straight from the stream!"* on a first arrival;
  - the court's verdict line (MR !774).

  It keeps the last 20 of each, loops them forever and loses them on reload. It has **no repeat window, no
  `rodney ticker` and no presets**. The slate's *"unchanged … stay"* (§ 2.4) describes things that were never built.
- **Panels that never show on the real feed:**
  - `world`, `money` and `wiki` are null on the real feed, so those panels never show.
  - `community` counts only the arrivals this page has seen.
  - Followers and subs are hard-coded to zero.
  - A goal bar exists inside `community` with nothing feeding it. No goal panel exists.
- **`rodney`** has `start`, `live`, `away`, `back`, `end`, `off`, `segment`, `agenda`, `next`, `token`, `pin`, `skip`
  and `unpin`. **`program`** names the show and its channels. `rodney next` ticks the agenda and records no time.
  Nothing records a show's moments. Rodney already drives OBS (scene switching).
- **The platform relays:**
  - Twitch subscribes to chat only (message, delete, clear), so there are no follows, subs, bits or raids.
  - Kick subscribes to chat messages only.
  - YouTube polls live chat only.
  - Patreon has no code.
- **Linking:** an external chat speaker shows as *linked* when their identity maps to a Saxonberg account. Settings
  shows only **Link YouTube**, and only to streamers. A Google sign-in cannot link Twitch or Kick.
- **Signals the server already computes and discards:**
  - a 5-minute chat-rate window per streamer, shown on the streamer's controls only;
  - reaction deltas on the overlay feed, which Rodney ignores.
- **Arrival from the stream** is known only for the session. Nothing durable records *"a new character, from the stream,
  in December"*.
- **`/showpost`** writes chapters, the Descript cut list, clip copy and Shorts candidates, from the owner's timestamps or
  the rundown's planned times. It reads no marks, signals or chapter log.
- **Brand marks** ship in Rodney: the Saxonberg seal and rings, and the Pantera's Box hex and seal. **No sounds ship.**
- **Builds in flight:**
  - **giving / build 0b** (not started) is designed to own the money: the offering, standing for support, holding
    unlinked gifts, the ledger.

Therefore what is genuinely new here is:

- live marks, cuts and chapters in a broadcast log timed against the local recording;
- clips cut from that recording by tooling and uploaded to YouTube as private drafts, with the full VOD and its chapters;
- signals recorded as marks;
- a ticker that chooses lines by conversion, never repeats inside a window, and takes the owner's own lines and presets;
- alerts in link tiers, with brand presets, sounds, the interrupt and the queue;
- intake of platform support events;
- Link Twitch and Link Kick for everyone;
- a durable count of characters who arrived from the stream, behind the first goal panel.

## Goals

- The owner leaves every show with a **broadcast log** listing every chapter, mark, cut and signal. Each entry has its
  VOD time and recording time, and `/showpost` turns the log into a ranked cut list.
- After a show, **every mark is a rough clip file** (and a vertical one for a Short), cut from the local recording, and
  the clips and the full VOD with its chapters are **on YouTube as private drafts** with `/showpost`'s titles, for the
  owner to polish and publish.
- The **crawl is fresh**. No line repeats inside its window, and every line is real.
- The crawl is **led by the lines that bring people in**. The owner can put a line of their own on it in one command.
- A sub, gift sub, bits, raid, YouTube membership or Super Chat, or Kick sub or gift **plays an alert**; a **follow**
  is a crawl line and a count, never an interrupt:
  - The **full** alert names the character when the supporter's account is linked.
  - The **basic** alert carries the door when it isn't.
  - Alerts never play on top of each other, and a burst plays as one alert.
- **Anyone can link Twitch and Kick** from Settings.
- **The conversion goal is real**: new characters from the stream this month, counted durably, shown as a rotation
  panel. A new goal is a document, not code.
- The community panel shows **real follower and sub numbers for this broadcast**.

## Non-goals

- **Money:** standing for support, holding unlinked gifts, the offering, its goal and the money panel, and Patreon.
  → build 0b ([giving-slate](../slates/society/giving-slate.md)). Until then they stay absent (*real or absent*).
  0b attaches to the events this build takes in.
- **Viewer marks** (`clip` in the game or in chat), hotspots and standing for harvested clips → go-live § 1.5–6, after
  capital (§ 14).
- **The claim word** → go-live § 9, riding the Twitch extension (watch-slate).
- **Clipper and editor jobs** → go-live § 1.7. That needs a media-production trade, which is its own conversation.
- **The rest of Show night:** the rundown document, `rodney agenda load`, the Stream Deck page and the panic button →
  go-live § 7, the Show night build.
- **Ticker sources beyond the first set** (world news, the press, releases, the build) → go-live § 2.3. Each joins when
  it earns its place by the conversion lens. The press feed is in gazette-slate.
- **Outgoing raids and shoutouts** → parked (go-live).
- **Scaling an alert with the amount** → nowhere, deliberately. One alert per act, the same size: *the act, not the
  amount*.
- **Music** → the owner's own (go-live).
- **Title and category sync** → go-live § 11.

## Placement

- **The verbs and controllers:** the platform pack (`stream` category, under `rodney`).
- **The overlay:** Rodney (`packages/rodney`).
- **Alert presets, ticker presets and goal panels:** the platform pack's content.
- **The relays and linking:** the server backend and the client Settings.

None of it is in-world, so no trade or realm owns it. **A second instance needs no code:**

- a second streamer gets all of it with their own program;
- a new alert look or sound is a preset document;
- a new goal is a panel document;
- a new preset line is a row.

## Collisions

- **The nightly wipe and restores:** **the welcome line, the first-arrival alert and the conversion count fire only on
  an account's first-ever arrival**, never after a wipe or a restore brings a returning player back. (Durable-record
  !778, which re-told arrivals, was stopped on 12-05; nothing re-tells one now, and the wipe ends with the livestream.)
- **build 0b:** both builds want the platform event subscriptions. **This build owns the intake** of every event kind
  above, and 0b hangs standing and the ledger on the same events. Patreon goes with 0b.
- **The `community` panel's goal bar:** it is replaced by goal panels, and community keeps the people.
- **`rodney next`:** it gains the chapter (a time and a log line). Ticking the agenda is unchanged.
- **The Away and Starting Soon scenes:** these are scenes, not ticker lines, and they are unchanged. The ticker's presets
  are *lines* — words only.
- **The lounge's screens** show the show (watch). They are unchanged, and they are where the ticker's *"something you
  can do inside"* lines point.
- **Court day and polls (MR !774):** the verdict line keeps its words. Open court cases and open polls become ticker
  sources.

## The surface

### The command sheet

All are subcommands of `rodney` (one view, one word; the stream's acts under its noun).

| syntax | does |
|---|---|
| `rodney mark [label…]` | marks a clippable moment: a window from **60 s before** the press to **15 s after**, timed in the stream and in the local recording |
| `rodney cut [label…]` | marks something to **remove** from the VOD, with the same window |
| `rodney next` | *(widened)* ticks the agenda item **and** records a chapter (time, log line) named for the item it moves to |
| `rodney log [--last]` | prints the broadcast log: chapters, marks, cuts and signals, each with its VOD and recording time. `--last` prints the previous broadcast's log while off air |
| `rodney ticker` | lists what the crawl is carrying now, and why each line is there |
| `rodney ticker <line…>` | puts your own line on the crawl (the rest of the line, greedy — no quotes needed). It rides every pass until cleared or the broadcast ends |
| `rodney ticker --preset <name>` | puts a preset line on the crawl (`brb`, `soon`, `lounge`, `ending`, …), with the same lifetime as your own line |
| `rodney ticker --clear` | takes your own and preset lines off |
| `rodney alert <kind> [--unlinked]` | plays a **rehearsal** alert of a kind (`sub`, `gift`, `bits`, `raid`, `member`, `superchat`, `arrival`, `verdict`, `tip`), named *Rehearsal* |
| `rodney alert --off` / `rodney alert --on` | holds alerts (they queue) / plays them again. Default **on** |

Settings shows **Link YouTube**, **Link Twitch** and **Link Kick** to **everyone** (Link YouTube was streamers-only). For a
streamer, Link Twitch also asks Twitch for permission to read the channel's followers.

**After the show — the clip tooling** (the owner's machine, run by `/showpost`; not game verbs):

| syntax | does |
|---|---|
| `tools/clips [--recording <file>]` | fetches the last broadcast's log with your control token, finds the night's OBS recording (or the one named), and cuts every **mark** into a rough clip: the window as a horizontal file, plus a 9:16 crop of it as a Short candidate. Writes the **VOD edit list** with every **cut** removed and the chapters |
| `tools/clips --upload` | uploads the clips and the full VOD to YouTube as **private drafts**, with `/showpost`'s titles and descriptions, the VOD carrying its chapters. Nothing publishes |

Doctrine check:

- These are subcommands of the noun, not new verbs, and every fork is an option (R9).
- `alert <kind>` is a target, not a nested subcommand.
- `log` reads, and the rest act.
- Each one is predictable from its view and from `help rodney` (R7).

### How a person gets the verb

⭐ **The app is called Rodney** (the owner, 2026-12-06, in review): `apps install rodney` on a phone you carry, or a
broadcast desk, gives you `rodney` and `program`. The **Broadcast app is renamed Rodney** — one name for the app, the
verb and the overlay. ⭐ **Everything a broadcast keeps is the app's**, held on your line for you only while it is
installed: nobody who has not installed Rodney carries any of it (the owner: *"I hate that we keep piling mixins onto
avatar for basically one player … at least the phone I can opt in and everyone else can ignore all this"*). A stream
still outlives a dead phone (the line is yours, not the phone's); it just cannot be steered until you charge it or
reach a desk. `rodney` also requires a program you run, and the Stream Deck's control token runs these as you.

- Someone without the app has no `rodney`.
- A person with the app and no program is refused by the existing program check.
- The transcript's lines are unchanged; only the app's name in `apps` listings, the store and `help` changes.
- ⭐ **Rulings (the owner, 2026-12-06):** (1) **a broadcast desk only reaches an installed Rodney** — it is where you
  steer when your phone is dead; a person without the app has no `rodney` at a desk either. (2) **`apps uninstall
  rodney` while on air is refused:** *"You're on air — `rodney end` first."* (3) **Uninstalling forgets everything the
  app kept** — your stream state, which program you run, and both tokens (the OBS URL and the Stream Deck stop working
  until you reinstall and `rodney token` again). The program document itself is not the app's and survives.
- **Link Twitch and Link Kick** are in every account's Settings.

### The transcript

```
> rodney mark
Marked 1:12:40 (recording 1:16:05) — the window 1:11:40 to 1:12:55, in "the glass trade".

> rodney mark the kiln cracks
Marked 1:31:02 "the kiln cracks" — 1:30:02 to 1:31:17, in "the glass trade".

> rodney cut
Cut 1:44:10 — 1:43:10 to 1:44:25 comes out of the VOD.

> rodney mark          (OBS is not recording)
Marked 0:20:15 — the window 0:19:15 to 0:20:30. OBS isn't recording, so this mark has no
recording time — the clip will have to come from the stream's own VOD.

> rodney mark          (offline)
You aren't on air — there's nothing to mark.

> rodney next
✓ glass. Chapter 3 at 0:41:12 — "paper".

> rodney log
Tonight's broadcast — The Bobalu Show, started 19:02, live 0:41:12 so far
  stream   recording
  0:00:00  0:03:25  chapter   Starting Soon
  0:04:30  0:07:55  chapter   1 · the week
  0:19:15  0:22:40  mark      (signal: chat ×3)               0:18:15–0:19:30
  0:22:01  0:25:26  chapter   2 · glass
  0:31:02  0:34:27  mark      the kiln cracks                 0:30:02–0:31:17
  0:36:40  0:40:05  mark      (signal: reactions — 41 laughs) 0:35:40–0:36:55
  0:41:12  0:44:37  chapter   3 · paper

> rodney ticker
The crawl now (a line won't come back for 10 minutes):
  arrivals     Welcome, BlueHeron — straight from the stream!
  people       7 people in Saxonberg right now — 3 in the lounge
  work         Market run for Dave's Bar · pays 3z · the job board in the lounge
  court        Court day: case 4 is open — the jury votes inside (poll 7)
  door         panterasbox.com — sign in and you arrive in the lounge
Nothing of yours. `rodney ticker <line>` adds one.

> rodney ticker Free pizza in the lounge until 9
On the crawl every pass until you clear it or the broadcast ends.

> rodney ticker --preset brb
On the crawl: "Back in a few — the lounge is open: panterasbox.com"

> rodney ticker --preset nope
There's no ticker preset "nope". Presets: brb, soon, lounge, ending.

> rodney alert sub --unlinked
Rehearsal: the basic sub alert is queued (Pantera's Box, outline).

> rodney alert --off
Alerts held — they queue until `rodney alert --on`. 0 waiting.
```

### What others see (the overlay)

- **The crawl:**
  - Lines pass in conversion order: people, then things to do inside, with the door line closing every pass.
  - Your own and preset lines lead.
  - A line that has shown doesn't return for **10 minutes**. The only lines allowed to return are the door line and your own and preset lines (`rodney ticker`), which ride every pass until cleared.
  - When nothing fresh is left, the crawl carries less. It never pads with repeats or invented lines.
- **An alert** takes the lower third for its duration (about 6–8 s), then the rotation resumes. The three brands, by
  the act's job (go-live § 3.10):

  | brand | acts | the look | the sound |
  |---|---|---|---|
  | **Saxonberg** (the world) | first arrival, a court verdict | the **seal stamps** onto the lower third; the name in engraved capitals; formal words | government: a verdict gets the **gavel** and one **civic bell**; a first arrival gets the **TPA arrival chime** (they came in by the network) and the bell |
  | **Pantera's Box** (the community) | sub, resub, gift sub, membership | the **hex opens** and the name comes out | government: the **seal stamps** onto a register — a heavy stamp and a short **brass flourish** (*entered on the rolls*); a gift burst stamps once per gift, quickly, then the flourish |
  | money — **Pantera's Box** for platform support, **Saxonberg** for a tip in the game (§ 3.10) | bits, Super Chat, Kick gift, a tip in the game | the hex opens on a **coin** (or the seal stamps on one) | money: **coins into a strongbox** and a **till bell** — one clink per act, never louder for more (*the act, not the amount*) |
  | **Bobalu** (the person) | an incoming raid | the **nameplate** slides out and makes room for the raider's name | the **three-note fanfare**, the show's sonic logo, played in full |

  - **The words, linked:** *"The Capital House records that BlueHeron is entered among the show's subscribers."*
    Deadpan civic pomp (§ 3.11), with the **character's name**.
  - **The words, unlinked:** the mark in outline, the platform name, and *"Link your Twitch at panterasbox.com and the
    realm will know your name."*
  - **The sound, unlinked:** the motif's first note only.
  - **A burst:** gift subs from one gifter inside 10 s play as **one** alert (*"…and 9 more"*).
  - **A follow** never interrupts: it is a crawl line (*"BlueHeron is following — the lounge is open"*, aged like any
    line, a run of follows collapsing into one) and a count on the community panel.
  - **The queue:** alerts play in order and never overlap.
- **Rehearsal alerts** say *Rehearsal* where the name goes.
- **The conversion goal panel:** *"New characters from the stream — December: 12 of 25"*, with a bar.
- **The community panel:** this broadcast's new players, follows and subs.
- **On YouTube, after the show:** the full VOD with chapters from the log, and each mark as a clip — private drafts
  until the owner publishes them.
  `chapter: <item>`.

### Names

- `rodney mark` / `cut` / `log` / `ticker` / `alert`.
- **The broadcast log.**
- **Chapter, mark, cut, signal** (the log's kinds).
- **Ticker presets:** `brb`, `soon`, `lounge`, `ending`.
- **Alert kinds:** `sub`, `gift`, `bits`, `raid`, `member`, `superchat`, `arrival`, `verdict`, `tip`.
- **The conversion goal.**
- **Link Twitch**, **Link Kick**.

None collides with an existing `rodney` or `program` subcommand. `log` is unrelated to `conduct log`, which is another
verb's subcommand.

### Defaults and settings

- **The mark window:** 60 s back and 15 s forward.
- **The ticker:** a 10-minute window; the door line on every pass.
- **Alerts:** on. A burst is 10 s. An alert lasts 6–8 s.
- **The goal:** 25 a month. A goal's target and metric live in its panel document, and changing one is a content edit.
- **Signals:**
  - A **chat** signal is chat at 3× the broadcast's running rate over a minute.
  - A **reaction** signal is a spike of in-game reactions of the same size.
  - A signal is never closer than 2 minutes to another signal or to a human mark.
  - These are grain values: the plan may tune them, and the drive pins them.

### Costs and who may

- **Nothing costs money.**
- **The `rodney` subcommands:** only the streamer, through the app, the desk or the control token. `rodney alert`
  rehearsals are theirs alone.
- **Linking:** any account holder, for their own account.
- **YouTube uploads** need the streamer's Google login to carry upload permission, asked for once, the first time the
  uploader runs. Uploads are **private drafts**; nothing publishes without the owner.
- **The broadcast log** is the streamer's: readable by them and by `/showpost` through them, never public.

### What happens on its own

- **Signals** are written into the broadcast log as marks while the broadcast is live.
- **The ticker** chooses and ages its lines.
- **Platform events** turn into alerts, held while alerts are off.
- **The goal count** rises when a new character first arrives from the stream, and starts again at the turn of the
  calendar month. ⚠ The stream lives in real time (the show is outside the fiction), so its month is the real month.
- **At `rodney end`,** the broadcast log closes, and `--last` reads it afterwards.
- **A mark whose window overlaps a cut** gets no clip: the tooling lists it as skipped, so removed footage never
  rides out in a clip. A cut is widened outward to the nearest keyframe, so nothing inside it survives.
- **An unlinked supporter's platform name** passes the host's chat filter before it goes on screen; a refused name
  drops the alert (the streamer's log notes it).

### The author's surface

- **An alert preset** is one document per alert kind. Each holds its brand, words, sound, animation and duration, in a
  linked and an unlinked form.
- **A ticker preset** is one row with its words.
- **A goal** is a lower-third panel document naming its metric and target. The first metric is *new characters from
  the stream this month*.
- **A sound** is a media asset with its **license and source recorded**.

### The screen

The overlay only. During an alert, the lower third looks like this:

```
┌──────────────────────────────── lower third ────────────────────────────────┐
│   (seal stamps in)   THE CAPITAL HOUSE RECORDS                              │
│        ◉            that BLUEHERON is entered among the show's subscribers  │
├─────────────────────────────────────────────────────────────────────────────┤
│ Welcome, Iffy — straight from the stream!  ·  7 people in Saxonberg — 3 in… │ ← crawl
└─────────────────────────────────────────────────────────────────────────────┘
```

Settings gains two buttons. No other client screen changes.

## Surface decisions

### The sounds — where they come from

**Question:** the owner has no sounds and wants cool ones (§ 3.9 open, § 3.12 leaned).

**Answer:**

- **Two themes** (the owner, 2026-12-05: *"something government themed … or like any monetary exchange if its
  donos"*): **government** for the record-keeping acts — the stamp, the civic bell, the gavel, the brass flourish, the
  TPA chime for an arrival — and **money** for anything given — coins into a strongbox and the till bell. A raid gets the
  three-note fanfare, the show's sonic logo. Follows get no sound (they never interrupt).
- The owner: *"just use whatever you think is cool for now"* — the build picks them; swapping one later is content.
- All of it is **CC0 or royalty-free with no attribution owed**, from:
  - Kenney's audio packs (CC0);
  - the Sonniss GDC game-audio bundles (royalty-free);
  - Freesound filtered to CC0.
- The **fanfare is composed for us**: three notes, varied per brand (low brass for the seal, celesta for the hex, the
  full phrase for the nameplate).
- **No film audio.**
- Each asset's license and source are recorded.

**Reasoning:**

- The VODs are the product (§ 1). Claim-free audio keeps the clips we most want to spread safe on Twitch and YouTube.
- Sounds of places you could go (the TPA chime, the gavel of the court you can sit on) are the conversion lens again.
- Pomp played straight is the joke (§ 3.11).

The owner auditions them in the walk, and swapping one is a content edit.

### Clips — cut from the recording, hosted on YouTube

**Question:** the best way to actually make clips, hosted on YouTube rather than Twitch (the owner, 2026-12-05).

**Answer:**

- **The local OBS recording is the master** — full quality, no platform's compression, and it never expires (Twitch
  VODs do). A mark reads the recording's own time from OBS, which Rodney already drives, so a clip lands on the frame.
- **Marks don't touch Twitch.** No stream markers — the log is the record, and YouTube is where clips live. (This drops
  the new Twitch permission the first draft needed.)
- **The cutting is tooling, not the game:** after the show `tools/clips` cuts every mark's window into a rough clip and
  a vertical Short candidate, and writes the VOD's edit list (cuts removed, chapters). Rough clips save the owner
  scrubbing a two-hour file; Descript stays for the polish.
- **Uploads are private drafts** with `/showpost`'s titles and descriptions — the full VOD with its chapters, every clip.
  The owner reviews and publishes; the tool never publishes.
- A mark made while OBS wasn't recording keeps its stream time, so the clip can come from the stream's own VOD.

**Reasoning:** the VODs are the product (§ 1) and *"no one's going to watch a 2 hour vod"*: the work to save is finding
and trimming, and the moment to save it is the mark. Private drafts keep the owner as the publisher.

### Words and edge cases (closed at planning, 2026-12-05)

The planner found these unworded; each is decided here by the lens named, so the plan maps words it was given.

**`rodney` replies:**

```
> rodney log                 (off air, no --last)
You aren't on air. `rodney log --last` reads your last broadcast.

> rodney log --last          (no broadcast yet)
You haven't broadcast yet — there's no log.

> rodney live                (first time live; the agenda is "the week, glass, paper")
Live. Chapter 1 at 0:04:30 — "the week".

> rodney next                (on the last item)
✓ paper. That was the last item — the agenda is done.

> rodney mark                (Rodney isn't reporting OBS at all)
Marked 0:20:15 — the window 0:19:15 to 0:20:30. Rodney isn't connected to OBS, so this mark has no
recording time — the clip will have to come from the stream's own VOD.

> rodney ticker --clear
Your lines are off the crawl.            (or: You have no lines on the crawl.)

> rodney ticker Free pizza   (off air)
On the crawl from your next broadcast's start until you clear it.

> rodney alert --on
Alerts on — 2 waiting will play now.

> rodney alert sub
Rehearsal: the sub alert is queued (Pantera's Box).

> rodney alert hug
There's no alert "hug". Alerts: sub, gift, bits, raid, member, superchat, arrival, verdict, tip.
```

- **The first chapter** is recorded at `rodney live`, named for the first agenda item; with no agenda it is "Live".
  (Lens 2: the chapter list must be complete without an extra press.)
- **The alert hold** (`--off`) ends at `rodney off`, like a pin. (Grain: a held queue never leaks into the next show.)

**Alert words** — formal, deadpan, the Capital House's voice (§ 3.11). Linked names the **character**; unlinked names
the platform name, the mark in outline, and ends with the door: *"Link your <platform> at panterasbox.com and the realm
will know your name."*

| kind | linked | unlinked |
|---|---|---|
| sub / resub / member | The Capital House records that **BlueHeron** is entered among the show's subscribers. (resub: *…remains on the rolls, month 6.*) | *blueheron_tv* is entered among the show's subscribers. + door |
| gift | The Capital House records that **BlueHeron** has entered **5** names on the rolls. | *blueheron_tv* has entered 5 names on the rolls. + door |
| bits / superchat / Kick gift sub | The Treasury acknowledges a contribution from **BlueHeron**. (one size — no amount shown) | The Treasury acknowledges a contribution from *blueheron_tv*. + door |
| tip | The Treasury acknowledges a contribution from **Iffy**, in the realm's own coin — **Iffy** being the character who tipped, as the room saw them. | — (always a character) |
| raid | The Capital House receives a delegation from **<channel>**, **42** strong. | the same words — a raid names its **channel**, which is public; no door |
| arrival | The Capital House welcomes **Iffy**, arrived from the stream. | — (always a character) |
| verdict | the verdict line as the court words it | — |

- **The tip alert fires** when a player `tip`s the streamer's character while the streamer is on air. (Lens 3b: the
  in-game act is the one we most want watchers to see.) It names the **character who tipped**, never the account's
  Compact character (owner, 2026-12-06: an alt is never linked to its account on stream).
- **Kick gift** means **gifted subs** (the `gift` kind). Kick's own gifted currency is money → build 0b.
- **The raid's count** is the raid's viewer number, the one amount shown: it is the delegation's size, not money.

**Crawl lines:**

- **Follows:** *"BlueHeron is following — the lounge is open: panterasbox.com"* (linked: the character; unlinked: the
  platform name). A run inside one pass collapses: *"BlueHeron and 4 others are following — …"*.
- **An open poll:** *"Poll 7 is open: «Best trade so far?» — vote inside the game."*

**Clips — the VOD uploads with the cuts applied.** A cut is *"something on screen that should not be"* (§ 1.2), so it
never leaves the owner's machine, even as a private draft; the chapters are on the cut timeline. (Lens 4: the cut is a
removal, and a removal that uploads is not one.)

**Link YouTube for everyone** — so a YouTube member can be linked and get the full alert, like Twitch and Kick. (Lens 2:
one rule for every platform, § 3.1.)

**The welcome is once per account** — the Compact character is one per account, so a person's first-ever arrival is
the account's. A second character on the same account is not welcomed or counted again.

### Event intake is this build's

Alerts cannot be driven without events, so the build whose drive exercises intake owns it (scope by verification). 0b
adds money to the same events.

### The chapter button joins this build

It is the same log and the same `/showpost` input as `mark`. Splitting them would pay the verification
twice.

### The count is characters, not arrivals

The goal counts **new characters whose first-ever arrival came from the stream**: one per account (the Compact
character), never a re-told arrival.

### The act, not the amount

Every alert is the same size whatever the amount. The project's standing value decides it, so the § 3.7 lean is now
ruled.

## Lens pass

1. **Pedagogy** — *invariant:* none of this exercises a Discipline, which is correct for the non-diegetic shell. The
   lesson it teaches is the world's own: the ticker shows what the world offers and the alerts show the realm keeping
   its records. Nothing is invented (*real or absent*).
2. **Expression** — *grain:* an alert look, a sound, a ticker preset or a goal is a document or row, so a second
   streamer or a new look needs no code. The bespoke case (a show's own alert) is a new preset.
3a. **Immersion** — the overlay is outside the fiction and says so. Its words borrow the Capital House's voice
   deliberately and never claim something happened in the world that didn't.
3b. **Participation** — the whole build is about the door: watchers become players. Watchers' own marks are deferred
   to after capital. *Can the polity do something we didn't want?* Not yet, because only the streamer acts.
4. **Values** — *invariant:* the act, not the amount; no line invented; the broadcast log private to the streamer. The
   ticker shows **counts, never names**, for who is in the lounge (presence on stream is not consent). A named welcome
   is the one exception, as shipped. *Grain:* window lengths and thresholds.
5. **Continuity** — the same in every epoch: the stream is the shell's, not the world's.
6. **Economy** — it produces attention and arrivals, consumes the owner's two hours a week, and costs nothing in
   zorkmids. The demand was there first: there are no viewers, so the clips carry the show. Money is 0b's.
7. **Governance** — it judges no person. A moderator's tools are unchanged. An alert name comes from a linked
   account's own character, and chat moderation already covers what the overlay shows of chat.

## The drive

Every step is `instant` unless marked otherwise. Platform events and Twitch's API are **staged**: a test identity
injects a signed platform notification, a stand-in OBS reports the recording time, and a stand-in YouTube API records
uploads. Everything else is `player`.

### Blocking drive

1. *(player)* The streamer runs `rodney start in 1m`, then `rodney live`. The broadcast log opens with a Starting Soon
   chapter.
2. *(player)* `rodney mark` → the reply names the stream time, the recording time and the window.
3. *(player)* `rodney mark the kiln cracks` and `rodney cut` → both appear in the log with their labels and windows,
   and their recording times.
4. *(staged)* With OBS not recording, `rodney mark` → recorded with stream time only, and the reply says why.
5. *(player)* `rodney agenda glass, paper` then `rodney next` → glass ticked, and a chapter "paper" in the log.
6. *(staged)* A chat burst at 3× the running rate is injected → a `signal: chat` mark appears in `rodney log`. A
   reaction spike from players in the lounge (`react`) → a `signal: reactions` mark.
7. *(player)* `rodney ticker` lists the crawl's lines with their sources: the people line and the door line, an open job
   from the job board, and a court case after a case is opened.
8. *(player)* A new player enrolls arriving from the stream → the crawl carries the welcome, and **the conversion goal
   panel reads one higher**.
9. *(short)* The crawl runs for 11 minutes of real time with no new sources → no line other than the door line repeats
   inside 10 minutes, and the crawl shortens rather than pads.
10. *(player)* `rodney ticker "Free pizza in the lounge"`, then `--preset brb`, then `--clear` → each shows on, then
    leaves, the crawl. An unknown preset is refused with the list.
11. *(staged)* An unlinked Twitch sub, then a linked Twitch sub → a basic Pantera's Box alert with the door words,
    then a full alert naming the **character**. Three follows → one crawl line, no alert, the community panel +3.
12. *(staged)* Eight gift subs from one gifter inside 10 s, and a raid → one collapsed gift alert (*"…and 7 more"*), then
    the Bobalu raid alert, in order and never overlapping. A YouTube membership and a Kick sub play too.
13. *(player)* `rodney alert --off`, then an event arrives → nothing plays and one alert is waiting. `--on` → it plays.
    `rodney alert verdict` plays a *Rehearsal* Saxonberg alert.
14. *(player)* A player who signed in with Google opens Settings → **Link Twitch** is there. Linking it makes their next
    Twitch event (staged) a full alert.
15. *(staged)* After a server **restart**:
    - `rodney log` still holds every entry;
    - the goal panel shows the same count;
    - a returning player's arrival after the restart gives **no** welcome and **no** count.
16. *(player)* `rodney end` → the log closes. `rodney log --last` reads it.
17. *(staged)* `tools/clips --recording <a short test recording>` → one horizontal and one 9:16 clip per mark, each
    the mark's window; the VOD edit list drops the cut and lists the chapters. `/showpost` ranks the cut list: human
    marks first, then signals.
18. *(staged)* `tools/clips --upload` against the stand-in YouTube API → every clip and the VOD uploaded **private**,
    the VOD's description carrying the chapters; nothing public.

**Light:** no new places. **The walk:** steps 1–3, 7–8, 10–13 in a browser on the real overlay, where the owner
auditions the sounds.

### Soak drive

1. *(span — real time)* The month turns at midnight on the last day: the conversion goal starts again at zero for the
   new month, and last month's count is kept. **Its staged twin** is in the blocking drive's restart step, with the
   month date set.
2. *(span)* A full two-hour broadcast with real chat: the signal thresholds are judged by how many signals fire.
   Signal tuning is a grain value, recorded and never blocking.

## Acceptance criteria

- At the end of a show, `rodney log --last` lists every chapter, mark, cut and signal with VOD and recording times. The
  clip tooling cuts each mark from the local recording, and the clips and the full VOD with chapters land on YouTube as
  private drafts.
- Given the log, `/showpost` produces a ranked cut list with human marks first.
- Watching the overlay for 10 minutes, no crawl line repeats except the door line, and every line names something real.
- `rodney ticker "<line>"` puts the line on the crawl within one pass.
- Each supported platform event plays one alert in its brand:
  - **linked** events name the character;
  - **unlinked** events carry the door;
  - bursts collapse;
  - alerts never overlap;
  - alerts held with `--off` play on `--on`.
- An account that signed in with Google can link Twitch and Kick from Settings.
- The conversion goal panel shows the real number of new characters from the stream this month, and survives a
  restart. A returning player's re-told arrival neither welcomes nor counts.
- Every sound that ships has its license and source recorded, and none is film audio.

## Cross-references

- [go-live-slate](../slates/platform/go-live-slate.md): § 1, § 2, § 3, § 7.3, § 8a, the build list, and *Reuse ledger
  for the broadcast*.
- [broadcast-ready-slate](../slates/platform/broadcast-ready-slate.md): § Alerts and the deferred seams.
- [giving-slate](../slates/society/giving-slate.md): build 0b, the money side of the same events.
- [livestream.md](../subsystems/livestream.md), [streaming.md](../subsystems/streaming.md),
  [media.md](../subsystems/media.md) (asset provenance), [court.md](../subsystems/court.md),
  [votes.md](../subsystems/votes.md).
- [shows/README](../shows/README.md) (the chapter command) and the `/showpost` skill.
- In flight: data-and-backups (`design/2026-12-05-data-and-backups`); the nightly wipe is unchanged and temporary.
