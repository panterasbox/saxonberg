/**
 * GlassBottle — a bottle the trade blew. `TintedMixin(AlloyedMixin(
 * Package))`: a kernel `Package` (so it holds liquid, seals, circulates and
 * counts in the empties census under its `bottle` vessel kind), made
 * `Alloyed` so it carries its sand's iron, and `Tinted` so its colour is
 * DERIVED from that iron — green from dirty sand, clear from pure, never
 * a decorative field. Full wall thickness (the default 1.0), so a bottle
 * reads a shade deeper than a pane cut from the same glass.
 *
 * ⭐ `TintedMixin` sits ONLY on glass goods like this, never on kernel
 * `Package`: a clay or steel bottle would need an "is it glass?" guard.
 */

import Package from "@saxonberg/server/mud/platform/thing/Package";
import { AlloyedMixin } from "@saxonberg/server/mud/lib/material/Alloyed";
import { MeltableMixin } from "@saxonberg/server/mud/lib/thermal/Meltable";
import { TintedMixin } from "../lib/Tinted";

// ⭐ A bottle remelts because it is warm (ceramics W0, ruling C): in a
// hot kiln it melts by phase change into the pot beside it, its iron with
// it — a green bottle comes back green. No class changes at any rung.
export default class GlassBottle extends TintedMixin(
  MeltableMixin(
    AlloyedMixin(Package),
  ),
) {}
