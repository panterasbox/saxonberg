/**
 * MML flatten serializer — walks a parsed MML tree and emits the
 * markdown-emphasis-preserving failsafe string. Each tag is replaced
 * by its defined flatten per the per-tag table below; unknown tags
 * fall back to their children's flatten (forward-compatible with
 * future tag additions).
 *
 * The flatten serializer is the inverse of `markdownToMml` for the
 * Discord-subset tags — round-trip tests gate this contract.
 *
 * Distinct from `stripTags` (markdown-stripping plain-mode collapse,
 * still on the `Mml` class) — flatten preserves emphasis markdown
 * (`<strong>` → `**...**`), strip removes it.
 */

import { parseToTree, type MmlNode } from './tree';

/** What a flatten does with a spoiler: says what it covers, or keeps the tag, so a later reader still opens it themselves. */
export type FlattenSpoilers = 'open' | 'folded';

/** Flatten a full MML body string by parsing + walking. */
export function flatten(body: string, spoilers: FlattenSpoilers = 'open'): string {
  return flattenNodes(parseToTree(body), spoilers);
}

function flattenNodes(nodes: MmlNode[], spoilers: FlattenSpoilers): string {
  return nodes.map((n) => flattenNode(n, spoilers)).join('');
}

function flattenNode(n: MmlNode, spoilers: FlattenSpoilers): string {
  if (n.kind === 'text') return n.text;
  // One fold covers everything in it, a fold within a fold included.
  const inner = flattenNodes(n.children, n.tag === 'spoiler' ? 'open' : spoilers);
  switch (n.tag) {
    case 'strong':
      return `**${inner}**`;
    case 'em':
      return `*${inner}*`;
    case 'code':
      return `\`${inner}\``;
    case 'pre':
      return `\`\`\`${inner}\`\`\``;
    case 'blockquote':
      return inner
        .split('\n')
        .map((line) => (line.length ? `> ${line}` : '>'))
        .join('\n');
    case 'strike':
      return `~~${inner}~~`;
    case 'list': {
      const ordered = n.attrs.ordered === 'true';
      const items = n.children.filter(
        (c): c is Extract<MmlNode, { kind: 'tag' }> =>
          c.kind === 'tag' && c.tag === 'li',
      );
      return items
        .map((li, idx) => {
          // An item's children split in two: its own inline content,
          // and any nested `<list>`. The nested list flattens to its
          // own dash-lines, which get one level of indent so depth
          // survives the projection and the result re-parses (in the
          // article dialect) to the same tree.
          const own = li.children.filter(
            (c) => !(c.kind === 'tag' && c.tag === 'list'),
          );
          const nested = li.children.filter(
            (c): c is Extract<MmlNode, { kind: 'tag' }> =>
              c.kind === 'tag' && c.tag === 'list',
          );
          const marker = ordered ? `${idx + 1}. ` : '- ';
          const lines = [`${marker}${flattenNodes(own, spoilers)}`];
          for (const sub of nested) {
            for (const line of flattenNode(sub, spoilers).split('\n')) {
              lines.push(`  ${line}`);
            }
          }
          return lines.join('\n');
        })
        .join('\n');
    }
    case 'li':
      // Should only be reached if a stray `<li>` appears outside a
      // `<list>` — emit a dashed line as the safest failsafe.
      return `- ${inner}`;
    // ── Long-form (the wiki build) ──
    // Headings flatten to their ATX markdown form, carrying the sticky
    // anchor in the `{#id}` suffix `parseMarkdown` round-trips. The
    // anchor is part of the source (docs/subsystems/wiki.md § anchors),
    // so dropping it here would break citation round-trip.
    case 'h1':
    case 'h2':
    case 'h3': {
      const hashes = '#'.repeat(Number(n.tag.slice(1)));
      const anchor = n.attrs.anchor ? ` {#${n.attrs.anchor}}` : '';
      return `${hashes} ${inner}${anchor}`;
    }
    case 'table': {
      const rows = n.children.filter(
        (c): c is Extract<MmlNode, { kind: 'tag' }> =>
          c.kind === 'tag' && c.tag === 'tr',
      );
      if (rows.length === 0) return '';
      const lines: string[] = [];
      rows.forEach((row, idx) => {
        const cells = row.children.filter(
          (c): c is Extract<MmlNode, { kind: 'tag' }> =>
            c.kind === 'tag' && (c.tag === 'th' || c.tag === 'td'),
        );
        lines.push(`| ${cells.map((c) => flattenNodes(c.children, spoilers)).join(' | ')} |`);
        // A header row is followed by the separator that makes the
        // result re-parse as a table (the round-trip contract).
        const isHeader = cells.some((c) => c.tag === 'th');
        if (idx === 0 && isHeader) {
          lines.push(`|${cells.map(() => ' --- ').join('|')}|`);
        }
      });
      return lines.join('\n');
    }
    case 'tr':
      // Stray `<tr>` outside a `<table>` — emit one pipe row.
      return `| ${inner} |`;
    case 'th':
    case 'td':
      return inner;
    // A spoiler's flatten is its CONTENT, not a marker. Flatten is a
    // failsafe projection of an already-gated body: by the time any
    // body reaches it the renderer has deleted what the reader may not
    // see (criterion 24), so what remains is readable by construction.
    // Emitting `[spoiler]` here would hide text the reader is entitled
    // to on exactly the surfaces that have no client to un-hide it.
    //
    // ⭐ `folded` is for words that are KEPT and shown by the client later (a
    // message on the phone's list): the literal tag a writer types, which the
    // client folds again.
    case 'spoiler':
      return spoilers === 'open' ? inner : `<spoiler level="${n.attrs.level ?? '1'}">${inner}</spoiler>`;
    // A reference flattens to its label; a `web` one adds its domain,
    // `label (domain)`, so a terminal reader sees where it goes (forums D6).
    case 'ref': {
      if (n.attrs.kind !== 'web') return inner;
      const domain = webDomain(n.attrs.to ?? '');
      return domain === null ? inner : `${inner} (${domain})`;
    }
    // Identity / role / inline tags: children verbatim. The
    // tagging layer is for rendering; flatten just emits the
    // already-escaped text.
    //
    // `quantity` rides this branch deliberately rather than taking a
    // case of its own: its children ARE the server's own rendering of
    // the reading ("1240 °C"), so children-verbatim is exactly the
    // required failsafe — a bare telnet client reads the same prose it
    // always did. Pinned by a test so a case added above cannot
    // silently change it. `when` rides it for the same reason: its children
    // are the server's words for the instant (front-page D4).
    default:
      return inner;
  }
}

/** A web reference's host without `www.`, or null when `to` is not an http(s) URL. */
function webDomain(to: string): string | null {
  try {
    const url = new URL(to);
    if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
    return url.hostname.replace(/^www\./, '') || null;
  } catch {
    // @quiet not silent: a target that is not a URL flattens to its label alone
    return null;
  }
}
