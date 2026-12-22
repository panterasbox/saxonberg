# The class cleanup — logic back on the class it belongs to (slate)

> **Status: SEED** — two classes named by the owner; no survey yet.
> **Maturity:** seed · 2026-12-22
> **Size:** a build per class, or one sweep once the survey says how much moves

The owner's own pass, done later: classes and mixins that collected logic that isn't theirs, and the move of that
logic to the class or mixin whose header it fits (review question P13). The owner (2026-12-22, sweep-1 review of !914):
*"this would be something like our avatar cleanup where we move logic into the right class. mobilemixin is something
that needs to be looked at it sounds pretty bloated and doing too much."*

## 1. `Avatar`

The owner, 2026-12-18 (paths !905 review): *"even connection specific stuff should be on HasInteractive probably not
avatar but I plan to do a pass on all of avatar later among some other things that have gotten polluted."*

- Connection-only members go to `HasInteractive`.
- Authoring, home and workspace go to the shell mixins (`AuthorMixin` / `WorkspaceMixin`). `getHomePath` and the
  authoring members moved there in !905.
- Body or person state goes to `Character` / `Creature`.

The earlier layering is in [avatar-family-slate](../engine/avatar-family-slate.md) (Part 4, Sequencing 9).

## 2. `MobileMixin` (`lib/spatial/Mobile.ts`, ~980 lines)

The contract is two things: **a Mobile thing passes through an exit** (`traverse`) and **a Mobile thing jumps to a
place** (`teleport`). Neither says who is acting. Today `traverse` also carries the mover's own act:
- the locomotion mode and the body's gates against it
- `beforeTraverse`
- the conveyance passthrough
- engagement and exertion
- the timed crossing

`TraverseOptions.carriedBy` and `inParty` exist to strip that back out. Issue **#375** holds the shape:
- the bare crossing stays on `Mobile`
- the act moves to the locomotion layer that calls it
- `carriedBy` and `inParty` become *who called traverse*

The survey should also list what else `Mobile` holds that is not crossing or jumping.

## Open

- Which other classes the owner counts as polluted. Ask; don't infer.
- A census of each class's members against its header sentence (the survey this slate needs before it is a build).
