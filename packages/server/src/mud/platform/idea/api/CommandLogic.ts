// CommandLogic — the hot-reloadable logic singleton behind CommandApi.
// (Doc comment lives on the class declaration below so @internal lands
// on the reflection TypeDoc emits, not on the module.)

import { randomInt } from 'crypto';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { NON_TEMPLATE_DIRS } from '../../../lib/paths';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { Stuff } from '../../../lib/stuff/Stuff';
import type { Container } from '../../../lib/spatial/Container';
import type { Containable } from '../../../lib/spatial/Containable';
import type { CommandGiver, RecencyBucket } from '../../../lib/command/CommandGiver';
import type { Focused } from '../../../lib/command/Focused';
import { ArrayApi } from '../../../api/array';
import { ShellApi } from '../../../api/shell';
import { PromptApi } from '../../../api/prompt';
import type Interactive from '../Interactive';
import type { Sensor } from '../../../lib/message/Sensor';
import { CommandDefinition } from '../../../lib/command/CommandDefinition';
import { fileURLToPath, pathToFileURL } from 'url';
import {
  dirname,
  isAbsolute,
  join,
  resolve as resolvePath,
  sep,
} from 'path';
import { readFileSync, readdirSync, existsSync } from 'fs';
import { DocumentApi } from '../../../api/document';
import { PersistApi } from '../../../api/persist';
import { PackApi } from '../../../api/pack';
import type { StoredDocument } from '../../../lib/document/StoredDocument';
import { SecurityApi } from '../../../api/security';
import Ajv, { type ValidateFunction } from 'ajv';
import { CARD_IDS } from '@saxonberg/types';
import type { WhichAnswer, WhichCollision, WhichGroup, WhichLine, WhichRelation, WhichSource, WhichVerb } from '@saxonberg/types';
import type { Relating } from '../../../lib/relation/Relating';
import { BUILTIN_RELATION_WORDS } from '../../../lib/relation/BuiltinRelations';
import { SourceTreeApi } from '../../../api/source-tree';
import type {
  MessageFrame,
  Note,
  Status,
  AffordanceEntry,
  RefusalFactWire,
} from '@saxonberg/types';
import {
  MqlApi,
  MqlPermissionError,
  type MqlMany,
  type MqlManyResult,
  type MqlMatchVia,
  type MqlOneResult,
} from '../../../api/mql';
import { CompactApi } from '../../../api/compact';
import { MixinApi } from '../../../api/mixin';
import { type MixinName } from '../../../lib/mixin';
import { PerceptionApi } from '../../../api/perception';
import { AccessApi } from '../../../api/access';
import { GroupApi } from '../../../api/group';
import { ExecutionContextApi, OMNI_SCOPE } from '../../../api/execution-context';
import { SecurityError } from '../../../lib/security/errors';
import { SandboxWriteRefusedError } from '../../../../backend/PersistenceManager';
import {
  CommandLineApi,
  type ParsedCommand,
  type RawToken,
} from '../../../api/command-line';
import type { GenderedSlot } from '../../../api/mql';
import { Pronouns } from '@saxonberg/types';
import {
  CommandApi,
  collectPhaseEffects,
  validatePhaseEffect,
  SUBCOMMAND_FIELD,
  HOOKABLE_PHASES,
  IMPLEMENTED_REPLACE_HANDLERS,
  type ExecuteCommandOpts,
  type CommandContext,
  type CreateCommandContextArgs,
  type AliasExpansionInfo,
  type Parser,
  type CommandContributions,
  type FieldValue,
  type ModelData,
  type CommandModel,
  type AffordanceResolution,
  type CompositionEntry,
  type FieldValidator,
  type CommandValidator,
  type ValidatorPreloads,
  type MixinRequirement,
  type CardinalitySpec,
  type CardinalityHow,
  type OnExcessPolicy,
  type OnShortagePolicy,
  type CommandPhase,
  type PhaseEffect,
  type FieldDefinition,
  type PositionalDefinition,
  type SubcommandDefinition,
  type OptionDefinition,
  type AssembleSuccess,
  type AssembleResult,
  type AssembleOptions,
  type ResolveModelOptions,
} from '../../../api/command';
import type { OnFilteredPolicy, WhichAsking, WhichResult, WhichRelationsResult } from '../../../api/command';
import { GrammarApi } from '../../../api/grammar';
import { QuantityApi } from '../../../api/quantity';
import { MessageApi } from '../../../api/message';
import { StuffApi } from '../../../api/stuff';
import { DiagnosticApi } from '../../../api/diagnostics';
import { Mml } from '../../../api/mml';
import { ContentError, Refusal, Unavailable, type RefusalFacts } from '../../../lib/errors';
import ReasonCatalogue from '../catalogue/ReasonCatalogue';

/** The document store and the installer — the callers of a kind's service. */
const DocumentServiceCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/platform/idea/api/DocumentLogic#DocumentLogic'),
  SecurityPolicies.FromModule('/platform/idea/api/PackLogic#PackLogic'),
);

const CommandApiCallers = SecurityPolicies.AnyOf(
  SecurityPolicies.FromModule('/api/command#CommandApi'),
  SecurityPolicies.SelfOnly
);

/**
 * Cached command definitions by filename (load-once sharing). Module-
 * level so it survives `dest`/recreate of the singleton — the cache is
 * conceptually process-wide, keyed off the on-disk YAML.
 */
const commands: Map<string, CommandDefinition> = new Map();

/**
 * The reach validator's path: a defaulted slot that declares it is narrowed
 * to what is to hand where it sits (size and carrying, finalize run 16).
 */
const CAN_REACH = '/lib/command/validators/canReach';

// Get path to command YAML directory
const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
// The logic singleton lives one directory deeper than the face
// (`obj/api/` vs `api/`); the cmd dir is `mud/cmd`, the mud root is
// `mud/`, so the relative offsets are one extra `..` from here.
/**
 * Project's `src/mud/` — root for absolute (`/X`) validator specs AND
 * for `world/`-prefixed content-local command bundles (a locality's
 * bespoke verb specs living with its content under
 * `world/<sphere>/<locality>/commands/`).
 */
const MUD_ROOT = resolvePath(__dirname, '../../..');

/** `/platform/cmd/perception/look` → `platform/cmd/perception/look.yaml`: the key is the path. */

/**
 * ⛔ Does this world admit `cmd`? A `testOnly` view (the `testharness`
 * scaffolding) exists only in a test environment — everywhere else the
 * loader withholds it, so the verb is unknown, unhelped and unafforded.
 * Consulted wherever a definition enters the `commands` map.
 */
function admitsView(cmd: CommandDefinition): boolean {
  return !cmd.testOnly || SecurityApi.isTestEnvironment();
}

function viewKeyOf(docPath: string): string {
  return `${docPath.replace(/^\//, '')}.yaml`;
}

/** Is there a document store to serve views from? (A stubbed PM is not one.) */
function storeAvailable(): boolean {
  try {
    return PersistApi.isConnected();
  } catch {
    return false;
  }
}

/**
 * The packs' `content/` roots — what views are read from OFFLINE (no
 * document store: a unit test, a stripped boot). A checkout with no
 * resolvable packs reads nothing. Never consulted while a store exists.
 */
/**
 * Has `preloadAll` served the views from a document store? Once it has,
 * the store is the ONLY source and a miss is a miss (content-packs wave
 * 3 — no disk fallback). Until then (offline: a unit test, a stripped
 * boot) the packs' own files are read. Reset by `clearCache`.
 */
let servedFromStore = false;

let offlineRoots: string[] | null = null;
function offlineContentRoots(): string[] {
  if (offlineRoots) return offlineRoots;
  try {
    offlineRoots = PackApi.contentRoots();
  } catch {
    offlineRoots = [];
  }
  return offlineRoots;
}

/**
 * The pack file for a view key, offline: the key IS the content-relative
 * path (`platform/cmd/perception/look.yaml`, `world/<…>/cmd/<verb>.yaml`)
 * — the same files the installer reads. Null when no pack ships it.
 */
function offlineFileFor(key: string): string | null {
  for (const root of offlineContentRoots()) {
    const file = join(root, key);
    if (existsSync(file)) return file;
  }
  return null;
}

/** Every view key the packs ship, offline: every tree's `cmd` dirs (not the `idea/cmd` controller mirror). */
function offlineViewKeys(): string[] {
  const keys: string[] = [];
  for (const root of offlineContentRoots()) {
    if (!existsSync(root)) continue;
    for (const e of readdirSync(root, { withFileTypes: true })) {
      if (!e.isDirectory() || e.name.startsWith('.')) continue;
      if (NON_TEMPLATE_DIRS.has(e.name)) continue;
      for (const f of readdirSync(join(root, e.name), { recursive: true }) as string[]) {
        const norm = f.split(sep).join('/');
        if (!norm.endsWith('.yaml') || norm.split('/').includes('__tests__')) continue;
        const dirs = norm.split('/').slice(0, -1);
        const at = dirs.lastIndexOf('cmd');
        if (at < 0 || dirs[at - 1] === 'idea') continue;
        keys.push(`${e.name}/${norm}`);
      }
    }
  }
  return keys.filter((k, i) => keys.indexOf(k) === i);
}

/**
 * Status auto-escalation table. A note of the given kind implies
 * at least the returned status; the accumulator keeps the
 * strongest-seen status by rank. Internal — consumed only by
 * `CommandContextImpl.note`.
 */
function autoEscalationFor(kind: Note['kind']): Status | undefined {
  switch (kind) {
    case 'quantity-clamped':
      return 'partial';
    case 'target-declined':
      return 'partial';
    // The run broke to a walk: the traverse happened, under a slower
    // mode than asked — partial, like a clamped quantity.
    case 'pace-broken':
      return 'partial';
    case 'quantity-clamped-rejected':
      return 'declined';
    case 'empty-result':
      return 'declined';
    case 'controller-rejected':
      return 'declined';
    case 'refused':
      return 'declined';
    case 'mixin-missing':
      return 'declined';
    case 'locomotion-gate-failed':
      return 'declined';
    case 'slot-occupied':
      return 'declined';
    case 'command-rejected':
      return 'declined';
    case 'mql-error':
      return 'declined';
    case 'validator-failed':
      return 'declined';
    case 'controller-error':
      return 'error';
    // A lost-update guard firing is the command being REFUSED, not the
    // command erroring: the page is fine, the edit is not applied, and
    // the author is expected to reapply it. `declined` is what the
    // client renders as "that didn't go through", which is exactly
    // right, whereas `error` would read as the wiki being broken.
    case 'wiki-edit-conflict':
      return 'declined';
    // match-ambiguous, engagement-*: no escalation
    default:
      return undefined;
  }
}

const STATUS_RANK: Record<Status, number> = {
  ok: 0,
  partial: 1,
  declined: 2,
  error: 3,
};

class CommandContextImpl implements CommandContext {
  public commandGiver: Stuff & CommandGiver;
  public location: (Stuff & Container) | null;
  public commandText: string;
  public executionId: string;
  public commandId: string;
  public verb: string;
  public command: CommandDefinition;
  public commandSource: Stuff;
  public interactive?: Interactive;
  public aliasExpansion?: AliasExpansionInfo;
  public bodyFields?: Record<string, unknown>;
  public barId?: string;
  public filterPolicy?: OnFilteredPolicy;
  public scriptLine?: string;

  private _notes: Note[] = [];
  private _status: Status = 'ok';
  private _statusExplicit = false;
  private _refusal: Refusal | null = null;

  constructor(args: CreateCommandContextArgs) {
    this.commandGiver = args.commandGiver;
    this.location = args.location;
    this.commandText = args.commandText;
    this.executionId = args.executionId;
    this.commandId = args.commandId;
    this.verb = args.verb;
    this.command = args.command;
    // Default unattributed construction to the giver — the innate case.
    // Production dispatch always passes commandSource explicitly.
    this.commandSource = args.commandSource ?? args.commandGiver;
    if (args.interactive !== undefined) this.interactive = args.interactive;
    if (args.bodyFields !== undefined) this.bodyFields = args.bodyFields;
    if (args.barId !== undefined) this.barId = args.barId;
    if (args.filterPolicy !== undefined) this.filterPolicy = args.filterPolicy;
    if (args.scriptLine !== undefined) this.scriptLine = args.scriptLine;
  }

  requireInteractive(what: string): Interactive | null {
    if (this.interactive) return this.interactive;
    this.note({
      kind: 'command-rejected',
      reason: 'needs-input',
      detail: `${this.verb || 'that'} needs ${what} when run from a script`,
    });
    return null;
  }

  note(n: Note): void {
    this._notes.push(n);
    if (this._statusExplicit) return;
    const implied = autoEscalationFor(n.kind);
    if (
      implied !== undefined &&
      STATUS_RANK[implied] > STATUS_RANK[this._status]
    ) {
      this._status = implied;
    }
  }

  setStatus(s: Status): void {
    this._status = s;
    this._statusExplicit = true;
  }

  getNotes(): readonly Note[] {
    return this._notes;
  }

  getStatus(): Status {
    return this._status;
  }

  refuse(refusal: Refusal | { ok?: false; reason: string; facts?: unknown; at?: string }): void {
    const live =
      refusal instanceof Refusal
        ? refusal
        : new Refusal(
            refusal.reason,
            (refusal.facts ?? {}) as RefusalFacts,
            refusal.at !== undefined ? { at: refusal.at } : undefined,
          );
    // ⭐ The model's answer that the line did not fit the view's shape —
    // the binder's own `shape-fall-through`, said exactly as the binder says
    // it (the view's usage), because the shape a line needs can depend on
    // what it names (bodies D138: a body of one house takes no house word,
    // so the parser cannot require one, and the Compact's `election close`
    // with none still answers what it answered when the parser did).
    if (live.reason === 'shape-fall-through') {
      this.note({ kind: 'command-rejected', reason: 'shape-fall-through', detail: this.command.getUsage() || this.verb });
      return;
    }
    // The first refusal is the one that stopped the command.
    this._refusal ??= live;
    this.note({
      kind: 'refused',
      reason: reasonCatalogue().codeOf(live.reason),
      facts: wireOf(live.facts),
      ...(live.at !== undefined ? { at: live.at } : {}),
    });
  }

  getRefusal(): Refusal | null {
    return this._refusal;
  }
}

/** The reasons catalogue singleton — the one reached as `CommandApi.reasons()`. */
function reasonCatalogue(): ReasonCatalogue {
  return StuffApi.singletonSync('/platform/idea/catalogue/ReasonCatalogue', () => new ReasonCatalogue());
}

/**
 * A refusal's facts as the envelope carries them: a thing as its
 * reference, a list of things as references, a number as itself, and
 * anything else as text.
 */
function wireOf(facts: Readonly<Record<string, unknown>>): Record<string, RefusalFactWire> {
  const out: Record<string, RefusalFactWire> = {};
  for (const [name, value] of Object.entries(facts)) {
    if (value === undefined || value === null) continue;
    if (value instanceof Stuff) out[name] = MessageApi.refOf(value);
    else if (Array.isArray(value) && value.every((v) => v instanceof Stuff)) {
      out[name] = (value as Stuff[]).map((v) => MessageApi.refOf(v));
    } else if (typeof value === 'number') out[name] = value;
    else out[name] = value instanceof Mml ? plainOf(value) : String(value);
  }
  return out;
}

/** A worded line as plain text — what a note's `detail` carries. */
function plainOf(line: Mml): string {
  return line
    .toString()
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&amp;/g, '&');
}

/** The letters and digits of a reference: none that reads as another. */
const REFERENCE_CHARS = '23456789ABCDEFGHJKMNPQRSTVWXYZ';

/** A reference for one broken command, short enough to say out loud. */
function newReference(): string {
  return Array.from({ length: 4 }, () => REFERENCE_CHARS[randomInt(REFERENCE_CHARS.length)]).join('');
}

/** What is said when even the row that words a failure cannot be read. */
const LAST_RESORT = 'Something went wrong.';

/**
 * Was this thrown because the act was typed inside a circle and reached for
 * the world outside it — the boundary's denial, or a write its collection's
 * policy refuses? (docs/subsystems/sandbox.md)
 */
function heldByCircle(error: unknown): boolean {
  const scope = ExecutionContextApi.getCircleScope();
  if (scope === null || scope === OMNI_SCOPE) return false;
  if (error instanceof SecurityError) return error.policyName === 'SandboxBoundary';
  return error instanceof SandboxWriteRefusedError;
}

/**
 * A name typed for `field` could not be looked up: what stopped it, on the
 * envelope. ⭐ A thing standing outside the circle it was named in is refused
 * in words; the boundary's own text is the developer's (its receipt has it).
 */
function noteUnresolved(context: CommandContext, field: string, err: unknown): void {
  if (heldByCircle(err)) context.refuse({ ok: false, reason: 'inside-circle' });
  else context.note({ kind: 'mql-error', field, stage: 'resolve', detail: err instanceof Error ? err.message : String(err) });
}

/**
 * CommandLogic — the hot-reloadable logic singleton behind
 * {@link CommandApi}.
 *
 * Owns the command-pipeline orchestration: the filename-keyed
 * `CommandDefinition` cache, the YAML preload pass, the matcher
 * (`assemble` / `assembleFromStructured`), MQL resolution + validator
 * machinery, the recency-stack deltas, and schema-delta emission.
 * Lives at `/platform/idea/api/command` (a stateless `Stuff` singleton, no
 * backing `Template`); `CommandApi`'s public statics forward here via
 * `StuffApi.singletonSync`. `dest /platform/idea/api/command` reloads it.
 *
 * Gating (the guts-variant recipe): every public method carries
 * `AnyOf(FromModule('/api/command#CommandApi'), SelfOnly)`.
 * `FromModule` admits the Api facade forwarders; `SelfOnly` admits the
 * intra-singleton `this.x()` self-calls (e.g. `resolveModel` →
 * `this.applyCardinalityPolicy`, `resolveAndValidate` →
 * `this.resolveModel`). Module-private free functions that route back
 * through the face (`CommandApi.getCommand` / `resolveValidator` /
 * `validateAgainstJsonSchema` in the recency + coercion helpers) are
 * re-admitted by `FromModule` — the call frame is the face forwarder.
 * Shared stateless helpers stay module-private free functions —
 * off-class, ungated, un-callable from outside.
 *
 * The `FromModule`/`SelfOnly` gate is applied **per public method**,
 * not at the class level: a class-level default would also cover the
 * inherited `Stuff`/`Idea` framework methods the framework itself
 * invokes (e.g. during `register`), whose caller is `StuffApi`, and
 * they'd be denied. (Mirrors `ContainmentLogic` / `LocomotionLogic`.)
 *
 * @internal
 */
/**
 * ⭐⭐ **The world arm.** A `world` query is refused for everyone; the
 * engine then asks the executive about the person who typed it, and if
 * the answer is yes the SAME query runs again — this time inside an
 * execution environment carrying the grant — and they are told what it
 * cost.
 *
 * Three shapes, and all three matter:
 *
 *  - **Catch-and-retry**, not check-then-run. The refusal is the
 *    resolver's, thrown from wherever `world` actually appears — a
 *    chain head, a mid-chain intersect, a scope keyword — so nothing
 *    here has to know the grammar, and a new place `world` can appear
 *    is covered the day it exists.
 *  - **The authority is asked only when a query is refused.** An
 *    ordinary command never pays for the lookup.
 *  - **The retry is the ordinary entry point.** There is no
 *    differently-gated resolve method: `MqlApi.resolveMany` is what
 *    everybody calls, and what changed is the environment it runs in.
 *
 * ⛔ There is no flag on `MqlContext` and no calling convention deciding
 * this: a permission a caller can hand itself is not a permission, and
 * which function called says nothing about who is at the helm. Who may
 * do this is decided in exactly one place —
 * {@link CompactApi.readWorldAs}. Returns `null` when this was not a
 * `world` refusal, or the executive said no, and the caller then
 * rethrows so the ordinary `mql-error` path reports the refusal text.
 */
async function worldRetry(
  err: unknown,
  raw: string,
  giver: Stuff & CommandGiver,
  scope: string,
  field: string,
  context: CommandContext,
): Promise<MqlMany | null> {
  if (!(err instanceof MqlPermissionError)) return null;
  if (err.operator !== 'world') return null;
  const out = await CompactApi.readWorldAs(giver, () =>
    MqlApi.resolveMany(raw, { commandGiver: giver, scope }),
  );
  if (!out) return null;
  if (out.scan) {
    context.note({
      kind: 'registry-scan',
      field,
      scanned: out.scan.scanned,
      indexed: out.scan.indexed,
      shape: out.scan.shape,
    });
  }
  // What the giver perceives of the world read (D23).
  return perceivedOf(out, giver);
}

/**
 * ⭐⭐ **One `requires:`-aware scope walk, and the policy on what it
 * discards.**
 *
 * This was written FOUR times — the positional loop and the option loop,
 * each with an `objects` branch and a singular branch, the last of them
 * carrying the comment *"Same `requires:`-aware scan as the positional
 * loop."* Four copies of a control-flow rule is how one of them acquires
 * a different opinion; extracting it is most of why this change is safe.
 *
 * ## What the walk does, and why the chain survives
 *
 * A scope's answer counts only if something in it satisfies the slot's
 * `requires:`; otherwise the scan moves to the next scope. That is what
 * makes `talk dave` reach the barkeep when `$focus` is the room *"Dave's
 * Bar"* — the room matches the word, fails the kind, and the chain falls
 * through.
 *
 * ⚠⚠ **The chain is NOT replaced by one pool, and that is deliberate.**
 * The chain does two jobs: it ORDERS by preference (`$focus` first —
 * look at what I am attending to) and it FILTERS by kind. Only the
 * second was ever the complaint. Collapsing to one pool would have made
 * the focused object just another candidate, which is a silent
 * regression in the exact place the player is most likely to notice —
 * so ordering stays, and the DISCARD becomes counted and declared.
 *
 * ## What it now says
 *
 * Every candidate that matched the player's word and failed the kind is
 * counted, across every scope tried. `onFiltered` then decides whether
 * that is silent (`take`, the default and today's behaviour), spoken
 * (`warn`), or refused (`error`).
 *
 * ⚠ The `firstRaw` fallback is unchanged: when NOTHING anywhere is
 * admissible, the first raw match binds anyway so the field's validator
 * can say why — *"a rock doesn't open"* — rather than the scan
 * pretending it saw nothing. That is the 0-of-N cell, and it was already
 * honest.
 */
/**
 * `r.vias` re-aligned to `kept` — a subset of `r.stuff`, in order, as the
 * cardinality policy returns it. One object may appear twice with two
 * vias (a room, and the room's feature), so each position is consumed
 * once.
 */
function viasAligned(r: MqlMany, kept: readonly Stuff[]): (MqlMatchVia | undefined)[] {
  const used = new Set<number>();
  return kept.map((s) => {
    const i = r.stuff.findIndex((x, j) => x === s && !used.has(j));
    if (i < 0) return undefined;
    used.add(i);
    return r.vias?.[i];
  });
}

/**
 * A field's scope fallback chain, expanded (`$focus` and stored vars).
 *
 * ⚠ A `here` try is DROPPED when a later try is `reachable`: `reachable`
 * is the giver's person + `here` + peers, so it already holds everything
 * `here` would find, and `here` alone is the room and its features
 * without the things lying in it. With the focus at its default (`here`),
 * `scope: ['$focus', 'reachable']` stopped at that subset, and any word
 * in the room's own name won outright: `look clay` in the clay pit looked
 * at the PIT, never the lumps of clay on its floor (ceramics browser
 * walk). A drilled focus (`#id`, a fragment) is kept — it is a real
 * narrowing, and what drill-first means.
 */
function scopeTries(yamlScopes: readonly string[], giver: Stuff): string[] {
  const tries = yamlScopes.map((s) => ShellApi.expandVariables(s, giver));
  return tries.filter(
    (t, i) =>
      !(
        ['here', '~here'].includes(t.trim().toLowerCase()) &&
        tries.slice(i + 1).some((u) => u.trim().toLowerCase() === '~reachable')
      ),
  );
}

/**
 * ⭐ Does a candidate satisfy every `requires:` term — by the SAME rule the
 * field validator applies (`MqlApi.effectiveTarget`: the thing itself, or
 * the door hung in a way)? So `open north` finds the way admissible in the
 * scope walk exactly as the validator will accept it (an
 * exit is a candidate in its own right).
 */
function admitsAll(terms: readonly RequirementTerm[]): (s: Stuff) => boolean {
  return (s) =>
    terms.every(
      (t) => MqlApi.effectiveTarget({ stuff: s, raw: '' }, (x): x is Stuff & object => t.test(x)) !== null,
    );
}

async function walkScopes(
  raw: string,
  giver: Stuff & CommandGiver,
  tries: readonly string[],
  field: string,
  context: CommandContext,
  admissible: (s: Stuff) => boolean,
): Promise<{ result: MqlMany; discarded: Stuff[] }> {
  let firstRaw: MqlMany | null = null;
  let isSet = false;
  let quantity: MqlMany['quantity'];
  const discarded: Stuff[] = [];
  // ⭐ TIERS ACROSS TRIES (one-resolution § 3 row 11): every try is asked,
  // and the best keyword tier wins — a whole-name hit in a later try beats
  // a partial in an earlier one, and a TIE goes to the earlier try (that
  // is what drill-first means). The first try with any admissible match
  // used to win at any tier, so a word that merely began some name in the
  // focus beat the thing named outright in the room.
  let best: { result: MqlMany; tier: number; discardedUpTo: number } | null = null;
  for (const scope of tries) {
    let got = await scopedMany(raw, giver, scope, field, context);
    if (got.isSet) isSet = true;
    quantity ??= got.quantity;
    if (got.stuff.length > 0 && !firstRaw) firstRaw = got;
    // ⭐ Nothing of the kind survived the name tiers: ask again with the
    // kind applied BEFORE they cut. `unlock
    // petrel` on the quay named the ship outright and cut her gangway,
    // which answers to her name only by keyword and is the one thing
    // there that locks. What the first answer held still counts as
    // discarded, and a second empty answer leaves the 0-of-N fallback.
    if (got.stuff.length > 0 && !got.stuff.some(admissible)) {
      for (const s of got.stuff) discarded.push(s);
      const narrowed = await scopedMany(raw, giver, scope, field, context, admissible);
      if (narrowed.stuff.length === 0) continue;
      got = narrowed;
    }
    // Filter by INDEX so each kept match keeps its own `via`.
    const keep = got.stuff.map((_, i) => i).filter((i) => admissible(got.stuff[i]!));
    const kept = keep.map((i) => got.stuff[i]!);
    for (const s of got.stuff) if (!kept.includes(s)) discarded.push(s);
    if (kept.length === 0) continue;
    // A set (a seed, a pronoun, a path) is asked for whole: top tier.
    const tier = got.isSet ? TOP_TIER : Math.max(...keep.map((i) => got.tiers?.[i] ?? TOP_TIER));
    if (best && tier <= best.tier) continue;
    const result: MqlMany = { ...got, stuff: kept };
    if (got.vias) result.vias = keep.map((i) => got.vias![i]);
    if (got.tiers) result.tiers = keep.map((i) => got.tiers![i]!);
    best = { result, tier, discardedUpTo: discarded.length };
    // Nothing later can beat the top tier, and a tie goes to this try.
    if (tier >= TOP_TIER) break;
  }
  // What the tries AFTER the winner threw away was never in the running.
  if (best) return { result: withOrdinal(best.result), discarded: discarded.slice(0, best.discardedUpTo) };
  if (firstRaw) return { result: withOrdinal(firstRaw), discarded: [] };
  // ⭐ An EMPTY set is still a set (`look horizon` from an interior is
  // "you see nothing there", not "you don't see any 'horizon'").
  return { result: { stuff: [], ...(isSet ? { isSet: true } : {}), ...(quantity ? { quantity } : {}) }, discarded };
}

/**
 * ⭐ The head ordinal, applied AFTER perception (size-and-carrying D23):
 * `2nd knife` is the second knife the giver perceives among what the slot
 * admits — `MqlMany.ordinal`, consumed here, never counted by the resolver.
 */
function withOrdinal(r: MqlMany): MqlMany {
  if (r.ordinal === undefined) return r;
  const n = r.ordinal;
  const i = n > 0 ? n - 1 : r.stuff.length + n;
  const keep = i >= 0 && i < r.stuff.length ? [i] : [];
  const out: MqlMany = { ...r, stuff: keep.map((k) => r.stuff[k]!) };
  delete out.ordinal;
  if (r.vias) out.vias = keep.map((k) => r.vias![k]);
  if (r.tiers) out.tiers = keep.map((k) => r.tiers![k]!);
  return out;
}

/**
 * ⭐⭐ **What the giver perceives of an answer** (size-and-carrying D23):
 * MQL names the same things for everybody; the binder keeps the ones the
 * giver perceives, by index so each keeps its own `via` and tier. Nothing
 * is re-ordered — "nearest perceived wins" is the pools' order (hand ·
 * ready · packed, then the room).
 */
function perceivedOf(r: MqlMany, giver: Stuff): MqlMany {
  const keep = r.stuff.map((_, i) => i).filter((i) => PerceptionApi.perceives(giver, r.stuff[i]!));
  if (keep.length === r.stuff.length) return r;
  const out: MqlMany = { ...r, stuff: keep.map((i) => r.stuff[i]!) };
  if (r.vias) out.vias = keep.map((i) => r.vias![i]);
  if (r.tiers) out.tiers = keep.map((i) => r.tiers![i]!);
  return out;
}

/** Everything a name could mean across every try, for `--strict`. */
async function strictCandidates(
  raw: string,
  giver: Stuff & CommandGiver,
  tries: readonly string[],
  field: string,
  context: CommandContext,
  admissible: (s: Stuff) => boolean,
): Promise<Stuff[]> {
  const out = new Set<Stuff>();
  for (const scope of tries) {
    const got = await scopedMany(raw, giver, scope, field, context);
    for (const s of got.stuff) if (admissible(s)) out.add(s);
  }
  return [...out];
}

/** The highest keyword tier a match can reach (`MqlMany.tiers`). */
const TOP_TIER = 3;

/**
 * Apply a slot's {@link OnFilteredPolicy} to what {@link walkScopes}
 * threw away. Returns `false` when the policy refuses the command.
 *
 * ⭐ Silent by default, so declaring the policy changes nothing until an
 * author asks it to — 183 slots declare `requires:` today and none of
 * them asked for a new voice.
 */
function applyFilteredPolicy(
  def: { onFiltered?: OnFilteredPolicy },
  discarded: readonly Stuff[],
  kept: number,
  field: string,
  raw: string,
  context: CommandContext,
): boolean {
  // `--strict` / `--loose` on the line overrides the slot's own policy.
  const policy = context.filterPolicy ?? def.onFiltered ?? 'take';
  if (discarded.length === 0 || policy === 'take') return true;
  context.note({
    kind: 'candidates-filtered',
    field,
    query: raw,
    kept,
    discarded: discarded.map((s) => MessageApi.refOf(s)),
  });
  return policy !== 'error';
}

/**
 * `resolveMany` for one scope, with the seat arm behind it — and through
 * {@link perceivedOf}: every scope try the binder makes is what the giver
 * PERCEIVES of MQL's answer (D23), before tiers, kinds, `--strict` or the
 * cardinality policy see it. ⚠ When the name's top tier was all
 * unperceived (a covered `knife` cutting a held `hunting knife`), it asks
 * once more with perception applied BEFORE the tiers cut.
 */
async function scopedMany(
  raw: string,
  giver: Stuff & CommandGiver,
  scope: string,
  field: string,
  context: CommandContext,
  admits?: (s: Stuff) => boolean,
): Promise<MqlMany> {
  const ask = async (filter?: (s: Stuff) => boolean): Promise<MqlMany> => {
    try {
      return MqlApi.resolveMany(raw, { commandGiver: giver, scope, ...(filter ? { admits: filter } : {}) });
    } catch (err) {
      const wide = await worldRetry(err, raw, giver, scope, field, context);
      if (wide) return wide;
      throw err;
    }
  };
  const named = await settleRelationTie(await ask(admits), context);
  const seen = perceivedOf(named, giver);
  if (seen.stuff.length > 0 || named.stuff.length === 0 || named.isSet) return seen;
  const sees = (s: Stuff): boolean => PerceptionApi.perceives(giver, s) && (admits ? admits(s) : true);
  return perceivedOf(await ask(sees), giver);
}

/**
 * ⭐ A name two of your own sets share (a contact list and a group both
 * called `bookclub` — naming overhaul D-B11): the player is asked which,
 * and the chosen set's matches are kept. A script never prompts — the
 * tie is the refusal (`requireInteractive` says so).
 */
async function settleRelationTie(r: MqlMany, context: CommandContext): Promise<MqlMany> {
  const tie = r.relationTie;
  if (tie === undefined) return r;
  const interactive = context.requireInteractive(`to know which ~${tie.name} you mean (${tie.sets.join(' or ')})`);
  if (!interactive) return { stuff: [] };
  const chosen = await interactive.promptChoice(
    `~${tie.name} — which do you mean?`,
    tie.sets.map((meaning) => ({ label: meaning, response: meaning })),
  );
  const keep = r.stuff.map((_, i) => i).filter((i) => r.vias?.[i]?.relation?.meaning === chosen);
  const out: MqlMany = { ...r, stuff: keep.map((i) => r.stuff[i]!) };
  delete out.relationTie;
  if (r.vias) out.vias = keep.map((i) => r.vias![i]);
  if (r.tiers) out.tiers = keep.map((i) => r.tiers![i]!);
  return out;
}

@Unshadowable
export class CommandLogic extends ApiLogic {
  /** See {@link CommandApi.getCommand}. */
  @CallSecurity(CommandApiCallers)
  public getCommand(filename: string): CommandDefinition | null {
    if (commands.has(filename)) {
      return commands.get(filename)!;
    }

    // Once the preload served the store's views, a miss is a miss
    // (content-packs wave 3 — there is no disk fallback). OFFLINE the
    // packs' files are the source and are read directly. The key == the
    // `commandContributions` string == the cache key == the pack file
    // (`cmd/<key>`, or `<key>` for a `world/`-prefixed locality view),
    // so this mapping is the single source of resolution.
    if (servedFromStore) return null;
    const filePath = offlineFileFor(filename);
    if (!filePath) {
      console.error(`CommandApi: no pack ships command view ${filename}`);
      return null;
    }
    try {
      // The read lives here, in the Api tier: `CommandDefinition` is a
      // mudlib value object and may not touch `fs` (the import boundary).
      // The wrapper preserves the operator-facing context — without it a
      // missing spec surfaces as a bare ENOENT with no indication of
      // which command failed to load.
      let command: CommandDefinition;
      try {
        command = CommandDefinition.fromYaml(readFileSync(filePath, 'utf-8'), join(MUD_ROOT, filename));
      } catch (error) {
        throw new Error(`Failed to load command definition from ${filePath}: ${error}`);
      }
      commands.set(filename, command);
      return command;
    } catch (error) {
      console.error(`CommandApi: Failed to load command ${filename}:`, error);
      return null;
    }
  }

  /** See {@link CommandApi.clearCache}. */
  @CallSecurity(CommandApiCallers)
  public clearCache(): void {
    commands.clear();
    offlineRoots = null;
    servedFromStore = false;
  }

  /** See {@link CommandApi.allDefinitions}. */
  @CallSecurity(CommandApiCallers)
  public allDefinitions(): CommandDefinition[] {
    return [...commands.values()];
  }

  /** See {@link CommandApi.verbsRequiring}. */
  @CallSecurity(CommandApiCallers)
  public verbsRequiring(mixinName: string): string[] {
    return verbsRequiringImpl(mixinName);
  }

  /** See {@link CommandApi.invalidate}. */
  @CallSecurity(CommandApiCallers)
  public invalidate(filename: string): boolean {
    return commands.delete(filename);
  }

  /** See {@link CommandApi.reload}. */
  @CallSecurity(CommandApiCallers)
  public async reload(docPath: string): Promise<boolean> {
    return reloadView(docPath);
  }

  /**
   * ⭐ The command-view kind's service (its declaration's `catalogued.by`):
   * an edited view reloads from the store, a deleted one drops from the
   * cache (the next read falls to disk). Every path when omitted.
   */
  @CallSecurity(DocumentServiceCallers)
  public async forget(paths?: readonly string[]): Promise<void> {
    if (paths === undefined) {
      commands.clear();
      return;
    }
    for (const p of paths) await reloadView(p);
  }

  /** A view's meaning, checked at install and at every save: it conforms to the command schema. */
  @CallSecurity(DocumentServiceCallers)
  public parse(data: Record<string, unknown>, _path: string): void {
    const trail = commandViewTrail(data);
    if (trail !== null) throw new Error(`does not conform to the command schema:\n${trail}`);
  }

  /** See {@link CommandApi.preloadAll}. */
  @CallSecurity(CommandApiCallers)
  public async preloadAll(): Promise<{
    loaded: number;
    failed: string[];
    withheld: string[];
  }> {
    const failed: string[] = [];
    const withheld: string[] = [];
    let loaded = 0;

    // ── The STORE: every installed `command-view` document. A malformed
    // stored view is a `failed` entry, never a throw — the pack gate
    // keeps them out, the CMS chokepoint refuses them. With a store, that
    // is the whole preload: a view the store lacks is a miss, not a file
    // (content-packs wave 3 — no disk fallback).
    if (storeAvailable()) {
      let stored: StoredDocument[] = [];
      try {
        stored = await DocumentApi.listOfKind('command-view');
      } catch (err) {
        console.error('CommandApi: could not read the command-view store:', err);
      }
      servedFromStore = true;
      for (const doc of stored) {
        const key = viewKeyOf(doc.getPath());
        try {
          const cmd = CommandDefinition.fromView(doc.getData(), join(MUD_ROOT, key));
          if (!admitsView(cmd)) {
            withheld.push(key);
            continue;
          }
          await resolveCommandValidators(cmd);
          validateCommandEffects(cmd);
          commands.set(key, cmd);
          loaded += 1;
        } catch (err) {
          console.error(`CommandApi: stored command view ${doc.getPath()} failed:`, err);
          failed.push(key);
        }
      }
      return { loaded, failed, withheld };
    }

    // ── OFFLINE (no store — a unit test, a stripped boot): the packs'
    // files ARE the source, read directly — `content/cmd/**` (the engine
    // verbs, grouped into subdirs; the subdir-qualified string is the
    // cache key + the `commandContributions` reference) and
    // `content/world/**/cmd/**` (a locality's own verbs, keyed
    // `world/`-prefixed).
    for (const file of offlineViewKeys()) {
      if (commands.has(file)) continue;
      const cmd = this.getCommand(file);
      if (!cmd) {
        failed.push(file);
        continue;
      }
      if (!admitsView(cmd)) {
        commands.delete(file);
        withheld.push(file);
        continue;
      }
      try {
        await resolveCommandValidators(cmd);
        validateCommandEffects(cmd);
        loaded += 1;
      } catch (err) {
        console.error(`CommandApi: validator preload failed for ${file}:`, err);
        failed.push(file);
      }
    }
    return { loaded, failed, withheld };
  }

  /** See {@link CommandApi.collectContributions}. */
  @CallSecurity(CommandApiCallers)
  public collectContributions(
    ctor: unknown,
    bucket: 'self' | 'inventory' | 'environment' | 'peers',
  ): CommandDefinition[] {
    return collectBucketDefs(ctor, bucket);
  }

  /** See {@link CommandApi.collectSelfDefs}. */
  @CallSecurity(CommandApiCallers)
  public collectSelfDefs(ctor: unknown): CommandDefinition[] {
    return collectBucketDefs(ctor, 'self');
  }

  /** See {@link CommandApi.applyContainmentDelta}. */
  @CallSecurity(CommandApiCallers)
  public applyContainmentDelta(
    item: Stuff,
    from: (Stuff & Container) | null,
    to: (Stuff & Container) | null
  ): void {
    applyContainmentDeltaImpl(item, from, to);
  }

  /** See {@link CommandApi.applyShadowDelta}. */
  @CallSecurity(CommandApiCallers)
  public applyShadowDelta(
    host: Stuff,
    shadow: Stuff,
    op: 'attach' | 'detach'
  ): void {
    applyShadowDeltaImpl(host, shadow, op);
  }

  /** See {@link CommandApi.applyHostedAppDelta}. */
  @CallSecurity(CommandApiCallers)
  public applyHostedAppDelta(
    host: Stuff,
    update: Stuff,
    op: 'host' | 'unhost'
  ): void {
    applyHostedAppDeltaImpl(host, update, op);
  }

  /** See {@link CommandApi.collectHostedAppDefs}. */
  @CallSecurity(CommandApiCallers)
  public collectHostedAppDefs(
    host: Stuff
  ): Array<{ source: Stuff; defs: CommandDefinition[] }> {
    return collectHostedAppDefsImpl(host);
  }

  /** See {@link CommandApi.createCommandContext}. */
  @CallSecurity(CommandApiCallers)
  public createCommandContext(
    args: CreateCommandContextArgs,
  ): CommandContext {
    return new CommandContextImpl(args);
  }

  /** See {@link CommandApi.reasons}. */
  @CallSecurity(CommandApiCallers)
  public reasons(): ReasonCatalogue {
    return reasonCatalogue();
  }

  /**
   * ⭐ The line a reason's row says for these facts, or `null` when no row
   * ships it — the emit sweep's wording, and the failure report's.
   */
  @CallSecurity(CommandApiCallers)
  public async wordReason(code: string, facts: Readonly<Record<string, unknown>>): Promise<{ line: Mml; topic: string } | null> {
    const reason = await reasonCatalogue().find(code);
    if (reason === null) return null;
    const misfit = reason.mismatch(facts);
    if (misfit !== null) {
      void DiagnosticApi.record({
        path: reason.getPath(),
        message: `refusal '${code}' does not fit its row: ${misfit}`,
        stack: new Error('refusal facts').stack ?? null,
      }).catch(() => undefined);
    }
    return { line: reason.say(facts), topic: reason.getTopic() };
  }

  /** See {@link CommandApi.reportFailure}. */
  @CallSecurity(CommandApiCallers)
  public async reportFailure(
    error: unknown,
    context?: CommandContext | null,
    where?: string | null,
  ): Promise<void> {
    const record = (path: string | null, message: string, channel?: string, ref?: string): void => {
      void DiagnosticApi.record({
        path,
        message,
        stack: error instanceof Error ? (error.stack ?? null) : null,
        ...(channel !== undefined ? { channel } : {}),
        ...(ref !== undefined ? { ref } : {}),
      }).catch(() => undefined);
    };
    if (error instanceof Refusal) {
      if (error instanceof Unavailable) {
        record(where ?? null, `${where ?? '?'}: unavailable — ${String(error.facts.what ?? '')}: ${String((error.cause as Error | undefined)?.message ?? '')}`);
      }
      if (context) {
        context.refuse(error);
        return;
      }
      let worded = await this.wordReason(error.reason, error.facts).catch(() => null);
      // A script that stopped after it detached: the stop names its line.
      if (error.at !== undefined) {
        const stopped = await this.wordReason('script-stopped', {
          line: error.at,
          ...(worded ? { why: worded.line } : {}),
        }).catch(() => null);
        worded = stopped ?? worded;
      }
      this.sayLate(worded?.line ?? Mml.compose`${LAST_RESORT}`, worded?.topic ?? 'shell.error');
      return;
    }
    // ⭐ The circle's edge is a rule of the place, not a defect: a verb that
    // would change the world outside is refused in words, like any other. The
    // receipt keeps the stack (the boundary's own, or this one for a write).
    if (heldByCircle(error)) {
      if (!(error instanceof SecurityError)) record(where ?? null, `${where ?? '?'}: ${(error as Error).message}`, 'sandbox.boundary');
      if (context) context.refuse({ ok: false, reason: 'inside-circle' });
      else this.sayLate((await this.wordReason('inside-circle', {}).catch(() => null))?.line ?? Mml.compose`${LAST_RESORT}`, 'shell.error');
      return;
    }
    // ⭐ A command that broke gives the person it broke for a reference (the
    // inbox build, D18): one, on the line they read and on the diagnostic. An
    // NPC reads nothing, and the world's own work is nobody's.
    const person = context?.commandGiver ?? ExecutionContextApi.getCausingAuthor();
    const ref = person instanceof Stuff && !person.isDestroyed() && MixinApi.isHasInteractive(person) ? newReference() : undefined;
    let line: string;
    if (error instanceof ContentError) {
      record(error.row, error.message, 'content-error', ref);
      line = await this.sentence('content-error', { what: error.what });
    } else {
      const message = error instanceof Error ? error.message : String(error);
      record(where ?? null, `${where ?? '?'}: ${message}`, undefined, ref);
      line = await this.sentence('went-wrong', {});
    }
    if (ref !== undefined) line = `${line} ${await this.sentence('broke-reference', { ref, log: person instanceof Stuff && MixinApi.isWorkspace(person) && person.getHomePath() !== null ? 'log' : '' })}`;
    if (context) {
      context.note({ kind: 'controller-error', controller: where ?? '?', detail: line, ...(ref !== undefined ? { ref } : {}) });
    } else {
      this.sayLate(Mml.compose`${line}`, 'shell.error', ref === undefined ? [] : MessageApi.Tags.Log.broke(ref));
    }
  }

  /**
   * ⭐ The late path (failure-model D9): no envelope to ride, so the line
   * goes at once to whoever caused the work — the causing author the
   * guarded root carries — composed inside that root, so the frame keeps
   * its `causingCommandId`. Nobody to tell (an NPC's own tick): nothing
   * is said, and the diagnostic, when there is one, is already recorded.
   */
  private sayLate(line: Mml, topic: string, tags: string[] = []): void {
    const author = ExecutionContextApi.getCausingAuthor();
    if (!(author instanceof Stuff) || !MixinApi.isSensor(author) || author.isDestroyed()) return;
    MessageApi.scene(author).topic(topic).tags(tags).toSelf(line).send();
  }

  /** A defect's row, as plain text — never the exception's own words. */
  private async sentence(code: string, facts: Record<string, unknown>): Promise<string> {
    try {
      const worded = await this.wordReason(code, facts);
      return worded ? plainOf(worded.line) : LAST_RESORT;
    } catch {
      // @quiet the row could not be read — the plainest sentence instead.
      return LAST_RESORT;
    }
  }

  /** See {@link CommandApi.resolveParser}. */
  @CallSecurity(CommandApiCallers)
  public async resolveParser(spec: string): Promise<Parser> {
    const absolutePath = resolveParserSpec(spec);
    const fileUrl = pathToFileURL(absolutePath).href;
    let mod: { default?: unknown };
    try {
      mod = (await import(fileUrl)) as { default?: unknown };
    } catch (err) {
      throw new Error(
        `parser '${spec}' (resolved to ${absolutePath}) could not be loaded: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
    const candidate = mod.default;
    if (
      !candidate ||
      typeof candidate !== 'object' ||
      typeof (candidate as Parser).name !== 'string' ||
      typeof (candidate as Parser).parse !== 'function'
    ) {
      throw new Error(
        `parser '${spec}' (resolved to ${absolutePath}) must default-export an object with { name, parse }`
      );
    }
    return candidate as Parser;
  }

  /** See {@link CommandApi.resolveValidator}. */
  @CallSecurity(CommandApiCallers)
  public async resolveValidator(
    spec: string,
    fromYaml: string
  ): Promise<FieldValidator> {
    const absolutePath = resolveValidatorSpec(spec, fromYaml);
    const fileUrl = pathToFileURL(absolutePath).href;
    let mod: { default?: unknown };
    try {
      mod = (await import(fileUrl)) as { default?: unknown };
    } catch (err) {
      throw new Error(
        `validator '${spec}' (resolved to ${absolutePath}) could not be loaded: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
    const fn = mod.default;
    if (typeof fn !== 'function') {
      throw new Error(
        `validator '${spec}' (resolved to ${absolutePath}) must default-export a function; got ${typeof fn}`
      );
    }
    return fn as FieldValidator;
  }

  /** See {@link CommandApi.resolveValidators}. */
  @CallSecurity(CommandApiCallers)
  public resolveValidators(cmd: CommandDefinition): Promise<void> {
    return resolveCommandValidators(cmd);
  }

  /** See {@link CommandApi.resolveRequirement}. */
  @CallSecurity(CommandApiCallers)
  public resolveRequirement(
    requires: MixinRequirement,
    where: string,
  ): Promise<FieldValidator | null> {
    return requirementValidator(requires, where);
  }

  /** See {@link CommandApi.resolveCommandValidator}. */
  @CallSecurity(CommandApiCallers)
  public async resolveCommandValidator(
    spec: string,
    fromYaml: string
  ): Promise<CommandValidator> {
    const absolutePath = resolveValidatorSpec(spec, fromYaml);
    const fileUrl = pathToFileURL(absolutePath).href;
    let mod: { default?: unknown };
    try {
      mod = (await import(fileUrl)) as { default?: unknown };
    } catch (err) {
      throw new Error(
        `verb-level validator '${spec}' (resolved to ${absolutePath}) could not be loaded: ${
          err instanceof Error ? err.message : String(err)
        }`
      );
    }
    const fn = mod.default;
    if (typeof fn !== 'function') {
      throw new Error(
        `verb-level validator '${spec}' (resolved to ${absolutePath}) must default-export a function; got ${typeof fn}`
      );
    }
    return fn as CommandValidator;
  }

  /** See {@link CommandApi.assemble}. */
  @CallSecurity(CommandApiCallers)
  public assemble(
    parsed: ParsedCommand,
    command: CommandDefinition,
    ctx: { commandGiver: Stuff & CommandGiver; location: (Stuff & Container) | null },
    opts: AssembleOptions = {}
  ): AssembleResult {
    const tokens = parsed.rawTokens;
    if (tokens.length === 0 || tokens[0]?.kind !== 'word') {
      return { error: 'shape', summary: 'No verb' };
    }

    const expand = makeExpander(ctx.commandGiver);
    const expandDefault = makeDefaultExpander(ctx.commandGiver);
    const fields: ModelData = {};
    let i = 1;
    let stopped = false;
    // Reserved framework flags `--async` / `--sync` — stripped ahead of
    // per-command option binding (the `--` stop-options precedent), so
    // they work on any verb without it declaring an option. Last wins;
    // never reach `bindOptionToken` (so no "unknown option" error).
    // Only before the stop-options boundary; after `--` they're literals.
    let reservedAsync: 'async' | 'sync' | undefined;
    // ⭐ `--strict` / `--loose` — reserved the same way, beside
    // `--async`: they force every slot's `onFiltered` to `error` / `take`
    // for this one invocation.
    let reservedFiltered: OnFilteredPolicy | undefined;
    const reserved = (t: RawToken): boolean => {
      if (t.kind !== 'long-flag') return false;
      if (t.name === 'async' || t.name === 'sync') {
        reservedAsync = t.name;
        return true;
      }
      if (t.name === 'strict' || t.name === 'loose') {
        reservedFiltered = t.name === 'strict' ? 'error' : 'take';
        return true;
      }
      return false;
    };

    // Phase 1: verb-scope options before any subcommand/positional.
    while (i < tokens.length) {
      const t = tokens[i]!;
      if (t.kind === 'word') break;
      if (stopped) break;
      if (t.kind === 'stop-options') {
        stopped = true;
        i++;
        continue;
      }
      if (reserved(t)) {
        i++;
        continue;
      }
      const r = bindOptionToken(command, 'verb', tokens, i, fields);
      if (!r.ok) return { error: 'bind', summary: r.summary, ...(r.refusal ? { refusal: r.refusal } : {}) };
      i = r.nextIndex;
    }

    // Phase 2: the subcommand word (if the verb has them). ⛔ ONE level:
    // a command is `verb target` or `verb subcommand target`, never
    // deeper (owner rule 2026-11-10 — the nested walk of controller-
    // liquidity W1 was reversed in W16).
    let subcommand: string | undefined;
    let scope: 'verb' | string = 'verb';
    // The node the bind targets — the verb, or the matched stanza.
    let nodeArgs: PositionalDefinition[] = command.args;
    // Phase 3a fallthrough bookkeeping. When set, Phase 4 binds against
    // the verb's `args` instead of erroring; `fallthroughCandidate`
    // surfaces in the unknown-subcommand error if Phase 4 bind fails.
    let fallthroughActive = false;
    let fallthroughCandidate: string | undefined;
    if (command.hasSubcommands() && i < tokens.length && !stopped) {
      const t = tokens[i]!;
      if (t.kind === 'word') {
        const sDef = command.getSubcommand(t.value);
        if (sDef) {
          subcommand = t.value;
          scope = t.value;
          nodeArgs = sDef.args ?? [];
          i++;
        } else if (command.fallthrough && command.args.length > 0) {
          // Phase 3a: opt-in fallthrough. Don't consume the token —
          // leave it for Phase 3 to collect as a positional. Remember
          // it for the bind-failure → unknown-subcommand error surface.
          fallthroughActive = true;
          fallthroughCandidate = t.value;
        } else {
          return {
            error: 'unknown-subcommand',
            subcommand: t.value,
            available: command.getSubcommandNames(),
          };
        }
      }
    }

    // Phase 3: collect positionals / bind sub-scope options.
    const positionals: WordToken[] = [];
    while (i < tokens.length) {
      const t = tokens[i]!;
      if (!stopped && t.kind === 'stop-options') {
        stopped = true;
        i++;
        continue;
      }
      if (!stopped && reserved(t)) {
        i++;
        continue;
      }
      if (
        !stopped &&
        (t.kind === 'short-flags' ||
          t.kind === 'long-flag' ||
          t.kind === 'long-with-value')
      ) {
        const r = bindOptionToken(command, scope, tokens, i, fields);
        if (!r.ok) return { error: 'bind', summary: r.summary, ...(r.refusal ? { refusal: r.refusal } : {}) };
        i = r.nextIndex;
        continue;
      }
      // word — positional.
      if (t.kind === 'word') positionals.push(t);
      i++;
    }

    // Phase 4: bind positionals against the node's args.
    // ⭐ `source::verb`: the named source fills the slot it fits (D2).
    const bindPositionals = (
      ps: WordToken[],
      args: PositionalDefinition[],
      p: ParsedCommand,
      ex: (text: string) => string,
      exDefault: (text: string) => string,
    ): ReturnType<typeof bindPositionalsImpl> =>
      opts.scopeSource
        ? bindWithSource(ps, args, p, ex, exDefault, opts.scopeSource, ctx.commandGiver)
        : bindPositionalsImpl(ps, args, p, ex, exDefault);
    let prep: Record<string, string> = {};
    const nodeHasSubs = subcommand === undefined && command.hasSubcommands();
    if (fallthroughActive) {
      // Phase 3a — the verb opted into fallthrough. Bind the un-consumed
      // candidate + remaining tokens against the verb's args. On
      // bind failure, surface the ORIGINAL unknown-subcommand error
      // pointing at the candidate — the slate's required behavior.
      const r = bindPositionals(positionals, nodeArgs, parsed, expand, expandDefault);
      if ('error' in r) {
        return {
          error: 'unknown-subcommand',
          subcommand: fallthroughCandidate ?? '',
          available: command.getSubcommandNames(),
        };
      }
      Object.assign(fields, r.bound);
      prep = r.prep;
    } else if (nodeHasSubs && !(command.fallthrough && command.args.length > 0)) {
      // A subcommanded verb with no word for one — still legal; the
      // controller decides what an absent `model.subcommand` means.
      // Leftover positionals fail shape.
      if (positionals.length > 0) {
        return {
          error: 'shape',
          summary: `${command.getPrimaryVerb()} requires a subcommand. Use: ${command.getUsage()}`,
        };
      }
    } else {
      // ⭐⭐ A stanza, a flat verb, or a fallthrough verb with no word
      // to fall through WITH — the fire drive is why the last one
      // binds: a bare `draught` reached the subcommand branch and bound
      // nothing at all, not even its top-level args' `default:`. The
      // verb opted into the flat path; with no subcommand matched it
      // owns the invocation, and binding an empty positional list
      // against its args is exactly how a defaulted slot gets filled.
      const r = bindPositionals(positionals, nodeArgs, parsed, expand, expandDefault);
      if (r.error !== undefined) return r;
      Object.assign(fields, r.bound);
      prep = r.prep;
    }

    // Apply option defaults that didn't fire.
    applyOptionDefaults(command.verbOptions, fields);
    if (subcommand !== undefined) {
      applyOptionDefaults(command.getSubcommandOptions(subcommand), fields);
      fields[SUBCOMMAND_FIELD] = subcommand;
    }

    const out: AssembleSuccess = { model: fields };
    if (Object.keys(prep).length > 0) out.prep = prep;
    if (reservedAsync !== undefined) out.reservedAsync = reservedAsync;
    if (reservedFiltered !== undefined) out.reservedFiltered = reservedFiltered;
    return out;
  }

  /** See {@link CommandApi.assembleFromStructured}. */
  @CallSecurity(CommandApiCallers)
  public assembleFromStructured(
    payload: {
      verb: string;
      subcommand?: string;
      fields?: Record<string, unknown>;
      raw?: string;
    },
    command: CommandDefinition,
    _ctx: { commandGiver: Stuff & CommandGiver; location: (Stuff & Container) | null }
  ): { model: CommandModel } | { error: string } {
    const allowed = command.getAllFieldNames();
    const fields: ModelData = {};
    for (const [k, v] of Object.entries(payload.fields ?? {})) {
      if (!allowed.has(k)) {
        return { error: `unknown field: ${k}` };
      }
      const fdef = lookupFieldDefinition(command, payload.subcommand, k);
      const odef = lookupOptionDefinition(command, payload.subcommand, k);
      const type = fdef?.type ?? odef?.type;
      const schema = fdef?.schema ?? odef?.schema;
      const coerceResult = coerceStructuredValue(type, v, schema, k, fdef?.values ?? odef?.values);
      if (!coerceResult.ok) {
        return { error: `field ${k}: ${coerceResult.error}` };
      }
      fields[k] = coerceResult.value;
    }

    applyOptionDefaults(command.verbOptions, fields);
    applyOptionDefaults(command.payload, fields);
    if (payload.subcommand) {
      const subDef = command.getSubcommand(payload.subcommand);
      if (!subDef) {
        return { error: `unknown subcommand: ${payload.subcommand}` };
      }
      applyOptionDefaults(subDef.options ?? {}, fields);
      fields[SUBCOMMAND_FIELD] = payload.subcommand;
    }

    // Required-payload check: structured-form-only fields with
    // `required: true` MUST be supplied by the client. Default
    // (if any) already filled above; if still missing, error.
    for (const [name, def] of Object.entries(command.payload)) {
      if (!def.required) continue;
      const fname = def.field ?? name;
      if (fields[fname] === undefined) {
        return { error: `missing required payload field: ${fname}` };
      }
    }

    return { model: fields };
  }

  /** See {@link CommandApi.overlayBodyFields}. */
  @CallSecurity(CommandApiCallers)
  public overlayBodyFields(
    model: CommandModel,
    fields: Record<string, unknown>,
    command: CommandDefinition,
  ): void {
    const subcommand = model.subcommand;
    for (const [k, v] of Object.entries(fields)) {
      // Structural narrowness: `fields` may ONLY reach the command's
      // `payload:`-block fields (structured-only) or a designated body
      // field — a greedy `string` positional arg. Options (flags) and
      // object/MQL selectors are unreachable, so the side-channel can
      // never fill a selector or toggle a flag.
      const payloadDef = lookupPayloadField(command, k);
      const argDef = lookupFieldDefinition(command, subcommand, k);
      const isBodyArg =
        argDef !== undefined &&
        argDef.type === 'string' &&
        argDef.greedy === true;
      if (!payloadDef && !isBodyArg) continue; // can't reach selectors/flags.

      const type = payloadDef?.type ?? argDef?.type;
      const schema = payloadDef?.schema ?? argDef?.schema;
      const coerced = coerceStructuredValue(type, v, schema, k, payloadDef?.values ?? argDef?.values);
      if (!coerced.ok) continue; // leave unset → downstream validation rejects.
      // Lean `fields` wins when both inline-greedy and the side-channel
      // supply the body.
      model[k] = coerced.value;
    }
  }

  /** See {@link CommandApi.objectCandidates}. */
  @CallSecurity(CommandApiCallers)
  public objectCandidates(
    command: CommandDefinition,
    field: string,
    giver: Stuff & CommandGiver,
  ): Stuff[] {
    const def = command.args.find((a) => a.name === field) as
      | { _requirementTerms?: RequirementTerm[]; scope?: string[] }
      | undefined;
    const terms = def?._requirementTerms ?? [];
    // The field's own scope — `drop` offers your inventory, `get` what is
    // around you. A `$var` scope (the focus chain) has no list of its
    // own, so it widens to what is in reach.
    const seeds = (def?.scope ?? []).filter((x) => !x.startsWith('$'));
    const out = new Map<string, Stuff>();
    for (const seed of seeds.length > 0 ? seeds : ['~reachable']) {
      try {
        for (const s of MqlApi.resolveMany(seed, { commandGiver: giver, scope: '' }).stuff) {
          out.set(s.stuffId, s);
        }
      } catch {
        // A seed this giver cannot resolve offers nothing.
      }
    }
    // ⭐ What the giver perceives, only (D23) — a candidate list is shown.
    return PerceptionApi.perceived(giver, [...out.values()]).filter(
      (s) => s !== giver && terms.every((t) => t.test(s)),
    );
  }

  /** See {@link CommandApi.preloadValidatorDeps}. */
  @CallSecurity(CommandApiCallers)
  public async preloadValidatorDeps(
    command: CommandDefinition,
    context: CommandContext,
    resolved: CommandModel,
    subcommand?: string
  ): Promise<ValidatorPreloads> {
    type Pending = { v: (...args: never[]) => unknown; p: Promise<unknown> };
    const pending: Pending[] = [];
    const collectField = (
      list: FieldValidator[] | undefined,
      fname: string
    ): void => {
      if (!list) return;
      const value = resolved[fname];
      for (const v of list) {
        if (typeof v.preload === 'function') {
          pending.push({
            v: v as (...args: never[]) => unknown,
            p: v.preload(value, fname, context) as Promise<unknown>,
          });
        }
      }
    };
    const collectCmd = (list: CommandValidator[] | undefined): void => {
      if (!list) return;
      for (const v of list) {
        if (typeof v.preload === 'function') {
          pending.push({
            v: v as (...args: never[]) => unknown,
            p: v.preload(context) as Promise<unknown>,
          });
        }
      }
    };

    collectCmd(command._resolvedValidators);
    if (subcommand) {
      collectCmd(command.getSubcommand(subcommand)?._resolvedValidators);
    }
    const fieldDefs = collectActiveFieldDefs(subcommand, command);
    for (const [fname, def] of Object.entries(fieldDefs)) {
      collectField(def._resolvedValidators, fname);
    }
    for (const [name, opt] of Object.entries(command.verbOptions)) {
      const fname = opt.field ?? name;
      collectField(opt._resolvedValidators, fname);
    }
    for (const [name, opt] of Object.entries(command.payload)) {
      const fname = opt.field ?? name;
      collectField(opt._resolvedValidators, fname);
    }
    if (subcommand) {
      const subOpts = command.getSubcommandOptions(subcommand);
      for (const [name, opt] of Object.entries(subOpts)) {
        const fname = opt.field ?? name;
        collectField(opt._resolvedValidators, fname);
      }
    }

    const out: ValidatorPreloads = new Map();
    if (pending.length === 0) return out;
    const values = await Promise.all(pending.map((e) => e.p));
    for (let i = 0; i < pending.length; i++) {
      out.set(pending[i]!.v, values[i]);
    }
    return out;
  }

  /** See {@link CommandApi.applyCardinalityPolicy}. */
  @CallSecurity(CommandApiCallers)
  public async applyCardinalityPolicy(
    spec: { type?: string; cardinality?: CardinalitySpec; onExcess?: OnExcessPolicy; onShortage?: OnShortagePolicy },
    stuff: Stuff[],
    fname: string,
    context: CommandContext,
    how: CardinalityHow = {},
  ): Promise<Stuff[] | null> {
    // ⭐⭐ How many (maritime revision 2). A PROMPT asks a question, and
    // the only question is an ambiguity: the player NAMED something, more
    // matched than the slot takes, and they did not say how many.
    //   - the player said how many (`all`, a count): never asked;
    //   - a SET named on purpose (`horizon`, `peers`): never asked — too
    //     many for the slot is refused in words, not prompted;
    //   - a name: the view's own policy, prompt included.
    // ⭐⭐ A binder refusal SPEAKS (found in the maritime browser walk,
    // 2026-10-13): these were `controller-rejected` notes, which the
    // dispatcher deliberately does not prose — a controller speaks its own
    // — but no controller ever runs when the binder refuses, so `look
    // peers` answered with SILENCE. They are argument gates, like a
    // validator, and ride `validator-failed`, whose detail IS the
    // player's prose.
    const verb = context.verb ?? 'that';
    const refuse = (reason: string, words: string): null => {
      context.note({
        kind: 'validator-failed',
        field: fname,
        validator: `cardinality:${reason}`,
        detail: words,
      });
      return null;
    };
    const tooMany = (n: number, max: number): null => {
      // ⭐ A set refused is pointed at the verb that lists one (maritime
      // revision 2′): `look horizon` → `query horizon`.
      const listIt = how.raw ? ` — \`query ${how.raw}\` lists them` : '';
      return refuse(
        'too-many',
        `That is ${n} things, and \`${verb}\` takes ${max === 1 ? 'one' : `at most ${max}`}${listIt}.`,
      );
    };
    const ambiguous = (n: number): null =>
      refuse(
        'ambiguous',
        how.raw
          ? `'${how.raw}' could be any of ${n} things — say which (\`2nd ${how.raw}\`).`
          : `That could be any of ${n} things — say which.`,
      );
    if (spec.type === 'object') {
      const policy = spec.onExcess ?? 'top';
      if (stuff.length === 0) return [];
      if (stuff.length === 1) return stuff;
      // stuff.length > 1
      if (how.isSet) return tooMany(stuff.length, 1);
      // A count on a one-thing slot stays what it always was — units off
      // the top stack (`drop 5 coins`) — so the player's word means take
      // the top, never ask.
      if (how.quantity) return [stuff[0]!];
      if (policy === 'top') return [stuff[0]!];
      if (policy === 'error') return ambiguous(stuff.length);
      // 'prompt' — push mqlObject and await the player's pick. With no
      // Interactive (a script line, an NPC) nobody can answer: fail
      // closed, naming the choice it would have asked for.
      const interactive = context.requireInteractive(
        how.raw
          ? `a choice of ${fname} ('${how.raw}' could be any of ${stuff.length})`
          : `a choice of ${fname} (any of ${stuff.length})`,
      );
      if (!interactive) return null;
      const picked = await interactive.promptMqlObject(
        `which ${fname}?`,
        stuff,
      );
      if (picked === null) {
        // Pass null through as a no-match — controller will fail
        // with its standard no-match path.
        return [];
      }
      return [picked];
    }

    if (spec.type === 'objects') {
      const card = spec.cardinality ?? {};
      const min = card.exactly ?? card.min ?? 0;
      const max = card.exactly ?? card.max ?? Number.POSITIVE_INFINITY;

      if (stuff.length < min) {
        return refuse(
          'insufficient',
          `\`${verb}\` needs at least ${min}, and that is ${stuff.length}.`,
        );
      }
      if (stuff.length <= max) return stuff;

      // stuff.length > max
      if (how.isSet || how.quantity) return tooMany(stuff.length, max);
      const policy = spec.onExcess ?? (max === Number.POSITIVE_INFINITY ? 'take-all' : 'prompt');
      if (policy === 'take-all') return stuff;
      if (policy === 'truncate') return stuff.slice(0, max);
      if (policy === 'error') {
        return tooMany(stuff.length, max);
      }
      // 'prompt' — push mqlMany with bounds and await; fail closed with
      // nobody to ask.
      const interactive = context.requireInteractive(
        `a pick of ${min}-${max} ${fname} (${stuff.length} matched)`,
      );
      if (!interactive) return null;
      const picks = await interactive.promptMqlMany(
        `pick ${min}-${max} ${fname}`,
        stuff,
        { min, max: Number.isFinite(max) ? max : undefined },
      );
      return picks;
    }

    return stuff;
  }

  /** See {@link CommandApi.resolveModel}. */
  @CallSecurity(CommandApiCallers)
  public async resolveModel(
    model: CommandModel,
    context: CommandContext,
    prep: Record<string, string> = {},
    opts: ResolveModelOptions = {}
  ): Promise<{ resolved: CommandModel; result?: undefined } | { result: 'failed' }> {
    const command = context.command;
    const subcommand = model.subcommand;
    const fieldDefs = collectActiveFieldDefs(subcommand, command);
    const resolved: ModelData = { ...model };

    const giver = context.commandGiver;
    // ⭐ A speculative resolve (the other-offer probe) leaves the giver
    // untouched: no focus update, no pronoun memory.
    const focused = !opts.speculative && MixinApi.isFocused(giver) ? giver : null;

    // No MQL permission snapshot (content-packs wave 3): resolving a
    // query is never a permission — the verb's own gate decides what the
    // giver may DO with what resolved.

    // Option-definition map for the active verb / subcommand,
    // collected once and reused. The positional resolve loop
    // consults it for phase-effect gating (e.g. `--peek` skipping
    // focus-update); the option resolve loop below iterates it as
    // its own spec map.
    const optionDefs = collectActiveOptionDefs(subcommand, command);
    // Resolve positional `type: object` / `type: objects` fields.
    // Options of the same types are resolved in a parallel loop
    // below — they share the resolution shape but live in a
    // separate spec map.
    for (const [fname, def] of Object.entries(fieldDefs)) {
      const typedRaw = resolved[fname];
      if (def.type !== 'object' && def.type !== 'objects') continue;
      const list = def.type === 'objects' && def.multiple ? listTyped(typedRaw) : null;
      if (list === null && (typeof typedRaw !== 'string' || typedRaw.length === 0)) continue;
      // ⭐ The player's query aliases respell the head word (`here` →
      // `~here`, `it` → `~it` — naming overhaul D-B7); an authored
      // default never carries one.
      const raw = typeof typedRaw === 'string' ? ShellApi.expandQueryAliases(typedRaw, giver) : '';



      // Build the scope try-list. The YAML's `scope:` is authoritative
      // — it's the explicit ordered fallback chain. Each entry runs
      // through ShellApi.expandVariables so authors can reference
      // synthetic vars (`$focus`) and stored vars at resolve time. A
      // YAML that wants drill-first-then-broad declares
      // `scope: ['$focus', 'reachable']`.
      //
      // When YAML omits `scope:` entirely, the default is `['$focus']`
      // — the drill chain IS the scope. The resolver's empty-scope
      // fallback to reachable stays as the safety net for when the
      // chain stops resolving (typically after the player walks into
      // a different room and the old chain doesn't make sense).
      //
      // `def.scope` is normalised to `string[] | undefined` by
      // CommandDefinition.normaliseShape, so no Array.isArray here.
      const yamlScopes = (def.scope as string[] | undefined) ?? ['$focus'];
      const tries: string[] = scopeTries(yamlScopes, giver);

      const focusMode: 'extend' | 'replace' | 'none' =
        def.updates_focus ?? 'none';
      const fieldPrep = prep[fname];

      // A scope's answer counts only if something in it can satisfy
      // the field's `requires:`; otherwise the scan moves on to the
      // next scope (the `$focus` → `reachable` chain is a chain, not a
      // first-name-match-wins). No `requires:` → every match counts.
      const terms =
        (def as { _requirementTerms?: RequirementTerm[] })._requirementTerms ?? [];
      const admissible = admitsAll(terms);

      // ⭐⭐ The slot took its author's `default:` (size and carrying
      // D-W10-7) — the pool is the author's, not the player's word.
      const isDefault =
        def.default !== undefined && raw === ShellApi.expandVariables(def.default, giver);
      // ⭐ …and a defaulted slot that declares `canReach` is used WHERE IT
      // SITS (finalize run 16 — the tool defaults read the carried tree
      // since W9): the pool narrows to what is to hand (held, worn, in an
      // open pocket or pouch on you, or on the floor beside you). When none
      // of it is, the pool binds as though named, so `canReach` words why —
      // *"Your medic's pouch is shut — `open pouch` first."* The def
      // predicts it: the default is the pool, `canReach` the rule.
      const narrowsDefault = isDefault && (def.validators ?? []).includes(CAN_REACH);
      const toHand = (pool: Stuff[]): { pool: Stuff[]; near: boolean } => {
        if (!narrowsDefault || pool.length === 0) return { pool, near: false };
        const near = PerceptionApi.reachableAmong(giver, pool, { location: context.location ?? null });
        return near.length > 0 ? { pool: near, near: true } : { pool, near: false };
      };

      if (def.type === 'objects') {
        let r: MqlMany;
        try {
          // ⭐ A list: each name is a question of its own, with an ordinary
          // answer of its own.
          if (list !== null) {
            const found = await resolveList(list, async (name) => {
              const query = ShellApi.expandQueryAliases(name, giver);
              const { result } = await walkScopes(query, giver, tries, fname, context, admissible);
              return { query, result };
            });
            resolved[fname] = fieldPrep === undefined ? found : found.map((f) => ({ ...f, prep: fieldPrep }));
            continue;
          }
          const walked = await walkScopes(
            raw,
            giver,
            tries,
            fname,
            context,
            admissible,
          );
          r = walked.result;
          if (
            !applyFilteredPolicy(
              def,
              walked.discarded,
              r.stuff.length,
              fname,
              raw,
              context,
            )
          ) {
            return { result: 'failed' };
          }
        } catch (err) {
          noteUnresolved(context, fname, err);
          return { result: 'failed' };
        }
        const narrowed = toHand(r.stuff);
        // Apply cardinality / onExcess policy. Returns the
        // filtered stuff list or null on policy-driven failure.
        const filtered = await this.applyCardinalityPolicy(def, narrowed.pool, fname, context, {
          ...(r.isSet ? { isSet: true } : {}),
          ...(r.quantity ? { quantity: r.quantity } : {}),
          ...(raw ? { raw } : {}),
        });
        if (filtered === null) return { result: 'failed' };
        const bound: MqlManyResult = { stuff: filtered, raw };
        // ⭐ A defaulted pool passes `canReach` whole — narrowed above when
        // the slot declares it; a pool none of which is to hand is bound as
        // named, so the validator says why.
        if (isDefault && (!narrowsDefault || narrowed.near)) {
          bound.defaulted = true;
        }
        // ⭐ The controller needs to know it was handed a SET (`look
        // horizon` of one thing is still a list, not that thing's look).
        if (r.isSet) bound.isSet = true;
        if (r.via) bound.via = r.via;
        if (r.vias) bound.vias = viasAligned(r, filtered);
        if (r.quantity) bound.quantity = r.quantity;
        if (fieldPrep !== undefined) bound.prep = fieldPrep;
        resolved[fname] = bound;
        if (filtered.length > 0 && focused) {
          focused.getPronounMemory().update({ stuff: filtered }, raw, slotForGenderRouting);
        }
      } else {
        // type: object. When `onExcess` policy is anything other
        // than 'top' (the default), the resolver needs the full
        // candidate list to count / prompt / fail; switch to
        // resolveMany. `onExcess: 'top'` keeps the cheap
        // resolveOne path.
        const useTop = (def.onExcess ?? 'top') === 'top';
        let stuff: Stuff[] = [];
        let via: MqlMany['via'] | undefined;
        let quantity: MqlMany['quantity'] | undefined;
        let isSet = false;
        try {
          if (useTop && terms.length === 0) {
            // ⭐ The cheap path, unchanged: with no `requires:` there is
            // nothing to discard, so nothing to have a policy about.
            // The first try with anything the giver perceives wins; its
            // head ordinal picks among the perceived (D23).
            for (const scope of tries) {
              const r = withOrdinal(await scopedMany(raw, giver, scope, fname, context));
              const top = toHand(r.stuff).pool[0];
              quantity ??= r.quantity;
              if (top !== undefined) {
                stuff = [top];
                via = r.vias ? r.vias[Math.max(0, r.stuff.indexOf(top))] : r.via;
                isSet = r.isSet === true;
                break;
              }
            }
          } else {
            // ⚠ With `requires:` the cheap top-one path can't be used —
            // the top match may be the inadmissible one — so each scope
            // resolves in full and the first admissible match is the top.
            const walked = await walkScopes(
              raw,
              giver,
              tries,
              fname,
              context,
              admissible,
            );
            const got = walked.result;
            // A count is the player's word whether or not the name is a thing's:
            // `eat 2 slices from pizza`, when no slice is one yet.
            quantity = got.quantity;
            const pool = toHand(got.stuff).pool;
            if (pool.length > 0) {
              stuff = useTop ? [pool[0] as Stuff] : pool;
              // ⭐ Taking the TOP of several: its own `via`, not the set's
              // consensus (found in the maritime browser walk: `fill skin
              // from sea` on the deck matched the deck's `sea` feature AND
              // the sea chest, the consensus was nothing, and the deck lost
              // the feature it was named by). The result carries each
              // match's own now, so nothing is resolved twice.
              via = useTop && got.vias ? got.vias[Math.max(0, got.stuff.indexOf(pool[0] as Stuff))] : got.via;
              isSet = got.isSet === true;
            }
            if (
              !applyFilteredPolicy(
                def,
                walked.discarded,
                stuff.length,
                fname,
                raw,
                context,
              )
            ) {
              return { result: 'failed' };
            }
          }
        } catch (err) {
          noteUnresolved(context, fname, err);
          return { result: 'failed' };
        }
        // ⭐ `--strict`: read the name literally. A second thing it could mean
        // is a question, not a preference the scope order may settle.
        if (context.filterPolicy === 'error' && !isSet && !quantity && stuff.length > 0) {
          const named = await strictCandidates(raw, giver, tries, fname, context, admissible);
          if (named.length > 1) {
            context.note({
              kind: 'validator-failed',
              field: fname,
              validator: 'cardinality:ambiguous',
              detail: `'${raw}' could be ${GrammarApi.joinList(named.map((s) => s.describeFor(giver)))} — say which.`,
            });
            return { result: 'failed' };
          }
        }
        // Apply cardinality / onExcess policy.
        const filtered = await this.applyCardinalityPolicy(def, stuff, fname, context, {
          ...(isSet ? { isSet: true } : {}),
          ...(quantity ? { quantity } : {}),
          ...(raw ? { raw } : {}),
        });
        if (filtered === null) return { result: 'failed' };
        const picked = filtered[0] ?? null;
        const bound: MqlOneResult = { stuff: picked, raw };
        // ⭐ The slot took its author's `default:` — a fact about the
        // binding, so a controller never sniffs `raw` for it (naming
        // overhaul D-C7: `buy`'s seller).
        // (A slot that narrows its default to what is to hand binds as
        // though named — `canReach` words why — so it is not stamped.)
        if (isDefault && !narrowsDefault) bound.defaulted = true;
        if (isSet) bound.isSet = true;
        if (via) bound.via = via;
        if (quantity) bound.quantity = quantity;
        if (fieldPrep !== undefined) bound.prep = fieldPrep;
        resolved[fname] = bound;
        if (picked !== null && focused) {
          // Phase-effect gate for `focus-update`. Options declare
          // `effects: [{phase: focus-update, action: skip}]` (e.g.
          // `look --peek`) to suppress the focus chain update for
          // this dispatch. Pronoun memory still updates — only the
          // focus push is held back. `replace` against this phase
          // is not honored today and throws to surface the gap.
          const focusEffects = focusMode !== 'none'
            ? consumePhaseEffects('focus-update', resolved, optionDefs)
            : [];
          const skipFocus = focusEffects.some((e) => e.action === 'skip');
          // ⭐ A place read from next door (`look upper bench` from the
          // farmyard — tracts build D30) is not something you work on, so
          // it does not take the focus: `go up` straight after must still
          // mean the way up, not a prefix of "upper bench".
          const seenAcross =
            picked.isPlace() &&
            MixinApi.isContainable(focused) &&
            focused.getContainer() !== picked;
          if (focusMode !== 'none' && !skipFocus && !seenAcross) {
            // `stuff` is the pre-cardinality candidate list: more than
            // one means the player was asked to choose (or a policy
            // chose for them), so the fragment they typed does not name
            // what they got.
            updatePlayerFocus(
              focused,
              raw,
              picked,
              via,
              focusMode,
              stuff.length > 1
            );
          }
          const asMany: MqlMany = { stuff: [picked] };
          if (via) asMany.via = via;
          focused.getPronounMemory().update(asMany, raw, slotForGenderRouting);
        }
      }
    }

    // Resolve `type: object` / `type: objects` options.
    //
    // Same shape as the positional loop above: walk the active
    // option set (collected once above the positional loop), find
    // string-typed values, run them through MQL with the option's
    // `scope:` (default `['$focus']`). Options never update player
    // focus — that's a positional-side concept (the player drilled
    // INTO the target via that arg); an option saying `--mql foo`
    // is a side-channel reference, not an inspection drill.
    for (const [fname, def] of Object.entries(optionDefs)) {
      const typedRaw = resolved[fname];
      if (def.type !== 'object' && def.type !== 'objects') continue;
      if (typeof typedRaw !== 'string' || typedRaw.length === 0) continue;
      const raw = ShellApi.expandQueryAliases(typedRaw, giver);

      const yamlScopes = (def.scope as string[] | undefined) ?? ['$focus'];
      const tries: string[] = scopeTries(yamlScopes, giver);
      // Same `requires:`-aware scan as the positional loop.
      const terms =
        (def as { _requirementTerms?: RequirementTerm[] })._requirementTerms ?? [];
      const admissible = admitsAll(terms);

      if (def.type === 'objects') {
        let r: MqlMany;
        try {
          const walked = await walkScopes(
            raw,
            giver,
            tries,
            fname,
            context,
            admissible,
          );
          r = walked.result;
          if (
            !applyFilteredPolicy(
              def,
              walked.discarded,
              r.stuff.length,
              fname,
              raw,
              context,
            )
          ) {
            return { result: 'failed' };
          }
        } catch (err) {
          noteUnresolved(context, fname, err);
          return { result: 'failed' };
        }
        const filtered = await this.applyCardinalityPolicy(def, r.stuff, fname, context, {
          ...(r.isSet ? { isSet: true } : {}),
          ...(r.quantity ? { quantity: r.quantity } : {}),
          ...(raw ? { raw } : {}),
        });
        if (filtered === null) return { result: 'failed' };
        const bound: MqlManyResult = { stuff: filtered, raw };
        // ⭐ The controller needs to know it was handed a SET (`look
        // horizon` of one thing is still a list, not that thing's look).
        if (r.isSet) bound.isSet = true;
        if (r.via) bound.via = r.via;
        if (r.quantity) bound.quantity = r.quantity;
        resolved[fname] = bound;
        if (filtered.length > 0 && focused) {
          focused.getPronounMemory().update({ stuff: filtered }, raw, slotForGenderRouting);
        }
      } else {
        const useTop = (def.onExcess ?? 'top') === 'top';
        let stuff: Stuff[] = [];
        let via: MqlMany['via'] | undefined;
        let quantity: MqlMany['quantity'] | undefined;
        let isSet = false;
        try {
          if (useTop && terms.length === 0) {
            // ⭐ The cheap path, unchanged: with no `requires:` there is
            // nothing to discard, so nothing to have a policy about.
            // The first try with anything the giver perceives wins; its
            // head ordinal picks among the perceived (D23).
            for (const scope of tries) {
              const r = withOrdinal(await scopedMany(raw, giver, scope, fname, context));
              const top = r.stuff[0];
              if (top !== undefined) {
                stuff = [top];
                via = r.vias ? r.vias[0] : r.via;
                quantity = r.quantity;
                isSet = r.isSet === true;
                break;
              }
            }
          } else {
            // ⚠ With `requires:` the cheap top-one path can't be used —
            // the top match may be the inadmissible one — so each scope
            // resolves in full and the first admissible match is the top.
            const walked = await walkScopes(
              raw,
              giver,
              tries,
              fname,
              context,
              admissible,
            );
            const got = walked.result;
            if (got.stuff.length > 0) {
              stuff = useTop ? [got.stuff[0] as Stuff] : got.stuff;
              via = got.via;
              quantity = got.quantity;
              isSet = got.isSet === true;
            }
            if (
              !applyFilteredPolicy(
                def,
                walked.discarded,
                stuff.length,
                fname,
                raw,
                context,
              )
            ) {
              return { result: 'failed' };
            }
          }
        } catch (err) {
          noteUnresolved(context, fname, err);
          return { result: 'failed' };
        }
        const filtered = await this.applyCardinalityPolicy(def, stuff, fname, context, {
          ...(isSet ? { isSet: true } : {}),
          ...(quantity ? { quantity } : {}),
          ...(raw ? { raw } : {}),
        });
        if (filtered === null) return { result: 'failed' };
        const picked = filtered[0] ?? null;
        const bound: MqlOneResult = { stuff: picked, raw };
        if (isSet) bound.isSet = true;
        if (via) bound.via = via;
        if (quantity) bound.quantity = quantity;
        resolved[fname] = bound;
        if (picked !== null && focused) {
          const asMany: MqlMany = { stuff: [picked] };
          if (via) asMany.via = via;
          focused.getPronounMemory().update(asMany, raw, slotForGenderRouting);
        }
      }
    }

    return { resolved };
  }

  /** See {@link CommandApi.runValidators}. */
  @CallSecurity(CommandApiCallers)
  public runValidators(
    resolved: CommandModel,
    context: CommandContext,
    preloads?: ValidatorPreloads,
  ): { ok: true; result?: undefined } | { result: 'failed' } {
    const command = context.command;
    const subcommand = resolved.subcommand;
    const fieldDefs = collectActiveFieldDefs(subcommand, command);

    // Verb-level validators run BEFORE field validators. They guard
    // command-shape preconditions (animacy, mobility, vocal capacity)
    // that don't tie to a specific arg. First failure short-circuits.
    if (command._resolvedValidators) {
      for (const v of command._resolvedValidators) {
        const err = v(
          context,
          preloads?.get(v as (...args: never[]) => unknown) as never,
        );
        if (err) {
          context.note({
            kind: 'validator-failed',
            validator: 'verb',
            detail: err,
          });
          return { result: 'failed' };
        }
      }
    }

    // Subcommand-level validators run after the verb-level gates and
    // before field validators (the same authority/precondition phase,
    // scoped to the invoked subcommand). They let one subcommand carry
    // an authority gate the verb's other subcommands don't — e.g. a
    // seat-holder-only subcommand under a verb whose bare roster is public.
    if (subcommand) {
      const subValidators = command.getSubcommand(subcommand)?._resolvedValidators;
      if (subValidators) {
        for (const v of subValidators) {
          const err = v(
            context,
            preloads?.get(v as (...args: never[]) => unknown) as never,
          );
          if (err) {
            context.note({
              kind: 'validator-failed',
              validator: `subcommand:${subcommand}`,
              detail: err,
            });
            return { result: 'failed' };
          }
        }
      }
    }

    // Field validators. Optional positionals that didn't bind
    // short-circuit (same rule as options below) so authors don't
    // have to write null-tolerant fallbacks in every validator.
    for (const [fname, def] of Object.entries(fieldDefs)) {
      const v = resolved[fname];
      if (v === undefined && def.required === false) continue;
      const err = runValidators(def._resolvedValidators, v, fname, context, preloads);
      if (err) {
        context.note({
          kind: 'validator-failed',
          field: fname,
          validator: 'field',
          detail: err,
        });
        return { result: 'failed' };
      }
    }

    // Verb-option validators. Options are optional unless the YAML
    // explicitly says otherwise; an absent option short-circuits its
    // validator chain so authors don't have to teach every field
    // validator (e.g. a relational one) to tolerate `null`.
    for (const [name, opt] of Object.entries(command.verbOptions)) {
      const fname = opt.field ?? name;
      const v = resolved[fname];
      if (v === undefined && opt.required !== true) continue;
      const err = runValidators(opt._resolvedValidators, v, fname, context, preloads);
      if (err) {
        context.note({
          kind: 'validator-failed',
          field: fname,
          validator: 'option',
          detail: err,
        });
        return { result: 'failed' };
      }
    }
    // Payload-field validators — same shape as options (payload is
    // option-shaped at the matcher level). Same absent-on-optional
    // short-circuit.
    for (const [name, opt] of Object.entries(command.payload)) {
      const fname = opt.field ?? name;
      const v = resolved[fname];
      if (v === undefined && opt.required !== true) continue;
      const err = runValidators(opt._resolvedValidators, v, fname, context, preloads);
      if (err) {
        context.note({
          kind: 'validator-failed',
          field: fname,
          validator: 'payload',
          detail: err,
        });
        return { result: 'failed' };
      }
    }
    if (subcommand) {
      const subOpts = command.getSubcommandOptions(subcommand);
      for (const [name, opt] of Object.entries(subOpts)) {
        const fname = opt.field ?? name;
        const err = runValidators(opt._resolvedValidators, resolved[fname], fname, context, preloads);
        if (err) {
          context.note({
            kind: 'validator-failed',
            field: fname,
            validator: `subcommand:${subcommand}`,
            detail: err,
          });
          return { result: 'failed' };
        }
      }
    }

    return { ok: true };
  }

  /** See {@link CommandApi.resolveAndValidate}. */
  @CallSecurity(CommandApiCallers)
  public async resolveAndValidate(
    model: CommandModel,
    context: CommandContext,
    prep: Record<string, string> = {}
  ): Promise<{ resolved: CommandModel; result?: undefined } | { result: 'failed' }> {
    const resolved = await this.resolveModel(model, context, prep);
    if ('result' in resolved) return resolved;
    const subcommand = resolved.resolved.subcommand;
    const preloads = await this.preloadValidatorDeps(
      context.command,
      context,
      resolved.resolved,
      subcommand,
    );
    const validated = this.runValidators(resolved.resolved, context, preloads);
    if (validated.result !== undefined) return validated;
    return resolved;
  }

  /** See {@link CommandApi.validateCommandView}. */
  @CallSecurity(CommandApiCallers)
  public validateCommandView(view: unknown): string | null {
    return commandViewTrail(view);
  }

  /** See {@link CommandApi.validateAgainstJsonSchema}. */
  @CallSecurity(CommandApiCallers)
  public validateAgainstJsonSchema(
    schema: Record<string, unknown>,
    value: unknown,
  ): string | null {
    const key = JSON.stringify(schema);
    let validate = _compiledStructSchemas.get(key);
    if (!validate) {
      try {
        validate = _structAjv.compile(schema);
        _compiledStructSchemas.set(key, validate);
      } catch (e) {
        return `invalid JSON Schema: ${(e as Error).message}`;
      }
    }
    const ok = validate(value);
    if (ok) return null;
    const errs = validate.errors ?? [];
    const first = errs[0];
    if (!first) return 'schema validation failed';
    const path = first.instancePath || '<root>';
    return `${path}: ${first.message ?? 'invalid'}`;
  }

  /** See {@link CommandApi.resolveAffordances}. */
  @CallSecurity(CommandApiCallers)
  public resolveAffordances(
    target: Stuff,
    viewer: Stuff & CommandGiver,
  ): Promise<AffordanceResolution | null> {
    return resolveAffordancesImpl(target, viewer);
  }

  /** See {@link CommandApi.which}. */
  @CallSecurity(CommandApiCallers)
  public which(viewer: Stuff & CommandGiver, opts?: WhichAsking): Promise<WhichResult> {
    return whichImpl(viewer, opts);
  }

  /** See {@link CommandApi.whichRelations}. */
  @CallSecurity(CommandApiCallers)
  public whichRelations(viewer: Stuff & CommandGiver, thing?: Stuff): WhichRelationsResult {
    return whichRelationsImpl(viewer, thing);
  }
}

/* ─────────────────── Affordance resolution ─────────────────── */

/** See {@link CommandApi.verbsRequiring}. */
function verbsRequiringImpl(mixinName: string): string[] {
  const verbs = new Set<string>();
  for (const def of commands.values()) {
    if (!def.getRequiredMixins().includes(mixinName)) continue;
    const verb = def.getPrimaryVerb();
    if (verb) verbs.add(verb);
  }
  return [...verbs].sort();
}

/**
 * Execution/command id stamped on a resolution probe's context.
 *
 * ⚠ A fixed, recognisable sentinel rather than a fresh id per probe:
 * a menu opening is not a command, and anything downstream that
 * correlates by command id (attribution, the accountability ledger,
 * `causingCommandId`) must never mistake a probe for one.
 */
const AFFORDANCE_PROBE_ID = 'affordance-probe';

/**
 * The object-shaped field types. A verb can take our target as an
 * argument only if it declares one of these somewhere.
 */
const OBJECT_FIELD_TYPES = new Set(['object', 'objects']);

/**
 * Every object-shaped **positional** a definition declares, in slot
 * order.
 *
 * ⚠ Options are deliberately excluded, and the live drive is what
 * proved it: `cd` declares `--mql` as an object option, so counting
 * options put `cd` — and every other shell verb with an MQL escape
 * hatch — in the menu of every object in the world. A radial's subject
 * binds to what the verb is ABOUT, and that is a positional. An option
 * is a modifier the player types on purpose.
 */
/**
 * ⭐ The exact command an affordance stands for (#91): the verb and the
 * target by `#id` — never a word, which could quietly resolve to some
 * other thing in reach. The client sends it only when the player asked
 * to skip the question (`client-style links ids`); by default a click
 * sends the verb alone and the dispatcher asks "Ring what?".
 *
 * Only when the bound field is the verb's FIRST positional: a target in
 * a later slot (`give <amount> <whom>`) has no correct one-word form, so
 * the entry carries none rather than one the binder would misread.
 */
function affordanceCommand(
  cmd: CommandDefinition,
  verb: string,
  bound: string | undefined,
  target: Stuff,
): string | undefined {
  if (!bound) return verb;
  if (cmd.args[0]?.name !== bound) return undefined;
  return `${verb} #${target.stuffId}`;
}

function objectFields(cmd: CommandDefinition): string[] {
  const names: string[] = [];
  for (const arg of cmd.args) {
    if (arg.type && OBJECT_FIELD_TYPES.has(arg.type)) names.push(arg.name);
  }
  return names;
}

/**
 * See {@link CommandApi.resolveAffordances}.
 *
 * ⚠ **Every gate here DELETES.** Nothing is returned present-and-
 * flagged, because a response admitting that a hidden verb exists
 * leaks the fact that it exists — the honest-fog rule. That is why the
 * error case carries one reason code and why an unidentified thing
 * reports an empty composition rather than a redacted one.
 */
async function resolveAffordancesImpl(
  target: Stuff,
  viewer: Stuff & CommandGiver,
): Promise<AffordanceResolution | null> {
  // Gate 1 — perception. You cannot have a menu for something you
  // cannot perceive, and "no such object" and "not for you" must be
  // the same answer.
  if (!PerceptionApi.perceives(viewer, target)) return null;

  // Gate 2 — identification. ⭐ An unidentified thing tells you
  // nothing about ITSELF: no composition, and none of the verbs it
  // contributes, because a contributed verb IS a statement about what
  // the thing is (an unidentified wand must not offer `recharge`).
  // Your own verbs still apply — `get` and `look` are facts about you.
  const identified =
    !MixinApi.isIdentifiable(target) ||
    (MixinApi.isBeliefStore(viewer) && viewer.knowsTrueTypeOf(target));

  // ⚠ Deduped: a mixin composed at two points in the chain is returned
  // twice by `getActiveMixins`, and the live drive showed
  // `TangibleMixin` twice on an aether implant. A menu grouping by
  // composition would have painted the group twice.
  //
  // ⭐ Each entry carries its KIND (controllers-are-io D8b): a protocol
  // mixin is the verb it serves, so it carries the verbs whose views
  // require it and the card reads *answers: dip* rather than a noun chip.
  const composition: CompositionEntry[] = [];
  if (identified) {
    const named = new Set<string>();
    for (const m of MixinApi.getActiveMixins(target)) {
      const name = m._mixinName ?? m.name;
      if (!name || named.has(name)) continue;
      named.add(name);
      // ⚠ OWN property: a static is inherited down the class chain, so a
      // mixin composed over a protocol would read as one.
      const isProtocol =
        Object.prototype.hasOwnProperty.call(m, '_mixinKind') &&
        m._mixinKind === 'protocol';
      composition.push(
        isProtocol
          ? { name, kind: 'protocol', verbs: verbsRequiringImpl(name) }
          : { name, kind: 'mixin' },
      );
    }
  }

  const seen = new Set<string>();
  const entries: AffordanceEntry[] = [];

  // ⭐ The target's OWN affordances first (client-surface D7, slate bug
  // 5): the dedupe is by verb, so a verb both the subject and the actor
  // offer was attributed to whichever came first in the viewer's list —
  // usually the actor's, and the card's action row dropped it. A stable
  // sort keeps each half in its authored order.
  const ordered = [...viewer.getAffordances()].sort(
    (a, b) => Number(b.source === target) - Number(a.source === target),
  );
  for (const affordance of ordered) {
    const cmd = affordance.command;
    const verb = cmd.verbs[0];
    if (!verb || seen.has(verb)) continue;

    const fromTarget = affordance.source === target;
    const fields = objectFields(cmd);

    if (fromTarget) {
      if (!identified) continue;
    } else if (fields.length === 0) {
      // One of the viewer's own verbs that takes no object at all —
      // `look` with no argument, `score`. Not an affordance OF this
      // target, so it does not belong in this target's menu.
      continue;
    }

    seen.add(verb);
    /*
     * ⭐ Carry `fromTarget` ONTO the entry. It was computed here and
     * used only as a filter, so nothing downstream could tell *this
     * subject affords it* from *the actor can always do it* — which is
     * why a card's action row said `cast · defend · destruct` on
     * everything.
     */
    entries.push({
      ...(await evaluateAffordance(cmd, verb, target, viewer, fields)),
      source: fromTarget ? ('subject' as const) : ('actor' as const),
    });
  }

  // The subject's verbs first, so the one a card promises is on the first screen.
  entries.sort(
    (a, b) =>
      Number(a.source === 'actor') - Number(b.source === 'actor') ||
      a.verb.localeCompare(b.verb),
  );
  return { verbs: entries, composition };
}

/**
 * Run one verb's declared validators against a context with `target`
 * bound, without dispatching.
 *
 * ⚠ The reason string is the validator's **own return value**,
 * verbatim. Validators already speak player-facing prose — a
 * validator's return is exactly what the player would have been shown
 * had they typed the verb — so re-wording here would be inventing a
 * second, driftable copy of every refusal in the game.
 */
async function evaluateAffordance(
  cmd: CommandDefinition,
  verb: string,
  target: Stuff,
  viewer: Stuff & CommandGiver,
  fields: string[],
  /**
   * ⭐ Bind `target` as the verb's first object (the radial: *what can I do
   * with THIS*). `which` passes false — the source GIVES the verb and is not
   * its object (a hearth gives `heat`; the hearth is not what is heated), so
   * an object slot is an operand still to choose, and only verb-level
   * refusals grey a verb (the which drive found the hearth refusing itself).
   */
  bindTarget = true,
): Promise<AffordanceEntry> {
  const bound = bindTarget ? fields[0] : undefined;
  const context = CommandApi.createCommandContext({
    commandGiver: viewer,
    location: MixinApi.isContainable(viewer) ? viewer.getContainer() : null,
    commandText: verb,
    executionId: AFFORDANCE_PROBE_ID,
    commandId: AFFORDANCE_PROBE_ID,
    verb,
    command: cmd,
    commandSource: target,
  });

  // ⚠ Bound as an `MqlOneResult`, not a bare Stuff: field validators
  // reach for `MqlApi.effectiveTarget(value, …)`, whose door-behind-an-
  // exit rule needs the wrapper's shape. A bare Stuff survives
  // `extractStuffs` and then silently fails the richer readers.
  //
  // `raw` is the probe's own marker rather than player text — nobody
  // typed this binding.
  const binding: MqlOneResult = { stuff: target, raw: AFFORDANCE_PROBE_ID };
  const model: CommandModel = bound ? { [bound]: binding } : {};
  const command = affordanceCommand(cmd, verb, bound, target);
  const typed = command ? { command } : {};

  // ⚠⚠ The dispatcher runs an ASYNC preload phase between MQL
  // resolution and the sync validator bodies, and it is not optional:
  // `requiresAnimate` reports a live avatar inanimate until its species
  // singletons are warm. Skipping this made every verb resolve
  // `disabled` with one nonsense reason — and the tests still passed,
  // because "everything is disabled" is a perfectly well-formed menu.
  const preloads = await CommandApi.preloadValidatorDeps(cmd, context, model);
  const outcome = CommandApi.runValidators(model, context, preloads);

  if ('result' in outcome) {
    // The note the failing validator filed carries its own words.
    const note = context
      .getNotes()
      .find((n) => n.kind === 'validator-failed') as
      | { detail?: string; field?: string; validator?: string }
      | undefined;

    // ⚠⚠ A refusal aimed at an UNBOUND operand is not a refusal.
    // `put`'s `target` field declares `requires: [VisibleMixin,
    // ContainerMixin|PlacingMixin]`, and with no container picked yet
    // the whole chain runs against `undefined` — which without this
    // branch reports `put` flatly unavailable on every object in the
    // game. The only honest reading is "you have not chosen the other
    // half yet."
    if (note?.field && note.field !== bound && fields.includes(note.field)) {
      return {
        verb,
        ...typed,
        description: cmd.description,
        state: 'pending-operand',
        operand: note.field,
        category: cmd.category,
      };
    }

    // ⭐ Say WHICH check refused and, when it was the slot's own
    // `requires:`, the mixin the target was found without — a client can
    // then name what is missing rather than only that something is.
    const entry: AffordanceEntry = {
      verb,
      ...typed,
      description: cmd.description,
      state: 'disabled',
      reason: note?.detail ?? 'You cannot do that here.',
      category: cmd.category,
    };
    if (note?.validator !== undefined) entry.validator = note.validator;
    if (bound !== undefined && note?.field === bound) {
      const slot = cmd.args.find((a) => a.name === bound);
      const terms = (slot as { _requirementTerms?: RequirementTerm[] } | undefined)?._requirementTerms ?? [];
      const absent = terms.find(
        (t) => MqlApi.effectiveTarget(binding, (x): x is Stuff & object => t.test(x)) === null,
      );
      if (absent) entry.missing = absent.wants;
    }
    return entry;
  }

  // ⭐ Passed every check a menu CAN evaluate — but a second object
  // field is an operand no radial can know (`put <thing> in <what?>`).
  // Reporting that plainly `enabled` would promise a click that then
  // stalls on a prompt.
  //
  // ⚠ A slot carrying a `default:` is NOT such an operand: it fills
  // itself at bind time, so the click never stalls. Without this, giving
  // a verb a defaulted object slot (the counter a `buy` runs against)
  // would silently demote it from `enabled` to `pending-operand`
  // everywhere — a menu regression caused by a purely declarative
  // change. `fields[0]` keeps its meaning either way: it is what the
  // affordance BINDS the target as, and `sit`'s defaulted `target`
  // must still bind the chair.
  const operand = fields
    .slice(1)
    .find((f) => cmd.args.find((a) => a.name === f)?.default === undefined);
  if (operand) {
    return {
      verb,
      ...typed,
      description: cmd.description,
      state: 'pending-operand',
      operand,
      category: cmd.category,
    };
  }

  return {
    verb,
    ...typed,
    description: cmd.description,
    state: 'enabled',
    category: cmd.category,
  };
}

/* ─────────────────── `which` — what can I type here ─────────────────── */

/**
 * The verbs a thing gives by being an article at all — what the `Good`
 * rung itself contributes. They collapse into the closing *anything you're
 * carrying* line rather than repeating under every good.
 */
async function commonVerbs(): Promise<Set<string>> {
  // ⚠ Loaded at use: `Good` sits on the Thing/Place chain this module is
  // part of, and a static import closes a cycle (Place's mixins undefined).
  const { default: Good } = await import('../../../lib/stuff/Good');
  const out = new Set<string>();
  for (const bucket of ['environment', 'peers'] as const) {
    for (const def of collectBucketDefs(Good, bucket)) out.add(def.getPrimaryVerb());
  }
  return out;
}

/** Is `thing` on `viewer`, at any depth? */
function carriedBy(thing: Stuff, viewer: Stuff): boolean {
  let up: Stuff | null = MixinApi.isContainable(thing) ? thing.getContainer() : null;
  for (let i = 0; up !== null && i < CONTAINMENT_WALK_CAP; i++) {
    if (up.stuffId === viewer.stuffId) return true;
    up = MixinApi.isContainable(up) ? up.getContainer() : null;
  }
  return false;
}

/**
 * ⭐ The two gates the radial applies, for one source of `viewer`'s verbs:
 * what is the viewer's own (its body, its apps, what it carries) always
 * passes; anything else must be perceived, and must be identified for its
 * own verbs to show (an unidentified wand offers no `recharge`).
 */
function sourceShown(source: Stuff, viewer: Stuff): boolean {
  if (source.stuffId === viewer.stuffId) return true;
  if (MixinApi.isAetherHosted(source)) {
    // ⭐ An app on the viewer's own line is theirs (the Exchange build).
    return source.getHost()?.stuffId === viewer.stuffId;
  }
  if (!carriedBy(source, viewer) && !PerceptionApi.perceives(viewer, source)) return false;
  return (
    !MixinApi.isIdentifiable(source) ||
    (MixinApi.isBeliefStore(viewer) && viewer.knowsTrueTypeOf(source))
  );
}

/** A source in `viewer`'s words. */
function whichSourceOf(source: Stuff, viewer: Stuff, count = 1): WhichSource {
  const id = source.stuffId;
  if (id === viewer.stuffId) return { id, handle: 'me', name: 'you', place: '' };
  if (MixinApi.isAetherHosted(source)) {
    // ⭐ *Messages, on your line, through your Hollis Pal* (the Exchange build).
    const app = source.getAppName();
    return { id, handle: app.toLowerCase(), name: app, place: source.whereFor(viewer) };
  }
  // ⭐ Seen by `viewer` (species W5): a creature's kind at their rung.
  const phrase = source.handlePhrase(viewer);
  const handle = phrase.bare();
  const name = count > 1 ? phrase.withCount(count).render() : phrase.definite();
  const here = MixinApi.isContainable(viewer) ? viewer.getContainer() : null;
  const place =
    here !== null && here.stuffId === id
      ? 'where you are'
      : MixinApi.isContainable(source)
        ? source.whereFor(viewer)
        : '';
  return { id, handle, name, place };
}

/** One source's verbs, deduped by primary verb, in stack order. */
interface SourceVerbs {
  source: Stuff;
  defs: Map<string, CommandDefinition>;
  /** The bucket each verb reached the viewer through. */
  buckets: Map<string, RecencyBucket>;
}

/**
 * ⭐ Every verb `viewer` can type, by what gives it — the dispatcher's own
 * list (`getAffordances()`) behind the radial's gates. The body's
 * own verbs come back as `usual`; the rest per source.
 */
function whichSources(viewer: Stuff & CommandGiver): {
  usual: string[];
  sources: SourceVerbs[];
  /**
   * ⭐ Every giver of each verb BY DEFINITION — the body included, before
   * the dedupe. A verb is one command when every giver gives the same view;
   * two views behind one word is what collides (owner, review).
   */
  givers: Givers;
} {
  const usual: string[] = [];
  const givers: Givers = new Map();
  const give = (verb: string, who: Stuff, def: CommandDefinition): void => {
    const byDef = givers.get(verb) ?? new Map<string, { def: CommandDefinition; who: Stuff[] }>();
    const at = byDef.get(def.filePath) ?? { def, who: [] };
    if (!at.who.some((x) => x.stuffId === who.stuffId)) at.who.push(who);
    byDef.set(def.filePath, at);
    givers.set(verb, byDef);
  };
  const bySource = new Map<string, SourceVerbs>();
  const shown = new Map<string, boolean>();
  for (const a of viewer.getAffordances()) {
    const verb = a.command.getPrimaryVerb();
    if (!verb) continue;
    // ⭐ The body's own: its class's verbs, and any `self` entry that is
    // not an app — a gift or a conferral (a caster's `cast`, pushed with the
    // spell catalogue as its source) is a verb of the body, not of a thing.
    if (a.source.stuffId === viewer.stuffId || (a.bucket === 'self' && !MixinApi.isAetherHosted(a.source))) {
      if (!usual.includes(verb)) usual.push(verb);
      give(verb, viewer, a.command);
      continue;
    }
    const id = a.source.stuffId;
    if (!shown.has(id)) shown.set(id, sourceShown(a.source, viewer));
    if (!shown.get(id)) continue;
    give(verb, a.source, a.command);
    let entry = bySource.get(id);
    if (!entry) {
      entry = { source: a.source, defs: new Map(), buckets: new Map() };
      bySource.set(id, entry);
    }
    if (!entry.defs.has(verb)) {
      entry.defs.set(verb, a.command);
      entry.buckets.set(verb, a.bucket);
    }
  }
  // A verb the body has is never repeated under another source.
  const sources: SourceVerbs[] = [];
  for (const entry of bySource.values()) {
    for (const verb of usual) entry.defs.delete(verb);
    if (entry.defs.size > 0) sources.push(entry);
  }
  return { usual, sources, givers };
}

/**
 * ⭐ The class or mixin whose OWN `commandContributions` lists `cmd` in
 * `bucket` — the first such in `source`'s chain, concrete class first. A
 * mixin is a class in the prototype chain, so one walk finds both; an
 * own-property check keeps an inherited static from claiming it.
 */
function contributorOf(source: Stuff, bucket: RecencyBucket, cmd: CommandDefinition): string | undefined {
  for (let c: unknown = source.constructor; c && c !== Function.prototype; c = Object.getPrototypeOf(c)) {
    if (!Object.prototype.hasOwnProperty.call(c, 'commandContributions')) continue;
    const own = getContributions(c)?.[bucket as Bucket];
    if (!own || !resolveDefs(own).includes(cmd)) continue;
    const named = c as { _mixinName?: unknown; name?: string };
    return Object.prototype.hasOwnProperty.call(c, '_mixinName') && typeof named._mixinName === 'string'
      ? named._mixinName
      : named.name;
  }
  return undefined;
}

/** The view a definition was loaded from, as a player might name it: `perception/ring`. */
function viewWord(cmd: CommandDefinition): string {
  const m = /cmd\/(.+?)\.yaml$/.exec(cmd.filePath);
  return m ? m[1]! : cmd.getPrimaryVerb();
}

/** Evaluate one source's verbs as the radial does, with where each came from. */
async function evaluateGroup(entry: SourceVerbs, viewer: Stuff & CommandGiver, verbs: string[]): Promise<WhichVerb[]> {
  const out: WhichVerb[] = [];
  const yours = MixinApi.isAetherHosted(entry.source);
  for (const verb of verbs) {
    const cmd = entry.defs.get(verb)!;
    const bucket = entry.buckets.get(verb) ?? 'peers';
    const from = contributorOf(entry.source, bucket, cmd);
    const meta = {
      ...(from ? { from } : {}),
      reach: yours || bucket === 'self' ? ('yours' as const) : bucket === 'peers' ? ('beside' as const) : ('held' as const),
      view: viewWord(cmd),
    };
    const e = await evaluateAffordance(cmd, verb, entry.source, viewer, objectFields(cmd), false);
    // An operand still to choose is not a state `which` reports: typed, the
    // verb asks for it.
    if (e.state !== 'pending-operand') {
      out.push({ ...e, ...meta });
      continue;
    }
    const { operand: _operand, ...open } = e;
    out.push({ ...open, state: 'enabled', ...meta });
  }
  return out;
}

/** *the shoes, the trousers and the shirt* — a list in a person's words. */
function andList(parts: string[]): string {
  if (parts.length <= 1) return parts[0] ?? '';
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * Build the groups for `entries`, ordering by the rarest verb first (which
 * D3). ⭐ Sources that give the SAME verbs from the SAME place are one group
 * (owner, review): *tear, wear, … — the shoes, the trousers and the shirt
 * you're wearing*, not one line per garment; alike things are counted
 * (*2 notebooks*).
 */
async function whichGroups(
  entries: { entry: SourceVerbs; verbs: string[] }[],
  viewer: Stuff & CommandGiver,
): Promise<WhichGroup[]> {
  const merged = new Map<string, { entry: SourceVerbs; verbs: string[]; members: Stuff[] }>();
  for (const e of entries) {
    const words = whichSourceOf(e.entry.source, viewer);
    const key = `${words.place}|${e.verbs.join(',')}`;
    const had = merged.get(key);
    if (had) had.members.push(e.entry.source);
    else merged.set(key, { entry: e.entry, verbs: e.verbs, members: [e.entry.source] });
  }
  const givers = new Map<string, number>();
  for (const m of merged.values()) for (const v of m.verbs) givers.set(v, (givers.get(v) ?? 0) + m.members.length);
  const rarity = (verbs: string[]): number => Math.min(...verbs.map((v) => givers.get(v) ?? 0));
  const ordered = [...merged.entries()].sort((a, b) => rarity(a[1].verbs) - rarity(b[1].verbs));
  const groups: WhichGroup[] = [];
  for (const [key, m] of ordered) {
    // One name per distinct handle, counted: *2 notebooks and the rope*.
    const byHandle = new Map<string, Stuff[]>();
    for (const s of m.members) {
      const h = whichSourceOf(s, viewer).handle;
      byHandle.set(h, [...(byHandle.get(h) ?? []), s]);
    }
    const names = [...byHandle.values()].map((list) => whichSourceOf(list[0]!, viewer, list.length).name);
    const first = whichSourceOf(m.members[0]!, viewer, m.members.length);
    groups.push({
      key,
      // The short form names every kind in the group: *shoes, trousers, shirt*.
      source: { ...first, handle: [...byHandle.keys()].join(', '), name: andList(names) },
      count: m.members.length,
      ids: m.members.map((s) => s.stuffId),
      verbs: await evaluateGroup(m.entry, viewer, m.verbs),
    });
  }
  return groups;
}

/** Each verb's givers, by the view (definition) they give it with. */
type Givers = Map<string, Map<string, { def: CommandDefinition; who: Stuff[] }>>;

/**
 * ⭐ A verb that means TWO commands here (owner, review): more than one view
 * answers the same word. The same view from many things is one command —
 * the thing you name decides — and is not a collision. Each meaning carries
 * its own one line (help's), who gives it, and the scope that picks it
 * (`hearth::fire`; your own and your apps' with `me::`).
 */
function collisionsOf(verbs: string[], givers: Givers, viewer: Stuff): WhichCollision[] {
  const out: WhichCollision[] = [];
  for (const verb of verbs) {
    const byDef = givers.get(verb);
    if (!byDef || byDef.size < 2) continue;
    // A giver's MEANING is the set of views it gives the word with — one
    // verb's several shapes (`throw`, `throw … to`, `throw … at`) from one
    // body are one command. Givers with the same set are one meaning.
    const viewsOf = new Map<string, { who: Stuff; views: CommandDefinition[] }>();
    for (const { def, who } of byDef.values()) {
      for (const g of who) {
        const at = viewsOf.get(g.stuffId) ?? { who: g, views: [] };
        at.views.push(def);
        viewsOf.set(g.stuffId, at);
      }
    }
    const meaningsByKey = new Map<string, { views: CommandDefinition[]; who: Stuff[] }>();
    for (const { who, views } of viewsOf.values()) {
      const key = views.map((d) => d.filePath).sort().join('|');
      const m = meaningsByKey.get(key) ?? { views, who: [] };
      m.who.push(who);
      meaningsByKey.set(key, m);
    }
    if (meaningsByKey.size < 2) continue;
    const meanings: WhichCollision['meanings'] = [];
    for (const { views, who } of meaningsByKey.values()) {
      const sources = who.map((g) => whichSourceOf(g, viewer));
      const first = who[0]!;
      const mine = first.stuffId === viewer.stuffId || (MixinApi.isAetherHosted(first) && sources[0]!.place === '');
      meanings.push({
        description: [...new Set(views.map((d) => d.description))].join(' / '),
        sources,
        scope: `${mine ? 'me' : sources[0]!.handle}::${verb}`,
      });
    }
    out.push({ verb, meanings });
  }
  return out;
}

/**
 * ⭐ The line section (the Exchange build, D8): your apps' verbs as groups,
 * under *Your line, through your Hollis Pal* — greyed with its mark when no
 * carrier shows the line, so the verbs (and the fix) are still listed.
 */
async function whichLine(
  apps: { entry: SourceVerbs; verbs: string[] }[],
  viewer: Stuff & CommandGiver,
): Promise<WhichLine> {
  const reach = MixinApi.isHasLine(viewer) ? viewer.lineReach(null) : null;
  const through = reach?.throughPhrase(viewer) ?? '';
  const blocked = reach?.blockedCarrier() ?? null;
  const heading = through
    ? `Your line, ${through}`
    : blocked !== null
      ? `Your line, through your ${reach!.nameOf(blocked)}`
      : 'Your line';
  const mark = reach?.mark() ?? null;
  return {
    heading,
    ...(mark !== null ? { mark } : {}),
    dim: !(reach?.ok() ?? false),
    apps: await whichGroups(apps, viewer),
  };
}

/**
 * `which <carrier>` (the Exchange build, D8): a carrier the viewer bears that
 * shows their line CARRIES the line's apps — the second part of its answer,
 * beside what it is (`switch`). `null` for anything else.
 *
 * @nothing not a carrier the viewer bears that shows their line.
 */
function carriesFor(thing: Stuff, viewer: Stuff): { apps: string[] } | null {
  if (!MixinApi.isLineCarrier(thing) || !MixinApi.isHasLine(viewer)) return null;
  if (!viewer.getCarriers().some((c) => c.stuffId === thing.stuffId)) return null;
  if (thing.lineRefusalFor(viewer, null) !== null) return null;
  return { apps: viewer.getHostedApps().map((a) => a.getAppName()) };
}

/** See {@link CommandApi.which}. */
async function whichImpl(viewer: Stuff & CommandGiver, opts: WhichAsking = {}): Promise<WhichResult> {
  const { usual, sources, givers } = whichSources(viewer);
  // The flags as typed, so the answer's command re-asks exactly this.
  const flags = opts.clashes ? ' --clashes' : '';
  const thing = opts.thing;
  const word = opts.verb?.trim() ?? '';

  // ⭐ `which --clashes` alone answers ITS question and nothing else (owner,
  // review): the words that mean two commands here — usually none.
  if (thing === undefined && word === '' && opts.clashes) {
    return {
      ok: true,
      facts: { ask: { mode: 'clashes', command: 'which --clashes' }, groups: [], collisions: collisionsOf([...givers.keys()], givers, viewer) },
    };
  }

  if (thing === undefined && word === '') {
    const common = await commonVerbs();
    const commonSources: WhichSource[] = [];
    const commonSeen: string[] = [];
    const entries: { entry: SourceVerbs; verbs: string[] }[] = [];
    for (const entry of sources) {
      const own = [...entry.defs.keys()].filter((v) => !common.has(v));
      const shared = [...entry.defs.keys()].filter((v) => common.has(v));
      for (const v of shared) if (!commonSeen.includes(v)) commonSeen.push(v);
      if (shared.length > 0) commonSources.push(whichSourceOf(entry.source, viewer));
      if (own.length > 0) entries.push({ entry, verbs: own });
    }
    // ⭐ Your apps are one section, headed by how your line reaches you.
    const apps = entries.filter((e) => MixinApi.isAetherHosted(e.entry.source));
    const things = entries.filter((e) => !MixinApi.isAetherHosted(e.entry.source));
    const answer: WhichAnswer = {
      ask: { mode: 'all', command: `which${flags}` },
      groups: await whichGroups(things, viewer),
      usual: { verbs: usual },
    };
    if (apps.length > 0) answer.line = await whichLine(apps, viewer);
    if (commonSeen.length > 0) answer.common = { verbs: commonSeen, sources: commonSources };
    return { ok: true, facts: answer };
  }

  // ⭐ A THING, bound by the binder (its perception gate, its tie prompt) —
  // never a word guessed at (owner, review: a string slot that resolves
  // things goes around the type system). Read again by a live card by id,
  // so the radial's gates are asked here too.
  if (thing !== undefined) {
    const handle = whichSourceOf(thing, viewer).handle;
    const ask = { mode: 'thing' as const, command: `which${flags} #${thing.stuffId}`, what: handle, subjectIds: [thing.stuffId] };
    if (thing.stuffId === viewer.stuffId) {
      return { ok: true, facts: { ask, groups: [], usual: { verbs: usual } } };
    }
    const entries = sourceShown(thing, viewer)
      ? sources.filter((e) => e.source.stuffId === thing.stuffId).map((entry) => ({ entry, verbs: [...entry.defs.keys()] }))
      : [];
    if (entries.length === 0 && carriesFor(thing, viewer) === null) {
      return { ok: false, reason: 'gives-nothing', facts: { thing: whichSourceOf(thing, viewer).name } };
    }
    const answer: WhichAnswer = { ask, groups: await whichGroups(entries, viewer) };
    const carried = carriesFor(thing, viewer);
    if (carried !== null) answer.carries = carried;
    // Asked for (owner, review): its words that mean another command here too.
    // ⛔ No "what can I do TO it" — a verb's objects play roles (from, into,
    // with) no answer can guess; designed in command-line-reflection-slate.
    if (opts.clashes) answer.collisions = collisionsOf([...new Set(entries.flatMap((e) => e.verbs))], givers, viewer);
    return { ok: true, facts: answer };
  }

  // ⭐ The word as typed — the view's own `hasVerb` is the matcher.
  const verb = word;
  const entries = sources
    .filter((e) => [...e.defs.values()].some((d) => d.hasVerb(verb)))
    .map((entry) => ({ entry, verbs: [...entry.defs.entries()].filter(([, d]) => d.hasVerb(verb)).map(([v]) => v) }));
  const own = usual.filter((v) => v === verb);
  if (entries.length > 0 || own.length > 0) {
    const answer: WhichAnswer = {
      ask: { mode: 'verb', command: `which${flags} --verb ${verb}`, what: word },
      groups: await whichGroups(entries, viewer),
    };
    if (own.length > 0) answer.usual = { verbs: own };
    const asked = [...new Set([...entries.flatMap((e) => e.verbs), ...own])];
    const clashes = collisionsOf(asked, givers, viewer);
    if (clashes.length > 0) answer.collisions = clashes;
    return { ok: true, facts: answer };
  }
  if ([...commands.values()].some((d) => d.hasVerb(verb))) {
    return { ok: false, reason: 'nothing-gives-verb', facts: { verb } };
  }
  return { ok: false, reason: 'no-such-verb', facts: { verb: word } };
}

/** Members of `holder`'s kept sets under `name` that are in the world now. */
function keptCount(holder: Stuff & Relating, name: string, asker: Stuff): number {
  const ids = new Set<string>();
  for (const set of holder.relatedBy(name, asker)) for (const m of set.members) ids.add(m.stuffId);
  return ids.size;
}

/** See {@link CommandApi.whichRelations}. */
function whichRelationsImpl(viewer: Stuff & CommandGiver, thing?: Stuff): WhichRelationsResult {
  if (thing !== undefined && thing.stuffId !== viewer.stuffId) {
    const keeper = whichSourceOf(thing, viewer);
    const held = MixinApi.isRelating(thing) ? thing.relationsFor(viewer) : [];
    if (held.length === 0) return { ok: false, reason: 'keeps-nothing', facts: { thing: keeper.name } };
    const relations = held.map((r) => ({ name: r.name, meaning: r.meaning, count: keptCount(thing as Stuff & Relating, r.name, viewer) }));
    return {
      ok: true,
      facts: { ask: { mode: 'relations', command: `which ~ #${thing.stuffId}`, subjectIds: [thing.stuffId] }, groups: [], relations, keeper },
    };
  }
  // ⭐ Every built-in applies to the asker; then the sets they keep.
  const relations: WhichRelation[] = BUILTIN_RELATION_WORDS.map((w) => ({ name: w.name, meaning: w.meaning }));
  if (MixinApi.isRelating(viewer)) {
    for (const r of viewer.relationsFor(viewer)) {
      if (relations.some((x) => x.name === r.name)) continue;
      relations.push({ name: r.name, meaning: r.meaning, count: keptCount(viewer, r.name, viewer) });
    }
  }
  return { ok: true, facts: { ask: { mode: 'relations', command: 'which ~' }, groups: [], relations } };
}

/* ─────────────────── Matcher helpers ─────────────────── */

interface BindOk {
  ok: true;
  nextIndex: number;
}
interface BindErr {
  ok: false;
  summary: string;
  /** A refusal with its own row (`bad-duration`), worded at emit. */
  refusal?: { reason: string; facts: Record<string, string> };
}

function bindOptionToken(
  command: CommandDefinition,
  scope: 'verb' | string,
  tokens: RawToken[],
  i: number,
  fields: ModelData
): BindOk | BindErr {
  const t = tokens[i]!;
  const scopeLabel = scope === 'verb' ? 'verb-level' : `${scope}-level`;

  if (t.kind === 'short-flags') {
    const flags = t.flags;
    let f = 0;
    while (f < flags.length) {
      const ch = flags[f]!;
      const opt = command.getOption(scope, ch);
      if (!opt) {
        return { ok: false, summary: `unknown option -${ch} at ${scopeLabel}` };
      }
      const fname = opt.def.field ?? opt.name;
      if (opt.def.type === 'boolean') {
        const r = applyOptionValue(fields, fname, opt.def, true, opt.name);
        if (!r.ok) return r;
        f++;
        continue;
      }
      // Value-bearing short flag — peel everything after this char as
      // the value, or consume the next word token if nothing left.
      const tail = flags.substring(f + 1);
      let value: string;
      let nextI: number;
      if (tail.length > 0) {
        value = tail;
        nextI = i + 1;
      } else {
        const next = tokens[i + 1];
        if (!next || next.kind !== 'word') {
          return { ok: false, summary: `option -${ch} requires a value` };
        }
        value = next.value;
        nextI = i + 2;
      }
      const coerced = coerceOptionValue(opt.def, value);
      if (!coerced.ok) {
        return { ok: false, summary: `option -${ch}: ${coerced.error}` };
      }
      const apply = applyOptionValue(fields, fname, opt.def, coerced.value, opt.name);
      if (!apply.ok) return apply;
      return { ok: true, nextIndex: nextI };
    }
    return { ok: true, nextIndex: i + 1 };
  }

  if (t.kind === 'long-flag') {
    const opt = command.getOption(scope, t.name);
    if (!opt) {
      return { ok: false, summary: `unknown option --${t.name} at ${scopeLabel}` };
    }
    const fname = opt.def.field ?? opt.name;
    if (opt.def.type === 'boolean') {
      const r = applyOptionValue(fields, fname, opt.def, true, opt.name);
      if (!r.ok) return r;
      return { ok: true, nextIndex: i + 1 };
    }
    const next = tokens[i + 1];
    if (!next || next.kind !== 'word') {
      return { ok: false, summary: `option --${t.name} requires a value` };
    }
    // ⭐ A duration may be written as two words (`--for 2 hours`): a
    // number followed by a unit is one value.
    let width = 1;
    if (opt.def.type === 'duration') {
      const words: string[] = [];
      for (let k = i + 1; k < tokens.length && tokens[k]!.kind === 'word'; k++) words.push((tokens[k] as WordToken).value);
      width = durationWidth(words);
    }
    const text = tokens.slice(i + 1, i + 1 + width).map((w) => (w as WordToken).value).join(' ');
    const coerced = coerceOptionValue(opt.def, text);
    if (!coerced.ok) {
      return { ok: false, summary: `option --${t.name}: ${coerced.error}`, ...(coerced.refusal ? { refusal: coerced.refusal } : {}) };
    }
    const r = applyOptionValue(fields, fname, opt.def, coerced.value, opt.name);
    if (!r.ok) return r;
    return { ok: true, nextIndex: i + 1 + width };
  }

  if (t.kind === 'long-with-value') {
    const opt = command.getOption(scope, t.name);
    if (!opt) {
      return { ok: false, summary: `unknown option --${t.name} at ${scopeLabel}` };
    }
    const fname = opt.def.field ?? opt.name;
    if (opt.def.type === 'boolean') {
      return {
        ok: false,
        summary: `boolean option --${t.name} cannot take a value`,
      };
    }
    const coerced = coerceOptionValue(opt.def, t.value);
    if (!coerced.ok) {
      return { ok: false, summary: `option --${t.name}: ${coerced.error}` };
    }
    const r = applyOptionValue(fields, fname, opt.def, coerced.value, opt.name);
    if (!r.ok) return r;
    return { ok: true, nextIndex: i + 1 };
  }

  return { ok: false, summary: 'option binding error' };
}

function applyOptionValue(
  fields: ModelData,
  fname: string,
  def: OptionDefinition,
  value: FieldValue,
  optName: string
): BindOk | BindErr {
  if (def.multiple) {
    const existing = fields[fname];
    if (Array.isArray(existing)) existing.push(value);
    else fields[fname] = [value];
    return { ok: true, nextIndex: -1 };
  }
  if (def.type === 'boolean') {
    // Idempotent — repeated boolean flags collapse to true.
    fields[fname] = value;
    return { ok: true, nextIndex: -1 };
  }
  if (fname in fields) {
    return {
      ok: false,
      summary: `option --${optName} specified more than once`,
    };
  }
  fields[fname] = value;
  return { ok: true, nextIndex: -1 };
}

interface CoerceOk {
  ok: true;
  value: FieldValue;
}
interface CoerceErr {
  ok: false;
  error: string;
  /** A refusal with its own row (`bad-duration`), worded at emit. */
  refusal?: { reason: string; facts: Record<string, string> };
}

/**
 * ⭐ How many words a duration takes (naming overhaul D-C6): the longest
 * run (up to four) that reads as one (`a week`, `1 hour 30 minutes`); when
 * none does, every word offered — so `for a while` is refused as `a while`,
 * the same line as `for soon`.
 */
function durationWidth(words: readonly string[]): number {
  for (let w = Math.min(4, words.length); w >= 1; w--) {
    if (CommandDefinition.parseDuration(words.slice(0, w).join(' ')) !== null) return w;
  }
  return Math.max(1, words.length);
}

function coerceOptionValue(
  def: Pick<OptionDefinition, 'type' | 'values' | 'granularity' | 'min' | 'max'>,
  raw: string
): CoerceOk | CoerceErr {
  switch (def.type) {
    case 'string':
      return { ok: true, value: raw };
    case 'enum':
      // ⭐ A closed word set is the VIEW's refusal (D1), naming the set.
      return coerceValues(def.values ?? [], raw);
    case 'object':
    case 'objects':
      // object/objects keep the raw text — the matcher's
      // resolveAndValidate runs MQL on it. Plural-cardinality for
      // options (`type: objects`) comes from the resolution, not
      // from `multiple: true` (which is for accumulating repeated
      // `--opt v --opt v` tokens).
      return { ok: true, value: raw };
    case 'number': {
      const n = Number(raw);
      if (raw.trim() === '' || !Number.isFinite(n)) return { ok: false, error: `not a number: ${raw}` };
      return { ok: true, value: n };
    }
    case 'duration': {
      const seconds = CommandDefinition.parseDuration(raw);
      const why =
        seconds === null
          ? 'write it like 90s, 15m, 2 hours or a week'
          : CommandDefinition.durationRefusal(seconds, def);
      if (seconds === null || why !== null) {
        return {
          ok: false,
          error: `'${raw}' is not a length of time this takes — ${why}`,
          refusal: { reason: 'bad-duration', facts: { what: raw.trim(), why: why ?? '' } },
        };
      }
      return { ok: true, value: seconds };
    }
    case 'boolean':
      // Boolean options never take a value via this path (long-with-
      // value is rejected upstream). If we still got here, it's a
      // bug; surface as error.
      return { ok: false, error: 'boolean cannot take a value' };
    case 'struct':
      // struct options require structured input; the text path can't
      // meaningfully bind them.
      return {
        ok: false,
        error: 'requires structured input; cannot bind from text',
      };
  }
}

/** ⭐ A typed word against an enum slot's `values:`: the canonical spelling, or the refusal naming the list. */
function coerceValues(values: readonly string[], raw: string): CoerceOk | CoerceErr {
  const hit = CommandDefinition.matchValue(values, raw);
  if (hit !== undefined) return { ok: true, value: hit };
  return { ok: false, error: `'${raw}' is not one of ${values.join(', ')}` };
}

function coerceStructuredValue(
  type: FieldDefinition['type'] | OptionDefinition['type'] | undefined,
  raw: unknown,
  schema?: Record<string, unknown>,
  fieldName?: string,
  values?: readonly string[]
): CoerceOk | CoerceErr {
  if (type === undefined) {
    // No declared type — accept as-is.
    return { ok: true, value: raw as FieldValue };
  }
  if (type === 'string') {
    if (typeof raw !== 'string') {
      return { ok: false, error: `expected string, got ${typeof raw}` };
    }
    return { ok: true, value: raw };
  }
  if (type === 'enum') {
    // A structured client is held to the same closed list as a typed line.
    if (typeof raw !== 'string') {
      return { ok: false, error: `expected one of ${(values ?? []).join(', ')}, got ${typeof raw}` };
    }
    return coerceValues(values ?? [], raw);
  }
  if (type === 'number') {
    if (typeof raw !== 'number' || !Number.isFinite(raw)) {
      return { ok: false, error: `expected number, got ${typeof raw}` };
    }
    return { ok: true, value: raw };
  }
  if (type === 'duration') {
    // A structured client may send milliseconds or the written form.
    if (typeof raw === 'number' && Number.isFinite(raw)) return { ok: true, value: raw };
    if (typeof raw === 'string') return coerceOptionValue({ type: 'duration' }, raw);
    return { ok: false, error: `expected duration, got ${typeof raw}` };
  }
  if (type === 'boolean') {
    if (typeof raw !== 'boolean') {
      return { ok: false, error: `expected boolean, got ${typeof raw}` };
    }
    return { ok: true, value: raw };
  }
  if (type === 'struct') {
    if (
      raw === null ||
      typeof raw !== 'object' ||
      Array.isArray(raw)
    ) {
      return {
        ok: false,
        error: `expected struct (plain object), got ${
          raw === null ? 'null' : Array.isArray(raw) ? 'array' : typeof raw
        }`,
      };
    }
    if (schema) {
      const schemaErr = CommandApi.validateAgainstJsonSchema(schema, raw);
      if (schemaErr !== null) {
        return {
          ok: false,
          error: fieldName
            ? `field '${fieldName}' failed schema: ${schemaErr}`
            : `failed schema: ${schemaErr}`,
        };
      }
    }
    // Cast through — `Record<string, unknown>` doesn't fit FieldValue's
    // narrower union, but struct values are by contract opaque to the
    // matcher and narrowed by the controller via its typed model
    // interface.
    return { ok: true, value: raw as FieldValue };
  }
  // type: 'object' / 'objects' — accept strings (MQL string) or
  // pre-resolved values (Stuff/array). The structured path can carry
  // pre-resolved objects for forms.
  return { ok: true, value: raw as FieldValue };
}

/**
 * Validate a structured value against a JSON Schema fragment. Returns
 * a friendly error string on failure, `null` on success.
 *
 * Compiled validators are cached by JSON-stringified schema so
 * repeated invocations against the same struct field skip
 * recompilation.
 */
const _structAjv = new Ajv({ allErrors: false, strict: false });
const _compiledStructSchemas = new Map<string, ValidateFunction>();

type WordToken = Extract<RawToken, { kind: 'word' }>;

/**
 * ⭐ **The source fills the slot it fits** (`source::verb`, D2). The
 * first positional object slot whose `requires:` the source satisfies:
 *
 *  - nothing typed there → the source is bound (a per-invocation
 *    `default: "#<id>"`);
 *  - a typed word that matches the source → the source wins the slot;
 *  - a typed word that does not → the typed words win.
 *
 * A view with no such slot (`say@me hello`) binds exactly as unscoped.
 */
function bindWithSource(
  positionals: WordToken[],
  args: PositionalDefinition[],
  parsed: ParsedCommand,
  expand: (text: string) => string,
  expandDefault: (text: string) => string,
  source: Stuff,
  giver: Stuff & CommandGiver,
): ReturnType<typeof bindPositionalsImpl> {
  const idx = args.findIndex((a) => {
    if (a.type !== 'object' && a.type !== 'objects') return false;
    const terms = (a as { _requirementTerms?: RequirementTerm[] })._requirementTerms ?? [];
    return admitsAll(terms)(source);
  });
  if (idx < 0) return bindPositionalsImpl(positionals, args, parsed, expand, expandDefault);
  const slot = args[idx]!;
  const ref = `#${source.stuffId}`;
  const withDefault = args.slice();
  withDefault[idx] = { ...slot, default: ref };
  const r = bindPositionalsImpl(positionals, withDefault, parsed, expand, expandDefault);
  if (r.error !== undefined) return r;
  const typed = r.bound[slot.name];
  if (typeof typed === 'string' && typed !== ref) {
    let names: Stuff[] = [];
    try {
      const named = MqlApi.resolveMany(typed, { commandGiver: giver, scope: '~reachable' });
      names = PerceptionApi.perceived(giver, named.stuff, named.ordinal);
    } catch {
      names = [];
    }
    if (names.includes(source)) r.bound[slot.name] = ref;
  }
  return r;
}

function bindPositionalsImpl(
  positionals: WordToken[],
  args: PositionalDefinition[],
  parsed: ParsedCommand,
  expand: (text: string) => string,
  expandDefault: (text: string) => string = expand,
  hint = true,
):
  | { bound: ModelData; prep: Record<string, string>; error?: undefined }
  | { error: 'shape'; summary: string; missing?: string; quoteHint?: string; quoteLine?: string }
  | { error: 'bind'; summary: string } {
  const bound: ModelData = {};
  const prep: Record<string, string> = {};
  // The line as typed — the determiner fold rewrites `positionals` as it
  // binds, and the quote hint must join the words the player typed.
  const typedWords = positionals;
  let pi = 0;
  /**
   * ⭐ A typed word that does not read (an enum word out of its set, a
   * number that is not one) is the VIEW's refusal — but only once the
   * line's SHAPE fits this view (controller-liquidity W7b). It is held
   * here and said at the end, so a missing slot or a leftover word still
   * moves the chain on to the next shape: `draught low at forge` is not
   * `draught <fire> <setting>` with the setting `at`; it is the next view's
   * `draught <setting> at <fire>`.
   */
  let unread: { error: 'bind'; summary: string; refusal?: { reason: string; facts: Record<string, string> } } | undefined;
  /**
   * ⭐ A typed slot's value (controller-liquidity D1): a `number` or
   * `duration` is coerced, an `enum` word canonicalized — the same
   * coercion an option gets. Everything else binds as typed.
   */
  const typed = (
    def: PositionalDefinition,
    text: string
  ): CoerceOk | CoerceErr =>
    def.type === 'number' || def.type === 'duration' || def.type === 'enum'
      ? coerceOptionValue(
          { type: def.type, values: def.values, granularity: def.granularity, min: def.min, max: def.max },
          text,
        )
      : { ok: true, value: text };
  /** A defaulted value, coerced like a typed one (a default is the author's word). */
  const defaulted = (def: PositionalDefinition): FieldValue => {
    const text = expandDefault(def.default!);
    const c = typed(def, text);
    return c.ok ? c.value : text;
  };

  // ⭐ Slots that bind only behind their preposition bind in the order typed:
  // `cook stew on range with olives using skillet`, and any other way round.
  const slots = [...args];
  for (let ai = 0; ai < slots.length; ai++) {
    const opened = pi < positionals.length ? opensLater(slots, ai, positionals[pi]!.value) : -1;
    if (opened > ai) slots.splice(ai, 0, ...slots.splice(opened, 1));
    const def = slots[ai]!;
    const name = def.name;

    // Peek for a leading preposition this field declared. Consume
    // exactly one; later prepositions on the same field are bound as
    // ordinary positional content.
    if (
      def.prepositions &&
      def.prepositions.length > 0 &&
      pi < positionals.length
    ) {
      const head = positionals[pi]!.value.toLowerCase();
      if (def.prepositions.includes(head)) {
        prep[name] = head;
        pi++;
      }
    }

    // ⭐ `prepositionRequired`: the slot binds ONLY behind its
    // preposition. Without it, a required slot is a shape error that
    // names the preposition (the chain tries the next view — `throw ball
    // to ann` is not `throw ball at ann`); an optional one stays unbound.
    if (def.prepositionRequired && def.prepositions && prep[name] === undefined) {
      if (def.required === true || (def.greedy === true && def.required !== false)) {
        // ⭐ `put mooring line on bitts`: the second word of the name took
        // the preposition's place — say the quoted line (D3).
        const quoteLine =
          hint && pi < positionals.length
            ? quoteHintFor(typedWords, args, parsed, expand, expandDefault)
            : undefined;
        return {
          error: 'shape',
          summary: `missing '${def.prepositions.join("' or '")}' before ${name}`,
          ...(quoteLine !== undefined
            ? { quoteHint: `too many words — quote a name with a space in it: ${quoteLine}`, quoteLine }
            : {}),
        };
      }
      // ⭐ Unnamed, an optional slot takes its `default:` — `buy loaf` still
      // finds the counter in reach (controller-liquidity W5: every slot
      // after a phrase is `prepositionRequired` now, so this is the path
      // the bare form walks).
      if (def.default !== undefined) bound[name] = defaulted(def);
      continue;
    }

    if (def.greedy) {
      if (pi >= positionals.length) {
        if (def.default !== undefined) {
          bound[name] = expandDefault(def.default);
          // ⚠⚠ **`continue`, not `return`** — see below.
          continue;
        }
        if (def.required !== false) {
          return {
            error: 'shape',
            summary:
              def.type === 'struct'
                ? `field '${name}' requires structured input; cannot bind from text`
                : `missing required arg: ${name}`,
            ...(def.type === 'struct' ? {} : { missing: name }),
          };
        }
        /*
         * ⚠⚠⚠ **A greedy field that consumed NOTHING must not end the
         * bind**, and for a year it did.
         *
         * Both branches above used to `return`, with the comment
         * *"greedy must be last per the load-time invariant"*. That
         * invariant is not what the validator enforces: it is **greedy
         * must be last, OR be followed only by PREPOSITIONAL args**
         * (`CommandDefinition.validateArgOrder`) — precisely so a verb
         * can read `<subject...> with <instrument>`. Returning here
         * skipped every one of those later args, so their `default:`
         * never fired.
         *
         * ⭐ Found by driving `measure light`. The instrumentation
         * build's `measure` declares an optional greedy `subject`
         * followed by a defaulted `tool`, and the BARE form — the
         * commonest sentence the verb has — bound the channel, skipped
         * the tool entirely, and answered *"you have nothing in reach
         * that could read that"* to somebody holding the photometer.
         * `measure light the lamp` worked, because the greedy field had
         * something to eat.
         *
         * ⚠ Silent, and invisible to every tier below a live dispatch: a
         * controller test builds its own model, and a view test parses
         * YAML. The binder is the seam between them and only a real
         * sentence walks it — the same shape as `hammer ingot` being
         * refused for a year behind a fallback walk.
         */
        continue;
      }
      if (def.type === 'struct') {
        return {
          error: 'shape',
          summary: `field '${name}' requires structured input; cannot bind from text`,
        };
      }
      const first = positionals[pi]!;
      // Greedy fields stop at the next *later* field's declared
      // preposition (boundary lookahead). Scan forward for a token
      // that matches one of those, and slice up to it.
      const laterPreps = collectLaterPrepositions(slots, ai);
      // ⭐ A preposition that opens only NUMBER fields (`read notebook page 3`)
      // ends the span only when a number follows it: otherwise it is part
      // of the name (`read torn-out page`, `read me:i:'directory page'`).
      const numericPreps = collectNumericOnlyPrepositions(slots, ai);
      let stopAt = positionals.length;
      if (laterPreps.size > 0) {
        for (let k = pi; k < positionals.length; k++) {
          const tk = positionals[k]!.value.toLowerCase();
          if (laterPreps.has(tk)) {
            if (numericPreps.has(tk) && !isNumericToken(positionals[k + 1]?.value)) continue;
            stopAt = k;
            break;
          }
        }
      }
      /**
       * ⭐⭐⭐ **A BOUNDED greedy span of exactly one quoted token binds the
       * token's value; a TRAILING one keeps the source slice verbatim.**
       *
       * The branches below build the field from a substring of the
       * ORIGINAL SOURCE, deliberately, so that interior whitespace and
       * escapes survive (`press post Some long headline`). The cost is
       * that a quoted token's quote marks are part of that source — so
       * `buy "dog loaf"` bound the six-plus-two-character string
       * `"dog loaf"`, quotes and all, and `Stock.resolveBuy` →
       * `Perceptible.hasKeyword` is an exact `includes` against
       * `"dog loaf"` without them. The purchase could never match.
       *
       * ⚠⚠ And it was a REGRESSION waiting on the next author to go
       * greedy: a NON-greedy positional binds `token.value`, which the
       * tokenizer has already unquoted, so quoting worked perfectly on
       * every one-token arg in the game. The reachability sweep made
       * `buy.thing` greedy to fix `buy dog loaf` and would have broken
       * `buy "dog loaf"` in the same commit — the bare form and the
       * quoted form trading places, which is worse than either.
       * `command-parsing.md:84-96` documents `"…"` as *the* way to make
       * one token out of several, and nothing had ever asserted it
       * through `assemble`: the only coverage was a lex/format
       * round-trip.
       *
       * ⚠⚠ **The first cut of this rule was too broad and the suite said
       * so.** It unquoted a lone quoted token on ANY greedy field, which
       * broke `say "hello world"` — a shipped, documented, tested
       * behaviour where the quotes are the point: if you say *she said
       * "no"* you want the quotes in your speech.
       * `command-assembly.test.ts` pins it, correctly.
       *
       * ⭐⭐ The discriminator is the one `command-spec.md § The phrase
       * ladder` already draws, and it is structural rather than a taste:
       *
       *  - **rung 1 — a BOUNDED greedy field**, one the grammar stops with
       *    a later field's `prepositions:` (`buy … from`, `bake … at`,
       *    `ship … to`). That field holds a NAME, something to be matched
       *    against a keyword, and a player who quotes it is using quoting
       *    for exactly what it is for: *treat this phrase as one
       *    argument.* So the unquoted value is what they meant.
       *  - **rung 2 — a TRAILING greedy field**, which is the rest of the
       *    line (`say`, `tell`, `press post`, `focus`). That is FREE TEXT,
       *    the quotes are content, and the verbatim source slice is right.
       *
       * ⭐ `collectLaterPrepositions` is the test, not `stopAt`: whether
       * the grammar CAN bound this field, never whether the player
       * happened to use the boundary. `buy "dog loaf"` unquotes with or
       * without a `from` clause; `say "hello"` never does.
       *
       * ⚠ And SEVERAL tokens is free text either way — an interior quote
       * in a phrase is part of what was written, so the slice stands.
       *
       * ⭐ **An `object` / `objects` field is a NAME by its type**, bounded
       * or not: its value goes to MQL, which has no use for a quote mark
       * and refused one as *"unexpected character '\"' at position 0"*.
       * Found driving the rubber build in a browser: `buy "rubber boots"`
       * worked and the very next `get "latex cup"` / `look "rubber
       * boots"` answered with a parser error, because `get` and `look`
       * are trailing greedy object fields.
       */
      const greedySpan = positionals.slice(pi, stopAt);
      const namesAThing = def.type === 'object' || def.type === 'objects';
      const loneQuoted =
        (laterPreps.size > 0 || namesAThing) &&
        greedySpan.length === 1 &&
        greedySpan[0]!.raw !== greedySpan[0]!.value
          ? greedySpan[0]!.value
          : null;
      if (stopAt === pi) {
        // The boundary preposition appeared with nothing before it
        // — the greedy field has no content. Default fills if
        // declared; else required→shape error / optional→absent.
        if (def.default !== undefined) {
          bound[name] = expandDefault(def.default);
        } else if (def.required !== false) {
          return {
            error: 'shape',
            summary: `missing required arg: ${name}`,
            missing: name,
          };
        }
      } else if (loneQuoted !== null) {
        bound[name] = expand(loneQuoted);
      } else if (namesAThing && greedySpan.some((t) => t.raw !== t.value)) {
        // ⭐ An object field's value goes to MQL, which has no use for a
        // quote mark — so a quoted NAME inside a longer object span binds
        // unquoted too: `get "plant pot" from kiln` answered *"unexpected
        // character '\"' at position 0"* (the ceramics drive C, run 35; the
        // two-word-name finding). The tokens' values, already unquoted by
        // the tokenizer, joined by a space: a name is matched word by word.
        bound[name] = expand(greedySpan.map((t) => t.value).join(' '));
      } else if (stopAt < positionals.length) {
        // Build the substring from the original source to preserve
        // whitespace, but cut it just before the boundary token.
        // ⚠ `raw.length`, not `value.length`: a quoted or escaped token's
        // source span is longer than its stripped value, so measuring by
        // the value cuts the last word short (`"hello world"` → `"hello
        // worl`). `raw` is the verbatim slice, which is what it is for.
        const startInSource = first.pos - parsed.start;
        const last = positionals[stopAt - 1]!;
        const endInSource = last.pos + last.raw.length - parsed.start;
        const slice = parsed.source.substring(startInSource, endInSource);
        const processed = CommandLineApi.processOutsideEscapes(slice).trimEnd();
        bound[name] = expand(processed);
      } else {
        // ⚠ Cut at the LAST POSITIONAL's end, not at end-of-source.
        // Option tokens were already bound and skipped in Phase 3, but
        // they are still present in the raw source — so slicing to the
        // end swallows them into the text. `press post Some headline
        // --as /compact/executive/organization/press` bound the publisher correctly AND
        // published a headline reading "Some headline --as
        // /compact/executive/organization/press". (The boundary-preposition branch above always
        // cut at a token end and never had this.)
        //
        // Found by driving the verb in a browser: every controller suite
        // constructs a bound model directly, so nothing exercised the
        // greedy binder against trailing options.
        const startInSource = first.pos - parsed.start;
        const last = positionals[positionals.length - 1]!;
        const endInSource = last.pos + last.raw.length - parsed.start;
        const slice = parsed.source.substring(startInSource, endInSource);
        const processed = CommandLineApi.processOutsideEscapes(slice);
        bound[name] = expand(processed);
      }
      pi = stopAt;
      // After the greedy field consumes (or skips), continue binding
      // remaining positionals to subsequent fields.
      continue;
    }

    // ⭐⭐ The article fold (controller-liquidity D3): an object slot
    // takes ONE word, and `eat the apple` must not bind `the`. A leading
    // unquoted article with a word after it folds away — MQL strips one
    // inside a name anyway, so the slot loses nothing it could use.
    // ⭐ A `string` slot that names a GOOD the next object offers
    // (`buy <good> from <counter>`, `shelf reclaim <good> from <shelf>`)
    // is a name too, and folds the same way (controller-liquidity W5).
    // ⭐ And a view's LAST one-word `string` slot holds a NAME a controller
    // names by the one rule (`party adopt the wedge`, naming overhaul): it
    // folds too. A greedy (prose) slot was bound above and keeps every word;
    // a string slot with others after it keeps its shape.
    const namesLast = (def.type === 'string' || def.type === undefined) && def === args.at(-1);
    const isObject = def.type === 'object' || def.type === 'objects' || namesLast || namesAnOfferedGood(args, args.indexOf(def));
    // ⭐ A LIST slot reads its own words, name by name ({@link listAt}).
    const isList = def.multiple === true && takesAName(def);
    if (isObject && !isList && pi + 1 < positionals.length) {
      const head = positionals[pi]!;
      if (head.raw === head.value && FOLDED_ARTICLES.has(head.value.toLowerCase())) pi++;
    }

    // ⭐⭐ The determiner fold (W5): a leading count, measure, `all` or
    // ordinal is part of the NAME MQL reads — `get 1 gin`, `look 2nd
    // greywater`, `pour 2 cups water into bucket`, `get all coins`. The
    // greedy slot used to hand MQL the whole phrase; the one-word slot
    // keeps the determiner with the word it counts, so a brain's `get 1
    // coupe` and a player's `look first hive` read as they always did.
    if ((def.type === 'object' || def.type === 'objects') && !isList && pi + 1 < positionals.length) {
      const { width, text } = nameAt(positionals, pi, collectLaterPrepositions(slots, ai));
      if (width > 1) {
        const span = positionals.slice(pi, pi + width);
        positionals = [
          ...positionals.slice(0, pi),
          { kind: 'word', value: text, raw: span.map((t) => t.raw).join(' '), pos: span[0]!.pos },
          ...positionals.slice(pi + width),
        ];
      }
    }

    // Boundary lookahead extends to non-greedy fields too: if the
    // next available token belongs to a later field's `prepositions`
    // list, this field has no input — apply the default (or fail
    // when required without default).
    const laterPreps = collectLaterPrepositions(slots, ai);
    const nextBelongsToLater =
      pi < positionals.length &&
      laterPreps.has(positionals[pi]!.value.toLowerCase());

    if (isList && pi < positionals.length && !nextBelongsToLater) {
      const { names, width } = listAt(positionals, pi, laterPreps, def);
      bound[name] = names.map((n) => (typeof n === 'string' ? expand(n) : n.map(expand)));
      pi += width;
      continue;
    }

    // ⭐ A duration may be written as two words (`2 hours`): a number
    // followed by a unit is one value.
    const tokenText = (): { text: string; width: number } => {
      const tok = positionals[pi]!;
      if (def.type === 'duration') {
        // ⭐ `a week`, `2 hours`, `1 hour 30 minutes` — up to the next
        // slot's preposition (naming overhaul D-C6).
        const words: string[] = [];
        for (let k = pi; k < positionals.length && !laterPreps.has(positionals[k]!.value.toLowerCase()); k++) {
          words.push(positionals[k]!.value);
        }
        const width = durationWidth(words);
        return { text: words.slice(0, width).join(' ') || tok.value, width: Math.max(1, width) };
      }
      return { text: tok.value, width: 1 };
    };

    if (def.required) {
      if (pi >= positionals.length || nextBelongsToLater) {
        if (def.default !== undefined) {
          bound[name] = defaulted(def);
          continue;
        }
        return {
          error: 'shape',
          summary:
            def.type === 'struct'
              ? `field '${name}' requires structured input; cannot bind from text`
              : `missing required arg: ${name}`,
          ...(def.type === 'struct' ? {} : { missing: name }),
        };
      }
      if (def.type === 'struct') {
        return {
          error: 'shape',
          summary: `field '${name}' requires structured input; cannot bind from text`,
        };
      }
      const { text, width } = tokenText();
      const c = typed(def, expand(text));
      if (!c.ok) unread ??= { error: 'bind', summary: `${name}: ${c.error}`, ...(c.refusal ? { refusal: c.refusal } : {}) };
      bound[name] = c.ok ? c.value : text;
      pi += width;
      continue;
    }

    // Optional positional.
    if (pi < positionals.length && !nextBelongsToLater) {
      if (def.type === 'struct') {
        return {
          error: 'shape',
          summary: `field '${name}' requires structured input; cannot bind from text`,
        };
      }
      const { text, width } = tokenText();
      const c = typed(def, expand(text));
      if (c.ok) {
        bound[name] = c.value;
        pi += width;
      } else if (def.type === 'enum' || def.type === 'duration') {
        // A closed word set refuses, naming the set — once the shape fits;
        // a duration that will not do refuses with its row (D-C6).
        unread ??= { error: 'bind', summary: `${name}: ${c.error}`, ...(c.refusal ? { refusal: c.refusal } : {}) };
        bound[name] = text;
        pi += width;
      } else if (def.default !== undefined) {
        // ⭐ An optional NUMBER that is not one leaves the word for the
        // next slot (`mill wheat at quern` — the extraction is not given).
        bound[name] = defaulted(def);
      }
    } else if (def.default !== undefined) {
      bound[name] = defaulted(def);
    }
  }

  if (pi < positionals.length) {
    // Leftover positionals — this verb's grammar didn't fit, let
    // the chain try another match. ⭐ If quoting one multi-word name
    // would have made it fit, say so (D3) — said only when no other
    // view claims the line.
    const quoteLine = hint ? quoteHintFor(typedWords, args, parsed, expand, expandDefault) : undefined;
    return {
      error: 'shape',
      summary: 'too many arguments',
      ...(quoteLine !== undefined
        ? { quoteHint: `too many words — quote a name with a space in it: ${quoteLine}`, quoteLine }
        : {}),
    };
  }
  if (unread !== undefined) return unread;

  return { bound, prep };
}

/** The words the article fold drops before an object slot's name (D3). */
const FOLDED_ARTICLES: ReadonlySet<string> = new Set([...GrammarApi.ARTICLES, 'some']);

/** A word typed bare: no quotes and no escapes in it. */
const isBare = (t: WordToken | undefined): t is WordToken => t !== undefined && t.raw === t.value;

/**
 * ⭐ The ONE name at `pi`: how many words it takes, and what MQL is asked. It is
 * a word, or a determiner MQL reads and the word it counts (W5, D3): `<n> <unit>
 * <name>` · `<n> <name>` · `all <name>` · `<ordinal> <name>`. A word that opens a
 * later slot (`drop 2 in box`) is never swallowed.
 *
 * ⭐ The *of* after a measure is English and not the query's: `2 cups of water`
 * asks for `2 cups water`. A word the slot counts its things by (`measures:`)
 * goes the same way, leaving the count: `3 pinches of salt` asks for `3 salt`.
 */
function nameAt(
  positionals: readonly WordToken[],
  pi: number,
  laterPreps: ReadonlySet<string>,
  measures: readonly string[] = [],
): { width: number; text: string } {
  const at = (k: number): WordToken | undefined => positionals[pi + k];
  const plain = (t: WordToken | undefined): t is WordToken => isBare(t) && !laterPreps.has(t.value.toLowerCase());
  // The name after the determiner may be quoted: `get 1 "mooring line"`.
  const name = (t: WordToken | undefined): t is WordToken => t !== undefined && (!isBare(t) || plain(t));
  const isOf = (t: WordToken | undefined): boolean => plain(t) && CommandDefinition.matchValue(['of'], t.value) !== undefined;
  const isMeasure = (t: WordToken | undefined): boolean =>
    plain(t) && CommandDefinition.matchValue([...measures, ...measures.map((m) => GrammarApi.pluralWord(m))], t.value) !== undefined;
  const said = (...words: (WordToken | string)[]): string => words.map((w) => (typeof w === 'string' ? w : w.value)).join(' ');

  const head = at(0)!;
  const alone = { width: 1, text: head.value };
  if (!isBare(head)) return alone;
  const [second, third, fourth] = [at(1), at(2), at(3)];
  if (isMeasure(head) && isOf(second) && name(third)) return { width: 3, text: said('1', third) };
  if (/^\d+$/.test(head.value)) {
    if (isMeasure(second) && isOf(third) && name(fourth)) return { width: 4, text: said(head, fourth) };
    if (plain(second) && QuantityApi.isUnitToken(second.value)) {
      if (isOf(third) && name(fourth)) return { width: 4, text: said(head, second, fourth) };
      if (name(third)) return { width: 3, text: said(head, second, third) };
    }
  }
  return isDeterminer(head.value.toLowerCase()) && name(second) ? { width: 2, text: said(head, second) } : alone;
}

/**
 * ⭐ Does a comma after this word end a name in a list? One typed outside quotes
 * and not escaped, with no bracket left open: `ham,` and `"black olives",` do;
 * the commas in `me:i:[a,b]`, `"salt, pepper"` and `ham\,` are part of the name.
 */
function endsAName({ raw }: WordToken): boolean {
  if (!raw.endsWith(',') || (/\\*$/.exec(raw.slice(0, -1))![0].length % 2 === 1)) return false;
  let open = 0;
  for (const c of raw) open += '[({'.includes(c) ? 1 : '])}'.includes(c) ? -1 : 0;
  return open <= 0;
}

/**
 * ⭐ A word with commas inside it, cut after each of its own ({@link endsAName}):
 * `olives,ham` is `olives,` and `ham`, as if there had been a space. A comma in
 * quotes, in brackets or behind a backslash cuts nothing.
 */
function cutAtCommas(token: WordToken): WordToken[] {
  const { raw, value, pos } = token;
  const cuts: number[] = [];
  let [quoted, open] = [false, 0];
  for (let i = 0; i < raw.length; i++) {
    const c = raw[i]!;
    if (c === '\\') i++;
    else if (c === '"') quoted = !quoted;
    else if (quoted) continue;
    else if ('[({'.includes(c)) open++;
    else if ('])}'.includes(c)) open--;
    else if (c === ',' && open <= 0 && i + 1 < raw.length) cuts.push(i + 1);
  }
  if (cuts.length === 0) return [token];
  return [0, ...cuts].map((from, k) => {
    const piece = raw.slice(from, cuts[k]);
    // What a quoted piece says is the tokenizer's to read.
    const read = raw === value ? undefined : CommandLineApi.parsePipeline(`_ ${piece}`).commands[0]?.rawTokens[1];
    return { kind: 'word', raw: piece, value: read?.kind === 'word' ? read.value : piece, pos: pos + from };
  });
}

/**
 * ⭐⭐ **A list slot's names** (`multiple: true`), read off the TOKENS and never
 * off the text: a comma, with a space after it or without, or an *and* between names,
 * starts the next. Each is one name ({@link nameAt}), so one with a space in it is quoted.
 *
 * ⚠ Whether an *and* is part of a name (`bread and butter`) only the world can
 * say. Bare words joined by one are handed on as a run of their own, for
 * {@link resolveList} to ask about; a slot of plain words has nobody to ask, and
 * there it is always a comma.
 */
function listAt(
  positionals: readonly WordToken[],
  pi: number,
  laterPreps: ReadonlySet<string>,
  def: PositionalDefinition,
): { names: (string | string[])[]; width: number } {
  const typed = positionals.slice(pi).map(cutAtCommas);
  const rest = typed.flat();
  // Which typed word each piece is of: the slot takes typed words, whole.
  const wordOf = typed.flatMap((pieces, k) => pieces.map(() => k));
  const ends = rest.map((t, i) => endsAName(t) || rest[i + 1]?.raw.startsWith(',') === true);
  const words = rest.map((t): WordToken => {
    const [from, to] = [t.raw.startsWith(',') ? 1 : 0, endsAName(t) ? -1 : undefined];
    return from === 0 && to === undefined ? t : { ...t, value: t.value.slice(from, to), raw: t.raw.slice(from, to) };
  });
  const isWord = (t: WordToken | undefined, among: (w: string) => boolean): boolean => isBare(t) && among(t.value.toLowerCase());
  const isAnd = (i: number): boolean => i + 1 < words.length && isWord(words[i], (w) => w === 'and');
  const counts = def.type === 'objects';

  const names: (string | string[])[] = [];
  let run: string[] | null = null;
  let i = 0;
  while (i < words.length && !(wordOf[i] !== wordOf[i - 1] && isWord(words[i], (w) => laterPreps.has(w)))) {
    if (isAnd(i)) i++;
    // The words of this name, and no further than its comma.
    const until = ends.indexOf(true, i);
    const span = words.slice(i, until < 0 ? undefined : until + 1);
    const folds = span.length > 1 && isWord(span[0], (w) => FOLDED_ARTICLES.has(w)) ? 1 : 0;
    const { width, text } = counts ? nameAt(span, folds, laterPreps, def.measures) : { width: 1, text: span[folds]!.value };
    if (counts && run !== null && folds === 0 && width === 1 && isBare(span[0])) run.push(text);
    else if (text !== '') names.push((run = [text]));
    if (!isBare(span[folds + width - 1])) run = null;
    i += folds + width;
    if (ends[i - 1]) run = null;
    else if (!isAnd(i)) break;
  }
  const said = names.map((n) => (n.length === 1 ? n[0]! : n));
  return { names: said.length > 0 ? said : [rest[0]!.value], width: wordOf[i] ?? typed.length };
}

/** A list slot's value as {@link listAt} or a structured client left it; `null` for anything else. */
function listTyped(value: FieldValue | undefined): (string | string[])[] | null {
  if (typeof value === 'string') return value.length > 0 ? [value] : null;
  if (!Array.isArray(value)) return null;
  const isName = (n: FieldValue): n is string | string[] =>
    typeof n === 'string' || (Array.isArray(n) && n.length > 0 && n.every((w) => typeof w === 'string'));
  return value.every(isName) ? (value as (string | string[])[]) : null;
}

/**
 * ⭐ Each name of a list with what answered to it, a name nothing answered to
 * among them. Of words with *and* between, the longest that some thing answers
 * to by its whole name is one name (`bread and butter`); otherwise each is its own.
 *
 * ⭐ Of what answers to one name any will do. A query that says several itself, by
 * a comma of its own (`me:i:[a,b]`, `"salt, pepper"`) or by naming a set (`them`),
 * means every thing it finds: each is a value, under its own name.
 */
async function resolveList(
  list: readonly (string | string[])[],
  ask: (name: string) => Promise<{ query: string; result: MqlMany }>,
): Promise<MqlManyResult[]> {
  const found: MqlManyResult[] = [];
  for (const entry of list) {
    const words = typeof entry === 'string' ? [entry] : entry;
    for (let from = 0; from < words.length; ) {
      for (let to = words.length; to > from; to--) {
        const { query, result } = await ask(words.slice(from, to).join(' and '));
        // A partial match (tier 0) is only the olives answering for both.
        const whole = result.stuff.length > 0 && (result.tiers ?? []).every((t) => t > 0);
        if (!whole && to > from + 1) continue;
        const { stuff, quantity, isSet } = result;
        const several = stuff.length > 1 && (isSet === true || query.includes(','));
        if (several) found.push(...stuff.map((x) => ({ stuff: [x], raw: x.presentationPhrase().bare() })));
        else found.push({ stuff, raw: query, ...(quantity ? { quantity } : {}) });
        from = to;
        break;
      }
    }
  }
  return found;
}

/**
 * ⭐ The slot the word at hand opens, when it is not the one next in the view's
 * order: a later one that binds only behind its preposition, past others of the
 * same sort. `-1` when the next slot is the word's own, or nobody's.
 */
function opensLater(slots: readonly PositionalDefinition[], ai: number, word: string): number {
  const head = word.toLowerCase();
  for (let k = ai; k < slots.length && slots[k]!.prepositionRequired; k++) {
    if (collectLaterPrepositions([slots[k]!], -1).has(head)) return k === ai ? -1 : k;
  }
  return -1;
}

/**
 * A count, `all`, or an ordinal — a word MQL reads as counting the name after
 * it. ⭐ A count may carry a fraction: coin is named by value (`0.5
 * zorkmids`, money-sweep PG2).
 */
function isDeterminer(lower: string): boolean {
  return /^\d+(?:\.\d+)?$/.test(lower) || lower === 'all' || GrammarApi.ORDINAL_WORDS.has(lower) || GrammarApi.ORDINAL_NUMERIC.test(lower);
}

/**
 * ⭐ Does the slot at `ai` take a NAME — one word, or a quoted phrase?
 * An `object` / `objects` slot always does; so does a non-greedy `string`
 * slot (a key, a good's name, a variable) — never an `enum`, whose words are closed.
 * The quote hint joins words into exactly these (controller-liquidity D3).
 */
function takesAName(def: PositionalDefinition): boolean {
  if (def.greedy) return false;
  if (def.type === 'object' || def.type === 'objects') return true;
  return (def.type ?? 'string') === 'string';
}

/**
 * ⭐ A non-greedy `string` slot followed by a prepositioned OBJECT slot
 * names a good that object offers or keeps — `buy <good> from <counter>`,
 * `order <drink> from <counter>`, `shelf reclaim <good> from <shelf>`,
 * `store withdraw <good> from <book>`. The good is matched by the
 * counter's own book, not by MQL, so the slot stays a string; but it is a
 * name, and an article before it is not part of it (W5, D3). A bare
 * string slot (`var set a 5`) is not one: `a` may be the name.
 */
function namesAnOfferedGood(args: PositionalDefinition[], ai: number): boolean {
  const def = args[ai]!;
  if (!takesAName(def) || def.type === 'object' || def.type === 'objects') return false;
  return args
    .slice(ai + 1)
    .some((a) => (a.type === 'object' || a.type === 'objects') && (a.prepositions?.length ?? 0) > 0);
}

/**
 * ⭐ The quote hint (controller-liquidity D3). A line that left words over
 * is tried again with each run of two or more words joined into ONE quoted
 * name; the first that binds a NAME slot to the joined name is the line
 * the player meant — returned as that line (`buy "dog loaf"`), which the
 * hint says and the client offers to run. Undefined when no join fits —
 * the line is wrong some other way, and the plain shape error stands.
 */
function quoteHintFor(
  typed: WordToken[],
  args: PositionalDefinition[],
  parsed: ParsedCommand,
  expand: (text: string) => string,
  expandDefault: (text: string) => string,
): string | undefined {
  if (!args.some(takesAName)) return undefined;
  const hasList = args.some((a) => a.multiple === true && takesAName(a));
  const positionals = hasList ? typed.flatMap(cutAtCommas) : typed;
  const n = positionals.length;
  // A word that opens a slot (`with`, `from`, `at`) or an article is never
  // INSIDE the name the hint quotes: `paint cottage with ochre paint` is
  // `paint cottage with "ochre paint"`, not one long name.
  const boundary = new Set<string>([...FOLDED_ARTICLES]);
  for (const a of args) for (const p of a.prepositions ?? []) boundary.add(p.toLowerCase());
  // Shortest join first, leftmost first: the fewest words quoted that make
  // the line fit — and a join an OBJECT slot takes before one a string slot
  // takes (`analyze pump "deep well"`, not `analyze "pump deep" well`).
  const objectSlot = (a: PositionalDefinition): boolean => a.type === 'object' || a.type === 'objects';
  // ⭐ In a list a comma ends a name and an *and* stands between two, so neither
  // is inside the words to quote: `with ham, black olives and feta cheese` wants
  // two pairs. Failing that the *and* may be a name's own (`"bread and butter"`).
  for (const inside of hasList ? [new Set([...boundary, 'and']), boundary] : [boundary]) {
    const isWord = (t: WordToken | undefined): boolean => t !== undefined && !(isBare(t) && inside.has(t.value.toLowerCase()));
    const goesOn = (t: WordToken): boolean => !hasList || !endsAName(t);
    /** Those words as one quoted name, a list's comma left outside it. */
    const quote = (span: readonly WordToken[]): WordToken & { name: string } => {
      const joined = span.map((t) => t.value).join(' ');
      const name = goesOn(span.at(-1)!) ? joined : joined.slice(0, -1);
      return { kind: 'word', value: joined, raw: `"${name}"${joined.slice(name.length)}`, pos: span[0]!.pos, name };
    };
    const lineOf = (words: readonly WordToken[]): string =>
      [parsed.source.substring(0, positionals[0]!.pos - parsed.start).trimEnd(), ...words.map((t) => t.raw)]
        .filter((x) => x.length > 0)
        .join(' ');
    for (const lands of [objectSlot, takesAName]) {
      for (let width = 2; width <= n; width++) {
        for (let start = 0; start + width <= n; start++) {
          const end = start + width;
          const span = positionals.slice(start, end);
          if (!span.every(isWord) || !span.slice(0, -1).every(goesOn)) continue;
          // A count or an ordinal stays outside the quotes: `get 1 "mooring line"`.
          if (isBare(span[0]) && isDeterminer(span[0].value.toLowerCase())) continue;
          const merged = quote(span);
          const tried = [...positionals.slice(0, start), merged, ...positionals.slice(end)];
          const r = bindPositionalsImpl(tried, args, parsed, expand, expandDefault, false);
          if (r.error !== undefined) continue;
          // The slot holds the joined name — after a count or an ordinal the
          // determiner fold put in front of it (`1 "mooring line"`).
          const said = expand(merged.name);
          const holds = (v: unknown): boolean =>
            Array.isArray(v) ? v.some(holds) : v === said || (typeof v === 'string' && v.endsWith(` ${said}`));
          if (args.some((a) => takesAName(a) && lands(a) && holds(r.bound[a.name]))) return lineOf(tried);
        }
      }
    }
    // ⭐ Two names in one line (`fit oak haft to old pick`): quote EVERY run
    // of two or more words between the slot words at once, and offer that
    // if it fits.
    const runs: WordToken[] = [];
    let quoted = 0;
    for (let k = 0; k < n; ) {
      let e = k;
      while (e < n && isWord(positionals[e])) if (!goesOn(positionals[e++]!)) break;
      if (e - k >= 2) {
        runs.push(quote(positionals.slice(k, e)));
        quoted++;
        k = e;
      } else {
        runs.push(positionals[k]!);
        k++;
      }
    }
    if (quoted >= 2 && bindPositionalsImpl(runs, args, parsed, expand, expandDefault, false).error === undefined) return lineOf(runs);
  }
  return undefined;
}

/**
 * Build a per-call expander. Returns the identity function when
 * the giver doesn't compose `EnvironmentMixin` or has
 * `shell.interpolate-vars` set to false — callers stay branch-free.
 */
function makeExpander(giver: Stuff): (text: string) => string {
  if (!MixinApi.isEnvironment(giver)) return (s) => s;
  const enabled = giver.getSetting<boolean>('shell.interpolate-vars');
  if (enabled === false) return (s) => s;
  return (text) => ShellApi.expandVariables(text, giver);
}

/**
 * The expander for a view's AUTHORED `default:` — always the shell's,
 * whoever the giver is. A giver with no shell environment (an NPC driven
 * by a brain or a dialogue dispatch) keeps its typed text literal (see
 * `makeExpander` — pinned by shell.test), but a default like `"$focus"`
 * is the view author's word, not the giver's: it reached MQL raw as a
 * bare `$` on every forced `sense` before this.
 */
function makeDefaultExpander(giver: Stuff): (text: string) => string {
  return (text) => ShellApi.expandVariables(text, giver);
}

/**
 * The later prepositions that open ONLY `number` fields — `page` on `read`.
 * Such a word ends a greedy name only when a number follows it.
 */
function collectNumericOnlyPrepositions(
  args: PositionalDefinition[],
  fromIdx: number
): Set<string> {
  const numeric = new Set<string>();
  const other = new Set<string>();
  for (let i = fromIdx + 1; i < args.length; i++) {
    const def = args[i]!;
    for (const p of def.prepositions ?? []) (def.type === 'number' ? numeric : other).add(p.toLowerCase());
  }
  for (const p of other) numeric.delete(p);
  return numeric;
}

/** A token that reads as a number (`3`, `-2`, `0.5`). */
function isNumericToken(value: string | undefined): boolean {
  return value !== undefined && /^-?\d+(\.\d+)?$/.test(value.trim());
}

/** Collect every later positional's declared prepositions into one
 *  set. Used as the greedy-field termination lookahead — `give the
 *  red flower to bob` stops the greedy `gift` at `to` because
 *  `recipient` declared `prepositions: [to]`. */
function collectLaterPrepositions(
  args: PositionalDefinition[],
  fromIdx: number
): Set<string> {
  const out = new Set<string>();
  for (let i = fromIdx + 1; i < args.length; i++) {
    const ps = args[i]!.prepositions;
    if (!ps) continue;
    for (const p of ps) out.add(p.toLowerCase());
  }
  return out;
}

function applyOptionDefaults(
  scope: Record<string, OptionDefinition>,
  fields: ModelData
): void {
  for (const [name, def] of Object.entries(scope)) {
    const fname = def.field ?? name;
    if (!(fname in fields) && def.default !== undefined) {
      fields[fname] = def.default as FieldValue;
    }
  }
}

function lookupFieldDefinition(
  command: CommandDefinition,
  subcommand: string | undefined,
  fname: string
): FieldDefinition | undefined {
  if (subcommand) {
    const sub = command.getSubcommand(subcommand);
    return (sub?.args ?? []).find((a) => a.name === fname);
  }
  return command.args.find((a) => a.name === fname);
}

/**
 * Resolve a `payload:`-block field by its model name (the structured-only
 * fields the body side-channel may fill). Returns undefined when `fname`
 * is not a payload field.
 */
function lookupPayloadField(
  command: CommandDefinition,
  fname: string
): OptionDefinition | undefined {
  for (const [name, def] of Object.entries(command.payload)) {
    if ((def.field ?? name) === fname) return def;
  }
  return undefined;
}

function lookupOptionDefinition(
  command: CommandDefinition,
  subcommand: string | undefined,
  fname: string
): OptionDefinition | undefined {
  for (const [name, def] of Object.entries(command.verbOptions)) {
    if ((def.field ?? name) === fname) return def;
  }
  // Payload fields share the OptionDefinition shape — same coercion
  // and resolution treatment as a verb-scoped option, just only
  // populated through the structured-form path.
  for (const [name, def] of Object.entries(command.payload)) {
    if ((def.field ?? name) === fname) return def;
  }
  if (subcommand) {
    for (const [name, def] of Object.entries(command.getSubcommandOptions(subcommand))) {
      if ((def.field ?? name) === fname) return def;
    }
  }
  return undefined;
}

function collectActiveFieldDefs(
  subcommand: string | undefined,
  command: CommandDefinition
): Record<string, FieldDefinition> {
  const out: Record<string, FieldDefinition> = {};
  if (subcommand) {
    for (const a of command.getSubcommand(subcommand)?.args ?? []) {
      out[a.name] = a;
    }
  } else {
    for (const a of command.args) out[a.name] = a;
  }
  return out;
}

/**
 * Dispatcher-side wrapper around `collectPhaseEffects` that enforces
 * the substrate's implementation status: a `replace` action whose
 * handler isn't in `IMPLEMENTED_REPLACE_HANDLERS` throws, and any
 * effect targeting a phase outside `HOOKABLE_PHASES` throws.
 *
 * Callers consume the returned list to decide phase behavior (e.g.
 * any entry with `action: 'skip'` → bypass the phase). Effects pass
 * load-time validation (`validatePhaseEffect`); this gate catches
 * vocabulary that's documented but unimplemented at the runtime
 * boundary so half-built features can't sneak through.
 */
function consumePhaseEffects(
  phase: CommandPhase,
  activeModel: Record<string, unknown>,
  optionDefs: Record<string, OptionDefinition>,
): PhaseEffect[] {
  const effects = collectPhaseEffects(phase, activeModel, optionDefs);
  if (effects.length === 0) return effects;
  if (!HOOKABLE_PHASES.has(phase)) {
    throw new Error(
      `Command phase '${phase}' is named in the vocabulary but the ` +
        `dispatcher has not made it hookable yet — an option declared ` +
        `an effect against it but no substrate honors the gate.`,
    );
  }
  for (const effect of effects) {
    if (effect.action === 'replace' &&
        !IMPLEMENTED_REPLACE_HANDLERS.has(effect.with)) {
      throw new Error(
        `Replace handler '${effect.with}' is documented but not yet ` +
          `implemented — an option declared 'replace' against phase ` +
          `'${phase}' with this handler name.`,
      );
    }
  }
  return effects;
}

/**
 * Collect every option active for the current call, keyed by the
 * option's effective field name (`opt.field ?? optName`). Verb-
 * scoped options are always active; subcommand-scoped options are
 * included only when the matched subcommand owns them.
 *
 * Used by `resolveAndValidate` to run MQL on `type: object` /
 * `type: objects` options the same way it does for positional
 * fields.
 */
function collectActiveOptionDefs(
  subcommand: string | undefined,
  command: CommandDefinition
): Record<string, OptionDefinition> {
  const out: Record<string, OptionDefinition> = {};
  for (const [name, def] of Object.entries(command.verbOptions)) {
    out[def.field ?? name] = def;
  }
  // Payload fields participate in MQL resolution too — they're
  // option-shaped at the matcher level, just populated through the
  // structured-form path instead of via flag tokens.
  for (const [name, def] of Object.entries(command.payload)) {
    out[def.field ?? name] = def;
  }
  if (subcommand) {
    const subOpts = command.getSubcommandOptions(subcommand);
    for (const [name, def] of Object.entries(subOpts)) {
      out[def.field ?? name] = def;
    }
  }
  return out;
}

/**
 * One term of a `requires:` declaration — a predicate the bound Stuff
 * must satisfy, paired with the sentence to say when it doesn't.
 */
interface RequirementTerm {
  test: (s: Stuff) => boolean;
  refusal: string;
  /** The mixin (or `A|B` alternation, or `class:X`) this term asks for. */
  wants: string;
}

/**
 * The `class:` escape, and the whole of it.
 *
 * ⚠⚠ **This map is closed on purpose.** Composition is the project's
 * answer to "what kind of thing is this", and `requires:` speaks mixins
 * for that reason. The exception is the handful of **top-level Stuff
 * types** where `instanceof` is the sanctioned check — see CLAUDE.md's
 * inter-stuff rules — because they are the type hierarchy itself rather
 * than a capability bolted onto it.
 *
 * Two are in use: `class:Agent`, the "is this a person" gate behind
 * `whisper`, `dm`, `give`, `introduce` and sixteen more; and
 * `class:JobBoard`, `job`'s `board` arg (controllers-are-io W8): the board
 * is a kernel class composing no capability of its own, and it is an
 * institution's book, not a capability, so no mixin would say anything
 * the class does not. Another entry is a design conversation, not a map
 * edit — the pull toward "just add the class" is the pull that made
 * `plant` refuse with `instanceof Seed`, and the answer there was a mixin.
 *
 * Loaded by **dynamic import at spec-load**, not a top-level import:
 * `Agent` composes command mixins, so importing the class here would
 * close a cycle through this very module. Load-time only, so it costs
 * one import per boot and nothing per dispatch.
 */
const CLASS_REQUIREMENTS: Record<
  string,
  { module: string; export: string; refusal: string }
> = {
  Agent: {
    module: '../../../lib/stuff/Agent',
    export: 'Agent',
    refusal: "{} isn't a person",
  },
  JobBoard: {
    module: '../../thing/JobBoard',
    export: 'default',
    refusal: "{} isn't a job board",
  },
};

/** The `requires:` word for {@link affordsView}. */
const AFFORDS_TERM = 'affords';

/**
 * ⭐ **Does this candidate itself contribute `view`?** (controllers-are-io
 * D8d) — its class's `commandContributions` or an ACTIVE mixin's, so a gated
 * mixin no augment confers offers nothing, in any bucket: which bucket a
 * verb reached the actor through is where the actor stands, not what the
 * candidate is. The slot opts in with `requires: [affords]`, for a verb
 * whose target must be the thing offering it — `wind` the clock that offers
 * `wind`, never a second clock-shaped thing beside it.
 */
function affordsView(s: Stuff, view: CommandDefinition): boolean {
  const active = new Set<unknown>(MixinApi.getActiveMixins(s));
  const composed = new Set<unknown>(
    MixinApi.queryMixins(s.constructor as { prototype: unknown } & ((...args: unknown[]) => unknown)),
  );
  // ⚠ OWN statics, walked down the chain: a static is inherited, so reading
  // the concrete class alone would see a gated mixin's contribution through
  // it however inactive that mixin is.
  for (let c: unknown = s.constructor; typeof c === 'function'; c = Object.getPrototypeOf(c)) {
    if (composed.has(c) && !active.has(c)) continue;
    if (!Object.prototype.hasOwnProperty.call(c, 'commandContributions')) continue;
    const contributed = getContributions(c);
    if (!contributed) continue;
    for (const bucket of ['self', 'inventory', 'environment', 'peers'] as const) {
      for (const fname of contributed[bucket] ?? []) {
        if (CommandApi.getCommand(fname)?.filePath === view.filePath) return true;
      }
    }
  }
  return false;
}

/**
 * Parse a `requires:` declaration into its AND-terms.
 *
 * The grammar is two characters wide: **the list is AND, `|` inside an
 * entry is OR.** `[VisibleMixin, ContainableMixin]` means both;
 * `CombustibleMixin|BurnerMixin` means either. `'any'` parses to no
 * terms at all, which is how "deliberately unconstrained" ends up
 * costing nothing at dispatch.
 *
 * ⚠ Throws on a name no mixin has declared. That throw is the point of
 * the whole mechanism — it is what makes a declaration *checkable*
 * where the `targetKind: 'any'` marker it replaced was only an
 * assertion. It fires at spec-load, so a typo is a boot failure and a
 * lint failure, never a validator that silently never fires.
 *
 * ⭐ **The name space is federated, not kernel-only.** It used to be
 * `Object.values(Mixins)` — a compile-time const a capability pack may
 * not edit — which meant a pack could ship a mixin, compose it, and
 * then be unable to NAME it in its own command view. The runtime never
 * had that limit (`queryMixins` reads `_mixinName` off the chain and
 * MQL's `[mixin.X]` has always matched a pack mixin), so the fix was to
 * ask the same walk: `MixinApi.isDeclaredMixin` answers for the kernel
 * registry AND for every mixin an installed pack's classes compose.
 * `pnpm lint:mixin-names` holds the flat namespace honest.
 *
 * An alternation reports its FIRST member's phrase: the alternation
 * exists because the members are the same idea from two directions
 * (`light` takes a Combustible or a Burner; "won't burn" is true of
 * failing both), so listing every branch's sentence would be worse copy,
 * not more information.
 *
 * One entry may instead be `class:<Name>` — see
 * {@link CLASS_REQUIREMENTS}, which is closed.
 */
async function parseRequirement(
  requires: MixinRequirement,
  where: string,
  view?: CommandDefinition,
): Promise<RequirementTerm[]> {
  if (requires === 'any') return [];
  const entries = Array.isArray(requires) ? requires : [requires];
  const terms: RequirementTerm[] = [];
  for (const entry of entries) {
    const names = String(entry)
      .split('|')
      .map((n) => n.trim())
      .filter((n) => n.length > 0);
    if (names.length === 0) {
      throw new Error(`${where}: empty \`requires\` entry`);
    }

    // ⭐ `affords` (controllers-are-io D8d): the candidate itself contributes
    // THIS view. An AND-term of its own, never an alternate of a mixin: it
    // stands beside the protocol mixin, not instead of it.
    if (names.includes(AFFORDS_TERM)) {
      if (names.length > 1) {
        throw new Error(`${where}: \`${AFFORDS_TERM}\` cannot be an alternate — list it as its own term`);
      }
      if (view === undefined) {
        throw new Error(`${where}: \`${AFFORDS_TERM}\` needs the view it is declared on`);
      }
      terms.push({
        test: (s) => affordsView(s, view),
        refusal: `You can't ${view.getPrimaryVerb()} {}.`,
        wants: AFFORDS_TERM,
      });
      continue;
    }

    if (names.length === 1 && names[0]!.startsWith('class:')) {
      const className = names[0]!.slice('class:'.length);
      const spec = CLASS_REQUIREMENTS[className];
      if (!spec) {
        throw new Error(
          `${where}: \`requires: class:${className}\` — not one of the ` +
            `sanctioned top-level types (${Object.keys(CLASS_REQUIREMENTS).join(', ')}). ` +
            `A capability wants a mixin, not a class.`,
        );
      }
      const mod = (await import(spec.module)) as Record<string, unknown>;
      const ctor = mod[spec.export] as (new (...a: never[]) => object) | undefined;
      if (typeof ctor !== 'function') {
        throw new Error(
          `${where}: \`class:${className}\` resolved to no export ` +
            `\`${spec.export}\` in ${spec.module}`,
        );
      }
      terms.push({
        test: (s) => s instanceof ctor,
        refusal: spec.refusal,
        wants: `class:${className}`,
      });
      continue;
    }

    for (const name of names) {
      if (!MixinApi.isDeclaredMixin(name)) {
        throw new Error(
          `${where}: \`requires: ${name}\` is not a mixin — ` +
            `no such entry in the Mixins registry (lib/mixin.ts), and no ` +
            `installed pack composes a class declaring it`,
        );
      }
    }
    const mixinNames = names as MixinName[];
    const first = mixinNames[0]!;
    terms.push({
      test: (s) => mixinNames.some((n) => MixinApi.hasMixin(s, n)),
      // The fallback is deliberately usable rather than a placeholder:
      // a mixin with no authored phrase is worse copy, not a broken
      // verb. `lint:arg-kinds` reports the gap.
      refusal: MixinApi.refusalFor(first, view?.getPrimaryVerb()) ?? `{} isn't the right kind of thing`,
      wants: mixinNames.join('|'),
    });
  }
  return terms;
}

/**
 * Build the field validator a `requires:` declaration stands for.
 *
 * Returns `null` for `'any'` — nothing to check, and no function to
 * call on every bind.
 *
 * ⚠ **The door rule is the framework's, not each validator's.** Single
 * bindings go through `MqlApi.effectiveTarget`, whose direct-first /
 * door-second walk is what makes `open north` work as well as
 * `open oak`. That used to be copy-pasted into the six validators whose
 * authors happened to remember it; declaring the kind gets it
 * everywhere, including the twenty-odd slots that silently didn't have
 * it.
 *
 * ⚠ Absent bindings pass. An optional positional that didn't bind, or
 * an operand the player hasn't chosen yet, is not a wrong kind — the
 * affordance resolver reads that distinction to report
 * `pending-operand` rather than flatly refusing a two-operand verb on
 * every object in the world.
 */
async function requirementValidator(
  requires: MixinRequirement,
  where: string,
  view?: CommandDefinition,
): Promise<FieldValidator | null> {
  const terms = await parseRequirement(requires, where, view);
  if (terms.length === 0) return null;

  const fails = (s: Stuff, term: RequirementTerm): boolean => !term.test(s);

  return (value, field) => {
    if (value === undefined || value === null) return undefined;

    // ⚠⚠ SINGULAR ONLY. `MqlOneResult` and `MqlManyResult` both carry a
    // `stuff` key — the plural one holds an ARRAY — so the key's
    // presence does not tell them apart, and `Array.isArray` is the
    // whole discriminator. Without it every `type: objects` field hands
    // an array to `effectiveTarget`, whose predicate answers a
    // well-formed `false` for it; the refusal path then calls
    // `getPresentation()` on the array and throws. Measured: `get`,
    // `drop` and every other plural verb, on an EMPTY result too, since
    // `[]` is truthy. Nothing in the shipped controller tests would have
    // caught it — they bind their own models and skip the binder.
    //
    // `effectiveTarget` wants a type guard, and composition is not a
    // TS-narrowable fact, so the guard asserts only `object` — the
    // check itself is the `test` inside it.
    const one = value as MqlOneResult;
    if (
      one &&
      typeof one === 'object' &&
      'stuff' in one &&
      one.stuff &&
      !Array.isArray(one.stuff)
    ) {
      for (const term of terms) {
        const found = MqlApi.effectiveTarget(
          one,
          (s): s is Stuff & object => !fails(s, term),
        );
        if (!found) {
          return term.refusal.replace('{}', one.stuff.getPresentation());
        }
      }
      return undefined;
    }

    const stuffs = MqlApi.extractStuffs(value);
    if (stuffs === null) return `${field} must be an object`;
    for (const stuff of stuffs) {
      for (const term of terms) {
        if (fails(stuff as Stuff, term)) {
          return term.refusal.replace('{}', stuff.getPresentation());
        }
      }
    }
    return undefined;
  };
}

/**
 * Walk every `validators: [...]` block on a CommandDefinition and
 * resolve each spec into a live function via
 * `CommandApi.resolveValidator`. Stores the result on
 * `_resolvedValidators`. Idempotent — calling twice just re-resolves
 * (the JS module cache makes the second pass cheap).
 *
 * ⭐ Also the home of `requires:` synthesis. A declared kind becomes a
 * validator here and is **prepended** to the slot's chain, so the rest
 * of the engine — dispatch, the affordance resolver, the preload phase
 * — needs to know nothing about the declaration. It sees a validator,
 * which it already knows how to run. Prepended rather than appended
 * because "that isn't the kind of thing you can do this to" is the
 * cheapest and most informative refusal a slot has: a relational check
 * reporting "you can't reach it" about a rock you were never going to
 * seal is a worse sentence, arrived at more expensively.
 */
async function resolveCommandValidators(
  cmd: CommandDefinition
): Promise<void> {
  const yamlPath = cmd.filePath;
  const resolveOne = async (
    target: {
      validators?: string[];
      requires?: MixinRequirement;
      _resolvedValidators?: FieldValidator[];
      _requirementTerms?: RequirementTerm[];
    },
    where: string,
  ): Promise<void> => {
    const fns: FieldValidator[] = [];
    if (target.requires !== undefined) {
      // The parsed terms ride the def as well: the scope scan filters
      // candidates by them BEFORE binding (below), so a `$focus` match
      // that can never satisfy `requires:` — the room "Dave's Bar" for
      // `talk dave` — falls through to the next scope instead of
      // shadowing the barkeep. The validator stays as the post-bind
      // check for a field bound by structured input.
      target._requirementTerms = await parseRequirement(target.requires, where, cmd);
      const synthesized = await requirementValidator(target.requires, where, cmd);
      if (synthesized) fns.push(synthesized);
    }
    for (const spec of target.validators ?? []) {
      fns.push(await CommandApi.resolveValidator(spec, yamlPath));
    }
    if (fns.length > 0) target._resolvedValidators = fns;
  };

  for (const a of cmd.args) await resolveOne(a, `${yamlPath} arg \`${a.name}\``);
  for (const [subName, sub] of cmd.allSubcommands()) {
    for (const a of sub.args ?? []) {
      await resolveOne(a, `${yamlPath} ${subName} arg \`${a.name}\``);
    }
    for (const [optName, opt] of Object.entries(sub.options ?? {})) {
      await resolveOne(opt, `${yamlPath} ${subName} option \`--${optName}\``);
    }
    // Subcommand-level validators — command-shaped (take `context`),
    // like verb-level, so they dispatch to `resolveCommandValidator`
    // (not the field form). Stored on `sub._resolvedValidators`.
    if (sub.validators && sub.validators.length > 0) {
      const fns: CommandValidator[] = [];
      for (const spec of sub.validators) {
        fns.push(await CommandApi.resolveCommandValidator(spec, yamlPath));
      }
      sub._resolvedValidators = fns;
    }
  }
  for (const [optName, opt] of Object.entries(cmd.verbOptions)) {
    await resolveOne(opt, `${yamlPath} option \`--${optName}\``);
  }
  for (const [fieldName, opt] of Object.entries(cmd.payload)) {
    await resolveOne(opt, `${yamlPath} payload \`${fieldName}\``);
  }

  // Verb-level (top-level) validators — different signature, so the
  // resolver dispatches to `resolveCommandValidator` (not the field
  // form). Stored on `cmd._resolvedValidators` (not on a target).
  if (cmd.validators.length > 0) {
    const fns: CommandValidator[] = [];
    for (const spec of cmd.validators) {
      fns.push(await CommandApi.resolveCommandValidator(spec, yamlPath));
    }
    cmd._resolvedValidators = fns;
  }
}

/**
 * Walk every option-bearing slot on a command and validate each
 * `effects:` entry against the `PhaseEffect` shape (phase name in
 * `COMMAND_PHASES`, action `'skip' | 'replace'`, `replace` carries a
 * `with` handler name from `REPLACE_HANDLERS`).
 *
 * Load-time only — runtime gating (whether the named phase or
 * handler is actually wired into the dispatcher) lives in
 * `consumePhaseEffects`. Authors can declare effects against
 * documented-but-unimplemented vocabulary; the schema accepts them,
 * the dispatcher throws if a real command tries to fire the gate.
 *
 * Throws on the first malformed effect with a message naming the
 * verb, option, and the validator's failure detail.
 */
function validateCommandEffects(cmd: CommandDefinition): void {
  const checkOptions = (
    optionsMap: Record<string, OptionDefinition>,
    scope: string,
  ): void => {
    for (const [optName, def] of Object.entries(optionsMap)) {
      const effects = def.effects;
      if (!effects) continue;
      if (!Array.isArray(effects)) {
        throw new Error(
          `${scope} option '${optName}': effects must be an array`,
        );
      }
      for (let i = 0; i < effects.length; i++) {
        const msg = validatePhaseEffect(effects[i]);
        if (msg !== null) {
          throw new Error(
            `${scope} option '${optName}' effects[${i}]: ${msg}`,
          );
        }
      }
    }
  };
  checkOptions(cmd.verbOptions, cmd.filePath);
  checkOptions(cmd.payload, `${cmd.filePath} (payload)`);
  for (const [subName, sub] of cmd.allSubcommands()) {
    if (sub.options) {
      checkOptions(sub.options, `${cmd.filePath}#${subName}`);
    }
  }
}

/** Path resolver for parser specs. See `CommandApi.resolveParser`. */
function resolveParserSpec(spec: string): string {
  if (spec.startsWith('/')) {
    return resolvePath(MUD_ROOT, spec.slice(1) + '.ts');
  }
  if (spec.includes('/')) {
    throw new Error(
      `parser spec '${spec}' must be a bare name or start with '/' (mud-rooted absolute)`
    );
  }
  // Bare name — framework default location.
  return resolvePath(MUD_ROOT, 'lib/command/parsers', spec + '.ts');
}

/* ────────── recency-stack orchestration helpers ────────── */

type ContributionsHolder = { commandContributions?: CommandContributions };
type Bucket = 'self' | 'inventory' | 'environment' | 'peers';

/** Read the `commandContributions` static off a class-like value. */
function getContributions(cls: unknown): CommandContributions | undefined {
  return (cls as ContributionsHolder).commandContributions;
}

/** Resolve a list of YAML filenames to CommandDefinitions, deduped. */
function resolveDefs(filenames: string[] | undefined): CommandDefinition[] {
  if (!filenames || filenames.length === 0) return [];
  const out: CommandDefinition[] = [];
  const seen = new Set<string>();
  for (const fname of filenames) {
    if (seen.has(fname)) continue;
    seen.add(fname);
    const cmd = CommandApi.getCommand(fname);
    if (cmd) out.push(cmd);
  }
  return out;
}

/**
 * Walk a class chain — concrete first, then mixins — and collect the
 * named bucket's static contribution filenames (deduping is deferred to
 * {@link resolveDefs}).
 */
function bucketFilenames(ctor: unknown, bucket: Bucket): string[] {
  const filenames: string[] = [];
  const ownList = getContributions(ctor)?.[bucket];
  if (ownList) filenames.push(...ownList);
  const mixins = MixinApi.queryMixins(
    ctor as { prototype: unknown } & ((...args: unknown[]) => unknown)
  );
  for (const mixin of mixins) {
    const mlist = getContributions(mixin)?.[bucket];
    if (mlist) filenames.push(...mlist);
  }
  return filenames;
}

/**
 * ⭐ The named bucket's contributions — **the one and only record of verb
 * affordances**: `static commandContributions` off the class and every
 * mixin in its chain, and nothing else.
 *
 * There was a second, per-instance record (an `InstanceContributor` hook
 * consulted at containment-delta time) so a row could vary its verbs by
 * authored data. It is gone. Two records of the same fact meant an
 * author had two ways to hang a verb on an object and no rule for
 * picking, and it put a hot-path hook — try/catch-swallowed, so a
 * throwing host silently afforded nothing — on the containment path.
 * A verb an object affords is now a property of what the object IS,
 * which is a thing the client can rely on.
 */
function collectBucketDefs(
  ctor: unknown,
  bucket: Bucket
): CommandDefinition[] {
  return resolveDefs(bucketFilenames(ctor, bucket));
}

/**
 * Every container in `s`'s ancestor chain, innermost first, capped.
 *
 * The cap is a cycle/pathology backstop, not a design limit — containment
 * is a tree, but a corrupted graph must not hang the command layer.
 */
const CONTAINMENT_WALK_CAP = 16;

function ancestorsOf(s: Stuff): Stuff[] {
  const out: Stuff[] = [];
  let cursor: Stuff | null = MixinApi.isContainable(s)
    ? (s as Stuff & Containable).getContainer()
    : null;
  let depth = CONTAINMENT_WALK_CAP;
  while (cursor !== null && depth-- > 0) {
    out.push(cursor);
    cursor = MixinApi.isContainable(cursor)
      ? (cursor as Stuff & Containable).getContainer()
      : null;
  }
  return out;
}

/** `s` plus everything nested inside it, at any depth, capped. */
function selfAndDescendants(s: Stuff, depth = CONTAINMENT_WALK_CAP): Stuff[] {
  const out: Stuff[] = [s];
  if (depth <= 0 || !MixinApi.isContainer(s)) return out;
  for (const child of (s as Stuff & Container).getContents()) {
    out.push(...selfAndDescendants(child, depth - 1));
  }
  return out;
}

/**
 * The rooms whose occupants count as `s`'s peers: its own container, plus
 * every room one exit away.
 *
 * Adjacency is one hop and **passable exits only** — a closed door is a
 * closed door, and a verb that lit up through it would be claiming a
 * reach the world does not have. Cross-room verb affordance is a
 * deliberately small extension: it says "you can see who is next door
 * well enough to address them", not that distance has stopped existing.
 */
function peerScopesOf(container: Stuff): Stuff[] {
  const out: Stuff[] = [container];
  if (!MixinApi.isExitable(container)) return out;
  for (const exit of container.getExits().values()) {
    // A closed door is a closed door, and so is a blocked exit — a verb
    // lighting up through one would claim a reach the world does not
    // have. The DOOR is a separate object hanging off the exit, not the
    // exit itself; asking `isSealable(exit)` looked right and would
    // never have fired.
    if (exit.isBlocked()) continue;
    // ...and so is glass: a verb does not reach through a window.
    const boundary = exit.getBoundary();
    if (boundary !== null && (!boundary.isOpen() || !boundary.passesBodiesWhenOpen())) continue;
    // ⚠ `getDestination()` THROWS when the target zone is not faulted
    // in yet. Redistributing affordances must never force world-loading
    // — a containment delta is a hot path and an unloaded room simply is
    // not an adjacent peer scope until something else pulls it in.
    let dest: Stuff | null = null;
    try {
      dest = exit.getDestination();
    } catch {
      continue;
    }
    if (dest !== null && !out.includes(dest)) out.push(dest);
  }
  return out;
}

/**
 * Redistribute command affordances after `item` moved from `from` to `to`.
 *
 * **The buckets name WHO RECEIVES, from the declaring object's point of
 * view**, and they are directional:
 *
 * | Bucket | Receiver |
 * |---|---|
 * | `self` | the object itself |
 * | `inventory` | everything nested **inside** it, at any depth |
 * | `environment` | its container **chain**, outward, at any depth |
 * | `peers` | its siblings, and one passable exit away |
 *
 * ⚠ **`inventory` and `environment` are RECURSIVE, and that is the
 * point.** Verb availability used to be direct-containment-scoped while
 * MQL targeting is arbitrarily-nested — so a rock inside a bag inside
 * your pack could be *named* by a command whose verb the rock had never
 * lit up. It worked anyway, by accident, because the bag was also
 * Tangible and afforded the same verb itself. The moment a verb came
 * from a rarer mixin the accident would have stopped covering for it.
 * Reach now matches what the parser can address.
 */
function applyContainmentDeltaImpl(
  item: Stuff,
  from: (Stuff & Container) | null,
  to: (Stuff & Container) | null
): void {
  const moved = selfAndDescendants(item);

  // ── Source side: every stack that carried anything in the moved
  // subtree drops it. Popping by source is idempotent, so popping a
  // source that was never pushed is free.
  if (from) {
    const oldScopes = [from, ...ancestorsOf(from), ...peerScopesOf(from)];
    for (const scope of oldScopes) {
      for (const holder of selfAndDescendants(scope)) {
        if (!MixinApi.isCommandGiver(holder)) continue;
        for (const m of moved) {
          (holder as Stuff & CommandGiver).popCommandSource(m);
        }
      }
    }
    // And the moved subtree drops whatever the old surroundings gave it.
    for (const m of moved) {
      if (!MixinApi.isCommandGiver(m)) continue;
      (m as Stuff & CommandGiver).resetCommandSources('self-moved');
    }
  }

  if (!to) return;

  const ancestors = [to, ...ancestorsOf(to)];

  // ── `environment`: the moved subtree grants OUTWARD, to every
  // container above it. This is what makes a rock in a bag in your pack
  // still hand you `throw`.
  //
  // ⚠⚠ Every container above **that item** — `ancestorsOf(m)` — not the
  // destination's chain. The two differ exactly for what the mover is
  // CARRYING, and the difference was a serious bug: a move first calls
  // `resetCommandSources`, which drops every `environment` and `peers`
  // entry, and the re-push then reached only the destination and above.
  // So a mover lost the verbs its OWN inventory confers, and did not get
  // them back until something in its pack moved again.
  //
  // ⭐ In play that meant: pick up your whetstone and `sharpen` works;
  // walk one room and it is gone. A live drive found it as every trade
  // hand's `wallet use house` failing with `unknown-verb` — the consigns
  // beat teleports to the counter and THEN tries to trade as the house,
  // so the house card in its pocket had just been forgotten. Thirty
  // failures in one boot, every hand, after all ten cards were dealt.
  //
  // For the moved root `ancestorsOf(m)` IS `[to, ...ancestorsOf(to)]`,
  // so this is a strict generalisation, not a change of rule.
  // ⚠ Computed as "holders INSIDE the moved subtree, then the shared
  // destination chain" rather than a fresh `ancestorsOf(m)` per item.
  // They give the same answer, but `ancestorsOf` walks containment
  // through PROXIED `getContainer()` calls, and each of those pays the
  // call-security gate (which captures a JS stack). When a hand moves
  // carrying two hundred goods, `moved` is two hundred and one items —
  // so the naive form re-walked the whole chain two hundred times. The
  // in-subtree part is one or two hops for a flat inventory.
  const movedIds = new Set(moved.map((m) => m.stuffId));
  const receiversFor = (m: Stuff): Stuff[] => {
    const inner: Stuff[] = [];
    let cur = MixinApi.isContainable(m) ? m.getContainer() : null;
    let hops = 0;
    while (cur && movedIds.has(cur.stuffId) && hops < CONTAINMENT_WALK_CAP) {
      inner.push(cur);
      cur = MixinApi.isContainable(cur) ? cur.getContainer() : null;
      hops += 1;
    }
    return [...inner, ...ancestors];
  };
  for (const m of moved) {
    const defs = collectBucketDefs(m.constructor, 'environment');
    if (defs.length === 0) continue;
    for (const anc of receiversFor(m)) {
      if (!MixinApi.isCommandGiver(anc)) continue;
      (anc as Stuff & CommandGiver).pushCommandSource(m, 'environment', defs);
    }
  }

  // ── INSIDE the moved subtree: what its own containers and neighbors
  // gave each other. The reset above dropped every `peers` entry and the
  // destination walks below never see a container that moved WITH you —
  // so a canoe launched with you in it took her killick's `anchor` away
  // from you while you sat beside it (river C22, the browser walk).
  for (const m of moved) {
    if (!MixinApi.isCommandGiver(m)) continue;
    const inner = receiversFor(m).filter((c) => movedIds.has(c.stuffId));
    for (const anc of inner) {
      const defs = collectBucketDefs(anc.constructor, 'inventory');
      if (defs.length > 0) (m as Stuff & CommandGiver).pushCommandSource(anc, 'inventory', defs);
    }
    const parent = inner[0];
    if (!parent || !MixinApi.isContainer(parent)) continue;
    for (const sibling of (parent as Stuff & Container).getContents()) {
      if (sibling.stuffId === m.stuffId) continue;
      const theirs = collectBucketDefs(sibling.constructor, 'peers');
      if (theirs.length > 0) (m as Stuff & CommandGiver).pushCommandSource(sibling, 'peers', theirs);
    }
  }

  // ── `inventory`: every container above grants INWARD, to the whole
  // moved subtree. A pack that affords `rummage` affords it to what it
  // swallowed, however deep.
  for (const anc of ancestors) {
    const defs = collectBucketDefs(anc.constructor, 'inventory');
    if (defs.length === 0) continue;
    for (const m of moved) {
      if (!MixinApi.isCommandGiver(m)) continue;
      (m as Stuff & CommandGiver).pushCommandSource(anc, 'inventory', defs);
    }
  }

  // ── `peers`: sideways, both directions, across the peer scopes.
  //
  // Ungated by CommandGiver on the CONTRIBUTOR side: a job board is not a
  // command giver and still posts its verb to everyone in the room. Only
  // the RECEIVER has to be able to hold a command.
  //
  // ⭐ **One level into an OPEN container standing in the room, both
  // ways** — the reach the `peers` SCOPE already offers (`scope-walk.ts`:
  // the glass rack's coupes, a crate's limes) and this walk did not,
  // so a carp in a bowl on the floor could be NAMED by `name carp` and
  // afforded nothing to name it with: every pet verb is a `peers`
  // contribution of the animal, and the animal's only siblings were
  // the crumbs beside it. Reach matches what the parser can address
  // (the rule this function already states for `inventory` and
  // `environment`). Found by the fishing drive.
  const scopes = peerScopesOf(to);
  // The rooms the movers actually stand in (the open container's room too).
  const local: Stuff[] = [to];
  if (
    MixinApi.isOpenContainer(to) &&
    !MixinApi.isForSale(to) &&
    MixinApi.isContainable(to) &&
    to.getContainer() !== null
  ) {
    local.push(to.getContainer()!);
    for (const s of peerScopesOf(to.getContainer()!)) if (!scopes.includes(s)) scopes.push(s);
  }
  for (const scope of scopes) {
    if (!MixinApi.isContainer(scope)) continue;
    /*
     * ⭐ Next door, only someone you can ADDRESS (the which audit,
     * 2026-11-23). `peerScopesOf` says why a room one exit away counts at
     * all — *you can see who is next door well enough to address them* —
     * and `which` showed the rest leaking through: the plaza offered the
     * shop counter's `buy` and the hearth's `stoke` from the next room. So
     * across an exit only an agent contributes, either way round.
     */
    const remote = !local.includes(scope);
    const siblings: Stuff[] = [];
    for (const direct of (scope as Stuff & Container).getContents()) {
      siblings.push(direct);
      // ⚠ Not into a seller's stock (the which drive): goods on a counter are
      // the house's until bought, and offered nothing to anyone.
      if (MixinApi.isOpenContainer(direct) && !moved.includes(direct) && !MixinApi.isForSale(direct)) {
        for (const inner of direct.getContents()) siblings.push(inner);
      }
    }
    // ⭐ What hangs in the room you stand in, too (the thing-rows walk): a
    // fixture is not in `getContents()`, so a lantern on its hook afforded
    // nothing — and once a lantern burns out (G2) the dive shop's could not
    // be lit again, `light lantern` answering *I don't understand*, where
    // the parser could name it all along. Not across an exit: a lamp next
    // door is not an agent.
    //
    // ⚠ Only a fixture somebody OPERATES — never the room's own fabric
    // (`isFixedInPlace`): every room's minted floor is a Bulkable and a pipe
    // run an assembly, and through this walk they offered `fill`, `pour`,
    // `drink`, `repair` … in every room in the realm, to a hand holding
    // nothing those verbs could use. See {@link offersPeers}.
    if (!remote && MixinApi.isAdornable(scope)) {
      for (const fixture of scope.getFixtures()) {
        if (offersPeers(fixture)) siblings.push(fixture);
      }
    }
    for (const sibling of siblings) {
      if (moved.includes(sibling)) continue;

      const theirs = remote && !sibling.isAgent() ? [] : collectBucketDefs(sibling.constructor, 'peers');
      if (theirs.length > 0) {
        for (const m of moved) {
          if (!MixinApi.isCommandGiver(m)) continue;
          (m as Stuff & CommandGiver).pushCommandSource(sibling, 'peers', theirs);
        }
      }
      if (!MixinApi.isCommandGiver(sibling)) continue;
      for (const m of moved) {
        if (remote && !m.isAgent()) continue;
        if (!offersPeers(m)) continue;
        const mine = collectBucketDefs(m.constructor, 'peers');
        if (mine.length === 0) continue;
        (sibling as Stuff & CommandGiver).pushCommandSource(m, 'peers', mine);
      }
    }
  }
}

/**
 * Does `s` offer its `peers` verbs sideways? Everything does except a
 * HUNG fixture that is fixed in place — the room's own fabric (its floor,
 * a pipe run), as against a lantern or a sconce somebody hung and lights.
 * A fixture reaches its room's people only through the fixture arm of the
 * peers walk (it is not in `getContents()`), and fabric is not something
 * a person operates.
 */
function offersPeers(s: Stuff): boolean {
  if (!MixinApi.isAdornment(s) || s.getAdornedTo() === null) return true;
  return !(MixinApi.isContainable(s) && s.isFixedInPlace());
}

function applyShadowDeltaImpl(
  host: Stuff,
  shadow: Stuff,
  op: 'attach' | 'detach'
): void {
  const push = (
    cg: Stuff & CommandGiver,
    bucket: Bucket,
    defs: CommandDefinition[]
  ): void => {
    if (defs.length === 0) return;
    cg.pushCommandSource(shadow, bucket, defs);
  };

  if (op === 'attach') {
    if (MixinApi.isCommandGiver(host)) {
      push(
        host as Stuff & CommandGiver,
        'self',
        collectBucketDefs(shadow.constructor, 'self')
      );
    }
    // A shadow rides its host, so it distributes exactly as the host
    // would: outward along the container chain, inward to the host's
    // contents, sideways to peers. Same directional model as the
    // containment path — a shadow must not have a different reach from
    // the thing it is shadowing.
    const envDefs = collectBucketDefs(shadow.constructor, 'environment');
    for (const anc of ancestorsOf(host)) {
      if (!MixinApi.isCommandGiver(anc)) continue;
      push(anc as Stuff & CommandGiver, 'environment', envDefs);
    }

    const invDefs = collectBucketDefs(shadow.constructor, 'inventory');
    if (invDefs.length > 0 && MixinApi.isContainer(host)) {
      for (const inner of selfAndDescendants(host)) {
        if (inner === host || !MixinApi.isCommandGiver(inner)) continue;
        push(inner as Stuff & CommandGiver, 'inventory', invDefs);
      }
    }

    if (!MixinApi.isContainable(host)) return;
    const container = (host as Stuff & Containable).getContainer();
    if (!container) return;
    const peerDefs = collectBucketDefs(shadow.constructor, 'peers');
    if (peerDefs.length === 0) return;
    for (const scope of peerScopesOf(container)) {
      if (!MixinApi.isContainer(scope)) continue;
      // Next door, only someone you can address (as the containment path).
      if (scope !== container && !host.isAgent()) continue;
      for (const sibling of (scope as Stuff & Container).getContents()) {
        if ((sibling as Stuff) === host) continue;
        if (!MixinApi.isCommandGiver(sibling)) continue;
        push(sibling as Stuff & CommandGiver, 'peers', peerDefs);
      }
    }
    return;
  }

  // detach: pop the shadow from every reachable giver.
  if (MixinApi.isCommandGiver(host)) {
    (host as Stuff & CommandGiver).popCommandSource(shadow);
  }
  if (!MixinApi.isContainable(host)) return;
  const container = (host as Stuff & Containable).getContainer();
  if (!container) return;
  if (MixinApi.isCommandGiver(container)) {
    (container as Stuff & CommandGiver).popCommandSource(shadow);
  }
  for (const sibling of container.getContents()) {
    if ((sibling as Stuff) === host) continue;
    if (!MixinApi.isCommandGiver(sibling)) continue;
    (sibling as Stuff & CommandGiver).popCommandSource(shadow);
  }
}

/**
 * ⭐⭐ **An app's verbs sit on its person's command line once** (the Exchange
 * build). Every app is hosted by a person (their line, `HasLineMixin`): an
 * app hosted pushes its `self` verbs onto that person's stack, with the APP
 * as the source; unhosted, they are popped.
 * Nothing is lent through a device — a carrier hosts nothing. Whether a verb
 * RUNS (does a carrier show the line, are the works up, is the license good)
 * is asked at the match (`HasLineMixin.appRefusal`), never here.
 */
function applyHostedAppDeltaImpl(
  host: Stuff,
  update: Stuff,
  op: 'host' | 'unhost'
): void {
  if (!MixinApi.isAetherHost(host) || !MixinApi.isCommandGiver(host)) return;
  const cg = host as Stuff & CommandGiver;
  if (op === 'host') {
    // Keep `'self'` at index 0 — seed the giver's own self entry
    // before layering the update's contributions on top.
    cg._ensureSelfEntry();
    const defs = collectBucketDefs(update.constructor, 'self');
    if (defs.length > 0) cg.pushCommandSource(update, 'self', defs);
    return;
  }
  cg.popCommandSource(update);
}

function collectHostedAppDefsImpl(
  giver: Stuff
): Array<{ source: Stuff; defs: CommandDefinition[] }> {
  // A person's apps are on their line (the Exchange build).
  if (!MixinApi.isAetherHost(giver)) return [];
  const host = giver;
  const out: Array<{ source: Stuff; defs: CommandDefinition[] }> = [];
  for (const u of host.getHostedApps()) {
    const defs = collectBucketDefs(u.constructor, 'self');
    if (defs.length > 0) out.push({ source: u, defs });
  }
  return out;
}

/** Path resolver for validator specs. See `CommandApi.resolveValidator`. */
function resolveValidatorSpec(spec: string, fromYaml: string): string {
  if (spec.startsWith('/')) {
    return resolvePath(MUD_ROOT, spec.slice(1) + '.ts');
  }
  if (spec.startsWith('./') || spec.startsWith('../')) {
    if (!isAbsolute(fromYaml)) {
      throw new Error(
        `relative validator spec '${spec}' requires an absolute YAML path (got '${fromYaml}')`
      );
    }
    return resolvePath(dirname(fromYaml), spec + '.ts');
  }
  throw new Error(
    `validator spec '${spec}' must start with '/' (mud-rooted absolute) or './' / '../' (relative to YAML)`
  );
}

function runValidators(
  validators: FieldValidator[] | undefined,
  value: unknown,
  fname: string,
  context: CommandContext,
  preloads?: ValidatorPreloads,
): string | undefined {
  if (!validators) return undefined;
  for (const v of validators) {
    const err = v(
      value,
      fname,
      context,
      preloads?.get(v as (...args: never[]) => unknown) as never,
    );
    if (err) return err;
  }
  return undefined;
}

/**
 * Map a Stuff to the pronoun-memory slot it routes to. Used by the
 * dispatcher's post-resolve update so `look bob` (a he/him NPC)
 * lands `bob` in the `him` slot, not the generic `it`. Stuff
 * without `GenderedMixin` defaults to `it`.
 */
function slotForGenderRouting(stuff: Stuff): GenderedSlot {
  if (!MixinApi.isGendered(stuff)) return 'it';
  switch (stuff.getPronouns()) {
    case Pronouns.He:
      return 'him';
    case Pronouns.She:
      return 'her';
    case Pronouns.They:
      return 'them';
    case Pronouns.It:
      return 'it';
  }
}


/**
 * Drill-additive focus update. Three modes:
 *
 *   - `extend` (default for inspection verbs): append the input
 *     fragment to the current focus with `:` as the separator. When
 *     the resolved (Stuff, via) is "deeper than" the current focus's
 *     resolved (Stuff, via) — same Stuff, current via.detailPath is
 *     a prefix of the new — append only the new via tail to avoid
 *     double-counting (`look bookcase` → `here:bookcase`, then
 *     `look book` → `here:bookcase:book`, not `here:bookcase:bookcase:book`).
 *     When the resolved (Stuff, via) is exactly the current one,
 *     focus is unchanged (re-resolving the same target).
 *
 *   - `replace`: set focus to the post-desugar input fragment
 *     wholesale.
 *
 *   - `none`: caller filters this case out before calling here.
 *
 * Pronoun carve-out: when raw is itself a dynamic pronoun
 * (`it`/`him`/`her`/`them`/`$$`), substitute the stored fragment
 * from pronoun memory so the focus chain tracks the actual referent
 * rather than the unstable pronoun string. Applies to both extend
 * and replace modes.
 */
function updatePlayerFocus(
  giver: Stuff & CommandGiver & Focused,
  raw: string,
  stuff: Stuff,
  via: MqlMatchVia | undefined,
  mode: 'extend' | 'replace',
  wasAmbiguous: boolean
): void {
  /*
   * ⭐⭐ **A disambiguated pick anchors on the THING, never on the word
   * that was ambiguous.**
   *
   * The focus is an MQL fragment, and `$focus` re-RESOLVES it on every
   * later command that defaults to it (`look` declares
   * `default: "$focus"`). So storing the player's typed keyword after a
   * disambiguation stores the ambiguity: at a counter holding eleven
   * gins, `look gin` asked "which target?", the player picked one, and
   * focus became `gin` — whereupon the next bare `look` re-resolved
   * eleven gins and asked again, forever. A live drive walked into it
   * and could not walk out: every command after the first pick was
   * another prompt, and a command sent while a prompt is open produces
   * no response at all, so the session simply went silent.
   *
   * `#<stuffId>` is a viewer-free MQL seed that resolves to exactly the
   * Stuff that was picked, and it chains (`#abc:label`) exactly as a
   * keyword fragment does, so drilling still works.
   *
   * Only when the raw WAS ambiguous. An unambiguous `look lantern`
   * keeps `lantern` as its fragment — that is what the player said, it
   * still means one thing, and it is what `focus` shows them.
   */
  const fragment = wasAmbiguous
    ? `#${stuff.stuffId}`
    : resolvePronounFragment(giver, raw) ?? raw;

  if (mode === 'replace') {
    giver.setFocus(fragment);
    return;
  }

  // Extend mode.
  const currentFocus = giver.getFocus();
  const currentMany = MqlApi.resolveMany(currentFocus, {
    commandGiver: giver,
    scope: currentFocus,
  });
  if (currentMany.stuff.length > 1) {
    // Current focus resolves to multiple Stuffs — an ambiguous
    // fragment, often left over from a disambiguation prompt
    // (`look brass` → multi-match → PromptApi.mqlObject pick →
    // focus extended with raw fragment 'brass'). The same-stuff
    // short-circuit below assumes a single-anchor focus the
    // player is drilling into; that premise doesn't hold here,
    // and worse, resolveOne picks the top match nondeterministically
    // relative to the player's intent, so a follow-up `look <X>`
    // where X happens to match the top-scored brass-match would
    // silently no-op. Replace focus to escape the multi-anchor
    // state.
    giver.setFocus(fragment);
    return;
  }
  const currentAnchor = MqlApi.resolveOne(currentFocus, {
    commandGiver: giver,
    scope: currentFocus,
  });
  const sameStuff =
    currentAnchor.stuff && currentAnchor.stuff.stuffId === stuff.stuffId;
  if (sameStuff) {
    const oldPath = currentAnchor.via?.detailPath ?? [];
    const newPath = via?.detailPath ?? [];
    if (ArrayApi.equal(oldPath, newPath)) {
      // Re-resolved the same target — leave focus alone.
      return;
    }
    if (ArrayApi.isPrefix(oldPath, newPath)) {
      // Compaction: same anchor, deeper via — append only the new
      // tail segments. Joining with `:` matches the new chain
      // separator.
      const tail = newPath.slice(oldPath.length).join(':');
      giver.setFocus(currentFocus + ':' + tail);
      return;
    }
  }

  // Target is a different Stuff than the current focus anchor, AND
  // doesn't carry a `via.detailPath` that would compose meaningfully
  // through the chain operator. The MQL chain step `:keyword` only
  // walks into the prior match's keywords + detail tree — it doesn't
  // re-enter the here-neighborhood for adornments / peers / etc. So
  // a fragment like `here:rose` (rose is a peer) or `here:door` (door
  // is an adornment on the location) parses fine but resolves to
  // nothing — the `:rose` step looks for "rose" on the location's
  // own keywords/details, not in the room's contents or fixtures.
  //
  // Replacing focus with the new fragment alone lets the substrate's
  // `$focus` expansion succeed via the reachable scope (which DOES
  // walk peers + here + inventory), so subscriptions like `me.focus`
  // pick up the new target. The prior chain was structurally
  // descriptive but broken-by-construction; replacing is the
  // honest move.
  giver.setFocus(fragment);
}

/**
 * If `raw` is a dynamic pronoun (`it`, `him`, `her`, `them`, `$$`),
 * return the original fragment from pronoun memory — `null`
 * otherwise (or when the slot is empty). Lookups are
 * case-insensitive on the trimmed input.
 */
function resolvePronounFragment(
  focused: Stuff & Focused,
  raw: string
): string | null {
  const s = raw.trim().toLowerCase();
  let slot: 'it' | 'him' | 'her' | 'them' | 'last' | null = null;
  if (s === 'it') slot = 'it';
  else if (s === 'him') slot = 'him';
  else if (s === 'her') slot = 'her';
  else if (s === 'them') slot = 'them';
  else if (s === '$$') slot = 'last';
  if (slot === null) return null;
  return focused.getPronounMemory().readFragment(slot);
}

/**
 * The compiled `cmd/command.schema.json` validator, loaded lazily so the
 * cost lands on the first spec parsed rather than at module import.
 *
 * `allErrors: true` — unlike the per-field struct validator above, this
 * one reports the whole trail, because its audience is an author who
 * just mistyped a command spec and wants every complaint at once.
 *
 * It lives here rather than in `CommandDefinition` because `ajv` sits
 * outside `src/mud/` (docs/architecture.md § The import boundary); the
 * value object calls `CommandApi.validateCommandView` instead.
 */
let _specValidate: ValidateFunction | null = null;

function commandSpecValidator(): ValidateFunction {
  if (_specValidate) return _specValidate;
  const schema = SourceTreeApi.readJsonResource<object>(
    import.meta.url,
    '../../../lib/command/command.schema.json',
  );
  _specValidate = new Ajv({ allErrors: true, strict: false }).compile(schema);
  return _specValidate;
}

/** Why `view` does not conform to the command schema, or null. */
function commandViewTrail(view: unknown): string | null {
  const validate = commandSpecValidator();
  if (!validate(view)) {
    return (validate.errors ?? [])
      .map((e) => `  ${e.instancePath || '/'} ${e.message ?? ''}`)
      .join('\n');
  }
  /*
   * ⭐ `opens_card` resolves against the CATALOGUE, not against the
   * schema.
   *
   * JSON Schema could carry the enum, but then the vocabulary would
   * live in two places and the copy in the schema would drift the
   * first time a card is added. Checking the real `CARD_IDS` here
   * means a typo fails at BOOT — the same posture as the lint family —
   * rather than at first invocation, where it would look like the card
   * silently not opening.
   */
  const raw = (view as { opens_card?: unknown }).opens_card;
  const declared =
    raw === undefined ? [] : Array.isArray(raw) ? raw : [raw];
  for (const id of declared) {
    if (
      typeof id !== 'string' ||
      !(CARD_IDS as readonly string[]).includes(id)
    ) {
      return (
        `  /opens_card '${String(id)}' is not a card ` +
        `(known: ${CARD_IDS.join(', ')})`
      );
    }
  }
  return null;
}

/** Reload one view from the store (dropping it from the cache first). */
async function reloadView(docPath: string): Promise<boolean> {
  const key = viewKeyOf(docPath);
  commands.delete(key);
  if (!storeAvailable()) return false;
  const doc = await DocumentApi.read(docPath);
  if (!doc || doc.getKind() !== 'command-view') return false;
  const cmd = CommandDefinition.fromView(doc.getData(), join(MUD_ROOT, key));
  // ⛔ A CMS reload cannot sneak a test-world verb into a played world.
  if (!admitsView(cmd)) return false;
  await resolveCommandValidators(cmd);
  validateCommandEffects(cmd);
  commands.set(key, cmd);
  return true;
}
