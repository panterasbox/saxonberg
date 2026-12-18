/**
 * msh — Mud SHell. The framework's default command parser.
 *
 * Wraps `CommandLineApi.parsePipeline` as a `Parser`. Returns a
 * `parsed` result so the dispatcher runs the full match → assemble
 * → resolve → execute pipeline.
 *
 * One pre-tokenization hook lives here: the emote sigils (the
 * 2026-11-08 reversal, emotes-slate § "Reversal: emotes leave the verb
 * space; the sigil decides"). One meaning per sigil, no guessing:
 *
 * - `;word …` (and `emote ;word …`) names a CATALOG emote. The sigil is
 *   stripped and the `ParsedCommand` carries `emotePrefixed: true`; the
 *   router dispatches it as an emote before any verb is matched, and a
 *   miss refuses — never a silent fall to free text.
 * - `:text` (and `emote :text`) is FREE-FORM, word for word: it parses
 *   as `emote text`.
 *
 * A bare word is never an emote: `smile` is whatever the verb space says.
 * The sigil must be followed by a word character (alpha / underscore), so
 * `:)` and `: hi` are not emotes.
 */

import { CommandLineApi } from '../../../api/command-line';
import type { Parser, ParserContext, ParseResult } from '../../../api/command';

/** A sigil line: an optional `emote `, then `;` or `:` before a word. */
const SIGIL_LINE = /^\s*(?:emote\s+)?([:;])(?=[A-Za-z_])/;

/**
 * True when `s` is an emote sigil line — `;word`, `:text`, or either
 * after `emote `. Whitespace, punctuation, or end-of-input after the
 * sigil all reject it.
 */
// eslint-disable-next-line no-restricted-syntax -- documented exception: test-only export (white-box parser test); the msh Parser below uses it internally. See architecture.md § sanctioned-exception registry.
export function detectEmotePrefix(s: string): boolean {
  return SIGIL_LINE.test(s);
}

/**
 * The command a sigil line stands for: `;wave iffy` → `wave iffy` (a
 * catalog emote, flagged by the parser); `:grins.` → `emote grins.` (free
 * form). Anything else comes back unchanged.
 */
// eslint-disable-next-line no-restricted-syntax -- documented exception: test-only export (white-box parser test); the msh Parser below uses it internally. See architecture.md § sanctioned-exception registry.
export function stripEmotePrefix(s: string): string {
  const m = SIGIL_LINE.exec(s);
  if (!m) return s;
  const rest = s.slice(m[0].length);
  return m[1] === ':' ? `emote ${rest}` : rest;
}

// `satisfies`, not a `Parser` annotation: msh is synchronous and reads no
// context, so a caller re-parsing a line (an alias body) calls it directly.
const msh = {
  name: 'msh',

  parse(text: string, _context?: ParserContext): ParseResult {
    const catalog = SIGIL_LINE.exec(text)?.[1] === ';';
    const cleaned = stripEmotePrefix(text);

    let pipeline;
    try {
      pipeline = CommandLineApi.parsePipeline(cleaned);
    } catch (err) {
      return {
        error:
          err instanceof Error ? err.message : 'Command execution failed',
      };
    }
    const parsed = pipeline.commands[0];
    if (!parsed || !parsed.verb) {
      return { error: 'No command entered' };
    }
    if (catalog) {
      parsed.emotePrefixed = true;
    }
    return { parsed };
  },
} satisfies Parser;

export default msh;
