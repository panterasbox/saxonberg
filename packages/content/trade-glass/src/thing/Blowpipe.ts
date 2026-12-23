/**
 * Blowpipe — the glassmaker's iron: a `Tool` that HOLDS one gather
 * (`ContainerMixin`). It affords the hot shop (`dip`, `shape`/`reheat`/
 * `crack`) to whoever holds it — the affordance static lands in W5 with
 * those views. The capability `blowpipe` is authored on the row and is
 * what the `dip`/`shape`/`reheat`/`crack` views bind their `pipe` arg to.
 */

import Tool from "@saxonberg/server/mud/platform/thing/Tool";
import { ContainerMixin } from "@saxonberg/server/mud/lib/spatial/Container";
import type { CommandContributions } from "@saxonberg/server/mud/api/command";
import type { ShapePlan, ShapeRefusal, ShapeRequest } from "@saxonberg/server/mud/lib/craft/Shapeable";
import { FormingMixin } from "@saxonberg/server/mud/lib/craft/Forming";
import type { FormClass } from "@saxonberg/server/mud/lib/craft/FormSpec";
import type { Stuff } from "@saxonberg/server/mud/lib/stuff/Stuff";
import Gather from "./Gather";
import type { FieldMeta } from "@saxonberg/server/mud/lib/mixin";

/** Working a gather into its form, game-ms — and the effort of it. */
const SHAPE_MS = 10_000;
const SHAPE_W = 250;

const HOT_SHOP = [
  // ⭐ The gather is the platform's `dip`: the MELT plans it
  // (`DipBathMixin`); the pipe affords the word so a bare `dip` is heard.
  "platform/cmd/crafting/dip.yaml",
  // ⭐ The platform's `shape` (ceramics D14) is the pipe's by what it is:
  // it FORMS (`FormingMixin` affords the verb) — it plans its gather's forms
  // (its row's `forms:` — `Form` rows, as a wheel's are); a wheel plans a pot.
  "trade/glass/cmd/glass/reheat.yaml",
  "trade/glass/cmd/glass/crack.yaml",
];

// mixin-order: diverges -- a subclass cannot reorder its base: Tool already
// composes Durable, so this stack's Container outside Durable (captureSlice)
// stands until the base takes the mixin itself.
export default class Blowpipe extends FormingMixin(ContainerMixin(Tool)) {
  // ⭐ A verb an object affords is a static on the class — the pipe
  // affords the hot shop to whoever holds it (environment = the carrier).
  static commandContributions: CommandContributions = {
    environment: HOT_SHOP,
  };

  /** A pipe blows vessels — closed (a bottle) and open (a pane's cylinder). */
  protected override formClasses(): readonly FormClass[] {
    return ["closed", "open"];
  }

  static fieldMeta: FieldMeta = {
    discipline: { authorable: true },
  };

  /** ⭐ The Discipline this pipe's forms are worked in — authored on its row (tropes D9). */
  public discipline = "";

  protected override formingDiscipline(): string {
    return this.discipline;
  }

  /** ⭐ The gather on this pipe, or `null` — what `crack` and `reheat` work. */
  public getGather(): Gather | null {
    return (this.getContents().find((c: Stuff) => c instanceof Gather) as Gather | undefined) ?? null;
  }

  /** The mass a pipe works is the gather ON it — nothing else. */
  protected override formingMass(_req: ShapeRequest): Gather | null {
    return (this.getContents().find((c: Stuff) => c instanceof Gather) as Gather | undefined) ?? null;
  }

  /**
   * ⭐ The pipe plans the shape of the gather on it — any form its row lists
   * (a bottle, a cylinder for a pane), the blow and the jacks in one move.
   * `null` with no gather on it: the shape is not this pipe's business.
   */
  public override async shapePlanFor(req: ShapeRequest): Promise<ShapePlan | ShapeRefusal | null> {
    const target = await this.resolveForming(req);
    if (target === null || !("mass" in target)) return target;
    const gather = target.mass;
    if (!(gather instanceof Gather)) return null;
    const form = target.form.describe();
    const key = target.form.word?.key ?? form;
    const actor = req.actor;
    if (!gather.isWorkable()) {
      void gather.loseToCullet(actor, "It has already set hard.");
      return { ok: false, reason: "set-hard" };
    }
    return {
      ok: true,
      durationMs: SHAPE_MS,
      effortW: SHAPE_W,
      facts: { kind: "blow", form },
      onComplete: async () => {
        if (gather.isDestroyed()) return { ok: true, facts: { kind: "lost" } };
        // ⭐ Re-validate at the commit point: if it cooled past working
        // during the step, the piece is lost (the loss narrates itself).
        if (!gather.isWorkable()) {
          void gather.loseToCullet(actor, "It set before you were done.");
          return { ok: true, facts: { kind: "lost" } };
        }
        gather.takeForm(key, target.product, target.hand.grade);
        return { ok: true, facts: { kind: "blown", form } };
      },
    };
  }
}
