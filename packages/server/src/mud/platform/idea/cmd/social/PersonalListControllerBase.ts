/**
 * PersonalListControllerBase — what `contacts ignore` and `contacts block` share
 * (moderation-go-live W7, D9): put a person on one of your two reserved
 * contact lists, or take them off with `--lift`.
 *
 * Input and output only. Who the words name is the moderation record's
 * answer, as THIS player may know it (D25): `ModerationApi.resolveSubject`
 * for a name — echoed as typed; a platform login is refused — or
 * `ModerationApi.subjectOfLine` for the line on this screen's gutter, which
 * refuses a line that did not tell the player who spoke (anonymous, a
 * stranger, a disguise) and otherwise names them as the player knows them,
 * never by their account. The list is the person's own
 * (`listPerson` on `ContactsMixin`); what the list DOES to
 * delivery is `ignores()` / `blocks()`, asked by the producers — nothing
 * here decides it.
 *
 * The entry names the one character the words found (contacts keep
 * playerIds, never accounts); every character of that person's account
 * answers for it when a line is matched.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import { CommandApi, type CommandContext, type CommandModel } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { MixinApi } from '../../../../api/mixin';
import { Mml } from '../../../../api/mml';
import { ModerationApi } from '../../../../api/moderation';
import { Refusal } from '../../../../lib/errors';

export interface PersonalListModel extends CommandModel {
  who?: string;
  msg?: string;
  lift?: boolean;
}

export abstract class PersonalListControllerBase extends CommandController<PersonalListModel> {
  /** The reserved list this verb keeps (`ignored` / `blocked`). */
  protected abstract readonly list: string;
  /** The verb, for the refusal that asks whom. */
  protected abstract readonly verb: string;

  async execute(model: PersonalListModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;
    if (!MixinApi.isContacts(giver)) {
      context.note({ kind: 'mixin-missing', mixin: 'ContactsMixin' });
      return;
    }
    let subject;
    if (model.msg !== undefined) {
      const commandId = context.interactive?.resolveGutter(Number(model.msg)) ?? null;
      if (commandId === null) return this.refuse(context, new Refusal('list-no-such-line', {}));
      subject = ModerationApi.subjectOfLine(commandId);
      if (subject instanceof Refusal) return this.refuse(context, subject);
    } else if (model.who !== undefined && model.who.trim() !== '') {
      subject = await ModerationApi.resolveSubject(model.who);
      if (subject instanceof Refusal) return this.refuse(context, subject);
    } else {
      return this.refuse(context, new Refusal('list-needs-person', { verb: this.verb }));
    }
    const playerId = subject.playerId;
    if (playerId === null) {
      return this.refuse(context, new Refusal('moderation-no-such-person', { name: subject.name }));
    }
    const name = subject.name !== '' ? subject.name : 'them';
    const how = giver.listPerson(this.list, playerId, model.lift === true);
    // Worded by its row: `<verb>-added` · `-already` · `-lifted` · `-absent`.
    const worded = await CommandApi.wordReason(`${this.verb}-${how}`, { name });
    MessageApi.scene(giver)
      .topic('shell.result')
      .toSelf(worded?.line ?? Mml.text(`${this.verb}: ${name} (${how}).`))
      .send();
  }
}
