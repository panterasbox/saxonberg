# Votes

A **vote** is a question put to a vote — a straw vote, a division, an
election — with two to six answers, **one ballot per account**, and, where
the vote is secret, a **secret ballot**. It is **one substrate for every
vote** (the owner, 2026-12-04: *"I just want one solution for everything … as
long as we have room for both secret and not secret ballots"*). Its uses:

- an **ordinary poll** — *poll* is the player's word for an advisory vote.
  The host of a show asks it (`poll ask`), its tallies are live while it is
  open, and whoever asked it ends it (`poll end`);
- an **advisory jury** — the court's clerk asks it when a case is contested
  (*Case 7 — uphold, lift, or vary?*), its tallies are hidden until it
  closes, and it ends when the case is decided or lapses. See
  [court.md](./court.md);
- **the legislature's votes** (the floor build, W1) — a bill version's
  vote, public and counted by standing, continuous while the bill is on the
  floor; and a Speaker election, secret and ranked, weighed at its close.
  They are the settings below given their second values — no second record.
  The legislature itself is [floor.md](./floor.md).

Out of the fiction: nothing in a room reads it. The `poll` view is `category:
social` (moved off `stream` at review, 2026-12-04: a poll is a general-purpose
feature the show uses, not the show's). A vote is slated to become a surface on
a Subject — its audience, owner and listing from the subject, anyone free to
ask (separation-of-powers-slate § 7u); until then `poll ask` is host-only. Shipped by the court
build (2026-12, W1 + W4) as *polls*; made the vote substrate at its review
(court plan D29).

## The pieces

| Piece | Where | Role |
|---|---|---|
| `Vote` | `lib/vote/Vote.ts` over the `vote` document | ⭐ One kept document per vote, **under what asked it** (paths D8 — § Where a vote is kept). A named value object read and filed only by `VoteLogic`. |
| `Ballot` | `lib/vote/Ballot.ts`, collection `ballots` | The ballots, stored in the vote's secrecy mode (§ Three secrecy modes); kept after close. |
| `VoteApi` ↔ `VoteLogic` | `api/vote.ts`, `platform/idea/api/VoteLogic.ts` (`/platform/idea/api/vote`) | `list`, `one`, `ask`, `vote`, `end`, `onAir`; `askFor` (a one-line forward to `askOwned`), `endFor`, `totalsOf` — gated to `CourtLogic` (the votes it owns: its jury); `askOwned`, `cast`, `drop`, `closeOwned`, `houseCount`, `positionsOf`, `rankedResult`, `ownRanking` (the acting voter's own open ranking, by their own slip — floor D114), `everCast` — gated to `FloorLogic` (§ The legislature's votes); `holdsOpenPosition` — gated to `CompactLogic` (the Compact-character lock); `askForTest(question, answers, secrecy)` and `storedBallotsForTest(n)` — `@TestOnly`, the drive's staging (no command offers a mode). |
| `HouseCount` · `RankedCount` | `lib/vote/` | The two counting rules, pure value objects: one house's count of a standing-counted vote at one moment (and its next crossing); the rounds of a weighted ranked count. |
| `poll` view | `documents/cmd/social/gathering/poll.command-view.yaml` | Bare `poll` (the open polls) and `poll <#>` (`fallthrough`, one poll, open or closed) — `PollListController`; `ask`, `vote` (`requiresAvatar`), `end` — one controller each. Afforded on `Persona`. |
| reason rows | `documents/reasons/poll/poll-*.reason.yaml` | Every line, verbatim from the court requirements' transcript. |
| `poll` panel | `documents/lower-third-panels/poll.lower-third-panel.yaml` | `when: poll`, weight 2, 18 s — the overlay's poll row. |
| `BroadcastMixin.republishShow()` | `lib/livestream/Broadcast.ts` | Called by `VoteLogic` on its host's body — told locally, no event of its own (§ The overlay). |

**The player's word stays *poll*.** The verb, its view and controllers, the
`poll-*` rows and the projection types (`PollRow`, `PollTotals`, `PollDone`,
`PollAsked`, the wire's `StreamPoll`) are what the `poll` verb and the
overlay read, so they keep it; the substrate under them is the vote. The
words are `ask` and `end`, not `open` and `close` — those are the door's
verbs, and `lint:subcommand-words` stays at 49.

## Where a vote is kept (paths W7)

⭐⭐ **A vote is a `vote` document under what asked it**, numbered **per
parent**; the `votes` collection is retired. Every asker passes `{ under, as }`
(`VoteWhere`) — nothing else decides the path:

| vote | path | asked by |
|---|---|---|
| a court's advisory jury | `<case>/jury` — `/compact/court/cases/<n>/jury`, poll 1 there | `CourtLogic` (`askFor`) |
| a show's poll | `<subject>/polls/<n>` — `/compact/executive/show/polls/<n>` | the poll act, under the show subject's pen (the Office of the PM's) |
| a bill version's vote | `<body>/bills/<n>/votes/<version>` (G4) | `FloorLogic` |
| an election's ranked vote · its closing count | `<body>/elections/<house>/<n>/vote` (`vote-<k>` for a later round) · `…/closing` (`closing-<k>`) | `FloorLogic` |

`--in <parent>` names the parent by the bodies' rule over the parents of the
votes the poll surfaces see (`cases/1`, `show`); absent, the show. A poll
row names its owner (*The show — poll 1*, *Case 1 at the court — poll 1*).
⭐ **A ballot is never a document**: ballots stay in `ballots`, keyed by the
vote's PATH, and no path anywhere — `ls`, `find`, the CMS tree,
`DocumentApi.list`, MQL's path seed — reaches one. A legislature's vote
carries `wipedWithAccounts` and goes with the documents' nightly reset
(`wipe-except { data.wipedWithAccounts: null }`); every other vote is kept.

## The record

**The `vote` document** (`filed: kept`): `n` (its number under its parent)
· `parent` · `open` (card keys) · `question` · `answers` (2–6, answer 1 first) · `owned` ·
`tallyWhileOpen` · `secrecy` · `opener` (an identity path; null: the owner's
logic) · `host` (the playerId whose overlay shows it; null on an owned vote)
· `openedAt` · `closedAt` (null exactly while open — the index that lists
open votes) · `totals` (one count per answer, null until closed); and, on
the legislature's votes only (absent — never null — on every poll and
jury), `counting` · `electorate` · `method` · `weighs` · `closesAtS` ·
`rounds` · `wipedWithAccounts` (§ The settings); `electorate` is stated on every vote (`account` or `compact`). `openedAt`/`closedAt` are wall clock; `closesAtS` and a ballot's
`sinceS` are **game** seconds (floor D12: the floor's clock is the game's).

- **`owned`** — its parent's keeper runs it (the court's jury, the floor's
  votes): `poll end` refuses (`poll-the-courts` — *Poll 1 is the court's;
  it ends when case 7 is decided*, the case derived from the path). The
  projection's `jury` flag (`PollRow.jury`, `StreamPoll.jury`) and
  `PollRow.case` are derived from the vote being kept at a case's `jury` —
  not stored. A vote of the floor is standing-counted, and the poll surfaces
  never see one (`poll <#>` names none; `--in` its bill names no parent).
- **`tallyWhileOpen`** — are its tallies read while it is open: true for a
  show's poll, false for a jury.
- **`secrecy`** — `public` · `secret-final` · `secret-changeable`. A row
  without it (every vote before privacy-holes) reads as
  `secret-changeable`, and `open()` writes that — every vote the game asks
  today is one. `getSecrecy()` reads an absent or stale value the same way;
  `VoteSecrecy` is a union with a private check, not an exported list.

**`ballots`**: `vote`, and per mode `voter` · `slip` · `answer` · `urn` ·
`rev` — and on the legislature's votes `subject` · `sinceS` (a
standing-counted public ballot), `ranking` (a ranked one),
`wipedWithAccounts` — a field the mode does not keep is left off the row,
never stored null. **No ballot carries a weight.** Unique `(vote, voter)` partial on `voter` present; unique `(vote,
slip)` partial on `slip` present. A row per ballot, not a list on the vote:
concurrent appends to one row fork it — except the secret-final urn, which
is a compare-and-set (below).

## The settings

What a vote may vary. Each is a field on `Vote`, absent on every poll and
jury (which read as the first value) and set only by the owner that asks
for it (`VoteApi.askOwned`). Every combination nothing counts is refused
at the ask as a defect.

| setting | field · values | who sets the second value |
|---|---|---|
| **secrecy** — may anyone ever learn who voted how | `secrecy`: `public` · `secret-final` · `secret-changeable` (§ Three secrecy modes) | a bill's vote is `public`; a Speaker election `secret-changeable` |
| **who may vote** — the electorate | `electorate`: `account` (any account; a guest refused `poll-needs-account`) · `compact` — only an account's **Compact character**; a guest, an NPC or another character of the account is refused `floor-not-compact` (*Only your Compact character takes part in the Compact.* — floor D14) | the floor |
| **how a ballot weighs** | `counting`: `heads` (one each — `countOf`) · `standing` — its holder's standing in a house's stock, ramped by how long it has been held (`HouseCount`, below) | the floor |
| **how an answer is given** | `method`: `plurality` (one answer) · `ranked` — the answers in order, counted in rounds (`RankedCount`), weighing `weighs`'s roll | a Speaker election |
| **whose roll it counts** | `weighs`: a `RollRef` — `{ source, weighs }`, the source a stock (`{ kind: stock }`), a seat's holders (`{ kind: position, organization, position }`) or a group's members (`{ kind: group, group: <its path> }`, paths D5), weighed by `standing` (a stock's) or `heads` (one each) — § The roll. A body's house no longer states it (`weighs` on the house is retired): the weighing **follows from the house's cited counting method** (`heads` → one each, else by standing; a holder roll always heads — [floor.md § How a house counts](./floor.md)) | a body's house (bodies W10; the standing build W10) |
| **when it ends** | by an act (`poll end`, `endFor`, `closeOwned`) · **continuous** — a standing-counted vote has no end time: a position is held, changed or dropped any time and the count is always current, until its owner closes it · `closesAtS` — it ends on its own at a game second, closed on the first read at or after it (nothing is scheduled: the court's reconcile-on-read shape) | the floor |

### The count by standing (`HouseCount`, floor D10)

One house, one vote, one moment — every term the requirements':

- a held position weighs `scalar × clamp01((atS − sinceS) / buildPeriodS)`:
  its holder's standing in the house's stock, ramped over the build period
  (`conviction.buildPeriodSeconds`, Standing Act S.4) from `sinceS`. A
  changed answer restarts `sinceS`; the same answer cast again keeps it.
- `present` is the scalars of everyone holding support or oppose — no ramp,
  and there is no abstention; `total` is the house's **roll**
  (`VoteApi.rollOf`, § The roll).
- `quorumMet = total > 0 ∧ present ≥ quorumShare × total` (an empty house
  has no quorum — floor D62); `carries = quorumMet ∧
  support > oppose ∧ support ≥ carryShare × total`. The shares and the
  period are the caller's arguments (the floor's settings).
- ⭐ **The floor counts without asking twice** (floor W8, D102): `houseCount`
  reads the vote, its ballots and the roll on every call, so the floor
  builds the same `HouseCount` itself from `positionsOf` (once per vote) and
  the roll it read once for its walk. A walk that counted every bill in
  every house through `houseCount` read every account per house per bill.
- `nextCrossingS()` — the earliest whole real second the vote carries with
  the ballots as they stand: the weights are piecewise linear, bending
  where a ramp ends, so each piece is solved in closed form (and checked
  against a brute-force scan in its unit test). Quorum does not move with
  time, so a vote short of one never crosses.

⭐ **The method** (the standing build, Votes Act 4.1–4.5). `HouseRule` may
carry a `method` — the house's cited counting method, stamped on the bill
at its second as numbers (`kind`, `headFloor`, `delegationCap`): `standing`
(4.4) is the rule above; `heads` (4.5) the same arithmetic over a roll of
ones; the **double majority** (4.1) also needs more heads for than against
(`headsFor`/`headsAgainst`), a head being a counted ballot whose holder's
own unramped scalar is at least the head floor — so the head test does not
move with time, and `nextCrossingS()` is `null` while it fails.
`carriesByStanding()`, `carriesByHead()` and `failedBy()` say which test a
measure failed. A rule with no method counts by standing alone (a bill
seconded before the stamp).

⭐ **A ballot may be a delegation's** (Votes Act art. 5): `via` names the
delegate whose position it follows and `share` the part that counts — the
cap scales every delegation one delegate carries evenly
(`Delegations.resolve`, [floor.md § Delegation](./floor.md)). It weighs and
is present by its share; a head is a head whatever its share. A recused
member's ballot is left out of both tests and the quorum. Neither a
delegation nor a recusal is a `Ballot` row.

One ballot holds its holder in every house: the count is asked per stock.
`positionsOf` names who holds what, on a **public** vote only (a secret one
throws). ⭐ **`drop` keeps the row, answerless** — it counts nothing and is
not present, and `everCast` still answers that the account once held a
ballot there (G8: the PM's veto is refused to anyone who ever took a
position on any version).

### The roll (`VoteApi.rollOf`, bodies W10, D124, D125)

⭐ **One door for every roll.** A count is asked against a `RollRef` — whose
roll, and how a member weighs — and `VoteLogic.rollOf` reads it, whatever
its kind:

- a **stock**: `StandingApi.rollOf(stock)` — every account's Compact
  character with standing there, read as the world. Its gate is the vote
  substrate's alone: the floor reads every roll through `VoteApi.rollOf`.
  Who has standing is tracked (`standing.roll`); the figure is folded and faded
  when read, and only the accounts on the roll are read;
- a **seat**'s holders, on the durable record (`EmploymentApi.rollOf` — the
  un-ended appointments at the seat, unioned with live holders who have no
  record): a member signed out is still on it;
- a **group**'s members (a group kept at a path, `GroupApi.rollOf` — any other provider keeps
  no durable membership, and is refused as a defect).

A holder roll is people, and a vote keeps one ballot per account: each
member's account is found by their character (one `User` query), a member
whose account is gone is not on the roll, and **two characters of one
account are one row** (the first by path). `heads` gives every member a
scalar of 1 — ⭐ **a heads house is a roll of ones**: `HouseCount` and
`RankedCount` are unchanged, and a quorum by heads prints `3 of 9` by the
same arithmetic as `1,000 of 3,000`. `standing` is a stock's only. An
off-roll ballot weighs nothing, as a zero-standing one does.

### The weighted ranked count (`RankedCount`, floor D30, G5)

A Speaker election is secret and changeable: a ballot is `{ vote, slip,
ranking }` while it is open, and **no weight is stored anywhere**. At the
close, inside the vote's turn and before its slips are gone, `VoteLogic`
reads the roll the vote `weighs` (§ The roll), recomputes each member's
slip and pairs it **in memory** with that member's scalar as it stands
**then** — the weight is measured at the close, never at the cast. ⭐ The
close is the vote's own time, `closesAtS`, however late the read that finds it
due (#319): a stock's roll is folded from the ledger's lines up to that
instant, a seat's read off its appointments' dates (game time, each asked for
the real instant it fell at: `WorldClockApi.realAt`). ⭐ The close, the ledger's
lines and a stage are all on `WorldClockApi.wallNowMs()`, the one real clock.
The vote keeps the instant (`rollAt`), never the roll. ⚠ A group keeps no
dates, so a group's roll is read as it is when the vote is counted. That is
its roll at the close all the same: the floor is woken for a close while the
server is up, and counts what ended while it was down before anybody can join
or leave ([floor.md](./floor.md) § Reconcile on read). A winner whose account
closed while the vote was open is not seated: nominations open again. It then
counts (`RankedCount`, floor D46): each round every ballot stands behind its highest-ranked answer
still in; more than half of the weight still standing wins; else the
least-weighted answers drop together; answers left all level are **tied**;
a ballot with no answer left is **exhausted** and leaves the majority's
base. A ranked vote takes **one** answer or more, uncapped (floor D88 — a sole
candidate still needs a ballot to win; the 2–6 cap is the poll's). Each round's totals (and
the dropped, the winner or the tied) are written to `Vote.rounds`, then
the ballots are sealed as any changeable vote's are — each ranking
re-inserted alone, shuffled. `rankedResult` reads the rounds and the
rankings: no name, no weight. An empty ballot box has no rounds.

⚠ A round's total is an aggregate; where only one member stands behind an
answer, it equals that member's weight (G5 publishes the totals as ruled).

### Dying with the accounts (floor D32, G18)

Every vote of the floor and each of its ballots carries
`wipedWithAccounts: true`, and `votes` and `ballots` are `wipe-except`
`{ wipedWithAccounts: null }` at the nightly reset: polls, juries and their
ballots are kept as before; the floor's go with the accounts whose standing
weighed them. No code in the reset job — the schema docs' filter.

## One ballot per account; secrecy in the store (D29, privacy-holes D9)

- **The voter is the account** as moderation writes it, `account:<userId>`
  — one ballot per *account*, whichever character casts it.
- ⭐⭐ **Secrecy is the store's, not only the projection's** (privacy-holes,
  superseding court D29's *"secrecy is enforced by the projection"*). A
  copy of the database, an operator, or a wizard's `eval` must not pair an
  account with an answer where the mode promises they cannot. The
  projection still names no voter: the only reads of a secret vote's
  ballots are `VoteLogic.countOf`, the ranked close, `ownRanking` (the
  actor's OWN slip, recomputed from the acting account — it reads back one
  ballot to its own voter and can name no other; floor D114) and the test seam, and the property test drives
  `list`, `one`, `onAir`, `totalsOf`, the ends and every refusal — and now
  the **stored rows** of each mode, open and closed.
- **A guest has no account** and is refused (`poll-needs-account`).
- **Hidden tallies stay inside.** Tallies are derived from the ballots while
  open only when `tallyWhileOpen`; an open jury's `tally` is null in every
  read, and `totalsOf` answers null until it has closed.

### Three secrecy modes

| mode | while open | at close |
|---|---|---|
| **public** | one row per ballot `{ vote, voter, answer }`; voting again replaces | kept as is |
| **secret, changeable** | one row per ballot `{ vote, slip, answer }`, `slip = PersistApi.keyedDigest('ballot', vote:account)`; voting again replaces | each answer re-inserted as `{ vote, answer }` in a shuffled order under a fresh id, the slip rows deleted — not even the key's holder can pair them, nor the ids say who voted first (D92) |
| **secret, final** | a **roll** row `{ vote, voter }` per voter (a second ballot refused, `poll-final`) and **one urn row** `{ vote, urn: number[], rev }`, each answer inserted at a `randomInt` position | the roll deleted (*the voter is never kept*); the urn kept |

- *Why an urn.* Two rows written in the same moment correlate by ObjectId,
  `createdAt` and position in a raw copy, and a record cannot choose its
  `_id`. An array with random insertion has no order. ⭐ **No secret row
  carries a time** (D92): `Ballot` drops `createdAt`/`updatedAt` from every
  row but a public ballot, because when a row was written is when somebody
  voted.
- **The urn is a compare-and-set**: made empty at revision 0 when the vote
  opens (no race on creation); a ballot writes the roll first (its unique
  index refuses a second ballot), then updates the urn `key: ['vote']`,
  `where: { rev }`, `insert: false`, setting `rev + 1` — zero matched means
  another process wrote first: re-read and retry. `BatchWrite.where` exists
  for this (values ANDed onto the key filter, never written).
- **`keyedDigest(purpose, value)`** is HMAC-SHA256 under an HKDF-SHA256 key
  over `SESSION_SECRET` (info `saxonberg keyed digest v1`), loaded lazily,
  throwing key-free without the secret. ⚠ Rotating `SESSION_SECRET` during
  an open changeable vote lets each account cast once more
  ([deployment.md](../deployment.md)).
- **Old rows** (`voter` and `answer` together on an open secret vote) are
  re-keyed per vote — at its first cast in this process and again at its
  close, before the slips are replaced — so no closed secret row keeps a
  `voter`.
- **Indexes:** `PersistenceManager.ensureIndex`, which every planned index
  goes through, drops a same-key predecessor whose options conflict (the
  old non-partial `(vote, voter)`), logs, and recreates.
- ⚠ **Stated limits** (also `schema/ballots.yaml`): (1) changeable — whoever
  holds the server's secret and a copy taken while the vote is open can
  recompute a slip; the link is dropped at close. (2) final — two copies
  taken one ballot apart show that ballot (true of any store that records
  votes as cast); a crash between the roll and the urn leaves a voter on
  the roll with no answer, which the count shows and nothing repairs yet.
- **Voting again replaces the ballot** until close (public, changeable): a
  keyed upsert. In this process a vote's writes are serialized (§
  Retention); two first votes racing from two processes both insert, the
  unique index refuses one (`E11000`), and it is retried once as the
  update. Any other error, or a second failure, is thrown **sanitized** —
  its class and code, never the driver's message, which names the key it
  hit.

## Retention — closed by an act, totals written, ballots kept

The rule for a vote **closed by an act**: `end` (or `endFor`, `closeOwned`) stamps
`closedAt`, counts the ballots, seals them into the mode's closed form
(§ Three secrecy modes), then writes `totals`. A vote stamped closed whose
totals were never written (a crash between) is finished on the next close;
one with totals touches nothing. The ballots are kept — a recount reads
them (the court's appeals build).
⭐ **One write at a time per vote** (the finalize audit): a ballot, `end` and
`endFor` each take that vote's in-process turn (a promise chain per vote
number, dropped when idle) and re-read the vote inside it — a ballot cast
before the close is counted and reported as voted; one after it is refused
`poll-closed` with nothing written; a close of a vote already closed returns
its stored totals and touches nothing. A **continuous** vote is closed only
by its owner (`closeOwned`) — until then its ballots are the standing count —
and a vote with `closesAtS` is closed by the first read at or after it, in
the same turn.

## Who may

- **Ask an ordinary poll — the show's host only** (D10, G2; paths D8): the
  poll act asks the PEN of the show's subject, `/compact/executive/show` —
  held by the Office of the Prime Minister (through `/compact`), so the host
  is whoever holds the PM seat and the show follows the seat.
  `AccessApi.canAtPath(actor, 'write-document', SHOW)`. A poll is asked only
  there (`poll ask … --in` is refused, `poll-asked-under-show`).
  Decided in `VoteLogic`, never by a validator (the sheet admits two kinds of
  opener). The studio's show-moderator seat was deleted (the standing
  build) — no seat ties a person to a show, so only the host asks.
- **Vote** — any account. **End** — whoever asked it (`opener`); an owned
  vote is its owner's (`poll-the-courts`).
- **Ask, end or read the totals of an owned vote** — `CourtLogic` only
  (`askFor(question, answers, about)`, `endFor`, `totalsOf`) for its
  jury; `FloorLogic` only for the legislature's (`askOwned`, `cast`, `drop`,
  `closeOwned`, `houseCount`, `positionsOf`, `rankedResult`, `everCast`).
- **Ask whether an account holds an open position** — `CompactLogic` only
  (`holdsOpenPosition`): the Compact-character lock, since a held ballot
  names the character whose standing weighs it (floor D14).

The answers are tokenized in the logic (`CommandLineApi.parsePipeline`), so a
quoted phrase is one answer. Fewer than two or more than six is refused.

## The overlay (G5, D11, D27)

`StreamShow.polls` — `StreamPoll { poll, question, jury, tally }[]`, read by
`VoteApi.onAir(hostPlayerId)` at an overlay's connect and on each poke:

- an ordinary poll on **its host's own overlay only**;
- a vote about a court case on the overlay of **whoever holds the court** —
  a host who is in the jury pool (today the founder's show), asked of the
  host's body.

**Told locally, never broadcast** (P17; the owner at review: *"We generally
favor local notification over global"*). At an ask, a live-tally ballot and
an end, `VoteLogic` asks the host's body to `republishShow()`; the feed
re-reads `VoteApi.onAir` for that host alone. An owned vote tells nothing of
its own: the court re-publishes the shows of the hosts who hold it at the
contest that opens the jury and the verdict or lapse that closes it, and **a
ballot on a hidden tally moves nothing anyone sees** (D24). The `poll` panel
row shows at most three polls (D25); *vote in game: `poll vote <#>
<answer#>`* is Rodney's own text on the row — chat sees the poll and votes in
game (voting from Twitch chat is the broadcast build's, if wanted). See
[livestream.md](./livestream.md).

## ⭐ A poll embedded in a post (forums build, W9b)

An author places an existing poll in a post or a release with
`{{poll:<path>}}` on a line of its own (`{{poll:/compact/executive/show/polls/3}}`)
— the stamp checks the writer may read it and writes `<poll path>`
([wiki.md § Two more entries](./wiki.md)). At read the `poll` component
renders, **per reader**: the question and the tally to everyone (the
choices alone while a jury's tally is hidden), and — only to a reader who
may vote now — one link per answer whose click sends the ordinary
command, `poll vote <n> <i> --in <parent>` (bus primacy: the button IS the
verb; its label is the poll's own answer). An ended poll shows the tally
alone. A poll the reader may not read renders *not available to you*,
the same words as no poll at all.

**`VoteApi.embed(path)`** answers the component: null for an absent or
unreadable poll (one answer, so the embed never says which), else the
question, the tally (or null while hidden), the parent path and
`votable` — **the substrate's own two checks `vote` makes**
(`voterOfActor()` · `isOpen()`), never re-derived. Gated to the wiki
registry, the `poll` component and the renderer (a component runs under
the renderer's time budget, so that is the frame its gate sees).
Asking a poll under any subject is still the host's only (§ 7 *Left*;
the votes slate).

## The conviction store, folded in (floor W1)

`ConvictionApi`'s `positions` were the realm's second vote store — a
holder's weighted, continuous position on a bill. The floor build folded it
into `Vote`/`Ballot` as the standing count (§ The settings) and deleted it
whole: `ConvictionApi`, `ConvictionLogic`, `Position`, `ConvictionTally`,
the `positions` collection. What changed in the folding: the ramp runs on
the **game** clock, not the wall's; there is no `abstain` (G6); a position
is one ballot per account — whose standing weighs is its Compact
character's — not one row per stock; and quorum and carry are counted per
house by `HouseCount`. The Compact-character lock asks
`VoteApi.holdsOpenPosition`. No second vote store survives.

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| voting from chat (`!vote 2`) | `VoteApi.vote` keyed by account | go-live-slate §§ 2, 3 |
| how a vote may run — the options menu (secrecy · method · threshold · quorum · recorded-vote demands · amendments) and who may choose them | the settings above, grown | separation-of-powers-slate § 7v |
| choosing a vote's mode; a recount | `Vote.secrecy`; the kept rows and urn | separation-of-powers-slate § 7v; the court's appeals build |
| live tallies by count | `Document` has no count; a tally reads ballot rows | api-normalization-slate Part 8 |

## History

- **The forums build (2026-12, `9ed67226ab`)** — `VoteApi.embed` and the
  poll embed (§ A poll embedded in a post).
- **The court build (2026-12)** — `683f52be4a` (W1: the record, the five
  acts, the secret ballot) and `b5b5623187` (W4: `onAir`, the overlay's poke —
  since made local, the panel row), as *polls* (`Poll`, `polls`,
  `poll_ballots`, `PollApi`). At its review (D29) the record became the vote
  substrate: `Vote`/`Ballot`, `votes`/`ballots`, `VoteApi`/`VoteLogic`; the
  ballot stores the account and secrecy moved to the projection; `jury` +
  `case` became `about` + `tallyWhileOpen`. See [court.md](./court.md)
  § History.
- **Audit fixes (finalize)** — a vote's writes serialized per vote (the
  racing ballot no longer counted *and* refused; a second close touches
  nothing); a failed ballot write rethrown sanitized.
- **Privacy holes (2026-12)** — `6a8386634f..HEAD` (W6): `Vote.secret`
  became `Vote.secrecy`, three modes each stored honestly; ballots kept at
  close; the urn by `BatchWrite.where`; `PersistApi.keyedDigest`;
  `ensureIndex` replaces a conflicting same-key index. Court D29's
  *"secrecy is the projection's"* is retired.
- **The floor, W1 (2026-12)** — the settings became fields with second
  values (standing count, Compact electorate, ranked method, a closing game
  second); `HouseCount`, `RankedCount`, `StandingApi.rollOf`; the
  conviction store folded in and deleted; `votes`/`ballots` reset to
  `wipe-except`. W8: `houseCount` takes the floor's roll. See
  [floor.md](./floor.md).
- **The standing build (2026-12, `86db7d5e61..5aa4de33a3`, MR !890)** — W10:
  `HouseRule.method` (standing · heads · double majority, cited from law and
  stamped at the second), the head counts, delegated ballots by share, and
  recusals left out of the count. A house's `weighs` retired; the vote's
  `weighs` (`RollRef`) stays.
