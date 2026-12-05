# Governance — the Office substrate

> ⭐⭐⭐ **Law points at OFFICES → offices own COMMITTEES → committees hold
> permissions → members are appointed by whoever holds the owning seat.**
> Offices are heads — one accountable holder the law can name,
> founder-default. Committees are hands — managed groups doing work,
> holding operational permissions. The law never points at a committee;
> permissions never accumulate on an office (a permission-holding office
> is a bottleneck *and* a prize). The bridge: **a managed group's owner
> can be an office**, resolved through `holdsOffice` on read (absence =
> founder default) — never a stamped player id. A seat changes hands and
> every committee follows, with no re-parenting (graduated from the
> content-packs slate, 2026-09).

The first substrate of the polity's structure: the **seats of
government**. An office is a *named seat with a single holder* —
apparatus-defined, authored in code, and the founder's by default until
handed off. This build models the apparatus, makes the founder the
default holder of every office (so nothing runs ownerless), lets the
founder hand a seat to another player, exposes occupancy checks + a
public roster, and wires the substrate's **first authority consumer**:
the Governor of the Central Bank controls the bank's `reserve` lever.

It does **not** build the democratic filling process (investiture,
elections, no-confidence, sortition) — that is the deferred governance
machinery. Seeded by the [cooperative slate](../slates/society/cooperative-slate.md)
and grounded in the [draft constitution](../compact/governance/draft-constitution.md)
(Art. IV legislature + House names, Art. V executive / Prime Minister +
§9 administration, Art. VIII economy-is-ordinary-law, Art. XI founding
transition).

## Apparatus vs group vs chamber

Three population-shaped concepts, deliberately distinct:

- **Office** (this subsystem) — a named single-holder seat with a
  branch and an origin, **authored in code**. Not user-minted.
- **Group** ([grouping.md](./grouping.md)) — an ad-hoc, user-minted
  collection of players with roles. Any player creates one. The office
  substrate is deliberately *not* a `Group`: an office carries a branch,
  an origin, a single-holder-with-founder-default model, and
  apparatus-defined identity the group model lacks.
- **Position** ([employment.md](./employment.md)) — a slot on an
  **organization's** chart, filled by whoever holds the organization's
  appointing authority. ⭐ **The line between an Office and ordinary staff
  is whether a constitutional document points at the position.** A
  government *seat* is a `Government.seats` entry pointing at
  `(organization, positionKey)` ([civics.md](./civics.md)); an Office is
  named in `OFFICE_APPARATUS`; **personal staff is a position nobody
  points at** — a Communications Director serves at pleasure and is
  prescribed by nothing, so it is never minted as an Office. Same
  substrate throughout; the pointer is the law.
- **Chamber** ([influence.md](./influence.md)) — a population that
  *falls out of* influence (the Labor / Capital / Consumer Houses),
  never "filled". This build models only the Speaker **seats** of those
  houses, not the chamber populations.

## The Office value-object + the apparatus

`lib/governance/Office.ts` holds the value-object, its two vocabularies,
and the authored apparatus constant (the "Named value-object /
vocabulary / registry" module category — one module, one concept).

- **`Office`** — an immutable value-object: `key` (stable slug),
  `displayName`, `branch`, `origin`. Accessors only, no persistence, no
  Stuff. There is **no `cardinality` and no `mustBeFilled`** field —
  every v1 office is singular, and a vacated seat reverts to the founder
  (there is no genuine empty state, so no vacancy machinery).
- **`OfficeBranch`** = `executive | legislative` (+ `OFFICE_BRANCHES`).
  There is **no `judiciary` branch** because there is **no judiciary
  office**: the judge is the **jury pool** — a *selection from a pool*,
  drawn by lot at the moment of need, not a seat (courts-slate's
  *anti-office*). That machinery is deferred to the Courts build; until
  it lands the pool is its **founding pool of one**, the founder
  (`CompactApi.inJuryPool` — § Offices, not the founder).
- **`OfficeOrigin`** = `constituted | founder-established` (+
  `OFFICE_ORIGINS`). *Constituted* offices are mandated by the
  constitution (abolished only by amendment); *founder-established*
  offices are stood up by the founder's pool-of-one power and are
  ordinary law (the polity may later charter, replace, or abolish them
  — Art. VIII §3).
- **`OFFICE_APPARATUS`** — the twelve authored seats:

  | key | displayName | branch | origin |
  |---|---|---|---|
  | `prime-minister` | Prime Minister | executive | constituted |
  | `speaker-producer-house` | Speaker of the Producer House | legislative | constituted |
  | `speaker-capital-house` | Speaker of the Capital House | legislative | constituted |
  | `speaker-consumer-house` | Speaker of the Consumer House | legislative | constituted |
  | `central-bank-governor` | Governor of the Central Bank | executive | founder-established |
  | `minister-of-finance` | Minister of Finance | executive | founder-established |
  | `minister-of-trade` | Minister of Trade | executive | founder-established |
  | `registrar-of-corporations` | Registrar of Corporations | executive | founder-established |
  | `high-constable` | High Constable | executive | founder-established |
  | `guild-master` | Guild Master of the Moderators' Guild | executive | founder-established |
  | `archivist` | Archivist | executive | founder-established |
  | `show-owner` | Owner of Bobalu Smallberries Productions | executive | founder-established |

  The Governor's branch is **executive** (administering the economy is
  an executive function — Art. V §9 / VIII §4) and it carries **no
  constitutional independence** (that would be a legislative choice,
  unmade); its origin is **founder-established** (ordinary law, Art. VIII
  §3) — the founder stands up a named, accountable holder over the one
  apparatus that is *live from first boot* (the central bank).

The apparatus is an authored code constant — there is no definitions
collection or YAML, and "re-seeding never clobbers occupants" is trivial
because there is nothing to seed.

## The founder default + credential resolution

The founder is the **computed default holder of every office** — the
Art. XI pool-of-one — so nothing (least of all the live-from-boot money
system) runs ownerless. ⛔ **It seats OFFICES, and seats the founder on no
committee** (owner, 2026-11-05: *"no one should 'sit on every committee'
not even the founder"*; the `isCommitteeMember` backstop that read it the
other way was deleted by the wizard-axis cleanup, D18). The regulated
form of an executive override is the warrant
([executive-warrant-slate](../slates/society/executive-warrant-slate.md)) —
and the default holds with **no dependency on the founder having
logged in**. The founder is marked by **external credential**, resolved
through the `User` ↔ `GoogleProfile`/`TwitchProfile` link
([identity](../../packages/server/src/mud/lib/identity/)):

- `FOUNDER_GOOGLE_EMAIL` and/or `FOUNDER_TWITCH_HANDLE` (env, read at
  `OfficeRegistry.onCreate`). Both normalized lowercased for
  comparison; the Twitch handle matches the lowercased `TwitchProfile.login`
  case-insensitively. ⛔ The env values are the **recognizer only** — never
  a label. `founderLabel` was deleted (front-page-sources D9): no email or
  handle is printed by `office list`, a group roster or the front page.
- `isFounder(player)` resolves the player's Avatar → playerId → owning
  `User` (`User.find({ playerIds })`) → its `GoogleProfile.email` /
  `TwitchProfile.login`, true iff either matches. Resolved **per-check**
  (no cache) so a founder logging in *after* boot is recognized
  immediately. Returns **false until the founder has logged in** (no
  matching `User` yet) — appointment is simply inert until then, which
  is correct.
- The **default seats' holder** (the founder account's Compact character)
  resolves the founder's `User` through the profiles ONCE: the first lookup
  that finds it keeps its id (one that finds nobody keeps nothing). Each
  check then reads the designation fresh — a loaded body's live account
  object, else that one `User` row by id — so a designation still moves
  every default seat with no write (D7).

This axis is **orthogonal to** the `streamers` axis and the `isWizard`
code-trust axis ([access.md](./access.md)) — this is governance
root-power, not livestream control or TypeScript-escape capability. If
neither env var is set, `OfficeRegistry` logs one boot warning and
`isFounder` is always false (the deploy contract, mirroring absent
`WIZARD_PLAYER_IDS`).

## Sparse-handoff occupancy

`lib/governance/OfficeHolder.ts` is the persistence Document
(`office_holders` collection, `{officeKey, holderId}`, the `Group`
Document precedent with a single scalar holder). **The sparse contract:
absence of a row = the founder default holds the seat.**

- At founding the store is **empty** — every office resolves to the
  founder. A row appears only on `assign` and is deleted on `vacate`.
- `holderOf(office)` = the explicit holder if a row is stored, else the
  founder default — whose `holderPlayerId` is **the founder account's
  Compact character** (credential → profile → `User` →
  `compactCharacterId()`, `OfficeRegistry.founderSeatHolder`), or `null`
  when the founder has never signed in or has no character.
- `holdsOffice(player, office)` = explicit-holder match, OR (no explicit
  row AND `player` IS that character). ⭐ **Offices seat characters, never
  accounts** (front-page-sources D7): the founder's other characters hold
  no default seat, and changing the founder's Compact character moves every
  default seat with no write. Founding AUTHORITY (`isFounder`,
  `requiresFoundingAuthority`) stays the account's — any of the founder's
  characters may hand a seat off (D8).
- `office list` prints a default seat as `<name> (by default — the
  founder)`, or `the founder` alone when there is no character.
- `assign(player, office)` upserts the explicit-holder row (replacing any
  prior — auditable). ⭐ It seats only an account's **Compact character**:
  `CompactLogic`'s assign path (the verb and its `@TestOnly` twin alike)
  refuses any other with `office-needs-compact-character`, whose words
  never name which character IS that account's (D10a — the link between an
  account's characters stays closed to other players). `vacate(office)` **deletes** the row → the seat
  reverts to the founder default. `vacate` is **office-only** (no player
  arg): a singular seat reverts to the founder, there is no empty state.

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
  current Compact character is the EXPLICIT holder of an office
  (`compact-seated`, naming it) or holds any conviction position
  (`compact-vote-open` — a held stake is an open vote); the founder
  DEFAULT is no lock, it follows the designation. Also `compact-no-account`
  (a guest), `compact-not-yours`, `compact-unchanged`. The write restamps
  the account pointer on every live body of the account (D6).
- **The public face**: `CompactApi.publicFaceOf(playerId)` → `{ name }` —
  the account's Compact character's stored name, and nothing else; the
  show tile's host line reads it.
  ⭐ `CompactApi.publicFaceOfOffice(officeKey)` answers whoever holds a SEAT:
  `{ name, seat, acting?, avatar? }` — the seat's display name, `acting`
  while it rests on the founder default, and the holder's `avatar`
  (`PersonaMixin`, a media key) — the front page's **masthead** is the Prime
  Minister's (client-shell.md § The front door). Neither can carry a
  credential.
- ⚠ **Deferred seams**: no character deletion ships — the act that adds it
  calls the same lock and relies on the first-character fallback; the
  ballot verb compares `CompactApi.compactCharacterOf(...)` with the voter
  before it casts. ⭐ That ballot is a `Ballot` on a `Vote` — the one vote
  substrate ([votes.md](./votes.md)), whose weighted, continuous counting
  rule is where `ConvictionApi.hold` folds in.

## The Api / Logic surface

`OfficeRegistry` (`/platform/idea/OfficeRegistry`, `Idea` + `onCreate`,
manifest-warmed) holds the durable state, mirroring `AccessRegistry` minus
all seeding. The caller surface is **the office face of `CompactApi`**
(`api/compact.ts` — the single meta-institution facade; the standalone
`OfficeApi`/`OfficeLogic` pair was folded into it in the civics build,
with office-flavored method names: `holdsOffice` / `officesOf` /
`isFounder` / `officeHolderOf` / `officeRoster` / `assignOffice` /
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
  `isFounder` / `roster`. The roster (offices, branch,
  origin, current holder) is **publicly readable** — governance is
  transparent by constitutional design (Art. VII).
- **Gated mutations** — `assign` / `vacate` carry the string-keyed
  `FromModule('/platform/idea/cmd/governance/OfficeController')` narrow-entry
  (string-keyed to avoid a static-import cycle — the
  `AccessApi.setWizardMembership`/`wizard grant` precedent). The
  **authority** is the `requiresFoundingAuthority` subcommand-level
  validator's job (see "The verb" below), not re-checked at the Api (the
  controller-gate + validator-authority split, the `wizard grant`/`revoke`
  contract).

Gated checks derive the acting principal from execution context
(`context.commandGiver`), never a caller-supplied parameter — the
**appointer** is never a parameter; only the resolved **appointee**
playerId is.

**No-registry test path fails CLOSED.** Unlike `AccessApi.can`/`isWizard`
(which fail *open* because the dispatcher already pre-gated the
resolver), governance has no dispatcher-side pre-gate to lean on: a
missing Registry means "we cannot prove this player holds office / is the
founder", so `holdsOffice`/`isFounder` return `false`, `officesOf`/`roster`
return `[]`, `holderOf` returns `unknown`, and the mutations no-op.

## The verb

The `office` verb (the new `governance` command category —
controller in `platform/idea/cmd/governance/`, YAML in `cmd/governance/`),
afforded **universally** on `lib/character/Persona.ts` (every Avatar; the
`group`-verb precedent — NOT the operator-only `AuthorMixin`, which would
hide the public roster from non-authors):

- `office list` — the **public** roster (any player).
- `office assign <player> <office>` / `office vacate <office>` — the
  mutating subcommands, each carrying the **`requiresFoundingAuthority`
  subcommand-level validator**. A non-founder sees the verb and the roster
  but is denied `assign`/`vacate`; the bare/`list` roster stays public
  because the gate sits on the *subcommand*, not the verb.

  `requiresFoundingAuthority` is the **single meta-level governance-root
  gate**, deliberately *not* a per-feature "is the founder" role check.
  Normal in-world authority flows through *offices* (the `reserve` →
  `requiresGovernor` / `holdsOffice` pattern below), and the founder
  exercises that authority by *holding the seats by default* — never by a
  parallel founder check sprinkled on verbs. The one power that sits
  *above* the office system is the power to constitute the government
  itself — to seat and unseat officeholders — which at founding is the
  founder's pool-of-one authority (Art. XI). That, and only that, is what
  this validator guards; its `preload` reads `CompactApi.isFounder(
  context.commandGiver)`, the actor derived from execution context (the
  `gated-api-actor-from-context` rule).

  Per-subcommand validators are a first-class command-engine feature: a
  `subcommands.<name>.validators` list fires after the verb-level
  validators and before field validators, only when that subcommand is
  invoked (see [command-routing.md](./command-routing.md) /
  [command-spec.md](./command-spec.md)). This is what lets one subcommand
  carry an authority gate the verb's public subcommands don't — added with
  this build, with `office assign`/`vacate` its first consumer.

## The one wired consumer: the Governor controls the central bank

The central bank's only control surface is the existing `reserve` verb
(`reserve mint <amount>` — the money faucet; `reserve supply` — the
audit). It was gated on `requiresWizard` (the **code-trust** axis — the
wrong axis: minting money is a monetary-authority act, not a
code-authoring one; `CentralBank.ts` / [banking.md](./banking.md) noted
its governance was left unbuilt). It is now re-gated to **holding the
`central-bank-governor` office** via the `requiresGovernor` validator
(`CompactApi.holdsOffice(giver, 'central-bank-governor')`). The Governor —
the founder by default, or a handed-off holder — controls the mint; a
wizard who is not the Governor can no longer mint. This is the office
substrate's first real consumer, the proof it works. Only `reserve`
moves; `house` (venue-owner) authority is a separate concern, untouched.

## Seat-held title (content-packs wave 3)

A seat can hold real property — not as a group it sits in, but through
the **organization** the office heads. `ParcelOwner` has an
`organization` kind (`{ kind: 'organization', templatePath }`,
[parcel.md](./parcel.md)); the platform pack's manifest claims its
roots (`/obj`, `/cmd`, `/domain`, `/compact`, `/studio`, `/home`,
`/platform`, `/blueprints`) for `/compact/executive`, the Office of the
Prime Minister. The title admits the organization's **staff** (every
non-exited position holder, `EmploymentApi.holdsPosition`) and its
**appointing authority** — the PM's seat, `CompactApi.holdsOffice`, the
founder by default (`EmploymentApi.holdsAuthority`). So the founder
holds the platform from day one with no group membership and no stored
grant: `office handoff prime-minister <player>` moves the platform with
the seat, and the previous holder loses it in the same act. The
executive must be **resident** for any of this to resolve — it is a
`boot:` entry of the platform pack; an organization-held title whose
organization is not up admits nobody (one diagnostic, fail closed).

The soul committee's group (`soul`, holding `/expression`) is
**PM-owned** (`owner: { office: prime-minister }` in the manifest): the
seat appoints its members; nobody self-enrols.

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

## Deferred

- The **filling workflow** (investiture-by-bill, constructive
  no-confidence, elections) — the democratic process by which the
  constitution says offices are *really* filled.
- **Juries, sortition, and any judiciary office** — a jury is a
  selection from a pool, not a seat (courts-slate).
- **Multi-seat bodies** (committees, boards) and any `body` cardinality.
- **Authority consumption beyond the Governor** — the PM owning
  `archwizards` (the obvious next follow-on, the seat
  [access.md](./access.md) deferred), a Speaker controlling a chamber's
  floor. v1 ships the `holdsOffice` check surface those consult but wires
  only the Governor.
- **Chambers as populations**, **terms / tenure / term-limits**, and a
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
Reproduced with a randomised handle and with a plain one (`grover`), so
it is not name tokenisation. The subcommand's `target` arg is
`type: object`, then `scope: "online"` (the seed retired with naming-overhaul B3b; `["~peers", "~contacts"]` now).

If it reproduces outside the e2e harness, the consequence is large: this
is governance's **only** handoff verb, so no seat can ever be filled and
every office in the game is permanently stuck on its founder default.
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
`online` scope — by the founder's display name as well as the handle.
`dm`, `contacts` and `wizard` all bound through `scope: "online"` (retired since — they scope to relations),
so direct messages to another player do not work over the wire. The
climate drive routes its comms check through a channel post instead.

**Live consequence today.** The e2e suite needs the
`central-bank-governor` seat to exercise `reserve issue`, cannot obtain
it, and therefore runs as the **founder** instead — which holds every
founder-default seat at once. That is a blunter instrument than the
design intends and is marked INTERIM at `e2e/tests/helpers.ts`; the
intended shape (seat one ordinary character in one office) returns as
soon as this is fixed.

## Three more seats (economic bootstrap, 2026-09)

`Office` gains `minister-of-finance` (appropriates from the treasury —
`treasury appropriate`; `requiresFinanceMinister`), `minister-of-trade`
(the organization `/compact/trade` holds every `/trade/<x>` and `/stuff*`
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

The ninth office, `high-constable` (`executive`, `founder-established`;
the founder holds it as caretaker by default). It is the appointing
authority of the Constabulary (`/compact/constabulary`, `realm: ooc`), whose
head chair is held **ex officio** by the office holder and whose `constable`
chairs it fills with `house appoint`. Both chairs carry a moderation grant.
The office does not judge: a sentence (permanent, account, network) is a
jury's — the jury pool (`CompactApi.inJuryPool`). See [moderation.md](./moderation.md) and
[employment.md](./employment.md) § The moderation grant.

## Offices, not the founder (hiring review, 2026-12)

⛔ The owner (2026-12-02): *"generally things should only check real
offices and institutions and those get filled by the founder tentatively
until there's a userbase. but besides seating those offices nothing should
be looking at whether someone is founder or not."* So `CompactApi.isFounder`
is left only where it **seats**: `requiresFoundingAuthority` (the gate
on `office assign`/`vacate`), the registry's own founder-default
resolution, and the jury pool's founding pool of one (below). Everything
else asks an office or the pool. Two founder-established seats arrived to
make that true — each held by the founder by default, like the High
Constable, until it is handed off with `office assign`:

- **`guild-master`** — the Guild Master of the Moderators' Guild, that
  guild's appointing authority (`{kind: office, office: guild-master}`):
  who admits a member. A **caretaker** seat — a private guild the founder
  runs until it governs itself.
- ⭐ **`archivist`** — the Archivist, who keeps **the Record**
  (durable-record; record-integrity-slate § The Archivist): independent
  like the Central Bank, appointed and removed like the Governor. Its one
  in-game act is `archive reset` (the nightly reset's mode, reason and
  hour are its Tier C dials, `C:archivist`); the drill and the restore
  run on the box under its name. Every act is on the Record's log, and
  the office states its real pen: whoever holds the database and AWS
  credentials can do all of it regardless. See [archive.md](./archive.md).
- **`show-owner`** — the Owner of Bobalu Smallberries Productions, the
  show's company's appointing authority: who appoints a show moderator.
  Also a caretaker seat. Both are `executive`: it is the branch that
  *administers*, and neither seat makes law or judges.

The **judge is not an office** (the owner rejected a `magistrate` seat
and a `judiciary` branch at the same review): it is the **jury pool**
(courts-slate; Compact Art. VI, sortition) — the anti-office, a panel
drawn by lot when a case needs one. `CompactApi.inJuryPool(subject)` is
the one question; today the pool has no members, so it is its **founding
pool of one** — the founder, exactly as an empty office defaults to the
founder, diluted out as the pool grows and never handed a seat. Only a
jury enters a sentence (permanent, an account or network ban); every
seat's act is a hold (moderation.md). The Courts build replaces
`inJuryPool`'s body with the venire and sortition; no caller changes.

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
