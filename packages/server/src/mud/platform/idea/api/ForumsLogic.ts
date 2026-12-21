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
import { Refusal } from '../../../lib/errors';
import Entry, { type EntryRelation } from '../../../lib/forum/Entry';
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
} from '../../../api/forums';
import { AccessApi } from '../../../api/access';
import { ModerationNode } from '../../../lib/moderation/ModerationNode';
import { SocialApi } from '../../../api/social';
import { Mml, type MmlNode } from '../../../api/mml';
import { AVATAR_IDENTITY_PREFIX } from '../../../lib/character/Estate';
import type { StampDone } from '../../../lib/wiki/render';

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
async function stampPost(source: string): Promise<StampDone> {
  const stamped = await WikiApi.stamp(source, { policy: 'rich' });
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
  ): Promise<Entry> {
    AccessApi.requireActor(actor);
    await refuseUnlessMayPost(actor, board.subject);
    refuseIfModerated(actor, `${title}\n${body}`);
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
    const stamped = await stampPost(body);
    entry.body = stamped.body;
    entry.source = body;
    entry.up = isArgument ? 0 : 1; // auto-upvote own (popularity only).
    await entry.save();
    // A root is its own thread — known only once the row has its id.
    entry.thread = entry._id!;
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
  ): Promise<Entry> {
    AccessApi.requireActor(actor);
    await refuseUnlessMayPost(actor, await subjectOfEntry(parent));
    refuseIfModerated(actor, body);
    if (parent.getState() === 'locked') {
      throw new Error('That thread is locked.');
    }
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
    const stamped = await stampPost(body);
    entry.body = stamped.body;
    entry.source = body;
    entry.thread = threadOf(parent);
    entry.up = 1; // auto-upvote own.
    await entry.save();
    await seedAuthorVote(entry._id!, author);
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
    if (parent.getState() === 'locked') {
      throw new Error('That claim is locked.');
    }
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
    refuseIfModerated(actor, body);
    // Edit-in-place on the Entry; the prior body AND source are captured
    // into the append-only `'entry-edited'` event so the trail is lossless
    // (D5).
    const priorBody = entry.getBody();
    const priorSource = entry.getSource();
    const stamped = await stampPost(body);
    entry.body = stamped.body;
    entry.source = body;
    entry.editedAt = new Date();
    await entry.save();
    await recordEvent({
      kind: 'entry-edited',
      subject: entry.getSubject(),
      thread: threadOf(entry),
      entry: entry._id!,
      actor: authorIdOf(actor),
      data: { priorBody, priorSource },
    });
    // An edit tells only the people it newly names; a name it drops is not recalled.
    await noticeWrite(actor, entry, stamped, { parent: null, alreadyNamed: mentionedIn(priorBody) });
    return entry;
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
    const rendered = await WikiApi.renderStamped(entry.getBody(), {
      policy: 'rich',
      path: entry.getSubject(),
    });
    return rendered.body;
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

    // Recompute the denormalized aggregate from the vote store.
    const all = await Vote.find({ entry: entry._id });
    entry.up = all.filter((v) => v.value === 'up').length;
    entry.down = all.filter((v) => v.value === 'down').length;
    await entry.save();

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

  /** See {@link ForumsApi.readBoard}. */
  @CallSecurity(ForumsApiCallers)
  public async readBoard(board: BoardView, sort: EntrySort = 'new'): Promise<Entry[]> {
    const threads = await Entry.find({ ...boardKey(board), parent: null });
    return sortEntries(threads, sort);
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
    thread.promotedTo = answer.path;
    await thread.save();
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
  const name = MixinApi.isNamed(actor) && actor.getName() ? actor.getName() : actor.getPresentation();
  const fromWords = `${name.charAt(0).toUpperCase()}${name.slice(1)}`;
  const text = Mml.flatten(stamped.body);
  const base = { sender, anonymous: false, fromWords, place, placeWords };
  const told = new Set<string>([sender, ...(opts.alreadyNamed ?? [])]);
  for (const who of stamped.mentions) {
    if (told.has(who)) continue;
    told.add(who);
    await SocialApi.notice(who, { ...base, kind: 'mention', text });
  }
  if (opts.parent === null || opts.alreadyNamed !== undefined) return;
  const answered = identityOfAuthor(opts.parent.getAuthor());
  if (answered !== null && !told.has(answered)) {
    told.add(answered);
    await SocialApi.notice(answered, { ...base, kind: 'reply', text });
  }
  if (subject === null) return;
  const root = entry.getThread() === entry._id ? entry : await Entry.findById(entry.getThread());
  const threadTitle = root?.getTitle() ?? '';
  const followers = PlayerApi.getAllAvatars().filter(
    (a) => a.getSubjectSubscription(place)?.followed === true,
  );
  for (const reader of await SubjectApi.audienceOf(subject, followers)) {
    const who = reader.getIdentityPath();
    if (who === null || told.has(who)) continue;
    told.add(who);
    await SocialApi.notice(who, { ...base, kind: 'followed', thread: entry.getThread(), threadTitle });
  }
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
  const refused = await SubjectApi.mayPost(actor, subject);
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
