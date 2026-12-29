# Narrative — acts, beats and tropes

The kernel's descriptive half of plot, and the one door characterization
goes through. Every act records **who chose it, what it follows from, the
people it touched and who saw it**. A small, versioned vocabulary of
**beats** reads those records. **Tropes** — rows a roster pack ships — turn
beats into trait, regard and renown writes, and are told in the chronicle.

⭐⭐ **The kernel holds no moral opinion.** Everything up to and including
the beat is descriptive. The trope is the first prescriptive unit, and
every trope lives in a pack (`morality-commons` today) that **nothing may
depend on** (`lint:tropes`). A world without a roster characterizes nobody,
and every trade still runs. A different community may ship a different
roster. (tropes slate § 1a, § 3.10 — the Nazi test.)

Design: [tropes-slate](../slates/engine/tropes-slate.md). Build 1 shipped
the primitives; build 2 (derived regard, motives, the author surfaces, the
~90 remaining credit-by-name sites) is the slate's § 9.

## The act

- **Who is acting** — `ExecutionContextApi.getActor()`, never authorship
  (`getActingAuthor` is the labor plane: who wrote code or content).
- ⭐ **No work starts with nobody acting.** `runRoot` / `runRootGuarded`
  take a required `acting` claim:
  - `{ actor }` — a person or object;
  - `{ system: '<name>' }` — engine work nobody in the world asked for
    (⚠ a privilege: protective checks admit it, the compulsion gate skips
    it, its schedules are omni);
  - `{ boundary: '<name>' }` — something outside the fiction acting for no
    in-world person (an anonymous CMS request, a login with no body yet, a
    unit test): somebody, but neither an actor nor a system;
  - `{ continuation }` — the act a deferred callback continues.
  An empty claim throws. `ScheduleApi`, the scheduler and the world clock
  refuse work armed with nobody acting; `propagateAttribution: false` severs
  the act chain, never who is acting.
- **The act** — `getCurrentAct()` → `{ actId, causeId }`. A typed command's
  id is its act; a command inside another act has it as its cause; a brain's
  turn is an act of its own (`runAsSelf(fn, { act: true })`). ⭐ **A
  continuation is the same act**: `captureContinuation()` /
  `runAsContinuation()` carry the actor, the act, its cause, the causing
  command and the author, so an engagement finishing hours later is the end
  of the act begun at the choice.
- Every ledger row stamps `actId` / `causeId`: `bank_ledger`,
  `chattel_events`, `contract_events`, `accountability_events`,
  `transcripts`, `disposition_events`, `moderation_events` (which also
  stamps `gameAt`; rows from before carry none and read as no beat). The bank names **people**
  (`fromParty`, `toParty`, `heldBefore`); a chattel transfer states its
  **basis** (`unrequited` · `sale` + `txId` · `terms` · `restored`); a harm
  row names its **witnesses** (who perceived the harmer, computed by its one
  writer) and records `yielded` / `spared`.

## The exercise record

What an act exercises is named by its **definition** — the row the act
already uses (a recipe, a joint, an operation, a host kind's `exercises:`),
never a Discipline name in code. `Exercise.from(definition, source)` is the
one place an `Exercise` is made; `AdvancementMixin.recordExercise` writes it
with its outcome (a failure is credited), a measured difficulty, the
counterparty (a patient), and `ending: 'abandoned'` for work its own actor
walked away from — recorded, never credited (`Competence.derive` drops it).
An engagement that is work implements `ExerciseActivity`; walking off ends
it (`preconditions-changed`, inside the walker's act). See
[advancement.md](./advancement.md).

## Beats

`lib/narrative/Beat.ts` — **public contract, versioned**
(`BEAT_VOCABULARY_VERSION` — **5** since `entered-shod` · `entered-unshod`; **4** `hazard-left` · `tripped`; **3** was the commons' `soil` · `tidy` ·
`trace` (sanitation W6), **2** `resolve`), pinned by a test; the Standard Model's measurement surface). The detected
beats:

| beat | roles | from |
|---|---|---|
| `attempt` · `aid` | worker / helper · for / helped | a transcript row (its definition's beat) |
| `give` · `exchange` | giver · receiver / seller · buyer | a bank `transfer` / `sales` leg; a chattel `unrequited` / `sale` transfer |
| `harm` · `kill` · `yield` · `spare` · `abandon` | per the row | the harm ledger |
| `hazard-left` · `tripped` (v4) | leaver · met / tripper · leaver | the harm ledger: a `harm` row whose `leftOn` is set — done by a thing somebody left underfoot ([footing.md](./footing.md) § *What somebody left*) — is these two beside its `harm`. Param `kept`: whether the floor was one somebody keeps (`Commons.keepsFloor` — a house rule on it, a staff that washes, a seat that keeps the place) |
| `promise` · `keep` · `break` | promiser · promisee | the contract ledger (a claim that **lapses** without fault is no `break` — [contract.md](./contract.md)) |
| `resolve` (v2) | resolver | the moderation record: a `resolve` row, or an `act` row answering a report (`refers` set), made from a seat at an organization — params `entry`, `seat`, `node`; ⛔ never the reporter or the subject; automod and the court are no beat |
| `provide` · `tell` | provider · provided / teller · told | non-durable (a kept animal; a listener's memory) |
| `soil` (v3) | soiler · affected | non-durable: the dirt remembers who left it (`SoilableMixin.leftBy`). Found past the place's norm — its holder's house rule (`norm:`), else *marked* where a toilet stands — by the next one in (`noteFoundBy`, what `place`; affected = the finder), or one's own restroom dirt walked out on unwashed hands, seen (`HygieneMixin.noteLeftUnwashed`, what `hands`; affected = the first witness; `staff` where the house rules say staff wash there). Params `what`, `norm`, `band`, `place` (the place's name, for the telling), `staff` |
| `tidy` (v3) | tidier · for | non-durable: somebody cleaned dirt somebody else left — a wash, a sweep, a flush that takes a remembered deposit (`SoilableMixin`). Params `accident` (the dirt's own mark — the limit, a body's blood), `onShift` (the cleaner is on shift for a house operating the place), `norm`, `place` |
| `entered-shod` · `entered-unshod` (v5) | guest · holder | non-durable: a person came into a place whose house rules speak of shoes, in them or out of them (`HygieneMixin.noteEntered`, its own subject, `FOOTWEAR`). Params `rule` (`off` · `required`), `seen` (the holder saw them come in), `place` |
| `trace` (v3) | carrier · sick | non-durable: an infection that remembers whose hands put it into the food (`carriedFrom`, stamped at exposure from the payload's `handCarried`) is traced to them as its symptoms begin (`VitalsMixin`), once. Param `organism` |

**Asserted** beats are `beat` documents (`confess`, `slight`, `honor`) a
dialogue choice names: `{ verb: assert, beat: honor, degree: plain }`.

⭐⭐ **How a beat reaches the matcher.** A durable beat enters ONLY as its
saved row: `Document.save` calls a protected `afterSave()`; each `BeatSource`
row overrides it to hand itself to `NarrativeApi.recorded(row)`, which
re-reads the **stored** copy by id before reading its `occurrences()`. No
caller list: a forged beat would have to be a real ledger row, and each
ledger has its own chokepoint. A new ledger joins by implementing
`BeatSource`. ⭐ **Six sources** since the standing build: the five ledgers
above plus the moderation record (`ModerationEvent`), whose beat is read on
save only — nothing looks back at a `resolve`. ⚠ The non-durable beats (`provide`, `tell`, asserted, the
blood gift — whose shortage only the bank knows — and the commons' `soil` · `tidy` · `trace`) enter by
`NarrativeApi.occurred`, gated to their six seats (`BondedMixin`, `BeliefStoreMixin`,
`DonationBankMixin`, `SoilableMixin`, `HygieneMixin`, `VitalsMixin` — each the one object whose own
state holds both people at that moment) and counted by `lint:characterization`; build 2's incident
memory gives them a ledger. ⭐ **The commons write nothing per use** (the owner, sanitation): who left
a deposit lives as long as the dirt and is saved with whatever holds it; a beat fires only against a
place's norm — a clause of its holder's house rules (`LawCatalogue.normAt`, read through `Commons`), by
default *marked* where a toilet stands and nothing anywhere else — so the same unflushed bowl is a trope
in the lounge and nothing in a dive bar.

## Tropes

A `trope` document: a `cast` (roles, optionally `is: person | animal |
institution`, `strangerTo: <role>`), a `plot` of steps (the last non-`never`
step closes it; `where:` with `+` — *this or above* — and `|` alternatives;
`same:` / `within:` link steps from either side), `writes` (a trait to one
role; regard to a role or `witnesses`, `of` another; renown `from` a role),
a `telling` (Liquid over role names and the beat's string params — `{{ place }}`,
`{{ organism }}`, the incident's own words, never a row's noun — never a number; `keep: every | once |
once-per-other`) and `repeat` (diminishing by the trope's own trait rows).
`TropeCatalogue.parse` refuses an earlier step on a beat no ledger keeps.
A trope's word (its leaf) is NOT unique at install (paths W4): two packs may
each ship a `rescue`, named apart by the shortest unique suffix of their
paths. Nothing reads a trope by its word today (the matcher reads by closing
beat); the ledgers cite the authored `key:`, which every shipped trope states.

The matcher (`NarrativeLogic`): closing step → bind → **look back by
asking the ledgers** (nothing cached; a restart loses nothing) → cast →
repetition → writes through the three existing doors citing trope and act — ⭐ **never onto an
Extra** (a role is a mask): no trait, no regard held by or about one, no telling in its chronicle, a
guard over every trope (sanitation decision 26) —
(`DispositionedMixin.imprintFromTrope`, the only door into the trait
ledger; `adjustRegard`, which cannot yet cite; `RenownApi.append`) → the
telling in each person's chronicle, said aloud only when it runs against
the grain. A failure never breaks the act; it is a diagnostic.

### ⭐ Situations — a trope before anybody has done anything (religion W5)

A trope is a reading of what somebody DID, so the kit held endings and nothing they were endings of. A **`situation`** document
is that: `name`, `happens`, the two `acts` it pulls between (*keep or break*, *stand by or desert*), who is `involved`, where it
was `heard` before, the `choice`, and its `endings`, each `{ name, trope?, mark? }`. An ending the game can see names the trope
that sees it, by key; one it cannot is written down all the same, because it can still be told. ⛔ Nothing is matched, paid or
recorded by a situation, and nothing in play announces one.

- **Filed** one folder down, by act, so an act is one extent: `/morality/<act>/situations/<situation>` and
  `/morality/<act>/tropes/<situation>/<ending>`. A situation names both its acts and is filed under one; `grep` finds it from
  either. The kit is nineteen situations.
- **`manners: true`** on a trope says it is no story: something the game notices with nothing at stake. It stays in
  `/morality/tropes/`, is matched and paid as every trope is, and the mark is outside the digest.
- **Served** by `SituationCatalogue` (`byWord`, `roster`). ⛔ One in a home or a studio is never found by its word, and is on
  nobody's page: anybody may write there. `Situation` (`lib/narrative/`) is the value.
- **Read** by a kept book's chronicle references ([chronicle.md](./chronicle.md)) and by the wiki's `<situation>` component,
  which puts every fact of the kit on a page, live and behind level-1 folds ([wiki.md](./wiki.md)).
- **The pen** over `/morality` is an organization of its own, `/compact/executive/organization/tropes`, with one seat,
  `keeper`: the Prime Minister writes as its authority, and hands the whole kit on with `house appoint … to keeper at …`. ⚠ Not
  the Office's own organization, whose title every one of its staff would write with. Handing on one act alone is not built.

⭐ A paid trope that is edited pays nothing until the law adopts its new digest (`ScheduleEntry.adopts`); its page then stops
showing the law's line.

## Gates

`lint:characterization` (no trait/regard/renown write outside the matcher,
two named regard residuals — the lounge's dialogue effect and the hand-fed
bond; the non-durable seats), `lint:discipline-by-name` (the legacy
credit-by-name count only falls; no Exercise names its Discipline in code),
`lint:tropes` (every row parses; every assert names a shipped beat; nothing
depends on the roster; every Schedule C pin is its trope's current digest;
every trope is filed under one situation or says it is manners; every situation has
its wiki page; every `tells:` in a shipped text names one). See [lint-family.md](../lint-family.md).

## History

Built by the tropes build 1 (MR !688, 2026-11). The review moved durable
beats from a caller allowlist to the row's own save (the owner: the list
"seems unmaintainable long term").

**Standing — Make and Play** (MR !890, `86db7d5e61..5aa4de33a3`): beat
vocabulary v2 (`resolve`), the moderation record as the sixth `BeatSource`,
the trope digest and Schedule C's pins, and the matcher's fourth write
(`StandingApi.tropeMatched`) — the law, not the kernel, decides what a trope
pays.

**Religion** (`build/religion`, 2026-12): situations, the refile of the kit by act, `manners`, the kit's pen, and the
wiki's page for every situation. *The Slight* gained a telling.
