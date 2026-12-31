# The standing ledger — every chamber's lines

⭐ **One standing (the owner, 2026-12-11):** standing is one thing in every chamber — Play, Make, Fund. `StandingApi`
(renamed from `InfluenceApi`; `ConsumerApi`, `ProducerApi` and `CapitalApi` folded in) is its only surface: the reads,
the doors the engine's facts come in by, and the **standing ledger** every chamber is lines of. ⭐⭐ **Since Standing —
Make and Play (MR !890) Make and Play are ledger lines too** — the consumer stock and the labor aggregate are retired;
`labor_events` survives only as Make's raw input log ([influence.md](./influence.md) § The labor stock).

A chamber's ledger is kept by the office whose row says it `keeps` that chamber — Fund the Receiver-General, Make the
Prime Minister — which posts its terms, files and reverses its lines, and lists them
(`standing terms|post|withdraw|award|lines|reverse`). **Play has no keeping office**: it is paid only by law, and every
office act on it is refused (`standing-play-no-office`). **Payment integration** — which channel receives, a
platform's split, US dollars — is the stream intake's: it values a gift and hands the ledger a valued Fund gift.

⭐⭐ **The law is the source of every number.** What a line pays, its cap, the half-life, the bands, the week — all are
provisions of the Standing Act (`/compact/law/standing-act`) read through `LawCatalogue` and the settings the law
projects ([app-settings.md](./app-settings.md)). **No code defaults** (D4): absent a provision, its clause pays nothing,
nothing fades, every band reads `dormant`. This doc cites provisions; the numbers are the law's (`standing terms
make|play` prints them).

Fund — real-dollar support given to the stream **while it is live** — becomes **alpha capital standing** under posted
terms that promise only what can be kept. The platform takes no payment: it reads the platforms' own support events,
values what reached the project at net, and credits it at one posted rate. Built by the capital faucet (build 0b,
2026-12).

## The model in one paragraph

Every standing fact is **one line** of the append-only `standing_ledger` (`reset: keep` — the nightly wipe and the
ledger never touch), in one chamber (`stock`: `capital` Fund, `labor` Make, `consumer` Play). A Fund line is keyed on
the giver's **platform identity** (`twitch:<id>`, `youtube:<channel>`, `kick:<id>`); a Make or Play line on the
account's **Compact character** at the time (or `git:<email>` for an unlinked author) — never an account: an account
answers for the identities it has linked and for all its characters' lines, derived when the ledger is folded, so a
re-designated Compact character moves nothing. The fold (`LedgerStandings` / `LedgerFold`, stood at boot as
`StandingApi`'s declared need) sums each chamber: Fund as units × era weight; Make and Play as a **fading sum** — each
line fades at `standing.halfLifeSeconds` (Sched. S.2) from its own `at`, a reversal from the line it reverses, a line
with `fades: false` (membership) never. `StandingApi.standingOf(subject, stock)` reads it **synchronously**, so
`standing`, `score`, the shelf and every house count cannot disagree.

## Two parties, until incorporation

The stream is run personally; the Compact never holds a dollar. Every fact enters as **a report from the receiving
side**: a platform event, or a line the **Receiver-General** files (Offices Act Schedule S.8 — an executive office the
Prime Minister appoints, vacant at install, its duties then the Prime Minister's). The seat holds `/compact/executive/organization/capital` (the
terms draft and the split rows) and `/ops/capital` (the receiving accounts, as pens) through the organization **the
Receivership**. It posts and withdraws the terms and files reversals. It never touches zorkmids. The founder is never a
permission test anywhere in this subsystem: `CompactApi.charterBeneficiary()` reads only **who receives** the
matched-plus-one (founding charter term 3).

## Lines

| kind | chamber | what | units |
|---|---|---|---|
| `gift` | Fund | money on a **receiving channel** (the one each split row names), with `outcome` | only when `minted` |
| `match` | Fund | the founder's equal unit for a minted supporter gift (held gifts too; never the founder's own), citing it | = the gift's |
| `plus-one` | Fund | the founder's one extra unit, once, with the first match | 1.00 |
| `post` / `withdraw` | Fund | the Receiver-General's two acts; the newest is the terms' state | — |
| `award` | Make, Play | a fact the law pays (`rule` cites the clause, `act` the fact — membership, a milestone, moderation pay), or an office's merit award (its reason) | the clause's |
| `draw` | Make | an author's week of play of their content (A.2) or their law-bound code (A.3): `parts` per path or clause, the `meter` (A.4); one per author per week per kind | the parts' sum |
| `trope` | Play | a Schedule C match's pay (`units` gross, `debtPaid` the part that paid debt) or a debt (`debt`) | the entry's |
| `pledge` / `release` | Make | Make promised before it mints (`body` — who pledged), and its release when the act is lifted | — (the pledge book) |
| `reversal` | any | a refund, a chargeback or an office's reversal, citing the line; a line reverses once | negative |
| `close` | — | the week's close (`week`, no holder): written last, once — the close's idempotence key | — |

The fields a Make or Play line adds: `rule` (the citation, `standing-act/B.4`), `act` (the fact — the paid-once key),
`week` (the standing week, named by its opening date), `body`, `parts`, `debt`/`debtPaid`, `fades`, `meter`, and
`outcome` — `capped` (a weekly cap cut it, to zero past the cap: the line says so) or `unlinked` (a draw held for a git
author, no units).

A gift earns nothing — and is still recorded as support — when it is `off-air` (no host on that channel is in any on-air
phase), `no-terms` (none posted, or withdrawn), `not-usd` (only US dollars earn standing), `unpriced` (the split row has
no price for it) or `anonymous`. **Prime subs** are held by Twitch itself (`twitch:prime`): standing claimed by no one,
unmatched, listed by `standing lines twitch:prime` with its total.

Line ids are ledger-wide and print with their chamber's letter, four digits (`#f-0031`, `#m-0007`, `#p-1101`; `#0007`
and `7` also parse). Units are stored in centi-units and money in cents; `kept` rounds half up, `net = paid − kept`,
`units = net × rate` rounded half even. Make and Play print whole units, Fund to the cent.

## Play — what the law pays a player

Play is paid only by the Standing Act, through three doors (`StandingApi`):

- **`fact(StandingFact)`** — the engine's statutory facts: `first-arrival` (an account's first arrival → the
  **membership** line, B.4, once, `fades: false`), `first-walk` (a character's first walk into a place B.2 names, from
  the map's new `walked` claim → a **milestone**; its `act` names the place, and the ledger names it — *Dave's Bar
  found*), and `report-resolved` (Make, below). Gated to the Avatar for its own account, `NavigationLogic` and
  `ModerationLogic`. A clause that pays `once` is keyed by its fact's act (`first-arrival:account:<id>`), held in the
  fold's paid set and rebuilt by a refold.
- **`tropeMatched(TropeMatch)`** — the narrative matcher's fourth write ([narrative.md](./narrative.md)): a Schedule C
  entry naming the trope **and its digest** pays the role it names (`pays: every` — once per act; `once`; or
  `once-per-other`), cut by the entry's weekly cap and the account's (C.1). Two checks keep a role from paying itself
  (D17): a seat an award clause pays for resolving reports earns no Play for the same resolution, and a match at a
  node whose title the account holds pays nothing.
- **Debt** — an entry marked `debt` (the broken promise, the slight) records debt against the role, up to the
  ceiling (C.2). Debt is its own fading sum per holder; **every fading Play line pays debt first** (membership never).
  Debt does **not** reduce the Play figure — it is shown beside it (`PlayParts.debt`) — and is told by a reason row
  named for the closing beat (`standing-debt-<beat>`; only `standing-debt-break` ships, so a debt on another beat is
  recorded and told nothing — the kernel names no trope).

A moderation act that is **lifted** (`settled(act, 'lifted')`) reverses each Play line paid on its `resolve` beat by its
credited part (`units − debtPaid`): what paid debt stays paid.

## A holder is told

Support that becomes standing is **news of the account** (`SocialApi.notice`, the kind `/platform/news/standing`), told
where a holder's answer changes: at a link, a step-up, a chosen Compact character or a return (`accountChangedImpl`,
several gifts summed into one line), and at a gift's own write when its giver already answers to an account
(`recordImpl`). *You have 12 capital standing from the $25 you gave on Twitch.* The figures are the ledger's: units at
their era's weight, which is what `standing` shows, and what the giver paid, or what reached the project where the
platform reports no price. A reversed gift that counted for somebody tells them so (`reverseImpl`). Told outside the
ledger's writer, and never for a gift that counts for nobody, one that earned nothing, the founder's match, or Make and
Play, which change all the time and are read with `standing`. A holder that moves between two characters of one account is
no news; one unlinked and linked again is told again, because it counts again.

## Make — pledged, then minted

Make reaches the ledger three ways: the week's **draw** ([influence.md](./influence.md) § The labor stock), **moderation
pay** (B.1), and an office's **merit award** (B.3). The draw credits nobody for unreleased work — a path under `/home/`
or `/studio/` (a studio is a group's home; published work earns at its released path — [provenance.md](./provenance.md)).

- **Pledges.** Make that is promised before it is earned is a `pledge` line first, under a ceiling: moderation pay is
  pledged until the hold or its case is **final** (`ModerationApi.finalityOf` — the record alone: an ended hold stands, a
  `lapsed` case stands, a seat's own `--lift` and a court's lift are `lifted`); a merit award is pledged by the body B.3
  names (`/compact/executive`) up to its ceiling, and minted at the week's close. Absent B.3, `standing award make` is
  refused (`standing-award-not-seat`). `settled(act, outcome)` (gated `ModerationLogic`) mints or releases by the act
  that caused the pledge; a pledge whose hold simply ends is minted **when somebody next reads** — the pledge book, the
  holder's ledger, or the week's close — never by a timer.
- **What resolves a report** (B.1's trigger): an act taken `--report` (a hold is pledged; a delete, an eject or a
  sentence stands at once), a mode answering a report, and `mod dismiss` / `--false-positive` / `--release`. Flags
  count with reports. One resolution pays once.
- **The pledge book** — `standing pledges [<body>]`: one row per pledging clause, at zero when nothing is outstanding;
  B.1's bodies read as one row, `moderation`; a body is named by `GrammarApi.nameAmong` over the row's word and its
  bodies' last segments.
- **`reverse` on an unminted pledge** writes a `release` citing it; a minted award reverses as any award.
- **The weekly cap** of a capped clause is the mint week's, summed over the account's lines under that clause.

## The week's close

`StandingApi.closeWeek(week?)` → `WeekClose {closed, minted, drawn}`. A `StandingWeek` (`lib/standing/StandingWeek.ts`)
is a real-time week opening at the zoned weekday and hour of A.1, named by its opening date. The close, per ended week:
keep the week's play buckets; settle final pledges; mint the merit awards pledged before the week's end; write the
content and code `draw` lines; write the `close` line — **a week closes once**. `StandingApi.armWeekly()` (from
`WorldClockRegistry.registerSystemSchedules`, after the packs install) closes every owed week oldest first — a missed
Saturday closes at boot — then arms the next close a second past the week's end; absent the law's week it looks again
in an hour. `testharness close-week` forces the current week.

## The data

- **The terms** — `/compact/executive/organization/capital/terms/alpha` (kind `capital-terms`, a `paper` kind shipped in-tree as `terms/`): the
  text, `short`, `tickerLine`, `rate` (units per net US dollar) and `era`. `standing post fund` freezes it as an `edition`
  and writes a `post` line; **posting is the switch** — no flag, no setting.
- **The splits** — `/compact/executive/organization/capital/splits/<service>` (kind `capital-split`, in-tree `splits/`): `channel` (the
  receiving channel's handle — absent, nothing on that service is recorded) and dated `effective` entries of products
  (`netEach`, or `price`/`prices` by tier/`levels` by membership level with `kept`, or only `kept` when the platform
  sends the amount), each with its `label`, `words` and optional `held` templates. A past line keeps the split it was
  valued under.
- **Eras** — `/compact/eras/<key>` (kind `era`, the compact-law pack, `dir: eras`): `weight` (alpha = 1 until
  ratification). Not under the Receiver-General's title — the holder of `/compact` (the Prime Minister's seat, as for
  `/compact/law`) writes it.

## The surface

Self-only, reading whoever is acting:

- **`standing`** — one Api read, `StandingApi.readout()` (built on `standingForHost` ×3, so `standing`, `score` and the
  shelf cannot disagree): Play split into membership and places, with any debt beside it; Make; Fund's band and alpha
  units. On a character that is not the account's Compact character it says where the figures are shown.
- **`standing --ledger [--chamber <c>]`** — every chamber newest first: Make and Play in columns
  (`#p-1101  12-21  membership  +10  Standing Act — first arrival · never fades`), trope and moderation-pay lines grouped
  by (provision, week), draws by week (`#m-0007  week of 12-19  draw as content author  +12720  Standing Act Sched.
  A.2`); Fund in its own words. Pledges and releases are the pledge book's, not the ledger's.
- **`standing --held`** — Fund's gifts that earn nothing, **and Make held for an unlinked author**: a week's draw for a
  git author no account had linked, held by `git:<email>` with no units; it shows once the account's GitLab link
  verifies that email, and is never claimed backward ([provenance.md § Authorship from git](./provenance.md)).
- **`standing receipt <#line>`** — the line's arithmetic, opened as a **`receipt` card** (`ReceiptFrame`: ref, heading,
  lines, commits — no path of any kind). A Make `award` line is public (the award log's) and names no one (*the
  Constabulary seat*); any other line opens only for its holder's account (`standing-receipt-not-yours` for Play,
  `standing-not-yours` otherwise). A trope or moderation-pay line opens its whole (provision, week) group. A draw names
  its places and wiki texts each, folds every other path into *the things used*, counts buckets from the raw facts,
  and is printed *provisional (alpha meter)*; a developer draw names each clause's law (`LawCatalogue.titleOf`) and its
  verified commits. Moderation pay splits by how each resolution stood (`ModerationApi.howStoodOf`).
- **`standing awards [--week <date>]`** — the **award log**: the week's Make `award` lines — moderation pay one row
  per recipient (the Compact character's public name), a merit award one row per line with its reason; reversals are
  not netted out.
- **`standing pledges [<body>]`** — the pledge book (above). **`standing terms [fund|make|play]`** — Fund's posted terms
  (the same page as `GET /api/front/terms` and the front page's `?terms`); Make's and Play's are the Compact law's own
  provisions for that chamber, each as `<text> (Standing Act <id>)`.

**`StandingApi.unclaimedFund()`** (Public) is the one figure a signed-out visitor reads: the Fund standing held on
platform identities no account has linked, whole units, no holder. The fold keeps it as it re-answers holders, so a link
moves it with no scan.

The keeping office's acts: `standing post fund`, `standing withdraw fund`, `standing award make <who> <units>
<reason…>`, `standing lines <who> [--chamber]`, `standing reverse <line> <reference> <reason…>` (the subcommands'
chamber argument is named `which` in the views). The ticker carries the terms' `tickerLine` while posted, only on a host
whose own channel receives. The founding-supporter deed (*"Became a founding supporter of Pantera's Box, during The
Bobalu Show."*) is derived from the ledger: written on the Compact character's body at once when it is in the world,
else at its next login.

## The code

`api/standing.ts` (`StandingApi`) → `platform/idea/api/StandingLogic.ts` (the ledger, Play, pledges, the close, the
draw's arithmetic, receipts) and `LaborLogic` (the play buckets); the fold on
`platform/idea/standings/LedgerStandings.ts` (`LedgerFold`: the fading sums, debts, the paid-once set, the pledge
book); `lib/standing/StandingLine.ts` (the record), `lib/standing/StandingWeek.ts`; `lib/livestream/CapitalSplit.ts`
(the intake's valuation). The law: `platform/idea/catalogue/LawCatalogue.ts` over `lib/governance/Law.ts`.
`StreamLogic.dispatchSupport` values every money event and hands it to `StandingApi.recordGift` **before** its no-host
return; the three readers pass raw money (`NormalizedSupport.money`) and the platform's event id (a redelivery is one
line). `accountChanged` re-answers an account at every link, unlink, YouTube step-up, Compact-character designation and
login; `recompute` refolds at boot (in a root of its own) and after `RecordApi.wipe`.

## Pitfalls

- **A missed `accountChanged` is a silent wrong vote.** Anything new that writes an `AccountLink`, a
  `youtubeChannelId` or the Compact character must call it.
- **Kept records, wiped accounts.** The ledger and `labor_events` are `reset: keep` while `users` and `account_links`
  are wiped when the nightly reset is on: identity-keyed lines outlive their accounts (releases-slate's open item).
- **The fold warms from the whole ledger** — Play writes up to ~35 lines an account a week; compacting fully decayed
  lines is a deferred seam.
- **No platform sends refunds on the reads we hold.** Every reversal is `standing reverse`; `reverse(…, by: 'platform')`
  is a seam nothing calls.
- **Twitch renewals arrive only when shared in chat**; YouTube's chat read ends with the stream, so off-air YouTube
  money never arrives at all.
- `standing lines <who>` and `standing award` find a character only while it is in the world; a platform handle finds anyone.
- **A milestone fires on a NEW `walked` claim** — its `once` is structurally redundant there; out and in again pays
  nothing either way.

## Open — lines the surface never worded

Salvaged from the build's plan at retirement (MR !890). Each prints a minimal or generic line today:

- a debt on any beat but `break` (the Slight) is recorded and told nothing; a pure debt line has no `--ledger` row;
- the singular *"1 resolution awaiting its case or hold"*; `standing pledges <body>` naming no row prints the heading
  and the mint only; `standing award make`'s success line does not say *pledged*;
- `--held`'s draw row carries no figure;
- moderation pay's receipt names only *unchallenged · pleaded · dismissal* — upheld, varied, lapsed, false positive,
  release, mode and at-once acts are in the total and named nowhere (`howStoodOf` already tells them apart);
- receipt arithmetic phrasings, the heading-only receipts (membership, milestones, merit, Fund, pledges, releases),
  *§ sale conserves* (a provision has no heading to cite), and a content receipt's card naming the commit its credit
  was READ at, not the commits that wrote the row (`gen:authorship` records no per-row commit list).

## History

- **2026-12 — built** by the capital faucet; in its review, one standing (rulings 14–16): the four standing Apis became
  `StandingApi`, the capital ledger the standing ledger, `capital …` the `standing` subcommands, and merit awards shipped.
- **Standing — Make and Play** (MR !890, `86db7d5e61..5aa4de33a3`): Make and Play became lines (membership,
  milestones, Schedule C tropes and debt, moderation pay, merit pledges, the week's draw); the consumer stock, the labor
  aggregate and `participation.*` retired; pledges and the pledge book, the week's close, receipts and the award log;
  every number moved into the Standing Act.
