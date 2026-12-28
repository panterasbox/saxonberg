// PromptLogic — the hot-reloadable logic singleton behind PromptApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { SecurityApi } from '../../../api/security';
import type {
  ChoicePromptNote,
  ConfirmPromptNote,
  TextPromptNote,
  ComposePromptNote,
  MqlObjectPromptNote,
  MqlManyPromptNote,
  PromptChoice,
  PromptDismissedNote,
  PromptEnvelope,
  PromptRefreshNote,
} from '@saxonberg/types';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type Interactive from '../Interactive';
import type { Sensor } from '../../../lib/message/Sensor';
import type { CommandContext } from '../../../api/command';
import { MessageApi } from '../../../api/message';
import { CardApi } from '../../../api/card';
import { ExecutionContextApi } from '../../../api/execution-context';
import { MixinApi } from '../../../api/mixin';
import { StuffApi } from '../../../api/stuff';
import { ProseApi } from '../../../api/prose';
import { ScheduleApi } from '../../../api/schedule';
import {
  PromptCancelledError,
  buildPromptContext,
  type PromptValidator,
  type PromptOpts,
  type ChoicePromptOpts,
  type TextPromptOpts,
  type ComposePromptOpts,
  type MqlManyPromptOpts,
} from '../../../api/prompt';

const PromptApiCallers = SecurityPolicies.FromModule('/api/prompt#PromptApi'
);
/** The Interactive prompt surface (Phase E) calls in as the proxied instance. */
const PromptCallers = SecurityPolicies.AnyOf(
  PromptApiCallers,
  SecurityPolicies.FromModule('/platform/idea/Interactive'),
);

/**
 * Default `prompt.format` Liquid template. Returns `here>` or `the brass
 * kettle>` after rendering. Mirrored on `EnvironmentMixin.settings` so
 * the schema validator sees the same default.
 */
const DEFAULT_PROMPT_FORMAT = '{{ focus }}>';

/** Local note alias to keep the buildNote signatures compact. */
type Note =
  | ChoicePromptNote
  | ConfirmPromptNote
  | TextPromptNote
  | ComposePromptNote
  | MqlObjectPromptNote
  | MqlManyPromptNote;

/**
 * Per-prompt resolver record. The `kind` discriminator drives the
 * wire-response decode in `handleResponse`. `cancelled` is the
 * race-safety flag: a late validator result on an already-cancelled
 * record short-circuits before calling `resolve`.
 */
interface ResolverRecord {
  promptId: string;
  interactive: Interactive;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  resolve: (value: any) => void;
  reject: (err: Error) => void;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  validate?: PromptValidator<any>;
  kind: 'choice' | 'confirm' | 'text' | 'compose' | 'mqlObject' | 'mqlMany';
  // mqlMany-only:
  min?: number;
  max?: number;
  cancelled: boolean;
}

/* ─────────────────────────── Module state ─────────────────────────── */
// The per-Interactive prompt registry. Module-level (not instance
// fields) so it survives the logic singleton's dest/recreate — mirrors
// the SoulLogic catalogue-ref pattern. Was `PromptApi.#resolvers` /
// `#byInteractive`.

/** promptId → ResolverRecord */
const resolvers = new Map<string, ResolverRecord>();
/** Interactive → Set<promptId>. O(N) cancelAll. */
const byInteractive = new Map<Interactive, Set<string>>();

/* ─────────────────────────── Internals ─────────────────────────── */

/**
 * Push lifecycle shared by every Tier 1 method. Generates a `promptId`,
 * stores a resolver record, ships the body `MessageFrame` (if
 * `opts.body` is set), and pushes the `PromptEnvelope`.
 */
function push<T>(
  interactive: Interactive,
  kind: ResolverRecord['kind'],
  buildNote: () => Note,
  opts?: PromptOpts<T>,
  extras?: { min?: number; max?: number }
): Promise<T> {
  const holder = requireViewer(interactive);
  const promptId = SecurityApi.uuid();

  return new Promise<T>((resolve, reject) => {
    const record: ResolverRecord = {
      promptId,
      interactive,
      resolve: resolve as (v: unknown) => void,
      reject,
      validate: opts?.validate as PromptValidator<unknown> | undefined,
      kind,
      cancelled: false,
      ...(extras?.min !== undefined ? { min: extras.min } : {}),
      ...(extras?.max !== undefined ? { max: extras.max } : {}),
    };
    resolvers.set(promptId, record);
    let bucket = byInteractive.get(interactive);
    if (!bucket) {
      bucket = new Set();
      byInteractive.set(interactive, bucket);
    }
    bucket.add(promptId);
    if (opts?.lapsesInMs !== undefined) {
      ScheduleApi.schedule(opts.lapsesInMs, () => {
        const standing = resolvers.get(promptId);
        if (standing) cancelOne(standing, 'cancelled');
      });
    }

    // Body MessageFrame — correlated by promptId so the client can
    // associate the long-form terminal prose with the prompt envelope.
    if (opts?.body !== undefined) {
      MessageApi.scene(holder)
        .topic('shell.prompt')
        .toSelf(opts.body, { promptId })
        .send();
    }

    const note = buildNote();
    const template: Omit<PromptEnvelope, 'frameId'> = {
      type: 'prompt',
      promptId,
      // ⭐⭐ **A prompt remembers who asked.** Every prompt is pushed
      // from inside a running command, so the verb, its description and
      // when it started waiting are facts the server already has. They
      // are what let the WAITING strip say what is waiting, and what
      // let cancel NAME the command it kills — cancelling rejects the
      // awaiting command, so a button reading only "cancel" is a lie
      // about what it does.
      outcome: { notes: [{ ...note, ...currentAsker(holder) }] },
      // ⭐ …and which BAR asked (client-surface D6, #97): the prompt is
      // that terminal's, not every bar's. Absent → the primary takes it.
      ...askingBar(holder),
    };
    holder.onEnvelope(template);

    /*
     * ⭐⭐ **The card that says a question is still waiting.**
     *
     * It opens **pinned**, which is the whole of the guarantee the
     * retired `unanswered` hold used to carry: the relevance window can
     * never reach a pinned card, so nothing still actionable ever ages
     * out, and `notifyPromptSettled` below is the only thing that ends
     * it — with the reason `answered`.
     *
     * ⚠⚠ **This call is the one that was missing.** The catalogue
     * declared a `prompt` row, the settle path was written, and
     * `card-prompt.test.ts` exercised the whole lifetime — through
     * `CardApi.push`, which **no production code called**. The suite
     * was green over a card that could never be born. Found by driving:
     * `wiki create` opened the prompt strip and the feed stayed empty.
     *
     * ⚠ The BODY is not on the card. The client already holds one
     * prompt model (the prompt queue); the card joins it by `promptId`,
     * so there is one prompt model and the feed reads it.
     */
    /*
     * ⚠ **One card per QUESTION, so the key carries the `promptId`.**
     * Keyed on the bare catalogue command, a second prompt arriving
     * while the first still waited would TOUCH the first card and
     * silently retarget it at the newer question — one card answering
     * for two, and the older one with nothing left pointing at it.
     */
    interactive.pushCard('prompt', {
      promptId,
      key: `prompt ${promptId}`,
    });
  });
}

/**
 * ⭐ Whether `interactive` may answer (or cancel) `record` (#359): the
 * socket that asked, or another socket of the SAME person — a question is
 * shown on every connection a person has (the envelope goes to the
 * holder), so an answer from any of them is that person's. Dropping one
 * silently left the asking command waiting forever. Another person's
 * socket is still refused.
 */
function answerableFrom(record: ResolverRecord, interactive: Interactive): boolean {
  if (record.interactive === interactive) return true;
  const asker = record.interactive.getHolder();
  return asker !== null && asker !== undefined && asker === interactive.getHolder();
}

/**
 * The innermost running command, when it is `holder`'s own. ⭐ A question put to
 * somebody by ANOTHER person's command (`offer`) is none of theirs: marked with the
 * offerer's bar it was shown in no bar at all, and the words the offerer typed are
 * not theirs to read.
 */
function ownCommand(holder: Stuff): CommandContext | undefined {
  const stack = ExecutionContextApi.getCommandStack();
  const context = stack[stack.length - 1]?.context;
  return context?.commandGiver.stuffId === holder.stuffId ? context : undefined;
}

/**
 * The command this prompt is being pushed from, if any.
 *
 * ⚠ The INNERMOST command frame, not the outermost: a verb that
 * dispatches another verb which then asks a question has the inner one
 * blocked on the answer, and naming the outer one would tell the player
 * the wrong thing dies when they cancel.
 *
 * ⚠ Every field is optional and absent means absent. A prompt pushed
 * outside a command frame has no honest answer here, and the client
 * hatches rather than inventing one.
 */
function currentAsker(holder: Stuff): {
  askedBy?: string;
  askedByDescription?: string;
  askedById?: string;
  askedAt: number;
} {
  const ctx = ownCommand(holder);
  if (!ctx) return { askedAt: Date.now() };
  const text = ctx.commandText?.trim();
  const description = ctx.command?.description;
  return {
    ...(text ? { askedBy: text } : {}),
    ...(description ? { askedByDescription: description } : {}),
    // Its dispatch-response carries the same id (forums D20).
    ...(ctx.commandId ? { askedById: ctx.commandId } : {}),
    askedAt: Date.now(),
  };
}

/** The bar their own running command was typed into, if any. */
function askingBar(holder: Stuff): { barId?: string } {
  const barId = ownCommand(holder)?.barId;
  return barId ? { barId } : {};
}

/**
 * Resolve the Interactive's holder + assert it's a Sensor (so
 * `MessageApi.sendEnvelope` and the `shell.prompt` MessageFrame delivery
 * can address it).
 */
function requireViewer(interactive: Interactive): Stuff & Sensor {
  const holder = interactive.getHolder();
  if (!holder) {
    throw new Error(
      'PromptApi: Interactive has no holder; cannot push prompt'
    );
  }
  if (!MixinApi.isSensor(holder)) {
    throw new Error(
      'PromptApi: Interactive holder is not a Sensor; cannot push prompt'
    );
  }
  return holder as Stuff & Sensor;
}

/**
 * ⭐ The prompt's choice labels — **every button a player can act on.**
 *
 * ⚠ Two candidates a viewer cannot tell apart are two buttons a player
 * cannot choose between. The fishing build's live drive hit exactly
 * that: `look cane` in front of a shelf holding two cane rods offered
 * two buttons both reading *a cane rod*
 * ([presentation.md](../../../../../docs/subsystems/presentation.md)
 * § the six forms). So, in order:
 *
 *  1. the **`distinguishing`** form — the one presentation.md names for
 *     *"targeting, disambiguation"*, which adds the worn features that
 *     tell two people apart;
 *  2. where that STILL ties, an **ordinal**, because MQL already
 *     answers *"which of these identical things"* with one
 *     (`roses:[2]`), so the vocabulary is already the player's.
 *
 * Only a tie gets an ordinal, so the ordinary single-candidate render
 * is unchanged.
 *
 * ⚠ It is also **viewer-aware**, which the previous
 * `getPresentation()` was not: that answers *what does this Stuff call
 * ITSELF*, which is the wrong question for a prompt — a disguised
 * person was labelled by their real presentation rather than by what
 * the asker can actually see.
 */
function projectMatches(
  viewer: Stuff,
  matches: readonly Stuff[],
): Array<{ stuffId: string; displayName: string }> {
  const labels = matches.map((s) => s.describeFor(viewer, 'distinguishing'));
  const totals = new Map<string, number>();
  for (const label of labels) {
    totals.set(label, (totals.get(label) ?? 0) + 1);
  }
  const seen = new Map<string, number>();
  return matches.map((stuff, i) => {
    const label = labels[i]!;
    if ((totals.get(label) ?? 0) < 2) {
      return { stuffId: stuff.stuffId, displayName: label };
    }
    const nth = (seen.get(label) ?? 0) + 1;
    seen.set(label, nth);
    return { stuffId: stuff.stuffId, displayName: `${label} (${nth})` };
  });
}

/**
 * Run the validator (sync or async). `true` → dismiss + resolve; a
 * string → emit `prompt-validation-failed` and keep the prompt alive; a
 * throw → validation-failed with the error message. The post-await guard
 * short-circuits a late result on an already-cancelled record.
 */
async function runValidateAndResolve(
  record: ResolverRecord,
  typed: unknown
): Promise<void> {
  let result: true | string;
  try {
    result = await record.validate!(typed);
  } catch (err) {
    emitValidationFailed(
      record,
      err instanceof Error ? err.message : String(err)
    );
    return;
  }
  if (record.cancelled) return;
  if (result === true) {
    dismissAndResolve(record, typed);
  } else {
    emitValidationFailed(record, result);
  }
}

function dismissAndResolve(record: ResolverRecord, typed: unknown): void {
  cleanup(record);
  emitDismissed(record, 'answered');
  record.resolve(typed);
}

function cancelOne(
  record: ResolverRecord,
  reason: 'cancelled' | 'host-disconnected'
): void {
  record.cancelled = true;
  cleanup(record);
  emitDismissed(record, reason);
  record.reject(new PromptCancelledError(reason));
}

function cleanup(record: ResolverRecord): void {
  resolvers.delete(record.promptId);
  const bucket = byInteractive.get(record.interactive);
  if (bucket) {
    bucket.delete(record.promptId);
    if (bucket.size === 0) {
      byInteractive.delete(record.interactive);
    }
  }
  /*
   * ⚠⚠ **Wake any card held by this prompt.**
   *
   * `HOLD_WAKES_ON` declares `unanswered: { location: false }` — its
   * subject is a pending PROMPT, not a position, "and the prompt's own
   * resolution is what wakes it". That sentence described an intention
   * with no mechanism behind it: nothing poked the subscription
   * registry when a prompt settled, so a `hold: 'unanswered'` card was
   * **immortal**. The player answered, the card stayed, and nothing
   * about it looked broken.
   *
   * Found by driving it — the same way the `here` hold's missing wake
   * was found, and the reason `HOLD_WAKES_ON` exists at all: a row in
   * that table with no wake behind it is precisely what it is there to
   * make visible.
   *
   * One known producer poking one known consumer, so it is a method
   * call rather than an event — the `{ durableSubject }` poke's shape.
   *
   * ⚠ It now pokes the CARD substrate rather than the MQL one. The
   * guarantee is unchanged and its expression is simpler: a prompt card
   * opens PINNED, so the relevance window can never reach it, and this
   * settle is the only thing that ends it.
   */
  record.interactive.notifyPromptSettled(record.promptId);
}

function emitValidationFailed(record: ResolverRecord, message: string): void {
  const holder = record.interactive.getHolder();
  if (!holder || !MixinApi.isSensor(holder)) return;
  const template: Omit<PromptEnvelope, 'frameId'> = {
    type: 'prompt',
    promptId: record.promptId,
    outcome: { notes: [{ kind: 'prompt-validation-failed', message }] },
  };
  holder.onEnvelope(template);
}

function emitDismissed(
  record: ResolverRecord,
  reason: PromptDismissedNote['reason']
): void {
  const holder = record.interactive.getHolder();
  if (!holder || !MixinApi.isSensor(holder)) return;
  const template: Omit<PromptEnvelope, 'frameId'> = {
    type: 'prompt',
    promptId: record.promptId,
    outcome: { notes: [{ kind: 'prompt-dismissed', reason }] },
  };
  holder.onEnvelope(template);
}

/**
 * PromptLogic — the hot-reloadable logic singleton behind
 * {@link PromptApi}.
 *
 * Lives at `/platform/idea/api/prompt`; `PromptApi`'s public statics forward here
 * via `StuffApi.singletonSync`. The per-Interactive prompt registry is
 * module-level state (survives dest/recreate, mirrors SoulLogic); the
 * push lifecycle, validator run, and cleanup live in module-private free
 * functions — so there are no intra-singleton `this.x()` self-calls and
 * a plain `FromModule` gate suffices. Each public method carries the
 * gate per method.
 *
 * @internal
 */
@Unshadowable
export class PromptLogic extends ApiLogic {
  /** See {@link Interactive.promptChoice}. */
  @CallSecurity(PromptCallers)
  public choice<T extends string = string>(
    interactive: Interactive,
    label: string,
    choices: PromptChoice[],
    opts?: ChoicePromptOpts<T>
  ): Promise<T> {
    const foreground = opts?.foreground ?? true;
    return push<T>(
      interactive,
      'choice',
      (): ChoicePromptNote => ({
        kind: 'prompt-choice',
        label,
        choices,
        foreground,
        ...(opts?.defaultChoice !== undefined
          ? { defaultChoice: opts.defaultChoice }
          : {}),
      }),
      opts
    );
  }

  /** See {@link Interactive.promptConfirm}. */
  @CallSecurity(PromptCallers)
  public confirm(
    interactive: Interactive,
    label: string,
    defaultAnswer: 'yes' | 'no' = 'no',
    opts?: PromptOpts<boolean>
  ): Promise<boolean> {
    const foreground = opts?.foreground ?? true;
    return push<boolean>(
      interactive,
      'confirm',
      (): ConfirmPromptNote => ({
        kind: 'prompt-confirm',
        label,
        defaultAnswer,
        foreground,
      }),
      opts
    );
  }

  /** See {@link Interactive.promptText}. */
  @CallSecurity(PromptCallers)
  public text(
    interactive: Interactive,
    label: string,
    opts?: TextPromptOpts
  ): Promise<string> {
    const foreground = opts?.foreground ?? true;
    return push<string>(
      interactive,
      'text',
      (): TextPromptNote => ({
        kind: 'prompt-text',
        label,
        foreground,
        ...(opts?.placeholder !== undefined
          ? { placeholder: opts.placeholder }
          : {}),
      }),
      opts
    );
  }

  /** See {@link Interactive.promptCompose}. */
  @CallSecurity(PromptCallers)
  public compose(
    interactive: Interactive,
    label: string,
    opts?: ComposePromptOpts
  ): Promise<string> {
    const foreground = opts?.foreground ?? true;
    return push<string>(
      interactive,
      'compose',
      (): ComposePromptNote => ({
        kind: 'prompt-compose',
        label,
        foreground,
        ...(opts?.placeholder !== undefined
          ? { placeholder: opts.placeholder }
          : {}),
        ...(opts?.initial !== undefined ? { initial: opts.initial } : {}),
        ...(opts?.allowEditorEscalation !== undefined
          ? { allowEditorEscalation: opts.allowEditorEscalation }
          : {}),
      }),
      opts
    );
  }


  /** See {@link Interactive.promptMqlObject}. */
  @CallSecurity(PromptCallers)
  public mqlObject(
    interactive: Interactive,
    label: string,
    matches: Stuff[],
    opts?: PromptOpts<Stuff | null>
  ): Promise<Stuff | null> {
    const viewer = requireViewer(interactive);
    const projected = projectMatches(viewer, matches);
    const foreground = opts?.foreground ?? true;
    return push<Stuff | null>(
      interactive,
      'mqlObject',
      (): MqlObjectPromptNote => ({
        kind: 'prompt-mql-object',
        label,
        matches: projected,
        foreground,
      }),
      opts
    );
  }

  /** See {@link Interactive.promptMqlMany}. */
  @CallSecurity(PromptCallers)
  public mqlMany(
    interactive: Interactive,
    label: string,
    matches: Stuff[],
    opts?: MqlManyPromptOpts
  ): Promise<Stuff[]> {
    const viewer = requireViewer(interactive);
    const projected = projectMatches(viewer, matches);
    const foreground = opts?.foreground ?? true;
    return push<Stuff[]>(
      interactive,
      'mqlMany',
      (): MqlManyPromptNote => ({
        kind: 'prompt-mql-many',
        label,
        matches: projected,
        foreground,
        ...(opts?.min !== undefined ? { min: opts.min } : {}),
        ...(opts?.max !== undefined ? { max: opts.max } : {}),
      }),
      opts,
      { min: opts?.min, max: opts?.max }
    );
  }

  /** See {@link Interactive.handlePromptResponse}. */
  @CallSecurity(PromptCallers)
  public handleResponse(
    interactive: Interactive,
    payload: { promptId: string; response: string }
  ): void {
    const record = resolvers.get(payload.promptId);
    if (!record) return;
    if (!answerableFrom(record, interactive)) return; // tampered

    // ⭐ An empty answer to a text prompt is meaningful only to a prompt
    // that can judge it (hiring audit): with no `validate` the prompt stays
    // alive and nothing is delivered — the behavior before the client
    // learned to send `''` — while a prompt WITH one gets the empty string
    // and decides (an optional question accepts it, a required one
    // re-asks with its own message). The server decides; the bar sends.
    if (record.kind === 'text' && payload.response === '' && !record.validate) {
      return;
    }

    let typed: unknown;
    switch (record.kind) {
      case 'choice':
      case 'text':
      case 'compose':
        typed = payload.response;
        break;
      case 'confirm':
        typed = payload.response === 'yes';
        break;
      case 'mqlObject':
        typed = StuffApi.findById(payload.response) ?? null;
        break;
      case 'mqlMany': {
        let ids: unknown;
        try {
          ids = JSON.parse(payload.response);
        } catch {
          emitValidationFailed(record, 'response is not valid JSON');
          return;
        }
        if (!Array.isArray(ids) || ids.some((x) => typeof x !== 'string')) {
          emitValidationFailed(
            record,
            'response must be a JSON array of stuffIds'
          );
          return;
        }
        if (record.max !== undefined && ids.length > record.max) {
          emitValidationFailed(
            record,
            `selected ${ids.length}, max is ${record.max}`
          );
          return;
        }
        if (record.min !== undefined && ids.length < record.min) {
          emitValidationFailed(
            record,
            `selected ${ids.length}, min is ${record.min}`
          );
          return;
        }
        typed = (ids as string[])
          .map((id) => StuffApi.findById(id))
          .filter((s): s is Stuff => s !== undefined);
        break;
      }
    }

    if (record.validate) {
      void runValidateAndResolve(record, typed);
      return;
    }
    dismissAndResolve(record, typed);
  }

  /** See {@link Interactive.handlePromptCancel}. */
  @CallSecurity(PromptCallers)
  public handleCancel(
    interactive: Interactive,
    payload: { promptId: string }
  ): void {
    const record = resolvers.get(payload.promptId);
    if (!record) return;
    if (!answerableFrom(record, interactive)) return;
    cancelOne(record, 'cancelled');
  }

  /** See {@link PromptApi.cancel}. */
  @CallSecurity(PromptApiCallers)
  public cancel(
    promptId: string,
    reason: 'cancelled' | 'host-disconnected' = 'cancelled'
  ): boolean {
    const record = resolvers.get(promptId);
    if (!record) return false;
    cancelOne(record, reason);
    return true;
  }

  /** See {@link Interactive.cancelPrompts}. */
  @CallSecurity(PromptCallers)
  public cancelAll(
    interactive: Interactive,
    reason: 'cancelled' | 'host-disconnected'
  ): number {
    const bucket = byInteractive.get(interactive);
    if (!bucket) return 0;
    const count = bucket.size;
    // Snapshot ids first — `cancelOne` mutates the bucket.
    for (const id of [...bucket]) {
      const record = resolvers.get(id);
      if (record) cancelOne(record, reason);
    }
    return count;
  }

  /** See {@link Interactive.hasPendingPrompt}. */
  @CallSecurity(PromptCallers)
  public isPending(interactive: Interactive, promptId: string): boolean {
    return byInteractive.get(interactive)?.has(promptId) ?? false;
  }

  /**
   * See {@link PromptApi._getResolverCountForTesting}. The
   * `assertTestOnly` caller-check runs on the face static (its stack
   * window can't see the test frame through this singleton's forwarding
   * frames); this just reads the count.
   */
  @CallSecurity(PromptApiCallers)
  public _getResolverCountForTesting(): number {
    return resolvers.size;
  }

  /** See {@link PromptApi._getInteractivePromptCountForTesting}. */
  @CallSecurity(PromptApiCallers)
  public _getInteractivePromptCountForTesting(
    interactive: Interactive
  ): number {
    return byInteractive.get(interactive)?.size ?? 0;
  }

  /** See {@link PromptApi._clearAllForTesting}. */
  @CallSecurity(PromptApiCallers)
  public _clearAllForTesting(): void {
    resolvers.clear();
    byInteractive.clear();
  }

  /** See {@link PromptApi.renderPromptRefresh}. */
  @CallSecurity(PromptApiCallers)
  public renderPromptRefresh(giver: Stuff): PromptRefreshNote {
    let template = DEFAULT_PROMPT_FORMAT;
    if (MixinApi.isEnvironment(giver)) {
      const fromSetting = giver.getSetting<string>('prompt.format');
      if (typeof fromSetting === 'string' && fromSetting.length > 0) {
        template = fromSetting;
      }
    }
    let rendered: string;
    try {
      rendered = ProseApi.format(template, buildPromptContext(giver)).toString();
    } catch {
      try {
        rendered = ProseApi.format(
          DEFAULT_PROMPT_FORMAT,
          buildPromptContext(giver)
        ).toString();
      } catch {
        rendered = '>';
      }
    }
    return { kind: 'prompt-refresh', rendered };
  }
}
