/**
 * CommandDefinition - parsed YAML command (the "View" in MVC).
 *
 * Wraps a CommandView and surfaces accessors for syntax patterns,
 * subcommands, and options. Positional shape is declared by an
 * ordered `args:` array on each syntax variant / subcommand;
 * `args[0]` is positional slot 0, `args[1]` is slot 1, etc. Each
 * arg carries its own `name` so the YAML is self-documenting and
 * insensitive to YAML-formatter key-sort.
 *
 * Three load-time invariants run in `validate()`:
 *
 *   1. **Field-name uniqueness.** Across positional args of every
 *      syntax variant + verb-scoped options + every subcommand's
 *      options + that subcommand's positional args, no two
 *      declarations share a `name` (or option `field`) unless
 *      they're in mutually-exclusive syntax variants or
 *      subcommands.
 *   2. **Greedy must be last.** A `greedy: true` arg is the last
 *      arg in its `args:` array.
 *   3. **No required after optional.** A `required: true` arg
 *      cannot follow a `required: false` arg in the same array.
 *      A bare `greedy: true` is required by default — but a greedy
 *      arg that declares `required: false` is OPTIONAL, and the
 *      view means it.
 */

import type { CardId } from '@saxonberg/types';
import { SourceTreeApi } from '../../api/source-tree';
import { GrammarApi } from '../../api/grammar';
import { ExecutionContextApi } from '../../api/execution-context';
import { Refusal } from '../errors';
import type {
  CommandView,
  ViewDefaultAlias,
  SubcommandDefinition,
  Compellable,
  AgentsRule,
  OptionDefinition,
  PositionalDefinition,
  CommandValidator,
  ExampleDefinition,
  MixinRequirement,
  ModelData,
  FieldDefinition,
} from '../../api/command';
import {
  CommandApi,
  SUBCOMMAND_FIELD,
} from '../../api/command';

/**
 * Resolve a raw `controller:` spec value to the `/`-rooted mud template
 * path that dispatch clones. The single rule:
 *   - starts with `/` → it IS the absolute template path; use verbatim.
 *   - otherwise → resolve relative to the spec file's own directory,
 *     then map to the posix `/`-rooted mud template path.
 * This is the one resolution axis for the `controller:` field — no
 * implicit `/platform/idea/cmd/` prefix, no `world/` special case.
 */
function resolveController(rawController: string, specFilePath: string): string {
  if (rawController.startsWith('/')) return rawController;
  return SourceTreeApi.toMudPath(
    SourceTreeApi.resolveFrom(specFilePath, rawController)
  );
}

/**
 * Parsed command definition.
  *
 * @internal every caller of this class sits in the `command` subsystem —
 * it is that subsystem's private collaborator, not author surface.
 */
export class CommandDefinition {
  public readonly verbs: string[];
  /**
   * ⭐ Default player aliases declared on this view (D16): a shortcut for
   * this verb, reached while the view is afforded. Read by the alias
   * defaults tier and `help`'s keywords.
   */
  public readonly defaultAliases: readonly ViewDefaultAlias[];
  /**
   * Verb-level controller template name. May be undefined when the
   * verb declares subcommands and every subcommand carries its own
   * `controller:` (Option E — `analyze`, `measure`).
   */
  public readonly controller: string | undefined;
  public readonly description: string;
  /** Multi-line authored help prose for the verb (optional). */
  public readonly help: string | undefined;
  /** Worked invocations shown under an Examples heading (optional). */
  public readonly examples: ExampleDefinition[];
  /** Top-level positionals for flat verbs. Empty array for zero-arg verbs and subcommanded verbs. */
  public readonly args: PositionalDefinition[];
  public readonly subcommands: Record<string, SubcommandDefinition>;
  /**
   * Opt-in flag permitting top-level `args:` AND `subcommands:` to
   * coexist. When true, the matcher tries the subcommand map first;
   * an unknown first token does NOT error — it falls through to
   * Phase 3a, binding the token + remaining tokens against
   * `this.args`. Schema-enforced: the flag REQUIRES both fields.
   */
  public readonly fallthrough: boolean;
  /**
   * Default async-dispatch mode for this verb (default `false`). When
   * `true`, `CommandGiverMixin._executeOne` detaches the controller body
   * from the giver's own input chain at accept-time. Overridden
   * per-invocation by the reserved `--async` / `--sync` flags.
   */
  public readonly async: boolean;
  /**
   * ⛔ A test-world verb (`testOnly:` on the view) — the command loader
   * admits it only in a test environment ({@link CommandView.testOnly}).
   */
  public readonly testOnly: boolean;
  /**
   * ⭐ The view's half of "may another body's code ask this?" —
   * {@link CommandView.compellable}, `never` unless the view says
   * `consent`. Read per subcommand by {@link compellableFor}.
   */
  public readonly compellable: Compellable;
  /**
   * ⭐ The view's half of "may an agent run this?" (the MCP build, D16) —
   * {@link CommandView.agents}, `allowed` unless the view says `refused`.
   * Read per subcommand by {@link agentsFor}.
   */
  public readonly agents: AgentsRule;
  /**
   * ⭐ The cards this verb declares it opens (`opens_card:` in the
   * YAML), normalized to a list. `CardApi.open` refuses any card a
   * running command did not declare — see {@link CommandView.opens_card}.
   */
  public readonly opensCards: readonly CardId[];
  public readonly verbOptions: Record<string, OptionDefinition>;
  /**
   * Structured-form-only fields. Populated exclusively through
   * `CommandApi.assembleFromStructured` — the text-input path
   * doesn't surface these to the matcher at all. See
   * `command-spec.md § payload` for the full shape.
   */
  public readonly payload: Record<string, OptionDefinition>;
  /**
   * Verb-level validator path specs from the YAML. Resolved into
   * `_resolvedValidators` by `CommandApi.preloadAll`; the dispatch
   * pipeline reads only the resolved form.
   */
  public readonly validators: string[];
  /**
   * Live functions populated by `CommandApi.preloadAll`. Always
   * parallels `validators` 1-to-1; absence means preload hasn't run.
   * @internal
   */
  public _resolvedValidators?: CommandValidator[];
  public readonly filePath: string;

  /**
   * ⭐ The verb's **category** — `category:` on the view (D24), which
   * `lint:command-views` holds equal to the view's `cmd/<category>/`
   * directory (a domain-local view, in no category directory, names the
   * category the verb would have in the platform taxonomy). `help` groups
   * by it; the affordance radial slots by it — geometry is fixed per
   * category and must never reflow to fit the verbs a particular object
   * happens to afford, because muscle memory across objects is the entire
   * point of a radial.
   */
  public readonly category: string;

  private constructor(view: CommandView, filePath: string) {
    this.verbs = view.verbs || [];
    this.defaultAliases = view.defaultAliases ?? [];
    this.category = view.category ?? CommandDefinition.categoryFromPath(filePath);
    this.controller = view.controller;
    this.description = view.description || '';
    this.help = view.help;
    this.examples = view.examples ?? [];
    this.args = view.args || [];
    this.subcommands = view.subcommands || {};
    this.fallthrough = view.fallthrough === true;
    this.async = view.async === true;
    this.testOnly = view.testOnly === true;
    this.compellable = view.compellable === 'consent' ? 'consent' : 'never';
    this.agents = view.agents === 'refused' ? 'refused' : 'allowed';
    this.opensCards =
      view.opens_card === undefined
        ? []
        : ((Array.isArray(view.opens_card)
            ? view.opens_card
            : [view.opens_card]) as CardId[]);
    this.verbOptions = normalizeOptions(view.options);
    this.payload = normalizeOptions(view.payload);
    this.validators = view.validators ?? [];
    this.filePath = filePath;

    this.normalizeShape();
    this.validate();
  }

  /**
   * The category an inline view (a test's, an unsaved author draft's) reads
   * from its path. Every shipped view declares `category:`; the lint gate
   * holds that.
   */
  private static categoryFromPath(filePath: string): string {
    const parts = filePath.replace(/\\/g, '/').split('/');
    const dirs = parts.slice(0, -1);
    const at = dirs.lastIndexOf('cmd');
    if (at >= 0 && at === dirs.length - 1) return 'local';
    const dir = parts[parts.length - 2];
    return dir && dir !== 'cmd' ? dir : 'system';
  }

  /**
   * Parse CommandDefinition from YAML string. The parsed view is
   * validated against `cmd/command.schema.json`; schema failures
   * throw with the full Ajv error trail so authoring mistakes
   * surface at boot, not at first verb invocation.
   */
  static fromYaml(
    yamlContent: string,
    filePath: string = '<inline>'
  ): CommandDefinition {
    let view: unknown;
    try {
      view = SourceTreeApi.parseYaml(yamlContent);
    } catch (error) {
      throw new Error(`Failed to parse YAML in ${filePath}: ${error}`);
    }
    return CommandDefinition.fromView(view, filePath);
  }

  /**
   * Build from an already-parsed view (a `command-view` document's
   * `data`, or a parsed YAML). Validated against the command schema the
   * same way `fromYaml` is. `filePath` only labels errors and derives the
   * category — a store-served view passes the path its view key would
   * have had on disk.
   */
  static fromView(view: unknown, filePath: string = '<inline>'): CommandDefinition {
    const trail = CommandApi.validateCommandView(view);
    if (trail !== null) {
      throw new Error(
        `Schema validation failed for ${filePath}:\n${trail}`
      );
    }
    return new CommandDefinition(view as CommandView, filePath);
  }

  /**
   * Per-subcommand `options` table normalization, plus per-positional
   * `scope` coercion. The YAML/spec record accepts
   * `scope: string | string[]`; downstream code treats it as
   * `string[] | undefined` after this pass, so consumers don't have
   * to branch on `Array.isArray` at every call site.
   */
  private normalizeShape(): void {
    for (const a of this.args) normalizePositionalScope(a);
    for (const [, opt] of Object.entries(this.verbOptions)) {
      normalizeOptionScope(opt);
    }
    for (const [, opt] of Object.entries(this.payload)) {
      normalizeOptionScope(opt);
    }
    for (const [, sub] of this.allSubcommands()) {
      sub.options = normalizeOptions(sub.options);
      for (const a of sub.args ?? []) normalizePositionalScope(a);
      for (const [, opt] of Object.entries(sub.options ?? {})) {
        normalizeOptionScope(opt);
      }
    }
  }

  /**
   * Run load-time invariants. Throws on violation.
   */
  private validate(): void {
    if (!this.verbs || this.verbs.length === 0) {
      throw new Error(
        `Command definition ${this.filePath} must have at least one verb`
      );
    }

    const hasArgs = this.args.length > 0;
    const hasSubcommands = Object.keys(this.subcommands).length > 0;

    if (this.fallthrough) {
      // Flag REQUIRES both args and subcommands. The schema already
      // enforces this, but defense-in-depth — direct CommandView
      // instantiation in tests bypasses the schema.
      if (!hasArgs || !hasSubcommands) {
        throw new Error(
          `Command definition ${this.filePath}: fallthrough: true requires both top-level args: AND subcommands: to be declared`
        );
      }
    } else if (hasArgs && hasSubcommands) {
      throw new Error(
        `Command definition ${this.filePath} cannot have both args and subcommands (set fallthrough: true to opt in to subcommand-then-flat dispatch)`
      );
    }

    // Controller resolution rule: a verb must either have a top-level
    // `controller:` OR declare subcommands where every subcommand has
    // its own `controller:` (Option E). A verb with no controller and
    // no subcommands has nothing to dispatch to.
    if (!this.controller) {
      if (!hasSubcommands) {
        throw new Error(
          `Command definition ${this.filePath} must specify a controller`
        );
      }
      const missing: string[] = [];
      for (const [key, st] of this.allSubcommands()) {
        if (!st.controller) missing.push(key);
      }
      if (missing.length > 0) {
        throw new Error(
          `Command definition ${this.filePath} omits the verb-level controller, but subcommand(s) [${missing.join(', ')}] do not declare a per-subcommand controller`
        );
      }
    }

    if (hasArgs) {
      validateArgOrdering(this.args, this.filePath, 'args');
      for (const a of this.args) {
        validateCardinality(a, this.filePath, 'args');
      }
    }

    if (hasSubcommands) {
      for (const [name, sub] of this.allSubcommands()) {
        validateStanzaShape(sub, this.filePath, name);
        validateArgOrdering(sub.args, this.filePath, name);
        for (const a of sub.args ?? []) {
          validateCardinality(a, this.filePath, name);
          validateGrammar(a, this.filePath, name);
        }
        for (const [optName, opt] of Object.entries(sub.options ?? {})) {
          validateCardinality(opt, this.filePath, name);
          validateGrammar(opt, this.filePath, `${name} --${optName}`);
        }
      }
    }

    for (const a of this.args) validateGrammar(a, this.filePath, 'args');
    for (const [optName, opt] of Object.entries(this.verbOptions)) {
      validateCardinality(opt, this.filePath, 'verbOptions');
      validateGrammar(opt, this.filePath, `--${optName}`);
    }
    for (const [optName, opt] of Object.entries(this.payload)) {
      validateCardinality(opt, this.filePath, 'payload');
      validateGrammar(opt, this.filePath, `payload ${optName}`);
    }

    validateFieldNameUniqueness(this);
    validateReservedFlagNames(this);
  }

  /**
   * The verb-level controller resolved to its `/`-rooted mud template
   * path (see `resolveController`). Dispatch clones this path directly.
   * Undefined when the verb declares no verb-level controller (an
   * Option-E subcommanded verb).
   */
  get resolvedController(): string | undefined {
    return this.controller === undefined
      ? undefined
      : resolveController(this.controller, this.filePath);
  }

  /**
   * Resolve the controller template path for a given subcommand.
   * Per-subcommand `controller:` wins; otherwise falls back to the
   * verb-level controller. The returned value is the resolved
   * `/`-rooted template path (not the raw spec value). Returns
   * undefined when neither is set (load-time validation prevents this
   * for declared subcommands).
   */
  controllerForSubcommand(name: string): string | undefined {
    const raw = this.subcommands[name]?.controller ?? this.controller;
    if (raw === undefined) return undefined;
    return resolveController(raw, this.filePath);
  }

  /**
   * The view's answer for `subcommand` (or the bare verb): the
   * subcommand's own `compellable:`, else the verb's. `never` by default.
   * ⚠ Only half of the rule — the controller class must agree (D11).
   */
  compellableFor(subcommand?: string): Compellable {
    const own = subcommand !== undefined ? this.subcommands[subcommand]?.compellable : undefined;
    return (own ?? this.compellable) === 'consent' ? 'consent' : 'never';
  }

  /**
   * ⭐ May an agent run `subcommand` (or the bare verb, or the view's own
   * fallthrough form) through an access token (the MCP build, D16)? The
   * subcommand's own `agents:`, else the verb's; `allowed` by default. The
   * dispatcher asks it under an agent mark, before validators, binding and
   * the controller.
   */
  agentsFor(subcommand?: string): AgentsRule {
    const own = subcommand !== undefined ? this.subcommands[subcommand]?.agents : undefined;
    return (own ?? this.agents) === 'refused' ? 'refused' : 'allowed';
  }

  /**
   * ⭐ The dispatcher's one question (the MCP build, D16): under an access
   * token's mark — read off the ROOT, so a line an alias expanded, a `do`
   * script's statement and a bound dispatch are all held the same — the
   * `agent-refused` refusal when this view (or `subcommand`) refuses
   * agents, else null. Asked before validators, binding and the
   * controller. `verb` is the word the refusal names.
   *
   * @nothing no agent is acting, or this view lets agents run it: the line may proceed.
   */
  agentRefusal(subcommand: string | undefined, verb: string): Refusal | null {
    if (ExecutionContextApi.getActingAgent() === null) return null;
    return this.agentsFor(subcommand) === 'refused' ? new Refusal('agent-refused', { verb }) : null;
  }

  /**
   * Is the whole verb refused to agents — the view says `refused` and no
   * subcommand re-opens itself? Then nothing the line says can make it
   * allowed, and the dispatcher refuses before it binds a word.
   */
  refusesAgentsWholly(): boolean {
    return this.agents === 'refused' && !Object.values(this.subcommands).some((s) => s.agents === 'allowed');
  }

  hasSubcommands(): boolean {
    return Object.keys(this.subcommands).length > 0;
  }

  getSubcommand(name: string): SubcommandDefinition | undefined {
    return this.subcommands[name];
  }

  getSubcommandNames(): string[] {
    return Object.keys(this.subcommands);
  }

  /**
   * Every subcommand stanza, keyed by its word. ⛔ One level only: a
   * command is `verb target` or `verb subcommand target`, never deeper
   * (owner rule 2026-11-10; `validate()` refuses a nested stanza).
   */
  allSubcommands(): Array<[string, SubcommandDefinition]> {
    return Object.entries(this.subcommands);
  }

  hasVerb(verb: string): boolean {
    return this.verbs.some((v) => v.toLowerCase() === verb.toLowerCase());
  }

  getPrimaryVerb(): string {
    return this.verbs[0] || '';
  }

  /**
   * Options in scope for the assemble() phase. The map keys are option
   * names; pre-resolve short-flag aliases via `getOption`.
   *
   * ⚠ **A subcommand's scope INCLUDES the verb's own options**, with the
   * subcommand's winning on a name collision (more specific wins). Every
   * YAML that writes `# verb-scoped: in scope for the bare form AND the
   * subcommands` was describing this — and before it was implemented, it
   * was describing a lie: verb options bind only in the binder's Phase 1,
   * *before* the subcommand token is consumed, so `verb --flag sub arg`
   * worked and `verb sub arg --flag` failed with "unknown option at
   * sub-level". It went unnoticed because controller suites drive a bound
   * model directly and never exercise the binder.
   */
  getOptions(scope: 'verb' | string): Record<string, OptionDefinition> {
    if (scope === 'verb') return this.verbOptions;
    return { ...this.verbOptions, ...(this.subcommands[scope]?.options ?? {}) };
  }

  /** The options a subcommand stanza declares (not the verb's). */
  getSubcommandOptions(name: string): Record<string, OptionDefinition> {
    return this.subcommands[name]?.options ?? {};
  }

  /**
   * Resolve an option by long-name OR short-flag char within a scope
   * ('verb' or a subcommand name). Returns the canonical name and
   * its definition, or undefined when the scope doesn't declare it.
   */
  getOption(
    scope: 'verb' | string,
    nameOrShort: string
  ): { name: string; def: OptionDefinition } | undefined {
    const opts = this.getOptions(scope);
    const direct = opts[nameOrShort];
    if (direct) return { name: nameOrShort, def: direct };
    for (const [name, def] of Object.entries(opts)) {
      if (def.short === nameOrShort) return { name, def };
    }
    return undefined;
  }

  /**
   * Set of all field names this verb may produce, across positional
   * args, verb-scoped options, every subcommand's options, and every
   * subcommand's positional args. Used by `assembleFromStructured`
   * to validate incoming `fields` keys.
   */
  getAllFieldNames(): Set<string> {
    const names = new Set<string>();
    for (const a of this.args) names.add(a.name);
    for (const [, def] of Object.entries(this.verbOptions)) {
      names.add(def.field ?? optionFieldName(this.verbOptions, def));
    }
    for (const [, def] of Object.entries(this.payload)) {
      names.add(def.field ?? optionFieldName(this.payload, def));
    }
    for (const [, sub] of this.allSubcommands()) {
      for (const a of sub.args ?? []) names.add(a.name);
      for (const [, def] of Object.entries(sub.options ?? {})) {
        names.add(def.field ?? optionFieldName(sub.options ?? {}, def));
      }
    }
    if (this.hasSubcommands()) {
      names.add(SUBCOMMAND_FIELD);
    }
    return names;
  }

  /**
   * The model fields this view binds to OBJECTS (`object`, `objects`
   * and `object-list` slots) under `subcommand` — positionals, options in scope and payload
   * — by field name: what a bound command touched (standing plan D7).
   */
  getObjectFieldNames(subcommand?: string): string[] {
    const out: string[] = [];
    const objectTyped = (type: string | undefined): boolean => type === 'object' || type === 'objects' || type === 'object-list';
    const args = subcommand !== undefined ? [...this.args, ...(this.subcommands[subcommand]?.args ?? [])] : this.args;
    for (const a of args) if (objectTyped(a.type)) out.push(a.name);
    for (const opts of [subcommand !== undefined ? this.getOptions(subcommand) : this.verbOptions, this.payload]) {
      for (const def of Object.values(opts)) if (objectTyped(def.type)) out.push(def.field ?? optionFieldName(opts, def));
    }
    return out;
  }

  /**
   * Every mixin name a slot of this view `requires:` — positional args,
   * verb options, payload, and every subcommand's args and options — with
   * an alternation (`PumpableMixin|PumpSourceMixin`) and an all-of list
   * both flattened, and `any` dropped. Deduped, declaration order.
   *
   * ⭐ This is the view's half of *who answers this verb*
   * (controllers-are-io D8b): a protocol mixin a slot requires is what the
   * verb asks its object for, so `help <verb>` lists it with the classes
   * that compose it, and a card names the verb beside the protocol chip.
   */
  getRequiredMixins(): string[] {
    const out = new Set<string>();
    const take = (r: MixinRequirement | undefined): void => {
      if (r === undefined) return;
      for (const part of Array.isArray(r) ? r : [r]) {
        for (const name of part.split('|')) {
          const n = name.trim();
          if (n.length > 0 && n !== 'any' && n !== 'affords') out.add(n);
        }
      }
    };
    for (const a of this.args) take(a.requires);
    for (const o of Object.values(this.verbOptions)) take(o.requires);
    for (const o of Object.values(this.payload)) take(o.requires);
    for (const [, sub] of this.allSubcommands()) {
      for (const a of sub.args ?? []) take(a.requires);
      for (const o of Object.values(sub.options ?? {})) take(o.requires);
    }
    return [...out];
  }

  /**
   * Render man-page-style usage from the args block. Format is the
   * *output* of the schema, not part of it.
   */
  getUsage(): string {
    const verb = this.getPrimaryVerb();

    if (this.hasSubcommands()) {
      const subcommands = this.getSubcommandNames().join('|');
      return `${verb} <${subcommands}> [args...]`;
    }

    const rendered = renderArgs(this.args);
    return rendered ? `${verb} ${rendered}` : verb;
  }

  /**
   * Multi-line help text — verb header, aliases, then per-syntax /
   * per-subcommand lines.
   *
   * ⭐ `siblings` — the other views of the same WORD (`throw … at`,
   * `throw … to` beside `throw`). With none, this view renders alone;
   * with some, they merge — every shape under one Syntax block (each with
   * its own description and options), every view's prose, every
   * subcommand tree and every example (controller-liquidity W1; before
   * it, the last view registered won and the other shapes were never
   * shown).
   */
  getHelpText(siblings: readonly CommandDefinition[] = []): string {
    const defs: readonly CommandDefinition[] = [this, ...siblings];
    const merged = defs.length > 1;
    const verb = this.getPrimaryVerb();
    const lines: string[] = [];

    lines.push(`${verb.toUpperCase()}: ${this.description}`);
    lines.push('');

    // ⭐ An alias that runs a whole line says what it runs (`i = query --ledger me:i`).
    const aliases = [...new Set(defs.flatMap((d) => d.defaultAliases.map((a) => (a.body ? `${a.name} = ${a.body}` : a.name))))];
    if (aliases.length > 0) {
      lines.push(`Aliases: ${aliases.join(', ')}`);
      lines.push('');
    }

    const flat = defs.filter((d) => !d.hasSubcommands());
    if (flat.length > 0) {
      lines.push('Syntax:');
      for (const d of flat) {
        const rendered = renderArgs(d.args);
        lines.push(`  ${rendered ? `${verb} ${rendered}` : verb}`);
        if (merged && d.description) lines.push(`    ${d.description}`);
        const optionLines = renderOptionLines(d.verbOptions, merged ? '    ' : '  ');
        if (optionLines.length > 0) {
          if (!merged) lines.push('Options:');
          optionLines.forEach((l) => lines.push(l));
        }
      }
      if (defs.some((d) => d.usesDurations())) {
        lines.push(DURATION_FORMS);
      }
      lines.push('');
    }

    // ⭐ A verb another body's code may ask of you says so (call-security
    // pass D8: the def predicts it, help prints it).
    if (defs.some((d) => d.compellable === 'consent' && !d.hasSubcommands())) {
      lines.push(COMPELLABLE_LINE);
      lines.push('');
    }
    // ⭐ A verb an agent cannot run says so (the MCP build, D16) — the whole
    // verb once; a view whose own line form is refused while its
    // subcommands stay open, that form (the subcommands say theirs below).
    if (defs.some((d) => d.refusesAgentsWholly())) {
      lines.push(AGENTS_LINE);
      lines.push('');
    } else if (defs.some((d) => d.agents === 'refused' && d.fallthrough)) {
      lines.push(AGENTS_BARE_LINE);
      lines.push('');
    }

    // Authored prose, below the synthesized syntax — every view's, once.
    const prose = new Set<string>();
    for (const d of defs) {
      if (d.help && !prose.has(d.help)) {
        prose.add(d.help);
        lines.push(d.help.trimEnd());
        lines.push('');
      }
    }

    for (const d of defs.filter((x) => x.hasSubcommands())) {
      lines.push('Subcommands:');
      const walk = (
        level: Record<string, SubcommandDefinition>,
        indent: string
      ): void => {
        for (const [name, sub] of Object.entries(level)) {
          const rendered = renderArgs(sub.args);
          lines.push(`${indent}${verb} ${name}${rendered ? ` ${rendered}` : ''}`);
          const body = `${indent}  `;
          if (sub.description) lines.push(`${body}${sub.description}`);
          if ((sub.compellable ?? d.compellable) === 'consent') lines.push(`${body}${COMPELLABLE_LINE}`);
          if (!d.refusesAgentsWholly() && d.agentsFor(name) === 'refused') lines.push(`${body}${AGENTS_LINE}`);
          if (sub.help) {
            for (const line of sub.help.trimEnd().split('\n')) {
              lines.push(line ? `${body}${line}` : '');
            }
          }
          renderOptionLines(sub.options, body).forEach((l) => lines.push(l));
          renderExampleLines(sub.examples, body).forEach((l) => lines.push(l));
        }
      };
      walk(d.subcommands, '  ');
      if (d.usesDurations()) lines.push(DURATION_FORMS);
      lines.push('');

      // Verb-level options on a subcommanded verb bind before the
      // subcommand word — surface them after the subcommand list.
      const optionLines = renderOptionLines(d.verbOptions, '  ');
      if (optionLines.length > 0) {
        lines.push('Options:');
        optionLines.forEach((l) => lines.push(l));
        lines.push('');
      }
    }

    // Verb-level examples close the entry.
    const exampleLines = renderExampleLines(
      defs.flatMap((d) => d.examples),
      '  '
    );
    if (exampleLines.length > 0) {
      lines.push('Examples:');
      exampleLines.forEach((l) => lines.push(l));
      lines.push('');
    }

    return lines.join('\n');
  }

  /**
   * ⭐ Read a written duration into GAME SECONDS (controller-liquidity D1;
   * naming overhaul D-C6 — a duration is game time, never the wall clock):
   * `90s` · `15m` · `2h` · `1h30m` · `3d` · `90 seconds` · `2 hours` ·
   * `1 hour 30 minutes`. A unit is required — a bare number is not a
   * duration (`90` could be seconds or minutes, and the view refuses to
   * guess). Null for anything else.
   */
  static parseDuration(text: string): number | null {
    return GrammarApi.parseDuration(text);
  }

  /**
   * ⭐ Why `seconds` will not do for a duration slot (naming overhaul
   * D-C6) — off its `granularity`, under its `min`, over its `max` — or
   * null when it will. The words are the `bad-duration` row's `why`.
   */
  static durationRefusal(
    seconds: number,
    def: { granularity?: 'minute' | 'hour' | 'day'; min?: string; max?: string },
  ): string | null {
    if (def.granularity !== undefined) {
      const step = GRANULARITY_S[def.granularity];
      if (seconds % step !== 0) return `it is reckoned in whole ${def.granularity}s`;
    }
    const min = def.min !== undefined ? CommandDefinition.parseDuration(def.min) : null;
    if (min !== null && seconds < min) return `it is ${def.min} at the least`;
    const max = def.max !== undefined ? CommandDefinition.parseDuration(def.max) : null;
    if (max !== null && seconds > max) return `it is ${def.max} at the most`;
    return null;
  }

  /**
   * Whether a word is a duration UNIT (`s`, `seconds`, `hour` …) — the
   * binder lets a `type: duration` slot take `2 hours` as two tokens.
   */
  static isDurationUnit(word: string): boolean {
    return GrammarApi.isDurationUnit(word);
  }

  /**
   * The canonical spelling an enum slot's `values:` gives a typed word
   * (case-insensitive), or undefined when the word is not one of them.
   */
  static matchValue(values: readonly string[], raw: string): string | undefined {
    const w = raw.trim().toLowerCase();
    return values.find((v) => v.toLowerCase() === w);
  }

  /** Whether any slot of this view is a `type: duration`. */
  private usesDurations(): boolean {
    const isDuration = (f: { type?: string }): boolean => f.type === 'duration';
    if (this.args.some(isDuration)) return true;
    if (Object.values(this.verbOptions).some(isDuration)) return true;
    return this.allSubcommands().some(
      ([, sub]) =>
        (sub.args ?? []).some(isDuration) ||
        Object.values(sub.options ?? {}).some(isDuration)
    );
  }
}

/** Game seconds per duration `granularity:` step. */
const GRANULARITY_S: Readonly<Record<'minute' | 'hour' | 'day', number>> = {
  minute: 60,
  hour: 3_600,
  day: 86_400,
};

/** The help line a view with a `type: duration` slot carries. */
/** The generated `help` line for a verb that may be asked of you (`compellable: consent`). */
const COMPELLABLE_LINE = 'Another character may ask you to do this; you are always asked first.';

/** The generated `help` line for a verb (or subcommand) that refuses agents (`agents: refused`). */
const AGENTS_LINE = "This can't be run through an agent.";

/** The generated `help` line for a view whose own line form refuses agents while its subcommands stay open. */
const AGENTS_BARE_LINE = "The bare form can't be run through an agent.";

const DURATION_FORMS =
  '  A duration is written 90s, 15m, 2h, 1h30m, 3d, 90 seconds, 2 hours or a week.';

/* ────────────────────── helpers ────────────────────── */

/**
 * Render an `examples` list to aligned `<indent><cmd>  — <note>` lines.
 * Returns `[]` for an absent / empty list so callers can gate a heading.
 */
function renderExampleLines(
  examples: ExampleDefinition[] | undefined,
  indent: string
): string[] {
  if (!examples || examples.length === 0) return [];
  const width = Math.max(...examples.map((e) => e.cmd.length));
  return examples.map((e) =>
    e.note
      ? `${indent}${e.cmd.padEnd(width)}  — ${e.note}`
      : `${indent}${e.cmd}`
  );
}

/**
 * Render an options map to aligned `<indent>-x, --name <val>   desc`
 * lines. Booleans carry no value placeholder; everything else shows
 * `<field>`. Returns `[]` for an empty map so callers can gate a
 * heading.
 */
function renderOptionLines(
  options: Record<string, OptionDefinition> | undefined,
  indent: string
): string[] {
  if (!options) return [];
  const entries = Object.entries(options);
  if (entries.length === 0) return [];
  const forms = entries.map(([name, def]) => {
    const flag = def.short ? `-${def.short}, --${name}` : `--${name}`;
    const val =
      def.type === 'boolean'
        ? ''
        : def.type === 'enum' && def.values
          ? ` <${def.values.join('|')}>`
          : def.type === 'duration'
            ? ` <duration>`
            : ` <${def.field ?? name}>`;
    return { form: `${flag}${val}`, desc: def.description ?? '' };
  });
  const width = Math.max(...forms.map((f) => f.form.length));
  return forms.map((f) =>
    f.desc ? `${indent}${f.form.padEnd(width)}   ${f.desc}` : `${indent}${f.form}`
  );
}

function normalizeOptions(
  raw: Record<string, OptionDefinition> | undefined
): Record<string, OptionDefinition> {
  if (!raw) return {};
  return raw;
}

/**
 * Coerce `scope: 'foo'` to `['foo']` in place. Empty strings are
 * normalized to `undefined` (so the dispatcher's "default to
 * 'here'" branch fires). Idempotent — re-running on an already-
 * arrayed scope leaves it alone.
 */
function normalizePositionalScope(def: PositionalDefinition): void {
  const s = def.scope;
  if (Array.isArray(s)) return;
  if (typeof s !== 'string') {
    delete def.scope;
    return;
  }
  if (s.length === 0) {
    delete def.scope;
    return;
  }
  def.scope = [s];
}

/**
 * Same shape as `normalizePositionalScope` but for an option's
 * `scope` field. Options of `type: object` / `type: objects` ride
 * through the same `resolveAndValidate` pipeline as positionals;
 * having the field always-arrayed simplifies the dispatcher.
 */
function normalizeOptionScope(def: OptionDefinition): void {
  const s = def.scope;
  if (Array.isArray(s)) return;
  if (typeof s !== 'string') {
    delete def.scope;
    return;
  }
  if (s.length === 0) {
    delete def.scope;
    return;
  }
  def.scope = [s];
}

function optionFieldName(
  scope: Record<string, OptionDefinition>,
  def: OptionDefinition
): string {
  for (const [name, candidate] of Object.entries(scope)) {
    if (candidate === def) return name;
  }
  return def.field ?? '';
}

/**
 * Render an args array as `[at] <req> [opt] <greedy...>` form. A
 * field's `prepositions` render as a leading `[at]` / `[at|on]` marker
 * (always optional — the matcher consumes them only if present).
 */
function renderArgs(args: PositionalDefinition[] | undefined): string {
  if (!args || args.length === 0) return '';
  return args
    .map((def) => {
      // A `prepositionRequired` slot shows its preposition bare, as part
      // of the shape: `to <person>`, or `[to <person>]` when optional.
      if (def.prepositionRequired && def.prepositions && def.prepositions.length > 0) {
        const named = def.greedy ? `<${def.name}...>` : def.type === 'object-list' ? `<${def.name}>, <${def.name}>…` : `<${def.name}>`;
        const phrase = `${def.prepositions.join('|')} ${named}`;
        const required = def.required === true || (def.greedy === true && def.required !== false);
        return required ? phrase : `[${phrase}]`;
      }
      const label =
        def.type === 'enum' && def.values ? def.values.join('|') : def.name;
      const core = def.greedy
        ? `<${label}...>`
        : def.required
          ? def.type === 'object-list' ? `<${label}>, <${label}>…` : `<${label}>`
          : `[${label}]`;
      const preps =
        def.prepositions && def.prepositions.length > 0
          ? `[${def.prepositions.join('|')}] `
          : '';
      return `${preps}${core}`;
    })
    .join(' ');
}

/**
 * Enforce greedy-must-be-last and no-required-after-optional
 * invariants on a single args array.
 */
function validateArgOrdering(
  args: PositionalDefinition[] | undefined,
  filePath: string,
  label: string
): void {
  if (!args) return;

  let sawOptional = false;
  for (let i = 0; i < args.length; i++) {
    const def = args[i]!;
    if (!def.name) {
      throw new Error(
        `arg at ${label}[${i}] is missing required \`name\` field (${filePath})`
      );
    }
    if (def.prepositionRequired && !(def.prepositions && def.prepositions.length > 0)) {
      throw new Error(
        `arg "${def.name}" at ${label}[${i}] declares \`prepositionRequired\` ` +
          `but lists no \`prepositions:\` (${filePath})`
      );
    }

    // ⭐ Greedy must be last — UNLESS everything after it declares a
    // preposition to stop at. The binder already implements exactly
    // that (`collectLaterPrepositions` + the boundary-lookahead slice in
    // `CommandLogic`): a greedy field consumes tokens until it meets a
    // later field's preposition. This invariant forbade the only shape
    // that could reach it, so that lookahead was dead code.
    //
    // ⚠ It also made a natural command shape inexpressible, and the
    // libations build shipped one: `order <cocktail…> with <brand>`.
    // Without a greedy cocktail, `order old fashioned` bound only
    // "old" — and a live drive found FOURTEEN of the bar's twenty-six
    // menu items unorderable for exactly that reason ("Gin & tonic",
    // "Tom Collins", "Moscow mule", "Glass of red"…).
    //
    // The relaxation is narrow on purpose: a following field with NO
    // preposition would have no boundary token, so the greedy field
    // would swallow it and the shape really would be ambiguous.
    if (def.greedy && i !== args.length - 1) {
      const trailing = args.slice(i + 1);
      const allBounded = trailing.every(
        (a) => a.prepositions && a.prepositions.length > 0
      );
      if (!allBounded) {
        throw new Error(
          `greedy arg must be last, or be followed only by prepositional ` +
            `args (a boundary to stop at): ${filePath} ${label} arg "${def.name}"`
        );
      }
    }

    const isOptional = def.required === false;
    /*
     * ⚠⚠ **`greedy` defaults an arg to required; it does not OVERRIDE an
     * explicit `required: false`.**
     *
     * This line read `def.greedy === true` unconditionally, and the
     * header called greedy *"`required: true` by definition"* — which
     * contradicted the sibling rule directly above it. That rule was
     * deliberately relaxed so a greedy arg may be followed by
     * PREPOSITIONAL args (`order <cocktail…> with <brand>`), and this
     * one then refused the same shape whenever the trailing
     * prepositional arg was itself greedy and optional.
     *
     * ⭐ Found by driving `measure light with the photometer`. The whole
     * reading ladder wants `<channel> [<subject…>] [with <tool…>]`, and
     * both of the optional tails need `greedy` or an article eats a
     * positional — `with the photometer` binds `the` and `photometer`
     * as two, trips "too many arguments", and dies as an unknown shape.
     * The view says `required: false` and means it; a default is not a
     * declaration.
     */
    const isRequired =
      def.required === true || (def.greedy === true && def.required !== false);

    if (sawOptional && isRequired) {
      throw new Error(
        `required arg cannot follow optional: ${filePath} ${label} arg "${def.name}"`
      );
    }
    if (isOptional) sawOptional = true;
  }
}

/**
 * Field-name uniqueness across the entire command. Mutually-
 * exclusive syntax variants and mutually-exclusive subcommands are
 * allowed to repeat names.
 *
 * Also enforces the `subcommand` reserved name when the verb has
 * subcommands — the matcher stamps the active subcommand on
 * `model.subcommand`, so a YAML can't compete with that key.
 */
/**
 * Validate `cardinality` / `onExcess` / `onShortage` for a single
 * field. Throws at YAML-load time on invalid combos.
 */
function validateCardinality(
  field: { type?: string; name?: string; cardinality?: { min?: number; max?: number; exactly?: number }; onExcess?: string; onShortage?: string; onFiltered?: string },
  filePath: string,
  scope: string,
): void {
  const fname = field.name ?? '<option>';

  // `exactly` is sugar for min == max; reject coexisting with min/max.
  if (field.cardinality?.exactly !== undefined) {
    if (
      field.cardinality.min !== undefined ||
      field.cardinality.max !== undefined
    ) {
      throw new Error(
        `${filePath} (${scope}.${fname}): cardinality.exactly cannot coexist with cardinality.min or cardinality.max`
      );
    }
    if (
      !Number.isFinite(field.cardinality.exactly) ||
      field.cardinality.exactly < 0
    ) {
      throw new Error(
        `${filePath} (${scope}.${fname}): cardinality.exactly must be a non-negative number`
      );
    }
  }
  if (
    field.cardinality?.min !== undefined &&
    field.cardinality?.max !== undefined &&
    field.cardinality.min > field.cardinality.max
  ) {
    throw new Error(
      `${filePath} (${scope}.${fname}): cardinality.min (${field.cardinality.min}) cannot exceed cardinality.max (${field.cardinality.max})`
    );
  }


  // Cardinality / onExcess policies are only meaningful for MQL
  // fields; reject on non-MQL types.
  if (
    (field.cardinality !== undefined ||
      field.onExcess !== undefined ||
      field.onShortage !== undefined ||
      field.onFiltered !== undefined) &&
    field.type !== 'object' &&
    field.type !== 'objects'
  ) {
    throw new Error(
      `${filePath} (${scope}.${fname}): cardinality / onExcess / onShortage / onFiltered are only valid on object / objects fields (got type=${field.type ?? 'undefined'})`
    );
  }

  // ⚠ `onFiltered` is meaningless without a `requires:` — there is
  // nothing to discard — so declaring one without the other is an
  // authoring mistake, caught here rather than shipping a policy that
  // can never fire.
  //
  // ⚠ The VALUE is not re-checked here: the command schema's enum already
  // refuses anything outside `take | warn | error`, on both load paths
  // (`fromYaml` and `fromView` both run it). A second copy would be a
  // check that can never fire — the `lint:does-nothing` category.
  if (field.onFiltered !== undefined) {
    const requires = (field as { requires?: unknown }).requires;
    if (requires === undefined || requires === 'any') {
      throw new Error(
        `${filePath} (${scope}.${fname}): onFiltered needs a \`requires:\` to filter by — ` +
          `without one nothing is ever discarded and the policy can never fire`
      );
    }
  }

  // Per-type onExcess policy enums.
  if (field.onExcess !== undefined) {
    const validForObject = ['top', 'prompt', 'error'];
    const validForObjects = ['take-all', 'prompt', 'truncate', 'error'];
    if (field.type === 'object' && !validForObject.includes(field.onExcess)) {
      throw new Error(
        `${filePath} (${scope}.${fname}): onExcess='${field.onExcess}' invalid on type='object'; valid: ${validForObject.join(', ')}`
      );
    }
    if (field.type === 'objects' && !validForObjects.includes(field.onExcess)) {
      throw new Error(
        `${filePath} (${scope}.${fname}): onExcess='${field.onExcess}' invalid on type='objects'; valid: ${validForObjects.join(', ')}`
      );
    }
  }

  // onShortage v1 enum.
  if (field.onShortage !== undefined && field.onShortage !== 'error') {
    throw new Error(
      `${filePath} (${scope}.${fname}): onShortage='${field.onShortage}' invalid in v1; only 'error' is supported`
    );
  }

  // `cardinality` and `onShortage` make no sense on `object` (cardinality
  // is implicit `{ exactly: 1 }`).
  if (field.type === 'object' && field.cardinality !== undefined) {
    throw new Error(
      `${filePath} (${scope}.${fname}): cardinality is not valid on type='object' (implicit { exactly: 1 })`
    );
  }
}

/**
 * ⛔ A subcommand stanza is a LEAF (owner rule 2026-11-10): a command is
 * `verb target` or `verb subcommand target`, never deeper. A non-diegetic
 * verb that wants a second word takes a hyphenated compound NAME
 * (`client-layout save <name>`), never a nested stanza. The schema
 * refuses the key too; this is the same rule for a view built in code.
 */
function validateStanzaShape(
  sub: SubcommandDefinition,
  filePath: string,
  key: string
): void {
  const raw = sub as SubcommandDefinition & { subcommands?: unknown; fallthrough?: unknown };
  if (raw.subcommands !== undefined) {
    throw new Error(
      `Command definition ${filePath}: subcommand "${key}" declares subcommands: — a command is \`verb subcommand target\`, never deeper`
    );
  }
  if (raw.fallthrough !== undefined) {
    throw new Error(
      `Command definition ${filePath}: subcommand "${key}" declares fallthrough: — fallthrough is a verb-level key`
    );
  }
}

/**
 * ⭐ The grammar keys a slot may carry (D1, D4): a `type: enum` slot
 * REQUIRES `values:` and every other type REFUSES it (owner ruling
 * 2026-11-10); the list is non-empty, unique (case-insensitively), with
 * any `default:` among it; a `duration`'s default must read.
 */
function validateGrammar(
  field: Pick<FieldDefinition, 'type' | 'values' | 'granularity' | 'min' | 'max'> & {
    name?: string;
    default?: unknown;
  },
  filePath: string,
  where: string
): void {
  const label = `${filePath} (${where}${field.name ? `.${field.name}` : ''})`;
  // ⭐ A duration's step and bounds (naming overhaul D-C6), checked here so
  // a view that cannot be satisfied never loads.
  for (const key of ['granularity', 'min', 'max'] as const) {
    if (field[key] !== undefined && field.type !== 'duration') {
      throw new Error(`${label}: ${key}: is only valid on a type: duration slot (got type=${field.type ?? 'string'})`);
    }
  }
  if (field.granularity !== undefined && !['minute', 'hour', 'day'].includes(field.granularity)) {
    throw new Error(`${label}: granularity: must be minute, hour or day (got ${String(field.granularity)})`);
  }
  for (const key of ['min', 'max'] as const) {
    const v = field[key];
    if (v !== undefined && CommandDefinition.parseDuration(String(v)) === null) {
      throw new Error(`${label}: ${key}: "${String(v)}" is not a duration`);
    }
  }
  if (field.type === 'duration' && typeof field.default === 'string' && !field.default.startsWith('$')) {
    const d = CommandDefinition.parseDuration(field.default);
    const why = d === null ? null : CommandDefinition.durationRefusal(d, field);
    if (why !== null) throw new Error(`${label}: default "${field.default}" will not do — ${why}`);
  }
  if (field.type === 'enum' && field.values === undefined) {
    throw new Error(`${label}: type: enum needs values: (the closed word list)`);
  }
  if (field.values !== undefined) {
    if (field.type !== 'enum') {
      throw new Error(
        `${label}: values: is only valid on a type: enum slot (got type=${field.type ?? 'string'})`
      );
    }
    if (field.values.length === 0) {
      throw new Error(`${label}: values: must list at least one word`);
    }
    const seen = new Set<string>();
    for (const v of field.values) {
      const k = v.toLowerCase();
      if (seen.has(k)) throw new Error(`${label}: values: lists "${v}" twice`);
      seen.add(k);
    }
    if (
      typeof field.default === 'string' &&
      !field.default.startsWith('$') &&
      CommandDefinition.matchValue(field.values, field.default) === undefined
    ) {
      throw new Error(
        `${label}: default "${field.default}" is not one of values: ${field.values.join(', ')}`
      );
    }
  }
  if (
    field.type === 'duration' &&
    typeof field.default === 'string' &&
    !field.default.startsWith('$') &&
    CommandDefinition.parseDuration(field.default) === null
  ) {
    throw new Error(`${label}: default "${field.default}" is not a duration`);
  }
}

/**
 * `--async` / `--sync` / `--strict` / `--loose` are reserved framework flags (parsed ahead of
 * per-command option binding — see `CommandLogic.assemble`). A command
 * that declared an option, option-`field`, or positional named `async`
 * or `sync` would have that token silently swallowed by the reserved-flag
 * interceptor, never reaching its binder. Fail such a definition at load
 * so the collision surfaces at boot, not as a mystery at dispatch.
 */
function validateReservedFlagNames(def: CommandDefinition): void {
  // ⭐ `--strict` / `--loose` (the per-invocation `onFiltered` override,
  // controllers-are-io D23) are reserved the same way.
  const RESERVED = new Set(['async', 'sync', 'strict', 'loose']);
  const refuse = (name: string, where: string): never => {
    throw new Error(
      `name "${name}" is a reserved framework flag (--async / --sync / --strict / --loose) and cannot be used as ${where} in ${def.filePath}`
    );
  };
  const check = (name: string | undefined, where: string): void => {
    if (name !== undefined && RESERVED.has(name)) refuse(name, where);
  };
  const checkOptions = (
    opts: Record<string, OptionDefinition>,
    where: string
  ): void => {
    for (const [name, opt] of Object.entries(opts)) {
      if (RESERVED.has(name)) refuse(name, `an option name (${where})`);
      check(opt.field, `an option field (${where})`);
    }
  };
  for (const a of def.args) check(a.name, 'a positional arg');
  checkOptions(def.verbOptions, 'verb');
  checkOptions(def.payload, 'payload');
  for (const [subName, sub] of def.allSubcommands()) {
    checkOptions(sub.options ?? {}, `subcommand "${subName}"`);
    for (const a of sub.args ?? []) check(a.name, `subcommand "${subName}" arg`);
  }
}

function validateFieldNameUniqueness(def: CommandDefinition): void {
  if (def.hasSubcommands()) {
    const collide = (label: string, names: Iterable<string>): void => {
      for (const n of names) {
        if (n === SUBCOMMAND_FIELD) {
          throw new Error(
            `field name "${n}" is reserved when subcommands are declared (${label}, ${def.filePath})`
          );
        }
      }
    };
    collide('verb-scoped option', Object.keys(def.verbOptions));
    for (const [subName, sub] of def.allSubcommands()) {
      collide(`subcommand "${subName}" option`, Object.keys(sub.options ?? {}));
      collide(
        `subcommand "${subName}" arg`,
        (sub.args ?? []).map((a) => a.name)
      );
    }
  }

  // Fallthrough verbs: a subcommand name MUST NOT collide with the
  // first top-level positional's name. (The matcher distinguishes them
  // by position — known sub-name wins, unknown token falls through to
  // bind against the positional — but identical names produce confusing
  // help/error text.)
  if (def.fallthrough && def.args.length > 0) {
    const firstArgName = def.args[0]!.name;
    if (def.subcommands[firstArgName]) {
      throw new Error(
        `top-level positional "${firstArgName}" collides with subcommand of the same name in ${def.filePath}`
      );
    }
  }

  // Verb-scoped option names — collisions with positionals,
  // payload, or subcommand-scoped options are reportable.
  const verbOptionNames = new Set<string>();
  for (const [name, opt] of Object.entries(def.verbOptions)) {
    verbOptionNames.add(opt.field ?? name);
  }

  // Payload field names — same uniqueness story.
  const payloadNames = new Set<string>();
  for (const [name, opt] of Object.entries(def.payload)) {
    const fname = opt.field ?? name;
    if (verbOptionNames.has(fname)) {
      throw new Error(
        `payload field "${fname}" collides with verb-scoped option in ${def.filePath}`
      );
    }
    payloadNames.add(fname);
  }

  // Top-level positional args.
  {
    const seen = new Set<string>();
    for (const a of def.args) {
      if (seen.has(a.name)) {
        throw new Error(
          `arg name "${a.name}" duplicated in top-level args in ${def.filePath}`
        );
      }
      seen.add(a.name);
      if (verbOptionNames.has(a.name)) {
        throw new Error(
          `arg name "${a.name}" collides with verb-scoped option in ${def.filePath}`
        );
      }
      if (payloadNames.has(a.name)) {
        throw new Error(
          `arg name "${a.name}" collides with payload field in ${def.filePath}`
        );
      }
    }
  }

  for (const [subName, sub] of def.allSubcommands()) {
    const subOptionNames = new Set<string>();
    for (const [name, opt] of Object.entries(sub.options ?? {})) {
      subOptionNames.add(opt.field ?? name);
    }

    for (const n of subOptionNames) {
      if (verbOptionNames.has(n)) {
        throw new Error(
          `field name "${n}" collides between verb-scoped option and subcommand "${subName}" option in ${def.filePath}`
        );
      }
    }

    const seenArg = new Set<string>();
    for (const a of sub.args ?? []) {
      if (seenArg.has(a.name)) {
        throw new Error(
          `arg name "${a.name}" duplicated in subcommand "${subName}" of ${def.filePath}`
        );
      }
      seenArg.add(a.name);
      if (verbOptionNames.has(a.name) || subOptionNames.has(a.name)) {
        throw new Error(
          `arg name "${a.name}" collides in subcommand "${subName}" of ${def.filePath}`
        );
      }
    }
  }
}
