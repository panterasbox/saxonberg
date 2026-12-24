/**
 * ForumControllerBase — what every `forum` subcommand shares
 * (controllers-are-io W7, D9: one controller per subcommand over a base
 * per noun): the forums gate, the body resolver, the board view, the
 * ownership test, the outcome words.
 *
 * Afforded by the hosted `ForumsApp` (the born-with forum capability,
 * `ForumsMixin.commandContributions`); an actor without a forum update is
 * refused ({@link ForumControllerBase.refuseUnlessForums}). `fallthrough:
 * true` — a bare `forum <board>` reads, through the verb-level
 * {@link ForumReadController}. Controllers return `void`; outcomes ride
 * the dispatch-response envelope.
 */

import { PerceptionApi } from '../../../../../../api/perception';
import { CommandController } from '../../../../../../lib/command/CommandController';
import type { CommandContext, CommandModel } from '../../../../../../api/command';
import { MessageApi } from '../../../../../../api/message';
import { Mml } from '../../../../../../api/mml';
import { MixinApi } from '../../../../../../api/mixin';
import { MqlApi } from '../../../../../../api/mql';
import { CommandLineApi } from '../../../../../../api/command-line';
import { PlayerApi } from '../../../../../../api/player';
import type { Forums } from '../../../../../../lib/forum/Forums';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import { Refusal } from '../../../../../../lib/errors';
import { ForumsApi, type ForumAnswer } from '../../../../../../api/forums';
import { SubjectApi } from '../../../../../../api/subject';
import type Entry from '../../../../../../lib/forum/Entry';
import type { SubjectSubscriber } from '../../../../../../lib/forum/SubjectSubscriber';
import type { CommandGiver } from '../../../../../../lib/command/CommandGiver';

export interface ForumModel extends CommandModel {
  board?: string;
  name?: string;
  entry?: string;
  thread?: string;
  title?: string;
  body?: string;
  ordered?: boolean;
  pro?: boolean;
  con?: boolean;
  rebut?: boolean;
  sort?: string;
  direction?: string;
  /** `post --flair`: one of the board's flairs. */
  flair?: string;
  /** `reply --quote`: the entry quoted. */
  quote?: string;
  /** `remove`: why. */
  reason?: string;
  /** `flairs`: add · remove. */
  op?: string;
  /**
   * The composer's picked mentions (forums D7, D22), structured-form-only:
   * each typed word (no `@`) → the identity path picked for it.
   */
  picks?: Record<string, unknown>;
}

export abstract class ForumControllerBase extends CommandController<ForumModel> {
  /**
   * Refuse unless the operator reaches the forums — the hosted forum update
   * that afforded the verb (`commandSource`), else the MQL `person` pool
   * (the `DmController` pattern). Every `forum` subcommand asks first.
   * Returns true when it refused.
   */
  protected refuseUnlessForums(context: CommandContext): boolean {
    const source = context.commandSource;
    if (source && MixinApi.isForums(source)) return false;
    const forums =
      PerceptionApi.perceived(
        context.commandGiver,
        MqlApi.resolveMany('~person', {
          commandGiver: context.commandGiver,
          scope: '~person',
        }).stuff,
      ).find((s): s is Stuff & Forums => MixinApi.isForums(s)) ?? null;
    if (forums) return false;
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(Mml.compose`You have no way to reach the forums.`)
      .send();
    context.note({ kind: 'mixin-missing', mixin: 'ForumsMixin' });
    return true;
  }

  /**
   * Resolve the post/reply body from the three routes to one field:
   * greedy markdown on the command string (CLI) or the `fields`
   * side-channel (GUI) — both already overlaid into `model.body` by the
   * dispatcher — else an interactive `compose` prompt (multiline textarea).
   */
  protected async resolveBody(
    model: ForumModel,
    context: CommandContext,
    label: string,
    current?: string,
  ): Promise<string | null> {
    // ⭐ A body typed as ONE quoted string (`forum post tavern-talk "Should the
    // bar open Sundays?"`, the transcript's form) is that string: the greedy
    // arg keeps quotes as typed, and the quotes are the command line's, not the post's.
    const typed = (model.body ?? '').trim();
    const inline = this.unquoteBody(typed);
    if (inline) return inline;
    // ⭐ Fail closed: a script names its body inline, or is refused
    // `needs-input` — `null` — never handed an empty post.
    const asker = context.requireInteractive('a body');
    if (!asker) return null;
    try {
      const composed = await asker.promptCompose(label, {
        placeholder: 'Markdown — ⌘/Ctrl+Enter to submit',
        // An edit opens on what is there, or `edit` means `retype`.
        ...(current !== undefined && current !== '' ? { initial: current } : {}),
        allowEditorEscalation: true,
      });
      return composed.trim();
    } catch {
      return '';
    }
  }
  /**
   * ⭐ A body typed as ONE quoted string is that string, read by the
   * tokenizer's own rule — so the documented escapes inside `"…"` work
   * (`\n` a new line, `\"` a quote; command-parsing.md § Lexical rules).
   * The greedy arg keeps its source slice verbatim, so the quotes and the
   * escapes both arrive raw; anything not one lone quoted token is the
   * body as typed.
   */
  private unquoteBody(typed: string): string {
    if (!typed.startsWith('"')) return typed;
    const [only, ...rest] = CommandLineApi.parsePipeline(typed).commands;
    const tokens = only?.rawTokens ?? [];
    const token = tokens[0];
    // One token that IS the whole input: it starts it, and the command is
    // nothing else (no second word, no pipe).
    if (rest.length > 0 || tokens.length !== 1 || token === undefined) return typed;
    if (token.pos !== 0 || only?.source.trim() !== typed.trim()) return typed;
    return token.kind === 'word' ? token.value.trim() : typed;
  }
  /** The composer's picks as the stamp takes them — a word and a person, both strings. */
  protected picksOf(model: ForumModel): { word: string; who: string }[] {
    const out: { word: string; who: string }[] = [];
    for (const [word, who] of Object.entries(model.picks ?? {})) {
      if (typeof who === 'string' && word !== '') out.push({ word, who });
    }
    return out;
  }

  /**
   * Word a forum write that threw: a {@link Refusal} is passed on, its
   * reason row words it (the gate is the forum logic's — controller-
   * liquidity D9; failure-model D11); anything else is `fallback`.
   */
  protected failFrom(
    context: CommandContext,
    err: unknown,
    fallback: string,
  ): void {
    if (err instanceof Refusal) return this.refuse(context, err);
    return this.fail(context, (err as Error).message, fallback);
  }

  /**
   * The entry `model.entry` names (W4's per-entry acts), or null after
   * saying there is none — the reply's own words.
   */
  protected async entryNamed(model: ForumModel, context: CommandContext): Promise<Entry | null> {
    const id = (model.entry ?? '').trim();
    if (!id) {
      this.fail(context, 'entry required', 'entry-required');
      return null;
    }
    return this.entryByWord(id, context);
  }

  /**
   * ⭐ The entry a typed word names (forums, after W5): its short id, its
   * full id or the start of one short id, among the entries the giver may read.
   * Refused (worded by its row — no such entry, or which one) and null
   * when it names none, or more than one.
   */
  protected async entryByWord(word: string, context: CommandContext): Promise<Entry | null> {
    const found = await ForumsApi.findEntry(word);
    if (!found.ok) {
      this.refuse(context, found);
      return null;
    }
    return found.entry;
  }

  /** An entry's id as it prints: its short id, from the end of its id (`6b29`). */
  protected shortOf(entry: Entry): string {
    return entry.getShort();
  }

  /**
   * The acting person's forum face (the mixin every person composes) —
   * narrowed, never cast: a giver without it is refused (the reason row's
   * words), which `answered` and every caller's catch word as any refusal.
   */
  protected actor(context: CommandContext): Stuff & CommandGiver & SubjectSubscriber {
    const giver = context.commandGiver;
    if (!MixinApi.isSubjectSubscriber(giver)) throw new Refusal('not-board-member', {});
    return giver as Stuff & CommandGiver & SubjectSubscriber;
  }

  /**
   * ⭐ `forum follow` / `unfollow` (owner, after W7) — one bit, the subject's
   * `followed`: Post mode's Home is the boards you followed by this act, and
   * Chat's channels drop the ones you unfollowed (`chat leave` writes the
   * same bit). Named by path or unambiguous last word, as every board is.
   */
  protected async follow(model: ForumModel, context: CommandContext, on: boolean): Promise<void> {
    if (this.refuseUnlessForums(context)) return;
    let actor: Stuff & CommandGiver & SubjectSubscriber;
    try {
      actor = this.actor(context);
    } catch (err) {
      // A giver with no forum face is refused, worded by its row.
      if (err instanceof Refusal) return this.refuse(context, err);
      throw err;
    }
    if (!PlayerApi.isAvatarStuff(actor)) {
      return this.fail(context, 'Only Avatars follow in v1.', 'avatar-required');
    }
    const named = await SubjectApi.resolve(actor, (model.name ?? '').trim());
    if (!named.ok) return this.refuse(context, named);
    const path = named.subject.getPath();
    await actor.followSubject(path, on);
    const board = await SubjectApi.nameFor(actor, path);
    return this.sayRows(context, [{ reason: on ? 'forum-followed' : 'forum-unfollowed', facts: { board } }]);
  }

  /** Run a forum act and word its answer — its reason row, either way. */
  protected async answered(context: CommandContext, act: () => Promise<ForumAnswer>): Promise<void> {
    let answer: ForumAnswer;
    try {
      answer = await act();
    } catch (err) {
      // A refusal is the logic's answer, worded by its row; anything else is a defect.
      if (err instanceof Refusal) return this.refuse(context, err);
      throw err;
    }
    return this.sayRows(context, [{ reason: answer.reason, facts: answer.facts }]);
  }

  protected fail(context: CommandContext, detail: string, reason: string): void {
    this.send(context, Mml.fromMarkup(`\n${detail}\n`));
    context.note({ kind: 'controller-rejected', reason, detail });
  }
  protected send(context: CommandContext, body: Mml): void {
    MessageApi.scene(context.commandGiver)
      .topic('shell.result')
      .toSelf(body)
      .send();
  }

  /** The actor's durable id (playerId for an Avatar, else stuffId). */
  protected actorId(actor: Stuff): string {
    return PlayerApi.isAvatarStuff(actor) ? actor.getPlayerId() : actor.stuffId;
  }
}
