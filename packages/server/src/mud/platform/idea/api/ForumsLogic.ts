// ForumsLogic — the hot-reloadable logic singleton behind ForumsApi.
// (Doc comment lives on the class declaration so @internal lands on the
// reflection TypeDoc emits, not on the module.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { WikiApi } from '../../../api/wiki';
import { SubjectApi, type SubjectAnswer } from '../../../api/subject';
import { DocumentApi } from '../../../api/document';
import { PlayerApi } from '../../../api/player';
import { EventApi } from '../../../api/event';
import { AppApi } from '../../../api/app';
import { Refusal, type RefusalFacts } from '../../../lib/errors';
import Entry, { type EntryReaction, type EntryRelation } from '../../../lib/forum/Entry';
import Vote, { type VoteValue } from '../../../lib/forum/Vote';
import ForumEvent, {
  ForumEventFired,
  type ForumEventKind,
  type ForumEventPayload,
} from '../../../lib/forum/ForumEvent';
import Subject, { ORGANIZER_SURFACE, type BoardOrganizer } from '../../../lib/forum/Subject';
import type { Stuff } from '../../../lib/stuff/Stuff';
import { MixinApi } from '../../../api/mixin';
import type {
  EntrySort,
  VoteState,
  BoardView,
  BoardNamed,
  ThreadView,
  ArgumentLensNode,
  ArgumentRelation,
  ForumAnswer,
  EntryHistory,
  EntryReactionSpec,
  EntryStanding,
  EntryVersion,
  EntryFound,
} from '../../../api/forums';
import { AccessApi } from '../../../api/access';
import { ModerationNode } from '../../../lib/moderation/ModerationNode';
import { SocialApi } from '../../../api/social';
import { Mml, type MmlNode } from '../../../api/mml';
import { AVATAR_IDENTITY_PREFIX } from '../../../lib/character/Estate';
import type { MentionPick, StampDone } from '../../../lib/wiki/render';
import { ModerationApi } from '../../../api/moderation';
import { SoulApi } from '../../../api/soul';
import { SerialQueue } from '../../../lib/SerialQueue';

const ForumsApiCallers = SecurityPolicies.FromModule('/api/forums#ForumsApi');
/** The F2 actor face (SubjectSubscriber hosts) forwards here as the actor. */
const ForumsActorCallers = SecurityPolicies.AnyOf(
  ForumsApiCallers,
  SecurityPolicies.AllOf(
    SecurityPolicies.FromMixin('SubjectSubscriberMixin'),
    SecurityPolicies.SelfSubject(0),
  ),
);

/**
 * ⭐ A forum post is **long-form authored prose**, stamped once at write
 * under the `rich` policy (forums D4/D5): the article dialect — headings,
 * nested lists, pipe tables — admitting the presentation set and nothing
 * that acts or claims. The stamped MML is `body`; the markdown as typed is
 * `source`. Rendered per reader at read (`renderStamped`), which is where
 * a `<spoiler level>` over the reader's ceiling is deleted.
 */
async function stampPost(source: string, picks: readonly MentionPick[] = []): Promise<StampDone> {
  // The composer's picks (D7, D22): the stamp validates each.
  const stamped = await WikiApi.stamp(source, { policy: 'rich', picks });
  // A `[[…]]` naming two kinds or an `@name` two people asks which (G1, D7):
  // nothing is written. Thrown; the controller words it.
  if (!stamped.ok) throw new Refusal(stamped.reason, stamped.facts);
  return stamped;
}

/**
 * ⭐ A forum post is durable text others read, so a mute reaches it too
 * (moderation-go-live D19): asked of the author before anything is
 * written. A board lands at no place and no channel — only a realm-wide act
 * covers it. Thrown; the controller words it.
 */
function refuseIfModerated(actor: Stuff, text: string): void {
  if (!MixinApi.isCitizen(actor)) return;
  const refused = actor.expressionRefusal({
    kind: 'speech',
    node: new ModerationNode('realm'),
    text,
    freeSlots: [],
    private: false,
  });
  if (refused) throw refused;
}

/**
 * ForumsLogic — the hot-reloadable logic singleton behind {@link ForumsApi}.
 *
 * Lives at `/platform/idea/api/forums`; `ForumsApi`'s public statics forward here.
 * Performs the Entry Document CRUD directly; a board is a subject's forum
 * surface (`{ subject, organizer }`), the subject read through
 * {@link SubjectApi} (the floor build, D21). All mutations are funneled here so the Wave 2
 * `record(event)` dual-write has a single home.
 *
 * Stateless by construction (no `onCreate` override).
 *
 * @internal
 */
@Unshadowable
export class ForumsLogic extends ApiLogic {
  // --- Boards: a subject's forum surface ---------------------------

  /** See {@link ForumsApi.lightBoard}. */
  @CallSecurity(ForumsApiCallers)
  public async lightBoard(
    actor: Stuff,
    word: string,
    organizer: BoardOrganizer,
  ): Promise<SubjectAnswer> {
    AccessApi.requireActor(actor);
    const answer = await SubjectApi.light(actor, word, ORGANIZER_SURFACE[organizer]);
    if (!answer.ok) return answer;
    // Wake the forum-index subscriptions so a freshly lit board shows up
    // live on the landing list (lighting has no entry to drive it).
    await recordEvent({
      kind: 'board-created',
      subject: answer.path,
      thread: '',
      entry: '',
      actor: authorIdOf(actor),
      data: { organizer },
    });
    return answer;
  }

  /** See {@link ForumsApi.resolveBoard}. */
  @CallSecurity(ForumsApiCallers)
  public async resolveBoard(
    actor: Stuff,
    word: string,
    organizer?: BoardOrganizer,
  ): Promise<BoardNamed> {
    return resolveBoardImpl(actor, word, organizer);
  }

  /** See {@link ForumsApi.boardOf}. */
  @CallSecurity(ForumsApiCallers)
  public async boardOf(entry: Entry): Promise<BoardView | null> {
    return boardOfEntry(entry);
  }

  /** See {@link ForumsApi.listBoards}. */
  @CallSecurity(ForumsActorCallers)
  public async listBoards(actor: Stuff): Promise<BoardView[]> {
    const out: BoardView[] = [];
    for (const subject of await SubjectApi.readableBy(actor)) {
      for (const organizer of ['open', 'ordered'] as const) {
        if (subject.hasSurface(ORGANIZER_SURFACE[organizer])) out.push({ subject, organizer });
      }
    }
    return out;
  }

  // --- Entry lifecycle ----------------------------------------------

  /** See {@link ForumsApi.postThread}. */
  @CallSecurity(ForumsActorCallers)
  public async postThread(
    actor: Stuff,
    board: BoardView,
    title: string,
    body: string,
    opts: { flair?: string; picks?: readonly MentionPick[] } = {},
  ): Promise<Entry> {
    AccessApi.requireActor(actor);
    await refuseUnlessMayPost(actor, board.subject);
    refuseIfModerated(actor, `${title}\n${body}`);
    // ⭐ A flair is one of the board's own (forums D16, ruling 2).
    const flair = opts.flair?.trim() || null;
    if (flair !== null && !board.subject.hasFlair(flair)) {
      throw new Refusal('forum-no-flair', {
        board: board.subject.getLeaf(),
        flair,
        flairs: flairWords(board.subject.flairs()),
      });
    }
    const author = authorIdOf(actor);
    // On an argument board a root Entry is the prose **spine** — reputation-
    // blind, so it is never vote-seeded; the popularity thread is.
    const isArgument = board.organizer === 'ordered';
    const entry = new Entry();
    entry.subject = board.subject.getPath();
    entry.organizer = board.organizer;
    entry.parent = null;
    entry.relation = 'reply';
    entry.author = author;
    entry.title = title;
    entry.flair = flair;
    const stamped = await stampPost(body, opts.picks);
    entry.body = stamped.body;
    entry.source = body;
    entry.up = isArgument ? 0 : 1; // auto-upvote own (popularity only).
    await entry.save();
    // A root is its own thread, and its short id the end of its own — both
    // known only once the row has its id.
    entry.thread = entry._id!;
    entry.short = await shortFor(entry._id!);
    await entry.save();
    if (!isArgument) await seedAuthorVote(entry._id!, author);
    await recordEvent({
      kind: 'post-created',
      subject: entry.subject,
      thread: entry._id!,
      entry: entry._id!,
      actor: author,
      data: { title },
    });
    await noticeWrite(actor, entry, stamped, { parent: null });
    return entry;
  }

  /** See {@link ForumsApi.reply}. */
  @CallSecurity(ForumsActorCallers)
  public async reply(
    actor: Stuff,
    parent: Entry,
    body: string,
    opts: { quote?: Entry; picks?: readonly MentionPick[] } = {},
  ): Promise<Entry> {
    AccessApi.requireActor(actor);
    await refuseUnlessMayPost(actor, await subjectOfEntry(parent));
    refuseIfModerated(actor, body);
    await refuseIfLocked(parent);
    if (parent.getOrganizer() === 'ordered') {
      // Organizer-scoped vocabulary: a popularity `'reply'` is illegal on
      // an argument board — contribute with --pro/--con/--ask instead.
      throw new Error(
        'Use --pro / --con / --ask to contribute on an argument board.',
      );
    }
    const author = authorIdOf(actor);
    const entry = new Entry();
    entry.subject = parent.getSubject();
    entry.organizer = parent.getOrganizer();
    entry.parent = parent._id!;
    entry.relation = 'reply';
    entry.author = author;
    const stamped = await stampPost(body, opts.picks);
    // ⭐ `--quote` (forums N5): the quoted entry as it stands NOW, frozen
    // ahead of the reply — an edit to it later leaves the quote alone.
    const quote = opts.quote ? await quoteOf(opts.quote, parent.getSubject()) : null;
    entry.body = quote === null ? stamped.body : `${quote}${stamped.body}`;
    entry.source = body;
    entry.thread = threadOf(parent);
    entry.up = 1; // auto-upvote own.
    await entry.save();
    entry.short = await shortFor(entry._id!);
    await entry.save();
    await seedAuthorVote(entry._id!, author);
    await countReply(entry.thread);
    await recordEvent({
      kind: 'reply-created',
      subject: entry.subject,
      thread: entry.thread,
      entry: entry._id!,
      actor: author,
      data: { parent: parent._id },
    });
    await noticeWrite(actor, entry, stamped, { parent });
    return entry;
  }

  /** See {@link ForumsApi.attachClaim}. */
  @CallSecurity(ForumsActorCallers)
  public async attachClaim(
    actor: Stuff,
    parent: Entry,
    relation: ArgumentRelation,
    body: string,
  ): Promise<Entry> {
    AccessApi.requireActor(actor);
    await refuseUnlessMayPost(actor, await subjectOfEntry(parent));
    refuseIfModerated(actor, body);
    await refuseIfLocked(parent);
    const organizer = parent.getOrganizer();
    // The single organizer-scoped vocabulary gate (contribution-time).
    if (!legalRelationsFor(organizer).includes(relation)) {
      throw new Error(
        // ⚠ "an", not "a": both organizer values are vowel-initial
        // (`ordered` / `open`), so a fixed article is correct for the whole
        // closed vocabulary.
        `Relation '${relation}' is not valid on an ${organizer} board.`,
      );
    }
    const author = authorIdOf(actor);
    const entry = new Entry();
    entry.subject = parent.getSubject();
    entry.organizer = organizer;
    entry.parent = parent._id!;
    entry.relation = relation;
    entry.author = author;
    const stamped = await stampPost(body);
    entry.body = stamped.body;
    entry.source = body;
    entry.thread = threadOf(parent);
    // No vote seeding — argument entries are reputation-blind (up/down are
    // never read under the argument organizer).
    await entry.save();
    entry.short = await shortFor(entry._id!);
    await entry.save();
    await countReply(entry.thread, { objections: organizer === 'ordered' });
    await recordEvent({
      kind: 'argument-attached',
      subject: entry.subject,
      thread: entry.thread,
      entry: entry._id!,
      actor: author,
      data: { parent: parent._id, relation },
    });
    await noticeWrite(actor, entry, stamped, { parent });
    return entry;
  }

  /** See {@link ForumsApi.editBody}. */
  @CallSecurity(ForumsActorCallers)
  public async editBody(
    actor: Stuff,
    entry: Entry,
    body: string,
  ): Promise<Entry> {
    await refuseUnlessMayEdit(actor, entry);
    // ⭐ A lock freezes edits as well as replies (owner); a retracted post's
    // text is sealed, so there is nothing to edit.
    await refuseIfLocked(entry);
    if (entry.isRetracted()) throw new Refusal('entry-already-retracted');
    refuseIfModerated(actor, body);
    // Edit-in-place on the Entry; the prior body AND source are captured
    // into the append-only `'entry-edited'` event so the trail is lossless
    // (D5).
    const stamped = await stampPost(body);
    let priorBody = '';
    let priorSource = '';
    // ⭐ Written in the entry's turn on the entry as it stands NOW: a removal,
    // a retraction or a reply count that landed since is kept, never undone.
    const saved = await writeEntry(entry, (fresh) => {
      if (fresh.isRetracted()) throw new Refusal('entry-already-retracted');
      if (fresh.getRemoval() !== null) throw new Refusal('entry-removed');
      priorBody = fresh.getBody();
      priorSource = fresh.getSource();
      // The quote a reply opened with is not in its source: it stays.
      fresh.body = `${leadingQuote(priorBody)}${stamped.body}`;
      fresh.source = body;
      fresh.editedAt = new Date();
    });
    await recordEvent({
      kind: 'entry-edited',
      subject: saved.getSubject(),
      thread: threadOf(saved),
      entry: saved._id!,
      actor: authorIdOf(actor),
      data: { priorBody, priorSource },
    });
    // An edit tells only the people it newly names; a name it drops is not recalled.
    await noticeWrite(actor, saved, stamped, { parent: null, alreadyNamed: mentionedIn(priorBody) });
    return saved;
  }

  /**
   * ⭐ The markdown `actor` may edit `entry` from (D5) — what the edit box
   * opens on. Asked by the same rule as the edit (the author, or the pen at
   * the subject's path), so the source reaches nobody else; refuses
   * `not-entry-author` otherwise.
   */
  @CallSecurity(ForumsActorCallers)
  public async sourceToEdit(actor: Stuff, entry: Entry): Promise<string> {
    await refuseUnlessMayEdit(actor, entry);
    return entry.getSource();
  }

  /**
   * An entry's body rendered for the ACTING reader (the CLI read, D4):
   * spoilers over their ceiling deleted, over their appetite folded.
   */
  @CallSecurity(ForumsApiCallers)
  public async renderBody(entry: Entry): Promise<string> {
    const sealed = entry.sealedLine();
    if (sealed !== null) return Mml.compose`<em>${sealed}</em>`.toString();
    const rendered = await WikiApi.renderStamped(entry.getBody(), {
      policy: 'rich',
      path: entry.getSubject(),
    });
    return rendered.body;
  }

  // --- The Reddit basics (forums W4, D16) ----------------------------

  /**
   * ⭐ `forum retract` — its author takes a post back (D16): it reads
   * *retracted by its author*, its text (body, source, a root's title)
   * emptied and kept only in the append-only `entry-retracted` event.
   */
  @CallSecurity(ForumsActorCallers)
  public async retract(actor: Stuff, entry: Entry): Promise<ForumAnswer> {
    AccessApi.requireActor(actor);
    if (entry.getAuthor() !== authorIdOf(actor)) throw new Refusal('not-your-post');
    if (entry.isRetracted()) throw new Refusal('entry-already-retracted');
    await seal(actor, entry, 'entry-retracted', {});
    return { ok: true, reason: 'forum-retracted', facts: {} };
  }

  /**
   * ⭐ `forum remove` — the board's holder or a moderator whose seat reaches
   * the board removes a post (ruling G4): it reads *removed by a moderator —
   * <reason>*, sealed as a retraction is. The remover is kept in the event
   * only; no reader is told who.
   */
  @CallSecurity(ForumsActorCallers)
  public async remove(actor: Stuff, entry: Entry, reason: string): Promise<ForumAnswer> {
    AccessApi.requireActor(actor);
    const path = entry.getSubject();
    const why = reason.trim();
    // The view requires the reason; an empty one here is a caller's defect.
    if (!why) throw new Error('forum remove: a reason is required');
    // ⭐ The holder removing on their own board is the board's business — a
    // forum event only. A removal BY A SEAT is a moderation act (W5): it goes
    // on the moderation record exactly as `mod delete` does — a `delete` at
    // the board's node, counted in the seat's reversal rate — and the
    // record refuses it first if no grant of the seat reaches the board.
    if (!(await DocumentApi.mayWrite(actor, path))) {
      if (!(await ModerationApi.reaches(`channel:${path}`))) throw new Refusal('subject-no-pen', { path });
      const author = entry.getAuthor();
      const body = PlayerApi.findAvatarByPlayerId(author);
      const acted = await ModerationApi.act({
        act: 'delete',
        post: { entry: entry._id!, author, name: body !== undefined ? body.getName() : '' },
        node: `channel:${path}`,
        note: why,
      });
      if (acted instanceof Refusal) throw acted;
    }
    await seal(actor, entry, 'entry-removed', { reason: why });
    return { ok: true, reason: 'forum-removed', facts: { reason: why } };
  }

  /**
   * ⭐ `forum history` — every version of an entry, oldest first (D16): the
   * first version at its writing, one more per `entry-edited` event, the
   * last standing now. A sealed entry's versions show no text.
   */
  @CallSecurity(ForumsActorCallers)
  public async history(actor: Stuff, entry: Entry): Promise<EntryHistory> {
    await refuseUnlessMayPost(actor, await subjectOfEntry(entry));
    const edits = (await ForumEvent.find({ entry: entry._id!, kind: 'entry-edited' })).sort((a, b) => a.at - b.at);
    const sealed = entry.isSealed();
    const versions: EntryVersion[] = [];
    const total = edits.length + 1;
    for (let i = 0; i < total; i++) {
      const at = i === 0 ? entry.createdAt.getTime() : edits[i - 1]!.at;
      const current = i === total - 1;
      const typed = current ? entry.getSource() : String(edits[i]!.data.priorSource ?? '');
      versions.push({ v: i + 1, at, firstLine: sealed ? '' : firstLineOf(typed), current });
    }
    return { entry: entry._id!, versions };
  }

  /** ⭐ `forum pin` / `unpin` — the board's holder pins its thread to the top (D16). */
  @CallSecurity(ForumsActorCallers)
  public async pinThread(actor: Stuff, entry: Entry, on: boolean): Promise<ForumAnswer> {
    const root = await rootOf(entry);
    await refuseUnlessHolds(actor, root.getSubject());
    await writeEntry(root, (fresh) => {
      fresh.pinnedAt = on ? (fresh.pinnedAt ?? new Date()) : null;
    });
    await recordEvent({
      kind: 'thread-pinned',
      subject: root.getSubject(),
      thread: root._id!,
      entry: root._id!,
      actor: authorIdOf(actor),
      data: { pinned: on },
    });
    const facts = { title: root.getTitle(), board: await SubjectApi.nameFor(actor, root.getSubject()) };
    return { ok: true, reason: on ? 'forum-pinned' : 'forum-unpinned', facts };
  }

  /** ⭐ `forum lock` / `unlock` — no new replies, and no edits (D16; owner). */
  @CallSecurity(ForumsActorCallers)
  public async lockThread(actor: Stuff, entry: Entry, on: boolean): Promise<ForumAnswer> {
    const root = await rootOf(entry);
    await refuseUnlessHolds(actor, root.getSubject());
    await writeEntry(root, (fresh) => {
      fresh.state = on ? 'locked' : 'active';
    });
    await recordEvent({
      kind: 'thread-locked',
      subject: root.getSubject(),
      thread: root._id!,
      entry: root._id!,
      actor: authorIdOf(actor),
      data: { locked: on },
    });
    return { ok: true, reason: on ? 'forum-locked' : 'forum-unlocked', facts: { title: root.getTitle() } };
  }

  /**
   * ⭐ `forum move` — the holder moves a thread to another board they hold
   * (D16): every entry of the thread is rewritten to the new subject; votes
   * and reactions travel, keyed on the entries. The target names a board of
   * the thread's own organizer.
   */
  @CallSecurity(ForumsActorCallers)
  public async moveThread(actor: Stuff, entry: Entry, boardWord: string): Promise<ForumAnswer> {
    const root = await rootOf(entry);
    const from = root.getSubject();
    await refuseUnlessHolds(actor, from);
    const named = await resolveBoardImpl(actor, boardWord, root.getOrganizer());
    if (!named.ok) throw new Refusal(named.reason, named.facts as RefusalFacts);
    const to = named.board.subject.getPath();
    await refuseUnlessHolds(actor, to);
    const fromWords = await SubjectApi.nameFor(actor, from);
    if (to !== from) {
      for (const e of await Entry.find({ thread: root._id! })) {
        await writeEntry(e, (fresh) => {
          fresh.subject = to;
        });
      }
      for (const subject of [from, to]) {
        await recordEvent({
          kind: 'thread-moved',
          subject,
          thread: root._id!,
          entry: root._id!,
          actor: authorIdOf(actor),
          data: { from, to },
        });
      }
    }
    return {
      ok: true,
      reason: 'forum-moved',
      facts: { title: root.getTitle(), from: fromWords, to: await SubjectApi.nameFor(actor, to) },
    };
  }

  /**
   * ⭐ `forum flairs` — a board's flairs, listed for anyone who reads it;
   * `add` / `remove` its holder's (D16, ruling 2). A flair removed from the
   * list stays on the threads that carry it.
   */
  @CallSecurity(ForumsActorCallers)
  public async flairs(
    actor: Stuff,
    boardWord: string,
    change: { op: 'add' | 'remove'; flair: string } | null,
  ): Promise<ForumAnswer> {
    const named = await SubjectApi.resolve(actor, boardWord);
    if (!named.ok) throw new Refusal(named.reason, named.facts as RefusalFacts);
    const subject = named.subject;
    const board = subject.getLeaf();
    if (change === null) {
      const list = subject.flairs();
      return list.length === 0
        ? { ok: true, reason: 'forum-flairs-none', facts: { board } }
        : { ok: true, reason: 'forum-flairs', facts: { board, flairs: flairWords(list) } };
    }
    await refuseUnlessHolds(actor, subject.getPath());
    const flair = change.flair.trim();
    if (!flair) throw new Refusal('forum-no-flair', { board, flair, flairs: flairWords(subject.flairs()) });
    if (change.op === 'remove' && !subject.hasFlair(flair)) {
      throw new Refusal('forum-no-flair', { board, flair, flairs: flairWords(subject.flairs()) });
    }
    const next =
      change.op === 'add'
        ? subject.hasFlair(flair) ? [...subject.flairs()] : [...subject.flairs(), flair]
        : subject.flairs().filter((f) => f !== flair);
    await DocumentApi.save(subject.getPath(), 'subject', subject.withFlairs(next).toData());
    return {
      ok: true,
      reason: change.op === 'add' ? 'forum-flair-added' : 'forum-flair-removed',
      facts: { board, flair },
    };
  }

  /**
   * ⭐ `react <expression> --post <entry>` (D15, ruling G3): the reaction is
   * saved on the entry as the full emote — who, which emote, whom it was
   * aimed at, its glyph. Add is idempotent per emote; `remove` takes the
   * reactor's reaction with that emote back. One entry's reactions are
   * changed one at a time, each re-reading the entry inside its turn. An
   * ordered board is reputation-blind: no reactions there, as no votes.
   */
  @CallSecurity(ForumsActorCallers)
  public async react(actor: Stuff, entry: Entry, spec: EntryReactionSpec, remove: boolean): Promise<Entry> {
    AccessApi.requireActor(actor);
    await refuseUnlessMayPost(actor, await subjectOfEntry(entry));
    if (entry.getOrganizer() === 'ordered') throw new Refusal('forum-no-reactions');
    const who = actor.getIdentityPath();
    if (who === null) throw new Refusal('board-unowned');
    const glyph = spec.emote === FREE_FORM ? FREE_FORM_GLYPH : ((await SoulApi.resolve(spec.emote))?.emoji ?? spec.emote);
    return entryWrites.run(entry._id!, async () => {
      const fresh = (await Entry.findById(entry._id!)) ?? entry;
      const others = fresh.reactions.filter((r) => !(r.who === who && r.emote === spec.emote));
      const had = others.length !== fresh.reactions.length;
      if (remove) {
        if (!had) return fresh;
        fresh.reactions = others;
      } else {
        if (had) return fresh;
        const saved: EntryReaction = {
          who,
          emote: spec.emote,
          ...(spec.text !== undefined && spec.text !== '' ? { text: spec.text } : {}),
          ...(spec.target !== undefined ? { target: spec.target } : {}),
          glyph,
        };
        fresh.reactions = [...fresh.reactions, saved];
      }
      await fresh.save();
      await recordEvent({
        kind: 'entry-reacted',
        subject: fresh.getSubject(),
        thread: threadOf(fresh),
        entry: fresh._id!,
        actor: authorIdOf(actor),
        data: { glyph, removed: remove },
      });
      return fresh;
    });
  }

  /** See {@link ForumsApi.freshCounts}. */
  @CallSecurity(ForumsApiCallers)
  public async freshCounts(readTo: ReadonlyMap<string, number>): Promise<Map<string, number>> {
    const out = new Map<string, number>();
    if (readTo.size === 0) return out;
    // Only the replies after each mark are read — one query, by thread.
    const after = [...readTo].map(([thread, at]) => ({ thread, createdAt: { $gt: new Date(at) } }));
    for (const e of await Entry.find({ parent: { $ne: null }, $or: after })) {
      out.set(e.getThread(), (out.get(e.getThread()) ?? 0) + 1);
    }
    return out;
  }

  /** See {@link ForumsApi.entryStanding}. */
  @CallSecurity(ForumsApiCallers)
  public async entryStanding(id: string): Promise<EntryStanding> {
    if (!/^[0-9a-f]{24}$/i.test(id)) return 'gone';
    const entry = await Entry.findById<Entry>(id);
    // ⭐ Asked of the reader (the render runs as them): an entry they may
    // not read is `gone` to them — its removal or retraction is not theirs
    // to learn (the audit fix wave).
    if (entry === null || !(await AccessApi.mayRead(entry.getSubject()))) return 'gone';
    return entry.standing();
  }

  // --- Voting -------------------------------------------------------

  /** See {@link ForumsApi.castVote}. */
  @CallSecurity(ForumsActorCallers)
  public async castVote(
    actor: Stuff,
    entry: Entry,
    direction: VoteValue,
  ): Promise<Entry> {
    AccessApi.requireActor(actor);
    await refuseUnlessMayPost(actor, await subjectOfEntry(entry));
    if (entry.getOrganizer() === 'ordered') {
      // Principle 1: nothing is ranked under the argument organizer, so
      // there is no vote to cast (up/down are never read here).
      throw new Error('Voting is not available on an argument board.');
    }
    const voter = authorIdOf(actor);
    if (voter === entry.author) {
      // The author's auto-upvote row is locked.
      throw new Error('You cannot change the vote on your own entry.');
    }
    const existing = (await Vote.find({ entry: entry._id, voter }))[0] ?? null;
    let nextState: VoteState;
    if (existing && existing.value === direction) {
      // Toggle off → none.
      await existing.delete();
      nextState = null;
    } else if (existing) {
      existing.value = direction;
      await existing.save();
      nextState = direction;
    } else {
      const v = new Vote();
      v.entry = entry._id!;
      v.voter = voter;
      v.value = direction;
      await v.save();
      nextState = direction;
    }

    // Recompute the denormalized aggregate from the vote store, in the entry's turn.
    const counted = await writeEntry(entry, async (fresh) => {
      const all = await Vote.find({ entry: fresh._id });
      fresh.up = all.filter((v) => v.value === 'up').length;
      fresh.down = all.filter((v) => v.value === 'down').length;
    });
    entry.up = counted.up;
    entry.down = counted.down;

    await recordEvent({
      kind: 'vote-cast',
      subject: entry.getSubject(),
      thread: threadOf(entry),
      entry: entry._id!,
      actor: voter,
      data: { value: nextState, up: entry.up, down: entry.down },
    });
    return entry;
  }

  /** See {@link ForumsApi.getVoteState}. */
  @CallSecurity(ForumsApiCallers)
  public async getVoteState(entry: Entry, voter: string): Promise<VoteState> {
    const existing = (await Vote.find({ entry: entry._id, voter }))[0] ?? null;
    return existing ? existing.value : null;
  }

  /** See {@link ForumsApi.getEntry}. */
  @CallSecurity(ForumsApiCallers)
  public async getEntry(id: string): Promise<Entry | null> {
    // A word a player typed that is no entry id names no entry (`forum reply
    // xyz` died in the driver's ObjectId with a controller-error).
    if (!/^[0-9a-f]{24}$/i.test(id)) return null;
    return Entry.findById(id);
  }

  /** See {@link ForumsApi.findEntry}. */
  @CallSecurity(ForumsApiCallers)
  public async findEntry(asTyped: string): Promise<EntryFound> {
    const typed = asTyped.trim().replace(/^#/, '').replace(/(…|\.\.\.)$/, '').toLowerCase();
    const none: EntryFound = { ok: false, reason: 'forum-no-such-entry', facts: { entry: asTyped.trim() } };
    if (!/^[0-9a-f]{4,24}$/.test(typed)) return none;
    const readable = async (e: Entry): Promise<boolean> => AccessApi.mayRead(e.getSubject());
    if (typed.length === 24) {
      const entry = await Entry.findById<Entry>(typed);
      return entry !== null && (await readable(entry)) ? { ok: true, entry } : none;
    }
    // ⭐ A short id names the one entry written with it (forums, after W5);
    // otherwise the typed word is the start of some short ids — the readable
    // ones it starts are the entries it may name. Both reads ride the
    // `short` index.
    const exact = await Entry.find<Entry>({ short: typed }, { limit: 2 });
    for (const e of exact) if (await readable(e)) return { ok: true, entry: e };
    // ⭐ Readability is asked BEFORE the cap (the audit fix wave): the
    // short ids are read in order, a page at a time, until the reader has
    // ENTRY_PREFIX_SCAN entries they may read or there are no more — so
    // unreadable entries sharing the start never hide a readable one.
    const hits: Entry[] = [];
    let after = '';
    for (;;) {
      const short = after === '' ? { $regex: `^${typed}` } : { $regex: `^${typed}`, $gt: after };
      const page = await Entry.find<Entry>({ short }, { sort: { short: 1 }, limit: ENTRY_PREFIX_SCAN });
      for (const e of page) if (hits.length < ENTRY_PREFIX_SCAN && (await readable(e))) hits.push(e);
      if (page.length < ENTRY_PREFIX_SCAN || hits.length >= ENTRY_PREFIX_SCAN) break;
      after = page[page.length - 1]!.getShort();
    }
    if (hits.length === 1) return { ok: true, entry: hits[0]! };
    if (hits.length === 0) return none;
    const shorts = hits.map((e) => e.getShort());
    const choices = hits.map((e, i) => `#${shorts[i]} (${e.getSubject().slice(e.getSubject().lastIndexOf('/') + 1)})`);
    const writes = shorts.map((sh) => `#${sh}`);
    return {
      ok: false,
      reason: 'entry-ambiguous',
      facts: {
        prefix: typed,
        choices: choices.join(', '),
        writes: writes.length === 2 ? writes.join(' or ') : `${writes.slice(0, -1).join(', ')} or ${writes[writes.length - 1]}`,
      },
    };
  }

  /** See {@link ForumsApi.readBoard}. */
  @CallSecurity(ForumsApiCallers)
  public async readBoard(board: BoardView, sort: EntrySort = 'new'): Promise<Entry[]> {
    const threads = await Entry.find({ ...boardKey(board), parent: null });
    // ⭐ A pinned thread stays first (D16), newest pin first; then the sort.
    const pinned = threads
      .filter((t) => t.isPinned())
      .sort((a, b) => b.pinnedAt!.getTime() - a.pinnedAt!.getTime());
    return [...pinned, ...sortEntries(threads.filter((t) => !t.isPinned()), sort)];
  }

  /** See {@link ForumsApi.readThread}. */
  @CallSecurity(ForumsApiCallers)
  public async readThread(
    root: Entry,
    sort: EntrySort = 'new',
  ): Promise<ThreadView> {
    // The post-tree is the subtree of entries DESCENDED from this root —
    // not every comment in the board. Collect descendants by walking the
    // parent edges, then sort siblings within each parent. Order is
    // parent-before-child so the client can build the nesting in one pass.
    // ⭐ One indexed read of the thread's own entries (`thread` = its root).
    const all = await Entry.find({ thread: root._id! });
    const childrenOf = new Map<string, Entry[]>();
    for (const e of all) {
      if (e.parent === null) continue;
      const arr = childrenOf.get(e.parent) ?? [];
      arr.push(e);
      childrenOf.set(e.parent, arr);
    }
    const posts: Entry[] = [];
    const walk = (parentId: string): void => {
      for (const child of sortEntries(childrenOf.get(parentId) ?? [], sort)) {
        posts.push(child);
        walk(child._id!);
      }
    };
    walk(root._id!);
    return { root, posts };
  }

  /** See {@link ForumsApi.displayScoreFor}. */
  @CallSecurity(ForumsApiCallers)
  public async displayScoreFor(entry: Entry): Promise<number | null> {
    return displayScoreFor(entry);
  }

  // --- The argument lens (the neutral default reading) ---------------

  /** See {@link ForumsApi.readArgumentLens}. The whole board's claim-graph. */
  @CallSecurity(ForumsApiCallers)
  public async readArgumentLens(board: BoardView): Promise<ArgumentLensNode[]> {
    const all = await Entry.find(boardKey(board));
    return buildArgumentLens(all, null);
  }

  /**
   * See {@link ForumsApi.openObjectionsOf}: each ordered board's open
   * objections, summed over its thread ROOTS — the count each root keeps
   * (`Entry.openObjections`, written where a claim is attached), never a
   * read of every argument (P36). One query over the boards' roots.
   */
  @CallSecurity(ForumsApiCallers)
  public async openObjectionsOf(subjects: readonly Subject[]): Promise<Map<string, number>> {
    const paths = subjects.filter((s) => s.hasSurface('ordered-forum')).map((s) => s.getPath());
    const out = new Map<string, number>();
    if (paths.length === 0) return out;
    for (const path of paths) out.set(path, 0);
    for (const root of await Entry.find({ subject: { $in: paths }, organizer: 'ordered', parent: null })) {
      out.set(root.getSubject(), (out.get(root.getSubject()) ?? 0) + root.getOpenObjections());
    }
    return out;
  }

  /** See {@link ForumsApi.readArgumentThread}. The subtree rooted at `root`. */
  @CallSecurity(ForumsApiCallers)
  public async readArgumentThread(root: Entry): Promise<ArgumentLensNode[]> {
    const all = await Entry.find({ subject: root.getSubject(), organizer: root.getOrganizer() });
    return buildArgumentLens(all, root._id ?? null);
  }

  // --- Thread promotion: a fork is a child path (D23) ----------------

  /** See {@link ForumsApi.promoteThread}. */
  @CallSecurity(ForumsActorCallers)
  public async promoteThread(
    actor: Stuff,
    thread: Entry,
    threadName: string,
  ): Promise<SubjectAnswer> {
    AccessApi.requireActor(actor);
    if (!thread.isRoot()) {
      throw new Error('Only a thread root can be promoted.');
    }
    const answer = await SubjectApi.fork(actor, thread.getSubject(), threadName);
    if (!answer.ok) return answer;
    await writeEntry(thread, (fresh) => {
      fresh.promotedTo = answer.path;
    });
    thread.promotedTo = answer.path;
    await recordEvent({
      kind: 'thread-promoted',
      subject: thread.getSubject(),
      thread: thread._id!,
      entry: thread._id!,
      actor: authorIdOf(actor),
      data: { promotedTo: answer.path },
    });
    return answer;
  }

  // --- The mature → vote seam ---------------------------------------

  /** See {@link ForumsApi.matureArgument}. */
  @CallSecurity(ForumsActorCallers)
  public async matureArgument(actor: Stuff, board: BoardView): Promise<void> {
    AccessApi.requireActor(actor);
    if (!(await DocumentApi.mayWrite(actor, board.subject.getPath()))) {
      throw new Refusal('subject-no-pen', { path: board.subject.getPath() });
    }
    // The decoupled handoff: emit a `mature` event and bind NOTHING. Keys
    // carry the spine (the earliest root) so a thread subscription
    // re-resolves too.
    const roots = await Entry.find({ ...boardKey(board), parent: null });
    const spine =
      roots.sort(
        (a, b) => a.createdAt.getTime() - b.createdAt.getTime(),
      )[0] ?? null;
    await recordEvent({
      kind: 'mature',
      subject: board.subject.getPath(),
      thread: spine?._id ?? '',
      entry: spine?._id ?? '',
      actor: authorIdOf(actor),
      data: {},
    });
  }
}

// ---------------------------------------------------------------------------
// Helpers (module-private, off-class).
// ---------------------------------------------------------------------------

/** The board a word names (G3) — see {@link ForumsApi.resolveBoard}. */
async function resolveBoardImpl(actor: Stuff, word: string, organizer?: BoardOrganizer): Promise<BoardNamed> {
  const named = await SubjectApi.resolve(actor, word);
  if (!named.ok) return named;
  const lit = named.subject.boardOrganizer(organizer);
  if (lit === null) {
    // Asked for the ordered board of a subject whose board is open.
    const reason = organizer === 'ordered' && named.subject.boardOrganizer() !== null
      ? 'forum-not-ordered'
      : 'forum-no-board';
    return { ok: false, reason, facts: { word } };
  }
  return { ok: true, board: { subject: named.subject, organizer: lit } };
}

/** The catalog word a free-form reaction is saved under (the reaction registry's own key). */
const FREE_FORM = 'free-form';
/** What a free-form reaction's chip shows — it has no emote of its own. */
const FREE_FORM_GLYPH = '💬';

/**
 * ⭐ One entry's read-modify-writes at a time (D15; the /finalize audit) —
 * its reactions, a root's reply count, an edit, a seal, a pin, a lock, a
 * move, a vote tally. EVERY write of an existing entry goes through
 * {@link writeEntry}: a save of a copy read earlier would write back
 * whatever another turn changed since.
 */
const entryWrites = new SerialQueue();

/**
 * Change `entry` in its own turn: read fresh, `change` it, save it. A
 * refusal thrown by `change` writes nothing. ⚠ `change` must not queue on
 * the same entry (it would wait on itself).
 */
async function writeEntry(entry: Entry, change: (fresh: Entry) => void | Promise<void>): Promise<Entry> {
  return entryWrites.run(entry._id!, async () => {
    const fresh = (await Entry.findById<Entry>(entry._id!)) ?? entry;
    await change(fresh);
    await fresh.save();
    return fresh;
  });
}

/** A board's flairs as a line reads them: `proposal · question · news`. */
function flairWords(flairs: readonly string[]): string {
  return flairs.length === 0 ? 'none' : flairs.join(' · ');
}

/** The first non-empty line of what was typed, as `forum history` shows a version. */
function firstLineOf(typed: string): string {
  return typed.split('\n').map((l) => l.trim()).find((l) => l !== '') ?? '';
}

/** The root of the thread `entry` is in — itself on a root. */
async function rootOf(entry: Entry): Promise<Entry> {
  if (entry.isRoot()) return entry;
  return (await Entry.findById(entry.getThread())) ?? entry;
}

/** ⭐ A locked thread takes no reply and no edit (D16; owner: a lock freezes edits too). */
async function refuseIfLocked(entry: Entry): Promise<void> {
  if ((await rootOf(entry)).isLocked()) throw new Refusal('thread-locked');
}

/** Only whoever holds the pen at `path` — a board's holder (D16). */
async function refuseUnlessHolds(actor: Stuff, path: string): Promise<void> {
  AccessApi.requireActor(actor);
  if (!(await DocumentApi.mayWrite(actor, path))) throw new Refusal('subject-no-pen', { path });
}

/**
 * ⭐ Seal an entry's text (D16): its body and source emptied, the sealed
 * text kept only in the append-only event — the log courts read. A
 * retraction and a removal are one mechanism, told apart by the event.
 */
async function seal(
  actor: Stuff,
  entry: Entry,
  kind: 'entry-retracted' | 'entry-removed',
  data: Record<string, unknown>,
): Promise<void> {
  let priorBody = '';
  let priorSource = '';
  // ⭐ In the entry's turn, on the entry as it stands now (the /finalize
  // audit): an edit or a reply count racing the seal is never lost.
  await writeEntry(entry, (fresh) => {
    if (kind === 'entry-retracted' && fresh.isRetracted()) throw new Refusal('entry-already-retracted');
    priorBody = fresh.getBody();
    priorSource = fresh.getSource();
    if (kind === 'entry-retracted') fresh.retractedAt = new Date();
    else fresh.removed = { reason: String(data.reason ?? ''), at: Date.now() };
    fresh.body = '';
    fresh.source = '';
  });
  await recordEvent({
    kind,
    subject: entry.getSubject(),
    thread: threadOf(entry),
    entry: entry._id!,
    actor: authorIdOf(actor),
    data: { ...data, priorBody, priorSource },
  });
}

/**
 * ⭐ The `<quote>` a reply opens with (forums N5): the quoted entry's body
 * as it stands now — its own quotes dropped, so quotes never nest — with
 * whose words (the name as it reads now, a caption: P31) and which version
 * (its last edit, else its writing). A quote reaches only what everyone
 * reading the reply may read: an entry on another board is quoted only
 * when that board is public, else it is no entry the reply can name.
 */
async function quoteOf(quoted: Entry, replyBoard: string): Promise<string> {
  const board = quoted.getSubject();
  if (board !== replyBoard && (await SubjectApi.readersWord(board)) !== 'public') {
    throw new Refusal('forum-no-such-entry', { entry: quoted._id ?? '' });
  }
  const author = quoted.getAuthor();
  const live = author ? PlayerApi.findAvatarByPlayerId(author) : undefined;
  const name = live ? live.getNameInFull() || live.getPresentation() : author ? ((await PlayerApi.nameInFullOf(author)) ?? '') : '';
  const at = (quoted.getEditedAt() ?? quoted.createdAt).getTime();
  const words = Mml.parseTree(quoted.getBody()).filter((n) => !(n.kind === 'tag' && n.tag === 'quote'));
  return Mml.serialize([
    { kind: 'tag', tag: 'quote', attrs: { entry: quoted._id ?? '', author: name, at: String(at) }, children: words },
  ]);
}

/** The `<quote>` a stored body opens with, serialized, or '' — what an edit keeps. */
function leadingQuote(body: string): string {
  const first = Mml.parseTree(body)[0];
  return first !== undefined && first.kind === 'tag' && first.tag === 'quote' ? Mml.serialize([first]) : '';
}

/** The most readable entries a typed start of short ids names (and the page it is read in). */
const ENTRY_PREFIX_SCAN = 25;
/** The shortest a short id may be. */
const ENTRY_SHORT_MIN = 4;

/**
 * ⭐ A new entry's short id (forums, after W5: *"Short from the random
 * end"*): the fewest characters from the END of its id — the counter and
 * random bytes, never the timestamp every neighbour shares — that no entry
 * already carries, 4 at least. Asked of the `short` index, one read per
 * length tried (almost always one).
 */
async function shortFor(id: string): Promise<string> {
  for (let k = ENTRY_SHORT_MIN; k < id.length; k++) {
    const code = id.slice(-k);
    if ((await Entry.find<Entry>({ short: code }, { limit: 1 })).length === 0) return code;
  }
  return id;
}

function authorIdOf(actor: Stuff): string {
  return PlayerApi.isAvatarStuff(actor) ? actor.getPlayerId() : actor.stuffId;
}

/**
 * The dual-write: append the durable `forum_events` row (silent), then
 * fire the transient `ForumEventFired` on `EventApi` — independent
 * siblings, **persist-then-fire** so no listener sees a live event whose
 * row hasn't landed. Off-class so the mutation methods reach it without
 * an intra-singleton self-call (which the FromModule gate would deny).
 */
async function recordEvent(
  p: Omit<ForumEventPayload, 'at'> & { kind: ForumEventKind },
): Promise<void> {
  const at = Date.now();
  const payload: ForumEventPayload = { ...p, at };
  const row = new ForumEvent();
  row.subject = payload.subject;
  row.thread = payload.thread;
  row.entry = payload.entry;
  row.kind = payload.kind;
  row.actor = payload.actor;
  row.at = at;
  row.data = payload.data;
  await row.save(); // durable twin — silent (no change-stream).
  EventApi.fire(new ForumEventFired(payload)); // live feed — persists nothing.
}

/**
 * ⭐ Who a forum write tells (forums D8), after it is saved: each person the
 * body names; on a reply, the author of the entry it answers; and the
 * people following the board — loaded readers holding a followed
 * subscription to its subject — that a reply moves a thread for. Each is
 * told once per write, the writer never; `SocialApi.notice` skips an NPC
 * and a reader who blocks the writer. A new thread moves no thread anybody
 * follows yet; an edit (`alreadyNamed`) tells only the people it adds.
 */
async function noticeWrite(
  actor: Stuff,
  entry: Entry,
  stamped: StampDone,
  opts: { parent: Entry | null; alreadyNamed?: ReadonlySet<string> },
): Promise<void> {
  const sender = actor.getIdentityPath();
  if (sender === null) return;
  const subject = await subjectOfEntry(entry);
  const place = entry.getSubject();
  const placeWords = subject?.getLeaf() ?? place.slice(place.lastIndexOf('/') + 1);
  // The name opens the notice's line, so it reads with its capital (as a channel line's does).
  const name = MixinApi.isNamed(actor) && actor.getName() ? actor.getNameInFull() : actor.getPresentation();
  const fromWords = `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  const text = Mml.flatten(stamped.body, 'folded');
  const facts = { who: fromWords, where: placeWords };
  const told = new Set<string>([sender, ...(opts.alreadyNamed ?? [])]);
  const opens = { runs: `forum read ${entry._id ?? ''}`, post: entry._id ?? '' };
  for (const who of stamped.mentions) {
    if (told.has(who)) continue;
    told.add(who);
    await SocialApi.notice(who, {
      kind: '/platform/news/mentions',
      reason: 'notify-mentioned',
      facts,
      from: sender,
      place,
      excerpt: text,
      opens,
    });
  }
  if (opts.parent === null || opts.alreadyNamed !== undefined) return;
  const answered = identityOfAuthor(opts.parent.getAuthor());
  if (answered !== null && !told.has(answered)) {
    told.add(answered);
    await SocialApi.notice(answered, {
      kind: '/platform/news/replies',
      reason: 'notify-replied',
      facts,
      from: sender,
      place,
      excerpt: text,
      opens,
    });
  }
  if (subject === null) return;
  const root = entry.getThread() === entry._id ? entry : await Entry.findById(entry.getThread());
  const title = root?.getTitle() ?? placeWords;
  // ⭐ The follower record (one indexed read, offline followers included) —
  // those who may read the board now; the notice files for an absent one.
  for (const who of await SubjectApi.followersOf(place)) {
    if (told.has(who)) continue;
    told.add(who);
    await SocialApi.notice(who, {
      kind: '/platform/news/followed',
      reason: 'notify-followed',
      facts: { title },
      from: sender,
      place,
      thread: entry.getThread(),
      opens,
    });
  }
}


/**
 * ⭐ A reply was written under the thread `rootId`: its root's reply count
 * moves (the audit fix wave) — the root read fresh and written in the
 * root's turn, so two replies at once both count. On an argument board
 * (`objections`) the root's open objections are counted again in the same
 * turn, from the thread, by the rule the lens rows flag — so two claims at
 * once on one objection never both decide it was open.
 */
async function countReply(rootId: string, opts: { objections?: boolean } = {}): Promise<void> {
  await entryWrites.run(rootId, async () => {
    const root = await Entry.findById<Entry>(rootId);
    if (root === null) return;
    root.replies += 1;
    if (opts.objections) {
      const thread = await Entry.find<Entry>({ thread: rootId });
      root.openObjections = buildArgumentLens(thread, rootId).filter((n) => n.openObjection).length;
    }
    await root.save();
  });
}

/** The people a stamped body names — the `who` of each `<mention>`. */
function mentionedIn(body: string): Set<string> {
  const out = new Set<string>();
  const walk = (nodes: readonly MmlNode[]): void => {
    for (const n of nodes) {
      if (n.kind !== 'tag') continue;
      if (n.tag === 'mention' && n.attrs.who) out.add(n.attrs.who);
      walk(n.children);
    }
  };
  walk(Mml.parseTree(body));
  return out;
}

/** The identity path of an entry's author — a player's; an NPC author (a stuff id) has none. */
function identityOfAuthor(author: string): string | null {
  const path = `${AVATAR_IDENTITY_PREFIX}${author}`;
  return PlayerApi.isAvatarIdentityPath(path) ? path : null;
}

/** Create the author's locked auto-upvote row for a fresh entry. */
async function seedAuthorVote(entryId: string, author: string): Promise<void> {
  const v = new Vote();
  v.entry = entryId;
  v.voter = author;
  v.value = 'up';
  await v.save();
}

/**
 * The thread an entry is in: its root's id (its own on a root), stamped at
 * the write. ⚠ Rows written before `thread` existed have none —
 * `forum_entries` is reset at deploy (P22), not read around.
 */
function threadOf(entry: Entry): string {
  return entry.getThread();
}

/**
 * ⭐ Who may edit an entry, and read its source (D5): the author, or
 * whoever holds the subject's path (controller-liquidity D9: asked here,
 * of the actor, not in the controller).
 */
async function refuseUnlessMayEdit(actor: Stuff, entry: Entry): Promise<void> {
  AccessApi.requireActor(actor);
  if (
    entry.getAuthor() !== authorIdOf(actor) &&
    !(await DocumentApi.mayWrite(actor, entry.getSubject()))
  ) {
    throw new Refusal('not-entry-author');
  }
}

/** The query that finds one board's entries. */
function boardKey(board: BoardView): { subject: string; organizer: BoardOrganizer } {
  return { subject: board.subject.getPath(), organizer: board.organizer };
}

/** The subject an entry is posted on, or null when it no longer exists. */
async function subjectOfEntry(entry: Entry): Promise<Subject | null> {
  return SubjectApi.subjectAt(entry.getSubject());
}

/** The board an entry is on, or null when its subject is gone. */
async function boardOfEntry(entry: Entry): Promise<BoardView | null> {
  const subject = await subjectOfEntry(entry);
  return subject ? { subject, organizer: entry.getOrganizer() } : null;
}

/**
 * ⭐ The board's audience gate, asked of the actor at the write
 * (controller-liquidity D9): the subject's readers, and a closed subject
 * refuses. Fail-closed: a subject that no longer exists refuses.
 */
async function refuseUnlessMayPost(actor: Stuff, subject: Subject | null): Promise<void> {
  // who is acting must be who is named (call-security pass D5)
  AccessApi.requireActor(actor);
  if (!subject) throw new Refusal('board-unowned');
  const refused = await SubjectApi.mayPost(actor, subject, 'open-forum');
  if (refused !== null) throw refused;
}

/**
 * Sort entries by a popularity ordering. The server ALWAYS ranks on true
 * scores (the anti-snowball gate is display-only — see `displayScoreFor`).
 *   - `new` — newest first.
 *   - `top` — net score (`up − down`) desc.
 *   - `hot` — `sign(net)·log10(max(|net|,1)) + ageSeconds/45000` desc
 *     (exact constants are deferred tuning).
 *   - `controversial` — high volume + balanced up/down.
 */
function sortEntries(entries: Entry[], mode: EntrySort): Entry[] {
  const list = [...entries];
  switch (mode) {
    case 'top':
      return list.sort((a, b) => b.getScore() - a.getScore());
    case 'hot':
      return list.sort((a, b) => hotScore(b) - hotScore(a));
    case 'controversial':
      return list.sort(
        (a, b) => controversyScore(b) - controversyScore(a),
      );
    case 'new':
    default:
      return list.sort(
        (a, b) => b.createdAt.getTime() - a.createdAt.getTime(),
      );
  }
}

/** Valence display order within a parent's children (structural, not ranked). */
const VALENCE_ORDER: Record<EntryRelation, number> = {
  supports: 0,
  'objects-to': 1,
  'responds-to': 2,
  reply: 3,
};

/**
 * Build the **neutral default lens** from a flat entry set: the spine /
 * root(s) first, then each node's children **grouped by valence**
 * (Supporting → Objections → Questions), chronological within a group —
 * **never by score**. Parent-before-child so the client nests in one pass.
 * `openObjection` is an `objects-to` with no answering child (the triage
 * cue + convergence signal). The "dumb store, smart consumers" idiom:
 * everything is derived from pure relations, nothing read from `up`/`down`
 * and no display-order stored on the Entry.
 *
 * `fromId === null` → the whole board (every root + its subtree);
 * otherwise the subtree rooted at `fromId` (inclusive).
 */
function buildArgumentLens(
  all: Entry[],
  fromId: string | null,
): ArgumentLensNode[] {
  const childrenOf = new Map<string, Entry[]>();
  for (const e of all) {
    if (e.parent === null) continue;
    const arr = childrenOf.get(e.parent) ?? [];
    arr.push(e);
    childrenOf.set(e.parent, arr);
  }
  const sortChildren = (list: Entry[]): Entry[] =>
    [...list].sort(
      (a, b) =>
        VALENCE_ORDER[a.relation] - VALENCE_ORDER[b.relation] ||
        a.createdAt.getTime() - b.createdAt.getTime(),
    );
  const isOpenObjection = (e: Entry): boolean =>
    e.relation === 'objects-to' &&
    (childrenOf.get(e._id!)?.length ?? 0) === 0;

  const out: ArgumentLensNode[] = [];
  const emit = (e: Entry): void => {
    out.push({ entry: e, openObjection: isOpenObjection(e) });
    for (const child of sortChildren(childrenOf.get(e._id!) ?? [])) emit(child);
  };

  if (fromId === null) {
    const roots = all
      .filter((e) => e.parent === null)
      .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
    for (const root of roots) emit(root);
  } else {
    const root = all.find((e) => e._id === fromId);
    if (root) emit(root);
  }
  return out;
}

function hotScore(e: Entry): number {
  const net = e.getScore();
  const sign = net > 0 ? 1 : net < 0 ? -1 : 0;
  const order = Math.log10(Math.max(Math.abs(net), 1));
  const seconds = e.createdAt.getTime() / 1000;
  return sign * order + seconds / 45000;
}

function controversyScore(e: Entry): number {
  if (e.up <= 0 || e.down <= 0) return 0;
  const magnitude = e.up + e.down;
  const balance = Math.min(e.up, e.down) / Math.max(e.up, e.down);
  return magnitude * balance;
}

const DEFAULT_MIN_VOTES = 5;
const DEFAULT_MIN_MINUTES = 30;

/**
 * The anti-snowball gate (DISPLAY-ONLY): the true net score once the
 * entry has accumulated K votes OR aged T minutes, else `null` (the
 * client renders a placeholder). Server ranking is unaffected — it always
 * sorts on the true score. K / T come from app-settings.
 */
function displayScoreFor(entry: Entry, now: number = Date.now()): number | null {
  const minVotes = settingNumber(
    'forums.antiSnowball.minVotes',
    DEFAULT_MIN_VOTES,
  );
  const minMinutes = settingNumber(
    'forums.antiSnowball.minMinutes',
    DEFAULT_MIN_MINUTES,
  );
  const totalVotes = entry.up + entry.down;
  const ageMinutes = (now - entry.createdAt.getTime()) / 60000;
  if (totalVotes >= minVotes || ageMinutes >= minMinutes) {
    return entry.getScore();
  }
  return null;
}

/** Read a numeric app-setting, falling back to `fallback` on any miss. */
function settingNumber(key: string, fallback: number): number {
  try {
    const raw = AppApi.setting(key);
    const n = Number(raw);
    return Number.isFinite(n) ? n : fallback;
  } catch {
    return fallback;
  }
}

/**
 * The organizer-scoped relation vocabulary — the single source of truth
 * for which edges a board accepts. Popularity uses only `'reply'`;
 * argument uses the three typed claim-graph edges. Enforced at
 * contribution time (`reply` / `attachClaim`).
 */
function legalRelationsFor(organizer: BoardOrganizer): EntryRelation[] {
  return organizer === 'ordered'
    ? ['supports', 'objects-to', 'responds-to']
    : ['reply'];
}
