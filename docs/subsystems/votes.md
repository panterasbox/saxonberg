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
| `Ballot` | `lib/vote/Ballot.ts`, collection `ballots` | One row per account per open vote; deleted when a vote closed by an act ends. |
| `VoteApi` ↔ `VoteLogic` | `api/vote.ts`, `platform/idea/api/VoteLogic.ts` (`/platform/idea/api/vote`) | `list`, `one`, `ask`, `vote`, `end`, `onAir`; and `askFor`, `endFor`, `totalsOf` — gated to `CourtLogic` (the votes it owns: its jury). |
| `poll` view | `content/platform/cmd/social/poll.yaml` | Bare `poll` (the open polls) and `poll <#>` (`fallthrough`, one poll, open or closed) — `PollListController`; `ask`, `vote` (`requiresAvatar`), `end` — one controller each. Afforded on `Persona`. |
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
`tallyWhileOpen` · `secret` · `opener` (an identity path; null: the owner's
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

**`ballots`**: `vote` · `voter` · `answer`, unique on `(vote, voter)`. A row
per ballot, not a list on the vote: concurrent appends to one row fork it.

## The four settings

What a vote may vary. One is built; three are **attach points** — each would
hold one value on every row today (P2's mirror), so none is a field until
the legislature build gives it a second value.

| setting | today | attach point |
|---|---|---|
| **secret** — may anyone ever learn who voted how | **built**: `Vote.secret`, true on every vote (a show's poll and a jury alike) | a vote that is not secret (a public position, a floor division) may be read voter by voter — add that read path then; none exists now (no consumer, P16) |
| **who may vote** — the electorate | any account (`poll-needs-account` for a guest) | a field on `Vote` read in `VoteLogic.vote`: any account · Compact members · a standing floor |
| **how a ballot weighs** | one each — `countOf` counts rows | the counting rule in `VoteLogic.countOf`: one each · **standing × conviction** — `ConvictionApi`'s `positions` (influence.md § Conviction), the second vote store, folded in by the legislature build |
| **when it ends** | by an act — `poll end`, the court's `endFor` | by an act · **continuous** (a position flips any time and the tally is always current; its ballots are kept) |

## One ballot per account; secrecy by projection (D29, D15)

- **The ballot stores the voter**: `voter` is the account as moderation
  writes it, `account:<userId>` — one ballot per *account*, whichever
  character casts it. (D29 superseded D8's salted hash: a hash bought
  nothing against the operator and nothing against a read the projection
  already refuses.)
- **Secrecy is enforced by the projection.** On a `secret` vote no static,
  return value, log line or projection names a voter: the only read of the
  ballots is `VoteLogic.countOf`, which keeps the answers and drops the
  voters. A property test drives `list`, `one`, `onAir`, `totalsOf`, the
  ends and every refusal and asserts none carries an account key or id.
- **A guest has no account** and is refused (`poll-needs-account`).
- **Voting again replaces the ballot** until close: a keyed upsert
  (`toBatchWrite({ key: ['vote','voter'] })` + `PersistApi.saveMany`).
  In this process a vote's writes are serialized (§ Retention); two first
  votes racing from two processes both insert, the unique index refuses one
  (`E11000`), and it is retried once as the update. Any other error, or a
  second failure, is thrown **sanitized** — its class and code, never the
  driver's message, which names the key it hit (`dup key: { voter:
  "account:<id>" }`).
- **Hidden tallies stay inside.** Tallies are derived from the ballots while
  open only when `tallyWhileOpen`; an open jury's `tally` is null in every
  read (`list`, `one`, `onAir`), and `totalsOf` answers null until it has
  closed (a property test holds this).

## Retention — closed by an act, only totals are kept

The rule for a vote **closed by an act**: `end` (or `endFor`) stamps
`closedAt`, then counts the ballots into `totals` and deletes them.
⭐ **One write at a time per vote** (the finalize audit): a ballot, `end` and
`endFor` each take that vote's in-process turn (a promise chain per vote
number, dropped when idle) and re-read the vote inside it — a ballot cast
before the close is counted and reported as voted; one after it is refused
`poll-closed` with nothing written; a close of a vote already closed returns
its stored totals and touches nothing. ⚠ A **continuous** vote, when one exists,
keeps its ballots — they are the standing tally — and so is not closed by
this rule.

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
| who voted how, on a public vote | a read path over `ballots`, gated on `!secret` | the first public vote's build |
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
