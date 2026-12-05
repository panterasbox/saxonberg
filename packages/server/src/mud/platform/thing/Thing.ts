/**
 * Thing — the concrete twin of the substrate `Thing`.
 *
 * `lib/stuff/Thing` is the root every tangible object inherits, and it is
 * substrate: **nothing instances `/lib/`** (`pnpm lint:instanceable`), so
 * no template may name it. But a handful of shipped rows want exactly a
 * bare `Thing` and nothing more — a toilet, a yard wall, a trough, a
 * midden. They have no shared concept beyond being tangible; that IS the
 * class.
 *
 * ⭐⭐ **Since the base-class narrowing (2026-09-29) this twin is bare
 * IMMOVABLE matter.** `Thing` no longer composes `Chattel`/`Concealable`;
 * a row wanting a bare *good* — an anvil, a folded hide, a stash pouch —
 * names `platform/thing/Good` instead. The two twins are the same
 * shape one rung apart, and which one a row names is the claim *can this
 * be carried off*.
 *
 * So this is the thin concrete subclass those rows name, the pattern
 * CLAUDE.md § "Instanceable Lives in `platform/<branch>/`" calls
 * *splitting the base*. Eight of its nine instances share the base's name
 * and alias the import (`Vessel`, `Exit`, `Biome`, `Material`, `NPC`,
 * `Location`, `Locale`, `Corpse`); this one
 * is the ninth.
 *
 * ⚠ **It was called `Prop` and that name was a small lie.** It suggested
 * set-dressing — a theatrical prop, something there to be looked at — and
 * there is no `PropMixin`, no prop concept, nothing anywhere in the tree
 * that means "prop". The anvil is a working tool, the offering bowl is
 * load-bearing for the altar, and a name implying otherwise invited
 * exactly what happened to it: a catch-all nobody felt protective of, so
 * a spoilage gauge and a thermal model got hung on it to serve four rows
 * that belonged on `Provision`. **A class named for what it IS gets
 * defended; a class named "generic thing you don't care about" does
 * not.**
 *
 * ⭐ The word was also wanted elsewhere, and honestly: `StagedMixin`
 * spends `props:` on the set dressing against `cast:` for who is there.
 * That is the theatre sense, and it is the one worth keeping.
 */

import ThingBase from '../../lib/stuff/Thing';

export default class Thing extends ThingBase {
  // ⭐ Part of its place (thing-rows D10): what a row names bare `Thing` for
  // is a wall, a byre, a seep. A thing that can be carried off is a `Good`.
  public override fixedInPlace = true;
}
