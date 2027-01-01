# Access

The access subsystem is the permission seam that `call-security`
explicitly reserved: a thin **`AccessApi`** facade with six
predicates plus a path-resolver helper, plus a **narrow-entry
pattern** for privileged mutations. The substrate lands on top of
the existing `grouping` (membership) and `zone` (inheritance walk)
substrates.

State and behavior live on the singleton **`AccessRegistry`**
Stuff at `/platform/idea/registry/AccessRegistry`; `AccessApi` is a thin facade that
delegates through the security gate. Every public Registry method
carries `@CallSecurity(FromModule('/api/access#AccessApi'))`, so
the only legitimate calling path is through the Api — external code
that grabs the Registry instance via `StuffApi.findByTemplatePath`
gets a reference but `SecurityError` thrown on any method call.

## ⚠⚠ Every predicate fails CLOSED when the Registry is absent

`lookupRegistry()` returns null before `/platform/idea/registry/AccessRegistry` is
registered — during early boot, and in any test that does not stand one
up. Five predicates (`can`, `canMutateZone`, `isWizard`, `isStreamer` —
since retired — `isArchwizard`) used to answer **`true`** in that window, undocumented.

**A missing authority is not a grant.** `isWizard` is the axis for
authoring TypeScript — it gates `eval` and writing a code file into the
source tree — so an unanswerable question resolving to *yes* made the
most dangerous door in the system the one that opened when the lock was
missing.

⚠ The cost is real, and it is why it was written the other way: a test
that exercises a gated path must now stand up a Registry or stub the
predicate. Closing it turned up **12 tests across three files** that
were passing only because the gate was absent — clone placement,
dorm provisioning and the release write transport. None was testing
authorization; each now declares the permission answer it depends on, at
its own setup, where a reader can see it. *A test that passed only
because the gate was missing was not testing the gate.*


## The two account axes, and title

Capability on this platform is **title over a resource, within your
extent** — never a tier. There is no author tier (content-packs wave 3
deleted `AccessApi.isAuthor`, the `requiresAuthor` validator and the MQL
permission snapshot): an *author* is anybody, and what they may do is
answered per resource by the title that covers it. Beside title stand
one **account axis** that is not about content at all — authoring
TypeScript (`wizards`, conferred by `archwizards`). (The livestream's
`streamers` axis retired with stream arrival, 2026-11-24: who may run a
stream is now the PEN on a program document — see
[livestream.md](./livestream.md).)

The substrate ships these predicates:

1. **`AccessApi.can(subject, action, resource)`** — resource-
   targeted ownership check. Resolves the resource's zone
   templatePath, then `ParcelApi.ownerOf(path)` (title → self-home,
   longest-prefix over parcel extents — see [parcel.md](./parcel.md);
   `null` when nothing covers the path), and dispatches on the owner
   kind: a **group** owner (`{ kind: 'group', path }` — the group kept at
   that path, paths D5) checks `GroupApi.isMember`; an **office** owner
   (paths Q3, S6) its holder, the vacancy rule included
   (`CompactApi.holdsOffice`, failing closed); a **player** owner is an identity match; an
   **organization** owner admits its staff — every non-exited seat that is
   not a membership seat (`Organization.employsAsStaff`; ⭐ bodies D149, the
   owner's R1: *a membership seat reads but does not write* — a guild's
   members read what it holds, by the read rule, and write none of it) —
   and its appointing authority (`EmploymentApi.holdsAuthority` — the
   office holder, or while the seat is vacant the office that appoints
   it). **A `null` owner denies** —
   untitled is nobody's. A non-resident organization also denies, with
   one `access.organization-owner` diagnostic per path (the organization
   must be a `boot:` entry of the pack that claims for it). The action is
   a free string; this build doesn't filter ownership by action.
2. **`AccessApi.canMutateZone(subject, zone)`** — the pen. For a
   **group** owner, true iff `subject` holds the pen at the **group's own
   path** (paths D5 — the owner role is retired): that path's holder,
   dispatched once more — a group path held by another group is that
   group's members', and a roll never holds its own; for an **office**
   owner, its holder; for a **player** owner, an identity
   match; for an **organization** owner, the same staff-or-authority
   test. Used by verb controllers when the target IS a Zone
   Template (transfer ownership, destruct the slice) — and by the
   `title subdivide` / `title transfer` subcommands. ⚠ Those two were
   **afforded by nothing** until the reachability sweep — the predicate
   below has always worked and the verbs that call it were unsayable;
   they became `PersonaMixin.self`'s, and since controllers-are-io W8 they
   are subcommands of the `title` noun (see
   [parcel.md](./parcel.md)). Resolves title the same
   way (`ParcelApi.ownerOf`); the covering parcel's owner is the
   nearest-ancestor owner the former upward walk found.
3. **`AccessApi.heldExtents(subject)`** — the inverse read: every
   `parcels` row whose holder admits the subject through the dispatch
   above, plus the subject's own `/home/<key>` root (a guest has none —
   `ParcelApi.homePathFor` answers null for a `guest-` identity, so no
   self-home rule ever gives a guest the pen). This is the
   **within-your-extent pattern**: a verb that used to ask "is this
   person staff?" now asks "where does this person hold?" and scopes
   itself — `broadcast --at <extent>` reaches the extent you name and
   hold, `teleport` moves you between two points inside ONE held
   extent, `find` lists paths under your extents, the CMS tree prunes
   to them, `errors` shows the diagnostics under them. A non-holder is
   told what they *do* hold, never "you are not an author."

   ⭐⭐ **The right frame is AUTHORIAL AUTHORITY, not privilege** (TPA
   reform D11). Free movement inside an extent you hold is not a perk
   the engine grants the powerful; it is the observation that *moving
   around inside what you author is not a journey*. The same authority
   that lets you edit the place lets you be in it. Cross the boundary
   and it is the Teleport Authority like everyone else, and the wizard
   axis — code trust — buys no movement at all.

   ⭐ **It asks the OWNERS, not the parcels.** Your own titles are one
   tracked read (`ParcelApi.extentsOwnedBy`); `institutionExtentsHeldBy` takes
   this dispatch as its argument and walks each distinct institution
   exactly once, unioning their extents — so an access check costs the
   number of people who hold ground, not the amount of ground. It used
   to run the holder test (groups, positions, offices) once per parcel
   ROW, on every check.

   ⚠ **A use-grant is not authorship, and it is excluded structurally.**
   `heldExtents` admits on `ParcelRecord.getOwner()` and never reads
   `grants[]`, so somebody who *leases* a place gets none of this and
   nothing had to be written to exclude them. That is worth stating
   because the tempting fix — "let a grant-holder move around what they
   lease" — quietly makes a lease into title, and the whole point of the
   grant vocabulary is that it is *not*.
4. **`AccessApi.isWizard(subject)`** — orthogonal wizard axis:
   **authoring TypeScript, and nothing else** (owner, 2026-11-05). True
   iff `subject` is in `'wizards'` or is an archwizard (D17 — and the
   Prime Minister is an archwizard, so PM ⇒ archwizard ⇒ wizard,
   derived). It is asked in exactly two places: `sourceWriteRefusal`
   (writing a code file — see *The code-trust lockdown* below) and
   `eval` (typing code). **Running** code, **reloading** it, **reading**
   it, and **naming** it from content (`class:`, `behaviors[].brain`, a
   command view's `controller:`/validators) are not the axis — each is
   decided by title, an office, or nothing. ⛔ A new `isWizard` check
   anywhere else is wrong by shape; `lint:wizard-axis`
   (`scripts/check-wizard-axis.ts` over `scripts/wizard-axis-allowlist.txt`)
   lists every file that names the axis, and the list only shrinks.
   ⭐⭐ **A CONTENT GENERATOR is just an author**: code that writes
   content rows is gated by `canAtPath` **by parcel title** exactly like
   a human author, which makes **its budget the extent it holds** rather
   than an invented quota, and **the titleholder the author of record**
   for whatever is generated under them. See
   [content-generation-slate](../slates/platform/content-generation-slate.md).
5. *(retired)* `AccessApi.isStreamer` — the streamer axis is gone
   (stream arrival, 2026-11-24). `rodney` is gated by `requiresProgram`:
   the giver's stream runs a program whose pen they hold. See
   [livestream.md](./livestream.md).
6. **`AccessApi.isArchwizard(subject)`** — orthogonal archwizard
   axis, the **wizard-conferral capability**. True iff `subject` is
   in `'archwizards'`. Archwizards confer/revoke wizard status via
   the `wizard grant/revoke <player>` verb (the `requiresArchwizard`
   validator). Archwizard membership itself is operator/root-managed
   (env seed + the `group` verb); the chain is
   `operator/root → archwizards → wizards`, with the Prime Minister's
   office above `archwizards` — the derived backstop, next.

### The Prime Minister backstop — code trust follows the seat

Whoever holds the `prime-minister` office **is a wizard and an
archwizard, derived on every check and never stored**
(`AccessRegistry.holdsPrimeMinister`, consulted after the group caches
by both `isWizard` and `isArchwizard`). ⭐ **An archwizard is a wizard** (wizard-axis D17):
`isWizard = wizards ∪ isArchwizard` and `isArchwizard = archwizards ∪
the Prime Minister`, so the chain PM ⇒ archwizard ⇒ wizard is derived,
never a second membership to keep in step. This is the top of the code-trust
chain the balance slate settled (2026-08-04) — **PM → archwizards →
wizards**, the PM seated by the polity: code trust is a *job assignment*,
grantable and revocable by the executive the polity chose, which is what
makes an otherwise env-seeded, operator-managed archwizard roster
politically accountable. Derived is the whole point: a stored grant
would survive the handoff that was meant to end it — hand the office on
and the old holder keeps code trust because a group row outlives the
seat. It is a floor, not a ceiling: an explicit `wizards` membership
still stands on its own. The world ships with **no** wizards and no
seeded operator identity — the founder's single credential only seats
the Prime Minister (`OfficeRegistry`, the one rule that names the
founder); everything downstream is the seat.

Plus one helper for slice-aware workspace verbs:

- **`AccessApi.resolveSourceFolderZone(sourcePath)`** — walks a
  source path against the template tree most-specific-first,
  returning the closest extant FolderZone instance. Workspace
  controllers in source/mirror mode pass the resolved zone as the
  access resource.

## `AccessRegistry` Stuff

The Registry is an `Idea + onCreate` singleton at
`/platform/idea/registry/AccessRegistry`. Instance state:

- `cachedWizardPlayerIds` / `cachedArchwizardPlayerIds` — Sets of the
  **member keys** on the two axis groups, `/platform/groups/wizards` and
  `/platform/groups/archwizards` (paths W3 — groups kept at paths); warmed
  lazily from `GroupApi.rollOf` on first `isWizard` / `isArchwizard` call,
  invalidated by each group's change listener.

**Group membership keys on the member's `templatePath`, uniformly** — a player
as `/platform/agent/Avatar/<playerId>`, an NPC (a staff agent) as its own path. There is
NO player-vs-NPC branch anywhere: the member key of any subject is just
`subject.getTemplatePath()` (`memberKeyOf`), and an authority roster (which
holds only players) simply never contains an NPC's path. The bare `playerId`
stays the **auth/account** identity (`getPlayerId`, `User.playerIds`, session,
the env `WIZARD_PLAYER_IDS`-style seeds and the `wizard grant <playerId>` verb)
— those boundaries convert once via `Avatar.getTemplatePath(playerId)`. Offices
(single-holder seats) stay playerId-keyed — they are player-only and never
exhibit the avatar-vs-NPC mix.
- `reportedUnresolvedOrganizations` — the paths already warned about
  (one `access.organization-owner` diagnostic per non-resident
  organization holder, not a flood).
- `wizardCacheCancel` / `archwizardCacheCancel` — onChange cancellation handles, cleared
  on destruct.

`onCreate` runs idempotent bootstrap seeding of the **tag-like** groups
(whose membership comes from env vars, not zone ownership). There is
**no `core` group** (content-packs wave 3): title is the packs'
manifests' to declare, and the platform's own roots are held by the
executive.

1. File `/platform/groups/wizards` if absent (`GroupApi.ensureGroup` —
   a tag-like group whose only role is gating the `isWizard` axis —
   authoring TypeScript), then add any playerIds from the
   `WIZARD_PLAYER_IDS` env var (additive + idempotent, `ensureMember`).
2. File `/platform/groups/archwizards` if absent (tag-like, gates the
   `isArchwizard` conferral axis), then add any playerIds from the
   `ARCHWIZARD_PLAYER_IDS` env var (additive + idempotent).

⭐ **P29 (paths W3):** the two are documents under `/platform`, whose pen
the executive holds — so the `group` verb **refuses both paths whoever
asks** (`group-kept-by-code`). Only `wizard grant|revoke`
(`setWizardMembership`) and the env seed change who is on them.

**Zone-ownership is NOT resolved here anymore.** As of property phase 0a,
ownership moved out of the editable `domain` zone template into the gated
`parcels` collection (the governing security invariant). The `ParcelRegistry`
owns the title store (a group holder names its group by path — there is
no name-to-ref resolution since paths W3); `onCreate`
seeds only the tag-like groups above. The former data-driven
`effectiveOwnerRef` / `resolveOwnerGroupName` machinery is retired.

Re-running boot against a populated DB is a no-op (existing
Groups are not overwritten; member seeding only adds missing ids).

## Ownership: the parcel layer

Ownership is no longer stamped on `Zone` — the three ownership fields
(`ownerGroup` / `accessGroups` / `ownerGroupName`) were **removed** in
property phase 0a. Title is a **parcel** in the gated `parcels` registry,
resolved by longest-prefix over parcel extents. `AccessApi.can` /
`canMutateZone` / `canAtPath` / `heldExtents` consult `ParcelApi` for
ownership; the access layer keeps only the *decision* logic (group
membership/role vs. player identity vs. organization staff/authority).

**`canAtPath(subject, action: TreeAction, path)`** (content-packs wave 2)
is the **path-targeted** form for the path-addressed trees: the
covering owner via `ParcelApi.ownerOf(path)` — rung 1 a parcel, rung 2
the self-home, otherwise `null` and a denial — then the same `can()`
dispatch of that owner. No zone step, no state default. `TreeAction` is
the closed vocabulary `'write-document' | 'write-template' |
'write-source' | 'install' | 'read' | 'broadcast' | 'teleport' |
'clone' | 'reload'`:
`write-document` is the document store's gate
([document-store.md](./document-store.md)) and the soul committee's
(`soul` writes under `/expression`); `write-template` the template
store's; `install` is `pack` (`requiresPackInstaller` — holding
`/compact/executive/organization/prime-minister`); `read` the pack-maintainer diagnostics read and
the CMS's **template** backend (the document backend asks `mayRead`,
below — ⚠ `canAtPath` is never asked about a path inside a home);
`broadcast` the `broadcast --at` gate; `teleport` names the hop;
`clone` the `clone` verb's title over the kind; `reload` the
`reload`/`typecheck` title over the target's class/template path (the
wizard-axis cleanup, 2026-11-05 — the same question `clone` asks).
See **[parcel.md](./parcel.md)** for the registry, `grant`, the
`ownerOf` chain, the sparse hierarchy, and the `title subdivide` /
`title transfer` subcommands.

The `accessGroups` flat-union multi-group ACL is a **conscious deletion to
be re-provided** — no seed used it (byte-identical removal), and the
multi-group / secondary-access capability returns as 0b's `grants[]` seam.

## The narrow-entry pattern

A new engine substrate introduced by this build. A privileged
mutation Api method gets a `FromController(...)` policy
restricting it to one (or a few) verb controllers, and those
controllers do the access check via `AccessApi.can` before
invoking. Combined, the mutation has exactly one legitimate
entry path AND that path enforces who is authorized.

Adoption sites:

- `AccessApi.setWizardMembership(playerId, makeWizard)` → gated by
  `FromModule` on `/platform/idea/cmd/author/wizard/WizardGrantController` and
  `…/WizardRevokeController` (string-keyed; named exactly, never their
  base with `includeSubclasses`). Those two (the `wizard grant/revoke`
  verb) are the sole legitimate callers; the verb's
  `requiresArchwizard` validator enforces *who* may invoke (the giver
  must be an archwizard). The mutation resolves the `wizards` group,
  add/removeMember, save, and `fireChange` to invalidate the wizard
  cache. The wizard-conferral act has its own auditable entry path.
- `StuffApi.forceDestruct` → gated by
  `FromModule('/platform/idea/cmd/author/DestructController#DestructController')`
  (the string form of `FromController(DestructController)` —
  string-keyed to avoid a value-level static-import cycle).
  `DestructController` runs `AccessApi.can(giver,
  'force-destruct', target)` on the force branch (and
  `'destruct'` on the polished branch). Zone targets route to
  `canMutateZone` instead.
- `ContainmentApi.forceMove` → gated by
  `AnyOf(FromModule(TeleportController), FromModule(GotoController))`.
  Each controller's `execute` runs `AccessApi.can(giver,
  'force-teleport' | 'force-goto', ...)` on the force branch
  (and `'teleport'` / `'goto'` on the polished branch).

The Registry itself is the access-side instance of the same
pattern: every public Registry method carries
`@CallSecurity(FromModule('/api/access#AccessApi'))`, so
external code's only reachable surface is the Api facade.

## The code-trust lockdown

In a Node + proxy-security stack, anyone who can author a line of
TypeScript can subvert the whole security apparatus — so **authoring
TypeScript** is the **wizard** capability, and the wizard capability is
that and nothing else (owner, 2026-11-05).

⭐⭐ **One write predicate.** `AccessApi.sourceWriteRefusal(actor,
sourceLogical, action = 'write' | 'rm' | 'mkdir')` returns `null` or a
reason a refusal can show. A **code file** (`.ts` `.tsx` `.mts` `.cts`
`.js` `.mjs` `.cjs`) asks for `isWizard` **and** title over its slice
(`can(actor, action, resolveSourceFolderZone(path))`); **anything else**
in the source tree — a pack's content YAML, a doc, a directory — asks
for title only, because writing content is not authoring code. A null
actor is refused. Every writer of the source tree asks it and nothing
else: the shell's `write -s` / `rm` / `mv` / `cp` / `mkdir`, the CMS
source write, the studio (`commitClass` and the scaffold — a refused
target yields the draft path), and `git publish` / `revert` per touched
file. The four verbatim *"mirror, don't share"* copies of the check that
preceded it are gone.

What is **not** the axis, each decided by title, an office, or nothing:

- **Running** code — cloning a row, firing a brain, dispatching a verb.
- **Reloading** it — `reload` / `typecheck` ask `canAtPath(giver,
  'reload', path)` over the target's class/template path, the question
  `clone` asks (see the matrix below).
- **Reading** it — `cat` / `ls` / `grep`, `cp`'s source endpoint, the
  CMS source browse and `git status/diff/log` are open to any signed-in
  avatar. (Spoilers in code are deferred to wizard-axis-cleanup-slate
  W4.)
- **Naming** it from content — a template's `class:` and
  `behaviors[].brain`, a command view's `controller:` and validators.
  That is content, decided by title over the row's path like any other
  field. What bounds `class:` is `lint:instanceable` (not under `/lib/`,
  resolves to a real module + export, sits under a branch segment —
  *publishing* a class is what says "you may use this"); what bounds
  `brain:` is the brain module category (only a brain module exports
  `brain`, and `CmsLogic.validateBehaviorPaths` refuses an unresolvable
  one at save).

⚠ **History — the code-naming gate, deleted 2026-11-05.** Until the
wizard-axis cleanup, `TemplateLogic.enforceCodeFieldGate` made `class`
and `behaviors[].brain` wizard-only-writable at the `saveTemplate`
chokepoint (a *delta rule* over `CodeNamingFields.FIELDS`, with a
folder carve-out, a `cp`/`mv` tightening and a drift-guard test), and
`DocumentLogic` ran the same arm over a command view's `controller:` and
validators (`codeFieldsChanged`). A non-wizard author was called a
**protowizard**. The reviewer's ruling (2026-10-02) undid its premise:
*"naming a class isn't code trust. publishing a class is."* The gate
refused a class five hundred rows already named, `extends` reached the
identical instance with no gate at all, and `lint:instanceable` already
stated the publish structurally — so all it enforced was who could be
author-of-record for a row that *states* a class. The gate, its field
list, its drift guard and its closure tests were deleted; the title
gates beside them are unchanged, and the word *protowizard* retired
with them.

⚠ **One real code-trust case is still unnamed.** `EvalScript.code` is
`persistent` but not `authorable`, so the applier *would* write it from
a row's `data`. Its row says *"the code is the one thing that is never
authored here"* — a comment, not a rule. Inert without a wizard to `run`
it, so not urgent; but **data that CONTAINS source** is the one thing a
content gate could honestly be about, and nothing enforces it.

## ⭐⭐ The import guard — reading around a gate is flagrant (cms W1b, 2026-12)

Owner ruling 14 (cms): *"patch security holes to a level such that working
around them is always flagrant and there can be no ambiguity about what law
the wizard was attempting to break."* Three pieces:

- **The runtime import guard.** `services/loader/import-rule.js` holds the
  ONE import rule — the tiers, the allowlists, the built-in and package
  classification and the refusal line — read by both the lint
  (`lint:imports`, `scripts/check-mud-imports.ts`) and the loader hook's
  `resolve`. Guarded: the `mudlib` and `pack` tiers, everywhere
  author-written code can be. A guarded file that imports the database
  driver, a Node built-in or `../backend/…` (judged by what the import
  RESOLVES to, so an alias cannot dodge it) fails to load with *"<file> may
  not import mongodb: the game's own code reads the database, and reading
  around it breaks Access Act 6.1."* A pack reaches the kernel, any pack's
  `src/` and `@saxonberg/types` — of **this** server and repository only
  (cms /finalize: never a look-alike directory). The **Api tier**
  (`mud/api/**`, `mud/platform/idea/api/**`) is the game's own code that
  reads the database; changing it takes the wizard axis and title over the
  platform's folders. `eval` says the same line with *eval* in the file's
  place: a Node 22 vm script runs no `importModuleDynamically` without
  `--experimental-vm-modules`, so `ScriptLogic` refuses by a fail-closed
  rewrite of `import(` (`refuseImports`); the existing `<target>: error:`
  prefix stays (owner).
- **Access Act 6.1 names reading** — *"…and never to get around a pen they
  do not hold, or to read what the law closes to them, whether or not the
  platform could stop them."* — and **6.3** was amended to match (a wizard
  found to have written code to do either is unmade). A wizard's case in
  court under 6.1 is a later build (6.3's `state: uncodified`).
- **`lint:host-escapes`** (ruling 17) — `process`, `globalThis`,
  `Function(…)`/`new Function`, `eval` (direct and indirect) and the
  `.constructor(…)` escape in game code outside the Api tier (kernel
  `src/mud` and every pack's `source/`), by AST. A legitimate use moves to the
  Api tier or carries `// host-escape: <reason>`; the census was 4 (the
  `process.env` deploy seeds in `AccessRegistry` and `OfficeRegistry`, now
  marked) and the ceiling is **0** ([lint-family.md](../lint-family.md)).

⚠ **Flagrant-making, not a sandbox.** The guard refuses every `import` —
static, dynamic and `eval`'s — from guarded code. It does not close what is
not an import: `process.getBuiltinModule`, `process.binding` and the
documented `vm` escape through a host function's constructor (`EvalScript`'s
own header) still reach the host. After this build, getting around a gate
means *writing that escape on purpose* — the act 6.1 names, and the lint
makes visible. `isolated-vm` remains the wall and remains deferred
([access-slate](../slates/platform/access-slate.md)). A wrong rule is an
outage on the next restart, not a failed test; `services/**` reads as a
restart to the follower.

## ⭐⭐ The distinction the rule was groping for: a row is a RECORD, cloning is EXECUTION

> **Reviewer, same conversation:** *"a template can use any class, that's
> just a record. […] but cloning a template means actually running code
> in that template's class and that may indeed be privileged. […] that's
> a decision of the class so the logic for it belongs in the class, it
> has nothing to do with the template or hydration."*

Authoring a row is inert. **Cloning is the act that runs code** — the
class's constructor, its mixins' `onCreate` chain, its initialization.
If instancing a particular class should be privileged, that is **the
class's own question**, asked at the moment of instancing, about whoever
is doing it. It is not a property of the row that names the class, and it
is not hydration's business.

⚠ **The modeling constraint, for whoever builds it:** this is **not** a
call-security question, and reaching for `@CallSecurity` would be the
wrong axis. Call security answers *which CODE may call this* — and inside
the clone pipeline the caller is `StuffApi`, every time, by design (the
synthetic constructor frame). The question here is *which PERSON may
cause this*, which is `AccessApi`'s axis, read off the acting author
(`ExecutionContextApi.getActingAuthor`).

⭐ The shape that would fit the repo is a **veto seam on the class**, the
`canDestruct` / `canEvict` pattern — with one real difference: it has to
be a **static**, because the pipeline must ask before an instance exists.
Statics inside a mixin factory's returned class are already the shipped
home for exactly this kind of declaration (`captureSlice`,
`hydrationSource`) and sit outside `lint:lib-statics` by that gate's own
rule. ⛔ And whatever goes inside it is a seat, a title or an
`AccessApi.can` — **never a new `isWizard` check**.

**Status: a non-issue today** (the reviewer's call) — nothing shipped
wants it. Recorded so that the first class that does want it is not
written as a hand-rolled check in a controller, and so that the
deleted code-naming gate's justification stops being taught.

**Content-pack import** writes `PersistApi.save` directly rather than
through `saveTemplate`; the `pack` verb is gated by
`requiresPackInstaller` (title over `/compact/executive/organization/prime-minister`). Avatar
persist-back does not write the `domain` collection at all — it captures
runtime state into `holder_snapshots` through the self-persistence spine
(see [persistence.md § The self-persistence spine](./persistence.md#the-self-persistence-spine-persistable)).

## Where the gate lives — validator vs controller body

The dispatcher's validator phase is the right home for an access check
when the decision is sync-decidable from the giver alone (no need for
the resolved model). The declarative validators cover the simpler
cases:

- **`requiresPackInstaller`** — `canAtPath(giver, 'install',
  '/compact/executive/organization/prime-minister')`: holding the executive (the PM and her staff)
  is what installs packs. Used by `pack`. (The former
  `requiresCoreAccess` — "member of the state group" — is gone with
  the group: `soul` is now title over `/expression`, held by the `soul`
  group the platform declares; `broadcast` is `broadcast --at <extent>`,
  title over the extent named — both checked in the controller body
  because the extent is part of the model.)
- **`requiresWizard`** — `isWizard(giver)`. Authoring TypeScript;
  carried by `eval` (typing code) and, until a later wave moves it,
  `config`. `reload`, `typecheck`, `git`, `cms`, `studio`, `practice`,
  the letting views and the banking operator verbs no longer carry it.
- *(retired)* `requiresStreamer` — replaced by `requiresProgram` (the
  program's pen, not a role; see [livestream.md](./livestream.md)).
- **`requiresArchwizard`** — `isArchwizard(giver)`. Used by
  `wizard grant/revoke`.

All follow the typed-preload pattern documented on
`CommandValidator<T>`: the async preload returns the boolean
decision (`AccessApi.can(...)` / `isWizard(...)`); the
dispatcher captures it in a per-dispatch `ValidatorPreloads` map and
passes it back to the sync validator body as its second argument
(`preloaded`). No module-level state, no manual cleanup.

The model-dependent cases — `destruct` / `teleport` / `goto` (force
flag + target stuff + Zone-target detection), `clone` (source
template), and the workspace verbs (tree-mode branching, dual-
endpoint cp/mv, source-path resolution) — stay in the controller
body. CommandValidator's `preload(context)` signature doesn't expose
the resolved model, and splitting the branching across many narrow
validators trades one controller check for several preload+sync
pairs. When the matrix simplifies (an inert force flag, a single
tree mode, etc.) we revisit.

## Verb-controller gates (matrix)

| Controller | Check |
|---|---|
| `DestructController` | Zone target: `canMutateZone(giver, target)`. Else non-force: `can(giver, 'destruct', target)`; force: `can(giver, 'force-destruct', target)`. |
| `TeleportController` (the **tpa pack**'s) | `heldExtents(giver)` — from and to both inside ONE held extent, which makes the hop free (D11). No other-subject arm: relocating an object moved to `goto --subject` (TPA reform P13). |
| `GotoController` | non-force: `can(giver, 'goto', dest)`; force: `can(giver, 'force-goto', dest)`. With `--subject`: `can(giver, 'teleport'`/`'force-teleport', subject)` — the authority is over the OBJECT, not the destination. |
| the mutating `soul` controllers (`SoulControllerBase.refuseUnlessCommittee`) | `canAtPath(giver, 'write-document', '/expression/emotes/<verb>')` — the soul committee's title ([emotes.md](./emotes.md)). |
| `BroadcastController` | `canAtPath(giver, 'broadcast', extent)` for `--at <extent>`; a non-holder's refusal lists `heldExtents(giver)`. |
| the `pack` controllers | `requiresPackInstaller` (validator) — `canAtPath(giver, 'install', '/compact/executive/organization/prime-minister')`. |
| `EvalController` | `requiresWizard` (validator) — `isWizard(giver)`; no slice (typing code is authoring TypeScript — one of the two places the axis is asked). |
| `RodneyController` + its subcommand controllers | `requiresProgram` (validator) — the giver's stream runs a program and the giver holds its pen (`StreamApi.programGate` → `DocumentApi.mayWrite`). |
| the `program` controllers | the program's pen, asked in `StreamLogic` (`DocumentApi.mayWrite` on `<owner>/programs/<name>`); a feed is proven from the attacher's own linked account. |
| `WizardGrantController` / `WizardRevokeController` | `requiresArchwizard` (validator) — `isArchwizard(giver)`; calls the narrow-entry `setWizardMembership` (wizard grant/revoke). |
| `CloneController` | `canAtPath(giver, 'clone', path)` — the KIND's own title, by longest prefix. Untitled fails closed. ⚠⚠ It used to walk a live REPRESENTATIVE's zone (whichever copy came first), so whether you could clone a flask depended on where some flask was standing — the first copy a town's props minted put the kind under that town's title for everybody, by load order (the ceramics drives, 2026-10-21; the assembly drive had dodged it). The row-with-no-instance hole (`zoneOf(null)` refused everybody; `/system/transport/thing/coach`) is closed by the same question. |
| `ReloadController` / `TypecheckController` | `canAtPath(giver, 'reload', path)` over the target's class/template path — the question `clone` asks; refusal `access-denied` listing `heldExtents(giver)`. |
| `WriteController` content | Zone target: `canMutateZone(giver, target)`. Else: `can(giver, 'write', target)`. |
| `WriteController` source/mirror | `sourceWriteRefusal(giver, path)` — a code file: wizard AND title over the slice; anything else: title only. |
| `MkdirController` content | `can(giver, 'mkdir', parent)` flat — sub-zone creation is a member-level op. |
| `MkdirController` source | `sourceWriteRefusal(giver, path, 'mkdir')` — a directory is not code: title only. |
| `RmController` content | Zone target: `canMutateZone(giver, target)`. Else: `can(giver, 'rm', target)`. |
| `RmController` source | `sourceWriteRefusal(giver, path, 'rm')`. |
| `CpController` | Source endpoint: open (reading is not gated). Dest endpoint: WRITE rules per tree mode (`sourceWriteRefusal` in source mode). |
| `MvController` | Both endpoints WRITE rules (`sourceWriteRefusal` in source mode) — `mv` REMOVES source after write. |
| `LsController` / `CatController` / `GrepController` | **no access check** — source and content reads are open to anyone. |
| the `git` controllers (`GitStatusController` …) | `status` / `diff` / `log`: any signed-in avatar. `publish` / `revert`: `sourceWriteRefusal` per touched file. |
| `CmsController` / `StudioController` | no validator; the REST/Logic surface gates each act (browse open; source write via `sourceWriteRefusal`; template writes by title). |
| the `errors` controllers (`ErrorsListController` …) | `list`: open (compile rows included); `clear`: title over the path or author-of-path; `raw`: the Prime Minister (`CompactApi.holdsOffice(actor, 'prime-minister')`, reason `pm-only`) — the console ring carries other players' command lines. |
| `PwdController` / `CdController` | **no access check** in any mode (state queries on the actor, not file reads). |

## Subject = current command giver

The subject of every `can()` check is the current `CommandGiver`
resolved via `ExecutionContextApi.getCurrentCommandGiver()`. NPCs
nested under a staff player's command chain are NOT in the staff
group and therefore do NOT inherit the player's authority — an
invariant, not a leak.

`playerIdOf(subject)` extracts an Avatar's `playerId` (NPCs return
null and fail closed). `getCurrentCommandGiver()` returning `null`
(no command in flight) evaluates against an unauthenticated subject
and fails closed.

## ⭐ `requireActor` — the subject must be who is acting

A predicate (`can`, `canAtPath`, a model's `mayLetFor`) answers for the
subject it is handed. A protective act that hands it an actor parameter
first proves the parameter: `AccessApi.requireActor(claimed)` passes only
when `claimed` is the same object as `ExecutionContextApi.getActor()` (or
the named system is acting, or the claim is `null`), and otherwise refuses
`not-acting-for` and tells the lying code's title holder through a
`call-security` diagnostic. Synchronous; one frame walk. The act/predicate
line: an act (writes or discloses) makes the call; a yes/no read about a
third party does not — the lie buys only an answer. Full rule:
[call-security.md § The actor check](./call-security.md).

## ⭐⭐ `isReader` — the reader of data must own it (privacy-holes, 2026-12)

*"These checks need to be in the low level code, not the command
controllers."* Every promised audience for a person's data is checked in
the read that returns it, so every route — a command, `cat`/`ls`, a
wizard's `eval`, a pack's code — gets one answer. The reader is the call's
own context, never a parameter.

- **`AccessApi.isReader(owners)`** — true when the named system is acting
  or the actor's `getIdentityPath()` is one of `owners`. Nothing else: no
  caller module, no frame walk, no seat; nobody acting is not the system.
  Sync. **`requireReader(owners, reason, facts?)`** is that or a worded
  `Refusal` — `requireActor`'s shape, for ownership of data. Institution
  seats are each subsystem's own leg asked beside it (banking's
  `opensBooksTo`, [banking.md](./banking.md)).
- **`AccessApi.requireShown(subject, kind)`** — the gate of the by-key
  figures (standing, renown): the system or the subject passes; a person
  in the world by their `privacy.<kind>` (`showsTo`); an authored key (no
  player) is public; ⚠ a **player not in the world** answers only to
  themselves and the system (`standing-not-yours` — their setting cannot
  be read synchronously, so it fails closed). Otherwise the kind's
  `<kind>-kept-private` row ([shell-environment.md § `privacy.*`](./shell-environment.md)).
- **`AccessApi.asWorld(system, read)`** — the world's own read, said out
  loud: runs `read` under `runAsSystem(system, …)`, gated
  `SecurityPolicies.ApiOnly` (a pack, a controller, a thing and `eval` are
  refused). ⚠ The closure is the read and nothing else; what leaves it is a
  derived fact (a count, a boolean, a band in a contest), never the rows.
  Each site names its system (`'payroll'`, `'papers'`, `'estate'`,
  `'tally'`, `'contest'`). A mixin cannot elevate (its host may be a pack
  class), so it asks its subsystem's logic — `EmploymentApi.workingBand`,
  `LocomotionApi.waterBand`. `lint:world-reads` counts every site
  ([lint-family.md](../lint-family.md)).

### Readers — who may read a path

A path's readers are its **title holder's setting** (stored as `readers`
documents, [document-store.md § The read gate](./document-store.md)),
held in `AccessRegistry` as a `PathTrie` loaded whole on first use and
kept current by its own writes. The rule is `AccessLogic`'s
(module-private); the registry keeps only the trie and its one writer.
With no registry standing (early boot, a unit test) every path answers
its default.

- **`readersOf(path)`** → `ReadersAnswer { mode, from, allow, holder,
  told }`: the nearest setting at or above, else the default — **private**
  at or under `/home/<key>`, **public** elsewhere, `/home` itself public.
  `told` is the same answer by name for whoever asked (*you*, a person, an
  organization with its article, a group).
- **`setReaders(path, change)`** — `{ mode?, allow?, deny?, inherit? }`.
  Only the holder: a home's member (nobody else, for a home); an
  organization's proprietor (the nearest ancestor that is an
  organization's own path); an office's holder; for a group-held path,
  whoever holds the pen at the **group's** own path (paths D5 — the owner
  role is retired; never the roll's own members, nor its admins); a player
  who holds the title. No wizard leg, no leg for the `/home` root's holder. Refusals:
  `title-not-held` (also `/` and a holder that cannot be found),
  `readers-already-public`, `readers-nobody-named`. A folder's first
  setting starts from what it followed, then the change applies; `inherit`
  clears the folder's own setting first. `--allow` takes an identity path
  or any provider's group reference the grouping facade resolves
  (`party:`, `contacts:`, `mql:` — generalized by the floor build, D22) as
  given; else it resolves a person in the world to an identity path, else
  a group kept at a path **by its path or the shortest suffix naming one
  of the setter's** (`GroupApi.named`, paths D5). An allow entry is a
  person when it is an Avatar's identity path, else a group. ⭐ The
  `--allow` line names everyone who reads the path now — *~/stargazers can
  now be read by: you, the group ~/groups/stargazers.* — a group as `the
  group <path>`, `~/…` under the asker's home. A group holder is set by the
  pen at the group's own path, never by its members.
- ⭐ **A pack's title claim may state its readers** (bodies D153; the
  owner's G-B5): `requires.title[]` takes `readers: private | public`,
  applied by the installer through `AccessApi.setReadersForClaim` (gated
  to the installer) once the claim's holder stands — and **only where the
  extent has no setting of its own**, so a holder's later `title readers`
  is never overwritten by a reinstall.
- **`setReadersFor(path, change)`** (the floor build, S20) — the same
  change, made by the code that has just made a subject at `path` (a
  party's chat: private, its party allowed; a committee's channel: private,
  its group allowed) with no holder acting. Gated to `SubjectLogic`, which
  calls it only for the path it has just written.
- **`mayReadAs(person, path)`** — the read rule asked for somebody who is
  not acting (a subject's chat audience, asked per person; the forum
  source's projections; a notice's recipient — `SocialLogic`). Who may
  read a path is not secret.
- **`mayWriteAllAs(person, paths)`** — the pen asked AS somebody not
  acting: which of `paths` they hold `write-document` on (a forum push
  decides from it whether a body's raw `source` reaches its viewer, and
  the subject list's `held`). Forwards to `AccessRegistry.canAtPaths`,
  which takes each path's covering owner in memory and asks every DISTINCT
  owner once, at once. Gated to the forum source; the one-path
  `mayWriteAs` folded into it (the forums /finalize audit).
- **`mayRead(path)`** — the one rule for every document read. Public
  admits everyone (one trie lookup, no async work). Private admits, in
  order: the system; the holder (a home's member — an Avatar identity
  whose leaf is the key, stricter than the write gate's leaf match; an
  organization's people, `opensBooksTo`; a group's members; a player
  owner); an `allow` entry; for a home, **a moderation seat inspecting it**
  (`ModerationApi.inspecting`, asked last — [moderation.md](./moderation.md)).
  ⭐ **A home is its member's alone**: the `/home` extent is the
  executive's by manifest claim, and `canAtPath` would admit its staff —
  so it is never asked about a home. `CmsLogic.canRead` was replaced by
  this rule.

### `/ops` — read by its seat (archive, 2026-12)

`/ops` holds every **pen outside the game** — an account, a key, a
bucket: anything whose holder can change the platform from outside it —
as a titled `pen` document ([document-store.md](./document-store.md)
§ `pen`), so the office that holds it is on the record like every other
extent. The platform pack claims `/ops` (unheld, so the executive's —
the Prime Minister's seat) and claims `/ops/archive/share-archivist` for
the organization `/compact/executive/organization/archive`, "the Archive", whose appointing
authority is the Archivist's office. Four documents ship:
`/ops/archive/bucket`, `/ops/archive/share-pm`,
`/ops/archive/share-archivist`, and `/ops/database/cluster` (the live
database's Atlas account, held through `/ops` by the Prime Minister's
seat; data-capacity). None holds a secret.

The rule, in `AccessLogic` (no new class, no new static):

- **Private by rule.** A path at or under `/ops` is private whatever is
  filed above it. Its holder is **its title's** (`ParcelApi`'s covering
  parcel), never an ancestor organization's path.
- **Read and set only by the seat its organization answers to.**
  `mayRead` and `setReaders` under `/ops` ask whether the actor exercises
  the organization's appointing authority (`EmploymentApi.holdsAuthority`)
  — not its staff (`opensBooksTo`), and not the proprietor test, which
  carries the Prime Minister's override. So the executive's press staff
  do not read `/ops/archive/share-pm`, and once the Archivist's seat is
  filled the Prime Minister neither reads the Archivist's share nor sets
  its readers.
- **A readers setting governs an `/ops` path only when it is filed at or
  under the extent of its title.** A setting at `/ops` or `/ops/archive`
  never opens the Archivist's share, whose title extent is the share's
  own path. An `allow` entry inside that extent still admits.

The cases the build tested (P23, `AccessRegistry.ops.test.ts`): the
seated Archivist reads her share and the PM does not; with the seat
vacant the PM reads it (the vacant seat's duties are the PM's); a
stranger is refused with `document-read-denied`; the PM's `title readers
/ops public` does not open the share; the PM's `--allow` at
`/ops/archive` does not open it; the PM cannot set readers on the share
once the seat is filled; the executive's press staff do not read
`/ops/archive/share-pm`; a home still reads as before. A further case is
the title gate's, unchanged: the PM cannot `title transfer` the share's
extent once the seat is filled, since the Archive's authority is the
Archivist's office.

### The house's pen — `/compact/legislature/capital` (the floor build, 2026-12)

The Capital House's room ([floor.md](./floor.md) § The room and the pen) is
titled, by the platform pack's claim, to the organization
`/compact/legislature/organization/capital-house`, whose appointing
authority is the **elected** Speaker's seat (an office with no
`appointedBy`). So the pen follows whoever the house elects, with no write,
and nobody holds it while the seat is vacant — an elected seat has no
appointer whose holder carries its duties.

⭐ **The executive's override stops at an elected seat** (floor D85, P23).
The proprietor test (`EmploymentLogic.isProprietorOf`) gives the Prime
Minister every organization — that is the executive's override. An
organization whose appointing authority is an office with no `appointedBy`
now answers to its seat **alone**: the Prime Minister neither writes at
`/compact/legislature/capital`, nor sets its readers, seated or vacant.
Every other organization is unchanged. And since the nearest title decides,
a readers setting the executive files at `/compact/legislature` or
`/compact` does not govern the house's path once its Speaker has set one.
Tested in `AccessRegistry.house-pen.test.ts` (the PM case fails without the
change). The executive can still change the code and the claim — nothing
here locks that (owner doctrine: the executive writes the code; its check
is the court).

## ⭐ An access token only narrows — `agentRefusal` (the MCP build, 2026-12)

A personal access token lets a person's own tools act as their character
([access-tokens.md](./access-tokens.md)). ⚖ **It adds no trust.** Every gate
in this doc still asks about the character; a token can only take things
away, three ways.

- **`AccessApi.agentRefusal(need, path)`** — `null` when no token is acting
  or the token allows it; otherwise the `Refusal` that says why: the token
  lacks the scope (`token-scope-read` · `-content` · `-documents` · `-code`)
  or `path` is outside its extent (`token-extent-path`). `need` null asks the
  extent alone. It is asked **first** by each tree's write funnel (template
  saves and creates, the document store's writes, `SourceTreeLogic`'s write,
  mkdir, copy, move and remove) and by the CMS's read gate; the character's
  own gates run after it. The funnels serve an in-game writer reached through
  `run` too, so `run` does not get around a missing write scope. A code path's
  extent is read against its **namespace** path
  (`ModuleApi.moduleIdOfUrl`), never the disk path.
- **The title predicates narrow.** Inside a marked act, `AccessRegistry`
  answers no for a title outside the token's extent, and `heldExtents` is cut
  to the token's: an extent inside it stays, one that contains it becomes the
  token's extent, any other goes. A title act reached through `run` (an
  appointment at a business elsewhere) is held to the extent.
- **`eval` needs `write:source`**, and under an extent it runs only as
  `eval --parcel` inside it.

The mark is `ExecutionContextApi.getActingAgent()`, planted only by
`backend/` and carried by every continuation. The answer is the mark's own
(`AgentMark.allows` / `covers` / `refusal`), so no caller compares scope
lists or paths.

## Source-path → template-path resolution

`resolveSourceFolderZone(sourcePath)` walks the source path
against the template tree most-specific-first:

- `domain/lounge/Bar.ts` → tries `/world/lounge/Bar` (no match) →
  walks up to `/world/lounge` (match, extant FolderZone) → returns
  it.
- `lib/security/SecurityPolicies.ts` → walks up → no FolderZone
  match → returns `null` (the caller's title check then fails closed).

The lounge holds **two** titles — `/stuff/idea/lounge` (the template
namespace; `/lib/lounge` before the taxonomy refactor) and
`/world/lounge` (the content). Only the `domain/` one has a matching
*source* directory, so only that one is reachable by this walk. The
namespace title is live and load-bearing as a `parcels` row; its
source-tree half has always been vestigial, and no
`src/mud/lib/lounge/` directory ever existed.

Workspace mutation controllers in source/mirror mode pass the
resolved zone as the access resource; source paths inherit the
filesystem-style convention (longer paths shadow shorter ones;
the nearest extant FolderZone wins).

⚠⚠ **The walk alone admitted no code write (found by the MCP drive,
2026-12-13).** Every caller passes the sandbox **display** path
(`/server/src/mud/world/lounge/place/Bar.ts`), which no template row sits
at, and the venues stopped being FolderZones (the lounge is a grid now), so
`resolveSourceFolderZone` returned `null` for every file and
`sourceWriteRefusal` said *you hold no title* to everyone, the Prime
Minister included. `sourceWriteRefusal` now has a second rung: a file under
a **namespace** is titled by its namespace path
(`ModuleApi.moduleIdOfUrl` — a kernel file and a pack's `source/` file both
read as `/world/…`), asked as `canAtPath(actor, 'write-source', path)`, the
covering parcel's title, as for the document tree. A file under no
namespace (a pack's content YAML) keeps the walk alone. The wizard axis is
still asked first for a code file.

## MQL is not a permission

**Resolving a query is not a capability** (content-packs wave 3). The
former pre-resolution gate — an `isAuthor` snapshot the dispatcher
stamped on `ctx.permission`, `gateAuthor` throwing `MqlPermissionError`
on path seeds / `:world` / `mixin.X`-style filters, the `:admin`
predicate over a `coreMemberIds` set — is deleted with the author tier.
Any query resolves for anybody; what you may *do* to a result is the
verb's question, answered by title over that resource (`can`) and by
reachability (`flower:online` names a thing across the world; `attack`
still needs it in reach). See [mql.md](./mql.md).

## The bootstrap-seeded groups

`onCreate` mints two **tag-like** groups (membership from env vars, not
zone ownership):

| Group | Changed by | Purpose |
|---|---|---|
| `/platform/groups/wizards` | `wizard grant\|revoke`, the env seed | Authoring TypeScript, and nothing else. Members can `eval` and write a code file into the source tree (`sourceWriteRefusal`, with title). Every archwizard is a wizard by derivation. Env-seeded from `WIZARD_PLAYER_IDS`. |
| `/platform/groups/archwizards` | the env seed | Wizard-conferral capability (the `wizard grant/revoke` verb). Seeded from `ARCHWIZARD_PLAYER_IDS`. |

All start empty (bar any env seeds) — with no members, every gated path
denies (the secure default). **Content-slice holder groups**
(`/world/lounge/groups/lounge`, `/compact/committees/soul`,
`/platform/groups/wiki-editors`, …) are **not** seeded here: they are
declared by a pack manifest's `requires.groups` by path and
`ensureGroup`d at install (found if present, filed empty otherwise), with
title over each group's own path granted to its holder (paths D6). Adding a new owned area is a manifest claim (see
[parcel.md](./parcel.md), [content-packs.md](./content-packs.md));
adding a wizard/streamer/archwizard is a single member-add. The
test-auth seam (`backend/TestHooks.ts`) joins a character only to the
groups a test names (`committees:` — `:owner` also gives it the pen at
the group's path; testing.md), never every
group and never a state group; a session as the deploy credential's
account has its authority over the platform from the Prime Minister's
seat, which heads the executive.

## Action vocabulary

`can(subject, action, resource)` takes the action as a free
string. This build doesn't filter ownership by action — any
member-of-permitted-group authorizes any action. When a real
per-action need lands (a read-only-grant, an audit-only-grant),
the grant shape extends then.

The vocabulary in use today: `'destruct'` / `'force-destruct'` /
`'teleport'` / `'force-teleport'` / `'goto'` / `'force-goto'` /
`'soul'` / `'broadcast'` / `'clone'` / `'write'` / `'mkdir'` /
`'rm'` / `'read'`. `canAtPath` takes the **typed** `TreeAction` instead
(see *Ownership: the parcel layer*).

## HMR notes

- Reload of `api/access.ts` invalidates the cached pointer
  (`AccessApi._resetRegistryRefForReload()`); Registry state is
  unaffected.
- Reload of `obj/AccessRegistry.ts` re-clones the Stuff per
  HotReloadApi's pattern. State resets; `onCreate` re-runs
  idempotently; caches re-warm lazily on first read. The
  `wizardCacheCancel` / `streamerCacheCancel` /
  `archwizardCacheCancel` handles are
  cleared in `onDestruct` so the leaked subscriptions don't
  survive.
- **A holder group deleted at runtime** is benign: the title names a
  path with no group at it and `GroupApi.isMember` answers `false`, so
  every path under that title denies until the next install's
  `ensureGroup` files it again (empty).

## What's NOT in this build

These are deferred either because no consumer needs them today,
or because they're their own conversation:

- **Audit sink wiring** (Pillar 5 of call-security). Denial
  paths emit `controller-rejected` envelope notes and scene
  messages; nothing more.
- **Possession capability source** (keys/badges).
- **Ownership-of-personal-stuff capability source.**
- **Location/context capability source.**
- **Action-level enforcement for non-staff verbs** (chat gag-
  as-deny, door locks, channel post permission, field-mask
  access).
- **Deny composition** ("deny-wins"). No deny source ships
  yet.
- **`getResponsibleAvatar` / `ByResponsibleAvatar` /
  `ByActingAvatar`** — retired from the call-security roadmap.
- **Spoiler SEE/KNOW read gating** — own slate.
- **Read gating.** Source and content reads are both open (the
  wizard-axis cleanup dropped the source-read slice walk); spoilers in
  code are wizard-axis-cleanup-slate W4.
- **Tier vocabulary** (`'player' | 'builder' | 'wizard' |
  'owner'` from the slate). Authority is group membership at
  the zone-walked owner.
- **Admin-override entries for other Document collections**
  (`forceDeleteGroup`, `forceDisbandChannel`, `forceEditEmote`).
- **Per-action filtering on grants.**
- ~~**The v2 wizard-curated class/brain catalog.**~~ Moot: the
  code-naming gate it would have relaxed was deleted 2026-11-05 (see
  *The code-trust lockdown*). The "class-allowlist gap" it once
  flagged — a row writing `class: /lib/eval/EvalScript` — is closed by
  `lint:instanceable` (nothing instances `/lib/`), not by an author
  gate.

## Nearest title decides — there is no override

A player on `/world/lounge/groups/lounge` can write content under
`/world/lounge/` (the covering parcel is the lounge group's; member
passes). The executive
holds `/domain`, but `/world/lounge` is the *nearer* title, so the PM
writing under it walks to the lounge group — and is refused unless a
member. Scoped titles **replace** the enclosing one for their slice;
they don't add to it. The former open question ("should the state
group override?") closed with the state group's deletion: there is no
operator principal to win, only the holder of the nearest title.

## The committee — the title-holding principal, named

The jargon standard's replacement for cabal/"content group", realized
(the civics build): **a committee is whoever holds parcel title over a
subdivision** — a relationship *derived* from `ownerOf`, never a stored
kind. `CommitteeView` is a discriminated union: `{ kind: 'group', name,
groupRef, subdivisionPath }` for a group-held title and `{ kind:
'organization', … }` for an organization-held one (the executive over
the platform's roots, a corpo over `/corpo/<key>`). A player-held
subdivision has none; an untitled path has none. Reads live on
**`CompactApi`** (the single meta-institution facade — `api/compact.ts`):
`committeeOf(path)`, `isCommitteeMember` (group membership, or the
organization's staff/authority — ⛔ and nothing else: no office holder
sits on every committee; the Art. XI pool-of-one backstop that used to
live here misread the JURY rule and was deleted by the wizard-axis
cleanup, D18),
`committeeMembersOf`, and the chat seam
(`committeeChannelOf` / idempotent `ensureCommitteeChannel` — a bound
channel whose audience IS the committee group; chat.md). Surfaced by
the public `committee` verb (`system` category). A committee's
*authority* is exactly title — this Api adds identity and reads, never
a second authorization path; `can` stays the gate.

## Cross-references

- [call-security.md](./call-security.md) — `FromController`
  narrow-entry pattern, async `allows` contract, the framework
  this builds on.
- [grouping.md](./grouping.md) — `GroupApi.isMember` / `roleOf` /
  `named`, groups kept at paths and the pen as their owner.
- [parcel.md](./parcel.md) — the **real-property title** substrate
  ownership resolution moved to (property phase 0a): `ParcelApi.ownerOf`,
  the coverage index, the `title subdivide` / `title transfer` subcommands, and the
  `Zone` ownership-field removal.
- [zone.md](./zone.md) — `Zone.lookupField` inheritance walk,
  `ZoneApi.getEnclosingZone` (the ownership fields it used to
  document now live in the parcel layer).
- [response-envelope.md](./response-envelope.md) —
  `controller-rejected` Note shape used on access denials.

## History

Property phase 0a (`feature/property-0a-title`, commit `81b250be`) moved
ownership out of the editable `domain` zone template into the gated
`parcels` collection — the governing security invariant (access-check data
unspoofable by content edits). `can` / `canMutateZone` (and the since-deleted
`ensureAuthorGroups`) were repointed onto `ParcelApi.ownerOf`; the three `Zone` ownership fields
and the data-driven `effectiveOwnerRef` / `resolveOwnerGroupName` machinery
were removed. The dispatch grew a **player-owner** case (identity match)
alongside the group case (membership/role), since parcels can be titled to an
individual. See [parcel.md](./parcel.md).

Content-packs wave 3 (`design/content-pack-wave-3`) ended `core`: the
state group, `ownerOf`'s state rung, `requiresCoreAccess` and the author
tier (`isAuthor`, `requiresAuthor`, the MQL permission snapshot) were
deleted; `ParcelOwner` grew the `organization` kind so the executive
(`/compact/executive/organization/prime-minister`) can hold the platform's roots by manifest claim;
`heldExtents` and the widened `TreeAction` vocabulary landed; every
`can*` fails closed on an untitled path. One CI-gating lint keeps the
second fact true: `lint:untitled` (every shipped path under a claim);
`core` itself is simply gone from the source.

The core-decomposition slate (2026-08-04) retired into this doc at that
sweep; its five open questions closed as: (1) no state/commons
principal — `ownerOf` returns `null` and every caller denies, none
invents a fallback; (2) `isAuthor` is not needed once title is universal
— deleted, `heldExtents` is the within-your-extent listing; (3) the
`soul` group is PM-owned until a community holds it; (4)
`requiresCoreAccess` did not survive — deleted with both consumers
reassigned; (5) the acceptance test for "core is gone" is `lint:untitled` plus
the absence of the word from the source.

- **The wizard-axis cleanup** (MR !525, `1f59c2704`…`09ce75c27`, 2026-11-05).
  The axis became *authoring TypeScript and nothing else*, asked in two
  places — `AccessApi.sourceWriteRefusal` (a code-file write, which folded
  eight verbatim copies) and `eval`. Reading opened; `reload` took title
  (`TreeAction 'reload'`); the code-naming gates, `isAgentOf`, the
  command-running spell and the founder committee backstop were deleted;
  `isWizard = wizards ∪ isArchwizard`; the settings keys took tiers
  (app-settings.md § The tiers); the test harness lost its every-group mode
  (`committees:` / `offices:`, testing.md). ⭐ Its drive found the dorm
  intake dead twice over — the views' wizard validator refused Katie's own
  dispatch, and behind it she afforded the desk verbs to `peers` only, so
  the dispatch was `unknown-verb`. `lint:wizard-axis` holds the line. The
  decision numbers cited in code comments (`wizard-axis D13`…) are the
  build plan's, retired at the sweep; read them with
  `git show 09ce75c27:docs/plans/wizard-axis-cleanup-plan.md`.

- **Privacy holes** (`build/privacy-holes`, `6a8386634f..HEAD`, 2026-12).
  `isReader`/`requireReader`/`requireShown`, `asWorld` and
  `lint:world-reads`; readers as a title holder's setting
  (`readersOf`/`setReaders`/`mayRead` over `AccessRegistry`'s trie); a
  home made its member's alone — the executive's hold of the `/home`
  extent no longer reads inside one. Code cites `privacy-holes Dn`.

- **The archive** (`build/archive`, 2026-12). The `/ops` rule (§ `/ops`
  — read by its seat): a path under `/ops` is private by rule, held by
  its title, read and set only by the seat its organization answers to,
  and governed only by a readers setting filed within its title's
  extent. Code cites `archive Dn`.

- **The forums build** (`build/forums`, `55e8cf644b..e8969598d3`, 2026-12).
  `mayReadAs` for a notice's recipient (a notice tells only a reader of
  its place); `mayWriteAllAs` → `canAtPaths`, the pen for a set of paths
  with each distinct title owner asked once; a `ReadersChanged` event from
  the one writer of a readers setting (chat.md's live member record).
