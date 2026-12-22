/**
 * ReactController — `react [--to <person>] [--msg <#>] <emote-expression>`
 * (the emote bare — `react nod`; `:text` reacts free-form).
 *
 * A reaction is an act-scoped emote. The controller's only jobs are
 * (1) resolve the target act → `commandId` from the parser-typed
 * selectors (never string-sniffing), (2) validate reactability +
 * audience membership, and (3) dispatch the emote-expression through the
 * ordinary emote path with `inReactionTo` set. The tally / toggle /
 * threshold-suppression / renown all live in the `SoulMixin` hook +
 * `ReactionRegistry` — the controller does not touch the registry beyond
 * resolution/validation. "Reactions inherit the emote path wholesale."
 *
 * See docs/subsystems/reactions.md.
 */

import { CommandController } from '../../../../../lib/command/CommandController';
import type {
  CommandContext,
  CommandModel,
} from '../../../../../api/command';
import type { EmoteOptions } from '../../../../../lib/social/Soul';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import { MixinApi } from '../../../../../api/mixin';
import { ReactionApi } from '../../../../../api/reaction';
import { SoulApi } from '../../../../../api/soul';
import { EmoteGrammarRunner } from '../../../../../lib/social/EmoteGrammar';
import type { MqlOneResult } from '../../../../../api/mql';
import { ForumsApi, type EntryReactionSpec } from '../../../../../api/forums';
import { Refusal } from '../../../../../lib/errors';
import type { Soul } from '../../../../../lib/social/Soul';

interface ReactModel extends CommandModel {
  /** The greedy emote-expression, e.g. `wave bob` / `nod` / `:grins wide`. */
  expression: string;
  /** From `--to <person>` (type: object → MqlOneResult). */
  toPerson?: MqlOneResult;
  /** From `--msg <#>` (kept as string; parsed here). */
  msgNum?: string;
  /** From `--remove`: un-react instead of add. */
  remove?: boolean;
  /** From `--post <entry>`: react to a forum post, saved on it (ruling G3). */
  postId?: string;
}

export default class ReactController extends CommandController<ReactModel> {
  async execute(model: ReactModel, context: CommandContext): Promise<void> {
    const reactor = context.commandGiver;
    if (!MixinApi.isSoul(reactor)) {
      context.note({ kind: 'mixin-missing', mixin: 'SoulMixin' });
      return;
    }

    // 0. `--post <entry>`: a forum post, not an act in view — the reaction
    //    is SAVED on the post with the full emote (forums D15, ruling G3).
    if (model.postId !== undefined) return this.reactToPost(model, context, reactor);

    // 1. Resolve the act → commandId from the parser-typed selectors.
    const interactive = context.interactive;
    let commandId: string | null = null;
    if (model.msgNum !== undefined) {
      const n = Number.parseInt(model.msgNum, 10);
      if (!Number.isFinite(n) || !interactive) {
        context.note({
          kind: 'controller-rejected',
          reason: 'bad-msg-number',
          detail: `'${model.msgNum}' is not a message number on your screen.`,
        });
        return;
      }
      commandId = interactive.resolveGutter(n);
    } else if (model.toPerson?.stuff) {
      commandId = ReactionApi.lastReactableActBy(model.toPerson.stuff.stuffId);
    } else if (interactive) {
      commandId = interactive.lastDeliveredAct();
    }

    // 2. Validate reactability + audience membership.
    if (!commandId || !ReactionApi.isReactableAct(commandId)) {
      context.note({
        kind: 'controller-rejected',
        reason: 'not-reactable',
        detail:
          "You can't react to that — it isn't a reactable act, or " +
          "nothing recent is in view.",
      });
      return;
    }
    const scope = ReactionApi.scopeOf(commandId);
    if (!this.canReach(reactor, scope)) {
      context.note({
        kind: 'controller-rejected',
        reason: 'not-in-audience',
        detail: "You can't react to that — you didn't witness it.",
      });
      return;
    }

    // 3. Parse the emote-expression through the existing emote path. The
    //    verb goes in BARE (reactions.md); `;` names the catalog emote as it
    //    does on a line of its own, and ⭐ `:` is FREE-FORM, as everywhere
    //    since the sigil reversal (emotes.md) — never a catalog sigil.
    const parsed = this.expressionOf(model, context);
    if (parsed === null) return;
    const { expr, freeForm, words, verb } = parsed;

    // 4a. `--remove`: un-react. This is a pure tally op — NOT an emote
    //     dispatch (no diegetic "You applaud" line when you're removing
    //     your applause). Resolve the emote verb canonically (so the key
    //     matches what `react` stored) and drop it.
    if (model.remove === true) {
      const emote = freeForm ? null : await SoulApi.resolve(verb);
      const canonicalVerb = emote ? emote.verb : 'free-form';
      ReactionApi.removeReaction({
        reactor,
        inReactionTo: commandId,
        verb: canonicalVerb,
        tags: [],
      });
      return;
    }

    // 4b. Add: dispatch through the emote path. The mixin hook does the
    //     (add-only) tally / suppression / renown.
    const emote = freeForm ? null : await SoulApi.resolve(verb);
    if (emote) {
      const bound = new EmoteGrammarRunner(emote).bind(words.slice(1), reactor);
      const opts: EmoteOptions = {
        fills: bound.fills,
        inReactionTo: commandId,
      };
      if (bound.target) opts.target = bound.target;
      reactor.emote(emote, opts);
    } else {
      reactor.emoteFree(expr, undefined, commandId);
    }
  }

  /**
   * ⭐ React to a forum post (ruling G3): the emote is resolved as any
   * reaction's is — catalog word bare, `:` free-form, its own target bound
   * by the emote's grammar — and saved on the post by the reactor's forum
   * face, which asks whether they may. No line goes to the room: a post is
   * not in it.
   */
  private async reactToPost(model: ReactModel, context: CommandContext, reactor: Stuff & Soul): Promise<void> {
    const id = (model.postId ?? '').trim();
    // A full id or a unique prefix of 4+, among the posts the reactor reads (forums, after W4).
    const found = id ? await ForumsApi.findEntry(id) : null;
    if (found !== null && !found.ok) return this.refuse(context, found);
    const entry = found?.ok ? found.entry : null;
    if (entry === null || !MixinApi.isSubjectSubscriber(reactor)) {
      return this.refuse(context, new Refusal('forum-no-such-entry', { entry: id }));
    }
    const parsed = this.expressionOf(model, context);
    if (parsed === null) return;
    const { expr, freeForm, words, verb } = parsed;
    const emote = freeForm ? null : await SoulApi.resolve(verb);
    let spec: EntryReactionSpec;
    if (emote === null) {
      spec = { emote: 'free-form', text: expr };
    } else {
      const bound = new EmoteGrammarRunner(emote).bind(words.slice(1), reactor);
      const target = bound.target?.getIdentityPath() ?? null;
      spec = { emote: emote.verb, ...(target !== null ? { target } : {}) };
    }
    try {
      await reactor.reactToEntry(entry, spec, model.remove === true);
    } catch (err) {
      if (err instanceof Refusal) return this.refuse(context, err);
      throw err;
    }
    // The owner's lines (after W4): the emote as typed with its sigil, the post by its short id.
    const said = emote === null ? `:${expr}` : `;${emote.verb}`;
    return this.sayRows(context, [
      {
        reason: model.remove === true ? 'forum-reaction-removed' : 'forum-reacted',
        facts: { emote: said, entry: await ForumsApi.shortId(entry._id ?? '') },
      },
    ]);
  }

  /**
   * The emote-expression, parsed: the verb goes in BARE (reactions.md); `;`
   * names the catalog emote as it does on a line of its own, and ⭐ `:` is
   * FREE-FORM, as everywhere since the sigil reversal (emotes.md). Null
   * after noting an empty one.
   */
  private expressionOf(
    model: ReactModel,
    context: CommandContext,
  ): { expr: string; freeForm: boolean; words: string[]; verb: string } | null {
    let expr = model.expression.trim();
    const freeForm = expr.startsWith(':');
    if (freeForm || expr.startsWith(';')) expr = expr.slice(1).trim();
    const words = expr.split(/\s+/).filter(Boolean);
    const verb = words[0] ?? '';
    if (!verb) {
      context.note({
        kind: 'controller-rejected',
        reason: 'empty-expression',
        detail: 'React with what? Add an emote, e.g. `react smile`.',
      });
      return null;
    }
    return { expr, freeForm, words, verb };
  }

  /** Audience-membership gate: the reactor must witness the act's scope. */
  private canReach(reactor: Stuff, scope: string | null): boolean {
    if (!scope) return false;
    if (scope.startsWith('location:')) {
      if (MixinApi.isContainable(reactor)) {
        const env = reactor.getContainer();
        if (env && `location:${env.stuffId}` === scope) return true;
      }
      if (
        MixinApi.isContainer(reactor) &&
        `location:${reactor.stuffId}` === scope
      ) {
        return true;
      }
      return false;
    }
    // Channel scope: in v1 the selector resolved the act from the
    // reactor's own view (their gutter ring / a subject they witnessed),
    // so membership is implied. Tighter channel-membership gating is a
    // later refinement.
    if (scope.startsWith('channel:')) return true;
    return false;
  }
}
