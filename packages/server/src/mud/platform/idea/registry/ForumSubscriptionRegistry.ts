/**
 * ForumSubscriptionRegistry — a forum-specific **document-change
 * observer**, its own thing.
 *
 * It listens on the in-process `EventApi` bus for `ForumEventFired`
 * (fired by `ForumsLogic.record` after the durable `forum_events` row
 * lands — persist-then-fire), routes the event through a dependency index
 * (subject path / thread), `setImmediate`-batches the dirty subscriptions,
 * and **re-resolves the subject and `Entry` documents** for each
 * subscription's scope → diff → delta. ⭐ Every read is the VIEWER's: a
 * subject's readers are asked for the subscriber (`AccessApi.mayReadAs`),
 * not for whoever happens to be acting when the forum moves (the floor
 * build, D22). It does NOT tail Mongo; the
 * `forum_events` log is the durable twin, read only for history/audit.
 *
 * **Independent of MQL-subscription.** This is informed by
 * `MqlSubscriptionRegistry`'s observer *pattern* (registry + dirty-batch
 * + diff) but shares **no code** with it — MQL-sub observes the Stuff
 * world-tree by re-resolving a query; this observes Documents by
 * re-reading them. `MqlSubscriptionRegistry` is **not touched**, so its
 * no-regression constraint is trivially met (two independent observers
 * over different data; the only overlap is the pattern itself).
 *
 * A generic "watch a collection for changes" abstraction is latent and
 * deliberately deferred (no second consumer yet to shape the seam) — this
 * instance is kept clean so it *can* seed it later.
 *
 * Not persisted; seed YAML is `{ class: /platform/idea/registry/ForumSubscriptionRegistry,
 * data: {} }`.
 */

import { Idea } from '../../../lib/stuff/Idea';
import type { VetoResult } from '../../../lib/errors';
import type { EvictionContext } from '../../../lib/stuff/Stuff';
import { CallSecurity } from '../../../lib/security/decorators';
import { SecurityApi } from '../../../api/security';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { EventApi } from '../../../api/event';
import { MixinApi } from '../../../api/mixin';
import { ForumsApi } from '../../../api/forums';
import { PlayerApi } from '../../../api/player';
import { ForumEventFired } from '../../../lib/forum/ForumEvent';
import type Entry from '../../../lib/forum/Entry';
import { WikiApi } from '../../../api/wiki';
import { Mml } from '../../../api/mml';
import type { ArgumentLensNode } from '../../../api/forums';
import type Interactive from '../Interactive';
import type { Subscription } from '../../../api/event';
import type { Stuff } from '../../../lib/stuff/Stuff';
import type { Sensor } from '../../../lib/message/Sensor';
import { SubjectApi } from '../../../api/subject';
import { GrammarApi } from '../../../api/grammar';
import { AccessApi } from '../../../api/access';
import type Subject from '../../../lib/forum/Subject';
import type { SubjectSubscription } from '../../../lib/forum/SubjectSubscriber';
import { ORGANIZER_SURFACE, type BoardOrganizer } from '../../../lib/forum/Subject';
import type { BoardView } from '../../../api/forums';
import type {
  ForumSubscriptionScope,
  ForumEntryRecord,
  ForumSubjectRecord,
  ForumChannelMemberRecord,
  ForumProjectedRecord,
  SubjectAudience,
  SubjectSurfaceName,
  ForumChange,
  ForumSubscriptionErrorReason,
  ForumSubscriptionParams,
  ForumSubscriptionSnapshot,
} from '@saxonberg/types';
import { FORUM_SCOPE_KINDS } from '@saxonberg/types';
import { ChatApi } from '../../../api/chat';
import { Events } from '../../../lib/events';
import { AVATAR_IDENTITY_PREFIX } from '../../../lib/character/Estate';
import {
  SubscriptionSourceMixin,
  type Subscription as LiveSubscription,
  type SubscriptionRefusal,
} from '../../../lib/subscription/SubscriptionSource';
import type { BoundaryRole } from '../../../lib/security/BoundaryRole';

/** The protocol's registry is the only caller of a source's three methods. */
const SubscriptionSourceCallers = SecurityPolicies.FromModule('/platform/idea/registry/SubscriptionRegistry');

/** A live forum subscription's server-side state. */
interface ForumSubState {
  /** The protocol's handle — deltas go out through it. */
  handle: LiveSubscription;
  interactive: Interactive;
  subscriptionId: string;
  scope: ForumSubscriptionScope;
  lastResult: ProjectedSet;
  /** A thread scope's board — whose listings its read mark refreshes (D11). */
  threadSubject: string | null;
}

/**
 * ⭐ What one scope projects: ONE kind of record, told by the scope that
 * asked for it — never by probing a record's shape. A rail projects
 * subjects, a channel its members, everything else entries.
 */
type ProjectedSet =
  | { of: 'subject'; records: ForumSubjectRecord[] }
  | { of: 'member'; records: ForumChannelMemberRecord[] }
  | { of: 'entry'; records: ForumEntryRecord[] };

/**
 * ⭐ A board and its people stand in the field; its reader may be inside a
 * circle, and the push runs in whichever side's write woke it. So what is read
 * for one reader is read across (`projectAcross`), as is the mark of how far they
 * have read. ⛔ A function here, never a method: it runs what it is given with the
 * boundary open, and a method can be called by whoever finds the registry.
 */
function acrossTo<T>(registry: Stuff, viewer: Stuff & Sensor, read: () => T): T {
  return SecurityApi.projectAcross(viewer, null, read, registry);
}

/** The four presence transitions a channel's member list moves on (forums W8, P17). */
const PRESENCE_EVENTS = [
  Events.PlayerLoggedIn,
  Events.PlayerReconnected,
  Events.PlayerLoggedOut,
  Events.PlayerDisconnected,
] as const;

export default class ForumSubscriptionRegistry extends SubscriptionSourceMixin(Idea) {
  /** A connection's own live forum lists, kept in memory by its socket: plumbing, never saved. */
  static boundaryRole: BoundaryRole = 'infrastructure';

  /**
   * Residency veto - a load-bearing process-lifetime singleton is
   * never culled by the self-eviction sweep.
   */
  public canEvict(_context: EvictionContext): VetoResult {
    return { ok: false, reason: 'system singleton; never culled' };
  }
  private registry: Map<Interactive, Map<string, ForumSubState>> = new Map();
  /** Board subscriptions, by their subject's path. */
  private byBoard: Map<string, Set<ForumSubState>> = new Map();
  private byThread: Map<string, Set<ForumSubState>> = new Map();
  /** ⭐ Channel subscriptions (Chat mode's member list, forums W8), by their subject's path. */
  private byChannel: Map<string, Set<ForumSubState>> = new Map();
  /** Board-index subscriptions — re-resolved on any forum event. */
  private indexSubs: Set<ForumSubState> = new Set();

  private listener: Subscription<unknown> | null = null;
  /** The presence taps — a channel's member list is live (forums W8). */
  private presenceListeners: Subscription<unknown>[] = [];
  private listenerRefcount = 0;

  private dirty: Set<ForumSubState> = new Set();
  private scheduled = false;

  /* ─── public surface (gated) ─── */

  /**
   * ⭐ The forum source's open (navigation-server D1): `params` is
   * `{ scope }`; answers `{ scope, records }` with the scope made
   * canonical, or refuses in a word.
   */
  @CallSecurity(SubscriptionSourceCallers)
  public override async openSubscription(
    handle: LiveSubscription,
    raw: unknown,
  ): Promise<ForumSubscriptionSnapshot | SubscriptionRefusal> {
    const interactive = handle.interactive;
    const subscriptionId = handle.id;
    const refuse = (reason: ForumSubscriptionErrorReason, detail: string): SubscriptionRefusal =>
      ({ refused: true, reason, detail });
    const scope = (raw as Partial<ForumSubscriptionParams> | null | undefined)?.scope;
    /*
     * ⚠⚠ The scope vocabulary is checked against the TYPE's own list: a
     * second literal copy of it once dropped a new kind on the floor in
     * silence (the rail said "no subjects you can see yet").
     */
    const validScope =
      !!scope &&
      typeof scope.id === 'string' &&
      (FORUM_SCOPE_KINDS as readonly string[]).includes(scope.kind) &&
      ((scope.kind === 'index' || scope.kind === 'subjects') ||
        ((scope.kind === 'board' || scope.kind === 'thread' || scope.kind === 'channel') && !!scope.id));
    if (!validScope) return refuse('parse', 'scope required');
    const viewer = this.viewerOf(interactive);
    if (!viewer) return refuse('parse', 'subscription holder must compose Sensor');

    // Normalize a board scope to its subject's path and lit organizer, so
    // the dependency index keys match the event payloads.
    const canonical = await acrossTo(this, viewer, () => this.normalizeScope(scope, viewer));
    if (!canonical) return refuse('resolve', 'no such board/thread');

    let projected: ProjectedSet | null;
    try {
      projected = await this.projectScope(canonical, viewer);
    } catch (err) {
      return refuse('resolve', err instanceof Error ? err.message : String(err));
    }
    if (projected === null) return refuse('resolve', 'no such board/thread');
    if (!handle.isOpen()) return refuse('closed', 'unsubscribed while opening');

    const state: ForumSubState = {
      handle,
      interactive,
      subscriptionId,
      scope: canonical,
      lastResult: projected,
      threadSubject:
        canonical.kind === 'thread' && projected.of === 'entry' ? (projected.records[0]?.subject ?? null) : null,
    };

    let bucket = this.registry.get(interactive);
    if (!bucket) {
      bucket = new Map();
      this.registry.set(interactive, bucket);
    }
    bucket.set(subscriptionId, state);
    handle.state = state;
    this.indexAdd(state);
    this.ensureListener();
    // ⭐ A thread or a channel on screen is read (forums D11): at open, on each delta, at close.
    this.markSeen(state, viewer);
    return { scope: canonical, records: projected.records };
  }

  /** The subscriber is gone: its index entries go with it. */
  @CallSecurity(SubscriptionSourceCallers)
  public override closeSubscription(handle: LiveSubscription): void {
    const state = handle.state as ForumSubState | undefined;
    if (state === undefined) return;
    // A paused thread was marked when it went off screen.
    if (!handle.isPaused()) {
      const viewer = this.viewerOf(state.interactive);
      if (viewer !== null) this.markSeen(state, viewer);
    }
    this.forget(state);
  }

  /** Off screen: what was on it until now was read (forums D11). */
  @CallSecurity(SubscriptionSourceCallers)
  public override pauseSubscription(handle: LiveSubscription): void {
    const state = handle.state as ForumSubState | undefined;
    const viewer = state === undefined ? null : this.viewerOf(state.interactive);
    if (state !== undefined && viewer !== null) this.markSeen(state, viewer);
  }

  /**
   * ⭐ The forum source wakes itself — the forum event ledger marks what
   * changed. The pokes it takes are a person's own subscription moving: a
   * channel's membership (a join, a leave, a mute — `{ channel: <path> }`,
   * forums W8) re-reads only that channel's subscribers (P17), and a
   * `holder` re-reads that person's own subject list — a follow is on no
   * ledger, and their Follow button and Home read it.
   */
  @CallSecurity(SubscriptionSourceCallers)
  public override pokeSubscriptions(holder: Stuff | null, hint?: unknown): void {
    if (holder !== null) {
      for (const [interactive, states] of this.registry) {
        if (interactive.getHolder() !== holder) continue;
        for (const s of states.values()) if (s.scope.kind === 'subjects') this.markDirty(s);
      }
    }
    const channel = (hint as { channel?: unknown } | null | undefined)?.channel;
    if (typeof channel !== 'string') return;
    for (const s of this.byChannel.get(channel) ?? []) this.markDirty(s);
  }

  /**
   * Resolve a scope to its canonical form: a board scope's `id` is the
   * subject's path (or a leaf the viewer reads unambiguously) and its
   * `organizer` the board that is lit; a thread scope's `id` is a
   * thread-root entry `_id`. Null when the target does not exist or the
   * viewer may not read it.
   */
  private async normalizeScope(
    scope: ForumSubscriptionScope,
    viewer: Stuff & Sensor,
  ): Promise<ForumSubscriptionScope | null> {
    if (scope.kind === 'subjects') {
      // No backing doc — the rail watches the whole readable SUBJECT set.
      return { kind: 'subjects', id: '' };
    }
    if (scope.kind === 'index') {
      // No backing doc — the index watches the whole readable board set.
      return { kind: 'index', id: '' };
    }
    if (scope.kind === 'thread') {
      // A post's id names the thread it is in (a `post` reference opens its
      // thread — owner, after the walk): the scope is that thread's root.
      const entry = await ForumsApi.getEntry(scope.id);
      const root = entry === null || entry.isRoot() ? entry : await ForumsApi.getEntry(entry.getThread());
      if (!root || !(await AccessApi.mayReadAs(viewer, root.getSubject()))) return null;
      return { kind: 'thread', id: root._id ?? scope.id };
    }
    if (scope.kind === 'channel') {
      const channel = await chatAt(scope.id, viewer);
      return channel === null ? null : { kind: 'channel', id: channel.getPath() };
    }
    const board = await boardFor(scope.id, scope.organizer, viewer);
    return board ? { kind: 'board', id: board.subject.getPath(), organizer: board.organizer } : null;
  }

  /** Drop a subscription's state from this source's own index. */
  private forget(state: ForumSubState): void {
    const bucket = this.registry.get(state.interactive);
    if (bucket?.get(state.subscriptionId) !== state) return;
    this.teardown(state);
    bucket.delete(state.subscriptionId);
    if (bucket.size === 0) this.registry.delete(state.interactive);
  }

  /* ─── private: projection ─── */

  private viewerOf(interactive: Interactive): (Stuff & Sensor) | null {
    const holder = interactive.getHolder();
    if (!holder || !MixinApi.isSensor(holder)) return null;
    return holder as Stuff & Sensor;
  }

  /**
   * Re-read the scope's current-state docs and project them. Returns
   * `null` when the scope's backing Document was deleted between
   * normalize and project (board/thread gone) — callers emit a resolve
   * error / skip the flush.
   */
  private projectScope(scope: ForumSubscriptionScope, viewer: Stuff & Sensor): Promise<ProjectedSet | null> {
    return acrossTo(this, viewer, () => this.projectScopeAs(scope, viewer));
  }

  private async projectScopeAs(
    scope: ForumSubscriptionScope,
    viewer: Stuff & Sensor,
  ): Promise<ProjectedSet | null> {
    if (scope.kind === 'subjects') {
      return { of: 'subject', records: await this.projectSubjects(viewer) };
    }
    if (scope.kind === 'channel') {
      const channel = await chatAt(scope.id, viewer);
      return channel === null ? null : { of: 'member', records: await projectMembers(channel) };
    }
    const entries = await this.projectEntryScope(scope, viewer);
    return entries === null ? null : { of: 'entry', records: entries };
  }

  /** An index, board or thread scope: entry records. */
  private async projectEntryScope(
    scope: ForumSubscriptionScope,
    viewer: Stuff & Sensor,
  ): Promise<ForumEntryRecord[] | null> {
    if (scope.kind === 'index') {
      // The forum landing: the boards this viewer may read, each projected
      // as a record whose `id` is the subject's path (so the client opens it
      // with `forum <path>`).
      const subjects = await SubjectApi.readableFor(viewer);
      const out: ForumEntryRecord[] = [];
      for (const subject of subjects) {
        for (const organizer of ['open', 'ordered'] as const) {
          if (subject.hasSurface(ORGANIZER_SURFACE[organizer])) out.push(projectBoard({ subject, organizer }));
        }
      }
      return out;
    }
    if (scope.kind === 'board') {
      const board = await boardFor(scope.id, scope.organizer, viewer);
      if (!board) return null;
      // Organizer-aware branch — the ONLY place the registry knows about
      // the argument organizer.
      if (board.organizer === 'ordered') {
        const nodes = await ForumsApi.readArgumentLens(board);
        return this.projectArgumentNodes(nodes, viewer);
      }
      const threads = await ForumsApi.readBoard(board, 'new');
      return this.projectEntries(threads, viewer);
    }
    const root = await ForumsApi.getEntry(scope.id);
    if (!root || !(await AccessApi.mayReadAs(viewer, root.getSubject()))) return null;
    if (root.getOrganizer() === 'ordered') {
      const nodes = await ForumsApi.readArgumentThread(root);
      return this.projectArgumentNodes(nodes, viewer);
    }
    const { posts } = await ForumsApi.readThread(root, 'new');
    return this.projectEntries([root, ...posts], viewer);
  }

  /**
   * The subject rail: every Subject this viewer's audience membership
   * lets them see, with the surfaces it has lit.
   *
   * ⭐ A subject is ONE record — identity, audience, and its surfaces —
   * which is why switching surfaces changes the rendering and not the
   * room. The client had only ever been given a flat list of BOARDS
   * (`kind: 'index'`), and a board is one surface of a subject; no
   * arrangement of that list can express a subject with two.
   *
   * ⚠ `openObjections` is the sum of each thread root's kept count, which
   * the write that attaches a claim recounts by the SAME rule
   * (`buildArgumentLens`) whose `openObjection` flags the per-row projection
   * uses. The rail badge and the rows it summarizes therefore cannot
   * disagree — a second rule computed some other way is exactly how they
   * would.
   */
  private async projectSubjects(
    viewer: Stuff & Sensor,
  ): Promise<ForumSubjectRecord[]> {
    const subjects = await SubjectApi.readableFor(viewer);
    const paths = new Set(subjects.map((s) => s.getPath()));
    // ⭐ How far the reader has read each chat (forums D11, W8).
    const chatMarks = MixinApi.isSubjectSubscriber(viewer)
      ? viewer.readMarksOf(subjects.filter((s) => s.hasChat()).map((s) => chatPlace(s.getPath())))
      : new Map<string, number>();
    // ⭐ Which of them the reader holds the pen at — ONE pass, each title
    // owner asked once (W12c: asked per subject it was ~95 % of the
    // snapshot, 1.7 s of 1.7 s for 29 subjects warm).
    const held = await AccessApi.mayWriteAllAs(viewer, [...paths]);
    // ⭐ Every ordered board's open objections in ONE read of its roots' kept counts (W12c; P36).
    const objections = await ForumsApi.openObjectionsOf(subjects);
    const out: ForumSubjectRecord[] = [];
    for (const s of subjects) {
      const openObjections = objections.get(s.getPath()) ?? 0;
      const readers = await AccessApi.readersOf(s.getPath());
      const continuesAt = s.continuesAt();
      const flairs = s.flairs();
      out.push({
        id: s.getPath(),
        path: s.getPath(),
        title: s.getTitle(),
        parent: nearestSubjectAbove(s.getPath(), paths),
        audience: { kind: readers.mode, label: readers.mode },
        surfaces: SURFACE_ORDER.filter((surface) => s.hasSurface(surface)),
        closed: s.isClosed() ? { continuesAt } : null,
        openObjections,
        // ⭐ Post mode's board list (forums W7): Home is what the reader
        // CHOSE to follow (owner, after W7) — the stored bit, absent where
        // they never chose (followed by default, which keeps a channel among
        // Chat's channels until it is left). Your boards: where they hold the pen.
        ...(MixinApi.isSubjectSubscriber(viewer) ? followedOf(viewer.getSubjectSubscription(s.getPath()), s) : {}),
        ...(s.isReadOnly() ? { readOnly: true as const } : {}),
        ...(held.has(s.getPath()) ? { held: true as const } : {}),
        ...(flairs.length > 0 ? { flairs: [...flairs] } : {}),
        ...(chatMarks.has(chatPlace(s.getPath())) ? { chatReadAt: chatMarks.get(chatPlace(s.getPath()))! } : {}),
      });
    }
    return out;
  }

  /**
   * Project argument-lens nodes into `ForumEntryRecord`s: the registry
   * stays the record-assembler (author names batched, the per-viewer
   * circle resolved once for the `inCircle` highlight), while the
   * structural facts (lens order + `openObjection`) come from the logic
   * singleton. Reputation-blind: `up`/`down`/`score` are zeroed and
   * `displayScore` is null — the argument view never reads or shows votes.
   */
  private async projectArgumentNodes(
    nodes: ArgumentLensNode[],
    viewer: Stuff & Sensor,
  ): Promise<ForumEntryRecord[]> {
    const names = await resolveAuthorNames(nodes.map((n) => n.entry.getAuthor()));
    const circle = resolveCircle(viewer);
    const reading = readingFor(viewer, await this.holdsPath(viewer, nodes[0]?.entry.getSubject() ?? null));
    return Promise.all(nodes.map(async (n) => {
      const e = n.entry;
      const author = e.getAuthor();
      const edited = e.getEditedAt();
      return {
        id: e._id ?? '',
        ...(e.getShort() !== '' ? { short: e.getShort() } : {}),
        parent: e.getParent(),
        subject: e.getSubject(),
        author,
        authorName: names.get(author) ?? '',
        title: e.getTitle(),
        ...(await reading.bodyOf(e)),
        ...(e.isSealed() ? reading.marksOf(e, '') : {}),
        up: 0,
        down: 0,
        score: 0,
        displayScore: null,
        state: e.getState(),
        promotedTo: e.getPromotedTo(),
        createdAt: e.createdAt.getTime(),
        editedAt: edited ? edited.getTime() : null,
        organizer: 'ordered',
        relation: e.getRelation(),
        openObjection: n.openObjection,
        inCircle: author !== '' && circle.has(author),
      };
    }));
  }

  /**
   * Project a set of entries, resolving each author id → its current
   * display name in ONE batched lookup (live avatar, else the durable
   * Avatar template) rather than per-entry.
   */
  private async projectEntries(
    entries: Entry[],
    viewer: Stuff & Sensor,
  ): Promise<ForumEntryRecord[]> {
    const names = await resolveAuthorNames(entries.map((e) => e.getAuthor()));
    const reading = readingFor(viewer, await this.holdsPath(viewer, entries[0]?.getSubject() ?? null));
    const roots = entries.filter((e) => e.isRoot()).map((e) => e._id ?? '');
    // ⭐ How far this reader has read each thread (forums D11): a row counts
    // the replies after it — none for a thread they never opened.
    const readTo = new Map<string, number>();
    if (MixinApi.isSubjectSubscriber(viewer)) {
      const marks = viewer.readMarksOf(roots.map(threadPlace));
      for (const id of roots) {
        const at = marks.get(threadPlace(id));
        if (at !== undefined) readTo.set(id, at);
      }
    }
    const fresh = await ForumsApi.freshCounts(readTo);
    return Promise.all(entries.map((e) => this.projectEntry(e, names, reading, fresh, readTo)));
  }

  private async projectEntry(
    entry: Entry,
    names: Map<string, string>,
    reading: Reading,
    fresh: ReadonlyMap<string, number>,
    readTo: ReadonlyMap<string, number>,
  ): Promise<ForumEntryRecord> {
    const displayScore = await ForumsApi.displayScoreFor(entry);
    const read = await reading.bodyOf(entry);
    return {
      id: entry._id ?? '',
      ...(entry.getShort() !== '' ? { short: entry.getShort() } : {}),
      parent: entry.getParent(),
      subject: entry.getSubject(),
      author: entry.getAuthor(),
      authorName: names.get(entry.getAuthor()) ?? '',
      title: entry.getTitle(),
      ...read,
      up: entry.up,
      down: entry.down,
      score: entry.getScore(),
      displayScore,
      state: entry.getState(),
      promotedTo: entry.getPromotedTo(),
      createdAt: entry.createdAt.getTime(),
      editedAt: entry.getEditedAt() ? entry.getEditedAt()!.getTime() : null,
      ...reading.marksOf(entry, read.body),
      ...(entry.isRoot() ? rowCounts(entry, fresh, readTo) : {}),
    };
  }

  /**
   * ⭐ Does the subscriber hold the pen at `path` (forums D4/D5) — the
   * `held` badge, and whether a body's `source` (the raw markdown, before
   * any reader's spoiler gate) reaches them. That DISCLOSES, so it is asked
   * AS the viewer (`AccessApi.mayWriteAllAs` runs the title check with them
   * acting, and checks the claim): the push runs in whoever's write woke
   * it, and the viewer is the session's own holder (`viewerOf`).
   */
  private async holdsPath(viewer: Stuff & Sensor, path: string | null): Promise<boolean> {
    return path !== null && (await AccessApi.mayWriteAllAs(viewer, [path])).has(path);
  }

  /* ─── private: dependency index + listener ─── */

  /** The dependency bucket a keyed scope sits in. */
  private keyedIndex(kind: 'board' | 'thread' | 'channel'): Map<string, Set<ForumSubState>> {
    return kind === 'board' ? this.byBoard : kind === 'thread' ? this.byThread : this.byChannel;
  }

  private indexAdd(state: ForumSubState): void {
    // `subjects` and `index` are both whole-set watchers with no backing
    // doc to key on, so they share the broad bucket.
    if (state.scope.kind === 'index' || state.scope.kind === 'subjects') {
      this.indexSubs.add(state);
      return;
    }
    const map = this.keyedIndex(state.scope.kind);
    let set = map.get(state.scope.id);
    if (!set) {
      set = new Set();
      map.set(state.scope.id, set);
    }
    set.add(state);
  }

  private indexRemove(state: ForumSubState): void {
    if (state.scope.kind === 'index' || state.scope.kind === 'subjects') {
      this.indexSubs.delete(state);
      return;
    }
    const map = this.keyedIndex(state.scope.kind);
    const set = map.get(state.scope.id);
    if (!set) return;
    set.delete(state);
    if (set.size === 0) map.delete(state.scope.id);
  }

  private ensureListener(): void {
    this.listenerRefcount += 1;
    if (this.listener) return;
    this.listener = EventApi.on<unknown>(ForumEventFired.KIND, (payload) => {
      this.routeFire(payload);
    });
    // ⭐ Presence moves a member list (forums W8): the four transitions
    // the social layer already taps, routed to the channels they touch.
    this.presenceListeners = PRESENCE_EVENTS.map((event) =>
      EventApi.on<{ playerId?: string }>(event, (p) => this.routePresence(p?.playerId)),
    );
  }

  private releaseListener(): void {
    this.listenerRefcount -= 1;
    if (this.listenerRefcount <= 0 && this.listener) {
      this.listener.unsubscribe();
      this.listener = null;
      for (const l of this.presenceListeners) l.unsubscribe();
      this.presenceListeners = [];
      this.listenerRefcount = 0;
    }
  }

  private routeFire(payload: unknown): void {
    if (payload == null || typeof payload !== 'object') return;
    const p = payload as { subject?: string; thread?: string };
    // Index subscriptions watch the whole board set — any forum event
    // (a new board, a new thread, a vote that changes a board's tallies)
    // can affect the landing list, so re-resolve them all. The board set
    // is small, so this is cheap.
    for (const s of this.indexSubs) this.markDirty(s);
    if (p.subject) {
      for (const s of this.byBoard.get(p.subject) ?? []) this.markDirty(s);
    }
    if (p.thread) {
      for (const s of this.byThread.get(p.thread) ?? []) this.markDirty(s);
    }
  }

  /**
   * ⭐ A player came or went (P17): only the channel subscriptions whose
   * list already shows them, or whose channel they are tuned in to now,
   * re-read — nobody else is woken.
   */
  private routePresence(playerId: string | undefined): void {
    if (!playerId || this.byChannel.size === 0) return;
    const identity = `${AVATAR_IDENTITY_PREFIX}${playerId}`;
    const body = PlayerApi.findAvatarByPlayerId(playerId);
    for (const [path, subs] of this.byChannel) {
      const listed = [...subs].some((s) => s.lastResult.records.some((r) => r.id === identity));
      // Followed by default: every subject a person may read, until they leave it.
      const tuned = body !== undefined && body.getSubjectSubscription(path)?.followed !== false;
      if (!listed && !tuned) continue;
      for (const s of subs) this.markDirty(s);
    }
  }

  private markDirty(state: ForumSubState): void {
    this.dirty.add(state);
    if (!this.scheduled) {
      this.scheduled = true;
      setImmediate(() => {
        void this.drainDirty();
      });
    }
  }

  private async drainDirty(): Promise<void> {
    this.scheduled = false;
    const states = [...this.dirty];
    this.dirty.clear();
    for (const state of states) {
      await this.reresolveAndEmit(state);
    }
  }

  private async reresolveAndEmit(state: ForumSubState): Promise<void> {
    const bucket = this.registry.get(state.interactive);
    if (!bucket || bucket.get(state.subscriptionId) !== state) return;
    const viewer = this.viewerOf(state.interactive);
    if (!viewer) {
      this.forget(state);
      state.handle.end();
      return;
    }

    let projected: ProjectedSet | null;
    try {
      projected = await this.projectScope(state.scope, viewer);
    } catch {
      return;
    }
    if (projected === null) return;

    const changes = diffSets(state.lastResult, projected);
    state.lastResult = projected;
    state.handle.push(changes);
    if (changes.length > 0 && !state.handle.isPaused()) this.markSeen(state, viewer);
  }

  /**
   * ⭐ Mark what a thread or channel subscription shows read for its viewer,
   * now (forums D11) — and re-read that viewer's own listings of it: a
   * thread's board, so its row's *new* clears; their subject list, so a
   * channel's `chatReadAt` moves where they can see it. Anything else is a
   * skip: a board or a rail is not read by being looked at.
   */
  private markSeen(state: ForumSubState, viewer: Stuff & Sensor): void {
    if (!MixinApi.isSubjectSubscriber(viewer)) return;
    if (state.scope.kind === 'thread') {
      acrossTo(this, viewer, () => viewer.markRead(threadPlace(state.scope.id), Date.now()));
      for (const other of this.registry.get(state.interactive)?.values() ?? []) {
        if (other.scope.kind === 'board' && other.scope.id === state.threadSubject) this.markDirty(other);
      }
      return;
    }
    if (state.scope.kind !== 'channel') return;
    acrossTo(this, viewer, () => viewer.markRead(chatPlace(state.scope.id), Date.now()));
    for (const other of this.registry.get(state.interactive)?.values() ?? []) {
      if (other.scope.kind === 'subjects') this.markDirty(other);
    }
  }

  private teardown(state: ForumSubState): void {
    this.indexRemove(state);
    this.releaseListener();
  }
}

/** How one viewer reads one board's bodies (see {@link readingFor}). */
interface Reading {
  bodyOf(entry: Entry): Promise<{ body: string; source?: string }>;
  /** The W4 marks an open board's row carries (flair, pin, lock, sealing, snippet, chips). */
  marksOf(entry: Entry, body: string): Partial<ForumEntryRecord>;
}

/** How long a row's snippet runs, in characters, before it is cut. */
const SNIPPET_CHARS = 140;

/**
 * ⭐ How `viewer` reads the bodies of one board (forums D4/D5): each body
 * rendered FOR them — the push runs in whoever's write woke it, so the
 * viewer is named, never derived — and `source` (the markdown as typed)
 * only when they wrote the entry or hold the board's path (`holds`,
 * asked once per projection by `holdsPath`; every entry in one projection
 * is on one subject).
 */
function readingFor(viewer: Stuff & Sensor, holds: boolean): Reading {
  // The id an entry's author is kept by (ForumsLogic's `authorIdOf`).
  const viewerId = PlayerApi.isAvatarStuff(viewer) ? viewer.getPlayerId() : (viewer.stuffId ?? null);
  return {
    marksOf(entry: Entry, body: string): Partial<ForumEntryRecord> {
      const out: Partial<ForumEntryRecord> = {};
      const flair = entry.getFlair();
      if (flair !== null) out.flair = flair;
      if (entry.isPinned()) out.pinned = true;
      if (entry.isLocked()) out.locked = true;
      if (entry.isRetracted()) out.retracted = true;
      const removal = entry.getRemoval();
      if (removal !== null) out.removed = removal.reason;
      if (entry.isRoot() && !entry.isSealed()) {
        // The first line as a reader reads it: tags dropped, never the
        // markdown a heading or a bold flattens back to (no typed markup
        // reaches another screen as markup).
        const line = Mml.stripTags(body).split('\n').map((l) => l.trim()).find((l) => l !== '') ?? '';
        if (line) out.snippet = line.length > SNIPPET_CHARS ? `${line.slice(0, SNIPPET_CHARS - 1).trimEnd()}…` : line;
      }
      // ⭐ Counts per glyph and whether the reader is among them — never who (D15).
      const chips = new Map<string, { glyph: string; count: number; mine: boolean }>();
      const viewerPath = entry.getReactions().length > 0 ? viewer.getIdentityPath() : null;
      for (const r of entry.getReactions()) {
        const chip = chips.get(r.glyph) ?? { glyph: r.glyph, count: 0, mine: false };
        chip.count += 1;
        if (viewerPath !== null && r.who === viewerPath) chip.mine = true;
        chips.set(r.glyph, chip);
      }
      if (chips.size > 0) out.reactions = [...chips.values()];
      return out;
    },
    async bodyOf(entry: Entry) {
      // ⭐ A sealed entry reads its sealed line to everyone, its author too;
      // there is no source left to edit (D16).
      const sealed = entry.sealedLine();
      if (sealed !== null) return { body: Mml.compose`<em>${sealed}</em>`.toString() };
      const rendered = await WikiApi.renderStamped(entry.getBody(), {
        policy: 'rich',
        path: entry.getSubject(),
        reader: viewer,
      });
      const mine = viewerId !== null && viewerId !== '' && entry.getAuthor() === viewerId;
      return mine || holds
        ? { body: rendered.body, source: entry.getSource() }
        : { body: rendered.body };
    },
  };
}

/**
 * Resolve author player ids → current display names, batched. Tries the
 * live avatar first (its current presentation), then the name on the Avatar's
 * record (for offline authors). Empty ids (anonymous guests) resolve to
 * '' — the client renders a generic byline. The name is NEVER stored on
 * the entry; the entry links by id and this resolves on read, so renames
 * reflect and the byline can become viewer-aware later (`describeFor`).
 */
async function resolveAuthorNames(
  ids: readonly string[],
): Promise<Map<string, string>> {
  const out = new Map<string, string>();
  const offline: string[] = [];
  for (const id of new Set(ids)) {
    if (!id) {
      out.set(id, '');
      continue;
    }
    const live = PlayerApi.findAvatarByPlayerId(id);
    if (live) out.set(id, live.getNameInFull() || live.getPresentation());
    else offline.push(id);
  }
  if (offline.length > 0) {
    await Promise.all(offline.map(async (id) => out.set(id, (await PlayerApi.nameInFullOf(id)) ?? '')));
  }
  return out;
}

/**
 * Vocabulary order for a subject's lit surfaces — deliberation first,
 * then chatter, then the live rooms. The rail and the tab bar both read
 * this, so a subject's surfaces are in the same order everywhere.
 */
const SURFACE_ORDER: readonly SubjectSurfaceName[] = [
  'ordered-forum',
  'open-forum',
  'open-chat',
  'ordered-chat',
];

/**
 * The nearest subject above `path` in the tree, among the ones the viewer
 * reads — a promoted thread's parent, a bill's law — or null.
 */
function nearestSubjectAbove(path: string, paths: ReadonlySet<string>): string | null {
  for (let at = path.slice(0, path.lastIndexOf('/')); at.length > 0; at = at.slice(0, at.lastIndexOf('/'))) {
    if (paths.has(at)) return at;
  }
  return null;
}

/**
 * The board a scope names for `viewer`: the subject at the path (or the one
 * its leaf names among the subjects the viewer reads), with the lit board —
 * `organizer` when asked for, else its open forum, else its ordered one.
 */
async function boardFor(
  id: string,
  organizer: BoardOrganizer | undefined,
  viewer: Stuff & Sensor,
): Promise<BoardView | null> {
  let subject: Subject | null = null;
  if (id.startsWith('/')) {
    subject = await SubjectApi.subjectAt(id);
    if (subject !== null && !(await AccessApi.mayReadAs(viewer, id))) subject = null;
  } else {
    const answer = GrammarApi.nameAmong(
      id,
      (await SubjectApi.readableFor(viewer)).map((s) => ({
        value: s,
        keywords: [s.getLeaf().toLowerCase()],
        title: s.getPath(),
      })),
    );
    subject = answer.kind === 'one' ? answer.one : null;
  }
  const lit = subject?.boardOrganizer(organizer) ?? null;
  return subject !== null && lit !== null ? { subject, organizer: lit } : null;
}

/**
 * Project a board into the shared `ForumEntryRecord` shape for the
 * landing index. The record's `id` is the subject's path, so the client
 * opens it with `forum <path>`; `title` is the subject's title. Vote/score fields are inert (a board isn't
 * votable) — the client renders index rows as boards, not entries.
 */
function projectBoard(board: BoardView): ForumEntryRecord {
  return {
    id: board.subject.getPath(),
    parent: null,
    subject: board.subject.getPath(),
    author: '',
    authorName: '',
    title: board.subject.getTitle(),
    body: board.subject.getDescription(),
    up: 0,
    down: 0,
    score: 0,
    displayScore: 0,
    state: 'active',
    promotedTo: null,
    createdAt: 0,
    // The index row carries the organizer so the client picks its render
    // mode (and can badge argument boards) without inferring.
    organizer: board.organizer,
  };
}

/**
 * The viewer's circle for the delegated-attention highlight: the
 * playerIds of their avatar contacts (any label), resolved once per
 * projection. A non-reordering overlay — it only sets `inCircle`, never
 * changes order. v1 signal is the already-stored authorship × `contacts`;
 * per-topic circles / regard-as-feeder are deferred.
 */
function resolveCircle(viewer: Stuff & Sensor): Set<string> {
  if (!MixinApi.isContacts(viewer)) return new Set();
  const out = new Set<string>();
  for (const c of viewer.allContacts()) {
    if (c.kind === 'avatar') out.add(c.playerId);
  }
  return out;
}

/**
 * Keyed-set diff: `(old, new) → ops`. A generic pure function — NOT
 * "MQL's diff" (it shares no code); it just falls out of keying records
 * by id. Replace fires when a record's projected fields change.
 *
 * ⚠⚠ **Dispatch, not a widened field list.** The comparison has to know
 * which kind of record it is holding — an entry comparison handed two
 * subjects compares only `undefined`s, calls them equal, and the rail
 * freezes at whatever it showed first. The kind comes from the SET (the
 * scope that projected it), never from probing a record's shape.
 */
function diffSets(prev: ProjectedSet, next: ProjectedSet): ForumChange[] {
  switch (next.of) {
    case 'subject':
      return diffRecords(prev, next.records, prev.of === 'subject' ? prev.records : [], subjectRecordsEqual);
    case 'member':
      return diffRecords(prev, next.records, prev.of === 'member' ? prev.records : [], memberRecordsEqual);
    case 'entry':
      return diffRecords(prev, next.records, prev.of === 'entry' ? prev.records : [], entryRecordsEqual);
  }
}

function diffRecords<T extends ForumProjectedRecord>(
  prev: ProjectedSet,
  next: readonly T[],
  prevSameKind: readonly T[],
  equal: (a: T, b: T) => boolean,
): ForumChange[] {
  const changes: ForumChange[] = [];
  const oldMap = new Map(prevSameKind.map((r) => [r.id, r] as const));
  const newKeys = new Set<string>();
  for (const rec of next) {
    newKeys.add(rec.id);
    const before = oldMap.get(rec.id);
    if (!before) {
      changes.push({ op: 'add', key: rec.id, fields: rec });
    } else if (!equal(before, rec)) {
      changes.push({ op: 'replace', key: rec.id, fields: rec });
    }
  }
  for (const rec of prev.records) {
    if (!newKeys.has(rec.id)) changes.push({ op: 'remove', key: rec.id });
  }
  return changes;
}

/** A member row moves when it is renamed or comes and goes. */
function memberRecordsEqual(a: ForumChannelMemberRecord, b: ForumChannelMemberRecord): boolean {
  return a.name === b.name && a.present === b.present;
}

/** The rail's fields: a surface lighting up or an objection being
 *  answered both have to move it. */
function subjectRecordsEqual(
  a: ForumSubjectRecord,
  b: ForumSubjectRecord,
): boolean {
  return (
    a.title === b.title &&
    a.parent === b.parent &&
    a.audience.kind === b.audience.kind &&
    a.audience.label === b.audience.label &&
    a.openObjections === b.openObjections &&
    a.followed === b.followed &&
    a.held === b.held &&
    a.readOnly === b.readOnly &&
    a.chatReadAt === b.chatReadAt &&
    (a.flairs ?? []).join('\u0000') === (b.flairs ?? []).join('\u0000') &&
    (a.closed?.continuesAt ?? null) === (b.closed?.continuesAt ?? null) &&
    (a.closed === null) === (b.closed === null) &&
    a.surfaces.length === b.surfaces.length &&
    a.surfaces.every((s, i) => s === b.surfaces[i])
  );
}

function entryRecordsEqual(a: ForumEntryRecord, b: ForumEntryRecord): boolean {
  return (
    a.short === b.short &&
    a.up === b.up &&
    a.down === b.down &&
    a.score === b.score &&
    a.displayScore === b.displayScore &&
    a.title === b.title &&
    a.body === b.body &&
    a.source === b.source &&
    a.state === b.state &&
    a.subject === b.subject &&
    a.promotedTo === b.promotedTo &&
    // Argument-mode fields — so a delta fires when an open-objection
    // clears (a child attaches → the parent flips false), a body is
    // edited, or a per-viewer highlight changes.
    a.editedAt === b.editedAt &&
    a.relation === b.relation &&
    a.openObjection === b.openObjection &&
    a.inCircle === b.inCircle &&
    a.organizer === b.organizer &&
    a.flair === b.flair &&
    a.pinned === b.pinned &&
    a.locked === b.locked &&
    a.retracted === b.retracted &&
    a.removed === b.removed &&
    a.commentCount === b.commentCount &&
    a.newCount === b.newCount &&
    a.snippet === b.snippet &&
    JSON.stringify(a.reactions ?? []) === JSON.stringify(b.reactions ?? [])
  );
}

/** The reader's stored follow, as the record carries it: absent when they never chose, unless it is one heard only by joining. */
function followedOf(stored: SubjectSubscription | undefined, subject: Subject): { followed?: boolean } {
  if (stored !== undefined) return { followed: stored.followed };
  return subject.isFollowedByDefault() ? {} : { followed: false };
}

/** The read-mark place of a thread (forums D11). */
function threadPlace(rootId: string): string {
  return `thread:${rootId}`;
}

/** The read-mark place of a subject's chat (forums D11, W8) — "the newest `_readMarks` chat entry" Chat mode opens on. */
function chatPlace(path: string): string {
  return `chat:${path}`;
}

/**
 * The subject whose chat a `channel` scope names for `viewer`: at the path,
 * readable by them (D22), with its chat lit — else null. ⭐ A private
 * channel's member list therefore reaches only its readers.
 */
async function chatAt(path: string, viewer: Stuff & Sensor): Promise<Subject | null> {
  if (!path.startsWith('/')) return null;
  const subject = await SubjectApi.subjectAt(path);
  if (subject === null || !subject.hasChat() || !(await AccessApi.mayReadAs(viewer, path))) return null;
  return subject;
}

/**
 * ⭐ A channel's member list (forums W8): the `chat who` read — named as
 * it names them — muted members included, each marked present when
 * connected now. Loaded people only (the person handle's build finds the
 * rest).
 */
async function projectMembers(channel: Subject): Promise<ForumChannelMemberRecord[]> {
  const members = await (await ChatApi.catalogue()).membersFor(channel);
  const out: ForumChannelMemberRecord[] = [];
  for (const m of members) {
    const id = m.getIdentityPath();
    if (!id) continue;
    out.push({ id, name: m.getNameInFull() || m.getPresentation(), present: m.isConnected() });
  }
  return out.sort((a, b) => Number(b.present) - Number(a.present) || a.name.localeCompare(b.name));
}

/** A thread row's counts: its replies, and — once the reader has read it — how many came since. */
function rowCounts(
  root: Entry,
  fresh: ReadonlyMap<string, number>,
  readTo: ReadonlyMap<string, number>,
): Pick<ForumEntryRecord, 'commentCount' | 'newCount'> {
  const id = root._id ?? '';
  return {
    commentCount: root.getReplies(),
    ...(readTo.has(id) ? { newCount: fresh.get(id) ?? 0 } : {}),
  };
}
