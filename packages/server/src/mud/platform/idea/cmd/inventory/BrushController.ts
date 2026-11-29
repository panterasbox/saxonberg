/**
 * BrushController — `brush <thing> [with <brush>]`
 * (cleanliness, review B46; decomposition D9): the loose dirt out of a
 * thing, dry, and the rust or mold off it. ONE act, the thing's own
 * (`BrushableMixin`: the dirt and the decay together): this picks the
 * target and the tools, times the work, and words what came off. ⭐ What
 * comes off is the model's to decide; this hands it what the bound tools
 * offer (`{ brushing, scouring }`) and nothing else.
 *
 * ⚠ The tool default is the soft brushes only. A wire brush scours, for
 * good, and is used only when the player names it (`brush bar with wire
 * brush`) — decomposition D9, P15.
 */
import { ManualBuildController } from '../crafting/ManualBuildController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import type { MqlManyResult, MqlOneResult } from '../../../../api/mql';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { BrushOffer } from '../../../../lib/material/DecayMark';
import type { ScourChange } from '../../../../lib/material/DecayMark';
import { MixinApi } from '../../../../api/mixin';
import { MessageApi } from '../../../../api/message';
import { GrammarApi } from '../../../../api/grammar';
import { PersistableApi } from '../../../../api/persistable';
import { Mml } from '../../../../api/mml';

const TOPIC = 'act.deed';
const BRUSH_MS = 8000;

interface BrushModel extends CommandModel {
  target?: MqlOneResult;
  tool?: MqlManyResult;
}

export default class BrushController extends ManualBuildController<BrushModel> {
  execute(model: BrushModel, context: CommandContext): void {
    const giver = context.commandGiver;
    const target = model.target?.stuff ?? null;
    if (!target || !MixinApi.isBrushable(target)) {
      this.declineStep(context, Mml.compose`Brush what?`, 'no-target');
      return;
    }
    const offer: BrushOffer = {
      brushing: this.bestInstrument(model.tool, 'brushing') !== null || this.bestInstrument(model.tool, 'sweeping') !== null,
      scouring: this.bestInstrument(model.tool, 'scouring') !== null,
    };
    // ⭐ The thing says, before the work, when a brushing would come to
    // nothing (a floor; rust and no wire brush on a thing with no dirt).
    const refused = target.brushRefusal(offer);
    if (refused) {
      this.refuse(context, refused);
      return;
    }
    // A beater or a stiff brush is made for it; a broom does, worse.
    const proper = this.bestInstrument(model.tool, 'brushing') !== null;
    const effort = proper ? 3 : 2;
    this.engageStep(context, {
      durationMs: BRUSH_MS,
      effortW: 300,
      beginSelf: Mml.compose`You set about ${Mml.thing(target)}.`,
      onComplete: () => BrushController.finish(giver, target, effort, offer),
    });
  }

  /** What came off a part, said: *the rust off the blade*. */
  private static said(c: ScourChange): string {
    const what = c.mechanism === 'corrosion' ? c.product || 'corrosion' : c.mechanism;
    return c.part ? `the ${what} off the ${c.part}` : `the ${what}`;
  }

  /** ⚠ STATIC (completions run on a destructed controller). */
  private static finish(giver: Stuff, target: Stuff, effort: number, offer: BrushOffer): void {
    if (target.isDestroyed() || !MixinApi.isBrushable(target)) return;
    const result = target.brushDown(offer, effort);
    const sentences: Mml[] = [];
    const what = Object.keys(result.dirt).slice(0, 3).join(', ');
    if (what) {
      sentences.push(Mml.compose`The ${what} comes out of ${Mml.thing(target)} in a cloud, and then less, and then hardly any.`);
    }
    if (result.cleared.length > 0) {
      sentences.push(Mml.compose`${GrammarApi.cap(`you brush ${GrammarApi.joinList(result.cleared.map((c) => BrushController.said(c)))}.`)}`);
    }
    for (const c of result.scoured) {
      const where = c.part ? `the ${c.part}` : 'it';
      sentences.push(
        Mml.compose`${GrammarApi.cap(`the ${c.product || 'corrosion'} comes out of the pits in ${where}, and the pits stay.`)}`,
      );
    }
    const did = what !== '' || result.cleared.length > 0 || result.scoured.length > 0;
    if (did && MixinApi.isAdvancing(giver)) {
      // The deed `analyze cleanliness` reads (B57).
      void giver.creditDeed({ discipline: 'domestic-services', difficulty: 'easy', outcome: 'success' });
    }
    // ⭐ Said even when the dust came off (D9): the scale wants a wire brush.
    if (result.wantsWireBrush) sentences.push(Mml.compose`The scale on it will not come off under that — it wants a wire brush.`);
    if (!did && !result.wantsWireBrush) {
      sentences.push(Mml.compose`You brush ${Mml.thing(target)}, and nothing much comes out of it — what is left wants washing.`);
    }
    if (did) {
      // The act changed the thing's runtime state: its host keeps it.
      PersistableApi.captureHostOf(target).catch((err: unknown) => {
        console.error(`BrushController: capturing the host of ${target.stuffId} failed:`, err);
      });
    }
    let body = Mml.compose``;
    for (const [i, line] of sentences.entries()) body = i === 0 ? line : Mml.compose`${body} ${line}`;
    MessageApi.scene(giver)
      .topic(TOPIC)
      .toSelf(body)
      .toPeers(Mml.compose`${Mml.actor(giver)} brushes down ${Mml.thing(target)}.`)
      .send();
  }
}
