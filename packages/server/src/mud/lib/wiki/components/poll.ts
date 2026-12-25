/**
 * `<poll path>` — a poll, shown where a post or a press release placed it
 * (forums, owner after W8/W9: `{{poll:<path>}}` on a line of its own).
 *
 * The stamp writes this tag; typed, it is text under `rich`. It shows the
 * poll as it stands now: its question, then its tally — to everyone who may
 * read the poll (an open jury's tally stays hidden, as everywhere: its
 * answers are listed instead) — and, to a reader who may vote in it now, a
 * vote button per answer, labelled with the answer. ⭐ A button is a link
 * that sends the existing `poll vote <n> <answer> --in <parent>` (bus
 * primacy): the embed casts nothing itself, and the vote is refused or
 * taken exactly as typed.
 *
 * ⭐ It never shows a poll to a reader who may not read it. The component
 * receives no reader (criterion 54): `VoteApi.embed` answers for whoever the
 * render is for (`WikiApi.renderStamped` runs the embeds as the reader),
 * with the vote substrate's own read and vote checks. Null renders *not
 * available to you* — the same words whether or not the poll exists.
 */

import { VoteApi } from '../../../api/vote';
import type { MmlNode } from '../../../api/mml';
import type { ComponentContext } from '../render';

export const component = class WikiPoll {
  static label = 'poll';

  static async render(
    props: Readonly<Record<string, string>>,
    _children: readonly MmlNode[],
    _ctx: ComponentContext,
  ): Promise<readonly MmlNode[]> {
    const path = (props.path ?? '').trim();
    if (!path) return [inlineError('<poll> needs a path')];
    const poll = await VoteApi.embed(path);
    if (poll === null) {
      return [{ kind: 'tag', tag: 'em', attrs: {}, children: [{ kind: 'text', text: 'not available to you' }] }];
    }
    const children: MmlNode[] = [
      { kind: 'tag', tag: 'strong', attrs: {}, children: [{ kind: 'text', text: poll.row.question }] },
      { kind: 'text', text: '\n' },
      { kind: 'text', text: poll.row.tally ?? poll.row.choices },
    ];
    if (poll.votable) {
      children.push({ kind: 'text', text: '\n' });
      poll.answers.forEach((answer, i) => {
        if (i > 0) children.push({ kind: 'text', text: ' · ' });
        children.push({
          kind: 'tag',
          tag: 'link',
          attrs: { href: `mudcmd:${encodeURIComponent(`poll vote ${poll.row.poll} ${i + 1} --in ${poll.parent}`)}` },
          children: [{ kind: 'text', text: answer }],
        });
      });
    }
    return [{ kind: 'tag', tag: 'blockquote', attrs: {}, children }];
  }
};

/** The inline marker a component failure renders as. */
function inlineError(detail: string): MmlNode {
  return {
    kind: 'tag',
    tag: 'code',
    attrs: {},
    children: [{ kind: 'text', text: `[wiki: ${detail}]` }],
  };
}
