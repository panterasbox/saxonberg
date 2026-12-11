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

**Requirements and the build go ahead now. The first LIVE mint does not.** It waits on build-2's hosting decision, the
archive and **a passed backup drill** (data-and-backups-slate's go-live table: *"Build 0b's first live mint waits on
hosting, the archive and a passed drill"*), and on **a lawyer's read of the terms** (go-live-slate § 8 term 9). Until
then the faucet ships **off**: events are read and recorded, nothing is minted, and the terms page says *"not in
effect"*. Turning it on is one posted act of the owner's (below), never a deploy.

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
`standing` read; the **founder's matched-plus-one**; the **founding-supporter mark**; and the **terms, posted** where
players and viewers read them, with the same words on every line.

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
- **Patreon** → see the owner questions (recommended: a later build; it has no live moment).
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

| syntax | does |
|---|---|
| `standing` | *(widened)* the Fund line shows your capital standing band and *beta*, on your Compact character |
| `standing --ledger` | your capital ledger: one line per gift or reversal, newest first, in the terms' words |
| `standing --held` | gifts held under your linked platform accounts that are not yet counted (so: none once linked — and the off-air ones, which never count) |
| `capital terms` | reads the posted terms (the same page as the web) |
| `capital on` / `capital off` | *(the Minister of Finance)* starts or stops minting. `on` refuses until the terms are posted and the rate is set |
| `capital rate <n>` | *(the Minister of Finance)* posts the rate: net US dollars → units. Posted before it applies; never changes past lines |
| `capital reverse <line> <reason…>` | *(the Minister of Finance)* files a reversing line for a refund, chargeback or platform reversal |

Doctrine check: `capital` is the institution's noun (the Capital House's ledger) and its acts are subcommands; `standing`
reads, and its views are options (R9), never new verbs.

### How a person gets the verb

`standing` is innate (every person). `capital terms` is innate. `capital on|off|rate|reverse` are acts of the
**Minister of Finance** — an office (appointed by the Prime Minister), never a test of who someone is. While the office
is vacant its default holder sits it, as with every vacant office (the owner, 2026-12-10: *"founder … should not be a
test anywhere but who sits PM and some other key offices when they're vacant"*). A supporter needs **no app** — capital
is account standing, not a show tool.

### The transcript

```
> standing
Your standing (shown on your Compact character, Wren):
  …      (the Play and Make lines are the floor build's — see the 2026-12-10 ruling below)
  Fund   ▮▮▯▯▯  beta — 37.50 units   (it votes now; after 1.0, see `capital terms`)

> standing --ledger
Your capital ledger — beta capital standing. It votes now. It may not count after 1.0 —
that is decided at ratification. Your gift and your founding-supporter mark are permanent.
  2026-01-09  The Bobalu Show · 500 bits    $5.00 reached the project (Twitch pays a cent a bit) · ×1 → 5.00 units
  2026-01-02  The Bobalu Show · sub (tier 1)  paid $4.99 on Twitch · Twitch kept $2.50 · $2.49 reached the project · ×1 → 2.49 units
  2026-01-02  reversal of the 2026-01-02 sub: refunded by Twitch → −2.49 units

> standing --ledger          (nothing yet)
No capital yet. Support given while the stream is live, from an account you've linked, counts here.

> standing --held
Nothing held — your linked accounts' support is all counted.

> capital terms
(the posted terms page)

> capital on                 (the Minister of Finance; terms not posted)
The terms aren't posted yet — post them before capital can mint.

> capital rate 1
The beta rate is now 1 unit per net dollar, from 14:02 on. Standing already earned is unchanged.

> capital reverse 2026-01-02#3 refunded by Twitch
Reversed: −2.49 units from Wren's line of 2026-01-02. Both lines stay on the ledger.
```

### What others see

- **The overlay alert** for a money event is unchanged in shape; while capital is **on**, its line gains the short
  terms sentence on the ledger only — never a number on stream (a gift's standing is the giver's to read).
- **The ticker** carries one standing line while capital is on: *"Support while we're live becomes beta capital standing
  — `capital terms` in game, or panterasbox.com/terms."*
- **Others' standing** is not shown by this build (`standing` is self-only); the Capital House's published tally is the
  floor's.

### Names

*capital standing* (the stock) · *beta* (the era) · *units* · *at net* · *the posted rate* · *held* · *reversal* ·
*founding supporter* (the deed) · *matched-plus-one* (the founder's) · never *investor, share, equity, return, dividend,
token* (giving-slate's wording rule).

### Defaults and settings

- Capital is **off** at install. The rate is **unset** and `capital on` refuses until it is set and the terms posted.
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
- Only the Minister of Finance runs `capital on|off|rate|reverse` (an office act, logged with who held the seat).
- A supporter's ledger is theirs alone (`standing` is self-only); the Capital House's tally is public as the floor
  publishes it.

### What happens on its own

- A money event **during a live broadcast** (any on-air phase — the stream is live to the viewer from *Starting Soon*
  to the outro) from a **linked** account mints at once: the supporter's line, the founder's matched-plus-one line, and —
  on the first ever — the founding-supporter deed (written when that person next comes in, if they are not in the world).
- From an **unlinked** account: held under the platform identity. **Linking that account** later attaches every held
  line, with its original broadcast and era.
- **Off air**: recorded as support, mints nothing, ever.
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
7. **Governance** — the ledger judges no person; the operator acts are the Minister of Finance's, posted and logged; the Capital
   Standing Act later names the office that holds them (*grain*).

## The drive

### Blocking drive

1. *(staged)* Before anything: `capital terms` shows the page marked *not in effect*; `capital on` refuses (terms not
   posted / rate unset); a person not holding Minister of Finance is refused `capital on` by the office check.
2. *(staged)* The Minister of Finance (the vacant seat's default holder) posts the terms and `capital rate 1`;
   `capital on` — the reply names the time it applies.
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
9. *(staged)* `capital reverse` → a reversing line; both lines show; the band falls.
10. *(staged)* `capital rate 2` mid-broadcast → later gifts at 2, earlier lines unchanged.
11. *(staged)* `capital off` → a gift on air mints nothing.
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
- The terms are readable in game and on the web before the first mint, and `capital on` cannot run without them.
- The ledger, held lines and founding-supporter marks survive a restart, the nightly reset and a fresh start's carry-over.
- No live mint happens before hosting, the archive, a passed drill and the lawyer's read — the faucet ships off.

## Owner rulings (2026-12-10)

1. **The rate is 1** unit per net US dollar.
2. **No decay during the beta**; the terms' decay line is struck.
3. **Patreon is a later build**; it is struck from the beta terms until then.
4. **Only US dollars earn standing**; other currencies are recorded as support and earn nothing (supersedes the
   exchange-rate recommendation).
5. **A Twitch sub is valued at its tier's list price less Twitch's share.**
6. **The operator acts are an office's** (the Minister of Finance), never a founder test.

## Cross-references

- [go-live-slate § 8, § 14](../slates/platform/go-live-slate.md) · [giving-slate](../slates/society/giving-slate.md) ·
  `docs/compact/governance/beta-standing-terms.md` (and its compact-law revision) · [cooperative-slate](../slates/society/cooperative-slate.md)
- [influence.md](../subsystems/influence.md) · [chronicle.md](../subsystems/chronicle.md) ·
  [livestream.md](../subsystems/livestream.md) · [streaming.md](../subsystems/streaming.md) ·
  data-and-backups-slate (the gate)
- In flight: build-1 (the floor), build-2 (hosting and capacity)
