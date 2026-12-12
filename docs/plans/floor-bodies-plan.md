# The floor — bodies at paths: the extraction plan

Executes [floor-requirements § Bodies at paths](../requirements/floor-requirements.md) (the owner, 2026-12-11,
reopened at review of !857). **Kind:** re-plan of a built feature. It continues
[floor-plan](./floor-plan.md) (W0–W8b as built, D1–D117): waves here are **W9–W12**, decisions **D118–D147**.
**Lead end:** kernel (the legislature's mechanism stops naming the Compact), then the platform pack (the Compact as
the first body), then the terminus pack (the Moderators' Guild's government, the second body).

What changes, in one sentence: *the three houses, their seats, the Prime Minister, the Clerk, the paths and the rule
leave `FloorLogic`'s constants and become one `body` document's declaration; every act names a body (`--in`,
default `/compact/legislature`); a second body ships to prove it.* The Compact's every line, its blocking drive (18
steps) and its census are the regression proof and pass **unchanged**.

Not touched: `floor-plan.md` (a verification agent holds it), the requirements, civics' `Government`.

---

## Product gaps for the owner

Each is something a person would perceive that the approved surface does not word. **None is decided here.** Where a
wave cannot be written without a value, the wave names the *reading it is written against* (one row or one field to
change), as N1–N4 did. **G-B1 and G-B2 block W12** (the guild's content); W9–W11 depend on none of them.

- **G-B1 — the guild's body's path.** The surface fixes its last word (`--in moderators`) and that the guild holds
  it. The guild's organization sits at `/stuff/idea/Organization/the-moderators-guild` (*"commons, not a place: a
  guild is nowhere"*), and holds no extent today. The full path (its root and folders above `moderators`) is a name.
  The title claim that gives the guild that path ships with it.
- **G-B2 — a bill that passes a body with no executive.** The Compact's bills end *signed*, *enacted by silence* or
  *overridden*; each has its docket line, its `bill <n>` line and its crawl line. A guild rule is enacted the moment
  its one house's count certifies, and no approved line says so: the docket's *Recently* line, and the line `bill <n>`
  prints in the Prime Minister's place. (The author's notice *Your bill ‹n› is law.* fills in.) The mechanism is
  built in W10; the two rows' words are owed before W12's drive can assert them.
- **G-B3 — what a seated Guild Master may do.** The surface seats one. By the same machinery they hold the house's
  seat, so `chamber certify|hold|release --in moderators` are theirs. Charter 2–3 also make them the guild's head
  (admits applicants; the guild's pen). Today the guild's appointing authority is the Clerk's office as caretaker
  (its row), and an organization's authority cannot name a body's seat. Reading the waves are written against:
  **nothing in employment changes** — the caretaker stays, and charter 2's status note says so. Making the elected
  Guild Master the guild's authority is a seventh `PrincipalRef` kind and a product decision.
- **G-B4 — the guild's rule numbers.** *"By its own majority"* and `quorum 3 of 9` are all the surface says. A body's
  declaration may state each number; one it leaves out takes the platform's placeholder (D123). Reading: the guild's
  row states **none** — carry ⅓ and more support than oppose, quorum ⅓, the 7-day conviction build (the approved
  line *Your support grows the longer you hold it.* is reused), 3-day certification, 14/60-day lapses, a 7-day vote.
  Say which differ (a heads house with no conviction build is one field).
- **G-B5 — who reads the guild's body.** A body is public unless its holder limits its path's readers; positions on
  a bill are public by name. Charter 0.4: *the roll is read by the guild's members, its Guild Master and the
  employers' authorities; anyone may read how many members it has.* A public guild body shows which members took a
  position (never the whole roll — only the count). Reading: **no readers setting ships** (public).
- **G-B6 — what others see of a non-Compact body.** The crawl's lines and the office-changed event are the
  Compact's (*What others see*). Whether a guild's certified carriage, its enacted rule or its seated Guild Master
  reach the livestream crawl, and whether a Guild Master's seating is a *global office-changed event* (E5 says
  *office appointments of any kind*; the Guild Master is not an office — P25, archive D52), are not worded. Reading:
  a body's crawl is a field of its declaration (`crawl`), the Compact's says yes, **the guild's says nothing**; a
  body-kept seat emits no event. The author's notices are told for every body (the approved lines, names filled in).
- **G-B7 — the Govern screen for a second body.** The bodies section words no screen. The server's source takes a
  body (D141) so a screen *can* show any body; the client keeps showing the Compact alone. A body picker, a rail
  entry per body the viewer is on the roll of, or nothing: not decided. **No client wave is planned for it.**
- **G-B8 — `forum read bill-12` once two bodies file bills.** A bill's discussion is named by its leaf (`bill-<n>`),
  and numbers are per body, so the Compact's `bill-1` and the guild's `bill-1` are two subjects with one last word;
  the approved ambiguity line (*‹word› names more than one subject …*) then answers a command the Compact's
  transcript prints as a hint (`Discussion: forum bill-12`). Reading: a non-default body's `bill <n>` prints its
  discussion's **path**; the Compact's hint is unchanged and can become ambiguous for a reader of both.
- **G-B9 — small fills the reuse rule does not quite cover.** (a) *all three houses can override* and *The houses are
  capital, labor and consumer.* are filled from the body's own count and list (a number word, a joined list) — no
  shipped body but the Compact reaches either. (b) The approved guild line for `election` leads with the **seat**
  (*Guild Master of the Moderators' Guild — vacant. …*) where the Compact's built line for one house leads with the
  **house** (*Capital House — vacant. …*, D90). Both are built as worded: a house that is the whole body leads with
  its seat's name. (c) `bill file` takes no `--in`: a draft names its body as it names the law it amends (D139).
  (d) The Compact's body document needs a name no line prints; it reuses *the legislature* (D8's enactment record).
  (e) The guild's body ships no floor subject and no room — none is named.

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
| B11 | the Moderators' Guild's body document and its title claim (terminus pack) | content; path owed (G-B1) |

**Retired:** `FloorRegister` and its two rows (W10); `HOUSES` and every constant in the grounding table's first eight
rows (W9); `StandingApi.rollOf`'s gate to `FloorLogic` (W10 — `VoteLogic` alone reads it); `HouseWord` (W9);
`FloorApi.capitalHouseFigures` (W11 → `houseFigures`); the client's `HOUSES` (W9).

No new mixin, hook, protocol, event, collection, Api class, setting key or subcommand word.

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
| B9–B11 | rows and documents | — | — | their packs |

**P17.** No event and no broadcast is added. A body-kept seat's seating emits nothing (G-B6). The screen's poke stays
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
| a bill's discussion | `<body>/floor/<law leaf>/bill-<n>` · `<body>/floor/bill-<n>` | same |
| a house's room | `<body>/<house key>` if a subject is there | same |
| a draft | `/home/<you>/bills/<name>`, carrying `body: <path>` beside its other markers | + the marker |
| its laws | under `laws` | `/compact/law` |

### Api statics

`FloorApi` — every static gains a trailing `inBody?: string` (a path, a last word, or absent = the default body):
`docket`, `bill`, `chambers`, `chamber`, `draft`, `second`, `hold`, `drop`, `amend`, `sign`, `veto`, `certify`,
`holdCount`, `releaseCount`, `elections`, `election`, `stand`, `withdraw`, `closing`, `ballot`, `attest`, `mine`.
`file(draft)` takes none (D139). `owedNotices(author)` covers every body (the author's bills by the `author` card
key, as now, minus the path filter). New: `bodies()` → the `BodyCatalogue`; `houseFigures(houseKey, inBody?)`
(replaces `capitalHouseFigures`). The `election`-family statics take their positionals as given
(`words: readonly string[]`) — the logic takes the house word off the front when the body has more than one (D138).

`VoteApi.rollOf(roll: RollRef): Promise<RollMember[]>` — gated to `FloorLogic`. `VoteApi.houseCount(n, roll, rule,
atS?)` — its second argument widens from a stock. `OwnedVoteSpec.weighs?: RollRef`.

`EmploymentApi.rollOf(organizationPath, positionKey): Promise<string[]>` — gated to `VoteLogic`; read as the world.

`DocumentApi.fileInBody(bodyPath, kind, data, where: { n: number; house?: string })` — gated to `FloorLogic`.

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
`primeMinister` becomes `executive: boolean`. `FloorSubscriptionParams` gains `in?: string`. Every reason row's
facts gain the same names.

### The command layer

- **`--in <body>`** — an option `in` (`type: string`, `field: in`) on the view **and on every subcommand** of
  `bill`, `chamber`, `election`, but `bill file`. No new subcommand, no new word (`lint:subcommand-words`,
  `lint:one-word` unchanged).
- **`election`'s `house` argument** becomes `required: false` on its six subcommands (D138).
- Help text: each view's `help:` gains one sentence for `--in`, in the sheet's voice (*drafted at build* — the
  requirements' rule for help text).

### Rows

New (the approved words, verbatim): `floor-no-such-body` — `There is no body called {{ word }}.` ·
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
- **D122 — Naming a body.** A word starting `/` is a path, read through `BodyCatalogue` (a path that refuses reading
  throws `document-read-denied`, as any read). Any other word: `DocumentApi.findByKey('body', 'word', { eq })`,
  kept to those the actor may read, then `GrammarApi.nameAmong` — one → it; none → `floor-no-such-body`; several →
  `floor-body-ambiguous` with the paths sorted. The subject rule's twin (`SubjectLogic.resolveImpl`).
- **D123 — The rule: the body's value, else the platform's setting.** `Body.ruleOver(defaults)` where `defaults` is
  today's `rule()` + `windows()` + the vote window, read on use. The Compact declares none, so *set by the PM with
  `config`* stays true and its drive's `config` steps are untouched. ⚠ A body that declares none follows the PM's
  `config` too (G-B4 names this).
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
  none; *holds* is the actor's identity path equal to it; seating appends `seated` and nothing else — no Compact
  check, no event (G-B6). A body-kept seat has no vacate act (neither has an elected office: `office vacate`
  refuses one); the nightly reset empties both.
- **D130 — The executive and the attester are offices or absent.** `executive: { office }` and `attests: { office }`
  only: an executive seat a body keeps itself has no election (the PM's is a non-goal) and is a parse refusal naming
  that. With no attester, `election attest` answers the built `floor-election-attest-not-clerk` — unreached by any
  shipped body.
- **D131 — Passage without an executive.** `BillLedger` is built with `{ houses, passes, executive }`. With an
  executive: unchanged, the override at **every** house certified (the Compact: three). Without: the `passes`-th
  certification appends `enacted { how: 'passed' }` at that certification's time and `enactLaw` runs. Its two lines
  are G-B2.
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
- **D146 — The guild's body states only what is its own:** `name`, one house (`key: members`, `roll: { position:
  member }`, `seat: { title: Guild Master, name: Guild Master of the Moderators' Guild }`), `passes: 1`,
  `attests: { office: clerk-of-the-courts }`, `laws: <body>/rules`. No `rule` (G-B4), no `executive`, no `crawl`
  (G-B6), no readers (G-B5), no subject (G-B9e).
- **D147 — The law's notes (G17).** Notes only: charter provision 2's `state` (elections are built; the seat is the
  guild's body's; the caretaker's duties stand as G-B3 is ruled), the charter header's *owed to the code* line, the
  guild row's comment (*"not built"*). No provision's `text`.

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
| the nightly-reset marker | `wipedWithAccounts` on each record | the same (a marker follows any path); a body document carries none | — |
| floor.md, votes.md, document-store.md, employment.md, governance.md | the Compact's legislature | a body's floor | each wave |

**P26 — tests that build a path from pieces.** Grep for the segments, not the whole path: `'floor-register'`,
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
  pen already writes the code (never locked against; the court is its check). The guild's body is under whatever
  G-B1 rules; **W12 lists the holder of every ancestor of that path and confirms none can file in the body's books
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

Each ends at a commit, pushed, with `pnpm test:near`, the touched packages' `tsc`, and `lint:family` green. The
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

### W10 — Rolls, seats, books: the mechanism for any body

1. `RollRef`, `Vote.weighs`, `VoteApi.rollOf`, `houseCount`'s argument, the ranked count's read; `EmploymentApi.
   rollOf` with `membersOf` over it; `StandingApi.rollOf` gated to `VoteLogic` alone.
2. Admission (D128), `floor-not-on-roll`; the second's rule (D140); body-kept seats (D129); no-executive passage
   (D131, the mechanism — its two rows carry a `TODO(G-B2)` text the drive does not assert).
3. Per-body state and the roll fingerprint (D134, D135); `about` keys (D136).
4. `DocumentApi.fileInBody`; `bill` and `election` become `filed: body`; `FloorRegister` and its rows retire;
   `enactLaw`'s pin (D133).
5. A **fixture body** in `test-fixtures` (one house by `{ position }` of a fixture organization that holds the
   fixture path, heads, a kept seat, no executive) — the unit and wire proof of everything above without the guild.
6. votes.md (the roll, heads), document-store.md (the `body` kind, the `body` transport, the register's exit),
   employment.md (`rollOf`; the ⚠ on `holdersOf` stays).

**Acceptance.** W9's census and the 18-step drive unchanged. Unit: a heads house counts `3 of 9`; an off-roll
ballot weighs nothing; a logged-out member is on the roll; two characters of one account are one row; a body naming
a seat of an organization that does not hold its path refuses at parse; `laws` outside the holder's title refuses
at parse and at enactment; `fileInBody` refuses a path with no body, a kind not `filed: body`, a house key the body
does not declare, and any caller but `FloorLogic`; the plain `save` of a `bill` still refuses. Security: an audit
test that a body document at `/home/<x>` cannot cause a write outside `/home/<x>` by any floor act.

### W11 — `--in`

1. The option on the three views and their subcommands; `house` not required on `election`'s six; `FloorApi`'s
   `inBody`; D122's resolution and its two rows; D138's shift with the census's bare-subcommand bytes; D139's draft
   marker.
2. `FloorSource`'s `in`, the poke's body, `Citizen.ownFloor`; `houseFigures` and `FrontRoutes`; help text.
3. floor.md § Bodies; command-spec.md's example if it cites these views.

**Acceptance.** Census and drive unchanged (every Compact command with no `--in`). Against W10's fixture body, over
the wire: `--in <path>` and `--in <last word>` reach it; `--in nothing` and an ambiguous word answer the approved
lines (two fixture bodies sharing a leaf); `election stand --in <fixture> "statement"` binds the statement;
`election close` with no house in the Compact answers what it did.

### W12 — The Moderators' Guild's government *(blocked on G-B1, G-B2)*

1. The terminus pack: `content/bodies/moderators.yaml` (D146) at the ruled path, the title claim giving the guild
   that extent. P23's ancestor list.
2. The law's notes (D147).
3. The drive (below), in `packages/wire/tests/floor-bodies.dirty.wire.test.ts`, on a world that adds `terminus`.
4. floor.md § The second body; the row's and charter's comments.

**Acceptance.** The guild's drive green; the Compact's drive, census and soak files untouched and green on the same
world set; `lint:family` green; the MR notes the content reset (D145).

---

## The drive — the Moderators' Guild's body

World: the Compact's drive cast (**P** the PM, **K** the Clerk of the Courts) plus **M1–M4**, admitted to the guild
by its shipped path (each applies through the guild's ad; K, its caretaker, admits), and **X**, never admitted. The
PM shortens the windows with `config` as the Compact's drive does (D81, D123).

1. **instant · player.** X reads `bill --in moderators`, `chamber --in moderators`, `election --in moderators`: the
   approved empty docket; *The Moderators' Guild — Guild Master: vacant · members 4 · quorum 1 of 4 · waiting
   certification: none*; *Guild Master of the Moderators' Guild — vacant. Nominations open: nobody standing.*
2. **instant · player.** `--in` by path answers the same; `--in nothing` → *There is no body called nothing.*
3. **instant · player.** X: `bill draft "Publish every tally" --in moderators` → *You are not on the Moderators'
   Guild's roll.*; X's `election stand --in moderators "…"` the same.
4. **instant · player.** M1 and M2 stand with statements (*You stand for Guild Master of the Moderators' Guild. Your
   statement is on the record.*); `election --in moderators` shows both; a ballot is refused while nominations are
   open.
5. **staged.** M1–M3 `election close --in moderators`, M4 `keep`; conviction staged; the closing count carries by
   heads and certifies itself at its window's end; the vote opens.
6. **instant · player.** M1–M4 cast ranked ballots; one changes theirs.
7. **staged.** The window closes: the winner is seated; `chamber --in moderators` names the Guild Master;
   `election --in moderators` shows the rounds, the rankings without names, *Unattested.*; `office` does **not**
   list a Guild Master and no office-changed event fired.
8. **instant · player.** K attests: `election attest --in moderators`; it shows attested.
9. **instant · player.** M2 drafts a guild rule with `--in moderators`, writes it, files it — **bill 1 of the
   guild** while the Compact's own numbering is untouched (`bill` with no `--in` does not show it); M2 cannot second
   it; X's second is refused (not on the roll); M3 seconds it.
10. **staged.** M1–M3 support; the count crosses and waits certification; the Guild Master `chamber certify 1 --in
    moderators` (or the window ends) — with one house and no executive the rule is enacted: the `law` document under
    the guild's laws is in force with `enactment.deliberation` naming the bill. *(The line: G-B2.)* No crawl line.
11. **instant · player.** The Compact beside it: `bill`, `chamber`, `election` with no `--in` read exactly as step 1
    of the Compact's drive on this world.
12. **restart.** The guild's bill, its positions, the election record, the seat and the enacted rule read back.
13. **staged.** A member admitted after a settled read appears in `members` at the next read (D135); a member
    logged out stays on the roll (D127).

No soak step: the guild's windows are the platform's, already spanned by the Compact's soak file.

---

## Reachability wiring

| link | bodies |
|---|---|
| verb | `bill`, `chamber`, `election` — unchanged, innate on `CitizenMixin` |
| affordance | unchanged; no app, no new contribution |
| data | the `body` kind's declaration; `content/bodies/legislature.yaml` (platform) and `moderators.yaml` (terminus) — ⚠ `content/bodies` must be a declared `shipped.dir` or the installer walks the files as template rows and refuses them for no `class:`; the guild's title claim in the terminus `pack.yaml`; the three new reason rows |
| load | `BodyCatalogue`'s row at `/platform/idea/catalogue/BodyCatalogue` (a kind whose service is not resident parses through the class — confirm at install); the guild's `Organization` row loaded by path at the roll read; the drive world must list `terminus` |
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
| every Compact line unchanged | W9's census; the 18-step drive untouched in every wave |

---

## Risks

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
| the Guild Master as the guild's appointing authority | a `PrincipalRef` kind naming a body's seat | G-B3 |
| an executive a body keeps itself | `Body.executive` | with the PM's election (§ 7e) |
| a body's own counting method, committees | `Body.ruleOver` | § 7d, § 7l |
| civics' councils legislating | a `Government` pointing at a body's path | the ruling's *later* |
| Govern for other bodies | `FloorSubscriptionParams.in` | G-B7 |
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
`packages/content/terminus/{pack.yaml,content/bodies/}` ·
`packages/content/compact-law/content/law/moderators-guild-charter.yaml` ·
`packages/client/src/components/govern/` · `packages/wire/tests/floor*.wire.test.ts` ·
`docs/subsystems/{floor,votes,document-store,employment}.md`.
