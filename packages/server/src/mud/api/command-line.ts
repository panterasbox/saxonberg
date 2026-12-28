/**
 * CommandLineApi — pure tokenizer for the command pipeline.
 *
 * Yields a `ParsedPipeline` (one or more `ParsedCommand`s split on
 * unquoted `|`). Pipelines with more than one command throw NYI at
 * parse time — pipe execution is deferred. Single-quote `'` is a
 * literal character, not a quoting form: chat-driven worlds use
 * apostrophes constantly. Double-quote `"..."` is the only quoting
 * form; escapes inside `"..."` cover `\"`, `\\`, `\n`, `\t`, `\r`.
 * Outside any quoting, `\` escapes whitespace, `\`, `"`, and `|`
 * literally; any other `\X` is kept verbatim.
 *
 * Adjacent-quoted concatenation is supported (`--name="hello "world`
 * → one token `--name=hello world`) so quoted segments can adjoin
 * literal characters bash-style.
 *
 * The tokenizer is YAML-unaware: it produces a stream of low-level
 * `RawToken`s (word / short-flags / long-flag / long-with-value /
 * stop-options) plus the original source slice. The matching layer
 * (`CommandApi.assemble`) binds these to a `CommandDefinition`.
 */

import { StuffApi } from './stuff';
import { HotReloadApi } from './hot-reload';
import { CommandLineLogic } from '../platform/idea/api/CommandLineLogic';
import { fileURLToPath } from 'url';
import { SecurityApi } from './security';
import { CallSecurity } from '../lib/security/decorators';
import { SecurityPolicies } from '../lib/security/SecurityPolicies';

/**
 * Classified raw token. The matcher binds these to a YAML definition.
 *
 * `raw` is the verbatim slice of the original input the token came
 * from; `pos` is its byte offset. Both are used by the matcher to
 * reconstruct greedy-field text by slicing the original input from
 * the position immediately after the last consumed token.
 */
export type RawToken =
  | { kind: 'word'; value: string; raw: string; pos: number }
  | { kind: 'short-flags'; flags: string; raw: string; pos: number }
  | { kind: 'long-flag'; name: string; raw: string; pos: number }
  | {
      kind: 'long-with-value';
      name: string;
      value: string;
      raw: string;
      pos: number;
    }
  | { kind: 'stop-options'; raw: string; pos: number };

/** One command — verb at index 0 plus the rest of its tokens. */
export interface ParsedCommand {
  verb: string;
  rawTokens: RawToken[];
  /** Slice of original input this command came from (pre-pipe split). */
  source: string;
  /** Byte offset of `source` in the full pipeline input. */
  start: number;
  /**
   * True when the input named a CATALOG emote by its `;` sigil (`;wave
   * iffy`, `emote ;wave iffy`). The sigil has been stripped by the
   * parser; the verb is the emote's word. The router dispatches the line
   * as that emote before any verb is matched, and refuses a miss
   * (`emote-unknown`). A `:` line is free-form and parses as `emote …`,
   * unflagged.
   */
  emotePrefixed?: boolean;
  /**
   * ⭐ **`source::verb`** — the source the player named before the verb
   * token's first `::` outside quotes (`me:watch::wind` → verb `wind`,
   * scope `me:watch`). Absent when the verb token has no such split (an
   * empty side is none). The raw verb token is left untouched, so
   * `format()` round-trips; a synthesized command (an alias expansion)
   * that carries a scope its token 0 lacks re-emits `source::verb`. Only
   * the VERB token is ever split. A multi-word scope is quoted:
   * `"pocket watch"::wind`. The dispatcher resolves it as MQL
   * and keeps only the affordances that source offers.
   */
  scope?: string;
}

/**
 * One or more `ParsedCommand`s split by unquoted `|`. The tokenizer
 * throws if a non-trivial pipeline arrives — pipe execution is NYI.
 */
export interface ParsedPipeline {
  commands: ParsedCommand[];
  raw: string;
}

/* ──────────────────────── Public surface ──────────────────────── */

const LOGIC_PATH = '/platform/idea/api/command-line';
const LOGIC_CLASS_FILE = fileURLToPath(
  new URL('../platform/idea/api/CommandLineLogic', import.meta.url)
);

/** Resolve the HMR-able CommandLineLogic singleton (sync). */
function logic(): CommandLineLogic {
  return StuffApi.singletonSync(
    LOGIC_PATH,
    () =>
      new ((HotReloadApi.getCurrentExport(
        LOGIC_CLASS_FILE,
        'CommandLineLogic'
      ) as typeof CommandLineLogic | null) ?? CommandLineLogic)()
  );
}

export class CommandLineApi {
  /**
   * Parse text into a `ParsedPipeline`. Throws when the input would
   * yield more than one command — pipeline execution is deferred.
   */
  static parsePipeline(input: string): ParsedPipeline {
    return logic().parsePipeline(input);
  }

  /**
   * Render a parsed pipeline / command back to canonical text. The
   * round-trip property is `parse(format(parse(t))) === parse(t)` for
   * valid `t`. Words containing whitespace, `"`, `\`, or unquoted `|`
   * are wrapped in `"..."` with `"` and `\` escaped; apostrophes stay
   * bare.
   */
  static format(parsed: ParsedPipeline | ParsedCommand): string {
    return logic().format(parsed);
  }

  /**
   * ⭐ One value as ONE word of a command line — quoted when it needs to
   * be (`dog loaf` → `"dog loaf"`, `loaf` → `loaf`). A line a brain or a
   * controller builds from a thing's keyword names it through this: an
   * object slot binds one word, and a name with a space in it is quoted
   * (controller-liquidity D3).
   */
  static word(value: string): string {
    return logic().word(value);
  }

  /**
   * The names in a list somebody typed, between its commas (`olives, black
   * mushrooms`); the *and* of `olives, mushrooms, and basil` is only the comma's.
   */
  @CallSecurity(SecurityPolicies.Public)
  static listed(text: string): string[] {
    return logic().listed(text);
  }

  /**
   * ⭐ The names in that list, each with what `answer` made of it. *and* between
   * two names is a comma, unless it is part of one (`olives and mushrooms`;
   * `bread and butter`): the longest run of words that something answers to
   * `whole` is one name, and a word nothing answers to stands alone.
   */
  @CallSecurity(SecurityPolicies.Public)
  static namesIn<T extends { whole: boolean }>(
    text: string,
    answer: (word: string) => Promise<T>,
  ): Promise<{ word: string; answer: T }[]> {
    return logic().namesIn(text, answer);
  }

  /**
   * Apply tokenizer escape processing to a verbatim source slice. Used
   * by the matcher to materialise a greedy field's value: the matcher
   * slices the original input from the end of the last consumed token
   * through end-of-input, then runs this to honour outside-quote escapes
   * (`\<ws>`, `\\`, `\"`, `\|`). Quotes inside the slice are LITERAL — no
   * quote stripping, no inside-quote escapes (per spec §2.4).
   */
  static processOutsideEscapes(s: string): string {
    return logic().processOutsideEscapes(s);
  }
}

SecurityApi.decorateApiClass(CommandLineApi);
