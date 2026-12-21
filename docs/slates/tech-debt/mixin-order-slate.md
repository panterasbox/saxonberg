# Mixin order — one canonical composition order (2026-12-13)

> **Maturity:** designed · 2026-12-21 (a measured lean; joins the CMS build, merges last)
> **Status: MEASURED, a lean** — the census and the semantic split ran 2026-12-13 (below); the owner: *"yeah run the analysis and
> record it"*. Not designed further.
> **Size:** small — six real constraints, a lint, and the reorders the lint asks for.
> **When:** fitted in when convenient — the owner: *"we'll fit it whenever, probably when we do the CMS work"*
> ([go-live-slate](../platform/go-live-slate.md) § *The build list*, just outside the ten).

The owner: *"I feel like we need to give our mixin library each a priority, so that mixins are always composed in the same order
on an object. that might backfire because sometimes you need a different composition, but I'm trying to find ways to avoid
duplicates, and I only want people diverging from the standard when they have to."*

**What ships:** the compose order *is* the prototype-chain order, and it matters when one mixin's body calls another
([mixins.md](../../subsystems/mixins.md) § *Order matters*). Nothing fixes a canonical order today — each class states its own
stack, so two classes composing the same set may order it differently, and the same stack is restated in many classes.

**The idea, as a lean to test:**
1. **Each mixin carries a rank** — in the `Mixins` registry (a pack's mixin in its own registration) — and the **canonical order**
   of any set is by rank.
2. **A census, then a ratchet** ([lint-family.md](../../lint-family.md)): count the classes whose stack departs from rank order,
   gate that count, drive it down.
3. **Diverging is allowed, on purpose** — a class that needs another order says so with a marker and its reason (the
   `eslint-disable … -- <reason>` registry's shape), so a divergence is a decision, never an accident.
4. **The duplicates fall out** — with one order, two classes composing the same set compose the *same* stack, so a shared stack
   becomes visible and can be named once (the base-class narrowing's lesson: name the rung).

**To find out first:** how many classes diverge today and why; whether a rank can be a total order or needs partial ordering
(*A before B* only where one calls the other); how it meets pack mixins and `requires:`.

## ⭐ The census (2026-12-13)

Read-only, over the kernel's `src/mud` and every pack's `src/` (tests excluded; comments stripped): every expression that composes
two or more mixins — an `extends` clause or a `const …Base =` stack.

| | count |
|---|---|
| mixin stacks (2+ mixins) | **295** |
| distinct mixins used in them | **307** (359 mixin factories defined) |
| ordered pairs that occur (A outside B) | **2,219** |
| ⚠ **pairs that occur in both orders** | **125** — e.g. `Crafted` outside `Thermal` 16× and inside it 7×; `Bulkable`/`Thermal` 6 / 13 |
| cycles in the majority order | **yes** — e.g. `Engaged > Positioned > Faced > Staged > Engaged` |
| identical mixin **sets** composed by more than one class | **18 sets, 39 classes** — 2 of the sets in more than one order |

**So no hand-set ranking is consistent with today's code** — the cycles prove it — and assigning 307 numbers by hand would freeze
arbitrary choices.

## ⭐⭐ The split — 119 of 125 conflicts are harmless

Order matters only when two mixins touch the same thing — both define the same member (an override chained through `super`), or one
calls the other's while being built. For every other pair the order is cosmetic: they commute. Each conflicting pair was checked for
members both mixins define:

| | pairs |
|---|---|
| **harmless** — no shared member; reordering changes nothing | **119** |
| **semantic** — both define the same member; the order changes behavior | **6** |

The six real constraints:

| pair | used each way | shared member |
|---|---|---|
| `Container` ⟷ `Slotted` | 2 / 2 | `captureSlice`, `cleanupOnDestruct` |
| `Container` ⟷ `Durable` | 1 / 5 | `captureSlice` |
| `Container` ⟷ `Placing` | 1 / 2 | `placementFor` |
| `Assembled` ⟷ `Placing` | 2 / 2 | `__validateComposition__` |
| `Moisture` ⟷ `Stackable` | 2 / 1 | `__validateComposition__` |
| `Soilable` ⟷ `Thermal` | 4 / 1 | `rebaseClocks` |

⚠ **Read the six as a lower bound.** The check sees methods and accessors a mixin defines; it does not see a constructor that reads
another mixin's field, or a method that calls another mixin's method that a third overrides. Each of the six is a persistence or
validation hook chained through `super` — **capture order, destruct order and validation order** — exactly the kind that should be
written down with its reason, and each pair used both ways today is worth checking for a live bug (a capture or clock rebased in a
different order on different classes).

## The lean, revised by the numbers

1. **Constraints only where order is real** — the six above, each declared with its reason (and any the build finds); computed where
   possible from shared members, never hand-ranked.
2. **A stable tiebreak for everything else** — by layer (the kernel's substrate before a trade's), then by name — so there is one
   canonical order with no numbers to maintain.
3. **A lint, census then ratchet** — a stack departing from the canonical order is counted (today's figure the ceiling) and driven
   to zero; **diverging on purpose** carries a marker and its reason.
4. **The duplicates fall out** — the 18 repeated sets (39 classes) compose identical stacks once ordered; a shared one becomes a
   named base (*name the rung*).

The census and split scripts are reproducible from this section's description; the 119 harmless reorders are mechanical.

