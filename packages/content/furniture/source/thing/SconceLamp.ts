/**
 * SconceLamp — a light you hang on the wall.
 *
 * `AdornmentMixin(ColdLight)` — a {@link ColdLight} (the light that burns
 * nothing: it emits its authored flux only while switched on) with
 * `Adornment` composed over it. A sconce is a light that happens to live in
 * the room's `getFixtures()` rather than its `getContents()`.
 *
 * ⭐ It shares `ColdLight`'s flux rule rather than copying it (thing-rows
 * D14). `ColdLight` is also `Wearable`; a sconce claims no slot, so the
 * shipped `wear` gate refuses it (*no slots*) and nothing else changes.
 *
 * Portable **until hung**: `AdornmentMixin`'s not-portable invariant is
 * keyed on `adornedTo`, so an unhung sconce is ordinary carried
 * inventory — bought at a counter, walked home, and hung with `hang`,
 * which is exactly the residences D11 loop. Taking it down (`get`)
 * detaches it and hands it back.
 *
 * A lantern hung on a hook is not a sconce: it burns oil, and it is a
 * `Lamp` (which can be hung too).
 */

import ColdLight from "@saxonberg/server/mud/platform/thing/ColdLight";
import { AdornmentMixin } from "@saxonberg/server/mud/lib/boundary/Adornment";

// mixin-order: diverges -- a subclass cannot reorder its base: ColdLight
// already composes Wearable, so this stack's Slottable outside Wearable
// (fitsSlot) stands until the base takes the mixin itself.
export default class SconceLamp extends AdornmentMixin(ColdLight) {}
