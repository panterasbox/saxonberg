/**
 * CmsController — `cms [<path>]`, the CMS's front door.
 *
 * ⭐⭐ **The verb opens a CARD and nothing else.** The CMS's body is a
 * `client`-source card: the explorer, the search and the reader all speak
 * the `/api/cms/*` REST routes, which is where what a person may SEE and
 * WRITE is actually decided. The controller asks `CmsApi.locate` whether
 * the acting character may open it and where (cms D1, D3), and renders the
 * answer: refused → the reason's row words it; one tree holds the path →
 * the card opens on it, selected; several → on a search for it; no path →
 * at its three roots.
 *
 * ⚠ The card is pinned by default and declares `noProse`. An editor that
 * aged out of a relevance window mid-edit would be a data-loss bug wearing
 * a lifetime rule; and a `terminal`-only `shell.result` must not take the
 * editor away, which is what the declaration prevents.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../api/command';
import { MessageApi } from '../../../../api/message';
import { CardApi } from '../../../../api/card';
import { CmsApi } from '../../../../api/cms';
import { Mml } from '../../../../api/mml';
import type { CardPayload } from '@saxonberg/types';

interface CmsModel extends CommandModel {
  path?: string;
}

export default class CmsController extends CommandController<CmsModel> {
  async execute(model: CmsModel, context: CommandContext): Promise<void> {
    const path = typeof model.path === 'string' && model.path !== '' ? model.path : undefined;
    const located = await CmsApi.locate(path);
    if (!located.ok) return this.refuse(context, located);
    const [only, ...more] = located.nodes;
    // ⭐ The card's one key, whatever the path: it is a singleton, so a
    // second `cms` touches the open one with its new target (or none).
    const target: CardPayload | undefined =
      only === undefined
        ? undefined
        : more.length === 0
          ? { kind: 'cmsTarget', open: only }
          : { kind: 'cmsTarget', search: path };
    const opened = CardApi.open(context, 'cms', {
      key: 'cms',
      ...(target ? { payload: target } : {}),
    });
    if (opened === null) {
      MessageApi.scene(context.commandGiver)
        .topic('shell.result')
        .toSelf(Mml.fromMarkup('\nthe editor needs a connection to open in\n'))
        .send();
      context.note({
        kind: 'controller-rejected',
        reason: 'no-interactive',
        detail: 'cms is a card, and a card belongs to a connection',
      });
      return;
    }
    /*
     * ⚠ No `carded` marker on this line: the card carries no prose to
     * be the duplicate OF, so the confirmation is the only rendering
     * there is and `shell.result: card` must not suppress it.
     */
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.fromMarkup('\ncontent editor open\n'))
      .send();
  }
}
