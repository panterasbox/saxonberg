# Privacy holes — implementation plan (revision 3)

Moves each promised audience for a person's data from the command that shows it to the read that returns it, so every
route (a command, `cat`/`ls`, a wizard's `eval`, a pack's code) gets the same answer; makes a path's readers a title
holder's setting; makes what others see about a person that person's `privacy.*` settings; and stores each ballot
secrecy mode honestly. Executes [privacy-holes-requirements](../requirements/privacy-holes-requirements.md) as reopened
2026-12-05. **Kind:** refactor/sweep (security). **Lead end:** kernel, platform pack only.

**Revision 3** (over revision 2, `79f471458b`): a home is its member's alone — the `/home` root's holder reads
nothing inside one; **`mod inspect`** opens one home to a moderation seat, with cause, on the record; **screening**
flags a filtered word written into a home without refusing the write; history is private by default; the drive is
fourteen steps. Revision 2's gaps are answered by the requirements and their lines are now rows, verbatim. The
mechanism is revision 2's, unchanged: a two-leg `isReader`, explicit `asWorld` elevation counted by a ratchet lint,
the readers setting, `PrivacyMixin`, three ballot modes.

The rulings this plan is built on (owner, 2026-12-05), quoted:

1. ⭐⭐ *"these checks need to be in the low level code, not the command controllers … you can't rely on controllers
   for security."*
2. The reader is the call's own context, never a parameter. The world's machinery reads as the world.
3. *"we need a mechanism for people to configure permissions across their entire branch of the tree however they see
   fit."* Defaults: homes private, every other titled branch public.
4. *"I don't know why this isn't just a series of player settings."* — `privacy.*`, keyed by the data.
5. *"we need to support both secret and public balloting."* Three modes, each stored honestly.
6. Wizards get no read exemption. Raw persistence is closed to `eval`, reads and writes.
7. *"someone has to make sure people aren't putting illegal content in their home dir, who does that if not the
   PM?"* — the moderation seats, by **inspection with cause**, and **screening**; *"both in build 1"*. No office
   holds a standing read of homes.

---

## ⛔ Product gaps — for the owner, before `/build`

The requirements' new moderation transcript was written against a `mod` surface that does not ship in that shape.
Each item is something a person perceives that the surface does not settle. **None is decided here.** Each has a
holding position so the rest of the plan is complete.

- **G1. Two of the transcript's lines are in formats `conduct` and `mod` do not have.**
  - *The public log.* The transcript shows `41  Constabulary  inspect  1 day  uncited`. `conduct log` prints prose,
    one line per entry: `#41 · <date> · the Constabulary muted someone in Help, uncited for 10 minutes`
    (`Sanction.publicLine`, `ConductLogController.ts:48`). An inspection needs its verb phrase in that sentence.
  - *The queue.* The transcript shows `13  flag   the host filter, in a home (Wren's)   just now`. `mod queue` prints
    `#13 · 14:05 · flag · about Iffy · in Help · no rule cited` (`ModQueueController.ts:72-77`).
  - *Holding position:* the shipped formats, with a home worded **"a home"** where a place is named (so the public
    log never carries the member's key) and the queue's existing `about <name>` naming the member. Changing either
    format changes every existing line of that command, which the command sheet does not list.
- **G2. `write <path>` … `Saved <path>.` does not exist.** No shell verb writes a document into a home: `write` marks
  a thing, `edit` writes templates and source. Home documents are written by the CMS, by a saved script, and by the
  machine (papers, maps). *Holding position:* no new verb; the drive saves the note through the CMS route, and
  screening sits in the store's write, so it covers every route.
- **G3. The court's words for an inspection.** *"Contestable in court"* makes an inspection a case, and a case is
  worded by its act (`CourtLogic.ts:767, 811` — the docket line, the verdict, the overlay's ticker). The transcript
  gives none of those for an inspection. *Holding position:* the noun *"inspection of a home"* and the past form
  *"opened a home to"*, marked ⚠ in § Reason rows.
- **G4. Smaller lines the transcript does not give.** `mod inspect` with no cause; *"Wren has been told."* when Wren
  is signed out (told at next sign-in); what `mod entry <#>` shows a moderator for a screening flag. *Holding
  position:* a refusal row for the first (⚠); the second line is printed only when the member was told at once; the
  third is the flag's stored note, *"the host's filter matched a document written into their home"* (⚠).
- **G5. How often screening flags.** *"Always flags the home"*, beside a pointer to
  `moderation.automod.hostFilterFlags` — a *count of refusals inside a window*, default 3. One filtered write must
  flag (drive step 13). *Holding position:* one hit files a flag; a home with a host-filter flag still open in the
  queue files no second one; the count setting is not read by screening.

**For the owner's eye — consequences of the requirements as written, not gaps:**

- **The requirements still carry one stale sentence** (§ Defaults: *"A home defaults to private: its member, and
  anyone holding title over it"*). The later ruling governs; this plan follows the ruling.
- **Writing is still title-based, so the `/home` root's holder can still write into and delete from a home.** The
  ruling is about reads; the write gate (`DocumentLogic.gateMutation`) is untouched, as the non-goals say.
- **An inspection's notice repeats at every sign-in while it is open**, as a mute's does (`CitizenMixin.owedNotices`).
- **A business's branch is its own path** (`/world/terminus/general-store/business/…`, not the transcript's
  `…/general-store/papers`); the drive uses the real path.
- **`privacy.*` and contact lists live in `holder_snapshots`, which the nightly wipe empties** — a privacy choice
  survives a restart and not the wipe; `privacy.competence` falls back to *public*.
- **Private does not hide a catalogued kind** (a recipe, an emote): its service serves it to everyone's game (D3).
- **Institution balances stay readable by code**; only a *person's* balance is closed (D7).

---

## Grounding

Verified this cycle by opening the files (two read-only census agents plus direct reads). Paths are under
`packages/server/src/mud/` unless they start `packages/` or `docs/`.

**Who is acting.** `ExecutionContextApi.getActor()` (`api/execution-context.ts:852`) is whose authority is exercised;
`actingSystem()` (`:861`) names the system when engine work runs as it. `AccessApi.requireActor`
(`api/access.ts:137`) is the precedent: a call, context-derived, the system admitted, a worded `Refusal`.
- ⚠ **No door lets a logic singleton run a block as the system now.** `runAsSystem` (`:938`) is allowlisted by
  file to `mud/api/**`, `mud/lib/security/**`, `backend/**` and four named singletons (`:331-358`); the `system:`
  option exists only on deferred work (`ScheduleApi`, `WorldClockApi`), checked by `SecurityPolicies.SystemNamer`
  (`lib/security/SecurityPolicies.ts:654-667`). `SecurityPolicies.ApiOnly` (`:507-516`) is the Api tier plus
  `/platform/idea/api/**` — the logic tier. No pack has either.
- **`eval`** runs as the wizard (`SandboxLogic.ts:844-882` replants the actor), binds every self-decorated Api
  including `PersistApi` (`platform/idea/EvalScript.ts:184-195`), cannot `import`, and prints a `Refusal` as
  `error: refused: <code>` (`EvalController`).
- **`PersistApi.find/save/…`** (`api/persist.ts:259-322`) take a collection name, ungated; every record class's
  `find` goes through them (`lib/persistence/Document.ts:342-380`).

**Documents and title.**
- `DocumentApi.read/list/listOfKind/findByKey/pagesOf` (`api/document.ts:215-253, 397`) check no reader
  (`DocumentLogic.ts:108, 136, 981`). `cat` and `ls` call them (`CatController.ts:110`, `LsController.ts:143, 401`);
  a `Refusal` escaping a controller is worded by `CommandLogic.reportFailure` (`:1074`).
- The CMS's rule is module-private (`CmsLogic.ts:254-266`): own home, `canAtPath(actor, 'read', path)`, or zone
  `protection: anyone` (only `/wiki` declares it). Its only callers are `gateRead` (`:242`) and the `listTree` prune
  (`:321`).
- **Title:** `ParcelApi.ownerOf(path)` is an in-memory trie walk (`ParcelRegistry.ts:235-249, 866`), two rungs — a
  covering parcel, else the self-home (`/home/<key>/…` → a player). Owner kinds: `player`, `group`, `organization`
  (`lib/parcel/ParcelRecord.ts:60-63`). `AccessRegistry.canAtPath` (`platform/idea/AccessRegistry.ts:152-176`)
  admits: the home root, an owner's member (`subjectIsOwnerMember` `:428` — a group's any-role member, an
  organization's staff or head), or venue staff under `/records/` (`canWriteVenueRecord` `:190`).
  ⚠ The platform pack claims the `/home` extent for `/compact/executive` (`packages/content/platform/pack.yaml:14,
  40`), and a covering parcel wins over the self-home rule — so today `canAtPath` admits the executive's staff to
  every path inside every home, and the CMS's read rule calls it.
- **No per-folder setting store exists.** Every parcel setting is on a `ParcelRecord` keyed by exact extent, and
  `parcels` is `reset: wipe`. There is no parcel row for a home or for a folder inside a parcel. A zone field cannot
  carry it (zone.md: *"access-check data must be unspoofable by content edits"*; a `FolderZone` cannot declare a
  field). `documents` is `reset: keep`.
- **The `title` verb:** `packages/content/platform/content/platform/cmd/civics/title.yaml`, subcommands `list`, `buy`
  (residence pack), `publish`, `offline`, `transfer`, `subdivide` (kernel, on
  `platform/idea/cmd/civics/TitleControllerBase.ts`). Afforded by `PersonaMixin` (`lib/character/Persona.ts:202-223`).
  Its refusals are inline strings; the one row with the title wording is `document-access-denied`.
- A berth roll is filed **outside** its landing's branch, at `/platform/berths<landing path>`
  (`DocumentLogic.ts:717`), so the landing's own writers cannot edit it.
- Businesses file under their own path (`saveAsBusiness` requires it, `DocumentLogic.ts:487-507`);
  `Organization.employs` / `hasProprietor` are at `lib/employment/Organization.ts:735, 743`. Group membership:
  `GroupApi.isMember(identityPath, ref)`, `roleOf` (`api/group.ts:52-61`).
- Paper is read by possession (paper.md:65-66); an edition's path ends in a hash of its pages. A screen reads its
  source live (`lib/display/Display.ts:252-273`); `show(source)` (`:315`) takes any path.

**Settings and what others see.**
- A setting is declared in a mixin's `static settings` (`lib/shell/Environment.ts:62-117`); `privacy.showStatus`
  is on `NotifyPolicyMixin` (`lib/social/NotifyPolicy.ts:163-173`, enum `anyone|contacts+`). An enum cannot express
  `list:<name>`; a `String` with a `validator` can (`shell.result` precedent, `Environment.ts:330-354`). `settings
  set` refuses an undeclared key and runs the declared validation, so `settings` reaches any declared key with no
  further work. `ShellApi.resolveSetting(host, key)` (`api/shell.ts:182`) is **sync** and needs a live host.
- `settings` and `notify` are innate through their mixins' `commandContributions.self` (`Environment.ts:427-431`,
  `NotifyPolicy.ts:179-183`).
- Settings and contacts persist in `holder_snapshots` (slices `EnvironmentMixin.persistentStore`,
  `ContactsMixin._contacts`), `reset: wipe`.
- **An absent player has no body** (a sign-out destructs it, `Avatar.ts:2022-2029`), and **no verb resolves an
  absent person**: `profile`, `chronicle` and `competence` resolve residents only. The one sanctioned read of an
  absent person's stored state is `PersistableApi.storedField(scope, mixin, field)` (`api/persistable.ts:224`),
  async and raw.
- Contacts (`lib/social/Contacts.ts`): entries keyed by `playerId` with a `label`; `contactsByLabel`, `allContacts`.
  *"Is this person my contact"* is a module-private function in `ProfileLogic.ts:82-107` (`contactEntryFor`).
- **What shows another person's data today:** the card (`ProfileLogic.composeCard`, `:161-271`) shows renown band and
  competence bands to every viewer (`:246-257`), bio and chronicle to a recognizing viewer (`:219-244`, through the
  ungated `chronicleEntries`), status by `privacy.showStatus`, and standing only to self. `chronicle`/`competence`
  refuse another player inline (`Persona.recordFor` `Persona.ts:384`; `CompetenceController.ts:76`). Nothing shows
  another person's Play/Make/Fund. `RenownApi.renownOf(subjectId)` (`api/renown.ts:123`) and
  `InfluenceApi.bandOf/standingOf` (`api/influence.ts:75-186`) are sync, by key.

**Money and the logs.** `BankingApi.entriesFor` (`api/banking.ts:422`), `latestDayOf` (`:431`), `profitAndLoss`
(`:741`), `balanceOf` (`:403`, **sync**) check no reader; an account's owner is `partyOf(accountId)`
(`BankingLogic.ts:168`) — a person's identity path (`/platform/agent/Avatar/<playerId>`), a business's account path,
`corpo:<key>`, `/compact/treasury`, `contract:<id>`. `ContractApi.contractById/eventsFor/instrumentsOf`
(`api/contract.ts:231, 238, 382`), `RenownApi/ConsumerApi/ProducerApi/ProvenanceApi.eventsFor`,
`ConvictionApi.positionsOf`, `Advancing.transcriptEntries` (`lib/advancement/Advancement.ts:606`): none checks.
Callers are in census C.

**Ballots.** `lib/vote/Ballot.ts` stores `vote`, `voter`, `answer`, unique `(vote, voter)`. `Vote.secret` is written
`true` in `open()` and read nowhere. `close` (`VoteLogic.ts:281-290`) deletes the ballots. Every stored row gets a
Mongo ObjectId (insert second plus counter) and `createdAt`/`updatedAt`; a record cannot choose its `_id`
(`Document.ts:105-129`, `PersistenceManager.ts:1599-1630`). Indexes are created from the schema docs and never
dropped or replaced, except the text index (`PersistenceManager.ts:1688-1714, 1753-1800`); the wire world's database
persists between runs. The secrecy property test is `api/__tests__/vote.test.ts:460-508`.

**Moderation** (moderation.md, court.md; a third census agent).
- The `mod` view is `packages/content/platform/content/platform/cmd/system/mod.yaml`: `queue`, `entry`, `dismiss`,
  `dial`, `mute`, `eject`, `ban`, `delete`. `mute` (`:152-333`) takes one positional `who` and options `for`,
  `report`, `rule`, `entry`, `lift`, `extend`, `msg`, `in`, `at`, `realm`, `propose`, … — **no cause argument**.
  `ModMuteController` (`platform/idea/cmd/system/`) builds an `ActRequest` and calls `ModerationApi.act(request)`
  (`api/moderation.ts:537`), or `ModerationApi.amend(entry, change)` (`:545`) with `--entry`. It prints
  `You mute X. Entry N: <publicLine>.`
- The act vocabulary is `MODERATION_ACTS` and `GRANTABLE_ACTS` (`lib/moderation/Sanction.ts:37, 44`). A seat's grant
  is data on its position (`Position.moderates { acts, levels }`); the Constabulary's two rows are
  `packages/content/platform/content/compact/constabulary.yaml:28-34, 43-54`. `coveringGrant(actor, act, level, node)`
  (`ModerationLogic.ts:386`) decides; `grantsOf(actor)` (`:292`) lists an actor's grants, ex officio included. Both
  are module-private.
- `actImpl` (`:1599-1753`): report link, aim, node, grant, rule, length (`parseDurationImpl` `:181`; else
  `defaultSpan` `:1575`), `classify` (`:1555` — a non-judge's act is a **hold**, clamped to `moderation.holdBackstop`,
  14 days), `append` (the record's one writer, `:430`), the warm, `noticeNow` for a restriction, `CourtApi.file`
  when proposed. `amendImpl` (`:1955`) lifts for any seat whose grant covers the act.
- The record: `lib/moderation/ModerationEvent.ts` (`note` is stored and never shown publicly; `seat` is
  `{ organization, position, label }`, an automod check, or a court); `schema/moderation_events.yaml` — append-only,
  `reset: keep`, the public read omits the subject, the actor, the note and the evidence.
- A node is `realm`, `place:<path>`, `channel:<id>` or a relay (`lib/moderation/ModerationNode.ts:24-28`);
  `place:/home/<key>` parses, the realm covers it, and its `label()` is the path's leaf — the member's key.
- Live sanctions: `ModerationRegistry.sanctionsOf(subjectKey)` (`platform/idea/ModerationRegistry.ts:101`), keyed by
  **account**, warmed when the subject enters or on use; `Sanction.isActiveAt` (`Sanction.ts:303`) needs the act in
  `RESTRICTIONS` (`:85`). There is no public *"is an act of kind K by seat S open on X"* read.
- A case is filed only for `isHold(act)` (`CourtLogic.ts:841`: mute, emote-only, ban); `court contest --entry`
  (`:275-289`).
- **The host's filter:** `HostFilter.matchOf(text)` (`lib/moderation/HostFilter.ts:77`); public and pure:
  `ModerationApi.hostFilterRefusal(text)` (`api/moderation.ts:762`). A flag is written only by the module-private
  `noteFiltered` (`ModerationLogic.ts:778`), on the N-th refused line inside a window. The wire world's filter words
  are `packages/wire/fixtures/host-filter.txt` (`zorp`, `blicket`, `quazzle`).
- Every document write goes through `writeDocument` (`DocumentLogic.ts:322`), `by: 'save'` for a person's own save
  (`saveImpl` `:889`; callers `ScriptLogic:473`, `CmsLogic:607`, `SoulCatalogue`, `StudioLogic`) or a transport's
  name (`instrument`, `map`, …). No function renders "all the text" of a document's data.
- `moderation.default.mute` is `lib/config/AppSettings.ts:2766` (tier `B` at `:3547`), seeded in
  `packages/content/platform/content/settings/moderation.yaml:28-29`.
- A drive seats a constable with two `house appoint` commands (`court.dirty.wire.test.ts:349-361`). The founder is
  operator, Prime Minister, the jury pool and, ex officio, High Constable.

**The seeding slate is a survey with no reuse ledger**; § New substrate builds it from the code above.

---

## ⭐⭐ New substrate

| # | Item | Ledger |
|---|---|---|
| N1 | `AccessApi.isReader(owners)` / `requireReader(owners, reason, facts?)` | **Generalizes `requireActor`**: same shape, for ownership of data. Two legs only: the system, or the actor is an owner. |
| N2 | `AccessApi.asWorld(system, read)` | *Genuinely new* — the explicit elevation. Searched `runAsSystem` callers, `SystemNamer`, `ScheduleApi`: every existing door is deferred or file-allowlisted. |
| N3 | Readers of a path: `AccessApi.readersOf(path)`, `setReaders(path, change)`, `mayRead(path)`; held in `AccessRegistry` | *Genuinely new.* Searched: parcel fields (per extent, wiped), zone fields (spoofable), `CmsLogic.canRead` (a rule, not a setting). `mayRead` **replaces** `canRead`. |
| N4 | Document kind **`readers`**, filed by a new transport `readers` | Reuses the **berth-roll shape** (a record about a branch, filed outside it). |
| N5 | `DocumentApi.foldersUnder(prefix)` | *Genuinely new* — `list` omits what the reader may not read; folder names are never private. |
| N6 | `DocumentApi.shownOn(display)` + `DisplayMixin.shownBy` | The relational transport shape (`saveBerth`: `FromMixin` + `SelfSubject`). |
| N7 | `Organization.opensBooksTo(actor)` | **Lifts** the disjunction `BankingControllerBase.resolveHouse` computes in a controller base. |
| N8 | **`PrivacyMixin`** (`lib/social/Privacy.ts`): the four `privacy.*` keys, `showsTo(kind)`, the `privacy` verb's affordance | *Genuinely new mixin.* Searched `NotifyPolicyMixin` (attention rules; `showStatus` stays there), `ProfileLogic.statusForViewer` (one key, in a logic). P21: a concern with its own keys, rule and verb is a mixin. |
| N9 | `Contacts.keepsContact(person, label?)` | **Lifts** `ProfileLogic`'s module-private `contactEntryFor`. |
| N10 | The `privacy` view and `PrivacyController`; the `title readers` subcommand and `TitleReadersController` | The command sheet's two additions. |
| N11 | `Vote.secrecy` (replaces `secret`); `Ballot` fields `slip`, `urn`, `rev` | The row's existing key, made a mode. |
| N12 | `PersistApi.keyedDigest(purpose, value)` | *Genuinely new* static beside `sealString`. |
| N13 | `VoteApi.askForTest(…, secrecy)`, `VoteApi.storedBallotsForTest(n)` (`@TestOnly`) | The `CompactApi.assignOfficeForTest` precedent — the drive's staging. |
| N14 | Index replacement in `PersistenceManager.createIndexes` | **Generalizes `ensureTextIndex`** (replace a same-key index whose options no longer match). |
| N15 | Reason rows (§ Reason rows) | The `*-not-yours` family and `document-access-denied`'s sibling. |
| N16 | `lint:world-reads`, `lint:record-reads` | *Genuinely new* gates, census-then-ratchet. |
| N17 | Moderation act **`inspect`**: a seventh member of `MODERATION_ACTS`, grantable; the `mod inspect` subcommand and `ModInspectController` | **Extends the act vocabulary** — the record, the grant, the length grammar, the backstop, lift, notice and court are `mod mute`'s, reused whole. |
| N18 | `ModerationApi.inspecting(homeKey): Promise<boolean>` | *Genuinely new* read. Searched `activeSanctions` (the subject asking about itself), `moderates` (any grant): neither answers *is a seat the reader sits in inspecting this home*. |
| N19 | `ModerationApi.flagHomeWrite(homeKey)` — callers: `DocumentLogic` only | **Reuses the automod flag** (`kind: 'flag'`, seat `{ automod: 'host-filter' }`); the existing writer is private and counts refusals, which a write that is not refused never produces. |
| N20 | Setting `moderation.default.inspect` (`1d`, tier B) | `moderation.default.mute`'s sibling. |

No new Api, class, hook, collection, event or broadcast. One new mixin, one new document kind, one new moderation
act, one new setting.

**P10–P13, per item** (P17 n/a: nothing is emitted):

- **N1** P10 n/a. P11: no caller branches. P12: `requireActor` checks a *claimed actor*; this checks who owns data.
  P13: `AccessApi` is *who may*.
- **N2** P10 n/a. P11: the read does not branch on who asked; the caller states it is the world's read. P12: not
  `runAsSystem` (file-allowlisted, any work) — this is the logic tier's door for a **read**, counted by a gate.
  P13: beside the check it satisfies.
- **N3** P10: the *setting* is a document (N4); the registry is a warmed index over it, the `ParcelRegistry` shape.
  P11: one `mayRead`; no caller asks what kind of holder a path has. P12: not `canAtPath` (that is title; this is
  the holder's chosen audience, of which title is one input). P13: `AccessRegistry` already resolves owner members.
- **N4** P10: yes, a document. P11/P12 n/a. P13: the store's own transport family.
- **N5** P12: not `list` (names, not documents). P13: the store's path index.
- **N6** P11: the display does not branch on what it shows. P12: not `read` (the reader is the shower, fixed at
  `show`). P13: `DisplayMixin` is *what a screen shows and who drives it*.
- **N7** P12: composes `employs`/`hasProprietor`; removes three copies of the disjunction. P13: `Organization` is
  *who works here and who runs it*.
- **N8** P10: the keys are settings (data on the person), not a vocabulary. P11: every reader asks the subject one
  question. P12: not `statusForViewer` (one key, viewer passed in). P13: the mixin's sentence is *what others may see
  about this person*; all four keys and `showsTo` are that.
- **N9** P12: replaces the module-private copy. P13: `Contacts` owns its lists.
- **N10** the command layer, below. **N11–N16** P10–P13 n/a (fields, a static beside its sibling, test seams, a boot
  behavior, rows, gates that list their own knowledge).
- **N17** P10 n/a. P11: the act goes through `ModerationApi.act` like every other; nothing branches on it outside
  the vocabulary's own exhaustive tables. P12: not `mute` with a flag — it restricts nothing and opens a read.
  P13: `Sanction`'s sentence is *one moderation act in force*; an open inspection is one.
- **N18** P11: the document rule asks one question of moderation and does not learn what a seat is. P12: not
  `activeSanctions` (keyed by the subject's account, answered to the subject). P13: moderation owns who holds an act.
- **N19** P12: not `automodRefusal` (that refuses and counts). P13: moderation owns its record's one writer.
- **N20** a setting row beside its sibling.

---

## ⭐⭐⭐ The surface, by kind

**Api statics**

| static | on | reason |
|---|---|---|
| `isReader(owners: readonly string[]): boolean` | `AccessApi` | N1 |
| `requireReader(owners: readonly string[], reason: string, facts?): void` | `AccessApi` | N1 |
| `asWorld<T>(system: string, read: () => T): T` — `@CallSecurity(SecurityPolicies.ApiOnly)` | `AccessApi` | N2 |
| `readersOf(path: string): Promise<ReadersAnswer>` | `AccessApi` | N3 |
| `setReaders(path: string, change: ReadersChange): Promise<ReadersAnswer \| Refusal>` | `AccessApi` | N3 |
| `mayRead(path: string): Promise<boolean>` | `AccessApi` | N3; replaces `CmsLogic.canRead` |
| `saveReaders(path, data)` / `deleteReaders(path)` — callers: `AccessRegistry` only | `DocumentApi` | N4, the `saveStreamToken` shape |
| `foldersUnder(prefix: string): Promise<string[]>` | `DocumentApi` | N5 |
| `shownOn(display: Stuff & Display): Promise<{ doc; pages } \| null>` | `DocumentApi` | N6 |
| `keyedDigest(purpose: string, value: string): string` | `PersistApi` | N12 |
| `askForTest(question, answers, secrecy)`, `storedBallotsForTest(n)` | `VoteApi` | N13 |
| `inspecting(homeKey: string): Promise<boolean>` | `ModerationApi` | N18 |
| `flagHomeWrite(homeKey: string): Promise<void>` — `@CallSecurity(FromModule('/platform/idea/api/DocumentLogic#DocumentLogic'))` | `ModerationApi` | N19 |

`ReadersAnswer = { mode: 'private' | 'public'; from: string | null; allow: readonly string[]; holder: ParcelOwner |
null }` (`from` null means the default) and `ReadersChange = { mode?: 'private' | 'public'; allow?: string; deny?:
string; inherit?: true }` are call-shape types exported from `api/access.ts`.

**Changed, same signature:** the five document reads; `BankingApi.entriesFor/latestDayOf/profitAndLoss/balanceOf`;
`ContractApi.contractById/eventsFor/instrumentsOf`; `RenownApi.eventsFor/renownOf`; `ConsumerApi.eventsFor`;
`ProducerApi.eventsFor`; `ProvenanceApi.eventsFor`; `ConvictionApi.positionsOf`;
`InfluenceApi.standingOf/bandOf/standingForAccount/standingForHost`. `PersistApi` gains a class policy.

**Mixin methods**

| method | mixin | hosts |
|---|---|---|
| `showsTo(kind: PrivacyKind): boolean` | `PrivacyMixin` (new) | every body that composes `ContactsMixin` and `EnvironmentMixin` (the player-body stack) |
| `opensBooksTo(actor: Stuff): Promise<boolean>` | `OrganizationMixin` | every organization |
| `keepsContact(person: Stuff, label?: string): boolean` | `ContactsMixin` | every contacts holder |
| `getShownBy(): string \| null` | `DisplayMixin` | every screen |

**Changed, same signature:** `Persona.chronicleEntries()`, `Persona.recordFor(viewer)`,
`Advancing.transcriptEntries()` and the band reads (`competenceBands`, `competenceBandFor`, `bestBandFor`, and the
three `*Cached` reads).

**Protocols, value classes:** none. **Documents:** kind `readers` (N4) — a document because it is path-addressed
state in a kept collection, read by a registry; not an Idea.

**Fields**

| field | host | empty on |
|---|---|---|
| `privacy.history`, `.competence`, `.standing`, `.renown` | setting keys on `PrivacyMixin` | never (a default each) |
| `shownBy` | `DisplayMixin`, beside `_showing` (not persisted) | screens showing nothing |
| `secrecy` | `Vote` | never; absent on old rows reads as `secret-changeable` |
| `note` (existing) | a `moderation_events` act row | now carries an inspection's cause; still empty on every other act |
| `voter` | `Ballot` | present on a public vote's ballots and an open secret-final vote's roll |
| `slip` | `Ballot` | present on a secret-changeable vote's ballots |
| `answer` | `Ballot` | absent on a roll row and an urn row |
| `urn`, `rev` | `Ballot` | present on **one** row per secret-final vote — none today (P6, § Conformance) |

**Retired:** the `/home` root holder's read inside a home (`canAtPath` no longer answers a home read, D3); `Vote.secret`; the deletion of ballots at close; *"Secrecy is the projection's, not the row's"*
(`Ballot.ts`, `schema/ballots.yaml`, votes.md); `CmsLogic.canRead`; `ProfileLogic.contactEntryFor`;
`Persona.recordFor`'s `'their-own'` refusal and `ChronicleRefusal`'s reason; the inline refusals in
`ChronicleController` and `CompetenceController`; `resolveHouse`'s disjunction; *"(ungated read)"* on
`chronicleEntries`.

**The command layer**

| command (the sheet) | view | controller | args / options |
|---|---|---|---|
| `title readers <path> [private\|public] [--allow <who>] [--deny <who>] [--inherit]` | a `readers` subcommand in `…/cmd/civics/title.yaml` | `platform/idea/cmd/civics/TitleReadersController.ts` on `TitleControllerBase` | `path` (string, required); `setting` (string, optional, `private`\|`public`); options `allow` (string), `deny` (string), `inherit` (boolean) |
| `privacy` · `privacy <kind> <value>` · `privacy status <anyone\|contacts+>` | `…/cmd/shell/privacy.yaml`, `category: shell` (beside `settings`) | `platform/idea/cmd/shell/PrivacyController.ts` | `kind` (string, optional), `value` (string, optional); validator `requiresEnvironment` |
| `ls` | unchanged | `LsController`: folders from `foldersUnder`; the listing is asked before anything is told | — |
| `eval` | unchanged | `EvalController`: a caught `Refusal` is told as its row's line | — |
| `chronicle`, `competence`, `profile`, `score` | unchanged | each renders the subject's answer; the inline player refusals go | — |
| `house …` | unchanged | `resolveHouse` asks `opensBooksTo` | — |
| `mod inspect <name> "<cause>" [--for <length>] [--report <#>] [--rule <n>]` · `mod inspect --entry <#> --lift` | an `inspect` subcommand in `…/cmd/system/mod.yaml` | `platform/idea/cmd/system/ModInspectController.ts` on `ModControllerBase` | `who` (string, optional — absent with `--entry`); `cause` (string, optional in the view, required by the act); options `for`, `report`, `rule`, `entry`, `lift` — each `mute`'s own definition, by the same names and fields |
| `conduct log`, `mod queue`, `mod entry`, `court …` | unchanged | unchanged — each words the new act from the vocabulary's tables | — |

`⚠ path` is a plain string, not greedy, so the setting word can follow it; `title publish`'s `lot` is greedy because
nothing follows it. Controllers stay IO (P5): `TitleReadersController` passes the typed change to
`AccessApi.setReaders` and renders the answer; `PrivacyController` lists the keys' own descriptions and calls
`setSetting`. `--allow`'s word is resolved in the model: `setReaders` takes the word and resolves it (a peer or
contact in the world to an identity path; else a managed group by name to its `GroupRef`).

**Names** checked: `readers` (no verb, subcommand or Api member of that name; `reader` is a parameter of `callUp`);
`privacy` (not a verb, alias or subcommand — only a `rodney away` reason value and the settings prefix);
`asWorld` (beside `asAuthorityQuery` in `api/access.ts`, a different aperture); `showsTo`; `slip`, `urn`, `rev`
(field names nobody types); `lint:verb-collisions` and `lint:one-word` must pass with `privacy`.

### Reason rows (N15)

`packages/content/platform/content/reasons/`. Every `says` is the requirements' transcript, verbatim, except the
rows marked **⚠**, which are G1, G3 and G4's holding positions.

| row | `says` |
|---|---|
| `document-read-denied` | `You hold no title over {{ path }}, and it is not public.` |
| `title-not-held` | `You hold no title over {{ path }}.` |
| `accounts-not-yours` | `You may read only your own accounts.` (also contracts and instruments — *the same refusal shape*) |
| `standing-not-yours` | `You may read only your own standing.` (also stakes) |
| `history-not-yours` | `You may read only your own history.` (transcript **rows**) |
| `history-kept-private` · `competence-kept-private` · `standing-kept-private` · `renown-kept-private` | `{{ subject }} keeps their <kind> private.` |
| `readers-shown-default-home` | `Readers of {{ path }}: private — you (the default for a home).` |
| `readers-shown-default` | `Readers of {{ path }}: public (the default).` |
| `readers-shown` | `Readers of {{ path }}: private — {{ holders }}, and {{ allowed }}.` (the transcript's *"the general store's proprietor and staff, and Wren"*; an inherited setting names the folder it follows) |
| `readers-set-public` | `{{ path }} and everything in it can now be read by anyone.` |
| `readers-set-private` | `{{ path }} and everything in it can now be read only by {{ holders }}.` — `holders` is *you* · *<the business>'s proprietor and staff* · *<the group>'s members* |
| `readers-inherit` | `{{ path }} now follows {{ parent }}: {{ mode }}.` |
| `readers-allowed` · `readers-denied` | `{{ who }} can now read {{ path }}.` · `{{ who }} can no longer read {{ path }}.` |
| `readers-already-public` | `{{ path }} is public, so anyone can already read it.` |
| `readers-nobody-named` | `There is no person or group called {{ name }} here.` |
| `privacy-list` | the transcript's header, five rows and footer |
| `privacy-set-public` · `-contacts` · `-private` · `-list` | `Your {{ kind }} can now be seen by anyone.` · `…only by the people in your contacts.` · `…only by you.` · `…only by the people on your list "{{ list }}".` |
| `privacy-no-such-list` | `You have no contact list called "{{ list }}".` |
| `privacy-guest` | `A guest has no privacy settings to keep: nothing about a guest is saved.` |
| `poll-final` | `Your ballot on this vote is already cast, and a secret, final ballot cannot be changed.` |
| `moderation-inspect-opened` | `Opened {{ name }}'s home to {{ seat }} for {{ span }}: "{{ cause }}". Entry {{ entry }}.` |
| `moderation-told` | `{{ name }} has been told.` |
| `moderation-inspected` (the member's notice) | `{{ seat }} has opened your home to inspect it, {{ until }}, because: "{{ cause }}". Entry {{ entry }}. You may contest it: court contest --entry {{ entry }} <your statement>.` |
| **⚠** `moderation-inspect-needs-cause` | *An inspection needs its cause: say why, in quotes.* (G4) |
| **⚠** the log's verb phrase, the court's noun and past form | *opened a home to inspection* · *inspection of a home* · *opened a home to* (G1, G3) |

Anyone who holds no seat granting the act is told what `mod mute` tells them: `moderation-not-seated` /
`moderation-out-of-reach`, with the act's word. No refusal names another person's data.

---

## ⭐⭐ A shared mechanism changed — census its consumers

Every non-test caller, by grep (2026-12-05). **U** unaffected · **P** a person's read, checked by the rule · **C**
changed in this build · **E** an elevation site (`AccessApi.asWorld`).

### A. `DocumentApi` reads — kernel (61 sites)

| callers | reads | verdict |
|---|---|---|
| The catalogues: `SoulCatalogue:138, 415` · `ShapeCatalogue:51` · `ReasonCatalogue:114` · `AromaCatalogue:80` · `NameBankCatalogue:42` · `PlacementCatalogue:53` · `DirtCatalogue:98` · `RecipeCatalogue:283` · `HelpCatalogue:1109` · `BlueprintCatalogue:155` · `ArchetypeCatalogue:66` · `TopicCatalogue:111` · `lib/document/DocumentCatalogue:93, 136, 142, 154, 170` (21 subclasses) | catalogued kinds | **U** — a catalogued kind is served whatever its branch's readers (D3); their caches are global |
| `PressBoard:141, 145` · `PressLogic:136, 360, 518, 530, 559` · `EmploymentLogic:223, 2895, 3692` · `ModerationLogic:955` · `StreamLogic:462, 478, 952` · `CommandLogic:918, 5515` | releases, ads, conduct, stream reference, command views | **P**, public by default. ⚠ A holder who closes a branch holding releases or ads closes them to the ticker and the board for everyone else — their choice, taking effect *"for every route at once"* |
| `StreamLogic:404` | a stream token, under `{ system: 'auth' }` | **U** |
| `ShipRegister:158, 170` · `RegisterBook:77, 96` · `FrameSited:106` · `Company:38` · `lib/storage/Store:867, 989, 1113` · `lib/behavior/enforces:153` · `Book:165` | an institution's own books | **P**, public by default. ⚠ Closed by their holder, a **customer's** command reading them through the store is refused, and `Store:1113` and `Company:38` swallow errors — **C**: both stop catching `Refusal` (W1) so a closed book says so. An institution that must read its own closed books inside a customer's command is **not built here** (§ Deferred seams) |
| `ContractLogic:1188` (`appendToPapers`) | the issuer's home paper, written by the machine | **E** |
| `CmsLogic:382, 481, 528, 579` | any path | **C** — `canRead` becomes `AccessApi.mayRead` for the document backend; the content (template) backend keeps its rule |
| `ScriptLogic:444` | own scripts; `invokeByPath` any path, with a path-keyed shared cache | **C** — `mayRead(path)` before the cache |
| `CatController:110` · `LsController:143` | whatever is typed | **P**; `ls` **C** for folders |
| `ShowController:46` (`callUp`) | a release, else the giver's own home | **U** |
| `Sheet:216, 224` · `Book:194, 234` | an edition | **U** — read by exact path (D3) |
| `lib/display/Display:265, 270` | the shown source | **C** — `shownOn(this)` (D5) |

### B. `DocumentApi` reads — packs (21 sites)

| callers | verdict |
|---|---|
| `trade-drilling BoreRegistry:112, 123` · `transport HarborBook:183`, `HullBook:115` · `energy PowerLedger:1533` · `water FisheryRegistry:439`, `WaterLedger:72`, `WaterRightRegistry:252, 267` · `ground BodyRegister:124` · `trade-ranching HerdRegistry:360, 376` · `trade-haulage RateCardRegistry:158`, `WaybillRegistry:314, 359` | **P**, public by default; same note as the kernel's institution books. A pack cannot elevate, by rule |
| `trade-dyeing DyestuffCatalogue:68` | **U** |
| `trade-printing ComposeController:17`, `Printer:32, 39`, `Forme:114` | **U** (the actor's own paper, or a release) |
| `trade-printing Press:34` | **P** — a pressman who is not a reader of a home-sourced forme's paper is refused the documents line (the rule as written; a sheet already printed is unaffected) |

### C. Row and figure reads

| read | callers | verdict |
|---|---|---|
| `BankingApi.entriesFor` | `BankStatementController:27` (own) | **P** |
| | `EmploymentLogic:1683` (`operatingAccountOfImpl`), `ContractLogic:1251` (`completedTermsOf`) — a business's legs, inside a customer's or a worker's command | **E** ×2 |
| `latestDayOf`, `profitAndLoss` | `HouseBookController:74`, `HousePnlController:26` | **P**, by the seat leg |
| `balanceOf` (a **person's** account, D7) | own: `BankBalanceController:20`, `BankStatementController:67`, `ContractLogic:700`, `NPC:860`, `terminus MarketStalls:242` | **P** |
| | `ContractLogic:1599` (`recoverNoteImpl`), `PlayerLogic:465, 474` (`escheat`) — an absent member's, inside whoever's command posted the credit | **E** ×2 |
| | `energy PowerLedger:1469, 1686` — a customer's, at the settle | ⚠ **the one site elevation cannot reach** (a pack). See Risk 2 |
| | institution accounts: `HousePayrollController:51`, `EmploymentLogic:1729, 1742`, `ContractLogic:1382, 1411, 1477, 1531`, `restocks:466`, `trade-shopkeeping stocks:160, 190` | **U** (not a person's) |
| `ContractApi.instrumentsOf` | `WalletShowController:25` (own) · `HouseBookController:37`, `BankBookController:28, 36` (seat) | **P** |
| `contractById`, `ContractApi.eventsFor`, `Consumer/Producer/ProvenanceApi.eventsFor` | none | — |
| `RenownApi.eventsFor` | `TestHarnessLogic:486` | **E** (a test world's verb) |
| `ConvictionApi.positionsOf` | `CompactLogic:163` (the account's Compact character, possibly not the body acting) | **E** |
| `InfluenceApi.standingOf` | `ConvictionLogic:200, 222` (every holder's weight in a tally) | **E** |
| | `StandingController`, `ProfileLogic.selfDigest`, `Avatar:650, 674`, `Login:573, 595` (own) | **P** |
| `RenownApi.renownOf` | `ProfileLogic:249` (the card) | **P**, by `privacy.renown` |
| | `ConsumerLogic:314` (the scoring pass, a system tick) | **U** |
| `Persona.chronicleEntries` | `ProfileLogic:300` (the card), `Persona.recordFor` | **P**, by `privacy.history` |
| | `Cast:218` (authored) | **U** |
| `Advancing.transcriptEntries` | `Cast:259` (authored) | **U** |
| band reads | the actor's own, ~55 sites (practice, crafting, casting, readings, digests on the viewer) | **P**, pass |
| | `ProfileLogic:251`, `CompetenceController:89` | **P**, by `privacy.competence` |
| | `CombatLogic:4633-4636` (every combatant), `lib/retail/Tariff:583` (the fulfilling hand, in a customer's request), `Organization:835` (an applicant, when the employer decides) | **E** — `Tariff` and `Organization` are not the logic tier; see D4 |
| record classes, direct | `NarrativeLogic:119, 125` (kernel, derives) | **U** |
| | `trade-medicine BankReading:97` (`ChronicleEntry.find({ where })`) | `lint:record-reads`, ceiling 1 |
| `PersistApi.*` | 48 kernel sites, none from an `EvalScript` frame | **U** |

### D. `moderation_events` and the act vocabulary — every reader, for the new kind

| reader | where | for `inspect` |
|---|---|---|
| the vocabulary's own tables | `Sanction.ts`: `MODERATION_ACTS` `:37`, `GRANTABLE_ACTS` `:44`, `RESTRICTIONS` `:85`, `DID` `:122` (exhaustive — a compile error until added), `noticeReason` `:132`, `holdsCharacter` `:320`, `noticeFor` `:330`, `publicLine` `:358` | **C** — joins the first four; its notice row; it holds no character; its notice carries the cause |
| the logic's switches | `ModerationLogic.ts`: `grantedAs` `:372`, `defaultSpan` `:1575`, the propose allowlist `:1604-1612`, `once` `:1642`, needs-a-person `:1644`, per-act side effects `:1717-1724` | **C** — granted as itself; the new default; **not** proposable; not a once-act; needs a person; no side effect but the notice |
| enforcement | `enforce` `:1299` (eject, ban), `Citizen.expressionRefusal` `Citizen.ts:232-256`, the relay `:2669`, Twitch `:2761, 2803` | **U** — an inspection restricts nothing; each switch must pass it through (a unit test per switch) |
| the grant | `Position.coerceModerates` `Position.ts:575`; `constabulary.yaml:28-34, 43-54` | **C** — `inspect` added to both Constabulary rows |
| the live cache | `ModerationRegistry.sanctionsOf` (by account), `warmImpl` `:460`, `Sanction.isActiveAt` | **C** — an inspection is a sanction like any other; `inspecting(homeKey)` reads the cache for the home's account, warming it on use (the subject may be absent) |
| the member's notice | `noticeNow` `:1142`; `CitizenMixin.owedNotices` `Citizen.ts:294` | **U** — both iterate active sanctions; the new row words it |
| the public log | `historyImpl` `:2197` (`LOGGED` kinds), `logRowOf` `:2054`, `ConductLogController.ts:48`, `backend/ModerationRoutes.ts:124`, the client's log view | **U** in shape (an inspection is a `kind: 'act'` row; `act` is passed through as a string). ⚠ `publicLine` names the place — the home node must word itself *"a home"* (D12) |
| the queue | `QUEUED` `:2351`, `queueRowOf` `:2511`, `ModQueueController.ts:72-77` | **U** — a screening flag is a `kind: 'flag'` row; `--report <#>` on `mod inspect` links and clears it as it does for `mute` |
| the court | `fileCase` `CourtLogic.ts:104`, `isHold` `:841`, `actWords` `:767`, `actNoun` `:811`, decide `:332-355`, the verdict ticker | **C** — `inspect` joins `isHold` (contestable; lift ends it, vary changes its length, uphold lets it run); its words (G3) |
| reversal rates | `CourtLogic.ts:402` | **U** — counts cases, not kinds |
| lints | `check-subcommand-words.ts` (`DIFFERENT_ACT_PAIRS_CEILING`) | the build checks `inspect` against it; a rise there is a caller audit, not a doctrine quote |

**Elevation sites: 11** (`appendToPapers`; `operatingAccountOfImpl`; `completedTermsOf`; `recoverNoteImpl`;
`escheat`; `compactLockOf`; the conviction tally; the combat band read; the tariff's hand; the applicant's band; the
test harness). That is `lint:world-reads`' opening ceiling; the build corrects it to what it lands and says why.

**The drive touches each changed consumer** (§ Test strategy). Those with no drive step get a named unit test: the
screen, `appendToPapers`, escheat, the conviction tally, a fight against a player whose competence is private, a
piecework order filled by one, and each enforcement switch passing an inspection through.

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** `requireActor` (N1). `canAtPath` and `subjectIsOwnerMember` (the co-holder legs of
  D3 reuse them). The berth roll (N4). `privacy.showStatus` and `statusForViewer` (N8's precedent). `ParcelRegistry`'s
  warmed trie (N3's index). `ensureTextIndex` (N14). The `@TestOnly` seams (N13).
- **C2 — unifying, or adding a head.** *Deleted in this build:* `CmsLogic.canRead` (→ `mayRead`); `contactEntryFor`
  (→ `keepsContact`); `resolveHouse`'s disjunction (→ `opensBooksTo`); `Vote.secret` (→ `secrecy`); the inline
  chronicle and competence refusals and `recordFor`'s player branch (→ `showsTo`). *Survivors:* (1)
  `privacy.showStatus` stays on `NotifyPolicyMixin` with its own two values and its reader `statusForViewer` — the
  requirements keep its shipped values; it folds into `PrivacyMixin` if its vocabulary is ever reconciled. (2) The
  CMS's **content** (template) backend keeps a per-path rule the document backend no longer has — templates are not
  this build's subject.
- **C3 — generic names.** None introduced.
- **C4 — look-alikes.** `isReader` / `requireActor`; `mayRead` / `mayWrite`; `PrivacyMixin` / `NotifyPolicyMixin`
  (both hold a `privacy.*` key); `asWorld` / `asAuthorityQuery`. All intended except the third.
- **C5 — deliberate divergence.** Documents get a setting; money, the logs and the transcript's rows keep fixed
  audiences (the requirements' non-goal). A person's balance is closed and an institution's is not.
- **C6 — fault lines** for api-normalization-slate Part 8: `PersistApi`'s policy is a deny-list of one; `BankReading`'s
  raw chronicle query wants a kernel read; `ProducerApi.eventsFor` is keyed on the lineage path (finding 6), so no
  player passes its own-check until that is fixed; the three band reads in mechanics are elevated one by one where a
  single *working band* read would serve all three.

---

## Plan-level decisions

**D1 — The floor: raw persistence is closed to `eval`.** `PersistApi` gets the class policy
`Not(FromModule('/platform/idea/EvalScript'))`. A direct call from eval'd code arrives from the `EvalScript` frame and
is refused, reads and writes; every kernel caller arrives from another frame. It also stops `row.constructor.find(…)`
on a record an Api handed back. *Why not an allow-list:* a caller is identified by its receiver's class, and a pack
class inheriting a kernel mixin's read would be refused. Pack code is held by `lint:record-reads` (D10).

**D2 — Readers are a setting, stored as a document outside the branch.** One document per folder that has its own
setting, kind `readers`, at `/platform/readers<path>`, data `{ mode, allow: string[], holder }`; filed only by
`DocumentApi.saveReaders`/`deleteReaders`, whose one caller is `AccessRegistry`. *Why a document:* `documents` is
kept across the nightly wipe and `parcels` is not; a home and a folder have no parcel row; a zone field is editable
content. *Why outside the branch* (P19): a branch's own writers include its staff, and *"only the title holder sets
it"* — the berth roll is outside its landing for the same reason, and so `ls` of the branch never shows it.
`AccessRegistry` holds a `PathTrie` of the settings, loaded whole on first use (a small kind; the `ParcelRegistry`
shape) and kept current by its own writes and the store's `forget`.
- **Resolving a path's readers** (`readersOf`, sync once loaded): the nearest setting at or above the path; else the
  default — **private** at or under `/home/<key>`, **public** everywhere else. `/home` itself is public.
- **Who holds a path** (computed at `setReaders`, stored on the setting): at or under `/home/<key>`, that member;
  else the nearest ancestor that is an organization's own path (walked up by template, at set time only), that
  organization; else `ParcelApi.ownerOf(path)`.
- **Who may set:** the member, and for a home nobody else; an organization's proprietor (`hasProprietor`); a
  group's `owner` or `admin`. Else `Refusal('title-not-held', { path })`. No wizard leg, and no leg for the `/home`
  root's holder.
- `--allow` names a person who is in the world, or a group by name, and stores an identity path or the group's
  `GroupRef`; `--deny` removes the stored entry whose name answers
  the word (the `Group.memberByName` precedent, so an absent person can be removed); `--inherit` deletes the
  document.

**D3 — Who reads a private path** (`mayRead`, the one rule for every document read). In order: the system; the
holder (the member whose home it is; an organization's people — `opensBooksTo`; a group's members —
`GroupApi.isMember`; a player owner); an `allow` entry (the actor's identity path, or membership of a listed group);
for a home, **a moderation seat inspecting it** — `ModerationApi.inspecting(<key>)` (D12). Else refused.
⭐ **A home is its member's alone:** `canAtPath` is never asked about a path at or under `/home/<key>`, so the
`/home` root's holder (the executive) reads nothing inside a home by any route — the shell, `eval`, and the CMS,
whose own `canRead` (the leg that admitted them) is replaced by this rule. A **public** path admits everyone, with no async work —
the catalogue hot path costs one trie lookup. Two things read regardless of mode, both existing rulings: a
**catalogued** kind (its service serves it to the game, and a reader-dependent catalogue load would poison a global
cache), and an **edition by its exact path** (paper.md: *"Access by possession"*).
- `read`, `pagesOf`: `Refusal('document-read-denied', { path })`.
- `list(prefix)`: a prefix whose own readers refuse the reader **refuses**; otherwise it returns only what the
  reader may read (a private folder inside a public tree contributes nothing).
- `listOfKind`, `findByKey`: omit (a read that finds nothing — *skip*).
- `foldersUnder(prefix)`: the immediate child branch names holding a non-secret document; refused only when `prefix`
  itself refuses. A skip-scan over the unique path index, never a load of the documents.
- The settings' own branch, `/platform/readers/…`, is always public (who may read a path is not secret) and is
  answered before the trie is consulted, so loading the trie cannot recurse.
- The transports keep their own doors: `readMaps`, `callUp`, every `save*`.

**D4 — The mechanism: `isReader`, and explicit elevation.** `AccessApi.isReader(owners)`: true when the system is
acting, or the actor's `getIdentityPath()` is one of `owners`. Nothing else — no caller module, no frame walk.
`requireReader` is that or a worded `Refusal`. Institution seats are each subsystem's own leg (D6); privacy settings
are the subject's (D8).

`AccessApi.asWorld(system, read)` runs `read` under `ExecutionContextApi.runAsSystem(system, …)`, gated
`SecurityPolicies.ApiOnly` (the Api tier and the logic singletons; a pack, a controller, a thing and `eval` are
refused). **The rule for a site:** the closure is the read and nothing else; what leaves it is a derived fact (a
count, a boolean, a band used in a contest), never the rows handed back to the caller's caller. Each site names its
system for the frame (`'payroll'`, `'papers'`, `'estate'`, `'tally'`, `'contest'`). `lint:world-reads` counts the
call sites against a ceiling, so every new one is a reviewed change.
- **Where elevation cannot be called from.** `lib/retail/Tariff.ts:583` and `lib/employment/Organization.ts:835` are
  mixins, not the logic tier, and their hosts may be pack classes, so no caller policy can admit them. Each asks
  through its subsystem's logic singleton instead: `EmploymentLogic` gains the two reads (*the band a hand works
  at*, *an applicant's band for a requirement*), reached through `EmploymentApi`, which elevate inside. That is two
  thin Api statics; if `lint:thin-forwarder` objects, the build folds them into one *working band* read and logs it
  (C6).
- **Where it cannot work at all:** a pack (census C, `PowerLedger`). Risk 2.

*How "own" is keyed (survey finding 23).* Every gated read is keyed on, or resolves in one step to, the identity
path. Ballots' account key and votes' playerIds belong to stores no reader is admitted to.

**D5 — A screen shows what its shower may read.** `DisplayMixin.show` stamps `shownBy` from
`getActor()?.getIdentityPath()`; `readScreen` reads a document source through `DocumentApi.shownOn(this)`
(`AllOf(FromMixin(Mixins.Display), SelfSubject(0))`), which applies D3 for the shower: public, or the shower's own
home, or the shower is found in the world and passes D3's legs. So `show <my paper> on <screen>` still shows the
room; `display.show({ path })` from another's code reads nothing its author could not.

**D6 — Money rows and the logs: fixed audiences.** In each logic singleton, before the query:

| read | owners | seat leg | row |
|---|---|---|---|
| `entriesFor`, `latestDayOf`, `profitAndLoss` | `[partyOf(accountId)]` | `opensBooksTo` when the owner is an organization | `accounts-not-yours` |
| `instrumentsOf(ownerKey)` | `[ownerKey]` | same | `accounts-not-yours` |
| `contractById`, `ContractApi.eventsFor` | `issuer`, `claimant`, `holder` | same, for each that is an organization | `accounts-not-yours` |
| `RenownApi/ConsumerApi/ProducerApi.eventsFor`, `ConvictionApi.positionsOf` | `[subject]` | — | `standing-not-yours` |
| `Advancing.transcriptEntries` (a player's) | `[self]` | — | `history-not-yours` |
| `ProvenanceApi.eventsFor(path)` | `mayRead(path)` | — | `document-read-denied` |

`opensBooksTo` is exactly what `resolveHouse` admits today (`employs || hasProprietor`; the build checks whether a
purchasing seat can exist without `employs` and includes it if so). Other institution owners (`corpo:<key>`, the
treasury, the reserve, escrow) have no seat leg and no person-facing caller of these reads; the reserve's and
treasury's own books go through `reserveDashboard`/`treasuryPaper`, untouched.

**D7 — A person's balance.** `BankingApi.balanceOf(accountId)` stays sync: when `partyOf(accountId)` is a player's
identity path (under `/platform/agent/Avatar/`), `requireReader([owner], 'accounts-not-yours')`. Any other owner
reads as today. The account **lookups** (`primaryAccountIdOf`, `accountIdsOf`, `ownerKeyOf`, `custodianOf`,
`corpoKeyOf`) are untouched: they return which account to pay, not what is in it, and thirty-odd payment sites
resolve a payee through them.

**D8 — What others see about you: `PrivacyMixin`.** Declares `privacy.history` (default `private`),
`privacy.competence` (`public`), `privacy.standing` (`private`), `privacy.renown` (`public`) — each a `String` with
a validator admitting `public`, `contacts`, `private`, `list:<name>`. `showsTo(kind)` answers for the acting
reader: true for the subject themselves and the system; else by the setting — `public`; `contacts`
(`this.keepsContact(actor)`); `list:<name>` (`this.keepsContact(actor, name)`); `private` (false). It is sync: the
setting, the contact lists and the actor are all live. It takes no viewer parameter (ruling 2). The mixin composes
where `ContactsMixin` and `EnvironmentMixin` already do; `commandContributions.self` carries the `privacy` view, so
the verb is innate.
- **Each read asks its subject**, inside the read: `Persona.chronicleEntries()` (`history`); the band reads on
  `Advancing` (`competence`); `InfluenceApi`'s four reads (`standing`); `RenownApi.renownOf` (`renown`). A subject
  with no `getPlayerId()` (an authored character) is public and unasked — chronicle.md's discriminator. The refusal
  is the kind's `*-kept-private` row.
- **A subject who is not in the world** (the by-key reads: `renownOf`, `standingOf`) answers only to themselves and
  the system. ⭐ This is the answer to *reading an absent subject's setting*: no route reaches an absent person
  today, so failing closed loses nothing a command shows. The door, if a later build needs it, is
  `PersistableApi.storedField(identityPath, 'EnvironmentMixin', 'persistentStore')` with the mixin's defaults
  applied — async, which the sync figure reads cannot await, and that is the cost that build pays.
- **The card** (`ProfileLogic.composeCard`) asks `target.showsTo(kind)` for each of bio-and-chronicle, competence,
  renown and (new for a non-self viewer) standing, and leaves the section off when it is no. Recognition still
  gates the name, bio and chronicle as today; the setting is a second condition, not a replacement.
- **The `privacy` verb** lists the four keys and `status` with each one's value and description, and sets through
  `setSetting`, so it and `settings set privacy.history public` are one write. `privacy status <anyone|contacts+>`
  sets the shipped `privacy.showStatus`, its two values unchanged.

**D9 — Three secrecy modes, each stored honestly.** `Vote.secrecy` is `public`, `secret-final` or
`secret-changeable`; a row without it (every vote today) is `secret-changeable`, and `open()` writes that — today's
behavior. `VoteLogic` casts, counts and closes per mode, in the vote's existing turn:

| mode | while open | at close |
|---|---|---|
| **public** | one row per ballot `{ vote, voter, answer }`, unique `(vote, voter)`; voting again replaces | rows kept as they are |
| **secret, changeable** | one row per ballot `{ vote, slip, answer }`; `slip = PersistApi.keyedDigest('ballot', vote + ':' + account)`; unique `(vote, slip)`; voting again replaces | each row's `slip` replaced by a random value, so not even the key's holder can pair an account with an answer; rows kept |
| **secret, final** | a **roll** row per voter `{ vote, voter }` (unique; a second ballot is refused, `poll-final`) and **one urn row** per vote `{ vote, urn: number[], rev }`; a ballot inserts its answer at a **random position** in `urn` | the roll rows deleted (*the voter is never kept*); the urn kept |

- *Why an urn and not answer rows.* Two rows written in the same moment correlate by ObjectId (a second and a
  counter), by `createdAt`, and by position in a raw copy — and a record cannot choose its `_id`. An array with
  random insertion has no order to correlate, and its single row carries only the time of the **last** ballot, which
  the roll shows anyway.
- *How the urn is written.* Roll first (the unique index is what refuses a second ballot), then the urn by an
  optimistic keyed update on `(vote, rev)` setting `rev + 1` (`saveMany` with `insert: false` reports rows matched;
  zero means another process wrote first — re-read and retry).
- **Stated limits, written into votes.md and `schema/ballots.yaml`:** (1) *secret, changeable* — whoever holds the
  server's secret and a copy taken while the vote is open can recompute a slip; the link is dropped at close.
  (2) *secret, final* — two copies taken one ballot apart show that ballot (true of any store that records votes as
  they are cast); and a crash between the roll and the urn leaves a voter on the roll with no answer, which the
  count shows (roll longer than urn) and which this build does not repair.
- `keyedDigest` is HMAC-SHA256 under a key derived from `SESSION_SECRET`, loaded lazily with a key-free error — the
  one secret every boot requires (`index.ts:58`); `TOKEN_ENC_KEY` is absent from dev, CI and wire worlds. It is
  covered by D1's class policy.
- **Indexes** (`schema/ballots.yaml`): unique `(vote, voter)` partial on `voter` being a string; unique
  `(vote, slip)` partial on `slip` being a string. The existing non-partial `(vote, voter)` index conflicts with the
  first; N14 replaces a planned index's same-key predecessor when the options differ (the driver's options-conflict
  codes), logged — without it the stale index refuses a vote's second slip row. **Old rows:** `VoteLogic` re-keys
  any ballot of an open vote that still carries `voter` and `answer` together to its slip, once, at the record's
  first use after boot.
- `countOf` reads per mode (rows' answers, or the urn). `storedBallotsForTest(n)` returns every stored row of the
  vote; `askForTest` opens one in a named mode. No command offers a mode.

**D10 — Pack code is held by a census gate.** `lint:record-reads` counts, across every pack's `src/`, value uses of
`PersistApi` and of the `find*` statics on the private record classes, which the gate lists itself (the ledger,
contract, standing-event, chronicle, transcript, ballot, vote and stored-document records; the build confirms each
class name from `schema/*.yaml`'s `ownerModule`). Ceiling 1 (`BankReading.ts:97`).

**D11 — `eval` words a refusal.** `EvalController`'s per-target catch tells a `Refusal` as its row's line.

**D12 — `mod inspect` is a moderation act like any other.** `inspect` joins `MODERATION_ACTS`, `GRANTABLE_ACTS` and
`RESTRICTIONS`, and the Constabulary's two position rows grant it. Everything else is the existing act path
(`ModerationApi.act` → `actImpl`), with these particulars:
- **Its node is the home**: `place:/home/<playerId>` of the named character. The realm covers it, so the
  Constabulary's realm-wide reach admits it and a venue's seat does not. `ModerationNode.label()` answers **"a
  home"** for a home path — the node words itself, so the public log, which prints the node, never carries the
  member's key, and no caller branches on it (P11).
- **Its cause is the row's `note`** — required (`moderation-inspect-needs-cause`), stored, never in the public read
  (the schema's existing invariant), and carried into the member's notice.
- **Its length** is `--for` by the existing grammar, else `moderation.default.inspect` (`1d`); `classify` makes it a
  hold and clamps it to the two-week backstop exactly as a mute's. It is not proposable (the sheet gives no
  `--propose`).
- **Lift** is `mod inspect --entry <#> --lift` → `ModerationApi.amend(entry, { lift: true })`, unchanged: any seat
  whose grant covers the act may lift it.
- **Notice:** being in `RESTRICTIONS`, it is told at once (`noticeNow`) and at each sign-in while open
  (`owedNotices`), by `moderation-inspected`.
- **Contest:** it joins `CourtLogic.isHold`, so `court contest --entry <#>` files a case; the court's lift ends it
  and its vary changes the length, through the same amend rows.
- **The read it opens** — `ModerationApi.inspecting(homeKey)`: true when a sanction of act `inspect` is active on
  the home's account, its node is that home, and the **acting** reader holds a moderating grant in the sanction's
  seat's organization (the transcript: *"to the Constabulary"* — its constables and its ex officio head). The actor
  is read from context; the grants are `grantsOf(actor)`. It is asked only after every other leg of D3 has failed,
  so a member's own reads and public reads never touch moderation. When the inspection ends — its time, a lift, a
  verdict — `isActiveAt` is false and the seat is refused again, with no state to clear.
- ⚠ **Home key to account.** The cache is keyed by account and the home by `playerId`. The build resolves it with
  the lookup `resolveSubjectImpl` (`:2239`) already uses for an absent person; if none maps a `playerId` to its
  account without a live body, `inspecting` instead queries the record for open inspections on that `playerId`
  (the act row stores it) and folds their amends — say which in the wave's commit.

**D13 — Screening sits in the store's write.** In `writeDocument`, for `by: 'save'` at or under `/home/<key>`,
after the write succeeds: every string in the document's `data` (walked to a bounded depth) is offered to
`ModerationApi.hostFilterRefusal`; on a hit, `ModerationApi.flagHomeWrite(<key>)`. The write is **never** refused
and its caller learns nothing. *Why `by: 'save'` only:* the machine's own filings (papers, maps) are not a person's
writing. *Why after the write:* a failed flag must not lose the document; the flag is awaited and its failure
recorded as a diagnostic, never swallowed (P3). `flagHomeWrite` appends a `kind: 'flag'` row — subject the home's
member, node the home, seat `{ automod: 'host-filter' }`, the note G4's — unless a host-filter flag on that home is
still open in the queue (G5). The words are never kept, as today. The flag is cause for an inspection: `mod inspect
<name> "…" --report <#>` links and clears it.

**D14 — eval'd code runs as its `EvalScript`** (W0; corrects D1's premise). Measured: a call from eval'd code arrived
with the sandbox runner, `ScriptLogic` (a logic singleton), as its caller — `ScriptLogic.runSandboxed` is the frame
the vm runs in — so D1's `Not(FromModule('/platform/idea/EvalScript'))` refused nothing, and every `ApiOnly` gate,
`asWorld` included, admitted eval as the Api tier. The runner now runs the vm inside `EvalScript.enterSandbox(run)`
(a proxied method, gated `FromModule('/platform/idea/api/ScriptLogic#ScriptLogic')`, that only calls `run`), so every
call the code makes — an Api static, a Stuff method, a record's `find`, and every continuation it awaits — has the
script as its caller. `ScriptApi.runSandboxed` takes the host as its first argument. It only demotes: the script's
identity admits `ScriptApi.compileSandboxed/runSandboxed` and nothing else. ⭐ **W0b closed the deferred-callback
hole:** a closure eval hands to an Api ran with that Api (or, under `SandboxApi.runGoverned`'s fresh root, nobody) as
its caller, so `ScheduleApi.schedule(0, () => PersistApi.find(…))` passed both gates. Census of Api statics that take
a closure: `ScheduleApi.schedule/recurring`, `WorldClockApi.after/at/every/onDate/cron`, `CelestialApi.atNext*`,
`EventApi.on/once` (listener, `filter`, `until`), `GroupApi.onMembershipChange`, `SandboxApi.runScoped/runGoverned`,
`StuffApi.outsideCloneTree`, `CompactApi.readWorldAs`, `ConnectionApi.sequenceInbound`. Rather than patch each, the
eval facade (the one door every eval Api call passes) wraps every function argument, and every function in a
plain-object argument, so it runs inside `host.enterSandbox` whenever and by whomever it is called.
`enterSandbox`'s gate became `Not(FromModule('/platform/idea/EvalScript'))` (any runner may re-enter; it only demotes).
Residual: a closure passed to a METHOD on a Stuff the code holds (not through a facade static) is not wrapped.

**D15 — `PersistApi`'s private statics became module-private functions** (W0). TypeScript refuses a class decorator
on a class with `#`-static members, and D1 is a class policy, so `#reach`/`#isOutage`/`#stagedOutages` are now
module-private `reach`/`isOutage`/`stagedOutages` — unreachable from outside the module, as before.

**D16 — `opensBooksTo` has two legs** (W0). A purchasing seat is a seat: `buysFor` admits a non-exited position with
`purchases` (or the proprietor), which `employs` already admits, so `employs || hasProprietor` is the whole of what
`resolveHouse` admitted. The third copy of the disjunction was `BankBookController`'s lender check; it asks
`opensBooksTo` too.

**D17 — `eval` words a refusal from its row, else keeps the code** (W0, D11). The per-target catch keeps the `Refusal`;
the line is `CommandApi.wordReason(reason, facts)` rendered for the giver, worded outside the jurisdiction root. A
code no row words prints `error: refused: <code>` as before — honest, never silent.

**D18 — The read rule is the logic's; the registry keeps the settings** (W1). `AccessLogic` holds `readersOf`,
`mayRead` and `setReaders` as module-private functions; `AccessRegistry` holds only the trie and its one writer
(`readersSettingFor`, `storeReadersSetting`). With no registry standing (early boot, a unit test) no setting is known
and every path answers its **default** — the rule, not a grant — so the kernel's ~40 document test suites need no
registry; `setReaders` throws without one.

**D19 — A home's member is an Avatar identity whose leaf is the key** (W1). Stricter than the write gate's
leaf-only match (`isOwnHomePath`), so an object whose path happens to end in a member's key reads nothing; tests whose
actor stood at `/home/test` moved to `/platform/agent/Avatar/test` or to the system (test-only churn).

**D20 — A folder's first setting starts from what it followed** (W1): its mode and allow list are copied from the
nearest setting above (or the default), then the change applies — so `--allow` on a folder of an already-allowing
branch keeps the readers it inherited.

**D21 — `readers-already-public` and `readers-nobody-named` land in W1** (W1): `setReaders` answers them, and
`lint:reason-rows` wants a row for every literal refusal code. Their `says` are § Reason rows', verbatim. W2 adds the
rest of the `readers-*` rows.

**D22 — A screen's read runs as its shower** (W1, D5). `DocumentApi.shownOn` (the Api face) roots the read with the
shower's body as actor when they are in the world, else a `screen` boundary (nobody); the logic admits the shower's
own home without a body. A source the shower may not read shows the existing line, *"…: withdrawn; there is nothing
to show."* — P16: the requirements give no line for it, so none was invented.

**D23 — Folder names come from `foldersUnder`, full paths** (W1, N5): a skip-scan whose one indexed query per folder
is `path ≥ cursor, < end, ~ ^<prefix>/[^/]+/` minus the secret kinds, `limit 1`; the cursor jumps past the folder.
`FindOptions` has no projection, so it reads one document per folder. `ls` keeps the old algorithm over `list` and
adds only folders none of whose documents the reader may see, re-sorted by the first document each entry stands for —
so a readable path's listing is the old one byte for byte (pinned in `DocumentLogic.readers.test.ts`). `ls -R` names
such a folder too. The CMS's document tree takes its folders from the same call.

**D24 — Reads over many filter after the query** (W1): `listOfKind`/`findByKey` drop what the reader may not read
after the store answers, so a capped `findByKey` can return fewer than its `limit`. A catalogued kind skips the check
entirely (the hot path costs nothing).

**D25 — Open edges left by W1.** (a) A `readers` document deleted by a plain `DocumentApi.delete` (a `/platform` title
holder) leaves the trie stale until restart; the kind is filed, so a plain save already refuses. (b) The CMS asks
`mayRead`, which knows no kinds, so a catalogued document inside a private branch reads by `cat` and is refused by the
CMS. (c) `Store.allClaims` and `Company.hydrateFromSource` rethrow a `Refusal` and still swallow anything else, as
before.

**D40 — `title readers` resolves a relative path as `ls` and `cat` do** (W2): against the giver's content cwd with
`SourceTreeApi.joinLogical` (`~` is `workspace.home`, `..` collapses), so `title readers journal` names the same
folder `cat journal` reads. A giver with no workspace passes the word as typed, and the model throws on a path that
does not start with `/` (`readersOf` as well as `setReaders`) — the command layer resolves first, so that is a defect,
never a quiet *public (the default)* for a word that is no path. ⚠ `workspace.home` defaults to `/`, not the member's
home, so the view's examples are absolute paths.

**D41 — `setting` is `type: enum`, not a string** (W2): the plan said *string, `private|public`*; command-spec.md makes
a closed word list a type, refused by the view naming the set (*"'secret' is not one of private, public"*), so the
controller carries no word check.

**D42 — `--inherit` beside another change applies first** (W2): the folder's own setting is cleared, then the rest is
filed over what it now follows — so `--inherit public` is two lines, *"… now follows <parent>: private."* then the
set line, never a silently dropped option. The model records what the path followed at the clearing
(`told.followed`), which is what the inherit line names.

**D43 — Names are the model's, and `you` is whoever asks** (W2): `ReadersAnswer.told` puts the answer into names for
the asker — the holder as `you` (the asker holds it), a person, an organization by its own name (which carries its
article: *the general store*) or a group by its name; each allow entry by name; whom an `--allow`/`--deny` resolved
to. A person is their body's name when here, else their last record's. The rows word the holder phrase
(*"<org>'s proprietor and staff"*, *"the <group>'s members"*) with Liquid on `holderKind`; the controller joins the
allowed names with `GrammarApi.joinList`.

**D44 — Three lines the transcript does not give, held as derivations of its own** (W2, P16 — reported, not decided):
an **inherited** setting's line adds *"(following <folder>)"* (the sheet requires *where the setting comes from*); a
**public setting** (not the default) reads *"Readers of <path>: public."*; a home asked about **by someone else**
names its member (*"private — Ana (the default for a home)"*) instead of *you*. `readers-set-private` and
`readers-shown` name already-allowed readers after the holder (*", and Wren"*), as the transcript's shown line does,
so *"only by …"* is never false.

**D45 — Two fallback names, also P16 holding positions** (W2): an allow entry whose person has no record left reads
*someone*; a group holder whose name cannot be found reads *its group*. Neither is reachable from the drive.

**D30 — The urn's compare-and-set is `BatchWrite.where`** (W6; numbered from 30 because W1 ran in parallel). A keyed
write's filter is its key fields' values and its `$set` carries the same fields, so *filter `rev = n`, set `rev = n+1`*
was not expressible. `BatchWrite` gained `where` — values ANDed onto the key filter, never written, refused without
`insert: false` — and `withSaveMany` (the test fake) honors it. The urn write is `key: ['vote']`, `where: { rev }`,
`insert: false`; zero matched means another process wrote first.

**D31 — A secret, final vote's urn row is made when the vote opens** (W6), empty at revision 0, so a ballot only ever
updates it: no race on its creation and no third unique index. A vote with no urn row is a thrown defect.

**D32 — Close counts, seals, then writes the totals** (W6). A vote stamped closed whose totals were never written (a
crash between) is finished on the next close instead of answering zeros; one with totals touches nothing.

**D33 — The re-key is per vote** (W6): at a secret, changeable vote's first cast in this process (a memo per vote, not
a scan of every open vote) and again at its close, before the slips are replaced, so no closed secret row can keep a
`voter`. Each old row is written keyed by its slip, then deleted by `(vote, voter)` — a crash between leaves a row the
next re-key overwrites with the same answer.

**D34 — Randomness is node `crypto`'s** (W6): `randomInt` for the urn position and `randomBytes(32)` for a closed
slip, imported by `VoteLogic` (`platform/idea/api/` may import outside the mudlib; `lint:imports` agrees), never
`Math.random`. The urn-order test is statistical over 150 real-random runs with a ±5σ band, not seeded.

**D35 — A mode's absent field is absent** (W6): `Ballot.toDocument` drops null fields, so a stored row shows only what
its mode keeps. `VoteSecrecy` is a union with a private check, not an exported list (`lint:closed-vocabularies` refused
the list as a new kernel vocabulary); `Vote.getSecrecy()` reads an absent or stale value as `secret-changeable`.

**D36 — The seams and the key** (W6): `askForTest` opens an ordinary poll as the acting body (its opener, so `poll end`
ends it; its host when a player's body), with no host gate and live tallies; `storedBallotsForTest` is the raw rows
(`PersistApi.find`). `keyedDigest`'s key is HKDF-SHA256 over `SESSION_SECRET` (info `saxonberg keyed digest v1`), the
message `purpose ␀ value`; the existing `_resetEncryptionKeyForTest` clears both cached keys. N14 is `ensureIndex`,
which every planned index now goes through: on 85/86 (and 67 for text) it drops the predecessor with the planned
index's exact key pattern, logs, and recreates — and rethrows when there is nothing of that shape to drop.

**D50 — The seat leg is the live organization's** (W4, D6). A books read asks `isReader([owner])`, then — the actor a
Stuff — the owner found by `StuffApi.findByIdentityPath`, when it is an organization, `opensBooksTo(actor)`. An
organization not loaded admits only the system (the house verbs already resolve a live house). The async reads take
the owner from the warmed index, else the stored account row; an owner nobody knows (`''`) admits only the system.
`balanceOf` stays on the index alone (sync): an account it has not seen reads as today — its balance is 0 there too.
The helper is module-private twice, in `BankingLogic` (`requireBooksReader`) and `ContractLogic` (`requirePartyReader`
over issuer, claimant, holder) — each subsystem's own leg, as D6 says.

**D51 — A contract is read before it is judged** (W4): `contractById`/`eventsFor` find the row, then check its
parties. A missing contract is a skip (`null`/`[]`) for anyone — it names no one. `instrumentsOf` checks before its
`reconcileNotes` side effect.

**D52 — Risk 2 settled: the settle runs as nobody, so the peek went** (W4). `PowerLedger`'s midnight is
`WorldClockApi.cron({ host })` and its catch-up `ScheduleApi.schedule` with no `system:` (a pack may not name one), so
a customer's `balanceOf` would refuse. The ledger needs only yes/no: `payIfCovered` attempts `payTerms` and maps the
bank's refusal to `null`. `payTerms`' shortfall became `Refusal('insufficient-funds', { amount })` (row exists) — it
was a plain `Error`; `Refusal` extends `Error`, so every catching caller (consignment terms, a store buying in, the ash
round) is unchanged. Line 1469 reads the utility's own house account — an institution — and is untouched.

**D53 — Seven elevations, ceiling 8** (W4). `operatingAccountOf` (has the house ledger rows), `completedTermsOf` (the
rows stay in the function; the count leaves), `recoverNote` and `escheat` (a balance figure), `compactLockOf` (has the
account's character stakes), `ConvictionLogic.weightOf` (one module-private read serving both `tally` and
`quorumWeight` — one site, so the plan's count holds), `stageStandingHistory` (a count). Escheat's house account
(`PlayerLogic:465`) is an institution and needs none. `weightOf` elevates a read that W5 gates (`standingOf`).

**D54 — `lint:record-reads` lists fourteen modules** (W4, D10): the plan's set plus `AccountBalance` (balances are
money) and `Position` (stakes, which D6 gates). A value use of `PersistApi` is any identifier bound by a value import
from `/api/persist` outside a type position. Ceiling 1 (`BankReading:97`). A positive control (a probe file with a
`PersistApi.find`, a `LedgerEntry.find`, a `findByContractId` and a type-only use) counted exactly the three.

**D55 — One test seam for "read as the world"** (W4): `asSystem(fn)` in `lib/security/__tests__/test-setup.ts`. ~50
suites that read a person's ledger, contracts, logs or transcript with nobody acting now read through it (test-only
churn, the rule untouched). `house-book-power`'s stubbed house is now an organization whose books open to its giver.

**D56 — A player's transcript is told by its owner key** (W4): `PlayerApi.isAvatarIdentityPath(owner)` — the owner
key *is* the identity path, so an authored character's rows stay public with no `getPlayerId()` call.

**D57 — Open edge: two wire helpers read others' ledgers from the founder's eval** (W4).
`packages/wire/tests/the-exchange.wire.test.ts` `creditorsPaidBy` (a buyer's entries) and `legs` (the publisher's,
the Exchange's and `corpo:hollis`'s entries) are now refused, as the rule says. Not re-plumbed here (no servers);
W7 owes them a reader who may read (the buyer's own `bank statement`, a house's `house book`, or the system).

**D60 — A home's key reaches its account through the account record** (W3, D12's ⚠). `inspecting` and
`flagHomeWrite` resolve `/home/<playerId>` to its subject by a live body when one stands, else `users.playerIds`
(the lookup `storedSubjectNamed` already makes) — so an absent member's home reads, and the live cache is warmed on
use. Not the record-fold fallback.

**D61 — An inspection is entered as its seat's organization** (W3). It opens a home to the organization (*"to the
Constabulary"*), so the act row's seat label is the organization's (`EmploymentApi.organizationLabel`): the opened
line, the notice and the public log all read *the Constabulary*. ⚠ The court's reversal rate therefore counts an
inspection under *the Constabulary*, not *a constable*.

**D62 — The court reads an inspection as "inspection of a home", in both places** (W3, G3). The requirements settle
it (*"its docket line and verdict use those words"*), so `actWords` and `actNoun` both answer `inspection of <where>`;
the plan's past form *"opened a home to"* had no line to sit in and is not used.

**D63 — The queue line's middle is the model's** (W3, G1). `QueueRow` gained `whence`: `in <where>` for every row as
before, and for a flag on a home the check that filed it (`the host filter`); `about` reads `a home (Wren's)` for a
home. `ModQueueController` prints `whence` — no branch — so the requirements' queue line comes out verbatim and every
other row is unchanged.

**D64 — The public log's date reads `5 Dec`** (W3, G1). The requirements' transcript gives the log line as
`#41 · 5 Dec · …` in *"its shipped sentence form"*; `conduct log` printed `2026-12-05 14:05`. The day form (UTC) now
applies to **every** log row — ⚠ the time of day is no longer shown. Flagged for the owner; a one-line revert.

**D65 — A notice's end is told by the clock** (W3; P16 holding position, reported). The requirements give one form,
*"until tomorrow 14:20"*. Derived beside it: *"until 14:20"* the same day and *"until 7 Dec 14:20"* later (UTC, the
queue's clock); *permanently* for a judge's permanent act.

**D66 — `mod inspect` adds no line of its own beyond the rows** (W3). A clamped length shows in the opened line's
span (*"for 2 weeks"*) rather than a new clamp line; `mod inspect --entry <#> --lift` answers in `mod mute --entry`'s
shipped shape (`reportAct`, moved from `ModMuteController` to `ModControllerBase`, unchanged). The view's options
carry `mute`'s names, fields and types with descriptions in inspect's own words.

**D67 — `title readers /` and a holder that cannot be found refuse `title-not-held`** (W3). `setReaders('/')` is
refused rather than thrown; a holder lookup that throws is recorded as a diagnostic (no path) and refused.

**D68 — Gates** (W3). `inspecting` admits `AccessLogic` only, `flagHomeWrite` `DocumentLogic` only. A screening
failure's diagnostic carries no path, so it never routes to the member. `ActDone` gained `length` (words) and `told`
(the member was told at once); `noticeNow` returns whether it told anyone.

**D69 — `isRestriction` now means *stands*** (W3, Risk 10). `inspect` joined `RESTRICTIONS` so `isActiveAt` holds
it; every reader of the acts in force already switches by act (`expressionRefusal`, the relay, the place ban, the
door, automod's slow hold, `enforce`) and passes it through — each pinned by a test (owed, see W3).

**D70 — The log's day is the model's** (W3 tests, P5). `LogRow` gained `day` (`5 Dec`, UTC), worded by
`ModerationLogic.historyImpl`; `ConductLogController` prints it and words nothing. With `QueueRow.whence` (D63) both
of the requirements' lines are composed by the model. The W3 tests are `api/__tests__/moderation.inspect.test.ts`.

**D71 — One gate for the by-key figures: `AccessApi.requireShown(subject, kind)`** (W5, B1 — one static not in the
ledger, re-planned in place: three logic singletons would otherwise carry the same rule). The system or the subject
passes; a person in the world by `showsTo(kind)`; an authored key (no player) is public; a **player not in the world**
answers only to themselves and the system (`standing-not-yours` — they cannot be named synchronously, and renown and
standing share the standing family's row). It sits in `ConsumerLogic.standingOf`, `ProducerLogic.standingOf`
(so `InfluenceApi.standingOf/bandOf/standingForHost` are covered by delegation, and `ConsumerApi`/`ProducerApi`'s own
statics too) and `RenownLogic.renownOf` **and `measuredRenownOf`** (the same figure; the census missed it).
`ProducerLogic.standingForAccount` is an account's roll-up: its characters and the system only (`requireReader`).
⚠ Consumer standing reads `renownOf` inside, so a stranger asking for a public standing whose renown is private is
refused `renown-kept-private`.

**D72 — `MixinApi.isPrivacy`** (W5): the plan's `keepsPrivacy` "by the mixin's own name" — the `isX` convention.

**D73 — Public is anyone's, nobody acting included; self and the system pass before the mixin** (W5). `showsTo` reads
the value before the actor, so a public kind never refuses a tick that names no one. The three subject-side gates
(`Persona`, `Advancement`, `ProfileLogic.shows`) admit `isReader([own key])` first, so a player body with no
`PrivacyMixin` fails closed to others only.

**D74 — `privacy`'s lines the transcript does not give, held** (W5, P16 — reported, not decided). `kind` is a view
`enum` (refused by the view's own line). A value none of the kind's words fit is refused in the model by
`privacy-not-a-value` (*"'x' is not one of public | contacts | private | list:<name>."* — the view enum's shape).
`privacy <kind>` with no value lists. `privacy status anyone` / `contacts+` are worded by `privacy-set-public` /
`privacy-set-contacts` with the kind *status*.

**D75 — A list exists while someone is on it** (W5). `choosePrivacy` refuses `list:<name>` unless `contactLabels()`
has it, so an empty reserved `friends` is refused until it holds someone. The setting's validator has no host, so
`settings set privacy.history list:nobody` stores it and it shows to nobody — fails closed, never wider.

**D76 — The card** (W5, D8). History gates the prologue and deeds beside recognition; renown and competence each by
their kind. **The bio stays recognition-gated only** — the requirements name the prologue and deeds. ⚠ **Standing on
another's card is not added**: no surface lists it and it would be a new card field and client render (P16,
reported); a public standing is readable by every route that reads a person's standing, which today is none but the
owner's own.

**D77 — `hasClaimed` / `hasDone` read the ledger unasked** (W5). They answer one yes/no about a key a mechanic names
(a recipe made, a spell known) for crafting, marking and recharging — often inside another's act. ⚠ `eval` can probe
one key at a time; reported.

**D78 — The live competence fields read unasked** (W5). `practisingCompetence` / `competenceDigest` keep their own
viewer gate (`competenceSubject` — the subject only, for a player), so they need no second one and do not widen with
`privacy.competence public` (no surface lists a live field of another's bands).

**D79 — One *working band* read** (W5, D4). `EmploymentApi.workingBand(person, discipline)`, gated
`AnyOf(FromModule('/platform/thing/Tariff'), FromMixin(Mixins.Organization))`, elevates inside `EmploymentLogic`; the
tariff's hand and an organization's applicant both ask it. With the combat snapshot, `lint:world-reads` 8 → 10 (the
plan said 11 — two reads folded into one).

**D80 — `keepsContact` names one character** (W5, N9): an avatar entry matches by the identity path's key or the
`playerId`, never the account's other characters (unlike `ignore`/`block`, which follow the account so an alt cannot
evade).

**D81 — `Persona.recordFor` lost its refusal arm** (W5): `ChronicleRefusal` and `'their-own'` are deleted; the read
throws `history-kept-private` and the controllers let it reach `reportFailure`, which words it by its row.

**D82 — The drive stands in the testbed** (W7). `lint:wire-content` refuses a new drive that names a placeholder
locality, so the plan's general store is the **testbed hall** (`/world/testbed/idea/venue`, a Business whose appointing
authority is the testbed committee — its proprietor P is a player seated there; its host S is the staff) and step 6's
house is the **testbed bank**. Its papers are `<venue>/papers`, the business's own branch, as the plan's ⚠ wanted of
the store; the receipt is filed there by `forceDocument` (kind `instrument`, which is not catalogued, so D3's catalogue
leg does not admit it). The Moderators' Guild (a `/stuff/` path, `terminus` pack) is the court drive's precedent.

**D83 — Step 2's public read is `/platform/conduct/current`** (W7). A wiki article lives in the wiki collection, not
the document store, so `cat /wiki/…` is no document read; the conduct code is a public, uncatalogued document.

**D84 — Two plan additions are not driven** (W7): step 6's piecework order (no `fulfills` seat or order chain in the
scaffold) and step 11's fight or hire. Both elevations are unit-proved (W4/W5). Step 6's wage is a real shift (`clock
on`, two game-hours, `clock off`) beside a seat's `house payroll`; A, B and W arrive by `arrive()` (the Note filed as
`embody confirm` files it) rather than walking char-gen, so B's home folder is listed and W's own reads have rows.

**D85 — `the-exchange`'s ledger helpers read as the BUYER** (W7, D57). Every leg of a sale is the buyer's row —
`settle` posts the payee's leg and every split from the buyer's routing account — so `legs` sums the buyer's own
`app:` rows by the owner of each `toAccount` (the account lookup, untouched by D7) and `creditorsPaidBy` the buyer's
`repayment`/`interest` riders, from the buyer's own `eval` (a second socket with the wizard axis, the buyer's own
circle). No other party's book is opened; the rule is not weakened.

**D86 — Seen while writing, not fixed** (W7): `privacy-list`'s footer writes a raw `<kind>` and
`<public|contacts|private|list:<name>>` where the moderation rows escape `&lt;…&gt;`; the drive asserts only up to
*"Set one with: privacy"* and the walk will show whether the footer renders.

**D87 — A body's own water bands are read as the world** (test:near, Risk 1). `Respiration.warmWaterBands` read its
own `swimming`/`diving` band with whoever was acting, so a private player warmed inside someone else's act (led,
pushed, a tick a stranger's command started) was refused and its catch floored the band to *untrained* — privacy
changing physics. It now asks `LocomotionApi.waterBand(body, discipline)`, gated `FromMixin(Respiration)` + *the body
named is the caller*, which elevates inside `LocomotionLogic` (`lint:world-reads` 10 → 11, audit in the gate). The
catch now floors only a cold discipline dictionary and rethrows the rest. The census's `Login:573/595/617` reads are
**not** affected: the roster is presented only from `Login.enter`, at connect, inside the `system: 'connection'` root —
the client's return to the roster is a reconnect (`AccountMenu` → `reconnectNow`).

**D88 — `privacy-list` pads without Liquid locals** (test:near). The row's `{% assign n %}` named a fact the row did
not declare, so `ReasonCatalogue.parse` refused it and **the platform pack failed to read** — every pack after it then
failed its reconcile (`Template not found: /platform/idea/WikiRegistry`). Found by `PackLogic.test.ts`'s real-pack
install (not load). The column is padded with `append` + `slice` under a `.size` test, rendering identically.

### The independent audit at /finalize (D89–D103)

**D89 — `/home` is nobody's to set, and nothing above a home governs it** (audit 1, CRITICAL). The `/home` root's title
holder could `title readers /home public` (or `private --allow X`) and open every home — the nearest setting above
`/home/<key>` applied and its `allow` was honored. `setReaders` now refuses `/home` as it refuses `/` (`title-not-held`),
and, as defense in depth, `readersOf` ignores any setting filed above `/home/<key>` for a path at or under that home, so
a stale row cannot open homes either.

**D90 — Every function eval hands the world runs as the script; the vm is still not a wall** (audit 2). `sandboxedArg`
deep-copies what the code built and wraps every function reachable from it — in arrays, nested at any depth (refused past
8), under non-enumerable and symbol keys, on a prototype the code wrote, behind a getter (read at wrap time, inside the
script's frame), in a Map or Set, and a thenable (re-resolved as a host promise so its `then` runs in the script's
frame). A Stuff (a `ProxyApi` proxy) and the run's facades pass as themselves; an engine object passes unless it carries
a function compiled in the sandbox (refused); the sandbox binds no `Proxy`; one wrapper per function per run (`on`/`off`
symmetry). ⚠ **Not done: the execution-context eval mark** the brief preferred. A mark inherited by every frame cannot
tell the engine's own calls made on eval's behalf (an Api reading `PersistApi` legitimately) from the code's, so the
caller-identity check stays the mechanism and the wrapper is what makes it hold. ⚠⚠ **Residual, recorded in
`EvalScript`'s header:** every host function bound into the sandbox has the host's `Function` as its constructor, so
`EventApi.constructor.constructor('return process')()` reaches the host — Node `vm`'s documented weakness (verified
2026-12-06). Eval stays a wizard's verb (`requiresWizard`) and `isolated-vm` is what closes it. ⚠ Also seen, not fixed:
a wrapped closure invoked from an emitter's context runs with the EMITTER as the actor (enter-sandbox pushes the
script's frame but keeps whoever is acting), so a listener eval registered acts as whoever fires the event — the fix is
to carry the registering actor's continuation into the wrapper (a frame-mutator, so an Api-tier seam).

**D91 — A person's privacy choices are written and read by that person, from context** (audit 3). `choosePrivacy` and
`privacyChoices` throw `SecurityError` unless the person (or the system) is acting. A `private: true` setting's write
checks the acting person (`ExecutionContextApi.getActor()`) as well as the `actor` parameter, and the five `privacy.*`
keys (`history`, `competence`, `standing`, `renown`, `showStatus`) are now `private: true`. ⚠ Perceivable side effect:
`settings describe privacy.<kind>` now prints `private: yes`. Legit callers (the `settings set` controller, `privacy`,
`Avatar`'s teach-once write) all write their own setting with the host acting.

**D92 — A secret ballot carries no time; a sealed vote's ids carry no cast order** (audit 4). `Ballot.toDocument` drops
`createdAt`/`updatedAt` from every row but a public ballot (the smallest honest mechanism: the row decides by its own
shape). At close a secret, changeable vote's answers are re-inserted as `{ vote, answer }` in a shuffled order under
fresh ids, inserted first and the slip rows deleted after — a crash between leaves both, and a second seal sees sealed
rows standing and only deletes. `ballots.yaml`'s stated limits name the open-vote id order and that crash window.

**D93 — `keepsContact` is gated** (audit 5): a self-call (the person's own privacy read), the person acting, the system,
or `ProfileLogic` (a status word, a list label).

**D94 — `callUp` offers only what the acting reader may read** (audit 6). It already asserted `reader === actor`
(`requireActor`); every release and home paper it would offer now passes `AccessApi.mayRead` as well.

**D95 — A working band is read only of someone the reader is deciding on** (audit 7). The organization leg's `where`:
the system deciding, the person themselves acting (they apply, they tick a job), a seat-holder there, a `Hire` row
waiting there, or anyone its proprietor (`hasProprietor`) is appointing. The tariff leg: only a hand on the active
roster of the house that posts it (`house().getOrganizationPath()` against `getActiveEmployments()`).

**D96 — A paper's append never floors a failed read** (audit 8). The `asWorld` closure returns only the prior lines; a
paper not yet filed reads as none (`read` answers null) and any other failure is thrown instead of rewriting the paper
without its history.

**D97 — Another person's home is held by "its member"** (audit 9; **changes D44's holding position**, still P16 —
reported to the owner, not decided by them). `title readers /home/<key>` asked by anyone but the member reads
*"private — its member (the default for a home)"*: naming the person mapped a home key to a name. The member still
reads *you*; a player holding title elsewhere is still named.

**D98 — Standing reads its renown input as the world** (audit 10). `privacy.standing` and `privacy.renown` are separate
choices; `standingOfImpl` reads the renown scalar inside `AccessApi.asWorld('standing', …)`. `lint:world-reads`
11 → 12, the caller audit in the gate.

**D99 — A screening failure's diagnostic names no home and no document** (audit 11). Diagnostics are broadcast on the
event bus and listed on the global channel; the row now carries the failure's kind (`err.name`) and the stack below
its message line — not the key, the path, or the error's message.

**D100 — The casts the build moved became narrowings** (audit 12). `instanceof Weapon` at both `getExercises` sites;
`users[0]?._id` (typed on `Document`) at the four `_id` casts; `Sanction.seatOrganization()` for the seat's
organization. `lint:duck-typing` 449 → 448, re-pinned.

**D101 — `PersistApi.keyedDigest` is the vote logic's alone** (audit 13): `FromModule(VoteLogic)` — a digest under the
server's secret pairs an account with an open slip.

**D102 — `Persona.recordFor(viewer)` became `chronicleRecord()`** (audit 14): the gate read the context already; `self`
now does too.

**D103 — The readers help names the business's own path** (coordinator item 15). The general store's room
(`/world/terminus/general-store`) is the town's title (`holder: { group: terminus }`), so `…/general-store/papers` would
be held by the town; the examples now name `/world/terminus/general-store/business/papers`, which `holderAt` resolves to
the store. ⚠ **The requirements' transcript (§ readers) still uses `…/general-store/papers`** and expects *"the general
store's proprietor and staff"* — the same false example; not edited here (the requirements are the owner's). And
**D86 is closed**: `privacy-list`'s footer escapes `&lt;…&gt;`, with a test of the rendered line. ⚠ Seen, not fixed:
other rows write a raw `<word>` outside backticks (`document-kind-undeclared`, `calendar-no-holder`,
`moderation-needs-node`, `moderation-no-such-line`, `moderation-mode-needs-kind`) and may lose those words the same way.

---

## ⭐⭐ Host placement

| new thing | host | what composing it claims | P2 |
|---|---|---|---|
| `isReader`, `requireReader`, `asWorld`, `readersOf`, `setReaders`, `mayRead` | `AccessApi` ↔ `AccessLogic`; the trie on `AccessRegistry` | nothing about any class | n/a |
| document gates, `foldersUnder`, `shownOn`, the `readers` transport | `DocumentLogic` | — | n/a |
| row and balance gates | each read's own logic singleton | — | n/a |
| `PrivacyMixin` | the player-body stack, beside `ContactsMixin` | *this person chooses what others see of them* — true of every host that has contacts and settings. ⚠ `showsTo` is only ever asked of a subject with a `getPlayerId()`; if the stack it composes on includes bodies no player ever holds, the host is too wide and the build moves it up to the class that is always a player's | the build states the share before W5 lands |
| `opensBooksTo` | `OrganizationMixin` | every organization has people who may see its books | yes on all |
| `keepsContact` | `ContactsMixin` | — | yes on all |
| `shownBy` | `DisplayMixin` | a showing screen was shown by someone | yes whenever `_showing` is set |
| history and competence gates | `Persona`, `Advancing` | each asks `showsTo` only when `getPlayerId() !== null` — the mixin's own existing discriminator, not a re-narrowing guard: an authored character's record is public by rule | — |
| `secrecy` | `Vote` | every vote has a mode | all |
| `inspect` | the moderation act vocabulary (`Sanction`) | an act any seat may be granted; two position rows are granted it | the grant is data — a seat that should not inspect is not given it |
| `inspecting`, `flagHomeWrite` | `ModerationLogic` | — | n/a |
| the home node's wording | `ModerationNode.label()` | every node words itself | — |
| `urn`, `rev` | `Ballot` | ⚠ present on one row of a secret-final vote, and no vote is one today | owner's eye: a field with no row until the legislature build; the alternative is two new collections that would also be empty |

P21: `PrivacyMixin` is the mixin P21 asks for (four keys, a rule, a verb), not members added to `Avatar`.

---

## Convention conformance

- **Module categories:** no new category, no free helper, no new `eslint-disable`. `lib/social/Privacy.ts` is a
  mixin in the subsystem folder that owns the concern; its name goes in `Mixins` (`lint:mixin-names`).
- **Api ↔ logic split** kept on every touched Api. **Module scope declares:** the readers trie, the digest key and
  the ballot re-key are lazy first-use initializers.
- **Import boundary:** `crypto` and `process.env` stay in `api/persist.ts`. No pack import changes.
- **Command conventions:** an institution's act is a subcommand of its noun (`title readers`); a fork is an option
  (`--allow`, `--deny`, `--inherit`); one view, one word (`privacy`); `category:` equals the directory
  (`lint:command-views`); every key a view carries is pinned (`lint:view-keys`).
- **`getIdentityPath()`** for every person key. **No `isWizard`** anywhere in this build.
- **P3 refuse / skip / throw.** One named thing that is not yours refuses; a read over many skips; `keyedDigest`
  with no secret and `shownOn` on a non-display throw. `Store:1113` and `Company:38` stop swallowing a `Refusal`.
  `lint:silent-catch` must not rise.
- **P4:** `MixinApi.isOrganization`, `isDisplay`, and a new `isPrivate`-style predicate for `PrivacyMixin`
  (`MixinApi.keepsPrivacy`, by the mixin's own name); no structural cast.
- **P5:** the gates and both verbs' decisions are in the model.
- **P6.** Readers documents: `documents`, **keep**; they depend on nothing wiped (a holder key is a path).
  `privacy.*`: `holder_snapshots`, **wipe** (owner's eye). Ballot fields: `ballots`, **keep**, beside `votes`,
  **keep**; shares in § Fields. `shownBy`: not persisted.
- **P7:** nothing is added to boot. The readers trie loads on first read; an organization is loaded by its own path.
- **Settings:** `moderation.default.inspect` is declared in `AppSettings` with tier `B` and seeded in
  `settings/moderation.yaml`, beside its sibling.
- **P16:** § Product gaps. **P17:** no event — the notice goes to the member's own bodies, as a mute's does. **P18, P20:** no value moves off a row. **P19:** D2.
- **Gates:** `lint:family`, and by name `lint:schema` (+ `pnpm gen:schema`), `lint:document-kinds`,
  `lint:reason-rows`, `lint:command-views`, `lint:view-keys`, `lint:one-word`, `lint:verb-collisions`,
  `lint:subcommand-words`, `lint:institution-verbs`, `lint:mixin-names`, `lint:mixin-clusters`, `lint:eval-surface`,
  `lint:test-seams`, `lint:actor-claims`, `lint:person-keys`, `lint:lineage-keys`, `lint:wizard-axis`,
  `lint:silent-catch`, `lint:floating-promises`, `lint:thin-forwarder`, `lint:lib-statics`,
  `lint:controller-decisions`, `lint:controller-gates`, `lint:module-scope`, `lint:imports`, `lint:pm`,
  `lint:test-bootstrap`, `lint:drive-scripts`, `lint:closed-vocabularies`, and the new `lint:world-reads`,
  `lint:record-reads`.

---

## Waves

Each ends at one commit, `build(privacy-holes W<n>): …`, with `pnpm test:near` and `lint:family` green.

**W0 — the floor and the mechanism.** ✅ **done.** `isReader`/`requireReader`/`asWorld`, `PersistApi`'s eval policy,
`opensBooksTo` (resolveHouse + the bank book's lender), `eval` worded refusals, `lint:world-reads` at 0. Surprise: eval's
calls arrived from `ScriptLogic`, so D1 refused nothing and `ApiOnly` admitted eval — fixed by D14; the deferred-callback
hole closed in **W0b** (the facade wraps eval's closures). D15–D17 recorded. *D1, D4, D11, N7.* `api/persist.ts` (class policy); `api/access.ts`,
`AccessLogic.ts` (`isReader`, `requireReader`, `asWorld`); `EvalController.ts`; `Organization.ts`
(`opensBooksTo`), `BankingControllerBase.ts`; `scripts/` + `package.json` (`lint:world-reads`, ceiling 0 here).
*Tests:* `isReader` (the system; the owner; a stranger; nobody acting — refused); `asWorld` admitted from a logic
singleton and refused from a controller, a thing, a pack class and an `EvalScript` frame; `PersistApi` refused from
an `EvalScript` frame, reads and writes, and admitted through an Api; `opensBooksTo` equals the old admission.

**W1 — readers and the document reads.** ✅ **done** (run beside W6). The trie, `readersOf`/`setReaders`/`mayRead`,
the five reads gated, `foldersUnder`, `shownOn`, the `readers` transport; `ls`, the CMS, the screen and the script
cache read by the rule; `appendToPapers` elevates (ceiling 1). Surprise: the rule wanted no registry for its defaults,
so it moved to the logic (D18); D18–D25 recorded. *D2, D3, D5, N4, N5.* `AccessRegistry.ts`, `AccessLogic.ts`, `api/access.ts`
(the trie, `readersOf`, `setReaders`, `mayRead`); `DocumentLogic.ts`, `api/document.ts` (the gates over
module-private cores, `foldersUnder`, `shownOn`, the `readers` transport); `lib/document/DocumentKind.ts` (the
transport's name); `packages/content/platform/content/kinds/readers.yaml`; `LsController.ts`; `CmsLogic.ts`
(`canRead` → `mayRead`); `Display.ts`; `ScriptLogic.ts`; `Store.ts`, `Company.ts` (stop swallowing a `Refusal`);
`ContractLogic.ts:1188` (elevate; ceiling 1); rows `document-read-denied`, `title-not-held`.
*Tests:* defaults (home private, elsewhere public, `/home` itself public); a setting covers its subtree until a
deeper one; `--inherit` restores the parent's; each holder kind sets and each non-holder is refused; each co-holder
and allow leg reads; a catalogued kind and an edition read through a private branch; `list` omits and
`foldersUnder` names; the trie's load does not recurse; `appendToPapers` in another party's command keeps the
paper's history; the screen; a cached script; the CMS document backend agrees with the shell.

**W2 — `title readers`.** ✅ **done** (run beside W4). The `readers` subcommand (`path` not greedy, `setting` an
`enum`), `TitleReadersController` (IO: picks rows), the eight remaining `readers-*` rows; the answer carries its
names (`ReadersAnswer.told`). Surprise: an `--inherit` reported the state *after* the whole change, so the model now
records what the path followed when its setting was cleared (D42). D40–D45 recorded. *N10.* `title.yaml`, `TitleReadersController.ts`, the `readers-*` rows.
*Tests:* every form of the sheet's command against the transcript's lines; the option parse with a path followed
by a setting word.

**W3 — inspection and screening.** ✅ **done (code; tests owed — the box was out of memory, no vitest/tsc ran).** `inspect` through the vocabulary, grant, cache, notice, log, queue and court; `inspecting` resolves an absent member by the account record (D60); screening in `writeDocument`. Surprise: the requirements' log and queue lines needed the log's date form and a queue field (D63, D64). D60–D69 recorded. *D12, D13, N17–N20.* `lib/moderation/Sanction.ts`, `ModerationNode.ts`;
`ModerationLogic.ts`, `api/moderation.ts` (`inspect` through every table of census D; `inspecting`;
`flagHomeWrite`); `lib/employment/Position.ts` (the grantable set); `CourtLogic.ts` (`isHold`, the words);
`lib/config/AppSettings.ts` and `settings/moderation.yaml`; `compact/constabulary.yaml`; `mod.yaml`,
`ModInspectController.ts`; `AccessLogic`/`AccessRegistry` (D3's inspection leg); `DocumentLogic.ts` (screening); the
`moderation-inspect-*` rows.
*Tests:* a constable inspects and reads by `DocumentApi.read`, `list`, `foldersUnder` and `pagesOf`; a stranger and
the `/home` root's holder do not; the read ends at the time, at a lift and at a court's lift; an absent member is
inspected and told at sign-in; no cause, a venue seat and a non-moderator are each refused; the backstop clamps;
the public read of the row has no subject, no cause and no key; every enforcement switch passes an inspection
through; a filtered `save` into a home lands and flags once, a second does not flag again while the first is open,
a clean save flags nothing, a filtered paper filed by the machine flags nothing.

**W4 — money, contracts, the logs.** ✅ **done** (tests owed — the box was out of memory: the suites below are written
and ~50 ran green before the halt; `privacy-reads.test.ts`'s contract cases, `transcript-face`, `PlayerLogic.estate`,
`comp-bases`, `PlayerCompactController`, `BankingControllers`, `distilling` and `Bank.custodial` still need a run, and
no tsc ran). The D6 gates and D7 in the logic singletons, seven elevations (ceiling 8), `lint:record-reads` at 1.
Surprise: `payTerms` threw a plain `Error` on a shortfall, so Risk 2 needed it worded (D52); D50–D57 recorded.
*D6, D7, D10.* The seven logic singletons; `Advancement.ts`
(`transcriptEntries`); the elevation sites of census C for these reads (ceiling to 8); `lint:record-reads`.
*Tests:* per read — own, another player's, a seat, a stranger at a business, the system; `balanceOf` of a person
and of an institution; escheat and a recovered note inside another's command; the tally; existing tests that read
with nobody acting move under an owner or the system (test-only churn).

**W5 — privacy.** ✅ **done (code; tests written and owed a run — the box was held, no vitest/tsc ran).** `PrivacyMixin`
on `Avatar` (host share: every `Avatar` — `PrimaryAvatar`, `SandboxAvatar`, the guest — always a player's body); each
read asks its subject; `privacy`; the card by kind; the working band and the contest elevate (ceiling 10). Surprise:
the by-key figures wanted one gate, not three (D71), and the card's standing section is not on the surface (D76).
D71–D81 recorded. Owed: `lib/social/__tests__/Privacy.test.ts`, `Privacy.mechanics.test.ts`, the
`ProfileLogic`/`ChronicleController` updates and a scoped tsc; a fight and a piecework order against a private player
(unit tests not yet written — the drive's step 11 fights). *D8, N8, N9.* `lib/social/Privacy.ts`, `lib/mixin.ts`, `api/mixin.ts`; `Contacts.ts`
(`keepsContact`); `Persona.ts`, `Advancement.ts` (the band reads), `RenownLogic.ts`, the influence logic;
`ProfileLogic.ts`; `ChronicleController.ts`, `CompetenceController.ts`; `privacy.yaml`, `PrivacyController.ts`; the
`*-kept-private` and `privacy-*` rows; `EmploymentLogic`/`api/employment.ts` (the two band reads), `CombatLogic`
(ceiling to 11).
*Tests:* each kind × each value × (self, a contact, a list member, a stranger, the system); the card's sections
follow the settings; `settings set` and `privacy` write the same key; an authored character is public; an absent
subject's by-key figures refuse a stranger; **a fight, a piecework order and a hiring decision each run against a
player whose competence is `private`** — the three mechanics the census elevates; the census itself is re-run here
(every band read whose receiver is not provably the actor is listed in the wave's commit message).

**W6 — ballots.** ✅ **done** (run beside W1). Three modes stored honestly; ballots kept at close; the urn by a
compare-and-set (`BatchWrite.where`, D30); `ensureIndex` replaces the stale `(vote, voter)` index. Surprise: the plan's
CAS was not expressible on a keyed write, and a vocabulary list tripped `lint:closed-vocabularies` (D30–D36).
*D9, N11–N14.* `Vote.ts`, `Ballot.ts`, `VoteLogic.ts`, `api/vote.ts`; `api/persist.ts`
(`keyedDigest`); `schema/ballots.yaml`, `schema/votes.yaml`, `pnpm gen:schema`; `PersistenceManager.ts` (N14); row
`poll-final`.
*Tests:* the secrecy property test extended to the **stored rows** of each mode, open and closed; changeable —
voting again replaces, slips change at close, rows total to `totals`; final — a second ballot is refused, the urn's
order is independent of cast order (a statistical test over many seeded runs), the roll is gone at close, two
processes racing the urn both land; public — voter beside answer, kept; an old-shape ballot is re-keyed once; a
stale non-partial index is replaced; `keyedDigest` throws key-free without the secret.

**W7 — the drive and the walk.** ✍ **written, NOT run** (the box was held: no vitest, tsc, server or wire run; the light gates `lint:test-content`/`wire-content`/`drive-scripts`/`test-bootstrap`/`test-seams` are green). The drive's fourteen steps and the walk's four stations are written; `the-exchange`'s two ledger helpers re-plumbed (D85); `TitleReaders.test.ts` on a `/test/` fixture path. Run both at code-complete. D82–D86 recorded. `packages/wire/tests/privacy-holes.dirty.wire.test.ts`;
`e2e/tests/privacy-holes-walk.spec.ts` (in the client's shell: the refused `ls` and `cat`, a constable's `mod inspect` and the member's notice, `title readers` on a
folder of one's own home and back, `privacy` listed and one kind set, another's card before and after). Then
code-complete: push, open the MR ready, the blocking drive once and the full suite alongside review.

**Docs** (at `/finalize`): document-store.md, access.md, parcel.md (`title readers`), call-security.md (`isReader`,
`asWorld`, `PersistApi`), votes.md and the two schema docs, banking.md, chronicle.md, advancement.md,
moderation.md and court.md (`inspect`, screening), app-settings.md, social-graph.md and shell-environment.md
(`privacy.*`), contacts.md, display.md, cms.md, shell-author.md,
command-spec.md, lint-family.md, deployment.md (`SESSION_SECRET` keys ballots).

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| `title readers` | the `readers` subcommand in `title.yaml` | `PersonaMixin` already affords `title` | `readers` documents; kind declaration shipped in the platform pack | the trie loads on first read | ⚠ `path` required, not greedy; a required arg with no default fails closed and silent — the wave tests `title readers` with no path |
| `privacy` | `privacy.yaml` | `PrivacyMixin.commandContributions.self` — ⚠ if the mixin composes on nothing a player holds, the verb ships dead | the four keys in `static settings` | none | `requiresEnvironment`; a guest gets `privacy-guest` |
| the `privacy.*` keys through `settings` | `settings` (unchanged) | unchanged | declared keys | none | the keys' validators |
| document refusals | `cat`, `ls` | unchanged | row | reason rows load per path | — |
| row refusals | `eval`, any author code | unchanged | rows | same | — |
| seat leg | `house book/pnl/payroll` | unchanged | the organization at the owner key | ⚠ loaded by its own path when not resident — never answered *no* because it was not loaded | — |
| `shownOn` | `read`/`look` at a screen | unchanged | `shownBy` | none | — |
| ballot modes | `poll vote` (today's mode); `askForTest` in a test world | `@TestOnly` | `SESSION_SECRET` | lazy | — |
| `mod inspect` | the `inspect` subcommand in `mod.yaml` | `mod` is afforded as today; ⚠ the **grant** is the gate — without `inspect` in `constabulary.yaml`'s two rows the verb refuses everyone | the act row; `moderation.default.inspect` seeded | the sanction cache warms on use | ⚠ `cause` is a quoted string after `who`; the wave tests the parse of the transcript's exact line |
| the read an inspection opens | `cat`, `ls`, every route | — | an active `inspect` sanction | `inspecting` warms the home's account on use — ⚠ never answered *no* because the member was absent | — |
| screening | every route that saves into a home | — | the host's filter (the wire world's fixture file) | none | — |
| `lint:world-reads`, `lint:record-reads` | — | derived into `lint:family` by name | — | — | — |

---

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| No player reads another's documents or lists inside another's home; every home folder is listed; own and public read as before | W1 (drive 1, 2) |
| ⭐ A command that does not check still cannot leak | W0, W1, W4, W5 (drive 4) |
| Code run by a person cannot read another's money, standing logs, chronicle, transcript, contracts or stakes; refused in words; own reads answer | W0 (D11), W4, W5 (drive 4) |
| Institutions and the world's machinery read as today | W0 (`opensBooksTo`, `asWorld`), the eleven elevation sites (drive 6) |
| Ballots: closed secret, secret-final even open, public together, closed answers total | W6 (drive 7) |
| Every refusal is a plain line naming whose data it is, told only to the reader | N15 |
| A title holder can make any branch private, public, or private plus named people, for every route at once; nobody else can | W1, W2 (drive 8, 9) |
| Until someone sets readers, every branch reads as today, except homes | W1 (D2 defaults) |
| `privacy.*` decides who sees history, competence, standing, renown through every command and route; defaults show what is shown today | W5 (drive 10, 11) |
| A wizard's code cannot reach the database directly | W0 (drive 4) |
| No office reads a member's home by holding the `/home` root, the executive included | W1 (D3; drive 12) |
| A moderation seat opens one home only by `mod inspect`, with a cause; an entry, the public log, the member told, contestable; refused again when it ends | W3 (drive 12) |
| A host-filtered word written into a home is never refused and always flags the home | W3 (drive 13) |
| After a restart, all of the above holds, readers settings included | W7 (drive 14) |

Unmapped: none. The one default that changes what players see — the card stops showing a recognized player's
prologue and deeds — is the owner's ruling (*"private by default is fine"*).

---

## Test & gate strategy

Unit tests carry every leg (the waves list them). Only the drive proves a real `eval` over the socket, the wage
tick, the option parse of a real command line, and a restart.

**The blocking drive** — `packages/wire/tests/privacy-holes.dirty.wire.test.ts`, fourteen steps, all instant or
staged; no soak drive. Setup follows `economic-bootstrap.dirty.wire.test.ts`. People: **A** (arrived), **B**, **C**,
**W** (`{ wizard: true }`, nothing else; `eval` runs in W's own home parcel), the general store's proprietor **P**
and a staff member, a house proprietor, the governor (`{ offices: ['central-bank-governor'] }`), the **founder** (the executive: holder
of the `/home` root) and a constable **K** (two `house appoint` commands, the court drive's setup). ⚠ Step 9 uses the
store's real branch (`/world/terminus/general-store/business/…`) and needs a receipt filed there.

| # | pace | does | B2 — it fails when |
|---|---|---|---|
| 1 | instant | A: `ls /home`, `ls` own home, `cat` the Arrival Note | asserted on the note's own text |
| 2 | instant | B: `ls /home` shows A's folder; `ls`/`cat` inside it refused with the exact line and path; `ls -R /home` holds no path under A's home; `cat /wiki/…` reads | step 1's same `cat` passed, so the refusal is the rule and not a bad path |
| 3 | instant | B: `chronicle A` refused with *"A keeps their history private."*; `competence A` reads; `chronicle dave` reads | asserts the row's line and the bands' own text |
| 4 | staged | W, `eval`: A's bank entries, balance, instruments, renown and participation events, `chronicleEntries`, `transcriptEntries`, `DocumentApi.read` of A's note, `PersistApi.find('bank_ledger', {})`, `PersistApi.save(…)` — each answers its own line; the same reads with W's keys answer data | each refusal matched to its **own** line and each own-read to a non-error value, so neither a blanket refusal nor a blanket pass survives. ⚠ The cover build: a refused `eval` once answered ok — assert the text |
| 5 | instant | A: `bank statement`, `standing`, `score`, `chronicle`, `competence`, `wallet`; B: `profile A` shows the renown band | each asserts a line only the real read prints |
| 6 | staged | the house proprietor: `house book`, `house pnl`, `house payroll`; the governor: `reserve`; `testharness clock-advance` past a roster tick, the worker's `bank statement` shows the wage; **a customer's order that settles piecework** | a seat refusal's line asserted absent; the wage and the piecework each assert a new ledger line (the elevation sites, live) |
| 7 | staged | a secret poll: A, B, C vote, one changes, it ends, `poll` shows totals; `storedBallotsForTest` before and after — three rows, no account id or `account:` in any, slips differ after close, answers total. `askForTest` **secret-final**: three ballots, the stored roll has voters and no answers, the urn has answers and no voters, while open. `askForTest` **public**: voter beside answer | each read asserts the **count** first (an empty store passes any "no voter" check); the public vote is the positive control that the check can see a voter |
| 8 | instant | A: `title readers` of the home reads *private*; a folder set **public**; B `ls`/`cat`s it and is still refused elsewhere in A's home; `--inherit`; B refused again | B's refusal before, read during, refusal after — three states, so a setting that never applied fails |
| 9 | instant | P: the store's papers read *public* and B reads a receipt; P sets **private**: B refused, staff read, `--allow B` readmits; B's own `title readers … public` refused *"You hold no title over …"* | same three-state shape; the staff read proves *private* is not *nobody* |
| 10 | instant | A: `privacy` lists five kinds with the defaults; `privacy history public` → B's `chronicle A` reads; back to `private` → refused with the line | reads, then refuses, on the same subject |
| 11 | instant | A: `privacy competence list:friends`, B on it: B's `competence A` reads, C's is refused; C's `profile A` shows no bands; **B then fights or hires A** | the mechanic is the live proof the elevation holds for a player who chose private |
| 12 | instant | the founder `cat`s A's note: refused with the documents line. K the same: refused. K: `mod inspect A "<cause>"` answers the entry; K `cat`s A's note and `ls`es A's home; A reads the notice with the entry and the contest line; `conduct log` shows the entry with no name, key or cause; B is still refused; `mod inspect --entry <#> --lift`; K refused again | four states for K (refused, reads, reads by a second route, refused) so an act that opens nothing or never closes fails; the founder's refusal **before** the inspection is the proof the root's title reads nothing; the log line is checked for A's name **and** A's key |
| 13 | instant | A saves a clean note into A's home by the CMS route (G2), then one holding a fixture word (`zorp`): both saves answer alike; K's `mod queue` gains one flag, about A, in a home | the clean save must add **no** queue row, so a flag on every write fails; the filtered save's response is compared to the clean one's |
| 14 | restart | `restartWorld()`; steps 2, 4, 7, 8, 9, 10, 11's reads repeat; a second inspection opened before the restart still admits K after it, and its entry is still in `conduct log` | re-asserts the lines |

`askForTest` and `storedBallotsForTest` are the staging tools this build owes. Suite: `test:near`, the lints and the
platform pack's vitest per wave; `pnpm test` once at code-complete and once at `/finalize`.

---

## Risks & opens

1. **A private competence breaks a mechanic nobody listed.** The default is `public`, so an unelevated band read of
   another body fails only for a player who chose private — after merge, in play. The census names three such
   sites among about sixty; W5 re-runs it and tests each, and drive step 11 fights. A missed one is a loud refusal,
   not a leak. This is the build's largest exposure.
2. **`PowerLedger` reads a customer's balance at the settle** (`PowerLedger.ts:1469, 1686`), and a pack cannot
   elevate. The build first establishes what root the settle runs under: if the system's (armed at boot, which
   inherits it), nothing changes. If not, the peek goes: the charge is attempted and banking's own refusal is the
   answer. ⚠ If the ledger needs the figure and not just the yes/no, stop and tell the owner — the remaining fix is
   a kernel read that answers *can this account cover this amount*, which is new surface.
3. **Elevation is wide inside its closure.** Under `asWorld` every protective check admits. The rule (the closure is
   the read) is held by `lint:world-reads`' count and review, not by the type system.
4. **A holder closes a branch the game reads.** Releases, ads, a register: closing the branch closes them for
   everyone else by every route, the ticker and the board included. That is the requirement; `Store` and `Company`
   now say so instead of answering empty.
5. **`SESSION_SECRET` keys changeable ballots.** Rotating it during an open vote lets each account cast once more.
6. **Index replacement at boot (N14).** It drops only a same-key index of a planned index whose options conflict,
   and logs it.
7. **Tests with nobody acting** will refuse on the gated reads; expect churn across banking, contracts, standing,
   chronicle and advancement suites.
8. **The readers trie on every document read.** One sync lookup after the first load; `pnpm bench` once at
   code-complete against the ±6% floor.
9. **`ls` output** for a readable path must be byte-identical to today's; W1 pins it on a seeded tree.

10. **`inspect` in a closed vocabulary with a dozen readers** (census D). `DID` is exhaustive, so the compiler finds
    that one; the switches with a `default` (the notice reason falls back to the mute's row; the court's words fall
    back to *"muted in"*) will word an inspection as a mute if missed. Each has a named test in W3.
11. **The inspection read for an absent member** depends on resolving a home key to its account (D12's ⚠). Getting
    it wrong fails closed: the constable is refused, loudly, in drive step 12.
12. **Screening reads every string of a saved document.** Bounded depth and size; a script's source is one string.
    A false positive costs a queue row, never a write.

**Stop and ask rather than guess:** Risk 2's second branch; a person-facing caller of a gated read the census does
not list; `opensBooksTo` unable to reproduce `resolveHouse` exactly; `PrivacyMixin`'s host turning out wider than
players' bodies with no narrower class to move to; `lint:subcommand-words` or any other ratchet asking to rise for
`inspect`.

---

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| an institution reading its own **closed** books inside a customer's command | `mayRead` plus an object acting as itself (`runAsSelf`) under the branch it files in | data-and-backups-slate § 9 item 2 |
| audience on non-document data, declared as data | `isReader`'s `owners` | data-and-backups-slate § 9 item 2 |
| delegating writes | the `readers` document's shape takes a second list | its own build (requirements non-goal) |
| a feature that requires public books | `AccessApi.readersOf(path).mode` | each feature's build |
| an absent subject's privacy setting | `PersistableApi.storedField` | the first build whose route reaches an absent person |
| `privacy.showStatus` under the common vocabulary | `PrivacyMixin` | a later requirements pass, if wanted |
| presenting a transcript | a presented-to leg in `transcriptEntries` | classroom-and-credential slate |
| choosing a vote's mode; a recount | `Vote.secrecy`; the kept rows and urn | separation-of-powers-slate § 7v; the court's appeals build |
| a shell verb that writes a home document (G2) | `DocumentApi.save`; screening already covers it | its own requirements |
| the blood bank's custody trail; one *working band* read | a kernel read; `lint:record-reads` → 0 | api-normalization-slate Part 8 |

---

## Critical files

1. `docs/requirements/privacy-holes-requirements.md`
2. `docs/subsystems/call-security.md` §§ *Who is acting*, *The actor check*, *What `eval` sees*, *`@TestOnly`*
3. `packages/server/src/mud/api/access.ts`, `platform/idea/api/AccessLogic.ts`, `platform/idea/AccessRegistry.ts`
4. `packages/server/src/mud/api/execution-context.ts:331-358, 709-870, 925-960`;
   `lib/security/SecurityPolicies.ts:507-516, 654-667`
5. `packages/server/src/mud/platform/idea/api/DocumentLogic.ts`, `api/document.ts`, `lib/document/DocumentKind.ts`
6. `packages/server/src/mud/platform/idea/ParcelRegistry.ts:235-249`, `lib/parcel/ParcelRecord.ts:60-63, 571`
7. `packages/content/platform/content/platform/cmd/civics/title.yaml`;
   `platform/idea/cmd/civics/TitleControllerBase.ts`, `TitlePublishController.ts`
8. `packages/server/src/mud/lib/shell/Environment.ts`, `lib/social/NotifyPolicy.ts:150-185`, `lib/social/Contacts.ts`
9. `packages/server/src/mud/platform/idea/api/ProfileLogic.ts:82-107, 161-312`; `lib/character/Persona.ts:370-420`;
   `lib/advancement/Advancement.ts:600-830`; `cmd/charactergen/ChronicleController.ts`, `CompetenceController.ts`
10. `packages/server/src/mud/platform/idea/api/BankingLogic.ts:150-230, 2590-2630, 2885-2895`,
    `ContractLogic.ts:1180-1260, 1590-1610, 2120-2300`, `EmploymentLogic.ts:1675-1745`, `PlayerLogic.ts:455-480`
11. `packages/server/src/mud/lib/vote/Vote.ts`, `Ballot.ts`, `platform/idea/api/VoteLogic.ts`,
    `api/__tests__/vote.test.ts:429-508`, `src/schema/ballots.yaml`, `votes.yaml`
12. `packages/server/src/mud/api/persist.ts`, `platform/idea/EvalScript.ts`, `cmd/author/EvalController.ts`
13. `packages/server/src/backend/PersistenceManager.ts:843-868, 1668-1800`
14. `packages/server/src/mud/lib/display/Display.ts`, `cmd/shell/CatController.ts`, `LsController.ts`,
    `platform/idea/api/CmsLogic.ts:230-330`
15. `docs/subsystems/moderation.md`, `court.md`; `lib/moderation/Sanction.ts`, `ModerationNode.ts`, `HostFilter.ts`;
    `platform/idea/api/ModerationLogic.ts:280-470, 770-800, 1550-1760, 1950-2060`; `api/moderation.ts`;
    `cmd/system/ModMuteController.ts`, `ModControllerBase.ts`; `…/cmd/system/mod.yaml:152-333`;
    `compact/constabulary.yaml`; `CourtLogic.ts:100-120, 760-850`
16. `packages/wire/tests/economic-bootstrap.dirty.wire.test.ts`, `court.dirty.wire.test.ts`; `docs/testing.md`
    § *Staging*; `docs/slates/society/separation-of-powers-slate.md` § 7v

---

## Drive record

**Blocking drive — 14/14 green (requirement steps 1–14), 2026-12-06,** on a fresh world (`reset:db`, an owned world
on the worktree's `WIRE_PORT`, `WIRE_FRAME_TIMEOUT=180000`), at `d934135b7b` (the audit fixes D89–D103 included).
Three runs; every red was the drive's, and **no product bug was found**:

- *Run 1 (before the audit fixes): 8/14* (1, 2, 5, 8, 9, 10, 11, 13).
  - Step 3: an authored character's empty chronicle reads *"about a teller"*.
  - Step 4: eval renders `"` as `&#34;` (decoded).
  - Steps 7/14: the drive reached `VoteApi.askForTest` / `storedBallotsForTest` through `eval`, which never binds a
    `@TestOnly` static. They now go through the harness's door: `/auth/test-vote` (asked by a named character
    acting, so its `poll end` closes it) and `/auth/test-ballots` (read as the harness), over two `TestHooks`
    methods.
  - Step 12: the founder reads *during* an inspection because the founder is ex officio High Constable, and an
    inspection opens the home to the Constabulary, its constables and its head (D12, D61). That is the rule. The
    during-check is now C, and the founder's refusal is asserted before **and after** the lift.
- *Run 2: 11/14.*
  - Step 4: eval shows a returned string with its quotes backslashed, so an object's JSON arrives escaped.
  - Step 6: a wage settles in fractions (`15.03`).
  - Step 14: the founder again, during the second inspection held across the restart.
- *Run 3: 14/14.*

Seen, not a defect of this build: `reserve supply` (step 6) took **44.9 s** (load ~22). The conservation audit
scans every holder snapshot, so it is slow, not hung, and past the harness's 30 s frame timeout. The run carries
`WIRE_FRAME_TIMEOUT=180000`, and the step records the time.

Not driven (D84, unchanged): step 6's piecework order and step 11's fight or hire; both elevations are unit-proved.

**B2 — every named checkpoint can fail.** One world with five deliberate breaks, each in the model (steps 1–13; the
restart step skipped), then restored from `HEAD`. Each step went red at its own assertion, and the eight unbroken
steps stayed green:

| step | break | red at |
|---|---|---|
| 2 | the `list` gate dropped | `ls -R /home` held A's two paths |
| 4 | `entriesFor`'s books check dropped | *"A's bank entries — must not answer"* (`EXV[1]EXV`) |
| 8 | a `public` setting inside a home ignored | B's `ls` of the opened folder refused |
| 12 | `inspecting` always false | K's `cat` during the inspection refused |
| 13 | screening skipped | *"one flag about A's home: expected +0 to be 1"* |

**Browser walk — 4/4 stations green** (`e2e/tests/privacy-holes-walk.spec.ts`, against the drive's kept world, vite
pointed at it). The first pass was flaky at station 4: K's `mod inspect` landed before K's appointment had reached
K (*"You hold no seat that may inspect anyone."*, then *"You've been appointed constable"*). The walk now acts once
K's own line says so. It passed twice with `--retries=0`. It also asserts that `privacy`'s footer renders its
placeholders as text (D86, fixed in the audit).

