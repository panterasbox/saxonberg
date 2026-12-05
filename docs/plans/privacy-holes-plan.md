# Privacy holes — implementation plan (revision 2)

Moves each promised audience for a person's data from the command that shows it to the read that returns it, so every
route (a command, `cat`/`ls`, a wizard's `eval`, a pack's code) gets the same answer; makes a path's readers a title
holder's setting; makes what others see about a person that person's `privacy.*` settings; and stores each ballot
secrecy mode honestly. Executes [privacy-holes-requirements](../requirements/privacy-holes-requirements.md) as reopened
2026-12-05. **Kind:** refactor/sweep (security). **Lead end:** kernel, platform pack only.

**Revision 2 replaces revision 1 (`096d271f76`) in three places.** (1) The documents rule is no longer hard-coded
homes: it is the `title readers` setting, with the home rule as its default. (2) The stack-frame "logic tier" leg is
gone; the few engine reads of another person's data inside someone else's command are **explicitly elevated** and
counted by a ratchet lint (the owner's ruling: security lives in the low-level code, not in convention). (3) One
ballot design became three modes. Revision 1's G1 and G2 are answered by the requirements; G3 and G5 are engineering
consequences here (§ Reason rows; census B).

The rulings this plan is built on (owner, 2026-12-05), quoted:

1. ⭐⭐ *"these checks need to be in the low level code, not the command controllers … you can't rely on controllers
   for security."*
2. The reader is the call's own context, never a parameter. The world's machinery reads as the world.
3. *"we need a mechanism for people to configure permissions across their entire branch of the tree however they see
   fit."* Defaults: homes private, every other titled branch public.
4. *"I don't know why this isn't just a series of player settings."* — `privacy.*`, keyed by the data.
5. *"we need to support both secret and public balloting."* Three modes, each stored honestly.
6. Wizards get no read exemption. Raw persistence is closed to `eval`, reads and writes.

---

## ⛔ Product gaps — for the owner, before `/build`

Things a person perceives that the requirements' surface does not settle. **None is decided here.** Each has a
holding position so the rest of the plan is complete.

- **G1. `score A` does not exist.** Drive steps 5 and 11 read another player's card with `score A`. `score` takes no
  argument (`score.yaml` has no args; `ScoreController.subject()` is the viewer); another person's card is `profile
  <player>`. The command sheet does not add an argument to `score`. *Holding position:* the drive uses `profile A`.
- **G2. Which line refuses `chronicle A` and `competence A`.** Step 3 says *"refused as before"* (today: *"…'s story
  is theirs to tell."* / *"What … can do is theirs to show you."*, inline strings). Step 10 and the transcript say
  *"A keeps their history private."* / *"Wren keeps their competence private."* One refusal cannot have both.
  *Holding position:* the transcript's lines, as rows; the inline strings retire. ⚠ And step 3's `competence A`
  **reads** under the stated default (`privacy.competence` is public), so it is not refused at all.
- **G3. Lines the transcript does not give.** Listed with the row each needs, wording left blank in § Reason rows:
  `title readers --deny` (confirmation); setting **private** on a home and on a group's branch (the transcript words
  only a business); showing a private path that has allowed readers; `--allow` on a public path; a `<who>` that
  names nobody; `privacy <kind> contacts` and `privacy <kind> private` (confirmations); a list name the player does
  not have; a guest's `privacy`; a second ballot on a **secret, final** vote (unreachable by a player this build).
  *Holding position:* each mirrors the nearest transcript line's template and is marked ⚠ in the table.
- **G4. `privacy status`.** The sheet lists `status` among the kinds with values `public|contacts|private|list:<name>`;
  the shipped key takes `anyone|contacts+` and its description says *"never a way to vanish"*. *Holding position:*
  `status` passes its value to `privacy.showStatus` unchanged, so only `anyone` and `contacts+` are accepted there.
- **G5. Where a changeable vote's limit is "stated".** The requirements say the host-could-learn limit of a secret,
  changeable vote *"is stated"*; § 7v says *"stated wherever one is opened"*. `poll ask` prints nothing about it today
  and the transcript says votes are unchanged for players. *Holding position:* stated in votes.md and the schema doc
  only; no new line.
- **G6. Who `--allow` can name.** *"a person or a group"*. A person can be named only while in the world (no offline
  name lookup exists; `title transfer` has the same limit). A group can be a **managed** group by name; a player's own
  contact list cannot work, because a contact list answers membership only to its owner. *Holding position:* online
  people and managed groups.
- **G7. "A group's managers".** Group roles are `owner`, `admin`, `member`; there is no *manager*. *Holding position:*
  `owner` and `admin` set readers (the roles `group add` already requires).

**For the owner's eye — consequences of the requirements as written, not gaps:**

- **The executive holds `/home`.** The platform pack claims the `/home` extent for `/compact/executive`, and title
  wins over the self-home rule. *"A home defaults to private: its member, and anyone holding title over it"* therefore
  admits the executive's staff to every home's documents. That is the CMS's behavior today; this plan keeps it (D3).
- **A business's branch is the business's, not the ground's.** The general store's ground is titled to the group
  `terminus`; its papers live under the Business's own path (`/world/terminus/general-store/business/…`, not the
  transcript's `…/general-store/papers`). For readers, an organization's own path is its branch and its proprietor is
  its holder (D2) — the `canWriteVenueRecord` precedent. Otherwise only the town's group could close the store's books.
- **`privacy.*` and contact lists live in `holder_snapshots`, which the nightly wipe empties** — as every player
  setting does. A choice survives a restart and not the wipe; `privacy.competence` falls back to *public*.
- **Private does not hide a catalogued kind** (a recipe, an emote): its service serves it to everyone's game (D3).
- **Institution balances stay readable by code** (a business's, the treasury's, an escrow's). Only a *person's*
  balance is closed (D7); every payment and affordability check reads an institution's.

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

No new Api, class, hook, collection, event or broadcast. One new mixin, one new document kind.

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
| `voter` | `Ballot` | present on a public vote's ballots and an open secret-final vote's roll |
| `slip` | `Ballot` | present on a secret-changeable vote's ballots |
| `answer` | `Ballot` | absent on a roll row and an urn row |
| `urn`, `rev` | `Ballot` | present on **one** row per secret-final vote — none today (P6, § Conformance) |

**Retired:** `Vote.secret`; the deletion of ballots at close; *"Secrecy is the projection's, not the row's"*
(`Ballot.ts`, `schema/ballots.yaml`, votes.md); `CmsLogic.canRead`; `ProfileLogic.contactEntryFor`;
`Persona.recordFor`'s `'their-own'` refusal and `ChronicleRefusal`'s reason; the inline refusals in
`ChronicleController` and `CompetenceController`; `resolveHouse`'s disjunction; *"(ungated read)"* on
`chronicleEntries`.

**The command layer**

| command (the sheet) | view | controller | args / options |
|---|---|---|---|
| `title readers <path> [private\|public] [--allow <who>] [--deny <who>] [--inherit]` | a `readers` subcommand in `…/cmd/civics/title.yaml` | `platform/idea/cmd/civics/TitleReadersController.ts` on `TitleControllerBase` | `path` (string, required); `setting` (string, optional, `private`\|`public`); options `allow` (string), `deny` (string), `inherit` (boolean) |
| `privacy` · `privacy <kind> <value>` | `…/cmd/shell/privacy.yaml`, `category: shell` (beside `settings`) | `platform/idea/cmd/shell/PrivacyController.ts` | `kind` (string, optional), `value` (string, optional); validator `requiresEnvironment` |
| `ls` | unchanged | `LsController`: folders from `foldersUnder`; the listing is asked before anything is told | — |
| `eval` | unchanged | `EvalController`: a caught `Refusal` is told as its row's line | — |
| `chronicle`, `competence`, `profile`, `score` | unchanged | each renders the subject's answer; the inline player refusals go | — |
| `house …` | unchanged | `resolveHouse` asks `opensBooksTo` | — |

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

`packages/content/platform/content/reasons/`. **✔** = the requirements' transcript, verbatim. **⚠** = G3: the row is
needed, the wording is the owner's (shown is the nearest transcript line's template).

| row | `says` | |
|---|---|---|
| `document-read-denied` | `You hold no title over {{ path }}, and it is not public.` | ✔ |
| `title-not-held` | `You hold no title over {{ path }}.` | ✔ |
| `accounts-not-yours` | `You may read only your own accounts.` — also contracts and instruments (the requirements: *the same refusal shape*) | ✔ |
| `standing-not-yours` | `You may read only your own standing.` — also stakes | ✔ |
| `history-not-yours` | `You may read only your own history.` — transcript **rows** | ✔ |
| `history-kept-private` | `{{ subject }} keeps their history private.` | ✔ |
| `competence-kept-private` | `{{ subject }} keeps their competence private.` | ✔ |
| `standing-kept-private`, `renown-kept-private` | same template | ⚠ |
| `readers-shown` (three forms: default, set here, inherited) | `Readers of {{ path }}: …` | ✔ for the three shown; ⚠ with an allow list |
| `readers-set-public`, `readers-set-private` (business), `readers-inherit`, `readers-allowed` | the transcript's four lines | ✔ |
| `readers-set-private` for a home, for a group | — | ⚠ |
| `readers-denied`, `readers-allow-on-public`, `readers-nobody-named` | — | ⚠ |
| `privacy-list` (header, five rows, footer), `privacy-set-list`, `privacy-set-public` | the transcript's lines | ✔ |
| `privacy-set-contacts`, `privacy-set-private`, `privacy-no-such-list`, `privacy-guest` | — | ⚠ |
| `poll-final` | — | ⚠ (unreachable by a player this build) |

No refusal names the other person's data.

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

**Elevation sites: 11** (`appendToPapers`; `operatingAccountOfImpl`; `completedTermsOf`; `recoverNoteImpl`;
`escheat`; `compactLockOf`; the conviction tally; the combat band read; the tariff's hand; the applicant's band; the
test harness). That is `lint:world-reads`' opening ceiling; the build corrects it to what it lands and says why.

**The drive touches each changed consumer** (§ Test strategy). Those with no drive step get a named unit test: the
screen, `appendToPapers`, escheat, the conviction tally, a fight against a player whose competence is private, a
piecework order filled by one.

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** `requireActor` (N1). `canAtPath` and `subjectIsOwnerMember` (the co-holder legs of
  D3 reuse them). The berth roll (N4). `privacy.showStatus` and `statusForViewer` (N8's precedent). `ParcelRegistry`'s
  warmed trie (N3's index). `ensureTextIndex` (N14). The `@TestOnly` seams (N13).
- **C2 — unifying, or adding a head.** *Deleted in this build:* `CmsLogic.canRead` (→ `mayRead`); `contactEntryFor`
  (→ `keepsContact`); `resolveHouse`'s disjunction (→ `opensBooksTo`); `Vote.secret` (→ `secrecy`); the inline
  chronicle and competence refusals and `recordFor`'s player branch (→ `showsTo`). *Survivors:* (1)
  `privacy.showStatus` stays on `NotifyPolicyMixin` with its own two values and its reader `statusForViewer` — the
  requirements keep its shipped values; it folds into `PrivacyMixin` when its vocabulary is reconciled (G4). (2) The
  CMS's **content** (template) backend keeps a per-path rule the document backend no longer has — templates are not
  this build's subject.
- **C3 — generic names.** None introduced.
- **C4 — look-alikes.** `isReader` / `requireActor`; `mayRead` / `mayWrite`; `PrivacyMixin` / `NotifyPolicyMixin`
  (both hold a `privacy.*` key until G4); `asWorld` / `asAuthorityQuery`. All intended except the third.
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
- **Who may set:** the member; an organization's proprietor (`hasProprietor`); a group's `owner` or `admin` (G7);
  and, for a home, whoever `canAtPath` admits (the requirements' *"anyone holding title over it"*). Else
  `Refusal('title-not-held', { path })`. No wizard leg.
- `--allow` stores an identity path or a managed `GroupRef`; `--deny` removes the stored entry whose name answers
  the word (the `Group.memberByName` precedent, so an absent person can be removed); `--inherit` deletes the
  document.

**D3 — Who reads a private path** (`mayRead`, the one rule for every document read). In order: the system; the
holder (the member whose home it is; an organization's people — `opensBooksTo`; a group's members —
`GroupApi.isMember`; a player owner); an `allow` entry (the actor's identity path, or membership of a listed group);
for a home, `canAtPath(actor, 'read', path)`. Else refused. A **public** path admits everyone, with no async work —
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
  `setSetting`, so it and `settings set privacy.history public` are one write. `status` maps to `privacy.showStatus`
  (G4).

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

---

## ⭐⭐ Host placement

| new thing | host | what composing it claims | P2 |
|---|---|---|---|
| `isReader`, `requireReader`, `asWorld`, `readersOf`, `setReaders`, `mayRead` | `AccessApi` ↔ `AccessLogic`; the trie on `AccessRegistry` | nothing about any class | n/a |
| document gates, `foldersUnder`, `shownOn`, the `readers` transport | `DocumentLogic` | — | n/a |
| row and balance gates | each read's own logic singleton | — | n/a |
| `PrivacyMixin` | the player-body stack, beside `ContactsMixin` | *this person chooses what others see of them* — true of every host that has contacts and settings. ⚠ `showsTo` is only ever asked of a subject with a `getPlayerId()`; if the stack it composes on includes bodies no player ever holds, the host is too wide and the build moves it up to the class that is always a player's | the build states the share before W4 lands |
| `opensBooksTo` | `OrganizationMixin` | every organization has people who may see its books | yes on all |
| `keepsContact` | `ContactsMixin` | — | yes on all |
| `shownBy` | `DisplayMixin` | a showing screen was shown by someone | yes whenever `_showing` is set |
| history and competence gates | `Persona`, `Advancing` | each asks `showsTo` only when `getPlayerId() !== null` — the mixin's own existing discriminator, not a re-narrowing guard: an authored character's record is public by rule | — |
| `secrecy` | `Vote` | every vote has a mode | all |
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
- **P16:** § Product gaps. **P17:** no event. **P18, P20:** no value moves off a row. **P19:** D2.
- **Gates:** `lint:family`, and by name `lint:schema` (+ `pnpm gen:schema`), `lint:document-kinds`,
  `lint:reason-rows`, `lint:command-views`, `lint:view-keys`, `lint:one-word`, `lint:verb-collisions`,
  `lint:subcommand-words`, `lint:institution-verbs`, `lint:mixin-names`, `lint:mixin-clusters`, `lint:eval-surface`,
  `lint:test-seams`, `lint:actor-claims`, `lint:person-keys`, `lint:lineage-keys`, `lint:wizard-axis`,
  `lint:silent-catch`, `lint:floating-promises`, `lint:thin-forwarder`, `lint:lib-statics`,
  `lint:controller-decisions`, `lint:controller-gates`, `lint:module-scope`, `lint:imports`, `lint:pm`,
  `lint:test-bootstrap`, `lint:drive-scripts`, and the new `lint:world-reads`, `lint:record-reads`.

---

## Waves

Each ends at one commit, `build(privacy-holes W<n>): …`, with `pnpm test:near` and `lint:family` green.

**W0 — the floor and the mechanism.** *D1, D4, D11, N7.* `api/persist.ts` (class policy); `api/access.ts`,
`AccessLogic.ts` (`isReader`, `requireReader`, `asWorld`); `EvalController.ts`; `Organization.ts`
(`opensBooksTo`), `BankingControllerBase.ts`; `scripts/` + `package.json` (`lint:world-reads`, ceiling 0 here).
*Tests:* `isReader` (the system; the owner; a stranger; nobody acting — refused); `asWorld` admitted from a logic
singleton and refused from a controller, a thing, a pack class and an `EvalScript` frame; `PersistApi` refused from
an `EvalScript` frame, reads and writes, and admitted through an Api; `opensBooksTo` equals the old admission.

**W1 — readers and the document reads.** *D2, D3, D5, N4, N5.* `AccessRegistry.ts`, `AccessLogic.ts`, `api/access.ts`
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

**W2 — `title readers`.** *N10.* `title.yaml`, `TitleReadersController.ts`, the `readers-*` rows.
*Tests:* every form of the sheet's command against the transcript's lines; the option parse with a path followed
by a setting word.

**W3 — money, contracts, the logs.** *D6, D7, D10.* The seven logic singletons; `Advancement.ts`
(`transcriptEntries`); the elevation sites of census C for these reads (ceiling to 8); `lint:record-reads`.
*Tests:* per read — own, another player's, a seat, a stranger at a business, the system; `balanceOf` of a person
and of an institution; escheat and a recovered note inside another's command; the tally; existing tests that read
with nobody acting move under an owner or the system (test-only churn).

**W4 — privacy.** *D8, N8, N9.* `lib/social/Privacy.ts`, `lib/mixin.ts`, `api/mixin.ts`; `Contacts.ts`
(`keepsContact`); `Persona.ts`, `Advancement.ts` (the band reads), `RenownLogic.ts`, the influence logic;
`ProfileLogic.ts`; `ChronicleController.ts`, `CompetenceController.ts`; `privacy.yaml`, `PrivacyController.ts`; the
`*-kept-private` and `privacy-*` rows; `EmploymentLogic`/`api/employment.ts` (the two band reads), `CombatLogic`
(ceiling to 11).
*Tests:* each kind × each value × (self, a contact, a list member, a stranger, the system); the card's sections
follow the settings; `settings set` and `privacy` write the same key; an authored character is public; an absent
subject's by-key figures refuse a stranger; **a fight, a piecework order and a hiring decision each run against a
player whose competence is `private`** — the three mechanics the census elevates; the census itself is re-run here
(every band read whose receiver is not provably the actor is listed in the wave's commit message).

**W5 — ballots.** *D9, N11–N14.* `Vote.ts`, `Ballot.ts`, `VoteLogic.ts`, `api/vote.ts`; `api/persist.ts`
(`keyedDigest`); `schema/ballots.yaml`, `schema/votes.yaml`, `pnpm gen:schema`; `PersistenceManager.ts` (N14); row
`poll-final`.
*Tests:* the secrecy property test extended to the **stored rows** of each mode, open and closed; changeable —
voting again replaces, slips change at close, rows total to `totals`; final — a second ballot is refused, the urn's
order is independent of cast order (a statistical test over many seeded runs), the roll is gone at close, two
processes racing the urn both land; public — voter beside answer, kept; an old-shape ballot is re-keyed once; a
stale non-partial index is replaced; `keyedDigest` throws key-free without the secret.

**W6 — the drive and the walk.** `packages/wire/tests/privacy-holes.dirty.wire.test.ts`;
`e2e/tests/privacy-holes-walk.spec.ts` (in the client's shell: the refused `ls` and `cat`, `title readers` on a
folder of one's own home and back, `privacy` listed and one kind set, another's card before and after). Then
code-complete: push, open the MR ready, the blocking drive once and the full suite alongside review.

**Docs** (at `/finalize`): document-store.md, access.md, parcel.md (`title readers`), call-security.md (`isReader`,
`asWorld`, `PersistApi`), votes.md and the two schema docs, banking.md, chronicle.md, advancement.md,
social-graph.md and shell-environment.md (`privacy.*`), contacts.md, display.md, cms.md, shell-author.md,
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
| `lint:world-reads`, `lint:record-reads` | — | derived into `lint:family` by name | — | — | — |

---

## Acceptance-criteria coverage

| criterion | waves |
|---|---|
| No player reads another's documents or lists inside another's home; every home folder is listed; own and public read as before | W1 (drive 1, 2) |
| ⭐ A command that does not check still cannot leak | W0, W1, W3, W4 (drive 4) |
| Code run by a person cannot read another's money, standing logs, chronicle, transcript, contracts or stakes; refused in words; own reads answer | W0 (D11), W3, W4 (drive 4) |
| Institutions and the world's machinery read as today | W0 (`opensBooksTo`, `asWorld`), the eleven elevation sites (drive 6) |
| Ballots: closed secret, secret-final even open, public together, closed answers total | W5 (drive 7) |
| Every refusal is a plain line naming whose data it is, told only to the reader | N15 |
| A title holder can make any branch private, public, or private plus named people, for every route at once; nobody else can | W1, W2 (drive 8, 9) |
| Until someone sets readers, every branch reads as today, except homes | W1 (D2 defaults) |
| `privacy.*` decides who sees history, competence, standing, renown through every command and route; defaults show what is shown today | W4 (drive 10, 11) |
| A wizard's code cannot reach the database directly | W0 (drive 4) |
| After a restart, all of the above holds, readers settings included | W6 (drive 12) |

Unmapped: none. ⚠ *"The defaults show exactly what is shown today"* has one known difference: today the card shows a
recognized **player's** prologue and deeds; under the stated default (`privacy.history` private) it stops.

---

## Test & gate strategy

Unit tests carry every leg (the waves list them). Only the drive proves a real `eval` over the socket, the wage
tick, the option parse of a real command line, and a restart.

**The blocking drive** — `packages/wire/tests/privacy-holes.dirty.wire.test.ts`, twelve steps, all instant or
staged; no soak drive. Setup follows `economic-bootstrap.dirty.wire.test.ts`. People: **A** (arrived), **B**, **C**,
**W** (`{ wizard: true }`, nothing else; `eval` runs in W's own home parcel), the general store's proprietor **P**
and a staff member, a house proprietor, the governor (`{ offices: ['central-bank-governor'] }`). ⚠ Step 9 uses the
store's real branch (`/world/terminus/general-store/business/…`) and needs a receipt filed there.

| # | pace | does | B2 — it fails when |
|---|---|---|---|
| 1 | instant | A: `ls /home`, `ls` own home, `cat` the Arrival Note | asserted on the note's own text |
| 2 | instant | B: `ls /home` shows A's folder; `ls`/`cat` inside it refused with the exact line and path; `ls -R /home` holds no path under A's home; `cat /wiki/…` reads | step 1's same `cat` passed, so the refusal is the rule and not a bad path |
| 3 | instant | B: `chronicle A` refused; `chronicle dave` reads; `competence A` per G2 | asserts the row's line, not just a failure |
| 4 | staged | W, `eval`: A's bank entries, balance, instruments, renown and participation events, `chronicleEntries`, `transcriptEntries`, `DocumentApi.read` of A's note, `PersistApi.find('bank_ledger', {})`, `PersistApi.save(…)` — each answers its own line; the same reads with W's keys answer data | each refusal matched to its **own** line and each own-read to a non-error value, so neither a blanket refusal nor a blanket pass survives. ⚠ The cover build: a refused `eval` once answered ok — assert the text |
| 5 | instant | A: `bank statement`, `standing`, `score`, `chronicle`, `competence`, `wallet`; B: `profile A` shows the renown band (G1) | each asserts a line only the real read prints |
| 6 | staged | the house proprietor: `house book`, `house pnl`, `house payroll`; the governor: `reserve`; `testharness clock-advance` past a roster tick, the worker's `bank statement` shows the wage; **a customer's order that settles piecework** | a seat refusal's line asserted absent; the wage and the piecework each assert a new ledger line (the elevation sites, live) |
| 7 | staged | a secret poll: A, B, C vote, one changes, it ends, `poll` shows totals; `storedBallotsForTest` before and after — three rows, no account id or `account:` in any, slips differ after close, answers total. `askForTest` **secret-final**: three ballots, the stored roll has voters and no answers, the urn has answers and no voters, while open. `askForTest` **public**: voter beside answer | each read asserts the **count** first (an empty store passes any "no voter" check); the public vote is the positive control that the check can see a voter |
| 8 | instant | A: `title readers` of the home reads *private*; a folder set **public**; B `ls`/`cat`s it and is still refused elsewhere in A's home; `--inherit`; B refused again | B's refusal before, read during, refusal after — three states, so a setting that never applied fails |
| 9 | instant | P: the store's papers read *public* and B reads a receipt; P sets **private**: B refused, staff read, `--allow B` readmits; B's own `title readers … public` refused *"You hold no title over …"* | same three-state shape; the staff read proves *private* is not *nobody* |
| 10 | instant | A: `privacy` lists five kinds with the defaults; `privacy history public` → B's `chronicle A` reads; back to `private` → refused with the line | reads, then refuses, on the same subject |
| 11 | instant | A: `privacy competence list:friends`, B on it: B's `competence A` reads, C's is refused; C's `profile A` (G1) shows no bands; **B then fights or hires A** | the mechanic is the live proof the elevation holds for a player who chose private |
| 12 | restart | `restartWorld()`; steps 2, 4, 7, 8, 9, 10, 11's reads repeat | re-asserts the lines |

`askForTest` and `storedBallotsForTest` are the staging tools this build owes. Suite: `test:near`, the lints and the
platform pack's vitest per wave; `pnpm test` once at code-complete and once at `/finalize`.

---

## Risks & opens

1. **A private competence breaks a mechanic nobody listed.** The default is `public`, so an unelevated band read of
   another body fails only for a player who chose private — after merge, in play. The census names three such
   sites among about sixty; W4 re-runs it and tests each, and drive step 11 fights. A missed one is a loud refusal,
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

**Stop and ask rather than guess:** Risk 2's second branch; a person-facing caller of a gated read the census does
not list; `opensBooksTo` unable to reproduce `resolveHouse` exactly; `PrivacyMixin`'s host turning out wider than
players' bodies with no narrower class to move to.

---

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| an institution reading its own **closed** books inside a customer's command | `mayRead` plus an object acting as itself (`runAsSelf`) under the branch it files in | data-and-backups-slate § 9 item 2 |
| audience on non-document data, declared as data | `isReader`'s `owners` | data-and-backups-slate § 9 item 2 |
| delegating writes | the `readers` document's shape takes a second list | its own build (requirements non-goal) |
| a feature that requires public books | `AccessApi.readersOf(path).mode` | each feature's build |
| an absent subject's privacy setting | `PersistableApi.storedField` | the first build whose route reaches an absent person |
| `privacy.showStatus` under the common vocabulary | `PrivacyMixin` | G4's answer |
| presenting a transcript | a presented-to leg in `transcriptEntries` | classroom-and-credential slate |
| choosing a vote's mode; a recount | `Vote.secrecy`; the kept rows and urn | separation-of-powers-slate § 7v; the court's appeals build |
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
15. `packages/wire/tests/economic-bootstrap.dirty.wire.test.ts`, `court.dirty.wire.test.ts`; `docs/testing.md`
    § *Staging*; `docs/slates/society/separation-of-powers-slate.md` § 7v

---

## Drive record

*(appended at build time)*
