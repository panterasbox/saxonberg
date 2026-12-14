# Mixin order — one canonical composition order (2026-12-13)

> **Status: OPEN — an architecture question, captured so it is not lost.** No design yet.
> **Size:** unknown — a census first.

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
