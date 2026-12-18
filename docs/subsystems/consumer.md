# The consumer stock — retired (Play is lines of the standing ledger)

⛔ **Retired by Standing — Make and Play (MR !890).** This doc used to
describe the consumer stock as a measured aggregate: a participation log
(`consumer_events`), a materialized `consumer` collection, the
`engagement × renown` projection, the floor build's one-per-account grant,
the `participation.*` settings and `ConsumerApi` / `ConsumerLogic` /
`StandingApi.participationOf`. All of it is deleted.

**What replaced it.** Play — the stock the code still calls `'consumer'`,
weighing the Consumer House — is **lines of the one standing ledger**, paid
only by the Standing Act:

- **membership** — one line at an account's first arrival (the grant's
  successor; it never fades);
- **milestones** — a character's first walk into a place the law names;
- **Schedule C** — a trope the law adopts (by its digest) pays the role it
  names, under weekly caps; a trope marked as debt records debt, which
  every later Play line pays first and which never shrinks the figure.

Every account's characters sum; the figure is shown on the Compact
character. Renown no longer multiplies into Play — it remains the quality
measure with its own readers ([renown.md](./renown.md)).

Read instead:

- [standing-ledger.md](./standing-ledger.md) § Play — the lines, the doors
  (`StandingApi.fact`, `tropeMatched`), debt, the surface;
- [influence.md](./influence.md) — the three-stock contract, the account
  roll-up, the dispatch lock (now `LaborLogic.lockDispatchEvent`);
- [narrative.md](./narrative.md) — the trope matcher whose fourth write
  pays Play.

The rationale that built the participation log — that presence is
time-integrated and cannot be backfilled — survives in Make's raw play log
(`labor_events`, `reset: keep`), which records each account's play buckets
for the week's draw ([influence.md](./influence.md) § The labor stock).

## History

- Built as the participation faucet + `engagement × renown` projection (the
  engagement-meter build).
- The floor build (MR !857) turned the played faucet off and gave every
  account a grant (D28, D29).
- **2026-12 — retired** by Standing — Make and Play (MR !890,
  `86db7d5e61..5aa4de33a3`): Play became ledger lines paid by law; the log,
  the aggregate, the projection and `ConsumerApi` were deleted.
