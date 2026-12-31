# Narrative — acts, beats and tropes

The kernel's descriptive half of plot, and the one door characterization
goes through. Every act records **who chose it, what it follows from, the
people it touched and who saw it**. A small, versioned vocabulary of
**beats** reads those records. **Tropes** — rows a roster pack ships — are
the stories people find themselves in; an **ending** the game can see turns
beats into trait, regard and renown writes, and is told in the chronicle.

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
(`BEAT_VOCABULARY_VERSION` — **6** since the table's `share-meal` · `finish-plate` · `leave-place` joined and a person may be
`provide`d for (food-and-drink W16); **5** `entered-shod` · `entered-unshod`; **4** `hazard-left` · `tripped`; **3** was the
commons' `soil` · `tidy` · `trace` (sanitation W6), **2** `resolve`; pinned by a test; the Standard Model's measurement surface). The detected
beats:

| beat | roles | from |
|---|---|---|
| `attempt` · `aid` | worker / helper · for / helped | a transcript row (its definition's beat) |
| `give` · `exchange` | giver · receiver / seller · buyer | a bank `transfer` / `sales` leg; a chattel `unrequited` / `sale` transfer |
| `harm` · `kill` · `yield` · `spare` · `abandon` | per the row | the harm ledger |
| `hazard-left` · `tripped` (v4) | leaver · met / tripper · leaver | the harm ledger: a `harm` row whose `leftOn` is set — done by a thing somebody left underfoot ([footing.md](./footing.md) § *What somebody left*) — is these two beside its `harm`. Param `kept`: whether the floor was one somebody keeps (`Commons.keepsFloor` — a house rule on it, a staff that washes, a seat that keeps the place) |
| `promise` · `keep` · `break` | promiser · promisee | the contract ledger (a claim that **lapses** without fault is no `break` — [contract.md](./contract.md)) |
| `resolve` (v2) | resolver | the moderation record: a `resolve` row, or an `act` row answering a report (`refers` set), made from a seat at an organization — params `entry`, `seat`, `node`; ⛔ never the reporter or the subject; automod and the court are no beat |
| `provide` · `tell` | provider · provided / teller · told | non-durable (a kept animal, or since v6 a person fed by hand or from a dish somebody else made or bought; a listener's memory). Params `kind`, `sickened`, and for a person `needy`: hungry, with nothing to buy food with |
| `share-meal` (v6) | eater · companion | non-durable: a meal finished sitting with another who ate, from one dish, at one table or on the ground (`DiningMixin`) |
| `finish-plate` (v6) | eater · cook | non-durable: a plate cleared with its cook there to see it (`DiningMixin`) |
| `leave-place` (v6) | host | non-durable: a table laid for exactly one more than sat down to it, by somebody who ate there (`DiningMixin`). ⭐ Who it was for is no role: nothing here could say, and a cast that named one would never be filled |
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
`NarrativeApi.occurred`, gated to their eight seats (`BondedMixin`, `BeliefStoreMixin`,
`DonationBankMixin`, `SoilableMixin`, `HygieneMixin`, `VitalsMixin`, `EmployedMixin`, `DiningMixin` — each the one object whose own
state holds both people at that moment) and counted by `lint:characterization`; build 2's incident
memory gives them a ledger. ⭐ **The commons write nothing per use** (the owner, sanitation): who left
a deposit lives as long as the dirt and is saved with whatever holds it; a beat fires only against a
place's norm — a clause of its holder's house rules (`LawCatalogue.normAt`, read through `Commons`), by
default *marked* where a toilet stands and nothing anywhere else — so the same unflushed bowl is a trope
in the lounge and nothing in a dive bar.

## Tropes

⭐⭐ **A trope is the story, and how it came out is an ending.** *The Promise* is a trope; *You keep it.* and *You break it.* are endings
of it. The owner: *"we've only ever talked about plot beats, character, setting, tropes, arcs, and quests"*, and *"one trope, several
endings"* (2026-12-29). There is no third thing beside them.

One `trope` document holds both (`Trope`, `lib/narrative/`):

- **The story**: `name`, `happens`, the two `acts` it pulls between (*keep or break*, *stand by or desert*), who is `involved`,
  where it was `heard` before, the `choice`, and its `endings`.
- **An ending** has a `name`, the sentence that says what happened, and perhaps a `mark`. ⭐ One the game can see
  (`DetectedEnding`, `lib/narrative/Ending.ts`) also has a `key` and what the matcher reads:
  a `title`, a `cast` (roles, optionally `is: person | animal |
  institution`, `strangerTo: <role>`), a `plot` of steps (the last non-`never`
  step closes it; `where:` with `+` — *this or above* — and `|` alternatives;
  `same:` / `within:` link steps from either side), `writes` (a trait to one
  role; regard to a role or `witnesses`, `of` another; renown `from` a role),
  a `telling` (Liquid over role names and the beat's string params — `{{ place }}`,
  `{{ organism }}`, the incident's own words, never a row's noun — never a number; `keep: every | once |
  once-per-other`) and `repeat` (diminishing by the ending's own trait rows). An earlier step on a beat no ledger keeps is refused.
- **An ending the game cannot see is only its name.** It can still be told, so it is written down all the same, and a trope with
  nothing but those is whole: *Somebody Will Have Gone* is one. When a build teaches the game to see an ending, the author adds a key and a plot to it.
- **`manners: true`** is something the game notices with nothing at stake: a courtesy, petting a dog. There is no choice in it, so it
  has a name and one ending, which the game sees, and says none of the rest. It is matched and paid as any other is.

⭐ **An ending is cited by its `key`**: by the law's schedule (`trope: { key, roster, version }`), by every ledger's `trope` column, and by a
deed's tag (`trope:<key>`). A key is one ending's alone. So a trope can be filed under another act, or an ending moved to another
trope, and what was written still names it. **Its version is its digest**: cast, plot and repetition, never the telling, the writes or the
trope around it. ⭐ A paid ending that is edited pays nothing until the law adopts its new digest (`ScheduleEntry.adopts`); its page
then stops showing the law's line.

- **Filed** at `/morality/<act>/tropes/<trope>`, one file to a trope and one folder to an act, so an act is one extent. A trope names both its
  acts and is filed under one; `grep` finds it from either. Manners are under no act, in `/morality/tropes/`. The kit is nineteen
  tropes and twelve manners, with thirty-six endings the game can see.
- **Named by its word**, the leaf of its path, which is one trope's across the install (`unique`): a text says which it tells by it
  (`tells: the-promise`).
- **Served** by `TropeCatalogue`: `closingOn(beat)` gives the matcher a flat list of endings, each knowing its `trope`; `byWord` and `roster`
  give the tropes. ⛔⛔ One in a home or a studio is served to nobody, by any of them: a document there speaks for whoever
  holds the place, and the readings are the community's. (Nothing in the game files one there: the CMS makes a new document
  in a home a script, or a text, and an `eval` over a home is refused the save.)
- **Read** by a kept book's chronicle references ([chronicle.md](./chronicle.md)) and by the wiki's `<trope>` component,
  which puts every fact of the kit on a page, live and behind level-1 folds ([wiki.md](./wiki.md)). Nothing in play announces one.
- **The pen** over `/morality` is an organization of its own, `/compact/executive/organization/tropes`, with one seat,
  `keeper`: the Prime Minister writes as its authority, and hands the whole kit on with `house appoint … to keeper at …`. ⚠ Not
  the Office's own organization, whose title every one of its staff would write with. Handing on one act alone is not built.

The matcher (`NarrativeLogic`): closing step → bind → **look back by
asking the ledgers** (nothing cached; a restart loses nothing) → cast →
repetition → writes through the three existing doors citing trope and act — ⭐ **never onto an
Extra** (a role is a mask): no trait, no regard held by or about one, no telling in its chronicle, a
guard over every trope (sanitation decision 26) —
(`DispositionedMixin.imprintFromTrope`, the only door into the trait
ledger; `adjustRegard`, which cannot yet cite; `RenownApi.append`) → the
telling in each person's chronicle, said aloud only when it runs against
the grain. A failure never breaks the act; it is a diagnostic.

## Gates

`lint:characterization` (no trait/regard/renown write outside the matcher,
two named regard residuals — the lounge's dialogue effect and the hand-fed
bond; the non-durable seats), `lint:discipline-by-name` (the legacy
credit-by-name count only falls; no Exercise names its Discipline in code),
`lint:tropes` (every row parses; every assert names a shipped beat; nothing
depends on the roster; every Schedule C pin is its ending's current digest;
a key is one ending's; every trope has endings, is filed under one of its acts and has its wiki page, or says it is manners;
every `tells:` in a shipped text names one). See [lint-family.md](../lint-family.md).

## History

Built by the tropes build 1 (MR !688, 2026-11). The review moved durable
beats from a caller allowlist to the row's own save (the owner: the list
"seems unmaintainable long term").

**Standing — Make and Play** (MR !890, `86db7d5e61..5aa4de33a3`): beat
vocabulary v2 (`resolve`), the moderation record as the sixth `BeatSource`,
the trope digest and Schedule C's pins, and the matcher's fourth write
(`StandingApi.tropeMatched`) — the law, not the kernel, decides what a trope
pays.

**Religion** (`build/religion`, 2026-12): one document per trope with its endings in it, the kit filed by act,
`manners`, the kit's pen, and the wiki's page for every trope. *The Slight* gained a telling.
