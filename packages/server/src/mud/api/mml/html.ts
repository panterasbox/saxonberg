/**
 * MML → HTML, for a reader who runs no script (cms D17): the public wiki
 * page a link preview and an anonymous browser read.
 *
 * ⭐ **An allowlist, decided per tag.** {@link HTML_TAGS} names every tag
 * in `KNOWN_TAGS` and says what it becomes; a test holds the two sets
 * equal, so a tag the grammar gains fails that test loudly instead of
 * vanishing from public pages silently (cms Risk 7). A tag outside the
 * table (a component that did not resolve, `image`) is dropped to its
 * text.
 *
 * ⭐ **Nothing an author wrote reaches the page as markup.** Every text
 * node is escaped; no attribute an author wrote is copied, except a
 * link's `href` (checked below) and a heading's anchor (its charset
 * checked). Identity tags (`player`, `thing`, `speech`, …) and `color`
 * become their text: their meaning is the game client's, and a color
 * value is an author's string.
 *
 * ⚠ The page body is already rendered for the guest floor before it gets
 * here — the reveal gate deleted what is above level 0. This file
 * filters nothing by level; a surviving `<spoiler>` is level-0 content
 * and renders as its children.
 *
 * Links, by what the `href` says:
 *   - `https:` — an outside page: a live anchor, opened in a new tab,
 *     ` ↗` appended unless the label already ends in one (the client's
 *     rule, cms W5b);
 *   - a path under `/wiki/` — another public page on this site;
 *   - anything else (`mudcmd:`, `mudref:`, `javascript:`, …) — its text.
 *
 * Internal to the MML module; the public surface is `Mml.toHtml`.
 */

import { parseToTree, type MmlNode } from './tree';

/** What a tag becomes: an element (no attributes but those set here), its children alone, or a link. */
type HtmlRule =
  | { kind: 'element'; name: string }
  | { kind: 'children' }
  | { kind: 'link' }
  | { kind: 'list' }
  | { kind: 'heading'; name: string };

/**
 * ⭐ Every MML tag's rendering. Keyed by exactly `KNOWN_TAGS` (a test
 * asserts it).
 */
export const HTML_TAGS: Readonly<Record<string, HtmlRule>> = {
  strong: { kind: 'element', name: 'strong' },
  em: { kind: 'element', name: 'em' },
  code: { kind: 'element', name: 'code' },
  pre: { kind: 'element', name: 'pre' },
  blockquote: { kind: 'element', name: 'blockquote' },
  strike: { kind: 'element', name: 's' },
  list: { kind: 'list' },
  li: { kind: 'element', name: 'li' },
  // Identity and vocabulary: the game client's meaning; here, their words.
  player: { kind: 'children' },
  npc: { kind: 'children' },
  thing: { kind: 'children' },
  location: { kind: 'children' },
  exit: { kind: 'children' },
  direction: { kind: 'children' },
  speech: { kind: 'children' },
  msg: { kind: 'children' },
  chan: { kind: 'children' },
  mention: { kind: 'children' },
  // A stamped reference (forums D6) opens a target with a game verb; a
  // public page has no game, so it shows its label.
  ref: { kind: 'children' },
  link: { kind: 'link' },
  color: { kind: 'children' },
  detail: { kind: 'children' },
  sense: { kind: 'children' },
  quantity: { kind: 'children' },
  when: { kind: 'children' },
  // Long-form. The page's own title is the frame's `<h1>`, so an
  // article's headings sit one rung below it.
  h1: { kind: 'heading', name: 'h2' },
  h2: { kind: 'heading', name: 'h3' },
  h3: { kind: 'heading', name: 'h4' },
  table: { kind: 'element', name: 'table' },
  tr: { kind: 'element', name: 'tr' },
  th: { kind: 'element', name: 'th' },
  td: { kind: 'element', name: 'td' },
  spoiler: { kind: 'children' },
};

/** A same-site page link: a path under `/wiki/`, with an optional anchor. */
const WIKI_HREF = /^\/wiki\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9:._-]*(#[a-z0-9-]+)?$/;
/** A heading anchor an author minted (`{#anchor}`). */
const ANCHOR = /^[a-z0-9][a-z0-9-]*$/;
/** The mark an outside link carries (the client's, cms W5b). */
const OUTSIDE = ' ↗';

/** Escape text for an HTML text node or a double-quoted attribute. */
export function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** Render an MML body as HTML through {@link HTML_TAGS}. */
export function toHtml(body: string): string {
  return renderNodes(parseToTree(body));
}

function renderNodes(nodes: readonly MmlNode[]): string {
  return nodes.map(renderNode).join('');
}

function renderNode(node: MmlNode): string {
  if (node.kind === 'text') return escapeHtml(node.text);
  const rule = Object.prototype.hasOwnProperty.call(HTML_TAGS, node.tag) ? HTML_TAGS[node.tag] : undefined;
  const inner = renderNodes(node.children);
  if (rule === undefined || rule.kind === 'children') return inner;
  switch (rule.kind) {
    case 'element':
      return `<${rule.name}>${inner}</${rule.name}>`;
    case 'list': {
      const name = node.attrs.ordered === 'true' ? 'ol' : 'ul';
      return `<${name}>${inner}</${name}>`;
    }
    case 'heading': {
      const anchor = node.attrs.anchor ?? '';
      const id = ANCHOR.test(anchor) ? ` id="${anchor}"` : '';
      return `<${rule.name}${id}>${inner}</${rule.name}>`;
    }
    case 'link':
      return renderLink(node.attrs.href ?? '', node.children, inner);
  }
}

/** A link by what its `href` says — see the file header. */
function renderLink(href: string, children: readonly MmlNode[], inner: string): string {
  if (WIKI_HREF.test(href)) return `<a href="${escapeHtml(href)}">${inner}</a>`;
  const outside = outsideHref(href);
  if (outside === null) return inner;
  const mark = labelText(children).trimEnd().endsWith('↗') ? '' : escapeHtml(OUTSIDE);
  return `<a href="${escapeHtml(outside)}" target="_blank" rel="noopener noreferrer">${inner}${mark}</a>`;
}

/** The normalized address of an `https:` link, or null for anything else. */
function outsideHref(href: string): string | null {
  if (!href.startsWith('https://')) return null;
  try {
    const url = new URL(href);
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    // @quiet not an address: the label stays as text, which is the answer
    return null;
  }
}

/** A node list's plain words. */
function labelText(nodes: readonly MmlNode[]): string {
  return nodes.map((n) => (n.kind === 'text' ? n.text : labelText(n.children))).join('');
}
