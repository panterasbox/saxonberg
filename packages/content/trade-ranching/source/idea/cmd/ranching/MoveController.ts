/**
 * MoveController — `move <herd> to <field>`: **put a herd on a field**
 * (cover build D13).
 *
 * ⭐ The herd is a number in a book, so it is moved by the book's
 * keeper: the act writes the herd's line onto the field it goes to and
 * the field's pointer into the record, and closes the window on the
 * field it leaves. Nothing walks — a herd moved is a herd that is now
 * eating somewhere else. (Driving the animals along the lanes is the
 * ranching slate's.)
 *
 * Afforded at the HERDBOOK and beside a DRAFTED head of the herd (R3): a
 * field is farming's and must not name a ranching view.
 *
 * ## Who may
 *
 * Whoever holds the herd's home ground, or a hand on shift for a
 * business that works the field — the keeper's gate `sow` has (D6),
 * asked by the BOOK (`HerdRegistry.mayKeep`, controller-liquidity D9). The
 * criterion is title; the appeal is the record.
 *
 * ## Where to
 *
 * A field within the herd's home ground, named by its name or a word of
 * it, or `here`. Candidates are read where the keeper stands — this
 * place, the places its ways lead to, and the field the herd is on —
 * never searched for.
 */

import { GrammarApi } from '@saxonberg/server/mud/api/grammar';
import { CommandController } from '@saxonberg/server/mud/lib/command/CommandController';
import type { CommandContext, CommandModel } from '@saxonberg/server/mud/api/command';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { Mml } from '@saxonberg/server/mud/api/mml';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import Tract from '@saxonberg/content-trade-farming/source/place/Tract';
import type Field from '@saxonberg/content-trade-farming/source/thing/Field';
import HerdRegistry, { type HerdRecord } from '../../HerdRegistry';
import { RANCHING_TOPIC, HERD_REGISTRY_PATH } from './DraftController';

interface MoveModel extends CommandModel {
  herd?: string;
  field?: string;
}

export default class MoveController extends CommandController<MoveModel> {
  async execute(model: MoveModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    const registry = await StuffApi.singleton<HerdRegistry>(HERD_REGISTRY_PATH);
    const herd = await this.pickHerd(registry, model.herd);
    if (!herd) {
      this.decline(
        context,
        Mml.compose`Move which herd? Name it — the college herd, the dairy herd.`,
        'no-herd',
      );
      return;
    }
    const wanted = (model.field ?? '').trim();
    if (!wanted) {
      this.decline(context, Mml.compose`Move ${herd.name} to which field?`, 'no-field');
      return;
    }
    const picked = await this.pickField(giver, registry, herd, wanted);
    if (picked === null) {
      this.decline(
        context,
        Mml.compose`There is no field called '${wanted}' on ${herd.name}'s ground near here.`,
        'no-such-field',
      );
      return;
    }
    if (typeof picked === 'string') {
      this.decline(context, Mml.fromMarkup(picked), 'which-field');
      return;
    }
    const field = picked;
    // ⭐ The book decides (D9, controller-liquidity W10): the home extent,
    // already there, and the keeper's gate are `moveHerd`'s.
    const moved = await registry.moveHerd(giver, herd.herdId, field);
    if (moved === 'outside-home') {
      this.decline(
        context,
        Mml.compose`${Mml.thing(field)} is not ${herd.name}'s ground. They graze where they belong.`,
        'outside-home',
      );
      return;
    }
    if (moved === 'already-there') {
      this.decline(context, Mml.compose`${herd.name} are already on ${Mml.thing(field)}.`, 'already-there');
      return;
    }
    if (moved === 'not-keeper') {
      this.decline(context, Mml.compose`${herd.name} is not yours to move.`, 'not-keeper');
      return;
    }
    MessageApi.scene(giver)
      .topic(RANCHING_TOPIC)
      .toSelf(
        Mml.compose`You put ${herd.name} onto ${field.grazingPlacePhrase()}. They spread out and put their heads down.`,
      )
      .toPeers(Mml.compose`${Mml.actor(giver)} moves ${herd.name} onto ${field.grazingPlacePhrase()}.`)
      .send();
  }

  /**
   * The herd named — its name, a word of it, with or without the article
   * or a trailing "herd" — else the only herd filed. ⚠ Never found by
   * walking the room: resolution is the binder's (lint:controller-resolution).
   */
  private async pickHerd(
    registry: HerdRegistry,
    named?: string,
  ): Promise<HerdRecord | null> {
    const words = (named ?? '').trim();
    if (!words) return registry.sole();
    // The registry names it by the one rule — article, a word, `… herd`.
    return registry.named(words);
  }

  /**
   * The field answering to `wanted` among the tracts the keeper can see
   * from here: this tract, where its ways lead, and the tract the herd is
   * on now (tracts build D34). A FIELD named by its own name is that
   * field; a TRACT named (or `here`) is its one field, or its one field
   * carrying no crop — otherwise the tract's own *"Which field?"* line.
   */
  private async pickField(
    giver: Stuff,
    registry: HerdRegistry,
    herd: HerdRecord,
    wanted: string,
  ): Promise<Field | string | null> {
    const here = MixinApi.isContainable(giver) ? giver.getContainer() : null;
    if (here && GrammarApi.nameAmong(wanted, [{ value: 'here', keywords: ['here'], title: 'here' }]).kind === 'one' && wanted.trim().split(/\s+/).length === 1) return here instanceof Tract ? this.fieldOfTract(here) : null;
    const candidates: Stuff[] = [];
    if (here) candidates.push(here);
    if (here && MixinApi.isExitable(here)) {
      for (const [, exit] of here.getExits()) {
        try {
          candidates.push(await exit.resolveDestination());
        } catch {
          /* a way that leads nowhere loaded is not a field */
        }
      }
    }
    if (herd.grazing) {
      const current = (await registry.fieldOf(herd.grazing))?.getTract() ?? null;
      if (current) candidates.push(current as unknown as Stuff);
    }
    const tracts = candidates.filter((c): c is Tract & Stuff => c instanceof Tract);
    // ⭐ By the one rule (naming overhaul D-C4): a FIELD by its own name or
    // keywords first; else a TRACT by its name or keywords, meaning its field.
    const fields = GrammarApi.nameAmong<Field>(
      wanted,
      tracts.flatMap((t) => t.getFields()).map((f) => ({
        value: f,
        keywords: [f.getShortDescription(), ...f.getKeywords()].map((k) => k.toLowerCase()),
        title: f.getShortDescription(),
      })),
    );
    const hit = fields.kind === 'one' ? fields.one : fields.kind === 'tie' ? fields.tie[0]! : null;
    if (hit !== null) return hit;
    const named = GrammarApi.nameAmong(
      wanted,
      tracts.map((t) => ({ value: t, keywords: [t.getFieldName(), ...t.getKeywords()].map((k) => k.toLowerCase()), title: t.getFieldName() })),
    );
    const tract = named.kind === 'one' ? named.one : named.kind === 'tie' ? named.tie[0]! : null;
    return tract === null ? null : this.fieldOfTract(tract);
  }

  /** A tract named whole: its one field, its one grass field, or its refusal. */
  private fieldOfTract(tract: Tract): Field | string | null {
    const fields = tract.getFields();
    if (fields.length === 1) return fields[0]!;
    const grass = fields.filter((f) => f.cropsOn().length === 0);
    if (grass.length === 1) return grass[0]!;
    if (fields.length === 0) return null;
    const r = tract.resolvePartFor(null);
    return r.ok === true ? (r.part as Field | null) : this.partLine(r);
  }

  /** Decline diegetically, and file the structured reason. */
  private decline(
    context: CommandContext,
    prose: ReturnType<typeof Mml.compose>,
    reason: string,
  ): void {
    MessageApi.scene(context.commandGiver).topic(RANCHING_TOPIC).toSelf(prose).send();
    context.note({ kind: 'controller-rejected', reason, detail: reason });
  }
}
