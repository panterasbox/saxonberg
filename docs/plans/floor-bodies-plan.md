# The floor — bodies at paths: the extraction plan

Executes [floor-requirements § Bodies at paths](../requirements/floor-requirements.md) (the owner, 2026-12-11,
reopened at review of !857). **Kind:** re-plan of a built feature. It continues
[floor-plan](./floor-plan.md) (W0–W8b as built, D1–D117): waves here are **W9–W13**, decisions **D118–D163**.
**Revised 2026-12-11** after the owner ruled G-B1–G-B9 (requirements, *The planner's gaps, ruled*): D148–D163, W13,
and the amendments marked *(ruled)*.
**Lead end:** kernel (the legislature's mechanism stops naming the Compact), then the platform pack (the Compact as
the first body), then the terminus pack (the Moderators' Guild's government, the second body, at the new root `/guild/moderators`),
the client's rail last.

What changes, in one sentence: *the three houses, their seats, the Prime Minister, the Clerk, the paths and the rule
leave `FloorLogic`'s constants and become one `body` document's declaration; every act names a body (`--in`,
default `/compact/legislature`); a second body ships to prove it.* The Compact's every line, its blocking drive (18
steps) and its census are the regression proof and pass **unchanged**.

Not touched: `floor-plan.md` (a verification agent holds it), the requirements, civics' `Government`.

---

## Product gaps for the owner

**G-B1–G-B9 are ruled** (requirements, *The planner's gaps, ruled*) and folded in below, each cited where it lands.
The rulings opened these; **none is decided here**, and each names the reading its wave is written against.

- **R1 — who holds the guild's pen once the guild holds `/guild/moderators`.** Organization-held title admits the
  organization's **staff** to write, and *staff* is anyone holding any position (`Organization.employs`,
  `AccessRegistry.ts:600`) — a membership seat included. As the code stands, every member of the guild could rewrite
  the body's declaration, the guild's own organization row and the laws under `/guild/moderators/rules` without a
  bill. Reading (D149): **a membership seat reads and does not write** — the guild row's own words (*"a member is a
  member, not an employee"*) — so the pen is the head's (the Guild Master, or the caretaker while the seat is
  vacant). This changes the write rule for every organization with a membership seat (today: this guild only).
  **Blocks W12.**
- **R2 — what somebody off the roll sees of a members-only body.** With G-B5, `bill`, `chamber` and `election --in
  moderators` are refused for a non-member. Reading (D152): the body's **declaration** is always nameable (so the
  approved *You are not on the Moderators' Guild's roll.* still answers an act), and a **read** of its books answers
  the store's existing line (*You hold no title over ‹path›, and it is not public.*). Charter 0.4's *anyone may read
  how many members it has* is then not served by `chamber`; it stays where it is served today (the front page's
  count).
- **R3 — the rail's list has no heading worded.** G-B7 words the entries (each body by its name). Reading: no
  heading; the bodies are the rail's top level, the Compact first, and a body's empty sections (the guild has no
  laws' subjects and no rooms) show as the Compact's empty ones do.
- **R4 — the deploy.** `hires` is kept across resets and keys membership by the organization's path; `content` is
  kept too. Moving the row leaves both naming a path nothing answers at. P22 says no shim: **a `content` reset and a
  `hires` reset at deploy**, noted on the MR. A `hires` reset drops every application and admission on record — the
  owner's call to make knowingly.
- **Consequence to know, not a gap:** G-B6 fires the office-changed event with *no new listener*; the crawl's
  existing listener therefore carries a Guild Master's seating line, as it carries a Speaker's.

---

## Grounding

Opened at `ce3e73e7d8`. Paths under `packages/server/src/mud/` unless rooted.

### Compact-specific in the built code (what moves into the declaration)

| what | where | note |
|---|---|---|
| the two register rows, the bills and elections branches | `platform/idea/api/FloorLogic.ts:74–83` | `BILL_REGISTER`, `BILLS`, `ELECTION_REGISTER`, `ELECTIONS` |
| the Clerk's seat (attests) | `FloorLogic.ts:89`, used `:901` | `officeHolderOf`, never `holdsOffice` (E3) |
| the floor's subject, the law root, the law kind | `FloorLogic.ts:92–102` | `FLOOR_SUBJECT`, `LAW_ROOT`, `LAW_KIND` (the kind stays a constant, D8) |
| ⭐ the three houses: stock, word, Speaker's seat | `FloorLogic.ts:115–121` (`HOUSES`) | read at `:300, 335, 361, 374, 509, 745, 1239, 1280, 1302, 1596, 1623, 1700, 1708, 1714` |
| the Prime Minister's seat | `FloorLogic.ts:124`, used `:362, 597, 617` | |
| the rooms' root (`<root>/<house word>`) | `FloorLogic.ts:127`, used `:1672` | |
| admission = the Compact character | `FloorLogic.ts:452, 504, 539, 559, 764, 801, 850` and `member()` `:1753–1773` | no roll check exists: everyone sits in every house; zero weighs nothing |
| a second needs standing in some stock | `FloorLogic.ts:509` | |
| `electorate: 'compact'`, `weighs: house.stock` on every vote | `FloorLogic.ts:512–520, 820–828, 964–975` | |
| *"Speaker of the ‹word› House"* in vote questions; `seatElected(…, '‹word› House')` | `FloorLogic.ts:821, 965, 999` | |
| the rule and windows from `legislature.*` | `FloorLogic.ts:1720–1736` (`rule()`, `windows()`), `:962` (the vote window) | `lib/config/AppSettings.ts:164–191` |
| the roll = a stock's | `FloorLogic.ts:399, 1301–1316`; `api/standing.ts:447–458` (`rollOf`, gated to `VoteLogic` + `FloorLogic`) | |
| one floor's state for the process | `FloorLogic.ts:171–207` (`turn`, `lastReadingS`, `queuedReconcile`, `writes`, `settled`, `rolls`, `positions`, `names`), `WAKE_TAG` `:130` | |
| the houses as stocks in the ledgers | `lib/governance/BillLedger.ts:37, 64–103` (`house: Stock`), `:224` (`STOCKS`), `:341` (`>= 3` overrides), `:344` (`>= 2` passes); `lib/governance/ElectionLedger.ts:36, 145` | |
| the roll read by stock inside the vote substrate | `platform/idea/api/VoteLogic.ts:441–450` (`houseCount`), `:712–722` (`rankedCountOf` reads `StandingApi.rollOf(vote.weighs)`); `lib/vote/Vote.ts:129` (`weighs: Stock`) | |
| the Compact-character check at the cast | `VoteLogic.ts:567–580` (`castingVoter`) | stays: it is the `compact` electorate's |
| `FloorRegister`, gated to `FloorLogic`, one row per book | `platform/idea/registry/FloorRegister.ts`; rows `packages/content/platform/content/compact/legislature/floor-register/{bill,election}.yaml` | the register's owner must be a prefix of its own row's path (`DocumentLogic.ts:1089–1094`) |
| `HouseWord = 'Capital' \| 'Labor' \| 'Consumer'` | `packages/types/src/index.ts:3203`, used `:3207, 3246, 3299, 3377, 3419, 3421` | |
| the houses' and seats' **words** | 45 of the 140 rows under `packages/content/platform/content/reasons/floor/` say *House*, *Speaker*, *Prime Minister* or *three houses* in the template (`{{ house }} House`); `packages/client/src/components/govern/floorWords.ts:39` (`HOUSES`) and `:97–318` compose the same words client-side | |
| the views' help and `house` args | `packages/content/platform/content/platform/cmd/governance/{bill,chamber,election}.yaml` | `house` is `required: true` on six `election` subcommands |
| the front page's Fund row | `FloorLogic.ts:397–401` (`capitalHouseFigures`) | |
| the screen's scopes | `platform/idea/source/FloorSource.ts:115–165` | no body in the params |

### Already generic (stays as it is)

- `lib/vote/HouseCount.ts` — counts `{subject, scalar}` members against a rule; **a heads house is every scalar 1**, with
  no change to the class (`:104–125`). `HouseCount.walk` is shared by bills and closing counts.
- `lib/vote/RankedCount.ts` — weights in, rounds out.
- `BillLedger` / `ElectionLedger` — pure; only the house's *type* and the two pass counts are the Compact's.
- The reconcile-on-read walk, the settle rule (D101), one-roll-per-walk (D102), the reading floor (D83).
- `DocumentApi.enactLaw` (`DocumentLogic.ts:1195–1235`) — pinned to a `bill` with an `enacted` event; it does **not**
  check where the target is (see D133).
- `SubjectApi.makeFor`, `DocumentApi.diffOf`, the `subject` kind, `StreamApi.offerRealmLine`.
- The three views' one-word shape, the controllers (IO only), `CitizenMixin`'s affordance.
- The reset marker (`wipedWithAccounts`; `schema/documents.yaml:48`) — a marker, not a path: it follows any body.

### The second body's ground

- The guild: `packages/content/terminus/content/stuff/idea/Organization/the-moderators-guild.yaml` — an
  `Organization`, one position `member` (`membership: true`, `hiring: reviewed`), appointing authority the Clerk's
  office (caretaker). Charter: `packages/content/compact-law/content/law/moderators-guild-charter.yaml` provision 2
  (`state: "uncodified — … elections are not built"`), 0.4 (who reads the roll).
- ⚠⚠ **`Organization.holdersOf` reads live bodies only** (`platform/idea/api/EmploymentLogic.ts:732–740`;
  employment.md: *"`openingsFor` and `holdersOf` still read live bodies only"*). A roll built on it would shrink
  when members log out. The one durable read is private: `EmploymentLogic.membersOf` (`:3690–3716`) — the
  `appointed`, un-ended `hires` rows at the membership seat (kept across the nightly reset), unioned with live
  holders who have no row. It returns names; the roll needs identity paths (D127).
- `GroupApi.membersOf(ref)` returns `Stuff[]` (`api/group.ts:48`) — live bodies; its durability is the provider's.
- The Guild Master is **not** an office: `office` rows are the Compact's (`/compact/offices/<key>`,
  `OfficeCatalogue.pathOf`), `CompactApi.seatElected` checks the Compact character and emits the world-wide
  `Events.OfficeChanged`, and P25 records that the Guild Master left that list for its own body.
- The Compact's drive world loads `['platform', 'test-fixtures', 'compact-law']`
  (`packages/wire/tests/floor.dirty.wire.test.ts:100`); the guild is the `terminus` pack's.
- Options bind lexically: before the subcommand against the view's `options:`, after it against the subcommand's
  (command-spec.md § Options). A missing required positional is a `shape` error that falls through
  (command-routing.md:909).

### The rulings' ground (opened after G-B1–G-B9)

- **The `/corpo` precedent for a root.** `packages/content/corpo-aevex/`: `content/corpo/aevex.yaml` is an
  `Organization` row at `/corpo/aevex`; its `pack.yaml` claims `{ extent: /corpo/aevex, holder: … }`; a row and a
  folder share one name (`corpo-goodkin/content/corpo/{goodkin.yaml,goodkin/}`). No `/corpo` zone seed row exists.
  Root lists in code: `packages/server/scripts/check-boot-entries.ts:93` (`CONTENT_ROOTS`),
  `check-wire-content.ts:112` (placeholder paths). `pack-roots.ts` / `classFileOf` read only packs with a `src/`.
- **Who names the guild's path today (21 files):** `packages/content/platform/content/compact/constabulary.yaml:54`
  (`requires.member`), `packages/content/terminus/content/stuff/idea/Business/bobalu-smallberries-productions.yaml`,
  `packages/content/terminus/content/ads/moderators-guild.yaml`, `packages/content/platform/content/platform/cmd/
  banking/house.yaml` (help), `packages/content/compact-law/content/law/{constabulary-charter,moderators-guild-
  charter}.yaml`, `packages/content/terminus/src/__tests__/moderators-guild.test.ts`,
  `packages/server/src/mud/platform/idea/cmd/banking/house/__tests__/house-hiring-view.test.ts`,
  `packages/wire/tests/{broadcast,court,floor.census,hiring,moderation-go-live,moderation-go-live.soak,privacy-holes}
  .dirty.wire.test.ts`, `e2e/tests/{court,hiring,privacy-holes}-walk.spec.ts`,
  `docs/subsystems/{employment,moderation}.md`. Stored: `hires.organization` (`schema/hires.yaml`: `reset: keep`),
  each member's employment record (`holder_snapshots`, wiped nightly), the `content` row (`keep`).
- **Title through an organization admits its staff to write** (`platform/idea/registry/AccessRegistry.ts:596–612`:
  `org.employs(subject)` → true, then the appointing authority); `employs` is *any non-exited position*
  (`lib/employment/Organization.ts:737`). A private path admits the same people to read (`opensBooksTo`, `:759`).
- **`PrincipalRef` has six kinds** (`lib/employment/Authority.ts:61–78`), parsed at `:160–190`, resolved at
  `platform/idea/api/EmploymentLogic.ts:160–185` (`holdsAuthority`), keyed at `:330–342`, with the
  elected-seat exemption from the executive's override at `:486` (D85) and two special cases
  (`AccessRegistry.ts:606`, `Organization.ts:527`).
- **Readers have one writer.** A `readers` document is `filed: readers`, written only by `AccessRegistry`
  (`kinds/readers.yaml`); a pack cannot ship one, and `pack.yaml` has no readers field. A **catalogued** kind reads
  regardless of mode (document-store.md § The read gate) — so a `body` document is readable by everyone while the
  bills under it follow the path's readers.
- **The naming rule is leaf-only** (`platform/idea/api/SubjectLogic.ts:373–402`): `findByKey(kind, 'word', leaf)`,
  kept to the readable, `GrammarApi.nameAmong` on the leaf.
- **`Events.OfficeChanged` has one emitter** (`CompactLogic.announce`, `:402–417`), worded by the row
  `office-ticker-elected` with facts `{ body, name, office }`; listened to by `StreamLogic` (the crawl).
- **The floor reads its books as the actor** (`DocumentApi.read` / `list` in the caller's frame) — public today, so
  it never mattered; a wake has no actor.

---

## ⭐⭐ New substrate

| # | item | ledger |
|---|---|---|
| B1 | document kind `body` (`packages/content/platform/content/kinds/body.yaml`) | *genuinely new* — searched the kinds for a legislature, a council or a government declaration: `office` (a seat), `subject` (a place to talk) and civics' `Government` Idea (identity and jurisdiction, ruled separate). The `subject` kind is the shape it follows (D18). |
| B2 | `Body` (`lib/governance/Body.ts`) — the declaration as a value: houses, rule, passes, executive, attester, laws, the names; pure | *genuinely new*; twin of `lib/forum/Subject.ts` and `lib/governance/Office.ts` |
| B3 | `BodyCatalogue` (`platform/idea/catalogue/BodyCatalogue.ts`; row `/platform/idea/catalogue/BodyCatalogue`) — a per-path `DocumentCatalogue`; its `parse` is the installer's validator | L-row of `SubjectCatalogue` (D19); *no new catalogue shape* |
| B4 | `shipped: { dir, at: path }` — a declared kind whose files each name their `path:` (the subject files' rule, D20, as a trait); `content/bodies/*.yaml` | generalizes D20; `PackLogic`'s bespoke subject strategy is untouched |
| B5 | `RollRef` (in `lib/vote/Vote.ts`) — whose roll a vote counts and how a member weighs; `Vote.weighs` holds one | replaces `weighs: Stock` (a field's type widens; no new field) |
| B6 | `VoteApi.rollOf(roll)` ↔ `VoteLogic.rollOf` — reads a `RollRef` into `RollMember[]` | replaces the two inline `StandingApi.rollOf(stock)` reads in `VoteLogic`; `StandingApi.rollOf` stays the stock's reader behind it |
| B7 | `EmploymentApi.rollOf(organizationPath, positionKey)` — a seat's holders on the durable record, as identity paths | the first half of the private `EmploymentLogic.membersOf`, made a read (the front page's count and `house roster` then stand on it) |
| B8 | `DocumentApi.fileInBody(bodyPath, kind, data, where)` and the transport name `body` | replaces `saveToRegister` for `bill` and `election`; twin of `saveSubjectFor` (D47) and `saveStreamRecord` |
| B9 | reason rows `floor-no-such-body`, `floor-body-ambiguous`, `floor-not-on-roll` | the approved table's three lines |
| B10 | the Compact's body document (`packages/content/platform/content/bodies/legislature.yaml` → `/compact/legislature`) | content |
| B11 | the root `/guild/<name>`; the guild's organization row at `/guild/moderators`; its body document at the same path; the claim (terminus pack) | the `/corpo/<firm>` shape *(ruled, G-B1)* |
| B12 | `PrincipalRef` kind `body-seat` — `{ kind, body, house, caretaker }` (`lib/employment/Authority.ts`) | a seventh kind beside `office` and `seat`; *genuinely new* — `office` is the Compact's list, `seat` is civics' *(ruled, G-B3)* |
| B13 | `FloorApi.holdsSeat(principal, bodyPath, houseKey)` — does this person hold a body's seat now | the read `body-seat` resolves through, as `CompactApi.holdsOffice` is `office`'s |
| B14 | a title claim's `readers: private` in `pack.yaml`, applied by `AccessApi.setReadersForClaim` | the pack-side twin of `setReadersFor` (S20) *(ruled, G-B5)* |
| B15 | `GrammarApi.pathAmong(typed, paths)` and `GrammarApi.shortestSuffix(path, paths)` | generalizes the leaf rule; beside `nameAmong`, *the one naming rule* *(ruled, G-B8)* |
| B16 | the floor source's scope `bodies` (per viewer) and `FloorApi.myBodies()` | twin of the `mine` scope (D114) *(ruled, G-B7)* |
| B17 | reason rows `floor-recent-passed`, `floor-bill-passed-by` | the two ruled lines (G-B2) |

**Retired:** `FloorRegister` and its two rows (W10); `HOUSES` and every constant in the grounding table's first eight
rows (W9); `StandingApi.rollOf`'s gate to `FloorLogic` (W10 — `VoteLogic` alone reads it); `HouseWord` (W9);
`FloorApi.capitalHouseFigures` (W11 → `houseFigures`); the client's `HOUSES` (W9).

No new mixin, hook, protocol, event, collection, Api class, setting key or subcommand word. One new top-level root.

**Per item — P10 · P11 · P12 · P13.**

| # | P10 metadata is a document | P11 no caller branches on the destination | P12 no synonym | P13 right host |
|---|---|---|---|---|
| B1 | yes — a document at the body's own path; its mutable state is its bills' and elections' growing lists, not the declaration | every act passes a body word; the logic reads the declaration | not `office` (one seat), not `subject` (talk), not `Government` (ruled separate) | the document tree, at the path its holder holds — the ruling |
| B2 | n/a — a value | the house's roll kind and the seat's kind are answered by the value's own methods (`admits`, `gatesDrafting`, `seatKind`) — one place | not `Subject`, not `Office` | `lib/governance/`: *the legislature's own values* beside `BillLedger` |
| B3 | serves documents | — | reached through `FloorApi.bodies()`; no `BodyApi` | `platform/idea/catalogue/`, as every per-path family |
| B4 | n/a — a trait | the installer reads the trait; no kind is named | not `in-tree` (lands at the file's own relative path), not `dir` alone (lands at `root + key`) | `DocumentKind`'s `shipped` trait |
| B5 | n/a — a value on the vote row | `VoteLogic.rollOf` dispatches on it; no caller does | widens `weighs`; no second field | the vote: *who a vote counts, and how much* |
| B6 | n/a | one door for every roll kind | not `StandingApi.rollOf` (one stock; a guild's members are not standing — P13 fails there) | `VoteLogic`: *one substrate for every vote* |
| B7 | n/a | — | not `holdersOf` (live bodies — employment.md's own ⚠), not `rosterOf` (a reader's view, names, gated to the roster's readers) | `EmploymentApi`: who holds a seat is its question |
| B8 | n/a | the body's path and the kind derive the written path; the caller passes a number and a house key | not `saveToRegister` (needs a `Registrar` Stuff under the owner — a body is a document, and a row per body is what the ruling removes); not `save` (the holder's own write, which must not edit a filed bill) | `DocumentApi`, beside the other named transports |
| B9–B11, B17 | rows and documents | — | — | their packs; `/guild/<name>` answers *who makes · who owns* beside `/corpo/<firm>` |
| B12 | n/a — a value on a row | `holdsAuthority`'s switch is the one place kinds are told apart, as now | not `office` (the Compact's seats; P25 took the Guild Master off that list), not `seat` (a civics government's) | `Authority.ts`: *who may fill this position, as data* |
| B13 | n/a | — | not `mine().seats` (the actor's own, with a walk); this asks of anybody, with no walk and no turn (D151) | `FloorApi`: a body's seat is the floor's record |
| B14 | the setting stays a `readers` document | the installer calls one door | not `setReadersFor` (gated to `SubjectLogic`, for a subject it just made) | `AccessApi`: readers are its rule; the claim is where a pack states title |
| B15 | n/a — pure, strings in | subjects and bodies call the same two | `nameAmong` matches a word to keywords; these match a trailing path | `GrammarApi`, beside `nameAmong` |
| B16 | n/a | — | not `mine` (one body's positions and ballots) | the floor's source |

**P17.** No event and no broadcast is added. A body-kept seat's seating emits the **existing**
`Events.OfficeChanged` (ruled, G-B6; D156) — world-wide by the owner's E5 ruling, no listener added. The screen's poke stays
a method call, now carrying the body's path.

---

## ⭐⭐⭐ The surface, by kind

### The `body` kind

```yaml
# content/kinds/body.yaml (platform)
title: Body
traits:
  titled: { field: name }
  keyworded: { leaf: true }
  shipped: { dir: bodies, at: path }
  catalogued: { by: /platform/idea/catalogue/BodyCatalogue, load: per-path }
fields:
  name: { type: string, required: true }      # without the article: "Moderators' Guild"
  houses: { type: list, required: true }
  passes: { type: number, required: true }
  rule: { type: map }
  executive: { type: map }
  attests: { type: map }
  laws: { type: string, required: true }
  crawl: { type: boolean }
```

A house: `{ key, name, short, roll, weighs, seat }`.

- `key` — lowercase letters; the word typed (`capital`), the elections' folder, the house in every event.
- `name` / `short` — *Capital House* / *Capital*. A body with one house may leave both out: they are the body's
  `name` (the approved *"a house that is the whole body: the body's own name"*).
- `roll` — exactly one of `{ stock: capital|labor|consumer }` · `{ position: <key> }` (a seat of **the organization
  that holds the body's path**) · `{ group: true }` (the members of **the group that holds the body's path**). D126.
- `weighs` — `standing` (a stock roll's default; valid only on one) or `heads` (the default otherwise; allowed on a
  stock roll: one each for everyone with standing).
- `seat` — `{ office: <key> }` (a Compact office: `office_holders` holds it) or `{ title, name }` (a seat the body
  keeps: *Guild Master*, *Guild Master of the Moderators' Guild*; held by its election's record). D129.

`passes` — how many houses' certifications pass a bill (1 ≤ passes ≤ houses). `executive` — absent, or `{ office:
<key>, veto: true }` (signs, vetoes, silence enacts; **every** house certified overrides). `attests` — absent, or
`{ office: <key> }`. `laws` — the root its laws live under (D133 pins it). `rule` — any of `carryShare`,
`quorumShare`, `buildPeriodSeconds`, `secondLapseSeconds`, `floorLapseSeconds`, `certifyWindowSeconds`,
`vetoWindowSeconds`, `seatVoteSeconds`; absent keys take the platform's (D123). `crawl` — its lines go to the
livestream crawl (G-B6).

The Compact's (`content/bodies/legislature.yaml`):

```yaml
path: /compact/legislature
name: legislature
passes: 2
laws: /compact/law
crawl: true
executive: { office: prime-minister, veto: true }
attests: { office: clerk-of-the-courts }
houses:
  - { key: capital,  name: Capital House,  short: Capital,  roll: { stock: capital },  seat: { office: speaker-capital-house } }
  - { key: labor,    name: Labor House,    short: Labor,    roll: { stock: labor },    seat: { office: speaker-labor-house } }
  - { key: consumer, name: Consumer House, short: Consumer, roll: { stock: consumer }, seat: { office: speaker-consumer-house } }
```

No `rule:` — the Compact's numbers stay the PM's `config` (*Defaults and settings*, unchanged).

### Where a body's things live (derived from its path, never declared)

| thing | path | Compact today |
|---|---|---|
| a bill | `<body>/bills/<n>` | same |
| an election | `<body>/elections/<house key>/<n>` | same (D111) |
| a bill's discussion | under `<body>/floor` when a subject is there (`…/floor/<law leaf>/bill-<n>` · `…/floor/bill-<n>`), else `<body>/bill-<n>` | same; the guild's are `/guild/moderators/bill-<n>` (the ruling's `moderators/bill-3`) |
| a house's room | `<body>/<house key>` if a subject is there | same |
| a draft | `/home/<you>/bills/<name>`, carrying `body: <path>` beside its other markers | + the marker |
| its laws | under `laws` | `/compact/law` |

### Api statics

`FloorApi` — every static gains a trailing `inBody?: string` (a path, a last word, or absent = the default body):
`docket`, `bill`, `chambers`, `chamber`, `draft`, `second`, `hold`, `drop`, `amend`, `sign`, `veto`, `certify`,
`holdCount`, `releaseCount`, `elections`, `election`, `stand`, `withdraw`, `closing`, `ballot`, `attest`, `mine`.
`file(draft)` takes none (D139). `owedNotices(author)` covers every body (the author's bills by the `author` card
key, as now, minus the path filter). New: `bodies()` → the `BodyCatalogue`; `myBodies()` (D157); `holdsSeat(principal, bodyPath, houseKey)` (D151); `houseFigures(houseKey, inBody?)`
(replaces `capitalHouseFigures`). The `election`-family statics take their positionals as given
(`words: readonly string[]`) — the logic takes the house word off the front when the body has more than one (D138).

`VoteApi.rollOf(roll: RollRef): Promise<RollMember[]>` — gated to `FloorLogic`. `VoteApi.houseCount(n, roll, rule,
atS?)` — its second argument widens from a stock. `OwnedVoteSpec.weighs?: RollRef`.

`EmploymentApi.rollOf(organizationPath, positionKey): Promise<string[]>` — gated to `VoteLogic`; read as the world.

`DocumentApi.fileInBody(bodyPath, kind, data, where: { n: number; house?: string })` — gated to `FloorLogic`.

`GrammarApi.pathAmong(typed, paths)` → one · none · tie; `GrammarApi.shortestSuffix(path, paths)` → the fewest
trailing segments of `path` no other of `paths` ends with. `AccessApi.setReadersForClaim(extent, mode)` — gated to
`PackLogic`.

### Value classes

`Body` — `path`, `name`, `houses`, `houseNamed(word)`, `soleHouse()`, `passes`, `executive`, `attests`, `lawsRoot`,
`crawls`, `billsPath()`, `billPath(n)`, `electionPath(house, n)`, `floorSubject()`, `roomPath(house)`,
`ruleOver(defaults)`, `gatesDrafting()` (true when any house's roll is the holder's), `toData()`. No statics
(`lint:lib-statics`); `BodyCatalogue.parse` builds it.

### Fields

`Vote.weighs: RollRef | null` (was `Stock | null`). `BillRecord` and `ElectionRecord` events: `house: string` (the
house's key; the Compact's keys equal its stocks, so its records are byte-identical). `EnactedEvent.how` gains
`'passed'` (a body with no executive). Draft marker `body`.

### View types (`@saxonberg/types`)

`HouseWord` retires. `HouseFigures`, `ChamberView`, `ElectionView`, `BillPosition.weights[]` carry `house: string`
(the house's **short**), `houseName: string`, and — where a seat prints — `seat: string` (*Speaker*) and
`seatName: string` (*Speaker of the Capital House*). `FloorMine.speakerOf` becomes `seats: string[]` (house keys);
`primeMinister` becomes `executive: boolean`. `FloorSubscriptionParams` gains `in?: string` and the scope `bodies`. `BillView.discussion` becomes the
subject's **path** (the hint is worded per reader, D155). Every reason row's
facts gain the same names.

### The command layer

- **`--in <body>`** — an option `in` (`type: string`, `field: in`) on the view **and on every subcommand** of
  `bill`, `chamber`, `election`, but `bill file`. No new subcommand, no new word (`lint:subcommand-words`,
  `lint:one-word` unchanged).
- **`election`'s `house` argument** becomes `required: false` on its six subcommands (D138).
- Help text: each view's `help:` gains one sentence for `--in`, in the sheet's voice (*drafted at build* — the
  requirements' rule for help text).

### Rows

New (the approved and ruled words, verbatim): `floor-recent-passed` — `{{ n }} passed — enacted.` ·
`floor-bill-passed-by` — `Passed by the {{ body }}, {{ date }}; enacted.` · `floor-no-such-body` — `There is no body called {{ word }}.` ·
`floor-body-ambiguous` — `{{ word }} names more than one body: {{ paths }}. Give the path.` · `floor-not-on-roll` —
`You are not on the {{ body }}'s roll.` Changed: the 45 rows naming a house or a seat take the names as facts
(`{{ house }} House` → `{{ houseName }}`, `Speaker` → `{{ seat }}`, `Speaker of the {{ house }} House` →
`{{ seatName }}`, `the Prime Minister` → the executive's office name, `Clerk of the Courts` → the attester's) —
**the Compact's output byte-identical** (W9's census pins it first).

### Settings

No key added, renamed or removed. `legislature.*` and `conviction.buildPeriodSeconds` become **the platform's
default for any body that declares no value** (D123); the key `legislature.speakerVoteSeconds` keeps its name (a
rename is a perceivable `config` change; the body's own field is `seatVoteSeconds`).

---

## ⭐⭐ Host placement

| new thing | host | what it claims about the host's other occupants |
|---|---|---|
| the declaration | the `body` document | nothing else is a `body`; a path with no `body` document has no floor |
| the shape's reads (`houseNamed`, paths, `ruleOver`) | `Body` (value) | pure; every body answers every one — a one-house body's `houseNamed` answers its sole house for any word it is asked without one |
| orchestration, the write turn, the wake, the settle state | `FloorLogic`, **keyed per body path** (D134) | one logic for every body — no per-body Stuff |
| roll reading | `VoteLogic.rollOf` | every standing-counted owned vote already names whose weight counts; polls and juries (`heads`, no roll) never reach it |
| the durable seat roll | `EmploymentApi.rollOf` | answers for any organization's any seat; a seat nobody was ever appointed to answers empty — honest, not a "no" default on most hosts: every organization has seats |
| the filing door | `DocumentApi.fileInBody` | only `filed: body` kinds (`bill`, `election`) |
| a body-kept seat's holder | the body's own `election` record (its latest `seated` event) | the Compact's seats stay offices; nothing new is stored |

**Guard test.** No mixin is added and no guard re-narrows a host. The one asymmetry — admission (D128) — is the
roll kind's own answer, not a guard on a class. **Quiet-form test.** `executive` and `attests` are absent rather than
defaulted: a body with no executive does not carry a veto that answers "no".

---

## ⭐⭐⭐ Convergence and divergence

- **`FloorApi` keeps its name and stays the one facade (D118).** Every body has a floor; the Api's sentence becomes
  *a body's floor: its bills, its houses' counts, its seats' elections*. A `BodyApi` would be a synonym with the
  same thirty statics (P12), and a rename is a ~30-file change with no behavior. `bodies()` reaches the catalogue
  through it — a catalogue is reached through its domain Api.
- **`FloorLogic` stays the orchestrator; the body is a declaration it reads (D119).** The alternative — behavior on
  the value or the catalogue — fails P13 twice: a value in `lib/` that reads rolls, casts votes and files documents
  is not a value, and a catalogue *looks a family up*. What a body **is** (its shape, its names, its paths) is on
  `Body`; what the floor **does** with it stays in the logic, which already holds the write turn (P1: the thing
  already doing the job).
- **The roll converges on the vote substrate (D125).** Three roll kinds, one reader, stored on the vote so the ranked
  count at the close reads the same roll the house's count did. `StandingApi.rollOf` keeps one meaning (a stock).
- **The books diverge from the register (D132).** A `Registrar` is a Stuff whose row sits under the branch it keeps;
  a body is a document. P19: the register's shape exists so *a society keeps its own book without the kernel naming
  it* — that reason holds for a body, and the pinned door gives it by the body document's own path instead of by a
  row's. Keeping the register would mean two template rows beside every body, which the ruling (*a body is a
  document at a path*) does not word.
- **Seats diverge by kind, in one place (D129).** The Compact's are offices (the `office` verb, `holdsOffice`, the
  pen's organization, the world-wide event all read them); a private body's is its own (P25). Three private methods
  of `FloorLogic` — who holds it, does the actor hold it, seat the winner — are the only code that asks which.
- **Civics is not converged** (ruled). No file under `lib/civics/` or `GovernmentApi` is read or changed.

---

## Plan-level decisions

- **D118 — `FloorApi` stays** (above). Its header sentence and floor.md's first paragraph are rewritten in W9.
- **D119 — `FloorLogic` orchestrates; `Body` declares** (above).
- **D120 — The default body is a kernel constant**, `DEFAULT_BODY = '/compact/legislature'` in `FloorLogic` — the
  ruling's own words (*defaulting to the Compact*). It names a path, as `LAW_KIND` names a kind; no setting (a new
  `config` key would be a perceivable thing nobody worded).
- **D121 — A body with no document refuses, never falls back.** The default body missing (a game that ships no
  Compact legislature) answers `floor-no-such-body` with the path's last word; nothing is synthesized (P3).
- **D122 — Naming a body *(ruled, G-B8)*.** A word starting `/` is a path, read through `BodyCatalogue`. Any other
  word is a trailing part of a path (`moderators`, `guild/moderators`): `DocumentApi.findByKey('body', 'word',
  { eq: <its last segment> })`, then `GrammarApi.pathAmong` — one → it; none → `floor-no-such-body`; several →
  `floor-body-ambiguous` with the paths sorted. A body's declaration is nameable by anyone (D152).
- **D123 — The rule: the body's value, else the platform's setting.** `Body.ruleOver(defaults)` where `defaults` is
  today's `rule()` + `windows()` + the vote window, read on use. The Compact declares none, so *set by the PM with
  `config`* stays true and its drive's `config` steps are untouched. A body that declares a value is out of `config`'s reach —
  the guild declares every one *(ruled, G-B4; D146)*.
- **D124 — Heads is a roll of ones.** `VoteLogic.rollOf` gives every member `scalar: 1` for `weighs: heads`;
  `HouseCount` and `RankedCount` are not changed. Quorum prints `Math.round(quorumShare × total)` of `total` for
  both (the approved `quorum 3 of 9` is ⅓ of 9 by the row the Compact's `1,000 of 3,000` uses).
- **D125 — `RollRef`.** `{ source: { kind: 'stock', stock } | { kind: 'position', organization, position } |
  { kind: 'group', group }, weighs: 'standing' | 'heads' }` — self-contained, so the vote row alone says whose
  ballots weigh what at its close. `FloorLogic` resolves a house's `{ position }` / `{ group: true }` to the body
  path's holder when it builds the ref (D126). A roll member is `{ accountKey, subject, scalar }` as today; for a
  position or group roll the account is found from the member's player id (`User` by `playerIds`, one query for the
  roll); a member whose account is gone (the nightly wipe keeps `hires`, not `users`) is not on the roll; **two
  members of one account are one roll row** (the first by path) — the vote substrate keeps one ballot per account.
- **D126 — ⚠ A non-stock roll is the path holder's own.** `{ position }` names a seat of the organization
  `ParcelApi.ownerOf(<body path>)` resolves to; `{ group: true }` the group it resolves to. A body cannot name
  somebody else's organization, so it cannot publish another body's headcount or weigh by a roll its holder does
  not keep — structural, the register invariant's shape (*a society keeps its own book*). A path with no holder, or
  a holder of the wrong kind, is a parse refusal at install and at save, and a read-time `Refusal` if title moved.
  A group roll is accepted only for a group stored in `groups` (durable membership); any other provider's group is
  refused at parse.
- **D127 — `EmploymentApi.rollOf`.** The un-ended `appointed` `hires` rows at the seat, unioned with live holders
  with no row, as identity paths — exactly `membersOf`'s set (which is rewritten over it, so the front page's count,
  `house roster` and the floor agree). Read as the world; gated to `VoteLogic`.
- **D128 — Admission is the roll kind's answer.** A stock house admits an account's Compact character (refusal
  `floor-not-compact`, asked where it is asked today — D66: not at `draft`/`amend`). A holder-roll house admits
  whoever is on its roll (`floor-not-on-roll`), asked at **every** act including `draft` and `amend` — the approved
  transcript refuses the draft. `Body.gatesDrafting()` is the one read; the vote's `electorate` is `compact` for a
  body whose every house is a stock's and `account` otherwise (an off-roll ballot weighs nothing by arithmetic, as
  a zero-standing one does). In a body of several houses an election act asks the named house's roll.
- **D129 — Seats.** `{ office }`: `CompactApi.officeHolderOf` / `holdsOffice` / `seatElected` as built. `{ title,
  name }`: the holder is the subject of the latest `seated` event among the house's elections, vacant when there is
  none; *holds* is the actor's identity path equal to it; seating appends `seated` and announces it (D156) — no Compact check. A body-kept seat has no vacate act (neither has an elected office: `office vacate`
  refuses one); the nightly reset empties both.
- **D130 — The executive and the attester are offices or absent.** `executive: { office }` and `attests: { office }`
  only: an executive seat a body keeps itself has no election (the PM's is a non-goal) and is a parse refusal naming
  that. With no attester, `election attest` answers the built `floor-election-attest-not-clerk` — unreached by any
  shipped body.
- **D131 — Passage without an executive.** `BillLedger` is built with `{ houses, passes, executive }`. With an
  executive: unchanged, the override at **every** house certified (the Compact: three). Without: the `passes`-th
  certification appends `enacted { how: 'passed' }` at that certification's time and `enactLaw` runs. Its two lines
  are D158's.
- **D132 — The books: `DocumentApi.fileInBody`.** P24: **what it changes** — one `bill` or `election` document,
  whole, whose kind's `ledger` already refuses any change but growth; **when it reads** — the caller's write turn
  (D134) re-reads the record inside it, as now; **who** — `FromModule(FloorLogic)`; `bodyPath` must hold a `body`
  document; the kind must be declared `filed: body`; the written path is **derived**, `<body>/bills/<n>` or
  `<body>/elections/<house>/<n>` with `house` a key of that body's declaration — the caller passes no path; the
  owner stamped is the body document's. `bill` and `election` change `filed: register` → `filed: body`; the plain
  `save` keeps refusing them (`document-filed`). `FloorRegister`, its rows and its folder go. **Fallback if the door
  is refused at review:** keep `FloorRegister`, one pair of rows per body at `<body>/floor-register/{bill,election}`
  — no kernel change, two more rows per body (the Compact's are already there).
- **D133 — ⚠ `enactLaw` is pinned to the body's laws.** Today it writes a bill's `target` wherever that is. With
  bodies anyone holding a path could declare `laws: /compact/law` and enact by their own majority. So: the bill's
  body is the document two folders above it; the target must lie under that body's `laws`; and **`laws` must lie
  under the body's own path, or under an extent whose titleholder is the body path's titleholder**
  (`ParcelApi.ownerOf` equal) — checked at parse **and again at the enactment** (title moves). `bill draft
  --amends` and a new law's target resolve only under `laws`. The Compact: `/compact/law` and
  `/compact/legislature` are both the `/compact` claim's.
- **D134 — The floor's state is per body.** `turn`, `lastReadingS`, `queuedReconcile`, `writes`, `settled`, `rolls`,
  `positions` move into one private record per body path (`Map<string, …>`, made on first use); `names` stays
  shared. A read reconciles **its** body only; the wake tag is `floor-wake:<path>`. A body nobody reads after a
  restart advances at its next read, each event stamped with its true time — D11's rule, per body.
- **D135 — A holder roll joins the settle key.** `StandingApi.revision()` does not move when a member is admitted.
  For a body with a position or group roll the settled record also keeps the roll's fingerprint (its members,
  sorted, joined), re-read on every read (one indexed `hires` query); a changed one walks. A stock-only body pays
  nothing.
- **D136 — Vote `about` keys carry the body:** `floor:<body path>:bill:<n>:<v>`, `floor:<body path>:election:
  <house>:<n>:closing|vote:<k>`. W10 censuses every reader of an `about` starting `floor:` (the poll surfaces'
  filter D43, `TestHooks`) first.
- **D137 — `--in` on both levels.** Declared on each view's top-level `options:` (binds `election --in moderators`)
  and on each subcommand's (binds `election stand --in moderators "…"`). W11 first proves one field may be declared
  at both levels (command-spec's field-uniqueness check); if it may not, the top-level one alone is kept and the
  bare read forms are routed through it.
- **D138 — The house word, when a body has one house.** The `election` subcommands' positionals reach the logic as
  typed. A body of several houses takes the first as the house; a body of one takes none (all of them are the rest:
  the statement, the ranked names). With `house` no longer required by the parser, **a Compact command that omits
  it must answer exactly what it answers today** — W11 captures those bytes in the census before touching the views,
  and the logic's *house needed* answer reproduces them. If a controller cannot reproduce the parser's own reply,
  that is a stop-and-raise, not a new line.
- **D139 — A draft names its body.** `bill draft … --in` (and `bill amend … --in`) stamp `body: <path>` beside the
  draft's other markers; `bill file` reads it (absent = the default body) and strips it with them. `file` takes no
  `--in` (G-B9c).
- **D140 — A second needs weight in some house of the body** — the built rule (`floor-second-no-standing`), asked of
  the body's rolls instead of the three stocks.
- **D141 — The source takes a body.** `FloorSubscriptionParams.in?: string` (resolved by D122 at subscribe; refused
  as the read refuses); a floor poke carries the body's path and re-reads only that body's scopes. The client sends
  none.
- **D142 — The front page.** `FloorApi.houseFigures('capital')` on the default body; `backend/FrontRoutes.ts` names
  the house key (Fund's row is the capital chamber's by its own definition), no mud code does. The client's line
  takes the house's name from the slice.
- **D143 — The crawl is the body's field.** `Body.crawls` gates `FloorLogic.crawl`; the Compact's is true.
- **D144 — `mine` per body.** `seats` (house keys the actor holds the seat of) and `executive`; the client's
  seat-button rule (D115) reads them by key.
- **D145 — No shim (P22).** `Vote.weighs`' old string form, the `floor-register` rows, `filed: register` on the two
  kinds: all simply change. `votes`, `ballots` and floor documents are wiped nightly; `content` is `keep`, so the two
  retired register rows are cleared by **a content reset at deploy** — noted on the MR.
- **D146 — The guild's body *(ruled, G-B1, G-B4, G-B6, G-B9)*.** At `/guild/moderators`: `name: Moderators' Guild`,
  one house (`key: members`, `roll: { position: member }`, `seat: { title: Guild Master, name: Guild Master of the
  Moderators' Guild }`), `passes: 1`, `attests: { office: clerk-of-the-courts }`, `laws: /guild/moderators/rules`,
  and **every rule number stated** at the placeholders' values (carry ⅓, quorum ⅓, build 7 days, second lapse 14,
  floor lapse 60, certification 3, seat vote 7; no veto window — it has no executive). No `executive`, no `crawl`,
  no floor subject, no room.
- **D147 — The law's notes (G17).** Notes only: charter provision 2's `state` (elections are built; the seat is the
  guild's body's; the appointing authority carries the duties only until the first election — G-B3), the charter header's *owed to the code* line, the
  guild row's comment (*"not built"*). No provision's `text`.

- **D148 — The root `/guild/<name>` and the row's move *(ruled, G-B1)*.** `content/guild/moderators.yaml` (the
  `Organization` row at `/guild/moderators`) replaces `content/stuff/idea/Organization/the-moderators-guild.yaml`;
  the body document ships beside it (`content/bodies/moderators.yaml`, `path: /guild/moderators`); the claim is
  `{ extent: /guild/moderators, holder: { organization: /guild/moderators }, readers: private }`. A template row and
  a document at one path are two trees (the corpo rows already share a name with a folder); W12 proves the CMS tree
  and `lint:instanceable` accept it before anything else moves. `/guild` itself is unclaimed, so nobody holds it
  (untitled → denied) and no setting above the guild's extent exists to inherit (P23). **Every citer in the
  grounding list changes in the same commit** — no alias, no second path (P22). `CONTENT_ROOTS` gains `/guild/`.
- **D149 — A membership seat reads and does not write (R1 — the reading, not a ruling).** The organization leg of
  the write test counts a holder of a seat that is not `membership: true`; `opensBooksTo` (the read) keeps counting
  every seat. One predicate on `Organization` (`employsAsStaff`), asked at `AccessRegistry.ts:600`. Census first:
  every organization row with a membership seat (today one) and every caller of `employs`.
- **D150 — `body-seat` *(ruled, G-B3)*.** `{ kind: 'body-seat', body: <path>, house: <key>, caretaker: PrincipalRef }`
  — `caretaker` required and never itself a `body-seat`. Held by whoever holds that seat; **while the seat is
  vacant, by whoever satisfies `caretaker`** (charter 2). The guild's row: `{ kind: body-seat, body:
  /guild/moderators, house: members, caretaker: { kind: office, office: clerk-of-the-courts } }`. Touch points,
  all six: `PRINCIPAL_REF_KINDS` and the union, `Authority.fromData`, `holdsAuthority`, the authority key
  (`body-seat:<path>/<house>`), the reviewer's words (*the guild master* already exists), and D85's exemption — an
  organization a body's seat heads is outside the executive's override exactly as one an elected office heads
  (`EmploymentLogic.ts:486`); while vacant its caretaker acts as caretaker, which is the charter, not the override.
  The six-kinds table in `Authority.ts` and employment.md becomes seven.
- **D151 — ⚠ `FloorApi.holdsSeat` takes no turn and walks nothing.** It is asked from inside access gates — which
  the floor's own reads and writes pass through — so it must not reconcile, must not wait on the body's write turn,
  and must not ask `mayRead` (the guild's path is private, and its read rule asks the organization, which asks its
  authority, which asks this). It reads the house's election records as the world and answers from the latest
  `seated` event; for an `{ office }` seat it forwards to `CompactApi.holdsOffice`. A seat won in a vote whose
  window has closed but which no read has yet counted is not held until a read counts it — the floor's rule
  everywhere (D11).
- **D152 — The floor reads its books as the world and asks the reader's right once *(R2's reading)*.** Every read of
  a body's bills, elections and votes inside `FloorLogic` runs under `AccessApi.asWorld('floor', …)`; each public
  entry point first asks `AccessApi.mayRead(<body path>)` for the actor — a **read** refused answers the store's
  `document-read-denied`; an **act** asks admission first (D128), so off-roll is *not on the roll*. A wake (no
  actor) walks without asking. The source asks at subscribe (`mayReadAs` for the holder) and again before each push.
  The body document itself is catalogued and reads for everyone.
- **D153 — A claim states its readers *(ruled, G-B5)*.** `requires.title[]` entries take `readers: private | public`.
  `PackLogic` applies it through `AccessApi.setReadersForClaim(extent, mode)` (gated to `PackLogic`; the extent must
  be one of the installing pack's own claims) **only when the path has no setting of its own** — merge-missing, so
  a holder's later `title readers` is never overwritten by a reinstall. Members read by the existing rule (an
  organization's people).
- **D154 — The naming rule is a trailing path *(ruled, G-B8)*.** `GrammarApi.pathAmong(typed, paths)`: the paths
  that equal `typed` or end with `/` + `typed` — one, none or a tie. `SubjectLogic.resolveImpl` and D122 both: find
  candidates by the typed word's last segment (the card's `word` key, as now), keep the readable, `pathAmong`. A
  single word behaves exactly as today. The two ambiguity rows are unchanged. `RESERVED_NAMES` still guards a
  subject's leaf only (a first segment is never read as a subcommand: the subcommand word comes before it).
- **D155 — Every printed hint is the shortest unambiguous suffix, for its reader *(ruled, G-B8)*.**
  `SubjectApi.nameFor(actor, path)` — the readable subjects sharing the leaf, then `GrammarApi.shortestSuffix`.
  The lines that print a subject's name (`Discussion: forum ‹name›` on `bill <n>`; any other the W11 census of
  `forum ` in the floor's rows finds) take it at wording time, in the actor's frame; the view carries the path.
  With no other `bill-12` readable the Compact's line is byte-identical; beside a readable guild `bill-12` it reads
  `forum standing-act/bill-12` — the ruling's own example. The screen's buttons send the path.
- **D156 — A body-kept seat's seating is announced *(ruled, G-B6)*.** `FloorLogic` emits `Events.OfficeChanged`
  `{ officeKey: '<body path>:<house key>', holderPlayerId, line, at }`, the line worded by the existing
  `office-ticker-elected` row with the body's name and the seat's title (*The Moderators' Guild elected Wren as its
  Guild Master.*). A second emitter of the event, stated in `lib/events.ts`: `CompactLogic` for offices, the floor
  for a body's own seat. No listener is added; a guild's bills offer nothing to the crawl (`crawl` absent).
- **D157 — The rail's bodies *(ruled, G-B7)*.** `FloorApi.myBodies()` — the default body, then every other `body`
  document (`DocumentApi.listOfKind('body')`) whose roll admits the actor, by name: `[{ path, name }]`. The source's
  `bodies` scope is per viewer like `mine`, re-read on any floor poke and when the viewer's own body is poked. ⚠ A
  membership change does not poke: the list is current at the next floor write or re-opened page (D114's caveat).
- **D158 — Passed, with no executive *(ruled, G-B2)*.** `enacted { how: 'passed' }` words the docket's *Recently*
  as `floor-recent-passed` and takes the Prime Minister's place on `bill <n>` with `floor-bill-passed-by` (the
  certification's date).
- **D159 — The guild stays the terminus pack's content.** The row, the body, the claim and the ad ship from
  `terminus` as the row does today; a pack of its own (`guild-moderators`, the `corpo-*` shape) is a carve for the
  sweep — it would add a pack to every drive world that needs a moderator.
- **D160 — The deploy (R4).** MR note: reset `content` (the retired commons row
  `/stuff/idea/Organization/the-moderators-guild` and the two register rows) and `hires` (rows naming the old path —
  every guild application and admission on record is dropped). No migration code. CLAUDE.md's five-axes table gains
  `/guild/<name>` beside `/trade` and `/corpo` at `/finalize` (D162), not in this build.
- **D161 — The fixture body follows the guild's shape.** W10's fixture is a private-readers, organization-held,
  body-seat-headed body under the test world's own root — so D149–D153 are proven before the guild's rows move.
- **D162 — CLAUDE.md's namespace-axes table and its pack count are sweep items**, listed in the MR for
  `/finalize`; this build edits neither. `docs/subsystems/content-packs.md` and `employment.md` take the root in W12.
- **D163 — The Compact's census file changes in W12 only**, and only its literal guild path
  (`floor.census.dirty.wire.test.ts`); the 18-step drive file is never edited.

*Decided while building W9 (2026-12-12):*

- **D164 — The ground pack's `body` kind is renamed `fluid-body`.** Kind names are global, and `ground` already
  declared `body` (a reservoir's withdrawal record, `BodyRegister`, `filed: register`) — the plan's census missed it.
  The requirements rule the legislature's kind `body`, so the ground's record kind moved (`BODY_KIND`,
  `kinds/fluid-body.yaml`, `PaperKinds.test`, drilling.md, ground.md). ⚠ **Deploy:** `documents` rows of kind `body`
  at `/system/ground/bodies/**` (written on a draw, kept across the nightly reset) are dropped or re-kinded — no shim
  (P22); noted for the MR beside D160.
- **D165 — An office seat declares its title.** `seat: { office, title }`: the full name (`seatName`, *Speaker of the
  Capital House*) is the office row's own; the short title (*Speaker*) is the body's, since no office row holds it.
- **D166 — W9's `BodyCatalogue.parse` accepts what W9 reads:** stock rolls, office seats, a required executive
  (`veto: true`) and attester. W10 widens it (position/group rolls, body-kept seats, absent executive/attester).
- **D167 — Words with no house to name.** The election list's head is `{{ seats }}:`, the plural of the seats' title
  (`GrammarApi.pluralWord`, in the controller); a seat refusal with no house (`chamber certify` by a non-holder) takes
  the first house's title — the Compact's are all *Speaker*.
- **D168 — `BodyCatalogue` is `commons`** (owner ruling 2026-12-12, as `OfficeCatalogue`): shared reference data any
  circle may read; `lint:boundary-roles` 45 → 46 with the caller audit in the gate — its readers are `FloorLogic`
  and the installer's meaning check.
- **D169 — Views carry the house's key** (`HouseNames.key`); the client sends commands by key and keeps `house` (the
  short) for its test ids, so every id and line is unchanged. The rail lists the houses the `chamber` scope answers
  (the client's `HOUSES` is gone: the houses appear when the scope answers). The rail's, the phone's and the elections
  page's literal *Speakers* stay for W13.
- **D170 — D143 landed in W9:** `FloorLogic.crawl` is gated by `Body.crawls()`.
- **D171 — A `shipped … at: path` file is named for its path's leaf**, and its record key is `/<dir>/<leaf>`, so a row
  finds its key from its path alone; the canonical body and the export carry the path.

*Decided while building W10 (2026-12-12):*

- **D172 — The title checks run where title is in place: every time the floor reads a body, and at the enactment.**
  `BodyCatalogue.parse` is synchronous and the installer's meaning check runs *before* the pack's claims are granted
  (`meaningFailures` precedes `ParcelApi.grant`), so a holder check at parse would refuse the Compact's own body on a
  fresh install. Parse refuses the structural (roll kinds, standing only on a stock, a self-kept executive, seat
  forms); `FloorLogic.bindTitle` refuses, on every read of the body, laws neither under its path nor held by its
  holder (D133) and a holder roll whose holder is of the wrong kind or lacks the seat (D126) — a thrown defect, so
  the floor does nothing in such a body; `DocumentApi.enactLaw` refuses both again at the enactment. The audit
  (risk A) is proven on that read and that write.
- **D173 — W10's `inBody` is a path.** Every `FloorApi` static and logic method takes the trailing `inBody`; a path
  with no `body` document answers `floor-no-such-body` (its row lands here); a body named by its last word (D122),
  `floor-body-ambiguous` and the views' `--in` are W11's.
- **D174 — B13 is `FloorApi.seatHolder(bodyPath, houseKey)` → an identity path or `null`, not `holdsSeat`.** The
  `body-seat` authority must know *vacant* to pass the caretaker (D150), and a principal-first read that answers
  `boolean | null` is a protective method `lint:actor-claims` refuses (only a `boolean` third-party read is exempt)
  and a subject-first static `lint:object-verbs` counts. `EmploymentLogic` compares the holder with the principal's
  identity path. An office seat answers its office's seated holder (a `body-seat` on an office seat is a body that
  should name the `office` authority instead).
- **D175 — R2's public count lands as `FloorApi.houseFigures(houseKey, inBody?)`** (W11's rename of
  `capitalHouseFigures`, brought forward; `FrontRoutes` names `capital`): a count and a size, never a name, so it
  asks no reader. Wiring it into `chamber --in` for someone off the readers is W11's — and see the gap below.
- **D176 — One row words both emitters of the office bus.** `CompactApi.seatElected` takes the seat's title, and
  `office-ticker-elected` says `as its {{ seat }}` (the Compact's every line byte-identical: its seats' title is
  *Speaker*), so a kept seat's seating is worded by the same row (D156).
- **D177 — `fileInBody` derives the folder from the kind: `<body>/<kind>s/[<house>/]<n>`** (`bills`, `elections`),
  so the transport names no kind.
- **D178 — The source's reader check comes with its `in` (W11, D141).** No source scope can name any body but the
  default (public) until then. ⚠ For W11: a flush shares one read per scope with no actor, so a private body's scope
  must be read per viewer (or read as the world and gated per subscriber, `mayReadAs`) — the shared read would
  refuse with no actor.
- **D179 — `bill sign`/`bill veto` in a body with no executive, and `election attest` in one with no attester,
  throw** (a defect: unreachable by any shipped body — the fixture and the guild both name the Clerk). There are no
  approved words for them (a product gap, reported).
- **D180 — The floor's as-the-world read is one private helper (`FloorLogic.asWorld`)** — one `AccessApi.asWorld`
  site; positions are read through it too. `lint:world-reads` counts it (11 → 12): **not raised** — reported for a
  ruling with its caller audit (the doctrine's rule for a rise).
- **D181 — The fixture's organization row and body path differ** (`/world/testbed/idea/assembly` holds
  `/world/testbed/assembly`): a row and a document at one path is W12's step 1 to prove (D148). `visibility` left
  off (a pasted line, `lint:row-repeats`).
- **D182 — A draft names its body only when it is not the default** (D139 in the logic: `draft`/`amend` stamp
  `body:`, `file` reads and strips it), so the Compact's drafts are byte-identical.
- **D183 — `owedNotices` walks every body the author has bills in** (by the card's `author` key; a bill's body is
  its grandparent path), each in that body's own turn.
- **D184 — The test store's `$in` matches an array field by any element** (Mongo's rule) — `record-test-db`, so a
  roll's one `User` query by `playerIds` is tested as it runs.
- **D185 — Only the document store's reads go through the world frame.** `AccessApi.asWorld` roots a *system*
  frame, so a call gated to the floor (`VoteApi.positionsOf`) made inside it is refused — the census caught it (a
  second answered *Something went wrong*). A vote is no path: its positions are read as the floor.
- **D186 — A claim's readers wait for the kind roster at boot** (D153): the installer runs before the Api needs
  stand `DocumentApi.kinds()`, so filing a `readers` setting at install is refused (`document-kind-undeclared`,
  which failed test-fixtures' reconcile on a fresh boot). The mode is kept in `AccessLogic` and filed by the first
  readers read once the kinds stand (the needs, before the manifest); a runtime sync files it at once.

*Decided while building W11 (2026-12-12):*

- **D187 — `lint:world-reads` 11 → 12 for `FloorLogic.asWorld`** (D180; **owner ruling 2026-12-12**): one audited
  site; its closures read only the body's own bills, elections, laws and room; the person's right to read is asked
  once at every public read before anything is returned. The caller audit is the gate's comment.
- **D188 — A body with no executive or attester answers in words** (**owner ruling 2026-12-12**, replacing D179's
  throws): `bill sign` / `bill veto` → `floor-no-executive` (*The ‹body› has no executive. Its bills pass by its own
  majority.*); `election attest` → `floor-election-not-attested` (*The ‹body›'s elections are not attested.*) — asked
  first, before the actor's seat or the house word.
- **D189 — R2, a non-reader's `chamber --in <body>`** (**owner ruling 2026-12-12**): `FloorApi.chambers` answers
  `ChamberCounts` (`{ counts: ChamberCountView[] }` — each house's names, its seat's holder by name or null, its
  roll's size) to somebody off the body's readers; the controller words `floor-chamber-count` (*The Moderators' Guild —
  Guild Master: Wren · members 9*; *vacant*). No quorum, no counts waiting, no member's name. `chamber <house> --in`
  and every other read stay refused with the store's line (R2 names the bare `chamber`). The row sits at the floor
  folder's root: `reasons/floor/chamber/` holds 25 (`lint:folders`).
- **D190 — D137 answered: `in` is declared ONCE, at each verb.** Field uniqueness refuses one field at both levels,
  and a subcommand's option scope already includes the verb's (`CommandDefinition.getOptions`), so `bill draft "…"
  --in moderators` binds as the transcript types it — the plan's wiring ⚠ ("unknown after a subcommand word") predates
  that scope rule. ⚠ `bill file` therefore binds `--in` and ignores it (the draft names its body, D139) — a typed
  `--in` there is silently unused (reported).
- **D191 — D138's "house needed" is the binder's own answer, said by the command layer.** The logic answers
  `shape-fall-through` (a code, never a floor row) for no house word in a body of several, for more words than the
  act takes, and for a ballot with no names (`names` is no longer required either — in a body of one house the names
  start in `house`'s slot); `CommandContext.refuse` notes that code exactly as the binder does (`command-rejected`,
  detail the view's usage), so the census's six bare-subcommand bytes are unchanged without the parser.
- **D192 — `--in` naming nothing says the word as typed** (`--in /nothing` → *There is no body called /nothing.*);
  the default body missing keeps its last word (D121). A body is found by its leaf (the `body` card's `word`), then
  `GrammarApi.pathAmong`; ambiguity sorts the paths. No reader filter: a declaration is nameable by anyone (D152).
- **D193 — Every scope with `in` is read per viewer** (D178), not only a private body's: the source cannot tell a
  body's readers before it resolves the word, and the default body's scopes (no `in`) stay shared. `Citizen.ownFloor`
  widens to run the source's read as the body itself (`ownFloor(read)`, still gated to `FloorSource`) — one method
  for `mine` and a named scope, no second door. A session driving no citizen reads a named scope with no viewer (a
  private body's refuses). The poke carries `FloorPoke { body, isDefault }`: no-`in` scopes re-read for the default
  body, a named scope when its word names the poked body. The screen serves readers: a non-reader's `chamber` counts
  are a refusal on the wire.
- **D194 — The naming rule keeps a single word exactly as it was.** `SubjectLogic.resolve` sends a word with a `/`
  through `pathAmong` and a single word through `nameAmong` as before (a title-word candidate whose leaf only begins
  with the word still names it — `pathAmong` would not). `SubjectApi.nameFor` compares among readable subjects whose
  leaf equals the path's; `floor-bill-discussion`'s fact keeps its name `leaf` (the golden byte-identical) and now
  carries the reader's suffix.
- **D195 — The Govern card names the discussion from the subjects it already holds** (`discussionName`, the client's
  twin of `shortestSuffix`) and opens it by its exact path.

*Decided while building W12 (2026-12-12):*

- **D196 — `bill file <draft> --in <body>` (owner ruling 2026-12-12, replacing D190's "binds and ignores it").** A
  `--in` naming the draft's own body is fine; one naming another is refused, `‹draft› is a draft for the ‹body›.`
  (`floor-draft-other-body`, a new row in `reasons/floor/bill/`; the golden census gains it, 148 → 149 rows, every
  existing line unchanged). Asked after the draft is read and its body resolved, before admission.
- **D197 — "waiting certification" is omitted when nothing waits, for every body (owner ruling 2026-12-12).** The
  requirements' guild transcript line `· waiting certification: none` reads that way; `floor-chamber-line` already
  omits it, so no code changed and the golden census is as it was — the guild drive asserts the omission.
- **D198 — The drive's members are admitted by the caretaker's `house appoint`, the fifth by the guild's ad.** The
  plan's drive admits all four through the ad; the hiring drive already walks the ad's seven questions, so M1–M4 are
  appointed directly (the caretaker's authority, the same door the court drive uses) and M5 applies through the ad
  in step 8 — where the application and who may decide it is the point (G-B3).
- **D199 — `house roster at moderators`.** The organization's leaf is now `moderators`, so the `house` help
  example and the hiring drive name the guild by it (B4: `the-moderators-guild` no longer names it).
- **D200 — No `lint:wire-content` placeholder for `/guild/`.** The check counts `/world/<x>` and `/corpo/<x>` named
  in wire code as placeholder content; the guild is the drive's subject (as the Compact's `/compact/…` is), so the
  pattern is unchanged and no ceiling moves.
- **D201 — A body of one house: `election` with no house word shows its one seat's election in full, the
  nominations head naming the seat.** The guild drive found the list form printing `Guild Masters: Moderators' Guild
  — vacant. …` where the approved transcript says `Guild Master of the Moderators' Guild — vacant. Nominations open:
  nobody standing.` The full view's other heads already name the seat (`… — nominations closed …`, `… — ‹name›,
  seated …`), so the guild's `election --in moderators` is that view (with the statements and the closing count).
  A list of one has no head (`ElectionListController`, `elections.length === 1` — formatting, not a rule of the act).
  The Compact (three houses) is untouched.
- **D202 — A body with no floor subject keeps its bills' discussions at its own path (`<body>/bill-<n>`)** — the
  plan's table (*"else `<body>/bill-<n>`"*), which W10 had not built: `FloorLogic.subjectPathOf` always used
  `<body>/floor`, so the guild's bill printed `forum moderators/floor/bill-1`. It now asks whether the floor subject
  stands (the Compact's ships), at the filing and at each read.


*Decided while building W13 (2026-12-12):*

- **D203 — A body with no executive has no *Awaiting* section — on the screen and on `bill`.** The approved guild
  docket is two lines (*Seeking a second* · *On the floor*); `floor-docket-awaiting-head` had no executive to name.
  `BillListController` omits the head and its lines when `docket.executive` is null; the Compact's bytes are unchanged.
- **D204 — One body is not a list.** The rail lists bodies only when the viewer is on more than one roll, so a viewer
  on the Compact's alone sees the rail exactly as it was (W13's acceptance: the existing Govern tests, unedited).
- **D205 — The screen names the body it shows by its path; the default body by nothing.** `governView.body` holds the
  path (absent = the default); every scope spreads `in` only when it is set, so the Compact's scopes and commands are
  byte-identical. `--in <path>` goes where the drives type it: after a bill's or a house's words, after an election
  act's word. `FloorBody` carries `isDefault` so the client never compares against a literal path.
- **D206 — A one-house body's election acts send no house word** (D138: the words after the act are the statement or
  the ranked names, so `members` would be ranked as a name); its elections page has no head (D201) and the docket's
  seats line is that seat's full head.
- **D207 — The seats' plural is a client twin of `GrammarApi.pluralWord`** (`seatsTitle`, as D195's `discussionName`
  twins `shortestSuffix`): the rail's item, the phone's menu name, the elections page title and the docket's head take
  it from the houses' or elections' own `seat`, so no scope was added to a page and no view field to every fixture.
- **D208 — A passed bill takes no position** (`billActs` treats `passed` as enacted, as `signed` and `silence`).
- **D209 — `myBodies` reads each holder roll fresh.** It runs no walk, so admission's default (the roll this process
  kept from the body's last walk, D102) predated an admission — the walk found a new member listed nowhere.
  `admission` takes the roll reader as a parameter (one rule, D128); `myBodies` passes `VoteApi.rollOf` read now.
- ⚠ **Known limit for the owner:** rewriting a draft whole drops its body marker (the draft's markers live in its
  document), so the draft then files to the Compact. W12 found it; nothing in W13 changes it.

---

## The consumer census — what moves

| consumer | today | after | wave |
|---|---|---|---|
| `FloorLogic`'s constants (grounding table) | literals | the body's declaration | W9 |
| `BillLedger`, `ElectionLedger` | `Stock`, `STOCKS`, `>= 2`, `>= 3` | house keys, the body's shape | W9 |
| `BillLedger.test`, `ElectionLedger.test`, `FloorLogic*.test`, `HouseCount.test` | build ledgers with no shape | pass the Compact's shape | W9 |
| the 45 reason rows; `floorWords.ts`; the Govern components and their tests | literal *House* / *Speaker* | name facts | W9 |
| `HouseWord` (`@saxonberg/types`; server views; client) | a union | strings + names | W9 |
| `StandingApi.rollOf` callers (`FloorLogic` ×3, `VoteLogic` ×2) | by stock | `VoteApi.rollOf(ref)`; `VoteLogic` alone reads the stock's | W10 |
| `Vote.weighs` (`Vote.ts`, `VoteLogic.askOwned/open/rankedCountOf`, vote tests, votes.md) | `Stock` | `RollRef` | W10 |
| `FloorRegister` + rows + `lint:instanceable`/`lint:folders` expectations; `kinds/{bill,election}.yaml`; `DocumentKind`'s `filed` vocabulary; document-store.md | register | `fileInBody` | W10 |
| `DocumentApi.enactLaw` | unpinned target | D133 | W10 |
| vote `about` readers | `floor:bill:…` | D136 | W10 |
| `EmploymentLogic.membersOf` (roster, front page ×2) | private | over `EmploymentApi.rollOf` | W10 |
| the three views, 18 controllers, `api/floor.ts` | no body | `--in` → `inBody` | W11 |
| `FloorSource`, `Citizen.ownFloor`, `useFloor.ts` | no body | `in` | W11 |
| `backend/FrontRoutes.ts` | `capitalHouseFigures` | `houseFigures('capital')` | W11 |
| `legislature.*` readers | `FloorLogic.rule/windows/openVote` | the same reads, as `Body.ruleOver`'s defaults | W9 |
| the wire drive and census (`floor.dirty`, `floor.census.dirty`, `floor.soak.dirty`, `floor-speed.dirty`), the walk | — | **unchanged**; a new file drives the guild | W12 |
| `SubjectLogic.resolveImpl`; every row that prints a subject's name | leaf only | a trailing path; the shortest suffix (D154, D155) | W11 |
| `AccessRegistry`'s organization write leg; `employs` callers | every seat | not a membership seat (D149) | W10 |
| `Authority.ts`, `EmploymentLogic.holdsAuthority` / key / override exemption, employment.md's table | six kinds | seven (D150) | W10 |
| `pack.yaml` claims; `PackLogic`'s title installer | no readers | `readers:` (D153) | W10 |
| the 21 citers of `/stuff/idea/Organization/the-moderators-guild`; `CONTENT_ROOTS`; `lint:folders` counts for `terminus/content/stuff/idea/Organization` and the new `content/guild` | the commons path | `/guild/moderators` (D148) | W12 |
| `lib/events.ts`' *one emitter* note; the crawl's listener | offices | + a body's seat (D156) | W10 |
| `GovernRail`, `GovernPhone`, `useFloor` | the Compact | each body by name; scopes carry `in` (D157) | W13 |
| the nightly-reset marker | `wipedWithAccounts` on each record | the same (a marker follows any path); a body document carries none | — |
| floor.md, votes.md, document-store.md, employment.md, governance.md | the Compact's legislature | a body's floor | each wave |

**P26 — tests that build a path from pieces.** Grep for the segments, not the whole path: `'the-moderators-guild'`, `'Organization'` joined under `terminus/content`, `'floor-register'`,
`'bills'`, `'elections'`, `legislature` joined with a house word, and `reasons/floor` readers. Each is read through
`Body`'s path methods or rewritten in the wave that moves it.

---

## Convention conformance

- **Module categories:** `Body` is a named value object in `lib/governance/`; `BodyCatalogue` a catalogue singleton
  in `platform/idea/catalogue/`; `fileInBody` and the two `rollOf`s are statics on existing Apis with their logic
  on the existing logic singletons. No new category, no free helper, no new Api.
- **Persistence per piece of content (P6):** a body document is authored content, kept; its bills, elections and
  votes die with the accounts (the marker, as built); a body-kept seat is its election's record, so it dies with it.
- **Load on use (P7):** a body is read per path when named; the guild's organization is loaded by
  `StuffApi.singleton` at the roll's read; nothing boots, nothing is searched.
- **Refuse, skip or throw (P3):** a malformed declaration refuses at install and at save (`BodyCatalogue.parse`); a
  body whose path's holder no longer matches its roll is a `Refusal` at the read; an unknown house key in a record
  throws.
- **No duck typing (P4):** the kernel reads the guild through `EmploymentApi` and the `Organization` interface; the
  terminus pack ships only rows.
- **The controller is dumb (P5):** controllers pass `in` and the positionals; D138's shift is the logic's.
- **P18 / P20:** no value moves to a class default; no row query reads a moved field.
- **P21:** `FloorLogic` loses constants and gains a per-body state record and three seat methods — one concern it
  already owns, no cluster.
- **P23:** who holds a body's ancestors — the Compact's body is under the `/compact` claim (the executive), whose
  pen already writes the code (never locked against; the court is its check). The guild's body is at `/guild/moderators`,
  under the unclaimed `/guild` (D148); **W12 lists the holder of every ancestor of that path and confirms none can file in the body's books
  or edit a filed bill** (the kind's `filed` and `ledger` refuse the plain save for every holder). The holder of a
  body's path may rewrite its declaration — that is the ruling (*kept by whoever holds the path*).
- **P27:** n/a.
- **Lint family this build must satisfy:** `lint:family` whole; watch `lint:schema` (the `filed` vocabulary),
  `lint:instanceable` and `lint:folders` (rows removed, `content/bodies/` added), `lint:command-views`,
  `lint:one-word`, `lint:subcommand-words` (no rise expected — a rise is a stop), `lint:lib-statics` (`Body` has
  none), `lint:object-verbs`, `lint:imports`, `lint:module-scope`, `lint:row-repeats`, `lint:test-bootstrap`,
  `lint:openings` (the guild row is not edited).
- **American English** in every new name and line.

---

## Waves

W9–W11 depend on no open item; **W12 waits on R1**; W13 follows W12. Each ends at a commit, pushed, with `pnpm test:near`, the touched packages' `tsc`, and `lint:family` green. The
full suite runs at code-complete and at `/finalize` only.

### W9 — The Compact is a body (no behavior change)

1. **Census first.** Extend `floor.census.dirty.wire.test.ts` (or a unit golden beside it) so every one of the 140
   floor rows is rendered once with the Compact's facts and compared to a stored text, and add the bare-subcommand
   forms (`election close`, `election stand`, `election vote`, `election withdraw`, `election attest`,
   `chamber certify`) as they answer today. Commit it green **before** any other change.
2. The `body` kind, `Body`, `BodyCatalogue` (+ its row), the `shipped … at: path` trait in `DocumentKind` and
   `PackLogic` (title-checked as a subject file's path is), `content/bodies/legislature.yaml`.
3. `FloorLogic` reads the default body: houses, seats (offices), executive, attester, paths, `ruleOver`. The
   grounding table's constants are deleted. `BillLedger` / `ElectionLedger` take the shape and house keys.
4. View types and row facts carry the names; the 45 rows, `floorWords.ts` and the Govern components read them;
   `HouseWord` and the client's `HOUSES` go.
5. floor.md's pieces table and first section; governance.md's pointer.

**Acceptance.** Step 1's census unchanged; the 18-step blocking drive green with **no edit to its file**; the
ledgers' unit suites green with the Compact's shape; `grep -n "Capital\|Labor\|Consumer\|speaker-\|prime-minister\|
clerk-of" FloorLogic.ts BillLedger.ts ElectionLedger.ts` finds only comments; the client's Govern tests green.
Still on `FloorRegister` and stock rolls.

**✅ W9 done (2026-12-12).** Commits: the golden census (e779dc12ee), the `fluid-body` rename (7b2f30bda8, D164),
the substrate (752b610684), the floor on the body (f22c93db99), `BodyCatalogue` commons (a4788bdba4, D168). Green:
the golden census byte for byte; server tsc (2 m 41 s at 6144 MB); `test:near` (695 files, 7234 tests, 14 min);
client tsc and the Govern tests; the lints read by this wave (document-kinds, instanceable, folders, reason-rows,
imports, module-scope, lib-statics, duck-typing, boundary-roles 46/46, data-ideas, controller-*, act-nulls,
actor-claims, test-bootstrap, test-content, silent-catch, object-verbs, schema, boot-entries, commons,
closed-vocabularies, thin-forwarder, untitled, row-repeats, wire-content, command-views, one-word,
subcommand-words, authored-prose, floating-promises, unconsumed-seams, mixin-names, wizard-axis). **The census wire
file and the 18-step drive are deferred to W10 by owner ruling** (2026-12-12); neither file is edited but C-W9's
addition to the census, captured green on the pre-W9 code.

### W10 — Rolls, seats, books: the mechanism for any body

1. `RollRef`, `Vote.weighs`, `VoteApi.rollOf`, `houseCount`'s argument, the ranked count's read; `EmploymentApi.
   rollOf` with `membersOf` over it; `StandingApi.rollOf` gated to `VoteLogic` alone.
2. Admission (D128), `floor-not-on-roll`; the second's rule (D140); body-kept seats (D129); no-executive passage
   (D131, D158 — with its two ruled rows); the seating's announcement (D156).
3. Per-body state and the roll fingerprint (D134, D135); `about` keys (D136).
4. `DocumentApi.fileInBody`; `bill` and `election` become `filed: body`; `FloorRegister` and its rows retire;
   `enactLaw`'s pin (D133).
4a. The pen and the readers: the floor reads as the world and gates the reader once (D152); a membership seat does
   not write (D149, its census first); `body-seat` and `FloorApi.holdsSeat` (D150, D151); a claim's `readers`
   (D153).
5. A **fixture body** in `test-fixtures` (D161: one house by `{ position }` of a fixture organization that holds the
   fixture path through a `readers: private` claim and is headed by the body's own seat with a caretaker; heads, no
   executive, its own rule numbers) — the unit and wire proof of everything above without the guild.
6. votes.md (the roll, heads), document-store.md (the `body` kind, the `body` transport, the register's exit),
   employment.md (`rollOf`; the ⚠ on `holdersOf` stays).

**Acceptance.** W9's census and the 18-step drive unchanged. Unit: a heads house counts `3 of 9`; an off-roll
ballot weighs nothing; a logged-out member is on the roll; two characters of one account are one row; a body naming
a seat of an organization that does not hold its path refuses at parse; `laws` outside the holder's title refuses
at parse and at enactment; `fileInBody` refuses a path with no body, a kind not `filed: body`, a house key the body
does not declare, and any caller but `FloorLogic`; the plain `save` of a `bill` still refuses. Security: an audit
test that a body document at `/home/<x>` cannot cause a write outside `/home/<x>` by any floor act; on the private
fixture, every `FloorApi` read and every source scope refuses a non-reader and serves a member, a wake walks with
no actor, a member cannot write the declaration, the seat's holder can and the caretaker no longer can, and the
seat is read from inside a floor write without waiting (risk B). The PM's `config` does not move the fixture's
windows.

**✅ W10 done (2026-12-12).** Commits: RollRef and the rolls (d9806b4d13); a body's floor — admission, kept seats,
passing with no executive, per-body state, the books, the enactment pin, the read gate (05184f44fc); the pen and
the readers (98b1a29abc); the fixture body and its proofs (a280f0a48a); docs (e1fdb71d70); the gates — `seatHolder`
(0a08b0f5bf, D174); the boot-order fixes found by the wire runs (f5458e94f0, 0b6d78810d, D186; 4ca178a366, D185).
Decisions D172–D186. Green: server/client/wire tsc; `test:near` (724 files, 7598 tests); the named suites; the lints
read by this wave but **`lint:world-reads` (11 → 12, not raised — D180, for a ruling)**; after `reset:db`, the census
wire file (10/10, ~17 min) and, after `reset:db`, the 18-step blocking drive (18/18, ~37 min) with no edit to its
file. ⚠ Surprises: the installer runs before both the access registry and the kind roster stand (D186), and the
world frame is not the floor's (D185) — unit tests mocked both away; the wire runs found them. No new reset beyond
D145/D160/D164/R4, but ⚠ the `bill`/`election` kinds' filing changes (`register` → `body`), and a kind's filing may
not change while documents of it exist (`vetDeclarationEdit`): **deploy after the nightly wipe, or with the floor's
documents cleared** — they die with the accounts anyway.

### W11 — `--in`

0. The naming rule (D154) in `GrammarApi`, `SubjectLogic.resolveImpl` on it, `SubjectApi.nameFor` and the hints
   (D155) — the subject suites unchanged for single words.
1. The option on the three views and their subcommands; `house` not required on `election`'s six; `FloorApi`'s
   `inBody`; D122's resolution and its two rows; D138's shift with the census's bare-subcommand bytes; D139's draft
   marker.
2. `FloorSource`'s `in`, the poke's body, `Citizen.ownFloor`; `houseFigures` and `FrontRoutes`; help text.
3. floor.md § Bodies; command-spec.md's example if it cites these views.

**Acceptance.** Census and drive unchanged (every Compact command with no `--in`). Against W10's fixture body, over
the wire: `--in <path>` and `--in <last word>` reach it; `--in nothing` and an ambiguous word answer the approved
lines (two fixture bodies sharing a leaf); `election stand --in <fixture> "statement"` binds the statement;
`election close` with no house in the Compact answers what it did; `forum read <a>/<leaf>` opens one of two
subjects sharing a leaf, the bare leaf answers the ambiguity line, and each one's printed hint is its shortest suffix
for that reader.

**✅ W11 done (2026-12-12).** Commits: the naming rule (f02fa569d8); `--in`, the house word, the three rulings
(dcb4c2105c); the source's per-viewer scopes (0c7f6a2aa4); `lint:world-reads` 11 → 12 by ruling (38a3277983); docs
(2a399493eb). Decisions D187–D195. Green: server tsc (4 m 9 s) and client tsc; `test:near` (726 files, 7618 tests,
22 min under load 20+ — two timeouts, `TestAuthRoutes` and `PackLogic`, green rerun alone); the golden census (every
existing line byte-identical, four rows added); the named suites (FloorBodies.in/fixture, FloorSource, FloorLogic.mine,
SubjectCatalogue, grammar.name, the views' binder, Govern); the lints read by this wave (world-reads 12/12, act-nulls,
actor-claims, command-views, one-word, subcommand-words, reason-rows, folders, duck-typing, imports, module-scope,
lib-statics, object-verbs, thin-forwarder, test-bootstrap, test-content, controller-*, boundary-roles, …). **No wire
world** (drive cadence): the W11 acceptance's wire items — two fixture bodies sharing a leaf, `forum read` between two
subjects, the census's bare subcommands — are proven by unit tests and land on the wire with W12's runs. ⚠ Surprise:
the plan's wiring note (*an option only on the top level is unknown after a subcommand word*) predates the option
scope rule — one declaration at the verb serves both (D190).

### W12 — The Moderators' Guild's government *(R1 confirmed first)* ✅

1. **The root and the move (D148), one commit:** prove a row and a document share `/guild/moderators` (CMS tree,
   `lint:instanceable`, the folder/leaf rule) on an empty pair first; then the row to `content/guild/moderators.yaml`
   with its `body-seat` authority (D150), all 21 citers, `CONTENT_ROOTS`, the folder ratchets, the claim with
   `readers: private`.
2. `content/bodies/moderators.yaml` (D146). P23's ancestor list: `/guild` (unclaimed), `/guild/moderators` (the
   guild) — confirm by test that no member, and nobody but the seat's holder or the caretaker, writes there, and
   that nobody at all edits a filed bill.
3. The two ruled rows (D158). The law's notes (D147), the row's and the charter's comments.
4. The drive (below), in `packages/wire/tests/floor-bodies.dirty.wire.test.ts`, on a world that adds `terminus`.
5. floor.md § The second body; content-packs.md (the root); employment.md and moderation.md (the path, the seventh
   kind's shipped use).

**Acceptance.** The guild's drive green; every wire and e2e file in the citer list green or compiled against the
new path (`hiring`, `court`, `moderation-go-live`, `privacy-holes`, `broadcast` re-run — they exercise the moved
row); the Compact's drive untouched and green; `lint:family` green (`lint:openings` holds the constable's and the
show moderator's `requires.member` pair on the new path); the MR notes D160 and D162.

**✅ W12 done (2026-12-12).** Commits: a row and a document at one path, proven on an empty pair (e2238d5250); the
guild's root — the row to `/guild/moderators` with all its citers, the `body-seat` authority, the body document, the
members-only claim, `CONTENT_ROOTS` (67f988a9cd); `bill file --in` by owner ruling (e4c29017f9, D196); docs
(68d3329bcf); one-house `election` and the discussion path (b48246239b, D201, D202); the guild drive (da960787aa,
34f9c23643). Decisions D196–D202. P23's ancestors: `/guild` unclaimed (nobody holds it), `/guild/moderators` the
guild's — the drive proves a member, the caretaker after the seating, and X write nothing there, and nobody edits
a filed bill. Green: the guild drive `floor-bodies.dirty` 13/13 (12 min on local Mongo); B2 — the roll refusal, the
seating and the enactment path each made to fail once (flipped, run, restored); the Compact's 18-step drive 18/18 with no
edit to its file (20 min; a first run timed out one `election` read after the restart at load 20+ and passed rerun
alone); the census 10/10 (6 min, its one literal path edit, D163); the golden census (+1 row, every line
unchanged); server tsc (7.6 min) and wire tsc; `test:near` (727 files, 7628 tests, 14 min); the lints this wave reads.
⚠ The court drive: every step that hires through the guild passes, but steps 7, 16 and 17 failed twice — the
court's sign-in notice to an accused signed out two seconds before the act (see the report; not traced to this
wave). ⚠ Surprises: the draft's markers live in its document, so a person who rewrites a draft whole drops its body
(the drive keeps them, as the Compact's amend step does); the plan's `<body>/bill-<n>` discussion path was never
built (D202).

### W13 — The rail lists your bodies

1. `FloorApi.myBodies`, the source's `bodies` scope (D157).
2. `useFloor` carries `in` on every scope; `GovernRail` and `GovernPhone` list each body by its name, the Compact
   first, each opening the Compact's own pages with that body's names (already name-driven since W9); the buttons
   send `--in <path>` for a body that is not the default; the discussion button sends the subject's path.
3. Render tests beside the Govern components; client-shell.md § Govern.

**✅ W13 done (2026-12-12).** Commits: `myBodies` + the per-viewer `bodies` scope (608c2d12b8), `office`'s help
(0a489679e4), the rail and phone (b35ba804d4), no *Awaiting* line for a body with no executive (98b59ced67, D203),
client-shell.md (40e564adab), D203–D208 (fa0bbd7e1b), the walk's step 10 (1c5e012cfb), the fresh roll (e1309b84d9,
D209). Green: server tsc (7 min), client tsc, the Govern client tests (19, the 14 existing unedited), the source and
logic unit tests (a member and a non-member in one flush), the gates, and **the whole floor walk once on a fresh world
(10 steps, 1.6 min)** — W7's D100 quoted draft title and W8b's ballot read-back included. ⚠ Surprise: the rail's first
read cached the guild's roll before A's admission (D209) — no unit test could see a cache that only a second read
reuses; the walk did.

master f4b14db91d..4c758d66ad (2026-12-12, after W13): brings audience writes (!868 — renown reception once per
  listener per game day, `renown.receptionWindowS` 86400, the group scope from resident groups and parties with
  `GroupApi.sharedManagedGroups` gone; `recall`'s frames scope a substring scan of the owner's window with
  `player_frames`' text index dropped), the Votes Act's article 4 (uncodified provisions), the bar seats' stations,
  `tools/mongo-local`, design docs · drive: untouched (no floor, floor-bodies or census step reads renown or the
  frames scope; C-b1's `recall --scope forums` reads the forums branch master did not change; art. 4 adds no row the
  floor reads — `FloorRows.golden` green) · one conflict (the silent-catch ceiling) · suite at /finalize.

**Acceptance.** A member of the guild sees two entries and reads the guild's docket, house and election on the
Compact's pages; someone off its roll sees the Compact alone; a one-house body's pages show no empty house list;
the Compact's screen is pixel-for-word what it was for a viewer on no other roll (the existing Govern tests,
unedited). **One browser walk at code-complete** (B3): a guild member opens Govern, switches body, supports a rule.

---

## The drive — the Moderators' Guild's body

World: the Compact's drive cast (**P** the PM, **K** the Clerk of the Courts — the guild's caretaker until its
first election) plus **M1–M4**, admitted to the guild by its shipped path (each applies through the guild's ad; K
admits), and **X**, never admitted.

1. **instant · player.** K, holding the guild's pen as caretaker, rewrites the body's rule numbers to the drive's
   short windows (the plain document write); `config` is **not** used, and the PM's `config` change to
   `legislature.certifyWindowSeconds` leaves `chamber --in moderators`'s deadlines where they were (G-B4).
2. **instant · player.** M1 reads `bill --in moderators`, `chamber --in moderators`, `election --in moderators`: the
   approved empty docket; *The Moderators' Guild — Guild Master: vacant · members 4 · quorum 1 of 4 · waiting
   certification: none*; *Guild Master of the Moderators' Guild — vacant. Nominations open: nobody standing.*
   `--in guild/moderators` and `--in /guild/moderators` answer the same; `--in nothing` → *There is no body called
   nothing.*
3. **instant · player.** X: `bill draft "Publish every tally" --in moderators` → *You are not on the Moderators'
   Guild's roll.*; X's `bill --in moderators` → the store's not-public line (G-B5, D152); `cat` of a guild bill's
   path the same. M4, a member, cannot `save` over the body's declaration or the guild's row (D149).
4. **instant · player.** M1 and M2 stand with statements (*You stand for Guild Master of the Moderators' Guild. Your
   statement is on the record.*); `election --in moderators` shows both; a ballot is refused while nominations are
   open.
5. **staged.** M1–M3 `election close --in moderators`, M4 `keep`; conviction staged; the closing count carries by
   heads and certifies itself at its window's end; the vote opens.
6. **instant · player.** M1–M4 cast ranked ballots; one changes theirs.
7. **staged.** The window closes: the winner is seated; `chamber --in moderators` names the Guild Master;
   `election --in moderators` shows the rounds, the rankings without names, *Unattested.*; the office-changed event
   fired once with *The Moderators' Guild elected ‹name› as its Guild Master.*; `office` lists no Guild Master.
8. **instant · player.** K attests: `election attest --in moderators`. **The Guild Master now admits:** a fifth
   applicant's application is decided by the Guild Master, and K's attempt to decide one is refused (G-B3); the
   Guild Master, not K, now writes at `/guild/moderators`.
9. **instant · player.** M2 drafts a guild rule with `--in moderators`, writes it, files it — **bill 1 of the
   guild**, while `bill` with no `--in` does not show it; M2 cannot second it; X's second is refused; M3 seconds it.
   With a Compact `bill-1` also on the floor, M2's `bill 1 --in moderators` prints `Discussion: forum
   moderators/bill-1` and the Compact's prints its own shortest suffix; `forum read moderators/bill-1` opens the
   guild's; bare `forum read bill-1` answers the approved ambiguity line for M2 and opens the Compact's for X.
10. **staged.** M1–M3 support; the count crosses and waits certification; the Guild Master `chamber certify 1 --in
    moderators` — with one house and no executive the rule is enacted: `bill --in moderators` lists *1 passed —
    enacted.*, `bill 1 --in moderators` prints *Passed by the Moderators' Guild, ‹date›; enacted.*, the `law`
    document under `/guild/moderators/rules` is in force. Nothing was offered to the crawl.
11. **instant · player.** The Compact beside it: `bill`, `chamber`, `election` with no `--in` read as step 1 of the
    Compact's drive on this world.
12. **restart.** The guild's bill, its positions, the election record, the seat (and with it who admits and who
    holds the pen) and the enacted rule read back.
13. **staged.** A member admitted after a settled read appears in `members` at the next read (D135); a member
    logged out stays on the roll (D127).
14. **instant · player (render, W13).** M1's Govern rail lists the Compact and the Moderators' Guild; X's lists the
    Compact alone.

No soak step: the guild's windows are the platform's, already spanned by the Compact's soak file.

---

## Reachability wiring

| link | bodies |
|---|---|
| verb | `bill`, `chamber`, `election` — unchanged, innate on `CitizenMixin` |
| affordance | unchanged; no app, no new contribution |
| data | the `body` kind's declaration; `content/bodies/legislature.yaml` (platform) and `moderators.yaml` (terminus), the row at `content/guild/moderators.yaml`, the claim with `readers: private` (⚠ a claim whose `readers` is not applied leaves the guild public and nothing fails — W12 asserts the setting exists) — ⚠ `content/bodies` must be a declared `shipped.dir` or the installer walks the files as template rows and refuses them for no `class:`; the five new reason rows |
| load | `BodyCatalogue`'s row at `/platform/idea/catalogue/BodyCatalogue` (a kind whose service is not resident parses through the class — confirm at install); the guild's `Organization` row loaded by path at the roll read (⚠ every `requires.member` and `hiredBy` pair must name `/guild/moderators` on both sides or the seat silently has no guild — `lint:openings`); the drive world must list `terminus` |
| arg gate | ⚠ `in` declared on **each** subcommand as well as the view — an option only on the top level is unknown after a subcommand word; ⚠ `house` required on a one-house body fails closed (`election close --in moderators` would be a shape error with no line): D138; ⚠ a `--in` value with an apostrophe or spaces is quoted like any value |

---

## Acceptance-criteria coverage

| requirement | where |
|---|---|
| a body is a document at a path, kept by its holder | W9 (kind), W10 (D126, D132, D133) |
| its bills, elections, subjects under its path, numbered per body | W10; drive 9 |
| the shape as data; nothing names the Compact's houses in code | W9's grep; W10's fixture body |
| `--in`, path or last word, default the Compact | W11; drive 1–2, 11 |
| verbs innate; the roll decides | D128; drive 3, 9 |
| separate from civics | no civics file in any wave's diff |
| the second body: one house, heads, elects its Guild Master, the Clerk attests, rules as bills, no veto | W12; drive 4–10 |
| G-B1 the root and the move · G-B2 the two lines · G-B3 admissions · G-B4 own numbers · G-B5 members-only · G-B6 the event · G-B7 the rail · G-B8 the suffix · G-B9 fills | D148 · D158 · D150 · D146 · D153 · D156 · D157/W13 · D154–D155 · D131, D139, D146 — drive 1, 3, 7–10, 14 |
| every Compact line unchanged | W9's census; the 18-step drive untouched in every wave |

---

## Risks

**New with the rulings (the first four are the ones to attack):**

- **A. Title through the guild's organization hands every member the pen (R1, D149).** Unfixed, any member edits the
  declaration, the guild's own row (its authority, its seats) and its laws. The fix changes a kernel access rule;
  its census (every `employs` caller, every membership seat) comes before the change, and the `/finalize` audit
  should start here.
- **B. `holdsSeat` sits inside the access gate (D151).** Read rule → organization → authority → the body's seat →
  the body's books, which are behind the same read rule and the floor's own write turn. A walk, a turn or a
  `mayRead` anywhere in that read is a deadlock or an infinite regress. Proven on the fixture body (D161) with a
  test that reads the seat from inside a floor write.
- **C. The floor now reads as the world (D152).** One missed entry point leaks a members-only body's bills,
  positions or roll count to anyone; one missed `asWorld` makes a wake's walk refuse. W10 lists every public static
  of `FloorApi` and every source scope against a private fixture body, reader and non-reader each.
- **D. The row's move (D148).** 21 citers, a kept collection keyed by the path (`hires`), and four other builds'
  wire drives that hire through the guild. A missed `requires.member` fails closed and silent (a constable seat
  with no guild). `lint:openings` and the re-run drives are the proof; the resets are D160.
- **E. A second caretaker path to the PM.** While the Guild Master's seat is vacant the Clerk's office is caretaker,
  and a vacant Clerk's duties are the PM's — so on a cold box the PM holds a private guild's pen and may rewrite its
  body. That is the charter as written (and the nightly wipe re-vacates the seat every night); stated, not changed.
- **F. A hint worded per reader (D155)** cannot live in a shared scope: the view carries the path and the terminal
  line is worded in the actor's frame. A hint worded once and cached would print one reader's suffix to another.
- **G. The suffix rule touches every `forum`/`chat`/`subject` command.** A single word must resolve exactly as
  before; the subject suites and the floor's census pin it.

**From the first pass:**

1. **The roll of a guild (D127).** The only durable membership read is `hires`; a member appointed before that
   record exists only as a live holder and drops off the roll when they log out. The union keeps the built
   behavior; the drive's members are all admitted through the ad. If the owner wants the roll to be exactly the
   record, that is a `hires` backfill, not this build.
2. **Two new write surfaces reachable from a document anyone with a path may write** (D132, D133, and the bill's
   subject under `<body>/floor`). Every one is derived from the body's own path or pinned to its holder's title;
   W10's audit test is the proof, and the `/finalize` audit should attack it first.
3. **Byte-identical Compact output through a 45-row template change and an arg relaxation** (W9 step 1, D138). The
   census is written before the change so a drift is a red test, not a review finding.
4. **`shipped … at: path`** touches the installer for every kind's strategy table; if it cannot be added as a trait
   without disturbing the others, ship bodies through a bespoke strategy copied from the subject one (D20) — same
   files, same paths.
5. **Per-body state** multiplies the wake and the settle record; a body nobody reads never arms after a restart —
   accepted as D11's rule, and it means a guild's notices can arrive late.
6. **D137** — one option field at two levels; proven first in W11.
7. **The guild's `members` count on the roll vs the roster.** Both read `EmploymentApi.rollOf` after W10; the roll
   then drops members whose account is gone (D125), so `chamber`'s count can be lower than `house roster`'s after a
   nightly reset. Noted in floor.md.

## Deferred seams

| seam | attach point | leaves as |
|---|---|---|
| an executive a body keeps itself | `Body.executive` | with the PM's election (§ 7e) |
| a body's own counting method, committees | `Body.ruleOver` | § 7d, § 7l |
| civics' councils legislating | a `Government` pointing at a body's path | the ruling's *later* |
| a guild's own pack | the terminus pack's `content/guild/` | the sweep (D159) |
| a guild's public member count beside a private body | `chamber`'s read gate (D152) | R2 |
| a founding command | the plain `save` of a `body` document | not worded; none built |
| a `hires` backfill for pre-record members | `EmploymentApi.rollOf` | employment |

## Critical files

`packages/server/src/mud/platform/idea/api/FloorLogic.ts` · `api/floor.ts` · `lib/governance/{Body,BillLedger,
ElectionLedger}.ts` · `platform/idea/catalogue/BodyCatalogue.ts` · `lib/vote/Vote.ts` ·
`platform/idea/api/VoteLogic.ts` · `api/vote.ts` · `api/standing.ts` · `api/employment.ts` ·
`platform/idea/api/EmploymentLogic.ts` · `platform/idea/api/DocumentLogic.ts` · `lib/document/DocumentKind.ts` ·
`platform/idea/api/PackLogic.ts` · `platform/idea/source/FloorSource.ts` ·
`platform/idea/registry/FloorRegister.ts` (retired) · `packages/types/src/index.ts` ·
`packages/content/platform/content/{kinds,bodies,reasons/floor,platform/cmd/governance}/` ·
`packages/content/terminus/{pack.yaml,content/bodies/,content/guild/}` · `lib/employment/Authority.ts` ·
`platform/idea/registry/AccessRegistry.ts` · `api/grammar.ts` · `platform/idea/api/SubjectLogic.ts` · `lib/events.ts` ·
`packages/server/scripts/check-boot-entries.ts` ·
`packages/content/compact-law/content/law/moderators-guild-charter.yaml` ·
`packages/client/src/components/govern/` · `packages/wire/tests/floor*.wire.test.ts` ·
`docs/subsystems/{floor,votes,document-store,employment}.md`.

## Night-mode decisions (2026-12-13, for the owner's morning)

- **D210 — a one-seat body's rail and phone label is the seat's own title** (*Guild Master*); the plural (D167,
  *Speakers*) only for several seats. Lens 1: the rail names what is there, and one seat is not many. The Govern test
  fixture now gives the Compact its three houses; the walk's step 10 expects *Guild Master*.
- **D211 — `office`'s help matches the shipped office rows:** the Clerk of the Courts is listed in the Owner of
  Bobalu Smallberries Productions' place (that is no Compact office; there are still twelve, eight executive). A
  correction that makes the help true, in the rows' own names — no new wording.
- **D212 — the guild's row, body and claim go to `test-fixtures` with the rest of the guild** (master merge, !861).
  The launch-world fold settled it: the guild's organization row, its ad and the show's business (its other employer)
  all moved into `test-fixtures` at unchanged paths, and the fold's requirements made it a non-goal with the owner's
  words — *"the moderators guild can break too"* — destination **Saxonberg's B Street** (alpha-places W7 has already
  done that move on its branch). So `content/guild/moderators.yaml`, `content/bodies/moderators.yaml` and the
  `/guild/moderators` claim (`readers: private`) sit in `test-fixtures` beside the ad and the business; the
  Constabulary row (platform) still names `/guild/moderators`, a live row on a test path — on the fold's break list
  already. **Limb: lens 5** (continuity — the rescue is a move of three files and a claim at the SAME path, so no
  `hires` reset and every command answers as before) with **lens 2** (a guild is rows: a row, a body and a claim
  that travel as one set into whichever pack carries guilds; a second guild is the same three). Rejected: a new
  live `guild-moderators` pack now — the `/corpo/<firm>` per-firm pattern, but it would rescue ahead of the owner's
  queue, strand the live guild from its ad and employer (both test-only) and collide with alpha-places' move.
  ⚑ **Q-M1 (cross-lane, for the owner):** alpha-places D23 moves the guild to the place path
  `/world/saxonberg/idea/the-moderators-guild`; this build's D148 (owner G-B1, *"they're independent"*) gave it its
  own root `/guild/moderators`. Whichever MR lands second reconciles. Recommendation (lens 5): keep
  `/guild/moderators` and move the three files into the `saxonberg` pack — the hall on B Street names the guild, and
  the guild survives its hall. Meanwhile: `test-fixtures`, the reversible option.
  ✅ **Owner ruling (2026-12-13, Q-M1): *"keep /guild/moderators".*** The guild keeps its own root; whichever lane
  lands second reconciles alpha-places' D23 to it. The move into a live pack waits for one: this branch has **no
  `saxonberg` pack** (master's fold shipped `saxonberg-lounge`, root `/world/lounge` — the lounge, not the city;
  checked on `origin/master` too), so the row `content/guild/moderators.yaml`, the body `content/bodies/moderators.yaml`
  and the `/guild/moderators` claim (`readers: private`) stay in `test-fixtures` at unchanged paths. When the
  `saxonberg` pack lands (alpha-places), the three move into it at the same paths — no `hires` reset — and the ad and
  the business row stay where the fold put them.

## The `/finalize` audit's fixes (2026-12-13)

Each finding fixed with a unit test that failed before the fix (`FloorBodies.audit.test.ts`, plus the touched suites),
one `fix(floor)` commit each. #6 (the ranked count reads the roll at the read's close-time, not `closesAtS`) is
deferred — the owner files it.

- **D213 — #1: an office seat only in the body its office names.** The `office` row gains `electedIn` (an absolute
  body path; refused on an appointed office): the three Speakers name `/compact/legislature`; the Prime Minister names
  none — the PM's election is not built (§ 7e), so **no body seats the PM**. The floor refuses a body whose office seat's
  row names another body, or none, when it reads it (`bindTitle`, beside the laws check — `BodyCatalogue.parse` is
  synchronous and cannot read an office row, so the body's read is its parse for the floor); `CompactApi.seatElected`
  takes the body path and asks again (a throw — the read already refused). A kept seat's announcement is unchanged
  (G-B6); its names are the body's own declaration. **Limb: lens 7** (governance — who may seat a Compact office is
  the law's, and the law's row says it).
- **D214 — #1: the crawl only for a body of the Compact's.** `crawl: true` is refused at parse for a body not at
  `/compact` or under it, and `Body.crawls()` asks the same of a body built by hand. Chosen over "the body the office
  rows name": the crawl is the realm's, and a body's lines are not an office's. **Limb: lens 3a.**
- **D215 — #2, #3: a bill's target is asked at filing, never read off the draft.** The law a draft amends is found
  again at `file`: a `law` under the body's own laws that the author may read (`AccessApi.mayRead`), else
  `floor-no-such-law` — so a draft edited to point at a private paper never puts its text in a bill's diff, and one
  pointing outside the laws never records an enactment `enactLaw` refuses. `draft --amends` asks the same read. A new
  law whose place (`<laws>/<name>`) already holds a document is refused with a **new row, `floor-law-exists`:**
  *"There is already a law at ‹path›."* — ⚑ **owner-pending** (the approved pattern; the census re-recorded, 150 rows).
  `append` asks what the enactment's write would refuse (the target under the laws, nothing there but a law) BEFORE
  it files an `enacted` event; `enactLaw` is pinned to a record that already says enacted, so the event cannot follow
  the write — the pre-check is the equivalent, and a failure is a defect thrown before anything is filed. Residual,
  accepted: two new-law bills of one name both filed before either is enacted — the second enacts as that law's next
  version (the amend path's behavior).
- **D216 — #4: one body that will not bind is skipped in `myBodies`** with a diagnostic (`console.warn`, the
  catalogues' skip precedent), never the whole rail.
- **D217 — #7: `sign`/`veto` ask the window against the clock inside the act** — `passed + vetoWindowS ≤ now` answers
  `floor-window-closed` (its end), whatever the record was last told.
- **D218 — #10: an author off a body's readers is told nothing of it.** `tellAuthor` and `owedNotices` ask
  `AccessApi.mayReadAs(author, body)` at tell time; a notice not told stays owed (and is told if they read again).
- **D219 — #8: the read rule asked for somebody else is gated to its callers.** `AccessApi.mayReadAs` →
  `SubjectLogic`, `ForumSubscriptionRegistry`, `FloorLogic` (FloorSource and the chat fan-out reach it through
  those); `SubjectApi.audienceOf` → `ChannelCatalogue`; `SubjectApi.subjectAt` → its seven callers (ChannelCatalogue,
  ForumSubscriptionRegistry, CardRegistry, ForumsLogic, ModerationLogic, CompactLogic, FloorLogic). Tests that read a
  subject do it in a ForumsLogic frame.
- **D220 — #5: `StandingApi.append` and `recompute` are `@TestOnly`.** Every caller is the harness
  (`stageStandingHistory`, itself `@TestOnly`) or a unit test; the scoring passes run on the standings singletons'
  schedule, not through the facade. Withheld in a world somebody plays in, so no `eval` mints house weight.
- **Leftovers:** `ConsumerApiCallers` → `StandingApiCallers` (it names StandingApi); the `saveToRegister` /
  `saveSubjectFor` docblocks moved onto their methods in `api/document.ts`, the orphaned herd docblock in
  `DocumentLogic.ts` folded into `saveToRegisterImpl`'s. `conviction.buildPeriodSeconds` kept (the Standing Act's name).

### D221 — the consumer stock's internal names (owner, 2026-12-13; issue #318)

`ParticipationStanding` → `ConsumerStanding`, `ParticipationStandings` → `ConsumerStandings` (its template path
`/platform/idea/standings/ConsumerStandings`), `ParticipationEvent` → `ConsumerEvent` (`…Fields`, `…Kind`),
`PARTICIPATION_WIDE`/`_GRANT` → `CONSUMER_WIDE`/`_GRANT`; the collections `participation_events` → `consumer_events`
and **`participation` → `consumer`** (the source was `participation`, not `participation_standing`; `consumer`
mirrors `labor`/`labor_events` and `renown`/`renown_events`); their schema docs, `gen:schema`, the subsystem doc
`participation.md` → `consumer.md`. **Kept, as the quantity the Standing Act names** (*play = max(0, renown) ×
participation*): `StandingApi.participationOf`, the settings `participation.bucketSeconds` /
`participation.decayHalfLife` (the Act's Schedule parameters, as `conviction.buildPeriodSeconds`), the Act's prose,
and prose about participating. The Act's `deliberation` citations name the new collection and doc. ⚑ CLAUDE.md's map
line (`participation.md`) is left for the sweep — it points at a moved file until then.
⚠ **Deploy: a data reset** — the two collections are renamed with no migration (P22): `participation` and
`participation_events` are dropped (the cache rebuilds from its log; the log is wiped nightly with `users` anyway),
noted for the MR beside D160 and D164.

### The audit batch's verification (2026-12-13)

- Types build ✔; server tsc ✔ (~6 min), client tsc ✔ (~1 min), wire tsc ✔ (<1 min).
- Unit: `FloorBodies.audit.test.ts` 19/19 (each pin red against the pre-fix source, then green); the floor, standing,
  consumer, subject, forum, chat and golden suites green. The golden census re-recorded for the one new row (150).
- `test:near` (vs origin/master, `--maxWorkers=2`): 7690 passed, 2 failed under load, both green alone —
  `mql-subscription.wake-matrix` W8 (a 10 s matcher) and `GitLogic` publish; neither touches this batch.
- Gates by name, all at or under their ceilings: schema, imports, module-scope, duck-typing, lib-statics (333),
  object-verbs, world-reads (12), reason-rows, act-nulls, actor-claims, folders, test-content, wire-content,
  controller-rows/-gates/-resolution/-mutations/-decisions/-functions, gates, boundary-roles, row-repeats, person-keys.
- Drives from `reset:db`: the first run found `chamber` failing in both drives — D219's gate refused `subjectAt`
  asked inside a world read (the system's frame); fixed (read in the floor's frame, unit-pinned). Then: census 10/10,
  `floor-bodies` 13/13 (the guild drive, after Q-M1's ruling), `floor.dirty` 16/18 on a box at load ~15 (steps 9 and
  18: 30 s dispatch timeouts) and **18/18** on the rerun (10 min).
