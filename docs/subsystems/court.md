# Court

The court decides **what becomes of a moderator's hold.** A **case** is one
question put to the court about one moderation act: *should this hold stand,
become the sentence the moderator proposes, or be lifted?* The moderator is
the executive and holds; the court decides; holds expire; a plea settles it
without a hearing; a contest goes to the court on the record; and review
disciplines the moderator (moderation-slate § 14a).

It is **out of the fiction**: the realm's court sits at the jurisdiction path
`/compact`, nothing in a room reads it, and the `court` view is `category:
civics` — courts-slate Part 5 rules that the fiction's courts, later, are the
same verb over a second matter. Only the moderation matter is built.

**The judge is the jury pool** (courts-slate: *"the jury is the
anti-office"*) — `CompactApi.inJuryPool`, asked and nothing else: **account
tenure** (the Court Act, Schedule S.1). A member sits on a jury when their
account is at least `court.juryTenure` days old (the PM's `config`, a whole
number ≥ 0; no way back to unset); with the setting unset, when it is as
old as the oldest account — at launch, one juror. An account's age is real
time, read from its stored creation time (the `users` index on `createdAt`
serves the oldest-account read). ⚠ While the nightly wipe runs, `users` is
wiped too, so "the oldest account" is whoever signed in first that day
(accepted, archive D25). Nothing in the court asks who a person is, and no
office judges. **The clerk is automatic**: it serves a case,
opens and closes the advisory jury's poll, enters a plea or a verdict on the
act, and lapses a case whose hold has ended — each on the record.

Shipped by the court build (2026-12); its slates are
[courts-slate](../slates/society/courts-slate.md) (the pool, the venire, the
fiction's courts) and [moderation-slate](../slates/society/moderation-slate.md)
§ 14a. The poll the court asks is a vote on the one vote substrate — [votes.md](./votes.md).

## The pieces

| Piece | Where | Role |
|---|---|---|
| `court` document | `/compact/court` (platform `elsewhere/compact/documents/court.court.yaml`, kind `court`) | ⭐ The court declared at its path (paths W7) — its `name` (*the Compact's court*). `--in <court>` names one by the bodies' rule; absent, the Compact's. |
| `Case` | `lib/court/Case.ts` over the `case` document at `<court>/cases/<n>` | The record: one kept document per case (below), numbered per court by the one sequencer. A named value object read and filed only by `CourtLogic` (`DocumentApi.fileKept`/`readKept`/`listKept`/`findKept`). |
| `CourtApi` ↔ `CourtLogic` | `api/court.ts`, `platform/idea/api/CourtLogic.ts` (`/platform/idea/api/court`) | `file`, `docket`, `caseOf`, `plead`, `contest`, `decide`, `waitingOn`, `courtDay`, `reversalRates`, `amendRefusal` (moderation asks it before a seat amends). The reads and the accused's and jury's acts take `inCourt` (`--in`). Writes take the court's own turn (§ The clerk). Statics take numbers and words; the reader is the execution context's actor (`lint:object-verbs`). |
| `ModerationApi.holdFacts` · `.enterCourt` | `api/moderation.ts`, gated to `CourtLogic` | The act as the court reads it, and the one writer of the court's outcome on the act (a `court` row — [moderation.md](./moderation.md) § The record). |
| `court` view | `documents/cmd/civics/court.command-view.yaml` | Bare (the docket) + `case`, `plead`, `contest`, `decide`; five controllers in `platform/idea/cmd/civics/`. Afforded on `CitizenMixin` (every played body — a citizen of the Compact; moved off `Persona` at review, 2026-12-04, with `office`, `committee`, `mod`, `conduct` and `government`) **and on `Login`'s allowlist** (an account ban pleads or contests from the sign-in screen — no subcommand carries `requiresAvatar`). |
| `--propose <duration>` | `mod.yaml` § `mute`, `ban` | Files a case in the act that holds (`ActRequest.propose`). Not on `eject` (an eject lasts no time — not a hold), nor on `inspect` (not proposable). |
| **an inspection** | `mod inspect` ([moderation.md § Homes](./moderation.md)) | A hold too (`CourtLogic.isHold`: mute, emote-only, ban, **inspect**), so the member may `court contest --entry <#>`: the court's lift ends it, its vary changes the length, uphold lets it run. Worded *inspection of a home* on the docket, the verdict and the ticker (`actWords`, `actNoun`). ⚠ Filed under *the Constabulary* — an inspection is entered as the seat's organization, so the reversal rate counts it there, not under *a constable*. |
| reason rows | `documents/reasons/court/**/court-*.reason.yaml` | Every line the court says, verbatim from the requirements' transcript. |
| `court-day` panel | `documents/lower-third-panels/court-day.lower-third-panel.yaml` | `when: court`, weight 2, 20 s — the overlay's Court Day. |
| `Events.CourtVerdict` | `lib/events.ts` | Emitted only by `CourtLogic` (§ The overlay). |

## The record

⭐ **A case is a `case` document kept under its court** (paths W7) —
`/compact/court/cases/<n>`, numbered **per court** by the kept transport's
one sequencer; the `court_cases` collection is retired. It carries no
`wipedWithAccounts`, so the documents' nightly reset keeps it (the record is
the realm's, not the day's). ⭐ **Its readers are its own**, filed with it:
private to the court's holder and the accused (D7's mechanism, as a hire's)
— a stranger's `cat` or CMS read of the path is refused, and everybody else
reads a case **only through the court's projection** below (`court`, `court
case`). Every field is written on every case:

| field | says |
|---|---|
| `n` | the case number people type (`court case 7`) — the court's own, from the path |
| `court` | the court that keeps it — derived from the path (`/compact/court`) |
| `matter` · `entry` · `filedOn` | what the case is about: a `moderation` entry number; `filedOn` (`moderation:<entry>`) is the card key the court finds it by — **one case per entry** |
| `respondentKey` · `respondentPlayerId` · `handle` | the accused: the account the act fell on (`account:<userId>` as moderation writes it), the character it was aimed at, and that character's name |
| `moderator` · `seat` · `rule` | who filed (moderation's `actorPlayerId`), the seat, the rule cited |
| `proposal` | `{ span: ms \| 'permanent', level }` — null for a contested plain hold |
| `filedBy` · `filedAt` | `moderator` or `accused`; when |
| `state` | `filed` · `contested` · `pleaded` · `decided` · `lapsed` |
| `statement` · `contestedAt` · `poll` | the accused's statement, when, the advisory jury's vote — its path, `<case>/jury` |
| `verdict` · `closedAt` | `{ outcome: upheld \| lifted \| varied, span, by, at, advice }`; when the case closed |
| `evidence` | the lines the act cited, **copied at filing** (the act row stores only a line's id) |

Card keys: `filedOn` (one case per entry), `state` (the docket and the
lapse), `respondentKey` (what waits on the accused).
⚠ **Times are moderation-clock ms** (`ModerationApi.now()`), because a hold's
end is — `testharness sanction-clock` moves both.

The case is the court's own record, keyed to a moderation entry by number
(D1): a second matter must not live in `moderation_events`. **The court's
outcome on the act** is a `court` row in the moderation record, folded by
`Sanction` exactly as an amendment (D2) — one record, one fold, two gates
(a seat's `amend` asks a grant and reach; `enterCourt` is gated to
`CourtLogic`). The row is labeled *the court*.

## The states

| from | act | to | who |
|---|---|---|---|
| — | `mod mute \| ban … --propose <d>` | `filed` | a moderator, for an act they may take |
| — | `court contest --entry <#> <statement>` | `contested` | the accused, on a plain hold on their account (files and contests at once) |
| `filed` | `court plead <#>` | `pleaded` | the accused — the proposal is entered, no hearing, no poll |
| `filed` | `court contest <#> <statement>` | `contested` | the accused — the statement on the record, the jury's poll opens |
| `filed` · `contested` | `court decide <#> uphold \| lift \| vary <d>` | `decided` | the jury pool — a filed case nobody contested may be decided on the record (a no-show) |
| `filed` · `contested` | the hold ends undecided | `lapsed` | the clerk, at the next read |

`decided`, `pleaded` and `lapsed` are terminal — **a decided case is final**
(courts-slate's appeal to the parent is named, not built). A closed case
refuses every step saying how it closed (*Case 7 was decided: varied to 7
days.*). A case is contested once.

**A case's act is the court's** (the finalize audit): a seat's amendment of
an act with a case — any `mod … --entry <#>` (`--lift`, `--for`, `--extend`,
`--rule`) — is refused by the court's own words, asked through
`CourtApi.amendRefusal` after the seat's grant and reach: *Entry 41 is
before the court: case 7.* (`court-before-the-court`) while the case is
filed or contested, and `court-already-decided` (*Case 7 was decided: varied
to 7 days.*, *Case 9 was pleaded: …*) once it is decided or pleaded — **the
verdict is final.** A hold that has ended lapses its case first, and a
lapsed case's act is the seats' again: its hold is over and the court never
decided it (an `--extend` there is a fresh executive act on an ended hold,
with no case). This also keeps a seat off a court row's wider level — a
court row exists only with a case.

**What the verdict enters** (D2, D3, D19):

- *uphold* makes the proposal the sentence (with its `--account`/`--network`
  level, D4); on a plain hold it keeps the hold's end and makes it a
  sentence (`change.class: 'sentence'`);
- *lift* ends the hold now (`change.lift`);
- *vary <d>* sets a sentence of `<d>` at the act's own level.

A length **counts from when the act was recorded** (time held counts toward
it), as an amendment's `--for` does. Every court-entered length is a
`sentence` — the court entered it, which is what a sentence is; `classify` is
not asked. Lengths are worded in days at most (*14 days*, *varied to 7 days*;
D18), unlike moderation's own lines.

**With `--propose`, `--account`/`--network` ride the proposal** (D4): the hold
is a character-level act at the node named, clamped as any hold; the level
arrives only with an uphold or a plea, when the fold moves the node to the
realm and `enterCourt` runs `holdAddresses` and `enforce`. `--propose` with
`--everyone` or `--entry` is refused (`moderation-flags-conflict`). The
judge's own long act still enters a sentence directly — the founding pool of
one *is* the court and needs no case.

`court contest --entry <#>` on an entry that already has a case contests that
case (D5). Its statement is asked for before anything is filed — a refused
contest writes nothing (*Say why: `court contest --entry 41 <your
statement>`.*). `file` refuses anything but a hold in force (a mode, a delete, an
eject, an ended act) with `court-not-your-hold`.

## Who may

- **File** — a moderator, in the act (`--propose`); the gate is the act's
  own seat and reach. `CourtApi.file` is gated to `ModerationLogic` and
  `CourtLogic`.
- **Plead, contest** — **the accused**: the account the act fell on, from
  any of its characters or from the sign-in screen (`holdFacts.mine` —
  moderation's `subjectOfActor`, a body or a `Login`). An unlinked relay
  chatter has no account and can do neither; their case lapses.
- **Decide** — the jury pool, `CompactApi.inJuryPool(actor)` and nothing else.
- **Read** — anyone (`court`, `court case`), projected for the reader.

## The projection — who reads what

Decided in `CourtLogic`, never by the row (G3, G4):

- **The accused is named to the public only once they contest** —
  contesting is public, by handle (§ 14a: *"always public"*). Before that
  the docket and `court case` read *a player*; a pleaded case never names
  them. The accused, the filing moderator and the jury pool always read the
  name.
- **A public case shows public evidence.** A private line (a DM, a private
  frequency) is shown to the accused and the jury pool only; anyone else
  reads *(a private line — shown to the court only)*. An act by name cited
  no line: *Evidence: no line cited.*
- The name is masked in a cited line by Unicode-aware edges (letters,
  digits and `_` of any script), so *Zoë* at a line's start or end is masked
  as surely as *Bea*.
- Evidence is cut **at filing**, and only when **the moderator** files
  (`holdFacts(entry, { evidence })`): an act
  that answered a report copies the report's evidence; one by `--msg` cuts
  from the filer's delivered lines (`evidenceFrom`). A plain hold contested
  by `--entry` cuts none — the reader of that moment is not the filer.

## The clerk — what happens on its own

**Lapse is reconcile-on-read; nothing is scheduled** (D6, moderation's own
rule). Every court read — `docket`, `caseOf`, `waitingOn`, `courtDay`,
`plead`/`contest`/`decide` — first closes any open case whose hold is no
longer in force: state `lapsed`, `closedAt` the hold's true end, a `court`
row (`outcome: 'lapsed'`, no change), the jury poll closed, the parties told. With nobody reading, a lapse is *recorded* at the next read, stamped
with the true end. A timer would not survive a restart or see the test clock.

⭐ **One court write at a time** (the finalize audit): a filing, a plea, a
contest, a verdict, the court's answer to a seat's amendment, the lapse and
the mark that somebody was told each take their court's turn (paths W7:
`DocumentApi.keptTurns('case')` at the court's path; the case's number is the
kept transport's sequencer's, inside the same turn), and each re-reads its case
inside it — so two acts on one case in
one moment cannot both pass a check the other's write makes false (a plea and
a contest: one enters, the other reads *was pleaded*), and two reads never
both lapse one case. A notice is worded outside the turn and marked inside
it, on the case as it then stands: a verdict landing as somebody signs in
stays the verdict.

**The jury's poll** opens at a contest (`VoteApi.askFor`, *Case 7 — uphold,
lift, or vary?*, kept **under the case** at `<case>/jury` — poll 1 there,
reached with `poll vote 1 <answer> --in cases/7` — its tally hidden while
open) and closes at the verdict or the lapse (`VoteApi.endFor`);
its totals are the **advice** recorded beside the verdict. It advises; it does
not bind (a binding jury waits on Art. VI §5).

⭐ **What a case settles for the standing ledger** (the standing build,
2026-12). Every outcome the court enters (`ModerationApi.enterCourt`) calls
`StandingApi.settled('moderation:<entry>', …)`: `pleaded`, `upheld`,
`varied` and `lapsed` settle the act **stands** (a lapse too — the hold ran
its course undecided); `lifted` releases the seat's moderation-pay pledge and
reverses the resolve beat's Play line. The ledger never reads the docket:
`ModerationApi.howStoodOf` reads the court's last `court` row on the act and
tells the receipt `pleaded` · `upheld` · `varied` · `lapsed` · `lifted` (an
ended hold with no case is `unchallenged`). See
[moderation.md § What the record earns](./moderation.md).

**The retired appeals are not adopted.** An `appeal` row an earlier build
wrote stays in moderation's record, unread: the person filed it under the
seats-only appeal, and a case would make them public without their consent
(D9, D20, D21 withdrawn at finalize — see § History).

## Who is told

Two different things (the inbox build). ⭐ **A step that happened is news**
(`SocialApi.notice`, the kind `/platform/news/court`): filed when it happens,
kept for the ACCOUNT until it is read on any of its characters, said at once to
whoever is playing. ⭐ **A case that awaits somebody's act waits on them**
(Court Act 5.1): read off the cases at every asking (`CourtApi.waitingOn`), shown
at each sign-in and at the top of `inbox`, and gone the moment the case moves.
The case itself remembers nobody.

| who | news | what waits on them |
|---|---|---|
| the accused (`respondentKey`, the account) | the verdict or the lapse | a case filed on their hold, until they plead or contest (`court-notice-filed`) |
| the moderator who filed (their account, found by the character) | a plea, a contest, a verdict, a lapse | — |
| the jury pool | — | each contested case but their own, until it is decided (`court-notice-jury`) |

⭐ **Every verdict is also on the court's own feed** (`verdictsFeed` on its document,
`/compact/court/verdicts`), in the words the overlay's ticker says: the accused by
handle once contested, *a player* otherwise, and never who decided it
([chat.md § Feeds](./chat.md)). What awaits decision goes to no feed (Court Act 5.2).

Both waiting lines are also said once, live, to whoever is signed in when the
case is filed or contested. A guest has no account to keep news, so an outcome is
said to the body that is there. An account held at the door is told by
`SocialApi.doorNotices`: what waits, then its unread news of the kinds whose row
says `atDoor: true`. ⚠ Moderation's own notices are different facts, repeated
at every sign-in while a sanction stands.

## The public log and the reversal rate

The case's outcome is the `court` row in the moderation log's own cursor
(`case 7 · rule 1 · a constable · varied` — by seat, **never the accused**).
**The reversal rate** is derived on read from every court's cases (D12):
per seat label, *acts taken to court* (every case on its acts, any state)
and *reversed or changed* (decided `lifted` or `varied`).
`CourtApi.reversalRates()` → `SeatRate { seat, taken, reversed }`, busiest
first; `conduct log` words it under the log (`court-seat-rate`), and the web
reads `GET /api/moderation/rates` (anonymous; any query key a 400) — the web
words the line itself (D22). It writes nothing — no lapse (a lapse moves no
count) — and words each case's seat from the seat the case
stored at filing, in the log's words (`Case.seatWords`, the rule of
`Sanction.seatLabel`), never a read of the act per case.
See [moderation.md](./moderation.md) § The conduct code and the public log.

## The overlay

One event and one fact reach Rodney ([livestream.md](./livestream.md)) (P17):

| what | told how | the feed does | scope |
|---|---|---|---|
| **the verdict line** | `Events.CourtVerdict { line }` — the one global event, emitted only by `CourtLogic.decide` | a `stream-event kind:'verdict'` with the line | every overlay socket, as `new-player` — a verdict of the realm's court is public; no game client, room or channel |
| **Court Day** | **locally, never broadcast**: at a contest, a verdict on a contested case or a lapse of one, the court asks each signed-in host who holds it (in the jury pool, broadcasting) to `republishShow()` | on that host's re-published show (`StreamShowChanged`, `factsMoved`), re-reads `CourtApi.courtDay(thatHost)`; re-pushes only when it moved | that host's overlay sockets only |

⭐ *The owner, at review (2026-12-04): "We generally favor local notification
over global."* The build first shipped `Events.CourtDayChanged` and
`Events.PollChanged`, two global pokes; both were removed — the court and the
poll tell the body whose overlay shows them, and Court Day sits on the overlay
of a host who holds the court (as the jury's poll does, G5), not on every
overlay. Only the verdict stays global.

**The verdict line** is worded by the reason row `court-verdict-ticker`
(*COURT · case 7 · Bea · mute in help varied to 7 days*) — the accused by
handle only if they contested; *a player* otherwise (D23). A plea and a
filing emit nothing: a plea stays in the unnamed log.

**Court Day** is `StreamShow.court` — `{ cases: [{ case, who, rule,
statement, advice }] }`, the contested cases lowest first, or null when none
is (the panel is absent). The statement is its first line, whole; the
overlay ellipsizes (D24). `advice` is the jury's totals once its poll has
closed. The panel shows at most three rows (D25).

## Decisions worth keeping

- **D1** the case is its own record; **D2** the outcome is a `court` row in
  moderation's record, one fold with amendments; **D3** a sentence counts from
  the act; **D4** a proposal carries the level, the hold stays character-level;
  **D5** one case per entry, `--entry` on a filed one contests it.
- **D6** lapse on read, nothing scheduled; **D7/D16/D17** told once, by
  marks on the case: replaced by the inbox build (§ Who is told).
- ~~**D9/D20/D21**~~ the old appeals adopted as cases — withdrawn at
  finalize (§ History).
- **D18/D19** days at most; every court-entered length is a sentence.
- **D23/D24/D25** the ticker never names an uncontested accused; the
  statement uncut; three rows a panel.
- No `Matter` protocol and no `court` row yet (one implementer each —
  promote at the second); no `CourtRegistry`, no mixin, no hook, no setting.

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| the pool beyond one, panels, recusal | `CompactApi.inJuryPool`'s body; `verdict.by` is one juror's identity | courts-slate |
| a second matter, the fiction's courts, filing at a courthouse | `Case.matter`, `Case.court`; `CourtLogic`'s calls into `ModerationApi` are the `Matter` protocol's future cut | courts-slate |
| appeal from a verdict | a `decided` case is terminal | courts-slate § appeal |
| a binding jury | `verdict.advice` beside the verdict | moderation-slate § 14a |
| a timer for lapses | D6 | not slated |
| a verdict on Twitch | a `--twitch` hold timed the chatter out for the hold's length; a verdict does not touch Twitch | named, not built |

## History

- **The court build (2026-12)** — `build/court`, `415b643f67` (W0, the case)
  through `b5b5623187` (W4, the overlay), with the W5 drive and walk after.
  The case filed in the act that holds, read on the docket and lapsed on the
  record (W0); polls (W1, [votes.md](./votes.md) — one vote substrate since the review, D29); plead, contest, decide —
  and `conduct appeal` retired into `court contest` (W2); the log's outcomes
  and reversal rates (W3); Court Day, the poll row and the verdict line on
  the overlay (W4). Requirements and plan: `docs/requirements/court-requirements.md`,
  `docs/plans/court-plan.md` (both retired at the sweep, 2026-12-04 — `git log --all -- <path>` them).
- **Audit fixes (finalize)** — the verdict is final and a case's act the
  court's (`CourtApi.amendRefusal`, `court-before-the-court`); evidence cut
  only by the moderator's filing; an `--entry` contest's statement asked
  before filing; one court-wide turn for every court write; Unicode name
  masking; the rate a pure read off the stored seat (`Case.seatWords`);
  `republishShow` gated to `CourtLogic` and `VoteLogic`.
- **D9, D20, D21 withdrawn** — the old appeals' adoption, `ModerationApi.appeals`
  and `Case.fromAppeal`, dropped at finalize: the platform was not live; adopting appeals as contested cases would have published people who filed under the seats-only appeal.
- **Privacy holes (2026-12, `6a8386634f..HEAD`, W3)** — `inspect` joined
  `isHold`, worded *inspection of a home* in both of the court's places
  (the plan's *"opened a home to"* had no line and is unused).
- **The standing build (2026-12, `86db7d5e61..5aa4de33a3`, MR !890)** — the
  court's outcomes settle moderation pay (§ The clerk): a lift releases the
  pledge, every other outcome stands.
