# Parcel (real-property title)

The parcel subsystem is the **real-property title** layer: it turns the
informal `/world/<team>/` FolderZone-ownership convention into a
first-class, path-resolved **title stored separately from the content it
gates**. A *parcel* is an ownable, titled extent (a Zone + a title record);
parcels form a sparse hierarchy over the template tree; ownership is
un-fused from authorship; and titles are minted and transferred at runtime.

This began as property build **phase 0a** — title only — and has since grown
the **use-grant (lease)** half, which is live (see
[§ `grants[]`](#grants--the-use-grant-lease-and-it-is-live)). Still later
phases: payment-coupled `sell` and rent economics, and the compute-allowance
economy (see [property-slate.md](../slates/society/property-slate.md)).
Chattel/possession shipped separately —
[chattel.md](./chattel.md).

## The governing security invariant

**Access-check data lives only in a collection that content-authoring
cannot reach.** Ownership is written **only** by the gated `ParcelApi`
(subdivide/transfer) + gated platform `parcels` seeds — **never** declared
*in* content (not on a zone template, not in a content pack). This is the
*reason* 0a exists: it moves ownership out of the editable `domain`
collection so a content edit can't forge a title, and it is the shape
forward-compatible with the untrusted content-pack/mod future (ownership
declared inside content would be a supply-chain spoof).

## The `parcels` row + `ParcelOwner`

`ParcelRecord` (`lib/parcel/ParcelRecord.ts`) is a plain `Document` in the
`parcels` collection (the `StoredDocument` precedent — a path-keyed row, not
a Stuff):

```ts
class ParcelRecord extends Document {
  static collectionName = 'parcels';
  extent: string;               // the path this parcel claims (the coverage key)
  zonePath: string;             // the backing Zone's templatePath (== extent in 0a)
  owner: ParcelOwner | null;    // the typed title holder
  parentParcel: string | null;  // parent parcel's extent (the sparse-hierarchy edge)
  grants: UseGrant[];           // LIVE — the use-grant (lease) relationship
  allowance: unknown | null;    // INERT 0a seam (Phase 1 compute economy)
  landUse: LandUse | null;      // what may be done here; null = inherit
  area: number;                 // declared ground area, m²; 0 = undeclared
  levels: number;              // how many floors stand on it (default 1)
  reach: string;                // the reach this land fronts; '' = not on water
  feeder: string;               // the grid node metering this land; '' = no line
  powerBand: PowerBand | null;  // electric posture; null = inherit
  powerSource: string;          // its own power source's path (alone, or a backup); '' = inherit
  powerOrder: string[];         // seed: the posted order a new meter starts with
  demandResponse: boolean;      // seed: whether a new meter starts enrolled
  powerPayer: string;           // who pays the premises' power bill (an identity path); '' = inherit → the holder
  coffers: string;              // whose coffers it uses: '' (the default), 'own', or another ground's extent
  coffersServe: string[];       // the other half: the extents that may use its own
  amenities: AmenityRecord | null;                     // where a body's need is met, premises-wide; null = walk on
  amenitiesAt: Record<string, AmenityRecord> | null;   // …at one place of it, keyed by its path (a door by `via`)
}
```

⭐ **`amenities` + `amenitiesAt` are the premises' amenity citation**
(sanitation review R1d) — beside its water (`waterSource`) and its drain
(`wasteSink`), because *where do you go here* is specific to certain
premises, not a field of every place. A claim authors them
(`amenities: { restroom: none | { elsewhere, at? } }`; `amenitiesAt: {
<place path under the extent>: { restroom: { via: <its way's name> } | none |
{ elsewhere } } }`); `PackLogic` checks them and `grant` writes a new row or
fills one that says nothing of them, never overwriting.
`ParcelApi.amenityOf(premises, need, place?)` → `{ via, answer }` is the
`wasteOf` walk (covering row, then each `parentParcel`). See
[sanitation.md](./sanitation.md).

⭐⭐ **`coffers` + `coffersServe` say whose money this ground uses**
(alpha-money D3). `ParcelApi.coffersOf(path)` → `{ extent, parcel }` is the
`wasteOf` walk with one difference, the holder:

- ground given to a holder has coffers of its **own**;
- a **part** of it (a `parentParcel` under the *same* holder) uses those
  around it, unless it says `own`. A part under *another* holder was given to
  them, so a sold lot's money is never the seller's;
- a citation of another ground's extent is honored only while **both ends say
  so**: that ground lists this one in `coffersServe`, and has coffers of its
  own (one hop). One that is not falls back to the default, and the citing
  ground's holder gets one `content-error` diagnostic;
- ground nobody holds has none (`extent: null`), and neither does a person's
  `/home/<key>`, which lies under the platform's title to `/home`.

Sharing is the **holder's** word. When the title changes hands the row's
citation and its `coffersServe` are cleared (`own` stays), and every row that
served it stops: otherwise the buyer could cite back into money the last
holder was let use. `retire` withdraws the same way. `ParcelApi.citeCoffers`
writes either end and asks the acting principal's title itself
(`SecurityError` otherwise); a pack's title claim states either
(`coffers: own | <extent>`, `coffersServe: [<extent>, …]`), and fills a record
that says nothing. It says whose, never how much: the account is
[banking.md](./banking.md)'s.

⭐ **`feeder` + `powerBand` are the ENERGY meter** (energy build) — the same
citation shape as `reach`, for the same reason. `ParcelApi.powerOf(path)` →
`{ band, feeder, source, parcel, premises, payer }` (longest-prefix then inherit) is
the consumption boundary: a thing draws power because its covering parcel's
line is live, never by walking the interior. `premises` is the extent of the
first row on the walk that declares a band, a feeder or a source — the
premises a meter belongs to. The registry keeps
them by feeder; `parcelsOnFeeder`/`citeFeeder` round it out. `off-grid` is a first-class
declaration and `lint:power-posture` catches a premises that declares nothing
(a claim's `powerSource` counts as a supply, alone or beside a feeder).
See [energy.md](./energy.md) for the grid the feeder node names.

⭐ **`powerSource` is a premises' own power** (power-utility S11, 2026-12) —
the `waterSource` twin: the template path of a thing answering the kernel
`PowerSource` protocol (a windmill, panels, a mana converter). **Alone**, it
is the premises' supply: no feeder, no utility, and it sheds its own posted
order when that source runs short. **Beside a `feeder`**, it is a
**backup**: the feeder carries the premises while its line is live and the
utility has not shed it whole, and the source carries it otherwise. The
kernel carries the string; the energy pack's grid stands the source up on
use. ⭐ **`powerOrder` and `demandResponse` are seeds**, read once into a new
meter: the appliance lines (template paths) a holder's order starts with and
whether the premises starts enrolled in its utility's demand response. The
live order and enrollment are the meter's, and **clear when the title
changes hands** — consent is the holder's, not the building's. Empty and
`false` on every shipped claim; nothing enrolls by default. ⭐ **The title
holder is also the pen** the power bill reads: a premises whose holder is not
the utility's owner is billed, one inside the utility's pen is not
([energy.md § The midnight settle](./energy.md)).

⭐ **`reach` is a citation, not a derivation** (water build). Riparian
right belongs to land that *fronts* water, and the obvious way to find
that — walk the address tree and see what the parcel sits under — does
not work here, because **the address tree does not mirror the content
tree**: the market square lives at `/world/terminus/city/market/square` and is
addressed `terminus/city/counting-houses/market-square`. So a parcel
names its reach directly — a `<watercourse>:<reach>` citation like
`kestrel:confluence` — and the riparian holders of a reach are exactly
the owners of the parcels citing it, their shares equal by construction,
so a drought shrinks every glass rather than emptying the junior ones.
`''` is the ordinary case: most land fronts nothing. Prior appropriation is
the *recorded* doctrine (a `water-right` document); riparian **derives**
over these citations, so which doctrine a polity runs is a choice rather
than a rebuild. See [watershed.md](./watershed.md).

`ParcelOwner` is a **typed, discriminated principal** — the access layer
dispatches on its kind:

```ts
type ParcelOwner =
  | { kind: 'group'; path: string }                   // the group kept at a path
  | { kind: 'player'; templatePath: string }          // an individual
  | { kind: 'organization'; templatePath: string }    // an Organization host
  | { kind: 'office'; office: string };               // whoever holds an office
```

- **`group`** — the group kept at `path` (paths D5): its members hold the
  title (`can`), and the pen at the GROUP's own path changes who they are
  and mutates what the title covers (`canMutateZone`). A manifest names it
  by path (`holder: { group: /world/lounge/groups/lounge }`); there is no
  name-to-ref resolution and nothing is minted by a title.
- **`office`** (paths Q3, S6) — whoever holds the office, the vacancy rule
  included (`CompactApi.holdsOffice`, failing closed). Handing the seat
  hands the parcel with nothing rewritten. It absorbed the retired
  `GroupOwner`'s office kind: a pack group's `holder: { office }` is title
  over the group's own path held by the office (content-packs.md).
- **`player`** — keyed on the durable `templatePath` (a self-home owner
  `/home/<key>`, or a title transferred directly to an Avatar).
- **`organization`** (content-packs wave 3) — keyed on the organization's
  `templatePath`. The title admits everyone holding a non-exited position
  in it (`EmploymentApi.holdsPosition`) and its appointing authority
  (`EmploymentApi.holdsAuthority` — an office's holder, or while the seat
  is vacant the office that appoints it). The organization **must be resident** for the title to admit
  anyone; a non-resident target fails closed with one `access.organization-
  owner` diagnostic per path. This is the kind that lets the executive
  (`/compact/executive/organization/prime-minister`) hold the platform.

## `grants[]` — the use-grant (lease), and it is LIVE

⚠ **Corrected 2026-08-06.** This section previously described `grants[]` as
a *"present-but-inert 0a seam."* That is no longer true and has not been for
some time — the typed use-grant landed with the dorm tenancy, and
[§ What's NOT in 0a](#whats-not-in-0a) already recorded it while the schema
block above still called it inert. **`allowance` remains genuinely inert**;
only `grants[]` changed.

A **use-grant** is a tenant's time-bounded right to occupy and use an extent,
**distinct from its title** — the lease half of the property model:

```ts
interface UseGrant {
  kind: 'lease';
  holder: string;          // the tenant's durable player templatePath
  grantedAt: number;
  expiresAt: number | null; // epoch-ms; null = indefinite
}
```

The surface is built, gated (`ParcelApiCallers`), sandbox-guarded and
persisted — `ParcelApi` → `ParcelLogic` → `ParcelRegistry`:

| Call | Behavior |
|---|---|
| `grantUse(extent, holder, expiresAt)` | grants a lease, **replacing** any prior grant for that holder (holder-keyed, at most one grant each); mutates the live trie handle in place so `hasUseGrant` reads the same object |
| `revokeUse(extent, holder)` | removes the grant; `false` when none existed |
| `hasUseGrant(extent, holder)` | **expiry-honoring** — delegates to `ParcelRecord.hasActiveGrant(record, holder, now)` |
| `heldUnitOf(holder, underExtent?)` | the reverse index — the unit a holder currently leases, optionally scoped to one institution's wing (⚠ a linear scan; see below) |
| `heldUnitsOf(holder)` | the PLURAL — every unit the holder holds an active grant on (the residence ladder's ascent gate reads this: a dorm lease, an apartment lease and a title are three rungs of one ladder — residences build) |

`ParcelRecord.activeGrantFor` / `hasActiveGrant` are the static readers every
expiry check goes through, so an expired grant is inert without needing a
sweep to remove it.

⭐ **`revokeUse` has a real consequence path**: a holder revoked while inside
the extent's sandbox circle is **reaped** — their wire body exits and
re-attaches at their parked avatar, the non-event eviction the wire-body model
makes free (see [sandbox.md](./sandbox.md)). Eviction is not merely a row
edit.

⚠ **The one-lease-per-holder assumption is load-bearing and undocumented
elsewhere.** `heldUnitOf` returns the *first* matching row, which is correct
only while a player holds at most one lease (true for the v1 dorm). The
residences build **worked around rather than closed** this: `heldUnitsOf`
is the plural read the ascent gate needs, and the dorm's already-housed
check scopes to its own wing with `underExtent`. `heldUnitOf`'s singular
answer is still first-match, and [civics.md](./civics.md) still defers
**primary-home designation** — the two are the same gap seen from
different ends.

**Consumers today:** the Duncan Hall `provision` / `unprovision` pair, the
Seznick House `lease` / `unlease` pair, and the ascent gate at `title buy`
(see [holding.md](./holding.md)). Payment-coupled rent economics remain
deferred; a grant-event log (the chain-of-title equivalent for leases,
beside `parcel_events`) is still a seam.

### Keys mint at the parcel, at three chokepoints

A parcel carries the **keyway** its holding's door is gated on, and it is
written at exactly three places — the sale (`title buy`), the grant
(`lease`) and the dorm's `provision` — each doing the same three calls in
the same order:

```
Lock.mintKeyway() → ParcelApi.setKeyway(extent) → Lock.issueKey(holder, keyway, 'pin-tumbler')
```

Re-keying on release is what makes an ex-tenant's key dead metal rather
than a standing hole in the building. The door reads the keyway through
its institution's cache, synchronously — an empty keyway admits nobody.
See [credential.md](./credential.md) and
[holding.md](./holding.md#the-way-in--keys-doors-and-the-ascent-gate).

## Land use and area (living-world phase 2)

`landUse` and `area` are **live**, not seams. Together they are one zoning
act: *"this ground is residential, at this size."*

- **`landUse`** — one of the closed six (`residential · agricultural ·
  commercial · industrial · civic · wild`), defined in
  `lib/parcel/LandUse.ts`. `null` means **inherit**;
  `ParcelApi.landUseOf(path)` resolves by longest prefix through the
  coverage trie and then up the `parentParcel` chain, answering `wild`
  when nothing claims the ground.
- **`area`** — plain m² as a `number`, **declared at provision**, `0` =
  undeclared (which is every row that predates the field, and is never
  policed). `ParcelRegistry.subdivide` refuses a child outside its
  effective use's permissible band, which is the whole of "constrained by
  zoning": one check at mint time, not an ongoing simulation. The band is
  measured against **`area`, not `area × levels`** — it is a ground-area
  band, and a four-story building stands on the same dirt as a
  one-story one. Display banding (`"a quarter-acre lot"`) wraps the
  number at read time via `Quantity.of(area, 'm²').tag('lot')`; the
  stored field stays a scalar so `spaceOf`'s arithmetic needs no
  unwrapping.

> **⚠ `wild` admits nothing, and that default is load-bearing.** Most rows
> in this collection are not ground at all — `/studio`, `/compact`,
> `/home` and the `/platform/… + /stuff/…` roots are path-branch titles over the
> template tree, and they all answer `wild`. Were `wild` to admit cultivation, it would be
> legal on every branch nobody thought to zone. Leave those rows unzoned;
> the fail-closed answer is the correct one.

### The `/compact` title

The platform pack's manifest claims the Compact's **publications**
namespace for the executive (`packages/content/platform/pack.yaml`):

```yaml
requires:
  title:
    - { extent: /compact }   # held by the maintainers — the executive
```

⚠ **No `landUse`, no `areaM2`** — a path-branch title, not ground. The
`/studio` row is the shape precedent; the *concept* is not (that is a
workspace namespace, the multiseat `/home`). See the four-namespace
taxonomy in [document-store.md](./document-store.md).

It earns its keep three ways: it gives the press feed paths an **owner**,
gives `CompactApi.committeeOf('/compact')` a claimed title to resolve
(there is no state default to fall through to) — which is what makes
`{kind: 'committee', parcel: '/compact'}` a usable appointing authority
([press.md](./press.md)) — and gives the branch a chain of title that can
be subdivided or transferred later.

⚠ **Quotas over it are parked, deliberately.** The Compact has its own
resource allowance, separate from any locality's, and the authority to set
it is genuinely unresolved because *the executive is the same branch that
provisions parcels in the first place.* `ParcelRecord.allowance` is inert
and the allowance cascade is unbuilt, so nothing here decides it — see
[balance-slate](../slates/society/balance-slate.md).

> **⚠ Area is NEVER derived from room geometry.** `Location.getSizeScale()`
> is m² as well, but it is a **photometric denominator** (flux ÷ area →
> lux) with exactly one consumer. Deriving parcel area from it would make
> placeholder rooms load-bearing *and* promote a lighting constant into a
> land-tenure fact, so every future lighting tweak became a title
> migration. A structure's draw on its parcel is its authored blueprint
> footprint, not a sum over its rooms.

The area band is a **LOT** band, checked only on a subdivided child. A
24-hectare `residential` district (Hinkley Hills) does not contradict a
2-hectare residential *lot* ceiling: a district is what lots are
subdivided out of.

Both fields are declared here in the gated `parcels` collection for the
same reason `owner` is — land use **gates behavior**, which makes it
access-check data, and access-check data on an editable zone template is
forgeable. See [smallholding.md](./smallholding.md) for the consumer.

## `ParcelRegistry` + the coverage index

`ParcelRegistry` (`obj/ParcelRegistry.ts`, an `Idea + onCreate`
singleton at `/platform/idea/registry/ParcelRegistry`, sibling to `AccessRegistry` /
`AddressRegistry` / `OfficeRegistry`) holds the durable state: a
`PathTrie<ParcelRecord>` **coverage index** keyed on `extent` (the
`AddressRegistry` precedent — extents are path-shaped and longest-prefix is
exactly the nearest-parcel-bearing-ancestor query the hierarchy needs). (The
mint-or-find group-ref resolution once here is retired with paths W3: a
group holder IS its path.) `onCreate` rebuilds the index idempotently from the
`parcels` collection, as the nightly wipe does after it. A title, a lease or a
retirement written while the rows are read stands (sweep-2 D235). ⚠ One whose row the wipe
  deleted after its save, and whose index write fell inside the re-read, is held until a restart.

Every public method carries
`@CallSecurity(AnyOf(FromModule('/api/parcel#ParcelApi'),
FromTemplate('/platform/idea/api/parcel')))` — `ParcelApi` (and its `ParcelLogic`
singleton) are the only legitimate callers; external code that grabs the
Registry gets a reference but `SecurityError` on any method call
(narrow-entry).

## `ownerOf(path)` — the total resolution chain

`ParcelApi.ownerOf(path)` returns `ParcelOwner | null` via a two-rung
chain — there is *no author rung* and, since content-packs wave 3, **no
state rung**:

1. **Explicit parcel title** — `coveringParcelOf(path)` longest-prefix; if a
   parcel covers the path, return its `owner`.
2. **Self-home identity** — a path strictly under `/home/<key>/` → that
   player, keyed on the durable `/home/<key>` branch, with **no `parcels`
   row** (`ParcelRecord.selfHomeOwnerOf`, the shared rule — see below).
3. Otherwise **`null`** — untitled. Every access predicate (`can`,
   `canMutateZone`, `canAtPath`) **fails closed** on `null`: nobody holds
   what nobody claimed. The former third rung — "everything else is the
   `core` group" — was the state placeholder of property 0a; wave 3
   deleted it along with the group, because the platform's own roots are
   now explicit claims held by the executive (see *Who claims what*).

**There is no author rung.** Authoring confers **credit** (the immutable
`authoring_events` provenance ledger — see [provenance.md](./provenance.md)),
**never title.** You own only what you hold title to; untitled content is
nobody's, and a verb over it is refused until somebody claims it
(`pnpm lint:untitled` proves every shipped path sits under a claim).

## `grant` — how title comes into being

Title is **declared by content packs** (`requires.title` in a manifest —
[content-packs.md](./content-packs.md)) and written by
`ParcelApi.grant(claim: TitleClaim)` → `{ outcome, holder }`. A
`TitleClaim` is `{ extent, holder: ParcelOwner, parentParcel?, landUse?,
areaM2? }` (the shape checks `ParcelSeeder` used to run now live in
`ParcelRegistry.validateClaim`). The outcome (`TitleGrantOutcome`):

| Outcome | When | Effect |
|---|---|---|
| `granted` | no row at `extent` | row written + a `grant` event (`ParcelEvent.event` is `subdivide \| transfer \| grant`) |
| `kept` | the row exists under the **same** holder | untouched — two packs may claim one extent for one holder (`world-seed` and `panterasbox-lounge` both name `/world/lounge` for `lounge`) |
| `conflict` | the row exists under a **different** holder — whoever that is | untouched; the installer records it and the pack reconciles bounded (its rows under that extent are `skip-sold`) |

There is **no migration outcome** (wave 4a deleted wave 3's `migrated`
branch — the `core`-held and retired-corpo-board hand-overs — and the
sold predicate's `core` exemption with it): "no new title over an
existing one" is read literally. A database whose title predates a
rename is dropped, never migrated ([deployment.md](../deployment.md)).

Grants run **before** the pack's rows are planned (a first-boot claim of
`/corpo/<key>` must exist before the chart row under it — `/corpo/<key>/organization` — is judged
sold-or-not), and the nightly reset's `PackApi.reprovision()` re-runs
every applied pack's grants after the wipe takes `parcels`
([record-layer.md](./record-layer.md)).

### A test runner's title is a transfer

`POST /auth/test-login` with `parcels: ['/world/…']` (the wire
harness's `Session.open(handle, {parcels})`) makes the test character
the title holder of each exact parcel extent named — through
`ParcelApi.transfer`, an appended `transfer` event and the owner index
re-pointed, so every authority check downstream runs the same walk a
player's does (`AccessApi` learns nothing about test mode). A parcel it
already holds — a group it is in, or its own title — is kept; a path
that is not an exact extent fails the login naming the covering parcel.
⚠ To the pack that claimed it, a transferred parcel is SOLD: its next
reconcile records a `conflict` and its rows under that extent reconcile
`skip-sold`. A test world is reset per run.

## The sparse hierarchy

A zone with no parcel row inherits its governing parcel from the nearest
parcel-bearing ancestor: `coveringParcelOf(path)` is
`trie.longestPrefix(path)`. `parentParcel` is stored on the row for O(1)
transfer/subdivide bookkeeping (derivable from the trie, but cheap to keep).
So `/world/lounge/place/bar/stool` resolves to the `/world/lounge` parcel, and a
carve-out at `/world/lounge/east-wing` shadows it for paths beneath.

### What is a parcel, and what is not

**The longest-prefix walk is the federalism.** `ownerOf('/world/terminus/law/ordinance-3')`
walks the coverage trie, finds `/world/terminus` by longest prefix, and
returns the locality's committee — nobody declared "law belongs to the
locality"; it falls out of there being no carve-out beneath it. Which
makes a constitutional move a *parcel operation*: ⭐ **an independent
judiciary is `title subdivide` of `/world/terminus/law` + `title transfer`
to the court.**
Not modeled, declared or special-cased — two calls that already exist,
and every downstream gate follows because they all read the same trie
(graduated from the content-packs slate, 2026-09).

⚠⚠ **Two calls that existed, and two VERBS that did not — until the
reachability sweep.** Both controllers and both views shipped; no static named either file, so every doc sentence
like the one above described an **Api** from the player's side of a verb
the game answered *"I don't understand"* to. The Api always worked; the
verb was unsayable. ⭐ Both are `PersonaMixin.self` now — universal, for
the reason `title` already gives in its own comment: *your own holdings
are a self-read, and the gate is the authority, not the affordance.* The
controllers refuse through `AccessApi.can`, which is where the authority
lives, so a player who holds nothing is TOLD so rather than meeting a
verb the game claims not to understand.

Real property **bottoms out at the zone**. Every interior is already its
own zone (a non-cardinal `enter` is a zone break), so the things a player
holds as real property — a house, a shop in a district, an apartment, a
dorm room, a lot — are zones, and a parcel is a zone with a title.
*Coarser* than one zone is a parcel whose extent covers several. *Finer*
than a zone is **never a parcel**: a movable or placeable object (a sword,
a market stall, a supplier's counter standing in your shop) is **chattel**
— owned per instance by a stamp, not titled, carrying no allowance
([chattel.md](./chattel.md)); the internal structure of a zone you already
hold (farm beds, workbenches) is **slots** of the host parcel, not separate
ownership. "Rent a stall" is placing your own stall-fixture in the hall's
zone — chattel, no sub-zone. The one case the rule cannot express is
seamless coordinate-region ownership inside a host grid (a prairie in
plots); that is the deferred, additive region-parcel resolver, not a
reason to title anything finer than a zone.

## Chain of title (`parcel_events`)

The registry is **log-backed** (the `bank_ledger→bank_accounts` /
`renown_events→renown` sibling shape). `ParcelEvent` (`parcel_events`) is an
**append-only** log: every title event (`subdivide` genesis, `transfer`
handoff) records `{extent, event, from, to, actor, at}` — the `parcels` rows
are the rebuildable current-state cache. A **`transfer` is therefore never a
destructive overwrite**: the prior owner stays recoverable from the log,
preserving ownership lineage (the real-estate-metagame provenance seam, slate
§L). The `actor` is derived from `ExecutionContextApi.getActingAuthor`
(never a parameter). 0a writes the trail; rebuild-from-log and the
chain-of-title *readout* are deferred consumers.

## The Api three-tier

Mirrors the `AccessRegistry` / `AccessApi` / `AccessLogic` shape —
facade (non-HMR) → logic singleton (`/platform/idea/api/parcel`, hot-reloadable) →
state registry:

| File | Role |
|---|---|
| `api/parcel.ts` — `ParcelApi` | Thin forwarding facade; `SecurityApi.decorateApiClass`. |
| `platform/idea/api/ParcelLogic.ts` — `ParcelLogic` | `@internal` logic singleton at `/platform/idea/api/parcel`; gated `FromModule('/api/parcel#ParcelApi')`; resolves the Registry and **degrades gracefully** (no registry → the pure `self-home ?? state` rungs, so `AccessApi.can` stays byte-identical). |
| `obj/ParcelRegistry.ts` — `ParcelRegistry` | The state home + real logic. |

Surface: `ownerOf` / `coveringParcelOf` / `subdivide` / `transfer` /
`rebuildCoverageIndex` / `selfHomeOwnerOf` (pure). Internal self-calls route
through ungated private impls (`coveringImpl`) — an
intra-singleton call through a gated public method resolves the caller to the
Registry itself, outside the allowlist (the `OfficeRegistry` lesson).

## The `AccessRegistry` repoint

Access-*decision* logic stays in the access layer; title *storage* moved to
parcels. See [access.md](./access.md) for the consumer side. In brief:

- **`can`** — resolves `owner = ParcelApi.ownerOf(zoneOf(resource).path)`,
  then dispatches: a **group** owner → `GroupApi.isMember(key, owner.path)`;
  an **office** owner → its holder; a **player** owner is
  an identity match (the Avatar's own `templatePath`, or its `/home/<key>`
  self-home form); an **organization** owner is staff-or-authority (above).
  A `null` owner denies.
- **`canMutateZone`** — same substitution; a group owner asks the pen at
  the group's own path (paths D5: the owner role is retired — one level
  deep, a roll never holding its own pen), an office its holder, a player
  owner is an identity match, an organization owner the same
  staff-or-authority test.
- **`heldExtents(subject)`** — the inverse read: every extent whose
  holder admits the subject through the same dispatch, plus the self-home
  root — what `broadcast`, `teleport`, `find` and the CMS tree scope to.
  ⭐ It asks the **owners**, not the parcels. A person's own titles are one
  tracked bucket (`ParcelApi.extentsOwnedBy`); the institutions are asked
  through `institutionExtentsHeldBy`, which takes the holder test as an
  argument, walks each DISTINCT one once and unions its extents. The holder test is the expensive half (it
  resolves groups, positions and offices) and used to run once per
  parcel ROW, on every access check — so the cost was the amount of land
  in the realm rather than the number of people who hold any.
- The former **`ensureAuthorGroups` / `isAuthor`** scope is gone with the
  author tier (wave 3): capability is title over a resource, never a tier.
- **Retired** from `AccessRegistry`: `effectiveOwnerRef`,
  `resolveOwnerGroupName`, `cachedOwnerNameRefs` (the mint-or-find moved to
  `ParcelRegistry`).

### The registry's tracked extents

`ParcelRegistry.EXTENTS` is one tracker ([tracked-collections](./tracked-collections.md))
of every titled extent, by its owner, by each lease holder, and by the
reach, the feeder and the water source its row cites. The writes that
move the coverage trie write it, so there is no second lifecycle and no
invalidation to forget; `INSTITUTIONS` beside it is every group, office
and organization that holds land.

The owner's key is a **string** rather than the owner object, because
a `ParcelOwner` is a value and not an identity: two rows held by the
same group are two distinct objects naming one holder, and asking that
holder once is the entire point. The key by reach is what
`parcelsOnReach(ref)` answers — the bank-holders of a reach, from which
riparian rights are derived with no record at all
(see [watershed.md](./watershed.md)).

⚠ **Retired**: `ParcelApi.allRecords()` and `ParcelApi.groupOwnerRefs()`.
The first was the whole title table, narrowed by whoever asked; the
second had no callers left. See
[antipatterns.md § An Api May Not Hand Back Its Table](../antipatterns.md).

## Zone field removal

The three `Zone` ownership fields (`ownerGroup`, `accessGroups`,
`ownerGroupName`), their accessors, and `validateGroupRef` are **deleted**;
`Zone.persistentFields = []`. The zone carries no access controls of its own —
title lives in `parcels`. The folder/leaf invariant (structural,
`prototype instanceof Zone`) and the `lookupField` / `lookupAncestorField`
inheritance walk (celestial/biome defaults) are untouched. `accessGroups`
(the flat-union multi-group ACL) is a **conscious deletion to be re-provided**
by the `grants[]` seam — no seed used it, so removal is byte-identical today.
⚠ **Still outstanding.** `grants[]` has since shipped, but as a *lease*
(`kind: 'lease'`, a single player `holder`) — **not** as a multi-group ACL, so
this promise is not yet redeemed. Re-providing `accessGroups` needs either a
second `UseGrant.kind` or a group-shaped holder.

## Self-home generalization

The shipped `/home/<key>/` self-home ownership rule (the `DocumentLogic`
document-store base case) is **generalized, not forked**:
`ParcelRecord.selfHomeOwnerOf(path)` is the single pure implementation (a
path under `/home/<key>/` → `{kind:'player', templatePath:'/home/<key>'}`,
else null), exposed as `ParcelApi.selfHomeOwnerOf`. Both `ownerOf` rung 2 and
`DocumentLogic.isOwnHomePath` consume it — byte-identical to the former
`path.startsWith('/home/${key}/')` check. See
[document-store.md](./document-store.md).

## Who claims what (the manifests)

Ownership is declared in **pack manifests** — never on the zone template,
and no longer in a seed file (`config/parcels.yaml` and the backend
`ParcelSeeder` were deleted in content-packs wave 3; every claim is an
explicit `requires.title` entry, there is no implicit root claim). Today:

- **`platform`** — `/platform`, `/obj`, `/cmd`, `/blueprints`, `/compact`,
  `/studio`, `/home`, `/world`, all held by its maintainers, the
  executive organization `/compact/executive/organization/prime-minister`; `/ops` the same (the pens
  outside the game, read only by their seat — [access.md § `/ops`](./access.md)),
  with `/ops/archive/share-archivist` for the organization `/compact/executive/organization/archive`,
  whose appointing authority is the Archivist's office; and `/wiki` for
  the group `/platform/groups/wiki-editors`.
- **`panterasbox-lounge`** — `/world/lounge` → the `lounge`
  group.
- **`world-seed`** (transitional) — `/world/lounge` again for `lounge`
  (`kept`), the Terminus municipality's ground (`/world/terminus/city/terminal`,
  `counting-houses`, `general-store`, `registry` → `terminus`), Hinkley
  Hills and its `lot-1` → `hinkley-hills`, Duncan Hall and its `dorms` →
  `duncan-hall`.
- **`expression`** — `/expression` → the `soul` group;
  **`newbie-wilds`** — `/world/newbie-wilds` → `newbie-wilds`; the
  packs of goods and `nature` claim their own roots for the Ministry of Trade; each **corpo pack** claims `/corpo/<key>` — the firm's folder,
  holding its organization (`/corpo/<key>/organization`) and its marks
  (`/corpo/<key>/brands/<mark>`) — for its committee group.

A claim's group is `ensureGroup`d by name (found if present, minted
empty otherwise) before the grant. Idempotent — a second boot is all
`kept`.

## The verbs (`title`'s subcommands)

⭐ *A transaction with an institution's book is a subcommand of its noun*
(controllers-are-io D9), and the parcel registry's noun is `title`. Each
subcommand is its own controller over `TitleControllerBase` (`civics`
category): `TitlePublishController`, `TitleOfflineController`,
`TitleSubdivideController`, `TitleTransferController`,
`TitleReadersController`. ⭐ Bare `title`,
`title list` and `title buy` read a plat book and a deed desk, which are the
**residence pack's** classes, so their controllers ship in that pack over
the same base (`/system/residence/idea/cmd/civics/`, see
[residence.md](./residence.md)) — and `list` and `buy` bind the desk as a
declared arg rather than hunting for it.

- **`title subdivide <name>`** — carves a titled child out of the parcel governing
  the giver's current location: resolve the governing parcel → gate to its
  owner via `AccessApi.canMutateZone` → mint the child zone via
  `TemplateApi.saveTemplate(childPath, '/platform/idea/zone/FolderZone', …)` (the
  `MkdirController` precedent) → `ParcelApi.subdivide` writes the child row
  (owner inherited, `parentParcel` set) + a genesis event. **FolderZone-
  first** — spatial (grid sub-region) carve-outs are a deferred non-goal.
- **`title transfer <parcel> to <player>`** — moves a title under **bilateral
  consent**: gate to the current owner → resolve the receiver (an online
  Avatar) → the receiver accepts via `PromptApi.confirm` on their Interactive
  (decline/timeout aborts) → `ParcelApi.transfer` appends the `transfer`
  event and updates the current-state row. Title-only — `sell` (payment-
  coupled) is deferred (it pulls in banking + Contract atomicity, which must
  not gate the title primitive). ⭐ A ship's title is sixty-four shares in her
  register, so `title transfer <n> shares of <ship> …` is the same subcommand
  (see [ship.md](./ship.md)).

- **`title readers <path> [private|public] [--allow <who>] [--deny <who>]
  [--inherit]`** (privacy-holes, 2026-12) — who may read the documents at a
  path and everything under it, and where that comes from (set on that
  folder, *following* a folder above, or *the default*: a home private to
  its member, everything else public). Anyone may ask — who may read a
  path is not secret. Only its holder may set it: a home's member (nobody
  else), a business's proprietor, a group's owner or admins, a player who
  holds the title; else *"You hold no title over <path>."* `path` is not
  greedy so the setting word can follow it, and resolves against the
  giver's content cwd as `cat` and `ls` do; `setting` is an `enum`.
  `--inherit` beside another change clears first, then applies the rest.
  The controller passes the change to `AccessApi.setReaders` and picks the
  `readers-*` row; the names come from the model (`ReadersAnswer.told`).
  The setting is a `readers` document, not a parcel field — `parcels` is
  wiped nightly and a home or a folder has no parcel row. See
  [access.md § Readers](./access.md) and
  [document-store.md § The read gate](./document-store.md).

`subdivide` and `transfer` derive the acting principal from execution
context, never a parameter, and funnel through `ParcelApi`, the only
legitimate caller of the Registry; `readers` derives its setter the same
way and goes through `AccessApi`.

## Boot

The platform pack's `boot:` list carries `{ template: /platform/idea/registry/ParcelRegistry,
role: sync-read, dependsOn: [/platform/idea/registry/GroupRegistry] }` — "the title coverage
trie every `ownerOf` read walks"; `BootstrapManager.run()` stands it up
from the packs' boot union (the code manifest `bootstrap.ts` is gone).
`TemplatePaths.parcelRegistry` names the path. Grants happen inside
`PackApi.install()`, before `BootstrapManager.run`, so the registry
resolves its rows from the store the moment it is resident. The `parcels`
/ `parcel_events` collections +
their indexes are declared in `PersistenceManager` (declaring
`collectionName` is sufficient; the indexes are `extent`/`parentParcel`).

## What's NOT in 0a

- ✅ **Chattel / possession — SHIPPED** as property Phase 0b, the parcel's
  twin for movables: [chattel.md](./chattel.md).
- ✅ **Lease mechanics — SHIPPED, no longer deferred.** The typed use-grant
  (`UseGrant`, `grantUse`/`revokeUse`/`hasUseGrant`/`heldUnitOf`, plus
  `childParcelsOf`/`retire` for unit provisioning) is live and consumed by the
  leased dorm — see [§ `grants[]`](#grants--the-use-grant-lease-and-it-is-live)
  above and [residence.md](./residence.md). Still deferred: **payment-coupled
  rent economics** (→ 0b/Phase 3), a **grant-event log**, and **multi-residence**
  (`heldUnitOf` assumes one lease per holder).
- **`sell` / payment-coupled transfer + Contract atomicity** → 0b/later.
- **Compute allowance metering + degradation** → Phase 1 (`allowance` inert).
- **Coordinate-region ("region") sub-zone spatial ownership** → deferred,
  additive.
- **Rebuild-from-log + the chain-of-title readout** — 0a only writes the
  trail.

## History

Property phase 0a landed on the `feature/property-0a-title` branch (commit
`81b250be`). Two shifts from the plan are worth recording. First, the plan's
blast-radius analysis predated the Terminus merge (`ec5e5353`) and had to be
re-derived: the removal covered **three** Zone fields (not two) across **two**
owner groups (lounge + Terminus), and retired the data-driven
`effectiveOwnerRef`/`resolveOwnerGroupName` machinery the Terminus merge had
introduced. Second, the R2a governance decision — **the author rung
removed** — kept authored-content access unchanged; an earlier draft had
"owner defaults to author." The state rung that decision *kept* (untitled
→ `core`) lasted until content-packs wave 3, when explicit platform claims
made it unnecessary and it was deleted (`ownerOf` → `null`).

## Cross-references

- [access.md](./access.md) — the consumer side (`can` / `canMutateZone` /
  `canAtPath` / `heldExtents` over `ParcelApi`; the Zone field removal).
- [content-packs.md](./content-packs.md) — `requires.title`, the requires
  phase, the covered-extent rule, `reprovision`.
- [zone.md](./zone.md) — `FolderZone`, the `lookupField` inheritance walk
  (the ownership fields it used to document now live here).
- [address.md](./address.md) — the `AddressRegistry` + `PathTrie.longestPrefix`
  coverage-index precedent this reuses.
- [document-store.md](./document-store.md) — the `/home/<self>/` self-home
  base case generalized into `ParcelApi.selfHomeOwnerOf`.
- [provenance.md](./provenance.md) — the `authoring_events` ledger; authorship
  is credit, orthogonal to title (the un-fusing).
- [property-slate.md](../slates/society/property-slate.md) — the design surface
  (§A parcel = a Zone + hierarchy, §B separate collection + author≠owner, §K
  dorm = implicit default parcel; and the later phases).


## History — the furnishing build (2026-07-31)

Acreage landed. See [furnishing.md](./furnishing.md) § Acreage.

- **`ParcelRecord.area`** (m², gross ground) and **`levels`** (default 1).
  Declared at provision, **never derived**.
- **`subdivide` conserves children against `area × levels`**, not `area`.
  Multi-story is why: a 300 m² footprint at four stories offers ~1200 m²
  of interior, so a rule written against ground area alone refuses
  apartments on the second floor. `levels` rather than a `grossFloorArea`
  field because the row **already encoded floors** — `slotOfExtent` parses
  `f<floor>-r<pos>`, built for the dorm.
- **`ParcelApi.spaceOf`** — the space account: `capacity` (`area ×
  levels`), `allocated` (Σ children), `unallocated` and `utilization`.
  Reads as **coverage + yard** on a lot and **efficiency + common area** in
  a building. All derived on read, none stored — a ceiling alone is useless,
  these are the numbers anybody plans against.
- **`ParcelApi.workableAreaOf`** = the `unallocated` half, derived on
  read and never stored. Any child consumes ground whether it is a building
  or a sub-lot, so a building's **footprint needs no field**: it *is* that
  building parcel's own `area`.
- Unmeasured land is not policed — a parcel with no declared area
  subdivides exactly as it did before these fields existed.
- ⭐ **A holding's OPEN ground** (tracts build D27) is the workable area
  less the footprints its own layout authors (`HoldingWarren.openGroundM2`
  — holding.md): no farm parcel in the world has building child-parcels,
  so a layout says what its yard and barn stand on, and a building that
  IS a child parcel is already out of the workable area. Unmeasured land
  has no open ground, so its tracts are nothing and `mark` refuses — every
  claim a farm stands on declares `areaM2` (the valley claim: 64 000 m²).

## Escheat walks the title tree (economic bootstrap, 2026-09)

When a member's estate passes (`PlayerApi.escheat`, [credit.md](./credit.md)
§ The escheat), every extent they hold as a player (`extentsOwnedBy`)
**transfers** to the covering parent parcel's owner (or to a named, active
beneficiary), and every use-grant they hold (`heldUnitsOf`) is revoked;
after each revocation the enclosing zone's `onUseGrantRevoked(extent,
holder)` hook fires — a no-op terminal on `Zone` that a landlord zone
overrides to do what its own end-of-lease verb does. The nightly
reprovision never re-grants a transferred player title.

## The document store's gate

`ownerOf` is also what the **document store** gates on (content-packs
wave 2, D11): `DocumentApi.save` / `delete` ask
`AccessApi.canAtPath(actor, 'write-document', path)` — the covering title
through this chain, then that owner's `can()` dispatch — after the
self-home short-circuit. A pack's document branch is **claimed** by its
manifest (`/expression` by the `soul` group, `/platform` by the
executive); a player's `/home/<self>/` is rung 2; an unclaimed path is
`null` and the write is refused. See
[document-store.md](./document-store.md) and [access.md](./access.md).

⚠ **Reading is not title.** Since privacy-holes (`6a8386634f..HEAD`) a
document read asks `AccessApi.mayRead` — the holder's `title readers`
setting — and `canAtPath` is never asked about a path inside a home, so
the executive's claim of the `/home` extent writes but reads nothing
there.


## ⭐⭐ `published` — is the content on this ground ready to be walked into? (2026-10)

One boolean on `ParcelRecord`, defaulting to `true`, with
`isPublished()` / `setPublished()`.

**Why here.** Readiness is a declaration *about content on ground*, and
this is the register of who may declare things about ground. An author
holds title to their extent, so they already hold the authority the flag
needs; a separate register would mean a second thing to get the
permissions of right.

⭐⭐ **One field, two lives.** *Draft* is content that has never been
live: nobody is inside it by construction, so the flag is a **wall** —
every exit into it refuses with a reason. *Offline* is live content
being taken down, which is a **camera**: the people inside are moved out
first. Both are `published: false`; what differs is whether anybody was
there, and that is a fact rather than a second field.

`ParcelApi.isPathPublished(path)` is the read the traversal gate uses —
**synchronous, longest-prefix, and it resolves nothing at `path`**,
which is the whole requirement: `Exit.canTraverse` is sync and must be
able to refuse a far side it has not loaded.

⚠ An **untitled** path reads as published, deliberately. There is no
parcel there to be a wall, and `lint:untitled` already forbids shipping
an untitled path — so the honest default for *nobody has said* is *not a
wall*, rather than silently sealing ground whose title somebody forgot
to declare. Same for a missing registry during early boot: the gate must
not seal the world shut because an index has not warmed.

⚠ Denormalized onto each `PlaceNode` so the sync gate can read it
without a parcel lookup per traverse. **This record stays the source of
truth** and a flip re-projects the extent — see
[location-graph.md](./location-graph.md).
