/**
 * WikiReadController — `wiki read <page>` and the fallthrough bare `wiki <page>`: render a page for the acting reader and open its card (over {@link WikiControllerBase}).
 */

import type { CommandContext } from '../../../../../api/command';
import { MessageApi } from '../../../../../api/message';
import { Mml } from '../../../../../api/mml';
import { ExecutionContextApi } from '../../../../../api/execution-context';
import { SpoilerLevels, type SpoilerLevel } from '../../../../../lib/wiki/render';
import { TOPIC, WikiControllerBase, type WikiModel } from './WikiControllerBase';

export default class WikiReadController extends WikiControllerBase {
  protected async run(model: WikiModel, context: CommandContext): Promise<void> {
    const ref = (model.page ?? '').trim();
    if (!ref) return this.fail(context, 'which page?', 'page-required');
    const registry = await this.registry();
    // ⭐ One read (cms D13): a mixin's name opens its page — written, or its
    // stub — the same read `help mixin.<Name>` makes.
    const appetite =
      model.spoiler !== undefined ? (SpoilerLevels.parse(model.spoiler) as SpoilerLevel) : undefined;
    const reading = await registry.readingOf(ref, appetite !== undefined ? { appetite } : {});
    if (!reading) {
      // A miss is an invitation, not an error: a wiki grows because
      // the reader who noticed the gap is the author who fills it.
      this.send(
        context,
        Mml.compose`\nNo page '${ref}'. Write it with \`wiki create ${ref}\`.\n`,
      );
      context.note({ kind: 'empty-result', field: 'page', query: ref });
      return;
    }
    const { page, frame, header } = reading;
    // ⭐ A page read is written content touched (standing plan D7): its path
    // in the wiki tree. A stub is nobody's writing, so it touches nothing.
    if (!page.isStub()) ExecutionContextApi.notePresence('text', page.getPath());
    const rendered = frame.body;
    // Card first, so `carded` states a fact rather than a promise.
    const opened = this.openReading(context, frame);
    this.sendCarded(
      context,
      Mml.fromMarkup(
        `\n${Mml.escape(header)}\n\n${rendered}\n`,
      ),
      opened,
    );
  }

  /**
   * The page read's prose — the twin of the card `pushPage` opens.
   *
   * ⚠ `carded` is the card's instance id and is passed only when the
   * card actually opened. Stamped unconditionally it is a promise, and
   * a suppressed frame whose card never appeared is a command that did
   * nothing at all.
   */
  private sendCarded(
    context: CommandContext,
    body: Mml,
    carded: string | null,
  ): void {
    const scene = MessageApi.scene(context.commandGiver).topic(TOPIC);
    if (carded) scene.meta({ carded });
    scene.toSelf(body).send();
  }
}
