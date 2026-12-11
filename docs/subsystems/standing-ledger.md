# Capital — the capital ledger and capital standing

Real-dollar support given to the stream **while it is live** becomes **beta capital standing** — a supporter's weight in
the Capital House — under posted terms that promise only what can be kept. The platform takes no payment: it reads the
platforms' own support events, values what reached the project at net, and credits it at one posted rate. Built by the
capital faucet (build 0b, 2026-12).

## The model in one paragraph

Every real-dollar fact is **one line** of the append-only `capital_ledger` (`reset: keep` — the nightly wipe and the
ledger never touch). A line is keyed on the giver's **platform identity** (`twitch:<id>`, `youtube:<channel>`,
`kick:<id>`), never an account: an account answers for the identities it has linked, derived when the ledger is folded.
So a gift from an unlinked viewer, a wipe and a fresh start are the same case — linking attaches every held line, with
its original broadcast and era. The fold (`CapitalStandings`, stood at boot as `CapitalApi`'s declared need) sums each
Compact character's units × its era's weight; `InfluenceApi.standingOf(subject,'capital')` reads it **synchronously**,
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
unmatched, listed by `capital lines twitch:prime` with its total.

Line ids are ledger-wide (`#1031`, printed four digits). Units are stored in centi-units and money in cents; `kept`
rounds half up, `net = paid − kept`, `units = net × rate` rounded half even.

## The data

- **The terms** — `/compact/capital/terms/beta` (kind `capital-terms`, a `paper` kind shipped in-tree as `terms/`): the
  text, `short`, `tickerLine`, `rate` (units per net US dollar) and `era`. `capital post` freezes it as an `edition`
  and writes a `post` line; **posting is the switch** — no flag, no setting.
- **The splits** — `/compact/capital/splits/<service>` (kind `capital-split`, in-tree `splits/`): `channel` (the
  receiving channel's handle — absent, nothing on that service is recorded) and dated `effective` entries of products
  (`netEach`, or `price`/`prices` by tier/`levels` by membership level with `kept`, or only `kept` when the platform
  sends the amount), each with its `label`, `words` and optional `held` templates. A past line keeps the split it was
  valued under.
- **Eras** — `/compact/eras/<key>` (kind `era`, the compact-law pack, `dir: eras`): `weight` (beta = 1 until
  ratification). Not under the Receiver-General's title — the holder of `/compact` (the Prime Minister's seat, as for
  `/compact/law`) writes it.

## The surface

`standing` (the Fund line: a band bar and its beta units), `standing --ledger`, `standing --held` — self-only, they
read whoever is acting. `capital` / `capital terms` (the same page as `GET /api/front/terms` and the front page's
`?terms`), and the Receiver-General's `capital post`, `capital withdraw`, `capital lines <who>`, `capital reverse
<line> <reference> <reason…>`. The ticker carries the terms' `tickerLine` while posted, only on a host whose own
channel receives. The founding-supporter deed (*"Became a founding supporter of Pantera's Box, during The Bobalu
Show."*) is derived from the ledger: written on the Compact character's body at once when it is in the world, else at
its next login.

## The code

`api/capital.ts` (`CapitalApi`) → `platform/idea/api/CapitalLogic.ts`; the fold on
`platform/idea/standings/CapitalStandings.ts`; `lib/standing/CapitalLine.ts` (the record) and `CapitalSplit.ts` (the
valuation). `StreamLogic.dispatchSupport` hands every money event to `CapitalApi.record` **before** its no-host return;
the three readers pass raw money (`NormalizedSupport.money`) and the platform's event id (a redelivery is one line).
`accountChanged` re-answers an account at every link, unlink, YouTube step-up, Compact-character designation and login;
`recompute` refolds at boot and after `RecordApi.wipe`.

## Pitfalls

- **A missed `accountChanged` is a silent wrong vote.** Anything new that writes `User.*ProfileId`, a
  `youtubeChannelId` or the Compact character must call it.
- **No platform sends refunds on the reads we hold.** Every reversal is `capital reverse`; `reverse(…, by: 'platform')`
  is a seam nothing calls.
- **Twitch renewals arrive only when shared in chat**; YouTube's chat read ends with the stream, so off-air YouTube
  money never arrives at all.
- `capital lines <who>` finds a character only while it is in the world; a platform handle finds anyone.

## History

- **2026-12 — built** by the capital faucet (requirements and plan retired at its sweep).
