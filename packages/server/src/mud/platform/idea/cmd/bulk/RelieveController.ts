/**
 * RelieveController — `relieve` (sanitation D6).
 *
 * `relieve` · `relieve in <vessel>` · `relieve here`, each with `--bladder`
 * or `--bowel`. IO only: the BODY decides what is due and where it can go
 * (`EliminationMixin.excretionPlanFor`), refusing by a reason row; this
 * passes the answer on, engages the plan, and words what it did from the
 * rows (`reasons/relief/`).
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { CommandApi } from '../../../../api/command';
import type { MqlOneResult } from '../../../../api/mql';
import { MixinApi } from '../../../../api/mixin';
import { Refusal } from '../../../../lib/errors';
import { Mml } from '../../../../api/mml';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { ExcretionDone, ExcretionOnly } from '../../../../lib/metabolism/Elimination';

interface RelieveModel extends CommandModel {
  here?: string;
  vessel?: MqlOneResult;
  bladder?: boolean;
  bowel?: boolean;
}

export default class RelieveController extends CommandController<RelieveModel> {
  async execute(model: RelieveModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isElimination(giver)) {
      return this.refuse(context, { ok: false, reason: 'relief-does-not', facts: {} });
    }
    const only: ExcretionOnly | null =
      model.bladder === true && model.bowel !== true ? 'bladder' : model.bowel === true && model.bladder !== true ? 'bowel' : null;
    const vessel = model.vessel?.stuff ?? null;
    // Named, and nothing answered: the shipped words for a name that finds nothing.
    if (model.vessel && vessel === null) {
      return this.refuse(context, new Refusal('not-here', { name: `'${model.vessel.raw.trim()}'` }));
    }
    // `here` is a one-word enum: its presence is the choice.
    const where = vessel ?? (model.here !== undefined ? 'here' : null);
    const answer = await giver.excretionPlanFor({ where, only });
    if (!answer.ok) return this.refuse(context, answer);
    await this.engagePlan(context, answer, {
      beginSelf: () => Mml.compose``,
      onDone: (f) => RelieveController.done(giver as unknown as Stuff, f),
    });
  }

  /** What going did, in the rows' words: yours, and the room's. */
  protected static async done(giver: Stuff, f: ExcretionDone): Promise<{ self: Mml; peers: Mml | null }> {
    const word = async (code: string, facts: Readonly<Record<string, unknown>>): Promise<Mml> => {
      const w = await CommandApi.wordReason(code, facts);
      if (w === null) throw new Error(`RelieveController: the row '${code}' did not word`);
      return w.line;
    };
    if (f.sink === 'toilet') {
      if (f.toilet === 'full') {
        return { self: await word('relief-toilet-full', {}), peers: null };
      }
      const flushed = f.toilet === 'flushed';
      // In a stall, the restroom hears the flush and nothing else.
      if (flushed && f.enclosure) f.enclosure.overheard(await word('relief-peer-flush', {}));
      return {
        self: flushed
          ? await word('relief-used-toilet', {
              ...(f.urine !== null ? { urine: f.urine } : {}),
              ...(f.paper === false ? { nopaper: 'none' } : {}),
            })
          : await word('relief-wont-flush', {}),
        peers: await word('relief-peer-toilet', { actor: giver, ...(flushed ? { flushed: 'yes' } : {}) }),
      };
    }
    if (f.sink === 'here') {
      return { self: await word('relief-here', {}), peers: await word('relief-peer-here', { actor: giver }) };
    }
    const vessel = f.vessel ?? '';
    return {
      self: await word(f.filled ? 'relief-filled' : 'relief-used-vessel', { vessel }),
      peers: await word('relief-peer-vessel', { actor: giver, vessel }),
    };
  }
}
