/**
 * Markdown → MML — Discord-dialect subset parser. The user-supplied
 * speech / message text comes in as plain text with markdown markers;
 * this module emits MML markup with the matching tags.
 *
 * Subset handled:
 *   - `**bold**`              → `<strong>`
 *   - `*italic*` / `_italic_` → `<em>`
 *   - `` `code` ``            → `<code>`
 *   - ` ```block``` `         → `<pre>` (verbatim; markdown inside is not parsed)
 *   - `> quote`               → `<blockquote>` (one per consecutive line run)
 *   - `- item` / `1. item`    → `<list>` of `<li>` (one level only)
 *   - `~~strike~~`            → `<strike>`
 *   - `[label](URI)`          → `<link href="URI">label</link>` for
 *                                whitelisted URI schemes, and only on
 *                                a surface whose tag policy is `all`
 *                                (the wiki); everywhere else, and for
 *                                any unknown scheme, the bare label
 *                                survives
 *   - `@<word>`               → `<mention stuff-id="X">@Word</mention>`
 *                                if the resolver finds a target; bare
 *                                `@word` text survives on miss
 *
 * Two dialects, one parser, selected by {@link MarkdownOptions}:
 *
 *   - **chat** (the default) — exactly the subset above. Every
 *     hot-path caller (`say`, `tell`, `dm`, `emote`) gets this one,
 *     pinned byte for byte by the regression corpus.
 *   - **article** (`longForm: true`) — a superset adding `#`–`###`
 *     headings with sticky `{#anchor}` suffixes, indent-nested lists,
 *     and pipe tables. The wiki's render pipeline uses this one.
 *
 * An options bag rather than a second parser, because `parseMarkdown`
 * runs on every utterance and a forked long-form parser would drift
 * from the chat one silently. The cost is that the two dialects share
 * regexes, which is why the corpus test exists.
 *
 * Still out of scope in both: inline HTML, multi-paragraph code-block
 * context, table spans and alignment. Code spans and code blocks are
 * opaque — markdown emphasis inside them is preserved verbatim.
 *
 * Internal to the MML module; consumers reach this through
 * `Mml.markdownToMml`. The parser uses sentinel substitution to
 * protect code regions across passes, then walks line by line for
 * block-level markers, then runs inline transforms on each segment.
 */

import { decodeEntities, escapeText } from './entities';
import type { MentionResolver } from './mention';
import { isKnownLinkScheme } from './schemes';
import { passthroughAllows, TAG_POLICIES, type TagPolicy } from './tags';

/**
 * What the parser carries down the recursion: which dialect, and how
 * much literal markup an author may write. One object rather than two
 * parallel parameters — the pair travels together through eight
 * helpers, and a caller that threaded one but not the other would
 * silently change what a surface admits.
 */
interface ParseCtx {
  longForm: boolean;
  tags: TagPolicy;
}

/** The chat default: chat dialect, nothing literal survives. */
const CHAT_CTX: ParseCtx = { longForm: false, tags: 'none' };

/**
 * Per-call parser options. **The default is the chat dialect** —
 * `say`, `tell`, `dm`, `emote` and every other hot-path caller passes
 * nothing. A regression corpus pins its output byte for byte (see
 * `mml.corpus.test.ts`), because the alternative to an options bag was
 * forking the parser, and a fork drifts.
 *
 * `longForm` lights the article dialect: ATX headings with sticky
 * anchors, indent-nested lists, and pipe tables.
 */
export interface MarkdownOptions {
  /** Parse the article dialect (headings, nested lists, tables). */
  longForm?: boolean;
  /**
   * How much literal markup an author may write and have survive.
   *
   * Defaults to `'all'` under `longForm` and `'none'` otherwise — the
   * behaviour every surface had before this option existed. A caller
   * sets it explicitly to open a *narrower* door: `'rich'` for a
   * forum post (presentation only, no affordance), `'spoiler'` for a
   * chat line. The rows are `TAG_POLICIES` in `tags.ts`.
   *
   * ⚠ `'all'` admits `<link>` and `<mention>`, which the client turns
   * into clickables that ISSUE COMMANDS, and the identity tags the
   * composer emits on the server's authority. It is correct only for a
   * surface that resolves and gates what it admits — today, the wiki.
   */
  tags?: TagPolicy;
}

/**
 * Parse a Discord-dialect markdown subset into MML markup. Returns
 * the raw markup string; `Mml.markdownToMml` wraps the result in an
 * `Mml.fromMarkup` to preserve the trust contract.
 *
 * With `opts.longForm`, the article dialect is parsed instead — a
 * superset, so every chat construct still means what it meant.
 */
export function parseMarkdown(
  text: string,
  resolver?: MentionResolver,
  opts?: MarkdownOptions,
): string {
  const longForm = opts?.longForm === true;
  const tagPolicy: TagPolicy = opts?.tags ?? (longForm ? 'all' : 'none');
  const ctx: ParseCtx = { longForm, tags: tagPolicy };
  // Phase 1 — extract code blocks (multi-line) and code spans (single-line)
  // so subsequent passes don't munge their contents.
  const codeBlocks: string[] = [];
  let working = text.replace(/```([\s\S]*?)```/g, (_, content: string) => {
    const idx = codeBlocks.length;
    codeBlocks.push(content);
    return ` CB${idx} `;
  });
  const codeSpans: string[] = [];
  // A span opens on a RUN of backticks and closes on a run of the same
  // length — which is how ``` `` `code` `` ``` (a span whose content is
  // itself backticked) is written, and the guide page's own markup
  // table needs exactly that. A single-backtick regex reads the inner
  // pair as the delimiters and emits garbage for the rest of the line.
  working = working.replace(
    /(`+)([^\n]*?)\1(?!`)/g,
    (_, ticks: string, content: string) => {
      const idx = codeSpans.length;
      // CommonMark: one leading AND trailing space is stripped, so
      // `` `x` `` means the span `x`, not " `x` ".
      const inner =
        content.length > 2 && content.startsWith(' ') && content.endsWith(' ')
          ? content.slice(1, -1)
          : content;
      codeSpans.push(inner);
      return ` CS${idx} `;
    },
  );

  // Phase 2 — block-level segmentation.
  const lines = working.split('\n');
  const out: string[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;

    // ── Long-form block constructs (article dialect only) ──
    if (longForm) {
      // ATX heading, with the optional sticky-anchor suffix.
      const headingMatch = HEADING_RE.exec(line);
      if (headingMatch) {
        const level = headingMatch[1]!.length;
        const rest = headingMatch[2]!;
        const anchorMatch = ANCHOR_SUFFIX_RE.exec(rest);
        const textPart = (anchorMatch ? rest.slice(0, anchorMatch.index) : rest)
          .trimEnd();
        const anchor = anchorMatch?.[1];
        const attr = anchor ? ` anchor="${escapeText(anchor)}"` : '';
        out.push(
          `<h${level}${attr}>${processInline(textPart, resolver, ctx)}</h${level}>`,
        );
        i++;
        if (i < lines.length) out.push('\n');
        continue;
      }

      // Pipe table — a run of `|`-delimited rows. The optional
      // `|---|---|` second line marks the first row as a header.
      if (isTableRow(line)) {
        const rows: string[] = [];
        while (i < lines.length && isTableRow(lines[i]!)) {
          rows.push(lines[i]!);
          i++;
        }
        out.push(renderTable(rows, resolver, ctx));
        if (i < lines.length) out.push('\n');
        continue;
      }
    }

    // Blockquote run
    if (/^>\s?/.test(line)) {
      const quoteLines: string[] = [];
      while (i < lines.length && /^>\s?/.test(lines[i]!)) {
        quoteLines.push(lines[i]!.replace(/^>\s?/, ''));
        i++;
      }
      const inner = quoteLines
        .map((l) => processInline(l, resolver, ctx))
        .join('\n');
      out.push(`<blockquote>${inner}</blockquote>`);
      if (i < lines.length) out.push('\n');
      continue;
    }

    // Indent-nested list run (article dialect). Runs BEFORE the flat
    // list branch so an indented continuation joins its parent item
    // instead of terminating the run.
    if (longForm && NESTED_ITEM_RE.test(line)) {
      const itemLines: string[] = [];
      while (i < lines.length && NESTED_ITEM_RE.test(lines[i]!)) {
        itemLines.push(lines[i]!);
        i++;
      }
      out.push(renderNestedList(itemLines, resolver, ctx));
      if (i < lines.length) out.push('\n');
      continue;
    }

    // List run (unordered or ordered, but not mixed; first-line marker wins)
    const ulMatch = /^-\s+(.*)$/.exec(line);
    const olMatch = /^\d+\.\s+(.*)$/.exec(line);
    if (ulMatch || olMatch) {
      const ordered = !!olMatch;
      const itemRe = ordered ? /^\d+\.\s+(.*)$/ : /^-\s+(.*)$/;
      const items: string[] = [];
      while (i < lines.length) {
        const m = itemRe.exec(lines[i]!);
        if (!m) break;
        items.push(`<li>${processInline(m[1]!, resolver, ctx)}</li>`);
        i++;
      }
      const attr = ordered ? ' ordered="true"' : '';
      out.push(`<list${attr}>${items.join('')}</list>`);
      if (i < lines.length) out.push('\n');
      continue;
    }

    // Plain prose.
    //
    // ⚠ The article dialect processes a whole PARAGRAPH at once, not a
    // line at a time. Articles are hard-wrapped, so `**a sentence that
    // wraps**` is the ordinary case, and per-line inline processing
    // renders the asterisks literally — which is exactly how the
    // seeded guide page shipped its first draft. Chat stays per-line:
    // an utterance is one line, and its output is pinned byte-for
    // -byte.
    if (longForm && line.trim() !== '') {
      const para: string[] = [];
      while (
        i < lines.length &&
        lines[i]!.trim() !== '' &&
        !startsBlock(lines[i]!, longForm)
      ) {
        para.push(lines[i]!);
        i++;
      }
      out.push(processInline(para.join('\n'), resolver, ctx));
      if (i < lines.length) out.push('\n');
      continue;
    }

    // Plain paragraph line
    out.push(processInline(line, resolver, ctx));
    i++;
    // Preserve line break between non-block lines
    if (i < lines.length) out.push('\n');
  }

  let result = out.join('');

  // Phase 4 — restore code sentinels to their MML tags.
  //
  // ⚠ The article dialect's restore tolerates the padding spaces being
  // GONE. A sentinel is written as ` CS3 `, but a table cell and a
  // heading are both trimmed on the way through, so a code span in
  // either arrives here as bare `CS3` and the spaced pattern misses it
  // — the reader then sees the literal text `CS3` where their code was.
  // The index has to exist for the substitution to happen, which is
  // what keeps an author who genuinely writes "CS3" from losing it.
  // Chat keeps the exact spaced pattern it has always had: it has no
  // trimming construct, and its output is pinned byte-for-byte.
  const blockRe = longForm ? / ?CB(\d+) ?/g : / CB(\d+) /g;
  const spanRe = longForm ? / ?CS(\d+) ?/g : / CS(\d+) /g;
  result = result.replace(blockRe, (all, idxStr: string) => {
    const block = codeBlocks[Number(idxStr)];
    if (block === undefined) return all;
    return `<pre>${escapeText(block)}</pre>`;
  });
  result = result.replace(spanRe, (all, idxStr: string) => {
    const span = codeSpans[Number(idxStr)];
    if (span === undefined) return all;
    return `<code>${escapeText(span)}</code>`;
  });

  return result;
}

/**
 * Apply inline transforms (links, mentions, emphasis, strike) to a
 * single line of text. Operates in a single left-to-right pass; each
 * match consumes its slice and the leading plain text is escaped.
 *
 * Match priority is fixed: links → mentions → strike → strong → em.
 * Code spans / blocks are already substituted to sentinels before
 * this runs, so emphasis can't bleed into code.
 *
 * `decodeEntities` is unused here — input has not been through
 * tagged markup; it's user-typed plain text.
 *
 * ⚠ The sentinel passthrough copies a code sentinel and NOTHING
 * else, in both dialects. The chat dialect once copied everything up
 * to the next space verbatim and unescaped, so every second word of a
 * line skipped the parser — a `<bold>` typed mid-line reached other
 * players as markup (#263). A word after a space is now parsed and
 * escaped exactly like a word at the start of a line.
 */
function processInline(
  text: string,
  resolver?: MentionResolver,
  ctx: ParseCtx = CHAT_CTX,
): string {
  void decodeEntities; // declared as a dependency seam — unused on this path
  // Recursive-descent over a tiny grammar.
  let out = '';
  let i = 0;
  while (i < text.length) {
    // ⭐ Article dialect: a well-formed MML/component TAG passes
    // through verbatim rather than being escaped.
    //
    // This is what lets one body be markdown prose AND a component
    // tree at once — `## Uses` beside `<composition of="/stuff/idea/material/wood/oak"/>`.
    // Without it, escaping `<` would make every component and every
    // `<spoiler>` unwritable, and the requirements use exactly that
    // syntax as the author-facing form.
    //
    // Only names the grammar knows or that could be a component are
    // let through, so ordinary prose (`a < b`, `<3`) still escapes.
    if (ctx.tags !== 'none' && text[i] === '<') {
      const tag = matchPassthroughTag(text, i, ctx.tags);
      if (tag) {
        out += tag.markup;
        i = tag.next;
        continue;
      }
    }
    // Try matchers in priority order. Each matcher reads from `text`
    // starting at `i`; on success it returns the markup to emit + the
    // position past the consumed slice.
    const linkM = matchLink(text, i, resolver, ctx);
    if (linkM) {
      out += linkM.markup;
      i = linkM.next;
      continue;
    }
    const mentionM = matchMention(text, i, resolver);
    if (mentionM) {
      out += mentionM.markup;
      i = mentionM.next;
      continue;
    }
    const strikeM = matchStrike(text, i, resolver, ctx);
    if (strikeM) {
      out += strikeM.markup;
      i = strikeM.next;
      continue;
    }
    const strongM = matchStrong(text, i, resolver, ctx);
    if (strongM) {
      out += strongM.markup;
      i = strongM.next;
      continue;
    }
    const emM = matchEm(text, i, resolver, ctx);
    if (emM) {
      out += emM.markup;
      i = emM.next;
      continue;
    }
    // Sentinel passthrough — leave code sentinels intact so Phase 4
    // can restore them. Both dialects copy a sentinel and nothing else
    // (#263: chat once copied the whole next word, unescaped).
    if (text[i] === ' ') {
      const m = SENTINEL_RE.exec(text.slice(i));
      if (m) {
        out += m[0];
        i += m[0].length;
        continue;
      }
    }
    out += escapeText(text[i]!);
    i++;
  }
  return out;
}

/**
 * A whole tag and nothing but: `<player>`, `</player>`, `<player/>`, with
 * attributes that are bare or quoted. Attribute values may not contain
 * `>` — which is what lets the caller find the tag's end with a plain
 * `indexOf('>')` and still be right.
 */
const WELL_FORMED_TAG_RE =
  /^<\/?([A-Za-z][A-Za-z0-9-]*)((?:\s+[A-Za-z_][\w.:-]*(?:\s*=\s*(?:"[^"<>]*"|'[^'<>]*'|[^\s"'<>`=]+))?)*)\s*\/?>$/;

/**
 * A tag at `i` that the article dialect emits verbatim.
 *
 * `<code>` and `<pre>` are consumed **whole**, through their closing
 * tag: their contents are opaque, exactly as a backtick span's are, so
 * an author documenting the syntax can write
 * `<code>**bold**</code>` without it turning bold. Every other
 * recognised tag passes through as just the tag — its children stay in
 * the stream and keep getting markdown treatment, which is what makes
 * `<spoiler level="2">the **big** twist</spoiler>` work.
 *
 * Returns null for anything that is not a recognised tag, so ordinary
 * prose (`a < b`, `<3`, `<-- note`) is escaped as before.
 *
 * ⚠ Two conditions, and **both** matter. The slice has to be a
 * well-formed tag — name plus quoted attributes and nothing else — or
 * `a < b and c > d` is read as a `<b>` tag with junk attributes and
 * three words of the author's prose vanish. And the name has to pass
 * the caller's {@link TagPolicy}, which is what keeps a chat line from
 * carrying a `<link>` the client would render as a clickable that
 * issues a command.
 */
function matchPassthroughTag(
  text: string,
  i: number,
  policy: TagPolicy,
): InlineMatch | null {
  const close = text.indexOf('>', i + 1);
  if (close === -1) return null;
  const slice = text.slice(i, close + 1);
  const m = WELL_FORMED_TAG_RE.exec(slice);
  if (!m) return null;
  const isClose = slice.startsWith('</');
  const name = m[1]!.toLowerCase();
  if (!passthroughAllows(policy, name)) return null;

  // Opaque pair: swallow through the matching close tag.
  if (!isClose && (name === 'code' || name === 'pre')) {
    const endTag = `</${name}>`;
    const end = text.indexOf(endTag, close + 1);
    if (end !== -1) {
      return { markup: text.slice(i, end + endTag.length), next: end + endTag.length };
    }
  }
  return { markup: text.slice(i, close + 1), next: close + 1 };
}

/** A code sentinel as Phase 1 wrote it: ` CB<n> ` or ` CS<n> `. */
const SENTINEL_RE = /^ C[BS]\d+ /;

/** ATX heading, one to three hashes. */
const HEADING_RE = /^(#{1,3})\s+(.*)$/;

/** The sticky-anchor suffix on a heading line: `## Uses {#uses}`. */
const ANCHOR_SUFFIX_RE = /\{#([A-Za-z0-9][A-Za-z0-9-]*)\}\s*$/;

/** A list item at any indent depth (article dialect). */
const NESTED_ITEM_RE = /^(\s*)(?:-|\d+\.)\s+/;

/**
 * Whether a line opens a block construct, and so ends the paragraph
 * before it. The paragraph collector needs this because a list or a
 * table may follow prose with no blank line between them — swallowing
 * it into the paragraph would render the markers literally.
 */
function startsBlock(line: string, longForm: boolean): boolean {
  if (/^>\s?/.test(line)) return true;
  if (/^-\s+/.test(line) || /^\d+\.\s+/.test(line)) return true;
  if (!longForm) return false;
  return HEADING_RE.test(line) || isTableRow(line) || NESTED_ITEM_RE.test(line);
}

/** Whether a line is a pipe-table row. */
function isTableRow(line: string): boolean {
  return /^\s*\|/.test(line);
}

/** Whether a pipe row is the `|---|---|` header separator. */
function isSeparatorRow(line: string): boolean {
  return /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/.test(line);
}

/** Split a pipe row into its cells, dropping the leading/trailing pipes. */
function splitCells(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, '').replace(/\|$/, '');
  return trimmed.split('|').map((c) => c.trim());
}

/**
 * Render a run of pipe rows as a `<table>`. The first row is a header
 * (`<th>`) iff the second row is the `|---|` separator — which is also
 * exactly what `flatten` emits, so the pair round-trips.
 *
 * No spans and no alignment in v1: a separator's `:---:` is parsed and
 * discarded rather than rejected, so an author pasting a GFM table gets
 * a table rather than an error.
 */
function renderTable(
  rows: string[],
  resolver: MentionResolver | undefined,
  ctx: ParseCtx,
): string {
  const hasHeader = rows.length > 1 && isSeparatorRow(rows[1]!);
  const body = rows.filter((r) => !isSeparatorRow(r));
  const out: string[] = [];
  body.forEach((row, idx) => {
    const cell = hasHeader && idx === 0 ? 'th' : 'td';
    const cells = splitCells(row)
      .map((c) => `<${cell}>${processInline(c, resolver, ctx)}</${cell}>`)
      .join('');
    out.push(`<tr>${cells}</tr>`);
  });
  return `<table>${out.join('')}</table>`;
}

/**
 * Render an indent-nested list run. Indentation is measured in leading
 * whitespace columns (a tab counts as one); a deeper item opens a
 * nested `<list>` **inside the previous `<li>`**, which is the shape
 * `flatten` re-indents and the client renderer indents visually.
 *
 * Ordered-ness is decided per level by the first item at that level, so
 * a numbered sub-list under a bulleted parent works.
 */
function renderNestedList(
  lines: string[],
  resolver: MentionResolver | undefined,
  ctx: ParseCtx,
): string {
  interface Item {
    text: string;
    children: Item[];
    ordered: boolean;
  }
  const roots: Item[] = [];
  // Stack of (indent, sibling-list) frames, outermost first.
  const stack: Array<{ indent: number; items: Item[] }> = [
    { indent: -1, items: roots },
  ];

  for (const line of lines) {
    const m = /^(\s*)(-|\d+\.)\s+(.*)$/.exec(line);
    if (!m) continue;
    const indent = m[1]!.length;
    const ordered = m[2] !== '-';
    const item: Item = { text: m[3]!, children: [], ordered };

    // Pop frames until the top frame is shallower than this item.
    while (stack.length > 1 && indent <= stack[stack.length - 1]!.indent) {
      stack.pop();
    }
    const top = stack[stack.length - 1]!;
    top.items.push(item);
    stack.push({ indent, items: item.children });
  }

  const emit = (items: Item[]): string => {
    if (items.length === 0) return '';
    const attr = items[0]!.ordered ? ' ordered="true"' : '';
    const lis = items
      .map(
        (it) =>
          `<li>${processInline(it.text, resolver, ctx)}${emit(it.children)}</li>`,
      )
      .join('');
    return `<list${attr}>${lis}</list>`;
  };
  return emit(roots);
}

interface InlineMatch {
  markup: string;
  next: number;
}

function matchLink(
  text: string,
  i: number,
  resolver?: MentionResolver,
  ctx: ParseCtx = CHAT_CTX,
): InlineMatch | null {
  if (text[i] !== '[') return null;
  const closeBracket = text.indexOf(']', i + 1);
  if (closeBracket === -1) return null;
  if (text[closeBracket + 1] !== '(') return null;

  // Balanced paren scan — `[bogus](javascript:alert(1))` has nested
  // parens inside the URI, so a naive `indexOf(')')` would terminate
  // at the inner `)`. Walk forward keeping a depth counter; the URI
  // ends at the close-paren that returns depth to zero.
  let depth = 1;
  let closeParen = -1;
  for (let p = closeBracket + 2; p < text.length; p++) {
    const c = text[p];
    if (c === '(') depth++;
    else if (c === ')') {
      depth--;
      if (depth === 0) {
        closeParen = p;
        break;
      }
    }
  }
  if (closeParen === -1) return null;

  const label = text.slice(i + 1, closeBracket);
  const uri = text.slice(closeBracket + 2, closeParen);

  // Process the label inline (mentions / emphasis allowed in labels).
  const labelMarkup = processInline(label, resolver, ctx);

  // A `mud*:` link becomes a clickable that issues a command, so only
  // a surface that admits every tag (the wiki) may write one; an https
  // link survives there too (owner, cms W4: a wiki page's web links are
  // live, opening a new tab). Every other surface, and every other
  // scheme, keeps the label: a click never runs a command a player
  // typed (D2 of the forums build).
  if (
    TAG_POLICIES[ctx.tags].keepsMudLinks &&
    (isKnownLinkScheme(uri) || /^https:\/\//i.test(uri))
  ) {
    return {
      markup: `<link href="${escapeText(uri)}">${labelMarkup}</link>`,
      next: closeParen + 1,
    };
  }

  // Unknown scheme, or a surface that admits no links: strip the URI,
  // keep the label.
  return { markup: labelMarkup, next: closeParen + 1 };
}

function matchMention(
  text: string,
  i: number,
  resolver?: MentionResolver,
): InlineMatch | null {
  if (text[i] !== '@') return null;
  // Word boundary check — `email@addr.com` shouldn't trigger.
  if (i > 0 && /[A-Za-z0-9]/.test(text[i - 1]!)) return null;
  const match = /^@([A-Za-z][A-Za-z0-9'-]*)/.exec(text.slice(i));
  if (!match) return null;
  const word = match[1]!;
  const next = i + match[0].length;

  if (!resolver) {
    return { markup: escapeText(match[0]), next };
  }
  const stuffId = resolver.resolveMention(word);
  if (!stuffId) {
    return { markup: escapeText(match[0]), next };
  }
  return {
    markup: `<mention stuff-id="${escapeText(stuffId)}">${escapeText(match[0])}</mention>`,
    next,
  };
}

/**
 * Whether an emphasis run's delimiters hug its content — the opener
 * not followed by whitespace, the closer not preceded by it. Without
 * this, `2 * 3 * 4` in chat turns ` 3 ` italic: harmless while the chat
 * dialect skipped every second word, and common once it stopped (#263).
 * The same rule now holds at the start of a line, where `* b *` once
 * emphasized too.
 */
function hugsContent(text: string, start: number, end: number): boolean {
  // A code sentinel's padding is not whitespace the author typed, so
  // `` *`code`* `` still emphasizes its code span.
  const opens =
    !/\s/.test(text[start] ?? '') || SENTINEL_RE.test(text.slice(start));
  const closes =
    !/\s/.test(text[end - 1] ?? '') ||
    SENTINEL_END_RE.test(text.slice(start, end));
  return opens && closes;
}

/** A code sentinel that ends a run: ` CB<n> ` or ` CS<n> ` at its tail. */
const SENTINEL_END_RE = / C[BS]\d+ $/;

function matchStrong(
  text: string,
  i: number,
  resolver?: MentionResolver,
  ctx: ParseCtx = CHAT_CTX,
): InlineMatch | null {
  if (text.slice(i, i + 2) !== '**') return null;
  const end = text.indexOf('**', i + 2);
  if (end === -1 || end === i + 2) return null;
  if (!hugsContent(text, i + 2, end)) return null;
  const inner = text.slice(i + 2, end);
  return {
    markup: `<strong>${processInline(inner, resolver, ctx)}</strong>`,
    next: end + 2,
  };
}

function matchEm(
  text: string,
  i: number,
  resolver?: MentionResolver,
  ctx: ParseCtx = CHAT_CTX,
): InlineMatch | null {
  const ch = text[i];
  if (ch !== '*' && ch !== '_') return null;
  // Reject `_` mid-word ("snake_case") — Discord doesn't either.
  if (ch === '_' && i > 0 && /[A-Za-z0-9]/.test(text[i - 1]!)) return null;
  const end = text.indexOf(ch, i + 1);
  if (end === -1 || end === i + 1) return null;
  if (ch === '_' && /[A-Za-z0-9]/.test(text[end + 1] ?? '')) return null;
  if (!hugsContent(text, i + 1, end)) return null;
  const inner = text.slice(i + 1, end);
  return {
    markup: `<em>${processInline(inner, resolver, ctx)}</em>`,
    next: end + 1,
  };
}

function matchStrike(
  text: string,
  i: number,
  resolver?: MentionResolver,
  ctx: ParseCtx = CHAT_CTX,
): InlineMatch | null {
  if (text.slice(i, i + 2) !== '~~') return null;
  const end = text.indexOf('~~', i + 2);
  if (end === -1) return null;
  const inner = text.slice(i + 2, end);
  return {
    markup: `<strike>${processInline(inner, resolver, ctx)}</strike>`,
    next: end + 2,
  };
}
