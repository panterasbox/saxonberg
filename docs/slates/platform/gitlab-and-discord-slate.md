# GitLab and Discord slate — announcing what went live, and who is live

> **Status: UNBUILT** — designed at high level 2026-10-24 with the owner. What ships:
> [press](../../subsystems/press.md) — an organization publishes a *release* (a code change, an
> operator decision, downtime, an announcement), carried on the in-game news ticker and
> readable on the start screen; [streaming](../../subsystems/streaming.md) — live detection on
> Twitch (its event feed), YouTube (polling) and Kick (inbound webhooks). Designed elsewhere:
> the live changelog through press ([distribution](./distribution-and-hosting-slate.md) § 8);
> stream state per streamer ([broadcast-ready](./broadcast-ready-slate.md)); GitLab as an
> optional integration ([gitlab-and-packs](./gitlab-and-packs-slate.md) § 6). **Discord: nothing
> exists.**
> **Left:** the one pipeline (the game's release first, mirrored out) · Discord channel webhooks
> · merged against live · the deploy-time "what went live" read · what counts as big · the two
> notes the sweep writes · stream alerts from platform detection, one edited message per stream
> · streamer opt-in · secrets and per-realm adapters · ⭐ the go-live embed linking to Saxonberg
> (official embedded players, the choice offered) · a Discord bot with one-way role sync from groups
> · the bot's extras (bridge, slash commands, events, notifications)
> **Size:** a build

## 0. The ask **[DECIDED — the owner]**

*"We'll wanna integrate with GitLab for issue tracking and other shit, but right now my main
interest is announcing big features merging to master. We'll do this in the game's own
internal engine, but also on the Pantera's Box Discord, which has a GitLab alerts channel and a
Saxonberg chat channel. We also have a stream alerts channel for in the future when I start
streaming, and it announces when I go live. So we'll also want integration with our own
streaming state engine that announces when someone goes live on what platforms (Twitch,
YouTube, Kick)."*

The Pantera's Box Discord's channels:

| channel | carries |
|---|---|
| **#gitlab-alerts** | development activity |
| **#saxonberg** (chat) | what players should know |
| **#stream-alerts** | who is live, and where |

## 0a. ⭐⭐ What happens where — decisions in the engine, reach wherever people are (2026-12-11) **[DECIDED — the owner]**

The owner: *"we need some guidelines about what conversations should happen where. the floor needs to be in the engine
that's the whole point … I've said I want everything in engine, and that's true in time. but that needs a lot to be
built to work and its not all a priority, plus it all costs money and using someone else's free infra is probably worth
losing ownership if we can still instrument around it."* Approved: *"yes write both in."*

**The rule: decisions and records live in the engine; reach and hanging out happen wherever people already are;
anything that should count moves into the engine.**

| place | for | never for |
|---|---|---|
| **The engine** | the floor, the courts, moderation, bug reports (the *Bugs* subject — [bug-tracking.md](../../bug-tracking.md)), arguing the constitution, the stream's chat subject, and anything that earns standing or becomes a record | — |
| **Discord** | hanging out, voice, go-live pings, announcements mirrored from the game (§ 1), recruiting — *come into the game* — and casual dev talk with contributors | decisions — nothing decided on Discord counts; when a Discord conversation becomes a decision, it moves to a forum thread in the game |
| **Reddit** | discovery: posts, clips, long-form essays, answering where people already ask (no subreddit of our own yet) | governance or support |
| **GitLab** | code and defects | players — they never need it |
| **Twitch / YouTube chat** | watching — relayed into the stream's chat subject | anything else |

The direction stays *everything in the engine, in time*: the free platforms carry reach until the engine can, and what
matters is instrumented because it lands in the engine.

## 1. ⭐⭐ One pipeline — the game's record first **[LEAN]**

```
an event (a merge, a deploy, a stream going live)
  → a press release in the game           ← the record of truth
  → mirrored out to Discord channels      ← copies, by adapter
```

- **The game's release is canonical**; Discord gets copies — if Discord goes away, nothing is
  lost.
- **Discord outbound is channel webhooks** — post a message, and ⭐ edit it later. No bot until
  something must come **in** (chat bridging, roles).
- **Secrets** — the webhook URLs and GitLab's webhook token — live in the deployment's
  [SSM Parameter Store](../../deployment.md) tree like every other secret.
- **Optional per realm** — a realm without Discord or GitLab has no adapters; the press release
  still happens.

## 2. ⭐⭐⭐ Feature announcements — merged is not live **[LEAN]**

A build merges to master, but players can use it only once it is **deployed**, which is a separate
step. So two moments, two audiences:

| moment | where | for |
|---|---|---|
| **merged** | #gitlab-alerts | developers (GitLab's own Discord integration may already do this) |
| ⭐ **live** — after a deploy | the in-game ticker and #saxonberg | players: *you can use this now* |

- **Detecting "live"** — when the server boots after a deploy it compares the commit it runs with
  the last one it announced, and announces what went live between them. The server knows what it
  actually runs, so it never announces a feature that is not there.
- **What counts as big** — not every merge: every build MR is a feature; a design-only MR is not.
  The lean is **a label on the merge request** (`announce`), set at the pre-merge sweep.
- **Who writes the words** — the sweep (`/finalize`) already summarizes the build, so it writes
  **two notes** into the merge request:
  - an **in-fiction line** for the ticker — *"a brickfield opened in the Delight valley"* (the
    distribution slate's live changelog, in the fiction's own channel);
  - a **plain note** for Discord — *"Brickmaking is live: fire bricks in the Delight valley's
    clamp."*

## 3. ⭐⭐ Stream alerts **[LEAN]**

- **The trigger is the platforms**, not the game — someone is live when Twitch, YouTube or Kick
  says so, because that is what viewers can watch. The game's own phase (`stream start`) may post
  *starting soon* ahead of it.
- ⭐ **One message per stream, edited as it changes** — posted when the first platform goes live,
  edited to add the others (*live on Twitch, YouTube and Kick* is one message, not three), and
  edited again when it ends (*was live — watch the VOD*).
- **In the game** — a release on the ticker, and the broadcast-ready slate's *broadcasting* marker
  on the streamer.
- **Who is announced — streamers who opt in**; for other community streamers, the opt-in also names
  which Discord channel carries them. The [streamer registry](./streamer-registry-slate.md) is the
  natural home for the opt-in and the platforms each streamer has proven.
- ⚠ **Names on stream** — the broadcast-ready overlay shows players' names only by opt-in; an alert
  that names who is *watching* or *joining* follows the same rule.

## 3a. ⭐⭐ The go-live embed — it links to Saxonberg **[DECIDED — the owner]**

The owner: *"I'll also need a Discord embed for when I go live on the Pantera's Box Discord
server. It should link to Saxonberg, not Twitch or YouTube. Maybe we might also want to intercept
the click and ask them if they want to watch on Twitch/YouTube/Kick or via the Saxonberg embed …
we do wanna get people into the game, but I wanna play friendly with the livestream providers."*

- **The embed's link is Saxonberg's watch page** — the [deep link](../client/deep-links-slate.md)'s watch
  intent — on the one edited message of § 3: the stream's title, its thumbnail, which platforms are
  live.
- ⭐ **Friendly to the platforms** — watching in Saxonberg uses **the platform's own official
  embedded player**: embedded views count as views on Twitch and YouTube, and chat still goes
  through the platform, so the streamer loses nothing by sending people to Saxonberg. The constraint
  is their terms — the player stays visible and their ads play.
- **The watch page offers the choice** — *watch here in Saxonberg, in the world*, or *open on
  Twitch / YouTube / Kick*. Nobody is trapped.

## 3b. ⭐⭐ A real Discord integration — the game is the authority **[DECIDED — the owner]**

The owner: *"we're also gonna want real Discord integration so we can do roles and stuff based on
our groups design. Not sure what else we'll wanna do with our Discord server."*

- **Link a Discord account** — Discord supports OAuth; linked as Twitch is.
- ⭐ **Roles mirror groups, one way** — the game decides membership and a bot gives the matching
  Discord roles: verified player, a guild, a party, the Compact's committee, streamers, patrons (the
  [giving slate](../society/giving-slate.md) already names a Discord role as a patron perk). The same rule as
  GitLab membership synced from the game.
- **This needs a bot** — § 1's webhooks carry outbound messages only.

### What else a bot could do **[OPEN — the owner to choose]**

- a **channel bridge** between #saxonberg and an in-game channel — the Twitch relay's pattern
  ([dgg-relay](./dgg-relay-slate.md) and its siblings); ⚠ opt-in, because in-game anonymity
  and Discord identities do not mix by default;
- **slash commands** — `/who` (who is online), `/news` (the latest releases);
- **Discord scheduled events** from the stream schedule;
- **notifications** of Compact votes or releases to a role.

## 4. GitLab beyond announcements **[OPEN]**

The owner's wider wish — *"issue tracking and other shit"* — is
[gitlab-and-packs](./gitlab-and-packs-slate.md)'s (issues with an in-game front door, the pack
guard, the overlay's project feed). This slate needs only GitLab's merge request facts: the
label, the two notes, the merge commit.

## 5. The lens pass

1. **Pedagogy** — none; this is the platform's own voice.
2. **Expression** — the in-fiction changelog line: the world's patch notes as prose.
3. **Immersion** — the ticker stays in the fiction; Discord carries the plain version.
   **Participation** — players watching the world change, and streamers found by the community.
4. **Values** — opt-in for streamers and for names; the game's record as the truth, not the
   third-party copy.
5. **Continuity** — the pipeline outlives any one service; adapters come and go.
6. **Economy** — the stream alert is the front door of the patronage track.
7. **Governance** — what the platform announces is a publisher's act, by the press doctrine.

## 6. Open

1. **Merged, live, or both** — and which channel each goes to.
2. **"Big"** — an `announce` label, or another marker.
3. **The two notes** — written by the sweep, or by hand.
4. **Stream alerts** — platform detection with one edited message, and the opt-in's home.
5. **Webhooks only** — until anything inbound is wanted.
6. **Who publishes** — which organization the platform's releases are published by.
7. **The bot's extras** — which of the bridge, slash commands, events and notifications.
