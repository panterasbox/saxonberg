# Governance — the Office substrate

> ⭐⭐⭐ **Law points at OFFICES → offices own COMMITTEES → committees hold
> permissions → members are appointed by whoever holds the owning seat.**
> Offices are heads — one accountable holder the law can name, seated by
> the office that appoints it. Committees are hands — managed groups doing
> work, holding operational permissions. The law never points at a
> committee; permissions never accumulate on an office (a
> permission-holding office is a bottleneck *and* a prize). The bridge:
> **a managed group's owner can be an office**, resolved through
> `holdsOffice` on read (a vacant seat = its duties with the office that
> appoints it) — never a stamped player id. A seat changes hands and every
> committee follows, with no re-parenting (graduated from the
> content-packs slate, 2026-09).

The first substrate of the polity's structure: the **seats of
government**. An office is a *named seat with a single holder* —
a **row that cites the law creating it**, and either **elected** or
**appointed** by another office. This build models the apparatus, the
vacancy rule (a vacant executive seat's duties rest with the Prime
Minister, a vacant elected seat has none), the Prime Minister's
appointment of the executive seats, occupancy checks + a public roster,
and the substrate's **first authority consumer**: the Governor of the
Central Bank controls the bank's `reserve` lever.

⭐ **One rule names the founder: the founder holds the Prime Minister's
seat** — until an election certifies a holder. Nothing else in governance
asks who the founder is; every other authority is an office.

It does **not** build the democratic filling process (investiture,
elections, no-confidence) — that is the deferred governance machinery.
Seeded by the [cooperative slate](../slates/society/cooperative-slate.md)
and grounded in the [draft constitution](../compact/governance/draft-constitution.md)
(Art. IV legislature + House names, Art. V executive / Prime Minister +
§9 administration, Art. VI the record and its keepers, Art. VIII
economy-is-ordinary-law, Art. XI founding transition).

## Apparatus vs group vs chamber

Three population-shaped concepts, deliberately distinct:

- **Office** (this subsystem) — a named single-holder seat with a
  branch and an origin, **authored in code**. Not user-minted.
- **Group** ([grouping.md](./grouping.md)) — an ad-hoc, user-minted
  collection of players with roles. Any player creates one. The office
  substrate is deliberately *not* a `Group`: an office carries a branch,
  an origin, an appointing office (or none, for an elected seat), a
  single holder or a vacancy, and apparatus-defined identity the group
  model lacks.
- **Position** ([employment.md](./employment.md)) — a slot on an
  **organization's** chart, filled by whoever holds the organization's
  appointing authority. ⭐ **The line between an Office and ordinary staff
  is whether a constitutional document points at the position.** A
  government *seat* is a `Government.seats` entry pointing at
  `(organization, positionKey)` ([civics.md](./civics.md)); an Office is
  an `office` row citing its law; **personal staff is a position nobody
  points at** — a Communications Director serves at pleasure and is
  prescribed by nothing, so it is never minted as an Office. Same
  substrate throughout; the pointer is the law.
- **Chamber** ([influence.md](./influence.md)) — a population that
  *falls out of* influence (the Labor / Capital / Consumer Houses),
  never "filled". This build models only the Speaker **seats** of those
  houses, not the chamber populations.

## The Office value-object + the office rows

⭐ **Offices are rows that cite law** (archive build, D50 — the owner,
2026-12-06: *"offices as law rows"*). Creating an office is a legislative
act, so no code table lists the seats: each office is one document of the
**`office` kind** at `<body>/offices/<key>` — the Compact's at
`/compact/offices/<key>` (shipped in-tree from the platform pack's
`documents/compact/offices/`), a guild's under its own path (the Guild Clerk,
`/guild/moderators/offices/clerk`, the saxonberg pack; paths D10) — naming its display name,
branch, origin, who appoints it, and **`createdBy`** — the provision that
creates or schedules it (`<leaf>/<id>`: the constitution for an elected
seat, the Offices Act's Schedule for an executive one). The law is the
record; the row is what the code reads. ⭐ **An office's identity is its
row's PATH** (paths D10): its key (the path's leaf) is the word a person
types and is unique only within its body, so two bodies' offices may share
a key. `OfficeCatalogue`
(`platform/idea/catalogue/OfficeCatalogue.ts`, a `DocumentCatalogue`) loads
`office` documents under any path and parses a row
into an `Office` (refusing an unknown branch or origin, a malformed
`appointedBy` or a `createdBy` that cites nothing), loads a seat on first
ask and keeps it, and reads the whole kind once for the roster.
`CompactApi.office(key)` / `CompactApi.offices()` are the readers.

`lib/governance/Office.ts` holds the value-object and its two
vocabularies (the "Named value-object / vocabulary / registry" module
category — one module, one concept).

- **`Office`** — an immutable value-object: `path` (its identity), `key` (the leaf),
  `displayName`, `branch`, `origin`, `createdBy`, and **`appointedBy`** — the key of
  the office that seats this one, or `null` for an **elected** seat
  (`isElected()`); and **`electedIn`** — the path of the body whose vote
  seats it (the three Speakers: `/compact/legislature`), or `null` — no
  body's election seats it (the Prime Minister's is not built). A body's
  `seat: { office }` is valid only in that body (floor audit #1, D213).
  ⭐ **A Speaker is a kept seat** (paths D9): the office row stays (the law
  creates it; `office list` prints it), but its holder is read from the
  body's seat — the latest seating in that house's election record — never
  from `office_holders`. `electedIn` is the lock: the registry reads a
  Speaker's holder only from the body its row names.
  Accessors only, no persistence, no Stuff. There is
  **no `cardinality` and no `mustBeFilled`** field — every v1 office is
  singular, and a seat is held or vacant (§ Vacancy).
- **`OfficeBranch`** = `executive | legislative` (+ `OFFICE_BRANCHES`).
  There is **no `judiciary` branch** because there is **no judiciary
  office**: the judge is the **jury pool** — a *selection from a pool*,
  not a seat (courts-slate's *anti-office*). Its rule is account tenure,
  `CompactApi.inJuryPool` ([court.md](./court.md)).
- **`OfficeOrigin`** = `constituted | established | statute` (+
  `OFFICE_ORIGINS`). *Constituted* offices are mandated by the
  constitution (abolished only by amendment); *established* offices were
  stood up at launch as ordinary law (the polity may later charter,
  replace, or abolish them — Art. VIII §3); *statute* offices are created
  by an act of the law pack (the Archivist, by the Archive statute).
  (`established` was `founder-established` until the archive build.)
- **The shipped rows** — the seats below (the Minister of Engineering, S.9, and the Minister of Culture, S.12, beside them), the Compact's own (a private body heads itself; see below):

  | key | displayName | branch | origin | appointedBy | createdBy |
  |---|---|---|---|---|---|
  | `prime-minister` | Prime Minister | executive | constituted | — (elected) | `constitution/IV.3` |
  | `speaker-labor-house` | Speaker of the Labor House | legislative | constituted | — (elected) | `constitution/III.5` |
  | `speaker-capital-house` | Speaker of the Capital House | legislative | constituted | — (elected) | `constitution/III.5` |
  | `speaker-consumer-house` | Speaker of the Consumer House | legislative | constituted | — (elected) | `constitution/III.5` |
  | `central-bank-governor` | Governor of the Central Bank | executive | established | `prime-minister` | `offices-act/S.3` |
  | `minister-of-finance` | Minister of Finance | executive | established | `prime-minister` | `offices-act/S.4` |
  | `minister-of-trade` | Minister of Trade | executive | established | `prime-minister` | `offices-act/S.5` |
  | `registrar-of-corporations` | Registrar of Corporations | executive | established | `prime-minister` | `offices-act/S.6` |
  | `high-constable` | High Constable | executive | established | `prime-minister` | `offices-act/S.7` |
  | `receiver-general` | Receiver-General | executive | established | `prime-minister` | `offices-act/S.8` |
  | `clerk-of-the-courts` | Clerk of the Courts | judicial | constituted | `prime-minister` | `constitution/V.5` |
  | `archivist` | Archivist | executive | statute | `prime-minister` | `constitution/VI.5` ⚠ |
  | `comptroller` | Comptroller (heads the Land Bank) | executive | statute | `prime-minister` | `money-act/1.2` ⚠ until the Offices Act has its line |
  | `sergeant-at-arms` | Sergeant at Arms | legislative | statute | `[speaker-capital-house, speaker-labor-house, speaker-consumer-house]` | `offices-act/S.10` |
  | `surveyor-general` | Surveyor General | executive | established | `prime-minister` | `offices-act/S.11` (DRAFT — paths W11; holds title over `/address`, the locality tree — [address.md](./address.md)) |

  ⭐ **The Minister of Culture** (`minister-of-culture`, executive,
  established, `appointedBy: prime-minister`, `createdBy:
  offices-act/S.12` — culture-language W7): the seat over the canonical
  cultures and the shared vocabulary of expression. Its organization,
  *the Ministry of Culture* (`/compact/executive/organization/culture`,
  appointing authority the office, on the Ministry of Engineering's
  pattern), holds title to `/culture` (the cultures pack's claim, stood up
  by the installer); the office holds the soul committee's group
  (Offices Act 2.7: its deputy committee). Vacant at alpha, so `office`
  lists *vacant · duties with the Prime Minister* and the PM holds both
  pens. See [culture.md § The Ministry of Culture](./culture.md).

  ⭐ **`appointedBy` may be a list** (the standing build, W4 — owner ruling
  R-G1): the Sergeant at Arms is seated by *the Speakers*, any one of whom
  may seat it. Its organization (`/compact/legislature/organization/sergeant-at-arms`)
  heads the three floor deputies and holds the floor's title for the
  legislature; being a legislative seat's, the executive's proprietor
  override does not reach it (`EmploymentLogic.isProprietorOf`).

  ⚠ The Archive statute is not yet written, so the Archivist cites
  the constitutional rule it serves (VI.5, the record in more hands than
  one). The roster's order is derived from the rows: elected seats first,
  the Prime Minister leading, then by key.

  The Governor's branch is **executive** (administering the economy is
  an executive function — Art. V §9 / VIII §4) and it carries **no
  constitutional independence** (that would be a legislative choice,
  unmade); its origin is **established** (ordinary law, Art. VIII §3) — a
  named, accountable holder over the one apparatus that is *live from
  first boot* (the central bank).

A row says what an office IS; who holds it is `office_holders`, never the
row — so a new row (a statute creating an office) never touches a seat.

## Vacancy

A seat is **seated** or **vacant**. What a vacancy means is the seat's
kind:

- ⭐ **`appointedBy` names offices within the same body** (paths D10): a
  key resolves against the row's own `offices/` folder (`<body>/offices/<key>`),
  else the body's house seat of that key (the Guild Clerk's `guild-master` is
  the guild body's kept seat). A body's office can seat nobody into another
  body's office.
- **A vacant appointed seat's duties rest with its appointers** — for
  every executive seat, the Prime Minister. `holdsOffice(player,
  office)` is true for the holder, and, while the seat is vacant, for
  whoever may exercise an office that seats it (the walk stops at a
  seat it has already walked, so `appointedBy` can never cycle). So a vacant
  Governorship still has a hand on `reserve`: the Prime Minister's.
  ⭐ **When none of its appointers can carry them** — every one an elected
  seat standing vacant — **they rest with the Prime Minister** (the
  vacant-office rule; standing R-G1): the Sergeant at Arms is the Prime
  Minister's to seat until a Speaker sits, and then the Speakers' alone.
  ⚠ **The Prime Minister's fallback reaches only offices under
  `/compact`** (Offices Act 2.3; paths D22): a body's office whose
  appointer is vacant waits for its own appointer — the Guild Clerk cannot
  be seated while the Guild Master's seat is empty.
  `OfficeRegistry.appointersNow` is the one read (`dutiesWith` is its first);
  `office assign` asks it, and `office vacate` says whose the duties became.
- **A vacant elected seat has no duties** — one never filled, or one whose
  holder closed their account ([floor.md](./floor.md) § Elections of the
  Speakers). Nobody appoints it; a vacant
  Speaker's seat is simply empty, and `holdsOffice` is false for
  everybody — so nobody certifies that house's counts early or holds them,
  and the Prime Minister cannot stand in. **A house fills its own seat**
  (the floor build, W6): nominations, a closing count, a ranked vote, and
  `CompactApi.seatElected` at its close — see [floor.md](./floor.md)
  § Elections of the Speakers. The Clerk of the Courts attests, and the
  seating never waits on it. Which offices are the legislature's seats,
  its executive and its attester is the legislature's **body** document's
  declaration (`/compact/legislature`, floor.md), not code.

`OfficeRegistry.holderOf` answers `seated` (the holder), `vacant`
(`dutiesWith` — the appointing office's key, or `null` for an elected
seat) or `unknown` (no office row has the key). `officesOf` lists only the
seats a player is **seated** in, never the vacant seats whose duties fall
to them; the roster prints those as vacant.

## The Prime Minister's seat by rule + credential resolution

⭐ **The only rule that names the founder: the founder holds the Prime
Minister's seat** — the founder account's **Compact character**, while no
row seats the office (until an election certifies a holder;
`OfficeRegistry.founderSeatHolder`, private). Every other seat starts
vacant, its duties with the Prime Minister, and is filled by the Prime
Minister with `office assign`. ⛔ The rule seats an OFFICE and puts nobody
on a committee (owner, 2026-11-05: *"no one should 'sit on every
committee' not even the founder"*; the `isCommitteeMember` backstop that
read it the other way was deleted by the wizard-axis cleanup, D18). The
regulated form of an executive override is the warrant
([executive-warrant-slate](../slates/society/executive-warrant-slate.md)).

The founder's account is recognized by **external credential**, resolved
through the Google or Twitch `AccountLink` that names the account
([identity](../../packages/server/src/mud/lib/identity/)):

- `FOUNDER_GOOGLE_EMAIL` and/or `FOUNDER_TWITCH_HANDLE` (env, read at
  `OfficeRegistry.onCreate`). Both normalized lowercased for
  comparison; the Twitch handle matches the Twitch link's lowercased `handle`
  case-insensitively. ⛔ The env values are the **recognizer only** — never
  a label. `founderLabel` was deleted (front-page-sources D9): no email or
  handle is printed by `office list`, a group roster or the front page.
- The account is resolved through the profiles until a lookup finds it;
  its `User` id is kept from then on (a lookup that finds nobody keeps
  nothing, so an account signing in after boot is recognized at the next
  check). Its Compact character is read fresh on every check — a loaded
  body's live account object, else that one `User` row by id — so a
  designation moves the seat with no write (D7). Until the account has
  signed in and has a character, the Prime Minister's seat is vacant.
- ⛔ **There is no `isFounder`** on any surface (the archive build
  deleted it with `requiresFoundingAuthority`): nothing outside the
  registry's private resolution asks whether a character is the founder.

This axis is **orthogonal to** the `streamers` axis and the `isWizard`
code-trust axis ([access.md](./access.md)) — this is governance, not
livestream control or TypeScript-escape capability. If neither env var is
set, `OfficeRegistry` logs one boot warning and the Prime Minister's seat
is vacant until configured (the deploy contract, mirroring absent
`WIZARD_PLAYER_IDS`).

## Sparse-handoff occupancy

`lib/governance/OfficeHolder.ts` is the persistence Document
(`office_holders` collection, `{path, holderId}` — keyed by the office
row's **path**, unique; paths D10 — with a single scalar holder). A seat a
body keeps (a Speaker, the Guild Master) has no row here: it is read from
the body's election record (paths D9). **The sparse contract:
absence of a row = the seat is vacant** (for the Prime Minister's seat,
held by rule — above).

- At founding the store is **empty** — the Prime Minister's seat is held
  by rule and every other seat is vacant. A row appears only on `assign`
  and is deleted on `vacate`.
- ⭐ **Offices seat characters, never accounts** (front-page-sources D7):
  the founder's other characters hold no seat, and changing the founder's
  Compact character moves the Prime Minister's seat with no write.
- `assign(player, office)` upserts the explicit-holder row (replacing any
  prior — auditable). ⭐ Under `/compact` it seats only an account's
  **Compact character**: the rule is read from the **`polity` document**
  at `/compact` (kind `polity`, `holders: compact-character`, citing
  Offices Act 2.2; paths D21) by `CompactLogic`'s one check,
  `seatRefusal` — asked at every seating (an appointment, an election's,
  the harness's) of the nearest polity at or above the seat's path. A seat
  under no such declaration (a guild's office) goes to any character. It
  refuses any other with `office-needs-compact-character`, whose words
  never name which character IS that account's (D10a — the link between an
  account's characters stays closed to other players). `vacate(office)`
  **deletes** the row → the seat is vacant. `vacate` is **office-only**
  (no player arg).
- Whether the act is allowed — who may seat, the two-hands rule — is
  decided in `CompactLogic` before the registry writes (§ The verb).

## The Compact character

⭐ **Every account takes part in the Compact through exactly one of its
characters** (front-page-sources): it shows the account's Make and Fund
(influence.md § Standing levels), casts the account's one vote, and alone
may hold a Compact office. In-fiction offices (a town's, a guild's) are
untouched — any character, by play standing.

- **Stored** as `User.compactPlayerId`, **read** only through
  `User.compactCharacterId()`: the chosen id while it is still one of
  `playerIds`, else the first character, else none. An account that never
  chose has its first; a stale id can never strand one; nothing is
  migrated (D1).
- **Chosen** with no verb of its own (D3b — the owner refused a new verb):
  in the game, `player compact` (`PlayerCompactController`) makes the
  character you are playing the Compact character; at character select,
  `play <id> --compact` (`PlayController`) makes it the Compact character
  and then enters — a refused designation is told and the player stays at
  the roster (already-the-one is no refusal there: it enters). The card's
  *Play as my Compact character* sends that line. Neither names a
  character by words: the giver, or the roster's id. `player show` says
  whether this character is the one, with a line on what that means.
- **The lock** (`CompactApi.designateCompactCharacter`): refused while the
  current Compact character is seated in an APPOINTED office
  (`compact-seated`, naming it) or holds a position on an open floor vote
  (`compact-vote-open` — `VoteApi.holdsOpenPosition`: a held ballot names
  the character whose standing weighs it); an elected seat is
  no lock — the Prime Minister's seat held by rule follows the
  designation. Also `compact-no-account`
  (a guest), `compact-not-yours`, `compact-unchanged`. The write restamps
  the account pointer on every live body of the account (D6).
- **The public face**: `CompactApi.publicFaceOf(playerId)` → `{ name }` —
  the account's Compact character's stored name, and nothing else; the
  featured show's host line reads it.
  ⭐ `CompactApi.publicFaceOfOffice(officeKey)` answers whoever holds a SEAT:
  `{ name, seat, acting?, avatar? }` — the seat's display name and the holder's
  `avatar` (`PersonaMixin`, a media key), or `null` while the seat is
  vacant — the front page's **masthead** is the Prime
  Minister's (client-shell.md § The front door). Neither can carry a
  credential.
- ⚠ **Deferred seams**: no character deletion ships — the act that adds it
  calls the same lock and relies on the first-character fallback; the
  ballot verb compares `CompactApi.compactCharacterOf(...)` with the voter
  before it casts. ⭐ That ballot is a `Ballot` on a `Vote` — the one vote
  substrate ([votes.md](./votes.md)), counted by standing (`HouseCount`);
  the conviction store folded into it (floor W1), and the lock asks
  `VoteApi.holdsOpenPosition`.

## The Api / Logic surface

`OfficeRegistry` (`/platform/idea/registry/OfficeRegistry`, `Idea` + `onCreate`,
manifest-warmed) holds the durable state, mirroring `AccessRegistry` minus
all seeding. The caller surface is **the office face of `CompactApi`**
(`api/compact.ts` — the single meta-institution facade; the standalone
`OfficeApi`/`OfficeLogic` pair was folded into it in the civics build,
with office-flavored method names: `holdsOffice` / `officesOf` /
`officeHolderOf` / `officeRoster` / `seatWords` / `assignOffice` /
`vacateOffice`, plus the Compact-character statics below). The facade forwards to the
hot-reloadable `CompactLogic` singleton (`/platform/idea/api/compact`), which owns
registry resolution + the playerId short-circuit + the fail-closed
policy. The Registry's methods carry `@CallSecurity` admitting the logic
singleton (`FromTemplate('/platform/idea/api/compact')`) and the Api module (the
narrow-entry pattern — one state home, one calling surface, one
structurally-enforced path). (The Jul-2026 sweep briefly collapsed the
Api↔Logic tier and it was reverted — the split is the hot-reload
boundary; the fold moved the office surface BETWEEN facades, it did not
collapse the tier.)

- **Public (ungated) reads** — `holderOf` / `holdsOffice` / `officesOf` /
  `roster` / `seatWords` (a seat in words: *the Archivist (Wren)*, *the
  Archivist (vacant — duties with the Prime Minister)*, *the Speaker of
  the Capital House (vacant)*). The roster (offices, branch, origin,
  current holder or vacancy) is **publicly readable** — governance is
  transparent by constitutional design (Art. VII).
- **The elected seating** — `CompactApi.seatElected(bodyPath, houseKey,
  playerId, electedBy, seatTitle, seatName)` (the floor build, D27, D86;
  reshaped by paths D9), gated to `FloorLogic`: every body seat is the
  body's own, kept by its election's record, which the floor writes once
  this answers. It asks the polity check over the body's path
  (`seatRefusal`), then announces through the one emitter of
  `Events.OfficeChanged` — for every body's seat, the guild's included —
  worded by `office-ticker-elected` (*The Capital House elected Wren as its
  Speaker.* — `electedBy` names the body, `seatTitle` the seat's word).
- **Gated mutations** — `CompactApi.assignOffice` / `vacateOffice` carry
  string-keyed `FromModule` narrow entries for
  `OfficeAssignController` / `OfficeVacateController` (string-keyed to
  avoid a static-import cycle). The **authority** is decided in
  `CompactLogic`, of the acting character read from execution context
  (§ The verb) — not by a validator, and not by the registry, whose
  `assign` / `vacate` only write.

Gated checks derive the acting principal from execution context
(`context.commandGiver`), never a caller-supplied parameter — the
**appointer** is never a parameter; only the resolved **appointee**
playerId is.

**No-registry test path fails CLOSED.** Unlike `AccessApi.can`/`isWizard`
(which fail *open* because the dispatcher already pre-gated the
resolver), governance has no dispatcher-side pre-gate to lean on: a
missing Registry means "we cannot prove this player holds office", so
`holdsOffice` returns `false`, `officesOf`/`roster` return `[]`,
`holderOf` returns `unknown`, and the mutations no-op.

## The verb

The `office` verb (the `governance` command category — controllers
`OfficeListController` / `OfficeAssignController` /
`OfficeVacateController` in `platform/idea/cmd/governance/`, the view in
the platform pack's `cmd/governance/office.yaml`), afforded
**universally** on `CitizenMixin` (`lib/governance/Citizen.ts` — every
played body, a citizen of the Compact; moved off `Persona` with `court`,
`committee`, `mod`, `conduct` and `government`, 2026-12-04; the floor's
`bill`, `chamber` and `election` sit beside it):

- `office list` (and bare `office`) — the **public** roster (any player).
  `--in <body>` reads another body's roll (`<body>/offices/*` and its kept
  seats): its path, or the last part of it when that names one body
  (`office list --in moderators`); `--in` resolves among `body` and
  `polity` documents, so the Compact is named by its polity. Without it,
  the Compact's. `office assign alice clerk --in moderators` seats a
  guild office; `assign` checks that the actor holds an appointing office
  or seat **of that body**.
  Each line reads `<Office> [<branch>/<origin>] — <holder>`, where the
  holder is the seated character's name, `vacant` for an elected seat, or
  `vacant · duties with the Prime Minister` for an appointed one.
- `office assign <player> <office>` / `office vacate <office>` — the
  mutating subcommands. `CompactLogic` decides each, of the acting
  character, in this order:

  | refusal | when |
  |---|---|
  | `no-such-name` | the office is not an authored one |
  | `office-elected` | the seat is elected: nobody appoints to it or empties it this way |
  | `office-not-appointer` | the actor may not exercise the office that seats it (today, anyone but the Prime Minister) |
  | `office-two-hands` | `assign` only: seating the Prime Minister as the Archivist — the archive key is split between the two seats (constitution Art. VI.5) |
  | `office-needs-compact-character` | `assign` only: the target is not its account's Compact character |
  | `office-already-vacant` | `vacate` only: nobody holds the seat |

  Each refusal is a reason row worded at emit. A non-appointer sees the
  verb and the roster; only the acts are refused.

⭐ **An office changing hands is announced.** A real change (an `assign`
that seats somebody new, or a `vacate`) emits `Events.OfficeChanged` with
a line worded from its reason row — *The Prime Minister appointed Wren as
Archivist.* (`office-ticker-appointed`) or *The Archivist's seat is
vacant.* (`office-ticker-vacant`). `BroadcastFeed` sends it to every
livestream overlay as a `stream-event` of kind `office`, exactly as a
court verdict travels; it goes to no game client, room, channel or the
press feed, and is never stored. Only the appointment acts announce; the
test harness's seats announce nothing.

Per-subcommand validators remain a first-class command-engine feature
(`subcommands.<name>.validators`, see
[command-routing.md](./command-routing.md) /
[command-spec.md](./command-spec.md)); `office` no longer uses one — the
`requiresFoundingAuthority` validator it introduced was deleted by the
archive build, since who may seat a seat is now a property of the seat.

## The one wired consumer: the Governor controls the central bank

The central bank's only control surface is the existing `reserve` verb
(`reserve mint <amount>` — the money faucet; `reserve supply` — the
audit). It was gated on `requiresWizard` (the **code-trust** axis — the
wrong axis: minting money is a monetary-authority act, not a
code-authoring one; `CentralBank.ts` / [banking.md](./banking.md) noted
its governance was left unbuilt). It is now re-gated to **holding the
`central-bank-governor` office** via the `requiresGovernor` validator
(`CompactApi.holdsOffice(giver, 'central-bank-governor')`). The Governor —
or, while the seat is vacant, the Prime Minister — controls the mint; a
wizard who is not the Governor can no longer mint. This is the office
substrate's first real consumer, the proof it works. Only `reserve`
moves; `house` (venue-owner) authority is a separate concern, untouched.

## Seat-held title (content-packs wave 3)

A seat can hold real property — not as a group it sits in, but through
the **organization** the office heads. `ParcelOwner` has an
`organization` kind (`{ kind: 'organization', templatePath }`,
[parcel.md](./parcel.md)); the platform pack's manifest claims its
roots (`/obj`, `/cmd`, `/domain`, `/compact`, `/studio`, `/home`,
`/platform`, `/blueprints`) for `/compact/executive/organization/prime-minister`, the Office of the
Prime Minister. The title admits the organization's **staff** (every
non-exited position holder, `EmploymentApi.holdsPosition`) and its
**appointing authority** — the PM's seat, `CompactApi.holdsOffice`
(`EmploymentApi.holdsAuthority`). So the Prime Minister holds the
platform from day one with no group membership and no stored grant: when
the seat changes hands (an election certifying a holder) the platform
moves with it, and the previous holder loses it in the same act. The
executive must be **resident** for any of this to resolve — it is a
`boot:` entry of the platform pack; an organization-held title whose
organization is not up admits nobody (one diagnostic, fail closed).

The soul committee's group (`soul`, holding `/expression`) is held by
the **Minister of Culture's office** (`holder: { office:
minister-of-culture }` in the platform manifest; it was the PM's until
culture-language W7): the seat appoints its members; nobody self-enrolls.
With the seat vacant the Prime Minister acts. ⚠ A group-held path admits
only members — the PM does not write `/expression` directly, but adds
members (itself included) through the holder's pen.

### ⭐ What else the seat confers: reading the whole realm

The Prime Minister may type `world:` in any command — the query that
reads every object the realm has ever made, which is refused for
everybody else on every surface (see
[mql.md](./mql.md) § *The registry-read grant*). It is the only
person-shaped exemption in that design, and it has three properties
worth stating because each was a deliberate choice:

- **Derived, never stored.** `CompactApi.readWorldAs` asks
  `holdsOffice` at the moment the query is refused, so the ability
  arrives with a handoff and leaves with it, in the same act, with no
  restart and no grant to revoke.
- ⭐⭐ **The executive decides, in one method.** `readWorldAs` is the
  whole of the rule: it answers *may this person read the world*, and
  on a yes it — and only it — plants the grant in the execution
  environment the query runs in. Today the answer is the seat. When
  the executive wants to carve it up (a standing group, a per-shape
  allowance, a delegate who may scan but not act) it is carved up
  there; the query engine reads one ambient fact and knows nothing
  about offices.
- **Told what it cost.** The answer carries a `registry-scan` note —
  how many objects were read, and whether any index answered. A grant
  to read the whole realm is only defensible if the holder can see the
  price of what they just typed.
- **Typed queries only.** There are **no standing `world:`
  subscriptions** for anybody, the seat included: a subscription
  re-runs on every change and there is nobody to tell.

⚠ It is asked at most once per dispatch, and only when a query is
actually refused — an ordinary command pays nothing for the lookup.

## House rules — the holder's law, read by code (sanitation review R1, 2026-12-23)

A holder's house rules (house-rules-act: a `law` document at `<extent>/law/`,
`process: proprietary`) are public law that no office enforces — a provision
whose `enforcement: norm` is an expectation, never a refusal or a crime. The
sanitation review made one such provision READ: a typed `norm:` clause (what
a place is to be left in, whether staff wash), which the commons beats and a
keeper's shift are judged against. It is the holder's to write and change,
within its extent only. See [app-settings.md § House
rules](./app-settings.md#house-rules-are-read-too--the-norm-clause-sanitation-review-r1-2026-12-23)
and [sanitation.md](./sanitation.md).

## Deferred

- The **filling workflow** for the executive (investiture-by-bill,
  constructive no-confidence, the Prime Minister's election) — the
  democratic process by which the constitution says offices are *really*
  filled. The Speakers' elections shipped with the floor build
  ([floor.md](./floor.md)).
- **Sortition, panels, and any judiciary office** — a jury is a
  selection from a pool, not a seat (courts-slate); the pool itself is
  account tenure today ([court.md](./court.md)).
- **Multi-seat bodies** (committees, boards) and any `body` cardinality.
- **Authority consumption beyond the Governor** — the PM owning
  `archwizards` (the obvious next follow-on, the seat
  [access.md](./access.md) deferred). A Speaker's acts on the floor
  (`chamber certify|hold|release`) ask `holdsOffice` since the floor build,
  and the Speaker of the Capital House holds the pen over
  `/compact/legislature/capital` through the organization
  `/compact/legislature/organization/capital-house`, whose appointing
  authority is the elected seat — so the pen follows the election with no
  write, and the executive's override does not reach it (floor D84, D85;
  [access.md](./access.md) § The house's pen). The Labor and Consumer
  Speakers have no room or pen yet.
- **Terms / tenure / term-limits** (the chambers shipped as the three
  stocks' rolls — [floor.md](./floor.md)), and a
  *generic* "requires office X" validator. ⚠ **The condition this
  deferral named has been met**: the economic bootstrap shipped the
  second office-gated verb, and with it a second hand-written twin
  (`requiresFinanceMinister` beside `requiresGovernor`). ⚠ **The third
  copy has now shipped** — `requiresPrimeMinister`, gating `config`
  (wizard-axis cleanup, 2026-11-05) — so the signal is met; what stops it today is that a view's
  `validators:` entry is a bare path with nowhere to put the office key,
  so the parameterized form needs a schema change, not just a factory.


## ⚠ Open: `office assign` cannot find an online player

Reported 2026-08-02, not yet diagnosed.

`office assign <player> <office>` answers **"No such player."** for a
character that is demonstrably online in a second live session.
Reproduced with a randomized handle and with a plain one (`grover`), so
it is not name tokenization. The subcommand's `target` arg is
`type: object`, then `scope: "online"` (the seed retired with naming-overhaul B3b; `["~peers", "~contacts"]` now).

If it reproduces outside the e2e harness, the consequence is large: this
is governance's **only** handoff verb, so no executive seat can ever be
filled and every one is permanently vacant, its duties with the Prime
Minister.
Everything downstream of `holdsOffice` — `requiresGovernor`, the civics
roster, the whole seats-as-positions story — would be describing a
handoff that cannot happen.

⚠⚠ **Reproduced over the raw WebSocket, 2026-09-08** — so it is not the
e2e harness. `world-scan.wire.test.ts` step 14 moves the
`prime-minister` seat to a throwaway character to prove the world-read
ability **arrives and leaves with the office**; `office assign` answers
*"No such player."* against a session that is connected and in the room,
so the step logs `SEAT HANDOFF UNAVAILABLE` and returns rather than
failing. The both-directions property therefore rests on unit tests
(`world-seat-query.test.ts`, `holdsOffice` stubbed both ways) and has
never been observed end to end. ⭐ **This is now the highest-value thing
to fix in governance**: two builds have had to route around it.

⚠⚠ **It is not governance's alone (2026-10-10, the climate drive).**
`dm <name>` against a second connected session is refused the same
way — `controller-rejected: insufficient`, zero candidates from the
`online` scope — by the target's display name as well as the handle.
`dm`, `contacts` and `wizard` all bound through `scope: "online"` (retired since — they scope to relations),
so direct messages to another player do not work over the wire. The
climate drive routes its comms check through a channel post instead.

**Live consequence today.** The e2e suite needs the
`central-bank-governor` seat to exercise `reserve issue`, cannot obtain
it, and therefore runs as the **Prime Minister** instead (the deploy
credential's account) — who carries every vacant executive seat's
duties at once. That is a blunter instrument than the design intends and
is flagged at `e2e/tests/helpers.ts`; the intended shape (seat one
ordinary character in one office) returns as soon as this is fixed.

## Three more seats (economic bootstrap, 2026-09)

`Office` gains `minister-of-finance` (appropriates from the treasury —
`treasury appropriate`; `requiresFinanceMinister`), `minister-of-trade`
(the organization `/compact/executive/organization/trade` holds every `/trade/<x>` and `/stuff*`
extent — the trade groups are gone) and `registrar-of-corporations` (owns
each corpo's `<key>-committee` group; the committee appoints the corpo's
business). The Governor of the Reserve sets `reserve.*` and the capital
controls (`reserve set`); the Minister of Finance sets the fisc's dials —
the taxes, the levies, the Arrival Note's principal, the opening advance
(`treasury set`); each a deed on the officer's chronicle, each refusing the
other's keys (app-settings.md § The tiers). The Prime Minister holds
`config` — every Tier B dial (`requiresPrimeMinister`).
Committees are title holders, players only — `lint:committees-are-players`
holds the count at zero. See [credit.md](./credit.md).

## The High Constable (moderation go-live, 2026-11)

The ninth office, `high-constable` (`executive`, `established`, appointed
by the Prime Minister; while vacant, its duties are the Prime
Minister's). It is the appointing
authority of the Constabulary (`/compact/executive/organization/constabulary`, `realm: ooc`), whose
head chair is held **ex officio** by the office holder and whose `constable`
chairs it fills with `house appoint`. Both chairs carry a moderation grant.
The office does not judge: a sentence (permanent, account, network) is a
jury's — the jury pool (`CompactApi.inJuryPool`). See [moderation.md](./moderation.md) and
[employment.md](./employment.md) § The moderation grant.

## Offices, not the founder (hiring review, 2026-12; archive, 2026-12)

⛔ The owner (2026-12-02): *"generally things should only check real
offices and institutions … besides seating those offices nothing should
be looking at whether someone is founder or not."* The hiring review made
every authority ask an office or the pool; the archive build finished
the job, so that **one rule** names the founder — the founder holds the
Prime Minister's seat — and `isFounder` and `requiresFoundingAuthority`
are gone.

⭐ **The Compact's offices are its own** (owner, 2026-12-06; archive D52).
A private body heads itself, and its head is never a Compact office. The
hiring review had made the Moderators' Guild and Bobalu Smallberries
Productions answer to two Compact seats (`guild-master`, `show-owner`),
which put a vacant private head's duties on the Prime Minister. Both seats
are gone:

- **The Moderators' Guild** elects its Guild Master (its charter). Until
  that first election (not built; dues come with it) its **caretaker is
  the Clerk of the Courts**, as the Clerk is caretaker for the courts: its
  appointing authority is `{kind: office, office: clerk-of-the-courts}`, so
  the Clerk reviews applications (`hiring: reviewed`), and while the
  Clerk's seat is vacant the Prime Minister carries its duties — the
  authority's chain, not a founder rule.
- **Pantera's Box Studios** is headed by a committee, the group that holds title
  to its row (employment.md § the appointing authority).

The **Clerk of the Courts** (constitution V.5) is the courts' officer: it
keeps the record and attests, and decides nothing. Its branch is
**judicial** — the one office there, since the judge is not an office
(below). The constitution has the Prime Minister nominate and the three
chambers confirm; until the chambers sit, the Prime Minister seats it.

The **judge is not an office** (the owner rejected a `magistrate` seat
at the same review; the `judicial` branch holds only the Clerk): it is the **jury pool**
(courts-slate; Compact Art. VI) — the anti-office, a panel drawn when a
case needs one. `CompactApi.inJuryPool(subject)` is the one question,
and its rule is **account tenure** (the Court Act, Schedule S.1): with
`court.juryTenure` unset, an account is in the pool when it is as old as
the oldest account; set to `N` (a Tier B setting the Prime Minister sets
with `config`, a whole number ≥ 0), when it is at least `N` days old
([court.md](./court.md)). Only a jury enters a sentence (permanent, an
account or network ban); every seat's act is a hold (moderation.md).

**Who asks it** (2026-12): moderation's `mayJudge` (may this act be a
sentence), and — the second asker — **the court** ([court.md](./court.md)):
`CourtLogic.decide` (only the pool decides a case), the reader projection
(the pool always reads the accused's name and private evidence), the
contest's jury notice (each connected body in the pool is told, and at entry
the entering body is asked), and `VoteLogic.onAir` / the broadcast feed (an
advisory jury's poll rides only the overlay of a host in the pool). None
asks *is this the founder*.

These replaced hiring's `founder` appointing-authority kind (D13), which
named the founder by credential with no handover — the one thing an
office exists to prevent.

## The Archivist (archive, 2026-12)

The twelfth office, `archivist` (`executive`, `statute` — created by the
Archive statute, constitution Art. VI.5 — appointed by the Prime
Minister). The Archivist keeps custody of the archive's copies and holds
one of the two shares of its key; the Prime Minister holds the other. The
Archivist runs drills and **never restores**. Two consequences in this
substrate:

- **Two hands.** The Prime Minister may not also hold the Archivist's
  seat (`office-two-hands`): the key is split so no one opens, restores
  or erases the record alone. While the seat is vacant its duties — and
  so its share — rest with the Prime Minister, and `archive` says so.
- **The share follows the seat.** `/ops/archive/share-archivist` is
  titled to the organization `/compact/executive/organization/archive` ("the Archive"), whose
  appointing authority is the Archivist's office, so appointing an
  Archivist moves the title with no write ([access.md](./access.md)
  § `/ops`).

See [archive.md](./archive.md).

## History

- The build first enforced the founder gate on `assign`/`vacate`
  *inside* `OfficeController` (`OfficeApi.isFounder(commandGiver)`),
  because the command schema scoped `validators:` to the verb level —
  and a verb-level gate would have blocked the public roster. Review
  reframed this on two axes: (1) authority is an **office** concern, so
  `isFounder` should never be a per-verb gate — it is a pure internal
  predicate plus the single meta governance-root gate above the office
  system; (2) the schema limitation that forced the in-controller check
  was the signal to add **per-subcommand validators** to the command
  engine. The gate became the `requiresFoundingAuthority` subcommand
  validator, and the engine gained `subcommands.<name>.validators`
  (`feat(command): per-subcommand validators` +
  `refactor(governance): gate office assign/vacate via subcommand
  validator`).
- **The archive build (2026-12)** removed every founder default. Offices
  gained `appointedBy`; a vacant executive seat's duties rest with the
  Prime Minister and a vacant elected seat has none; the founder holds
  the Prime Minister's seat by one rule; `office assign`/`vacate` are
  decided in `CompactLogic` (`requiresFoundingAuthority` and `isFounder`
  deleted); `founder-established` became `established`; the Archivist
  arrived as the first `statute` office; an office changing hands goes to
  the livestream ticker; the jury pool became account tenure. See
  [archive.md](./archive.md) and the archive plan.
- **Offices became rows that cite law (archive build, review, 2026-12-06).**
  The authored `OFFICE_APPARATUS` constant and `Office.byKey` were retired:
  each office is an `office` row at `/compact/offices/<key>` citing the
  provision that creates it, read by `OfficeCatalogue`. The installer and the
  lints learned one rule for it: a directory named for any in-tree kind
  (`cmd`, `ops`, `offices`) holds documents wherever it sits, unless its
  parent is `idea`.
- **The standing build (2026-12, `86db7d5e61..5aa4de33a3`, MR !890)** — W4:
  `appointedBy` may be a list; `OfficeRegistry.appointersNow` and the
  vacant-office residual (every appointer an empty elected seat → the
  Prime Minister); the Sergeant at Arms (Offices Act S.10), seated by the
  Speakers, heading three floor deputies and holding the floor's title.
- **The paths build (2026-12, `caf50648df..cf9ad4621c`, MR !905)** — W6:
  `office_holders` keys on the office row's path; `OfficeCatalogue` reads
  offices under any body (`<body>/offices/<key>`), `office … --in <body>`,
  `appointedBy` resolved within the body; the Speakers became kept seats
  read from the body's election record (`BodySeat` one shape, always kept;
  `seatElected` takes the body and house); the one-Compact-character rule
  moved into the `polity` document at `/compact`, asked once per seating;
  the Prime Minister's vacancy fallback reaches only `/compact`; the
  saxonberg pack's Guild Clerk (charter 1.8, DRAFT) is the first non-Compact
  office. W6b: the Office of the Prime Minister's row moved to
  `/compact/executive/organization/prime-minister` (`/compact/executive`
  is now a plain folder) and the six executive organizations to
  `/compact/executive/organization/<name>`; W11 added the Surveyor General.
