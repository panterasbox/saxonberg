# The capital faucet — requirements (build 0b)

**Kind:** feature · **Leads from:** kernel (first consumer: the floor, build-1 — the Capital House tally reads what this
writes; and every supporter's `standing`).
**Scope estimate:** ~5 waves · ~14 blocking-drive steps · packs: platform (+ the Compact's document tree) · a shared
mechanism changes: **`InfluenceApi`'s capital stock** (today a hard zero) — the floor and `standing` read it.
**Seeds:** [go-live-slate § 8](../slates/platform/go-live-slate.md) (beta capital standing, **DECIDED**) and its build-list
row *Capital faucet*; [giving-slate](../slates/society/giving-slate.md) (channels, at net, claims and holds, the ledger);
the owner's newer rulings on `design/2026-12-05-compact-law` (unmerged — they govern here): **capital is 1 for 1,
linear** (2026-12-06: *"I need the money and I don't want to discourage large donos"*), and **capital's vote follows its
stake** someday by statute — but the **beta terms say it does not transfer**, so nothing here transfers.
**Maturity of the seeds:** designed · 2026-12-09.

Money given to the stream **while it is live** becomes **beta capital standing** — the weight a supporter carries in the
Capital House — under posted terms that promise only what can be kept: the gift is recorded forever, it votes now, the
founding-supporter mark is permanent, and whether it counts after 1.0 is decided at ratification. The platform takes no
payment: it reads the platforms' own events, converts what reached the project to dollars at net, and credits it at one
posted rate.

## ⛔ The go-live switch is gated

**Requirements and the build go ahead now. The first LIVE mint does not.** It waits on **the archive and a passed
restore drill** (build-2; the box and the database already sit in one region, and the owner ruled *"drill, not move"*,
2026-12-10), and on **the posted terms carrying six plain statements** (the owner, 2026-12-11 — no lawyer for the
beta; go-live-slate § 8 item 9): beta standing is not property; cannot be transferred or sold; gives no claim on
revenue, profit or equity; may be reset or reweighted at ratification; is refundable only on the platform's own terms;
and never converts into equity or any security (*"if we ever got over the hurdles to become a real security, we
wouldn't be doing that with any of the existing standing we'd IPO like anyone else"*). A lawyer is required the day
standing becomes transferable or is tied to equity — a separate offering. Until
then the faucet ships **off**: events are read and recorded, nothing is minted, and the terms page says *"not in
effect"*. ⭐ **Posting the terms is the switch** (the owner, 2026-12-10): the Receiver-General posts them, and minting
runs from that moment — never a deploy, never a separate flag.

## ⭐ Two parties, until incorporation (the owner, 2026-12-10)

The owner: *"I'm controlling the livestream personally and the compact is … something else. at some point I will need
to incorporate … so the livestream and the platform are property of the same incorporated body and I just run it but
that's not going to happen today. so we need to find a model that works until then"* — and *"I'd rather the authority
be derived from a real office not from some ownership model"*.

1. **The receiving side.** The stream's money lands in channels the owner runs personally. Every real-dollar fact enters
   the ledger as **a report from the receiving side**: a platform event where the platform sends one (a sub, bits, a
   refund), otherwise a report filed by the **Receiver-General**, citing the platform's own reference.
2. **The Compact never holds a dollar.** It records what the receiving side reports and turns it into standing under the
   posted terms — and it makes every line public to its giver: what was reported, by which seat, with which reference.
3. ⭐ **The Receiver-General** — a new executive office, the only seat that speaks for real dollars: it **posts the
   terms** (the switch, and the rate is a term on them) and **files reversals** a platform does not send. Its own text
   names its pen — *the accounts the stream's money arrives in* — and why it exists before incorporation. **Vacant, and
   held by the vacant-office default holder** like every other vacant key office; at incorporation the company appoints
   its holder. It never touches zorkmids, and the Minister of Finance (the treasury) never touches dollars.
4. **The terms say it plainly**, beside the six statements: *"Until Pantera's Box is incorporated, the stream and
   its channels are run personally by its founder. Money goes to him, not to the Compact. The Compact records what the
   stream's channels report received, and awards standing on that."*
5. **Incorporation changes one thing** — who appoints the Receiver-General and whose accounts the channels are. The
   ledger, its lines, the terms page and the Compact's side do not move (lens 5).

## What already exists

- **The capital stock is reserved and empty.** `standing` shows *Fund (capital): not yet earnable*; the influence
  substrate answers capital as zero for every subject; the Capital House count reads it and so counts nothing. Capital is
  **account-level** — shown on, and voted by, the account's **Compact character**.
- **The events arrive (MR !791).** Twitch subs, gift subs, bits, raids; Kick subs, renewals, gifts; YouTube memberships,
  gifted memberships, Super Chats and Super Stickers reach the on-air host through one intake, with the supporter's
  platform id and display name — but **no money amounts**: bits arrive as a count, sub tiers and Super Chat amounts are
  dropped, Kick's own gifted currency is not subscribed, Patreon is absent.
- **Linking ships.** Link YouTube, Twitch and Kick for every account; a supporter's platform id resolves to an account
  and its Compact character. Nothing **holds** an unlinked gift today: the event is used and forgotten.
- **A broadcast is a thing with a record.** The stream's phases (offline · starting · live · standby · ending) and each
  broadcast's log, so a gift can cite *which broadcast*.
- **The chronicle** writes one-time deeds (the founding deed, the first arrival) — the founding-supporter mark's shape.
- **The terms are drafted, not posted** (`beta-standing-terms.md`, DRAFT v0 — *"not in effect"*, `[RATE]`, decay,
  contact unset). No in-game or web page shows them.
- **The nightly wipe** erases accounts, chronicles and every event collection except declared *keep* ones; it ends when
  the livestream starts (data-and-backups ruling 2). Real-money records are never wiped (giving-slate).

**Therefore what is genuinely new here is:** reading the **money** on each event; an **append-only, era-stamped capital
ledger** that holds unlinked gifts and survives every reset; turning it into **capital standing** the Capital House and
`standing` read; the **founder's matched-plus-one**; the **founding-supporter mark**; the **Receiver-General**; and the
**terms, posted** where players and viewers read them, with the same words on every line.

## Goals

- A gift made while the stream is live, from a linked account, is **capital standing** the supporter sees in `standing`
  and the Capital House counts — immediately, at the posted rate, at net.
- A gift from an **unlinked** account is **held** under that platform identity, forever; linking that account later
  attaches it with its original broadcast and era — no deadline.
- Every ledger line says what was paid, what the platform kept, what reached the project, the rate, the broadcast, and
  the era — in the terms' own words; a reversal is a new line, never an edit.
- The **founder's matched-plus-one** is minted alongside every supporter unit, visibly, so the founder's majority holds.
- A supporter's first credited gift writes a permanent **founding supporter** deed.
- The **terms are posted** — in game and on the web — before anything mints, and any change is posted before it
  applies.
- **Off-air money mints nothing**, and is still recorded as support.

## Non-goals

- **Taking payments** — nowhere, ever (giving-slate). Platforms collect; we read.
- **Offerings** (rounds, two pools, rate locks, discovered price) → giving-slate § Offerings, after incorporation.
- **Transfer of capital standing** → the Capital Standing Act, when the model earns it (compact-law branch); the beta
  terms say *not transferable*.
- **The floor** (bills, per-house tallies, the Speaker election) → build-1; this build only fills what it reads.
- **Consumer standing from stream events** → go-live-slate § 14.3, after capital works.
- **The 1.0 era weight** — the ratifying body's, at ratification; this build stores the era and reads its weight (1
  until set).
- **A public funders list** → giving-slate open question 3; nowhere until the owner opens it.
- **Patreon** → a later build (the owner, 2026-12-10); struck from the beta terms until then.
- **Third-party tip services** (Streamlabs, Ko-fi) — never a channel: their names are free text (giving-slate).

## Placement

Kernel, beside the influence substrate: capital is one of the three stocks every polity reads, and a private copy of the
game that runs the Compact needs a capital stock whether or not it streams. **What is stream-specific** — reading money
off Twitch/Kick/YouTube events and the on-air gate — rides the stream intake !791 built, and moves with it when the show
becomes a pack ([the-show-as-a-pack-slate](../slates/platform/the-show-as-a-pack-slate.md)): the ledger takes a money
entry from *any* source; the stream is its first source.

**The seam with build-1 (the floor):** this build **writes** capital standing; the floor **reads** it through the
existing influence read every stock already uses — *the capital standing of a person, as the Capital House counts it*.
No second read, no floor-side copy. (Engineering names it in the plan; build-1 is told the same words.)

## Collisions

- **The floor (build-1)** reads the same stock — named above; neither forks it.
- **!791's support intake** gains money on the same events; the alerts' words gain nothing (the alert already names the
  linked character or the platform name plus the door line).
- **The nightly wipe**: the ledger and the founding-supporter mark must survive it (they are real-money records), even
  though the wipe ends before the first live mint.
- **Data-and-backups (build-2)**: the ledger is a ledger-shaped collection the archive copies and, later, chains.
- **`standing`**'s *Fund* line changes from *not yet earnable* to the figure.
- **The founder** is a supporter too: the founder's own gifts mint like anyone's. **Matched-plus-one** (founding charter
  term 3) credits the founder's account — that is who RECEIVES the match, a term of the charter, never a permission
  test; it sunsets at ratification (term 4).
- ⭐ **No other faucet runs at go-live** (the owner, 2026-12-10, via build-1: *"I dont want any standing being minted at
  all right now unless we're deliberate about how its being done all other faucets need to get turned off before going
  live"*). Two run: **this one** (capital) and the floor's **one equal consumer grant per account** at first entry to the
  lounge. Play-based consumer standing and authored-place labor standing are turned off by the floor build. This build
  assumes nothing about the other stocks and writes only capital.

## The surface

### The command sheet

⭐ **One standing (the owner, 2026-12-11, rulings 14–16):** every chamber's standing is one thing, read and kept by
`standing`; a chamber's ledger, terms and office acts are `standing` subcommands naming the chamber (`fund` · `make` ·
`play`). There is no `capital` verb.

| syntax | does |
|---|---|
| `standing` | the Fund line shows your capital standing band and *beta*, on your Compact character |
| `standing --ledger` | your standing ledger: one line per award, gift or reversal, newest first, in the terms' words |
| `standing --held` | gifts held under your linked platform accounts that are not yet counted (so: none once linked — and the off-air ones, which never count) |
| `standing terms [fund]` | reads a chamber's posted terms (the same page as the web) — or, before any are posted, the draft marked *not in effect*. Only Fund has terms; `fund` is the default |
| `standing post fund` | *(the Receiver-General)* posts Fund's drafted terms as the new version, dated. **This is the switch** for Fund: minting runs from the posted time, at the rate the posted terms state |
| `standing withdraw fund` | *(the Receiver-General)* withdraws Fund's posted terms; minting stops from that moment; the page says *withdrawn* |
| `standing award make <who> <units> <reason…>` | *(the Prime Minister)* a merit award of Make standing to a character's account, citing its reason — a line on the standing ledger, reversible like any other |
| `standing lines <who>` | *(a chamber's office)* lists one holder's lines in the chambers whose office you hold, with their ids — `<who>` a character name or a platform handle (`twitch:blueheron_tv`, `twitch:prime`) |
| `standing reverse <line> <reference> <reason…>` | *(the line's chamber's office)* files a reversing line — for Fund, a refund or chargeback the platform did not send, citing its reference; for an award, its correction |

Doctrine check: `standing` is the noun (one verb, one word); the chambers are its argument, and each act is a
subcommand of it. A chamber's acts are its **office's** — Fund the Receiver-General, Make the Prime Minister; Play has
none yet (ruling 15).

### How a person gets the verb

`standing` is innate (every person), `standing terms` too. `standing post|withdraw fund`, `standing lines` and `standing reverse` (for Fund) are acts of the
**Receiver-General** — an office, never a test of who someone is; vacant, so its default holder sits it, as with every
vacant key office (the owner, 2026-12-10: *"founder … should not be a test anywhere but who sits PM and some other key
offices when they're vacant"*). A supporter needs **no app** — capital is account standing, not a show tool.

### The transcript

```
> standing
Your standing (shown on your Compact character, Wren):
  …      (the Play and Make lines are the floor build's — see the 2026-12-10 ruling below)
  Fund   ▮▮▯▯▯  beta — 37.50 units   (it votes now; after 1.0, see `standing terms`)

> standing --ledger
Your capital ledger — beta capital standing. It votes now. It may not count after 1.0 —
that is decided at ratification. Your gift and your founding-supporter mark are permanent.
  #1046  2026-01-09  The Bobalu Show · 500 bits    $5.00 reached the project (Twitch pays a cent a bit) · ×1 → 5.00 units
  #1031  2026-01-02  The Bobalu Show · sub (tier 1)  paid $4.99 on Twitch · Twitch kept $2.50 · $2.49 reached the project · ×1 → 2.49 units
  #1038  2026-01-04  reversal of #1031: refunded by Twitch (TW-REF-88231), filed by the Receiver-General → −2.49 units

> standing --ledger          (nothing yet)
No capital yet. Support given while the stream is live, from an account you've linked, counts here.

> standing --held
Nothing held — your linked accounts' support is all counted.

> standing terms
(the posted terms page)

> standing post fund               (the Receiver-General)
Posted: the beta capital terms, version 1, in effect from 14:02 — 1 unit per net US dollar.
Support given while the stream is live now earns capital standing.

> standing post fund               (anyone else)
Posting the terms is the Receiver-General's act.

> standing withdraw fund           (the Receiver-General)
Withdrawn: the beta capital terms, from 21:40. Nothing mints until terms are posted again.
Standing already earned is unchanged.

> standing reverse 1031 TW-REF-88231 refunded by Twitch
Reversed: −2.49 units from Wren's line #1031 of 2026-01-02 (Twitch reference TW-REF-88231).
Both lines stay on the ledger.

> standing award make wren 5 built the harbor survey     (the Prime Minister)
Awarded: 5.00 units of Make standing to Wren (#1060) — built the harbor survey.
```

### What others see

- **The overlay alert** for a money event is unchanged in shape — never a number on stream (a gift's standing is the
  giver's to read).
- **The ticker** carries one standing line while the terms are posted: *"Support while we're live becomes beta capital standing
  — `standing terms` in game, or panterasbox.com/terms."*
- **Others' standing** is not shown by this build (`standing` is self-only); the Capital House's published tally is the
  floor's.

### Names

*capital standing* (the stock) · *beta* (the era) · *units* · *at net* · *the posted rate* · *held* · *reversal* ·
*founding supporter* (the deed) · *matched-plus-one* (the founder's) · *the Receiver-General* (the office) ·
*posted / withdrawn* (the terms' states) · never *investor, share, equity, return, dividend,
token* (giving-slate's wording rule).

### Defaults and settings

- At install the terms are a **draft, not in effect**: nothing mints. **The rate is 1 unit per net US dollar**, stated
  in the draft (the owner, 2026-12-10); a new rate is a new posted version.
- **The era** is `beta`; its weight is **1** until ratification sets it.
- **The net split per platform** is data (one row per platform, with the date it took effect); a past line keeps the split
  it was recorded under.
- **Decay: none during the beta** (the owner, 2026-12-10). The terms' decay line is struck until the floor shows it is
  needed.
- ⭐ **Only US dollars earn standing** (the owner, 2026-12-10: *"no standing for anything but US dollars. we'll accept
  donos of other currencies … but only US gets standing right now"*). A gift in any other currency is recorded as
  support, with its currency and amount, and earns nothing.

### Costs and who may

- Gifts cost the giver what the platform charges; the platform keeps its cut; nothing is charged by us.
- Only the Receiver-General runs `standing post|withdraw fund` and reverses Fund lines (an office act, logged with the seat's holder at the
  time). The draft's text is edited where the Compact's documents are edited; posting it is the act.
- A supporter's ledger is theirs alone (`standing` is self-only); the Capital House's tally is public as the floor
  publishes it.

### What happens on its own

- A money event **during a live broadcast** (any on-air phase — the stream is live to the viewer from *Starting Soon*
  to the outro) from a **linked** account mints at once: the supporter's line, the founder's matched-plus-one line, and —
  on the first ever — the founding-supporter deed (written when that person next comes in, if they are not in the world).
- From an **unlinked** account: held under the platform identity. **Linking that account** later attaches every held
  line, with its original broadcast and era.
- **Off air**: recorded as support, mints nothing, ever.
- **Every reversal is the Receiver-General's to file** (`standing reverse`): none of the platform reads we hold sends a
  refund or chargeback (verified at planning, 2026-12-10). If a platform ever sends one, it files the same line.
- A Twitch **gift sub** credits the **gifter** (who paid), never the recipient.
- An **anonymous** gift is recorded and counts for nobody.

### The author's surface

None: no rows an author writes; the split table and the terms are the owner's.

### The screen

The client's *Fund* chip stops being hatched and shows the band (client-shell's *unwired* note retires).

## Surface decisions

- **Live means any on-air phase** (lens 3a): a viewer sees the stream live from *Starting Soon* to the outro; a gift in
  *standby* was made during the broadcast.
- **Linear, one posted rate** (the owner's 2026-12-06 ruling on the compact-law branch supersedes the concave curve).
- **The mint is immediate for a linked account** (no batch at the broadcast's close — no pools in beta).
- **Held lines key on the platform identity**, not an account, so a reset or a fresh start carries them (giving-slate
  § Holds, 2026-12-05).
- **The mark is per account**, on the Compact character's chronicle (capital is the account's).

## Lens pass

1. **Pedagogy** ⭐ — at-net is derivable from the platform's published split; the ledger line *teaches* what the
   intermediaries keep (*invariant*).
2. **Expression** — none (no author surface).
3a. **Immersion** — the terms are out-of-world and say so; the Capital House is the fiction's face of them.
3b. **Participation** — funding the polity is a hole only a person fills; linking is the rung where a viewer becomes a
    player.
4. **Values** ⭐ — what is promised and what is not; the cut always shown; reversals visible; the founder's majority
   stated; the rate, decay and Patreon are the owner's (below).
5. **Continuity** ⭐ — a reset is a weight on the era, never a deletion; held lines and the mark survive every wipe and a
   fresh start.
6. **Economy** — produces standing; consumes nothing in-world; the bank ledger is never touched (*invariant*).
7. **Governance** — the ledger judges no person; the real-dollar acts are the Receiver-General's, posted and logged; the Capital
   Standing Act later names the office that holds them (*grain*).

## The drive

### Blocking drive

1. *(staged)* Before anything: `standing terms` shows the draft marked *not in effect*; a gift on air mints nothing;
   a person not holding the Receiver-General's seat is refused `standing post fund`.
2. *(staged)* The Receiver-General (the vacant seat's default holder) runs `standing post fund` — the reply names the time
   it applies and the rate (1).
3. *(player)* The streamer goes live; a **linked** viewer's Twitch sub (tier 1) arrives → `standing --ledger` shows the
   line with paid, kept, net, rate and broadcast; `standing`'s Fund band moves.
4. *(staged)* The founder's matched-plus-one line exists for that gift (the founder's ledger).
5. *(player)* The same viewer's first gift wrote the **founding supporter** deed (`chronicle`); a second gift writes no
   second deed.
6. *(staged)* Bits, a gift sub (credited to the gifter), a USD Super Chat, a Kick sub — each a line at its own split;
   a Super Chat in yen is recorded as support and earns nothing.
7. *(staged)* An **unlinked** Twitch viewer's bits → nothing on any ledger; the viewer signs in and links Twitch → the
   held line attaches with its original broadcast; `standing --held` is empty after.
8. *(staged)* An off-air gift (the stream offline) → recorded as support, no line, nothing minted.
9. *(staged)* `standing reverse` → a reversing line; both lines show; the band falls.
10. *(staged)* A new version posted at rate 2 mid-broadcast → later gifts at 2, earlier lines unchanged.
11. *(staged)* `standing withdraw fund` → a gift on air mints nothing; the page says *withdrawn*.
12½. *(staged)* **A merit award** (ruling 16): the Prime Minister's `standing award make <who> 5 <reason>` → a ledger
   line on the character's `standing --ledger`; Fund is refused (never awarded); anyone else is refused; the Prime
   Minister reverses it.
12. *(staged)* The Capital House count (the floor's read) sees the supporter's and the founder's standing.
13. *(staged)* **A restart**: every line, the held line, the deed and the on/off state are read back.
14. *(staged)* **The nightly reset** (forced): the ledger, held lines and deeds survive it.

### Soak drive

- A month of broadcasts: lines across months; decay (once its rate is set) moves the figure as the terms say.

## Acceptance criteria

- A linked viewer who gives during a live broadcast sees the line and the standing at once, in the terms' words.
- An unlinked viewer's gift counts the moment they link, for the broadcast they gave in.
- Off-air support never mints; a reversal is visible as its own line.
- The founder's majority holds on every mint (supporter units + 1 ≤ founder units at all times).
- The terms are readable in game and on the web before the first mint, and nothing mints while no version is posted.
- The ledger, held lines and founding-supporter marks survive a restart, the nightly reset and a fresh start's carry-over.
- No live mint happens before the archive, a passed restore drill and the terms carrying the six statements — the
  faucet ships off.

## Owner rulings (2026-12-10)

1. **The rate is 1** unit per net US dollar.
2. **No decay during the beta**; the terms' decay line is struck.
3. **Patreon is a later build**; it is struck from the beta terms until then.
4. **Only US dollars earn standing**; other currencies are recorded as support and earn nothing (supersedes the
   exchange-rate recommendation).
5. **A Twitch sub is valued at its tier's list price less Twitch's share.**
6. **Posting the terms is the switch**; the rate is a term on them.
7. **The Receiver-General** — a new office, vacant, held by the vacant-office default holder — posts and withdraws the
   terms and files reversals a platform does not send. Never a founder test; the Minister of Finance keeps zorkmids.
8. **Two parties until incorporation**: the receiving side reports real dollars; the Compact records and mints, and
   never holds a dollar. The terms say so plainly.

9. **The channels in the beta** (the owner, 2026-12-10: *"your recommendations are fine"*): Twitch subs (tier list
   price less Twitch's share), gift subs (to the gifter), bits (a cent each), YouTube Super Chats and Super Stickers in
   US dollars, YouTube memberships at their posted level price (a price row per level), Kick subs and Kick gifted subs
   at the sub price. **Kick's own *kicks* earn nothing** (not US dollars).
10. ⭐ **Twitch Prime subs** (the owner: *"technically I should award twitch/amazon $2.50 in standing for their
    contribution but … who would even exercise it? … track it as non-voting standing claimed by no one yet but maybe it
    could be leverage in dealing with twitch later"*): a Prime sub records its net under **Twitch itself** as the holder
    (`twitch:prime`, Prime Gaming) — held standing that no account can attach and that counts for nobody. Shown on
    `standing lines twitch:prime` with the running total.
11. **The match goes to the founder** (founding charter term 3, as written). A **held** gift is matched as it is made; the
    founder's **own** gift is not matched; a **reversal reverses its match**; **plus one** is a single unit, once.
12. **The Receiver-General can find a line**: ledger lines carry a short id (`#1031`) and `capital lines <who>` (now `standing lines`, ruling 14) lists a
    holder's lines.
13. **The office's law**: the Offices Act gains **Schedule S.8 — the Receiver-General**: *"Receives the stream's support
    until incorporation: posts and withdraws the beta capital terms, and files the reversals the platforms do not send.
    Its pen is the accounts the stream's money arrives in."* It holds `/compact/capital` through **the Receivership**.

14. **One standing** (2026-12-11): the verbs are `standing` subcommands naming the chamber; `capital` goes. The
    standing reads, the ledger, the terms and the office acts are one standing surface for every chamber.
15. **Who acts per chamber**: Fund — the Receiver-General; Make — the Prime Minister; Play — nobody yet.
16. **Merit awards ship now**: `standing award make <who> <units> <reason…>` *(syntax drafted by the build — for the
    owner's check in review)*.

## Words (drafted for the owner, 2026-12-10)

- `standing --held`, one line per gift that earns nothing:
  `#1050  2026-01-09  500 bits on Twitch — given off air: support, earns no standing` ·
  `#1051  2026-01-09  ¥1,000 Super Chat — not US dollars: support, earns no standing` ·
  `#1052  2026-01-09  sub (tier 1) — no terms were posted: support, earns no standing`.
- The founder's ledger: `#1032  2026-01-02  matched: Wren's sub (#1031), founding charter term 3 → 2.49 units` ·
  `#0001  2026-01-01  plus one: the founder's majority, founding charter term 3 → 1.00 unit`.
- The founding-supporter deed (`chronicle`): *"Became a founding supporter of Pantera's Box, during The Bobalu Show."*
- `standing terms`, posted: *"Beta capital terms — version 1, in effect since 2026-01-01 14:02."*
- Refusals: *"Withdrawing the terms is the Receiver-General's act."* · *"Reversing a line is the Receiver-General's
  act."* · *"Listing someone's lines is the Receiver-General's act."* · *"There's no capital line #1099."* · *"Line #1031
  was already reversed, by #1038."* · *"No terms are posted — there's nothing to withdraw."* · *"The draft hasn't changed
  since version 1 was posted — there's nothing new to post."*

## Cross-references

- [go-live-slate § 8, § 14](../slates/platform/go-live-slate.md) · [giving-slate](../slates/society/giving-slate.md) ·
  `docs/compact/governance/beta-standing-terms.md` (and its compact-law revision) · [cooperative-slate](../slates/society/cooperative-slate.md)
- [influence.md](../subsystems/influence.md) · [chronicle.md](../subsystems/chronicle.md) ·
  [livestream.md](../subsystems/livestream.md) · [streaming.md](../subsystems/streaming.md) ·
  data-and-backups-slate (the gate)
- In flight: build-1 (the floor), build-2 (hosting and capacity)
