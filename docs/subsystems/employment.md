# Employment

The **employment engine** — a real, actor-agnostic model of jobs, shifts,
wages, and tips, replacing the NPC-only placeholder at Dave's Bar
(forced-teleport "shifts" + manual operator wages + intrinsic-`Crafter`
capability faked by location). Lives in `lib/employment/` with the gated
`EmploymentApi`/`EmploymentLogic` pair. NPCs are the v1 consumer; players
are supported at the *relationship* layer for free and blocked only at the
*capability* layer by a named, deferred seam.

## ⭐ The governing split — Business models the economy; an organization models the chart

> **Business models participation in the economy. An organization models
> the chart.** Business carried both, and that was the conflation.

The org chart — **positions**, **holders**, and the **appointing
authority** — lives on `OrganizationMixin` (`lib/employment/Organization.ts`),
which answers *who holds position P in organization O?* and its inverse
*what does actor A hold, anywhere?* identically for a ministry, a shop and
a newspaper. `BusinessMixin` **requires it on its base** and adds only what
trades: `banksAt`, `operatingLocations`, the P&L account path, wage
settlement.

Before the split, content that needed a position had to stand up a
*Business* — a thing that does not trade, pretending to. Terminus's
Registry keeps records and has a Magistrate's seat; it was a Business
purely because that is where positions lived. `obj/Organization.ts` is
what such content names now.

**The seat/staff line, expressible for the first time:**

| | prescribed by law? | is |
|---|---|---|
| Compact **Office** | yes | `OFFICE_APPARATUS` |
| government **seat** | yes | a `Government.seats` entry **pointing at** a position |
| **personal staff** | **no — serves at pleasure** | **a position nobody points at** |

⭐ **The difference is whether a constitutional document points at the
position. Same substrate; the pointer is the law.** So a Communications
Director is a *position*, never an Office — nothing in a constitutional
document points at it.

## The governing decision — Business is its own entity

The thing that owns the proprietor, the positions, the roster, the account,
and the operating locations is a dedicated **`Business` `Idea`** — *not* a
mixin on the venue `Location`. The Bar stays a dumb `Location` with **zero**
employment data. This is what lets a job span locations, a proprietor be
absent, and (the clincher) the business **outlive its proprietor** — the
clipboard passed down the head bartenders, as the cast implies, needs the business standalone
with the proprietor as a replaceable edge.

Routing falls out cleanly: order/tip resolution finds the **present agent
with an active `Maker` capability** — it never consults the room about a
business. The house **account keys on the Business's own path**
(`getAccountPath()` = its `templatePath`), so order income and shift wages
settle on one P&L account that survives a venue move. Reverse lookups (room
→ business) go through the `EmploymentLogic` **business index**, never a
field on the room.

## Data model (`lib/employment/`)

Four value objects + two mixins + the concrete entity:

- **`Position`** — a job's terms: `{ key, label, noun?, wageRate /* minor
  units per game-hour */, fulfills? /* disciplines served */, headcount?,
  requires?, purchases?, reportsTo? }`.
  ⭐ **`noun` is what ONE holder is called** — `bartender`, `clerk` — and
  it feeds the handle chain's second rung (`getPositionNoun()`), so an
  NPC in a job is *"a baker"* with nobody typing it onto the NPC, and
  **stops being one the day they are dismissed**. ⚠ It is a second field
  because `label` cannot supply it: every shipped label is a gerund
  (*"tending bar"*, *"on the road"*) and there is no honest
  gerund-to-noun transform. See [presentation.md](./presentation.md). The
  `Money`/`Charge` precedent (data + `serialize`/`fromData`).
  ⭐⭐ **What a seat GRANTS is data on the seat, never a marker mixin** —
  `purchases` (spend the house's money) and `fulfills` (serve an `order`
  here). See *Capability grant* below for why that replaced a
  `confers: string[]` list of mixin names. ⚠ **`wageRate` stays on
  `Position`**: compensation attaches to the *position*, which is what
  makes the roster's `{positionKey, assignee}` shape right rather than
  incidental. **`purchases?: boolean`** (libations) — the position buys
  for the house: its holder may `wallet use house`, and a non-Avatar
  holder is dealt the **house card** at hire (below). A data field, never
  a marker mixin — nothing else on `Position` is authority-shaped.
- **`ParLine`** (`lib/employment/ParLine.ts`) — one line of a Business's
  **par manifest**: `{ category, minGrade?, level, unit: 'L'|'count'|'kg',
  supplier?, exemplar? }`. `category` matches a **material tag** (a
  bottle of gin, a bag of ice, a crate of limes — the bulk interior
  material for `L`/`kg`, `Tangible.getMaterial()` for `count`) or a pool
  glass's own `getCategory()`; `supplier` is a Business template path.
  ⭐ `exemplar` is the template the house ORDERS when the line is short
  and there is none left to point at — without it a venue that opens
  with an empty shelf can never order anything and never opens at all
  (logistics). The par is the
  owner's policy; what is *on hand* is a derived read (below).
- **`Authority`** — the `PrincipalRef` tagged union: *who may fill this
  organization's positions?* See below.
- **`Employment`** — one actor's relationship to one **organization**:
  `{ organizationPath, positionKey, status, hiredAt, onShiftSince }`.
  Immutable value object (`withStatus` returns a copy). `EmploymentStatus`
  vocabulary = `employed | on-shift | off-shift | quit | fired` (+
  `EMPLOYMENT_STATUSES` validation array). One holder relation for
  everything: a volunteer is a **wage-0 employee**, wage and shifts stay
  optional, and there is no consent model on top. ⚠ `fromData` still reads
  the legacy `businessPath` key, so records stored before the split hydrate
  with no migration — paths did not move, only the name.
- **`Roster`** — a Business's schedule: ordered `RosterAssignment
  { positionKey, assignee /* templatePath */, schedule: ShiftEntry[] }`;
  `ShiftEntry { days: number[], hours: [start, end), season?: Season[] }`.
  `evaluate(assignment, date)` is the pure day/hour-window match lifted verbatim from what the
  the retired `shifts` brain read inline before this build.
- **`OrganizationMixin`** (`lib/employment/Organization.ts`, marker
  `_mixinName='OrganizationMixin'`) — the chart. Persistent fields
  `appointingAuthority`, `proprietorPath` (the legacy hydration slot),
  `positions`, `rosterSlots`, `parentOrganization`; the reads
  (`getPositions`/`getRoster`/`getReportingChain`/…) and the **seven holder
  transitions** `house appoint` / `endEmployment` / `ensureRostered` / `beginShift`
  / `endShift` / `beginCover` / `endCover`, gated
  `AnyOf(SelfOnly, FromTemplate('/platform/idea/api/employment'))`. Every record
  write is keyed on the organization's own path — which *is* the
  participant contract below. `obj/Organization.ts` is the concrete
  instanceable non-trading organization.
- **`Business`** — `BusinessMixin` (marker `_mixinName='BusinessMixin'`) +
  the concrete **default-export `BusinessEntity`** (`class BusinessEntity
  extends BusinessMixin(Idea)`). The concrete class
  name differs from the `Business` **interface** + `BusinessMixin` on purpose
  (the `Bank`→`BankCounter` convention — a same-named class+interface+mixin
  triad recurses as a base type). It **requires `OrganizationMixin` on its
  base** — a compile-time constraint, the `MountableMixin`-requires-`Slotted`
  idiom, rather than a nested factory: TypeScript loses an anonymous mixin
  base's members through a nested generic mixin, which would make
  `positions` and `getProprietor` invisible on every concrete Business.
  Its own persistent fields are `['operatingLocations', 'banksAt']`; the
  chart's are on the mixin below it. `canDestruct()` refuses (seeded
  singleton-style).
- **`EmployedMixin`** — on `Character` (actor-agnostic; sparse null-default
  `employments` field — the `BeliefStore`/`Status` precedent, so an
  unemployed Character carries nothing). Pure storage + the derived
  conferral read. The privileged mutators (`_setEmploymentStatus` /
  `_upsertEmployment` / `_removeEmployment`) carry a **participant
  contract** — the caller must be the **organization party to the record**
  (`FromMixin(Mixins.Organization)` + a relational `where` requiring the
  written record key to be the calling organization's own path), with a
  narrow `FromTemplate('/platform/idea/api/employment')` janitorial arm (lazy
  standup means a `job quit` can outlive its organization's live Idea). The
  transitions themselves live on `OrganizationMixin` — so the
  organization acts on its own employee records and the engine keeps
  orchestration (roster evaluation, wage settlement, the clock).
  `isFulfilling(discipline?)` is the *am I the on-duty hand here* read —
  three conditions, all of them (below). `getActiveEmployments()` is the
  *what does A hold, anywhere?* read. `clockOn`/`clockOff` are the
  actor's own shift acts (below).

## ⭐ The appointing authority

`lib/employment/Authority.ts`. `proprietorPath` was a templatePath — a
**specific entity** — so authority under it could never be handed off,
exactly the defect the check-the-office doctrine exists to prevent. It
becomes a tagged `PrincipalRef`:

| kind | resolves through | while nobody holds it |
|---|---|---|
| `entity` | templatePath match — the shipped proprietor edge | nobody passes |
| `office` | `CompactApi.holdsOffice` | **a vacant executive office's authority passes for the Prime Minister** (its appointer); a vacant elected seat's passes for nobody |
| `seat` | `GovernmentApi.holdsSeat` | nobody passes |
| `committee` | `CompactApi.isCommitteeMember` | nobody passes — no office holder sits on every committee (wizard-axis D18); an organization-held extent resolves through the organization's chart, so the executive's committee passes its PM |
| `owners` | the majority holder of an organization's cap table | only if the majority holder's own authority does |
| `body-seat` | a body's own seat (`FloorApi.seatHolder` — its election's record; `null` while vacant), `{ body, house, caretaker }` | **its `caretaker`** (required, never itself a body seat) — a guild's charter: the appointing authority carries the duties only until the first election |

⛔ **No authority names a person by a login** (the owner, 2026-12-29: *"everything else should always be bound to offices and
committees never usernames"*). The `account` kind is deleted. A private organization with a head names a **committee**: the group that
holds title to a path, `{kind: committee, parcel: <path>}`, and whoever is on that group's roll is on it, whoever the Prime
Minister is. Shipped empty, a committee admits nobody; whoever holds the pen at the group's path adds the first member with `group add`
([grouping.md](./grouping.md)). Pantera's Box Studios and the Jeruelites are headed this way. The one login read that remains,
`PlayerApi.accountOfLogin`, is the founder's: the Prime Minister's seat by rule (D53).

⭐ **A body's own seat (`body-seat`)** (bodies W10, D150; the owner's
G-B3: *the elected Guild Master takes over admissions*): `{ kind:
body-seat, body: <path>, house: <key>, caretaker: <PrincipalRef> }` is held
by whoever holds that house's seat of the body (`FloorApi.seatHolder`,
which takes no turn, walks nothing and asks no reader — it is read from
inside the access gates); while the seat is vacant, by whoever satisfies
the caretaker. An organization a body's seat heads is outside the
executive's override exactly as one an elected office heads.

⭐ **A membership seat reads and does not write** (bodies D149; the
owner's R1). The organization leg of the title write test counts the
organization's **staff** — `Organization.employsAsStaff`, a non-exited
seat that is not `membership: true` — and its head; the read rule
(`opensBooksTo`) still counts every seat. A guild's members read what the
guild holds and write none of it: its pen is its head's.

⭐ **Staff follows the seat.** Because the authority *is* the office, a
handover moves who may appoint **with no employment or roster record
touched**.

`EmploymentApi.holdsAuthority(principal, ref)` is **one function answering
one question**, dispatching on the tag and nothing else. There is
deliberately **no** "which authority does this actor satisfy?" helper —
that shape turns a refusal into a downgrade. It fails closed throughout:
an unauthored (null) authority refuses everyone — an organization with no
head yet is held by nobody, with no Prime Minister override — each delegate already fails
closed with no registry, and the `committee` arm narrows with
`PlayerApi.isAvatarStuff` before the playerId-keyed group read.

⚠ **The *while nobody holds it* column is load-bearing, not trivia.**
Only `office` carries a vacancy rule (the vacant executive seat's duties
rest with the Prime Minister — governance.md § Vacancy), so **an
authority the Prime Minister cannot satisfy is one nobody can satisfy on
a cold box** until somebody is seated — and a group-held committee is
seated by its group's OWNER (an office — the PM, the Registrar, or the PM
while the Registrar's seat is vacant) with the `group` verb: a seat,
never a credential. ⛔ The `committee` row used to
say *yes* through an Art. XI pool-of-one backstop; it misread the jury
rule and was deleted (wizard-axis cleanup, 2026-11-05). (The former `AccessApi.isAuthor` fallback —
an always-empty `core` group — is gone since content packs wave 3; the
override is the PM seat, below.)

⚠ **There is deliberately no `author` kind.** The Prime Minister's
override is layered *on top of* an authority (`isProprietorOf`'s
`CompactApi.holdsOffice(subject, 'prime-minister')` arm), never an
appointing authority in its own right.

⛔ **There is no `founder` kind** (hiring review, 2026-12-02, replacing
D13). The owner: *"things should only check real offices and institutions
and those get filled by the founder tentatively until there's a userbase.
but besides seating those offices nothing should be looking at whether
someone is founder or not."* An organization with nobody yet to run it
names an **office** — the Moderators' Guild `{kind: office, office:
guild-master}` — whose duties rest with the Prime Minister while the seat
is vacant, until the Prime Minister seats a holder with `office assign`
(governance.md § Vacancy). ⚠ A private owner who is a player other than an office
holder is still an `entity` no row can author — the open fault line.

⚠ **No seed edits were needed.** `Authority.fromData` reads a bare string
as `{kind: 'entity', path}` — the legacy shape, same value under the new
type — and the mixin keeps `proprietorPath` as a legacy hydration slot
that `appointingAuthority` overrides when both are present.

⭐ **The crown houses state their authority once.** The twenty Terminus
businesses whose officers the realm's prime minister appoints extend the
`crown-outfit` kind (`/world/terminus/idea/crown-outfit`, the terminus
pack's), which extends the platform's **office-appointed** kind
(`/platform/idea/kind/office-appointed`) carrying `{kind: office, office:
prime-minister}` and `banksAt: goodkin`; a new crown house is one
`extends:` line (idea-rows D14). Market Street's state shops and
Saxonberg's own houses extend the same kind (alpha-places). ⚠ The bank
moved onto the kind because every such house named Goodkin, not because a
realm-level house bank was designed — that is still banking.md's open
question, and a house that banks elsewhere states its own `banksAt`.
Goodkin's own branches extend `/corpo/goodkin/idea/kind/branch` (the
board appoints, inside the company, chartered). An organization has **one** name field, `name` — the old
`label` (16 rows) folded into it, and a publisher's byline reads the
house's name.

### ⭐ The owners authority — a cap table (harbors review 1, 2026-11-02, MR !511, `362ec52aa`)

The first slice of the [institutions slate](../slates/society/institutions-slate.md)'s
primitive. `lib/employment/CapTable.ts` (`CapTableMixin`, `Mixins.CapTable`,
`MixinApi.isCapTable`) is **a table of owners and their units**: authored
`capTable: {units, transfer, rows: [{holder: {kind, path, name?}, units}]}`
— a holder is a player or an organization by identity path; the rows come
to `units` or to nothing (a seed nobody holds yet). The concrete host is
`platform/idea/Company` = `CapTable(Business)` (renamed from
`PersistentBusiness`, 2026-11-24): **a table that changes hands is
HISTORY**, so every sale, gift or transfer files it as the business's
`cap-table` paper (`fileCapTable` → `DocumentApi.saveAsBusiness` at
`<identity path>/cap-table`), and the company reads it back as its
hydration source when it stands up. The authored `capTable:` is the table
until a paper exists. A company keeps no `holder_snapshots` record — a
business is not a container.

- **Control derives from the table.** `{kind: owners}` is *whoever holds
  MORE than half the units appoints* — a player by identity (a sole owner
  appoints themself), an organization through its OWN authority (the
  Greywater Line's office appoints the Hesper's master), no majority →
  nobody. Authored bare it reads the organization's own table
  (`getAppointingAuthority` fills `organization:` with its path); naming
  `organization:` reads another's (a subsidiary appointed by whoever owns
  its parent). It replaced the ship-only `register` kind.
- **One act moves units, with the money.** `sellUnits` claims the units
  synchronously, settles the price to the seller, and gives them back if
  the money does not clear; `giveUnits` is the gift. Both are gated to the
  `title transfer` subcommand, which takes the seller's (or receiver's) confirm and,
  under the `consent` transfer term, every other holder's. `setCapTable`
  is the applier's alone (the `Coin` gate's shape) — nothing else lays a
  table down.
- **Ships are the first consumer.** A ship is owned by her company; her
  company's table is her sixty-fourths (`units: 64`); the register keeps
  her title (`owner:` — the company), not shares. A smack's company is
  minted at commissioning with the buyer as its whole row and kept
  `(seed row, serial)` with her. See [ship.md](./ship.md).
- ⭐ **A unit is a vote in the business, never standing in the polity**
  (lens 7). Not built here: forms, a filing registry, primary issue,
  distributions/dividends, the bank wall, charters, endorsements that
  assemble a majority from a coalition — the institutions slate keeps
  them.

## Nesting

`Position.reportsTo` walks *within* an organization
(`getReportingChain(positionKey)`, nearest superior first);
`parentOrganization` walks *between* them
(`org.organizationChain()`, nearest parent first). Both are
optional, so every shipped Position and Business is unchanged.

⭐ **The first content consumer is the Goodkin branch**, which names
`/corpo/goodkin/organization` as its parent ([corpo.md](./corpo.md)): a subsidiary that
trades, inside a holding company that does not. ⚠ **Nesting is not
inheritance** — a position is held where it is authored, so the branch's
tellers stay the branch's and do not appear on the company's chart.

⚠ **Both walks refuse a cycle rather than looping** — loudly, not by
truncating: a truncated chain looks like a valid answer, and the failure a
guard actually prevents takes the process with it. A *dangling* superior
or an unresolved parent just ends the chain: that is a gap, not a
contradiction.

## The uniform reads

`organization.holdersOf(positionKey)` answers *who holds P
in O?* — durable templatePaths, identical for a ministry, a shop and a
publisher. Its inverse is the actor's own `getActiveEmployments()`.

⭐ Both, plus the publishing entitlement, read **one** module-private
`holdersByPositionImpl` scan: live non-terminal `Employment` records
unioned with the authored roster (what makes a never-ticked, lazily
stood-up organization's holder provable), with **an explicit exit
suppressing the roster entry**. That is deliberate — it means the
quit/fired suppression `holdsSeat` implements exists exactly once and
cannot drift into a second copy.

## Appointment — `house appoint`

> ⭐ **The roster is the house's book, so its transactions are the house's
> subcommands** (controllers-are-io W7, D9): `house appoint` / `house
> dismiss` / `house draw` (`HouseAppoint/Dismiss/DrawController` over
> `HouseControllerBase`, which holds the one *house an omitted `at` means*
> derivation), and the worker's side is the job noun's — `job apply` /
> `job quit` (`work/JobApply/QuitController`). The flat `appoint` (and its
> `hire` alias), `dismiss`, `draw`, `apply` and `quit` are gone. `house`
> and `job` are every character's (`Persona` affords both); the authority
> validator, the seat and the proprietorship still do the refusing.

`house appoint <person> to <position> at <organization>` (`employment`
category), afforded universally on `Persona.commandContributions.self` for
the same reason `office` is: the gate is the authority, not the
affordance.

⭐⭐ **Both optional parts are derived, and `house appoint` is the same verb**
(2026-10-09). `house appoint <person>` with no position and no organization
means *the house I am the proprietor of, and its only position* —
resolved through `EmploymentApi.businessOfProprietor`. A house with
several positions refuses and **names** them, because which job somebody
was just given is not a thing to guess on their behalf. (The `hire` alias
that once let the work's word reach the chart's verb is deleted: one view,
one word.)

⚠⚠ **The target scope is `["reachable", "online"]`, and `online`-only
was a real defect.** It meant `house appoint` could not reach a brainless NPC
standing in front of you — so the drilling build shipped `appoint` and
`dismiss` controllers **inside a trade pack**, to call
`OrganizationMixin.appoint`/`.dismiss`, which the kernel had exposed all
along. ⭐ *A new systemic capability appearing in a trade build is a
symptom — look upstream.* The symptom here was two verbs; the cause was
one arg scope and one missing view. The ladder's first rung is **unify
behind an interface** (one `mill` for the same stones, one `dip` for the
pot you dip out of), and a trade does not get a second verb because its
workers happen not to be players.

## ⭐⭐⭐ Starting work on hire — `startsShiftOnHire`

`beginShift` has exactly **two** drivers, and between them they leave a
population with no home:

| population | what starts its shift |
|---|---|
| an authored NPC with `rosterSlots` | the roster tick, on the slot's schedule |
| a holder who applied | `clock on`, their own act |
| ⚠ **an NPC an employer takes on ad hoc** | **nothing** |

The third one held a job and never worked a shift — employed, unpaid,
standing wherever it was hired. It was hidden until 2026-10-09 because
the drilling build's own `house appoint` controller called `beginShift` itself;
unifying that verb into `house appoint` exposed it as a kernel gap.

⚠⚠ **Two attempts to close it globally each broke a shipped contract**,
and both tests were right:

- starting the shift at hire broke *being taken on does NOT put you on
  shift* — a wage for merely existing is the AFK wage lens 6 rejects
  (`livelihood-slate` §5.4);
- writing the hand a rota slot broke *the roster tick leaves a clocked-on
  applicant alone* — an applicant having **no assignment** is exactly
  what keeps the tick off a voluntary shift.

⭐ **So the house declares it.** `startsShiftOnHire` on the chart,
default `false` (every house shipped before this date, unchanged). A bore
crew is hired at the beam and starts at the beam, because the wage runs
from the moment they take hold of it — that is what makes a dry hole
expensive. A press office's appointee starts nothing by being appointed.
Both are true and they are not the same claim. ⭐ A **`Company`** starts
a shift on hire by default (its class initializer, idea-rows D14 — all
five companies said so), and a company whose row names no appointing
authority is appointed by **its owners** through its cap table
(`Company.getAppointingAuthority()`); a non-company house still states
both itself.

It lives on the **chart**, beside `positions` / `rosterSlots`,
because it is a claim about *this house's hiring* — not a trade
mechanism. Any house that hires hands who cannot clock themselves on can
set it.

⚠ A **player** is never auto-started whatever the house says. Clocking on
is their act.

## Dismissal — `house dismiss`

`house dismiss <person> [at <organization>]` — the **employer's half of
`job quit`**, and until 2026-10-09 the game had none. `job quit` has always
shipped for the worker and `organization.dismiss(actor)` has always been
a sealed method on `OrganizationMixin` (*status → fired; history
preserved*), but no view ever reached it: **no bar, smithy, ranch or
press office could let anybody go.**

Same declarative gate as `house appoint`, same derivation when the
organization is omitted. It refuses on the subject when the person is not
on those books, because letting go of somebody who never worked for you
must not read as a dismissal. ⚠ The final wage is **not** the
controller's: a controller computing a figure would be a second source of
truth for a number the ledger already holds.

⭐⭐ **Whoever goes mid-shift is paid for the hours they stood** (sweep-2
D206; the owner, asked: *"yes pay them for the hours"*). Dismissed, quit or
vacated, the ending settles that house's open shift to the moment, through
`Employed.leaveShift` (what a sign-out and a death use), and only then ends
the record. A shift at another house goes on. It pays once: a second
ending, a sign-out or a death at the same moment joins the settle under
way, a `clock off` or the roster tick that claimed the shift first has paid
it, and a job already ended is not ended again. An online person reads what
a clock-off says (*"You clock off at Dave's Bar. Your wage, ⊙6, is paid to
you in coin."*). A house that **cannot pay** owes it, as at a clock-off: the
arrear stands on its book, the worker is told or has their say, the
proprietor reads *Payroll refused*, and `house dismiss` says only *"… is off
the books."*; it says *"and paid up to now"* when nothing is owed them. A
settle that **fails** leaves them employed and on shift, as a failed `clock
off` does.

⭐ **They go, as at the end of any shift** (#392). Every exit is one funnel
(`endEmploymentImpl`: a dismissal, a quit, a seat vacated), and it ends with
the hand's last act where they stand and their pay, when they were on shift, and the move
off (`goOffShift`, the tick's own): out of the story, home, or wherever their
own hours call them now. A hand who quits over unpaid wages says so first,
then goes. A hand on shift at another house stays at it. A **player** is never
moved: their body stays where they stand. The hour pass deals one who has gone
no card and no shift, and goes on asking where their own hours put them, so a
restart that stood them up in the room takes them out of it. A house that
**closes** lets nobody go: it runs no shifts, and only its absent principals'
seats are vacated.

⭐ Nothing in the game tells an employer *when* to dismiss anybody. A
well declines along a curve, a season turns, trade falls off, and no
notice fires for any of it. That decision is the content.

⚠ The gate is a **field** validator, `mustHoldAppointingAuthority`, on the
`organization` argument — not a verb-level one. `CommandContext` carries
the giver but not the bound model, so a `requiresX` validator can only ask
giver-side questions, and the authority here belongs to *the organization
the argument names*. Same gate, homed where it can see the thing it gates
on; the controller re-derives no authority.

Without this verb **no position could ever be filled by a human**, which
is the same defect as the broken `office assign`.

## ⚠ Employment is independent of money movement

`postTransaction` is the banking chokepoint and **takes no employment
argument**; nothing in it consults employment. Paying someone with no
employment record must remain *identical* to paying an employee off-book —
that is what makes paying under the table an emergent act rather than an
unmodelable one. **Do not couple them.**

## The gated Api/Logic pair

`EmploymentApi` (`api/employment.ts`, thin forwarding shell) →
`EmploymentLogic` (`platform/idea/api/EmploymentLogic.ts`, `@internal @Unshadowable
extends Idea` at `/platform/idea/api/employment`, HMR-able; every method gated
`FromModule('/api/employment#EmploymentApi')`). Surface:
`holdsAuthority` / `mayPublishAs` / `holdersOf` / `organizationChainOf` /
`isProprietorOf` / `hire` / `fire` / `quit` / `businessAt` /
`businessOfProprietor` / `beginCover` / `endCover` / `tipRecipientFor` /
`shiftStateOf` / `settleShiftWage` / `tickRoster` / `boot`.

- **Proprietor authority** = the organization's **appointing authority**,
  checked by `isProprietorOf`, with the Prime Minister's seat
  (`CompactApi.holdsOffice(subject, 'prime-minister')`) as the orthogonal
  operator override (content packs wave 3 — the former `isAuthor` arm). Not a Zone `ownerGroup` — `AccessApi` cannot
  represent an NPC owner. For an `entity` authority this is
  byte-identical to the shipped `proprietorPath` check.
- **`mayPublishAs`** lives here rather than on the press face because it
  reads the one holder-resolution path — routing it through a press logic
  singleton would mean either a thin wrapper or a cross-logic import, both
  banned. See [press.md](./press.md).
- **Tracked, not searched** (sweep-2 W9; [tracked-collections.md](./tracked-collections.md)).
  Three trackers on `EmploymentLogic`, each fed by the thing itself:
  - `employment.businesses` — the houses standing, by what they operate
    (`loc:`), whose they are (`prop:`), whom their roster names (`hand:`) and
    those an office, a seat or a committee heads (`headed`).
    `businessAt` / `businessOfProprietor` read one key; `buysFor` asks only the
    houses that could be the hand's (the Prime Minister may stand in for any,
    so all are asked for them).
  - `employment.roster` — identities by organization, and by the seat held now.
    ⚠ A **relation**: somebody not loaded has not left. An exit stays under the
    organization (it suppresses the authored roster entry) and leaves the seat.
  - `employment.organizations` — by the first letters of each word an
    organization answers to and the last part of its path, so a typed name
    reads the few it could mean.
- **What an organization calls itself** is `organization.label()` — its name;
  one with no name reads as anything unnamed does, and a publisher by its path.
- **An authority is told from its own side**: an application's appointing
  authorities are found by the office, seat, table or committee they are
  (`authorityCandidates`), then asked of `holdsAuthorityImpl` like anybody
  else — never by asking everybody who is online.
- **A house card goes with the seat** (#392): the hour pass deals one only to a
  hand whose record there has not ended.
- **Fixture-keyed attribution + derived lazy standup.** `operatingLocations`
  names the **fixture** a Business operates (a terminal / vending unit), not the
  room — so two venues sharing a room each resolve their *own* operator
  (`businessAt(fixture)` is a sound 1:1; two businesses claiming one fixture is
  an authoring error). ⭐⭐ **The house is attached to the places it
  operates** (the scan sweep, 2026-10-14): the location graph's
  projection reads `operatingLocations` — a fixture followed to the room
  that places it — and attaches the house there, so loading the room
  stands the house up. Authored ONCE, on the house. `ensureOperatorAt(path)`
  never searches: (1) live → the one-house pass; (2) the houses attached
  to the path, or to a live fixture's room — stand them up; (3) nobody
  operates here. The reverse index
  over the whole template table (`operatingLocation → Business`) is gone,
  and so is the realm-wide `runTick` a standup used to trigger: the
  one-house pass (`closedSignImpl` + `tickBusiness`) brings the one house
  current. `lint:openings` rule 3 proves every operated path is a room or
  a fixture placed in one (else the house would hang off a path that
  never loads). **No** manifest entry, **no** `Bar.onCreate` / `TicketClerk`
  clone. Consumers: `OrderController` (the bar)
  and `TeleportController.settleFare` (the transit fare) call `ensureOperatorAt`;
  the roster tick's live-scan then processes it.

## Roster-driven on-shift state (`runTick`, on the game clock)

`EmploymentApi.boot()` (wired in `AppBootstrap` **after** `BankingApi.boot()`
— wages call banking) runs one immediate pass then self-registers a
recurring game-time tick (`WorldClockApi.every(1 game-hour)` — freezes with a
paused world, so accrual freezes too). Each pass enumerates every Business
and, per roster assignment:

- **lazy-materializes** an `Employment` on the assignee (the roster is the
  single source of truth — the seeds carry no employment block);
- **off→on**: stamps `onShiftSince = now`;
- **on→off**: settles the shift wage off the captured record *before*
  clearing `onShiftSince`, then flips to off-shift;
- ⭐ the on-test is `ShiftSchedule.covers(clock)` — the ONE reading of a
  `ShiftEntry` (water supply): a window whose end is before its start runs
  into the next day's small hours (a night turn `[22, 4)`), an equal-hours
  entry covers nothing, and a season-bound window is off without the
  house's season. The ditch gate integrates the same entries over a span
  (`windowsBetween`), so the roster and the gate agree. ⭐ Two more readers
  share it since organism-sleep: `frequents.inVisit` (so a regular's
  night window `[22, 6)` now runs into the small hours — it read nothing
  past midnight before) and `NPC.onWatch`, a person row's declared
  **`watch:`** (`ShiftEntry[]`, the same `{ days, hours }` shape, parsed by
  the setter — a malformed window throws), the hours that person stays up
  through tired ([sleep.md § The rule](./sleep.md));
- a `quit`/`fired` record is left alone (an explicit exit is never
  resurrected by the seed roster).

The pure logic lives in the private `runTick`; the gated public `tickRoster`
and the schedule callback both delegate to it (no intra-singleton gated
`this.x()` call trips the gate).

### ⭐ Seasonal seats (storage-and-ice, 2026-10-17)

A shift window may carry `season: [winter]` — an ice crew works the
winter, and a winter seat draws no wage in summer (the wage settles only
on on→off). The vocabulary is the celestial model's own `Season`
(`spring · summer · fall · winter`, `SEASONS` in `lib/employment/Roster.ts`,
declared closed by design) and the house's season is **local**: the
clock (`RosterClock.season`) carries `CelestialApi.seasonFor(profile, t,
latitudeDeg)` for the house's first operating location, so a southern
house's winter is the northern summer — there is no second season
function. The season rides ONLY the clock and `Roster.evaluate`; a zone's
climate site is async and the tick sync, so `EmploymentLogic` caches each
house's latitude + sky off-band, and ⭐ **until it is known a season-bound
window reads OFF** — a winter seat never draws a wage on a guess. Every
roster that authors no `season` is untouched.

⭐ **`Employed.isOnShiftFor(organizationPath)`** — on shift for THIS
house, not anywhere: a cook on shift at the cookhouse is not on shift at
the icehouse. The store's keeper check and the ice sheet's *cutting for
the house* both read it (see [storage.md](./storage.md)).

## ⭐ Opening hours — when the door is open (one-clock W6, 2026-12-12)

A business carries **authored opening hours** (`openingHours` on
`BusinessMixin`; owner ruling G2 (b)) — when the public may come in, as
distinct from the roster, which says who is working. Nothing derives one
from the other: a bar staffed around the clock may still close its door,
and a house may be open with nobody on.

- **The shape is the roster's own** — a list of `ShiftEntry` windows
  (`{ days, hours: [start, end), season? }`, the game day's calendar
  hours), read by the roster's own reader, `ShiftSchedule`. So an evening
  window `[18, 2)` runs past midnight exactly as a night turn does, two
  windows touching at midnight read as one, and a season-bound window
  counts only in its season (the house's, passed by the reader). A
  malformed window is refused loudly at the setter (the `setCharter`
  precedent), never read as a house that never opens — an empty window
  (`[9, 9]`) and a start at or past the day's end included (D17).
  ⚠ A season passed to the reader holds across its whole week-and-a-day
  horizon; a change of season inside it is not seen.
- **Open around the clock is DERIVED** — hours that cover the whole week
  run unbroken past a week and a day, and that is the answer. There is no
  special value for it.
- **Empty = no hours authored**: the house says nothing about them.
- **`openingChangeAfter(nowS, season?)`** answers the next change —
  `{ kind: 'always' }`, `{ kind: 'closes', inS }`, `{ kind: 'opens', inS }`
  in game seconds — or `null` (none authored, or none within the week).
  The day ahead is the one reader today (`calendar`, see
  [calendar.md § The day ahead](./calendar.md)).

The examples: Dave's Bar is open every day `[0, 24]` (*"Dave's is 24/7"*);
the testbed hall `[8, 22]`, so drive step 11 reads a closing time. ⚠ The
roster's *"Real hours (envelope S8)"* comments mean REALISTIC hours of the
game day (a baker `[4, 14]`), not wall-clock hours — opening hours are the
same calendar hours.

## ⭐⭐ Capability grant — what a SEAT lets you do

A position grants two things, and both are **data on the position**:

| field | what the holder may do | read |
|---|---|---|
| `purchases?: boolean` | spend the house's money (`wallet use house`) | `buysFor()` |
| `fulfills?: readonly string[]` | serve an `order` in those disciplines | `isFulfilling(discipline?)` |

`Employed.isFulfilling(discipline?)` is **three conditions, all of them,
all the time**: the actor is **on shift**, the seat its house authored
lists the discipline under `fulfills`, and the actor is standing
somewhere that house **operates** (`getOperatingLocations()` against the
room's path and its contents' identity paths — the `resolveHouse` walk).

⭐ **Employer-bounded is the point of the third leg.** An on-shift
bartender who walks into the smithy does not fulfill smithy orders.

⭐ **The discipline list is the point of the second.** A venue can run
two trades off one business — the Hearthworks runs a smith and a cook
over both its rooms — so *"serves orders here"* cannot route an order,
and nothing downstream would catch a wrong pick: a recipe's discipline is
**credited, never gated**, so the smith would cook the stew successfully
and be credited with `cooking`.

⚠ **`fulfills` says who MAY, never who DOES when several qualify.**
`CraftingLogic.resolveMaker` breaks ties on the lowest identity path,
which is predictable rather than right — two cooks in one kitchen wants a
queue. That is arbitration and belongs to the crew substrate
([call-slate](../slates/society/call-slate.md)).

### ⭐⭐ A seat's duties and kit — the job's standing work (agent-taxonomy, 2026-11)

A `Position` carries what its holder DOES because they hold it, beside
what it lets them do:

```yaml
positions:
  - key: smith
    fulfills: [smithing]
    duties:                       # behavior specs, plus `while`
      - { brain: /lib/behavior/stokes, trigger: candidate }          # while: shift (default)
      - { brain: /lib/behavior/cellars, trigger: candidate, as: cold-store, while: held }
    kit:                          # costume entries
      - /trade/tailoring/thing/field-jacket
    coveredBy: proprietor         # optional
```

- **`duties`** run on the holder's beat as if their own row listed them,
  `while: shift` (the default) only while they are on shift *here*,
  `while: held` whenever they hold the seat. A person whose own row
  states the same key (`as`, else the brain) does the job their own way:
  the seat's entry is not lent. Two duties of one house share no key —
  one person may hold both seats (`lint:openings`).
- **`kit`** is put on when an NPC takes the seat, titled to the HOUSE,
  recorded by chattel id on the holder (`NPC.seatKit`, so a restart
  neither doubles nor loses it), and taken off exactly at exit. Worn
  while the seat is held, not only on shift.
- **`coveredBy: proprietor`** — when a **rostered holder is absent**
  (`Organization.hasAbsentHolder(key)`: a roster slot for the seat covers
  the clock now and its assignee is not on shift here — culture-language
  D8), the house's proprietor does its `while: shift` duties while THEY
  are on shift here. Dave's Bar: Tolla holds the clipboard on her weekday
  opens and Bev on her weekend ones; Dave does the inventory only when the
  holder on the roster for that hour is missing, and **on their days off
  nobody does it — it waits** (the owner: *"dave only does inventory when
  the normal person is out"*). ⚠ The rule before D8 was *nobody holding
  the seat is on shift*, which made Dave the clipboard's holder 14–6 every
  day. A seat nobody is rostered for at this hour is not covered. Producers
  of *absent* (R3): a slot whose assignee is not standing (not loaded, or
  dead between ticks), an ended employment, a record the tick has not
  turned on yet. Declared per seat, never implied: a default would put every
  rostered proprietor to every job in their house. A covered seat's kit
  is not put on.
- ⭐ **One join**: `NPC.reconcileSeats` — the one class that is both
  `Behaved` and `Employed` — reads `Organization.seatsOf(this)` (the
  record's position plus every position the roster names them for,
  since one record cannot say two seats) for each house that is
  **standing**, and lends through `Behaved.lendBehaviors`. It runs at
  `onCreate` and, scheduled and coalesced, on every employment change.
  A record changes only when its house ticks, so a house that is not up
  yet is simply read next time — never minted from here.
- **A player holds a seat and is neither driven nor dressed by it**, by
  construction (an Avatar is not an `NPC`).
- Only a **Business** roster materializes an Employment, so `duties`,
  `kit` and `coveredBy` on a plain Organization's seat are refused by
  `lint:openings` rather than left dead.

### ⭐ A fulfilling hand MENDS (repair, 2026-10-17)

`fulfills` is also what puts a person behind a priced SERVICE: `order
repair <thing>` asks `CraftingApi.fulfillingHand(giver, tariff)` for an
on-shift hand of the house the Tariff's money goes to (no discipline — the
hand's own bands per part decide the result, not the seat), and the mend
is THEIRS: their reach, their heat, their band in each part's trade, their
name on it. A `per-settlement` seat (`compensation: {basis:
per-settlement, rate}`) is paid one piece per paid mend
(`settlePiecework`, out of the house the fee went to) — the cobbler's
seat is the shipped one; a time-wage seat is paid by its shift. Nobody on
shift is the refusal *"There's nobody here to do the work."* See
[retail.md § A priced service is performed by a PERSON](./retail.md).

⭐ The offer is anything with a `house()` (`Pick<PricedOffer, 'house'>`),
not only a Tariff: a TPA **ticket window** asks
`CraftingApi.fulfillingHand(buyer, window)` for whoever is on shift in a
`fulfills` seat of the house the window is an operating location of, and
nobody on shift is *Nobody's selling tickets right now.*
([fasttravel.md § The board, the quote and the
ticket](./fasttravel.md#the-board-the-quote-and-the-ticket)).

### ⚠ What this replaced, and why

Until the trades-and-labor build a Position carried `confers: string[]` —
mixin names, folded into the **augment** walk by a structural soft-lookup
of `getConferredMixinNames()`, so an on-shift holder's gated `MakerMixin`
went active. Three things were wrong with it:

1. **Augment gating is for physical implants and innate gifts**, not for
   a means test. A job is not a prosthetic.
2. ⭐⭐ **The grant was unreachable by a player.** `MakerMixin` was
   composed on exactly one class — `Crafter`, an NPC class — so a player
   who took the bartender's seat received *nothing*. A capability nobody
   can compose is a capability no player can ever hold, which is why the
   labor market had nothing to give anybody.
3. `confers` was open-ended: a row could name any mixin at all.

`MakerMixin`, `MixinApi.isMaker`, `Mixins.Maker` and `Crafter` are gone;
the seven `Crafter` rows are plain `Cast`. The per-host fold itself
outlived this build for one consumer, the shade, and was retired by
aether-devices: every shade is the shade species and takes `AetherMixin`
from its `innateMixins`. See [augmentation.md](./augmentation.md).

### The moderation grant — `moderates` and `exOfficio`

A third seat grant (moderation go-live): `Position.moderates: {acts,
levels}` (acts from `delete · mute · eject · ban`, levels from `character ·
account · network`; an unknown value throws in `fromData`), read by
moderation itself (`ModerationLogic`, over `getEmployments()`), never a method
on `EmployedMixin` — the grant is on a handful of seats, and Employed is on
every Character.
`Position.exOfficio: true` makes a chair the **office's own**: whoever holds
the organization's appointing office holds the chair, with no `house
appoint` — the Constabulary's `high-constable` chair. A grant's reach is the
realm for the realm organization, else the extents its organization holds.
See [moderation.md](./moderation.md).

## ⭐⭐ The opening, the criterion, and the sign

An **opening** is `headcount − holders`, **derived, never stored** — so
nothing can decrement it wrong: a hire closes it, a `job quit` reopens it, a
`vacated` reopens it, by arithmetic. `headcount` absent = no opening is
ever advertised, which is every seat that does not author it.

`Position.requires` is what the seat asks of an applicant, and ⛔ **the
vocabulary is CLOSED**: `{ gigs, discipline, band, member }` (`member` —
membership of a guild — since the hiring build; below). A hiring criterion
judges a PERSON, so lens 7 (governance) applies — name the criterion
and name the appeal (⭐ this closed vocabulary is the worked example in
[lenses/25-judgment.md](../lenses/25-judgment.md), and its refusal of
**renown** is the live instance of `measurement.md`'s B8) — and every criterion in the vocabulary is something
a player can go and DO. Nothing may select on species, lineage, trait,
renown or wealth, and `Position.fromData` **throws** on an unknown key
rather than coercing it away (a silently-dropped criterion is a sign that
lies and a refusal that never fires). `lint:openings` catches it first.

- `Organization.openingsFor(key)` / `openings()` — the derived reads.
- `Organization.considerApplicant(applicant, key)` → `ApplicationVerdict`,
  which carries **`wanted` and `held`** on every refusal. Ordered
  cheapest-lift-first: `already-held` → `no-opening` → gigs → band.
- `ContractApi.settledGigsBy(identityPath)` — completed work, keyed on the
  durable identity path.
- `EmploymentApi.noticesAt(here)` — every opening advertised where `here`
  is, over `operatorsAt` (the one candidate walk, shared with
  `BankingControllerBase.resolveHouse`). ⭐ **Async, and it never stands a
  house up**: arriving did that (the graph attaches it to the room), so a
  look awaits the attached houses and then runs the one-house pass on each
  live house — at most once per game hour per house — so an opening
  nobody's roster has been run against does not advertise every seat (the
  user's ruling, 2026-10-14). Nothing is persisted: the closed sign and
  the vacancies derive from the ledger and the clock. Until the scan
  sweep an advertising house had to be a `boot:` producer of its own
  pack.

**The sign has no host, no mixin and no object.** `LookController` prints
one line per opening, so a venue with an open seat *cannot fail to
advertise*: the notice comes off the same arithmetic that decides the seat
is open at all. ⚠ It rides its **own uncarded scene**, not the room body —
a body handed to `CardApi.open` is suppressed from the transcript in
favor of a card that never renders it, which made the sign invisible in a
browser until the live drive found it. See
[carded-prose-slate](../slates/client/carded-prose-slate.md).

## `job apply` and `clock` — the player moves first

- **`job apply [for <position>] [at <organization>]`** — the applicant asks;
  the organization decides. ⭐ Standing is conferred by the employer.
  Every refusal names the number and what lifts it.
- ⭐⭐ **A body leaving the world ends its shift, paid to the moment it
  left** (water supply, the payroll gap). `Employed.leaveShifts()` (each open
  shift through `leaveShift`, one house's) runs from
  `PlayerMixin.onLinkdead` (a dropped line), from the signed-out body's
  retirement **before its save** (controllers-are-io D30: otherwise the
  record said on-shift and a return's `clock off` paid the whole absence),
  and from the mixin's `onDestruct` (an unloaded hand; a player's too since
  sweep-2, #265). ⚠ **One leaving is one settle**: a second ask while the
  first is still finding the house joins it — a player destroyed with the
  line still up asks twice in one tick, and a destroyed hand's shift cannot
  be claimed, so both would pay. A **death** settles it before the body is
  saved, for the same reason a sign-out does: a record saved on shift is
  paid for the whole time dead. Before it, a player who clocked on and
  logged out was paid for every hour away at `clock off` (walked: 290
  zorkmids for minutes in the world), and an unloaded hand took its open
  shift's wage with it. The shift ends even when the wage cannot settle;
  hours a venue sits unwatched are not paid.
- **`clock on` / `clock off`** — ⭐⭐ a shift is something you CHOOSE to
  start. Holding a job puts you on the chart, not on the clock.
  `beginShift` runs from exactly one place, the roster tick over authored
  `rosterSlots`, so a player who applies holds a seat with no roster
  entry: without `clock` they would never start, never be paid and never
  be granted anything. The alternative — writing the applicant a slot
  with the seat's hours — pays them present or not, which is the AFK wage
  lens 6 names a failure. A recorded lean (`livelihood-slate` §5.4:
  *voluntary clock-in, employer-bounded*). `clockOff` settles the wage
  through the roster tick's own off-transition, invoked by the holder.
  ⭐ **The shift is claimed before the wage moves** (money-sweep D3): `clock
  off`, the roster tick and `leaveShifts` each check and end the shift with
  no await between, then settle off the captured record, so `clock off`
  racing the tick pays one wage and the loser is refused
  `shift-already-settled` (*"That shift is already settled."*); a throw
  while settling puts the shift back.
  ⭐ **A worker with no account is paid in coin** (money-sweep Q2): at
  `clock off` the wage is `disburse`d into their hands — *"You clock off at
  Dave's Bar. Your wage, ⊙6, is paid to you in coin."* One who is not
  there to take it (the roster tick ended the shift) is OWED it: the wage
  goes on the arrears book (`house book`) and is paid in coin at their next
  `clock on` or `clock off`. A wage is never dropped.
  ⚠ A rostered NPC is untouched: the tick iterates assignments and an
  applicant has none.
- ⭐ **A house with no premises clocks on anywhere** (hiring D11). The
  candidates are the houses operating the room, plus the actor's employers
  that are Businesses with an empty `operatingLocations` (each loaded off
  the actor's own record). Two candidates still refuse `ambiguous-house`,
  and `clock on at <house>` answers it. (The staged testbed newsroom —
  test-fixtures, standing W4 — is the drive's premises-less waged seat.)

## ⭐⭐ Hiring — ads, applications and guilds (the hiring build, 2026-12)

**A seat says how it is filled** — `Position.hiring`:

| mode | who fills it |
|---|---|
| `on-the-spot` | `job apply` takes the first opening at once (the shipped behavior) |
| `reviewed` | an application through an ad that names the seat; its appointing authority decides |
| `members` | the employer appoints from a guild's members; nobody applies to the seat itself |

Absent, `hiringModeOf` derives it: **on the spot** when the authority is
unauthored or an `entity` that is not an avatar identity (an NPC
proprietor — the test `closedSignImpl` uses), **reviewed** otherwise. The
58 person-run seats that could open when the build landed are stamped
`hiring: on-the-spot`; `lint:openings` holds that a person-run seat that
can open states its mode or names an ad.

**An ad** is a document of kind `ad` (`lib/employment/Ad.ts`), shipped at
`<pack root>/ads/<leaf>`: a `title`, its `lines`, shared `questions`
(`lib/employment/Question.ts` — `text`, `yes-no`, `any-of`; `optional`),
`postedBy`, `jobs: [{organization, position}]` and, for an ad read from
anywhere, `realm: ooc`. ⭐ **Every relation is authored on both rows and
counts only when both agree** (D8): a job is on an ad only when its seat's
`ads` names the ad back; an ad is read from anywhere only when its poster's
row is `realm: ooc` too. A one-sided pair is silent at the act and fails
`lint:openings` before boot. In the fiction, ads are found by reference
from where you stand (`noticesAt(here)` → the houses → their seats'
`ads`); the out-of-fiction ones by `DocumentApi.findByKey('ad', 'realm')`.

**Applying** — `job ads` lists what you can apply to from here
(numbered at the act, never remembered) and the openings; `job ad <#|title>`
reads one; `job apply <#|title> [--for <job>]…` checks every ticked job
(`considerAd`: already applied, no such job, `requires`, no opening)
**before** asking a question, then asks the ad's questions once and files.
`job application` and `job withdraw` are the applicant's side. One
application per ad at a time.

**Hires are kept under their organization** (paths D7, W2): one `hire`
document per filing per organization at **`<org>/hires/<n>`**, numbered
**per organization** by the kept transport's one sequencer
([document-store.md § The kept transport](./document-store.md)) — an ad
whose jobs are at two houses files two hires, each numbered by its own
house, and `job apply` says each: *Your application 4 to the Moderators'
Guild is filed. The guild master will read it.* A hire holds the shared
answers once and one **seat** per ticked job (`position`, the authority at
filing and its key, `state`, the decision's fields, its own supplements). The employment logic is its only keeper. **Only two people
read one:** the applicant and the organization's appointing authority — the
keeper files its readers with it (private, the applicant allowed), the
organization reads it by its seat, never its people, and `title readers`
refuses its path (`readers-kept-record`). ⭐ **The organization's turn**
(`DocumentApi.keptTurns('hire')` at its path) serializes filing and deciding: the
one-waiting-per-ad check and the write share it, so two applications to one
ad at one moment cannot both pass (#195). A direct appointment to a
reviewed or guild-hired seat files a hire too (no `ad`, born `appointed`),
so every seat a person's decision filled has a durable record an absent
holder still appears in. `endEmploymentImpl` stamps `endedAt` on its seat.
The `hires` collection and `lib/employment/Hire.ts` are retired.

**Deciding** — `house applications [at <organization>]`, `house
application <#> [at <organization>]`, `house decline <#> [at
<organization>] [--for <job>] [--note …]` and `house appoint`. The number
is the organization's: `at` names the house (a path, a trailing part of one
— `GrammarApi.pathAmong`, the floor's `--in` rule — or its name) when two
the reader appoints for keep one of that number
(`hiring-application-ambiguous`; a word naming none, `hiring-no-such-house`).
`job withdraw <#>` refuses the same way when two of your own share a number
(`hiring-application-yours-ambiguous`). The gate is always live
(`holdsAuthority` on the loaded organization); a seat's `authorityKey` (the
hire's `awaiting` card) is only how the bare list finds candidates. `appoint` now asks `requires` too (`requirementRefusal`, shared
with `considerApplicant`) and returns a verdict. Notices: an authority
online is told as an application lands, and what still waits on them is one
count, read off the hires at each sign-in and in `inbox` until the last is
decided (`EmploymentApi.waitingOn`). A decision is a **message** from the house
to the applicant, away or not (`SocialApi.message`); the hire keeps no mark.
So is a seat **vacated** by absence (Estate Act 0.3): `vacate(actor, awayDays)`
sends it as it happens, whether the holder's own return or somebody's look at the
roster found them gone.

⭐ A wage the house cannot pay (Commerce Act 2.2): a named proprietor who is
there hears it at once, and one who is away has a message. A house with no single
proprietor messages whoever answers for its appointing authority (the one that
covers both its staff and its books, where a seat opens the books alone), kind by
kind (`whoAnswersFor`), never the Prime Minister's override. ⭐ A table nobody
controls appoints no one and still has owners to **tell**: whoever holds the
largest share, all of them when it is tied (`CapTable.largestHolders`). It says
whom to tell, never who may act.

**Guilds.** A guild is **any organization with a `membership` seat** —
nothing names "the" guild. Its seat may list `hiredBy: [{organization,
position}]`, the employer seats that hire its members, each of which names
the guild back in `requires: { member: <guild path> }` (D8, held by
`lint:openings`). A membership seat with no `headcount` has no cap.
Admission hires nobody anywhere; an employer then `house appoint`s a
member. ⭐ **A membership seat does not vacate on absence** (D14):
`vacateImpl` loads each employment's organization and skips a record whose
seat says `membership: true` — it is not a shift. Every other seat keeps the
absence rule.

**The roster** — `house roster at <organization>` (a path or a name). For
a membership seat it lists the members from the appointed hire seats
still open (an absent member is still one), each with *since* and the
*wants* of every choose-any-of answer, unioned with live holders who have no
row. Read by the organization's authority, a seat holder, or the authority
of an employer the guild's `hiredBy` names **and** whose seat requires the
guild back; refused (`hiring-roster-closed`) otherwise. ⚠ `openingsFor` and
`holdersOf` still read live bodies only.

⭐ **The durable seat roll — `EmploymentApi.rollOf(organization, seat)`**
(bodies W10, D127): the people of the roster's members as identity paths
— the appointed, un-ended hire seats at the seat, unioned with live
holders who have no row. The roster, the front page's *members* and a
body's roll (`VoteApi.rollOf`, [votes.md](./votes.md)) all stand on it,
so they agree; gated to the vote substrate.

**Shipped:** the Moderators' Guild (`/guild/moderators` — its own root, the
`/corpo/<firm>` shape, floor bodies D148; the `saxonberg` pack, its hall and
members' room on B Street by title (alpha-places D23); headed by a
`body-seat`, its body's elected Guild Master with the Clerk of the Courts'
office as caretaker; `realm: ooc`; the claim members-only) and its ad
(`/world/saxonberg/ads/moderators-guild`); the Constabulary's constable
(headcount 5, `hiring: members`); the Saxonberg Post's moderator (headcount
2); the Sergeant at Arms' floor deputy (headcount 3, Offices Act S.10 —
`/compact/legislature/organization/sergeant-at-arms`). All unpaid. ⭐ The
standing build (W4, D42) **deleted Pantera's Box Studios' show-moderator
seat** — the stream is moderated by ordinary constables (moderation-slate
§ 25a″ item 2) — so the alpha has no waged guild seat; the drives prove one
on the staged Criers' Guild and its testbed newsroom (`crier`, 1z a
game-hour, test-fixtures). ⚠ The guild's path keys its hires and its
members' group — moving it is a content reset at deploy (its move from
`/stuff/idea/Organization/the-moderators-guild` was one, bodies R4).

⭐ **The orders a house opens with** (`openingOrders`; front-page D31, alpha-money
W9) are posted once, as the house, when what it holds first covers all of them
and the run beside them: `ContractApi.openingOrders`, asked at each roster pass
(hourly) until it says that is settled. ⚠ A house that has posted any job of its
own has opened: its keeper, who may reach a short line first, orders the rest.

⭐ **An appropriation opens a business's account** (D12): `treasury
appropriate` to a business that has never traded opens its account by the
shipped door (`operatingAccountOf` — its `banksAt`, and the opening advance
a history-less account is owed) before the leg, rather than refusing
*no account to receive into*. The opening advance may therefore land beside
the appropriation.

## Wage settlement at shift-end

The wage is a **lump paid once, at the on→off transition** — `wageRate ×
(offTime − onShiftSince)` game-hours — not a continuous sweep (the *shift* is
the settlement unit, as *completion* is the gig's). Rides the roster tick's
off-transition, so there is no separate wage schedule; a deliberate
clock-out is an early off-transition → pays the partial; a paused clock
accrues nothing. `settleShiftWage` **skips the proprietor's own cover**
(no self-wage) and pays from `business.getAccountPath()` through
`payHouseWage`. `house payroll` pays arrears by hand (below).

### ⭐⭐ A player's wage is set aside before it is worked (alpha-money D9)

Nobody works an hour and then goes unpaid. For a **player**, in a **time** seat, at a
house paid from its **ground's coffers** (`setsWageAside`), and for nobody else:

| when | what happens |
|---|---|
| `clock on` | the first hour's wage goes out of the coffers into the shift's own hold, then the shift starts. Too little there: `shift-unfunded`, and no shift |
| the roster tick, on the hour (`setHoursAside`) | what is held is brought up to what the shift will have earned an hour from now. Too little there: nothing moves, and one wake is arranged for the moment the held time is used up |
| that moment (`heldRanOut`) | the coffers are asked once more. Filled since, the shift goes on. If not it ends, paid for what was held: `shift-ended-unfunded` |
| the shift ends, however it does | what was earned goes to the worker, and the rest back to the coffers |

- ⭐ **What is held IS the record of how far a shift is covered** (`BankingApi.wageHeld`).
  There is no field for it on `Employment`: a second copy could only disagree.
- **An hour is asked for as a total** (*this shift, up to an hour from now*), never as
  one more. So asking twice sets nothing aside twice, and a clock that jumped over six
  hours sets aside all six in one posting. Where the coffers reach only part of the way,
  what was worked is paid first.
- ⭐ **An hour already held is theirs to work.** Somebody who clocks on at 10:55 with one hour
  held works until 11:55, whatever the 11:00 tick finds. The wake is the worker's (`host`, tag
  `last-hour:<house>`), there is one only while the coffers are short, and it does nothing if they
  have clocked off, begun another shift, or been carried on by a tick since. ⚠ No world keeps a
  wake across a stop: `resumeShift` arranges it again.
- ⚠ **A clock callback is nobody's module**: a gated Api called in the bare closure is refused. It
  calls a method of the logic, and that asks.
- ⭐ **Every end goes through `settleShiftWageImpl`**: `clock off`, a quit, a dismissal, a
  vacated seat, a death, a dropped line, an unload. None of them knows about the hold. A
  second settle finds nothing held and pays nothing.
- **A pass and an end at once**: `setWageAside` asks `stands()` inside the ledger's own
  section, so a shift that ended while the pass was under way has nothing set aside for it.
- **No account, and not there to be handed it**: what they earned **stays held for them**
  (not on the arrears book: coffers can be spent meanwhile), and is paid as they next
  `clock on` there. What is held for somebody who is not on shift is theirs.
- ⭐ **The world stops mid-shift.** The body is saved as the shift starts, so the record and
  the money agree. On the way back in, `PlayerMixin.enter` asks `Employed.resumeShifts`: a shift
  still covered goes on; one that is not ended when its money did, and is paid that, never the
  hours away; and one whose hold is gone was settled as the world stopped. ⚠ The tick passes
  over a body with no live session, or it would take an absence for work.
- **On the board**: a seat the coffers cannot pay an hour of reads `Opening.NOT_HIRING` on the
  sign and in `job ads`, `job apply` refuses it with the same words, and the front page leaves it
  out. ⚠ A seat applied for through an ad is still listed there: an application is read by a
  person, days later.
- **A company** (`banksAt` authored) sets nothing aside. It owes what it cannot pay, as below.

`OrderController` income **and** `HouseController` pnl/payroll re-key to the
Business account (`EmploymentApi.businessAt(location)?.getAccountPath()`), so
income and wages roll up into one deficit P&L.

**Where a worker is paid.** `BankingApi.receivingAccountOf(worker, house)`: a
player's own account, and one with none is paid in coin or owed (above). A
worker who is not a player keeps no account: theirs goes into the coffers of
the ground the house stands on, and where the house pays from those same
coffers it is one line that moves nothing, so their wage is never refused
([banking.md](./banking.md) § Out and straight back).

**Second employment consumer — the Terminus city budget.** Terminus's
**municipal city-budget `Business`** (proprietor-absent, `/world/terminus/
budget`) is the second consumer after Dave's Bar: it lists the operational
departure gate in `operatingLocations` (so the transit fare's city share
attributes to it, un-spoofably), pays the **terminal clerk** (a bounded roster
shift so the wage settles at the boundary), and closes the conserved fare-in →
wage-out loop. The budget Business stands up **lazily** — the graph
attaches it to the departure gate it operates, so the room loading (or the first
`ensureOperatorAt(fixture)` at the gate) stands it up — no
`TicketClerk`/`Bar.onCreate` clone. See
[fasttravel.md](./fasttravel.md) § Terminus.

## ⭐⭐⭐ The call — who comes over

Somebody orders a drink. Two bartenders are on the rail and both can make
it. **Which one comes over?**

Until 2026-09-30 the answer was `CraftingLogic.resolveMaker`'s tie-break:
sort the able by identity path, take the first. ⚠⚠ Every player Avatar's
identity path begins `/platform/` and every NPC's `/world/` — **so the
player won every tie, forever**; and between two NPCs, one of them served
every order of the bar's life while the other stood there. *Predictable
beats arbitrary; neither is right.*

`call:` was first put on **`OrganizationMixin`**, not on the trading half,
on the argument that a watch or a registry with two clerks needs a rule the
day it has two. ⚠ Superseded below: it is **`OnCallMixin`'s, on `Business`
only** (controllers-are-io D6) — every authored `call:` row is a Business,
and the watch that would need one does not exist yet.

| policy | the house | the legs |
|---|---|---|
| `regulars` | Dave's Bar | capability → **your regular** → freest → rotation |
| `rota` | the Hearthworks kitchen, three yards, the bakery, two Hearts-Delight houses | capability → freest → rotation |

⭐ A closed vocabulary with **a shipped consumer for each member**. A third
policy with no house behind it would be a word that cannot be wrong.

The legs, and why each is there:

1. **capability** — applied by the caller, which knows what was asked for;
   the house does not.
2. **your regular** (`regulars` only) — among candidates who `recognizes`
   the patron, the highest `regardFor`. ⭐ This is the leg that lets a
   patron *predict* who comes over, which is the whole point. ⚠ Only among
   candidates who know you: being fond of a stranger is not a thing.
3. **the freest** — somebody holding no engagement beats somebody
   mid-something.
4. **rotation** — least recently called, by a **monotonic ticket** rather
   than a clock (the rotation needs an *order*, and a ticket cannot be
   confused by a paused world clock or two calls in one game-second).
   ⭐ Never-called sorts first, so **a new hire's first order is their own**.

⚠⚠ **No leg anywhere reads insertion, authored or identity order.** That is
the invariant worth protecting.

**A house with no rule declines.** `callFor` answers
`{ok: false, reason: 'no-call-policy'}` and the order is refused, rather
than quietly serving the first member — because a fallback would make the
whole mechanism optional, which is how the identity sort survived this long.
`lint:menu-staff` refuses a row with a `fulfills` seat and no `call:`, so an
author meets the refusal at build time and a player never does. ⭐ `''` is
legal on a house with no fulfilling seat: a chart that calls nobody needs no
rule.

⚠ The method is **`callFor(request)`**, not `call(request)` — `call` is the
authored field and a field and a method cannot share a name. The field is
the rule; the method is the act.

⭐ **The call is `OnCallMixin`'s, not the chart's** (controllers-are-io D6,
`lib/employment/OnCall.ts`). It shipped on `OrganizationMixin`, which
claimed *every organization answers who comes over* — and a government, a
registry or a press office answers nobody; all 37 authored `call:` rows are
businesses. So the chart keeps its name and file, and `OnCallMixin`
composes on the concrete Business only (`MixinApi.isOnCall`); the maker
resolution narrows its house on `isBusiness`. A watch that one day has two
clerks to choose between composes `OnCallMixin` without becoming a
Business. The persisted field is still `call`.

### Being called breaks off what you were doing

The chosen maker's `preemptFor('called')` cuts whatever yields to being
called, the break-off is narrated as **one act** (*"Tolla Ninthall sets aside what she
was doing and comes over."*) and `requestBeat()` wakes them to re-decide the
moment the drink is served. ⚠ Importance flows one way: a call preempts a
task, and a task never defers a call. A `critical` body need that should
beat a call is deferred design, in `call-slate`.

### Naming a house (naming overhaul, 2026-11)

`job apply`, `job quit` and `clock` name a house among the ones in hand —
`EmploymentApi.organizationNamed(text, paths)` over the openings here or
your employers, by the one naming rule. ⚠ Two things stay open: the
`~employers` / `~business` relations were not minted, and `findOrganization`
is still a global name read for the record verbs (`chronicle`,
`competence`) and `house appoint`. The end state is *organizations are
reached by relation, else by path; no global name search*
([one-resolution-rule-slate](../slates/tech-debt/one-resolution-rule-slate.md) § 7).

### Two houses in one room

`resolveMaker` declines `ambiguous-house` when the able candidates belong to
different houses, rather than routing the call to whichever one
`getContents()` happened to yield first. Every shipped venue has one house
per room; the refusal is there so the first shared room is a conversation
rather than a silent coin-flip.

## Presence and cover — on the roster tick

Presence is a **consequence** of employment state, so it belongs to the
thing that owns the state. ⭐⭐ Until the agent-coordination build it lived
in two brains (`shifts`, `covers`) polling every 30 seconds to notice an
**hourly** flip — 22 timer fires a minute across eleven rows to catch up
with something that changes at most once a game hour. **The flip is the
event; a poll in front of it was only ever latency.** Both brains are
retired.

- **The move** — `tickBusiness` teleports an assignee on each transition:
  off→on to the seat's **`station`** (a new optional field on a
  `rosterSlot`), defaulting to the house's first `operatingLocations`
  entry. ⭐ Off shift is the **hand's** answer since cast-in-winter W5
  (`Employed.offShiftPlacement()`; `Business.offShift` is deleted): an NPC
  answers from its **`presence`** (`lib/npc/Presence`, D17 — `as: live |
  watched | role`, `offShift: out | here | <place>`, defaulted by the
  rung: a Cast is `watched`/`out`, an Extra a `role`), and everyone else
  — a player, an animal on a roster — stays where the shift left them.
  A hand going `out` goes where its own hours call it
  (`Behaved.calledToAt` — a `frequents` window open), else **leaves the
  narrative** — `ContainmentApi.move(hand, null)` with a departure line
  (and out of the story is out of time, spatial.md § D7). `home` goes to
  its place. A hand whose house used to say nothing and should stay says
  `presence: { offShift: here }` on its own row (the Hollow Mere hands,
  the testbed smith). At each shift start `Employed.beginsShift()` runs:
  a role gets a fresh body (`NPC.refreshBody`).
  ⭐ `station` exists because a house may operate two rooms: the
  Hearthworks default is the smithy, so the **cook's seat** says
  `station: …/cookhouse`. A cook sent to the forge is the silent wrongness
  the field prevents.
  ⚠ It is a field on the **employer**, not config on each person's row. It
  used to be the same two paths repeated in every cast member's `shifts`
  config — four rows all saying the same off-shift path — which is the
  shape that lets one of them say something different by accident.
- ⭐⭐ **A ROUND is roster slots** (repair D13, 2026-10-17). One assignee
  holding one seat on several slots is ONE shift: `tickBusiness` groups
  the slots by assignee + seat, is on while any slot's window is (the
  first in file order — `lint:openings` refuses two that overlap, days ×
  hours × seasons), begins the shift once, ends it once, and moves the
  assignee to the current slot's `station` when the hour moves the round
  on. `Roster.evaluate` per slot stays the one on-test. Where each round
  last LANDED is a cache on the logic (`shiftStations`: the slot and the
  path it reached), so a stop that is not standing — the hourly move is
  live-only — falls back to the house's room and is taken on a later
  pass, and a restart re-moves once. ⚠ Evaluated per slot, a later
  slot's off-turn used to end the shift an earlier slot had just begun.
  The tinker's round (five stops) is the shipped one; a postman's or a
  roadmender's is the same rows. Walking between stops when watched is
  a deferred seam (`trade-roster-slate`).
  ⭐ **A round with no premises of its own** (the ash round trades on
  other houses' ground, so `operatingLocations: []`) is stood up where its
  hand is cast and at every station (the location graph's `house`
  attachment), and **an absent hand is fetched to a stop that is
  standing**: `tickBusiness` loads the assignee only when the station the
  clock has him at is live, meaning somebody is there to see him. That is
  load-on-use from the observer's side, never a load for a stop nobody
  stands in (potash, 2026-10-21: the ash-man was evicted from home and
  his round ran with nobody on it).
- ⛔ **`Offstage` is retired** (persistence-model D15, 2026-11-24). It was
  an off-shift parking ROOM (`OffstageMixin`, `platform/place/Offstage`,
  one row per venue) — a place meaning "nowhere". Nowhere is null: the
  world still conserves identity (an off-duty hand is never destroyed and
  respawned), it simply has no environment until it is called back. The
  nine venue rows and the lounge's are deleted, each house says
  `offShift: out`, and the ice company's hands walk to the shed on a
  `frequents` spec instead.
- **Cover, on demand** — `reconcileCover` runs at the **end** of
  `tickBusiness`, which means it also runs on `ensureOperatorAt`: ⭐⭐ **the
  proprietor steps behind an empty bar when somebody orders**, not up to a
  game-hour later. That is what the retired brain's presence-gating was
  approximating, and it is why the move off a 30 s poll onto a game-hour
  tick costs nothing.
  It asks the question **of the house**: is any rostered holder of a
  `fulfills` seat on shift anywhere this house operates? ⚠ The old brain
  asked *is another on-shift maker in MY room*, which made cover a question
  about where the proprietor happened to be standing — a proprietor in the
  back office concluded the bar was unattended. If nobody is tending,
  `business.beginCover(proprietor, now)` upserts a **transient, on-shift**
  Employment against the first **`fulfills`** Position, and the proprietor
  is moved to that seat's station. A cover is a shift: stand where the
  work is.
  ⭐ The seat a cover covers is a fulfilling one: a proprietor steps behind
  the bar to serve, not into the bookkeeping. Unpaid by construction (the
  wage settlement skips a proprietor-held Employment, and the tick never
  governs the proprietor). `endCover` drops it when a rostered bartender is
  back on. ⭐ Only somebody whose seat **serves the same discipline** answers for
  it: a cook in the kitchen leaves the bar uncovered, and a house's
  other trades are never covered. A house with **no** fulfilling seat is never covered — there is
  nothing to cover.
  ⚠⚠ **A proprietor rostered on a FULFILLING seat of her own house never
  covers** (owner's ruling, 2026-10-17; narrowed by culture-language D8d). Two builds found the same defect the
  same week — the Hearthworks (Berta owns the smithy and is its smith)
  and storage-and-ice's ice company (its keeper is its proprietor): a
  cover record and a rostered one are the same shape, so the reconcile
  read her own shift as a cover and, whenever another hand was on, ended
  it — and `endCover` drops the house's whole record, so she stood at
  her own forge employed by nobody. `reconcileCover` returns early when
  the proprietor is rostered on a **fulfilling** seat: she is the roster's,
  works her shift and goes home, and a house whose owner is its only smith
  SHUTS outside her hours.
  ⭐⭐ **The rail cover for a proprietor rostered on a seat that serves
  nothing** (culture-language D8d, option (i)). Dave holds the bar's
  `owner` seat (in the office) on his own roster, and the bar still gets
  him when nobody rostered on a fulfilling seat is on shift — any hour,
  his own or not: it is an emergency (*"Tolla absent on a weekday open:
  Dave covers the rail"*). One actor holds one record per house, so
  `beginCover` **keeps** his own record (transient, on the house) and
  `endCover` **gives it back**; the reconcile then moves him to that
  seat's station on shift, or out of the story off it. *Covering* is read
  as *on shift in a fulfilling seat*, so his own shift is never mistaken
  for a cover. While a record sits in a seat the assignee is not rostered
  for (the cover), the tick leaves that assignee's rounds alone. ⚠ P32: a
  restart mid-cover keeps nothing; the cover's record is dropped at its
  end and the roster re-mints his seat on its next pass.
  ⭐ **One record, every seat** (W8). A hand rostered on two seats of one
  house (Bev: the Friday swing as a bartender, the weekend open's
  clipboard as head bartender) is on shift while ANY of her slots is, so
  the round of the seat whose slot is off leaves her alone; her
  `bartender` slots come first in the file, so the record the tick mints
  is the seat that pays.
  Tests: `platform/idea/api/__tests__/EmploymentLogic.shiftMove.test.ts`
  (the move, the station, off shift, cover both ways), plus one content
  test per venue (`world/<venue>/__tests__/offstage.test.ts` — the file
  name is historical; it asserts `offShift: out` and no parking room).
- **`restocks`** (libations) — the keeper reads the par sheet and posts
  the shortfall as goods orders; an order's reward is the goods at the
  supplier's posted prices, and the duty's `reward` (3z) is the carriage
  the house's ONE courier run pays, kept open beside the orders while
  anything needs fetching from a supplier (front-page D83;
  [contract.md § The courier run](./contract.md#-the-courier-run--one-per-house-front-page-d83),
  [logistics.md](./logistics.md)); **`consigns`** — a producer's floor hand carries stock
  to a distributor's counter and consigns it as the business. A floor that
  also holds the house's own INPUTS names what it makes in `carries:`
  (template paths; absent, every chattel good) — the Sugar House buys raw
  sugar in to refine, and its hand hauled the 20 kg feedstock blocks out to
  sell until it did (sugar build). Both are
  kernel, generic, and drive the **literal verbs** through
  `CommandApi.forceCommand` (`wallet use house`, `buy`, `put … on`,
  `pour … into`, `get`, `wash`; `get`, `shelf consign … --ask`) — nothing an NPC
  does is unavailable to a player. See [behavior.md](./behavior.md) and
  [retail.md](./retail.md).

## ⭐ The house account in the wallet, and the par manifest (libations)

> **The wallet's active account is the principal you trade as.**

The one kernel gap the bar's supply chain needed was *a purchase paid
from a business account*. No custodial shape was needed: a
`PaymentCredential` is a set of linked account ids and an active pointer,
and settlement never checks that the payer *owns* the routing account
(it checks `authorize` and balance only). So the conferral is a **link**:

- **`actor.buysFor(): Promise<BusinessStuff[]>`** — every
  Business where the actor holds a non-exited `purchases` position, plus
  the one whose proprietor they are.
- **`wallet use house`** (`WalletUseController`) — resolves the house via
  `buysFor`: the business operating **here** (`businessAt`), else the
  single one, else `ambiguous-house` (names them); links its operating
  account into the holder's credential and makes it active
  (`not-staff` / `no-venue-account` otherwise). Bare `wallet` names a
  house account as such ("the house account of Dave's Bar").
- While active: **`buy` stamps the chattel to the business**
  (`BuyController` reads `receipt.accountId` → `BankingApi.ownerKeyOf`
  → a live `Business` → `ChattelApi.stamp(item, business)`, the
  `organization` owner arm; "for Dave's Bar" in the scene); **`shelf consign`
  consigns as the business** (the listing's `consignorKey` is the
  business path, its operating account is the payout; an unstamped good
  the hand holds is stamped to the business first). `house stock` /
  `house par` act on that business.
- **`job quit`** (`platform/idea/cmd/work/JobQuitController.ts`, `job quit
  [<business>]`) is the player's way out; `actor.quitJob` / `org.dismiss`
  unlink the operating account (`BankingApi.unlinkAccount`), and a relog
  re-clones the wallet app, so the link never outlives the position.
  Both are async now.
- **The house card** — NPCs run no `installDefaultLoadout` (no implant,
  no wallet app), so the NPC shape of the same conferral is a
  **`PaymentCard`** linked to the operating account, dealt into the
  holder's inventory at `house appoint` / roster materialization when the
  position has `purchases: true` and the holder is not an Avatar
  (`issueHouseCardImpl`, idempotent, `UNCAPPED` — seat authority, not a
  number). Same credential kind, same `wallet use house`, same `buy`.
  Players get nothing minted. ⚠ It is the house's: a hand's own lunch goes on their own
  card (`props:`), which is looked for first and says whose money it is at each purchase.
  ⭐ **The card works only for its holder**
  (money-sweep Q3): a card on a house's account pays only when the
  presenter `buysFor` that house, so a card picked up off a counter or a
  corpse pays for nobody; death and leaving unlink it.
- ⭐ **`issuedBy`** (alpha-places W11) — what a seat may ask an **issuer**
  to hand its holder on hiring: `issuedBy: [<path>, …]` on the
  `Position`, named beside `hiredBy` (a list of `/`-rooted paths; a
  non-list or a non-path entry throws at the factory). `hireImpl`, after
  the house card, stands each path up on use (`StuffApi.singleton`) and
  asks it through the kernel protocol **`SeatIssuerMixin`**
  (`lib/employment/SeatIssuer.ts`, `_mixinKind = 'protocol'`,
  `MixinApi.isSeatIssuer`): `issueOnJoining(holder, organization,
  positionKey)`, which answers the one line the holder is told of it (or
  `null`) — `appoint` tells each line to the holder's live body AFTER the
  admission notice (an absent holder finds the thing in hand; nothing is
  owed at sign-in). What is handed over, and whether the holder qualifies,
  are the issuer's own business — employment names no issuer's class.
  Once per hire (`house appoint`, `job apply` decided); **never** on the
  roster tick (`ensureRostered`), which re-asserts a standing state rather
  than marking a joining. No event. ⚠ The hire is already recorded when
  the issuers are asked, and an issue comes WITH the seat rather than
  gating it — so a path that is not an issuer, does not stand up, or
  throws is a `content-error` diagnostic on the organization's path and
  the next issuer is still asked; the hire stands. The protocol's default
  throws (a seat naming an issuer that answers nothing is a content
  error). ⭐ **The TPA Authority is the first issuer** (`TeleportAuthority`,
  the tpa pack's Business): the Moderators' Guild's `member` seat names it,
  and a new member is handed the ticket to Saxonberg the guild's agency
  grants ([fasttravel.md § Ticket agencies](./fasttravel.md)). The kernel's
  own seat issues (keys, the house card) stay where their data lives;
  folding them in is open.

**`house`** (`HouseBookController` · `HousePnlController` · `HousePayrollController` · `HouseRosterController`, over `HouseControllerBase`) no longer carries `requiresWizard` — that
is the TypeScript code-trust axis and nothing else; venue authority is
the SEAT (`resolveHouse`: the business here if the giver `holdsPosition`
or `isProprietorOf`, else `buysFor(giver)[0]`, else `not-staff`).
`house par <category> <level> [--grade <band>] [--from <business>]` edits
the manifest (unit from the suffix — `6L`, `5kg`, bare = count; `0`
strikes the line). `house stock` emits the sheet as prose and shows the
live `stock` card on a screen ([display.md](./display.md); `no-display`
without one).

**`business.stockSheetFor(viewer): StockSheetLine[]`**
(`{ line, onHand, shortfall }`) — for each par line, the on-hand total
over the goods the **viewer perceives** from where they stand
(inventory + location, descending open containers — a bottle in a rack,
a lime in a crate — never sealed ones, filtered by
`PerceptionApi.perceives`). One function, two consumers: the controller
and the `restocks` brain. `goodsFor(viewer, category)` returns the
matching items so a buyer can name what to `buy`.

⭐⭐ **The matcher itself lives in one place** —
`lib/employment/CategoryMeasure` — and answers both *does this count
against the category* and *how much of the unit is it*. The sheet, the
keeper's exemplar scan, the carter's crate finder and a `supply`
contract's tally all read it. ⚠ There were FOUR copies of that question
and two were wrong in different ways: one read a bottle's **vessel
kind** as its par category (so no bulk line ever matched), and one bound
a template path (so *eight of that exact row* was the only way to
satisfy an order for six liters). A business is denominated in category
and unit; everything it handles is denominated in objects; the
translation is where it kept going wrong.

`Business.parLines` (persistent + authorable; `getParLines` /
`setParLine` / `removeParLine`). The lounge's `business.yaml` authors 46
lines (the vinegar line joined with the fermentation build — the cook
buys the failure path), every bought line
`supplier: /world/terminus/city/counting-houses/distributor/idea/business` (the distributor's own
pack since fermentation D10);
glassware lines carry no supplier (nobody consigns glasses yet, so
breakage shows as shortfall the brain cannot buy back).

### ⚠⚠ A supplier is found by the ROOM its counter stands in

A par line names a `supplier`, and `restocks` turns that path into a
place a hauler can go and buy: `counterRoomOf` walks the supplier
business's `operatingLocations` for one that **holds a `Stock` or a
`ConsignmentShelf`**, and that room becomes the order's `--from`. A
counter FIXTURE is not that room — its own contents are its goods — so a
house that lists only its counter is not a supplier at all, and the
whole bucket is dropped with a `continue`.

⭐ **The failure is completely silent.** The brain declines nothing (it
never reaches `job post`), the dispatch log prints declines only, and the
row suite asserts rows. The trades-and-labor build lost the tailor's
cloth order — and with it its own *work from more than one supplier*
acceptance criterion — to exactly this, and found it only by reading
`contracts` out of Mongo on a live world.

⚠ So **list the room as well as the fixture**; the cash-and-carry's row
is the shipped precedent (`.../distributor/thing/counter` *and*
`.../counting-houses/cash-and-carry`). `lint:openings` arm 5 holds it:
every `parLines[].supplier` must resolve to a house whose operating
locations include a room something props a counter into.

**No player path to the seat — for now** (owner, 2026-11-28: *"I dont
care about player staff at all until we figure out how to make NPCs
work"*). The keeper seat became the **head-bartender** seat (Tolla's and Bev's; its
`restocks` is the seat's duty, Dave covers it — § A seat's duties and
kit), and Dave's *"Looking for work?"* branch, which ran `house appoint
$player to keeper` as Dave, was removed by the agents pass. The
`dispatch` dialogue effect it used is unchanged
([npc-dialogue.md](./npc-dialogue.md)).

## Tips — the tip jar (`tip` / `collect`)

Tips are **physical cash**, two routes, never the bar's P&L:

- **`TipJar`** — a `Container` `Thing` fixture (`platform/thing/TipJar` —
  a commons class, a jar is a jar) that holds `Coin`, `Detailed` so it
  fills visibly. Affords `tip` + `collect` from the environment bucket
  (the `Menu` affordance pattern). The *template* is the hospitality
  trade's (`/trade/hospitality/thing/tip-jar`); the lounge's bar
  `props:` an instance onto its back-bar.
- **`tip <amount> [--eft]`** — **cash** (default): `BankingApi.settle` cash
  moves coin patron→jar, off every ledger (anonymous, the under-the-counter
  take). **EFT** (`--eft`, or the automatic fallback when the patron lacks
  coin — and only then: `settle` throws a typed `SettleRefused`, and any
  other reason is said, never its exception text; C46, controller-liquidity
  W7c): `BankingApi.transfer` patron→the on-shift server's account —
  recorded on the *server's* ledger, the bar account untouched. The patron
  is never blocked; the cash/EFT choice is the anonymous-vs-recorded story.
- **`collect`** — the on-shift bartender scoops the whole jar into their
  holdings, gated on `Employed.isFulfilling()` (on-shift-aware); the line
  names the jar's VALUE (it reported pieces as hundredths once coin became
  one piece at the ledger's unit). Per-shift
  attribution falls out — whoever's on shift empties it. NPC auto-collect at
  shift-end is a deferred beat.
- **`tipRecipientFor(patron)`** — the present on-shift server (the
  `resolveMaker` scan, one cardinality across), shared by the EFT route and
  `collect`'s gate.

## The Business stands up lazily (derived, no hook)

⭐ **An unvisited venue mints nothing.** Wage settlement runs only for
stood-up businesses, so a ghost venue causes no wage inflation. Lazy
standup is economically load-bearing, not a performance nicety — and it
is residency's symmetric partner: fault in on demand, evict the cold
tail (graduated from the content-packs slate, 2026-09).

A Business is **not** stood up by a `onCreate` hook (the old
`Bar.onCreate` / `TicketClerk` clones are gone) nor a manifest entry. It
stands up **lazily**, derived from its own `operatingLocations`, on the first
`ensureOperatorAt(fixture)` query — an order at the bar, a fare at a terminal
(see **Fixture-keyed attribution + derived lazy standup** above). Idempotent
(`singletonOrClone`); the roster tick's live-scan processes it once live. A
context with no Business template for a fixture resolves to null and falls
back gracefully. The **city budget** (Terminus) and the **frontier settlement
budget** (the newbie-wilds crossroads) both stand up this way — each names its
own terminal fixture in `operatingLocations`.

## Fixture resolution goes through MQL

The affording-fixture resolvers enumerate the room via the MQL **`peers`
seed** and filter by **type/capability**, not a hand-rolled containment
scan: `TipJar.resolveIn` / `Menu.resolveIn` statics
(`MqlApi.resolveMany('peers').stuff.find(instanceof …)`, commandSource
affordance fast-path kept) and `BankingControllerBase.resolveBank` /
`presentBartender` (`.find(isBank / isFulfilling)`). Matching by type means a
honey jar on the same back-bar can't win on the `jar` keyword; the
`instanceof`/capability filter is the interim type check a future MQL
type-predicate subsumes. `resolveVenue` stays `context.location` (the room
the actor stands in), not a scan.

## Cast (`domain/lounge/`)

Dave → pure **proprietor** (the `proprietorPath` edge on the Business seed;
no roster slot then — the `owner` seat came later, and the tick's cover
reconcile is still what puts him behind the bar when nobody rostered is
tending, § Cover). The staff → roster **assignees** (since
culture-language W8 the five bartenders — Tolla Ninthall, Ambrose Ennick,
Wren Harrowtide, Bev Castellane, Jory Merrow — on the six-seat roster:
three 8-hour shifts, every hour rostered, two on the Friday swing, the
sixth seat open; a close is two windows across midnight); each keeps
`class: /platform/agent/Cast` — ⭐ plain `Cast` since the maker marker
retired; what lets the one on shift serve is the house's `fulfills` SEAT —
drops its
`shifts` schedule, carries no employment block (materialized by the tick).
The Business seed (`/world/lounge/idea/business`) authors the `bartender`
Position (`fulfills: [bartending]`, `wageRate` a tuning placeholder), the
roster, and `operatingLocations: [/world/lounge/place/bar]`. Positions
are rows on a Business — there is no industry-level position artifact,
so the hospitality trade ships none and the venue keeps them.

## Compensation bases (the arrangement generalization)

A `Position` now carries an optional **compensation term** —
`PositionData.compensation?: { basis, rate?, share? }`
(`lib/employment/Compensation.ts`, `COMP_BASES`) — the work-contracts
build's arrangement schema landing: every business model is authored as
**terms on the arrangement, never a new subsystem**. The four-basis
model:

1. **time** — pay for *holding a maintain clause* (the shipped wage:
   `wageRate × shift-hours` at the on→off boundary; the employer bears
   demand risk). **The default reading of an absent `compensation`** —
   `Position.fromData` never materializes a default, so legacy seed
   blobs round-trip byte-identically and the shipped time-wage path is
   untouched except one guard: a non-time basis accrues **no** shift
   wage (pinned by `employment-wages` / `bar-loop` /
   `city-budget-wage` and the in-file `comp-bases` regression).
2. **per-settlement** (piece-rate — the miner's basis; the worker bears
   demand risk): `EmploymentApi.settlePiecework(business, employeeKey,
   units)` verifies the participant relationship (a live Employment at
   the business whose Position basis is `per-settlement`) and pays
   `units × rate` as a **`wage`/`piecework`** posting from the Business
   account (an unbanked player is refused — see below). No shipped venue consumes
   it yet — the mine is the named future consumer; it is exercised
   against a test Business (the systems-over-content stance: no fake
   venue authored to demo it).
3. **share-of-flow** (commission/royalty — the consignment/corpo-royalty
   split, now nameable on an employment arrangement):
   `EmploymentApi.flowSplitsFor(business, amount)` yields one
   remittance split per live share-of-flow Employment
   (`floor(share × amount)`, category **`commission`**, Σ capped below
   the flow), wired live at the one revenue seam —
   `OrderController` appends them to the drink `Charge` before
   `BankingApi.settle`. Empty for all shipped content (no authored
   Position carries the basis) — byte-identical today, the same trick
   the consignment split proved.
4. **residual** — **not a clause at all**: ownership, the P&L
   remainder — the proprietor's **draw** (`BankingApi.payDraw`, the
   `house draw <amount>` subcommand; the business resolves *from*
   the acting proprietor via `businessOfProprietor`, nothing to spoof).
   A distinct, **solvency-checked** `draw` leg kind — never silently a
   wage; see [banking.md](./banking.md) § The leg-kind vocabulary.

**Custody is authored + derived, never defaulted.** A Business carries
`banksAt` (where a company banks — a term of its arrangement; a house that
names none uses its ground's coffers, [banking.md](./banking.md) § Coffers),
and every account touchpoint routes through
`EmploymentApi.operatingAccountOf(business)`. ⭐ **A SALE settles through
`EmploymentApi.settleSale(venuePath, amount, taxable, reason, splits?)`**
— the one path `buy` and `order` both run (it stands the operator up,
resolves the account, appends the venue's share-of-flow splits + any the
caller carries, and settles by `settle`'s `any` kind with the demo tax on
the taxable slice as legs of the SAME posting — one sale, one transaction
id; a throw that is not a `Refusal` propagates rather than reading as "on
the house"); it replaced a hand-rolled copy in each retail controller
(retail.md). A worker who is not a player is paid into their ground's
coffers; a **player is never silently signed
up** — an unbanked player's shift wage is paid in coin or owed (§ `clock
on` / `clock off`), a piecework settle refuses, a flow-split doesn't fire,
until they open their own account at a branch. See [banking.md](./banking.md) § Every
account names a real custodian.

The gig half of the work system (clauses, escrow, the job board, the
two-beat turn-in) lives in [contract.md](./contract.md).

## Deferred seams (named, not placeholders)

- **Player tending** — ✅ **CLOSED** by the trades-and-labor build. It was
  blocked by build-time `MakerMixin` composition on `Avatar`; retiring the
  marker removed the block entirely, because `isFulfilling` composes
  nothing and an Avatar answers it identically to an NPC. A player on shift
  in a `fulfills` seat IS the resolved maker. ⚠ What `order` then asks of a
  *player* maker — craft it yourself, or the engine crafts as you — is
  crafting.md's question, not this one's.
- **Hire/fire drivers** beyond Dave's cover (a fuller management brain) — the
  `house appoint`/`fire` Api exists; v1 driver is seed authoring + the tick's cover
  reconcile.
- **The `patronize`/recirculation loop** — off-shift staff at the rail
  ordering/paying/tipping; restores the three-way presence (`railStool`).
- **Shift-change ritual** (count-out / reconcile / handoff), **per-drink tip
  attribution** (route to the `CraftedMixin.maker` of the last drink),
  **multi-tender coverage** (`required-on-shift > 1`), and NPC
  **auto-collect** at shift-end.

## ⭐ Who answers for you — `institutionPath` (2026-09)

`EmployedMixin` carries one thing that is not employment: the **standing
party that fields an actor**, which the harm ledger stamps onto every row
as `killerFor` / `victimFor` ([accountability.md](./accountability.md)).

```
institutionPath() =  an authored `institution:`  →  the employer  →  null
```

⚠⚠ **It is not `directedBy`** — that is *episodic* (a captain's recorded
order began this act) where this is *standing* (you are fielded by X,
order or no order). A guard acting for the watch was not *directed* by
the watch on this occasion, and conflating them would make every
institutional act read as a command.

⚠ **Resolved from the DECLARED affiliation, never the current
location.** A guard who walks into a tavern does not become the tavern's.

⚠ **Synchronous, and that is load-bearing** — combat appends its
accountability rows in the *synchronous* prefix of the beat, because the
coup choreography reads the ledger in the same turn as the killing blow.
That is also why the design's third tier (`ParcelApi.ownerOf(<declared
home>)`) is deferred: it is async, it has no consumer today
(`_domicileAddress` is authored on exactly one row in the shipped world,
and she is employed), and two of the three owner kinds would be wrong
anyway — a wizard `group` and a `player` are not institutions.

⭐ **Tier 2 was free.** The identity build expected to have to write the
person→organization reverse lookup (`organization → people` shipped;
`person → organization` did not). `getActiveEmployment()` was already it.

⚠ It shipped as its own `AffiliatedMixin` and was **folded in during
review**: a mixin whose composers are exactly one class (`Character`) is
the mixin-on-the-wrong-host tell, and both shipped tiers are
authored-or-employment. Split it back out if a third tier over ground
title lands, or if a non-employable host ever needs fielding — by then
there is a second composer to justify it.

⚠⚠ **Only a BUSINESS roster materializes an `Employment` record.** The
roster tick enumerates `mixin.BusinessMixin` and nothing else, so a plain
`Organization`'s `rosterSlots:` resolves to nothing at runtime — which is
why a role fielded by a body that does not trade (a watch) states its
`institution:` outright, and why `lint:identity` credits only the former.

## A wage is a loan or a refusal; vacancy and closure (economic bootstrap, 2026-09)

> Full treatment: [credit.md](./credit.md).

- **`EmploymentApi.payHouseWage(business, workerKey, amount, category?,
  memo?)`** is the one seam a house pays a wage through (the roster tick,
  `clock`, `house payroll`): arrears first — **claimed** off the book before
  the money moves and put back if it does not land, so two settlements for
  one worker never pay them twice; a rung-2 working-capital draw where the
  house's ledger has earned one; else the wage is REFUSED, recorded on
  `Business.payrollArrears` with the worker as creditor by name, and the
  proprietor told. A landed wage discharges the worker's Arrival Note.
- ⭐ **`house payroll <worker> <amount>` is bounded** (money-sweep Q3,
  `EmploymentApi.payroll`): only someone on the house's roster
  (`payroll-not-on-roster` — *"Iffy doesn't work here."*), and only up to
  the wages the house owes them in arrears (`payroll-over-owed` — *"Iffy is
  owed ⊙6.00; paying more is for whoever appointed you."*). An open
  shift's accrual is not counted (paying it would double the shift's own
  settlement). A worker with no account is paid in coin. And nobody who
  holds a seat at a house, or keeps it, may claim, fulfill or complete a
  bounty that house posted (`opensBooksTo` — the house would be paying its
  own; [contract.md](./contract.md)).
  `Business.charter: [bank]` marks the one chartered lender.
- **The opening advance**: `operatingAccountOf` asks
  `ContractApi.openingAdvance(businessPath)` on a history-less account — a
  0% loan from the treasury of what the house's OWN row names
  (`openingAdvance`, whole zorkmids; none = it opens on nothing), and only
  when a pack ships that row (its `sourcePack` stamp).
  ⚠ No shipped row names one since alpha-money W9, whose W10 deletes it.
- **`Business.getAccountPath()` and `Organization.getOrganizationPath()`
  read the IDENTITY path** (a content row's template path; a minted
  business's own — the rented stall), and the employment-record write
  contract keys on it too.
- **`vacated`** joins the statuses (`EXITED_STATUSES`): a member holder
  away past `employment.absenceVacatesAfterDays` is vacated by
  `EmploymentApi.vacate(actor)` — run by `bringCurrent(business)` (the
  roster tick for every house; `ensureOperatorAt` and `house roster` for
  one) for a lingering holder, and by the estate touch at a return. A
  terminal exit the roster never resurrects; the house card leaves the
  wallet.
- **The closed sign** — `Business.isClosed()` / `setClosed()`, written by
  `bringCurrent`: every principal who could run the house (the entity
  member, every member holder) away past `estate.dormantAfterDays`, and no
  NPC on a position. The counter's `requestAttention` answers `closed`,
  `tickBusiness` runs no shifts, the account refuses outflows. An NPC-run
  house never closes.
- **`house`** grew `book` (loans, terms payable, arrears), `price <thing>
  <ask>`, `roster` (the chart: holders, on/off shift, `vacant`, the closed
  sign), and `stockSheetFor` unions the operated counters' supplied lines.
  `resolveHouse` matches a business operating a FIXTURE in the room (the
  bank's counter in the hall), not only the room.

### ⭐ The unpaid hand walks off (sugar, 2026-10)

A refused wage is a **fact the payroll reports**; what to do about it is
the **worker's decision**. `settleShiftWageImpl` is where both shift ends
settle (the roster tick and `clock off`), and an ending settles through it too. On an `insufficient-funds`
refusal it calls `worker.onWageRefused(business, owed, oldestAt, now)`,
reading the book through `Business.arrearsOwedTo(workerKey)`. A person is
told what stands owed to them by name. A hired NPC works on until the
oldest unpaid wage is older than `employment.unpaidStandGameDays` (grain,
seeded `"3"` in `treasury.yaml`), then quits and says so to the room. A
quit is terminal: the roster tick skips it, and `endShift` will not
overwrite it.

**The vacancy is derived from the roster.** `openingsFor` is
`max(headcount, distinct rostered assignees) − holders`, so a rostered
seat is a place whether or not the Position authored a `headcount`. A
hand who walks off leaves an opening that the help-wanted sign and
`job apply` already read. The opening appears only on positive evidence
(the hand's own `job quit` record), so an unloaded NPC never shows as a
phantom vacancy.

This came from the unfree-labor slate: nobody works for nothing by
accident.

## History

Built phase-by-phase (Jul 2026, `3785a763..4f24c15a`) from a since-retired
plan. Notable design→implementation shifts:

- `MixinApi.isMaker` was **not** active-aware (the plan's one load-bearing
  assumption); the fix routed it through `isActive` (flipping both consumers
  at once) rather than the surgical fallback. ⚠ Historical: `isMaker` and
  `MakerMixin` were retired by the trades-and-labor build — see *Capability
  grant* above.
- The `EmployedMixin` mutators were first gated `ApiOnly`; the antipattern
  sweep (Jul 2026) re-gated them to the participant contract above and
  moved the transitions onto `BusinessMixin`.
- `OrderController` income re-keyed to the Business account too (the plan
  only named `HouseController`) — required for a combined P&L.
- The Business stands up **lazily** (derived from `operatingLocations` via
  `ensureOperatorAt`) rather than a bootstrap manifest entry or a
  `onCreate` clone, and fixture resolution moved to MQL `peers` + type
  filter (both from MR review; the lazy standup finalized in the Terminus
  build).

> **Work-contracts build (`3969a34e..d8389518`).** Added the
> compensation-bases section above (the `compensation` term on
> `Position`, `settlePiecework`/`flowSplitsFor`, the draw), the authored
> **`banksAt`** custody term + `operatingAccountOf` seam. The gig half lives in
> [contract.md](./contract.md).

> **Organizations build.** Factored the org chart out of `Business` into
> `OrganizationMixin`, generalized `proprietorPath` into the polymorphic
> **appointing authority**, added nesting and the **`house appoint`** verb, and
> renamed `Employment.businessPath` → `organizationPath` (legacy key still
> read on hydration; no migration). The Business half — `banksAt`,
> `operatingLocations`, the P&L account, wage settlement — is unchanged,
> and no existing assertion in the employment, Dave's Bar, civics,
> Terminus or banking suites was edited. Its first consumer is the press
> substrate ([press.md](./press.md)); the obvious next one is `Corpo`,
> which cannot answer *who runs Veshko?* while positions live only on
> Businesses.
- **2026-11-28 — the agents pass** (MR !695): a seat carries `duties`, `kit` and `coveredBy`; `NPC.reconcileSeats` is the one join; 57 people's job work and 22 job garments moved from their rows to 46 houses' seats; the lounge's keeper seat became the head-bartender seat and Dave's hiring branch went.

## ⭐ The employee roster — tracked by the worker

*Who works at this organization* used to be answered by reading **every
object in the world** and asking each one whether it held a record here.
It ran on the two hottest money paths — `holdersOf` (every position read)
and `flowSplitsFor` (every revenue moment) — so the cost was the size of
the realm multiplied by how often anybody got paid.

`EmploymentLogic.ROSTER` is a tracker on the
[tracked-collection layer](./tracked-collections.md): identities by the
organization they hold a record at, and by the seat they hold now
(`<organization>#<position>`). `EmploymentApi.employeesOf(path)` is the
read. What is load-bearing about it:

- **Terminal records stay in.** An exit has to be *visible* for
  `holdersByPosition` to suppress the matching authored roster entry, so
  the contract is *everyone with a record*, not *everyone employed*.
- **It is a relation.** Somebody who is not loaded has not left: their entry
  stands when they unload. ⚠ A restart forgets the unloaded, and so
  does the nightly wipe (`TrackedApi.recordsTaken`), because the rebuild reads
  the bodies that are here; a reader that must be right about somebody asks
  the live body.
- **Kept current by its writers.** `EmployedMixin`'s `employments` is an accessor
  pair, so every write lands on the setter — a hire, an exit, the applier's
  bracket-assign, the persistence spine's restore — and the setter reports
  the worker (`TrackedApi.touch(this)`), as every write of the records does.
  `_noteEmploymentChange()` is the witness beside it, for whoever stands on
  the mixin (an NPC reconciles its seats).

Houses are found the same way: `EmploymentLogic.BUSINESSES` keeps every
Business by where it operates and by who proprietors it, and
`ORGANIZATIONS` by the letters of its name and by the people its roster
names (`hand:<path>`).

## Blood-economy build — a Business may publish; a fixture-operated house

`BusinessEntity` now composes `PublisherMixin`: a business that authors a
`feedPath` and names `publishingPositions` keeps a notice board (the
blood window posts shortage notices). `mayPublishAsImpl` fails closed on
an empty `feedPath`, so the forty shipped businesses that author none
publish nothing. ⚠ **A business operates its FIXTURE, not the room**: the
blood window's `operatingLocations` names its counter, and the practice
keeps the ward — the operator-index is last-writer, so two businesses
naming one room would make one unreachable. A roster slot's `station:`
teleports the assignee to the room (the window's registrars station at
the ward, where the fixture stands). ⚠ The par/perception `stockSheetFor`
skips a CLOSED sealable, so a bank reads its vault's own contents (not the
sheet) — see `blood.md` (`DonationBankMixin`).

## A seat with a perceptual effect: the lookout (the maritime build, 2026-10)

The first seat whose holding changes what somebody can SEE. A ship's
house (`Ship.house`) carries a `lookout` position; whoever holds it
**on shift** sees from the masthead (`Structure.sightHeightFor`), and
everyone else from the deck. Read off the shipped roster — `house appoint`,
`clock on` — with nothing about the ship changing.

## ⭐⭐ The hiring driver (the drilling build, 2026-10)

The deferred line *`house appoint`/`fire` exist on the LOGIC and not on the
facade* is struck: a trade supplies the driver now. `trade-drilling`'s
`house appoint <person>` reaches a **reachable** Agent — not an online one — and
calls the public org face (`house appoint`), then the roster primitives under
`SelfOnly`.

⭐ `house appoint` is deliberately **not** widened. `scope: ["~reachable", "~contacts"]` is right
for appointing somebody to an OFFICE, where the appointee has to be able
to accept; a roustabout is not appointed to anything. If a second trade
wants the same word, widen it then — one consumer is not a pattern.

⚠⚠ **A hired hand must be SENT to the work.** `DrillingOutfit.startCrew`
moves them to `station ?? operatingLocations[0]`, which is
the shift move's own rule re-stated because the facade does not expose
it and a hire is not a shift flip. The first version did not, on the
reasoning that *you hire the person standing in front of you* — true of a
player and **false of every NPC in the realm**, because a brainless hand
does not walk anywhere, which made hiring at a remote work site
unreachable by construction. Found by driving.

⭐ And the seats are authored **on the seed row**, which is what the
no-runtime-setter constraint on `positions` permits rather than blocks:
what seats a business has is a fact about the KIND of business, so one
authored row serves every outfit minted at every siting in the realm.

## Cleanliness: the laundress and the attendant (2026-10-17)

The lavoir's laundry seats a `laundress` (`fulfills: [textiles]`, paid by
the piece); the bathhouse an `attendant` (`personal-services`, by the
hour); Goodkin a `doorman`. `Employed.isOnShiftFor(org)` (storage's shape)
is what a doorman judges by — a SEAT, never presence. A ruined wash is the
HAND's deed. See [cleanliness.md](./cleanliness.md) and [retail.md](./retail.md).

---

- **2026-10-18 (storage-and-ice, MR !378).** Seasonal shift windows
  (`season:` on a `ShiftEntry`, read off the house's local sky);
  `isOnShiftFor`; and a proprietor rostered on her own house never
  covers (`reconcileCover`).

## The seat that keeps a place (sanitation, 2026-12)

`PositionData.keeps?: string[]` — the places a seat keeps to their norm (the cleaner's: the lounge restroom; the norm
is the house rules' — `new Commons(place).upkeep()`, see [sanitation.md](./sanitation.md)). It is
what a shift is judged by: `EmployedMixin` keeps a runtime-only tally from `clock on` (never persisted — a restart
mid-shift is judged on what the places are at `clock off`, which is the same reading), and `judgeShift()` at `clock
off` or an NPC's shift end reads each kept place's band (`Commons.band()`) against its norm and raises one beat — *Just Doing the Job*
or *Letting It Go*. `clock on` / `clock off` for such a seat count in the places it keeps (D111). A duty may stand
down while another holder of its seat is on shift (`tidies`; `Business.isSeatManned`). The cleaner seat on Dave's
Bar is one place, Stew's round the clock, with no player opening (front-page D82), `wageRate: 1` (24 a day; the
house's advance was not re-sized). ⭐ **No seat at Dave's Bar has a player opening** (the owner, 2026-12-25): every
`headcount` equals its rostered hands. See [sanitation.md](./sanitation.md).

## History — off shift is null; the company files its table (2026-11-24)

`origin/master..HEAD` on `build/persistence-model` (MR !654). D15: the
`Offstage` mixin, class and rows retired for `Business.offShift: out` and
`placeOffShift` (a hand off shift is where its own hours call it, else out
of the narrative); `Behaved.calledToAt` + the optional brain static
`callsAt` let the roster tick bring a `frequents` regular in on the hour.
D6: `PersistentBusiness` → `Company`, whose cap table is a filed
`cap-table` paper instead of a record.

## History — the standing build (2026-12, MR !890)

`86db7d5e61..5aa4de33a3` (build/standing): the studio's waged
show-moderator seat was deleted and the Sergeant at Arms' floor deputies
added (W4); the waged, members-only seat the hiring drives need moved to the
Criers' Guild in test-fixtures; the zorkmid rebalance (W11) set Dave's
opening advance to 170z; a restock's reward became the goods at the
supplier's posted prices plus the carriage (`ParLine.rewardPerUnit`
retired).
