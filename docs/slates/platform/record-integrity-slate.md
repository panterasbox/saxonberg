# Record-integrity slate — tamper-evidence, for real

> **Maturity:** designed · 2026-12-04

> **Status: UNBUILT** — every ledger is still append-only by convention;
> the guarantee is entrenched in Art. VII and implemented nowhere
> (re-verified 2026-09-19: no `prevHash` / Merkle / beacon anywhere under
> `packages/server/src`; `positions` still upserts in place —
> `schema/positions.yaml:18` *"the write is an upsert"*; no
> `position_events`, docket or roll collection under `schema/`).
> **Left:** event-source `positions` → `position_events` · `prevHash`
> chaining with canonical serialization + the single-writer append
> discipline · the Merkle checkpoint ·
> anchoring via `GitApi` to third-party hosts · the published export +
> standalone verifier · the member self-audit view · an external beacon
> for draws (the grinding attack named in requirements) · ⭐ (2026-11-18) the
> interface — the ✓ line on every meta card and `verify` (§ *The interface*) ·
> chaining declared per collection, every append-only ledger · erasure by
> destroying data beside its fingerprint · a format version on every entry ·
> the break alarm and the standing bounty · realms witnessing each other
> **Size:** a build

**Captured 2026-07-31**, out of the government design run. The
guarantee is **specified and entrenched** — Art. VII of the
[draft constitution](../../compact/governance/draft-constitution.md), an
**eternity clause**, and a whole manifesto chapter (*The Record —
Don't Trust, Verify*). It is **implemented nowhere.**

Every ledger we have — including the three the legal build adds (the
Roll, the docket, `position_events`) — is append-only **by
convention**: the code only appends. That is not the same claim.

> **"We don't rewrite history" and "you can prove we didn't" are
> different products, and the second is the one the design sells.**

This is **record infrastructure**, not governance — its consumers
already include the bank ledger, the chronicle, `accountability_events`
and the authoring ledger. Governance is merely the caller whose
constitution makes it non-optional. (Same reason
[branch-policy-slate](./branch-policy-slate.md) is its own slate.)

Related: [cooperative-slate § tamper-evidence by
construction](../society/cooperative-slate.md) (the design-level treatment this
build-level slate serves), [legal-code-slate](../society/legal-code-slate.md),
[journalism-slate](../society/journalism-slate.md),
[git-workflow.md](../../subsystems/git-workflow.md),
[influence.md](../../subsystems/influence.md).

## Start with the uncomfortable part

> **A hash chain the operator can recompute is theater.**

If the server computes the hashes and holds the whole log, an operator
with database access rewrites entry 400 and re-derives every hash after
it. The chain is **internally consistent and completely false.**
Hash-chaining alone buys evidence against a careless or partial
attacker — **not** against the party the constitution explicitly says
integrity must be independent of.

## The guarantee decomposes into three — only two are cryptography

| Defends against | Mechanism | Notes |
|---|---|---|
| **revision** — altering what happened | **anchoring** — publish the chain head where the operator cannot reach it | **the load-bearing piece** |
| **fabrication** — inventing what did not happen | **member self-audit** (signatures are the upgrade) | crypto does not help here |
| **miscounting** — deriving the wrong answer honestly | **publish the inputs + the algorithm**; anyone recomputes | no signatures needed |

**You can rewrite the chain; you cannot rewrite yesterday's published
head.** Everything else is bookkeeping around that one fact.

## ⭐ Fabrication has a defense we already built

The operator appends five hundred fake yea positions — perfectly
chained, perfectly anchored, entirely false. Crypto does not help: the
log is honestly recording a lie.

The real defense is that **the victim notices.** Every member can see
their own acts, and no act should appear under their name that they did
not take. Which means mass fabrication only works from accounts nobody
is watching —

> — **and dormant accounts are off the roll.** Fabricated positions from
> disenfranchised members contribute nothing to numerator *or*
> denominator, so the operator must fabricate from **active** accounts,
> which have humans attached who can look.

**A third consumer for the disenfranchisement amendment**
([legal-code-slate § The roll](../society/legal-code-slate.md)), and an
unexpected one: **the roll converts an undetectable attack into a
detectable one.**

*(Full per-actor signatures — cooperative-slate's "signed actions" —
remain the strict upgrade. They are deferred, not rejected: keys in a
browser game mean key loss, and key recovery through a trusted party
reintroduces exactly the trust the scheme exists to remove. Self-audit
plus the roll is the **proportionate** first cut.)*

## Scope: governance only

> ⛔ **Superseded 2026-11-18** (§ *The interface, the alarm, and witnessing*):
> **every append-only ledger is chained**, declared per collection — the cost is
> near zero, and chaining a chosen subset invites *"why not that one?"*. The bank
> ledger joins.

Chain what the constitution names, not gameplay: **the Roll**, **the
docket**, **office handoffs**, **investiture / confidence**, **draws**,
**position events**. The bank ledger wants the same treatment
eventually (it already has a sealed single-writer chokepoint, which is
half the work) — **named, not scoped in.**

### ⭐ `positions` is the odd one out, and must be fixed first

Every other influence collection is a **rebuildable cache over an
append-only event log** — `participation_events`, `renown_events`,
`producer_events`. **`positions` stores current state and mutates rows
in place**, which a chain cannot sign: chains want immutable entries.

Event-sourcing it into **`position_events`** serves three things at
once:

1. **conviction** — `realSince` is already an *event* fact, not a state
   fact;
2. **the docket** — position events are what the sweep reads;
3. **this slate** — an immutable, chainable entry.

**First task regardless of the rest.**

## Anchoring — and we already ship the integration

**Push a checkpoint to a third-party git host.** A checkpoint is a
**Merkle root over all log heads** — a few hundred bytes — and
[`GitApi`](../../subsystems/git-workflow.md) already does
snapshot-and-push. That buys:

- **third-party timestamps** (the host's, not ours);
- **public history** anyone can read;
- **free replication** by anyone who clones.

Boring technology, no crypto-adjacent baggage, and **multiple anchors
are strictly better than one** because they cost nearly nothing.

## Then ship the verifier — and the acid test

> **If the verification runs on our box, it isn't verification.**

A **standalone script** plus an **exportable log**: check the chain,
check heads against the published anchors, **recompute tallies from
position events** and compare against the published counts. Art. VII §2
("re-derivable by any member") is satisfied by *shipping the
re-derivation*, not by asserting it.

Which settles the **integrity branch**'s real relationship to all this:

> **Its attestations are conveniences, never authorities** — anyone can
> re-derive them. **An integrity branch that must be trusted has
> failed.**

## Sealed records fall out free

Chain the **hash** of a sealed entry; publish **existence + hash**,
withhold content; on unsealing, anyone checks it against the hash.
That is Art. VII §4 ("integrity provable without disclosure") satisfied
with no new mechanism — and it is **seal-don't-hide** again, with the
docket carrying existence while content stays closed.

## Draws need an **external** beacon

⚠ Commit-reveal seeded from a checkpoint hash is **grindable**: the
operator controls what enters the log and can reorder or pad to shift
the result.

**Fix the pool, publish the commitment, draw from a public randomness
beacon** (drand or equivalent — one HTTPS call). Name the grinding
attack in the requirements so nobody later "simplifies" it back to a
self-seeded draw.

## The honest limits, stated precisely

Art. VII §5 already concedes *detectable, not impossible.* The
precision matters, because overclaiming here is the worst available
failure:

- **anchoring detects revision, never fabrication;**
- **self-audit + the roll detect fabrication — but only where someone
  looks;**
- **nothing prevents an operator from going dark.** There, *silence is
  itself evidence*, and **exit** is the remedy (Art. X §4);
- and — the one people conflate constantly —

> **Tamper-evidence guarantees the record, never the law.** A bad rule,
> honestly executed and faithfully recorded, is a **political**
> failure, not an integrity one.

## Two implementation hazards

| Hazard | Why it bites |
|---|---|
| **canonical serialization** | field order, float formatting, unicode normalization — verification fails on *honest* data. The classic footgun. |
| ⚠ **concurrent appends** | two writers reading the same `prevHash` **fork the chain**, and Mongo gives no serialization for free. **Every governance log needs a single-writer discipline** — this is the real design work in the build. |

## Build order

1. **Event-source `positions`** → `position_events` (wanted anyway).
2. **Chain the governance logs** — `prevHash` / `hash`, canonical
   serialization, single-writer append.
3. **Periodic checkpoint** — `ScheduleApi.recurring`, Merkle over heads.
4. **Anchor** via `GitApi` to one or more third-party hosts.
5. **Publish** the log export + the **standalone verifier**.
6. **Member self-audit view** — a `standing` / `chronicle` sibling:
   *my acts, on the record.*
7. **External beacon** for draws.

## ⭐⭐⭐ The interface, the alarm, and witnessing (2026-11-18)

Talked through with the owner, out of the courts design
([separation-of-powers-slate](../society/separation-of-powers-slate.md)). The
owner: *"In the manifesto I kinda say 'blockchain' and assume people know what
that means … my first question is what's it gonna cost me? And is this thing like
tape, where it's impossible to search but super cheap to append to?"* Then: *"What
interface, if any, do we need for the record, and who uses it?"*

### What it costs, and why it is not tape

- **A hash chain**: each entry carries the fingerprint (SHA-256) of the one before;
  edit an old entry and every later link visibly breaks. The rest of what people
  call *blockchain* — mining, tokens, consensus among strangers — solves a problem
  we do not have: agreeing on a record when **nobody is trusted to write it**. We
  have one writer; it need not be trusted, only **caught**.
- **The loophole is a recomputed chain; the fix is anchoring** — publishing the
  latest fingerprint where we do not control it: a git push to a public host, a
  free public timestamp (OpenTimestamps anchors into Bitcoin with no coin on our
  side), a public post. Anchoring publicly also stops showing different histories
  to different people.
- **Cost, in dollars, effectively zero**: microseconds per hash; about 64 bytes per
  entry (a million entries ≈ 64 MB); one published hash an hour; verification runs
  on the verifier's machine. **The real cost is discipline**: ordered appends per
  chain, canonical serialization, and no in-place updates (§ *Two implementation
  hazards*; `positions` first).
- ⭐ **Not tape.** The chain is two extra fields on ordinary rows; rows stay indexed
  and queryable exactly as now. What changes is **no edit, no delete — a correction
  is a reversing entry**, as accounting has always worked. A Merkle checkpoint folds
  new entries into one anchored fingerprint, and proving one entry is in it takes
  about 20 hashes for a million entries.
- **The two honest limits** (§ *The honest limits*): it proves nothing was changed
  afterward, never that an entry was true when written — the open code and the
  court's code review cover that half; and **erasure** (below).

### Who uses it

| who | needs | how often |
|---|---|---|
| **every player** | trust that what they see was not changed; a check of their own entries | rarely, by choice |
| **judges** | proof an entry is genuine and unaltered, as evidence | every case citing the record |
| **legislators and press** | history — what was enacted, when, the tallies | often, through `law` and `bill`, not the chain |
| **outside watchdogs** | the whole record, verified independently, no character needed | continuously, by tooling |
| **the server** | write, anchor, self-check | always, automatically |

### ⭐⭐ The interface — a ✓ on every card, and one verb

- **Every meta card** — a bill, a law, a ruling, a notice, a vote, a ledger entry —
  shows one line: *on the record · entry 41,207 · verified ✓ · anchored 18 min ago*.
  The padlock in a browser: the interface for nearly everyone.
- **`verify`** **[DECIDED — lens 1]** — *record* is taken by the record layer behind
  `recall`, and the verb should say what you do:
  - `verify <bill · law · case · notice · entry>` — ⭐ **shows its work**: the entry,
    its fingerprint, the link to the one before, the checkpoint, the anchor, each
    step checked (the physics receipt's principle — "don't trust, verify" is itself
    the lesson);
  - `verify mine` — **the member self-audit**: every entry about you, checked and
    listed; ⭐ for a secret ballot, the record holds a sealed fingerprint of each
    vote, so you confirm *your* vote was counted without revealing it;
  - `verify status` — the record's health: last anchor, any reported break.
- **Outside the game:** the public export (every entry, or its fingerprint where it
  holds personal data) · **the standalone verifier**, open source and run on your own
  machine — deliberately outside our code, since a verifier we run proves little ·
  the anchor list.

### ⭐⭐ When it breaks

A failing proof is **self-evident** — anyone can re-run it — so a break settles the
facts at once; what remains for the court is *who*.

- **Anyone may report a break**, the failing proof attached.
- **A public alarm**: `verify status` turns red everywhere; every card shows it.
- **A conduct case files automatically** against whoever held write access at the
  time ([separation-of-powers-slate](../society/separation-of-powers-slate.md) § 7o).
- ⭐ **No automatic suspension** **[DECIDED — lens 7]**: suspending write access before
  a ruling would be punishment before process, and could halt the realm, since the
  writers run it. **Interim suspension is the court's to order.**
- **Recovery** goes back to the last good anchor; anchors are the restore points.
- ⭐ **A standing bounty for proving a break** **[DECIDED — lens 6]**: the most
  valuable labor for the Compact, standing by formula. Nobody can manufacture one to
  collect it — only write-access holders could, and they are excluded.

### ⭐ Realms witness each other **[DESIGNED now; built at the second realm]**

Each realm publishes its latest checkpoint into its neighbors' records. Rewriting
one realm's history would then mean rewriting every realm that witnessed it — the
federation as its own notary, and the most honest answer to *who watches the
watchers*: everyone else.

### Decisions

| question | answer | lens |
|---|---|---|
| the verb | `verify`, which shows each step; the ✓ is the summary | 1 |
| which collections | **declared in each collection's schema doc** — no code per ledger | 2 |
| how much | **every append-only ledger**, the bank ledger included | 6 |
| in-fiction documents | ⭐ **never certified** — forgery in the fiction (a forged letter, a laundered corpse) is gameplay; the chain vouches that a case happened, never that its evidence is genuine | 3a |
| anchoring | **Tier A** — *the record can never be faked* is a manifesto floor, meaningless if a polity can stop anchoring | 3b, 7 |
| a proven break | standing by formula; writers excluded | 6 |
| after a break | alarm and an automatic case; interim suspension only by court order | 7 |
| realm witnessing | designed now, built at the second realm | the owner |

### Gaps the pass found

- ⚠ **A format version on every entry** (lens 5) — the serialization will change; an
  old entry must re-hash the way it was first hashed, or an upgrade looks like
  tampering.
- **Genesis is now** — no players and no data, so the chain starts clean.
- **Erasure** (lens 4, the owner's to confirm) — the chain holds a *fingerprint* of
  personal data, the data lives beside it (encrypted with a per-person key where
  needed); erasing destroys the data or the key, the chain still verifies, and the
  person's data is gone. It is the *purge a person's data* operation
  ([separation-of-powers-slate](../society/separation-of-powers-slate.md) § 7l) and
  is designed with the chain from the start.

## ⭐⭐⭐ The Archivist — survival, and who answers for it (2026-12-04) **[DESIGNING — the owner]**

Out of the durable-record conversation, before beta capital standing is first minted (go-live § 8, build 0b). The
owner: *"if we're gonna start keeping backups, that actually is a much bigger governance conversation … the idea of
keeping backups is as important to the game as keeping logs and the person who writes the backups can potentially
undermine every other institution in the game … I want an actual framework in place for this not just some adhoc
solution."* This slate so far covered whether the Record can be **trusted** (tamper-evidence). This section covers
whether it **survives** (copies, restore) and **who answers for it**. Art. VII already promises both: *replicated*
and *operated by the executive*.

**Ruled so far:**

1. **The Record gets an office** — the owner: *"we want an accountability trail so that means an office."* The name is
   already in Art. I §6 (*"the integrity of the record is independent of its keeper"*): the **Archivist** (seat
   key `archivist`). Named by the owner over *"Keeper of the Record"* (*"a terrible name"*). Not *Minister of the
   Archive*: a Minister serves the Prime Minister's government (Finance, Trade), while the institutions that stand
   apart carry their own titles (the Governor of the Central Bank, the Registrar of Corporations). The Archivist is one
   of those.
2. **The Record runs on its own; the Archivist answers for it.** The owner: *"I want someone accountable for the record
   operating independently. that doesn't mean they need to oversee every little backup and log."*
   - Copies, anchoring, and each institution writing its own log are **mechanical**; no one's hand is on the
     day-to-day.
   - The Archivist answers for the Record **working** (copies landing, drills passing, the Record verifying) and acts
     only on the rare and consequential: a restore, a key rotation, a response to a failure.
   - Every act is an entry on the Record under the Archivist's name. The Archivist never **authors** another
     institution's entries: the bank, moderation and the court write their own.
3. **Independent like the central bank** — the owner: *"independent like the CB is independent."* That is § 7g's
   ruling applied to the Record:
   - its own institution under a **records rule**, not the Prime Minister's instrument;
   - every act a tool bounded by the rule and logged with its authority;
   - an act outside the rule a **removable offense with the evidence attached**.
   - ⚠ Consequence: arming the nightly reset (today a setting only the Prime Minister may change, `config`, tier B)
     is an act on the Record, so it moves under the Archivist and the rule.

**What survives today (surveyed 2026-12-04):** nothing. The live database is a free Atlas M0, which has no managed
backups, and there is no export tooling anywhere. Every collection that makes a person is `reset: wipe`: the account,
its three login rows, the character's body record, and every standing log and cache. Capital standing has no
collection yet; build 0b creates it, and giving-slate already rules its ledger keep-on-reset. Restoring a standing
log moves no figure until its cache is recomputed. The login tokens are encrypted under a key held in AWS.

**The narrow need that started this** (the owner, 2026-12-04, before the framework):
- pay nothing: the free M0 stays;
- keep only **identities and accrued standing** — everything else is content in git, and *"if we have to blow
  everything else away we can still recreate the legislature and then from there we should be able to do everything
  else"*;
- production never resets that set;
- a nightly **encrypted** export of just that set, kept in a **private GitLab repo** (versioned history) plus a copy
  on the box;
- a restore drill.

⚠ The GitLab copy reverses live-instance-testing-slate § 8's *"never pushed anywhere"*. It is encrypted player data,
off the box, by the owner's ruling.

**Decided by the lenses** (the owner: *"if you're doing product design use the lenses like anything else"*):

4. **The records rule.**
   - **What it keeps forever:** identities and accrued standing, never wiped on any schedule by anyone. That is the
     owner's set, and only that set (lens 2: everything else rebuilds from git with no code).
   - **What it copies:** that set, nightly, encrypted, to the private repo and the box.
   - **When it restores:** only to repair a **loss** (records destroyed or corrupted), never to undo an act that
     legitimately happened. A restore puts back missing or damaged records and never overwrites a newer valid one;
     the cause is published with the act. *Lens 7 + A2:* a restore that rolls back legitimate acts is rewriting
     history, which Art. VII and the append-only ledgers forbid; a repair is not.
   - **The drill:** a restore drill before the first mint, then monthly, its result an entry on the Record. The
     cadence is the **grain**, which the polity may change; the drill's existence is the rule.
5. **Appointed and removed like the Governor.** A founder-established executive seat whose default holder is the
   founder. Removal for an act outside the rule follows the central bank's rule, with the evidence attached. The
   elections and no-confidence that would remove either are the deferred governance build. *Lens 7:* the owner's
   "independent like the CB" is the whole instruction; one mechanism, not two.
6. **The keys.** The export's encryption key and the private repo are the Archivist's. While the seat falls to the
   founder by default, they are the founder's. `TOKEN_ENC_KEY` stays a deployment secret, exactly as today. A restore
   needs both, which is stated wherever the drill result is posted. *Lens 7:* say who can read the copy.
7. **Verification without reading.** The copy holds identities, so it is never published (transcripts-are-private:
   what is about a person is shown to that person). What members verify is the Archivist's **acts**: each export, drill
   and restore is an entry on the Record, with the export's size and fingerprint. Record-integrity's anchoring (the
   rest of this slate) is the later, stronger answer. *Lens 4, decided by Art. VII §4:* "integrity is provable
   without disclosure".
8. **The real pen, stated honestly.** Whoever holds the Atlas and AWS credentials can copy, restore or erase any of
   this whatever the offices say, and today that is the founder alone. The Archivist is a proxy for that pen (power is
   write access); the seat's description says so, and says the pen moves when the credentials do. *Lens 7.*

Nothing above is a lens-4 fork the owner must still rule on. The narrow build (identities and standing durable, the
nightly export, the drill, the Archivist seat with its acts on the Record) goes to requirements.

## Reuse ledger for the plan (durable record, 2026-12-04)

Every concept the durable-record build needs, what already does it, and whether the build reuses it. Requirements:
[durable-record-requirements](../../requirements/durable-record-requirements.md).

| concept | what already does it | reuse or new |
|---|---|---|
| a collection that no reset touches | the per-collection `reset:` rule (`keep`), generated into the reset table by `gen:schema` | reuse — the durable set is a reset rule, plus a marker saying it is copied |
| a seat that answers for an institution | `OFFICE_APPARATUS`, the founder default, the `office` verb | reuse — one more founder-established executive seat |
| an institution's verb: a dashboard and recorded acts | `reserve` (dashboard, `supply`, `set`, `override` with a reason) | reuse the shape — `archive` |
| an act recorded under its author with a reason | `reserve override`'s ledger line; `chronicle` deeds | generalize? — the Record's own log is new unless an existing ledger fits; the plan decides |
| arming the reset | `ResetWarden` + `world.reset.*` settings via `config` | move — the settings leave `config` for `archive reset` |
| encrypting a secret at rest | `EncryptedStringMarshaller` (AES-256-GCM under `TOKEN_ENC_KEY`) | partial — at-rest field encryption, not a whole-file export |
| pushing to a git remote from the server | `GitApi` snapshot-and-push (git-workflow.md) | candidate for the archive repo push |
| something scheduled nightly | `ScheduleApi.recurring` (in-process, as the reset uses) | reuse, unless the copy must run with the game down |
| a restore | nothing | genuinely new |
| a read of record sizes | `scripts/record-sizes.ts` | reference only |

## Open questions (for requirements)

1. **One chain or many?** Per-log chains with a checkpoint hashing all
   heads is the instinct (flexible, and one head to anchor) — confirm
   against the single-writer constraint.
2. **Checkpoint cadence** — how often, and does it ride the same sweep
   as governance? (Cheap either way; the anchor push is the only cost.)
3. **Retention of the exportable log** — permanent, or checkpointed
   compaction with the old chain retained by replicas?
4. ~~**Does the bank ledger join in v1?**~~ **Yes** — every append-only
   ledger is chained (2026-11-18).
5. ~~**What exactly does the self-audit view show**~~ — `verify mine`: every
   entry about you on every chained ledger (2026-11-18).
6. **Signature upgrade path** — if per-actor keys land later, do
   historical unsigned entries stay valid (grandfathered, with the
   transition itself anchored)?
7. **Erasure** — confirm fingerprints in the chain with data stored beside
   them, destroyed to erase (2026-11-18).
