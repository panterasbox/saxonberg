/**
 * `<help id="…">` — transclude a help topic: a verb's, or a mixin's
 * **reference block**.
 *
 * ```
 * <help id="command.plant"/>
 * <help id="mixin.Container"/>
 * ```
 *
 * It reads the harvested help catalogue at render time, so a page that
 * transcludes a topic is never stale — editing the verb's YAML, or the
 * mixin's TSDoc, updates every article quoting it, with no edit to any
 * article.
 *
 * ## The division of labour with the wiki
 *
 * Help tells you **what a verb does** and **what a capability confers**;
 * the wiki tells you what a thing IS and why you would want to. A guide
 * page walking somebody through farming should not *restate* `plant`'s
 * syntax — that is the cite-never-restate rule the college slate applies
 * to courses, applied one layer down. It transcludes it.
 *
 * ## ⭐ The reference block (cms W4)
 *
 * For a `mixin.<Name>` id, top to bottom and all from the one topic and its
 * relations: the summary and the conferred methods with their signatures
 * (the topic's body), then the value classes those methods use (each a
 * `help type.<N>` link), the mixins it composes with (each a link to that
 * mixin's wiki page) and the Apis that use it. The three relation lines
 * carry the relation words help already prints (`requires`, `composes`,
 * `consumed-by`). Any other id renders the topic's title and body.
 *
 * ## ⭐ It reads a source and still cannot leak
 *
 * `HelpApi` is ungated reference data — the same body any player gets
 * from typing `help plant`. The component receives **no reader
 * identity**, so it could not filter by reader even if it wanted to; if a
 * help topic ever needs gating, that gate belongs on the topic (where
 * `help` itself would honour it), not here. Annotation-only means a
 * component author has nothing to get wrong.
 */

import { HelpApi } from '../../../api/help';
import { WikiApi } from '../../../api/wiki';
import { Mml, type MmlNode } from '../../../api/mml';
import type { HelpRelation, HelpTopic } from '@saxonberg/types';
import type { ComponentContext } from '../render';

export const component = class WikiHelp {
  static label = 'help';

  static render(
    props: Readonly<Record<string, string>>,
    _children: readonly MmlNode[],
    _ctx: ComponentContext,
  ): readonly MmlNode[] {
    const id = (props.id ?? '').trim();
    if (!id) {
      return [inlineError('<help> needs a topic')];
    }
    const topic = HelpApi.fullTopic(id);
    if (!topic) {
      // A topic that does not exist is an authoring error worth
      // surfacing: it usually means the verb or the mixin was renamed,
      // and the article now quotes nothing.
      return [inlineError(`no help for '${id}'`)];
    }
    return [
      {
        kind: 'tag',
        tag: 'blockquote',
        attrs: {},
        children: [
          {
            kind: 'tag',
            tag: 'strong',
            attrs: {},
            children: [{ kind: 'text', text: topic.title }],
          },
          { kind: 'text', text: '\n' },
          // The body is already MML (the catalogue escaped it once).
          ...Mml.parseTree(bodyAfterTitle(topic)),
          ...(topic.kind === 'mixin' ? referenceLines(topic) : []),
        ],
      },
    ];
  }
};

/**
 * The topic's body without its own first line when that line only repeats
 * the title (a mixin's body opens on its name) — the block names it once.
 */
function bodyAfterTitle(topic: HelpTopic): string {
  const firstBreak = topic.body.indexOf('\n');
  const first = firstBreak === -1 ? topic.body : topic.body.slice(0, firstBreak);
  if (first.trim() !== Mml.escape(topic.title)) return topic.body;
  return firstBreak === -1 ? '' : topic.body.slice(firstBreak + 1).replace(/^\n+/, '');
}

/** The value classes, the mixins it composes with, and the Apis that use it — each a link. */
function referenceLines(topic: HelpTopic): MmlNode[] {
  const out: MmlNode[] = [];
  const line = (word: string, rels: readonly HelpRelation[], href: (r: HelpRelation) => string | null): void => {
    if (rels.length === 0) return;
    const links: MmlNode[] = [];
    rels.forEach((r, i) => {
      if (i > 0) links.push({ kind: 'text', text: ', ' });
      const target = href(r);
      links.push(target === null ? { kind: 'text', text: r.targetTitle } : link(target, r.targetTitle));
    });
    out.push({ kind: 'text', text: `\n${word}: ` }, ...links);
  };
  const of = (kind: HelpRelation['kind']): HelpRelation[] => topic.relations.filter((r) => r.kind === kind);
  line('requires', of('requires'), (r) => `mudcmd:help ${r.targetId}`);
  line('composes', of('composes'), (r) => {
    const ref = WikiApi.pageForMixin(r.targetTitle);
    return ref === null ? null : `mudcmd:wiki ${ref}`;
  });
  line('consumed-by', of('consumed-by'), (r) => `mudcmd:help ${r.targetId}`);
  return out;
}

function link(href: string, label: string): MmlNode {
  return { kind: 'tag', tag: 'link', attrs: { href }, children: [{ kind: 'text', text: label }] };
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
