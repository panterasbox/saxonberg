# Go-live slate — what the owner needs to stream from their own platform

> **Maturity:** designed · 2026-12-03 (each topic graded where it is designed; § 6 Court + § 12 Polls built in MR !774 → [court.md](../../subsystems/court.md), [votes.md](../../subsystems/votes.md))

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
- **Moderation** — the go-live list shipped (MR !755, [moderation.md](../../subsystems/moderation.md)); the rest is designed in [moderation-slate](../society/moderation-slate.md).
- **The MCP** — designed ([game-mcp-slate](./game-mcp-slate.md)), blocked on personal access tokens.

## The topics, in the order we design them

| # | topic | priority (the owner) | owns it / designed in | state |
|---|---|---|---|---|
| 1 | **Clips and VODs** — marking clippable moments live, the cut list, audience help later | ⭐ critical — *"this is actually really important"* | here; [shows/README](../../shows/README.md) chapter command | built — the broadcast, MR !791 ([livestream.md](../../subsystems/livestream.md)); viewer marks + hotspots (§ 1.5–6) left |
| 2 | **Ticker content** — fresh, varied, never the same lines on repeat; arbitrary lines; presets | ⭐ critical — *"any and all ticker content"* | here; broadcast-ready-slate | built — MR !791; more sources (§ 2.3) left |
| 3 | **Alerts** — platform + game events, sounds, the interrupt; Streamlabs assets | for go-live | here; broadcast-ready-slate § Alerts | built — MR !791 (sounds synthesized; real CC0 recordings to audition) |
| 4 | **Moderation go-live + automod** — the four tools, and an automod system that includes the slur filter | for go-live | moderation-slate § 19, § 25 | ✅ shipped MR !755 |
| 5 | **Hiring mods** — review applications, follow-up, hire, onboard, fire | for go-live | moderation-slate § 25c–g | ✅ SHIPPED (MR !766) — ads, applications, the Moderators' Guild, the constable and show-moderator seats (show-moderator deleted by build/standing, !890 — constables moderate the stream) → [employment.md](../../subsystems/employment.md) |
| 6 | **Court** — the owner as sole judge and clerk: docket, summons, court-day overlay, verdict | for go-live | moderation-slate § 14a | ✅ BUILT (MR !774) — the case filed in the act (`--propose`), plead/contest/decide by the jury pool, lapse, reversal rates, Court Day + the verdict line; `conduct appeal` retired ([court.md](../../subsystems/court.md)) |
| 7 | **The night before** — the rundown into the game, the chapter button, the MCP as the prep agent's hands | for go-live | shows/README; game-mcp-slate | to design |
| 8 | **Donations and goals** — the goal bar fed by the offering; the money panel on the real feed | for go-live | giving-slate (build 0b) | designed |
| 9 | **Giving back** — a show purse, rewards for being in the game, a standing reserve (held) | for go-live | here; standing-mint-slate Open 4 | to design |
| 10 | **Go-live notifications** (Discord, socials) | soon after go-live | here | to design |
| 11 | **Title and category sync** to Twitch / YouTube from `program` | soon after go-live | here | to design |
| 12 | **Polls** (also court day's advisory jury) | soon after go-live | here | ✅ BUILT (MR !774) — one vote substrate (`Vote`/`Ballot`, secret or public) for the show, the jury and the legislature later; `poll ask` host-only until votes become a Subject surface ([votes.md](../../subsystems/votes.md)) |
| — | **Raids and shoutouts** | later — *"raiding without any viewers is pointless"* | — | parked |
| — | **Music** | not ours — *"I'll deal with the music on my end"* | — | out |

## Stale docs found by the survey

- ✅ [banking.md](../../subsystems/banking.md) described `reserve mint` — fixed 2026-11-29 (`reserve override` and
  `treasury appropriate` replaced it).
- Rodney's README says `stream token` (now `rodney token`) — fixed 2026-11-29.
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
6. ⭐ **A viewer's mark earns consumer standing only when the clip is harvested** (⚠ *2026-11-29: consumer standing waits for capital — § 14; the harvest is recorded as an act now*) — the owner: *"oh yes consumer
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
8. ⭐ **The animations reinforce the brands** — the owner: *"the animations themselves should reinforce the brand(s).
   which 3 and how I'm not sure yet."* Presumably the three names — **Saxonberg** (the platform), **Pantera's Box**
   (the community), **Bobalu** (the founder and the show). Which brand rides which alert, and how: **open**.
9. **The audio — open.** The owner's old Streamlabs set was **Mystery Men** quotes matched to each event (the film is
   where the *Bobalu Smallberries* tagline comes from, the mad scientist's line); *"I dont love the old streamlabs audio
   but I dont have anything better thats on brand."* Considerations for the deep dive:
   - ⚠ **The VODs are the product** (§ 1), and film audio in a VOD or a clip invites copyright claims on Twitch and
     YouTube — the clips we most want to spread are the ones most at risk.
   - **Alternatives:** a short **sonic logo** (a three-note motif, varied per event) · **diegetic sounds from the
     world** — Dave's bar bell, the tip jar's clink, the TPA gate's chime, Stew's aevex start-up jingle — so an alert
     sounds like a place you could go (the conversion lens again) · the homage kept in the **owner's own voice**.

10. ⭐ **The brands by job** (2026-11-29, **[DECIDED — the owner: *"these are all fine"*]**) — Rodney's *three brands,
    three jobs* (the show, the studio, the person) carried into alerts: an alert wears the brand whose job the act is.
    - **Saxonberg** (the world) — a first arrival, a tip in the game, a world first, an election, a court verdict: the
      **seal stamps** onto the lower third, the name in engraved capitals.
    - **Pantera's Box** (the community) — a follow, a sub, a gift sub, an alpha-standing gift: the **hex opens** (a box —
      something comes out: the name, the founding-supporter mark).
    - **Bobalu** (the person) — a raid, a shoutout, a show-purse payout, a claim-word winner: the **nameplate** slides
      out and makes room for the other name beside it.
    - Linked: the full motion and the character's name. Unlinked: the mark in outline and *link your account*.
11. ⭐ **Deadpan civic pomp** — solemn visuals from the design system (seals, engraved Spectral, the flag rule, red
    only for the alert state) and formal words on purpose: *"The Capital House records that BlueHeron is entered on the
    rolls of founding supporters."* The solemnity is the joke — Mystery Men's own mode.
12. **[LEAN]** **The audio plays the pomp straight** — a bell, a gavel, a stamp, a three-note fanfare, and the world's own
    sounds (Dave's bell, the TPA chime); comic lines in the owner's own voice are an option later; no film audio.

## 4. Moderation go-live, and automod (2026-11-29) **[DESIGNING]**

The ten go-live items are [moderation-slate § 19](../society/moderation-slate.md) (with the host's slur filter, § 25);
nothing is built.

1. **Automod is one system of automatic checks, and each is a hold or a flag — never a sentence** (§ 14a: the
   executive holds, the court decides):
   - **the host's slur filter** — refuses with a plain reason; repeats surfaced to a constable (designed, § 25);
   - **spam and flood** — one person's repeats or bursts slowed, a hold that ends itself;
   - **the circuit breaker** — a spike in messages or new accounts slows a channel while someone looks (§ 19
     deferred it);
   - **new-account limits** — the first hour or so: no links, a slower rate (**[LEAN]**, open — it touches the
     newcomers we want);
   - **LLM triage** — flags into the queue with the context assembled; never acts (designed, § 25).
2. **Its rules are data at two tiers:** the host's floor (the slur list) is the operator's; anything wider is the
   Compact's (§ 18, the word list).
3. **External chat passes the host's filter before it reaches the overlay** (lens 3a: the overlay is the host's
   broadcast); the carrier's own automod still runs on its side.
4. ⭐ **Moderators steer and override it** — the owner: *"whatever the automod is, the real moderators need to be able
   to steer or otherwise override it."* A moderator can **release** a flagged or held line, **lift** an automod hold,
   **end** a slow mode, **tune** a check's thresholds within the bounds the rules set, and mark a **false positive** so
   the check learns from it. Every override is a recorded act like any other moderation — in the log, reviewable.
   The one thing a moderator cannot change is the host's slur list (the operator's floor).
5. **[LEAN — open]** Past the slur list, automod **flags** rather than hides — a machine hiding speech is censorship by
   default, and with no moderators yet a hidden line waits on the operator.

6. ⭐ **Emote-only mode — a way to moderate someone without silencing them** (2026-11-29, the owner: *"one lever I
   never saw you mention anywhere in this session is an emote only mode. it has to be a little fancier than just a flag
   given our emote framework but it's another way to moderate someone without banning them"*). Designed already in
   [emotes-slate § Moderation](../engine/emotes-slate.md) and now on the go-live list:
   - **The guarantee is structural, not a word list.** A per-actor, per-channel **expression policy** at its strict level
     admits only emote slots that carry no user text — author grammar, resolved entity names, and a closed **`enum`**
     manner vocabulary — and refuses every **`free`** slot: `say` and `tell`, free-form `emote`, a catalog emote's
     free adverb. Every byte that reaches another player came from authored grammar, a curated list or a name. The
     `enum` slot kind (dropped when emotes shipped, because moderation was deferred) is revived for it.
   - **It is the lightest hold** (§ 14a's *lightest measure that stops the harm*) — **lighter than a mute**: the person
     can still wave, laugh and point. Lens 2: an option on the existing verb rather than a fifth tool —
     **`mute <who> --emote-only`**, with the same targeting, scope (one channel, one place, the realm) and durations
     that end themselves.
   - **Channel-wide too** — the circuit breaker (item 1) may drop a channel into emote-only instead of slow mode while
     someone looks, as Twitch's emote-only chat does.
   - **The leak it leaves is names** — a slur as a pet's or a character's name surfaces through an entity slot; the
     host's filter on every name (§ 25) closes it.
   - **Needs:** the expression-policy gate every expression verb consults, the `enum` slot kind, and an authored manner
     vocabulary.
   - **The manner vocabulary:** the agent drafts about thirty common manners (happily, sadly, warmly, nervously…) for the
     owner to edit (the owner: *"your lean is fine"*).
7. ✅ **The leans in this section, § 1, § 3 and § 9 accepted** (the owner, 2026-11-29: *"yeah"*): automod flags rather
   than hides past the slur list · new-account limits for the first hour · a few clip marks per viewer per show · alerts
   the same size whatever the amount · the show purse pays giveaways, small (about 5–10z — the door, not the prize).

8. ⭐ **The channels at launch** (2026-12-03, the owner):
   - **Gossip is minted before go-live** — *"that's the main chat for the game until things fracture due to volume."*
     Help stays the channel for questions.
   - ✅ **The Saxonberg Post owns both standing channels** — `post:gossip` and `post:help` (the owner, 2026-12-03: *"yes
     to both"*; *"I'm biased towards private control all things equal"*).
   - ⭐ **Making a channel makes you its moderator** — the owner: *"if you make your own chat channel then you bear
     the responsibility of moderation."*
   - ⭐ **Players do not make channels at launch** — *"I dunno if we want to let anyone mint their own chat channels
     immediately I'd rather develop a culture of self moderation first."* Today anyone can `chat make`; the gate is a
     go-live item. When and to whom it opens: open.
   - ⭐ **Channels are pathed by their owner — `owner:name`** (the owner, 2026-12-03: *"owner prefix, colon
     separator"*). The path says whose rules apply and who moderates — `post:gossip`, a player's later `iffy:raid-night`
     — with the wiki's `namespace:slug` separator, one convention for *a thing in an owner's space*. `chat list` and
     every posted line show the full path.
   - ⭐ **A bare word is an explicit alias, never a resolution** — the owner: *"I'd prefer any bare words be explicit
     aliases rather than try to decide for the user."* `chat gossip hi` works only because an alias says `gossip` means
     `post:gossip`; nothing picks a channel for you by a partial name. **[LEAN]** The standing channels ship **default
     player aliases** (`gossip`, `help`), removable — the precedent of a view's `defaultAliases:`.

## 5. Hiring moderators (2026-11-29) **[DECIDED — the owner: *"your recommendations here are fine"*]**

Built on [moderation-slate § 25c–g](../society/moderation-slate.md) (the form, the private filing, the group badge,
deputizing into a body, the ladder, the placement exam).

1. **`applications`** on the owner's desk — each applicant with the roles ticked, the date, a **status** (new · talking
   · offered · appointed · declined) and a **private note**, the follow-up thread. Follow-ups go on the shipped
   calendar ("follow up Thursday").
2. **Follow-up is a DM** — no automated reminders; light on process.
3. **Hire, one act** — appoint into the *moderators* group, deputize into the chosen body (the Constabulary, the Post,
   or Bobalu Smallberries Productions for the show), and the placement exam sets the starting rung (§ 5a).
4. **Onboarding** — the exam; an **onboarding doc** (the conduct code, the four tools, *they report, they don't punish*
   in practice, where to hand a case on); **probation of one month** (about four court days), ending at a calendar
   review where the owner confirms or lets them go.
5. **Firing, one act** — undeputize and remove the badge, with a **private reason**; their past actions stay in the
   public log, reviewable. No appeal of a firing — it is employment, the owner's call; they keep everything else they
   have as a player.
6. **A declined applicant may reapply after a month.**

### 5a. ⭐ The placement exam — small, multiple choice, arranged to place (2026-11-29) **[DECIDED — the owner]**

> ⛔ **Deferred 2026-12-04 — not at go-live.** The owner: *"we're going to skip the exam for now, we'll build it when we
> start to online the university content."* At go-live a person places a new moderator (moderation-slate § 25e — *the
> assessment is the promotion*). The design below stands for the university build; the handbook
> (`moderators-guild:handbook`) is written to be its open book.

The owner: *"we don't want something that's a burden to take. we have no exam support of any kind right now and we'll
want a basic multiple choice at least. the main thing the exam needs to test is just a basic understanding of the
platform, the CLI and the basics of just getting around the game and then more specifically how to use the moderation
tools … there might be a few questions specific to the 4 specific moderation jobs too just to see if there's one they'd
be better suited to … this is a placement exam and an initial assessment so its content needs to be arranged as such."*

1. ⚠ **Revises § 25f item 6** (*built when the university arrives*): the exam is **needed for go-live**, because it
   places the first hires. Its issuer until the university exists is the hiring body.
2. **Small** — about **20 multiple-choice questions, about 15 minutes, open book** (lens 1: finding the answer in
   `help` is itself the competence being tested).
3. **Three parts, arranged to place, not to pass:**

   | part | tests | about | output |
   |---|---|---|---|
   | **A · getting around** | the platform, the CLI (`verb target`, `help`, quoting), moving, looking, talking (`say`, `tell`, channels) | 6 | the floor — can they work the place at all |
   | **B · the moderation tools** | the four tools, hold vs sentence, `report`, targeting a line, durations that end themselves, appeals never back to you | 8 | the **band** — items ordered by rung, so how far in they answer right places them (up to band 2) |
   | **C · which job** | two per job — the Post, the Constabulary, the Compact's floor, the show's chat — a *best first step* scenario each | 8 | a **fit hint**, never pass or fail |

4. **The output is a placement, not a score** — a strengths map per part, the initial band (0–2, § 25f's ceiling),
   and the fit hint; optional to present (transcripts are private unless presented).
5. **Situational judgment as plain multiple choice for now** — *pick the best first step* rather than ranking
   responses (§ 25f's format), to keep it light; ranking can come later.
6. **The first edition is written before there are moderators** — drafted with the owner (§ 25f's *moderators write
   it, as labor* takes over once there are some).
7. **What it needs that does not ship:** an **exam** as a document (each item: stem, options, answer, part, rung, job),
   taken through the shipped prompt choice substrate, the result filed as a private document; and the **`moderation`
   Discipline** the band is a band of (named unplaced earlier).

## 6. Court — the owner as sole judge and clerk, asynchronous by default (2026-11-29) **[DECIDED — the owner]**

Built on [moderation-slate § 14a](../society/moderation-slate.md) (holds vs sentences, holds that expire, pleas, the
advisory jury, always public, reversal rates in the log).

1. ⭐ **Cases are resolved asynchronously** — the owner: *"I kinda want most court cases at this point to be resolved
   asynchronously. sync trials need to be designed and I'd wait until we have real civic and criminal courts that's
   not just me running everything."* **Live trials are deferred** to the real courts.
2. **The docket — `cases`** — each case with its hold, the rule cited, the evidence (the logged lines and their
   surroundings), the proposed sentence and a status (open · plea offered · pleaded · contested · decided · lapsed),
   sorted by when each hold lapses so nothing expires unseen.
3. **The clerk's work is automatic** — on filing, the accused gets a notice (the rule, the evidence, the proposed
   sentence) and one act to **accept** (the plea) or **contest**. ⭐ **Contesting files a written statement** — the
   accused's side, in their own words, on the record. A no-show is judged on the record.
4. **The judge decides on the record, on or off stream** — the owner: *"yes."* A case that plainly should not wait is
   settled when the judge gets to it.
5. **The verdict, one act** — `case decide <id> uphold | lift | vary <sentence>`: the hold becomes the sentence or is
   lifted, the record is written, the verdict goes to the ticker by handle, and a lift or a change counts against the
   moderator's reversal rate.
6. **The advisory jury is linked accounts only** — the owner: *"linked only."* A vote needs a Saxonberg account (a
   reason to make one — the conversion lens). Its vote is recorded as advice. Needs polls (§ 12).
7. **Court Day on the stream becomes a reading, not a trial** — the rotating slot shows contested cases, their
   statements and the jury's advice, and the judge's decisions; no live testimony.
8. **Lapsing is automatic** — a hold past its backstop with no decision lapses, and that is logged too.

## 7. The night before (2026-11-29) **[DECIDED — the owner, and lens 2 where marked]**

1. **The rundown is an in-game document** (a `rundown` document) — its segments each with a title, three cue beats,
   the lower-third text, the chapter title and its assets; `/showprep` writes it, and the repo's `docs/shows/DATE.md`
   stays as the record. **Public** (the owner: *"sure"*) — the segments, titles and lower-third text; the cue beats
   and case cards are prep notes and stay the host's.
2. **`rodney agenda load <date>`** fills the agenda, the lower-third chapter titles and the asset list from it — the
   rundown *is* the run of show.
3. **The chapter button is `rodney next`, widened** (lens 2: one verb per act) — it also logs the timestamp, updates
   the lower third, drops a Twitch stream marker and appends to the chapter log, which `/showpost` turns into YouTube
   chapters.
4. **The MCP is the prep agent's hands** — the rundown, ticker presets and panel text written into the game through
   it. Order by dependency: **personal access tokens → the MCP → prep through it**; until then the rundown lands by the
   ordinary document path.
5. **The assets live in the in-game media store** (the owner: *"whatever works"*) — versioned with everything else,
   written through the MCP; Rodney reads them from there.
6. **A show-night Stream Deck page** — mark and cut (§ 1), next, away and back, three or four ticker presets, and the
   **panic button** (standby, hide chat, mute at once).
7. **The whiteboard comes later** — the owner: *"later."*

## 8. ⭐⭐ Alpha capital standing — minted from day one (2026-11-29) **[DECIDED — the owner: *"the terms on the standing thing are fine"*]**

The owner: *"I wanna start minting capital standing right away to get the floor running and everything associated with
it. it's the first standing award I can actually be confident about because its plain dollar for standing conversion
there's no qualitative judgement to make. that said, I don't know if I can guarantee that the capital standing you earn
now will retain its voting strength past the beta and into a real 1.0 go live with a ratified constitution. I suspect
we'll want to purge everything when that happens but I can't say for sure. I definitely wouldn't want to rule it out.
So you figure out the way we can mint capital standing under terms people will accept."*

⚠ **This reopens [giving-slate](../society/giving-slate.md)'s 11-08 ruling** (*no offering until incorporation; no
promise that pre-offering gifts count later*). The proposal reconciles it rather than overturning it: the 11-08 worry was
a **backdoor offering** — a promise about the future with no entity behind it. Alpha standing makes **no promise about
Ratification at all**, so it is not an offering; the offering proper still waits for incorporation.

### The terms

1. ⭐ **Promise only what we can keep.** Three things are certain and are promised; one is not and is said not to be:
   - **Your gift is recorded permanently** — who gave, how much (at net), when, on which broadcast.
   - **It counts now** — alpha capital standing votes on the Capital House floor until ratification, the first election
     included.
   - **You keep the credit forever** — a permanent **founding supporter** mark in your chronicle (a deed, not a vote),
     which no reset touches.
   - **Whether it counts after Ratification is decided at ratification** — possibly in full, possibly discounted, possibly not
     at all. *"Not at all"* is said plainly, up front.
2. ⭐ **A reset is a weight, never a deletion** (lens 5 decided: standing is derived on read). Every alpha mint is
   stamped with its **era** (`alpha`). At Ratification the ratifying body sets the era's weight — 1, a fraction, or 0 — and every
   reading re-derives; nothing is rewritten, and the history the founding mark rests on survives any choice. So *"purge
   everything"* is one number, and so is *"keep it"*.
3. **The conversion is plain** — dollars at net (after the platform's cut) to capital standing at **one posted rate**
   for the alpha, no discovered price, no pools: the simplest honest version of *plain dollar for standing*. ⚠ The
   offering's two pools and rate locks are post-incorporation machinery; a rate lock in alpha would be a promise
   past Ratification, which is exactly what is not being made.
4. **Only during a live broadcast** (the 2026-11-29 ruling carries): off-air money is income and mints nothing.
5. **The concave curve per patron per month still applies** — a big giver earns meaningfully less than proportionally,
   so one wallet cannot buy the floor.
6. **The founder majority holds** (matched-plus-one, held to Ratification) — so alpha standing gives a real voice and a real vote,
   and cannot take the platform.
7. **Linked accounts only** — unlinked support is held until linked (giving-slate), and counts for the broadcast it was
   given in.
8. **Said everywhere in the same words** — the terms page, the alert, the ticker line and every ledger line: *"Alpha
   capital standing. It votes now. It may not count after Ratification — that is decided at Ratification. Your gift and your
   founding-supporter mark are permanent."* A term that is not posted does not exist.
9. **The terms say it plainly — no lawyer for the alpha** (the owner, 2026-12-11; replaces *"confirm the terms with a
   lawyer"*). The posted terms state that alpha standing **is not property; cannot be transferred or sold; gives no
   claim on revenue, profit or equity; may be reset or reweighted at ratification; is refundable only on the
   platform's own terms; and never converts into equity or any security** — the owner: *"if we ever got over the
   hurdles to become a real security, we wouldn't be doing that with any of the existing standing we'd IPO like anyone
   else. so this beta even if we had a future on real capital markets is inert either way."* Nothing anywhere — the
   stream, the site, a post — promises future equity. The worst case weighed: a securities claim needs an expectation
   of profit, which these statements remove; a reset invites chargebacks and complaints, not a case; a Twitch action
   is a ban. ⚠ A lawyer IS required the day standing becomes transferable or is tied to equity — a separate offering.

### What it needs

The capital faucet (build 0b) with the **era stamp** on every mint, the **founding supporter** chronicle deed, the
posted terms page, and the floor it votes on. It moves build 0b's own trigger from *incorporation* to *the first live
broadcast*.

## 9. Giving back (2026-11-29) **[DESIGNING]**

- **Zorkmids and standing are what people want** — the owner: *"it really depends on where demand is which we know
  standing and zorkmids are always in demand."* Goods and other prizes follow demand later.
- **A show purse** — Bobalu Smallberries Productions' account; winners are paid from it, so a giveaway is not new money.
- **The claim word — kept in the slate, not necessarily built.** A word flashed on the ticker during the show, typed at a
  lounge screen inside the game (`claim <word>`) for a small prize from the purse — a reason to come in *now*. The
  owner: *"flashing a word of the day or something on the ticker is an easy hook so I'm not against it"* — but
  ⭐ **the better door makes the claim for you**: *"I would want our proposed twitch extension or other things that take
  you into the game to hopefully make the claim for you"* ([watch-slate](../client/watch-slate.md)'s Twitch
  extension). So the claim rides with whatever carries a watcher in, and typing it is the fallback.
- **A consumer-standing reserve** — held (standing-mint-slate Open 4).

### 8a. The goal bar (2026-11-29) **[DECIDED — the owner]**

- **A conversion goal at launch** — the owner: *"conversion goal is good"* — new Saxonberg characters from the stream
  this month (*"12 of 25"*), counted from first arrivals (shipped).
- ⭐ **Goal bars are lower-third panels** — the owner: *"we can have different goal bars that rotate through like
  anything else in the lower third."* Each goal is a panel document in the rotation (a conversion goal, the alpha
  standing given this broadcast, the offering's pool once round 1 opens, a dev milestone), so goals rotate like the
  rest and a new goal needs no code. Every goal is *real or absent*.

## 10. Go-live notifications (2026-11-29) **[DECIDED — the owner]**

1. **`rodney live` posts the announcement to Discord and X** — the owner: *"discord and X."* Discord by webhook, X
   through its API; nothing else wired.
2. **Worded from the rundown** — the program's title and the cold open's hook; a schedule post the day before from
   `program schedule`.
3. **It carries the door** — the owner: *"yes"* — a second line under the hook: *"…and watch from inside the game at
   panterasbox.com."*
4. **No end-of-show post** — the owner: *"no thats just spam."*

## 11. Title and category sync (2026-11-29) **[DECIDED — the owner]**

1. **`program retitle` pushes the title and category to Twitch, YouTube and Kick** in one act.
2. **The title follows the segment** — the owner: *"yes"* — `rodney next` retitles (*"Saxonberg — The Fork: should
   robots feel pain?"*), a show setting that can be switched off.
3. **Every title leads with the brand** — *"Saxonberg — …"* (the owner: *"yes"*).
4. **Category: Software and Game Development** — the owner: *"eventually if I build a regular audience we'll probably
   move to Just Chatting. there's more browsers … but you can only compete at a certain baseline of viewership so S&GD is
   a better onramp."* The category is a program setting, so the move is one change when the audience is there.

## 12. Polls (2026-11-29) **[DECIDED — the owner: *"your recommendations are fine"*]** — on the go-live path, because the jury needs them

1. **One in-game `poll "<question>" <options…>`**; **linked accounts vote** (the jury's rule, § 6); shown on the overlay
   and recorded. Unlinked chat sees the poll with a *link to vote* line.
2. **Tallies live for ordinary polls, hidden until close for the jury** — live counts make people pile onto the leader,
   harmless for a tagline, harmful for a verdict.
3. **A secret ballot** — nobody sees who voted for what, the host included; only totals are recorded.
4. **Who starts one:** the host, and show moderators while clocked on.

## 13. The Twitch extension — the door inside the player (2026-11-29) **[DECIDED — the owner: *"your recommendations are fine"*]**

[watch-slate](../client/watch-slate.md)'s Twitch extension (a clickable overlay or panel inside the Twitch player, live
state pushed to every viewer) is the door that would **make the claim for you** (§ 9), carry polls and the jury, and
link an account in one click. YouTube degrades to native polls, Kick to chat.

- **Soon after go-live** — go-live needs account linking to work on panterasbox.com; the extension makes that path one
  click shorter rather than opening a new one.
- ⚠ **Start Twitch's extension review early** — it takes days to weeks, so it is not the thing that is late.

## 14. ⭐ Capital first, consumer after — and the floor goes live with it (2026-11-29) **[DECIDED — the owner]**

The owner: *"I'd like to get consumer standing flowing too but capital comes first and once we know it works well then
we can move onto consumer. right now most consumer standing is minted through tropes because they imply morality. we'd
need to reconcile the stream related events with that."*

1. **Capital standing goes live first** (§ 8) — and with it **the floor** it votes on: one floor of bills, per-house
   tallies with Speaker certification, the bill veto (*the founder cannot veto a bill they took a position on*), and
   the first election, the Speaker of the Capital House ([separation-of-powers-slate § 7q](../society/separation-of-powers-slate.md)).
   All designed, none built — added to the build list. Standing that cannot vote is a number.
2. **Consumer standing waits until capital is shown to work** — so § 1's harvested clip and moderation-slate § 25a's
   civilian moderation **mint nothing yet**.
3. ⭐ **The reconciliation to do when consumer opens:** consumer standing comes through **tropes** — the first
   prescriptive unit, in the optional moral pack, because *"they imply morality"* ([tropes-slate](../engine/tropes-slate.md)).
   So a stream event earns consumer standing the same way any act does: it is **an act with a beat**, and a trope in
   `morality-commons` reads it as positive engagement — never a direct grant from the stream code. Each stream event
   (a harvested clip, a moderator's shift, a tip, a jury vote) needs its beat named then. ⚠ One to settle then: a
   harvested clip is also **authorship** (the provenance ledger — the labor plane), so whether it is consumer or labor
   is part of that conversation.
4. ⭐ **The first election waits for a working polity, and the owner judges when** — the owner: *"it's very hard to say
   right now. it depends on how engaged people are so how quickly capital flows in and how many people but also like how
   engaged they are to reach some critical mass of engagement to have a working polity. without that the floor is just
   theater."* So no N and X now: the owner sets the trigger by hand and posts it publicly when it is set.
   **What to watch** (a small read the owner can look at, generated from the record): capital in per broadcast, linked
   members, ⭐ **poll turnout** (§ 12 — the one engagement signal that exists before the floor does), and members who
   come back week over week. Numbers can become law once the floor exists to pass them.

## Reuse ledger for the broadcast (2026-12-05)

For the plan of the broadcast requirements (retired with the build, MR !791; last at `2e37e9b92e`). Every row is one the plan must
account for.

| the build needs | already doing it | reuse or generalize |
|---|---|---|
| the crawl's lines | `StreamEventEnvelope` (`new-player`, `verdict`) over `BroadcastFeed`; Rodney's crawl in `LowerThird.tsx` | generalize — the crawl's lines become one chosen, aged set; the two kinds become sources |
| a repeat window | `PressBoard` (`press.tickerWindow`, pins, expiry) — the in-game news ticker | look before inventing: the same shape (a window, pinned lines) |
| alerts on the overlay | broadcast-ready's deferred *fourth envelope kind, same socket*; the rotation's `pin` | reuse the feed; the interrupt is a pin that ends by itself |
| alert / ticker presets | `lower-third-panel` document kind + standby reasons as rows | a document kind beside it, not code |
| goal panels | `lower-third-panel` + its closed `when` vocabulary; the dead goal bar in `panels.tsx` | reuse; one new `when` and renderer, the goal bar moved out of community |
| platform events | `TwitchClient.createSubscription` (any EventSub type), `TwitchRelayReader`, `KickWebhookRoutes`, `YoutubeRelayReader` (the chat poll carries memberships + Super Chat) | generalize the relays from chat to support events; 0b consumes the same intake |
| linked or not | the relay's `external-linked` speaker resolution; `/auth/{twitch,kick}/link` | reuse; Settings buttons only |
| marker permission | the Twitch reauth allowlist (`AuthRoutes`) | add `channel:manage:broadcast` to it |
| chat-rate signal | `StreamLogic`'s 5-min chat window per streamer | reuse; record spikes instead of discarding |
| reaction signal | `reaction-delta` on the feed | reuse |
| the broadcast log | the program document / the stream on the body (`BroadcastMixin`), the document store | the plan decides; persisted, survives restart |
| chapters | `rodney next` (`RodneyNextController`) | widen, never a second verb |
| conversion count | `Events.PlayerFirstArrival` + `arrivedFrom` (session only) | persist the fact at the first-ever arrival |
| sounds | `MediaAsset` provenance ([media.md](../../subsystems/media.md)) | reuse — license + source per asset |

## Roundup — where the go-live list stands (2026-12-11)

The owner, 2026-12-11: *"we're closing in on the last parts of the go live track … a round up of what we have left
and see if there's anything else we need."* Status of each group in the build list below, then what the list is missing.

### The list, by group

| group | state |
|---|---|
| Moderation go-live (build 0) | ✅ MR !755 |
| Staffing | ✅ MR !766 |
| Court | ✅ MR !774 (polls with it) |
| The broadcast | ✅ MR !791 — viewer marks and hotspots (§ 1.5–6) and more ticker sources (§ 2.3) left |
| Data, backups and capacity | archive ✅ MR !799; the bench, the budget and the archive copy in flight (MR !817, build-2); **the hosting decision** waits on the bench's numbers; **the restore drill** not yet passed |
| Capital faucet (build 0b) | in flight (MR !822, build-4) — ships **off**; the first `standing post fund` waits on the archive, a passed drill and the lawyer |
| The floor | in flight (build-1, plan written 12-10) |
| First-hour gaps | `score` and the TPA's words in flight (MR !821, build-3); the alpha terms page ships in !822 (`?terms`). **Not in either:** the Link Twitch / Kick button in Settings (the faucet keys gifts on linked identities, so a Google sign-in cannot be credited without it), the starter phone posting on arrival, the arrival sign to Gate A |
| The TPA's words | in flight (MR !821) |
| Jurisdictions' moderation seats | Constabulary ✅; the Post, the show's crew and the floor's deputies unbuilt |
| The launch prison | unbuilt (prison-slate § 6a); after Court, so unblocked |
| Show night | unbuilt (§ 7) |
| The MCP | unbuilt; blocked on personal access tokens (game-mcp-slate) |
| Soon after / Later | unchanged |

### Missing from the list (found 2026-12-11)

Each is a gap to decide, not a decision.

1. ~~**The lawyer's read**~~ — **decided 2026-12-11: no lawyer for the alpha.** § 8 item 9 now names the statements
   the posted terms carry instead; the first `standing post fund` waits on those, not a read. ⚠ The terms draft in the
   capital-faucet build (MR !822) must carry them, *never converts into equity or any security* included.
2. **A published privacy policy and terms of use, and a minimum age** — **decided 2026-12-11: 13 and over** (the
   owner: *"13+ is fine"*). An age question at sign-up, before any account or character is made; under 13 is refused
   and nothing is kept. The terms of use state the minimum; the privacy policy says what is kept, for how long and who
   reads it (privacy-slate § 5 and § 5a are its source). Owed: the age question (code — a build), and both documents
   drafted and published on the front page before the Twitch launch.
3. **Build 0c — capital for the demo** — **decided 2026-12-11: on the path, before the launch** (the owner: *"we should
   build this I think we have time to fit it in"*). Its design is [capital-allocation-slate](../society/capital-allocation-slate.md):
   PM bounties (§ 1), the time deposit at the Governor's rate and the escrowed raise (§ 4), the law and its offices
   (§ 5), the pipeline, insurance and where it is seen (§ 5a–c). Three items stay open for its requirements (§ 7: the
   opening rate and terms, what a raise's plan must state and its deadline, selling shares before a venture trades);
   its received law is written when it ships, code-first. It follows the money audit (gap 5), which fixes #209 first.
4. **Which world is live at launch** — **decided 2026-12-11: the lounge, Dave's Bar, and a very small Market Street**
   (the owner: *"just the lounge and the bar and then we're gonna have a very small 'market street' area with some shops
   and banking on it for the bar. no other content really just the lounge/bar and some of their economic inputs"*).
   - **Terminus, Hinkley Hills and the rest are not public and not online.** Most of what is there moves to **the test
     harness pack**; the university and its surrounding city start over from a clean slate later. The owner: *"terminus
     and hinkley and all that other shit is not public or even online really."*
   - **Later, in this order of interest:** onboarding in the university, and the bar's economic backend built out
     further — *"probably will include a return to terminus"*. The Saxonberg capital (demand-slate § 6b ‖) is not on
     the launch path.
   - ⚠ Consequences for the list above: the first-hour build's Terminus pieces (the ticket window, Gate A, the arrival
     sign) are not launch-facing; a launch build is owed that ships the small Market Street and moves the rest into the
     test harness (a pack move — a build agent's); demand-slate § 6b's build 2 shrinks to that street.
   - **The TPA terminal takes you to Market Street** (the owner) — so the TPA and its words ARE in the launch world: a
     gate by the lounge and bar, and one on the street.
   - **The runner job at launch is wanted, not required** — the owner: *"it'd be cool to have the runner job up for
     launch but it's not necessary. but testing out the job market is something we need done by players and you gotta
     start somewhere."* The bar's run (§ 6b build 3) and the homepage line (build 4) are stretch goals for launch, and
     the first real test of the job market by players when they come.
5. **Money before money is real** — **decided 2026-12-11: a money audit build before launch, ahead of 0c** (the owner:
   *"I'm gonna want to go over every zorkmid with a finetooth comb before we launch to prevent leaks. we've been loosey
   goosey with it till now but once players start participating in an economy we can't do that anymore. better to find
   stuff now than later"*). Money moves on launch night regardless of 0c — wages, tips, drinks. The audit:
   - **every path a zorkmid takes** — each mint (the perpetual, `reserve override`, `treasury appropriate`, the
     window), each burn, each transfer and settlement — named, and each checked against the conservation chokepoint;
   - **a standing conservation check** — money in existence equals mints less burns, checked on a schedule and loud
     when it drifts, so a leak is found the day it starts;
   - the open money issues fixed in it: **#209** (concurrent updates lost; the perpetual's day-one over-mint), #193 (a
     wage lost silently at clock-off), #229 (royalty legs read in minor units).
6. **A first-visit pass** — **decided 2026-12-11: all of it gets fixed; bundle for efficiency** (the owner). Bundled as
   **the launch walk**, one sweep build late on the path, once the launch world stands: a walk of the whole launch
   world from sign-up (the age question) through the lounge, the bar, the TPA and Market Street, fixing what it finds,
   starting with #158 (re-login answers 500), #184 (`dm <name>` binds nobody), #181 (a directed emote misses a contact
   elsewhere) and #235 (the arrival walk is stale). #185 and #176 are moot with Terminus offline.
7. **The soak backlog** — **decided 2026-12-11: soak is continuous, not a launch gate** (the owner: *"the soak process
   is supposed to just be this continuous thing that's always checking and fixing things and I don't expect that
   process to stop once we're live. it just works whenever the box is quiet and orchestrates the builders when its
   not"*). Its findings are fixed as they come; a fix is proved by a short staged test and confirmed by the lane's next
   rerun, never by holding a merge for a long run. Issues in content going offline close with the test-harness move.
   Two are on the launch path because they hit every live night, with the data-and-capacity work: **#211** (a world
   grows from ~0.8 GB to ~9 GB and stalls the event loop) and **#197** (the shutdown save outlasts its grace — a
   restart could lose state).
8. **The constitution's comment route** — **decided 2026-12-11: the game's forum, never Discord** (the owner: *"I have a
   Discord but I'm trying to get all business done in the engine as much as possible. it's the only way we'll figure
   out if it works or not"*). One Subject for the constitution (it ships: `compact-law`'s `subjects/constitution.yaml`);
   a sub-subject per article later. The public page now opens with *Argue it in the game* and the route
   (`forum The Constitution`). **Forums are in the launch world**, and ⚠ **the client's forum design is owed a fresh
   look** before launch — the owner: *"we're gonna need to take a look at the client design for all this stuff again."*
9. **The launch date** — **decided 2026-12-11** (the owner, tentative): **small unadvertised streams in January** to
   work out the kinks, then **the community launch after the Super Bowl** (mid-February 2027), when the first Reddit
   post goes out — *"that's when we'll really start trying to build our community."* The show's slot: **Saturdays
   10am–12pm Pacific.** So the path above must stand by the first unadvertised stream in January for the shakeout,
   and everything a newcomer meets (the launch world, the age question, the terms and policy, the forum, the launch
   walk) by early February. The faucet's gating chain is now hosting → a passed drill → the terms carrying § 8 item 9's
   statements → the first `standing post fund`.

### ⭐⭐ The build list — the top 10 (2026-12-13) **[DECIDED — the owner: *"yeah this is a good list. put it somewhere, I'm gonna try to work off it this next week after we hit the weekly reset"*]**

The owner's working list from the weekly reset on. It folds everything the owner named — the standing builds after the floor,
finishing the bar and the lounge, client changes, a basic lineage for char gen, the species and CMS work, images generated through
the real pipeline (*"being able to show not tell is better"*), forums and chat, the front page's demand line, real calendar events —
into the existing queue, **bundled into ten builds**. The two dates still frame it: the **January soft open** (money that cannot
break, a box that updates without dropping anyone) and the **public push after the Super Bowl** (what strangers test).

⭐⭐ **Keys before the public push** — the owner: *"I wanna do anything on this list, or anything that affects keys we use for
long-term recognition."* Anything that changes a key long-lived records point at — a path move, a rename, a re-key — **lands before
the public push**; after it, every such change is a migration of players' data. The key-moving items, wherever they ride: every
path move from the path audit ([api-normalization-slate](../tech-debt/api-normalization-slate.md) § *The path audit* — all eight
designed), **#247** (authorship keyed on the person), the **species binomial renames** (#3), the **personhood flag** — `sentient` splits into the `Sentience` and `Personhood` capabilities (the species decomposition, with #3), and descriptor banks as a document kind.

⭐ **The path audit on the alpha roadmap** — every candidate, where it rides, and its state (the owner, 2026-12-16: *"I wanna make
sure this is on our alpha roadmap"*; [api-normalization-slate](../tech-debt/api-normalization-slate.md) § *The path audit*):

| candidate | rides | state |
|---|---|---|
| forum subjects, boards and channels | the floor | ✅ **built** (merged 2026-12-14) |
| office holders — the Compact's Speakers; offices under any body | the paths build | ✅ **built** (MR !905) |
| settings by path — legal parameters | the paths build | ✅ **built** (MR !905; a locality's own enactment left) |
| votes under what asked them | the paths build | ✅ **built** (MR !905) |
| the wiki by path, guild namespaces | the paths build | ✅ **built** (MR !905) |
| groups by path | the paths build | ✅ **built** (MR !905) |
| court cases under the court's path | the paths build | ✅ **built** (MR !905) |
| gigs under their board | the paths build | ✅ **built** (MR !905) |
| hires under their organization | the paths build | ✅ **built** (MR !905) |
| descriptor banks as a document kind · the blueprints cache deleted | the paths build | ✅ **built** (MR !905) |

**Right after the floor merges (small):** **office holders by path** — the Compact's Speakers onto its body as the Guild Master
did, offices under any body (§ *The path audit* — *Office holders by path*; the half the floor left out of scope) · the small
paths: **descriptor banks become a document kind**, **the blueprints cache is deleted**.

**In flight, before any of these:** build-1 — **the floor** (!857) · build-2 — **the one clock** · build-4 — **alpha places** (!870,
Market Street and Saxonberg) · build-3 — **the money audit**, planned, parked until the weekly reset.

| # | build | what's in it | why here |
|---|---|---|---|
| 1 | **The money audit** | the census is DONE (money-integrity-slate § Pass 1): the worklist is the **`money-audit`** issues — #269–#279 plus #209, #193, #191 — then passes 2–3 (the gates, the conservation property test) and the standing conservation check (Roundup gap 5). ⚠ #269 (null-account TPA fares from the lounge) and #271 (death duplicates coin) are launch-world criticals | planned; money has to be trustworthy before anyone holds it |
| 2 | **Live ops** — ✅ **BUILT** in build/live-ops (MR !904) → [live-ops.md](../../subsystems/live-ops.md): the box follows master (bounded dependent reload, merges in order, holds), `reboot` and `update`, the countdown and the save that finishes, the maintenance page, sessions kept across a reboot, the version on every surface, CI building the client and a Friday image, the weekly notes from the ledger; #46, #47, #255, #281 fixed, #197 the trend. What it left: [releases-slate](./releases-slate.md) § *Left by the live-ops build* | deploy by hot reload; the graceful restart (countdown, a shutdown save that finishes); the version in the game; the weekly notes document ([releases-slate](./releases-slate.md) § 4–5); #46, #47, #197, #255 | the box must update without dropping people before the January streams |
| 3 | **The first ten minutes** — ⚠ **split 2026-12-23**: the front door (the age question, terms and privacy) rides #9 (build-3); the new char-gen design, the launch roster and lineage wait on the cultures build (build-2) | the front door — the age question (#261), the terms and privacy links, the **Link Twitch / Kick** buttons, the starter phone posting on arrival · **the new char-gen design** · **the launch roster** — 8 playable, the half species retired, troll playable, dragonborn NPC-only, rows for lizardfolk, catfolk, centaur and the construct, the six missing sizes, the binomial renames ([species-slate](../world/species-slate.md) § *The roster*) · the starting outfit to match the portraits (jeans, canvas high-tops, a work shirt — [image-provenance-slate](./image-provenance-slate.md) § 7) · ⭐ **the species decomposition** — `Species` decomposed into capabilities as materials were (`Sentience`, `Personhood`, `Temperament`, the senses, `Sleep`, `Handling`, `Production`, `Habitat`, `Binding`; species-slate § *The species decomposition*) · **species identification** — field marks, the two ways of knowing — familiarity and the natural-history Discipline — what you know by sight (species-slate § *Identifying a creature*) · ⭐ **the image genealogy's data half** — `MediaAsset` gains depicts, the structured recipe and its parent; the subject-facts read on the thing; the `{ key, depicts }` projection; recipes backfilled for the shipped portraits (species-slate § *Model the image data now, build the pipeline later* — the owner, 2026-12-13, via build-1) · ⚠ **char-gen's lineage is out** (parents, household, gallery) — the owner: *"we're not doing lineage yet"*; **what you know by sight stays** — species identification, familiarity and the Discipline, above (the owner: *"that was also part of the species work … there's a discipline element to that too"*) · **hiring records under their organization** (`<org>/hires/<n>` — the path audit, the small ones) | the owner's client changes and species work are one experience: a stranger's arrival |
| 4 | **The bar and the lounge, finished** | lounge finishing — the cushioned floor, the restroom downstairs, the undershirt, the Steward tidying, the ticket agencies, **#301** (never `move()` a Mobile) · **the cellar** with the spring and **Pilot** the lambret · **Dave's room** behind the office ([daves-bar-slate](../world/daves-bar-slate.md)) · the bar's demand trace ([demand-slate](../society/demand-slate.md) § 6b) · the bar's things wired to their images · **gigs under their board** — the runner jobs at `<board>/gigs/<n>`, the board's pen setting its rules (the path audit, the small ones) | the reference venue — every room teaches something |
| 5 | **Images in the engine** — ✅ **BUILT** (MR !903, merged 2026-12-19) | **the pipeline** — commission and approve, the provider key, the media store, pen rows, the CMS's image card and set, the label shown ([image-provenance-slate](./image-provenance-slate.md) §§ 1–12) — over the data half #3 lays down (species-slate § *Model the image data now, build the pipeline later*) — **then the alpha's images regenerated through it** | *show, don't tell* on AI, done through the real thing |
| 6 | **The MCP** — ✅ **BUILT** (MR !886, merged 2026-12-16) | token auth on both doors; scoped tokens (`write:source` on a wizard's own, `illustrate` for the PM's seat); the five tools ([game-mcp-slate](./game-mcp-slate.md) § 3b) | the owner drives routine work — image commissions included — against prod |
| 7 | **Standing — Make and Play** — ✅ **SHIPPED** in build/standing (MR !890, 2026-12-17) → [standing-ledger.md](../../subsystems/standing-ledger.md): Make by draw and pledged awards, Play by milestones and Schedule C with debt, receipts and the award log, the law made live, account links, the probe (code bound to law, in part — despite the *Out* below), counts cited from law with the double majority, recusal and delegation, the four roles' powers, the lapse, the rebalance, Pantera's Box Lounge. ⚠ **Not built by it, carried:** settings by path and #247 (both added to this row by a master merge after the plan) | the labor record ([labor-standing-slate](../society/labor-standing-slate.md) § 9c) + the consumer trope schedule — debt, milestones, receipts ([standing-mint-slate](../society/standing-mint-slate.md) Part 14) · *Keeping the Peace*; the chamber by who you work for ([moderation-slate](../society/moderation-slate.md) § 25a′). ⚠ **Out (2026-12-16):** binding code to law (`@law`, verification, shares from blame) — its own build, after worked examples; the backtest — with the schedule's first amendment; the thanks beat — #8. ⭐ **In (2026-12-16):** the lounge is renamed **Pantera's Box Lounge** (positioning.md § Part 0a), and its pack `saxonberg-lounge` → **`panterasbox-lounge`** (a key — before the public push; the path `/world/lounge` stays) · ⭐ **the zorkmid rebalance** — every authored amount (all whole zorkmids) balanced against the bar's anchors (daves-bar-slate § *Prices*) · ⭐ **settings by path** — legal parameters only, inherited, a child only tightens: each chamber's bounds and tuning live at its path ([legal-code-slate](../society/legal-code-slate.md) § *Settings by path*) · ⭐ **#247** — authorship keyed on the person, not the lineage path (every player shares one today, so no credit reaches anyone) | right after the floor, as the owner said |
| 8 | **Forums and chat** | the forum editor, rich content, subjects by path, the reach classes for moderation ([forums-full-slate](./forums-full-slate.md)); chat's share ([chat-slate](../engine/chat-slate.md)) · ⭐ **by path:** **votes** under what asked them (forums-full § 7 — subjects, boards and channels already shipped with the floor), **the wiki** and guild namespaces ([wiki-slate](./wiki-slate.md)), **groups** — a guild's roll under the guild ([grouping.md](../../subsystems/grouping.md), built by paths !905) · ⭐ **Help read by the helped** (moved from #7, 2026-12-16): emotes to a channel's members, the `thank` emote writing a durable asserted beat, *Answering the Question* on the consumer schedule ([standing-mint-slate](../society/standing-mint-slate.md) Part 14, *the thanks beat*) | where the Compact deliberates and strangers land |
| 9 | **The front page and the calendars** — 🔨 **IN BUILD** (build-3, `build/front-page`, 2026-12-23): ***"Front door + front page + public calendar"***. The owner: *"the page will show what it shows. I'm happy as long as its honest"*, so it does not wait for the bar. **In:** the page (Make, Fund, Play each under its house) · the age question (#261), terms and privacy pages · the Compact's books (Fund's running costs against support; an unclaimed Capital standing total) · Play: Dave's Bar's open orders (the bar staged able to serve, a few lines below par) · moderation roles paid, the rate negotiable · weekly notes, each with its own public page · elections derived onto their body's calendar (only the Speakers reach the page, one undated row until a vote is dated) · calendar follow and unfollow, default follows · every floor deadline to real time · sign-in in a popup. **Out:** char-gen, the species roster, the outfit (cultures); the bar's demand trace (#4); the stream still. [front-page-requirements](../../requirements/front-page-requirements.md) | the demand line and the homepage's other bands ([front-page-slate](../client/front-page-slate.md), demand-slate § 6) · ⭐ **the public calendar** — elections derived onto their body's calendar; **civic deadlines in real time** (the floor's windows move to wall time); `calendar follow`, everyone following the Compact's and the show's by default; the show's weekly entry set by the owner ([personal-calendar-slate](../engine/personal-calendar-slate.md) § *The public calendar*) | the demand line follows #4's trace |
| 10 | **Consequences — the prison, waste and restrooms** | the basic cell block, intake, the 7-day cell hold, release ([prison-slate](../society/prison-slate.md) § 0) · real bodies, the lounge's reclaimer, the Tidewater's sewer ([sanitation-and-pollution-slate](../trades/sanitation-and-pollution-slate.md) §§ 1a–1c, [bathroom-slate](../world/bathroom-slate.md)) · **court cases under the court's path** (`<court>/cases/<n>` — [courts-slate](../society/courts-slate.md) § *Courts by path*) | what strangers will test after the Super Bowl |

**Just outside the ten** (swap freely): **show night** (the rundown, the chapter button, the Stream Deck page — wanted for the
January shows) · **0c, capital for the demo** (bounties, the time deposit, the escrowed raise —
[capital-allocation-slate](../society/capital-allocation-slate.md)) · screens and C-PAN · account links beyond GitLab
· the handle audit (logic on Ideas you find — the path audit is **in** the list, below) · the Bun runtime · ~~**mixin order**~~ and ~~**the API docs bridge**~~ — ✅ shipped with the alpha CMS build (2026-12-22: `lint:mixin-order` at 0, mixin pages, composition pages, one reading card → [mixins.md](../../subsystems/mixins.md), [wiki.md](../../subsystems/wiki.md)); naming the repeated sets as bases stays on [mixin-order-slate](../tech-debt/mixin-order-slate.md) · ⭐ **the launch walk**, always last.

#### The launch-world fold's break list (#290, 2026-12-11) — fixed by the build list's #4 and #3

The fold left these live rows pointing at folded content. The owner accepted them as breaks, and fixing them is go-live
work — the bar's and lounge's rows with **#4**, the new-player rows (`bornWithNodes`) with **#3**. Tracked in **#290**; the full table, with what each one does in the running live world, is in the
fold's plan (§ The break list). The live world boots with no crash, and every command in the lounge and the bar
answers honestly.

1. **The bar's 37 supply lines** go to the counting-house distributor, so the bar does not restock.
2. **The lounge terminal's route** goes to Terminus's arrival terminal, so the board lists no departure.
3. **`fasttravel.bornWithNodes`** is now test-only, so a new player is born with no nodes.
4. **The Moderators' Guild** (named by the constabulary row and two charters) is absent, so its seats are vacant.
5. **The show's business** is absent. Its destination: renamed **Pantera's Box Studios**, on Saxonberg's B Street
   ([saxonberg-city-slate § 8k](../world/saxonberg-city-slate.md) item 6).
6. **The Terminus Charter** stays law while its city is offline.
7. **The four Terminus ships and their register** have no government or harbor.
8. **The reserve's two Terminus counters** do not exist.
9. **Trade venue rows** with no venue:
   - the haulage depot and carrier;
   - the textiles bale store;
   - the smelting die;
   - the diving tide almanac;
   - the generic spike pit.
10. **`hinkley-hills.lotCap`** is a residence setting for an absent development.
11. **The `beast` wiki page** links to newbie-wilds places.
12. **Help and example lines** name Terminus places, the guild and Hinkley Hills:
    - the `title`, `government`, `map` and `house` views;
    - the `title` refusal.

**The owner's own, not builds:** a test run of the governance in the client once the floor merges (bills, the counts, Speaker
elections, the Govern screen) · the NPCs' final names before alpha · the constitution's one clarification (*a chamber's measure is
part of its method*) · the Twitch and Kick keys on the live box (#65) · the Discord icon · registering the trademarks.

### The phases — alpha, beta, Ratification (2026-12-11) **[DECIDED — the owner]**

The owner: *"I dont even really think we're ready to call this a beta. It's an alpha if it's anything. We've never
exposed this to real traffic."* **The launch is the alpha**, and "beta capital standing" is **alpha capital standing**
everywhere (the owner: *"yes rename it to alpha everywhere"*).

- **Alpha** — the launch: the lounge and the bar, capital standing from stream support, moderation and the courts,
  bounties. Content is the team's own; outside contributions are not taken yet — imagining and sketching content is
  welcome as play. ⭐ **Alpha's content is the bar and whatever it needs to run economically** (the owner, 2026-12-11:
  *"alpha remains the bar and the minimal amount of content we want to make to support it economically (which could be
  quite a bit of content if we allow it to be)"*) — the small Market Street first, and the bar's economic backend may
  grow it.
- **Beta** — when someone outside the team can build real content: **a few quest types buildable with no code** (a
  monster hunt is the owner's bar), **a contribution path through the game's permissions with credit**, and that credit
  becoming **labor standing**, so the labor chamber has something to measure. Beta is when developers are told *go ahead
  and build*. ⭐ **Beta's content goal: publishing Terminus and the Eternal University** (the owner, 2026-12-11) — the
  city and the university, rebuilt from the clean slate the launch-world move leaves (Roundup gap 4).
- **Ratification** (it was "1.0"; date versions have no 1.0 — the owner, 2026-12-11) — after beta: ratifying needs the chambers real. The constitution takes force, and standing
  earned before it is reweighted (the alpha terms).
- **Releases** — see [releases-slate](./releases-slate.md): the destination is a game always running and always being
  debugged; for the alpha, one box following master by hot reload, a weekly summary every Friday published in the game,
  versions `YYYY.WW`, the phase shown beside the version.

## The go-live build list (2026-11-29)

What this slate puts on the path, grouped for builds; the order slots into
[demand-slate § 6b](../society/demand-slate.md) beside builds 0 and 0b:

| group | contents | sections |
|---|---|---|
| **Moderation go-live** (build 0) | the four tools, targeting, durations, the record and log, `report`, appeals, personal mute and block, the relay, the conduct code, **automod** with moderator overrides, **emote-only mode** (the expression-policy gate, the `enum` slot), **flagged material hidden until a moderator opens it** (moderation-slate § 25, protecting moderators' heads — the handbook promises it) | § 4; moderation-slate § 19 |
| **Staffing** | `applications`, hire / onboard / fire, probation on the calendar; a person places each hire (the placement exam is deferred to the university, § 5a) | § 5, § 5a |
| **Court** | the `cases` docket, the automatic clerk, written statements, `case decide`, lapsing, **polls** for the jury | § 6, § 12 |
| **The floor** | one floor of bills, per-house tallies with Speaker certification, the veto rule, the first election (the Speaker of the Capital House) | § 14; separation-of-powers § 7q |
| **The launch prison** (after Court) | ⭐ imprisonment instead of a ban for an invested character — the owner, 2026-11-29: *"bans are for people without any game time invested so in the short term bans are fine for 99% of cases. but as the game ages we may want imprisonment instead of a ban with some implied rehab to be done there at some point"*. The basic shape is [prison-slate § 6a](../society/prison-slate.md): custody on the spot, the elastic cell block that is never full, the direct move to intake, release at the gate; a sentence, so it waits for the Court docket. ⚠ The custody summons needs the third-party-teleport doctrine (mana-economy-design-pack Part 11a). Rehabilitation content stays its own conversation (moderation-slate § 16c) | moderation-slate § 8, § 16; prison-slate § 6a |
| **Jurisdictions' moderation seats** (2026-12-03) | every go-live jurisdiction staffed from the Moderators' Guild, each with its **own policy as data** (which acts its seats may take — report only, hold, or more — over the house rules' floor): the **Constabulary** (shipped), **the Saxonberg Post** (`post:gossip`, `post:help`), **the show's crew** (Bobalu Smallberries Productions, stream chat), **the floor's deputies** (with the floor); channels pathed `owner:name` | § 4 item 8; moderation-slate § 25a–g; `guide:keeping-the-peace` |
| ⭐⭐ **Data, backups and capacity** (before build 0b — the owner, 2026-12-05: a must-have) | in order: **the bench** (the bot crowd through the lounge, bar and market — KB per player-hour, ops per player-second, the player count at each wall); **hosting** (the database next to the box — Atlas in its region, Flex, or self-hosted, decided from the bench); **the archive** (full nightly encrypted copies, the Archivist, `archive` / `archive log`, restore and drill — salvaged from MR !778). Build 0b's first live mint waits on hosting, the archive and a passed drill. ✅ The archive shipped (!799); the bench, the budget and `archive copy` (!817). The database is already in the box's region, so hosting is the tier the live bench calls for; ✅ the first drill passed and the live bench ran (2026-12-11, `ops/bench/2026-12-12.md`). **Next: db-performance-slate § 8, audience-shaped writes** (74 % of round trips scale with listeners); Flex is decided but deferred until after it. Integrity (ledger chains) and carry-over (close and reopen) come later | [data-and-backups-slate](./data-and-backups-slate.md) |
| **Capital faucet** (build 0b) | **alpha capital standing** — era-stamped mints during broadcasts, the founding-supporter deed, the posted terms page; the platform event subscriptions it needs | § 8; giving-slate |
| **The broadcast** | `rodney mark`/`cut`, signals, the ranked cut list; the ticker by conversion, `rodney ticker`, presets; alerts by link tier (presets, the interrupt, the queue); goal panels; the money and community panels on the real feed | § 1, § 2, § 3, § 8a |
| ~~**The TPA's words**~~ ✅ first-hour !821 | `tpa` (the board, with each stop's fare and whether you can go) and `tpa register`; arriving **on a ticket** registers the stop (tickets shipped too); bare `register` retires | fast-travel-slate § *The TPA's words* |
| **First-hour gaps** (found writing the guide, 2026-12-03) — ✅ `score` and `score [who]` shipped in first-hour !821 (`profile` retired outright, no alias — owner 12-10: no legacy in pre-alpha); **still open: the rest of the row** | ⭐ **`score` at a glance** — the owner: *"a score command that new players can use to see their character at a glance … starting with the basics just so the player has some reference point."* `score` ships as an identity card + a standing digest; the **card stays in the default** (the owner) and the default **adds** the glance: **Body** (the felt-word body line), **Carrying** (a short summary, not `inventory`), **Money** (on hand · in the bank), **Work** (the seats held), the header naming *your Compact character*; more views later as **options** (`score --body` …), never more verbs · ⭐ **`score [who]` — one verb for reading a character, disclosure by relationship** (the owner, 2026-12-03: *"keep score"*): `score` / `score me` → everything (the card, the glance, the digest); `score iffy` → Iffy's public card (what they disclose); `score <npc>` → the public card, **or everything if you hold the extent it is in** (the author's testing case — authorial authority is what grants access). **`profile` folds into `score`** (one act, two verbs today), kept a few months as a removable default alias. `who` stays the online list ·**a Link Twitch (and Kick) button in Settings** — today only YouTube has one, so a Google sign-in cannot link Twitch, which alerts (§ 3) and alpha standing (§ 8) both need · **the alpha terms published** where a player can read them (the front page, the stream's panels) — today they are a repo doc only · the starter phone able to post on arrival (`chat` needs a phone ready, on, with Messages — to confirm live) · a sign at the city's arrival terminal pointing to Gate A | `guide:new-here` … `guide:you-and-your-character` |
| **Show night** | the `rundown` document, `rodney agenda load`, `rodney next` as the chapter button, assets in the media store, the Stream Deck page and panic button | § 7 |
| **The MCP** | personal access tokens → the MCP → prep through it | § 7; game-mcp-slate |
| **Soon after** | notifications, title sync, (polls if not already), the Twitch extension | § 10, § 11, § 13 |
| **Later** | the whiteboard, raids, clipper and editor jobs (a media trade), live trials, a consumer-standing reserve | § 1, § 6, § 7, § 9 |
