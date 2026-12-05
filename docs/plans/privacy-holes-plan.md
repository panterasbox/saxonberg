# Privacy holes — implementation plan

Moves each promised audience for a person's data from the command that shows it to the read that returns it, so every
route (a command, `cat`/`ls`, a wizard's `eval`, a pack's code) gets the same answer. Executes
[privacy-holes-requirements](../requirements/privacy-holes-requirements.md). **Kind:** refactor/sweep (security).
**Lead end:** kernel, platform pack only. Seeded by
[collection-survey](../slates/platform/collection-survey.md) findings 7, 8, 9.

The owner's rulings this plan is built on (2026-12-05), quoted:

1. ⭐⭐ *"these checks need to be in the low level code, not the command controllers … you can't rely on controllers
   for security."* A controller may refuse early for a better message; nothing may depend on it.
2. The reader is the call's own execution context, never a parameter. The world's machinery reads as the world.
3. No new audiences. Wizards get no read exemption (access.md: a new `isWizard` check *"anywhere else is wrong by
   shape"*).
4. *"it should show all the folders for the different player ids"* — `ls /home` lists every home folder; only the
   inside is private.
5. A stored ballot of a secret vote must not link voter to answer; a closed vote's unattributed answers are kept.

---

## ⛔ Product gaps — for the owner, before `/build`

Each is something a person perceives that the requirements' surface does not settle. **None is decided here.** For
each, the plan's holding position is *today's behavior, unchanged*, so the build can run on the unambiguous part.

- **G1. Institution papers by path.** The requirements say documents *"follow the title model the CMS enforces"* and
  that *"the shell now agrees with it"*; the transcript and the drive show only members' homes. Outside `/home`, the
  CMS refuses a non-holder today and the shell reads: a business's `papers/` (its debts), its warehouse receipts and
  bills of lading, a company's cap table, a premises' power ledger. Survey question 12 (*business books: public,
  private, or visible to whom?*) is still open. **This plan enforces the rule at the read for members' homes only**
  (D2). Closing institution papers by path is a different piece of work, not a wider flag: every store and registry
  that reads its own books during a customer's command would have to read as itself. *Question: are institution papers
  in this build?* If yes, it is a second build's worth (census § B, the rows marked *institution*).
- **G2. The profile card.** `profile <player>` shows a recognized player's prologue and latest deeds
  (`ProfileLogic.ts:300`) and **every** player's competence bands (`ProfileLogic.ts:251`). The requirements say a
  player's chronicle and transcript are *"theirs alone"* and name only the renown band as the public card.
  *Question: does the card keep showing them?* Holding position: unchanged (the card's read stays admitted, D4 leg b).
- **G3. Three refusal lines are not in the transcript.** The requirements give one line each for accounts, standing
  and history, and say the same shape applies to *contracts, stakes and transcript entries* without wording them.
  Holding position: no new wording — contracts reuse the accounts line, stakes the standing line, transcript
  entries the history line (§ Reason rows). *Question: confirm, or supply the lines.*
- **G4. Derived figures stay readable by code.** Finding 8 names the row-level reads, and those are what this plan
  closes. A person's **balance** by account id (`BankingApi.balanceOf`), the owner lookups payments route by, their
  **competence bands** and their settled-gig count remain readable by any code, because the engine reads them inside
  other people's commands (every payment, every contested act, every hiring). `competence <player>` keeps its verb
  refusal. *Question: is that the intended edge of "money" and "transcript" in the acceptance criteria?*
- **G5. A forme set from a private paper.** `compose` sets a forme from the composer's own home paper; `print` reads
  that paper again at the press. Under the rule, a pressman who is not the paper's owner is refused the documents
  line where today the press prints. (A sheet already printed is unaffected, D3.) *Question: let the rule stand, or
  keep the press printing?* Keeping it needs kernel substrate (a second bearer of D7's stamp); holding position: the
  rule stands.

**Found, outside the requirements' scope, and told rather than absorbed:** `PersistApi` (raw collection reads **and
writes**) is bound into the `eval` sandbox with no gate (`api/persist.ts:30` — *"Caller policy starts permissive"*).
D1 closes it to direct calls from `eval`; that closes raw **writes** too, because one class-level line does both and
closing only the reads would be an odd half. No drive or test uses it (grep, `packages/wire`, `e2e`).

---

## Grounding

Verified this cycle by opening the files. Paths are under `packages/server/src/mud/` unless they start `packages/` or
`docs/`.

**The execution context already answers "who is reading".**
- `ExecutionContextApi.getActor()` (`api/execution-context.ts:852`) is *whose authority is exercised*: a command's
  giver (forced or not), a continuation's starter, an object acting as itself, a REST boundary's tagged principal.
  `actingSystem()` (`:861`) names the system when engine work runs as it (`runAsSystem`, a `system:` schedule), and
  then `getActor()` is null. `getActingAuthor()` (`:733`) is a different question (whose *work*; null on any forced
  chain). call-security.md § *Who is acting* is the doctrine; banking already keys on `getActor()`
  (`BankingLogic.ts:155-160` `actingActorKey()`).
- `AccessApi.requireActor(claimed)` (`api/access.ts:137`, `platform/idea/api/AccessLogic.ts:88`) is the precedent
  shape: a call (not a policy) as a protective method's first statement, admitting the system, throwing a worded
  `Refusal`. It finds its asker by frame position (`stack[length - 2]`).
- `runAsSystem` is frame-allowlisted to `mud/api/**`, `mud/lib/security/**`, `backend/**`
  (`api/execution-context.ts:385-414`): a logic singleton cannot name the system, and a pack never can.
- **`eval`** (`platform/idea/cmd/author/EvalController.ts`, `platform/idea/EvalScript.ts`): runs in a fresh root with
  the wizard replanted as the actor (`SandboxLogic.ts:844-882`, `captureContinuation` → `acting: { continuation }`),
  default parcel `/home/<playerId>`. `buildSandbox` (`EvalScript.ts:184-195`) binds **every** self-decorated Api as
  a frozen facade — `BankingApi`, `DocumentApi`, `ContractApi`, **`PersistApi`**. Code in `eval` cannot `import`.
  The frame an eval'd call arrives from is the `EvalScript` (module `/platform/idea/EvalScript`,
  `api/security.ts:146`). A `Refusal` thrown in eval'd code prints as `<target>: error: refused: <reason>`, not as
  its row's line.

**Documents.**
- `DocumentApi.read/list/listOfKind/findByKey/pagesOf` (`api/document.ts:215-253, 397`) carry no decorator; each
  forwards to `DocumentLogic`, gated only `FromModule('/api/document#DocumentApi')`. `readImpl`
  (`platform/idea/api/DocumentLogic.ts:108`) is a bare `StoredDocument.findByPath`; `listImpl` (`:136`) drops only
  `secret` kinds; `pagesOfImpl` (`:981`) checks nothing. The write side is gated (`gateMutation` `:95`,
  `isOwnHomePath` `:79`).
- The CMS's read rule is module-private in `platform/idea/api/CmsLogic.ts:254-266` (`canRead`): own home,
  `AccessApi.canAtPath(actor, 'read', path)`, or a covering zone whose `protection` is `anyone`. **Only `/wiki`
  declares `protection: anyone`** (`packages/content/platform/content/wiki.yaml:21`): the law, the press and
  published releases are *not* zone-public today, so the CMS rule as coded is not the product's whole notion of
  public.
- `cat` (`platform/idea/cmd/shell/CatController.ts:110`) tries a template, then `DocumentApi.read(path)`. `ls`
  (`platform/idea/cmd/shell/LsController.ts:143`, `:401`) lists templates, then `DocumentApi.list(basePath)` and
  shows each document as one synthetic folder segment per branch (full paths with `-R`). Neither uses a reason row;
  a `Refusal` that escapes a controller is worded by `CommandLogic.reportFailure` (`:1074`).
- Kinds are free text composing traits (`lib/document/DocumentKind.ts`); 55 declarations were read
  (`packages/content/*/content/kinds/`). `catalogued` means *a service reads it for the game*; `filed` means *written
  only by its transport*; `secret` (only `stream-token`) means never listed.
- **Paper is read by possession** (paper.md:65-66): *"a sheet reads its edition with no title check. Printing a
  private record is the printer's risk."* An edition lives at `<source>/editions/<sha16 of the pages>`, owner
  derived from the source (`DocumentLogic.ts:1026-1050`); `freezeEdition` takes its pages from the caller and reads
  nothing of the source's content.
- A **screen** reads its source live when looked at (`lib/display/Display.ts:252-273`); `show(source)` (`:315`) is
  public and takes any path; `_showing` (`:203`) is a private, non-persistent field. `DocumentApi.callUp(reader,
  word)` resolves a release, else a paper of the reader's own home.

**Money, standing, history.**
- `BankingApi.entriesFor(accountId)` (`api/banking.ts:422` → `BankingLogic.ts:2599`), `latestDayOf` (`:431`),
  `profitAndLoss` (`:741`): no reader check. An account's owner is `partyOf(accountId)` (`BankingLogic.ts:168`): a
  person's identity path, a business's account path, `corpo:<key>`, `/compact/treasury`, `contract:<id>` for escrow.
  Callers of `entriesFor`: `BankStatementController.ts:27` (own account), `EmploymentLogic.ts:1683`,
  `ContractLogic.ts:1251` (both derive a fact from a business's legs, in ticks **and** in other people's commands —
  a customer's piecework settle, `Tariff.ts:725`).
- The house verbs resolve their house in a controller base (`BankingControllerBase.resolveHouse`, `:168-194`):
  `live.employs(giver) || await live.hasProprietor(giver)` (both on `lib/employment/Organization.ts:735, 743`), else
  `giver.buysFor()[0]`. The reserve's and the treasury's books are gated by view validators (`requiresGovernor`,
  `requiresFinanceMinister`) and read `reserveDashboard` / `treasuryPaper`, which this plan does not touch.
- `ContractApi.contractById` / `eventsFor` (`api/contract.ts:231, 238`): no check, no non-test caller.
  `instrumentsOf(ownerKey)` (`:382`): no check; callers `WalletShowController.ts:25` (own), `HouseBookController.ts:37`,
  `BankBookController.ts:28, 36` (a house the giver works for).
- `RenownApi.eventsFor` (`api/renown.ts:74`; one caller, `TestHarnessLogic.ts:486`), `ConsumerApi.eventsFor`
  (`api/consumer.ts:93`), `ProducerApi.eventsFor` (`api/producer.ts:113`), `ProvenanceApi.eventsFor`
  (`api/provenance.ts:116`): no check, no other caller. `ConvictionApi.positionsOf` (`api/conviction.ts:137`): one
  caller, `CompactLogic.ts:163`.
- `Persona.chronicleEntries()` (`lib/character/Persona.ts:376`) is documented *"ungated read"*; `recordFor(viewer)`
  (`:384`) refuses another **player** (`getPlayerId() !== null`), which is what `chronicle` words inline (*"…'s
  story is theirs to tell."*). `Advancing.transcriptEntries()` (`lib/advancement/Advancement.ts:606`) is the one
  read returning transcript **rows**; `competence` refuses another player inline
  (`CompetenceController.ts:76-82`). Neither refusal is a reason row.
- ⚠ **Below every Api:** `PersistApi.find/findById/distinct` (`api/persist.ts:259-277`) take a collection name and
  a query, ungated, and are bound into `eval`. Every record class's `find` (`lib/persistence/Document.ts:342-380`)
  goes through them. A pack can import record classes (`packages/server/package.json` exports `./mud/lib/*`), and
  one does: `packages/content/trade-medicine/src/idea/reading/BankReading.ts:97` queries `ChronicleEntry` by room.

**Ballots.** `lib/vote/Ballot.ts:34-41` stores `vote`, `voter` (`account:<userId>`), `answer`, unique on `(vote,
voter)`. `VoteLogic.close` (`platform/idea/api/VoteLogic.ts:281-288`) counts into `totals` and deletes the rows.
Voting again replaces the ballot (`cast`, a keyed upsert). `countOf` (`:358`) is the only read. `ballots` and
`votes` are `reset: keep`. Indexes are created from the schema docs at boot and **never dropped**
(`backend/PersistenceManager.ts:1753-1800`; the one exception is the text index, `:1688`), and the wire world's
database persists between runs — so the old unique `(vote, voter)` index survives any change of key.

**The seeding slate has no reuse ledger** (it is a survey). The ledger for P1 is built in § New substrate from the
subsystem docs and the code above.

---

## ⭐⭐ New substrate

| # | Item | Ledger |
|---|---|---|
| N1 | `AccessApi.isReader(owners)` / `AccessApi.requireReader(owners, reason, facts?)` (+ `AccessLogic`) | **Generalizes `AccessApi.requireActor`** (call-security.md § *The actor check*): same shape (a call, context-derived, system admitted, worded `Refusal`), for the read question. Searched: `canRead` (CMS, module-private, path-shaped), `readMaps` (one kind), `CourtLogic.reader()` (one projection) — none answers *is the actor one of these owners*. |
| N2 | `DocumentApi.mayRead(path)` | Mirror of `DocumentApi.mayWrite` (`api/document.ts:205`). |
| N3 | `DocumentApi.foldersUnder(prefix)` | *Genuinely new.* `list` now omits what the reader may not read, so folder names need their own read (ruling 4). Searched `DocumentApi`, `SourceTreeApi`, `LsController`: folders are derived from full document rows today. |
| N4 | `DocumentApi.shownOn(display)` + `DisplayMixin` field `shownBy` | Reuses the **relational transport** shape (`saveToRegister`, `saveBerth`: `FromMixin` + `SelfSubject(0)`). The field is new. |
| N5 | `Organization.opensBooksTo(actor)` | **Lifts** the disjunction `resolveHouse` computes in a controller base onto the model (P5). Three consumers. |
| N6 | `PersistApi.keyedDigest(purpose, value)` | *Genuinely new* static beside `sealString` (encrypt-at-rest lives here because `crypto` is outside `src/mud/`). Searched `createHmac`: none in the tree. |
| N7 | `Ballot.slip` (replaces `voter`) | The row's existing key, changed. |
| N8 | `VoteApi.storedBallotsForTest(n)` (`@TestOnly`) | The `CompactApi.assignOfficeForTest` precedent — the drive's staged read. |
| N9 | Schema-doc key `retiredIndexes` | *Genuinely new.* Searched `dropIndex`: only the text-index special case. |
| N10 | Four reason rows | The `*-not-yours` family; `document-read-denied` beside `document-access-denied`. |
| N11 | `lint:record-reads` | *Genuinely new* gate, census-then-ratchet (lint-family.md). |

No new mixin, class, Api, hook, registry, document kind, collection, event or broadcast.

**P10–P13, per item** (P17 n/a: nothing is emitted):

- **N1** P10 n/a (no metadata). P11: no caller branches; the read decides inside. P12: not `requireActor` (that
  checks a *claimed* actor parameter; this checks ownership of data, no claim). P13: `AccessApi`'s header is *who may*;
  `requireActor` already lives there.
- **N2** P10 n/a. P11 none. P12: `mayWrite`'s read twin; takes no actor (ruling 2). P13: the store answers for its
  own paths.
- **N3** P10 n/a. P11 none. P12: not `list` (names, not documents). P13: the store's path index is `DocumentLogic`'s.
- **N4** P10 n/a. P11: the display does not branch on what it shows; the store decides. P12: not `read` (the reader
  is the shower, fixed when shown). P13: `DisplayMixin`'s sentence is *what a screen shows and who drives it*; who
  put it up is that.
- **N5** P10 n/a. P11 none. P12: composes `employs`/`hasProprietor`, replaces three copies of the disjunction, adds
  no second way to ask either. P13: `Organization` is *who works here and who runs it*.
- **N6** P10 n/a. P11 none. P12: `sealString` is reversible with a random IV; this is deterministic and one-way.
  P13: `PersistApi` owns at-rest crypto.
- **N7, N8, N9, N10, N11** P10: N10 are documents (reason rows); N9 is a key on an existing document; N11 lists its
  private record modules in the gate itself (no kernel declaration whose only reader is a gate). P11/P12/P13: n/a.

---

## ⭐⭐⭐ The surface, by kind

**Api statics**

| static | on | not P1 / P12 / P13 |
|---|---|---|
| `isReader(owners: readonly string[]): boolean` | `AccessApi` | N1 |
| `requireReader(owners: readonly string[], reason: string, facts?: Record<string, unknown>): void` | `AccessApi` | N1; `isReader` or throw |
| `mayRead(path: string): Promise<boolean>` | `DocumentApi` | N2 |
| `foldersUnder(prefix: string): Promise<string[]>` | `DocumentApi` | N3 |
| `shownOn(display: Stuff & Display): Promise<{ doc: StoredDocument; pages: DocumentPages \| null } \| null>` | `DocumentApi` | N4 |
| `keyedDigest(purpose: string, value: string): string` | `PersistApi` | N6 |
| `storedBallotsForTest(n: number): Promise<Array<Record<string, unknown>>>` | `VoteApi` | N8 |

No new Api. **Changed, same signature:** `DocumentApi.read/list/listOfKind/findByKey/pagesOf`,
`BankingApi.entriesFor/latestDayOf/profitAndLoss`, `ContractApi.contractById/eventsFor/instrumentsOf`,
`RenownApi.eventsFor`, `ConsumerApi.eventsFor`, `ProducerApi.eventsFor`, `ProvenanceApi.eventsFor`,
`ConvictionApi.positionsOf` — each now refuses or omits by reader (D4–D6, D8). `PersistApi` gains a class policy (D1).

**Mixin methods**

| method | mixin | hosts | reason |
|---|---|---|---|
| `opensBooksTo(actor: Stuff): Promise<boolean>` | `OrganizationMixin` (`lib/employment/Organization.ts`) | every organization | N5 |
| `getShownBy(): string \| null` | `DisplayMixin` | every screen | N4 |

**Changed, same signature:** `Persona.chronicleEntries()`, `Advancing.transcriptEntries()` (D8).

**Protocols, value classes, documents, kinds, catalogues:** none new. Four reason rows (N10) — documents because
every refusal's wording is a row.

**Fields**

| field | host | empty on |
|---|---|---|
| `slip` | `Ballot` row | none |
| `shownBy` | `DisplayMixin`, beside `_showing`, same persistence as it (none today) | screens showing nothing — exactly when `_showing` is null |

**Retired:** `Ballot.voter`; the unique index `(vote, voter)`; the deletion of ballots at close; the sentence
*"Secrecy is the projection's, not the row's"* (Ballot.ts, `schema/ballots.yaml`, votes.md); the phrase *"(ungated
read)"* on `chronicleEntries`.

**The command layer.** The command sheet adds and changes nothing, so no view, argument or option changes.

| command | change | file |
|---|---|---|
| `ls` | folder names come from `foldersUnder`; the document listing is asked **before** anything is told, so a refused path prints only the refusal | `LsController.ts` |
| `cat` | none — the read's `Refusal` escapes and is worded | — |
| `eval` | a `Refusal` caught per target is told as its row's line, not `error: refused: <code>` | `EvalController.ts` |
| `house …` | `resolveHouse` asks `opensBooksTo` | `BankingControllerBase.ts` |

Controllers stay IO: none decides anything new. `chronicle` and `competence` keep their inline early refusals.

**Names** checked for collision: `reader` (a parameter of `callUp`, a private method of `CourtLogic` — no exported
clash); `slip` (no hit in votes, banking or paper docs; a warehouse *receipt* and a prescription *slip* are other
subsystems' words, and this one is a field name nobody types); `foldersUnder` (beside `documentsUnder`);
`opensBooksTo` (no `books` method on `Organization`).

### Reason rows (N10)

`packages/content/platform/content/reasons/`. Wording is the requirements' transcript, verbatim; `topic: shell.error`
(the `poll-not-yours` precedent).

| row | `says` | facts | thrown by |
|---|---|---|---|
| `document-read-denied` | `You hold no title over {{ path }}, and it is not public.` | `path: text` | the document reads; `ProvenanceApi.eventsFor` on a home path |
| `accounts-not-yours` | `You may read only your own accounts.` | — | `entriesFor`, `latestDayOf`, `profitAndLoss`; ⚠ G3: `contractById`, `ContractApi.eventsFor`, `instrumentsOf` |
| `standing-not-yours` | `You may read only your own standing.` | — | the three standing logs' `eventsFor`; ⚠ G3: `positionsOf` |
| `history-not-yours` | `You may read only your own history.` | — | `chronicleEntries`; ⚠ G3: `transcriptEntries` |

None names the other person or their data.

---

## ⭐⭐ A shared mechanism changed — census its consumers

Two mechanisms change: the document store's reads, and the row-level reads of money, standing and history. Every
non-test caller, by grep (2026-12-05), with its verdict. **U** unaffected · **W** reads as the world (a system root,
or the engine's logic tier, D4) · **P** a person's read, now checked · **C** changed in this build.

### A. `DocumentApi` reads — kernel (61 sites)

| callers | reads | verdict |
|---|---|---|
| The catalogues: `SoulCatalogue:138, 415` · `ShapeCatalogue:51` · `ReasonCatalogue:114` · `AromaCatalogue:80` · `NameBankCatalogue:42` · `PlacementCatalogue:53` · `DirtCatalogue:98` · `RecipeCatalogue:283` · `HelpCatalogue:1109` · `BlueprintCatalogue:155` · `ArchetypeCatalogue:66` · `TopicCatalogue:111` · `lib/document/DocumentCatalogue:93, 136, 142, 154, 170` (21 subclasses) · `PressBoard:141, 145` | reference content; catalogued kinds | **U** — not in a home, or a catalogued kind (D2). ⚠ Their caches are global, which is why D2 makes a catalogued kind public wherever it is filed: a reader-dependent whole-load would poison the cache. |
| `ShipRegister:158, 170` · `RegisterBook:77, 96` · `FrameSited:106` · `Company:38` · `lib/storage/Store:867, 989, 1113` · `lib/behavior/enforces:153` · `Book:165` | institution branches outside `/home` | **U** (G1) |
| `ModerationLogic:955` · `PressLogic:136, 360, 518, 530, 559` · `EmploymentLogic:223, 2895, 3692` · `CommandLogic:918, 5515` · `StreamLogic:404, 462, 478, 952` | reference, releases, ads, tokens | **W** (logic tier) and not in a home anyway |
| `ContractLogic:1188` (`appendToPapers`) | the **issuer's** home paper, written by the machine during a wage, a repayment, the default sweep | **W** (logic tier). ⚠ It carries `.catch(() => null)`: without leg b a refusal would be swallowed and the paper rewritten without its history. Unit-tested in W1. |
| `CmsLogic:382, 481, 528, 579` | any path, after the CMS's own `gateRead`/prune | **W** (logic tier); the CMS's rule stays in front, unchanged |
| `ScriptLogic:444` (`readScriptSource`) | own `/home/<key>/scripts/…`; via `ScriptApi.invokeByPath` any path, and a path-keyed cache shared across actors | **C** — `invokeByPath` asks `DocumentApi.mayRead(path)` before the cache |
| `CatController:110` · `LsController:143` | whatever path is typed | **P** — the point of the build; `ls` **C** for folders |
| `ShowController:46` (`callUp`) | a release, else the giver's own home | **U** (`callUp` is own-home by construction, `requireActor`'d) |
| `Sheet:216, 224` · `Book:194, 234` (`pagesOf(boundTo)`) | an **edition**, possibly under another member's home | **U** — an edition reads by its exact path (D3) |
| `lib/display/Display:265, 270` | the shown source; for a viewer who is not the shower, possibly the shower's home paper | **C** — `DocumentApi.shownOn(this)` (D7) |

### B. `DocumentApi` reads — packs (21 sites)

| callers | reads | verdict |
|---|---|---|
| `trade-drilling BoreRegistry:112, 123` · `transport HarborBook:183`, `HullBook:115` · `energy PowerLedger:1533` · `water FisheryRegistry:439`, `WaterLedger:72`, `WaterRightRegistry:252, 267` · `ground BodyRegister:124` · `trade-ranching HerdRegistry:360, 376` · `trade-haulage RateCardRegistry:158`, `WaybillRegistry:314, 359` | registers and business papers outside `/home` — *institution* | **U** (G1) |
| `trade-dyeing DyestuffCatalogue:68` | a catalogued kind | **U** |
| `trade-printing ComposeController:17`, `Printer:32` (`callUp`) · `Forme:114`, `Printer:39` (`pagesOf` of what `callUp` just returned) | a release or the actor's own paper | **U** |
| `trade-printing Press:34` (`pagesOf(forme.getSource())`) | the forme's source; a pressman who is not the owner of a home-sourced forme | **P** — refused (G5) |

### C. The row reads

| read | callers | verdict |
|---|---|---|
| `BankingApi.entriesFor` | `BankStatementController:27` (own) | **P**, passes |
| | `EmploymentLogic:1683`, `ContractLogic:1251` | **W** (logic tier) |
| `latestDayOf`, `profitAndLoss` | `HouseBookController:74`, `HousePnlController:26` | **P**, pass by the seat leg (D5) |
| `ContractApi.instrumentsOf` | `WalletShowController:25` (own) · `HouseBookController:37`, `BankBookController:28, 36` (seat) | **P**, pass |
| `contractById`, `ContractApi.eventsFor`, `ConsumerApi/ProducerApi/ProvenanceApi.eventsFor` | none | — |
| `RenownApi.eventsFor` | `TestHarnessLogic:486` | **W** (logic tier; a test world's verb) |
| `ConvictionApi.positionsOf` | `CompactLogic:163` (the actor's own) | **W** |
| `Persona.chronicleEntries` | `ProfileLogic:300` (the card) | **W** (logic tier) — G2 |
| | `Cast:218` (own, seeding) | **U** (authored) |
| `Advancing.transcriptEntries` | `Cast:259` (own) | **U** |
| `PersistApi.find/findById/distinct` | `lib/persistence/Document`, `lib/stuff/Template`, `DomainHook`, `RecordLogic`, `PackLogic`, `DiagnosticLogic`, `SandboxLogic`, `TemplateLogic`, `TestHarnessLogic` (48 sites, all kernel) | **U** — none is called from an `EvalScript` frame |
| record-class finders from a pack | `trade-medicine BankReading:97` (`ChronicleEntry.find({ where })`, the blood bank's custody trail) | counted by `lint:record-reads`, ceiling 1 (D10) |

**The drive touches each changed consumer:** `cat`/`ls` (steps 1–2), the card and the verbs (3, 5), every row read
from `eval` (4), the house books and the wage tick (6), ballots (7). Two consumers have no drive step and get a unit
test instead, named in § Test strategy: the screen (`shownOn`) and `appendToPapers`.

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** `requireActor` (the shape of N1). `mayWrite`/`gateMutation` (the write side of
  D2). `readMaps` (a reader-keyed document read, one kind). The CMS's `canRead`. `Persona.recordFor`'s
  `getPlayerId()` discriminator, reused as-is in D8. The transports' `FromMixin` + `SelfSubject` (N4).
- **C2 — unifying, or adding a head.** *Replaces:* the ballot's `voter` (deleted, W3). *Survivors:*
  (1) `CmsLogic.canRead` stands beside D2 — it is D2's home rule **plus** title pruning outside homes, which D2
  deliberately does not have; it folds in when G1 is answered. (2) `chronicle`'s and `competence`'s inline
  refusals stand in front of D8's gate; they are early refusals with their own wording (*"refused as before"*), not
  a second gate. (3) `resolveHouse`'s disjunction is replaced by N5 in this build.
- **C3 — generic names.** None: no *state*, *record* or *entry* is introduced.
- **C4 — look-alikes.** `isReader` beside `requireActor` (intended: two questions, one family). `mayRead` beside
  `mayWrite` (intended). `shownOn` beside `pagesOf` (debt if a second bearer appears — G5).
- **C5 — deliberate divergence.** Home documents are closed and institution papers are not (G1: a product question,
  and a different mechanism). Rows are closed and derived figures are not (G4: the engine reads them in other
  people's commands).
- **C6 — fault lines** for api-normalization-slate Part 8: `PersistApi`'s class policy is a deny-list of one (the
  eval container), not an allow-list; `BankReading`'s raw chronicle query wants a kernel read; the profile card
  reads rows through the logic tier; `ProducerApi.eventsFor`'s key is the lineage path (finding 6), so no player
  can pass its own-check until that is fixed.

---

## Plan-level decisions

**D1 — The floor: raw persistence is closed to `eval`.** `PersistApi` gets the class policy
`Not(FromModule('/platform/idea/EvalScript'))`. A direct call from eval'd code arrives from the `EvalScript` frame
and is refused; every kernel caller (census C) arrives from some other frame, including a record class's `find`
called inside a logic method that eval reached through an Api. This also stops `doc.constructor.find(…)` on a
record instance an Api handed back (a static on a plain class pushes no frame, so the caller is still the
`EvalScript`). *Why here:* without it every gate above is theater — `eval PersistApi.find('bank_ledger', {})`
answers today. *Why not an allow-list:* the caller of `PersistApi.find` is identified by the receiver's class, and
a pack class that inherits a kernel mixin's read would be refused. Pack code is held by D10.

**D2 — What is private in the document store: a member's home.** A document is **private** when its path is
`/home/<key>` or under it, **unless** its kind is `catalogued` (a service serves it to everyone's game, so its
content is not private wherever it is filed — and a reader-dependent catalogue load would poison a global cache).
Everything outside `/home` reads as it does today. *Why the home and not the full CMS rule:* (a) the requirements'
subject is *a person's* data, and `/home/<key>` is where the tree keeps a person's (parcel.md); (b) the full rule
would refuse every store, registry and catalogue reading reference content or its own institution's books during a
customer's command (census A and B: about 40 sites in 9 packs), and the only general cure — each reading as itself —
is the object-actor work G1 describes; (c) *"no new audiences"*: outside homes this build changes nothing. *Why not
a new kind trait:* the non-goal rules out a declarable audience vocabulary, and the line is derivable from the path
and one existing trait. The check is synchronous string work for every path outside `/home`, so the catalogue hot
path pays nothing.

**D3 — Who reads a private document.** In order: the system; the engine's logic tier (D4 leg b); the member whose
home it is (the actor's identity path's last segment equals `<key>` — `isOwnHomePath`'s rule); anyone
`AccessApi.canAtPath(actor, 'read', path)` admits (title over that home, the CMS's second leg — asked only when
the first three fail). Else `Refusal('document-read-denied', { path })`.
- **`read(path)`, `pagesOf(path)`**: refuse. ⭐ An **`edition`** is admitted by its exact path to anyone (paper.md:
  *"Access by possession"*) — its path ends in a hash of its own pages, which only its sheet carries.
- **`list(prefix)`**: a prefix at or inside a home the reader may not read **refuses** (the transcript's `ls
  /home/71ab-them`); a prefix above homes returns only what the reader may read, editions in other homes omitted.
- **`listOfKind`, `findByKey`**: omit what the reader may not read (a read that finds nothing, P3 — *skip*).
- **`foldersUnder(prefix)`**: the immediate child branch names under `prefix` that hold at least one non-secret
  document, with **no** reader check when `prefix` is not itself private, and the `list` refusal when it is. Read by
  a skip-scan over the unique path index (one indexed `find` per folder, `limit: 1`, starting after
  `<folder>/￿`), never by loading the documents.
- The transports keep their own doors untouched: `readMaps`, `callUp`, and every `save*` use the module-private
  cores.

**D4 — The one mechanism: `AccessApi.isReader(owners)`.** *May the acting principal read data owned by one of
`owners`?* Synchronous, context only, no actor parameter. True when:
- **(a)** the system is acting (`ExecutionContextApi.actingSystem() !== null`); or
- **(b)** the **asker** is the engine's logic tier: the frame that called the protected face has a class whose
  module id is under `/platform/idea/api/`. The asker is found from the protective method (the frame below
  `isReader`'s own, as `requireActor` finds it): if that method is a logic singleton's, step past its own Api
  static; the next frame is the asker. If it is an object's method (`chronicleEntries`), the asker is the next frame
  whose target is a different object; or
- **(c)** the actor's `getIdentityPath()` is one of `owners`.

`requireReader(owners, reason, facts?)` is `isReader` or `throw new Refusal(reason, facts)`. Seats are **not** in
it: which institution a key names is each subsystem's knowledge (D5).

*Why leg (b), and why it is not the controller's check by another name.* The logic singletons are the hidden
tier of `callable == visible == cared-about`: `@internal`, reachable only through their own Api's statics, changed
only by a kernel MR, and absent from packs by rule (*no Api, no logic singleton*). They are the world's machinery
when it runs inside somebody's command — the wage that lands during a customer's order, the paper the contract
machine appends to. A controller, a thing, a mixin, a brain, a pack class, a script and `eval` are all **not** in
that tier, so every route the requirements name is checked. What (b) asks in return is one rule, held by review
and listed in census C: *a logic singleton that reads a private row for an arbitrary subject derives from it and
never hands the rows back out through its own Api.* The three that read today derive (a boolean, a count, a lock);
the fourth is the profile card (G2).

*How "the person's own" is keyed (survey finding 23).* Every read this build gates is keyed on, or resolves in one
step to, the **identity path**: ledgers' `subject`/`owner`, a contract's `issuer`/`claimant`/`holder`, an account's
`owner` (via `partyOf`), a home's `<key>` (its last segment). The account-key forms (`account:<userId>` on ballots,
bare playerIds on votes) belong to stores this build does not open to any reader. `ProducerApi.eventsFor` is keyed
on the lineage path (finding 6): (c) compares identity paths only, so it fails closed for players until that key is
fixed — matching it by lineage would admit every player to every player's rows.

**D5 — Institution books: the seat leg, per subsystem.** When `isReader([owner])` is false and `owner` names an
organization (`StuffApi.findByTemplatePath(owner)` narrows with `MixinApi.isOrganization`), the read asks
`organization.opensBooksTo(actor)`. `opensBooksTo` is exactly what `resolveHouse` admits today — `employs(actor) ||
await hasProprietor(actor)`; ⚠ the build reads `resolveHouse`'s third leg (`buysFor()[0]`) and, if a purchasing
seat can exist without `employs`, includes it, so no one who reads the books today is refused. Any other owner
kind — `corpo:<key>`, `/compact/treasury`, the reserve, `contract:<id>` escrow — has no seat leg and fails closed
for a person; none has a person-facing caller of these reads today (census C), and the reserve's and treasury's
own books go through `reserveDashboard`/`treasuryPaper`, untouched. No wizard leg anywhere.

**D6 — Where each row gate sits.** In the logic singleton's method, before the query, so the Api static's
signature is unchanged and the refusal is worded:

| read | owners | seat leg | row |
|---|---|---|---|
| `entriesFor`, `latestDayOf`, `profitAndLoss` | `[partyOf(accountId)]` | D5 | `accounts-not-yours` |
| `instrumentsOf(ownerKey)` | `[ownerKey]` | D5 | `accounts-not-yours` |
| `contractById`, `ContractApi.eventsFor` | the record's `issuer`, `claimant`, `holder` | D5 for each that is an organization | `accounts-not-yours` |
| `RenownApi/ConsumerApi/ProducerApi.eventsFor(subject)` | `[subject]` | — | `standing-not-yours` |
| `ConvictionApi.positionsOf(subject)` | `[subject]` | — | `standing-not-yours` |
| `ProvenanceApi.eventsFor(path)` | a home path: D3's rule; any other path: open (authorship is public credit) | — | `document-read-denied` |

A contract nobody is party to yet (an open gig on the public board) has no claimant; `contractById` on it is
admitted only to its issuer, the world and the logic tier — the board's own listing is how the public reads it.

**D7 — A screen shows what its shower may read.** `DisplayMixin.show(source)` stamps `shownBy` from
`ExecutionContextApi.getActor()?.getIdentityPath() ?? null` — from context, in the mixin, so no caller can name a
shower. `readScreen` reads a document source through `DocumentApi.shownOn(this)` (callers:
`AllOf(FromMixin(Mixins.Display), SelfSubject(0))`), which evaluates D3 with the shower's key in place of the
actor's. So `show <my paper> on <screen>` still shows the room, and `display.show({ path: '/home/<A>/…' })` from
anyone else's code reads nothing of A's. *P19:* the transports have this shape because the caller is a class the
kernel cannot name (a register); here the caller is the kernel's own mixin, and the reason that holds is the other
half — *the object reads only for itself*.

**D8 — History lives on the person.** `Persona.chronicleEntries()` and `Advancing.transcriptEntries()` gate
themselves: when `this.getPlayerId() !== null`, `AccessApi.requireReader([this.getIdentityPath()], 'history-not-yours')`
is the first statement; an authored character (`getPlayerId() === null`) is public, with no check — `chronicle.md`'s
discriminator, unchanged. The band reads (`competenceBandFor`, `competenceBands`, …) are untouched (G4).

**D9 — The ballot.** A stored ballot is `{ vote, slip, answer }`.
- `slip = PersistApi.keyedDigest('ballot', `${vote}:${account}`)` — HMAC-SHA256 under a key derived from
  `SESSION_SECRET` (`HMAC(SESSION_SECRET, 'keyed-digest:' + purpose)`), loaded lazily like `TOKEN_ENC_KEY`, with a
  key-free error when unset. *Why a keyed digest:* voting again must find the account's own ballot, across a
  restart, so the row needs a key that is a function of the account; the function's secret must live outside the
  database, or a copy carries it. *Why `SESSION_SECRET`:* it is the one secret every boot already requires
  (`index.ts:58`); `TOKEN_ENC_KEY` is absent from dev, CI and wire worlds, and a per-boot random key breaks
  one-ballot-per-account at every restart. This reverses court plan D29 for the reason finding 9 gives: D29 weighed
  the operator and the projection; the threat is a **copy**.
- The unique index becomes `(vote, slip)`, **partial** on `slip` being a string. One ballot per account, voting
  again, and the two-process race all work as before with the key renamed.
- **Close keeps the answers and cuts the last link.** `close` stamps `closedAt`, counts into `totals`, then rewrites
  each of the vote's ballots with a fresh random `slip` (`SecurityApi.uuid()`) in the same turn, instead of deleting
  them. After close not even the secret's holder can pair an account with an answer, and the rows total to the
  announced result.
- **Old rows and the old index.** `schema/ballots.yaml` declares `retiredIndexes: [{ keys: { vote: 1, voter: 1 } }]`;
  `PersistenceManager.createIndexes` drops any existing index whose key shape matches a retired entry before it
  creates the planned ones (N9; a unique index is the one kind a stale copy of is never harmless — it refuses rows
  the schema allows, and here it would refuse a vote's second ballot). `VoteLogic` re-keys any row still carrying
  `voter` once, at the record's first use after boot (a lazy first-use pass: compute the slip, write the new row,
  delete the old), so an open jury's ballots survive the change and no row keeps a voter.
- `keyedDigest` is covered by D1's class policy, so `eval` cannot compute a slip.

**D10 — Pack code is held by a census gate.** `lint:record-reads` counts, across every pack's `src/`, value uses
(not type imports) of `PersistApi` and of `find`/`findById`/`findBy*` on the private record classes — the gate lists
them: `LedgerEntry`, `ContractRecord`, `ContractEvent`, `RenownEvent`, `ParticipationEvent`, `ProducerEvent`,
`AuthoringEvent`, `ChronicleEntry`, `TranscriptEntry`, `Ballot`, `Vote`, `StoredDocument`, the conviction position
record (the build confirms each class name against `schema/*.yaml`'s `ownerModule`). Ceiling = today's count,
which the census puts at **1** (`BankReading.ts:97`); it may fall, never rise. *Why a gate and not a runtime
check:* pack TypeScript runs in-process and is bounded statically everywhere else (the import boundary); `eval`,
which cannot import, is bounded at runtime by D1.

**D11 — `eval` words a refusal.** `EvalController`'s per-target catch tells a `Refusal` as its row's line (the same
wording path `reportFailure` uses); any other error prints as today. The transcript's `eval` exchange is otherwise
unreachable.

---

## ⭐⭐ Host placement

| new thing | host | what composing it claims | P2 |
|---|---|---|---|
| `isReader` / `requireReader` | `AccessApi` ↔ `AccessLogic` | nothing about any class | n/a |
| document gates, `mayRead`, `foldersUnder`, `shownOn` | `DocumentLogic` (module-private functions, the file's own pattern) | — | n/a |
| row gates | each read's own logic singleton (`BankingLogic`, `ContractLogic`, `RenownLogic`, `ConsumerLogic`, `ProducerLogic`, `ProvenanceLogic`, `ConvictionLogic`) | — | n/a |
| `opensBooksTo` | `OrganizationMixin` | every organization has people who may see its books — true of every host (it is the employment mixin) | yes on all |
| `shownBy` | `DisplayMixin` | every screen showing something was shown by someone — true whenever `_showing` is set | yes on all showing |
| chronicle gate | `Persona.chronicleEntries` | a player's history is theirs; an authored character's is public — the mixin already says this in `recordFor` | no guard re-narrows: the one branch is the existing `getPlayerId()` discriminator |
| transcript gate | `Advancing.transcriptEntries` | same | same |
| `slip` | `Ballot` | — | every row |

No guard re-narrows a host set, and no honest default answers "no" on most hosts. P21: no class gains a cluster —
the largest addition to one class is two members on `DisplayMixin`.

---

## Convention conformance

- **Module categories:** no new category, no free helper, no new `eslint-disable`. Api statics forward to logic
  singletons; `DocumentLogic`'s logic stays in module-private functions; the lint is a `scripts/` gate.
- **Api ↔ logic split:** kept on every touched Api. `AccessApi.isReader` forwards to `AccessLogic` like
  `requireActor`.
- **Module scope declares:** `keyedDigest`'s key is a lazy first-use load (`encryptionKey()`'s shape). The ballot
  re-key is a lazy first-use pass.
- **Import boundary:** `crypto` and `process.env` stay in `api/persist.ts`. No pack imports change.
- **Verbs on objects:** the two history gates and `opensBooksTo` are on the objects; no `XApi.verb(host, …)`.
- **`getIdentityPath()`, never `getTemplatePath()`**, for every person key (`lint:person-keys`, `lint:lineage-keys`).
- **No `isWizard`** anywhere in this build (`lint:wizard-axis`).
- **P3 refuse / skip / throw.** A read of one named thing that is not yours **refuses** (worded row). A read over
  many **skips** what is not yours. Code asking the impossible **throws**: `keyedDigest` with no secret, `shownOn`
  on a non-display. ⚠ Three existing catches would swallow a refusal — `ContractLogic:1188`, `Store:1113`,
  `Company:38`; the first is admitted by leg b, the other two read outside `/home`. `lint:silent-catch` must not
  rise.
- **P4 no duck typing:** `MixinApi.isOrganization`, `MixinApi.isDisplay`; no structural cast.
- **P5 the mixin decides:** the gates are in the model; `resolveHouse`'s decision moves onto `Organization`.
- **P6 persistence.** `Ballot.slip`: collection `ballots`; reset **keep**; depends on `votes`, also **keep**; empty
  on no row. `shownBy`: not persisted (rides `_showing`, which is not).
- **P7 load on use:** nothing is warmed or added to boot. The seat leg loads the organization by its own path.
- **P16:** § Product gaps. **P17:** no event or broadcast. **P18, P20:** no value moves off a row. **P19:** D7.
- **Gates this build must pass:** `lint:family`, and by name `lint:schema` (+ `pnpm gen:schema`), `lint:reason-rows`,
  `lint:eval-surface`, `lint:test-seams`, `lint:actor-claims`, `lint:person-keys`, `lint:lineage-keys`,
  `lint:wizard-axis`, `lint:silent-catch`, `lint:floating-promises`, `lint:thin-forwarder`, `lint:lib-statics`,
  `lint:mixin-clusters`, `lint:controller-decisions`, `lint:controller-gates`, `lint:module-scope`, `lint:imports`,
  `lint:pm`, `lint:test-bootstrap`, `lint:drive-scripts`, and the new `lint:record-reads`.

---

## Waves

Each ends at one commit, `build(privacy-holes W<n>): …`, with `pnpm test:near` and `lint:family` green.

### W0 — the mechanism and the floor
*Implements D1, D4, D11, N5, N10.*
- `api/access.ts`, `platform/idea/api/AccessLogic.ts`: `isReader`, `requireReader`.
- `api/persist.ts`: the class policy.
- `platform/idea/cmd/author/EvalController.ts`: word a caught `Refusal`.
- `lib/employment/Organization.ts`: `opensBooksTo`; `platform/idea/cmd/banking/BankingControllerBase.ts`:
  `resolveHouse` asks it.
- `packages/content/platform/content/reasons/`: the four rows.
- **Tests:** `isReader` for each leg and each asker shape (an Api↔logic pair; an object's method; a controller, a
  thing and an `EvalScript` frame as asker — all refused; a logic singleton as asker — admitted; the system;
  nobody acting — refused). `PersistApi` refused from an `EvalScript` frame and admitted from a record class
  inside a logic method. `opensBooksTo` equals the old `resolveHouse` admission on its three legs.
- **Acceptance:** nothing perceivable changes yet except `eval PersistApi.find(…)` refusing.

### W1 — documents
*Implements D2, D3, D7, N2, N3, N4.*
- `platform/idea/api/DocumentLogic.ts`, `api/document.ts`: the private line, the five gated reads over
  module-private ungated cores, `mayRead`, `foldersUnder`, `shownOn`.
- `platform/idea/cmd/shell/LsController.ts`: folders from `foldersUnder`; ask before telling.
- `lib/display/Display.ts`: `shownBy`, `getShownBy`, `readScreen` through `shownOn`.
- `platform/idea/api/ScriptLogic.ts`: `invokeByPath` asks `mayRead` before its cache.
- **Tests:** own home reads; another's refuses with the row and the path; `/wiki` and a reference row read; a
  catalogued-kind document in a home reads for anyone; an edition under another's home reads by exact path and is
  absent from `list`/`listOfKind`; `list('/home')` omits others' documents and `foldersUnder('/home')` names every
  home; `list('/home/<other>')` refuses; the system and a logic-tier asker read everything; `appendToPapers`
  during another party's command keeps the paper's history; a screen shown by A reads for B, and one "shown" by
  B's code at A's path does not; `invokeByPath` on another's script refuses even when cached.
- **Acceptance:** drive steps 1–2 pass by hand on a dev world.

### W2 — money, standing, history
*Implements D5, D6, D8, D10.*
- `BankingLogic`, `ContractLogic`, `RenownLogic`, `ConsumerLogic`, `ProducerLogic`, `ProvenanceLogic`,
  `ConvictionLogic` (all `platform/idea/api/`): the gates of D6.
- `lib/character/Persona.ts`, `lib/advancement/Advancement.ts`: D8.
- `packages/server/scripts/` + `package.json`: `lint:record-reads`.
- **Tests:** per read — own answers; another player's refuses with its row; the seat of a business answers and a
  stranger does not; the system and the logic tier answer; an authored character's chronicle and transcript
  answer to anyone. Existing tests that call these reads with nobody acting move under an owner or
  `runAsSystem` (test-only churn).
- **Acceptance:** drive steps 3–6 pass by hand.

### W3 — ballots
*Implements D9, N6–N9.*
- `lib/vote/Ballot.ts`, `platform/idea/api/VoteLogic.ts`, `api/vote.ts`: `slip`, close keeps and re-slips, the
  first-use re-key, `storedBallotsForTest`.
- `api/persist.ts`: `keyedDigest`.
- `schema/ballots.yaml` (fields, invariants, the partial unique index, `retiredIndexes`), `schema/votes.yaml`
  (purpose text); `lib/persistence/SchemaDoc.ts` and `backend/PersistenceManager.ts`: `retiredIndexes`;
  `pnpm gen:schema`.
- **Tests:** the existing secrecy property test extended to the **stored rows** (no row of an open or closed vote
  holds an account key or id in any field); voting again replaces; two accounts do not collide; after close the
  rows remain, total to `totals`, and no slip equals `keyedDigest` of any voter; an old-shape row is re-keyed and
  counted once; a stale `(vote, voter)` index is dropped at index creation; `keyedDigest` throws key-free without
  the secret.
- **Acceptance:** drive step 7 passes by hand.

### W4 — the drive and the walk
- `packages/wire/tests/privacy-holes.dirty.wire.test.ts` (§ Test strategy).
- `e2e/tests/privacy-holes-walk.spec.ts`: in the client's terminal, as B — `ls /home`, the refused `ls` and `cat`
  of A's home, `cat` of a wiki page, `profile A`; as A — `cat` of the Arrival Note. No screen changes; the walk
  proves the refusal reads as a line in the shell.
- Code-complete: push, open the MR ready, then the blocking drive once and the full suite alongside review.

**Docs** (at `/finalize`, not in a wave): document-store.md (the private line and D3), call-security.md
(`isReader`, the logic-tier leg, `PersistApi`'s policy), votes.md and the two schema docs' prose, banking.md,
chronicle.md, advancement.md, display.md, shell-author.md (what `eval` no longer reaches), lint-family.md,
deployment.md (`SESSION_SECRET` now also keys ballots).

---

## Reachability wiring

Nothing here is a new capability a person reaches for; the five links are checked for what could fail silent.

| piece | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| document refusal | `cat`, `ls` (unchanged views) | unchanged | row `document-read-denied` | reason rows load per path on use (`ReasonCatalogue`) | none |
| row refusals | `eval` (and any author code) | unchanged | three rows | same | none |
| `foldersUnder` | `ls` | unchanged | the path index | none | none |
| `shownOn` | `read`/`look` at a screen | unchanged | `shownBy` set at `show` | none | ⚠ a screen showing a document from before the deploy has no `shownBy`; not persisted, so none survives a boot |
| seat leg | `house book/pnl/payroll` | unchanged | the organization at the owner key | loaded by its own path on use; ⚠ if it is not resident the leg must load it, not answer no | none |
| ballot slip | `poll vote` | unchanged | `SESSION_SECRET` | lazy | none |
| `storedBallotsForTest` | `eval` in a test world | `@TestOnly` | — | — | — |
| `lint:record-reads` | — | derived into `lint:family` by its name | — | — | — |

---

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| No player reads another's documents or lists inside another's home; every home folder is listed; own and public read as before | W1 (drive 1, 2) |
| ⭐ A command that does not check still cannot leak | W0 (D1, D4), W1, W2 (drive 4) |
| Code run by a person cannot read another's money, standing logs, chronicle, transcript, contracts or stakes; refused in words; own reads answer | W0 (D11), W2 (drive 4) — ⚠ to the edge G4 states |
| Institutions and the world's machinery read as today | W0 (`opensBooksTo`), W2 (D5), D4 legs a–b (drive 6) |
| No stored ballot names its voter beside its answer; a closed vote's answers stay and total | W3 (drive 7) |
| Every refusal is a plain line naming whose data it is, told only to the reader | N10; `Refusal` is told to the actor only |
| After a restart, all of the above holds | W4 (drive 8) |

Unmapped: none. Narrower than the requirements' prose in two places, both listed: G1, G4.

---

## Test & gate strategy

**Unit tests** carry every leg of every gate (W0–W3 lists). **Only the drive proves** that a real `eval` over the
socket arrives as the wizard from an `EvalScript` frame, that the wage tick still pays, and that a restart changes
nothing.

**The blocking drive** — `packages/wire/tests/privacy-holes.dirty.wire.test.ts`, eight steps, all **instant** or
**staged**; no soak drive. Setup follows `economic-bootstrap.dirty.wire.test.ts` (arrival, the Arrival Note, a house
and its books, the reserve). People: **A** (arrived), **B**, a third voter **C**, **W** (`{ wizard: true }`, no
parcels, no committees — `eval` runs in W's own home parcel, the default), a house's proprietor, and the governor
(`{ offices: ['central-bank-governor'] }`).

| # | pace | does | B2 — it fails when |
|---|---|---|---|
| 1 | instant | A: `ls /home` shows A's and B's folders; `ls` of A's home shows `papers`; `cat` of the Arrival Note reads its face | asserted on the note's own text, so a refusal or an empty listing fails |
| 2 | instant | B: `ls /home` shows A's folder; `ls /home/<A>` and `cat` of A's note are `expectRefused` with the exact line and path; `ls -R /home` contains no path under A's home; `cat /wiki/…` reads | **negative control first:** the same `cat` as A in step 1 passed, so the refusal is the rule and not a bad path |
| 3 | instant | B: `chronicle A`, `competence A` refused as before; `chronicle dave` reads | asserts the existing lines |
| 4 | staged | W, `eval`: `BankingApi.entriesFor(<A's account>)`, `ContractApi.instrumentsOf(<A>)`, `RenownApi.eventsFor(<A>)`, `ConsumerApi.eventsFor(<A>)`, `a.chronicleEntries()`, `a.transcriptEntries()` (A resolved with `--on` or by path), `DocumentApi.read(<A's note>)`, `PersistApi.find('bank_ledger', {})` — each answers its row's line; the same calls with W's own keys answer data | each refusal is matched against its **own** line (a generic error fails), and each own-read asserts a non-error value, so a blanket refusal fails too. ⚠ The cover build's lesson: a refused `eval` once answered ok — assert on the text, never on the envelope alone |
| 5 | instant | A: `bank statement`, `standing`, `score`, `chronicle`, `competence`, `wallet` read; B: `profile A` shows the renown band | each asserts a line only the real read prints |
| 6 | staged | the proprietor: `house book`, `house pnl`, `house payroll`; the governor: bare `reserve`; `testharness clock-advance` past a roster tick, then the worker's `bank statement` shows the wage | a seat refusal prints `accounts-not-yours`, asserted absent; the wage leg asserts the new ledger line |
| 7 | staged | the host asks a poll; A, B, C vote; one changes; `poll end`; `poll <#>` shows totals. Before the end and after it, W's `eval VoteApi.storedBallotsForTest(<#>)`: three rows, none containing any of the three account ids or `account:`; after the end the rows are still there and count to the announced totals, and their slips differ from before | the before-read asserts **three** rows (an empty store would pass a "no voter" check); the changed vote asserts still three |
| 8 | restart | `restartWorld()`; steps 2, 4 and 7's reads repeat with the same answers | re-asserts the lines, not just success |

`storedBallotsForTest` is the staging tool this build owes (N8). The wage tick is staged with the existing
`testharness clock-advance`.

**The walk** — W4, once, beside the drive.

**Suite:** `pnpm test:near`, the lints and the platform pack's vitest per wave; `pnpm test` once at code-complete
and once at `/finalize`.

---

## Risks & opens

1. **The asker's frame (D4 leg b).** Frame position differs by call shape. A wrong step either refuses the
   engine's own reads (loud: wages stop, papers lose history) or admits a controller (silent). W0's asker tests
   cover both shapes and both directions; the build adds a case for any shape it meets that the plan did not list.
2. **Leg (b) is a rule held by review.** A future logic singleton that relays private rows for an arbitrary subject
   re-opens the hole behind a gate that looks closed. Census C is the list to re-check at `/finalize`; G2 is the
   one live instance.
3. **Tests with nobody acting.** Unit tests that call the gated reads from a boundary root will refuse. Expect
   churn in the banking, contract, renown, participation, chronicle and advancement suites; it is test-only.
4. **`SESSION_SECRET` now keys ballots.** Rotating it while a vote is open lets each account cast one more ballot
   on that vote. Operational; goes in deployment.md and votes.md. ⚠ Worth the owner's eye.
5. **`retiredIndexes` touches boot.** A wrong match could drop a live index. It matches on exact key shape, only
   for entries a schema doc names, and logs each drop.
6. **`PersistApi`'s policy on a hot path.** One policy evaluation per persistence call. Mongo round trips are
   milliseconds; run `pnpm bench` once at code-complete and compare against the ±6% floor.
7. **A swallowed refusal.** `lint:silent-catch` holds the count; any new catch around a gated read is a finding.
8. **`ls` output.** Folder entries now come from `foldersUnder`; the listing for a path the reader may read must be
   byte-identical to today's. W1 pins it with a before/after test on a seeded tree.

**Stop and ask rather than guess:** if a person-facing caller of a gated read turns up that census C does not
list; if `opensBooksTo` cannot reproduce `resolveHouse`'s admission exactly; if the profile card or any other
logic-tier relay is found handing rows out.

---

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| institution papers by path (G1) | D3's rule plus an object-actor leg; `CmsLogic.canRead` folds in | data-and-backups-slate § 9 item 2 |
| per-field audience as data | `isReader`'s `owners` is the value a declared audience would compute | data-and-backups-slate § 9 item 2 |
| presenting a transcript | a presented-to leg beside (c) in `transcriptEntries` | classroom-and-credential slate |
| a recount verb | the kept ballots; `countOf` | the court's appeals build |
| the blood bank's custody trail | a kernel read of custody deeds at a place; `lint:record-reads` → 0 | api-normalization-slate Part 8 |
| the producer key | finding 6 | data-and-backups-slate § 9 |

---

## Critical files

Read first, in this order:

1. `docs/requirements/privacy-holes-requirements.md`
2. `docs/subsystems/call-security.md` §§ *Who is acting*, *The actor check*, *The Api roster, and what `eval` sees*,
   *`@TestOnly`*
3. `packages/server/src/mud/api/access.ts`, `platform/idea/api/AccessLogic.ts` (`requireActor`)
4. `packages/server/src/mud/api/execution-context.ts:709-870`
5. `packages/server/src/mud/platform/idea/api/DocumentLogic.ts`, `api/document.ts`
6. `packages/server/src/mud/platform/idea/cmd/shell/CatController.ts`, `LsController.ts`
7. `packages/server/src/mud/lib/display/Display.ts`
8. `packages/server/src/mud/platform/idea/api/BankingLogic.ts:150-230, 2590-2630`, `ContractLogic.ts:2120-2300`
9. `packages/server/src/mud/lib/character/Persona.ts:370-420`, `lib/advancement/Advancement.ts:600-620`
10. `packages/server/src/mud/lib/vote/Ballot.ts`, `platform/idea/api/VoteLogic.ts`, `src/schema/ballots.yaml`
11. `packages/server/src/mud/api/persist.ts`, `platform/idea/EvalScript.ts`, `cmd/author/EvalController.ts`
12. `packages/server/src/backend/PersistenceManager.ts:1668-1800`, `mud/lib/persistence/SchemaDoc.ts`
13. `packages/wire/tests/economic-bootstrap.dirty.wire.test.ts`, `court.dirty.wire.test.ts`; `docs/testing.md`
    § *Staging*

---

## Drive record

*(appended at build time)*
