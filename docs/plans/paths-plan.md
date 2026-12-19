# Paths — implementation plan

Executes [paths-requirements.md](../requirements/paths-requirements.md): every stored thing the path audit marked
*should be a path* moves under its owner's path, in twelve waves and three stages. **Kind:** refactor/sweep with
feature surface. **Lead end:** kernel; packs carry the first consumers. Branch `build/paths` (worktree `build-3`),
planned at master `caf50648df`. Scope is closed by the requirements; this document is the code half only.

**Stages.** Stage 1 = W0–W5, starts now. Stage 2 = W6, W6b, W7, W8, W9, starts after `origin/build/standing`
merges to master. Stage 3 = W10, W11, starts after `origin/build/species` merges. ⛔ **W5, W6 and W6b do not start
until product gaps G2/G3 below are ruled** — as written they collide with a kernel invariant.

---

## ⚖ Law lines awaiting the owner's word (G6 — shown word by word before they land)

Each is drafted in its law file as its own commit (`law(paths): DRAFT — …`) and lands only on the owner's word.

1. **The Moderators' Guild charter, 1.8 — the Guild Clerk** (W6, commit `96ef17dbc3`), in
   `packages/content/compact-law/content/law/moderators-guild-charter.yaml`:

   > **8** The Guild Master appoints a Guild Clerk, and may vacate the office. Any of a player's characters may hold it.

   The office row cites it (`createdBy: moderators-guild-charter/8`, `/guild/moderators/offices/clerk`).
2. **The `/compact` one-Compact-character declaration — no new provision.** The rule is already law: Offices Act
   **2.2** (*"Only an account's Compact character may hold an office. A refusal to seat another character never
   reveals which characters belong to the account."*), and 1 defines an office as a seat of the Compact. The
   declaration document at `/compact` (`kind: polity`) cites `offices-act/2.2`; nothing in the law's text changes.
   (W6 updated two census annotations only — 2.2's `deliberation` and S.9's `state`, which said *uncodified*.)
3. **The Treasury and Credit Act, 1.1 — the sales tax in force where the sale is made** (W9, commit `f801c971cb`), in
   `packages/content/compact-law/content/law/treasury-credit-act.yaml`. 1.1 said every sale pays *"the sales tax in
   the Schedule"*, which a place's own rate contradicts. Drafted:

   > **1.1** Every taxable sale pays the sales tax in force where it is made, collected from the seller: the rate the place sets within the Schedule's range, else the Schedule's. The Minister of Finance sets the rate of a place the Compact governs. On a sale by consignment, only the shop's commission is taxed. A creditor's share of a sale is taken after the tax.

   S.1's own text is unchanged; its clause gained only declaration fields (`range: [[0, 0.15], null]`, `local: [range,
   null]` — the wave commit), as every ranged dial in the code declares its range without stating it in the text.
4. **The Offices Act, S.11 — the Surveyor General** (W11, commit `8c16415fa9`), in
   `packages/content/compact-law/content/law/offices-act.yaml`:

   > **S.11** The Surveyor General holds the locality tree, and alone adds, moves or redraws a locality, according to the realm's actual topology.

   The office row cites it (`createdBy: offices-act/S.11`, `/compact/offices/surveyor-general`; appointed by the Prime
   Minister under 2.3, its duties hers while vacant); the platform manifest gives the seat title over `/address`. The
   appeal to the court is not restated — any official's act is appealable.

---

## ✅ Owner rulings on the gaps and host questions (2026-12-17 — the owner: *"yes take all of them"*)

- **G1** — no CMS author line; #247 is proved at the record (and the diagnostics *mine* lens). Drive step 5 asserts the record.
- **G2 + G3 — the legislature pattern** (`/compact/legislature` is a document; its organizations at
  `/compact/legislature/organization/<name>`):
  - **the executive:** the Office of the PM's row moves to `/compact/executive/organization/prime-minister`;
    `/compact/executive` becomes the branch's folder (a document, as the legislature's body is, or a plain folder —
    the plan's call, D-numbered); the Ministry is `/compact/executive/organization/engineering`, and the six move to
    `/compact/executive/organization/{trade, treasury, capital, archive, press, constabulary}`. The show subject stays
    `/compact/executive/show` (a document);
  - **firms:** a firm's row moves to `/corpo/<firm>/organization`; its marks are `Brand` rows at
    `/corpo/<firm>/brands/<mark>`; its groups `/corpo/<firm>/groups/…`. An independent business's mark sits **beside**
    its business row (a sibling, not a child).
- **G4** — a bill's vote at `<body>/bills/<n>/votes/<version>`; an election's at `<body>/elections/<n>/vote`.
- **G5** — the studio's same **500z** moves to the Office's appropriation (repeal + re-appropriation; no new money); the
  show moderator's wage stays **1z an hour**; the lease is **rent-free with no end date**.
- **G6** — the Surveyor General's Offices Act line, the guild charter's Guild Clerk line and the `/compact`
  one-Compact-character declaration are **drafted during the build and shown to the owner word by word before they land**
  (constitution-language rule: one provision at a time).
- **G7** — the maintainer roll at **`/ops/maintainers`**, holding only the owner, by public handle.
- **G8** — wiki pages are **read-only** in the CMS for now.
- **G9** — drive step 38b adds a **B Street** locality under `/address/saxonberg/…` (the guild hall is in Saxonberg).
- **G10** — the build words each unworded refusal in house style (reason rows) and **lists every one in the MR** for the
  owner's review.
- **Q1** — `getHomePath()` on `Avatar` (players; NPCs have no `/home`). **Q2** — `Locality` becomes a `Zone` (accept the
  three unused inherited fields). **Q3** — a parcel may be held by an office directly. **Q4** — `audience`/`postingFee`
  on every board, open and free by default. **Q5** — `local` on every law parameter.
- The six collections retiring (not two) and #247 already fixed are noted, no ruling needed.
- **Build-time rulings (2026-12-17 — the owner: *"yes to all four"*):** (1) `lint:boundary-roles` `COMMONS_CEILING`
  46 → 47 kept for `DescriptorBankCatalogue` (W1); (2) `ls` keeps printing full paths — the W0 transcript is
  corrected; (3) `house applications` lists in the transcript's shape, ` 4. Bob — members — waiting`; (4) the
  applied notice reads `house application <n> at <org>`. (3) and (4) land after W3 (W3 holds the hiring files).
  Source-tree homes are out (`cd -s ~`): they wait on the repo shape (git-workflow-slate, owner).
- **Review ruling (2026-12-18 — the owner: *"yes get rid of it"*):** the `retired:` collections list and `loadRetired` are deleted — legacy cleanup in an unreleased app; a dead collection is left alone and the deploy reset clears it. `dropUndeclared`'s index pruning (#281) stays.
- **Review ruling (2026-12-18 — the owner: *"getHomePath is also something that only applies to authors"* / *"clean up everything now if there's other stuff that's wrongly situated"*, narrowed to authoring):** `getHomePath()` moves from `Avatar` to `WorkspaceMixin` (Q1/S1/D1's host changes, the hosts do not), and callers narrow with `MixinApi.isWorkspace`. `script`/`do` move to `AuthorMixin`. `GitLogic`'s commit-author cast becomes typed. Avatar's connection and body members wait for the owner's later Avatar pass.
- **Review ruling (2026-12-18 — the owner: *"I'd prefer if guests have no home assuming we can support that"*):** a guest has no home — `ParcelApi.homePathFor` answers null for a `guest-` identity (`TemplatePathPrefixes.guestAvatar`), so every self-home read (the document pen, the CMS read, Studio drafts, `group make`, the `~/` naming, the AccessRegistry and Floor/Contract identity sites) refuses a guest from ONE rule; a bare-name `subject make` by a guest refuses `subject-no-home` (new row). Nothing a guest uses lived under `/home/guest-*`: the map is a session map in memory, a guest party has no chat subject, no Arrival Note, no sandbox.
- **Rulings after Stage 1 (2026-12-17 — the owner: *"these are all fine"* / *"yes this is right"*):**
  (1+2) **one guild list, the roll**: membership IS the group `/guild/moderators/members`; the membership position
  keeps no roster of its own — its holders are read from the group; admission adds to the group (the hire stays the
  record of how you came in); quitting or `group remove` takes you off; hiring from the guild reads the group — fix
  wave W3c, before Stage 2. (3) the Terminus charter's lines 0.1/0.2 name the group by path — drafted and shown to the
  owner word by word before landing. (4) `house applications` adds the organization only when the list spans more
  than one (` 4. Bob — member — waiting — moderators`). (5) W5's `lint:folders` rule (a plural family folder counts as
  its family; 313 → 301) kept. (6) a government's mark (the Terminus city flag) stays in the commons; a slate line.
  (7) marks are public to read; editing stays with the firm's pen.

## Product gaps (P16) as raised — all ruled above

Each is something a person or author perceives that the requirements' surface names without settling, or a place
where the surface as written cannot be built. **Blocking** gaps stop the wave named; the rest are needed before the
wave's content is authored.

- **G1 — "the CMS author line" (W0, drive step 5).** No author line ships: the CMS client shows no author anywhere
  (`packages/client/src/components/cms/` has none) and `ProvenanceApi.authorOf` is read only by diagnostics, chattel
  and credit routing. The surface says *"wherever the author is shown (the CMS author line)"*. Whether the CMS gains
  an author line — where, and in what words — is not on the surface. *Not blocking:* #247's fix is provable at the
  record and through the CMS diagnostics panel's *mine* lens (D4).
- **G2 — BLOCKING W6 and W6b. Organizations cannot nest under `/compact/executive`.** `/compact/executive` is the
  Office of the Prime Minister's own **row** (`packages/content/platform/content/compact/executive.yaml`, class
  `Organization`). The template tree's folder/leaf invariant refuses any row beneath a row whose class is not a
  `Zone` (`TemplateLogic.validateFolderLeafSave`: *"Ancestor … is a leaf template, not a zone folder"*). The
  legislature's organizations nest only because `/compact/legislature` is a **document** (a body), not a row. So the
  Ministry of Engineering at `/compact/executive/engineering` and the six moved organizations cannot be rows there
  while the Office's row sits at `/compact/executive`. The ways out, none chosen here: (a) the Office's row moves to
  a child path and `/compact/executive` becomes a plain folder — every path that names the Office changes (`title`,
  the platform manifest's maintainers, its feed, its account key) and the child's name is needed; (b) the seven
  organizations sit beside the Office, not under it; (c) the kernel invariant changes so a row may sit under an
  `Organization` row — a kernel rule change that needs sign-off on its own
  ([zone.md § Folder/leaf invariant](../subsystems/zone.md)).
- **G3 — BLOCKING W5. A mark cannot be a row under its firm.** `/corpo/<firm>` is the firm's `Organization` row
  (`packages/content/corpo-aevex/content/corpo/aevex.yaml`), a leaf by the same invariant; and `Brand` stays an Idea
  row by the owner's earlier ruling ([document-store.md § Idea or document](../subsystems/document-store.md), limb
  3). So `/corpo/<firm>/brands/<mark>` cannot be a `Brand` row. An independent's mark *"under its business's path"*
  has the same problem (a Business row is a leaf). The ways out, none chosen here: (a) a mark becomes a document
  (reverses the limb-3 ruling for `Brand`); (b) the firm's organization row moves off `/corpo/<firm>`; (c) the
  kernel invariant changes, as G2 (c).
- **G4 — vote paths the Names table does not give (W7).** A bill has one vote **per version**, and an election has
  one or more **closings**; the table names only `<body>/bills/<n>/vote`. The paths of a bill's later versions' votes
  and of an election's votes are shown in the CMS and are not on the surface.
- **G5 — the show's money and lease (W7).** Not on the surface: the amount of the Office's appropriation, the show
  moderator's wage, the citation and text of the appropriation law and of the repeal, and the lease's term.
- **G6 — law wording (W6, W11).** The Offices Act line that establishes the Surveyor General (its provision id and
  text), the Moderators' Guild charter line that establishes the Guild Clerk, and the wording of the `/compact`
  declaration of one Compact character per account. Offices Act S.9's text is given; these three are not.
- **G7 — the `/ops` maintainer roll (W6).** Its path and title, and its rows (who is on it — the plan cannot know).
- **G8 — the CMS on a wiki page (W10).** The surface says the CMS tree shows `/wiki/<ns>/<slug>`. Whether a page is
  read-only there or editable (and then what revision summary a CMS save carries) is not on the surface.
- **G9 — drive step 38b names a place that is not there.** The guild hall is in Saxonberg (`_address: saxonberg`,
  `packages/content/saxonberg/content/world/saxonberg.yaml`), not on Market Street, so a locality
  `/address/market-street/guild-row` cannot cover *"the guild hall's street"*. The step needs a locality under
  `/address/saxonberg/…`, or a different place to stand in.
- **G10 — lines the transcript does not word.** Each follows a shipped sentence shape, but its words are not on the
  surface: `court … --in` and `poll … --in` when ambiguous or (for `poll`) unknown; `office … --in` when unknown or
  ambiguous; `house application <#> at <org>` with an unknown organization; a group word that names none or more than
  one; `party adopt` on a shared word; the refusal *"naming the path"* when an audience or readers list names a group
  that no longer exists; `treasury set … --at` with an unknown place, or a place the Compact does not hold; how a
  redirected wiki read is *"marked as a redirect"*; `group make <path>` where the maker does not hold the pen.

**Two places the plan and the requirements disagree — for the owner's eye, engineering not product:**

- The requirements' Collisions section says *"Two stores are dropped."* This plan retires **six** collections:
  `descriptor_banks` and `blueprints` (as written), and `groups`, `hires`, `court_cases` and `votes`, whose records
  become documents under their owners (D2). The deploy reset list is the same; the stale-index drop (#281) covers all
  six. `office_holders`, `contracts`, `ballots` and `wiki` stay.
- #247's wrong key was already fixed on master (`ProvenanceLogic.actingAuthorPath` reads `getIdentityPath()`, from
  MR !886). W0 adds the proof and closes the issue; it writes no fix.

---

## Grounding

Facts verified this cycle by opening the file named. Line numbers are at `caf50648df`. `mud/` means
`packages/server/src/mud/`.

### W0 — home, the CMS, indexes, authorship
- `mud/lib/shell/Workspace.ts`: `DEFAULT_HOME = '/'` (l.162) is the `workspace.home` setting's default (l.211–213),
  both cwd initializers (l.296, l.302) and the `setCwd` empty-path fallback (l.355). `getHome()` (l.338) returns the
  setting or `DEFAULT_HOME`. `$HOME` reads `getHome()` (l.263–266). `WorkspaceMixin` composes on `ShelledCharacter`
  (`mud/lib/shell/ShelledCharacter.ts:43`), which `lib/character/Avatar` extends (`Avatar.ts:242`).
- `~` already expands: `CdController` (`mud/platform/idea/cmd/shell/CdController.ts`) passes `{ home }` to
  `SourceTreeApi.resolvePath`/`joinLogical` and bare `cd` targets `home` (l.59–105). ⚠ In the content tree `cd`
  then requires a **Zone template** at the target (l.112–125: `Template.findByPath` → *"no template at …"*). A
  player's home has no template row, so `cd /home/<key>` fails today even when typed in full. `LsController` already
  lists documents and document folders (`DocumentApi.list` / `foldersUnder`, l.145–146).
- The home path is built by hand from an identity leaf at these non-test sites (grep `/home/\$\{`): `api/mql/
  resolver.ts:457` · `platform/idea/api/SandboxLogic.ts:164` · `platform/thing/sandbox/SandboxCrossing.ts:154,156` ·
  `lib/sandbox/SandboxCrossingExit.ts:142,165` · `ContractLogic.ts:1251` · `ScriptLogic.ts:233` ·
  `StreamLogic.ts:490,1373` · `SubjectLogic.ts:458` · `CmsLogic.ts:432` · `StudioLogic.ts:1145` ·
  `AccessLogic.ts:156,278,524` · `DocumentLogic.ts:96,711,761,1009–1010,1733,1757` · `PartyLogic.ts:380` ·
  `FloorLogic.ts:557,2571` · `ModerationLogic.ts:1612` · `lib/command/CommandGiver.ts:588` ·
  `platform/idea/cmd/author/EvalController.ts:74` · `platform/idea/registry/AccessRegistry.ts:206,365,687` ·
  `lib/parcel/ParcelRecord.ts:608`. Two private `homeOf()` functions exist (`StreamLogic.ts:1371`,
  `SubjectLogic.ts:456`). `ParcelRecord.selfHomeOwnerOf(path)` (l.605) is documented as *the single canonical
  implementation* of the path→home-owner rule; `AccessLogic.homeKeyOf(path)` (l.77) is a second copy of its regex.
- `Stuff.getIdentityPath()` (`mud/lib/stuff/Stuff.ts:614`) falls back to `getTemplatePath()`; the player family's
  override lives on `lib/character/Avatar`. ⚠ `PartyLogic.ts:377–380` derives `/home/<leaf>/party` from any
  founder's identity leaf, an NPC's included.
- #342: `CmsLogic.listTreeImpl` computes a version per source entry by reading the file
  (`versionOf(await SourceTreeApi.read(ent.absolutePath))`, `CmsLogic.ts:619`). `CmsRoutes.parseForm` accepts
  `form=yaml` for every backend (`backend/CmsRoutes.ts:106,162`); `CmsLogic.read` honors it only for content.
- #281: `PersistenceManager.createIndexes()` (`backend/PersistenceManager.ts:1804`) ensures `plannedIndexes()` and
  replaces a conflicting same-key index (codes 85/86, l.1725–1744). It never lists a collection's indexes and never
  drops an undeclared one.
- #247: `ProvenanceLogic.actingAuthorPath()` (`platform/idea/api/ProvenanceLogic.ts:38–42`) returns
  `principal.getIdentityPath()` and narrows with `instanceof Stuff`. Already fixed.

### W1 — descriptor banks, blueprints
- `mud/lib/identification/DescriptorBank.ts`: `class DescriptorBank extends Document`, `collectionName =
  Collections.DescriptorBanks`, a static `#cache` with `byKey` / `primeCache` / `cached` / `clearCache`. Its own
  header says the shape is *"the `NameBank` shape verbatim"*. Readers found: `RecognitionLogic.ts:243`
  (`DescriptorBank.cached(noun)`), `PackLogic.ts` (the installer branch: l.129–339 types, l.1200–1213 load, l.1694
  `KindName`, l.1834 row shape). Six files ship: `packages/content/arcana/content/descriptor-banks/
  {amulet,potion,ring,scroll,spellbook,wand}.yaml`. `scripts/check-descriptor-banks.ts` (`lint:descriptors`) reads
  them off disk (l.203–212). `pack-roots.ts:780`, `check-folders.ts:88` and `lib/paths.ts:290` list
  `descriptor-banks` as a pack-local directory.
- The precedent: `packages/content/platform/content/kinds/craft/name-bank.yaml` — `catalogued: { by:
  /platform/idea/catalogue/NameBankCatalogue, load: per-path }`, `shipped: { dir: name-banks }`.
- `platform/idea/catalogue/BlueprintCatalogue.ts`: `onCreate` calls `rebuild()` (l.108), the only two
  `Blueprint.find` reads are inside it (l.119, l.143). [document-store.md § The audit result](../subsystems/document-store.md)
  rules `blueprints` *delete — derivable*.

### W2 — hires
- `EmploymentLogic.claimHire()` (`platform/idea/api/EmploymentLogic.ts:3527–3534`): one realm-wide in-memory counter
  seeded from the top `Hire` row. `schema/hires.yaml`: a row per ticked job, `(n, organization, position)` unique,
  `reset: keep`, indexes on `{applicant,state}`, `{authorityKey,state}`, `{organization,position,state}`. The schema
  doc says a row is read only by the applicant and that job's appointing authority.
- #195 as filed: `considerFor` checks for a waiting row, then awaits before `fileApplication` writes.

### W3 — groups
- `mud/lib/social/GroupProvider.ts`: `GroupRef = string`, `source:id`; providers `managed`, `mql`, `contacts`, and
  `lib/party/PartyGroupProvider.ts`. `mud/lib/social/Group.ts`: roles `owner|admin|member`, `GroupOwner =
  system | player | office`. `schema/groups.yaml`: indexes `{owner}`, `{memberIds}`; `reset: wipe`.
- `managed:` is written or parsed at: `GroupLogic.ts:107,116` · `AccessLogic.ts:354,364` · `Contacts.ts:372` ·
  `VoteLogic.ts:504` · `DiagnosticLogic.ts:66,239` · `FloorLogic.ts:2441` · `PackLogic.ts:2149` ·
  `ParcelRegistry.ts:83,262,1024` · `AccessRegistry.ts:699,719,773,810` · `NotifyControllerBase.ts:125` ·
  `api/parcel.ts:143` · `lib/parcel/ParcelRecord.ts:46`.
- `ParcelOwner` (`lib/parcel/ParcelRecord.ts:60`) is `group {name?, ref?} | player {templatePath} | organization
  {templatePath}`. It has **no office kind**; `GroupOwner` has one.
- Pack manifests: `requires.groups: [{ name, purpose, owner?: { office }, members? }]`, parsed at
  `PackLogic.ts:439–455`; title holders are `{ group: <name> }` or `{ organization: <path> }`
  (`PackLogic.ts:3266–3280`). Seen: platform (`wiki-editors`, `soul` owned by `prime-minister`), saxonberg
  (`saxonberg`), saxonberg-lounge (`lounge`, which also **holds** `/world/lounge`), corpo-aevex (`aevex-committee`,
  owned by `registrar-of-corporations`, holding `/corpo/aevex`).
- The guild's body (`packages/content/saxonberg/content/bodies/moderators.yaml`) counts `roll: { position: member }`;
  the guild's organization row (`…/content/guild/moderators.yaml`) has the `member` position `hiring: reviewed`,
  `hiredBy` naming the Constabulary, Pantera's Box Studios and the Saxonberg Post.
- #265: `Contacts.refreshGroups` (`lib/social/Contacts.ts:364–384`) registers a change listener that calls
  `void this.refreshGroups().catch(…)` on `this` captured inside the mixin; `ManagedGroupProvider.fireChange`
  (l.91–98) catches and logs *"change listener threw"*. The reported line (`Contacts.ts:329`) has moved; the call
  shape is the same.

### W4 — words
- `keyworded: { unique: true }` on `kinds/shell/formation.yaml`, `kinds/paper/app-listing.yaml`,
  `kinds/shell/trope.yaml`; `keyworded: {}` on `kinds/shell/archetype.yaml` and `kinds/subject.yaml` (all under
  `packages/content/platform/content/`). The install-set uniqueness check is `PackLogic.ts:2916–3004`; the write-time
  one `DocumentLogic.ts:496`.
- `GrammarApi.pathAmong(typed, paths)` and `GrammarApi.shortestSuffix(path, paths)` (`mud/api/grammar.ts:329–372`)
  are the bodies' and subjects' naming rule. `FloorLogic.bodyPathNamed` (l.2381–2388) is the `--in` precedent: find
  by leaf (`DocumentApi.findByKey(kind, 'word', …)`), `pathAmong`, then `floor-no-such-body` or
  `floor-body-ambiguous` (`content/reasons/floor/…`, *"{{ word }} names more than one body: {{ paths }}. Give the
  path."*).
- `DocumentCatalogue.byWord(word)` (`mud/lib/document/DocumentCatalogue.ts:150`) returns hits by leaf;
  `AppStore.lookup` (`platform/idea/AppStore.ts:84–87`) and `FormationCatalogue.ts:76` take `found[0]`.
- `ArchetypeCatalogue` (`platform/idea/catalogue/ArchetypeCatalogue.ts:37–42`) fills a `Map` by `getArchetypeId()`
  from `listOfKind('archetype')`: a second document with one id overwrites the first.
- #207: `DisciplineCatalogue.loadCacheFromTemplates` (`platform/idea/catalogue/DisciplineCatalogue.ts:170–178`) is
  one `Template.findByClass(Discipline.CLASS_PATH)` at the singleton's `onCreate`, and a cold read throws
  `DocumentNotResidentError`. `packages/content/trade-carpentry/content/trade/carpentry/idea/Discipline/carpentry.yaml`
  states `class: /platform/idea/Discipline`. ⚠ The cause of the empty dictionary is **not established** — the row
  matches the query on its face. W4 diagnoses before it fixes.

### W5 — marks
- 14 `Brand` rows under `<pack>/content/stuff/idea/corpo/Brand/` (the five corpo packs, test-fixtures'
  `greywater-line` and `flag-terminus-city`, trade-distilling's `crowsfoot-gin`); a row is `class:
  /platform/idea/corpo/Brand` with `owner: <corpo key>`. `CorpoCatalogue.loadCacheFromTemplates`
  (`platform/idea/catalogue/CorpoCatalogue.ts:161–172`) reads both families with `Template.findDescendants`.
  `scripts/check-data-ideas.ts:55` records that Corpo/Brand stay Ideas by limb 3. See G3.

### W6, W6b — offices and the executive
- `kinds/office.yaml`: `shipped: { in-tree: offices }`, `catalogued: { by: …/OfficeCatalogue, load: whole }`; fields
  `appointedBy` (a string on master), `electedIn` (the body whose vote seats it). `schema/office_holders.yaml`:
  unique `{officeKey}`, `reset: wipe`.
- `lib/governance/Body.ts:50`: `BodySeat = { kind: 'office', office, title } | { kind: 'kept', title, name }`.
  `content/bodies/legislature.yaml` l.19–29: the three houses' seats are `{ office: speaker-<house>-house }`; the
  guild's is kept. `FloorLogic.holderOfSeat` (l.1399) reads either. `OfficeChangedEvent.officeKey` already carries
  `<body path>:<house key>` for a kept seat (`lib/events.ts:191–196`); `CompactLogic` is its one emitter (l.369–421).
- The six flat organizations are rows at `packages/content/platform/content/compact/{trade,treasury,capital,archive,
  press,constabulary}.yaml`, each `class: /platform/idea/Organization` with `appointingAuthority: { kind: office,
  office: <key> }`. The platform manifest (`packages/content/platform/pack.yaml`) names them as holders (l.36, 48,
  57, 66, 67) and carries boot entries for organization rows, because *"an organization-held title admits nobody
  until the org is resident"* (l.75–77). No claim covers `/lib` or `/api`.
- `scripts/check-boot-entries.ts`: the boot-entry total is a ceiling that may fall and never rise.

### W7, W8 — votes, court, gigs
- Three realm-wide counters of one shape: `EmploymentLogic.hireTop`, `VoteLogic.voteTop` (l.84–89),
  `CourtLogic.caseTop` (l.74–79). A fourth, per body: `FloorLogic.highestNumber(body)` (l.1981) read inside the
  body's write turn (`inTurn`, l.2025). `DocumentApi.fileInBody(bodyPath, kind, data, { n, house? })`
  (`api/document.ts:422`, impl `DocumentLogic.ts:1210–1237`) derives `<body>/<kind>s[/<house>]/<n>` and takes `n`
  from its caller.
- `schema/votes.yaml`: unique `{n}`; `about` keys a vote to its owner (`court:case:7`; null on a poll);
  `wipedWithAccounts` marks a legislature's vote; `reset: wipe-except { wipedWithAccounts: null }`. An election's
  vote is asked with `about: floor:<body>:election:<house>:<n>:closing:<k>` (`FloorLogic.ts:1045`).
- `schema/court_cases.yaml`: unique `{n}` and `{matter, entry}`; indexes `{state}`, `{respondentKey}`,
  `{moderator}`; `reset: keep`. *"Who may read what is decided by the court's projection, never by the row"* — the
  accused is public only once the case is contested, and a private line is shown to the accused and the jury alone.
- `documents` resets `wipe-except { data.wipedWithAccounts: null }` (`schema/documents.yaml`).
- `JobPostController` (`platform/idea/cmd/work/JobPostController.ts:158`) finds the **first** `for` in a `watch`
  condition. `JobBoard` is `platform/thing/JobBoard.ts`. Views: `content/platform/cmd/work/{job,charter}.yaml`.

### W9–W11
- On master `AppApi.setting(key)` takes no place. On `origin/build/standing` (`057c2073cf`): `lib/governance/Law.ts`
  has `LawParameter` (`getKey`, `getSetting`, `getCitation`, `getSetBy`, `isDelegated`, `getRange(): LawRange |
  null`), `LawCatalogue`, `AppApi.projectLaw()` gated to `PackLogic` and `FloorLogic`, `AppApi.lawFor(key)`, and the
  write refusals `set-by-law` and `law-range`. Treasury and Credit Act S.1 there is `parameter: { key:
  [banking.salesTaxRate, banking.localTaxShare], value: [0.08, 0.5], setBy: the Minister of Finance }`, no range.
- `platform/idea/registry/WikiRegistry.ts`: pages found by `{namespace, slug}` then `aliases` (l.181–199);
  `protectionFor` / `mayEdit` (l.546–561). The platform manifest claims `/wiki` for `{ group: wiki-editors }`.
  `WikiNamespaceZone extends FolderZone`.
- `platform/idea/Locality.ts:97`: `class Locality extends Idea` — a leaf. Rows: saxonberg-lounge `the-lounge`
  (`_address: lounge`), eternal-city `terminus/market-street` (`_address: market-street`), saxonberg `saxonberg`.
  `AddressRegistry` (`platform/idea/registry/AddressRegistry.ts`) indexes localities by `getAddress()` in a
  `PathTrie` and by name. Places carry `_address` (`content/world/eternal-city.yaml:7`). Folders in the template
  tree are Zone classes only; `Clade extends SingletonMixin(Zone)` is the non-spatial precedent
  ([zone.md § Folder/leaf invariant](../subsystems/zone.md): *"Adding a new Zone subclass to satisfy a folder need
  is the right move"*).

### Survey leads NOT verified at plan time — each wave's first step verifies before relying on it
From the requirements survey (`paths-grounding.md`), unopened: the ~100 `officeKey` references in 8 files; the court's
consumers (`Court*Controller` ×5, `ModerationLogic`, `ConductLogController`, `ModerationRoutes`, `ArchiveLogic`,
`Login.ts` owed notices, `BroadcastFeed`, the client's `front/ModerationLog.tsx`, the `PublicCourtOutcome` type);
`contracts` keyed `contractId` with escrow keyed on it and indexed `{boardPath}`; the client's `front/Hiring.tsx`;
the `brand:` reference count (25 by grep); the 42 files that reference `AddressApi`/`LocalityApi`; test-fixtures' 23
localities; the studio's 500z founding appropriation (a grep of `compact-law/content` on master for *appropriat*
found none — it may arrive with standing); the per-organization reference counts for W6b; the shipped `lease`
(read [holding.md](../subsystems/holding.md)); whether `AccessApi`'s organization-held title read is synchronous.

---

## ⭐⭐ New substrate

| # | what | ledger row / genuinely new |
|---|---|---|
| S1 | `Avatar.getHomePath()` + `ParcelRecord.homePathFor(identityPath)` | Reuses the audit's *already path-addressed* home rule; **replaces** two private `homeOf()` and ~30 hand-built strings. Not new substrate: one method and one guard where there were thirty copies. |
| S2 | Document kind `descriptor-bank` + `DescriptorBankCatalogue` | Audit candidate 8.4; the `name-bank` kind and `NameBankCatalogue` are the shape. `DescriptorBank` the Mongo `Document` class and its collection are deleted. |
| S3 | The **kept-record transport** on `DocumentApi`: `fileKept`, `readKept`, `listKept`, `findKept` (D2, D3) | Generalizes `DocumentApi.fileInBody` (bills, elections), which is **deleted** — `FloorLogic` moves onto it. Genuinely new: the gated read door (searched: `readMaps`, `callUp`, `berthRollOf` are per-kind read doors; none serves a kept kind). |
| S4 | The **one sequencer** inside S3 (the next number under a folder) | Replaces four: `hireTop`, `voteTop`, `caseTop`, `FloorLogic.highestNumber`. |
| S5 | Document kinds `hire`, `group`, `case`, `court`, `vote`, `gig` | Audit candidates 2, 3, 6, 8.1, 8.2; `bill` is the shape. Four collections retire (`hires`, `groups`, `court_cases`, `votes`). `gig` is the contract's paper, as `instrument` already is. |
| S6 | `ParcelOwner` kind `office` | Absorbs `GroupOwner`'s `office` kind (deleted with `GroupOwner`). One typed-owner union where there were two. |
| S7 | `DocumentCatalogue.pathNamed(typed)` | `GrammarApi.pathAmong` over a kind's paths; **replaces** `byWord`'s first-hit use at `AppStore.lookup` and `FormationCatalogue`. |
| S8 | `AppApi.settingAt(key, placePath)` and `AppApi.setAt(key, placePath, value)`; document kind `local-law`; `LawParameter.getLocal()` | Audit candidate 5. Sits on standing's `LawParameter`/`LawCatalogue`; the walk reuses the title tree's longest-prefix read. Genuinely new: the place-scoped read (searched: `AppApi`, `Zone.lookupField`, `ParcelRegistry`). |
| S9 | `Locality` becomes a folder class (`extends Zone`) | Reuses the `Clade` precedent; no new class. |
| S10 | Office rows `minister-of-engineering`, `surveyor-general`, guild `clerk`; organization row the Ministry; document `court` at `/compact/court`; subject `/compact/executive/show` | Rows and documents of shipped kinds. No code table gains an entry (P25). |

**Nothing else is new.** No new Api class, no new mixin, no new logic singleton, no new registry, no new event, no
new verb, no new command view. Anything a wave wants beyond this table is a B1 finding: fold it in or re-plan here.

---

## ⭐⭐⭐ The surface, by kind

### Api statics

| static | on | gate | why not P1 / P12 / P13 |
|---|---|---|---|
| `fileKept(kind, parentPath, data, where: { folder?: string; n?: 'next'; leaf?: string; house?: string }): Promise<{ path: string; n: number \| null }>` | `DocumentApi` | `@CallSecurity(KEPT_CALLERS)` = `AnyOf(FromModule(FloorLogic), FromModule(CourtLogic), FromModule(VoteLogic), FromModule(EmploymentLogic), FromModule(GroupLogic), FromModule(ContractLogic))`; **and** inside the logic a closed map kind → keeper module is checked against the caller (D3) | The generalization of `fileInBody`, which is deleted. One primitive whose destination (the kind's declaration) decides the path shape (P11). |
| `readKept(kind, path)` · `listKept(kind, parentPath)` · `findKept(kind, key, eq)` | `DocumentApi` | `@CallSecurity(KEPT_CALLERS)`; refuses a kind not declared `filed: kept` | The keeper reads its own records whoever the viewer is, then projects. Not a synonym for `read`: `read` asks the viewer's readers, this asks nothing and admits only keepers. |
| `settingAt<T>(key, placePath): Promise<T>` | `AppApi` | none beyond the class decoration — a public read, as `AppApi.setting` is; the value is public law | The place-scoped read. `setting(key)` stays for the ~170 realm readers. |
| `setAt(key, placePath, value): Promise<SettingWrite>` | `AppApi` | the same policy the realm setter carries today (the build reads it off `AppApi`'s setter and copies it — it must not fall to the public fallback); the actor is taken from the execution context, never a parameter | The local write. Decides nothing in the controller: seat, bound and ground are checked in `AppLogic`. |
| `homePathFor(identityPath): string \| null` | `ParcelRecord` (value class static) | n/a — a pure guard on a value class, beside `selfHomeOwnerOf` | The inverse of the rule the class already owns. |

`GroupApi` gains no static: `ensureGroup(name, …)` becomes `ensureGroup(path, …)`, same gate. `VoteApi`, `CourtApi`,
`EmploymentApi`, `ContractApi`, `CompactApi`, `WikiApi` change parameter meanings (a number plus its owner's path),
not their roster. ⚠ Every changed static keeps its present `@CallSecurity`; the build lists each one it touches in
the wave's commit body with its gate.

### Mixin and class methods

| method | host | hosts today | why here |
|---|---|---|---|
| `getHomePath(): string \| null` | `lib/character/Avatar` (the player family's root) | `PrimaryAvatar`, the sandbox bodies, the shade | D1. Every host answers yes (a guest answers null). |
| `Workspace.getHome()` — changed, not new | `WorkspaceMixin` on `ShelledCharacter` | every shelled character | Returns the `workspace.home` setting when set, else the host's home when it is an Avatar (`PlayerApi.isAvatarStuff`), else `/`. |
| `DocumentCatalogue.pathNamed(typed, among?)` | `lib/document/DocumentCatalogue` | every document catalogue | The kind's catalogue answers by path suffix, as `named` answers by keyword. |
| `JobBoard.getAudience()` / `getPostingFee()` + setters | `platform/thing/JobBoard` | every board | D12. A board's rules are the board's. |
| `LawParameter.getLocal(): 'tighten-only' \| 'range' \| 'free' \| null` | `lib/governance/Law` (standing) | every law parameter | D13. |

### Protocols / interfaces
None new. `GroupProvider` loses nothing; the managed provider's `id` becomes a path.

### Value classes
None new. `GroupRef` stays a string type; its managed form is an absolute path (D5).

### Documents, kinds and catalogues

| kind | path | traits | served by | why a document |
|---|---|---|---|---|
| `descriptor-bank` | `<pack root>/descriptor-banks/<name>` | `shipped: { dir: descriptor-banks }`, `catalogued: per-path` | `DescriptorBankCatalogue` (new, the `NameBankCatalogue` shape) | authored data nothing writes (P10) |
| `hire` | `<org>/hires/<n>` | `filed: kept`, `ledger: { grows: [events] }`, keys `applicant`, `state`, `authorities` | `EmploymentLogic` through `readKept` | a record of one application; its organization keeps it |
| `group` | any path its maker holds | `filed: kept`, `keyworded: {}`, key `members` (a list) | `GroupLogic` | a roll: add, remove, list (records-as-documents) |
| `court` | `/compact/court` | `shipped: { dir: courts, at: path }`, `titled` | `CourtLogic` reads it by path | a court declares its shape as data (courts-slate) |
| `case` | `<court>/cases/<n>` | `filed: kept`, `ledger: { grows: [events] }`, keys `entry` (`<matter>:<entry>`), `state`, `respondent`, `moderator` | `CourtLogic` | as `bill` |
| `vote` | under its parent (D8) | `filed: kept`, keys `open`, `parent` | `VoteLogic` | the question, its answers, its totals after the close — never a ballot |
| `gig` | `<board>/gigs/<n>` | `filed: kept`, keys `contract`, `state` | `ContractLogic` | the posting's paper; the contract row stays the money record (D11) |
| `local-law` | `<place path>/<key>` | `filed: kept`, `shipped: { dir: local-law, at: path }` | `AppLogic` | a value at a path (legal-code-slate § Settings by path, 5) |

`ballots` stays a collection keyed by the vote's **path** (was its `n`); nothing lists it and no transport serves
it. `office_holders` stays a collection, re-keyed (D10).

### Fields, per host

| field | host | share empty | note |
|---|---|---|---|
| `admins: string[]` | `group` document | most groups (a pack's and a player's first) | a delegated grant; absent, not `[]` |
| `electorate` | `vote` document | none — every vote states `account`, `compact` or a group path | replaces the `managed:` special case |
| `audience`, `postingFee` | `JobBoard` row | every board but the members' board | ⚠ P2 flag Q4 |
| `local` | law `parameter:` clause | every parameter but the sales tax | ⚠ P2 flag Q5; absent means realm-only |
| `path` (was `officeKey`) | `office_holders` row | none | the office row's document path |
| `n`, `path` | `contracts` row, gig contracts only | every non-gig contract | absent, not null |
| Zone's `stocks`, `favours`, `wire` | `Locality` (inherited by S9) | every locality | ⚠ P2 flag Q2 |

### Retired
`DEFAULT_HOME` as the home default · the two `homeOf()` · `AccessLogic.homeKeyOf` (folds into `ParcelRecord`) ·
`DescriptorBank` (class, cache statics, collection) and `PackLogic`'s `descriptor-banks` installer branch and
`KindName` member · `Blueprint`'s persistence, `BlueprintCatalogue.rebuild`'s writes, the `blueprints` collection ·
`Hire` (class, collection), `claimHire`/`hireTop` · `Group` (class, collection), `GroupOwner`, the `owner` role,
`managed:` refs, `ManagedGroupProvider.findByName`, `ParcelRegistry`'s name→ref map · `Case` (class, collection),
`caseTop` · `Vote` (class, collection), `voteTop`, the `about` field and its `court:case:` / `floor:` formats ·
`FloorLogic.highestNumber` · `DocumentApi.fileInBody` and the `body` filing transport · `keyworded.unique` on
`app-listing`, `trope`, `formation` · `BodySeat`'s `office` arm (D9) · `OfficeHolder.officeKey` ·
`Locality._address` as an authored field (derived from the row's path, D15).

### The command layer
No view is added; every row is an existing view under
`packages/content/platform/content/platform/cmd/`. Controllers stay IO: each takes the typed words, calls one Api
method, and renders the answer or `this.refuse(context, answer)`.

| sheet row | view | controller(s) | change |
|---|---|---|---|
| `cd` | `shell/cd.yaml` | `CdController` | the folder test leaves the controller for `DocumentApi`/`ZoneApi` (D1) |
| `group …` | `social/…/group.yaml` | `platform/idea/cmd/social/gathering/group/Group*Controller` | `<group>` arg becomes a path-or-suffix; `role` drops `owner` |
| `title readers`, `title transfer` | `civics/title.yaml` | the `Title*Controller`s | `--allow`, `--group` take a path or suffix |
| `apps install` | `device/apps.yaml` | `AppsInstallController` | `pathNamed` |
| `party adopt` | `social/…/party.yaml` | `PartyAdoptController` | `pathNamed` |
| `house application(s)`, `decline` | `banking/house.yaml` | the `House*Controller`s | optional `at <org>` |
| `job application`, `withdraw` | `work/job.yaml` | `Job*Controller` | number is the organization's |
| `office list/assign/vacate` | `governance/office.yaml` | `OfficeControllerBase` + three | `--in <body>` |
| `court …` | `governance/court.yaml` | `Court*Controller` ×5 | `--in <court>` |
| `poll …` | `…/poll.yaml` | the `Poll*Controller`s | `--in <parent>` |
| `job claim/complete/abandon/post` | `work/job.yaml` | `Job*Controller`, `JobPostController` | the board's number; the last `for` |
| `treasury set` | `banking/treasury.yaml` | `TreasurySetController` | `--at <place>` |
| `config` | `system/config.yaml` | `ConfigSetController` | refuses `--at` |
| `government` | `civics/government.yaml` | `GovernmentController` | the *Local law here* line |
| `wiki …` | `system/wiki.yaml` | the `Wiki*Controller`s | a path as a page name |

⚠ The build confirms each view file and controller name at its wave (the table is from the category list in
CLAUDE.md, not opened one by one). Every new option needs its arg declared in the view **with a default** — a
required arg with no default fails closed and silent ([instrumentation.md](../subsystems/instrumentation.md)).

### Names — checked for collisions
`fileKept`/`readKept`/`listKept`/`findKept`: no `Kept` static exists on `DocumentApi`; the `Kept<Base>` class prefix
means *keeps its contents across a restart*, which is the same sense. `pathNamed`: beside `named` and `byWord` on the
same class, no clash. `settingAt`/`setAt`: `AppApi` has `setting`; no `At` sibling. `getHomePath`: `Workspace.getHome`
exists and means the shell's `$HOME`; the two differ on purpose (a setting may override the shell's). `local-law`,
`hire`, `group`, `case`, `court`, `vote`, `gig`: no kind of these names exists under any pack's `content/kinds/`
(listed at plan time). `getLocal` on `LawParameter`: none there on standing.

### Per-item checks (P10–P13, P17)

| item | P10 metadata is a document | P11 no caller branches on the destination | P12 not a synonym | P13 fits its host's sentence |
|---|---|---|---|---|
| S1 `getHomePath` | n/a | callers stop branching on kind of actor to build a string | replaces copies | Avatar: *the body a player wears* — its home is the account's branch |
| S2 `descriptor-bank` | yes — that is the change | n/a | n/a | n/a |
| S3/S4 kept transport | the records become documents | the kind's declaration decides folder and numbering; no keeper computes a path | replaces `fileInBody` | `DocumentApi`: the path-addressed store's doors |
| S5 kinds | yes | n/a | n/a | n/a |
| S6 `ParcelOwner.office` | n/a | `AccessRegistry` dispatches on owner kind in one place, as it does for three kinds today | replaces `GroupOwner.office` | a parcel's title holder |
| S7 `pathNamed` | n/a | n/a | not `named` (keywords) nor `byWord` (first leaf hit) | a kind's catalogue finding one of its documents |
| S8 `settingAt`/`setAt` | the value is a document | readers of a non-local key keep calling `setting`; no reader branches | not `setting` — it takes where | `AppApi`: the settings read |
| S9 `Locality` as folder | n/a | n/a | n/a | Zone: *a folder of the tree whose fields inherit down* — the locality tree is one |
| S10 rows | rows of shipped kinds | n/a | n/a | n/a |

**P17:** no new event and no new broadcast. An office change under any body reuses `Events.OfficeChanged`, whose
audience is already global by the owner's ruling; `CompactLogic` stays its one emitter (W6 routes a body-office
change through it). Group membership changes keep the per-group listener (`GroupApi.onMembershipChange`).

---

## ⭐⭐ A shared mechanism changed — the consumer census

Each consumer is touched by at least one drive step (named) or a wire test the wave adds.

| mechanism | consumers (grep at plan time unless marked *lead*) | drive |
|---|---|---|
| **Group references** (`managed:<id>` → path) | `AccessRegistry` (the wizard and archwizard axis groups), `AccessLogic` (readers' allow lists), `ParcelRegistry` + `ParcelLogic` + `api/parcel.ts` (group-held title), `PackLogic` (manifests, the NPC-enrolment fence), `FloorLogic` (a house's roll by group), `VoteLogic` (electorate), `DiagnosticLogic` (routing), `Contacts` (a character's groups), `SocialLogic`/`NotifyRule`/`NotifyPolicy`/`NotifyControllerBase` (notify rules name refs), `RenownLogic`, `ChattelRecord`, `api/compact.ts`, the `group` controllers | 8–13, 17 (roll), 21 (a group-held `/corpo` pen), 38 (a namespace's editors), 40 |
| **Vote identity** (`n` + `about` → path) | `VoteLogic`, `FloorLogic` (bill positions, elections), `CourtLogic` (the jury), the `poll` controllers, `StreamLogic` (the show's poll on air), `BroadcastFeed` *(lead)*, `ballots` | 25 (election), 27 (jury), 28 (bill), 29 (show) |
| **Numbering** | hires, cases, votes, bills, elections, gigs | 14, 26, 28, 29, 32 |
| **Office holding** | `OfficeRegistry`, `CompactLogic`, `FloorLogic` (seating), `StreamLogic` (crawl), `AccessRegistry` (organization authority), `lib/events.ts`, `api/compact.ts`, the `office` controllers, `ArchiveLogic` *(lead: the box tool restores `office_holders` by key)* | 22–25b |
| **The settings read** | only readers of a key declared `local`: the sales-tax read in the banking logic and the local-share split (the build greps `banking.salesTaxRate`) | 35, 36 |
| **Page naming** | `WikiRegistry`, the `wiki` controllers, the species build's template-subject index *(lead)*, `HelpCatalogue` wiki excerpts *(lead)* | 37, 38 |
| **`keyworded.unique` removed from three kinds** | `PackLogic`'s install-set check, `DocumentLogic.ts:496`, `AppStore.lookup`, `FormationCatalogue`, the trope matcher's by-word read, `lint:tropes` | 18, plus a wire test for `party adopt` |
| **`documents` gains private kept records** | every unfiltered document read: `cat`, `ls`, `find`, `grep`, the CMS tree and read, `DocumentApi.listOfKind`/`findByKey`, MQL's `path` seed, `ArchiveLogic`, the MCP program | 13, 16, 27, 39 |
| **Template rows move** (`Locality` → `/address/…`; G2/G3 pending) | `AddressRegistry`, `AddressLogic`, `api/address.ts`, every `locality:`/`government` reader *(lead: 42 files)*, `lint:content-refs`, tests that build a Locality path from pieces (P26) | 36, 38a–38c |
| **A class changes base** (`Locality`: `Idea` → `Zone`) | every walk that asks `ZoneApi.isFolderClass` / `resolveZoneForPath` / `lookupField`; `lint:data-ideas`, `lint:instanceable`, `lint:boundary-roles` | 38b, 38c |

⭐ **P20 — a value moves off rows:** `Locality._address` stops being authored (D15). Row queries of it: the build
greps `_address` under `scripts/` and `Template.findWhereDataHas`; any gate that reads a Locality row's `_address`
reads its path instead.

---

## ⭐⭐⭐ Convergence and divergence

- **C1 — what already does this.** Bills at `<body>/bills/<n>` (floor) are the shipped form of *a record under its
  owner, numbered per owner, written by a filing transport, in the owner's write turn*. Subjects (floor) are the
  shipped form of *named by the shortest suffix*. `name-bank` is the shipped form of a bank as a document. Title and
  readers are the shipped pen. Every wave lands on one of these; none builds a parallel.
- **C2 — unifying or adding a head.** *Replaces* → deleted in this build: `fileInBody`; the four counters; `Group`,
  `Hire`, `Case`, `Vote`, `DescriptorBank` as Mongo classes; `GroupOwner`; `managed:`; `about`; the `office` body
  seat. **Survivors, each with its reason:** `office_holders` (D10 — state beside a law row; a tiering candidate,
  [document-store-tiering-slate](../slates/tech-debt/document-store-tiering-slate.md)); `contracts` (money's
  record; the gig document is its paper, as `instrument` is); `wiki` (own storage by the owner's ruling);
  `AppApi.setting(key)` beside `settingAt` (C5). ⭐ **The family question:** `DocumentApi` already carries about
  fifteen per-purpose write doors (`saveRelease`, `saveBerth`, `saveMap`, `fileInBody`, …). Adding five more
  (`fileCase`, `fileVote`, …) would grow a family of heads; S3 is **one** door for every keeper-filed kind and
  removes one of the fifteen.
- **C3 — generic names.** `kept` says *a record its keeper files*; `filed` already carries that shape — `kept` is a
  new value of the existing `filed` trait, not a new trait.
- **C4 — look-alikes after this build.** `named` and `pathNamed` on a catalogue (two questions: by keyword, by
  path); `setting` and `settingAt`; `ParcelOwner`'s `organization` and `office` kinds (an office holds through its
  seat, an organization through its staff and head). Intended.
- **C5 — deliberate divergence.** (1) Ballots are never documents — secrecy depends on a ballot not being a thing
  one can browse to. (2) `party:<path>` refs stay a provider: a party is not a document. (3) `setting(key)` stays
  for realm-only keys: only legal parameters are local (owner). (4) The older per-purpose doors on `DocumentApi`
  are not folded into S3 here — each pins a different security path, and re-gating them is not this build.
- **C6 — fault lines for the Api pass** (log in api-normalization-slate Part 8 at the sweep): the per-purpose door
  family on `DocumentApi` versus S3; `office_holders` as a keyed store; organization-held title needing a resident
  organization (boot entries); `AccessApi.mayRead` *knows no kinds* while kept kinds need a keeper read.

---

## Plan-level decisions

- **D1 — one home.** *Question:* which host answers *where is your home*. *Choice:* `getHomePath()` on
  `lib/character/Avatar`, the family root, computing through `ParcelRecord.homePathFor(getIdentityPath())`.
  `homePathFor` returns `/home/<leaf>` only for an identity under `/platform/agent/Avatar/`, else null. Every
  hand-built site in Grounding calls one of the two; the two `homeOf()` and `AccessLogic.homeKeyOf` are deleted
  (the latter becomes `ParcelRecord.selfHomeOwnerOf`'s caller). *Reason:* the requirements rule homes players' only;
  `ParcelRecord` already owns the rule in the other direction. `PartyLogic`'s NPC-founder case stops minting
  `/home/<npc leaf>/party`: a founder with no home gets no party subject (a skip, logged once). ⚠ P2/P13 flag Q1.
  **`cd`:** the content-tree folder test moves out of `CdController` into one question the trees answer —
  a Zone template (`ZoneApi.isFolderClass`), **or** a document folder (`DocumentApi.foldersUnder` non-empty at the
  parent, or readable documents beneath), **or** the asker's own home. `workspace.home`'s schema default becomes
  empty, meaning *your home*; an explicit value still wins. Cwd initializers stay `/` (settings are not loaded at
  field-init time, as the file's own comment says); bare `cd` and `~` read `getHome()`.
- **D2 — which store.** *Question:* where a group, hire, case and vote live. *Choice:* documents in `documents`,
  each of a declared kind, written only by its keeper through S3. *Reason:* the requirements make each one browsable
  in the CMS and gated by its path's readers; `documents` is the only store the pen, readers, the CMS and
  subscriptions read, and bills already made this move. Re-keying four collections and teaching the CMS to list
  them would be a second path-addressed store. The rubric ([document-store.md § The rubric](../subsystems/document-store.md)):
  path-addressed ✓ · grows with things (a hire, a case, a vote; events grow under `ledger`, as a bill's do; ballots
  stay out) ✓ · no revision log ✓ · secondary keys are derived cards ✓ · a titled owner ✓.
- **D3 — the kept transport and the one sequencer.** `fileKept` derives the path from the kind's declaration and
  `where`: `<parent>/<folder>/<n>` when numbered (`folder` defaults to `<kind>s`; `house` inserts as `fileInBody`'s
  did), `<parent>/<leaf>` when named. With `n: 'next'` it claims the next number **itself**: per folder, an
  in-memory top seeded on first use from the highest numeric leaf under the folder, claimed synchronously — the
  `claimHire` shape, keyed by folder, so two filings in one moment never share a number and a reload re-seeds from
  the store. The owner stamped is the title holder of `parentPath`. The kind must declare `filed: kept`; a closed
  map in `DocumentLogic` names each kept kind's keeper module (`bill`/`election` → `FloorLogic`, `case` →
  `CourtLogic`, `vote` → `VoteLogic`, `hire` → `EmploymentLogic`, `group` → `GroupLogic`, `gig` → `ContractLogic`,
  `local-law` → `AppLogic`) and the write is refused when the calling module is not the kind's keeper. ⚠ If the
  calling module is not readable inside the logic singleton, the build splits the door into one thin static per
  keeper, each with its own `FromModule` gate, all calling one private implementation — record which in the W2
  commit. *P25:* the map lists the engine's keepers of record kinds (code that ships with its logic), not things the
  world creates; a second court, guild or board adds no entry. *P24:* a kept write replaces one document, inside
  its keeper's turn for that owner (each keeper holds a per-owner turn, as `FloorLogic.inTurn` does); `readKept`
  inside the turn is the read it changes.
- **D4 — W0's small issues.** #342: the source listing returns no version (a version is computed at read and
  write, where the bytes are already in hand); `CmsApi.read` refuses `form=yaml` off the content backend with the
  route's existing `400 invalid`. #281: after `createIndexes`, list each schema-declared collection's indexes and
  drop every one that neither `plannedIndexes()` nor `_id_` names, logging each; a collection the schema no longer
  declares at all is listed in a `retired:` block of `packages/server/src/schema/` (one YAML, read by the same
  step) and **dropped whole**, logged. #247: a wire test — two players each save a document; `authoring_events`
  carries two different authors and `ProvenanceApi.authorOf` returns each one's identity.
- **D5 — a group ref is its path.** A managed group's `GroupRef` is its absolute path; `GroupRegistry` routes a ref
  that starts `/` to the managed provider and every other ref by its `source:` prefix. `managed:` is deleted, not
  aliased. The managed provider reads `group` documents through `GroupLogic`. *Who is a member* is keyed on the
  identity path (the `members` list); the account-wide match `Contacts` does today (either character of an account)
  is kept by asking the user's `playerIds`, not by storing a second key. `GroupLogic` writes: the pen holder
  (`AccessApi.canAtPath(actor, 'write', path)`) may do anything; an `admins` entry may add and remove members only.
  The pen is re-checked at every act, never trusted from the document (P29).
- **D6 — how a pack requires a group.** `requires.groups: [{ path, purpose, holder?, members? }]`. `path` must lie
  under the pack's root or a root it claims. `holder` is a title holder (`{ organization }`, `{ group }` or
  `{ office: <office path> }`); the installer grants title over the **group's own path** to it, so the group's pen
  is not whoever holds the surrounding extent (the lounge group holds `/world/lounge`, which contains the lounge
  group — without the deeper claim its members would hold their own roll). Absent, the holder is the pack's
  maintainers. `title` entries name a group by path. Today's `owner: { office }` becomes `holder: { office }` (S6).
  ⚠ #46: the installer treats a changed holder as a sale; every moved group and organization changes holder keys,
  so the deploy is a **content and parcels reset** (already ruled), and the wave adds no reconciliation code.
- **D7 — hires.** One `hire` document per filing at `<org>/hires/<n>`: the answers once, and `seats: [{ position,
  authority, state, note? }]` (a row per ticked job becomes an entry). The organization's turn serializes filing and
  deciding, which closes #195: the one-waiting-per-applicant-per-ad check and the write share the turn. **Readers:**
  at filing the keeper files a `readers` setting for the hire's own path — private, allowing the applicant — and the
  organization's holder reads as holder. *P23:* nearest setting wins, so nothing filed at `<org>/hires` or above
  governs a hire; and `title readers` refuses a path that holds a `filed` document (a filed record's readers are its
  transport's), so the organization cannot widen one. Both are tested at the setter and at the read. A direct
  appointment files a hire born appointed, as today. Guild admission writes the hire **and** adds the member to the
  group at the organization's `membership` position's roll path (W3's one roll).
- **D8 — votes.** A `vote` document lies under what asked it: `<case>/jury`; `<subject>/polls/<n>` (numbered);
  `<bill>/vote` for a bill; an election's under the election. ⚠ G4 for a bill's later versions and an election's
  closings — until ruled, the build files version *v* > 1 and closing *k* at a leaf derived the same way the
  current `about` string derives them and marks the line `TODO(G4)` in the wave's commit. Who may ask and end is the
  parent's keeper: `VoteLogic.ask` takes `{ under, as }` and is called by `CourtLogic`, `FloorLogic` and the poll
  act; the poll act asks the subject's pen. `electorate` is declared on the vote: `account`, `compact`, or a group
  path. Ballots key on the vote's path. `wipedWithAccounts` carries over unchanged (a legislature's vote goes with
  the accounts). `--in <parent>` uses the bodies' rule over the open votes' parent paths; absent, the show subject.
- **D9 — Speakers.** The three houses' seats in `content/bodies/legislature.yaml` become kept seats, as the Guild
  Master's is; `BodySeat`'s `office` arm and the office rows' `electedIn` field are deleted. The three
  `speaker-*-house` office rows **stay** (the law creates them; `office list` prints them) and `OfficeRegistry`
  answers their holder by asking the body's seat. One holder, kept in one place.
- **D10 — office holders, and offices under any body.** `office_holders` keys on the office row's **path**
  (`/compact/offices/archivist`, `/guild/moderators/offices/clerk`), unique. `OfficeCatalogue` loads `office`
  documents under any path (the kind is `in-tree: offices` already; the catalogue stops assuming
  `/compact/offices`) and is found through the body: `office list --in <body>` reads `<body>/offices/*`.
  `appointedBy` (a list after standing) names offices **within the same body** — a key resolves against the row's
  own `offices/` folder, and a kept seat is named by its house key. *P29, at the act:* `assign` checks that the
  actor holds an appointing office or seat **of that body**; a body's office can seat nobody into another body's
  office; and the one-Compact-character rule is read from a declaration document at `/compact` and applied only
  when the office's path is under `/compact`. `Events.OfficeChanged` fires for every body's office, through
  `CompactLogic`.
- **D11 — gigs.** The `contracts` row stays the record (escrow keys on `contractId`; unchanged). A gig contract
  gains `n` and `path`; `ContractLogic` files a `gig` document at `<board>/gigs/<n>` (the board's template path is
  already the pool's key) carrying what the board shows: the condition, the reward, the state, the contract id.
  The paper follows the row's state inside the board's turn. Soak step 1 (a lapsed claim reopens under the same
  number) holds because the number is the document's path.
- **D12 — a board's rules.** `audience` (a group path) and `postingFee` are fields on the `JobBoard` row. The pen
  over the place the board stands in is the pen over the row's path, because the row lies under that place's
  extent — no new check. The board decides (`canUse(actor)`, `feeFor(actor)`); `job` controllers render. The fee
  posts to the board's holder through the existing posting door.
- **D13 — the read at a place.** `AppLogic.settingAt(key, placePath)`: if the key's law parameter declares no
  `local`, return `setting(key)`. Otherwise walk `placePath` and its ancestors, nearest first, for a `local-law`
  document at `<ancestor>/<key>`; the first one wins; none → the root board. A bound is declared on the law clause:
  `parameter: { …, local: tighten-only | range | free, range: [low, high] }` (standing's `range` is the delegated
  dial's range; with `local: range` the same pair bounds a place). `setAt` refuses a value outside the bound with
  standing's `law-range`, refuses a key with no `local` with `set-by-law`, and admits the actor when they hold the
  seat the clause's `setBy` names **and** the place's title holder is an organization under `/compact` (*the
  Compact holds the ground*). A place held by anyone else is set by its own enactment — the document is the
  projection target, and no second writer is built (Deferred seams). `--at <place>` takes a path, or a locality's
  name or address, resolved to the place that claims that address.
- **D14 — the wiki.** A page name beginning `/wiki/` is split into namespace and slug by `WikiRegistry`'s one
  page-name parser; everything after is unchanged. A read that matched an alias reports it (`redirectedFrom` on the
  answer) and the controller says so (G10). A guild namespace is a `WikiNamespaceZone` row at `/wiki/<guild>` with
  `protection: editors` and a title claim held by `{ group: <the guild's roll path> }`; `mayEdit` at `editors` asks
  membership of the group holding the **longest-prefix** title over the page's path (today: `/wiki`'s). The CMS
  document tree lists `/wiki/<ns>` by asking `WikiApi` for the namespace's readable slugs and reads a page's
  source; a CMS write to a wiki path is G8.
- **D15 — the locality tree.** Locality rows move to `/address/<address>`; the address **is** the path below
  `/address`, so `_address` is derived and no longer authored on a Locality row (places keep theirs). `Locality`
  re-parents from `Idea` to `Zone` (non-spatial, as `Clade`) so a locality may hold localities. `/address` is a
  `FolderZone` row the platform ships, with a title claim held by `{ office: /compact/offices/surveyor-general }`.
  `AddressRegistry` indexes by path; `LOCALITY_CLASS` is unchanged.
- **D16 — the CMS tree.** No new backend. `/address` appears in the content tree (rows); `/compact/executive/…`
  appears in both as today (rows in content, documents in the document tree). Kept records appear in the document
  tree like any document, pruned by `AccessApi.mayRead` exactly as the tree prunes today. The one addition is the
  wiki listing in D14.
- **D17 — organization-held title, without a new boot entry.** The Ministry's title needs its organization
  resident. Preferred: the title read **loads the organization on use** from the path the parcel names (P7), which
  also lets the existing organization boot entries go (the ceiling falls). If the read is on a synchronous path
  that cannot await, the build stops there, adds the boot entry beside its six siblings, and raises
  `lint:boot-entries` only with a caller audit in the commit and a line in *Risks* for the owner.
- **D18 — packs and the species build.** Species pages answer at `/wiki/main/<species>` through D14's parser; W10
  adds one wire test over a species page by path.
- **D19 — `/corpo/<firm>` is a plain folder (W5).** *Question:* the G2/G3 ruling leaves the firm's own path a
  document (as `/compact/legislature` is the legislature's body) or a plain folder. *Choice:* a **plain folder** — no
  row and no document at `/corpo/<firm>`; the organization row at `/corpo/<firm>/organization`, the marks at
  `/corpo/<firm>/brands/<mark>`, the committee group at `/corpo/<firm>/groups/committee`, and the title claim on
  `/corpo/<firm>` (unchanged) is the pen over all three. *Reason:* the legislature's path is a document because a body
  has something to declare (houses, rolls, seats); a firm has nothing at its own path that its organization row and its
  `Corpo` mark do not already say, and a document there would be a second place to say it (lens 2: the ordinary case
  with no authoring). The CMS and `cd` show the folder from its descendants (W0's folder test). A firm that later
  needs to declare something at its path gets a kind then.

- **D20 — `/compact/executive` is a plain folder, and the PM's row moved in W6.** *Question:* the Ministry's row at
  `/compact/executive/organization/engineering` cannot be saved while the Office of the PM's row is the leaf at
  `/compact/executive` (`TemplateLogic.validateFolderLeafSave`), and W6b was to move that row. *Choice:* W6 moves the
  PM's row to `/compact/executive/organization/prime-minister` (46 files re-keyed; the standing pledge body
  `pledgedBy: /compact/executive` — a pledge's KEY and its word *executive*, not the row — is left as the branch's path)
  and `/compact/executive` is a **plain folder** (D19's reason: the branch declares nothing at its own path; the show
  subject is a document beneath it). W6b keeps the six. *Reason:* the lead's brief (*"if the folder/leaf invariant blocks
  it, do the PM-row move here"*); one move, no interim path for the Ministry.
- **D21 — the `/compact` declaration is a `polity` document.** *Question:* D10 reads the one-Compact-character rule
  "from a declaration document at `/compact`" and names no kind. *Choice:* a new kind `polity`
  (`content/kinds/polity.yaml`; `holders: compact-character | any`, `cites`), shipped `{ dir: polities, at: path }`, one
  document at `/compact` citing Offices Act 2.2. Asked ONCE (`CompactLogic.seatRefusal`), at every seating — an
  appointment, an election's, the harness's — by the nearest polity at or above the seat's path. It is also what
  `office … --in` names the Compact by (`--in` resolves among `body` and `polity` documents). *Reason:* P10 (metadata
  read by path is a document with a kind); lens 2 — a realm's polity declares its own rule with no code.
- **D22 — a body's office waits for its own appointer.** *Question:* who carries a guild office's duties while its
  appointer (the Guild Master) is vacant. *Choice:* nobody — the Prime Minister's fallback (Offices Act 2.3) applies
  only to offices under `/compact`; a guild office with its seat vacant cannot be filled until the seat is. *Reason:*
  D10's P29 (*a body's office can seat nobody into another body's office*). ⚠ The charter's 1.2 gives a vacant Guild
  Master's duties to the guild's caretaker (the Clerk of the Courts); whether that reaches the Guild Clerk's seating is
  an open line for the owner.
- **D23 — the merit pledge stays the BRANCH's (`pledgedBy: /compact/executive`).** *Question:* W6 moved the Office of
  the PM's row off `/compact/executive`; does B.3's pledge now name the row? *Choice:* no — it names the executive
  branch's folder, unchanged. *Reason:* lens 1 (derivable): B.3's text says *"pledged by the executive"*, the branch,
  and `pledgedBy` is only a ledger key and its word (`standing pledges executive`) — no authority is read off it (the
  award is gated by `keeps(chamber)`, the PM's seat). Lens 5: the same command answers. Comments updated only.
- **D24 — an organization's word is the shortest trailing part of its ADDRESS.** *Question:* the W3c-carried defect
  (a firm's word was `organization`). *Choice:* an organization's address is its path, or its folder's when its row is
  the folder's `organization` row (`/corpo/goodkin/organization` → `/corpo/goodkin`); its word in a `house
  applications` list is `GrammarApi.shortestSuffix` of the address among the listed organizations' addresses, and in
  the applied notice its address leaf. The resolvers (`at` on `house application`/`decline`, and `findOrganization`
  behind `house appoint|applications|roster … at`) accept a trailing part of the path OR of the address — so
  `goodkin`, `goodkin/organization` and the whole path all answer. *Reason:* lens 2 (the clearest word is the firm's
  own name-folder) + P12 (the one path rule, `pathAmong`, both ways). ⚠ The notice is not compared among ALL
  organizations — `StuffApi.findByMixin` is gated to its listed callers and widening it is not this wave's; a
  collision of two address leaves answers `at` with the ambiguous refusal that names both houses.
- **D25 — the six move as a PREFIX, their documents with them.** *Question:* the Receivership's documents
  (`/compact/capital/terms|splits`) and the three feeds (`/compact/{trade,treasury,press}/feed`) sat under their
  organization's path; the legislature keeps a house's namespace BESIDE its row (`/compact/legislature/capital`).
  *Choice:* a pure prefix move — `/compact/<name>…` → `/compact/executive/organization/<name>…`, documents, feeds and
  the `/compact/…/capital` title extent included. *Reason:* the plan's *"pure move"*; lens 5 (the same shape answers
  the same reads); `lint:folders` stays at 289 (a sibling namespace would have added subject folders).

- **D26 — an election's votes under the election (G4 as built).** *Question:* G4 names one vote per election
  (`<body>/elections/<n>/vote`), but an election opens a ranked vote per round (a runoff, a reopening) and a separate
  closing count. *Choice:* under the election's own path (`<body>/elections/<house>/<n>`): the ranked vote at `vote`,
  then `vote-<k>`; the closing count at `closing`, then `closing-<k>`. A named vote is asked ONCE — a second ask at the
  same leaf is a thrown defect, never an overwrite. *Reason:* G4's path for the first; the bill's `votes/<version>` is
  the nearest pattern (one vote per thing that re-opens it, numbered by what re-opens it).
- **D27 — `Case` and `Vote` survive as named value objects over their kept documents.** *Question:* the plan retires
  both classes; W2 replaced `Hire` with an interface. *Choice:* the Mongo `Document` base, the collection and the
  counter go; each class stays a value object built from its document (`new Case(path, data)`, `toData()`), keeping
  its reads (`isOpen`, `seatWords`, `getSecrecy`, `isDue`). *Reason:* the reads are the record's own (P13); an
  interface would scatter the same getters into two logic singletons. Not new substrate (B1): the same file, one
  concept, no statics added (`lint:lib-statics` 327 → 327).
- **D28 — `poll ask` asks under the show, by the show's pen.** *Question:* D8's *"the poll act asks the subject's pen"*
  with `--in` on every act. *Choice:* `poll ask` asks only under `/compact/executive/show` and is gated by
  `AccessApi.canAtPath(actor, 'write-document', show)` — the Office of the PM's, so the host is whoever holds the PM
  seat (the program gate retires from polls). `--in` is a verb-level option, so `poll ask … --in` is REFUSED
  (`poll-asked-under-show`), never ignored. *Reason:* requirements (the show follows the seat); asking under another
  subject would be a new class of asker — a product gap, not invented.
- **D29 — a vote's owner and `--in` words derive from its path.** *Choice:* a jury (kept at `<court>/cases/<n>/jury`)
  is *case n at the court* (its court's leaf), `--in cases/<n>`; any other vote *the <parent's leaf>* (*the show*).
  `--in` resolves by `pathAmong` over the parents of the votes the poll surfaces see, open or closed (so `poll <#>`
  reads a closed one). *Reason:* the transcript's words (*Case 1 at the court*, *the show*, `--in cases/1`); the
  bodies' rule (P12).
- **D30 — a case's readers, and its card keys.** *Choice:* at filing, `setReadersFor(case, { private, allow: the
  accused CHARACTER's identity path })` (the character the act fell on; a guest's case allows nobody); the court's
  holder reads as holder. Card keys are named as their fields (`filedOn` = `<matter>:<entry>`, `respondentKey`,
  `moderator`, `state`) — the kept fake and the store then agree. `AccessApi.setReadersFor`'s gate gains `CourtLogic`.
  *Reason:* D7's mechanism, as the requirements ask.
- **D31 — what standing changed of the show ruling (⚠ for the owner).** (1) The three **show-moderator seats are
  superseded** by standing W4 **D42** (*the stream is moderated by constables*; the studio's seat was deleted) — not
  re-created. (2) **The lease is not built**: the shipped use-grant (`ParcelApi.grantUse`) is a residence tenancy door
  whose holder is a player and whose one caller is `LettingWarren`; no manifest shape or verb grants an ORGANIZATION a
  lease — a product gap (new substrate). Pantera's Box Studios keeps title and operates the set and green room. (3)
  **The crew jar stays the studio's**: a jar's house is the `Business` operating its room, and the Office of the PM is
  an `Organization` (no premises, no operating account) — it cannot keep a jar without the lease and a class change.
  (4) **No appropriation to repeal**: `packages/content/compact-law` holds no studio appropriation (grep at W7, after
  standing) — no law draft. What applies and is built: the show subject at `/compact/executive/show`, *The Show*,
  held by the Office through `/compact`.
- **D32 — the docket line keeps the court build's shape (⚠ wording gap).** The W7 transcript's ` 1. a player — mute —
  Harassment (Moderation Act 3.2) — 7d proposed — filed — hold ends in 3d` is a different docket shape and a rule
  citation no system produces; W7's change is the numbering, so the shipped line stays (`  1  a player  muted in …,
  rule 2 · proposed 7 days   filed   hold ends in 3 days`). The poll list drops its *Open polls:* head (the
  transcript's two lines name their owners).
- **D33 — the crawl keys a poll by its parent.** Two parents now share *poll 1*: `StreamLogic`'s ticker matches a
  poll on the overlay by (jury, number, question) and keys it `court:<cases/n>` / `poll:<parent>:<n>`.
- **D40 — W8: the board's holder is the PLACE's title holder (⚠ D12's premise was false).** D12 says the row lies under
  its place's extent; no shipped row does (a thing's row is `<root>/thing/<name>`, the place's is
  `<root>/place/<name>`, and both sit under the city's extent). *Choice:* `JobBoard.getHolder()` reads the title over
  the place the board stands in (its container — the owner ruling literally: *a thing in a place is governed by that
  place's title*); the saxonberg pack ALSO titles the members' board's row path to the guild, so the pen that edits the
  rules (the row's) is the same holder. Deciding limb: requirements (owner ruling 1) + lens 7. ⚠ A second board with
  rules needs the same title line until rows can lie under their place.
- **D41 — W8: how the posting fee moves.** *"Posting charges the fee to the board's holder"* (drive 34) read with the
  Costs table (*the posting fee goes to the board's holder*): the POSTER pays, the HOLDER receives. From the account
  that funds the gig (a business's for `--business`), through the contract's own escrow — held, released to the
  holder at once, both legs by `postTransaction` (`escrowHold`/`escrowRelease`; no new money door) — after a bounty's
  stake is held, so a refused fee lets the stake go and nothing is posted. The holder is paid into: a player's primary
  account (none → refused, the payout's no-silent-sign-up rule), a business's operating account, any other
  organization's own (opened at the payer's bank on first need — *your first account opens where your first money
  comes from*, the gig payout's rule). A group, an office or untitled ground cannot be paid: the post is refused
  (`job-fee-no-payee`). An exclusive post's funds check counts the fee. Lens 6.
- **D42 — W8: the transcript's *"(held in escrow)"* on an exclusive gig (⚠ product gap).** Escrow is unchanged
  (requirements, D11): an exclusive gig's reward is held at CLAIM. The line reads *"… for 10 zorkmids (held in escrow
  once it is claimed)"* for an exclusive gig and *"(held in escrow)"* for a bounty — lens 3a (the fiction cannot
  betray itself) over the transcript's words; drive 32/33 assert the hold at Bob's claim.
- **D43 — W8: #221 by a phrase reward.** The binder stops a phrase at the FIRST later preposition, so the view's
  `reward` became a greedy phrase (`2 hours for 10`) and `JobPostController.lastFor` hands every `for` but the last
  back to the condition. No binder change (nearest pattern: the condition phrase already parsed in the controller).
- **D44 — W8: a gig is named by its board's number everywhere, and by its paper's path from anywhere.** The hex
  contract-id prefix is gone (no shim). The browse shows `[n]`; the backhaul read (`job --origin`) adds *on <board>*
  (its numbers are other boards'). `job fulfill <#>` matches the claims you hold (the drop has no board). ⚠ A gig's
  paper path also names it (`job complete <board>/gigs/3`) — the haulage carter turns in at a drop whose board is not
  the gig's, which a hex id did before; a path word, the build's own grammar. ⚠ Product gap: an open bounty you have
  not claimed can no longer be `fulfill`ed by number (no board to number against) — it is turned in at its board with
  `job complete <#>`.
- **D45 — W8: who may not use a board is refused by the board, at the logic too.** `JobBoard.canUse` /
  `useRefusal`; the controllers refuse bare `job`, `post` and `claim`; `ContractLogic` refuses post and claim (an NPC
  never passes a controller), filters the backhaul read, and the public crawl skips a board with an audience. Complete,
  abandon and fulfill are not gated — a member who leaves the guild may still finish or walk away from a claim.
- **D46 — W8: the gig's paper.** Kind `gig` (`filed: kept`; keys `contract`, `state`); filed at post in the board's
  turn (`papers`, a `SerialQueue` keyed by board — outer to the store's folder turn, never inside the contract's
  section) and re-filed after every `claimRecord` flip; `n`/`path` on the contract row. Readers: on a board with an
  audience, private to the group (`setReadersFor`, gate widened to `ContractLogic`). `wipedWithAccounts: true` — the
  `contracts` collection is wiped nightly, so the paper goes with it.

---

## ⭐⭐ Host placement

| new thing | host | what it claims about the host's other members | flag |
|---|---|---|---|
| `getHomePath()` | `lib/character/Avatar` | every body a player wears has the account's home; a guest answers null | **Q1** |
| home default in `getHome()` | `WorkspaceMixin` | an NPC that is shelled keeps `/` — it has no home | none: a narrowing by `isAvatarStuff` *inside* a mixin on `ShelledCharacter` is the test's first form. It is honest only because the home is the Avatar's method and the shell merely reads it; if review reads it as a guard, `getHome` moves to an Avatar override |
| `audience`, `postingFee` | `JobBoard` | every board may have rules; one does at launch | **Q4** |
| `local` | a law parameter clause | every legal parameter may be local; one is | **Q5** |
| Zone base | `Locality` | every locality is a folder and inherits Zone's spawn fields (`stocks`, `favours`) and `wire` | **Q2** |
| `office` owner kind | `ParcelOwner` | any extent may be held by a seat directly | **Q3** |
| `admins` | `group` document | any group may delegate | none (opt-in data, absent when unused) |
| show-moderator seats | the Office of the PM's row | the Office employs | none — owner ruled |

**The P2 questions, with shares** (put to the owner at the once-over; `/build` does not start a wave that depends
on an unanswered one):

- **Q1 (W0).** `getHomePath()` on the player family root `Avatar` — 100 % of hosts have a home. The alternative is
  `Character`, where every NPC answers null (0 % yes). P13 asks whether a home is something *a person* has; the
  requirements say homes are players' only. Avatar, or Character?
- **Q2 (W11).** `Locality` becomes a Zone so localities can nest. It inherits `stocks`, `favours` and `wire`, which
  0 of the shipped localities will set. Accept the inherited fields, or keep localities flat (no
  `/address/a/b` rows — step 38b then cannot add a nested locality)?
- **Q3 (W3).** A parcel may be held by an **office** directly (so an office-owned group needs no organization
  invented for it: `soul`, the five corpo committees). About 6 of the shipped title claims would use it. Or should
  each such office get an organization, as the ministers have?
- **Q4 (W8).** `audience` and `postingFee` on every `JobBoard`; 1 board of those shipped sets either.
- **Q5 (W9).** `local` on every law parameter; 1 of standing's parameters sets it.

---

## Convention conformance

- **`props:`/`cast:`** — the members' board is placed by its room's `props:`; no `container:`, no `populates:`.
- **Locations, not rooms** — no new place class; the members' room exists.
- **Persistence per content (P6).** Per new persisted thing: collection · reset rule · dependency · empty share.
  - `hire` → `documents` · kept (no `wipedWithAccounts`; `hires` is `keep` today) · names an applicant whose account
    wipes nightly — as `hires` does today, unchanged · n/a.
  - `group` → `documents` · **wiped with accounts** (`wipedWithAccounts: true`) for a group under `/home`, kept
    for a pack's group (re-ensured at install) · a kept group's `members` name accounts that wipe: the installer
    re-ensures a pack group **empty of players**, as `groups: wipe` does today · n/a.
  - `case` → `documents` · kept (as `court_cases`) · points at `moderation_events` (check its `reset:` at W7) · n/a.
  - `vote` → `documents` · `wipedWithAccounts` exactly as the `votes` row carries it today · `ballots` carries the
    same marker · n/a.
  - `gig` → `documents` · **wiped** (`wipedWithAccounts: true`): `contracts` is `wipe`, and a kept paper over a
    wiped contract goes stale the first night · contracts, bank_ledger · n/a.
  - `local-law` → `documents` · kept · none · n/a.
  - `office_holders.path` → same collection, `wipe` · none · none empty.
  - ⚠ Soak step 3 (*nothing at a home or a guild's path is renumbered across three resets*) holds because numbers
    come from the documents that survive; a folder emptied by the wipe starts again at 1, as bills do.
- **Namespace axes** — `/address` is a new top-level root answering *where, by address*; it holds rows of a kernel
  class and is claimed in the platform manifest. `/compact/court`, `/compact/executive/show`,
  `/compact/committees/…` are documents under an existing root.
- **Module scope, import boundary** — no new module; `DocumentLogic` reads no file. `lint:module-scope`,
  `lint:imports`.
- **Module categories** — one new file only: `platform/idea/catalogue/DescriptorBankCatalogue.ts` (a catalogue,
  an existing category). No free helper, no new Api.
- **Verbs on objects** — a board's `canUse`/`feeFor`, a group's membership acts on `GroupLogic` (a document has no
  object; the keeper is its logic — the floor's precedent).
- **P3 refuse/skip/throw** — every `--in`/`at`/`--at` miss is a refusal row; a missing group named by an audience is
  a refusal naming the path (never an empty audience); `fileKept` with the wrong keeper, a non-kept kind or a
  malformed `where` is a typed throw; `settingAt` on an unknown key throws as `setting` does; the index drop logs
  each drop and each failure.
- **P4 no duck typing** — the home read narrows with `PlayerApi.isAvatarStuff`; no `?.()`.
- **P5** — covered in *The command layer*. The `cd` folder test and `JobPostController`'s condition parse are the
  two places a controller decides today; W0 moves the first, W8 moves the `watch` grammar's split onto the
  contract's condition vocabulary it is *"parsed … against"*.
- **P7 load on use** — offices under a body load when the body is asked; a `local-law` document loads by path on
  the walk; D17. No boot entry is added.
- **P18** — W4 deletes `unique: true` from three kind declarations: a declared rule, not a default; nothing else is
  cut for equaling a default.
- **P19** — `DescriptorBankCatalogue` copies `NameBankCatalogue`; the reason for that shape (a bank is read by
  path on use, edits go live by `forget`) holds — the header of `DescriptorBank` says so itself.
- **P21** — no class gains a member cluster: the largest addition to one class is S3's four doors on `DocumentApi`.
- **P22** — no shim anywhere. Six collections retire with no read-back; `managed:` is not parsed; old flat
  organization paths answer nothing. Deploy: reset `content`, `documents`, `parcels`, `office_holders`,
  `app_settings` (W9 only if a key moved — none does), and let the #281 step drop the retired six.
- **P26** — before each move wave, grep the **segment names** of the folder being moved under `**/__tests__/**`
  and `packages/wire`: `Locality` (W11), `descriptor-banks` (W1), `corpo/Brand` (W5), `compact` + each of the six
  organization words (W6b). List the hits in the wave's commit.
- **P27** — no outside input.
- **P28** — W7 narrows who ends a vote (the parent's keeper). Producers of a closed vote: `poll end`, the court's
  verdict and lapse, a bill's certification, an election's closing, the clerk's end. Each is listed in W7 with what
  it calls.
- **P30** — nothing here is for one connection.

**Lint gates this build must pass:** `lint:family` in full at each stage's end; per wave at least `lint:schema`
(retired collections, `gen:schema` re-run), `lint:document-kinds`, `lint:folders`, `lint:row-repeats`,
`lint:content-refs`, `lint:untitled` (every new root and group path is claimed), `lint:instanceable`,
`lint:data-ideas` (`Locality` leaves the Idea census — the ceiling falls), `lint:boot-entries`, `lint:lib-statics`
(`ParcelRecord.homePathFor` — if it is at the ceiling, the caller audit is: its callers are `Avatar.getHomePath`
and the four string-only sites; none is the author surface the gate protects; if that does not hold, make it a
method on `AccessRegistry` reached through `AccessApi`; ⛔ never `@internal`), `lint:object-verbs`,
`lint:person-keys` and `lint:lineage-keys` (member keys are identity paths), `lint:descriptors`, `lint:tropes`,
`lint:command-views`, `lint:one-word`, `lint:reason-rows`, `lint:controller-decisions`, `lint:duck-typing`,
`lint:template-scans` (`check-descriptor-banks.ts`'s entry changes), `lint:wizard-axis` (no new `isWizard`),
`lint:committees-are-players`, `lint:eval-surface`.

---

## Waves

Every wave ends at one commit, staged by name, pushed. Each wave's gate is `pnpm test:near` + the touched packs'
vitest + the lints named. `pnpm gen:schema` runs in any wave that touches `packages/server/src/schema/`.

### Stage 1

**W0 — one home; the CMS; stale indexes; authorship.** *Implements D1, D4. Needs Q1.* **✅ done (415a008f92)**
1. `ParcelRecord.homePathFor`; `Avatar.getHomePath`; replace every site in Grounding W0; delete both `homeOf()` and
   `AccessLogic.homeKeyOf`.
2. `Workspace.getHome` and the setting's default; `CdController` loses its folder test to the trees.
3. #342 in `CmsLogic.listTreeImpl` and `CmsLogic.read`; #281 in `PersistenceManager` plus the `retired:` list
   (empty until W1); the #247 wire test.
- *Files:* `lib/parcel/ParcelRecord.ts`, `lib/character/Avatar.ts`, `lib/shell/Workspace.ts`, the files in
  Grounding W0, `platform/idea/cmd/shell/CdController.ts`, `platform/idea/api/CmsLogic.ts`,
  `backend/PersistenceManager.ts`, `docs/subsystems/shell-workspace.md` (the setting's default).
- *Acceptance:* drive 1–5; `rg '/home/\$\{' packages/server/src --glob '!**/__tests__/**'` returns only
  `ParcelRecord.ts`; a unit test stages an undeclared index and sees it dropped and logged.
- *Commit:* `build(paths W0): one home — getHomePath, cd ~, the CMS listing, stale indexes dropped`.
- *Note (W0):* `homePathFor` landed on **`ParcelApi` → `ParcelLogic`**, not as a `ParcelRecord` static — a static
  there rose `lint:lib-statics` (332 → 334, the lint's own rule: author-callable → an Api), so the rg acceptance
  returns `ParcelRecord.ts` + `ParcelLogic.ts` (the rule's two halves). `cd` prints the transcript's *"You are in
  …/ (your home)."*; the folder test asks a Zone template **or** `DocumentApi.foldersUnder(parent)` **or** your home.
  ⚠ `cd -s ~` (drive step 2) cannot land — the source tree has no `/home/<key>` (Risks): a product gap. #247 is a unit
  test over the CMS's REST shape (`tagActingAuthor`), not a wire test; the `retired:` list is
  `src/schema/retired/collections.yaml` (its own folder, so no `<collection>.yaml` reader mistakes it for a doc).

**W1 — descriptor banks as documents; the blueprint cache deleted.** *Implements S2.* **✅ done (41f0aa8041)**
1. `content/kinds/craft/descriptor-bank.yaml` (platform); `DescriptorBankCatalogue`; `RecognitionLogic` and the
   other readers (verify `Identifiable`, `Appearance`) read through the catalogue; arcana's six files ship as the
   kind at `/system/arcana/descriptor-banks/<name>` (verify arcana's root in its `pack.yaml`).
2. Delete `DescriptorBank`, `PackLogic`'s branch, `schema/descriptor_banks.yaml`; point `check-descriptor-banks.ts`
   at the shipped kind's directory through `pack-roots.ts`.
3. `BlueprintCatalogue` derives in memory at first use and persists nothing; delete `schema/blueprints.yaml` and
   `Blueprint`'s collection; add both names to the `retired:` list.
- *Acceptance:* drive 6, 7; `lint:descriptors`, `lint:schema`, `lint:document-kinds`; a wire test that the wand's
  look is byte-identical before and after for a seeded wand.
- *Commit:* `build(paths W1): descriptor banks are documents; the blueprint cache is gone`.
- *Note (W1):* an item now cites its bank by PATH (`descriptorClass: /system/arcana/descriptor-banks/<class>`;
  the wand's moved off a `Wand.ts` initializer onto the wand KIND row) and the setter `ensure`s it, so the sync
  render finds it resident; the bank's key — noun and draw seed — is the path's leaf, so looks are unchanged
  (unit test `DescriptorBankDocument.test.ts`, not a wire test: no world boots in W1). The catalogue's `forget`
  re-reads resident banks (a dropped one would blank every look until re-cited). Surprise: the new catalogue is
  `commons`, so `COMMONS_CEILING` rose 46 → 47 (caller audit in the gate) — for the lead to confirm. Retired
  collections for `retired:`: `descriptor_banks`, `blueprints`.

**W2 — the kept transport; hires under their organization.** *Implements D2, D3, D7. The transport lands here
because hires are its first new consumer; bills move onto it in the same wave.* **✅ done (d503f76d87)**
1. `filed: kept` in `DocumentKind`'s `FILING_TRANSPORTS`; `fileKept`/`readKept`/`listKept`/`findKept` and the
   sequencer in `DocumentLogic`; `bill` and `election` re-declared `filed: kept`; `FloorLogic` onto `fileKept`;
   delete `fileInBody`, `highestNumber`, the `body` transport.
2. `content/kinds/hire.yaml`; `EmploymentLogic`'s hiring half onto it with a per-organization turn; the readers
   setting per hire; `title readers` refuses a filed document's path; delete `Hire`, `claimHire`,
   `schema/hires.yaml`.
3. `house application(s) … at <org>`; the client's `front/Hiring.tsx` and `@saxonberg/types` if they carry `n`
   alone (verify).
- *Acceptance:* drive 14–16 (17 waits for W3); a unit test files two applications in one tick and sees one; a
  test that the organization's holder cannot widen a hire's readers, at the setter and at the read; the floor's
  existing tests green on `fileKept`.
- *Commit:* `build(paths W2): the kept transport and one sequencer; hires under their organization (#195)`.
- *Note (W2):* D3's keeper check lives at the **Api face** (`KEPT_CALLERS` = per kind `AllOf(FromModule(keeper),
  Custom(args[0] === kind))`), so no per-keeper statics. The sequencer reads the store **inside the folder's
  turn** (no in-memory top) — so a wiped folder numbers from 1 again, as the floor's bills did. D7 vs the
  requirements: *"only two people"* wins over *"the organization's holder reads as holder"* — a kept record's
  own setting reads by the org's **seat** (the `/ops` rule), never its staff/members; `title readers` refuses
  only **kept** paths (not every filed kind — nothing else files readers). A filing across two houses is two
  hires and `job apply` prints one transcript line per house; `job withdraw <#>` / `house application <#>`
  refuse a number two houses share (`at <house>` resolves by `pathAmong`, then name). Hire seats are mutable (no
  `events` ledger). Surprise: every unit test that appoints at a reviewed seat now needs the kept fake
  (`lib/document/__tests__/kept-fake.ts`); the wiki-spoiler snapshot had been stale since W1.

**W3 — groups by path.** *Implements D5, D6, S6. Needs Q3.* **✅ done (0d3f4b8665)**
1. `content/kinds/group.yaml`; `GroupLogic` and the managed provider onto documents; `GroupRegistry` routing;
   `ParcelOwner`'s `group { path }` and `office { office }`; `AccessRegistry`'s dispatch; delete `Group`,
   `GroupOwner`, `schema/groups.yaml`, every `managed:` site in Grounding.
2. `PackLogic`: the manifest shape and the group-path title grant. Every manifest that requires a group moves
   (the build lists them with `rg -l 'groups:' packages/content/*/pack.yaml`): `<pack root>/groups/<name>`;
   corpo committees at `/corpo/<firm>/groups/committee`; `soul` under `/compact/committees/`; the platform's
   `wiki-editors` and the two axis groups under `/platform/groups/`. ⚠ `AccessRegistry`'s archwizard logic is
   untouched except the group it looks up being named by path.
3. The guild: `/guild/moderators/members` required by the saxonberg pack, held by the guild's organization; the
   body's house `roll: { group: /guild/moderators/members }`; admission through the ad adds to it (D7).
4. The `group` controllers; `title readers --allow`, `title transfer --group`; subjects' audiences, vote
   electorates and namespace editors take a group path.
5. #265: the listener calls `refreshGroups` on the mixin's host through a bound reference that is a promise in
   every case, and awaits nothing it does not own; add the test that fires a change on a host whose method returns
   through the proxy.
- *Acceptance:* drive 8–13, 17; `lint:untitled`, `lint:person-keys`, `lint:committees-are-players`; no `managed:`
  in `packages/` outside history docs.
- *Commit:* `build(paths W3): a group is a document at a path; the pen is its owner (#265)`.
- *Note (W3):* the controllers needed an Api to write through, so `GroupApi` GAINED statics (plan said none): the
  verb's acts `named/make/add/remove/setRole/roster/disband/rename/mine` (actor from context, pen asked at the act),
  `rollOf`, `nameOf`, `groupsOf`, `dropMember`, `ensureMemberForTest` (`@TestOnly`); `ownsGroup` and
  `ParcelApi.resolveOwnerRef` deleted. A path ref is read by `GroupLogic` itself (readKept admits only the keeper);
  `ManagedGroupProvider` is the listener table only. Decided: the maker is the group's first member (renown, `~name`);
  a roster shows to the path's readers AND the group's own people (drive 13 — the guild's books are its seats');
  a bare name means your own `~/groups/<name>` first; group-path grants come after one precondition pass and are not
  themselves asked (statically fenced); `canMutateZone` on a group-held extent = the pen at the group's path, one
  level (a roll never holds its own pen); a membership `Position` gains `roll:` (the guild's). Also took the
  transcript's two subject lines (`subject-made-home`, `subject-not-found`) and the `--allow` line. Surprise: W2's
  `fileHire → setReadersFor` breaks test-fixtures' `stall.test.ts` (no access registry in that suite) — not fixed here.
- **W3b ✅ (1eedc50bc9)** — kept records refuse the plain `delete` (`document-kept`); a fifth kept door
  `DocumentApi.deleteKept(kind, path)` gated by `KEPT_CALLERS` (no new Api), and `GroupLogic`'s `disband`/`rename`
  strike through it. `stall.test.ts` lacked W2's `installKeptFake` (a suite cause, not a `fileHire` ordering defect);
  the fake gains `deleteKept`. Rulings (3)/(4): `house applications` rows read ` 4. Bob — member — waiting` (the
  position's noun, so the guild reads `member`; head line kept); the applied notice ends `house application <n> at
  <org-key>` (the org path's leaf, which `at`'s name resolver takes).
- **W3c ✅ (c224385e33)** — *one guild list* (rulings 1+2 after Stage 1): a seat that names its `roll:` keeps NO `Employment`
  record — admission through the ad writes the group (and the hire, the record of how you came in); every holder read
  answers from the group: `Organization.seatsOf` (now async — the person's seats), `EmploymentApi.rollOf`/the roster
  (`seatHolders` lists the group, each decorated by their latest appointed hire if any), `requires.member` (hiring from
  the guild), `opensBooksTo`, `mayReadRoster`, the TPA issuer, the score glance (`Employed.getMemberships()` — the
  groups you are on, each mapped to the nearest organization ABOVE the group's path naming it as a roll). The sync
  holder read skips a roll seat by construction. `job quit <guild>` (and the fire/quit funnel) drops you from the
  group; `group remove` is the same one list. The members' door names `{ group: /guild/moderators/members }` — a new
  `AccessRecord` entry shape (its documented attach point) read off the body's resident groups, sync. Per-member
  record needed: none — the shipped `member` seat has `wageRate: 0`, no shifts, no grants, no keys; only `issuedBy`
  (the TPA ticket), which still fires at admission. Also: `house applications` rows end ` — <org leaf>` when the list
  spans several organizations; **marks are public to read** as a rule of the KIND (`CmsLogic.canRead`: a row whose
  class is `Brand`, wherever it lies — no readers setting, the firm's folder stays its pen's); the reviewer words are
  *the Guild Master*; `ls` marks folders with `/`; the *felling axe .* space was the wire harness's `plain()` (a tag
  becomes a space), not the game — fixed in the drive's `squash`.

**W4 — words a pack ships.** *Implements S7.* **✅ done (85b01ae5e7)**
1. Drop `unique: true` from the three kinds; `PackLogic`'s install-set check and `DocumentLogic.ts:496` follow the
   declaration (no code change if they read it; verify). `pathNamed` on `DocumentCatalogue`; `AppStore.lookup`,
   `FormationCatalogue`, the trope by-word read answer a tie with the paths; printed names use
   `GrammarApi.shortestSuffix`.
2. Archetypes: `PackLogic` refuses a second archetype id at install, naming both packs (the line is the
   requirements' transcript line); `ArchetypeCatalogue` throws on a duplicate it still meets.
3. #207: write the failing wire test first (`fit felling-axe` in a booted world). Then diagnose, in this order:
   whether the catalogue singleton is first reached before the trade packs' rows are installed and never
   invalidated; whether `findByClass` sees rows under `/trade/…`; whether the `fit` path asks a different
   dictionary. Fix at the cause; if the cause is a boot-time warm, the fix is load on use, never a boot entry.
- *Acceptance:* drive 18–20; a test-fixtures pack ships a second `clock` listing and a clashing archetype behind
  the wire harness's pack switch.
- *Commit:* `build(paths W4): app listings, tropes and formations by suffix; archetype clash refused (#207)`.
- *Note (W4):* the archetype refusal is DECLARED — `archetype` became `keyworded: { unique: true }` (no PackLogic
  branch; the write funnel refuses too, and label words are claimed with the id); the flat-key error is now the
  requirements' install-log line for every kind. A license is keyed by the listing's PATH (else two priced `clock`s
  share one); printed listings use `shortestSuffix` over the store's paths (a per-line runtime cache for the sync
  lapsed line). `AppStore.lookup` answers `NameAnswer` and is asked before the app-name rule; `pathOfWord` deleted.
  Nothing reads a trope by word — only `unique` dropped. ⭐ #207's cause was not timing: agent-rows' `--fix` cut
  `channel: skill` from 87 Discipline rows and the raw-read catalogue dropped them; fixed on master by 190a4b61d0
  (12-04, an hour after the drive found it). The W4 test reproduces the exact *went-wrong* on that code. Gaps: no
  shipped `clock` app, and no harness extra-pack switch — the clash fixtures live in unit tests (a clashing archetype
  in test-fixtures would fail that whole pack in every test world).

**W5 — marks under their owner.** **✅ done (22759178f0)** *G3 ruled — the legislature pattern:* each firm's `Organization` row moves from
`/corpo/<firm>` to `/corpo/<firm>/organization` (`/corpo/<firm>` becomes a folder; re-key every reference to the
firm's path — its title claim, account, committee group, `owner:` on marks — P26 list first); each `Brand` row moves
to `/corpo/<firm>/brands/<mark>`; an independent business's mark is a `Brand` row **beside** its business row (a
sibling under the same `idea/` folder). Content reset at deploy. Also, independent of the ruling: `CorpoCatalogue` reads marks wherever they lie by template-path infix (as `MaterialApi`
selects materials), `brand:` references name a mark by path or by word when unique (S7's rule), and the lounge's
two signs read the same (drive 21).
- *Note (W5):* `/corpo/<firm>` is a plain folder (D19); the org row, `brands/` and `groups/committee` sit under it and
  the unchanged claim on `/corpo/<firm>` is the pen over all three (`ParcelRegistry.grant.test` asserts a mark path).
  Marks are found by **class** (`Template.findByClass`), not an infix — an independent's mark beside its business
  shares no folder with a firm's; keyed by path, `key` is the leaf (`Brand.key` retired), owner = the firm folder else
  the row's `owner:`; the ~25 `brand:` words resolve unchanged (`pathAmong`). Per row: 13 firm marks → `brands/`;
  Crowsfoot (no owner) and Greywater (a corpo with no firm folder) beside their businesses in `test-fixtures`;
  ⚠ `flag-terminus-city` (a polity's mark) stays at `/stuff/idea/corpo/Brand/` — no ruled home (gap). `lint:folders`
  learned that a plural family folder is the family's (`brands/`), which also reclassified 17 existing plural folders →
  subject ceiling 313 → 301 (lead to confirm the rule). P26 list: 131 grep lines → 24 files changed by meaning
  (parcel/extent citers of `/corpo/<firm>` stay). Fixed Ship.register (kept fake). Pre-existing reds left:
  `SubjectCatalogue.test` ×2 (`subject-made-home` vs `subject-no-pen`, W3's area).

### Stage 2 — after `origin/build/standing` merges

**Checkpoint (before W6):** merge master into `build/paths`; write the impact line. This plan assumes from
standing, and the build re-verifies each before W6: `Office.appointedBy` is `readonly string[]`;
`OfficeRegistry` exposes `holderOf`, `holdsOffice`, `appointersNow`, `officesOf`, `office`, `offices`, `roster`,
`assign`, `vacate`, all keyed `officeKey`; a Sergeant at Arms office row exists; `AppApi.projectLaw`/`lawFor`,
`LawCatalogue`, `LawParameter` with `getRange`/`isDelegated`/`getSetBy`; the `set-by-law` and `law-range`
refusals and `ConfigSetController` rendering them; `ContractLogic`'s breach path and `ContractRecord.lapsesOwed`;
`FloorLogic` +502 lines (re-read its filing and seating before touching either — W2's move onto `fileKept` will
conflict here; resolve by re-applying W2's edit to standing's version); `VoteLogic` +5; `Body.ts` +18.
⚠ Stage 1's W2 and W3 edit `FloorLogic`, `VoteLogic` and `PackLogic`, which standing also edits: expect conflicts in
those three files and budget for them in the ledger.

**Stage 2 checkpoint — verified (2026-12-18, at the merge of master `53dcb43324`):**
- ✔ `Office.appointedBy` is `readonly string[]` (`lib/governance/Office.ts`).
- ✔ `OfficeRegistry` (`platform/idea/registry/OfficeRegistry.ts`) has `holderOf`, `holdsOffice`, `appointersNow`,
  `officesOf` (by playerId), `office`, `offices`, `roster`, `assign`, `vacate`, keyed `officeKey`.
- ✔ Sergeant at Arms: the office row `compact/offices/sergeant-at-arms.yaml` and its organization
  `compact/legislature/organization/sergeant-at-arms.yaml` (platform pack; Offices Act S.10, the floor deputy seat).
- ✔ `AppApi.lawFor(key)` / `AppApi.projectLaw()`; `LawCatalogue` at `platform/idea/catalogue/`.
- ✔ `LawParameter` — in `lib/governance/Law.ts` (not its own file) — with `getRange`, `isDelegated`, `getSetBy`.
- ✔ `set-by-law` / `law-range` reason rows (`platform/reasons/command/`); `ConfigSetController` is at
  `cmd/system/config/ConfigSetController.ts` and refuses both through `this.refuse`.
- ✔ `ContractLogic`'s breach path (`job abandon` → revert escrow, `breached` row); `ContractRecord.lapsesOwed`.
- ✔ `FloorLogic` +585/−30 (delegation, counting methods, recusal); `VoteLogic` +5; `Body.ts` +18 (house `weighs` →
  `counts:`). ⚠ **Differs:** standing's `delegation` kind was `filed: body` through `fileInBody`, which W2 deleted — moved
  at the merge onto the kept transport (`delegation` → FloorLogic in `KEPT_KEEPERS`, `fileKept(…, { n: 1 })`, same path
  `<body>/delegations/1`). A holder roll always counts `heads` (standing), so the guild's group roll carries no
  `weighs`; the guild body states `counts: votes-act/4.5` beside W3's `roll: { group: /guild/moderators/members }`.
- ⚠ For W7: the show-moderator seat is **gone** (standing W4 D42 — the stream is moderated by constables); W7 step 3's
  "the Office's row gains the three show-moderator seats" has nothing to move — re-read G5 against standing before W7.

**W6 — office holders by path; the Ministry of Engineering.** *Implements D9, D10, D17. Needs G2, G6, G7.*
1. `office_holders` re-keyed; `OfficeCatalogue` under any body; `office … --in`; `appointedBy` within the body;
   the `/compact` declaration and its one check; Speakers as kept seats; `OfficeChanged` for every body.
2. The guild's `clerk` office row at `/guild/moderators/offices/clerk` (players only), and the charter line (G6).
3. The Minister of Engineering office row (`appointedBy: [prime-minister]`, `createdBy: offices-act/S.9`); the
   Ministry's organization row; the platform manifest's claims over `/lib` and `/api` held by it; D17; the `/ops`
   roll (G7). No archwizard derivation.
- *Acceptance:* drive 22–25a.
- *Commit:* `build(paths W6): offices under any body, holders by path, the Ministry of Engineering`.
- **✅ done (a42ec18db4 + the drive's fix, see the drive record; law draft 96ef17dbc3)** — *Note (W6):* offices are named by a REFERENCE (a path, or a key that
  names the Compact's), results by path; `office_holders.path`; `appointedBy` resolves `<body>/offices/<key>` else the
  body's house seat. D9 as built: `BodySeat` is ONE shape `{ title, name, office }`, always kept; the Speaker office
  rows KEEP `electedIn` (it is the lock: the registry reads a Speaker's holder only from the body its row names, which
  made `seatElected`'s second D213 throw structural — its test retired). `seatElected(body, house, player, …)` is the
  Compact's one check + the one `OfficeChanged` emitter for every seat (FloorLogic's own emitter deleted). New kind
  `polity` (D21), PM row moved (D20), vacancy fallback to the PM under `/compact` only (D22). The source-write refusal
  names the organization holding the path. `pen` gains `roll`. ⚠ `lint:folders` subject folders 288 → 289:
  `/compact/executive` is now a folder whose only child is `organization/` — exactly `/compact/legislature`'s shape,
  already counted; NOT raised (lead/owner to rule; W6b adds nothing more). ⚠ Gaps: no verb shows a path's holder
  (drive 25a's *"`title` on /lib names the Ministry"* is proved through the refusal); no verb lists archwizards (25a's
  *"`wizard` lists Dana as no archwizard"* is `wizard grant` refused); the owner's GitLab handle is in no content — the
  roll ships `Bobalu_Smallberries` (the shipped Twitch handle).

⚠ *Carried from W3c:* an organization's word is its path leaf (W3b's applied notice, W3c's `house applications` row,
`at <org>`). Since W5 a firm's leaf is `organization`, and W6b keeps that for the executive's PM row. Fix in this stage: an
organization's word is the shortest suffix among organizations (`GrammarApi.shortestSuffix`), or the parent folder
when the leaf is `organization`. Prove it in the drive with a firm.

**W6b — the executive's organizations under their branch.** *G2 ruled — the legislature pattern:* the Office of the
PM's row moves from `/compact/executive` to `/compact/executive/organization/prime-minister` and `/compact/executive`
becomes the branch's folder (decide document vs plain folder by the legislature's precedent and record it as a
D-number); the Ministry (W6) is `/compact/executive/organization/engineering`; then a pure move of six
rows to `/compact/executive/organization/<name>` and every reference (manifests' holders, `powerPayer`, feeds, law cites, tests — P26 list first), no code but
any path constant in `lib/paths.ts`. *Acceptance:* drive 25b; `rg '/compact/(trade|treasury|capital|archive|press|
constabulary)\b' packages` returns nothing, and nothing names the Office at bare `/compact/executive`. *Commit:* `build(paths W6b): the executive's organizations nest`.
- **✅ done (65c1232811 + the drive's fix)** — *Note (W6b):* six rows + the Receivership's documents moved as a PREFIX (D25) — 155 citer
  files (P26 list: literal paths everywhere incl. 43 trade-pack manifests, the four `TREASURY_PATH` constants, the
  splits/terms roots, the moderation setting, two law files' structured cites and annotations, e2e + client fixtures;
  ONE built from pieces: `compact-organizations.test.ts`'s `read('compact/press.yaml')`). W6's three bare
  `/compact/executive` fixtures (FrontBlocks, front-page-sources-walk, sandbox.spec) now name the PM's row; the merit
  pledge stays the branch's (D23). The organization word (D24) fixed with a firm and the guild in `hiring-decide.test`.
  Drive step 25 now runs the real election (the lead's diagnosis: the conviction build period). `lint:folders` 289,
  not raised.

**W7 — courts by path; votes under what asked them; the show.** *Implements D8. Needs G4, G5.*
1. `court` and `case` kinds; `/compact/court` shipped by the platform; `CourtLogic` onto documents with a per-court
   turn; a case's readers are private to the court's holder and the accused (D7's mechanism); the public reads only
   `CourtLogic`'s projection. `court … --in`.
2. `vote` kind; `VoteLogic` onto documents; ballots keyed by path; every asker passes `{ under, as }`; `poll … --in`.
3. The show: the subject at `/compact/executive/show` held by the Office; the Office's row gains the three
   show-moderator seats and the guild's `member` seat's `hiredBy` names the Office; the studio's row loses them and
   leases the set and green room to the Office (read [holding.md](../subsystems/holding.md) for the shipped lease);
   the crew jar settles to the Office; the appropriation law and the repeal (G5).
- *Acceptance:* drive 26–30a; a test that no path under any vote lists or reads a ballot (`ls`, `find`, the CMS
  tree, `DocumentApi.list`, MQL's path seed); a test that a stranger's `cat` of a case path is refused.
- *Commit:* `build(paths W7): the court and its cases at paths; votes under their parents; the show is the Office's`.
- **✅ done (680973ee48)** — *Note (W7):* cases are `case` documents at `<court>/cases/<n>`
  (the court a `court` document at `/compact/court`), filed private to the court's holder and the accused (D30), read
  by everyone else only through `CourtLogic`'s projection; the court's turn is per court. Votes are `vote` documents
  under what asked them, numbered per parent, every asker passing `VoteWhere { under, as }` (jury `<case>/jury`, bill
  `votes/<version>`, election `vote`/`closing` + `-<k>` — D26, show `polls/<n>`); ballots stay in `ballots`, keyed by
  the vote's PATH. `court_cases` and `votes` retired (`retired/collections.yaml`), `caseTop`/`voteTop`/`about` gone;
  `Case`/`Vote` kept as value objects (D27). `poll ask` asks only under the show by its pen (D28 — the program gate
  retires from polls). ⚠ Standing superseded most of the show ruling (D31): no show-moderator seats (D42), no lease
  (no shipped lease grants an organization — gap), the crew jar stays the studio's, no appropriation exists to
  repeal (no law draft). Surprise: a shipped document's file must be named for its path's leaf
  (`courts/court.yaml`) — a wrong name fails the whole platform pack. Wire files edited for the new words, NOT run:
  `court.dirty`, `floor.census.dirty`, `broadcast.dirty`, `privacy-holes.dirty`, `moderation-go-live.dirty`.

**W8 — gigs under their board.** *Implements D11, D12. Needs Q4.*
1. `gig` kind; `ContractLogic` files and follows the paper; per-board numbers; `job claim|complete|abandon <#>`.
2. `JobBoard`'s rules; the members' board as a row in the members' room's `props:` with `audience:
   /guild/moderators/members`.
3. #221: the reward is the phrase after the **last** `for`.
- *Acceptance:* drive 31–34; ⚠ light — step 31 looks at the board by day and at night; if the room has no light at
  night the board's row needs none of its own but the room does (check the room row).
- *Commit:* `build(paths W8): gigs under their board; a board's rules; watch … for … for (#221)`.
- **✅ done (f55a602148 + the drive's fix)** — *Note (W8):* `gig` kind (kept, `<board>/gigs/<n>`), filed at post in a
  per-board turn and re-filed after every `claimRecord` flip; `n`/`path` on the contract row; escrow untouched. A gig is
  named by its board's number (and by its paper's path from any board — the haulage carter, D44). `JobBoard`
  `audience`/`postingFee` + `canUse`/`useRefusal`/`getHolder` (D40, D45); the fee is held and released through the
  contract's escrow to the holder of the PLACE the board stands in (D41). #221 by a greedy `reward` phrase and the last
  `for` (D43). The members' board ships in the members' room, the guild titled over its row. Surprises: D12's premise
  (a board's row under its place's extent) holds for no shipped row; the transcript's *(held in escrow)* is false for an
  exclusive gig (D42); `job claim`'s hex ids were parsed by 7 wire files and one pack brain (all moved to numbers).

**W9 — legal parameters read at a place.** *Implements D13. Needs Q5.*
1. `LawParameter.getLocal`; the clause's `local:`/`range:` on Treasury and Credit Act S.1 (`local: range`,
   `range: [0, 0.15]`); `local-law` kind; `settingAt`, `setAt`; the sales-tax read and the local-share split call
   `settingAt` with the venue's path.
2. `treasury set … --at`; `config … --at` refused with standing's `set-by-law` shape; `government`'s line.
3. eternal-city ships Market Street's 5 % as a `local-law` document.
- *Acceptance:* drive 35, 36; a unit test of the walk (nearest wins; none → root; a non-local key ignores a stray
  document) and of each bound kind.
- *Commit:* `build(paths W9): a legal parameter is read at a place; Market Street's sales tax`.
- **✅ done (7adb65f08f + the drive's fix cde371e93b; law draft f801c971cb)** — *Note (W9):* ⭐ **D47 — the place is a
  LOCALITY.** A local value is a `local-law` document at `<locality path>/<key>`; a sale is read at the locality
  covering its venue (`AddressApi.resolveLocalityFor`, the split's own read); `--at` takes a locality's name or address
  (`AddressApi.resolvePlace`, which answers the locality — *the place that claims that address* is the locality the
  registry indexes by it), a path, or `here` (a place path resolves to its covering locality). Reason: the transcript
  names the place by the locality (*Market Street*), the locality tree decides whose law covers ground (W11), and no
  index maps an address back to a `/world` zone. W11's move to `/address/…` makes the path walk the coverage chain;
  today localities nest by path only where their rows do, and W11 moves the shipped document with its locality.
  **D48 — the ground is JURISDICTION, not title** (lens 7): a locality row has no title holder, so `setAt` admits the
  seat where no government of its own covers the place (`GovernmentApi.governmentChainAt` empty — the Compact's) and
  refuses `local-law-own-enactment` otherwise. **D49 — `local:` per key** (`[range, null]`, like `range`); `local:
  range` needs a range; `tighten-only` = no higher than the value in force above the place. **D50 — `setAt(key,
  place, value, seat?)`** copies `setSetting` exactly: no `@CallSecurity` (the class default — the realm setter's
  own), the seat argument names the verb's seat, the actor from the execution context; `config --at` passes the Prime
  Minister and is refused `local-set-by` before the place or the person is read. **D51 — words:** a parameter's name is
  its provision's text before `{key}` (*sales tax*); a key ending `Rate`/`Share`/`Fraction` reads as a percent; success
  and line wording are rows (`local-law-set`, `local-law-here`). **D52 — a key with no `local` refuses
  `local-law-not-local`, not `set-by-law`** (lens 3a: *"Amend the law to change it"* is false for a dial the Minister
  moves). Beyond S8: `AppApi.localLawAt(placePath)` — `government` must name WHERE a value is set, which `settingAt`
  cannot answer (B1, reported). `KEPT_LEAF` lets a named kept leaf be a settings key. ⚠ Surprise: an option one
  shape of a verb does not declare is a BIND error that ends the shape chain — `--at` is declared on all three
  `config` views (the list and show shapes ignore it). ⚠ `lint:wire-content` 137 → 138 (test-only): W9's drive is its
  own file until the lead folds it into `paths.dirty` (then 137 again). Reason rows worded (G10): `local-law-not-local`,
  `local-law-no-place`, `local-law-own-enactment`, `local-law-not-seated`, `local-law-tighten`.

### Stage 3 — after `origin/build/species` merges

**Checkpoint (before W10):** merge master; impact line. Assumed from species, re-verified: `WikiRegistry`'s
template-subject index keyed `<ns>:<slug>` (+77 lines), `api/wiki.ts` changes, about thirty species pages in
`main`, comment-only changes in `GroupProvider.ts` (which W3 has rewritten — take W3's).

**Stage 3 checkpoint — verified (2026-12-18, at the same merge — species landed before standing):**
- ✗ **Differs:** `WikiRegistry`'s template-subject index is keyed by the **template path** (`subject.ref`), and its
  value is `{ id, ref }` where `ref` is the slug in `main` and the handle `<ns>:<slug>` elsewhere — not keyed
  `<ns>:<slug>`. Warmed in `onCreate` (W3 had already deleted the old `seedEditorsGroup` there; kept deleted).
- ✔ `api/wiki.ts` +23 — new `WikiApi.pageAbout(path)` over the index.
- ✔ ~30 species/clade pages in `main` (`packages/content/*/content/wiki/main/`).
- ✔ `GroupProvider.ts` — W3's version kept; species' only change (`khazadicus` → `robustus` in the MQL example) carried.
- ⚠ For W10: master (standing finalize) already ships `wiki/guide/moderators-handbook.md` in the **wiki-starter** pack
  (`guide` namespace) and `wiki/main/moderators-guild.md` in saxonberg — W10's "first handbook page" must move/adopt
  that page, not write a second one.

**W10 — the wiki by path; guild namespaces.** *Implements D14, D18. Needs G8.* **✅ done (17f191a990)** The parser; the redirect report;
the saxonberg pack's namespace row, title claim and first handbook page; the CMS listing. *Acceptance:* drive 37,
38. *Commit:* `build(paths W10): a wiki page answers at its path; the guild's handbook`.
- *Note (W10):* **D53 — the one parser:** `WikiPage.parseRef` reads `/wiki/<ns>/<slug>` (a path stopping at the
  namespace names no page), so the verb, links, `wiki create` and the CMS all take a path; `WikiPage.getPath()`.
  **D54 — the redirect mark (G10):** the read header `Oak  (main:oak-tree, rev 1 — redirected from 'oak')`; the
  answer keeps `viaAlias` (P12 — no `redirectedFrom` rename). **D55 — the handbook MOVED, not adopted in place:**
  wiki-starter's `guide:moderators-handbook` → saxonberg's `moderators-guild:handbook` (requirements: the saxonberg pack
  ships the namespace and its first handbook page; `guide` is wiki-starter's open shelf); links in three pages and the
  go-live slate follow; installed as revision 1, so Alice's edit is the transcript's revision 2. wiki-starter's two
  guides now link across packs — red when wiki-starter boots alone (the maintenance test lists it as deliberate).
  **D56 — the refusal names the group:** at `editors`, `refusalToEdit` asks the title over `/wiki/<ns>`
  (`ParcelApi.ownerOf`, longest prefix) and, held by a group, says *Only members of <GroupApi.nameOf> may edit
  <handle>.*; every other refusal is now a whole sentence and the `wiki-may-not-edit` row takes it whole (no new row).
  **D57 — one save line:** every `wiki edit` (not a draft) prints the transcript's *Saved revision N of <handle>.*
  **D58 — the CMS (G8):** the document tree shows `/wiki` at its root, namespaces, then pages
  (`WikiApi.listingAt`), a page as markdown source redacted to the reader's ceiling (`WikiApi.sourceAt`; both new
  statics forward to registry reads gated to `WikiApi`); a write is refused `denied` — *<path> is a wiki page,
  read-only here: `wiki edit` writes it* (a `CmsError`, not a reason row). **D59 — the drive's cast:** Carol is the
  non-member (Bob is on the roll since W3c); Wren, staged Guild Master, puts Alice on the roll. Worded (G10, not a
  row — the wiki's refusal strings ride `wiki-may-not-edit`): `wiki create` in a group-held namespace by a non-member,
  *Only members of the Moderators' Guild may write in the 'moderators-guild' namespace.*

**W11 — the locality tree.** *Implements D15. Needs Q2, G6, G9.* `Locality extends Zone`; rows move in every pack
that ships one (P26 list first); `/address` and its claim; the Surveyor General office row; `AddressRegistry` by
path. *Acceptance:* drive 38a–38c; `lint:data-ideas`, `lint:instanceable`, `lint:content-refs`; street lighting
settles on Market Street in a staged night. *Commit:* `build(paths W11): the locality tree under /address, kept by
the Surveyor General`.
- **✅ done (01c564ded1 + the drive's fix cf2828bc6f; law draft 8c16415fa9)** — *Note (W11):* `Locality extends Zone`
  and drops its own `name` (Zone's) and `_address`/`setAddress`: **its address is its path below `/address`**, derived
  (D15). 29 rows moved in four packs to `<pack>/content/address/<address>.yaml` (test-fixtures 25, lounge, eternal-city,
  saxonberg); the `/platform/idea/Locality` folder row retired; `/address` a platform FolderZone. P26 list: 87 files /
  182 hits, ~30 tests rebuilt localities at `/address/<a>` (helpers that took a path AND an address now take the
  address). Q2's "three inherited fields" no longer exist on `Zone` (moved to `SpatialZone`/`WireZone`), so a locality
  inherits `name` only. **D60 — the title holder by KEY:** `{ office: surveyor-general }` (every manifest names an
  office by key; D15 wrote the path form), so a title claim's holder now parses into a typed `ParcelOwner` like a
  group's (four `in` probes went: duck 429 → 425). **D61 — `government` names a locality only on its *Local law here*
  line** (nothing else on the surface does): drive 38b sets B Street's rate (`treasury set … --at saxonberg/b-street`)
  and reads *(B Street)* in the guild hall — ⚠ product gap: bare `government` never names the covering locality.
  **D62 — places name their address:** B Street and the guild hall `_address: saxonberg/b-street` (Saxonberg covers
  them until a locality is drawn there); ⚠ the members' room is W8's file — the lead adds the same line at the fold.
  **D63 — a CMS content refusal names the holder** (` — it is held by the Surveyor General (Dana)`, W6's shape; a seat,
  group or organization, never a person) on the write gates AND the content read gate (Alice cannot read `/address` —
  content rows read by holders only — so her edit meets the read gate first). Not a reason row (a `CmsError`, D58).
  **D64 — a write under `/address` re-reads the index** (`DomainHook`, resident index only; `rebuildCoverageIndex`), so
  a new locality covers its ground at once. **D65 — `resolvePlace` asks the exact address before the pointing walk**
  (the drive's fix: MQL threw a parse error on `saxonberg/b-street`). **D66 — `pair/arid` and `pair/wet` sit under a
  `/address/pair` folder with no row** (allowed: a missing ancestor is no leaf). **D67 — one root:**
  `TemplatePathRosters.locality` retired for `TemplatePathPrefixes.address`; the water pack's catalogue walks `/address`
  (it walked `/stuff/idea/Locality` alone — now sees Terminus's rows, none of which declares a reach). Market Street's
  5% moved with it (`/address/market-street/banking.salesTaxRate`); W9's tax tests green. Ratchets: duck 429 → 425,
  subject folders 289 → 288 (`/stuff/idea/Locality/terminus` went), wire-content 138 → 139 (test-only: the drive is
  its own file, `paths-w11.dirty`, until the lead's fold).

**After W11:** the blocking drive in full (steps 39, 40 last), the browser walk
(`e2e/tests/paths-walk.spec.ts`: home in the CMS tree, a group's refusal, a hire's refusal, the court's case, the
show's poll, a wiki page by path), `lint:family`, then the one full `pnpm test` beside the MR.

---

## Reachability wiring

| capability | verb | affordance | data | load | arg gate |
|---|---|---|---|---|---|
| home | `cd`, `ls`, `var` | innate shell | the account's documents | none — a path rule | `cd` with no arg defaults to home |
| a group | `group …` | innate | `group` document | by path on use; `members` key for *my groups* | `<group>` path-or-suffix, refuses on tie |
| a pack's group | — | manifest `requires.groups` | ensured at install | by path on use | install refuses a path outside the pack's roots |
| a hire | `job apply`, `house application` | the ad; the seat | `hire` document | `findKept` by `authorities` / `applicant` | `at <org>` defaults to the actor's one organization, else refuses listing them |
| an app/formation/trope by suffix | `apps install`, `party adopt` | as today | the listing documents | catalogue, per kind | a tie refuses with paths |
| an office under a body | `office … --in` | the seat (`appointedBy`) | `office` rows under `<body>/offices` | when the body is asked | `--in` defaults to the Compact |
| the Ministry's pen | CMS save, `write` | wizard **and** title | manifest claims over `/lib`, `/api` | D17 | n/a |
| a case, a jury | `court …`, `poll …` | innate; the Constabulary's act files | `case`, `vote` documents | `findKept` by `state`, `open` | `--in` defaults: the Compact's court; the show |
| the show's poll | `poll ask` | the subject's pen | `vote` under the subject | by path | as above |
| a gig | `job …` | a board in reach | `gig` + contract | by board path | `on <board>` defaults to the one board in reach |
| a board's rules | — | the row's pen | `JobBoard` fields | with the board | n/a |
| a local value | `treasury set --at`, `government` | the seat | `local-law` document | the walk, by path | `--at` absent = the realm |
| a wiki page by path | `wiki …` | innate | the wiki store | as today | the name parser |
| a guild namespace | `wiki edit` | membership of the holder group | zone row + title claim | zone tree | n/a |
| the locality tree | CMS; `government` | title over `/address` | Locality rows | `AddressRegistry`'s index at first use | n/a |
| descriptor banks | `look` | as today | `descriptor-bank` documents | catalogue, per path | n/a |

---

## Acceptance-criteria coverage

| criterion (requirements § Acceptance criteria, in order) | wave |
|---|---|
| `cd`, `cd ~`, `$HOME` land home in both trees | W0 |
| group, subject, draft, script, map under `~` | W0, W3 |
| authorship names the player | W0 (proof only; G1) |
| a guild's roll changes only by its pen or an admin | W3 |
| two players' same-named groups; two packs' same-word apps | W3, W4 |
| a second archetype refused | W4 |
| `fit felling-axe` | W4 |
| an application's two readers; duplicates file once | W2 |
| a wand's look and a sign's mark unchanged; bank and mark at owners' paths | W1, W5 (⛔ G3) |
| a guild appoints its officer; the Compact refuses a non-Compact character | W6 |
| every Speaker shows in `office list` and on the crawl | W6 |
| every case, jury, bill vote, election, show poll under its owner; no ballot reachable | W7 |
| a members-only board | W8 |
| `job post watch …` binds | W8 |
| Market Street's tax; out-of-range refused; `config` refuses | W9 |
| a wiki page by path and old names; the handbook | W10 |
| after a restart, all reads back | every wave; step 40 |
| the CMS shows each branch, gated | W2, W3, W7, W8, W10 (D16) |

**Unmapped in the criteria but in the goals:** the Ministry of Engineering and W6b (drive 25a, 25b); the show as
the Office's program (30a); W11 (38a–38c). Each has drive steps and a wave; none has an acceptance line. Not a
scope gap — say so in the MR.

---

## Test & gate strategy

- **Unit (vitest, beside the source, importing `test-bootstrap`):** the sequencer (two claims in one tick; a
  reload re-seeds; a wiped folder restarts at 1); `fileKept`'s rails (wrong keeper, non-kept kind, bad `where`);
  `homePathFor`; the index drop; `pathNamed`; the settings walk and each bound; the hire and case reader fences at
  setter and read (P23); `assign` under a body refusing a cross-body appointer and a document-edited `appointedBy`
  (P29); no ballot by any listing; the `watch` grammar; the folder test for `cd`.
- **Wire (`packages/wire`):** one flow per wave covering its drive steps; the #247 proof; the two-connection
  double filing (#195); the second-`clock` pack and the archetype clash behind the harness's pack switch.
- **Only the drive proves:** restart read-back (40), the CMS tree (4, 39), the crawl line (22, 25), the light (31).

**Every blocking drive step's pace** (from the requirements; `staged` names its tool):

| steps | pace | staging |
|---|---|---|
| 1–10, 12–14, 16, 17, 20–24, 25a, 25b, 26–30, 31–33, 35–38b, 39 | instant | — |
| 11 | staged | the wizard tool that seats a body's kept seat — ⚠ if `testharness` has none for a **guild** seat, this build owes it (one subcommand on the existing `testharness` verb is test-world scaffolding, not player surface) |
| 15 | staged | two wire connections, one tick |
| 18, 19 | staged | the harness's extra-pack switch |
| 25 | staged | the staged clock (`testharness` close-week / clock advance, as the floor's drive used) |
| 30a | instant (seats) · staged (the appropriation's balance: `testharness` setting or a staged treasury post) |
| 34 | staged | a test-fixtures board row with a fee |
| 38c, 40 | short | a staged night; a server restart |

**Soak drive (the soak lane, after merge; never in the blocking drive):** the three span steps. Their staged twins,
proved here by arithmetic in unit tests: a claimed gig past its period reopens under the same number (the contract
clock staged); a case whose hold ends lapses and closes its jury under it (the moderation clock staged); numbers
survive three resets (the reset run three times against a fixture store).

**Suite moments:** `pnpm test` once at code-complete beside the MR, once at `/finalize`. Between: `test:near`, the
touched packs' vitest, the lints. A merge of master is an impact line, not a re-run.

---

## Risks & opens

- **G2 and G3 block three waves.** If unruled when Stage 1's other waves are done, W5 is skipped and recorded, and
  Stage 2 starts at W6's office work with the Ministry and W6b held.
- **`cat` of a catalogued document in a private branch** is a documented open edge
  ([document-store.md § The read gate](../subsystems/document-store.md)): a catalogued kind reads regardless of
  mode. Kept kinds are **not** declared `catalogued` for that reason; the build verifies with a test that `cat`,
  `ls`, `find`, `grep`, the CMS and MQL's path seed all refuse a stranger at a hire and a case.
- **A case document holds what the projection hides.** Private evidence lines and an uncontested accused's name
  are on the record. The fence is the readers setting per case (D7's mechanism). If the build finds any unfiltered
  reader of `documents` that skips `mayRead` (the archive copy is expected and fine; the MCP program and
  subscriptions by path must be checked), it stops and records it — that would be a privacy hole.
- **A home-made court, body or group reaching the Compact's things (P29).** Once `court`, `office` and `group`
  are documents anyone may write under a path they hold: a home-made office row must seat nobody outside its own
  body and fire `OfficeChanged` only through `CompactLogic` with the body's own name in the line (a forged crawl
  line was the floor audit's finding — re-read floor.md's fences before W6); a home-made court hears nothing
  (jurisdiction follows who acted, and only the Constabulary's acts file); a home-made group named as the
  electorate of a Compact vote is refused unless the vote's parent's keeper set it.
- **Standing conflicts** in `FloorLogic`, `VoteLogic`, `PackLogic` (see the Stage 2 checkpoint).
- **#46** — a changed holder reads as a sale. Any world not reset at deploy will skip rows silently. The MR's
  deploy note must say: reset `content`, `documents`, `parcels`.
- **`--at <place>` by locality name** needs the place that claims an address. If only the forward read exists
  (address → locality), the reverse is a search (P7): then `--at` takes the place's path or an address and resolves
  through the address trie to the **locality**, and the local value files at the path of the place whose row
  carries that address, found by the trie's own entry — verify before writing.
- **The source tree has no `/home/<key>`.** `cd -s ~` (drive step 2) lands only if the source tree maps a home; if
  it does not, the step as written cannot pass. Verify at W0's first hour; if so it joins the product gaps.
- **`Locality` as a Zone** changes `ZoneApi.resolveZoneForPath` answers for anything templated under `/address`
  (nothing else is). `Clade` is the proof it is safe; the build runs the address and lighting tests before moving
  a row.
- **Membership keys.** Groups today hold a mix of identity paths and bare player ids (`Contacts.refreshGroups`
  queries both). After W3 only identity paths; a reset clears the old.
- **Unverified leads** (Grounding's last list) — each is a first-hour check of its wave, not an assumption.

---

## Deferred seams

- **A guild's court** — `court` is a document kind and `--in` resolves any; shipping a second court is rows.
  → [courts-slate](../slates/society/courts-slate.md).
- **A place's own enactment setting its local values** — `local-law` is the projection target; the projector for a
  non-Compact body is not built. → [legal-code-slate § Settings by path](../slates/society/legal-code-slate.md).
- **The jury pool as a group** — `electorate` is on the vote; the jury keeps `account`. → courts-slate.
- **Board verbs** — the agreements build; a board's rules are row fields it can read.
- **`office_holders` as a document kind** → [document-store-tiering-slate](../slates/tech-debt/document-store-tiering-slate.md).
- **The archwizard derivation for the Minister of Engineering** → executive-slate Part 9, ruling 4.
- **Organization boot entries**, if D17's fallback is taken → api-normalization-slate Part 8.
- **A CLI handle for a home** → identity (the requirements' non-goal).

---

## Critical files

Read first, in this order:

1. `docs/requirements/paths-requirements.md`; `docs/subsystems/document-store.md` (kinds, traits, the read gate,
   the rubric); `docs/subsystems/floor.md` (bodies, `fileInBody`, the fences); `docs/subsystems/access.md`,
   `parcel.md`, `grouping.md`, `zone.md` § Folder/leaf invariant.
2. `packages/server/src/mud/api/document.ts`, `platform/idea/api/DocumentLogic.ts` (l.1210 `fileInBodyImpl`, the
   write funnel), `lib/document/DocumentKind.ts`, `lib/document/DocumentCatalogue.ts`.
3. `platform/idea/api/FloorLogic.ts` (l.585–600 filing, l.1399 `holderOfSeat`, l.1978–2030 the turn, l.2364–2390
   `--in`), `api/grammar.ts` (l.329–372).
4. `platform/idea/api/{EmploymentLogic,VoteLogic,CourtLogic,GroupLogic,ContractLogic,AppLogic,AccessLogic,
   PackLogic}.ts`; `platform/idea/registry/{GroupRegistry,ParcelRegistry,AccessRegistry,OfficeRegistry,
   WikiRegistry,AddressRegistry}.ts`; `lib/parcel/ParcelRecord.ts`; `lib/social/{GroupProvider,Group,Contacts}.ts`.
5. `lib/shell/Workspace.ts`, `platform/idea/cmd/shell/CdController.ts`, `platform/idea/api/CmsLogic.ts`,
   `backend/PersistenceManager.ts` (l.1700–1850).
6. `packages/content/platform/pack.yaml`, `packages/content/platform/content/{kinds,bodies,compact}/`,
   `packages/content/saxonberg/{pack.yaml,content/guild,content/bodies}`.
7. On `origin/build/standing`: `lib/governance/{Law,Office}.ts`, `platform/idea/registry/OfficeRegistry.ts`,
   `api/app.ts`, `platform/idea/api/AppLogic.ts`.

---

## Time to merge (seed — updated at every event)

| remaining step | depends on | est. | basis |
|---|---|---|---|
| W0 | Q1 | — | no basis yet: first wave of this build |
| W1 | — | — | no basis |
| W2 (transport + hires + floor onto it) | — | — | no basis; the largest Stage 1 wave |
| W3 (groups; every manifest) | Q3 | — | no basis |
| W4 | — | — | no basis; #207's cause unknown |
| W5 | **G3** | blocked | — |
| merge master (standing) + impact line + conflicts in Floor/Vote/Pack logic | standing merged | — | no basis |
| W6 | **G2**, G6, G7 | part blocked | — |
| W6b | **G2** | blocked | — |
| W7 | G4, G5 | — | no basis |
| W8 | Q4 | — | no basis |
| W9 | Q5 | — | no basis |
| merge master (species) + impact line | species merged | — | no basis |
| W10 | G8 | — | no basis |
| W11 | Q2, G6, G9 | — | no basis |
| ~~blocking drive (40 steps + 25a/b, 30a, 38a–c) · walk~~ ✅ 2026-12-18 | all waves | **done: 2 h 40 min wall** (12 full drives at 11–18 min each, B2 one more, the walk 3 tries) | the code-complete drive record below |
| a re-drive after any review-round change to the drive's cast or clock | — | ≈ 14 min (reset + 94 s boot + 12 min steps) | runs 12 and B2 |
| `lint:family` · suite | — | — | this build's first runs |

**Impact (2026-12-18):** `master 3461139770..53dcb43324: brings standing (!890 — one standing ledger, Play/Make,
pledges, account_links, offices keyed by appointedBy[], the law live: LawCatalogue/LawParameter/projectLaw, the floor's
counting methods + delegation + recusal, Help → the Post, panterasbox-lounge) and species (!889 — the wiki's
template-subject index, species pages) · 20 conflicts, merge 1ba7bff289 · drive: Stage 1 re-driven in full on a fresh
world, 23/23 green · suite: at /finalize`. Cost: ≈ 75 min wall (test:near 44 min of it — mid-merge it targets 1,534
files; one boot hung, see the drive record).

→ No estimate yet: nothing in this build has been timed. Risks that add time: G2/G3 rulings arriving late (W5, W6,
W6b re-planned in place); standing's conflicts; #207's diagnosis; the P29 fences if the audit finds a reach the plan
missed.

## Drive record

*(appended at build time)*

### Drive record — Stage 1 (steps 1–21)

**2026-12-17**, `packages/wire/tests/paths.dirty.wire.test.ts` at **5da188fe6b**, a fresh world (`reset:db`, owned
boot on `WIRE_PORT=2023` with `WIRE_EXTRA_PACKS=paths-second-listing,paths-archetype-clash`), torn down by the runner.
**21/21 green.** Wall: boot ≈ 2.5 min, steps 61 s, the whole run 3 min 37 s (an earlier boot, under load 15, took ≈ 5 min).

| step | result | what it read |
|---|---|---|
| 1 | green | `cd` → *You are in /home/<k>/ (your home).*; `pwd` names the home |
| 2 | green | `cd $HOME` lands home; `cd ~/scripts` → *You are in /home/<k>/scripts/.* (after Alice saves a script in the CMS — a fresh player has no scripts folder) |
| 3 | green | *You made the subject ~/diary. It is private, like your home.*; `bill draft` at `~/bills/a-test`; `ls ~` lists both |
| 4 | green | CMS `/lib` source listing in 11 ms; `form=yaml` on a document → 400 *the YAML form is a content row's…* |
| 5 | green | `authoring_events` on Alice's draft name `/platform/agent/Avatar/<k>`, never the shared lineage |
| 6 | green | the wand reads *A crooked beaded rod…*; the bank is the document `/system/arcana/descriptor-banks/wand` |
| 7 | green | the Studio lists 585 blueprints |
| 8 | green | the transcript's four W3 lines, word for word |
| 9 | green | Bob reads the subject (after Alice's `forum on stargazers` — a fresh subject has no board); Carol: *There is no subject called stargazers.* |
| 10 | green | Bob's own `~/groups/stargazers — you hold it` beside Alice's by full path — *a member* |
| 11 | green | Wren (staged as the guild's caretaker, the Clerk of the Courts — no tool seats a body's seat) adds Alice; the house counts 0 → 1 |
| 12 | green | *You do not hold the pen at /guild/moderators/members.* · *A group has no owner role: it is held by whoever holds /guild/moderators/members.* |
| 13 | green | Carol: *The roll at /guild/moderators/members is private to its readers and its members.*; Alice reads it |
| 14 | green | *Your application 1 to the Moderators' Guild is filed.* (the guild's own number) |
| 15 | green | Bob withdraws 1; two sockets fire `job apply 1` together → one filed (2), the other answers `ok` with no filing |
| 16 | green | Wren: * 2. <bob> — member — waiting*; Carol's CMS read of `/guild/moderators/hires/2` → 403; Bob and Wren read it |
| 17 | green | *…is now a member of the Moderators' Guild. Their application is closed.*; the roll lists Alice and Bob; the house 1 → 2 |
| 18 | green | `apps install calendar` → *calendar names more than one app: /platform/apps/calendar, /world/paths-fixture/apps/calendar. Give the path.*; the path installs Almanac |
| 19 | green | the install log: *paths-archetype-clash: archetype "hospitality" is already shipped by trade-hospitality — refused.*; the world booted without the pack |
| 20 | green | *You fit the parts together into a felling axe .* (#207) |
| 21 | green | the Volk neon reads as before; `/corpo/veshko/brands/volk` reads for Veshko's committee (staged); Alice's read and edit → 403 |

**Substitutions.** Step 2 reads `$HOME` (`var` has no read-one form; `var HOME` answers *unknown subcommand*). Step 11
stages Wren as the caretaker (the Guild Master's pen while the seat is vacant). Step 18 uses the Calendar's word for
`clock` (no shipped app is called `clock`). Step 19 is read off the install log, since a refused pack boots without it.

**The harness switch** (steps 18–19): `WIRE_EXTRA_PACKS=<dir>,…` boots fixture packs from
`packages/wire/fixtures/packs/` through a deployment manifest written under `.wire/deployment` (the installer's own
`SAXONBERG_DEPLOYMENT_ROOT` door); test-only, no server code. `serverLog()` joins the harness for the install line.
`lint:wire-content` ceiling 135 → 136 (test-only: step 21 names the lounge and `/corpo/veshko`).

**B2 — each checkpoint can fail.** Flipped once on a kept world, each went red: 1 (`(your home)` → `(your house)`),
9 (Carol's line negated), 12 (`group-no-pen` → `group-exists`), 15 (one filing → two; red on the filed count),
19 (`trade-hospitality` → `trade-cooking`), 21 (Alice's edit expected to save). Steps 2, 3, 5, 10 and 16 went red
with them as dependents.

**Defects found and fixed**
- A fresh world installed NOTHING: every pack failed `readKept: group is not a kept kind`. The requires phase files
  a pack's groups before its own plan writes the `group` declaration (W3) → `8db63850d5` (the kinds a pack declares
  stand before its requires phase).
- `group make stargazers` was refused to its own maker (*You do not hold the pen at ~/groups/stargazers.*): the pen
  was read from parcel title alone, which has no rung inside your own home → `21094d7e4a` (`DocumentApi.mayWrite`).
- `audience-writes.dirty.wire.test.ts` no longer parsed (W3's `~/groups` title broke its quotes) → `13d23a9bc9`.
- (Before the drive) `SubjectCatalogue.test` followed W0/W3: the suite's people were not avatars → `5f25f23b27`.

**Product gaps and transcript differences (reported, not built)**
- Step 16's CMS refusal says *you do not hold /guild/moderators/hires/2, and it is not public* — the store's line for
  every path — not the transcript's *You may not read /guild/moderators/hires/4.*
- *The guild master will read it.* (the reviewer's words, unchanged by this build) vs the transcript's *The Guild
  Master*; `ls` prints folders without the transcript's trailing `/`; the transcript's `var HOME` is no verb form.
- Step 15: two `job apply` from one person's two sockets share one interview — the questions arrive once, each
  socket's command ends `ok`, and only one says it filed; an answer sent on the SECOND socket left both filings
  waiting forever (outside this build: prompt routing is unchanged on this branch). The one-tick race itself is the
  unit test's (W2).
- `/corpo/<firm>` is private, so a stranger can no longer read a mark in the CMS (it was a public commons row before
  W5) — consistent with *readable or refused by the path's readers*; flagged in case the marks should be public.
- `fit felling-axe` prints *felling axe .* (a stray space before the period).

### Drive record — Stage 1 re-drive after W3c (steps 1–21, 17a–b)

**2026-12-17**, `packages/wire/tests/paths.dirty.wire.test.ts` at **c224385e33**, a fresh world (`reset:db`, owned boot on
`WIRE_PORT=2023` with `WIRE_EXTRA_PACKS=paths-second-listing,paths-archetype-clash`, load ≈ 20), torn down by the runner.
**23/23 green.** Wall: reset + boot + steps 4 min 54 s.

| step | result | what changed it read |
|---|---|---|
| 3 | green | `ls ~` → *…/bills/ …/diary …/map/ …/scripts/* — folders end in `/` (the W0 transcript) |
| 16 | green | * 2. <bob> — member — waiting* — one organization, so no organization word |
| 17 | green | admission writes the group: the roll lists Alice and Bob; the house 1 → 2 |
| 17a | green | **new** — Alice, on the roll by `group add` alone (no hire): `house roster` lists her beside Bob (*The Moderators' Guild — 2 members*); the members' door (`{ group: /guild/moderators/members }`) opens for her and refuses Carol |
| 17b | green | **new** — Bob `job quit moderators` → *You quit the Moderators' Guild.*; off the roll, off the roster, the house 2 → 1 |
| 20 | green | *You fit the parts together into a felling axe.* — exact (the space was the harness's `plain()`; `squash` now drops a space before punctuation) |
| 21 | green | the mark reads for Alice too (200 — marks public to read); her edit refused 403 |

Every other step as the first drive. *Not driven:* an employer appointing a `group add`-only member to a guild-hired
seat — covered by `hiring-roll.test.ts` (`requires.member` reads the group); no tool seats the employer's authority on
a fresh world cheaply.

### Drive record — Stage 1 re-drive after the standing/species merge (steps 1–21, 17a–b)

**2026-12-18**, `packages/wire/tests/paths.dirty.wire.test.ts` at **9a3922c63e** (merge 1ba7bff289 + the Vantage test
fix), a fresh world (`reset:db`, `WIRE_BOOT=1 WIRE_PORT=2023 WIRE_EXTRA_PACKS=paths-second-listing,paths-archetype-clash`),
torn down by the runner. **23/23 green**, every step as the re-drive after W3c. Wall 3 min 36 s (tests 65 s).
⚠ The FIRST boot attempt (same tree, load ≈ 30 from two sibling lanes) **hung** after `LocationGraphRegistry` and
before the first roster line: CPU flat at 1:29 for 9 min, nothing listening. Killed; the second boot (per-entry
logging added locally, not committed) came up normally and the drive passed. Not reproduced — a boot-order wait
somewhere in the boot entries after `LocationGraphRegistry` (`WorldClockRegistry` … `/world/lounge/idea/business`),
worth watching at the next drive.

### Drive record — Stage 2, W6 (steps 1–25a, 17a–b)

**2026-12-18**, `packages/wire/tests/paths.dirty.wire.test.ts`, a fresh world each run (`reset:db`, `WIRE_BOOT=1
WIRE_PORT=2023 WIRE_EXTRA_PACKS=paths-second-listing,paths-archetype-clash`), torn down by the runner. Three runs; the
third **28/28 green** (wall 3 min 15 s, tests 78 s). Boots came up normally (no hang).
- Run 1 (at a42ec18db4): 26/28. Step 24 found a defect — Bob (off the guild's roll) was refused `document-read-denied`
  because resolving the Guild Clerk's appointer READ a guessed sibling path under the guild's private branch; fixed:
  appointers resolve among the body's catalogued offices (the roll of offices is public). Step 25: see below.
- Step 11 now stages **Wren as the Guild Master** (`forceDocument` of the house's seated election record — every
  body seat is that record, D9), not the Clerk of the Courts' caretaker seat. Steps 11–17 green on it.
- Step 23: Wren-alt seated as Guild Clerk is proved by the crawl (*"… Second as Guild Clerk."*); the assign line shows
  her by the presentation Wren sees, which reads her main's name — a presentation quirk, not W6's.
- ⚠ Step 25 was a SUBSTITUTION in this run: the Capital House's closing count stayed *"support 1% · not carried"*.
  **Corrected (diagnosed by the lead after the run):** the staging was not at fault — the quorum WAS met, so the staged
  capital reached the roll. The drive never shortened `conviction.buildPeriodSeconds` (Standing Act S.4: 7 days), so
  each ballot's weight ramped over a week and support stayed at 1%. The drive's own fault; W6b's re-drive sets it (with
  the certify and vote windows) by `testharness setting` (a law-set dial `config` refuses) and runs the real election
  to its seating — see the W6b record.
- Step 25a: `title`'s holder and `wizard`'s list do not exist as verbs — the Ministry is named by Dana's refused save
  (*"you hold no title over /server/src/mud/lib/command/command.schema.json — it is held by the Ministry of
  Engineering"*, 403), and "no archwizard" is `wizard grant` refused. The `/lib` file is a non-code file saved
  unchanged (title alone decides; no HMR).


### Drive record — Stage 2, W6b (steps 1–25b, 17a–b)

**2026-12-18**, `packages/wire/tests/paths.dirty.wire.test.ts`, a fresh world each run (`reset:db`, `WIRE_BOOT=1
WIRE_PORT=2023 WIRE_EXTRA_PACKS=paths-second-listing,paths-archetype-clash`), torn down by the runner. Three runs; the
third **29/29 green** (wall 3 min 19 s, tests 106 s; boot ≈ 90 s each, no hang, load ≤ 9).
- **Step 25 is now the real election** (the lead's diagnosis): `testharness setting` shortens
  `conviction.buildPeriodSeconds`, `legislature.certifyWindowSeconds` and `legislature.speakerVoteSeconds` to an hour
  (law-set dials `config` refuses); Alice (900) and Carol (600) staged capital; Alice stands, both close, 40 min + 1 h,
  both vote, 70 min. *"Speaker of the Capital House — <alice>, seated … Round 1: <alice> 100% of the weight cast"*;
  `chamber` *"members 2 · quorum 500 of 1,500"*; the crawl *"The Capital House elected <alice> as its Speaker."* No
  `forceDocument` substitution.
- **Step 25b** — each of the six reads 200 at `/compact/executive/organization/<name>` (CMS content read, naming its
  organization) and 404 at `/compact/<name>`; *"The Treasury appropriates 10 zorkmids to Dave's Bar. The supply is
  unchanged."*; the press office (Pat appointed by path) *"Published release '…'."*; Alice, appointed constable by the
  Constabulary's path, *"You mute <carol>. Entry 1: a constable muted someone in Help under rule 2 for 1 hour."*;
  `house applications at executive/organization/press` and `at constabulary` answer.
- Runs 1–2 were the drive's own: a word finds only a RESIDENT organization (the press office is not booted — a path
  stands it up), and `house appoint` reaches somebody in front of you (Alice and Carol re-enter at the plaza).
- ⚠ Gap (reported, not built): `house applications at veshko` and `at veshko/organization` both answer *"you don't have
  the authority to appoint anyone at veshko"* — `mustHoldAppointingAuthority` refuses not-found and not-yours in one
  line, so the wire cannot tell the firm's word resolved. D24's both-ways resolution is proved at the unit
  (`hiring-decide.test.ts`, a firm at `/corpo/test-tannery/organization` and the guild).

### Drive record — Stage 2, W7 (steps 1–30a, 17a–b)

**2026-12-18**, the same command (`reset:db`, `WIRE_BOOT=1 WIRE_PORT=2023 WIRE_EXTRA_PACKS=…`). Three runs; the third
**35/35 green** (wall 3 min 37 s, tests 125 s). Run 1: 31/35 — the drive's own mute lacked `--realm`
(`moderation-needs-node`). Run 2: a boot hang (the log stopped after the roster tick; no answer in 30 min) — killed by
its timeout, retried once with a 10-min cap.
- **26** — *"Asked the court for 7 days … case 1"*; Carol contests; `court` lists case 1 contested; Pat (the court's
  holder) and Carol read `/compact/court/cases/1` (200); Bob's CMS read 403 *"you do not hold /compact/court/cases/1,
  and it is not public"*, his `cat` *"You hold no title over /compact/court/cases/1, and it is not public."*
- **27** — *"Case 1 at the Compact's court (/compact/court/cases/1) — <carol>, muted in the realm …"*, the jury line;
  *"You voted for "uphold" in case 1 at the court's poll 1."*; the jury reads at `…/cases/1/jury`; no ballot by the
  CMS tree (179 bytes: the jury only), `ls` (the jury; under it *(empty)*), `find …/jury/**` (*No matches*), a read
  under the jury (refused).
- **28** — bill 1 filed and seconded; its vote at `/compact/legislature/bills/1/votes/1` (G4).
- **29** — the show's poll 1 at `/compact/executive/show/polls/1`; *"You voted for "mill" in the show's poll 1."*;
  `poll` lists *"Case 1 at the court — poll 1 (advisory jury): tallies hidden until close"* and *"The show — poll 1:
  "What should we build next week?" harbor 0 · mill 1 · bridge 0"* (oldest first — the jury opened before the poll).
- **30** — *"There is no court called nowhere."*; `--in /compact/court` reads case 1.
- **30a (what applies)** — the subject reads *The Show*; Carol `poll ask` → *"Only the host of a show asks a poll."*;
  `poll ask … --in` → *"A poll is asked under the show. Ask it without --in."* Superseded / not built (D31): the
  show-moderator seats, the lease, the crew jar's settlement, the appropriation.

### Drive record — Stage 2, W9 (steps 35–36)

**2026-12-18**, `packages/wire/tests/paths-w9.dirty.wire.test.ts` at **cde371e93b**, a fresh world (`reset:db`, owned
boot on `WIRE_PORT=2039`, no extra packs), torn down by the runner. **2/2 green.** Wall: reset + boot + steps 2 min 4 s
(load ≈ 13). The first run (at 7adb65f08f) was red on both: `config … --at` was a bind error on `config.yaml` (fixed:
`--at` on every shape), and the drive compared the tax in zorkmids against ledger minor units (fixed in the drive).

| step | result | what it read |
|---|---|---|
| 35 | green | *Market Street's sales tax is now 5% (the realm's is 8%; the Compact allows 0–15%). On the record.* · *The Compact allows a sales tax between 0% and 15%.* · *The sales tax is set by the Minister of Finance (Treasury and Credit Act, S.1): `treasury set`.* · the `local-law` document at `/stuff/idea/Locality/terminus/market-street/banking.salesTaxRate` = `0.05`; the realm's row still `0.08` |
| 36 | green | Alice (staged as Dave's Bar's buyer — every Market Street counter is trade only) buys six coffees: one transaction, `sales` 3600 and `tax` 180 = 5% (the realm's 8% would be 288), from the grocer to the treasury · `government` on Market Street: *No government claims this ground. Local law here: sales tax 5% (Market Street) — the realm's is 8%.* · in Saxonberg Square: *No government claims this ground.* and no local-law line |

⚠ Step 36's lounge half (*"she buys at the lounge, and that tax line is 8%"*) is not driven: nothing in the lounge
sells over 12 zorkmids in one sale, where 5% and 8% floor alike. The realm rate away from Market Street is proved at
the unit (`reporting.test.ts`: the same sale with no venue pays 8%) and by the square's absent line.

### Drive record — Stage 3, W10 (steps 37–38)

**2026-12-18**, `packages/wire/tests/paths-w10.dirty.wire.test.ts` at **17f191a990**, a fresh world (`reset:db`, owned
boot on `WIRE_PORT=2041`, no extra packs), torn down by the runner. **2/2 green** (boot 91 s, steps 12 s, run 110 s,
load ≈ 1). The first attempt hung on boot (the log stopped at *MongoDB connection successful*, CPU flat for 19 min);
it was killed and retried once with a 10-min cap.

| step | result | what it read |
|---|---|---|
| 37 | green | `wiki /wiki/main/oak` = `wiki oak` = *Oak (main:oak, rev 1)* · *Renamed 'oak' to 'oak-tree'. The old name still resolves.* · `wiki oak` → *Oak (main:oak-tree, rev 1 — redirected from 'oak')* · 37a (D18) `wiki /wiki/main/dwarf` → *Dwarf (main:dwarf, rev 1)* |
| 38 | green | Alice (on the roll by Wren's `group add`): *Saved revision 2 of moderators-guild:handbook.* · Carol: *Only members of the Moderators' Guild may edit moderators-guild:handbook.* (`wiki-denied`) · Carol reads `wiki /wiki/moderators-guild/handbook` at rev 2 · CMS: tree 200 lists the page, read 200 (the source), write 403 *…is a wiki page, read-only here: `wiki edit` writes it* |

### Drive record — Stage 3, W11 (steps 38a–38c)

Fresh world (`reset:db`), `WIRE_PORT=2047`, `tests/paths-w11.dirty.wire.test.ts`, 2026-12-18 08:02–08:04 (boot ≈ 100 s,
steps 23 s). First drive red at 38b (`treasury set … --at saxonberg/b-street` → controller-error, MQL parse error on the
slash) — fixed in cf2828bc6f with the read refusal's holder words; then all three green:
- 38a green: `office list` — *Surveyor General [executive/established] — vacant · duties with the Prime Minister*; Pat:
  *… is now the Surveyor General, appointed by the Prime Minister.*
- 38b green: CMS tree `/address` 200 (lists `/address/saxonberg`, `/address/market-street`); Dana's create of
  `/address/saxonberg/b-street` 200; *B Street's sales tax is now 6% (the realm's is 8%; the Compact allows 0–15%). On
  the record.*; `government` in the guild hall: *No government claims this ground. Local law here: sales tax 6% (B
  Street) — the realm's is 8%.*; Alice 403 *you do not hold /address/saxonberg/b-street, and it is not public — it is
  held by the Surveyor General (Dana)*.
- 38c green (advance to 22:00, 8 s): `look lampposts` on Market Street's corner — *The lamps are burning, …*.

### Drive record — Stage 2, W8 (steps 1–34, 17a–b)

**2026-12-18**, the same command on port 2031. Eleven runs; **not yet all green**. Runs 1, 3–9: 38/39, every W8 step
green but 33 at least once. 31 *"the members' room … members' board"* by day and at 22:00 (the night advance took 27–304 s
of real time — 300 s was the old timeout; raised to 900 s). 32 *"Posted gig 1 on the members' board: watch the members
room for 2 hours, for 10 zorkmids (held in escrow once it is claimed)."*, its paper at `…/members-board/gigs/1` (open).
34 *"Posted gig 2 … The board took its posting fee, 2 zorkmids."*, one escrow-release leg of 200 to the guild's account;
the testbed board (a group's ground) *"A public noticeboard takes a posting fee, and nobody holds it who could be paid."*
**33 is staging, not game code:** Carol's `job` and `job claim 1` refused *"The members' board is for members of the
Moderators' Guild."*; Bob's re-admission is the part that fails. `group add` names a person by sight, so it does not
work at night or on a sleeper. A re-login also did not re-home Bob in runs 8 and 9 (run 8: his `job` read the plaza's
bare board; run 9: `go back` failed a validator). The staging now happens by day at the guild hall with `wake`s, plus
diagnostics. Runs 10 and 11: **boot hangs** (no answer in 600 s; the log stops after `wiki-starter`'s install, as in
W7's run 2). Killed and retried once, as the doctrine says, then stopped. ⚠ Run 6 was killed at once: its `reset:db`
landed 20 s after W9's world on 2041 started booting on the same database.

### Boot-hang hunt (2026-12-18)

**Found and fixed, not reproduced live.** `StuffApi.singleton`'s wait on a singleton whose CLONE was still in flight
(not yet registered) was invisible to the establishment cycle check, as were `ensureConstituent`'s two waits on an
in-flight row. A walk that reached a room another chain was still cloning waited unrecorded; when that room's
establishment reached back into the walk the check saw no cycle, and each waited on the other forever (CPU flat, no
error). Those waits now go through `#mayAwaitEstablishment`/`#awaitEstablishment`. A unit test
(`stuff-singleton-establishes.test.ts`) deadlocks without the fix and passes with it. **Boots:** 39 fresh boots before
the fix, 0 hangs (17 plain, 8 through the wire harness, 1 with mongo jitter, 7 with the boot timers swept 5–95 game-s,
2 more in a finer sweep, 4 with clone jitter; 92–105 s plain). 10 consecutive fresh boots after it, 0 hangs (93–257 s;
the slow ones ran under test:near's load). **W10's hang was something else.** mongod's log shows W8's run 6 dropped
`saxonberg_build3` at 14:19:12Z, 17 s into W10's boot (reset 14:18:55Z): two worlds on one database. W8's runs 10–11
both stopped about a minute in, at the same point (after six pigment constituents, with the archive's late-copy line
last and the grid's compile never finishing). That fits this cycle but is not confirmed; their logs were overwritten by
the hunt's harness boots.

### Drive record — code-complete (full)

**2026-12-18**, `packages/wire/tests/paths.dirty.wire.test.ts` — **steps 1–40 in ONE world, in order** — on a fresh
world every run (`reset:db`, then `WIRE_EXTRA_PACKS=paths-second-listing,paths-archetype-clash WIRE_BOOT=1
WIRE_PORT=2023`, torn down by the runner). Twelve full runs; **run 12 at 1efa7c1dc7: 48/48 green** (vitest 726 s, of it
the boot 94 s; the three day-scale clock advances took 17–39 s each on a quiet box, load ≈ 1). No boot hung (13 boots,
91–97 s; the restart at step 40 stopped in 3 s, 0 hosts failed).

**Requirement steps: 46/46 driven and green** — 1–40 plus 25a, 25b, 30a, 38a, 38b, 38c (the drive's own 17a/17b and
37a also green). Partial as recorded at their stages, unchanged: **30a** drives what still applies after standing
(D42 superseded the show-moderator seats, the lease, the crew jar and the appropriation); **36**'s lounge half is not
driven (no lounge sale is big enough for 5% and 8% to differ — the realm rate is the unit's and the square's absent
line); **18** reads `calendar` for `clock`; **2** reads `$HOME` for `var HOME`. **W8's step 33 (Bob re-added to the
roll) is green for the first time.**

| step | run 12 read |
|---|---|
| 1–21, 17a/b | as the Stage-1 re-drives (the record lines unchanged; 7: 592 blueprints) |
| 22–25b | Guild Clerk Alice then Wren-alt, Bob refused, *Speaker of the Capital House — Alice, seated … Round 1: 100%*, the Ministry of Engineering, the six organizations 200/404 |
| 26–30a | *Asked the court for 7 days … case 1*, contested; the jury at `…/cases/1/jury`, no ballot in the tree; bill 1's vote under the bill; the show's poll 1; *There is no court called nowhere.* |
| 31 | the members' board seen at 12:00 and 22:00 (advances 17 s, 24 s) |
| 32–34 | *Posted gig 1 on the members' board …*; Carol *The members' board is for members of the Moderators' Guild.* twice; **Bob claims gig 1, escrow held**; the fee leg 200 to the guild; the testbed board refuses (`job-fee-no-payee`) |
| 35–36 | 5% on the record, 0.20 refused, `config` names the Minister; tax 180 on 3600; the square prints no local-law line |
| 37–38c | oak by path and name, the redirect; handbook rev 2, Carol refused naming the guild; the Surveyor General seated; B Street added, 6%, Alice refused naming the Surveyor General; the lamps burning at 22:00 |
| 39 | every path browsed a level at a time, each shown to its readers; the hire, the case and Alice's group refused to a stranger |
| 40 | stopped in 3 s; the five reads word for word; hire, case (contested), jury, poll, gig 1 claimed, 5% and 6%, B Street, rev 2 read back; the boot dropped 12 stale indexes (`descriptor_banks` among them), none failed |

**B2** (the green file, one run on a fresh world, restored after): broke one assertion each — 33 (the gig's paper
expected `open`), 36 (the square expected a local-law line), 38b (the refusal expected *the Minister of Finance*),
40 (the handbook expected rev 3 after the restart). **Exactly those four went red, 44 green**, each on the broken line.

**Defects found and fixed** — one BUILD fix, the rest the drive's staging (steps written separately now share one
world and three game days of jumped clock):
- **Build — `f46e340db5`**: game time never reads before its anchor. A fresh world's kept goods (the distributor
  counter's malt sacks at the cash-and-carry) were stamped with a NEGATIVE thermal clock (−6.86 s) at boot, and the
  restart refused them (`setThermalClockStamp: expected a finite number >= 0`) — the world could not boot (run 4).
  The species build saw the same crash (−23.68) and recorded it as not theirs. Cause: `currentGameSeconds` let the
  host's wall clock step BACK past the anchor (a VM's time sync), and on a fresh world (anchor 0) that is negative.
  Clamped at the anchor; `WorldClockApi.test` gains the stepped-back case.
- Drive — `1bc5fcf59a`: Bob (and Wren) wait out step 31's nights in the guild hall — left on the plaza, Bob was
  *"not conscious enough"* by morning (run 1); step 39 browses the CMS tree a level at a time (the tree lists one
  level; `/compact/court/cases/1` is two down).
- Drive — `63d926df5d`, `4152e599a6`: 38a by day with Pat and Dana indoors (left on the plaza through two nights,
  their logins did not re-home them and Pat could not find Dana: `no-target`); its timeout covers the day advance.
- Drive — `05cda527dd`, `071838c134`, `fdfa26280d`, `1813d98ba4`: the single-character cast dressed for the season
  (`dress` — the greatcoat) and fed before EVERY day-scale jump; the bar's house topped up by a Treasury
  appropriation before 36's purchase (it once could not cover six coffees after the wages of two jumps).
- Drive — `78ad93a152`, `1efa7c1dc7`: a FRESH stranger from 38c on. ⚠ **For the owner:** Carol — dressed, fed before
  each jump and indoors since 38a — was found **dead of dehydration at the end of 38c's jump in four runs out of
  four** (7, 8, 10, 11; in run 11 in the guild hall), ~10 game hours after a full `nourish`. Nobody else in the cast
  died of it. She is the accused in case 1 (a realm mute, 3 days); the cause is not found. Not paths code (no paths
  change touches the body, metabolism or the mute's effects); worth its own look.
- Also seen, not this build's: Wren-alt, never dressed and left on the plaza, died of hypothermia by step 31's second
  night in every run (unused after step 23).

**The soak drive** — `packages/wire/tests/paths.soak.dirty.wire.test.ts` (`9a5f200dfb`), written and typechecked,
not run (the soak lane runs it after merge): S1 a claimed gig on the members' board left past its 48 game-hour claim
reopens under the same number (paper and row); S2 case n's hold ends unverdicted — `lapsed` at
`/compact/court/cases/<n>`, the jury closed under it; S3 three forced nightly resets (`forceReset`, a game day apart —
a run cannot wait three real nights) move and renumber nothing at a home (`~/diary`) or `/guild/moderators/hires/`,
and the next application numbers above the last. `lint:wire-content` ceiling 137 → 138 (test-only).

**The walk** — `e2e/tests/paths-walk.spec.ts` (`0e989be653`), a real Chromium on a fresh test world (server :2023,
vite :5183), **7/7 stations green** (17 s, third try): 1 `cd` → *(your home)*, `ls` lists `groups/`, the content
editor's tree opens documents → home → the key → `groups` → `stargazers`; 2 `group make`, the subject read by the
group, Carol *There is no subject called stargazers.*; 3 `job apply` answered in the prompt strip, the PM's `house
applications at moderators` lists it; 4 the PM admits Bob and swears him constable, his `--propose 7d` mute,
Carol's contest, `court case 1` names `/compact/court/cases/1` and the jury; 5 the show's poll asked, voted,
listed; 6 `wiki /wiki/moderators-guild/handbook` reads rev 1; 7 the PM sets Market Street's 5%, `government` there
prints the local-law line. Tries 1–2 were the walk's own: the `cms` card opens from the right column's tab; a
constable's seat is for guild members (Bob is admitted first).

The record line (`.suite/drive-green`) is written at the final sha: the drive ran at 1efa7c1dc7 and nothing it reads
changed after it (`git diff 1efa7c1dc7` touches only the walk's spec and this doc).

### Drive record — finalize

**2026-12-18**, at **42fe9ee882** (master merged in; source fingerprint `d5d6eeff1d`), after the review and
`/finalize` source changes since the code-complete drive (b1451cacd0): guests have no home, `getHomePath`/script/`do`
on the shell mixins, the retired-collection list removed, and the audit fixes (`718bee95a4`, `0c3bf412df`,
`497b5ab43d` — no plain save over a kept record, cases only at `/compact/court` and no juror on their own case, the
crawl's bodies, members-only boards enforced in `ContractLogic` unloaded, readers filed inside the turn, `GroupApi`
reads gated, `JobBoard` setters gated, the posting fee after the gig, the sale tax read once, `StuffApi.singleton`'s
cycle error).

**The drive** — `packages/wire/tests/paths.dirty.wire.test.ts`, the recipe above (`reset:db`, then
`WIRE_EXTRA_PACKS=paths-second-listing,paths-archetype-clash WIRE_BOOT=1 WIRE_PORT=2023`): **ONE run, 48/48 green on
the first try** — vitest 1129 s (tests 961 s; the boot 149 s on a box at load 3–5, against 94 s at code-complete;
38c's advance to 22:00 took 149 s; the restart at step 40 stopped in 4 s, the reboot dropped 0 stale indexes).
**Requirement steps: 46/46** — 1–40 plus 25a, 25b, 30a, 38a, 38b, 38c (the drive's own 17a/17b and 37a green too);
partial as before, in their substituted/partial form: 2 (`cd $HOME` for `var HOME`), 18 (`calendar` for `clock`),
30a (the D31/D42-superseded parts), 36 (the Market Street half). The fee leg (34) is still 200 to the guild with the
fee now released only after the gig is written; Carol is still refused the members' board twice (33) with the rule
read in `ContractLogic`. **No "reached back for itself" cycle error** in the boot log or the restart's (nor in the
walk's server log). The runner's end-of-run purge printed `fetch failed` after the world had stopped — the harness's,
not the drive's; nothing depended on it.

**Defects: none** — no build fix and no staging fix; nothing re-run.

**The walk** — `e2e/tests/paths-walk.spec.ts` on a fresh test world (`reset:db`; server :2023 `AUTH_MODE=test
SAXONBERG_TEST_WORLD=1`, up in ~2 min; vite :5183): **7/7 stations green, first try** (19.4 s). Both torn down by
process group.
