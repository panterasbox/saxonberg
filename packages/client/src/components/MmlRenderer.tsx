/**
 * MmlRenderer — MML tree → clickable React nodes.
 *
 * Replaces the prior flat-regex parser with the nested-aware tree
 * parser in `lib/mml/parseMml.ts`. Every clickable element wraps
 * its recursively-rendered children in a `ClickableSpan`; the
 * stylesheet engine paints non-clickable tags with treatment from
 * the resolved theme + user overlay (see `lib/style/`).
 *
 * Click model preserved:
 *  - `<exit dir="X">label</exit>` → `go X` on click.
 *  - `<detail key="X">label</detail>` → `look X` on click.
 *  - Identity tags (`<item>`, `<name>`, `<location>`, `<object>`,
 *    `<player>`, `<npc>`) with `stuff-id` → registry lookup, then
 *    `look <primaryKeyword>` (hit) or `look <label>` (miss).
 *  - `<link href="…">label</link>` → scheme-routed by `commandFor`:
 *    `mudcmd:` / `mudref:` go through the command bus; `https:` is a
 *    live anchor opening a new tab, marked ↗; `mudq:` and every other
 *    scheme are inert (rendered as `InertLinkSpan`, no click handler).
 *  - `<mention stuff-id="X">label</mention>` → no click; renderer
 *    consults the stylesheet's `mention.match` vs `mention.other`
 *    treatment based on whether `X` matches the viewer's stuffId.
 */

import React from 'react';
import styled from 'styled-components';
import { useStore } from '../store';
import { escapeTarget } from './cards/clickTarget';
import { parseMml, type MmlNode } from '../lib/mml/parseMml';
import { FACE_STACKS } from '../styles/faces';
import { tokens } from './ui';
import { useSpoilerOpen } from './doc/blocks';
import { Tip } from './tooltip/Tip';
import type { TipSpec } from './tooltip/useTip';
import { personTip, thingTip, termTip } from '../services/tooltipSource';
import { commandDoc, detailDoc, wayDoc } from './doc/docs';
import type { TooltipDoc, WhenForm } from '@saxonberg/types';
import { formatWhen } from '../lib/stream/showTime';
import { Illustration } from './doc/Illustration';

/**
 * Friendly color names → palette tokens, so authored prose can write
 * the natural word (`<color value="purple">`) and still resolve through
 * the theme palette (kept legible under any theme). Palette tokens pass
 * through unchanged.
 */
export const COLOR_ALIASES: Record<string, string> = {
  purple: 'violet',
  blue: 'sky',
  red: 'rose',
  grey: 'slate',
  gray: 'slate',
  green: 'emerald',
  gold: 'amber',
  yellow: 'amber',
  // ⭐⭐ The DYE vocabulary. `Colour.nearestTag()` names a dyed thing
  // from a continuous subtractive space, so it emits words no UI
  // palette was ever going to contain — 'russet', 'oatmeal', 'woad
  // blue'. Every one of them has to land here, because an unlisted
  // token falls through to `neutral` SILENTLY: a whole textile economy
  // would have rendered grey and nothing would have said so.
  //
  // ⚠ Many-to-one on purpose. The theme palette is eight tints, 1:1
  // with the ground's `tint-*` tier so a theme swap is one edit, and
  // collapsing a dozen dye words onto it costs nothing — the PROSE
  // already said "a deep green". The tint is emphasis, never the
  // channel.
  white: 'neutral',
  cream: 'neutral',
  oatmeal: 'neutral',
  fawn: 'amber',
  black: 'neutral',
  'pale blue': 'sky',
  sage: 'emerald',
  straw: 'amber',
  'dusty rose': 'rose',
  brown: 'amber',
  russet: 'amber',
  maroon: 'rose',
  pink: 'rose',
  orange: 'amber',
  olive: 'emerald',
  indigo: 'violet',
  violet: 'violet',
  teal: 'teal',
};

/**
 * Map a server palette token or friendly color name (`amber`, `rose`,
 * `purple`, …) to a concrete theme color, falling back to `neutral` for
 * an unknown token. The same `tokens.palette` map the `NotificationQueue`
 * toast uses, so a `<name color="amber">` room occupant and its presence
 * banner tint identically. Returns `undefined` for an absent attr (no
 * tint).
 */
function paletteFor(token: string | undefined): string | undefined {
  if (!token) return undefined;
  const resolved = COLOR_ALIASES[token] ?? token;
  return tokens.palette[resolved] ?? tokens.palette.neutral!;
}

interface MmlRendererProps {
  text: string;
  onCommandClick: (command: string) => void;
  /**
   * Hover handler. Called with the previewed command on mouse-enter,
   * `null` on mouse-leave. The parent shows the command in the input
   * field before the user commits — the educational lever for the
   * click → typed-command translation.
   */
  onCommandPreview: (command: string | null) => void;
  /**
   * Viewer's own stuffId. Used by `<mention>` to apply
   * self-vs-other treatment. Optional because some render contexts
   * (system messages composed at boot, fixtures) have no viewer
   * attached yet — in that case mentions render with the other
   * treatment.
   */
  viewerStuffId?: string;
  /**
   * ⭐ Viewer's own identity path (forums W3). A stamped
   * `<mention who="…">` (a chat line, a post) names a PERSON, not a body
   * here — it lights as your own name when `who` is this.
   */
  viewerIdentityPath?: string;
  /**
   * ⭐ Rendering inside a document (a tooltip's prose). Links draw the
   * tooltip grammar — a term dotted, a thing underlined, a command boxed —
   * which the scrollback does not (tooltips D8).
   */
  inDoc?: boolean;
  /**
   * ⭐ Render as an ARTICLE (forums W12 — a post, a comment): the body's
   * paragraphs are paragraphs, a `<list>` is a real bulleted or numbered
   * list, and quotes, code, headings and tables stand as blocks with room
   * around them. The chat line's inline flow (lists as `- ` lines, one
   * pre-wrapped run) is the default and stays what every log template
   * reads.
   */
  article?: boolean;
}

/**
 * Decide what command a clickable tag's click should dispatch. Returns
 * `null` for tags with no actionable click (most rendering tags) and
 * for the v1-inert `mudq:` link scheme.
 *
 * Exported for testing — the renderer-internal switch lives in
 * `renderTag` below; this is the click-route table.
 */
export function commandFor(node: Extract<MmlNode, { kind: 'tag' }>): string | null {
  if (node.tag === 'exit') {
    const dir = node.attrs.dir ?? labelOf(node);
    return `go ${dir}`;
  }
  if (node.tag === 'detail') {
    const key = node.attrs.key ?? labelOf(node);
    return `look ${escapeTarget(key)}`;
  }
  if (node.tag === 'link') {
    return commandForLink(node.attrs.href ?? '');
  }
  if (
    node.tag === 'thing' ||
    node.tag === 'location' ||
    node.tag === 'player' ||
    node.tag === 'npc'
  ) {
    const stuffId = node.attrs['stuff-id'];
    const label = labelOf(node);
    if (stuffId) {
      const meta = useStore.getState().stuffRegistry.get(stuffId);
      const keyword = meta?.primaryKeyword;
      if (keyword) return `look ${escapeTarget(keyword)}`;
    }
    return `look ${escapeTarget(label)}`;
  }
  return null;
}

/**
 * Map a `<link href>` to the command its click should dispatch. The
 * three custom URI schemes are scheme-routed; `mudq:` returns `null`
 * (inert in v1 — the namespace is reserved but click semantics are
 * not yet decided); any other scheme also returns null (the markdown
 * parser should have stripped them, but tolerate gracefully here).
 */
function commandForLink(href: string): string | null {
  if (href.startsWith('mudcmd:')) {
    return decodeURIComponent(href.slice('mudcmd:'.length));
  }
  if (href.startsWith('mudref:')) {
    const id = href.slice('mudref:'.length);
    const meta = useStore.getState().stuffRegistry.get(id);
    const keyword = meta?.primaryKeyword;
    return keyword ? `look ${escapeTarget(keyword)}` : `look #${id}`;
  }
  // mudq: — inert; any other scheme — inert (renderer paints styled
  // text with no click handler).
  return null;
}

/**
 * ⭐ **The open table** (forums D6): a `<ref kind to>` opens its target with
 * a FIXED read-only verb chosen here, by kind — the author chose only the
 * target, which the server stamped. No `ref` ever reaches `commandForLink`,
 * so no reference can run a command its author wrote. A law opens as the
 * Govern screen opens one: its subject's board. A kind not in this table
 * renders as inert text. `web` is not here: it opens a tab, never a command.
 */
const REF_OPENERS: Readonly<Record<string, (to: string) => string>> = {
  // `wiki read`, never bare `wiki <page>`: a page named `history` is a page.
  wiki: (to) => `wiki read ${to}`,
  help: (to) => `help ${to}`,
  board: (to) => `forum read ${to}`,
  law: (to) => `forum read ${to}`,
  // Owner, after W2: a bill opens in the Compact's legislature; a thread
  // or a post opens the thread it is in.
  bill: (to) => `bill ${to}`,
  thread: (to) => `forum read ${to}`,
  post: (to) => `forum read ${to}`,
};

/**
 * A target the open verb may carry: one word of names, paths and handles.
 * The wiki's `all` policy lets an author TYPE a `<ref>`, so the client
 * re-checks what the server would have stamped — no space, no quote, no
 * second command smuggled into the line, and ⭐ no leading `-`: a target is
 * never read as an option (the forums /finalize audit).
 */
const REF_TARGET = /^[A-Za-z0-9_./:][A-Za-z0-9_./:-]*$/;

/**
 * ⚠ The words an opener's verb takes as a SUBCOMMAND (its view's
 * `subcommands:`) — a target that is one would run that act, not open a
 * page, so it is inert. Only for an opener whose verb reads its bare
 * argument (`help <topic>`, `bill <which>`); the others name their read.
 */
const REF_RESERVED: Readonly<Record<string, ReadonlySet<string>>> = {
  help: new Set(['verb', 'api', 'search']),
  bill: new Set([
    'draft', 'file', 'second', 'support', 'oppose', 'drop', 'recuse',
    'delegate', 'delegates', 'amend', 'sign', 'veto',
  ]),
};

/** The command a reference's click sends, or `null` (inert): an unknown kind, or a target that is not one word. */
export function commandForRef(kind: string, to: string): string | null {
  const open = REF_OPENERS[kind];
  if (open === undefined || !REF_TARGET.test(to)) return null;
  if (REF_RESERVED[kind]?.has(to.toLowerCase())) return null;
  return open(to);
}

/**
 * Opens a reference on the screen instead of sending its command — `true`
 * when it did. A mode provides one (Chat: a board, law, thread or post opens
 * in Post mode); the default opens nothing and the click sends its command.
 */
export type RefOpener = (kind: string, to: string) => boolean;

export const RefOpenerContext = React.createContext<RefOpener>(() => false);

/** The mark a pinned line carries (forums D19) — the forum's own pin. */
export const PIN_MARK = '📌 ';

/** A player's identity path (`<mention who>`), its playerId captured. */
const PLAYER_IDENTITY = /^\/platform\/agent\/Avatar\/([A-Za-z0-9_-]+)$/;

/**
 * The command a mention's click sends (forums G5): a player's public card,
 * `score @<id>` — MQL's anchor for one player anywhere. A mention of anyone
 * else (an NPC) is not a player's card, and renders as it always did.
 */
export function commandForMention(who: string): string | null {
  const m = PLAYER_IDENTITY.exec(who);
  return m === null ? null : `score @${m[1]}`;
}

/** A mention's own words, without its `@` — the person tooltip's heading when you know no other name. */
function mentionWords(nodes: readonly MmlNode[]): string {
  const flat = (ns: readonly MmlNode[]): string => ns.map((n) => (n.kind === 'text' ? n.text : flat(n.children))).join('');
  return flat(nodes).replace(/^@/, '');
}

/** A `web` reference's address and domain — `http:`/`https:` only, re-checked here; else `null`. */
export function webTarget(to: string): { href: string; domain: string } | null {
  try {
    const url = new URL(to);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return { href: url.href, domain: url.hostname.replace(/^www\./, '') };
  } catch {
    // @quiet not silent: a target that is not a URL renders inert
    return null;
  }
}

/**
 * ⭐ The address an `https:` link opens, normalized — or null for every
 * other scheme (`http:`, `javascript:`, `data:`, …), which stays inert.
 */
function webHref(href: string): string | null {
  if (!/^https:/i.test(href.trim())) return null;
  try {
    const url = new URL(href.trim());
    return url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/**
 * The visible-text content of a tag node (recursive). Used as the
 * click-routing label fallback when no canonical attribute is
 * available (e.g., `<item>sword</item>` with no `stuff-id`).
 */
function labelOf(node: MmlNode): string {
  if (node.kind === 'text') return node.text;
  return node.children.map(labelOf).join('');
}

/*
 * ⚠ A link at REST takes the lift step, not the base accent. The base
 * verdigris passed contrast (5.25 on the ink surface) and still read as
 * the dimmest word in its sentence — darker than the prose around it, so
 * the things you can click were the things you could not see. The lift
 * step is the palette's higher-contrast one in every theme (lighter on
 * ink, darker on marble); hover goes to full text.
 */
/**
 * ⭐ The tooltip a clickable tag carries (tooltips W5/W6): a thing, person
 * or place → its live describe; a term (a `help`/`wiki` link) → its
 * glossary tooltip; a way, a detail, a plain command → what a click runs.
 * The click is unchanged — the tooltip only informs.
 */
function tipFor(node: Extract<MmlNode, { kind: 'tag' }>, cmd: string): TipSpec | TooltipDoc {
  const stuffId = node.attrs['stuff-id'];
  if (stuffId && ['thing', 'location', 'player', 'npc'].includes(node.tag)) {
    return thingTip(stuffId, cmd);
  }
  if (node.tag === 'exit') return wayDoc(node.attrs.dir ?? labelOf(node), cmd);
  if (node.tag === 'detail') return detailDoc(node.attrs.key ?? labelOf(node), cmd);
  if (node.tag === 'link') return termTip(cmd) ?? commandDoc(cmd);
  return commandDoc(cmd, labelOf(node));
}

/** Which of the tooltip grammar's three link kinds a tag is, inside a document. */
type Grammar = 'term' | 'thing' | 'command';
function grammarFor(node: Extract<MmlNode, { kind: 'tag' }>, cmd: string): Grammar {
  if (node.attrs['stuff-id']) return 'thing';
  return /^(help|wiki)\s/.test(cmd) ? 'term' : 'command';
}

const ClickableSpan = styled.span<{ $tint?: string; $grammar?: Grammar }>`
  color: ${(p) => p.$tint ?? tokens.color.accentHover};
  cursor: pointer;
  text-decoration: underline;
  text-decoration-style: dotted;
  text-underline-offset: 2px;

  &:hover {
    color: ${(p) => p.$tint ?? tokens.color.fg};
    text-decoration-style: solid;
  }

  /* :hover and :active share full text color; the solid underline on
     hover carries the state change. */
  &:active {
    color: ${(p) => p.$tint ?? tokens.color.fg};
  }

  /* ⭐ Inside a tooltip only (tooltips D8): a term dotted, a thing
     underlined, a command boxed. The scrollback keeps its own look. */
  ${(p) =>
    p.$grammar === 'term'
      ? `color: ${tokens.color.info}; text-decoration-style: dotted;`
      : p.$grammar === 'thing'
        ? `color: ${tokens.color.fgEmphasis}; text-decoration-style: solid;`
        : p.$grammar === 'command'
          ? `text-decoration: none; font-family: ${tokens.font.mono}; font-size: 0.9em; border: 1px solid ${tokens.color.border}; border-radius: ${tokens.radius.sm}; padding: 0 3px;`
          : ''}
`;

/**
 * Copy a command to the clipboard with a ghost-line "copied: …" flash.
 * The explicit "make it mine" path (paste into whichever bar you want) —
 * replaces shift-click-loads-a-bar, which has no honest target under
 * multiple bars. Bound to shift-click + the right-click on an affordance.
 */
function copyCommand(cmd: string): void {
  void navigator.clipboard?.writeText(cmd).catch(() => {});
  useStore.getState().flashGhost(`copied: ${cmd}`);
}

/**
 * Affordance primary-click: shift-click copies; a plain click runs the
 * command un-moded (preview equals send). Centralized so both clickable
 * sites share the gesture model.
 */
/**
 * ⭐ A link is reachable by keyboard without a tab stop each (tooltips D8):
 * `role="link"`, focusable by script (the scrollback's arrow keys move
 * among them — one tab stop for the whole transcript), and Enter runs it.
 * Focus opens its tooltip (`useTip`).
 */
function linkKeys(cmd: string, onCommandClick: (command: string) => void) {
  return {
    role: 'link',
    tabIndex: -1,
    'data-tip-link': '',
    onKeyDown: (e: React.KeyboardEvent) => {
      if (e.key !== 'Enter') return;
      e.preventDefault();
      onCommandClick(cmd);
    },
  } as const;
}

function handleAffordanceClick(
  e: React.MouseEvent,
  cmd: string,
  onCommandClick: (command: string) => void,
): void {
  if (e.shiftKey) {
    e.preventDefault();
    copyCommand(cmd);
    return;
  }
  onCommandClick(cmd);
}

/**
 * Non-clickable highlight wrapper for `<highlight color="…">` (the
 * `onMessage: full` message-restyle surface). Forward-compat: the server
 * restyle path isn't wired live yet, but render the color tint when the
 * attr is present so the surface lights up the moment it is.
 */
const HighlightSpan = styled.span<{ $tint?: string }>`
  color: ${(p) => p.$tint ?? 'inherit'};
`;

/**
 * Explicit color wrapper for `<color value="…">` — the literal-color
 * tag. Tints its content (and any clickable descendant, since a span's
 * own color wins over an ancestor ClickableSpan's). Unknown / absent
 * value falls through to inherited color.
 */
const ColorSpan = styled.span<{ $tint?: string }>`
  color: ${(p) => p.$tint ?? 'inherit'};
`;

/** A live web link — styled as a link, opened in a new tab. */
const WebLink = styled.a`
  color: ${tokens.color.accentHover};
  text-decoration: underline;
  text-underline-offset: 2px;

  &:hover {
    color: ${tokens.color.fg};
  }
`;

/**
 * Inert link affordance for `mudq:` URIs (and any other namespaced
 * link the v1 build can't route). Deliberately NOT styled like a
 * clickable link: no underline, no cursor change, no hover state.
 * A subtle accent color signals "this is a known link kind that
 * doesn't do anything yet" without misleading the reader into
 * clicking.
 */
const InertLinkSpan = styled.span`
  color: ${tokens.color.fgMuted};
  font-style: italic;
`;

/** A `web` reference's domain, shown after its link. */
const WebDomain = styled.span`
  color: ${tokens.color.fgMuted};
`;

/**
 * Speech body — rendered as plain text in quotes (the body itself
 * carries the `"..."` characters, and the framing "X says," precedes
 * it). No frame-level italic or bold: per-word `*italic*` and
 * `**bold**` are how emphasis lands inside speech, and frame-level
 * decoration would erase them.
 */
const SpeechSpan = styled.span``;

const StrongSpan = styled.span`
  font-weight: bold;
`;

const EmSpan = styled.span`
  font-style: italic;
`;

const CodeSpan = styled.span`
  font-family: ${FACE_STACKS.mono};
  background: ${tokens.color.surfaceAlt};
  padding: 0 3px;
  border-radius: ${tokens.radius.sm};
`;

const StrikeSpan = styled.span`
  text-decoration: line-through;
`;

const PreBlock = styled.pre`
  margin: 0;
  font-family: ${FACE_STACKS.mono};
  background: ${tokens.color.surfaceAlt};
  padding: 4px 6px;
  border-radius: ${tokens.radius.md};
  white-space: pre-wrap;
`;

const Blockquote = styled.blockquote`
  margin: 0;
  padding: 0 0 0 8px;
  border-left: 2px solid ${tokens.color.borderEmphasis};
  color: ${tokens.color.fgMuted};
`;

const ChanChip = styled.span`
  color: ${tokens.palette.amber};
  font-weight: 500;
`;

const MentionSpan = styled.span<{ $self: boolean }>`
  color: ${(p) => (p.$self ? tokens.color.fgEmphasis : tokens.palette.violet)};
  font-weight: ${(p) => (p.$self ? 600 : 400)};
  background: ${(p) => (p.$self ? tokens.color.accentWash : 'transparent')};
  padding: ${(p) => (p.$self ? '0 2px' : '0')};
  border-radius: ${(p) => (p.$self ? tokens.radius.sm : '0')};
`;

/* ── A post's article body (forums W12) ─────────────────────────── */

/**
 * ⭐ A post reads like a post: paragraphs with air between them, real
 * lists, quotes and code set apart as blocks — the space between blocks
 * is what tells a reader where one thought ends. Sized at the prose step
 * of the type ramp, at a reading measure.
 */
const ArticleBox = styled.div`
  font-size: 15px;
  line-height: 1.55;
  color: ${tokens.color.fg};
  max-width: 46rem;
  overflow-wrap: anywhere;
  /* Doubled (&&) so it outranks each block's own reset margin. */
  && > * {
    margin-top: 0;
    margin-bottom: 0;
  }
  && > * + * {
    margin-top: 0.75em;
  }
  && > p {
    white-space: pre-wrap;
  }
  /* A post's headings step up from its body (the wiki's step down inside a message column). */
  && > [data-heading="1"] {
    font-size: 1.45em;
    margin-top: 1em;
  }
  && > [data-heading="2"] {
    font-size: 1.25em;
    margin-top: 0.9em;
  }
  && > [data-heading="3"] {
    font-size: 1.1em;
    margin-top: 0.85em;
  }
  && > [data-heading]:first-child {
    margin-top: 0;
  }
  && blockquote {
    margin-left: 0;
    margin-right: 0;
    padding: 2px 0 2px 12px;
    border-left: 3px solid ${tokens.color.borderEmphasis};
    color: ${tokens.color.fgDim};
  }
  && blockquote > * + * {
    margin-top: 0.6em;
  }
  && blockquote > p {
    white-space: pre-wrap;
  }
  && > pre {
    padding: 8px 10px;
    font-size: 13px;
    line-height: 1.45;
    overflow-x: auto;
    white-space: pre;
  }
  & table {
    font-size: 14px;
  }
  & th,
  & td {
    padding: 4px 10px;
  }
`;

const ArticleP = styled.p`
  margin: 0;
`;

const ArticleUl = styled.ul`
  margin: 0;
  padding-left: 1.4em;
  & & {
    margin-top: 0.2em;
  }
  & > li + li {
    margin-top: 0.2em;
  }
`;

const ArticleOl = styled.ol`
  margin: 0;
  padding-left: 1.6em;
  & > li + li {
    margin-top: 0.2em;
  }
`;

/** Tags that stand as their own block in an article. */
const ARTICLE_BLOCKS: ReadonlySet<string> = new Set([
  'list', 'blockquote', 'pre', 'h1', 'h2', 'h3', 'table', 'image', 'law', 'help', 'poll', 'quote',
]);

/** Whether a fold holds paragraphs or blocks, rather than some words of a sentence. */
function isBlockSpoiler(node: MmlNode): boolean {
  return (
    node.kind === 'tag' &&
    node.tag === 'spoiler' &&
    (node.attrs.label !== undefined ||
      node.children.some((c) => (c.kind === 'tag' ? ARTICLE_BLOCKS.has(c.tag) : /\n[ \t]*\n/.test(c.text))))
  );
}

/** A run of nodes without the blank lines at its two ends. */
function trimEdges(nodes: readonly MmlNode[]): MmlNode[] {
  const out = [...nodes];
  const first = out[0];
  if (first?.kind === 'text') out[0] = { kind: 'text', text: first.text.replace(/^\s+/, '') };
  const lastIdx = out.length - 1;
  const last = out[lastIdx];
  if (last?.kind === 'text') out[lastIdx] = { kind: 'text', text: last.text.replace(/\s+$/, '') };
  return out.filter((n) => n.kind !== 'text' || n.text !== '');
}

/**
 * An article's top-level nodes as blocks: a block tag stands alone; the
 * inline runs between them split into paragraphs at every blank line.
 */
function articleBlocks(nodes: readonly MmlNode[]): Array<{ block: MmlNode } | { para: MmlNode[] }> {
  const out: Array<{ block: MmlNode } | { para: MmlNode[] }> = [];
  let para: MmlNode[] = [];
  const flush = (): void => {
    const trimmed = trimEdges(para);
    if (trimmed.length > 0) out.push({ para: trimmed });
    para = [];
  };
  for (const node of nodes) {
    if (node.kind === 'tag' && (ARTICLE_BLOCKS.has(node.tag) || isBlockSpoiler(node))) {
      flush();
      out.push({ block: node });
      continue;
    }
    if (node.kind === 'text' && /\n[ \t]*\n/.test(node.text)) {
      const parts = node.text.split(/\n[ \t]*\n+/);
      parts.forEach((part, i) => {
        if (i > 0) flush();
        if (part !== '') para.push({ kind: 'text', text: part });
      });
      continue;
    }
    para.push(node);
  }
  flush();
  return out;
}

/** An article's nodes rendered as its blocks — paragraphs and block tags. */
function renderArticleBlocks(nodes: readonly MmlNode[], ctx: RenderCtx): React.ReactNode[] {
  return articleBlocks(nodes).map((b, i) =>
    'block' in b ? (
      <React.Fragment key={i}>{renderNode(b.block, i, ctx)}</React.Fragment>
    ) : (
      <ArticleP key={i}>{renderNodes(b.para, ctx)}</ArticleP>
    ),
  );
}

/* ── Long-form article treatments (the wiki build) ───────────────── */

/**
 * Headings scale down rather than up: an article renders inside a
 * message column, so `h1` at browser default would tower over the
 * surrounding scene prose. The rule is one visible step per level plus
 * the anchor affordance, not a document type scale.
 */
const Heading = styled.div<{ $level: 1 | 2 | 3 }>`
  font-weight: 600;
  color: ${tokens.color.fg};
  font-size: ${(p) => (p.$level === 1 ? '1.25em' : p.$level === 2 ? '1.1em' : '1em')};
  margin: ${(p) => (p.$level === 1 ? '0.6em 0 0.3em' : '0.5em 0 0.2em')};
  border-bottom: ${(p) =>
    p.$level === 1 ? `1px solid ${tokens.color.border}` : 'none'};
  padding-bottom: ${(p) => (p.$level === 1 ? '2px' : '0')};
`;

const ArticleTable = styled.table`
  border-collapse: collapse;
  margin: 0.4em 0;
  /* An article table can be wider than the message column; scroll it
     rather than letting it push the whole log sideways. */
  display: block;
  max-width: 100%;
  overflow-x: auto;
`;

/**
 * A wiki article's picture (`<image key="…"/>` — the wiki's `image`
 * component and `<composition>`'s subject portrait). The key is
 * bucket-relative; the media base URL is the client's. The figure is as
 * wide as its picture (at most 320px), so the line wraps under it.
 */
const ArticleFigure = styled(Illustration)`
  width: fit-content;
  max-width: min(100%, 320px);
  margin: 0.4em 0;
`;

const ArticleImage = styled.img`
  display: block;
  max-width: 100%;
  height: auto;
  border-radius: ${tokens.radius.sm};
`;

const TableCell = styled.td`
  border: 1px solid ${tokens.color.border};
  padding: 2px 6px;
  text-align: left;
  vertical-align: top;
`;

const TableHeaderCell = styled.th`
  border: 1px solid ${tokens.color.border};
  padding: 2px 6px;
  text-align: left;
  vertical-align: top;
  font-weight: 600;
  background: ${tokens.color.surfaceAlt};
`;

/**
 * A spoiler is the **appetite** half of the reveal model — content the
 * reader is entitled to but has declared they would rather opt into.
 * (Content above their *capability* was deleted server-side and never
 * arrives, so there is nothing to collapse.) Collapsed until clicked;
 * the level rides a data attribute for the stylesheet overlay.
 */
const SpoilerSpan = styled.span<{ $revealed: boolean }>`
  /* Hidden: a hatched bar, so it reads as something covered, not a gap. */
  background: ${(p) =>
    p.$revealed
      ? 'transparent'
      : `repeating-linear-gradient(135deg, ${tokens.color.surfaceAlt} 0 6px, ${tokens.color.hatch} 6px 12px)`};
  color: ${(p) => (p.$revealed ? 'inherit' : 'transparent')};
  border-radius: ${tokens.radius.sm};
  cursor: ${(p) => (p.$revealed ? 'inherit' : 'pointer')};
  transition: background 120ms ease;
  &:hover {
    background: ${(p) => (p.$revealed ? 'transparent' : tokens.color.actionBgHover)};
  }
  /* ⛔ A link has a color of its own, and would show through the cover — the word, and somewhere to click. */
  ${(p) =>
    p.$revealed
      ? ''
      : `& * {
    color: transparent !important;
    background: transparent !important;
    border-color: transparent !important;
    text-decoration-color: transparent !important;
    pointer-events: none;
  }`}
`;

/** A fold of whole paragraphs, in an article: a block of its own, its insides spaced as the article's are. */
const SpoilerBlockBox = styled.div`
  & > * {
    margin-top: 0;
    margin-bottom: 0;
  }
  & > * + * {
    margin-top: 0.75em;
  }
`;

/** What an author calls the fold, while it is shut; its contents stand as a block once it is open. */
const SpoilerLabel = styled.button`
  all: unset;
  display: block;
  cursor: pointer;
  font-style: italic;
  color: ${tokens.color.fgDim};
  margin: ${tokens.space.xs} 0;
  &:hover {
    color: ${tokens.color.accent};
  }
  &:focus-visible {
    outline: 1px solid ${tokens.color.accent};
  }
`;

/**
 * Click-to-reveal wrapper for `<spoiler>`. A component rather than an
 * inline handler because it owns one bit of state per occurrence —
 * revealing one spoiler must not reveal the rest of the page.
 */
function Spoiler({
  level,
  label,
  block,
  children,
}: {
  level: string | undefined;
  /** It holds whole paragraphs, in an article. */
  block: boolean;
  /** What its author calls it (*how it can end*); without one it is a covered bar. */
  label: string | undefined;
  children: React.ReactNode;
}): React.ReactElement {
  // ⭐ The level is honored now (tooltips W5): a spoiler at or under the
  // reader's appetite arrives open — the same rule as every other spoiler.
  const n = Number(level ?? '1');
  const [revealed, reveal] = useSpoilerOpen(Number.isFinite(n) ? n : 1);
  if (label !== undefined) {
    return revealed ? (
      <SpoilerBlockBox data-spoiler-level={level ?? '1'} data-open="true">
        {children}
      </SpoilerBlockBox>
    ) : (
      <SpoilerLabel type="button" data-spoiler-level={level ?? '1'} data-open="false" aria-expanded={false} onClick={reveal}>
        ▸ Spoiler: {label}
      </SpoilerLabel>
    );
  }
  return (
    <SpoilerSpan
      $revealed={revealed}
      data-spoiler-level={level ?? '1'}
      data-open={revealed ? 'true' : 'false'}
      aria-label={revealed ? undefined : 'hidden — click to reveal'}
      onClick={reveal}
      {...(block ? { as: SpoilerBlockBox } : {})}
    >
      {children}
    </SpoilerSpan>
  );
}

/**
 * Render a tree of MML nodes into React. Recursive — every tag's
 * children render through the same function, so nested clickable
 * tags (e.g., a `<link>` whose label contains a `<strong>`) compose
 * cleanly. Each unique tag's treatment is a styled component above;
 * the stylesheet engine in `lib/style/` layers user-overlay
 * treatments on top via the resolved `Stylesheet` carried through
 * the per-message-type templates.
 */
function renderNodes(
  nodes: MmlNode[],
  ctx: RenderCtx,
): React.ReactNode[] {
  return nodes.map((node, idx) => renderNode(node, idx, ctx));
}

interface RenderCtx {
  onCommandClick: (command: string) => void;
  onCommandPreview: (command: string | null) => void;
  viewerStuffId?: string;
  viewerIdentityPath?: string;
  /**
   * How many `<list>` levels enclose the node being rendered. Absent
   * (or 0) at the top; each nested `<list>` renders its markers one
   * step further in. Carried here rather than as a wrapper element so
   * the chat templates' inline text flow is unaffected.
   */
  listDepth?: number;
  /** Inside a tooltip's prose — see {@link MmlRendererProps.inDoc}. */
  inDoc?: boolean;
  /** The screen's own opener for a reference ({@link RefOpenerContext}). */
  openRef: RefOpener;
  /** Rendering an article — see {@link MmlRendererProps.article}. */
  article?: boolean;
}

function renderNode(
  node: MmlNode,
  key: number,
  ctx: RenderCtx,
): React.ReactNode {
  if (node.kind === 'text') {
    return <React.Fragment key={key}>{node.text}</React.Fragment>;
  }

  const children = renderNodes(node.children, ctx);

  // Inline / presentational tags — no click handlers, just styled.
  switch (node.tag) {
    case 'speech':
      return <SpeechSpan key={key}>{children}</SpeechSpan>;
    case 'strong':
      return <StrongSpan key={key}>{children}</StrongSpan>;
    case 'em':
      return <EmSpan key={key}>{children}</EmSpan>;
    case 'code':
      return <CodeSpan key={key}>{children}</CodeSpan>;
    case 'pre':
      if (ctx.article) {
        // A fenced block's own line breaks after ``` and before the closing
        // fence are not part of the code (W12 — the block opened on a blank line).
        const inner = node.children.map((c, i, all) =>
          c.kind !== 'text'
            ? c
            : { kind: 'text' as const, text: c.text.replace(i === 0 ? /^\n/ : /$^/, '').replace(i === all.length - 1 ? /\n$/ : /$^/, '') },
        );
        return <PreBlock key={key}>{renderNodes(inner, ctx)}</PreBlock>;
      }
      return <PreBlock key={key}>{children}</PreBlock>;
    case 'blockquote':
      // In an article a quote holds blocks of its own (a `--quote` reply
      // quotes a whole post): its paragraphs, lists and tables, spaced.
      if (ctx.article) return <Blockquote key={key} data-article-quote="">{renderArticleBlocks(node.children, ctx)}</Blockquote>;
      return <Blockquote key={key}>{children}</Blockquote>;
    case 'strike':
      return <StrikeSpan key={key}>{children}</StrikeSpan>;
    case 'chan':
      return <ChanChip key={key}>{children}</ChanChip>;
    case 'highlight':
      // Styling wrapper, not clickable — tint by the palette color when
      // present, otherwise pass through unstyled.
      return (
        <HighlightSpan key={key} $tint={paletteFor(node.attrs.color)}>
          {children}
        </HighlightSpan>
      );
    case 'when': {
      // ⭐ A real instant (front-page D4): the server's words are the
      // children (its fallback zone); the reader's own zone is ours, so the
      // instant is re-worded here in the same form. A bad `at` keeps the
      // server's words.
      const at = Number(node.attrs.at);
      const form: WhenForm = node.attrs.form === 'entry' || node.attrs.form === 'clock' ? node.attrs.form : 'civic';
      if (!Number.isFinite(at)) return <React.Fragment key={key}>{children}</React.Fragment>;
      return (
        <time key={key} dateTime={new Date(at).toISOString()}>
          {formatWhen(at, form)}
        </time>
      );
    }
    case 'color':
      // Explicit literal-color tag — tint content by the palette
      // (friendly names resolved in paletteFor). When it wraps a
      // clickable label the inner color wins, so the affordance stays
      // clickable but takes the colour.
      return (
        <ColorSpan key={key} $tint={paletteFor(node.attrs.value)}>
          {children}
        </ColorSpan>
      );
    case 'msg':
      // No wrapper styling — `<msg>` is a region marker the
      // per-message-type templates consume for layout (chat's
      // hanging-indent column). For inline rendering it passes
      // through, behind its pin mark when the line is pinned (forums D19).
      return (
        <React.Fragment key={key}>
          {node.attrs.pinned === 'true' ? PIN_MARK : null}
          {children}
        </React.Fragment>
      );
    case 'mention': {
      // A room mention names a body you perceive (`stuff-id`); a chat or
      // post mention names a person (`who`, an identity path).
      const matchesViewer =
        (ctx.viewerStuffId !== undefined && node.attrs['stuff-id'] === ctx.viewerStuffId) ||
        (ctx.viewerIdentityPath !== undefined && node.attrs.who === ctx.viewerIdentityPath);
      const mention = (
        <MentionSpan key={key} $self={matchesViewer}>
          {children}
        </MentionSpan>
      );
      // ⭐ A person's mention opens their public card (forums G5): the
      // click sends `score @<id>`, MQL's anchor for one player anywhere.
      const cmd = commandForMention(node.attrs.who ?? '');
      if (cmd === null) return mention;
      // ⭐ Hover says who it is (W11): your relationship, their public card.
      return (
        <Tip key={key} tip={personTip(node.attrs.who ?? '', mentionWords(node.children), cmd)}>
          <ClickableSpan
            data-mention
            onClick={(e) => handleAffordanceClick(e, cmd, ctx.onCommandClick)}
            onContextMenu={(e) => {
              e.preventDefault();
              copyCommand(cmd);
            }}
            onMouseEnter={() => ctx.onCommandPreview(cmd)}
            onMouseLeave={() => ctx.onCommandPreview(null)}
            {...linkKeys(cmd, ctx.onCommandClick)}
          >
            {mention}
          </ClickableSpan>
        </Tip>
      );
    }
    case 'list': {
      const ordered = node.attrs.ordered === 'true';
      if (ctx.article) {
        const items = node.children.filter(
          (c): c is Extract<MmlNode, { kind: 'tag' }> => c.kind === 'tag' && c.tag === 'li',
        );
        const List = ordered ? ArticleOl : ArticleUl;
        return (
          <List key={key}>
            {items.map((li, liIdx) => (
              <li key={liIdx}>{renderNodes(trimEdges(li.children), ctx)}</li>
            ))}
          </List>
        );
      }
      // v1 inline rendering: emit children with a separator. The
      // Wave 2 layout-library lift turns this into proper <ol>/<ul>
      // with indent + bullets.
      //
      // Nesting rides `ctx.listDepth`: a `<list>` inside an `<li>`
      // renders its markers indented one step, so an article's nested
      // list reads as nested rather than flat. Depth is carried in the
      // context (not a wrapper element) so the inline text flow — which
      // the chat templates depend on — is unchanged.
      const depth = ctx.listDepth ?? 0;
      const indent = '  '.repeat(depth);
      const inner: RenderCtx = { ...ctx, listDepth: depth + 1 };
      const items = node.children.filter(
        (c): c is Extract<MmlNode, { kind: 'tag' }> =>
          c.kind === 'tag' && c.tag === 'li',
      );
      return (
        <React.Fragment key={key}>
          {items.map((li, liIdx) => (
            <React.Fragment key={liIdx}>
              {depth > 0 && liIdx === 0 ? '\n' : ''}
              {indent}
              {ordered ? `${liIdx + 1}. ` : '- '}
              {renderNodes(li.children, inner)}
              {liIdx < items.length - 1 ? '\n' : ''}
            </React.Fragment>
          ))}
        </React.Fragment>
      );
    }
    case 'h1':
    case 'h2':
    case 'h3': {
      const level = Number(node.tag.slice(1)) as 1 | 2 | 3;
      return (
        <Heading key={key} $level={level} id={node.attrs.anchor} data-heading={level}>
          {children}
        </Heading>
      );
    }
    case 'image': {
      // A bucket-relative key only: a key that names another host or climbs
      // out of the bucket is not fetched (the server refuses it too).
      const imageKey = node.attrs.key ?? '';
      if (!imageKey || imageKey.includes('..') || imageKey.includes('://')) return null;
      // ⭐ The one figure (images D13): its line beneath, and — the wiki
      // is read where a command can be typed — a click that opens its label
      // once the line names what it depicts.
      return (
        <ArticleFigure
          key={key}
          img={ArticleImage}
          imageKey={imageKey}
          alt={node.attrs.alt ?? ''}
          loading="lazy"
          onSendCommand={ctx.onCommandClick}
        />
      );
    }
    case 'table':
      return (
        <ArticleTable key={key}>
          <tbody>{children}</tbody>
        </ArticleTable>
      );
    case 'tr':
      return <tr key={key}>{children}</tr>;
    case 'th':
      return <TableHeaderCell key={key}>{children}</TableHeaderCell>;
    case 'td':
      return <TableCell key={key}>{children}</TableCell>;
    case 'spoiler': {
      const block = ctx.article === true && isBlockSpoiler(node);
      return (
        <Spoiler key={key} level={node.attrs.level} label={node.attrs.label} block={block}>
          {block ? renderArticleBlocks(node.children, ctx) : children}
        </Spoiler>
      );
    }
    case 'li':
      // Should only render here if a stray `<li>` appears outside a
      // `<list>` — fall back to a dashed line.
      return (
        <React.Fragment key={key}>
          {'- '}
          {children}
        </React.Fragment>
      );
    case 'ref': {
      const to = node.attrs.to ?? '';
      if (node.attrs.kind === 'web') {
        const web = webTarget(to);
        if (web === null) return <InertLinkSpan key={key}>{children}</InertLinkSpan>;
        // Shown with its domain, opened in a new tab that cannot reach back.
        return (
          <React.Fragment key={key}>
            <WebLink href={web.href} target="_blank" rel="noopener noreferrer nofollow">
              {children}
            </WebLink>{' '}
            <WebDomain>({web.domain})</WebDomain>
          </React.Fragment>
        );
      }
      const kind = node.attrs.kind ?? '';
      const cmd = commandForRef(kind, to);
      if (cmd === null) return <InertLinkSpan key={key}>{children}</InertLinkSpan>;
      // The screen may open it itself (Chat mode: in Post mode); else the click sends `cmd`.
      const open = (c: string): void => {
        if (!ctx.openRef(kind, to)) ctx.onCommandClick(c);
      };
      return (
        <Tip key={key} tip={termTip(cmd) ?? commandDoc(cmd)}>
          <ClickableSpan
            data-ref-kind={node.attrs.kind}
            $grammar={ctx.inDoc ? 'term' : undefined}
            onClick={(e) => handleAffordanceClick(e, cmd, open)}
            onContextMenu={(e) => {
              e.preventDefault();
              copyCommand(cmd);
            }}
            onMouseEnter={() => ctx.onCommandPreview(cmd)}
            onMouseLeave={() => ctx.onCommandPreview(null)}
            {...linkKeys(cmd, open)}
          >
            {children}
          </ClickableSpan>
        </Tip>
      );
    }
    case 'link': {
      const href = node.attrs.href ?? '';
      // ⭐ An https link is LIVE (owner, cms W4): a real anchor, a new tab,
      // marked ↗ — so a wiki page's **Full reference ↗** opens the site.
      // Only https; every other non-mud scheme stays inert text below.
      const web = webHref(href);
      if (web !== null) {
        const marked = labelOf(node).trimEnd().endsWith('↗');
        return (
          <WebLink key={key} href={web} target="_blank" rel="noopener noreferrer">
            {children}
            {marked ? null : ' ↗'}
          </WebLink>
        );
      }
      const cmd = commandForLink(href);
      if (cmd === null) {
        // mudq: or unknown scheme — inert.
        return <InertLinkSpan key={key}>{children}</InertLinkSpan>;
      }
      return (
        <Tip key={key} tip={tipFor(node, cmd)}>
          <ClickableSpan
            $grammar={ctx.inDoc ? grammarFor(node, cmd) : undefined}
            onClick={(e) => handleAffordanceClick(e, cmd, ctx.onCommandClick)}
            onContextMenu={(e) => {
              e.preventDefault();
              copyCommand(cmd);
            }}
            onMouseEnter={() => ctx.onCommandPreview(cmd)}
            onMouseLeave={() => ctx.onCommandPreview(null)}
            {...linkKeys(cmd, ctx.onCommandClick)}
          >
            {children}
          </ClickableSpan>
        </Tip>
      );
    }
  }

  // Clickable identity tags — delegate to commandFor for the routing.
  const cmd = commandFor(node);
  if (cmd === null) {
    // Unknown tag → render children verbatim (forward-compatible with
    // future server-side tag additions).
    return <React.Fragment key={key}>{children}</React.Fragment>;
  }

  // Identity tags (notably `<name>`) may carry a social-graph `color`
  // attribute (a boosted room occupant) — tint the span through the same
  // palette as the notification queue, keeping the click/preview behavior.
  return (
    <Tip key={key} tip={tipFor(node, cmd)}>
      <ClickableSpan
        // A noun names a thing: it answers a "Ring what?" prompt (PickMode).
        data-stuff-id={node.attrs['stuff-id'] || undefined}
        $tint={paletteFor(node.attrs.color)}
        $grammar={ctx.inDoc ? grammarFor(node, cmd) : undefined}
        onClick={(e) => handleAffordanceClick(e, cmd, ctx.onCommandClick)}
        onContextMenu={(e) => {
          e.preventDefault();
          copyCommand(cmd);
        }}
        onMouseEnter={() => ctx.onCommandPreview(cmd)}
        onMouseLeave={() => ctx.onCommandPreview(null)}
        {...linkKeys(cmd, ctx.onCommandClick)}
      >
        {children}
      </ClickableSpan>
    </Tip>
  );
}

export function MmlRenderer({
  text,
  onCommandClick,
  onCommandPreview,
  viewerStuffId,
  viewerIdentityPath,
  inDoc,
  article,
}: MmlRendererProps) {
  const tree = React.useMemo(() => parseMml(text), [text]);
  // Your own identity path, unless the caller renders as somebody else.
  const selfIdentityPath = useStore((s) => s.selfIdentityPath);
  const identity = viewerIdentityPath ?? selfIdentityPath ?? undefined;
  const openRef = React.useContext(RefOpenerContext);

  const ctx: RenderCtx = {
    onCommandClick,
    onCommandPreview,
    openRef,
    viewerStuffId,
    ...(identity !== undefined ? { viewerIdentityPath: identity } : {}),
    ...(inDoc ? { inDoc } : {}),
    ...(article ? { article } : {}),
  };
  if (article) return <ArticleBox data-article="">{renderArticleBlocks(tree, ctx)}</ArticleBox>;
  return <>{renderNodes(tree, ctx)}</>;
}
