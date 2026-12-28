/**
 * EvalController — run a code snippet against the avatar (or `--on`
 * target).
 *
 * Two modes:
 *   - `eval <code>` → replace the avatar's eval-singleton with new
 *     code, then run it.
 *   - `eval` (no code, with optional `--on`) → re-run the existing
 *     singleton's most-recent code against the new target.
 *
 * Singleton path: `/home/<playerId>/_eval` (falling back to
 * `/home/<stuffId>/_eval` for givers that aren't player-shaped —
 * e.g. scripted NPCs). Establishes the `/home/` branch of the
 * template tree as the per-player namespace; future variants tag
 * the basename (`_eval.<tag>`) instead of nesting deeper. Each
 * new `eval <code>` destructs the prior singleton and clones a
 * fresh one, then `setCode` + `run`. Singletons do not persist
 * across server restarts.
 *
 * Multi-target dispatch: `--on <expr>` may resolve to many. Without
 * `--all` the controller errors with an ambiguity notice; with
 * `--all` it iterates and streams per-target results.
 */

import { CommandController } from '../../../../lib/command/CommandController';
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
  } from '../../../../api/command';
import { Refusal } from '../../../../lib/errors';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { StuffApi } from '../../../../api/stuff';
import type { MqlManyResult } from '../../../../api/mql';
import { SerialQueue } from '../../../../lib/SerialQueue';
import EvalScript from '../../EvalScript';
import { ScriptApi } from '../../../../api/script';
import { ShellApi } from '../../../../api/shell';
import type { EvalLateError } from '../../EvalScript';
import { SandboxApi } from '../../../../api/sandbox';
import { AccessApi } from '../../../../api/access';
import { ZoneApi } from '../../../../api/zone';
import { ProvenanceApi } from '../../../../api/provenance';
import { MudlogApi } from '../../../../api/mudlog';
import { MixinApi } from '../../../../api/mixin';

interface EvalModel extends CommandModel {
  expr?: string;
  on?: MqlManyResult;
  all?: boolean;
  parcel?: string;
}

export default class EvalController extends CommandController<EvalModel> {
  /** The longest result line `eval` writes to the socket. */
  public static readonly OUTPUT_CAP_CHARS = 16_384;

  /**
   * ⭐ One land, one eval at a time (sweep-2 review), by its scratch's path.
   * The turn covers the run and not only the mint, because the next eval
   * destroys this one's scratch. ⚠ An eval whose own code evals on the same
   * land waits for itself, and ends at its time limit. On the class: each
   * command has a controller of its own.
   */
  private static readonly landTurns = new SerialQueue();

  async execute(model: EvalModel, context: CommandContext): Promise<void> {
    const giver = context.commandGiver;

    // Wizard axis check is now declarative — see eval.yaml's
    // `validators: requiresWizard` — typing code IS authoring it, the one
    // verb-level axis gate that remains. The dispatcher rejects the
    // command before this controller runs when the giver isn't a
    // wizard. Code-trust gates WHETHER you may run code; the parcel
    // jurisdiction below gates WHERE it reaches — never the reverse.

    // Jurisdiction resolution (sandbox build): NO invocation form runs
    // without a named jurisdiction — the default supplies one (your own
    // circle). One rule, no special cases.
    const parcel = this.normalizeParcel(model.parcel) ?? (MixinApi.isWorkspace(giver) ? giver.getHomePath() : null);
    if (parcel === null) return this.refuse(context, new Refusal('eval-no-home', {}));

    // ⭐ Through an access token (the MCP build, D5): `eval` is authoring
    // TypeScript, so it asks `write:source`, and a parcel outside the
    // token's extent is refused before anything is minted. The sandbox's
    // one run (`ScriptApi.runSandboxed`) asks again — the guarantee; this
    // is the plain refusal, told before the jurisdiction's root, where a
    // throw would be recorded as a runtime error.
    const agentRefused = AccessApi.agentRefusal('write:source', parcel);
    if (agentRefused !== null) return this.refuse(context, agentRefused);

    // The gate: authority over the parcel — the access layer's own dispatch (controller-liquidity D9, C87):
    // player title incl. the self-home root, group membership,
    // organization staff-or-head — never a hand copy here.
    if (!(await AccessApi.canAtPath(giver, 'eval', parcel))) {
      return this.fail(
        context,
        `you hold no authority over ${parcel}`,
        'access-denied',
      );
    }

    // Disposition falls out of the parcel's namespace kind: a WIRE
    // parcel quarantines (circle scope; the four layers contain the
    // run; side-effects discard); a FIELD parcel governs (writes are
    // real, reach bounded to the extent, the act receipted).
    // `resolveEnclosingZoneForPath`, not `resolveZoneForPath`: `/home`
    // and `/studio` are non-SPATIAL zones, so the spatial resolver
    // skips right past them and answers null — which reads as "not
    // wire" and sends quarantined code down the governed path.
    const zone = await ZoneApi.resolveEnclosingZoneForPath(parcel);
    const isWire = (await zone?.lookupField<boolean>('wire')) === true;

    // Singleton mints IN the jurisdiction's namespace — addressable
    // provenance, re-runnable by path.
    const singletonPath = `${parcel}/_eval`;

    // Resolve targets. The matcher already ran MQL on `--on` (it's
    // declared `type: objects` in the yaml), so model.on is an
    // `MqlManyResult`. Empty result is the no-match case; >1 still
    // requires `--all` for safety so a mistyped query doesn't
    // silently apply to many targets.
    let targets: Stuff[];
    if (model.on) {
      const stuff = model.on.stuff;
      if (stuff.length === 0) {
        return this.fail(
          context,
          `no targets matched --on ${model.on.raw ?? ''}`,
        );
      }
      if (stuff.length > 1 && !model.all) {
        return this.fail(
          context,
          `ambiguous --on (matched ${stuff.length}); use --all to apply to each`,
        );
      }
      targets = stuff;
    } else {
      targets = [giver];
    }

    // The scratch's whole life — lookup, destruct-and-replace, run —
    // happens INSIDE the jurisdiction's root, not just the run.
    //
    // A wire jurisdiction makes the scratch circle-scoped, and the
    // boundary check is symmetric: a circle-context caller may not
    // touch a field receiver any more than the reverse. Minting
    // outside and running inside therefore fails on the SECOND
    // `eval <code>` in the same jurisdiction — the field-context
    // destruct of the previous, circle-scoped scratch is denied
    // (found live). Keeping the whole span in one root also means the
    // scratch a wire jurisdiction leaves behind dies with the circle,
    // which is what "quarantined" is supposed to mean.
    const inJurisdiction = <T,>(fn: () => Promise<T>): Promise<T> =>
      isWire
        ? SandboxApi.runScoped(parcel, fn)
        : SandboxApi.runGoverned(parcel, fn);

    // Name the targets and report the results from OUT here, in the
    // caller's own context. Inside a wire root the controller is
    // standing in the circle, and `getPresentation()` / `tell()` on a
    // field target is exactly the cross-boundary dispatch the layers
    // deny — so the plain `eval <expr>` in the field died writing its
    // OWN output line, not running the player's code (found live).
    // Only the player's code belongs inside the jurisdiction.
    const names = targets.map((t) => t.getPresentation());
    const results: Array<{
      ok: boolean;
      value: unknown;
      late: readonly EvalLateError[];
      /** The world said no: told by its reason row's line (D11). */
      refusal?: Refusal;
    }> = [];
    // ⭐ The budget is the giver's own session setting, read out here.
    const setting = Number(ShellApi.resolveSetting<number>(giver, 'eval.timeoutMs'));
    const timeoutMs =
      Number.isFinite(setting) && setting > 0 ? setting : EvalScript.DEFAULT_TIMEOUT_MS;
    let missingPrior = false;

    await EvalController.landTurns.run(singletonPath, () => inJurisdiction(async () => {
      let evalStuff: EvalScript;
      if (model.expr) {
        // New code → replace the singleton. The mint lives behind
        // `ScriptApi` because the identity stamp it performs
        // (`setTemplatePath`, so MQL's path atom can address the
        // scratch) is `ApiOnly`-gated — a controller doing it itself
        // dies on the gate, which is exactly how `eval <code>` was
        // failing.
        evalStuff = await ScriptApi.mintEvalScratch(
          singletonPath,
          model.expr,
        );
      } else {
        const existing =
          StuffApi.findByTemplatePath<EvalScript>(singletonPath);
        if (!existing) {
          missingPrior = true;
          return;
        }
        evalStuff = existing;
      }

      for (const target of targets) {
        try {
          const out = await evalStuff.runReporting(target, { timeoutMs });
          results.push({ ok: true, value: out.value, late: out.late });
        } catch (err) {
          results.push({
            ok: false,
            value: (err as Error | null)?.message ?? String(err),
            late: [],
            ...(err instanceof Refusal ? { refusal: err } : {}),
          });
        }
      }
    }));

    if (missingPrior) {
      return this.fail(
        context,
        'no prior eval to re-run; provide code first',
      );
    }
    // Formatting is a call on THIS controller, which is field-resident
    // — inside a wire root even `this._formatResult(...)` is a denied
    // cross-boundary dispatch. Nothing but the player's code runs in
    // there.
    // ⭐ A refusal is told as its row's line (privacy-holes D11) — the
    // words a player reads anywhere else — worded out here, in the
    // giver's own context. A code no row words keeps its code on the line.
    const worded: Array<string | null> = [];
    for (const r of results) {
      const w = r.refusal ? await CommandApi.wordReason(r.refusal.reason, r.refusal.facts) : null;
      worded.push(w ? w.line.toString(MixinApi.isSensor(giver) ? giver : undefined) : null);
    }
    results.forEach((r, i) => {
      const name = names[i] ?? '?';
      const told = worded[i] ?? null;
      const line = r.ok
        ? `${name}: ${this._formatResult(r.value)}`
        : told !== null
          ? `${name}: ${told}`
          : `${name}: error: ${String(r.value)}`;
      // ⭐ A rejection the code dropped is reported, never lost.
      const late = r.late.map(
        (l) => `\n${name}: late: ${l.api}.${l.name} — ${l.message}`,
      );
      this.tell(
        context,
        `\n${this.capLine(line)}${late.map((l) => this.capLine(l)).join('')}\n`,
      );
    });
    if (!isWire) {
      // The governed channel made concrete for code: the act is
      // receipted — addressable provenance for the minted template +
      // an operator-visible line.
      try {
        await ProvenanceApi.recordAuthoring({ path: singletonPath });
      } catch {
        // provenance is best-effort here; the mudlog line still lands
      }
      MudlogApi.info(
        'sandbox.eval.governed',
        Mml.text(
          `governed eval by ${giver.getPresentation()} against ${parcel}`,
        ),
      );
    }
    return;
  }

  /** Normalize a `--parcel` value to a `/`-rooted path, or null. */
  private normalizeParcel(raw: string | undefined): string | null {
    if (!raw) return null;
    const trimmed = raw.trim();
    if (!trimmed) return null;
    const rooted = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return rooted.endsWith('/') && rooted !== '/'
      ? rooted.slice(0, -1)
      : rooted;
  }

  private tell(context: CommandContext, text: string): void {
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.fromMarkup(text))
      .send();
  }

  private fail(
    context: CommandContext,
    detail: string,
    reason: string = 'unspecified',
  ): void {
    this.tell(context, `\n${detail}\n`);
    context.note({ kind: 'controller-rejected', reason, detail });
    return;
  }

  /**
   * ⭐ One cap on every result line, error lines included: a huge
   * result is cut with its true length named, so the socket is never
   * flooded and the reader knows what was cut.
   */
  private capLine(line: string): string {
    const cap = EvalController.OUTPUT_CAP_CHARS;
    if (line.length <= cap) return line;
    return (
      `${line.slice(0, cap)} … [cut at ${cap.toLocaleString('en-US')} of ` +
      `${line.length.toLocaleString('en-US')} chars — eval output cap]`
    );
  }

  private _formatResult(v: unknown): string {
    if (v === undefined) return 'undefined';
    if (v === null) return 'null';
    if (typeof v === 'string') return JSON.stringify(v);
    if (typeof v === 'number' || typeof v === 'boolean') return String(v);
    try {
      return JSON.stringify(v);
    } catch {
      return Object.prototype.toString.call(v);
    }
  }
}
