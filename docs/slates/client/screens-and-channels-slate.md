# Screens and channels — the phone, the room's screen, and C-PAN

> **Status: DESIGNED** (2026-12-11, with the owner — topic by topic, rulings quoted below) · UNBUILT.
> **Left:** requirements and a build — the screen card (the display's three kinds become what a screen carries), watch
> mode by intent, the lounge's wall TVs and chained remotes, channels as documents at paths, C-PAN and the Broadcasting
> statute. § Open lists what is undecided.
> **Size:** a build, client-heavy; the statute is a law-pack change.
> **Supersedes** [display-manifestation-slate](display-manifestation-slate.md)'s *network / channel / guide addressing
> layer* and its *off-page program guide*, and [display.md](../../subsystems/display.md)'s non-goal *a channel list /
> guide on the TV*. Builds on the lounge's screens ([lounge-slate](../world/lounge-slate.md) § *The lounge for the
> demo* item 2, § *The remote, the screens, and the broadcasting industry*) and
> [broadcasting-slate](../trades/broadcasting-slate.md) § 7.

The owner: *"I guess we can figure out the screens in the lounge now … how do you navigate the information space that
is video content in the game, and then from there we can figure out what the screens need to do. For one thing, they're
not always playing video."*


## ⭐⭐⭐ One system for every screen, and watching together (2026-12-28) **[DIRECTION — the owner; its own build, not started]**

The owner, keeping screens out of the religion build: *"screens are tricky to get right … we've got at least three
different screens to try to unify. your phone, a tablet, and a large format screen for collective viewing. they're all
very different but they're also all screens. we basically need like a common OS that they all share that's of our own
invention. and then we need to figure out how to get different things running on that OS."*

- **Three screens to unify**: the phone (one person), a tablet (passed around or shared by staff), a large screen (a room).
- **The first thing to run on it is a livestream watched together.** *"that's the prototypical lounge content is just
  putting a streamer on to watch together. and this is not even really about my stream, most people will come in watching
  that on their phones. but when I'm not broadcasting, if people are just hanging out in the lounge waiting for the next
  content to happen, they may have similar tastes for other streamers … it's the sort of socialization and sharing that
  twitch wishes they could do and pretty much fail at. our models are built for it."*
- **[ours] The phone's book reader came first** and ships ([texts.md](../../subsystems/texts.md)), the first app with a page of its
  own. Its frame (`TextPageFrame`) names no phone, so a tablet or a wall can show the same page once there is a way to put one there.
- **The rooms that hold a screen** are kinds of lounge room ([lounge-slate](../world/lounge-slate.md) § *Kinds of room*):
  most have one, and a quiet room does not.

## What ships

[display.md](../../subsystems/display.md): a screen is a thing in a room (`DisplayMixin`); who drives it is its
`pairing` (`remote` · `held` · `staff` · `open`); what it shows arrives in one of three kinds — **video** (an embed),
**card** (an app, on the card rail), **prose** (read off it at `look`). `watch <target> on <screen>` drives one. The
house tablet and the TPA terminal are the screens with rows. ⚠ **The wall TV and the remote were retired unrowed** —
classes no row ever named — so the lounge has no TV in the world today. Channels, a guide, and two things on one screen
were non-goals.

## 1. Two kinds of screen — the phone is private, the room's screen is communal **[DECIDED]**

The owner: *"You forgot a screen, your phone. Every player starts with that now and may come into the game already
watching video on it if they come from the livestream … the players don't actually need the lounge screens, they have
their phones. The point is the lounge is communal and the phone is not, so that's the part we lean into."*

- **The phone** is personal: anything, any time, nobody else affected. A viewer arriving from the stream is already
  watching on it.
- **The room's screen** exists for what a phone cannot do:
  - **one choice for everyone** — what is on is the room's decision, and changing it is a social act (the tolerated
    remote, § 5);
  - **watched together** — reactions, arguing and side bets ("gambling decorates an activity") attach to what the room
    is watching;
  - **visible from outside** — `look` and the Where card say what the room is watching, so walking in tells you what
    the room is into.
- **During the owner's show** the room's screens carry the show — redundant with phones, and worth it, because it is
  what a viewer sees when the stream looks into the lounge. ⭐ **A default, not a lock** (the owner: *"default only is
  fine"*): the remote can still turn the room to something else.

## 2. A screen is a card **[DECIDED]**

The owner: *"I don't know that we want 'video' as a card. We want 'screen' to be the card and video is one thing that
it carries. It should have always been that."*

- Every screen a person can see — the phone, a room's TV, the house tablet — appears in the client as **one screen
  card**. What it **carries** is its content: **video**, **a card** (Bill 12's live count, the house stock sheet), or
  **text**.
- [display.md](../../subsystems/display.md)'s three `DisplayKind`s stop being *where things render*; they become **what
  a screen carries**. One client component: the screen.
- A card carried by a screen renders **in that screen's frame**, not on the card rail; its **controls show only to
  someone allowed to drive that screen** — read-only for everyone else. (The owner, on a proposed fourth "board" kind:
  *"isn't this just a read only card?"* — it was; no fourth kind.)
- **Your phone's screen card is yours.** A room screen's card appears for everyone who can see that screen (display.md's
  projection rule): it arrives when you enter the room and goes when you leave.
- A **text client** reads any screen card as words, whatever it carries (display.md's `readScreen`).
- **Each source kind has one designed card**, in the house style ([media.md](../../subsystems/media.md)): a bill in a
  vote, an election count, the schedule, the court day docket.

## 3. The mode decides the size, not the content **[DECIDED]**

The owner: *"This is why we have different layouts in the client. When you're watching any screen, it doesn't matter
which, you go into watch mode … if you're exploring, the screen doesn't need to be prime real estate and it may not even
need to be durable. But if you're watching as your main engagement with the app then it needs a lot of space and it
needs reserved space."*

- **Watch mode** ([cockpit.md](../../subsystems/cockpit.md) — `chat` · `explore` · `watch` · `build` · `govern`): one
  screen is **the screen you are watching** — reserved prime space, durable, never stops. The
  [watch-slate](watch-slate.md)'s docked player and its four video sizes, generalized from *the video* to *the screen*.
- **Every other mode:** screens are peripheral. A room's screen is a small passing card that comes and goes with the
  room and never claims reserved space; your phone playing video keeps the small dock it has today.
- **Intent puts you in watch mode, not content:** `watch` something, or tap *watch* on a screen card. Watching an
  election count all evening is watching; glancing at a bill on the lounge TV while walking through stays small. Inside
  watch mode the content shapes the stage — video a wide 16:9 stage, a card a narrower one with more room for chat.
- **You watch one screen at a time.** Another screen showing the same thing says so in its caption — no second player
  (the watch-slate's *watch never duplicates the video*).

## 4. Putting something on a screen — what it is decides how it shows **[LEAN]**

`watch` already takes a **name** (a person, through MQL — `watch alice` → her linked stream) and a **URL**
(`twitch.tv/…`, YouTube links; the `--twitch` shorthand) ([streaming.md](../../subsystems/streaming.md) § The target
grammar). Written things add a **path** (`/compact/legislature/bills/12`). The three are told apart by shape — a domain
is a URL, a leading `/` is a path, anything else is a name — and **the thing addressed decides how it shows**: a stream is
video, a bill carries its live count as a card, a post is text. A live vote is shown through what owns it (the bill, the
election, the case). ⚠ Recorded as a lean: the owner asked for examples and then moved past it to channels (§ 5); the
requirements confirm it.

## 5. Discovery is channels, curated — not a search **[DECIDED]**

A derived *what's on* list was proposed and **rejected**. The owner: *"This sounds like you trying to reinvent the web
browser to run inside an actual web browser, like some Xzibit meme. Maybe we do want broadcasters picking a source and
attaching that to a handle and managing a lineup like a radio DJ. One well cultivated channel is worth a dozen of your
weird procedural or search results based thing … and this is something that actually plugs into the economy."* And on
running one: *"I don't want to run a whole channel. I have no desire to do that."*

**A channel is a document at a path** (the owner: *"it should be path addressed like anything else so anyone can start
up their own channel"*) — the same shape as a body or a subject:

- **Making one needs the pen at that path** — under your home, a guild's path, the Post's. Anyone can start a channel
  wherever they hold the pen.
- **It declares** its name, its description, **what is on now**, **what is queued next**, and optionally **a rule** that
  programs it when nobody is (a channel with no rule goes dark when its programmer stops).
- **Programming** — a noun with subcommands for whoever holds the pen (syntax for the requirements):
  `channel make <path>` · `channel on <name, link or path>` · `channel queue <source>` · `channel off`.
- **Watching** — `watch <channel name or path>` shows whatever the channel has on the air.
- **Moderation by reach applies unchanged** — a channel is a surface with an openness and a measured reach
  ([forums-full-slate](../platform/forums-full-slate.md) § 5): two viewers owe nothing, every lounge TV tuned to it owes
  moderation.
- **The economy's hook** — a channel's audience is measured and belongs to its owner (broadcasting-slate § 7, *craft and
  audience*), which is what sponsorship and ad slots will sell when broadcasting is a business (lounge-slate:
  *broadcasting sells attention*; *a commercial is a player-authored invitation*).
- **The show is a source, not a channel.** The owner streams; channels carry the stream.

## 6. C-PAN — the Compact Public Affairs Network **[DECIDED]**

The owner: *"There's only one channel at launch and that's the compact channel, which we should give a real name, like
C-SPAN but for us"* — and chose **C-PAN**.

- **At `/compact/channel`.** It carries the floor when bills are in a vote, elections and their counts, court day, and
  **the PM's show** — the stream is the office's ([saxonberg-city-slate](../world/saxonberg-city-slate.md) § 8k; the homepage
  show slot is keyed to the office), so the government's channel carrying the PM's broadcast is consistent.
- **Programmed by a rule in law, not a DJ** — gavel-to-gavel, as C-SPAN's is *whatever is happening in the chamber*. The
  rule lives in **a new Broadcasting statute** (the owner: *"new broadcasting statute"*), in the law pack; first draft
  of the order: the PM's broadcast when live → a vote closing soon → the floor → the schedule of what is next. The
  executive enforces it (the law executed by machine). **The legislature's clerk may override it by hand** for an
  occasion.
- With nothing live, C-PAN shows **the schedule** — which is the lounge's "info screen" (*"we don't need notice boards
  if we have screens"*), not a separate thing.
- It is boring, which the lounge slate already called honest and funny.

**The Post's channel** — a private channel, programmed by the Post's people for the Post's ends. **Off the air at alpha**
until someone at the Post wants to run it.

## 7. The lounge's wall TVs and remotes **[DECIDED]**

- **The TV** — a `Screen` row fixed to the wall (`fixedInPlace`), `pairing: remote`, **one in every lounge room**;
  budded rooms get theirs through the room's own props. On the cellar's mana converter, first to shed. Its line in the
  room says what is on and who is watching (*"The screen above the cushions shows C-PAN: Bill 12 closes in 52 minutes. Three
  people are watching."*). **Default: C-PAN.**
- **The remote** — a real thing you can pick up and hold, **on a chain: it cannot leave the room** (the owner: *"the
  remote's on a chain, it can't leave the room"*). Cordage already models a thing tied to another
  ([cordage.md](../../subsystems/cordage.md)); the plan decides the mechanism. That settles driving by mind from across
  the city (you cannot pocket it) and strays (it cannot wander).
- **The tolerated remote** (lounge-slate § *The remote — and the danger in it*): no office, no rule — what the room lets
  you get away with. **Holding it is visible**: *"Mara has the remote."*
- **Driving** — the shipped verbs: `watch <channel, person or link> on tv`, `watch off on tv`. With one channel at launch,
  the remote shows C-PAN or whatever someone puts on directly.
- The Constabulary moderates what goes on a shared lounge screen (lounge-slate § *The lounge for the demo* item 5).

## Open

1. **An empty room's TV** — return to C-PAN after the room has been empty a while? (Proposed: yes.)
2. **TVs elsewhere** — Dave's Bar (the owner's call as its owner) and the office.
3. **Schedules** — at alpha a channel has *now* and *a queue*; a real schedule (a show at 8 every Saturday) is later.
4. **Venue presets** — with more than one channel, does a venue's remote flip its own presets? Moot at launch.
5. **The Broadcasting statute's text** — the rule's exact order, the clerk's override, what a channel owes.
6. **§ 4's addressing** — confirmed at requirements.

## Related

- [display.md](../../subsystems/display.md) · [display-manifestation-slate](display-manifestation-slate.md) — what ships; what this supersedes.
- [watch-slate](watch-slate.md) · [cockpit.md](../../subsystems/cockpit.md) — watch mode, the dock.
- [streaming.md](../../subsystems/streaming.md) · [livestream.md](../../subsystems/livestream.md) — the transports, the show.
- [lounge-slate](../world/lounge-slate.md) · [broadcasting-slate](../trades/broadcasting-slate.md).
- [forums-full-slate](../platform/forums-full-slate.md) § 5 — moderation by reach.
