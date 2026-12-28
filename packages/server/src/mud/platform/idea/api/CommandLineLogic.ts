// CommandLineLogic — the hot-reloadable logic singleton behind
// CommandLineApi. (Doc comment on the class below so @internal lands on
// the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type {
  RawToken,
  ParsedCommand,
  ParsedPipeline,
} from '../../../api/command-line';

const CommandLineApiCallers = SecurityPolicies.FromModule('/api/command-line#CommandLineApi'
);

/* ─────────────────── Internal lexeme stage ─────────────────── */

/**
 * Low-level lexeme. The first stage flattens input into a stream of
 * tokens (verbatim source slices) and unquoted-pipe markers. Pipe
 * splitting and option classification both consume this stream.
 */
type Lexeme =
  | { kind: 'token'; value: string; raw: string; pos: number }
  | { kind: 'pipe'; pos: number };

/** Whitespace per §1.1 of the spec — collapses on token boundaries. */
function isWhitespace(ch: string | undefined): boolean {
  return ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r';
}

/**
 * Process escape sequences inside a `"..."` body. Recognized escapes:
 *   \"  \\  \n  \t  \r
 * Anything else stays verbatim with the leading `\` (existing parser
 * behaviour, kept).
 *
 * Returns the unescaped value plus the index *after* the closing `"`
 * (or end-of-input if the quote was never closed — lenient).
 */
function readDoubleQuoted(
  input: string,
  pos: number
): { value: string; next: number } {
  // Caller has confirmed input[pos] === '"'.
  let i = pos + 1;
  let out = '';
  while (i < input.length) {
    const c = input[i]!;
    if (c === '"') return { value: out, next: i + 1 };
    if (c === '\\' && i + 1 < input.length) {
      const next = input[i + 1]!;
      switch (next) {
        case '"':
          out += '"';
          break;
        case '\\':
          out += '\\';
          break;
        case 'n':
          out += '\n';
          break;
        case 't':
          out += '\t';
          break;
        case 'r':
          out += '\r';
          break;
        default:
          out += '\\' + next;
          break;
      }
      i += 2;
      continue;
    }
    out += c;
    i++;
  }
  return { value: out, next: input.length };
}

/**
 * Outside-quote escapes. The escapable set is the small one from the
 * spec (whitespace, `\`, `"`, `|`); any other `\X` keeps `\` plus `X`
 * verbatim.
 */
function consumeUnquotedEscape(
  input: string,
  pos: number
): { value: string; next: number } {
  // Caller has confirmed input[pos] === '\\'.
  if (pos + 1 >= input.length) {
    return { value: '\\', next: pos + 1 };
  }
  const next = input[pos + 1]!;
  if (
    next === '\\' ||
    next === '"' ||
    next === '|' ||
    next === ' ' ||
    next === '\t' ||
    next === '\n' ||
    next === '\r'
  ) {
    return { value: next, next: pos + 2 };
  }
  return { value: '\\' + next, next: pos + 2 };
}

/**
 * Walk the input and yield lexemes. Token boundaries are unquoted
 * whitespace or unquoted `|`. Adjacent quoted/unquoted segments glue
 * into a single token (bash convention).
 */
function lex(input: string): Lexeme[] {
  const out: Lexeme[] = [];
  let i = 0;

  while (i < input.length) {
    while (i < input.length && isWhitespace(input[i])) i++;
    if (i >= input.length) break;

    if (input[i] === '|') {
      out.push({ kind: 'pipe', pos: i });
      i++;
      continue;
    }

    const start = i;
    let value = '';
    while (i < input.length) {
      const c = input[i]!;
      if (isWhitespace(c) || c === '|') break;
      if (c === '"') {
        const r = readDoubleQuoted(input, i);
        value += r.value;
        i = r.next;
        continue;
      }
      if (c === '\\') {
        const r = consumeUnquotedEscape(input, i);
        value += r.value;
        i = r.next;
        continue;
      }
      value += c;
      i++;
    }
    out.push({
      kind: 'token',
      value,
      raw: input.substring(start, i),
      pos: start,
    });
  }

  return out;
}

/**
 * Split a lexeme stream on unquoted-pipe markers. Each chunk carries the
 * source slice from just-after the previous pipe (or 0) up to
 * just-before the next pipe (or end). The slice is what the greedy field
 * grabs verbatim.
 */
function splitOnPipe(
  input: string,
  lexemes: Lexeme[]
): { tokens: Lexeme[]; source: string; start: number }[] {
  const chunks: { tokens: Lexeme[]; source: string; start: number }[] = [];
  let cursor = 0;
  let acc: Lexeme[] = [];

  for (const lx of lexemes) {
    if (lx.kind === 'pipe') {
      chunks.push({
        tokens: acc,
        source: input.substring(cursor, lx.pos),
        start: cursor,
      });
      cursor = lx.pos + 1;
      acc = [];
      continue;
    }
    acc.push(lx);
  }
  chunks.push({
    tokens: acc,
    source: input.substring(cursor),
    start: cursor,
  });

  return chunks;
}

/**
 * Classify a token-only lexeme stream into typed `RawToken`s.
 * Verb-position rules: the first token must be a `word`. After a
 * stop-options (`--`) sentinel, every subsequent token is forced to
 * `word` regardless of leading characters. A token starts a flag stack
 * iff it matches `^-[A-Za-z][A-Za-z0-9]*$` — `-5`, `-3.14`, etc. are
 * positional.
 */
function classify(tokens: Lexeme[]): RawToken[] {
  const out: RawToken[] = [];
  let stopped = false;
  let isFirst = true;

  for (const lx of tokens) {
    if (lx.kind !== 'token') continue;
    const { value, raw, pos } = lx;

    if (stopped) {
      out.push({ kind: 'word', value, raw, pos });
      continue;
    }

    if (value === '--') {
      out.push({ kind: 'stop-options', raw, pos });
      stopped = true;
      isFirst = false;
      continue;
    }

    if (isFirst) {
      // The verb is always a word. If it leads with `-` or `--`, we
      // still emit a word so the matcher's "unknown command" path fires
      // with a useful summary instead of having the tokenizer reject it.
      out.push({ kind: 'word', value, raw, pos });
      isFirst = false;
      continue;
    }

    if (value.startsWith('--') && value.length > 2) {
      const body = value.slice(2);
      const eq = body.indexOf('=');
      const name = eq >= 0 ? body.slice(0, eq) : body;
      // Flag-name shape: alpha lead, then alpha/digit/hyphen.
      if (/^[A-Za-z][A-Za-z0-9-]*$/.test(name)) {
        if (eq >= 0) {
          out.push({
            kind: 'long-with-value',
            name,
            value: body.slice(eq + 1),
            raw,
            pos,
          });
        } else {
          out.push({ kind: 'long-flag', name, raw, pos });
        }
        continue;
      }
    }

    if (/^-[A-Za-z][A-Za-z0-9]*$/.test(value)) {
      out.push({
        kind: 'short-flags',
        flags: value.slice(1),
        raw,
        pos,
      });
      continue;
    }

    out.push({ kind: 'word', value, raw, pos });
  }

  return out;
}

function formatCommand(cmd: ParsedCommand): string {
  const tokens = cmd.rawTokens.map(formatToken);
  const head = cmd.rawTokens[0];
  // ⭐ `source::verb`: a token 0 that already carries this scope is
  // emitted verbatim (round-trip). A synthesized command — an alias
  // expansion — whose token 0 lacks it re-emits `source::verb`, the
  // source quoted when it needs to be (`"pocket watch"::wind`).
  if (cmd.scope !== undefined && head?.kind === 'word' && tokens.length > 0) {
    const split = splitVerbScope(head.raw, head.value);
    tokens[0] =
      split.scope === cmd.scope
        ? head.raw
        : `${quoteIfNeeded(cmd.scope)}::${quoteIfNeeded(split.verb)}`;
  }
  return tokens.join(' ');
}

/**
 * Split a verb token at its first `::` outside quotes (naming overhaul
 * D-B8): `watch::wind` → `{verb: 'wind', scope: 'watch'}`,
 * `me:i:watch::wind`, `"pocket watch"::wind`. MQL gives `::` no meaning, so
 * no real query contains one; a quoted name protects a literal. A token
 * with an empty side is not a split. Read off the RAW token, so a quoted
 * source keeps its own colons.
 */
function splitVerbScope(token: string, value: string): { verb: string; scope?: string } {
  // A leading `\` is the alias bypass, and belongs to the verb.
  const bypass = /^\\+/.exec(token)?.[0] ?? '';
  const raw = token.slice(bypass.length);
  let quote: string | null = null;
  for (let i = 0; i < raw.length - 1; i++) {
    const c = raw[i]!;
    if (quote !== null) {
      if (c === '\\') i++;
      else if (c === quote) quote = null;
      continue;
    }
    if (c === '"' || c === "'") {
      quote = c;
      continue;
    }
    if (c === ':' && raw[i + 1] === ':') {
      const scope = unquote(raw.slice(0, i));
      const verb = unquote(raw.slice(i + 2));
      if (scope.length === 0 || verb.length === 0) return { verb: value };
      return { verb: bypass === '' ? verb : `\\${verb}`, scope };
    }
  }
  return { verb: value };
}

/** A token's text with one pair of surrounding quotes removed. */
function unquote(text: string): string {
  const t = text.trim();
  if (t.length >= 2 && (t[0] === '"' || t[0] === "'") && t[t.length - 1] === t[0]) {
    return t.slice(1, -1).replace(/\\(.)/g, '$1');
  }
  return t;
}

function formatToken(t: RawToken): string {
  switch (t.kind) {
    case 'word':
      return quoteIfNeeded(t.value);
    case 'short-flags':
      return `-${t.flags}`;
    case 'long-flag':
      return `--${t.name}`;
    case 'long-with-value':
      return `--${t.name}=${quoteValueIfNeeded(t.value)}`;
    case 'stop-options':
      return '--';
  }
}

// A leading `'` is the say shortcut on a line's first token, so a word that
// really starts with one is quoted to stay a word.
const NEEDS_QUOTING_RE = /^'|[\s"\\|]/;

function quoteIfNeeded(value: string): string {
  if (value === '') return '""';
  if (!NEEDS_QUOTING_RE.test(value)) return value;
  return `"${escapeForDoubleQuote(value)}"`;
}

function quoteValueIfNeeded(value: string): string {
  // The leading `--name=` part is always plain; quoting kicks in for the
  // value only.
  if (value === '') return '';
  if (!NEEDS_QUOTING_RE.test(value)) return value;
  return `"${escapeForDoubleQuote(value)}"`;
}

function escapeForDoubleQuote(value: string): string {
  let out = '';
  for (const ch of value) {
    if (ch === '"') out += '\\"';
    else if (ch === '\\') out += '\\\\';
    else out += ch;
  }
  return out;
}

/**
 * ⭐ `'hello there` — the one sigil: a leading `'` on a line's first token is
 * a token of its own, so the default alias `'` (`say`, D16) is reached with
 * or without the space, the way every MUD has always done it. Only a token
 * that STARTED `'` as typed: `"'hi"` is a quoted word. Anywhere else `'` is
 * an apostrophe, literal.
 */
function splitSayShortcut(tokens: Lexeme[]): Lexeme[] {
  const first = tokens[0];
  if (first?.kind !== 'token' || first.raw.length < 2 || !first.raw.startsWith("'")) {
    return tokens;
  }
  return [
    { kind: 'token', value: "'", raw: "'", pos: first.pos },
    {
      kind: 'token',
      value: first.value.slice(1),
      raw: first.raw.slice(1),
      pos: first.pos + 1,
    },
    ...tokens.slice(1),
  ];
}

/** Parse text into a `ParsedPipeline`. See {@link CommandLineApi.parsePipeline}. */
function parsePipelineImpl(input: string): ParsedPipeline {
  const lexemes = lex(input);
  const chunks = splitOnPipe(input, lexemes);

  const nonEmpty = chunks.filter((c) => c.tokens.length > 0);
  if (nonEmpty.length > 1) {
    throw new Error('Command piping is not yet implemented');
  }

  const commands: ParsedCommand[] = nonEmpty.map((c) => {
    const rawTokens = classify(splitSayShortcut(c.tokens));
    const verbToken = rawTokens[0];
    const head =
      verbToken && verbToken.kind === 'word' ? verbToken.value : '';
    // ⭐ `source::verb` — only the verb token is ever split; the raw
    // token stays as typed so `format()` round-trips.
    const { verb, scope } = verbToken && verbToken.kind === 'word'
      ? splitVerbScope(verbToken.raw, verbToken.value)
      : { verb: head, scope: undefined };
    const cmd: ParsedCommand = {
      verb,
      rawTokens,
      source: c.source,
      start: c.start,
    };
    if (scope !== undefined) cmd.scope = scope;
    return cmd;
  });

  return { commands, raw: input };
}

function listedNames(text: string): string[] {
  return text.split(',').map((n) => n.trim().replace(/^and\s+/i, '')).filter((n) => n.length > 0);
}

/**
 * CommandLineLogic — the hot-reloadable logic singleton behind
 * {@link CommandLineApi}.
 *
 * Lives at `/platform/idea/api/command-line` (a stateless `Stuff` singleton, no
 * backing `Template`); `CommandLineApi`'s public statics forward here
 * via `StuffApi.singletonSync`. The tokenizer's lexeme stage, pipe
 * split, token classification, and format helpers live in module-private
 * free functions; each public method carries the `FromModule` gate per
 * method.
 *
 * @internal
 */
@Unshadowable
export class CommandLineLogic extends ApiLogic {
  /** See {@link CommandLineApi.parsePipeline}. */
  @CallSecurity(CommandLineApiCallers)
  public parsePipeline(input: string): ParsedPipeline {
    return parsePipelineImpl(input);
  }

  /** See {@link CommandLineApi.format}. */
  @CallSecurity(CommandLineApiCallers)
  public format(parsed: ParsedPipeline | ParsedCommand): string {
    if ('commands' in parsed) {
      return parsed.commands.map((c) => formatCommand(c)).join(' | ');
    }
    return formatCommand(parsed);
  }

  /** See {@link CommandLineApi.word}. */
  @CallSecurity(CommandLineApiCallers)
  public word(value: string): string {
    return quoteIfNeeded(value);
  }

  /** See {@link CommandLineApi.listed}. */
  @CallSecurity(CommandLineApiCallers)
  public listed(text: string): string[] {
    return listedNames(text);
  }

  /** See {@link CommandLineApi.namesIn}. */
  @CallSecurity(CommandLineApiCallers)
  public async namesIn<T extends { whole: boolean }>(
    text: string,
    answer: (word: string) => Promise<T>,
  ): Promise<{ word: string; answer: T }[]> {
    const names: { word: string; answer: T }[] = [];
    for (const item of listedNames(text)) {
      const parts = item.split(/\s+and\s+/i);
      for (let from = 0; from < parts.length; ) {
        for (let to = parts.length; to > from; to--) {
          const word = parts.slice(from, to).join(' and ');
          const got = await answer(word);
          if (!got.whole && to > from + 1) continue;
          names.push({ word, answer: got });
          from = to;
          break;
        }
      }
    }
    return names;
  }

  /** See {@link CommandLineApi.processOutsideEscapes}. */
  @CallSecurity(CommandLineApiCallers)
  public processOutsideEscapes(s: string): string {
    let out = '';
    let i = 0;
    while (i < s.length) {
      if (s[i] === '\\') {
        const r = consumeUnquotedEscape(s, i);
        out += r.value;
        i = r.next;
        continue;
      }
      out += s[i];
      i++;
    }
    return out;
  }
}
