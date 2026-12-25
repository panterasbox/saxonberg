/**
 * Markdown ⇄ the editor's document (forums D22) — the server's ARTICLE
 * dialect, read and written exactly.
 *
 * ⭐ The editor's output is markdown, not MML: the server converts it as it
 * always has (`api/mml/markdown.ts`), so what the editor sends is what the
 * same converter would have made of the same keystrokes typed at the
 * command line. That only holds if this file reads the dialect the way the
 * server does, so it mirrors the server's grammar line for line — the
 * block walk (headings 1–3 with `{#anchor}`, pipe tables whose second row
 * may be the header separator, `>` runs, indent-nested lists, paragraphs a
 * block start ends) and the inline order (code first; then links, `@words`,
 * `~~`, `**`, `*`/`_` with delimiters that hug their content).
 *
 * ⚠ Not CommonMark, so not `prosemirror-markdown` (markdown-it): the dialect
 * has no backslash escape, no setext heading, no `*` list, no lazy
 * continuation — a CommonMark serializer would write `\*` the server shows
 * literally.
 *
 * ⭐ Byte-stable by construction: `serialize(parse(md)) === md` for every
 * input the `rich` policy admits (the spike's test). What the round trip
 * needs and the screen does not show rides attributes that never render —
 * `gap`, an italic's `delim`, a table's `aligns`, a code block's `inline`.
 * What the editor does NOT parse into structure it keeps as text: a typed
 * `@word` or `[[title]]` (the server resolves it), a literal tag, a
 * `[label](uri)` — each written back exactly as it came.
 */

import type { JSONContent } from '@tiptap/core';
import type { Node as PMNode, Mark as PMMark } from '@tiptap/pm/model';

/* ── reading ─────────────────────────────────────────────────────────── */

/** A code span's or block's stand-in while the rest is read (private-use, never typed). */
const SPAN = '';
const BLOCK = '';

const HEADING_RE = /^(#{1,3})\s+(.*)$/;
const ANCHOR_SUFFIX_RE = /\{#([A-Za-z0-9][A-Za-z0-9-]*)\}\s*$/;
const NESTED_ITEM_RE = /^(\s*)(?:-|\d+\.)\s+/;
const QUOTE_RE = /^>\s?/;
const WELL_FORMED_TAG_RE =
  /^<\/?([A-Za-z][A-Za-z0-9-]*)((?:\s+[A-Za-z_][\w.:-]*(?:\s*=\s*(?:"[^"<>]*"|'[^'<>]*'|[^\s"'<>`=]+))?)*)\s*\/?>$/;
const SPOILER_OPEN_RE = /^<spoiler(?:\s+level\s*=\s*"(\d+)")?\s*>/;

function isTableRow(line: string): boolean {
  return /^\s*\|/.test(line);
}
function isSeparatorRow(line: string): boolean {
  return /^\s*\|(?:\s*:?-+:?\s*\|)+\s*$/.test(line);
}
function splitCells(line: string): string[] {
  return line
    .trim()
    .replace(/^\|/, '')
    .replace(/\|$/, '')
    .split('|')
    .map((c) => c.trim());
}
/** A line that is one code block's stand-in and nothing else. */
function isBlockLine(line: string): boolean {
  return new RegExp(`^\\s*${BLOCK}\\d+${BLOCK}\\s*$`).test(line);
}
function startsBlock(line: string): boolean {
  return (
    QUOTE_RE.test(line) ||
    /^-\s+/.test(line) ||
    /^\d+\.\s+/.test(line) ||
    HEADING_RE.test(line) ||
    isTableRow(line) ||
    NESTED_ITEM_RE.test(line) ||
    isBlockLine(line)
  );
}

interface Stash {
  blocks: string[];
  spans: string[];
}

type MarkJSON = { type: string; attrs?: Record<string, unknown> };

/**
 * Read a markdown body into the editor's document. Never throws: anything
 * the dialect does not structure stays text.
 */
export function parseMarkdown(markdown: string): JSONContent {
  const stash: Stash = { blocks: [], spans: [] };
  // Phase 1, as the server: code blocks, then code spans, out of the way.
  let working = markdown.replace(/```([\s\S]*?)```/g, (_, content: string) => {
    stash.blocks.push(content);
    return `${BLOCK}${stash.blocks.length - 1}${BLOCK}`;
  });
  working = working.replace(/(`+)([^\n]*?)\1(?!`)/g, (all, ticks: string) => {
    stash.spans.push(all);
    void ticks;
    return `${SPAN}${stash.spans.length - 1}${SPAN}`;
  });

  const lines = working.split('\n');
  const content: JSONContent[] = [];
  let gap = 0;
  const push = (node: JSONContent): void => {
    node.attrs = { ...(node.attrs ?? {}), gap };
    content.push(node);
    gap = 0;
  };
  let i = 0;
  while (i < lines.length) {
    const line = lines[i]!;
    if (line.trim() === '') {
      gap++;
      i++;
      continue;
    }
    if (isBlockLine(line)) {
      const n = Number(line.trim().slice(1, -1));
      push(codeBlockOf(stash.blocks[n] ?? ''));
      i++;
      continue;
    }
    const heading = HEADING_RE.exec(line);
    if (heading) {
      const rest = heading[2]!;
      const anchor = ANCHOR_SUFFIX_RE.exec(rest);
      const text = (anchor ? rest.slice(0, anchor.index) : rest).trimEnd();
      push({
        type: 'heading',
        attrs: { level: heading[1]!.length, anchor: anchor?.[1] ?? null },
        content: inline(text, stash),
      });
      i++;
      continue;
    }
    if (isTableRow(line)) {
      const rows: string[] = [];
      while (i < lines.length && isTableRow(lines[i]!)) rows.push(lines[i++]!);
      push(tableOf(rows, stash));
      continue;
    }
    if (QUOTE_RE.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && QUOTE_RE.test(lines[i]!)) quote.push(lines[i++]!.replace(QUOTE_RE, ''));
      push(quoteOf(quote, stash));
      continue;
    }
    if (NESTED_ITEM_RE.test(line)) {
      const items: string[] = [];
      while (i < lines.length && NESTED_ITEM_RE.test(lines[i]!)) items.push(lines[i++]!);
      push(listOf(items, stash));
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i]!.trim() !== '' && (para.length === 0 || !startsBlock(lines[i]!))) {
      para.push(lines[i++]!);
    }
    push({ type: 'paragraph', content: inline(para.join('\n'), stash) });
  }
  if (content.length === 0) content.push({ type: 'paragraph', attrs: { gap: 0 } });
  return { type: 'doc', content };
}

function codeBlockOf(raw: string): JSONContent {
  // A fenced block written on its own lines keeps its text without the two newlines.
  const fenced = raw.length >= 2 && raw.startsWith('\n') && raw.endsWith('\n');
  const text = fenced ? raw.slice(1, -1) : raw;
  return {
    type: 'codeBlock',
    attrs: { inline: !fenced },
    ...(text ? { content: [{ type: 'text', text }] } : {}),
  };
}

function cellOf(type: string, text: string, stash: Stash): JSONContent {
  return { type, content: [{ type: 'paragraph', content: inline(text, stash) }] };
}

function tableOf(rows: string[], stash: Stash): JSONContent {
  const header = rows.length > 1 && isSeparatorRow(rows[1]!);
  const aligns = header ? splitCells(rows[1]!) : null;
  const body = rows.filter((r) => !isSeparatorRow(r));
  return {
    type: 'table',
    attrs: { aligns },
    content: body.map((row, idx) => ({
      type: 'tableRow',
      content: splitCells(row).map((c) => cellOf(header && idx === 0 ? 'tableHeader' : 'tableCell', c, stash)),
    })),
  };
}

function quoteOf(lines: string[], stash: Stash): JSONContent {
  // An empty `>` line parts two paragraphs of one quote; each line is read on its own, as the server reads it.
  const paras: string[][] = [[]];
  for (const l of lines) {
    if (l.trim() === '') paras.push([]);
    else paras[paras.length - 1]!.push(l);
  }
  return {
    type: 'blockquote',
    content: paras.map((p) => {
      const out: JSONContent[] = [];
      p.forEach((l, n) => {
        if (n > 0) out.push({ type: 'hardBreak' });
        out.push(...inline(l, stash));
      });
      return { type: 'paragraph', content: out };
    }),
  };
}

function listOf(lines: string[], stash: Stash): JSONContent {
  interface Item {
    text: string;
    ordered: boolean;
    children: Item[];
  }
  const roots: Item[] = [];
  const stack: { indent: number; items: Item[] }[] = [{ indent: -1, items: roots }];
  for (const line of lines) {
    const m = /^(\s*)(-|\d+\.)\s+(.*)$/.exec(line);
    if (!m) continue;
    const item: Item = { text: m[3]!, ordered: m[2] !== '-', children: [] };
    while (stack.length > 1 && m[1]!.length <= stack[stack.length - 1]!.indent) stack.pop();
    stack[stack.length - 1]!.items.push(item);
    stack.push({ indent: m[1]!.length, items: item.children });
  }
  const emit = (items: Item[]): JSONContent => ({
    type: items[0]!.ordered ? 'orderedList' : 'bulletList',
    content: items.map((it) => ({
      type: 'listItem',
      content: [
        { type: 'paragraph', content: inline(it.text, stash) },
        ...(it.children.length > 0 ? [emit(it.children)] : []),
      ],
    })),
  });
  return emit(roots);
}

/** Whether an emphasis run's delimiters hug its content (the server's `hugsContent`). */
function hugs(text: string, start: number, end: number): boolean {
  return !/\s/.test(text[start] ?? '') && !/\s/.test(text[end - 1] ?? '');
}

/** One run of inline text, as the server's `processInline` reads it. */
function inline(text: string, stash: Stash, marks: MarkJSON[] = []): JSONContent[] {
  const out: JSONContent[] = [];
  let plain = '';
  const flush = (): void => {
    if (plain === '') return;
    const parts = plain.split('\n');
    parts.forEach((p, n) => {
      if (n > 0) out.push(withMarks({ type: 'hardBreak' }, marks));
      if (p !== '') out.push(...textWithSpans(p, stash, marks));
    });
    plain = '';
  };
  let i = 0;
  while (i < text.length) {
    const ch = text[i]!;
    if (ch === '<') {
      const spoiler = SPOILER_OPEN_RE.exec(text.slice(i));
      const close = spoiler ? text.indexOf('</spoiler>', i + spoiler[0].length) : -1;
      if (spoiler && close !== -1) {
        flush();
        const level = spoiler[1] === undefined ? null : Number(spoiler[1]);
        const inner = text.slice(i + spoiler[0].length, close);
        out.push(...inline(inner, stash, [...marks, { type: 'spoiler', attrs: { level } }]));
        i = close + '</spoiler>'.length;
        continue;
      }
      const tag = literalTagAt(text, i);
      if (tag !== null) {
        plain += text.slice(i, tag);
        i = tag;
        continue;
      }
    }
    const atom = atomAt(text, i);
    if (atom !== null) {
      plain += text.slice(i, atom);
      i = atom;
      continue;
    }
    const em = emphasisAt(text, i);
    if (em !== null) {
      flush();
      out.push(...inline(text.slice(em.from, em.to), stash, [...marks, em.mark]));
      i = em.next;
      continue;
    }
    plain += ch;
    i++;
  }
  flush();
  return out;
}

/** A tag written literally (kept as text, as the server passes or escapes it): the end of it, or null. */
function literalTagAt(text: string, i: number): number | null {
  const close = text.indexOf('>', i + 1);
  if (close === -1) return null;
  const m = WELL_FORMED_TAG_RE.exec(text.slice(i, close + 1));
  if (!m) return null;
  const name = m[1]!.toLowerCase();
  if (!text.startsWith('</', i) && (name === 'code' || name === 'pre')) {
    const end = text.indexOf(`</${name}>`, close + 1);
    if (end !== -1) return end + name.length + 3;
  }
  return close + 1;
}

/**
 * Something the server reads before emphasis and the editor keeps as text:
 * a `[label](uri)` and an `@word` (the stamp resolves the word; only a
 * picked mention is an atom). The end of it, or null.
 */
function atomAt(text: string, i: number): number | null {
  if (text[i] === '[') {
    const bracket = text.indexOf(']', i + 1);
    if (bracket !== -1 && text[bracket + 1] === '(') {
      let depth = 1;
      for (let p = bracket + 2; p < text.length; p++) {
        if (text[p] === '(') depth++;
        else if (text[p] === ')' && --depth === 0) return p + 1;
      }
    }
    return null;
  }
  if (text[i] === '@' && !(i > 0 && /[A-Za-z0-9]/.test(text[i - 1]!))) {
    const m = /^@[A-Za-z][A-Za-z0-9'-]*/.exec(text.slice(i));
    if (m) return i + m[0].length;
  }
  return null;
}

/** `~~`, `**`, `*` / `_` at `i`, as the server matches them. */
function emphasisAt(text: string, i: number): { mark: MarkJSON; from: number; to: number; next: number } | null {
  if (text.startsWith('~~', i)) {
    const end = text.indexOf('~~', i + 2);
    if (end !== -1) return { mark: { type: 'strike' }, from: i + 2, to: end, next: end + 2 };
  }
  if (text.startsWith('**', i)) {
    const end = text.indexOf('**', i + 2);
    if (end !== -1 && end !== i + 2 && hugs(text, i + 2, end)) {
      return { mark: { type: 'bold' }, from: i + 2, to: end, next: end + 2 };
    }
  }
  const ch = text[i];
  if (ch === '*' || ch === '_') {
    if (ch === '_' && i > 0 && /[A-Za-z0-9]/.test(text[i - 1]!)) return null;
    const end = text.indexOf(ch, i + 1);
    if (end === -1 || end === i + 1) return null;
    if (ch === '_' && /[A-Za-z0-9]/.test(text[end + 1] ?? '')) return null;
    if (!hugs(text, i + 1, end)) return null;
    return { mark: { type: 'italic', attrs: { delim: ch } }, from: i + 1, to: end, next: end + 1 };
  }
  return null;
}

/** Plain text with its code-span stand-ins put back: a span is code-marked text. */
function textWithSpans(text: string, stash: Stash, marks: MarkJSON[]): JSONContent[] {
  const out: JSONContent[] = [];
  const re = new RegExp(`${SPAN}(\\d+)${SPAN}|${BLOCK}(\\d+)${BLOCK}`, 'g');
  let at = 0;
  let m: RegExpExecArray | null;
  const text_ = (t: string, ms: MarkJSON[]): void => {
    if (t !== '') out.push(withMarks({ type: 'text', text: t }, ms));
  };
  while ((m = re.exec(text)) !== null) {
    text_(text.slice(at, m.index), marks);
    if (m[1] !== undefined) {
      const raw = stash.spans[Number(m[1])] ?? '';
      const span = /^(`+)([^\n]*?)\1$/.exec(raw);
      const ticks = span?.[1] ?? '';
      let inner = span?.[2] ?? raw;
      if (inner.length > 2 && inner.startsWith(' ') && inner.endsWith(' ')) inner = inner.slice(1, -1);
      // A span the server would not read back the same way is kept as typed.
      if (ticks.length >= 3 || inner === '' || codeSpan(inner) !== raw) text_(raw, marks);
      else text_(inner, [...marks, { type: 'code' }]);
    } else {
      // A fenced block inside a line is the server's `<pre>`; the editor keeps it as typed.
      text_('```' + (stash.blocks[Number(m[2])] ?? '') + '```', marks);
    }
    at = m.index + m[0].length;
  }
  text_(text.slice(at), marks);
  return out;
}

function withMarks(node: JSONContent, marks: MarkJSON[]): JSONContent {
  return marks.length > 0 ? { ...node, marks: marks.map((m) => ({ ...m })) } : node;
}

/* ── writing ─────────────────────────────────────────────────────────── */

/** A code span the server reads back as exactly `content`. */
function codeSpan(content: string): string {
  let longest = 0;
  for (const run of content.match(/`+/g) ?? []) longest = Math.max(longest, run.length);
  const ticks = '`'.repeat(longest + 1);
  const pad = content.startsWith('`') || content.endsWith('`') || (content.startsWith(' ') && content.endsWith(' ') && content.length > 0);
  return pad ? `${ticks} ${content} ${ticks}` : `${ticks}${content}${ticks}`;
}

function openMark(mark: PMMark): string {
  switch (mark.type.name) {
    case 'bold':
      return '**';
    case 'italic':
      return mark.attrs.delim === '_' ? '_' : '*';
    case 'strike':
      return '~~';
    case 'spoiler':
      return mark.attrs.level === null || mark.attrs.level === undefined
        ? '<spoiler>'
        : `<spoiler level="${String(mark.attrs.level)}">`;
    default:
      return '';
  }
}

function closeMark(mark: PMMark): string {
  return mark.type.name === 'spoiler' ? '</spoiler>' : openMark(mark);
}

/** What an inline atom writes. */
function atomText(node: PMNode): string {
  if (node.type.name === 'mention') return `@${String(node.attrs.label ?? '')}`;
  if (node.type.name === 'reference') return `[[${String(node.attrs.write ?? '')}]]`;
  if (node.type.name === 'hardBreak') return '\n';
  return node.textContent;
}

/**
 * An inline run (a paragraph's, a heading's, a cell's) as markdown. Marks
 * are kept open across children while they last — `*a **b** c*` writes
 * back as it was read — and a code mark is written as its span, inside
 * whatever else is open.
 */
function serializeInline(parent: PMNode): string {
  let out = '';
  const active: PMMark[] = [];
  parent.forEach((child) => {
    const marks = child.marks.filter((m) => m.type.name !== 'code');
    // Keep the longest run of open marks the child still carries; close the rest.
    let keep = 0;
    while (keep < active.length && marks.some((m) => m.eq(active[keep]!))) keep++;
    while (active.length > keep) out += closeMark(active.pop()!);
    for (const m of marks) {
      if (!active.some((a) => a.eq(m))) {
        out += openMark(m);
        active.push(m);
      }
    }
    const isCode = child.marks.some((m) => m.type.name === 'code');
    out += child.isText ? (isCode ? codeSpan(child.text ?? '') : (child.text ?? '')) : atomText(child);
  });
  while (active.length > 0) out += closeMark(active.pop()!);
  return out;
}

/** A block's own lines, without the blank lines before it. */
function serializeBlock(node: PMNode, depth = 0): string[] {
  switch (node.type.name) {
    case 'paragraph':
      return serializeInline(node).split('\n');
    case 'heading': {
      const anchor = node.attrs.anchor ? ` {#${String(node.attrs.anchor)}}` : '';
      return [`${'#'.repeat(Number(node.attrs.level) || 1)} ${serializeInline(node)}${anchor}`];
    }
    case 'codeBlock':
      return node.attrs.inline
        ? ['```' + node.textContent + '```']
        : ['```', ...node.textContent.split('\n'), '```'];
    case 'blockquote': {
      const lines: string[] = [];
      node.forEach((p, _o, n) => {
        if (n > 0) lines.push('>');
        for (const l of p.isTextblock ? serializeInline(p).split('\n') : serializeBlock(p)) {
          lines.push(l === '' ? '>' : `> ${l}`);
        }
      });
      return lines;
    }
    case 'bulletList':
    case 'orderedList': {
      const lines: string[] = [];
      let n = 0;
      node.forEach((item) => {
        n++;
        const marker = node.type.name === 'orderedList' ? `${n}.` : '-';
        const words: string[] = [];
        const nested: string[] = [];
        item.forEach((part) => {
          if (part.type.name === 'bulletList' || part.type.name === 'orderedList') nested.push(...serializeBlock(part, depth + 1));
          else if (part.isTextblock) words.push(serializeInline(part).replace(/\n/g, ' '));
        });
        lines.push(`${'  '.repeat(depth)}${marker} ${words.join(' ')}`, ...nested);
      });
      return lines;
    }
    case 'table': {
      const lines: string[] = [];
      const aligns = Array.isArray(node.attrs.aligns) ? (node.attrs.aligns as string[]) : null;
      node.forEach((row, _o, r) => {
        const cells: string[] = [];
        let header = false;
        row.forEach((cell) => {
          if (cell.type.name === 'tableHeader') header = true;
          const words: string[] = [];
          cell.forEach((p) => {
            if (p.isTextblock) words.push(serializeInline(p).replace(/\n/g, ' '));
          });
          cells.push(words.join(' '));
        });
        lines.push(`| ${cells.join(' | ')} |`);
        if (r === 0 && header) {
          lines.push(`| ${cells.map((_c, k) => aligns?.[k] ?? '---').join(' | ')} |`);
        }
      });
      return lines;
    }
    default:
      return node.isTextblock ? serializeInline(node).split('\n') : [node.textContent];
  }
}

/**
 * ⭐ The document as markdown the server's article dialect reads back as
 * this document. Blocks are parted by their `gap` (blank lines) — one for a
 * block the author made, as many as were read for one that was parsed.
 */
export function serializeMarkdown(doc: PMNode): string {
  const lines: string[] = [];
  doc.forEach((block, _o, n) => {
    const gap = typeof block.attrs.gap === 'number' ? block.attrs.gap : n === 0 ? 0 : 1;
    for (let k = 0; k < gap; k++) lines.push('');
    lines.push(...serializeBlock(block));
  });
  return lines.join('\n');
}

/**
 * The mentions picked from the list — the typed word and the person — for
 * the command's `picks` side-channel (D7: the stamp validates each).
 */
export function picksOf(doc: PMNode): { word: string; who: string }[] {
  const out: { word: string; who: string }[] = [];
  doc.descendants((node) => {
    if (node.type.name === 'mention' && typeof node.attrs.id === 'string' && typeof node.attrs.label === 'string') {
      if (!out.some((p) => p.word === node.attrs.label && p.who === node.attrs.id)) {
        out.push({ word: node.attrs.label as string, who: node.attrs.id as string });
      }
    }
    return true;
  });
  return out;
}
