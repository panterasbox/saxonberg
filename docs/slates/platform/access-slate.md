# Access & authorization slate (working doc)

> **Status: PARTIAL** — the `can()` core shipped as `AccessApi` over
> parcel title → [access.md](../../subsystems/access.md) +
> [parcel.md](../../subsystems/parcel.md); the content-write class
> allowlist shipped in `CmsLogic`; the deferred caller policies were
> RETIRED, not built. ⭐ The v2 relaxation shipped sideways 2026-09-25:
> the code-trust gate now baselines on a row's OWN fields, so a
> protowizard may author, copy and move a row that inherits its class
> from a parent — what stays refused is naming, changing or redirecting
> code, which is the thing the gate was ever for. ⚠ The lease model lost both its stated
> consumers (the CMS and the holodeck each shipped without one).
> **Left:** the structured audit sink (call-security Pillar 5 — denies +
> `forceX` uses → `MudlogApi`, which is unwired) · action-level `can()`
> for non-staff verbs (chat gag-as-deny, channel post/moderate roles,
> guild kick, field masks) + deny-wins composition · the location/context
> source · the lease-vs-quota design question, which should not ride the
> audit sink's cycle · **a real isolate for author code** (`isolated-vm`;
> closing `process` and the `vm` constructor escape — the cms build's import
> guard made getting around a gate flagrant, not impossible; access.md
> § The import guard)
> **Size:** a tail

> **⚠ AUDIT 2026-08-08 — this slate should be SPLIT; half of it is a
> design question, not a build.** Checked against the tree when GitLab #13
> was closed here.
>
> - ✅ **The audit sink is the clean survivor** — genuinely unbuilt, and
>   documented as such at
>   [call-security.md](../../subsystems/call-security.md):33: *"no
>   structured audit sink is wired in. `MudlogApi` exists but…"*.
>   Self-contained, still wanted, and the piece to pick up first.
> - ❌ **The lease model has lost both its stated consumers.** This slate
>   and its issue justified leases as the thing that "unblocks the CMS"
>   and carries the holodeck. Neither held: the **CMS shipped without a
>   lease** ([cms.md](../../subsystems/cms.md), on the code-trust axis),
>   and the **holodeck shipped independently** as
>   [sandbox.md](../../subsystems/sandbox.md) — circle-scope taint, the
>   PM policy table, the Layer-4 boundary, the Forkable substrate. So
>   "should there be an access lease at all?" is now an open **design**
>   question with no consumer pushing it, not a queued build.
> - ⚠️ **"lease" exists in the tree, but not this lease** —
>   `lib/attendant/Attendant.ts` (queue + lease over storefront
>   attention), `ParcelRegistry.ts`, Duncan Hall's `provision` verb. The
>   governing shape: a **lease** fits an *exclusive* resource, a **quota**
>   fits a *common-pool* one. Attendant attention is exclusive, which is
>   why it got one. Whether authoring/access is exclusive enough is
>   precisely the question above.
> - ✅ **The class-allowlist for content writes already shipped** —
>   `platform/idea/api/CmsLogic.ts` gates `class` / `hydratorClass` /
>   `behaviors[].brain` on `isWizard`. See
>   [scoped-authoring-slate](./scoped-authoring-slate.md)'s audit.
>
> **Recommended split when picked up:** the audit sink and the lease
> question are different work at different confidence levels and should
> not ride one cycle.

Working slate for **authorization** — the scattered access checks
(chat post/moderation, door locks, guild kick, file write-scope, wizard
verbs, the `forceX` admin bypass) unified into one model. Distinct from
`call-security` (the code-trust *mechanism*) and from the RPG sense of
"capability" in [capability-magic-slate.md](../engine/capability-magic-slate.md)
(abilities/power) — here **capability = access authority**.

> superseded — the reserved slots were RETIRED, not filled: `AdminOnly` is
> gone, `Admin` / `ByCommandGiver` / `ByActingAvatar` / `ByResponsibleAvatar`
> and the stack-walkers are *"not on the roadmap"*
> ([call-security.md](../../subsystems/call-security.md) § caller-identity policies);
> privileged mutations ship as the narrow-entry pattern
> ([access.md](../../subsystems/access.md)).

See also:

- [docs/subsystems/call-security.md](../../subsystems/call-security.md) —
  the enforcement substrate (caller-identity policies, frames, shadows,
  force-bypass, the audit gap). This slate realizes its reserved
  permission seam.
- [grouping subsystem](../../subsystems/grouping.md) — `GroupApi`; **group-role is
  a capability source** (control-via-groups). The facade pattern this
  slate mirrors.
- [chat-slate.md](../engine/chat-slate.md) / [emotes-slate.md](../engine/emotes-slate.md)
  — consumers: channel post/moderate roles; the **expression-policy /
  emote-only gag** is `can(actor, 'speak', channel)`.
- [docs/subsystems/properties.md](../../subsystems/properties.md) — field-
  level access (masks) is a fine-grained consumer.
- [scoped-authoring-slate.md](./scoped-authoring-slate.md) — access on
  **WRITE** (the per-field (policy, validator)); the *do/see/write*
  shape below.
- [spoiler-slate.md](./spoiler-slate.md) — access on **SEE/KNOW** (best-
  effort fact-gating); the other arm of the shape.
- [docs/subsystems/command-routing.md](../../subsystems/command-routing.md)
  / command-spec — validators are the action-level enforcement point.
- [docs/subsystems/messaging.md](../../subsystems/messaging.md) —
  **`MudlogApi` is the audit sink** (closes call-security's Pillar 5).
- [docs/design-philosophy.md](../../design-philosophy.md) — diegetic-first
  access; liberal diegesis for the meta-tier.

---

## Principle

> superseded by what shipped — capability is **title over a resource
> within your extent, never a tier**
> ([access.md § The two account axes](../../subsystems/access.md)); one `can()`,
> enforced by validators + controller checks
> ([access.md § Where the gate lives](../../subsystems/access.md)).

---

## The capability core — `can(subject, action, resource)`

> superseded — `AccessApi.can(subject, action, resource)` shipped as a
> **title dispatch** (group membership / player identity / organization
> staff-or-authority over `ParcelApi.ownerOf`), with the subject the current
> `CommandGiver`, never a stack walk; there are no pluggable capability
> sources and no tier ([access.md § The two account axes](../../subsystems/access.md),
> § Subject = current command giver).

---

## Two enforcement surfaces, one core

> ✅ shipped in a different shape — method-level is the **narrow-entry
> pattern** (`FromController` on the mutation + `can()` in the one
> controller), not an `Admin` policy; action-level is the typed-preload
> validators + controller-body checks ([access.md § The narrow-entry pattern](../../subsystems/access.md),
> § Where the gate lives).

---

## Diegetic-first (the project flavor)

> superseded — `can()` reads title only. A locked door does not consult
> `can()`: the lock asks what you carry, never who you are
> ([credential.md](../../subsystems/credential.md), [boundary.md](../../subsystems/boundary.md)).
> The location/context source never shipped
> ([access.md § What's NOT in this build](../../subsystems/access.md)).

---

## The unification

Everything we'd been scattering collapses into instances of one model:

| Scattered check | Becomes |
|---|---|
| command validators (`requiresAnimate`, wizard-only `eval`) | action-level `can()` / tier requirement |
| chat post · **moderation gag / emote-only** | `can(actor, 'speak', channel)` (expression-policy = a capability source) |
| door locks | `can(actor, 'open', door)` ← key possession |
| guild kick · channel moderate | `can(...)` ← role via `GroupApi` |
| file / source-tree write-scope | `can(actor, 'write', path)` ← ownership/scope |
| `AdminOnly` stub + `forceX` | real `Admin` policy ← tier; force = the audited bypass |
| property field masks | fine-grained `can()` on field access |

One mental model, many sources.

## The broader shape: do / see / write × circumstances

The unification goes wider than *actions*. The same circumstance-
conditioned-gating shape covers three kinds of thing a subject can be
gated on, and the access "context" spans more than role/scope:

> **What can a subject *do / see / author*, under what *circumstances*?**
> - **action**: **DO** (verbs — this slate's `can()`) · **SEE/KNOW**
>   (perception/inspection — the [spoiler slate](./spoiler-slate.md)) ·
>   **WRITE/AUTHOR** (content authoring — the
>   [scoped-authoring slate](./scoped-authoring-slate.md)'s per-field
>   (policy, validator)).
> - **circumstance**: role/tier · ownership/scope · **choice** (opt-in
>   self-restriction) · **integrity/progress** (imposed gates).

So:

- **Authoring** = access on **WRITE** (the per-field access *policy* is
  literally `can(subject, 'write', resource.field)`; a value-validator
  rides alongside).
- **Spoilers** = access on **SEE/KNOW** (revelation conditions extended
  with progress/integrity + a choice filter, over the percept model).

**Same shape, but two rigors — and the split is load-bearing:**

| | enforcement | why |
|---|---|---|
| **DO / WRITE** | **hard, server-enforced** | guards malicious *action*; knowing the source doesn't bypass — the server rejects the call regardless. |
| **SEE/KNOW** | **best-effort** (server withholds the fact) | guards *experience*; the content is ultimately public (open source), so it's a courtesy, not a boundary. |

These stay **distinct consumers with their own policies** (per the
per-consumer stance below) — not one mega-engine. The unification is the
*mental model* (one shape across do/see/write × circumstances), which is
what keeps the three from drifting apart; the *rigor* differs by threat
model.

## Force-bypass & deny composition

- ✅ **`forceX`** shipped as narrow-entry: `forceDestruct` / `forceMove`
  gated `FromController`, the controller running `can(giver, 'force-…',
  target)` ([access.md § The narrow-entry pattern](../../subsystems/access.md)). No
  `Admin` policy, no tier.
- **Deny-wins** (fork #3, *leaned yes*): when a grant and a deny collide
  (a gagged guild-officer), the deny wins — reusing the grouping
  **override-layer** pattern (effective = grants − denies). Gags, bans,
  and lockdowns are denies that subtract from otherwise-granted access.

## Audit (a free win)

Call-security's Pillar 5 (audit) is an explicit gap — denies/shadow
events aren't wired to `MudlogApi`. Route **authorization denies + every
`forceX` use** to the Mudlog audit sink. This *also* satisfies the
moderation control plane's audit need: one stream for "who was denied /
who force-bypassed / who was gagged."

> Sibling, not the same instrument:
> [call-security-pass-slate § The audit rail](../tech-debt/call-security-pass-slate.md)
> designs the PERMIT side — `@Audited`, a sampled record of allowed
> sensitive calls with their runtime args into `audit_events`. This
> section is the DENY side (denies + `forceX` uses). One audit build
> should carry both; neither slate restates the other (cluster pass
> 2026-09-21).

---

## Worked scenarios

- **Locked door (diegetic, possession):** `open door` → controller
  `can(actor, 'open', door)` → door requires a fitting key; actor's
  possessions satisfy it → opens. No ACL, just the world.
- **Guild kick (group-role):** `guild kick rookie` → `can(actor, 'kick',
  guild)` → `GroupApi.roleOf(actor, guild) == officer` → allowed; the
  guild system performs it.
- **Moderation gag (deny-wins):** a gagged player `chat guild hi` →
  `can(actor, 'speak', guild-channel)` → grant from membership, but the
  gag deny wins → refused + audited.
- **Wizard force (tier + bypass):** `destruct foo -f` → controller tries
  `StuffApi.destruct`; on veto, `forceDestruct` (gated by the real
  `Admin` policy ← wizard tier) → succeeds; the force use is audited.
- **Owned room (ownership):** in your home-room you may `describe`/`build`;
  a visitor can't — `can(...)` ← ownership.

---

## What this stresses

- **call-security** — realizes `AdminOnly`→`Admin`, the deferred
  actor-aware policies, and `getActingAvatar`/`getResponsibleAvatar`;
  wires denies to the audit sink (Pillar 5).
- **grouping** — `GroupApi` becomes a capability source; `roleOf` feeds
  `can()`.
- **chat / emotes** — channel roles + the expression-policy gag become
  `can()` consumers/sources.
- **command framework** — verb-level `requires:` validators; controllers
  call `can()` for resource-level checks.
- **MudlogApi** — the audit sink for denies + force uses.
- **properties** — field masks as a fine-grained consumer.

---

## Open questions

1. **`can()` scope now** — *Lean incremental:* realize the real `Admin`
   policy + tier + group-role source against today's consumers
   (`forceX`, chat, doors); grow sources as needed. No speculative DSL.
2. **Subject resolution** — `ByActingAvatar` vs `ByResponsibleAvatar` vs
   `ByCommandGiver`. *Lean: responsible/acting avatar.*
3. **Deny composition** — *Resolved-lean: deny-wins* (override-layer
   pattern).
4. **Capability representation** — predicate `can(actor, action,
   resource)` (*lean*) vs a typed capability-token vocabulary (heavier,
   but greppable/auditable like `forceX`). Possibly a hybrid: predicate
   core, named tokens for the audit-critical few.
5. **Tier ladder** — how many rungs (player / builder / wizard / owner?),
   and how each is diegetically wrapped. *Lean: a short ladder; tiers are
   one capability source, not a separate system.*
6. **Where `can()` lives** — a thin `AccessApi` (cross-cutting, no host —
   the sanctioned Api case) vs purely call-security policies calling a
   shared core. *Lean: a thin `AccessApi.can()` both surfaces consult.*
7. **NPC / system subjects** — system-initiated actions bypass (the
   `SystemRoot`/null-caller path); NPCs are normal actors. Confirm the
   bypass boundary.
8. **`clone`'s representative is order-dependent** (from storage-and-ice,
   MR !378, 2026-10-18). `CloneController` answers title through a row's
   FIRST LIVE INSTANCE (access.md § the clone row), so any venue that
   `props:` a shared row can change who may clone it: Hollow Mere propped
   the cooper's gauging rod, booted first, and the assembly drive's
   founder was refused `access-denied` at the cooperage. Worked around by
   giving the icehouse its own row (`extends:` the cooper's). The
   code-maintenance doctrine would ask the ROW's title (`canAtPath`);
   changing `CloneController` was out of that build.

---

## Build order

Incremental, against real consumers — no speculative framework.

**Wave 1 — realize the seam, coarsely.** `AccessApi.can()` thin core; the
**tier** capability source + the real `Admin` policy (replaces the
`AdminOnly` stub, re-gates every `forceX` uniformly); the
**group-role** source via `GroupApi`. Wire denies + force uses to the
`MudlogApi` audit sink. Subject resolution via the (now-built)
`getActingAvatar` helper.

**Wave 2 — diegetic sources + action-level.** Possession (keys/locks),
ownership, location sources; the `requires:` verb validator + controller
`can()` checks; migrate chat post/moderate + the expression-policy gag
onto `can()`; deny-wins composition.

**Wave 3 — depth.** Field-mask fine-grained checks; richer tier
semantics; the audit/review tooling (with the moderation control plane);
any typed-capability-token layer if the audit-critical set grows.

---

## What this slate does NOT cover

- **The call-security mechanism itself** (proxy, frames, shadows,
  caller-identity policies) — consumed/extended, not redefined.
- **Domain role models** (guild ranks, channel roles) — those are
  *capability sources*; their internals live in their own systems.
- **RPG capability/abilities** — [capability-magic-slate.md](../engine/capability-magic-slate.md);
  different sense of the word.
- **The moderation control plane** — moderator tooling/scope/audit-review
  is the moderation subsystem; this slate provides the gag-as-deny + the
  audit stream it consumes.
- **Authentication / accounts** — *who you are* (OAuth/login) is upstream;
  this slate is *what you may do*.

---

## Once shaped into formal requirements

This slate boils down to:

- **`can(subject, action, resource)`** — the thin predicate core; the
  pluggable diegetic-first capability sources (possession / ownership /
  group-role / location / tier); the requirement-declaration shape.
- **Subject resolution** from the frame stack (`getActingAvatar` /
  `getResponsibleAvatar`); the chosen deferred policy.
- **Two enforcement surfaces** — method-level call-security policies
  (`Admin` realized, `ByActingAvatar` → `can()`, the `forceX` bypass) and
  action-level (validators + controller `can()`).
- **Deny-wins** composition (override-layer); gag/ban/lockdown as denies.
- **Audit** — denies + force uses → `MudlogApi` (closing Pillar 5).
- The **unification** of chat/moderation/locks/guild/file-scope/wizard
  checks onto the one model.
- Tests: a keyless actor is denied `open` on a locked door; a guild
  officer passes `can('kick', guild)`; a gagged member is denied
  `'speak'` despite membership (deny-wins); `forceDestruct` is gated by
  the real `Admin` policy and audited; a system/null-caller action
  bypasses; an unauthorized `eval` is refused by tier.

The typed-capability-token layer, field-mask depth, the moderation
control-plane tooling, and the full tier semantics wait for their own
waves.

## ⭐⭐ Inspection — authority over people inside your extent **[DECIDED — the owner, 2026-11-07]**

Out of the size build ([size-and-carrying-requirements](../../subsystems/carrying.md)
§ Authority). Inside an extent you hold, queries reach the true state of **your content**: rooms,
fixtures, vessels, stock, staged NPCs. **Other players are not your content.** But the owner: *"if some
player enters my content and reports an issue I need to be able to inspect them up and down to
troubleshoot."*

- **Inspect is a seat grant**: one more power in the moderation grant set (delete, mute, eject, ban,
  **inspect**), reaching the holding organization's extent
  ([moderation-slate](../society/moderation-slate.md) § 5). The committee chair holds it and grants it to
  the members who need it.
- ⭐ **Every inspection of a player is logged, and the inspected player can see it**: who, by which
  seat, when. It's the privacy slate's answer to *"prevention is impossible"* (detectable, attributable,
  costly). What an inspection shows is labeled **builder information**, never something a character
  perceived.
- **Sub-extents: a closed menu the parent sets when it grants** *"it depends on the law of the land … a
  few different settings any given committee would want to select from, not anything goes"*:

  | option | the parent's inspection inside the sub-extent |
  |---|---|
  | **retained** | full (public administration, a company's own branches) |
  | **with notice** | allowed, with the sub-holder told (a landlord's right of entry) |
  | **by consent** | only with the sub-holder's agreement, case by case |
  | **relinquished** | none (it was sold) |

  A jurisdiction's law **narrows which options are allowed** under it, inheriting down the title tree
  as the custody limit does. **The log is the one thing no option turns off.**
- ⭐ **It gives a committee a reputation** for how it uses its power, and privacy becomes one of the
  things a locality competes on (the stewardship slate's Tiebout argument). Old MUD wizards were known as
  snoops by rumor; here it's a record. The platform shows **facts** (each extent's option, each seat's
  log), never a ranking of its own. A newspaper's "most private towns" is fine.

## Left by the inbox build (!946)

A security denial still goes nowhere a member of staff looks. `MudlogApi` prints a line to a named person at a level, so a staff
log of denials has its channel; who is told, and how often, is not decided.

**Where a body stands can be claimed.** The boundary asks a body which side it is on (`getCircleScope`), and code holding one of
its own objects can assign over that method. Closing it means the gate reads the hard-private slot itself, which raises a
`logic-state` baseline by one ([sandbox.md](../../subsystems/sandbox.md)); older than this build.
