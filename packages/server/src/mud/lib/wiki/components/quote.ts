/**
 * `<quote entry author at>…</quote>` — a forum post quoting another, as it
 * stood (forums N5, `forum reply --quote`).
 *
 * The stamp never writes this tag: the forum logic does, at the write,
 * freezing the quoted entry's stamped body inside it with whose words
 * (`author`, a caption — P31) and which version (`at`). An edit to the
 * quoted post later leaves the quote as it was; the quote is the reply's
 * words about that version.
 *
 * ⭐ **It never shows sealed text.** At read it asks the quoted entry's
 * owner whether it still stands (`ForumsApi.entryStanding`): a post its
 * author retracted, or a moderator removed, reads as such inside every
 * quote of it — the frozen words are not shown again. An entry that is
 * gone (none by that id) still shows what was quoted: it was readable to
 * everyone reading the reply when it was quoted.
 *
 * ⚠ A post's tag only: typed `<quote>` is escaped under `rich` (it is not
 * in the presentation set), and in a wiki article — where an author may
 * type any component — it renders as an error, because there nothing
 * proves the words are the post's.
 */

import { ForumsApi } from '../../../api/forums';
import type { MmlNode } from '../../../api/mml';
import type { ComponentContext } from '../render';

export const component = class ForumQuote {
  static label = 'quote';

  static async render(
    props: Readonly<Record<string, string>>,
    children: readonly MmlNode[],
    ctx: ComponentContext,
  ): Promise<readonly MmlNode[]> {
    if (ctx.pageId !== undefined && ctx.pageId !== '') {
      return [inlineError('<quote> is for forum posts')];
    }
    const author = (props.author ?? '').trim();
    const standing = await ForumsApi.entryStanding((props.entry ?? '').trim());
    const words: MmlNode[] =
      standing === 'retracted'
        ? [em('retracted by its author')]
        : standing === 'removed'
          ? [em('removed by a moderator')]
          : [...children];
    return [
      {
        kind: 'tag',
        tag: 'blockquote',
        attrs: {},
        children: [
          ...(author !== ''
            ? [
                { kind: 'tag', tag: 'strong', attrs: {}, children: [{ kind: 'text', text: author }] } as MmlNode,
                { kind: 'text', text: '\n' } as MmlNode,
              ]
            : []),
          ...words,
        ],
      },
    ];
  }
};

function em(text: string): MmlNode {
  return { kind: 'tag', tag: 'em', attrs: {}, children: [{ kind: 'text', text }] };
}

/** The inline marker a component failure renders as. */
function inlineError(detail: string): MmlNode {
  return {
    kind: 'tag',
    tag: 'code',
    attrs: {},
    children: [{ kind: 'text', text: `[wiki: ${detail}]` }],
  };
}
