/**
 * `<law path provision>` — a law's provision, quoted where a post or a press
 * release placed it (forums, owner after W8/W9: `{{law:votes-act/4.2}}` on a
 * line of its own).
 *
 * The stamp writes this tag; typed, it is text under `rich`. It reads the
 * law as it stands NOW — an amendment shows in every post that quotes it,
 * which is what citing a law means (a quote of a post is frozen instead).
 *
 * ⭐ It never shows a law to a reader who may not read it. The component
 * receives no reader (criterion 54): it asks the document store, whose read
 * rule answers for whoever the render is for (`WikiApi.renderStamped` runs
 * the embeds as the reader). Refused, it renders *not available to you* —
 * never the law's title or text, and the same words whether or not it is
 * there. Read-only: nothing in it acts.
 */

import { DocumentApi } from '../../../api/document';
import type { MmlNode } from '../../../api/mml';
import { Refusal } from '../../errors';
import type { ComponentContext } from '../render';

export const component = class WikiLaw {
  static label = 'law';

  static async render(
    props: Readonly<Record<string, string>>,
    _children: readonly MmlNode[],
    _ctx: ComponentContext,
  ): Promise<readonly MmlNode[]> {
    const path = (props.path ?? '').trim();
    const id = (props.provision ?? '').trim();
    if (!path || !id) return [inlineError('<law> needs a path and a provision')];
    let data: Record<string, unknown> | null;
    try {
      const doc = await DocumentApi.read(path);
      data = doc !== null && doc.getKind() === 'law' ? doc.getData() : null;
    } catch (err) {
      // @quiet a law the reader may not read is not available to them — its words are never shown
      if (err instanceof Refusal) return [notAvailable()];
      throw err;
    }
    const text = data === null ? null : provisionText(data, id);
    // A law or provision gone since it was placed (a repeal that removed it, a draft deleted).
    if (data === null || text === null) return [inlineError(`no provision ${id} at ${path}`)];
    const title = typeof data.title === 'string' && data.title.trim() !== '' ? data.title.trim() : path;
    return [
      {
        kind: 'tag',
        tag: 'blockquote',
        attrs: {},
        children: [
          { kind: 'tag', tag: 'strong', attrs: {}, children: [{ kind: 'text', text: `${title} ${id}` }] },
          { kind: 'text', text: '\n' },
          { kind: 'text', text },
        ],
      },
    ];
  }
};

/** A provision's text by its id, or null when the law has none by that id. */
function provisionText(data: Record<string, unknown>, id: string): string | null {
  const articles = Array.isArray(data.articles) ? (data.articles as unknown[]) : [];
  for (const article of articles) {
    const provisions = (article as { provisions?: unknown } | null)?.provisions;
    if (!Array.isArray(provisions)) continue;
    for (const raw of provisions as unknown[]) {
      const p = (raw ?? {}) as Record<string, unknown>;
      if (String(p.id ?? '') === id) return typeof p.text === 'string' ? p.text.trim() : '';
    }
  }
  return null;
}

/** What a reader who may not read the target sees (owner, after W8/W9). */
function notAvailable(): MmlNode {
  return { kind: 'tag', tag: 'em', attrs: {}, children: [{ kind: 'text', text: 'not available to you' }] };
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
