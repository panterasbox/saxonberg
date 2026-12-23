/**
 * Part — ⭐ **a made piece of something larger, that is not itself a
 * tool**: an axe head, a sword blade, a rivet, a whorl, a length of lead
 * pipe, a boot upper.
 *
 * `Tool`'s stack less the one thing a part does not have: it offers no
 * capability (`ToolMixin` — a loose axe head fells nothing). What it keeps
 * is what the assembly reads when it is fitted (assembly.md): its FORM and EDGE
 * (`Constructed` + `Keen` — a head is `bladed` and honed before it is
 * hafted, and the axe keeps the head's edge), a proper NAME a whole can
 * take from it (`Named` — the grandfather's blade), its maker's mark
 * (`Crafted`) and its wear (`Durable`).
 *
 * ⭐ And `Assembled`, as on `Tool`: *a thing we write recipes for is parts
 * or one piece* (repair D4, `lint:bills` 7d). A part with no `bill` is one
 * piece and says so — every method of the mixin is total on it — and a
 * part made of parts (a lantern body, one day) can say that too.
 *
 * ⭐ Until the thing-rows build these rows were `Tool`s stating
 * `capabilities: []` — a tool that offers nothing, which the recipe gather
 * then collected into its tool pool. A part is gathered as a PART (the
 * pool a billed recipe slot draws from), never as a tool and never as raw
 * stock (`CraftingLogic`'s gather; census 5).
 */

import Good from '../../lib/stuff/Good';
import { DurableMixin } from '../../lib/material/Durable';
import { CraftedMixin } from '../../lib/craft/Crafted';
import { ConstructedMixin } from '../../lib/material/Constructed';
import { KeenMixin } from '../../lib/material/Keen';
import { NamedMixin } from '../../lib/description/Named';
import { AssembledMixin } from '../../lib/craft/Assembled';

const PartBase = AssembledMixin(
  NamedMixin(
    KeenMixin(
      DurableMixin(
        CraftedMixin(
          ConstructedMixin(Good),
        ),
      ),
    ),
  ),
);

export default class Part extends PartBase {}
