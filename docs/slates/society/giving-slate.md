# Giving slate — patronage anywhere becomes standing here

> **Status: UNBUILT** — the identity half exists: Google, Twitch and
> Kick login with account linking, encrypted tokens, the Twitch EventSub
> plumbing relay chat rides →
> [connection.md](../../subsystems/connection.md),
> [streaming.md](../../subsystems/streaming.md); the stake ledger is
> designed and unbuilt → [cooperative-slate](./cooperative-slate.md)
> ⭐ **Offerings (2026-11-08):** bounded windows, two pools (recurring rate-locked ·
> bits discovered), founder matched-plus-one held to 1.0 — § Offerings. Launches with
> the Twitch stream after New Year, **once the stream proves sustainable** (the stream
> launches first, with no offering).
> **Left:** reading patronage off Twitch, YouTube, Patreon (and later
> Kick) · converting it to dollars **at net** — what reached the
> commons — with the platform's cut shown · attribution by claim: a
> held gift attaches when its giver signs in with or links that account
> · YouTube channel linking and Patreon linking (the two prerequisites)
> · the stake ledger's first slice (time-bucketed, concave,
> append-only, reversing entries) · recognition on stream and in the
> world · the wording and the operating-agreement prerequisite
> **Size:** a build

**Captured 2026-10-17.** The founder, on why this cannot wait for the
monetization push the broadcast-patronage track had queued:

> *"the worst thing in the world is to have people that want to give you
> money and not having a channel for them to do that. if people dono the
> stream … in a way that is attributable to their character in game, we
> can give them actual capital standing for it. in fact that may be the
> first thing people engage with in the game"*

And on how — **the platform takes no payments itself**:

> *"I would probably want to translate regular twitch/youtube/kick
> patronage into a dollar value and then award them standing as if they
> dono'd that in dollars. maybe we might also set up a patreon … as a
> streamer I'd rather incentive youtube and kick."*

⭐⭐ **Giving is the first act of play**, not an afterthought bolted onto
a stream. Patronage on any platform is recorded; it *counts* once a
character claims it — so the step that turns standing on is linking
your account, which is the rung on [the studio's ladder](../platform/studio-slate.md)
where a viewer becomes a player. Watch the demo → give where you already
are → link that account in the client → your standing is on the ledger
and your name on the stream → you are playing while you watch.

Related: [cooperative-slate](./cooperative-slate.md) (the stake ledger,
the two markers, the concave curve, mint-at-launch),
[company-and-capital.md](../../company-and-capital.md) (capital standing
and why it is not a security), the
[founding charter](../../compact/governance/founding-charter.md) (matched-plus-one),
the [broadcast-patronage track](../../tracks/broadcast-patronage-track.md)
Phases 4–5 (pulled forward; one locked decision reopened),
[auth-providers-slate](../platform/auth-providers-slate.md) (YouTube as a
linkable provider), [broadcast-ready](../platform/broadcast-ready-slate.md) §
multistreaming, [banking.md](../../subsystems/banking.md) (the
conservation chokepoint this slate never touches).

---

## ⚠ The decision this reopens

The track locked payment intake to **Twitch-native only**. Reopened
2026-10-17: a YouTube viewer cannot give through Twitch, the founder
would rather steer patronage *toward* YouTube and Kick, and Patreon is
the place a streamer's audience already expects to give outside the
stream platforms. The track is amended to point here.

## The channels — read, never collected

| channel | what is read | how it arrives | prerequisite |
|---|---|---|---|
| **Twitch** | subs, gift subs, bits | EventSub (the relay's plumbing) | — (Twitch login + linking ship) |
| **YouTube** | memberships, Super Chat, Super Thanks | the YouTube API alongside relay chat | ⚠ **YouTube channel linking** — Google login stores no channel today |
| **Patreon** | pledges, per member, per month | Patreon's webhooks + OAuth | ⚠ **Patreon as a linkable provider** |
| **Kick** (later) | subs | Kick's webhooks | — (Kick login ships); off until the founder streams there |

- **The platform never takes a payment.** No checkout, no processor, no
  card data, no refunds to issue — the platforms do all of it, and this
  build reads their events.
- **Third-party tip services (Streamlabs, Ko-fi) are not a channel**:
  they carry a free-text name, and nobody can prove a gift was theirs.

## ⭐⭐ At net — what reached the commons

A gift converts to dollars at **what actually reached the project**,
not what the giver paid. Roughly, and to be read from each platform's
current terms at build time:

| channel | reaches the project |
|---|---|
| Kick subs | ~95% |
| Patreon | ~85–90% after its fee and processing |
| YouTube memberships, Super Chat, Super Thanks | ~70% |
| Twitch subs | ~50% standard; bits ~$0.01 each |

- **Lens 1 decides it:** net is derivable from the platform's published
  split; gross would credit money the commons never received.
- ⭐ **It is the founder's incentive stated as a fact, not a penalty.**
  *"A YouTube membership puts more into the project than a Twitch sub"*
  is simply true, and can be said on stream. Nobody is punished for
  liking Twitch's community; the platform's cut is made visible.
- ⚠⚠ **The cut is always shown.** Two people who each paid $5 see
  different standing, so every ledger line reads *paid $5.00 on Twitch ·
  Twitch kept $2.50 · $2.50 reached the commons*. Shown that way the
  difference is a civics lesson; hidden, it would read as unfair.
- The split table is **data** — one row per channel, amended when a
  platform changes its terms, with the date it took effect. A past entry
  keeps the split it was recorded under.

## ⭐⭐ Claims — patronage before you play counts later

Every channel reports the giver's **platform account**, never a
character. A gift is recorded against that account and **held**. When
that person signs in with (or links) the account, every held gift
attaches to their character — **claiming is a proof, not a request**:
the login *is* the proof, so no form, no ticket, no matching by name.

- Held standing is visible to its giver as held (*"link your Twitch to
  claim $12.50 of standing"*) — the invitation to play, honestly worded.
- A gift never claimed stays on the ledger as given, attributed to the
  platform handle. Nothing is lost; it counts for nobody.
- One character may link several platforms; their gifts sum.

### ⭐⭐ Holds never expire, and survive every wipe (2026-12-05) **[DECIDED — the owner: *"yeah okay this sounds good"*]**

The owner: *"do they have to claim during the offering window? … hold claims past their close … I really need to be able
to wipe most of the database or source code and replace it wholesale … when they sign back in after a wipe, as long as
its with the same email/identity they'll get their capital standing back."*

1. **No claim deadline.** The gift is made inside the window and its **era stamp is the gift's time**, never the claim's.
   A claim months later earns the founding-era standing exactly as if the giver had signed up that night. A deadline
   would punish the people we most want to convert (lens 3b).
2. **A hold never expires, and survives a fresh start by carry-over**
   ([data-and-backups-slate § 3](../platform/data-and-backups-slate.md), on `design/2026-12-05-data-and-backups`):
   the full backup records the ending epoch, and the new world opens each standing ledger with one opening entry per
   person. **An unclaimed hold is one of those entries**, keyed on the giver's Twitch, Kick or Google identity rather
   than an account, so a wholesale wipe and a rebuild from git carry it exactly like claimed standing. Signing up with
   the matching identity attaches it, whenever that is.
   - **The nightly wipe is not a fresh start** and grants no exemption (the archive and the wipe never read each other,
     data-and-backups ruling 1). It is temporary and ends when the livestream starts, which is when the offering window
     opens, so no hold should ever meet it. ⚠ If gifts are taken while the wipe still runs, that ordering is the
     owner's call.
3. **Backups are the record of standing; claims are not a second one.** The backup holds every account, login,
   character and ledger; carry-over reads it. A parallel claims record of the same standing would drift. **A claim
   stays what it is: standing waiting for a person**, and once claimed it is ordinary standing.
4. **Capital standing only, for now.** It is what the first months care about. A stability target for the demo
   instance (what else survives, once there is content to engage with as consumer or labor) is a later conversation.


## The ledger — the cooperative slate's slice, now

- **An honest counter per identity** — lifetime total and recurring
  rate, **time-bucketed** (credit per month given, not per dollar) and
  **concave**. Patreon's monthly pledges and YouTube memberships are
  exactly the shape the curve rewards.
- **Append-only.** A refund, a chargeback or a platform's reversal is a
  **reversing entry**, never an edit; the giver sees both lines.
- **Nothing is governed yet.** Entries convert to standing when the
  government that reads them comes online (mint-at-launch).
- **Matched-plus-one** ships with it.
- The firewall line item holds: standing is influence, never in-world
  currency or gameplay advantage, and the bank ledger is never touched.

## ⭐⭐⭐ Offerings: rounds, two pools, the rate lock **[DECIDED — the owner, 2026-11-08]** — supersedes the always-on faucet above

The ledger above credits every gift, always. The owner replaced that with **bounded
offerings at intervals**, for the Twitch launch after New Year: *"the whole hook is that
your twitch subs and bits can earn you standing in the game. so I need some kind of
either initial offering terms to cover my live stream donos or … some kinda window where
money earns you standing vs just going into the budget as income."* At-net conversion,
held claims, reversing entries, the wording rules and the firewall all stand.

- ⭐⭐ **The window is the live broadcast (2026-11-29 — the owner).** *"I kind of want to make the offering window
  the livestream broadcast and any dono outside that mints no standing. just to try to create an audience for the
  broadcast. I doubt I'd get outside donos anyway but this also prevents someone from dumping a huge dono in patreon and
  swallowing the whole offering."* So an offering round **is a broadcast**: **one-time gifts** (bits, donations, gift
  subs) and **new rate locks** earn capital standing **only while the stream is live**; anything off-air is income and
  earns nothing. Each broadcast is a round with **its own fixed pool**, so even a large live gift shares that pool and
  cannot swallow the offering. ⚠ **One reading to confirm:** a rate lock opened on air **keeps paying at its locked rate
  on its monthly renewals**, wherever they fall — that is the lock's promise (below); a recurring sub *started* off-air
  opens no lock. (The bullets below are the 11-08 design; *window* now means *broadcast*.)
- **An offering is a window.** Inside it, money earns capital standing; **outside it,
  money is income and earns nothing**, ever, retroactively included. It is still recorded
  as given, with the cut shown. A viewer who never links an account is just supporting
  the stream: their gift is held, counts for nobody, and that is fine. The owner: *"the
  risk is that no one donos until there's an offering … but that at least gives us demand
  signals that are valuable."*
- **A gift in the window counts even if it is claimed later.** Subscribe in January,
  link your Twitch in March, and you share January's round.
- **Two pools per round**, because the owner wants recurring patronage and gift subs
  over bits (*"they build community"*), and *"if we can't guarantee a recurring dono will
  mint the same amount of standing every month the value proposition changes"*:
  1. **Recurring and gift subs: a posted price, rate-locked.** Each round posts X units
     per net dollar per month. A patron who starts recurring in the round **keeps that
     rate every month for as long as they keep giving, until 1.0.** A lapse re-enrolls
     at the current posted price. Gift subs earn the posted price, credited to the
     gifter (never the recipient).
  2. **Bits and one-time gifts: a fixed pool of units**, shared at the round's close.
     Pool units ÷ net money in is the round's **discovered price**.
- **The next round's posted price is set from the last discovered price**, within a
  bounded step. Demand reads off the bits pool; recurring patrons are insulated from it.
- ⛔ **SUPERSEDED 2026-12-06 (owner): capital launches 1 for 1, linear** — *"I need the money and I don't want to discourage large donos"*; a curve favoring many small gifts is a later change the community may agree to (draft constitution III.4 leaves the method to law). The original line: **The concave curve applies per patron per month**: $50 a month earns meaningfully less
  than 10× $5 a month, but the same every month.
- **Bounded issuance.** New rate locks open only in windows. Supply = the recurring rates
  × their months, plus one fixed pool per round, so issuance is predictable.
- **Honest urgency.** Windows are announced in advance and run fixed lengths. No
  countdown pressure on stream; the calendar is the hook.
- ⚠ **A rate lock is a promise.** An early posted price that proves generous holds until
  1.0. That is intended: founding members get the better deal.
- **Founder majority until 1.0** is the founding charter's matched-plus-one (term 3),
  unchanged; its sunset at ratification (term 4) means **ratification is held at 1.0**,
  where the owner negotiates with *"whatever constituents we have at that point."* ⚠ The
  charter's text should say so when it is next amended.

### ⭐⭐ Posted, and easy to digest **[DECIDED — the owner]**

The owner: *"it's a lot more math but as long as all this stuff is posted and easy to
digest I dont mind it it's actually somewhat I dunno honest representation of what
democracy gets you, long contracts with lots of nooks and crannies."*

Every term is published as readable content: the window dates, both prices, the pool
size, the curve, the step bound, matched-plus-one, the sunset. Each patron's ledger
shows their own lines in the same words. This is the standing-mint slate's rule applied
to money: legibility is the only lever we have (Part 6). A term that is not posted does
not exist.

### Before the first round opens

⭐⭐ **The stream launches first; the offering waits (the owner, 2026-11-08).** *"I'm not
gonna do any of this before I start livestreaming. I dont even know if I'll have the
willpower to keep up a weekly stream for more than a month … I'm not gonna go setting up
bank accounts and corporate accounts until I actually have demand and I've proven I can
keep up the demands regular livestream schedule on top of the regular commitment I give
to development every week."*

- ⭐ **2026-11-29 — alpha capital standing mints from the first live broadcast** ([go-live-slate § 8](../platform/go-live-slate.md)): era-stamped, one posted rate, no promise past 1.0 — so it is not an offering, and the rule below still holds for the offering proper.
- **Until incorporation there is no offering.** Gifts are plain support for the stream,
  exactly as money outside a window already is, and are said to be so on stream.
- ⛔ **No promise that pre-offering gifts count later.** That would be a backdoor
  offering with no entity behind it; retroactive credit is already ruled out.
- **The trigger for round 1:** a regular stream schedule kept up alongside development,
  real demand (people asking how to earn standing is that demand), and **a patronage
  ledger that survives the nightly reset** (the demo world wipes every night). Then the
  LLC, the business bank account, and round 1 as designed above. The owner: *"if I start
  the livestream and people are like 'hey wheres my standing' then I'll prioritize all
  the stuff we need to stand that up."*
- **The ledger is keep-on-reset from its first entry.** Patronage records are real-money
  records and are never wiped, even while the world resets; the collection's reset
  disposition is *keep* (the record layer's policy). Standing as voice waits for world
  persistence, which waits on resilience and the compute budget (*nothing is governed
  yet*, above).
- **The stream starts New Year's 2027**, the first anniversary of this iteration of the
  project.
- The stream also frames the instance: *"the only running instance of the platform is
  there to market the livestream or rather 'organize' is a better framing of which
  managing income and expenses as a community is part of what's on offer."*


- ⚠⚠ **Incorporate first.** A round sells governance voice for money, so the entity
  whose governance it is, and an operating agreement defining the units as non-economic
  governance units ([company-and-capital.md](../../company-and-capital.md) Part 3, the
  ladder's first rung), come before the first credited entry. An LLC takes days. A
  lawyer reads the offering's wording once. The owner: *"this is reason why I probably
  should incorporate when real money starts flowing in."*
- **The livestream is the company.** The owner: *"the game isn't really the company, the
  livestream is the company, it's just running the platform that provides the compact
  for governance."* Capital standing is voice in Pantera's Box, through the Compact.
- The value and risk on offer are [business-model.md](../../business-model.md).

## Recognition

- **On stream**: the overlay alert and the herald in the studio name the
  giver — the **character** when claimed, the platform handle when held.
- **In the world**: the giver's standing page lists the entries with
  each cut. A public funders' mark is a community decision, not this
  build's.
- ⚠ Recognition is not renown. Money does not feed the renown
  measurement.

## ⚠⚠ Before the first entry is credited as standing

*Not legal advice — the company doc's own caveat applies.*

- **The wording**: stake, funder, standing — never investor, share,
  equity, return, dividend; on the claim page, the alert, the ledger
  page and the Patreon tiers alike.
- **The operating agreement** says what capital standing *is* before
  the ledger promises it. Recording can start with honest copy —
  *"recorded now; what it becomes is set when the cooperative's charter
  is"*.
- Patronage is the creator's income, never a tax-deductible donation.
- **Patreon tiers sell no perks in the world.** A tier may offer
  out-of-world things (early VODs, a Discord role); it may not offer an
  item, currency, cosmetic or access in Saxonberg.

## The drive

1. A Twitch sub from an unlinked account → held, shown under the handle
   on the overlay.
2. That viewer `!join`s, signs in with Twitch → the sub attaches; the
   ledger line shows paid, Twitch's cut and the net.
3. A YouTube membership → held; the viewer links their YouTube channel
   → attaches at ~70%.
4. A Patreon pledge → linked via Patreon → attaches at Patreon's net.
5. A platform reversal → a reversing entry; both lines show.
6. A second month → a second bucket; a second gift in the same month →
   the same bucket.

## Lens pass

1. **Pedagogy** ⭐ — decides net over gross (derivable), and the ledger
   is a civics object: who funds the commons, what the intermediaries
   kept, and what it buys (a voice, not a return).
2. **Creative expression** — none.
3. **Immersion / participation** — giving is interface-tier; the
   participation is real: a funder of the polity is a hole only a
   person fills.
4. **Values** ⭐ — the claim rule (no matching by name), reversing
   entries, the cut always shown, the wording.
5. **Continuity** — none.
6. **Economy** ⭐ — produces standing; consumes real money the platforms
   collect; the payer is the giver; the demand was there first.
7. **Governance** — the ledger judges no person; the charter decides
   what standing does.

## Non-goals

- **Taking payments** — no checkout, ever, in this design.
- **The government that reads the ledger** — mint-at-launch.
- **Paid perks** in the world, on any channel.
- **Equity or any economic claim.**

## Open questions

1. **Bits and Super Chats to the curve** — what one bit or one Super
   Chat dollar credits against a month's bucket.
2. **Gift subs** — standing to the gifter (who paid), never the
   recipient. Confirm.
3. **The public ledger page** — giver-only, or a public funders list
   each giver opts into?
4. **Patreon's API terms** for reading pledges per member — confirm the
   access a creator account gets.

## ⭐⭐ Transferability — the vote never transfers (2026-11-29) **[DECIDED — the owner: *"yeah write it down"*]**

The owner asked whether capital standing could trade on an open market — *"where we also get the rate from for when
we do public offerings but outside of an offering it trades on a market like any cryptocurrency. I don't want to ever
let people cash out so it's not actually a security but I do want it to represent some kind of equity stake that tracks
the market value of the voting stock"* — and *"I've always been very curious about how this would perform with real
risk."* (Not legal advice; the shape of the question for counsel.)

1. **An open market is a cash-out.** Selling standing to another holder for money *is* cashing out, so *"never cash
   out"* holds only for a **closed** market settled in something that cannot become money.
2. **A real-money market makes it a security.** Sold to raise money, priced by a market, its value tracking the
   enterprise's success from the founder's efforts — the Howey test, and the SEC's March 2026 interpretive release
   (Release 33-11412) puts a token built to track equity in its *digital securities* category. The compliant paths
   (Reg CF, Reg A+, Reg D, a registered venue for secondary trading) are a real company's, at a real company's cost.
   ⚠ **Delaware** governs the entity — a class of voting stock with limited economic rights is possible, and stock
   ledgers on a blockchain have been allowed since 2017 — but federal law governs the **sale**, wherever the entity is
   incorporated. (DAO-specific statutes are Wyoming's, Utah's and the Marshall Islands', not Delaware's.)
3. ⛔ **SUPERSEDED 2026-12-05 (owner) — capital's vote follows its stake, like voting stock.** *"corporations
   work, I'm not trying to overturn centuries of proven capitalist institutions."* Equity that moves without its vote
   is the odd case (founder-control share classes), and it rewards the wrong holder. The protection against capital is
   the other two chambers: the constitution holds only that **labor and consumer influence never transfer** (proposed,
   draft constitution, now II.2), so capital cannot buy them; capital's transfer is statute (the Capital Standing
   Act), when the model earns it. ⚠ Alpha protections built for stake that never moves (decay first) get re-checked
   then. The original item, kept for the record: **The vote never transfers** (lenses 4 and 7). A market in votes is vote-buying built in as a feature, and it
   defeats every protection the [alpha terms](../../compact/governance/alpha-standing-terms.md) rest on: buying from many
   small holders beats the concave curve, a bought vote is not the presence decay measures, and alts undo *the act, not
   the amount* and one Compact character per account. With the founder majority, a buyer buys a stake that can never win.
4. **What the curiosity wants, without moving a vote:**
   - **Price discovery is already designed** — each round's bits pool sets a *discovered price* (pool units ÷ net
     money), and the next posted rate is set from it: a real-money signal with no secondary market.
   - **[CANDIDATE] A zorkmid prediction market on the next offering's discovered price** — the crowd's forecast of the
     rate, real-feeling risk in play money, no votes moved. Safe while zorkmids cannot be bought or sold for money
     (bits never become zorkmids — tipping-slate); ⚠ a gray market in zorkmids would make it real.
   - **Equity markets inside the game** — venture raises in escrow and companies with cap tables in zorkmids
     ([capital-allocation-slate](./capital-allocation-slate.md)); *how it performs with real risk* is what that economy
     will show.
   - **[CANDIDATE] A shadow price** — what alpha standing *would* be worth if it traded, derived from discovered prices
     and published: a scoreboard, not a claim.

## The founding-member mark (2026-12-06) **[CANDIDATE — the owner]**

The owner, finalizing the constitution's founding article: pre-ratification influence is **provisional** (draft
constitution IX.3 — ratification may reset everyone to zero), so the one guarantee on offer to early supporters is *"a
founders badge of some sort … it could just be an NFT we mint and people can value that however they want."* Not
constitutional — *"it's a constitution not a marketing doc."*

- **Where it could live with no new machinery:** a *founding member* **deed in the chronicle**, the append-only
  identity ledger ([chronicle.md](../../subsystems/chronicle.md)). Permanent, and under draft constitution VI.2 (the
  record is closed, never erased) it outlasts the clean slate itself. No badge system exists anywhere yet; a visible
  mark on the profile or `score` card is the display question.
- **An NFT mirror, optionally, later** — a free mint is a collectible; ⚠ a **sold** token edges toward the securities
  line the firewall was about (not legal advice; for counsel).
- **Open:** who qualifies (alpha givers, alpha players, both), what the mark looks like, and whether it is minted at
  ratification or as earned.

## Reuse ledger for the capital faucet (2026-12-10)

For the capital faucet's plan (build 0b, built in MR !822; the plan and requirements are retired, and what shipped is
[standing-ledger.md](../../subsystems/standing-ledger.md)). ⚠ Historical: review folded `CapitalApi` and the per-stock
Apis into one `StandingApi`. Verified against the code at `990e6f5c77`.

| # | the build needs | already doing it | reuse · generalize · new |
|---|---|---|---|
| L1 | an append-only record of dollar facts that survives every reset | `producer_events` / `participation_events` (per-stock logs, but `reset: wipe`); `archive_events` (append-only, `reset: keep`, stores a holder's name beside the id because `users` is wiped); `bank_ledger` (zorkmids, sealed chokepoint — never touched) | **new** collection `capital_ledger` + `CapitalLine`, in `archive_events`' shape; nothing existing holds a dollar |
| L2 | a faucet and formula for the capital stock | `ConsumerApi`, `ProducerApi` → `ProducerLogic`; `InfluenceApi.standingOf` / `standingForAccount` dispatch by stock, capital a zero | **reuse the shape** — `CapitalApi` → `CapitalLogic`; the two zero branches forward |
| L3 | a sync read for subjects who are offline | `ProducerStandings` / `ParticipationStandings` / `RenownStandings` — boot singletons that warm an in-memory aggregate | **reuse the shape** — `CapitalStandings`; no materialized collection (it would be a kept record mirroring wiped accounts) |
| L4 | a frozen, dated copy of the terms at posting | `DocumentApi.freezeEdition` → `edition` (immutable, idempotent by pages) | **reuse** — a posting is a ledger line citing an edition |
| L5 | the draft terms as an editable page | the `paper` trait + `DocumentApi.pagesOf`; `docs/compact/governance/beta-standing-terms.md` (a repo doc, mirrored by `tools/docs-mirror`) | **new kind** `capital-terms` (a declaration, no code) |
| L6 | the net split per platform, dated | none (giving-slate § At net says *data, one row per channel*) | **new kind** `capital-split` + value class `CapitalSplit` |
| L7 | an era and its weight | none (go-live § 8 term 2); law parameters live in the compact-law pack | **new kind** `era`, one row, beside the law |
| L8 | an office that speaks for real dollars, and its pen | `office` rows + `OfficeCatalogue`; `CompactApi.holdsOffice` (a vacant appointed seat's duties rest with its appointer); the Archive: an `Organization` whose appointing authority is the seat, `pack.yaml` title claims, `pen` documents under `/ops` | **reuse** — rows only |
| L9 | who receives matched-plus-one | `OfficeRegistry.founderAccount()` — the one founder recognizer, private, used only to seat the Prime Minister | **generalize narrowly** — one gated read, *who receives*; no `isFounder` |
| L10 | the money on a support event | `NormalizedSupport` and the three readers (!791) hold the tier, the amount and the currency and drop them; `deliverSupport` is the marked seam | **widen** — two optional fields; valuation stays out of `backend/` |
| L11 | a line on the ticker while terms are posted | the crawl's standing sources (`StreamCrawlSource`, `gatherCrawl`) | **reuse** — one source value |
| L12 | the terms on the web, without an account | `FrontRoutes` (`/api/front`), `/api/conduct` + `front/Conduct.tsx` at `/?conduct` | **reuse the shape** |
| L13 | refusals in words | reason rows (`<root>/reasons/<code>.yaml`) + `CommandController.refuse` | **reuse** |
| L14 | a gift from an unlinked account, held | `linkedAccountOf(service, id)`; `stream-arrival` (identity-keyed, hashed, account → key only) | **reuse the read**; the line keeps the plain platform id so the fold can go line → account |
| L15 | attaching on link | `Application.linkProvider` / `unlinkProvider`; `CompactLogic.designateCompactCharacter` | **derive** — no attach record; those sites tell the fold the account changed |
| L16 | the founding-supporter mark | `PersonaMixin.recordChronicleOnce` / `hasDone` (`first-arrival`, the founding deed) — a loaded body only; `chronicles` is wiped | **reuse** — derived from the ledger, written when the Compact character is in the world |
| L17 | knowing a person came in | `Events.PlayerLoggedIn {playerId, userId}` | **reuse** — listen; nothing added to `Avatar` |
| L18 | which broadcast a gift was in, and *on air* | the Rodney app's phase (`onAirHosts`), the broadcast log's title and start | **reuse** |
| L19 | the standing push after a write | `SubscriptionApi.poke(mql, null, {durableSubject})` | **reuse** |
| L20 | staging platform events; forcing the reset | `TestHooks.stageTwitch`, `stageSupport`; `RecordApi.wipe` (no test hook) | **widen** the staging (tier, amounts); **new** `TestHooks.forceReset` |

**Genuinely new:** the ledger and its line; the split and its arithmetic; the era row; the terms kind; one test hook.
Everything else is a shape or a call that already ships.
