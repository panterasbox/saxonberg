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
- **later, the legislature's votes** — the PM's one-per-member vote, floor
  votes, the procedure law's secret-ballot list
  ([separation-of-powers-slate](../slates/society/separation-of-powers-slate.md)
  § 7u). They fill in the attach points below; they add no second record.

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
| `Vote` | `lib/vote/Vote.ts`, collection `votes` | One row per vote. A record class, the `Hire` category. |
| `Ballot` | `lib/vote/Ballot.ts`, collection `ballots` | The ballots, stored in the vote's secrecy mode (§ Three secrecy modes); kept after close. |
| `VoteApi` ↔ `VoteLogic` | `api/vote.ts`, `platform/idea/api/VoteLogic.ts` (`/platform/idea/api/vote`) | `list`, `one`, `ask`, `vote`, `end`, `onAir`; and `askFor`, `endFor`, `totalsOf` — gated to `CourtLogic` (the votes it owns: its jury); `askForTest(question, answers, secrecy)` and `storedBallotsForTest(n)` — `@TestOnly`, the drive's staging (no command offers a mode). |
| `poll` view | `content/platform/cmd/social/gathering/poll.yaml` | Bare `poll` (the open polls) and `poll <#>` (`fallthrough`, one poll, open or closed) — `PollListController`; `ask`, `vote` (`requiresAvatar`), `end` — one controller each. Afforded on `Persona`. |
| reason rows | `content/reasons/poll-*.yaml` | Every line, verbatim from the court requirements' transcript. |
| `poll` panel | `content/lower-third-panels/poll.yaml` | `when: poll`, weight 2, 18 s — the overlay's poll row. |
| `BroadcastMixin.republishShow()` | `lib/livestream/Broadcast.ts` | Called by `VoteLogic` on its host's body — told locally, no event of its own (§ The overlay). |

**The player's word stays *poll*.** The verb, its view and controllers, the
`poll-*` rows and the projection types (`PollRow`, `PollTotals`, `PollDone`,
`PollAsked`, the wire's `StreamPoll`) are what the `poll` verb and the
overlay read, so they keep it; the substrate under them is the vote. The
words are `ask` and `end`, not `open` and `close` — those are the door's
verbs, and `lint:subcommand-words` stays at 49.

## The record

**`votes`** (`sandbox: refuse`, `reset: keep`): `n` (unique — the number
people type, its counter the logic's own field seeded lazily from the top
row) · `question` · `answers` (2–6, answer 1 first) · `about` ·
`tallyWhileOpen` · `secrecy` · `opener` (an identity path; null: the owner's
logic) · `host` (the playerId whose overlay shows it; null on an owned vote)
· `openedAt` · `closedAt` (null exactly while open — the index that lists
open votes) · `totals` (one count per answer, null until closed). Indexes:
`n`, `closedAt`, `about`. Times are wall clock (unlike a case's, which are
the moderation clock).

- **`about`** — the key of the thing the vote belongs to: a court case is
  `court:case:<n>`; null on an ordinary poll. **Non-null means its owner
  ends it**: `poll end` refuses (`poll-the-courts` — *Poll 3 is the court's;
  it ends when case 7 is decided*, the case derived from `about`). The
  projection's `jury` flag (`PollRow.jury`, `StreamPoll.jury`) and
  `PollRow.case` are derived from `about` being a court case — not stored.
  An `about` of any other shape has no row to word it yet: the build that
  adds a second owner adds its row (until then `end` throws on one).
- **`tallyWhileOpen`** — are its tallies read while it is open: true for a
  show's poll, false for a jury.
- **`secrecy`** — `public` · `secret-final` · `secret-changeable`. A row
  without it (every vote before privacy-holes) reads as
  `secret-changeable`, and `open()` writes that — every vote the game asks
  today is one. `getSecrecy()` reads an absent or stale value the same way;
  `VoteSecrecy` is a union with a private check, not an exported list.

**`ballots`**: `vote`, and per mode `voter` · `slip` · `answer` · `urn` ·
`rev` — a field the mode does not keep is left off the row, never stored
null. Unique `(vote, voter)` partial on `voter` present; unique `(vote,
slip)` partial on `slip` present. A row per ballot, not a list on the vote:
concurrent appends to one row fork it — except the secret-final urn, which
is a compare-and-set (below).

## The four settings

What a vote may vary. One is built; three are **attach points** — each would
hold one value on every row today (P2's mirror), so none is a field until
the legislature build gives it a second value.

| setting | today | attach point |
|---|---|---|
| **secrecy** — may anyone ever learn who voted how | **built**: `Vote.secrecy`, three modes each stored honestly; every vote asked today is `secret-changeable` | choosing a mode (separation-of-powers-slate § 7v); a read of a public vote voter by voter — none exists (no consumer, P16) |
| **who may vote** — the electorate | any account (`poll-needs-account` for a guest) | a field on `Vote` read in `VoteLogic.vote`: any account · Compact members · a standing floor |
| **how a ballot weighs** | one each — `countOf` counts rows | the counting rule in `VoteLogic.countOf`: one each · **standing × conviction** — `ConvictionApi`'s `positions` (influence.md § Conviction), the second vote store, folded in by the legislature build |
| **when it ends** | by an act — `poll end`, the court's `endFor` | by an act · **continuous** (a position flips any time and the tally is always current; its ballots are kept) |

## One ballot per account; secrecy in the store (D29, privacy-holes D9)

- **The voter is the account** as moderation writes it, `account:<userId>`
  — one ballot per *account*, whichever character casts it.
- ⭐⭐ **Secrecy is the store's, not only the projection's** (privacy-holes,
  superseding court D29's *"secrecy is enforced by the projection"*). A
  copy of the database, an operator, or a wizard's `eval` must not pair an
  account with an answer where the mode promises they cannot. The
  projection still names no voter: the only read of the ballots is
  `VoteLogic.countOf` (and the test seam), and the property test drives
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

The rule for a vote **closed by an act**: `end` (or `endFor`) stamps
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
its stored totals and touches nothing. A **continuous** vote, when one
exists, is not closed by this rule — its ballots are the standing tally.

## Who may

- **Ask an ordinary poll — the host only** (D10, G2): the body whose stream
  runs a program whose pen it holds, `StreamApi.programGate(actor) === 'ok'`.
  Decided in `VoteLogic`, never by a validator (the sheet admits two kinds of
  opener; a later seat that names its show is one more leg there). Show
  moderators opening polls are a later build — nothing ties a seat to a show.
- **Vote** — any account. **End** — whoever asked it (`opener`); an owned
  vote is its owner's (`poll-the-courts`).
- **Ask, end or read the totals of an owned vote** — `CourtLogic` only
  (`askFor(question, answers, about)`, `endFor`, `totalsOf`).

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

## The second vote store, to retire

**`ConvictionApi`'s `positions`** (influence.md § Conviction) are the realm's
other vote store: a holder's weighted, continuous position on a bill. In C2
terms it is a **survivor with its retiring build named** — the legislature
build folds it into `Vote`/`Ballot` as the weighted, continuous counting
rule (§ The four settings), and `positions` retires with that build. Until
then nothing new is built on it.

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| voting from chat (`!vote 2`) | `VoteApi.vote` keyed by account | go-live-slate §§ 2, 3 |
| a show moderator asks | the opener leg in `VoteLogic.ask` | a later build, once a seat names its show |
| the legislature's votes | the four settings above | separation-of-powers-slate § 7u |
| how a vote may run — the options menu (secrecy · method · threshold · quorum · recorded-vote demands · amendments) and who may choose them | the four settings above, grown | separation-of-powers-slate § 7v |
| who voted how, on a public vote | a read path over `ballots`, gated on `secrecy: public` | the first public vote's build |
| choosing a vote's mode; a recount | `Vote.secrecy`; the kept rows and urn | separation-of-powers-slate § 7v; the court's appeals build |
| live tallies by count | `Document` has no count; a tally reads ballot rows | api-normalization-slate Part 8 |

## History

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
