# Command Parsing

The path between "the player typed text and pressed enter" and a
structured `ParseResult` the dispatch layer can match against. This
doc covers the tokenizer (`CommandLineApi`), the pluggable parser
shape (`Parser` / `ParseResult`), and the default `msh` shell.

For everything downstream of parse — verb matching, model binding,
controller execution — see [command-routing.md](./command-routing.md).

The shape lives in:

- `packages/server/src/mud/api/command-line.ts` — `CommandLineApi`,
  `RawToken`, `ParsedCommand`, `ParsedPipeline`, `format()`.
- `packages/server/src/mud/lib/command/parsers/<name>.ts` — pluggable
  parser modules. Today: `msh.ts` only.
- Parser-related types on `packages/server/src/mud/api/command.ts` —
  `Parser`, `ParserContext`, `ParseResult`.

## Pluggable parsers

Parsing is a per-actor choice. The actor's `shell.parser` setting
(declared on `CommandGiverMixin`, type `enum`, default `'msh'`)
names the parser; `CommandApi.resolveParser(spec)` dynamic-imports
the module:

- Bare name (no `/`) → `<src>/mud/lib/command/parsers/<name>.ts`.
- Absolute path (`/X`) → `<src>/mud/X.ts`.

The setting is enum-typed so unknown parser names are rejected at
`set` time. Adding a new parser is a one-line append to `enumValues`
on `CommandGiverMixin.settings`.

```ts
interface Parser {
  name: string;
  parse(text: string, ctx: ParserContext):
    ParseResult | Promise<ParseResult>;
}

interface ParserContext {
  commandGiver: Stuff & CommandGiver;
  location: Location;
  available: CommandDefinition[];   // recency-stack-filtered
}

interface ParseResult {
  parsed?: ParsedCommand;             // dispatcher runs match + assemble
  bound?: { command, model };         // parser already chose; skip match
  error?: string;                     // surfaces via auto-emit
}
```

The dispatcher dispatches on the first non-undefined field of
`ParseResult`. Token-based parsers like `msh` return `{ parsed }`;
intent-based parsers (LLM, NL) can short-circuit by returning
`{ bound: { command, model } }` — they pick the verb and produce
field values themselves, and the dispatcher skips parse + match,
running only resolve + execute. The `available` field on
`ParserContext` hands the parser the recency-stack-filtered command
set so it can constrain its choices to verbs the actor can actually
fire.

### Why pluggable

Hard-coding parse semantics into `executeCommand` would force every
shell to fit the same mold. The `Parser` interface decouples ingress:
token-based parsers return `{ parsed }`, intent-based parsers return
`{ bound }`. Future LLM- or NL-driven parsers slot in without
touching the dispatcher.

## The `msh` shell

`msh` (Mud SHell) is the default. It wraps `CommandLineApi.parsePipeline`
and emits `{ parsed: ParsedCommand }`. Pure tokenization — no game
logic, no Stuff awareness, no YAML knowledge.

### Lexical rules

**Whitespace.** Token boundaries are space, tab, newline, carriage
return; runs collapse. Empty input yields an empty pipeline (the
ingress layer short-circuits before reaching the parser).

**Double quotes.** `"…"` quotes a token; whitespace and reserved
characters inside are part of the token. Recognized escapes inside
`"…"`:

| Escape | Result |
|---|---|
| `\"` | `"` |
| `\\` | `\` |
| `\n` | newline |
| `\t` | tab |
| `\r` | carriage return |
| `\X` (other) | kept verbatim as `\X` |

**Single quote is literal.** `'` is a literal character, not a
quoting mark. This is a deliberate departure from POSIX shells: a
chat-driven MUD has apostrophes everywhere (`don't`, `'allo`, `lyon's
mane`). UI-side emphasis is markdown, not single-quoting. The `say`
verb's alias `'` works because `'hello world` lexes as `verb='`,
`args=['hello', 'world']`.

`\'` is not a recognized escape — `'` is just a literal character,
escaping is unnecessary.

**Adjacent-quoted concatenation.** `--name="hello "world` is one
token `--name=hello world` (bash convention; needed so quoted
segments can adjoin literal characters).

**Outside quotes:** `\<space>` (or any whitespace char) is literal
whitespace inside the token (single token, doesn't break on the
escaped space). `\\` is `\`. `\"` is `"` (lets you embed a `"` in
an unquoted token). Other `\X` keeps `\X` verbatim.

**Reserved characters.** Only `|` is reserved at the lex layer (the
pipeline separator). `;`, `&&`, `||`, `(`, `)`, backtick, `$` are
literal characters in tokens.

### Pipe boundary

`|` is a pipeline separator. The tokenizer splits at unquoted `|`
into multiple `ParsedCommand`s. Inside `"…"` and after a backslash-
escape the `|` is literal.

**Pipes are NYI.** If the resulting pipeline has more than one
`ParsedCommand`, `parsePipeline()` throws
`Error('Command piping is not yet implemented')` immediately. No
silent tolerance, no later-stage detection. The throw bubbles to
`executeCommand`'s catch arm and surfaces via the auto-emit's
warning path.

### `RawToken` classification

Tokens emerging from the tokenizer are classified, not free strings —
the matcher consumes the classification, not raw text:

```ts
type RawToken =
  | { kind: 'word', value: string, raw: string, pos: number }
  | { kind: 'short-flags', flags: string, raw: string, pos: number }   // "-vn5" → "vn5"
  | { kind: 'long-flag', name: string, raw: string, pos: number }      // "--verbose"
  | { kind: 'long-with-value', name, value, raw, pos }                 // "--name=Aslan"
  | { kind: 'stop-options', raw: string, pos: number };                // "--"
```

`pos` is the byte offset of the token's start in the original input
— used by greedy positionals to recover the "everything from here
on" slice without losing whitespace runs.

⚠ So a quoted token's quote marks ARE part of that slice. The binder
(`CommandLogic`, the *"BOUNDED greedy span of exactly one quoted token"*
comment) binds the token's unquoted `value` instead when the greedy field
is bounded by a later preposition **or** its type is `object`/`objects`
(a name, bound for MQL — the rubber build's browser drive, 2026-10-18,
found `get "latex cup"` refused as a parse error). A trailing greedy
`string` (`say`) keeps its quotes. Rule + rungs:
[command-spec.md § The phrase ladder](./command-spec.md).

Classification rules:

- `--name=value` always splits on the first `=` → `long-with-value`.
- `--name` → `long-flag`.
- `^-[A-Za-z][A-Za-z0-9]*$` → `short-flags`. Everything else
  starting with `-` is a `word`. This is what makes `add -5` parse
  the `-5` as a positional rather than a flag stack.
- Bare `--` → `stop-options`.
- After `stop-options`, every subsequent token is forced to `word`
  regardless of leading characters.

The first token must be a `word` and is the verb. Verbs cannot
start with `-` or `--` — that's a parse error or "unknown verb"
depending on how the dispatcher labels it.

### Short-flag stacks

Short-flag tokens can collapse multiple flags into one cluster.
`-vn5` where `v` is boolean and `n` takes a value → `v: true, n:
'5'`. The matcher peels left to right; when it hits a value-bearing
flag, the rest of the token is the value, and any remaining
characters are not flags.

The cluster is a single `RawToken` of kind `short-flags` with
`flags: 'vn5'`; the matcher applies the per-flag YAML definitions
when binding.

## `format()` — round-trip

`CommandLineApi.format(parsed)` is the inverse of parse. Used for
audit / history rendering and for round-trip property tests:

```
parse(format(parse(t)))  ≡  parse(t)   for any valid t
format(parse(t))                     ─ canonical-form text
```

Quoting rules in `format`:

- Words containing whitespace, `"`, `\`, or unquoted `|` are emitted
  as `"…"` with `"` and `\` escaped.
- Apostrophes stay bare.
- Greedy field text round-trips by virtue of being captured as the
  raw input slice during binding (a matcher concern, not a parser
  concern).

`format` is not exported through `@saxonberg/types` — the client
input bar is plain text, widgets send structured payloads, and
neither needs the inverse. Server-side uses include audit/history
rendering and property tests.

## ParsedCommand shape

```ts
interface ParsedCommand {
  verb: string;
  rawTokens: RawToken[];   // verb at index 0 as kind:'word'
  source: string;          // slice of original input this command came from
  start: number;           // byte offset in original input
  emotePrefixed?: boolean; // a `;word` catalog emote (emotes.md § Dispatch paths)
  scope?: string;          // `source::verb` — see below
}

interface ParsedPipeline {
  commands: ParsedCommand[];
  raw: string;
}
```

`source` and `start` carry forward the byte-offset context the
greedy positional binder needs to slice the original input; without
them, greedy fields would lose interior whitespace runs.

## ⭐ `source::verb` — the scope on the verb token

The verb token — **and only the verb token** — splits at its first `::`
outside quotes (`parsePipelineImpl`, controllers-are-io D1; naming overhaul
D-B8 — it was `verb@source` until `@` became a player address): the part
before is `scope`, the part after is `verb`.

| typed | `verb` | `scope` |
|---|---|---|
| `me:i:watch::wind` | `wind` | `me:i:watch` |
| `"pocket watch"::wind` | `wind` | `pocket watch` (quote a multi-word scope) |
| `wind@watch` | `wind@watch` | — (the old spelling is an unknown verb; the refusal names the new one) |
| `::wind`, `wind::` | — | — (an empty side is no split) |
| `"a::b"::wind` | `wind` | `a::b` (a quoted source keeps its colons) |
| `say hi @bob` | `say` | — (only the verb token is ever looked at) |

The raw token is left as typed, so `format()` round-trips. A
synthesized command whose token 0 does not carry its `scope` (an alias
expansion, which carries the invocation's scope — see
[shell-alias.md](./shell-alias.md)) re-emits `${verb}@${quoteIfNeeded(scope)}`.
An unscoped line has no `scope` key at all. The scope is MQL: the
dispatcher resolves it and filters the affordances to that source — see
[command-routing.md § `source::verb`](./command-routing.md).
⚠ Contents are `:i` in MQL — `me:watch` is a feature of me, the carried
watch is `me:i:watch`.

## ⚠ A non-greedy target arg cannot be disambiguated by phrase

Found by the apiculture build's browser walk (2026-09-30). `open` and
`put` take a **non-greedy** target argument, so a multi-word phrase never
reaches the binder:

```
open double-walled beehive   → "That doesn't match any known command shape: open."
put frame in first hive      → "That doesn't match any known command shape: put."
look in first hive           → resolves (look's arg is greedy)
```

⭐⭐ **The cost is that an ambiguity becomes unresolvable**, not merely
awkward. With three hives in one room there is no phrase that names one:
the ordinal and the distinguishing adjective are both unspeakable, and
the only way through is to carry the object somewhere that holds no
sibling. A player with two of anything in a room meets this.

✅ **Resolved by quoting (controller-liquidity D3, W5).** The fix was not
greedy-per-verb — greedy is gone from every object arg (`lint:greedy-object`
is a hard 0). A one-word name binds bare, a leading article folds into the
next token, and a name with a space in it is quoted: `open "double-walled
beehive"`, `put frame in "first hive"`. Words left over refuse with the
quote hint (*too many words — quote a name with a space in it*). See
[command-spec.md § Names with a space in them](./command-spec.md).

## A comma is an ordinary character here

The tokenizer gives a comma no meaning: `ham,` is one word and so is `a,b`. Two
readers do, after it:

- **a list slot** (`type: object-list`), in the binder: a comma starts the next name,
  with a space after it or without. It reads each token's `raw`, so a comma in quotes, in brackets or
  behind a backslash is part of the name;
- **MQL**, in whatever one word it is handed: a comma is a union.

So `cook pizza with olives,ham` is two queries, `cook pizza with "olives,ham"` is one, and
in a one-thing slot (`get olives,ham`) the comma is MQL's still. See [command-spec.md § A list slot](./command-spec.md).

## Cross-references

- [command-routing.md](./command-routing.md) — what happens after
  parse: verb matching against the recency stack, the chain-of-
  responsibility dispatch, MVC, schema delivery.
- [shell-environment.md](./shell-environment.md) — the `shell.parser`
  setting and how `EnvironmentMixin` + `resolveSetting` route per-
  actor settings.
