# Mixin order — what is left after the canonical order shipped

> **Maturity:** mostly built · 2026-12-22 (the canonical order and `lint:mixin-order` shipped with the alpha CMS build, W8)
> **Status: PARTIAL** — one canonical order, derived from the generic bounds and 113 declared pairs, holds every stack
> (census 226 → 0, ceiling 0; 62 reasoned divergences) → [mixins.md § One canonical order](../../subsystems/mixins.md),
> [lint-family.md](../../lint-family.md).
> **Left:** name the 19 repeated stacks as bases · ⭐ **one order for description lines** (an owner product question) ·
> `CreatureBase`, held.
> **Size:** small — a naming pass, and a product ruling before any reorder.

The owner (2026-12-13): *"I feel like we need to give our mixin library each a priority, so that mixins are always composed in the
same order on an object … I only want people diverging from the standard when they have to."* The census that followed found no
hand-set ranking could be consistent (cycles in the majority order), so the order is derived: constraints only where order is real,
a stable tiebreak for the rest. That shipped; three things did not.

## 1. Name the repeated stacks as bases (*name the rung*)

With one order, two classes composing the same set compose the same stack. The plan's count was **19 identical sets across 41
stacks** (the slate's 2026-12-13 census said 18 / 39). Each shared one becomes a named base, as the base-class narrowing did — one
line per base, nothing reordered. Not done in W8, which kept every reorder mechanical.

## 2. ⭐ One order for description lines — the owner's open product question

**34 divergence markers** read *keeps the order its look reads in*. A body's `look` is assembled by `markupAugmenters`, a
framework-walked static every layer may define, and the walk's order is the stack's. Its implied directions **cycle across 24
mixins** — no single order satisfies every stack's current line order — so W8 refused any reorder that would change what a `look`
prints and marked the stack instead. ⚠ `senseStripAugmenter` is a **filter**, not a line: where it sits may decide what is
stripped, not only where a line prints.

The question for the owner: **what order should a description's lines read in?** Once that is ruled (a fixed order of line kinds,
say, read off the augmenters rather than off the stack), the 34 stacks reorder canonically and the markers go. Until then the
markers are the record.

## 3. `CreatureBase`, held

The widest class in the game. Its canonical order would change three `cleanupOnDestruct` walks for every body, the
Soilable/Thermal clock rebase (`rebaseClocks`, one of the six semantic pairs), and a body's look-line order (§ 2). W8 marked it
diverging rather than move every body at once; reordering it wants § 2's ruling first and its own resolution diff, run by the
creature, vitals, thermal and cleanliness suites by name.
