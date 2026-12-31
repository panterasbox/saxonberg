# Land, Compute & License (design doc)

> **Status: PARTIAL** — the land half (parcel title, the path-addressed
> trees + `/studio`, path-scoped access) ships →
> [parcel.md](../../subsystems/parcel.md)
> ⭐⭐⭐ **Movement 2's SCOPE NARROWED 2026-10-01** by
> [scarcity-slate](../society/scarcity-slate.md): *"compute"* merged four channels
> and three kinds of legislative instrument. **Movement 2 is the CPU
> economy** — an allocation, rivalrous at zero marginal cost. RAM is
> engine physics (`residency.md`), storage is a **retention** policy that
> belongs with the record, and tokens + egress are an **appropriation**
> that belongs with the treasury. The machinery here (title vs
> entitlement, subsidiarity, the capacity door) is unchanged and correct
> for CPU.
> ⭐⭐⭐ **WHO IS CHARGED answered 2026-10-08** (Movement 2) — **rate on
> the author, volume on the minter**, because the cost has two factors and
> two parties each control exactly one. Three one-party answers rejected
> with reasons, including ⛔ charging where the thing *is* (a griefing
> vector). Three flanks left open.
> **Left:** compute metering and the entitlement function (quality vs
> demand weights) · the per-citizen or per-parcel compute floor · the
> capacity door + the admission taxonomy (instanced / ticketed) ·
> subsidiarity (delegated sub-allocation below the top-level seam) ·
> Level 2 sharding · the license regime (author's-choice licensing + the
> visibility floor; the AGPL §7 composition exception — `LICENSE` is
> plain AGPL-3 today) · the takings / eminent-domain path private→public
> **Size:** a build

> **The spine:** *the same public/private structure appears three times — in the land,
> in the compute, and in the license — because they're one system seen three ways.*

## Movement 1 — The land is the code

- ✅ **The land = the code/data namespace, carved into titled parcels** —
  shipped: [parcel.md](../../subsystems/parcel.md); the namespace kinds in
  [document-store.md](../../subsystems/document-store.md).
- **A parcel carries three independent things:**
  - **title** — who owns it: personal / group / commons.
  - **compute** — its meter, from birth (see Movement 2). *Compute rides on the
    parcel, not on publishing.*
  - **publish-state** — is it live in the shared world? The **permissions / state-access
    axis**, the anti-cheat boundary.
- **The publish gate** is the security boundary, *not* the compute boundary:
  - **pre-gate / sandbox** (`/home/<playerid>/`, and a group-owned WIP space) — isolated,
    state can't leak, **no permission to touch shared state.** Powerless by design.
  - **post-gate / published** — live, permissioned, mutates real state (Narnia,
    Middle-earth).
- **Public land vs. private land** (the title axis, in the published tier — this *is*
  the federalism):
  - **public / commons** = the kernel (`Stuff.ts`, the Apis, the engine). The shared
    ground every holding stands on. The `core` default in the parcel `ownerOf` walk.
  - **private / estates** = author-held content (Narnia). Due-process-protected.
- **Why it's *federalism*, not just property:** the public kernel is the **supreme,
  shared layer every private holding is bound by** — an estate runs *on* the public
  code and can't override the physics the kernel defines. Federal/local, made of
  **public code over private code.** Lands on Ch 5's *law = code*: public law is the
  public code (the kernel); a private zone's rules are the code it may write above it.
- **Property is protected by due process, not exclusivity.** Access is *not* exclusive
  (oversight reaches everywhere); authority is real because it **binds even the
  executive** — nothing seized without a court. "Authority is the protection, not the
  exclusivity."
- **The "frontier" term drops away** at this level. It was doing two jobs, neither a
  foundational tier: (a) the "shared dev space" = the *group-owned sandbox* cell (an
  ownership question, not a new kind of land); (b) Lockean homestead = a
  *compute-allocation regime* (a module — see Movement 2), because the namespace isn't a
  fixed pie (it's infinite); the scarce thing is the compute, not the land.
- ✅ **Group-WIP** shipped as `/studio/<group>` — the multiseat `/home`
  ([document-store.md § The four namespace kinds](../../subsystems/document-store.md));
  `/home/` stays personal.

## Movement 2 — The scarcity is compute

Three levels:

- **Level 0 — the pie (total capacity).** The physical box (AWS). Sized by **capital**
  (real dollars from the treasury pay the bill → more funding, bigger box), adjusted by
  the **legislature** (rare). The honest floor under everything — the polity's total
  power is bounded by the server it can afford. **Firewall check:** capital grows the
  *pie*, never buys a *slice* — a whale funding a bigger box grows the commons' total
  compute, allocated by quality, not by who paid.
- **Level 1 — the slices (self-balancing allocation).** The keystone move:
  > **Separate title from entitlement.** *Title* is permanent, protected property (never
  > seized without a court). Compute *entitlement* is a **derived, live value** — how
  > much a parcel gets to run *right now* — computed on-read (the competence / renown /
  > trait precedent, nothing stored, nothing seized):
  > **entitlement = f( labor-standing [track record of quality], demand [engagement],
  > activity [live vs. dormant] )**, with **tunable coefficients** (the dial; set rarely,
  > by the polity — no per-parcel polling, ever).
  - **You never *downsize a parcel*** (that's the dictating to avoid). A low-earning or
    idle parcel's entitlement simply falls; its liveness drifts toward **dormancy**
    ("lights off"); the owner keeps their land the whole time, revivable by adding
    quality or drawing an audience. Responsive, not punitive. Law-2-clean (you're never
    *taxed* for holding; idle self-rations via dormancy; you *earn* liveness).
- **Level 2 — scaling out (deferred).** Sharding a hot parcel into load-balanced copies
  (MMO-style). A new economy dimension ("scale horizontally"). The escape valve when one
  parcel outgrows a single box's slice.

**Over-budget is two different problems (only one needs a human):**

- **Throughput (too many visitors)** — self-caps automatically: a **capacity door**
  (party-aware — your group is admitted as a unit; held slots so you're never split from
  the people you came with). No editing.
- **Baseline bloat (content too heavy even quiet)** — the *only* case needing the human
  edit. **The system sets the budget + the ultimatum; the owner does the cutting** (the
  editorial choice is never the system's). Ladder: **flag + target + deadline → grace
  (keeps running) → uncured → dormancy** (dark, content fully preserved, revivable) →
  truly abandoned → **reversion** (the residency/eviction substrate). Owner's two levers,
  both theirs: **cut** (trim, their call what goes) or **improve** (raise quality/demand
  → the function grants more). **A guaranteed floor**: every parcel gets a baseline it's
  *never* squeezed below (the `/home/` "never spaceless" analog), so the ultimatum only
  ever chases genuine bloat.

**Scarcity must be *felt* — and it must be *legible*.**

- Being turned away at a full door is the mechanism *working*: you learn a shared
  resource is finite and valued only by bumping into it. Don't apologize for the
  friction; it's the whole point of the economy (the cleanest gamification-mirror
  instance).
- The friction is only tolerable if it's **fair and understood** — same DNA as the
  record (verify-don't-trust). When you're in line you can see the **live load** (47/50),
  the parcel's **earned budget** and the visible signals behind it, and the **allocation
  formula itself** (public code, weights set by the polity — not a hidden operator knob).
  And **your waiting *is* the demand signal** — standing in line is the input pushing the
  area's budget up; you're on the demand side of a market, not at the mercy of an
  algorithm. Whether waiting moves the needle depends on the weights (see open Q) — but
  the formula is public, so you can *read* why you're waiting and what would clear it.

**Admission taxonomy — match the model to the content's shape** (don't rank claims at
the door; that's opaque/gameable/firewall-adjacent):

1. **Casual persistent commons** (town square, vista) → equal queue, party-aware door,
   felt scarcity. **The only place the wall belongs.**
2. **Personal / quest / session content** → **instanced** (your own copy), never gated by
   strangers. Urgent *personal* content lives here.
3. **Live shared events** (concert, ceremony) → **ticketed / reserved**, capacity
   *provisioned ahead*. Urgent *group* content lives here.

(2) and (3) lean on the deferred instancing/provisioning (Level 2); near-term they're
"keep timed content off the crowded commons + a reservation seam." Value knob: *how
much* you instance — too much fragments the shared world into single-player bubbles.

**Subsidiarity — the federated allocation (this is the sharpest "federalism"):**

- Allocation is **hierarchical/delegated, not flat.** The public entitlement function
  sizes a **top-level block** (to a managed group / estate); the holder **sub-allocates
  within their block by their own policy, at their own granularity**; children can
  re-subdivide. Turtles down the parcel tree (subdivide / parentParcel already support
  it).
- **The autonomy boundary:** the public formula operates **only at the seam** between the
  commons and the top-level holder. **Below that seam the commons doesn't reach in** —
  your internal quotas are your business. (This is the "trim without dictating" tension,
  resolved by the *boundary* rather than a nicer algorithm.)
- **The Ch 7 dial recurses.** A managed group running its block is a **mini-polity** —
  it runs its internal allocation on its *own* dial (lead-decides → members-vote). The
  operator↔republic dial applies at *every* level, over each level's own block.
- **Accountability recurses to the local constituency.** The commons answers to the whole
  polity (its formula public, on the record); a group's internal split answers to *its
  own members*, not the commons. Legibility is local.
- **Reconciles "territory is property, not politics / no Dept of Narnia":** the *public*
  state stays functional and non-territorial; *private* holders self-govern their held
  blocks (a group can be as political internally as it likes). Federalism = the
  **nesting of self-governing private blocks under the public commons**, each with a
  delegated slice of the one scarce resource.
- **Scaling bonus:** the central formula only ever sizes top-level blocks, not the
  millions of leaf parcels — delegation absorbs the depth. Subsidiarity as a performance
  property.

### ⭐⭐⭐ WHO IS CHARGED — rate on the author, volume on the minter (2026-10-08)

Worked out from the vehicle case (a craft whose whole value proposition is
crossing the boundaries attribution is defined by — see
[navigable-water-slate](../world/navigable-water-slate.md)). ⭐⭐ **Every
one-party answer produces an injustice, because the cost has two factors
and two different parties each control exactly one.**

> **Total compute = cost-per-use × volume-of-use.**

| factor | who controls it, entirely | who is charged |
|---|---|---|
| **rate** — how expensive is one tick of this object | ⭐ the **author**: caching versus recomputing, what it polls, how often | ⭐⭐ **the author**, as a property of the **template**, against their own grant |
| **volume** — how many instances, how often, how long | ⭐ the **owner/operator**: ten toasters when one would do | ⭐⭐ **the minter** (below) |

⭐⭐⭐ **And the author's exposure is bounded by their catalogue, not by
adoption**, because rate is per-instance-hour and independent of how many
instances exist. **Popularity never lands on the author.** That is the
property that makes the rule safe.

### ⭐⭐ Why this is the backstop the author needs

The author is the main party who can decide whether an object uses a lot
or a little, and **most of that is just choices they make** rather than
anything emergent. ⭐ So the rate *must* stay with them — and it doubles
as the **maintenance signal**: a template whose rate climbs after an edit
is a regression its author owns and can see, in their own budget, without
anybody reporting it.

### ⚠⚠ Volume follows CAUSE, never CIRCUMSTANCE

That distinction is the whole rule, and three drafts failed on it:

| rejected | why |
|---|---|
| ⛔ **the template's origin parcel** | charges the **author** for other people's volume → a **tax on contribution**. Produces the abstract-common-torch workaround, and then enclosure: Narnia restricts who may use Narnia's torch, Middle-earth clones it rather than paying, Narnia restricts cloning and export. ⭐ Good for its shipwrights, bad for everyone who wants a boat |
| ⛔ **where the thing IS** (the host) | ⚠⚠ **a griefing vector**: carry the most expensive item in the game into the parcel of somebody you dislike and run up their bill. Their only defence is **restricting whose content they host** — which is the *same enclosure*, relocated onto the bystander, and it punishes exactly the openness the project is built to encourage |
| ⛔ **the owner, always** | most of the world is **unowned**. `props:` and `cast:` clone set dressing with no owner and often never acquire one; and ⭐ **there is no slavery in this game**, so an NPC cannot be owned at all. Self-owning NPCs would be a free lunch — clone a thousand guards and they foot the bill |

⭐⭐⭐ **The rule: volume is charged to the chattel owner if there is one,
and to the MINTER if there is not.**

The minter is **whoever caused the instance to exist**, and ⭐⭐ it is
**recorded on the instance at creation from the execution context, once** —
which makes it definitional after birth and therefore ungriefable. Nobody
can change it later except by taking ownership, and ownership needs
consent.

⭐ The shipped precedent is exact: [provenance.md](../../subsystems/provenance.md)
already does *"`authoring_events`, **context-derived author**, the
`recordAuthoring` gate"* — this is the same move pointed at compute
instead of credit, and `ExecutionContextApi.runRoot` already propagates a
well-defined Root through `StuffApi.create`.

What it resolves to, as a **check** on the mechanism rather than a
definition of it (*lists are not wrong, they are unbounded*):

| minter | example |
|---|---|
| a **staging host** | the millsite's `props:` and `cast:` — ⭐ **so the miller's volume is the millsite's parcel, and nobody owns a person** |
| a **Warren** | a budded `MultiLocation` — the Warren's own budding policy caused it |
| a **`SpatialZone`'s spawn sweep** | `stocks` / `favours` / `blessingOdds`, ⭐ *"because only a region in space can stock goods"* |
| an **explicit clone** | a wizard's `clone` — and a player cannot clone, so the vector does not exist |
| a **brain acting as a business** | `restocks` buying as the house, exactly as `wallet use house` already stamps |
| ⭐ a **chattel owner** | **overrides the minter** once a stamp exists |

⭐⭐ **And it asks nothing new of content authors.** Nobody declares an
owner; **the stager is already in the row** — `props:` and `cast:` are
written today for entirely different reasons.

### What it buys

- ⭐ **Authorship is free**, so Narnia *wants* Middle-earth cloning its
  torch: no cost, all reputation. **A popular template is an asset to its
  author rather than a liability.**
- ⭐⭐ **The abstract-common-torch workaround retires.** It existed only to
  route a charge away from the commons; if volume follows ownership and
  minting, the commons never carried one — so the common torch can be
  concrete, free to clone, and charged to whoever holds it.
- ⭐⭐⭐ **And the convergence pressure disappears.** Cloning the shared
  torch saves you nothing (instance-hours are instance-hours), while
  authoring costs you rate-budget — so you publish when your version is
  genuinely *different*. **A tax on redundancy, not on divergence**, which
  is the pressure the architecture wants.
- **The host is never charged**, so the griefing vector does not exist.

### ⚑ Three flanks, unresolved

1. ⚑ **Measuring a rate.** How you measure one object's cost per tick
   inside a shared runtime. ⭐ `measurement.md`'s line holds (*the engine
   may read a measurement*) and **a per-use rate cannot be inflated by
   use**, so there is no griefing surface in the measurement itself — but
   if it can only be measured in aggregate it becomes an estimate, and
   estimates are arguable.
2. ⚑⚑ **Interaction cost belongs to neither party.** A torch that is cheap
   alone and pathological at two hundred in one room is a cost **neither
   the author nor any individual owner chose.** Rate misses it (each is
   cheap); volume misses it (each owner has one). ⚠ Probably a
   **grant-sizing** problem rather than a billing one — a locality that
   admits two hundred torchbearers hits its own ceiling — but that is
   host-side consequence again, without a transferable bill, and the
   distinction may not survive scrutiny.
3. ⚑ **What stamps a chattel owner.** The accounting hinges on ownership,
   and stamping happens on *some* acts (`consign` stamps an unstamped
   author-owned good) and not obviously all. ⚠ **If picking a thing up
   does not stamp it, there is a long tail of unowned objects living in
   players' pockets on somebody else's budget**, and the set of acts that
   stamp is the real boundary of this design.

## Movement 3 — The license is the land, written as law

### ⭐⭐ Where the license landed (2026-12-30) **[in conversation with the owner; each line marked]**

The question: *"what kind of license do I need for the Compact to function at the highest level … what license is the best
for facilitating the kind of collaboration we want?"*, meaning many organizations running the platform.

- **The engine stays AGPL-3 [the owner: "probably still fine"].** The law is code, so whoever could hide their code could
  have secret laws. Permissive licenses allow that, and the plain GPL does not reach a server. The cost is real: some
  companies refuse AGPL (Google's published policy bans it). It does not stop anybody playing, streaming, sponsoring,
  running a server or selling their own content.
- **Content is Creative Commons, not the software license [the owner's idea].** No split of the monorepo: a pack already
  keeps data in `content/` and code in `src/`. Proposed: `src/` and the engine AGPL; `content/` Creative Commons, named by
  each pack on a `license:` line; the platform pack all AGPL, since its data is the engine's own; **BY-SA** for ours, and
  never the noncommercial one by default (it would scare off streamers and any organization that earns money).
- ⭐⭐ **The license is not the pen [DECIDED — the owner, asked whether Dave's Bar is held back].** *"it should be just as if
  I'm any other contributor to the game. the license is the license but internally I control the pen over whatever."* The
  license says who may copy; title says who may change it here. No exception for the founder's content.
- ⭐⭐ **Building on is not modifying: an author chooses the license of their own code [DECIDED — the owner, 2026-12-31: *"let them choose"*; the wording is a lawyer's].** One condition: everybody can read it. So nobody can run a secret rule, and somebody may still sell an expansion. Changing a platform file is still AGPL. The § 7 exception below, plus: naming or
  extending one of our rows does not make somebody's content an adaptation of it. Visibility stays mandatory.
- **No signing-over of rights [PROPOSED, unruled].** Contributors certify the work is theirs to give (a DCO), and nobody
  assigns copyright to the company. ⚠ It means the owner can no longer relicense alone, and no separate license can be sold
  to a company that refuses AGPL. AGPL § 14 allows a named proxy to accept later versions; that could be the Compact.
- **What no license does:** make a member send changes back, honor standing from another server, or prove it runs what it
  published. That is a members' agreement, held to by the name.

⚠ **Before the first outside contribution:** the exception and the content license go in while there is one author. Settle
the chain of title first ([company-and-capital](../../company-and-capital.md) Part 1), and ask a lawyer how much of the
agent-written work can be copyrighted at all, since a license on what cannot be binds nobody.


- **Content:** **CC-by-default, not CC-by-mandate.** Mandatory CC would forbid licensed
  content; an author (or a funded operator) may license on other terms. Open default,
  author's choice.
- **Code — the mechanical reality:** because the platform is mixins-all-the-way-down,
  *every* author extension links against the core (imports `Stuff`, the security gate,
  the mixin machinery) — so under plain **AGPL-3** it's a **derivative work → forced
  open.** "You can't escape the platform": you always compose the core, so you always
  derive. **Today all invention is bound to AGPL** — a dealbreaker for a licensed game
  layer.
- **The resolution — a composition/linking exception** (the LGPL / Classpath pattern;
  legal to bolt onto AGPL via GPLv3 §7 additional permissions). Move the copyleft
  *boundary*:
  > **Modifying the core is copyleft; building *on* the core is not.** Edit a core file
  > → AGPL, shared back. Compose the core's mixins into your *own new* classes → the
  > exception frees them; license as you choose.
  - The **mixin architecture makes the boundary crisp** — not the usual murky
    "is-my-plugin-a-derivative" fight, but an architectural fact: you either edited a
    core mixin or added a new one that composes them. The composition seam *is* the
    license boundary.
- **Two guardrails:**
  1. **Visibility is mandatory everywhere, separate from reuse.** Every running piece of
     code is *inspectable* (the security gate sees all code anyway) → a proprietary
     combat system is **source-visible but not copyable.** Verify-don't-trust survives in
     the licensed tier. Licensing controls *reuse*, never *opacity*.
  2. **The core commons still grows** — the one cost is that *extensions* are no longer
     force-shared; but every improvement to the *substrate* stays copyleft, so the shared
     foundation keeps compounding. Only the towers on it can be private.
- **The license architecture = the land architecture, in law:** **public code = AGPL**
  (the shared law, copyleft); **private invention + content = the author's license**
  (proprietary allowed, visible-but-owned).
- **Distribution — two shippable kinds:** **content-packs** (pure data; CC-default or
  licensed; installed pre-startup) + **code-modules** (invention; AGPL if it touches the
  core, the author's license if it composes-and-extends). A paid "Tower of X" = a
  proprietary code-module + its content-pack, both source-visible, on an open core it
  can't fork closed.

## The kernel/necessity refinement (what's actually constitutional)

The interrogation that reframed the kernel/module split:

- **"Kernel" was smuggling two questions.** *What does the machine need to function?*
  (can it decide at all?) vs. *what does the point need?* (is it worth running?).
- **The test:** *strip it away — can the machine still decide? If yes, it's a choice, not
  a necessity.*
- **The true necessity-kernel is tiny:** the **decision machine** (three chambers +
  branches + amendment process) + **attribution/provenance** (so contributions are
  measurable — the labor chamber runs on *attribution*, not *property*: you keep
  standing earned from past engagement even if the work is later seized) + the **engine
  physics** that keep the shared box from crashing (compute-metering, the security gate,
  an honest record) — which sit *below* the constitution, more laws-of-nature than
  clauses.
- **Everything that makes it *good* — the firewall, property, due process, the compute
  floor — is a *choice the community entrenches*** (eternity clause) or a
  **participation-enabler** (installed at ratification), **not founding kernel.** A
  plutocracy where money buys power *functions* as a decision machine; we floor the
  firewall by *choice*. Property is the same: an amendment-roster / eternity item, not a
  founding necessity.
- **So almost none of the compute economy or the license regime is constitutional.** The
  constitution guarantees *the machine that lets a community choose* its own land,
  compute, and license regime. **Even the floor is chosen** — Ch 7's amendment-roster
  logic, followed all the way down.

## Open questions (values, not mechanism)

- **Quality vs. demand — which dominates the entitlement function?** A brilliant-unvisited
  vs. shallow-popular parcel. Demand-weighted → lines self-clear; quality-weighted → a
  popular-shallow line *persists as a legible values statement*. The coefficient weights
  *are* this choice.
- **The compute floor** — per-citizen or per-parcel, and how big.
- **Whether demand should count at all** (invites building-for-clicks) vs. quality-only
  (purer, slower to reward a newcomer nobody's found yet).
- **Content openness** — mandatory-open vs. author's-choice — turned on the fork right:
  *does forking need to rebuild the whole world, or just the system?* Resolved toward
  **author's-choice (reservable/licensable) + a hard visibility floor** — because the
  compute model already gives authors real property (the live parcel), so copyright
  exclusivity isn't needed to own something, and exit-of-the-*system* survives.
- **Instancing balance** — how much to instance before the shared world fragments.
- **Group-WIP namespace** — dedicated branch vs. tagged-and-searchable (implementation).

## Cross-refs

- Economy home + reconception: [cooperative-slate.md § The money membrane / § How
  territory is held](../society/cooperative-slate.md).
- Kernel/module + the three-floor test: [../../governance/draft-constitution.md](../../compact/governance/draft-constitution.md).
- Content-packs (the pure-data distribution unit): `content-packs-slate.md`.
- Courts / eminent-domain (the takings path private→public): `courts-judiciary-primitive`
  (memory).
- Video: manifesto `rerecord-appendix-b.md` ("The Land"), downstream of
  `rerecord-appendix-a.md` ("Ratification & the Dials").
