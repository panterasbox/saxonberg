/**
 * PhoneListControllerBase — the one listing `notifications` and `messages`
 * print (the inbox build, D8): the line's list, whole or one app's. The line
 * decides who may read it now and what is in it; this words the answer.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import type { HasLine } from '../../../../../lib/augmentation/HasLine';
import type { AetherHosted } from '../../../../../lib/augmentation/AetherHosted';
import type { Notice } from '../../../../../lib/social/Notice';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import { GrammarApi } from '../../../../../api/grammar';
import { MessageApi } from '../../../../../api/message';
import { MixinApi } from '../../../../../api/mixin';
import { Mml } from '../../../../../api/mml';

export interface PhoneReadModel extends CommandModel {
  which?: string;
}

/** The space between the columns of a listing. */
const GAP = '     ';

export abstract class PhoneListControllerBase<M extends CommandModel> extends CommandController<M> {
  /** What one is called, and several. */
  protected abstract readonly noun: { readonly one: string; readonly many: string };

  /** The app whose entries these are, or `null` for every app's. */
  protected abstract appOn(line: HasLine): (Stuff & AetherHosted) | null;

  /** Who the listing says an entry is from: the app, or a message's sender. */
  protected abstract from(entry: Notice, line: HasLine): string;

  /** The words beside it: with the sender's name, where `from` names the app. */
  protected abstract words(entry: Notice): Mml;

  private lineFor(context: CommandContext): (Stuff & HasLine) | null {
    const giver = context.commandGiver;
    if (MixinApi.isHasLine(giver)) return giver;
    context.note({ kind: 'mixin-missing', mixin: 'HasLineMixin' });
    return null;
  }

  /** Print the list; what was printed, or `null` when it could not be read. */
  protected async list(context: CommandContext): Promise<Mml | null> {
    const line = this.lineFor(context);
    if (line === null) return null;
    const read = await line.notifications(this.appOn(line));
    if (!read.ok) {
      this.refuse(context, read);
      return null;
    }
    if (read.entries.length === 0) return this.say(context, Mml.compose`You have no ${this.noun.many}.`);
    const now = Date.now();
    const unread = read.entries.filter((e) => e.isUnread()).length;
    const heads = read.entries.map((e) => `${GrammarApi.cap(this.from(e, line))} · ${e.age(now)}`);
    const widest = heads.reduce((w, h) => (h.length > w.length ? h : w));
    const lines = read.entries.map((e, i) =>
      Mml.compose`${String(i + 1)} ${e.isUnread() ? '●' : ' '} ${heads[i]!.padEnd(widest.length)}${GAP}${this.words(e)}`.toString(),
    );
    const title = `${this.noun.many.charAt(0).toUpperCase()}${this.noun.many.slice(1)}`;
    return this.say(context, Mml.compose`\n${title} — ${String(unread)} unread\n${Mml.fromMarkup(lines.join('\n'))}\n`);
  }

  protected async read(which: string | undefined, context: CommandContext): Promise<void> {
    const line = this.lineFor(context);
    if (line === null) return;
    const word = (which ?? '').trim();
    const all = word === '' || GrammarApi.nameAmong(word, [{ value: 'all', keywords: ['all'], title: 'all' }]).kind === 'one';
    const answer = await line.readNotifications(all ? 'all' : word, this.appOn(line));
    if (!answer.ok) return this.refuse(context, answer);
    const { entry, marked } = answer;
    if (entry !== null) {
      const who = GrammarApi.cap(entry.getSender() ?? line.nameOf(entry.getApp() ?? ''));
      this.say(context, Mml.compose`${who}, ${entry.age(Date.now())} ago: ${entry.line()}`);
      return;
    }
    if (marked === 0) {
      this.say(context, Mml.compose`You have no unread ${this.noun.many}.`);
      return;
    }
    this.say(context, Mml.compose`You mark ${String(marked)} ${marked === 1 ? this.noun.one : this.noun.many} read.`);
  }

  private say(context: CommandContext, body: Mml): Mml {
    MessageApi.scene(context.commandGiver).topic('shell.result').tags([MessageApi.Tags.Privacy.Private]).toSelf(body).send();
    return body;
  }
}
