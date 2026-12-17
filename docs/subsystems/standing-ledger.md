# The standing ledger — and capital standing

⭐ **One standing (the owner, 2026-12-11):** standing is one thing in every chamber — Play, Make, Fund. `StandingApi`
(renamed from `InfluenceApi`; `ConsumerApi`, `ProducerApi` and `CapitalApi` folded in) is its only surface: the reads,
the earning sources' seams, and the **standing ledger** every chamber's awards are lines of. A chamber's ledger is kept
by the office whose row says it `keeps` that chamber — Fund the Receiver-General, Make the Prime Minister — which posts
its terms, files and reverses its lines, and lists them (`standing terms|post|withdraw|award|lines|reverse`). An office's
**merit award** (`standing award make <who> <units> <reason…>`) is a line held by the character's identity and adds to
Make beside the engagement log's figure (no tap writes it at go-live — floor D28). **Payment integration** — which channel receives, a platform's split, US
dollars — is the stream intake's: it values a gift and hands the ledger a valued Fund gift.

Real-dollar support given to the stream **while it is live** becomes **alpha capital standing** — a supporter's weight in
the Capital House — under posted terms that promise only what can be kept. The platform takes no payment: it reads the
platforms' own support events, values what reached the project at net, and credits it at one posted rate. Built by the
capital faucet (build 0b, 2026-12).

## The model in one paragraph

Every real-dollar fact is **one line** of the append-only `standing_ledger` (`reset: keep` — the nightly wipe and the
ledger never touch). A line is keyed on the giver's **platform identity** (`twitch:<id>`, `youtube:<channel>`,
`kick:<id>`), never an account: an account answers for the identities it has linked, derived when the ledger is folded.
So a gift from an unlinked viewer, a wipe and a fresh start are the same case — linking attaches every held line, with
its original broadcast and era. The fold (`LedgerStandings`, stood at boot as `StandingApi`'s declared need) sums each
Compact character's units × its era's weight; `StandingApi.standingOf(subject,'capital')` reads it **synchronously**,
so `standing` and the Capital House count cannot disagree.

## Two parties, until incorporation

The stream is run personally; the Compact never holds a dollar. Every fact enters as **a report from the receiving
side**: a platform event, or a line the **Receiver-General** files (Offices Act Schedule S.8 — an executive office the
Prime Minister appoints, vacant at install, its duties then the Prime Minister's). The seat holds `/compact/capital` (the
terms draft and the split rows) and `/ops/capital` (the receiving accounts, as pens) through the organization **the
Receivership**. It posts and withdraws the terms and files reversals. It never touches zorkmids. The founder is never a
permission test anywhere in this subsystem: `CompactApi.charterBeneficiary()` reads only **who receives** the
matched-plus-one (founding charter term 3).

## Lines

| kind | what | units |
|---|---|---|
| `gift` | money on a **receiving channel** (the one each split row names), with `outcome` | only when `minted` |
| `match` | the founder's equal unit for a minted supporter gift (held gifts too; never the founder's own), citing it | = the gift's |
| `plus-one` | the founder's one extra unit, once, with the first match | 1.00 |
| `reversal` | a refund or chargeback, citing the line it reverses — and its match's reversal; a line reverses once | negative |
| `post` / `withdraw` | the Receiver-General's two acts; the newest is the terms' state | — |

A gift earns nothing — and is still recorded as support — when it is `off-air` (no host on that channel is in any on-air
phase), `no-terms` (none posted, or withdrawn), `not-usd` (only US dollars earn standing), `unpriced` (the split row has
no price for it) or `anonymous`. **Prime subs** are held by Twitch itself (`twitch:prime`): standing claimed by no one,
unmatched, listed by `standing lines twitch:prime` with its total.

Line ids are ledger-wide (`#1031`, printed four digits). Units are stored in centi-units and money in cents; `kept`
rounds half up, `net = paid − kept`, `units = net × rate` rounded half even.

## The data

- **The terms** — `/compact/capital/terms/alpha` (kind `capital-terms`, a `paper` kind shipped in-tree as `terms/`): the
  text, `short`, `tickerLine`, `rate` (units per net US dollar) and `era`. `standing post fund` freezes it as an `edition`
  and writes a `post` line; **posting is the switch** — no flag, no setting.
- **The splits** — `/compact/capital/splits/<service>` (kind `capital-split`, in-tree `splits/`): `channel` (the
  receiving channel's handle — absent, nothing on that service is recorded) and dated `effective` entries of products
  (`netEach`, or `price`/`prices` by tier/`levels` by membership level with `kept`, or only `kept` when the platform
  sends the amount), each with its `label`, `words` and optional `held` templates. A past line keeps the split it was
  valued under.
- **Eras** — `/compact/eras/<key>` (kind `era`, the compact-law pack, `dir: eras`): `weight` (alpha = 1 until
  ratification). Not under the Receiver-General's title — the holder of `/compact` (the Prime Minister's seat, as for
  `/compact/law`) writes it.

## The surface

`standing` (the Fund line: a band bar and its alpha units), `standing --ledger`, `standing --held` — self-only, they
read whoever is acting. `--held` lists Fund's gifts that earn nothing **and Make held for an unlinked author**: a
week's content draw for a git author no account had linked, held by `git:<email>` with no units (outcome
`unlinked`); it shows once the account's GitLab link verifies that email, and is never claimed backward
([provenance.md § Authorship from git](./provenance.md)). `standing terms` (the same page as `GET /api/front/terms` and the front page's `?terms`), and
the keeping office's `standing post fund`, `standing withdraw fund`, `standing award make …`, `standing lines <who>`,
`standing reverse <line> <reference> <reason…>`. The ticker carries the terms' `tickerLine` while posted, only on a host whose own
channel receives. The founding-supporter deed (*"Became a founding supporter of Pantera's Box, during The Bobalu
Show."*) is derived from the ledger: written on the Compact character's body at once when it is in the world, else at
its next login.

## The code

`api/standing.ts` (`StandingApi`) → `platform/idea/api/StandingLogic.ts` (the ledger), `ConsumerLogic` and
`ProducerLogic` (Play's and Make's earning sources); the fold on `platform/idea/standings/LedgerStandings.ts`;
`lib/standing/StandingLine.ts` (the record); `lib/livestream/CapitalSplit.ts` (the intake's valuation).
`StreamLogic.dispatchSupport` values every money event and hands it to `StandingApi.recordGift` **before** its no-host
return;
the three readers pass raw money (`NormalizedSupport.money`) and the platform's event id (a redelivery is one line).
`accountChanged` re-answers an account at every link, unlink, YouTube step-up, Compact-character designation and login;
`recompute` refolds at boot and after `RecordApi.wipe`.

## Pitfalls

- **A missed `accountChanged` is a silent wrong vote.** Anything new that writes `User.*ProfileId`, a
  `youtubeChannelId` or the Compact character must call it.
- **No platform sends refunds on the reads we hold.** Every reversal is `standing reverse`; `reverse(…, by: 'platform')`
  is a seam nothing calls.
- **Twitch renewals arrive only when shared in chat**; YouTube's chat read ends with the stream, so off-air YouTube
  money never arrives at all.
- `standing lines <who>` and `standing award` find a character only while it is in the world; a platform handle finds anyone.

## History

- **2026-12 — built** by the capital faucet; in its review, one standing (rulings 14–16): the four standing Apis became
  `StandingApi`, the capital ledger the standing ledger, `capital …` the `standing` subcommands, and merit awards shipped.
