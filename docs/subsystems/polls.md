# Polls

A **poll** is a question with two to six answers that **any account** votes
in once, by a **secret ballot**: only totals are ever recorded, and nobody —
the host included — sees who voted what. There are two kinds of one record:

- an **ordinary poll** — the host of a show asks it (`poll ask`), its tallies
  are live while it is open, and whoever asked it ends it (`poll end`);
- an **advisory jury** — the court's clerk asks it when a case is contested
  (*Case 7 — uphold, lift, or vary?*), its tallies are hidden until it
  closes, and it ends when the case is decided or lapses. See
  [court.md](./court.md).

Out of the fiction: nothing in a room reads it. The `poll` view is `category:
stream` (go-live § 12 — its openers are the show's). Shipped by the court
build (2026-12, W1 + W4).

## The pieces

| Piece | Where | Role |
|---|---|---|
| `Poll` | `lib/poll/Poll.ts`, collection `polls` | One row per poll. A record class, the `Hire` category. |
| `Ballot` | `lib/poll/Ballot.ts`, collection `poll_ballots` | One row per account per open poll; deleted at the end. |
| `PollApi` ↔ `PollLogic` | `api/poll.ts`, `platform/idea/api/PollLogic.ts` (`/platform/idea/api/poll`) | `list`, `one`, `ask`, `vote`, `end`, `onAir`; and `askFor`, `endFor`, `totalsOf` — gated to `CourtLogic` (the clerk's jury). |
| `poll` view | `content/platform/cmd/stream/poll.yaml` | Bare `poll` (the open polls) and `poll <#>` (`fallthrough`, one poll, open or closed) — `PollListController`; `ask`, `vote` (`requiresAvatar`), `end` — one controller each. Afforded on `Persona`. |
| reason rows | `content/reasons/poll-*.yaml` | Every line, verbatim from the court requirements' transcript. |
| `poll` panel | `content/lower-third-panels/poll.yaml` | `when: poll`, weight 2, 18 s — the overlay's poll row. |
| `BroadcastMixin.republishShow()` | `lib/livestream/Broadcast.ts` | Called by `PollLogic` on its host's body — told locally, no event of its own (§ The overlay). |

The words are `ask` and `end`, not `open` and `close` — those are the door's
verbs, and `lint:subcommand-words` stays at 49.

## The record

**`polls`** (`sandbox: refuse`, `reset: keep`): `n` (unique — the number
people type, its counter the logic's own field seeded lazily from the top
row) · `question` · `answers` (2–6, answer 1 first) · `jury` · `case` (the
case a jury advises; null on an ordinary poll) · `opener` (an identity path;
null: the clerk) · `host` (the playerId whose overlay shows it; null on a
jury's) · `openedAt` · `closedAt` (null exactly while open — the index that
lists open polls) · `totals` (one count per answer, null until closed) ·
`salt` (never read out). Indexes: `n`, `closedAt`, `case`. Times are wall
clock (unlike a case's, which are the moderation clock).

**`poll_ballots`**: `poll` · `voter` · `answer`, unique on `(poll, voter)`.
A row per vote, not a list on the poll: concurrent appends to one row fork it.

## One vote per account, a secret ballot (D8, D15)

- **The voter is a salted hash**: `voter = sha256(poll.salt + ':' + userId)`
  — one vote per *account*, whichever character casts it. It keeps a casual
  database read from naming a voter; it is not a defense against the
  operator, and nothing claims one.
- **A guest has no account** and is refused (`poll-needs-account`).
- **Voting again replaces the vote** until close: the ballot is a keyed
  upsert (`toBatchWrite({ key: ['poll','voter'] })` + `PersistApi.saveMany`).
  Two racing first votes both insert; the unique index refuses one
  (`E11000`), which is retried once as the update — any other error is thrown.
- **Only totals are recorded.** `end` stamps `closedAt` first, then counts
  the ballots into `totals` and deletes them. A vote that lands after the
  stamp re-reads the poll closed, deletes its own ballot and is refused
  `poll-closed`.
- **No static returns a ballot or a voter.** Tallies are derived from the
  ballots while open — shown only for an ordinary poll; an open jury's
  `tally` is null in every read (`list`, `one`, `onAir`), and `totalsOf`
  answers null until it has closed (a property test holds this).

## Who may

- **Ask an ordinary poll — the host only** (D10, G2): the body whose stream
  runs a program whose pen it holds, `StreamApi.programGate(actor) === 'ok'`.
  Decided in `PollLogic`, never by a validator (the sheet admits two kinds of
  opener; a later seat that names its show is one more leg there). Show
  moderators opening polls are a later build — nothing ties a seat to a show.
- **Vote** — any account. **End** — whoever asked it (`opener`); a jury's
  poll is the court's (`poll-the-courts`: *it ends when case 7 is decided*).
- **Ask, end or read the totals of a jury** — `CourtLogic` only.

The answers are tokenized in the logic (`CommandLineApi.parsePipeline`), so a
quoted phrase is one answer. Fewer than two or more than six is refused.

## The overlay (G5, D11)

`StreamShow.polls` — `StreamPoll { poll, question, jury, tally }[]`, read by
`PollApi.onAir(hostPlayerId)` at an overlay's connect and on each poke:

- an ordinary poll on **its host's own overlay only**;
- a jury's poll on the overlay of **whoever holds the court** — a host who is
  in the jury pool (today the founder's show), asked of the host's body.

**Told locally, never broadcast** (P17; the owner at review: *"We generally
favor local notification over global"*). At an ask, an ordinary poll's vote
and an end, `PollLogic` asks the host's body to `republishShow()`; the feed
re-reads `PollApi.onAir` for that host alone. A jury's poll tells nothing of
its own: the court re-publishes the shows of the hosts who hold it at the
contest that opens the poll and the verdict or lapse that closes it, and **a
vote on a jury's poll moves nothing anyone sees** (its tally is hidden, D24).
The `poll` panel row shows at most three polls (D25); *vote in game: `poll
vote <#> <answer#>`* is Rodney's own text on the row — chat sees the poll and
votes in game (voting from Twitch chat is the broadcast build's, if wanted).
See [livestream.md](./livestream.md).

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| voting from chat (`!vote 2`) | `PollApi.vote` keyed by account | go-live-slate §§ 2, 3 |
| a show moderator asks | the opener leg in `PollLogic.ask` | a later build, once a seat names its show |
| a governance ballot | governance.md's deferred ballot | not this record — a vote of the polity binds |
| live tallies by count | `Document` has no count; a tally reads ballot rows | api-normalization-slate Part 8 |

## History

- **The court build (2026-12)** — `683f52be4a` (W1: the record, the five
  acts, the secret ballot) and `b5b5623187` (W4: `onAir`, the overlay's poke — since made local, the
  panel row). See [court.md](./court.md) § History.
