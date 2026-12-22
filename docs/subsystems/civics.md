# Civics — diegetic government

The **Government** substrate: governments *inside the fiction* as
plural, authored content. A `Government` is a pure-data reference-
identity (the `Corpo` recipe) authored by a committee; **jurisdiction
is declared on the `Locality`** and derived as a chain over the address
coverage walk; **residency derives from a character's domicile**;
**seats are employment positions**. Seeded by the diegetic-government
design capture ([staging-leftovers § diegetic government](../slates/platform/staging-leftovers-slate.md#1-diegetic-government)
— the two-layer premise, the six enforcement powers, the jargon
standard); the Terminus government stack is
locked in [terminus-city.md §8](../slates/world/eternal-university-drafts-slate.md#210-the-government-stack-locked-2026-07-30). (The
build's requirements + plan were retired at the pre-merge sweep, per
the workflow.)

**The premise (doctrine, not deferral):** the Compact — the real
meta-institution — governs the platform and is singular; diegetic
governments are content, mintable per locality at every tier (realm
included — realms are plural), owned via the property bridge, and
enforceable only through the six landowner powers. **No tier of the
fiction's hierarchy is the Compact's face.** This substrate builds
reads and identity — **no legal machinery** (no statute engine, no
trials, no arrest mechanics): enforcement is content built on existing
substrates, and diegetic justice moves real-substrate value only
through the real chokepoints.

Source: `obj/Government.ts`, `obj/GovernmentCatalogue.ts`,
`platform/idea/api/GovernmentLogic.ts`, `api/government.ts`,
`cmd/civics/government.yaml` + `platform/idea/cmd/civics/Government{List,Residency}Controller.ts` (over `GovernmentControllerBase`).
The meta-side committee concept lives on **`CompactApi`**
(`api/compact.ts`) — see [access.md](./access.md) § The committee.

## The Government Idea + catalogue

`Government` (`obj/Government.ts`, templates under
`<root>/idea/Government/<key>`) is a pure-data leaf `Idea` read from
`template.data`, never cloned live. Fields — every non-identity field a
**durable-string reference into an existing substrate**, never a live
ref:

- `key` (the durable join — a `Locality` declares its government by
  key), `name` (the display name, from `NamedMixin`), `description`;
- `charter` — a document-store path (pointer only in v1: nothing reads
  it yet, no StoredDocument is seeded — deferred);
- `treasury` — a bank-account key (the city points at the shipped
  municipal budget `/world/terminus/idea/budget`);
- `departments` — **organization** templatePaths (an organization's path
  IS its durable key in the employment substrate). ⚠ They were Business
  paths, and that was the conflation the organizations build fixed: a
  registry keeps records and does not trade, and was a Business purely
  because that is where positions lived. Terminus's Registry is still a
  Business and resolves unchanged; new departments name
  `/platform/idea/Organization`.
- `seats` — `{ key, label, department, positionKey }` references: **a
  seat is a position on an organization's chart**, never a second Office
  apparatus (the real polity's code-authored Office substrate is
  deliberately not reused — see the two-staffs contrast below). ⭐ The
  seat/staff line is exactly whether a constitutional document *points
  at* the position: a seat is pointed at, personal staff is not — see
  [employment.md](./employment.md).
- `shipRegister` — the `ShipRegister` row this polity keeps, or `''`
  for none (harbors). A government keeps one if it chooses to; a ship
  entered there flies its flag. It is reached FROM the government
  (`StuffApi.singleton` on the path); nothing searches every register.
  The register, its entries and the flag are [ship.md](./ship.md)'s.
- `standards` — `{ key, value, unit }` measures the polity declares, read
  by the readings that judge against them: `cask` (L — the gauger's
  `measure capacity`, [assembly.md](./assembly.md)) and the **statute
  brick** `brick-length` / `brick-width` / `brick-depth` (Terminus: 9 × 4½ ×
  2¼ in — `measure size`, [ceramics.md](./ceramics.md)). The innermost
  polity that declares a standard is the one it is read against; a seated
  `gauger`'s reading is *of record*. ⭐ The engine records and never
  forbids: an off-standard brick still sells and still lays — the standard
  is what a buyer, a builder or a magistrate takes, and a second polity
  declares its own by rows alone.

`GovernmentCatalogue` (`/platform/idea/catalogue/GovernmentCatalogue`) is
the corpo-recipe data-cache — a **lazy dictionary**: one query on first
use, sync reads, defensive copies, singleton destruct/evict refusals.
⭐ **Stood at boot as `GovernmentApi`'s declared `needs`** (with the
address registry; load-on-use W10 — no pack `boot:` line, and no setter or
act readies it: `Locality.setGovernmentKey`, `ShipRegister.setGovernment`
and `Branded.setBrand` are plain setters). `GovernmentLogic`'s sync reads
throw `DocumentNotResidentError` if it is ever cold.
`GovernmentApi.governmentAt` / `governmentChainAt` are async. Like the
corpo catalogue it has **no auto-invalidate** on template churn beyond
HMR re-clone — a CMS edit to a Government template needs
`dest /platform/idea/catalogue/GovernmentCatalogue`.

## Jurisdiction on the Locality (consent-by-construction)

A `Locality` carries the sparse tier field **`_governmentKey`** (the
third realized tier field — weather pin / climate lean siblings;
`null` is the common case, the setter trims empty to `null`). The
government carries **no claims list**: declaring jurisdiction is
authoring the Locality, which is already title-gated content
authorship (since paths W11 the pen over `/address` is the Surveyor
General's — address.md) — the property-bridge legitimacy rule ("a claim is valid
iff the landowner consents") needs no separate mechanism. Federation
is pointing at an existing key; secession is repointing.

The chain derives per read: resolve the address, walk
`AddressApi.coverageChainOf` (the sync chain sibling of
`coveringLocalityOf`, added by this build), collect declared keys
most-local first, drop `null`s and keys unknown to the catalogue,
dedupe preserving the most-local position, resolve to descriptors.

## The reads (`GovernmentApi`)

| read | sync? | semantics |
|---|---|---|
| `governmentAt(address)` / `governmentChainAt(address)` | async (load-on-use W10; the gate awaits the Api's `needs`) | trie + in-memory catalogue (the `coveringLocalityOf` fast-path doctrine) |
| `subjectTo(scope)` | async | the chain over where the scope IS — what binds a visitor (the full resolve walk's zone step awaits) |
| `residentOf(character)` | sync | the chain over the **domicile** — membership standing (the future franchise/petition/services hook) |
| `domicileAddressOf(character)` | sync | the residence seam's face |
| `holdsSeat(character, govKey, seatKey)` | async | the authority predicate (the `requiresGovernor` analogue as data) — live `Employment` records first (active statuses win; an explicit quit/fired record **suppresses** the roster path — an exit is never resurrected), then the authored roster (the live organization if standing, else the template row — what makes a lazily-stood-up department's seat provable) |
| `seatsOf(govKey)` | async | each seat resolved to its roster holder |

⭐ **Aboard a ship, `subjectTo` asks the SHIP first** (harbors P16): her
rooms stand in her own zone, which no address covers. Her chain is the
port's (where she is made fast, or within 2 km of a landing on her
river) and then her **flag state** — `ship.flagState()`, read off the
register she names (the register she is entered in, never the colors
she flies). At sea it is the flag state's alone; a ship entered in no
register is under nobody's law at sea. The `government` verb aboard
reads the same chain.

**Never-throws:** every read returns `[]`/`null`/`false` off-grid, for
an unclaimed place, an unknown key, or a dead store — no government is
a normal state of the world (the Compact's own future capital district
is *deliberately* extraterritorial this way).

## Residency + the domicile seam

Modeled on real municipal residency-by-domicile: nothing confers
residency, no rows are stamped — `residentOf` derives the chain from
the character's home address. `Character` carries the sparse
`_domicileAddress` (Pattern-A address string, on the Avatar snapshot
via `fieldMeta`'s persistent entries). **Persists-until-replaced is structural**: the
setter ignores clearing writes; a new home overwrites; losing a
dwelling leaves it standing (homelessness is no dwelling, not no civic
identity — asserted in the residence suite: unprovision leaves the
domicile).

Writers are **residence content**: `ProvisionController` stamps the
tenant with `DormRoom.ADDRESS` at lease-grant (best-effort — a stamp
failure never voids the lease). There is no admit-time self-heal for
pre-build tenants (the Warren has no clean view of the mover) — the
known migration gap; a pre-build tenant re-provisioning gets stamped.
NPCs declare `_domicileAddress` in their seeds (Odile, the registrar,
is the exemplar). Multi-residence primary-home designation is deferred
until a second home type exists.

## The flagship — the three-tier Terminus stack

The state-capital model (terminus-city.md §8): three governments, one
re-rooted address chain, jurisdictions never fused:

| tier | Locality (claims) | Government key | built |
|---|---|---|---|
| realm | `terminus` (the root — still the departures-board label) | `terminus-realm` | thin: identity + jurisdiction |
| city | `terminus/city` | `terminus-city` | **wired**: Registry department, Magistrate seat, treasury = the municipal budget |
| campus | `terminus/city/campus` | `eternal-university` | thin (the town-gown layer) |

⭐ **The Terminus rows ship with the `terminus` pack** (idea-rows D16,
2026-12): both localities (`terminus`, `terminus-city`) and both
governments moved out of the platform pack, **keeping their
`/platform/idea/…` paths** — a government's treasury and a register's book
are keyed by those paths, and a path is an identity. A world without the
terminus pack has no Terminus locality or government. Left in the
platform, recorded: the `terminus-city` ship register and its four filed
entries (a pack installs documents at `root + recordKey`, so the terminus
pack cannot ship `/platform/ships/…`; content-packs.md), the reserve's
Terminus counters, the constabulary's Terminus lines, and two kernel
defaults that name Terminus (`DEFAULT_STAGE_FLAG`, `Gus`).

A dorm room (`terminus/city/campus/duncan-hall`) resolves
**[university, city, realm]**; the terminal (`terminus/city/…`)
resolves **[city, realm]** — sparse inheritance on real content. The
**charter-text-vs-template-data split**: the city's full commission
form (Administrator, Treasurer, Watch, Works, Almonry) is charter
*prose* in terminus-city.md §8; the template carries only what is
built — the Registry (a municipal-shape Business at
`/world/terminus/city/registry/business`; Odile double-hats registrar +
Magistrate on a shift-less roster, making `holdsSeat` live-provable)
and its rented annex off the arrival gate's east frontage. The
registry parcel is `terminus`-group-held — a `requires.title` claim of
the transitional `world-seed` pack (`/world/terminus/city/registry`,
`landUse: civic`), since content-packs wave 3 retired `config/parcels.yaml`
and the seeders ([content-packs.md](./content-packs.md)).
Sibling address roots (`counting-houses`, `university-avenue`,
`lounge`, `last-counted-mile`) remain **under no government** —
deliberate closed scope (re-rooting them is city content), not a bug.

## The verb

`government` (the **`civics`** category — the fiction's
governments; deliberately not `governance`, the Compact's category),
universal on Persona, public, read-only: bare/`list` renders the
`subjectTo` chain most-local first (description, departments, seats
with holders, charter, a `mudcmd:` residency link); `residency`
renders the domicile line + `residentOf` chain. Empty chain and
undomiciled paths get honest prose + structured notes. NPCs can
dispatch it (no Interactive assumptions). It ends with a **Local law here**
line for each legal parameter set at or above where you stand that
differs from the realm's (`AppApi.localLawAt` — *sales tax 5% (Market
Street)*; paths W9, [app-settings.md § A legal parameter read at a
place](./app-settings.md)). ⚠ Bare `government` never names the covering
locality otherwise (paths D61 gap).

**Localities live at `/address/<address>`** (paths W11): `Locality` is a
`Zone`, its address is its path below `/address`, and the tree is kept by
the Surveyor General (title over `/address`) — see [address.md](./address.md).

## The two staffs (never merged)

- **Meta staff** — the committee: parcel owners, on the property axis
  (`CompactApi.committeeOf` — the title-holding group IS the committee;
  see access.md). The wizard axis is authoring TypeScript and seats
  nobody on a committee.
- **Diegetic staff** — seat-holders: players or NPCs, on employment
  positions.

Authority moves across the boundary by **swapping the validator on a
verb** (the planned Circulation-Reserve migration: `requiresGovernor` →
a `holdsSeat` check on a future city Treasurer), never by merging the
office systems.

## ⭐⭐ The first public SERVICE — street lighting

The envelope build (2026-09-24) gave the Locality tier something to
*do* with money, and it is deliberately the smallest honest civic act:
**the town lights its streets, and it costs the town something.**

A `Locality` may declare `_publicLighting { costPerStreetNight,
supplier }` — **one figure in one place**, because *a town does not
track lamps; it funds a service, and finds out it is short when the
streets go dark.* Which streets exist and in what order they are lit is
the STREETS' business (the `seniority` in each street's `lighting:`).

At each sunset `AddressApi.settleStreetLighting` walks the realm once,
buckets every street that declares the service by its covering locality,
and hands each extent its own queue in seniority order. The extent then:

1. computes how many street-nights the treasury can cover — **from the
   balance FIRST**, so the refusal is the exception rather than the path;
2. posts **one** `appropriation` leg for `n × costPerStreetNight` through
   the shipped `BankingApi.appropriate`;
3. records which streets its money is lighting tonight.

> ⚠⚠ **A money leg and no goods leg — do not read this as a supply
> chain.** Step 2 is the whole of the transaction: money leaves the
> treasury and lands in the supplier's account. **No oil is consumed, no
> stock depletes, and no lamp-oil good exists in the game** — a lantern's
> `fuel` is an abstract `%` reserve, not a commodity. Terminus names its
> **general store**, which is honest fiction (it stocks the lantern and
> the torch, and a municipal lamp-oil contract with the local merchant is
> how small towns really did it) but is a retailer rather than a producer,
> so the fuel chain `trade-fuel` and extraction shipped sees none of this
> recurring demand.
>
> ⭐ `costPerStreetNight` is named for what it holds — **minor units**. It
> was `fuelPerStreetNight`, which named a quantity and held money;
> renamed at review (2026-09-25) so the honest name is free for the
> energy build's real litres-per-street-night. → `build-4`; the bill it
> inherits is in the envelope plan's deferred seams.

⭐ **The order is written in ADVANCE.** Nobody is judged at the moment of
refusal, because the decision was made before anybody knew there would
be a shortfall — the watershed's rule for a quota, applied to a service.

⭐ **No new banking primitive and no new gate on the money subsystem.**
`appropriate` already has the exact semantics: no acting-owner check,
sourced from the treasury, category `appropriation` — which is the
correct accounting name for public lighting — and it already refuses
when short.

⚠⚠ **One treasury per currency, none per locality.** `TREASURY_PATH` is
`/compact/executive/organization/treasury` and no Locality holds an account, so v1 reads as
*"the realm appropriates for Terminus's lamps"* rather than *"Terminus
pays its own bill"*. The town's **preference** is the extent's, as
designed; the **money** is the realm's until a locality treasury exists.
That is the build's one recorded softening, and its destination is
`livelihood-slate` §7 (the state's appropriation primitive) and
`credit-slate` Q8 (where taxes come from).

⭐ The failure mode is the point, and it is visible in the fiction:
Mayfield Row addresses `terminus/mayfield-row`, **outside** the city, so
its covering locality is the realm — which funds no lighting. The lamp
standards are there and stand cold every night, and `look at the lamps`
says exactly that, which is a different sentence from a street that
never had any.

## Deferred / never

**Never (doctrine):** legal machinery — statute engine, trials, arrest,
sentencing; a Government mixin on Stuff; claims lists on governments.

**Deferred:** the shelter + gaol + Watch content (city content, with
arrest behavior designed against the consent substrate); marriage /
registry record kinds (Documents); seat elections/terms; taxes and
franchise consumption (the residency reads are the hook); a generic
`holdsSeat` validator (extracted at the third consumer, with the
deferred generic office validator); the charter as a readable
StoredDocument; multi-residence primary-home designation; re-rooting
the sibling address roots; the University's institutional detail
(Chancellor, colleges); the realm's ministries; the Compact's capital
district (staging); ⭐ **the operating-scale term** — a government's
operating classes (*smallholding · estate · plantation*) as rows,
measured by the engine and judged by an officer seat, the third
dimension of the land-use covenant
([land-use-covenant-slate § The operating-scale term](../slates/society/land-use-covenant-slate.md)).

## Cross-references

- [staging-leftovers § diegetic government](../slates/platform/staging-leftovers-slate.md#1-diegetic-government)
  — premise, six powers, jargon standard, capital-district future
- [eternal-university-drafts § the government stack](../slates/world/eternal-university-drafts-slate.md#210-the-government-stack-locked-2026-07-30) §8 — the
  government stack + the city's charter-text structure
- [address.md](./address.md) — Locality, the coverage walk, tier fields
- [corpo.md](./corpo.md) — the data-Idea/catalogue recipe
- [employment.md](./employment.md) — organization/Position (departments,
  seats)
- [residence.md](./residence.md) — the dorm home the domicile stamp
  rides
- [governance.md](./governance.md) — the Compact's Office substrate
  (the deliberate contrast)
- [access.md](./access.md) — the committee (meta) + the property bridge
- [banking.md](./banking.md) — the treasury chokepoints

## Government ground — the `arm` property gate

The one verb that asks "is this public ground?" is `arm`
(`ArmController`, the trap-placement gate). With no state default in
the parcel layer (content-packs wave 3), *public* is no longer "held by
the state group" — it is **government ground with no private title**:
the giver may rig where they hold (`AccessApi.can` write), or on ground
under a government's jurisdiction (`GovernmentApi.governmentAt(address)`
non-null) that nobody privately holds (`ParcelApi.ownerOf` null).
Refused on another owner's property and on ungoverned ground.

## History

- 2026-11-09 — documents path identity: `GovernmentCatalogue` left the boot
  list and loads on reach through `GovernmentApi.ready()` (since load-on-use
  W10, at boot as `GovernmentApi`'s `needs`). See git log for the
  `reqs/documents-path-identity` branch.
