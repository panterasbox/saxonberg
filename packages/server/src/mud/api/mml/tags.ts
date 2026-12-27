/**
 * MML tag vocabulary — the closed set of tags the markup grammar
 * defines, and the classification rule that tells **markup** from a
 * **component candidate**.
 *
 * The wiki's render pipeline resolves unknown tags as path-resolved
 * component modules (`lib/wiki/components/<name>.ts`). That only works
 * if "unknown" is decidable, which is what this file makes it: a tag in
 * {@link KNOWN_TAGS} is markup and renders; a tag outside it whose name
 * is a safe identifier is a component candidate; anything else is
 * literal text an author typed by accident (`<3`, `<-- note`).
 *
 * The safe-charset rule matters for more than tidiness. A component
 * name becomes a **module path** (`/lib/wiki/components/<name>`), so an
 * unconstrained name is a path-traversal primitive. Restricting it to
 * `[a-z][a-z0-9-]*` means `../`, absolute paths and dotted segments are
 * unrepresentable before any resolver sees the string.
 *
 * Internal to the MML module; the public surface is `Mml.isKnownTag`
 * and `Mml.componentCandidate`.
 */

/**
 * Every tag the MML grammar itself defines. Three families:
 *
 *  - **inline emphasis** — the Discord-dialect chat subset
 *    (`strong`/`em`/`code`/`pre`/`blockquote`/`strike`).
 *  - **identity / affordance** — the viewer-aware reference tags the
 *    composer emits (`player`, `npc`, `thing`, `exit`, `link`,
 *    `mention`, …).
 *  - **long-form** — the article tags this build adds (`h1`–`h3`,
 *    `table`/`tr`/`th`/`td`, `spoiler`).
 *
 * A tag added here must also define a `flatten` entry — that pairing is
 * asserted by a test, so the two cannot drift.
 */
export const KNOWN_TAGS: ReadonlySet<string> = new Set([
  // Inline emphasis (chat subset).
  'strong',
  'em',
  'code',
  'pre',
  'blockquote',
  'strike',
  'list',
  'li',
  // Identity / affordance / vocabulary.
  //
  // ⚠ `actor` is deliberately absent, and its absence is the point: it
  // is an *authoring* face (`Mml.actor`), not a wire tag. It resolves to
  // `player` or `npc` at render time, so nothing downstream ever has to
  // know it existed. See `Mml.actor`.
  'player',
  'npc',
  'thing',
  'location',
  'exit',
  'direction',
  'speech',
  'msg',
  'chan',
  'mention',
  'link',
  // A reference that only OPENS (forums N2): `<ref kind to>label</ref>`.
  // Not `link` — a link carries the command its click runs; a ref carries
  // a target, and the client picks the read-only open verb by `kind`.
  'ref',
  'color',
  'detail',
  'sense',
  // Measured values. `quantity` is emitted by `Quantity.buildMarkup`
  // and carries the canonical numeric — see the non-inert note below.
  'quantity',
  // A real instant (front-page D4): `<when at="<epoch ms>" form="civic|entry">`,
  // its children the server's words in the fallback zone, which the client
  // re-renders in the reader's own. Not inert, for `quantity`'s reason: it is
  // a claim on the server's authority about when a deadline falls.
  'when',
  // Long-form (the wiki build).
  'h1',
  'h2',
  'h3',
  'table',
  'tr',
  'th',
  'td',
  'spoiler',
]);

/**
 * ⭐ **Presentation tags** — they style text and nothing else: no click,
 * no command, no identity claim, no module resolution. The literal set
 * the `rich` policy admits (a forum post; press releases and bill text
 * later).
 *
 * ⚠ Everything outside this set is excluded for a reason worth stating
 * once: `link` and `mention` are **affordances that act** (the client
 * renders a clickable that issues a command), and `player` / `npc` /
 * `thing` / `speech` / `msg` / `chan` are **identity claims** the
 * composer emits on the server's authority — a player who could
 * write `<speech>` could attribute words to somebody else. `player` is
 * the sharpest of those: it asserts a human is behind a figure, which
 * is precisely what a disguise is for hiding. `color` is
 * merely presentation and still excluded: staff and system styling are
 * recognizable by it, and forging that is impersonation by another
 * route. A `<mention>` or a reference in a stored body exists only
 * because the server's stamp wrote it (the `stamped` column below).
 *
 * ⚠ **`quantity` is excluded by the same reasoning, and it is the
 * sharpest case.** It is a *factual claim about the world on the
 * server's authority* — the canonical numeric an instrument produced,
 * how it was taken, and the range it is judged against. A player who
 * could write it literally could forge instrument data, which is worse
 * than misattributing words: the whole premise of this game is that
 * its numbers are real, so a forged reading discredits every honest
 * one beside it.
 */
export const PRESENTATION_TAGS: ReadonlySet<string> = new Set([
  // Inline emphasis (chat subset).
  'strong',
  'em',
  'code',
  'pre',
  'blockquote',
  'strike',
  'list',
  'li',
  // Long-form.
  'h1',
  'h2',
  'h3',
  'table',
  'tr',
  'th',
  'td',
  'spoiler',
]);

/**
 * How much markup a surface admits — one row per policy in
 * {@link TAG_POLICIES}.
 *
 *  - `none` — everything typed is escaped. `say`, `tell`, emotes,
 *    `broadcast`.
 *  - `spoiler` — `<spoiler>` and nothing else typed. A subject's chat,
 *    `dm`: chat is where a spoiler gets blurted, and a collapsible is
 *    the one piece of markup a conversation has any use for.
 *  - `rich` — the presentation set. Forum posts and press releases:
 *    long-form prose that stamps at write and renders per reader at read.
 *  - `all` — known markup plus component candidates. **Only for a
 *    surface that resolves and gates them at read** — the wiki.
 */
export type TagPolicy = 'none' | 'spoiler' | 'rich' | 'all';

/** One policy's row: what it admits, and from whom. */
export interface TagPolicyRow {
  /** Literal tags an author may type and have survive; `'any'` = known markup + component candidates. */
  literal: ReadonlySet<string> | 'any';
  /**
   * Tags only the server's write-time stamp puts in a stored body. Never
   * in `literal` for the same policy — a typed one is escaped, so the only
   * way one exists in a body is the stamp.
   */
  stamped: readonly string[];
  /** Components a read-time render resolves, per reader; `'any'` = every component. */
  embeds: ReadonlySet<string> | 'any';
  /** Whether a player's markdown `mud*:` link survives as a clickable (D2). */
  keepsMudLinks: boolean;
}

/**
 * ⭐ **The tag-policy table** — the one place a surface's markup rights
 * are written (forums build N1).
 */
export const TAG_POLICIES: Readonly<Record<TagPolicy, TagPolicyRow>> = {
  // `none` stamps a bill's provision line (owner, after W8/W9): references and mentions, nothing else.
  none: { literal: new Set(), stamped: ['mention', 'ref'], embeds: new Set(), keepsMudLinks: false },
  spoiler: { literal: new Set(['spoiler']), stamped: ['mention', 'ref'], embeds: new Set(), keepsMudLinks: false },
  rich: {
    literal: PRESENTATION_TAGS,
    // ⭐ `law` · `help` · `poll` are placed by `{{kind:target}}` on a line of
    // its own (owner, after W8/W9) — the stamp writes them; typed, they are text.
    stamped: ['mention', 'ref', 'law', 'help', 'poll'],
    embeds: new Set(['quote', 'help', 'law', 'poll']),
    keepsMudLinks: false,
  },
  all: { literal: 'any', stamped: [], embeds: 'any', keepsMudLinks: true },
};

/** Whether `policy` admits a literal `<tag>` written by an author. */
export function passthroughAllows(policy: TagPolicy, tag: string): boolean {
  const lower = tag.toLowerCase();
  const literal = TAG_POLICIES[policy].literal;
  if (literal === 'any') return isKnownTag(lower) || isComponentCandidate(lower);
  return literal.has(lower);
}

/** Whether a read-time render under `policy` resolves the component `tag`. */
export function embedsUnder(policy: TagPolicy, tag: string): boolean {
  const embeds = TAG_POLICIES[policy].embeds;
  return embeds === 'any' || embeds.has(tag.toLowerCase());
}

/**
 * Tags that carry no children by nature — serialised in self-closing
 * form so `serialize(parseTree(x))` reproduces the shape an author
 * wrote rather than expanding `<image key="k"/>` into an empty pair.
 */
export const VOID_TAGS: ReadonlySet<string> = new Set(['image']);

/**
 * The legal shape of a component tag name — and therefore of the module
 * basename it resolves to. Lowercase, starts with a letter, hyphens
 * allowed inside. No dots, no slashes, no underscores: the three
 * characters that would let a name escape its directory.
 */
const COMPONENT_NAME = /^[a-z][a-z0-9-]*$/;

/** Whether `tag` is part of the MML grammar (markup, not a component). */
export function isKnownTag(tag: string): boolean {
  return KNOWN_TAGS.has(tag.toLowerCase());
}

/**
 * Whether `tag` is an unknown-but-well-formed name the component
 * resolver may try to load. False for known markup (it renders) and
 * false for anything failing the charset rule (it stays literal text).
 */
export function isComponentCandidate(tag: string): boolean {
  const lower = tag.toLowerCase();
  if (KNOWN_TAGS.has(lower)) return false;
  return COMPONENT_NAME.test(lower);
}
