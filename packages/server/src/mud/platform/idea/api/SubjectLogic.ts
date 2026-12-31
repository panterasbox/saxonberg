// SubjectLogic — the hot-reloadable logic singleton behind SubjectApi.
// (Doc comment lives on the class declaration so @internal lands on the
// reflection TypeDoc emits, not on the module.)

import { createHash } from 'crypto';
import type { DraftRecord } from '@saxonberg/types';
import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { AccessApi } from '../../../api/access';
import { MixinApi } from '../../../api/mixin';
import { DocumentApi } from '../../../api/document';
import { ExecutionContextApi } from '../../../api/execution-context';
import { GrammarApi } from '../../../api/grammar';
import { ModerationApi } from '../../../api/moderation';
import { ParcelApi } from '../../../api/parcel';
import { PlayerApi } from '../../../api/player';
import { TemplatePaths } from '../../../lib/paths';
import { Refusal } from '../../../lib/errors';
import { Stuff } from '../../../lib/stuff/Stuff';
import Subject, {
  type SubjectChildren,
  type SubjectData,
  type SubjectSurface,
  type SubjectSurfaceSettings,
  type ChatPin,
} from '../../../lib/forum/Subject';
import SubjectCatalogue, { EVERY_SUBJECT, NO_HOME } from '../catalogue/SubjectCatalogue';
import type { SubjectSubscription } from '../catalogue/SubjectCatalogue';
import type Avatar from '../../../lib/character/Avatar';
import type { SubjectAnswer, SubjectNamed, SubjectReaders } from '../../../api/subject';

const CATALOGUE_PATH = TemplatePaths.subjectCatalogue;
const SUBJECT_KIND = 'subject';

const SubjectApiCallers = SecurityPolicies.FromModule('/api/subject#SubjectApi');
/** The F2 actor face (SubjectSubscriber hosts) forwards here as the actor. */
const SubjectActorCallers = SecurityPolicies.AnyOf(
  SubjectApiCallers,
  SecurityPolicies.AllOf(
    SecurityPolicies.FromMixin('SubjectSubscriberMixin'),
    SecurityPolicies.SelfSubject(0),
  ),
);

/** A person's own drafts — asked by the person, of themselves (forums D12, P2-a). */
const DraftOwnerCallers = SecurityPolicies.AllOf(
  SecurityPolicies.FromMixin('SubjectSubscriberMixin'),
  SecurityPolicies.SelfSubject(0),
);

/** The kind a draft is kept as (`content/kinds/draft.yaml`). */
const DRAFT_KIND = 'draft';
/** Where in a home the drafts are kept (`/home/<key>/drafts/<leaf>`). */
const DRAFTS_FOLDER = 'drafts';
/** The longest place key a composer may name. */
const DRAFT_PLACE_MAX = 200;
/**
 * ⭐ The place keys a composer makes (the client's `useDraft` callers): a
 * command being composed (`compose:<verb words>`), a channel's line
 * (`chat:<path>`), a direct conversation (`dm:<key>`). Anything else is no
 * composer's, and is neither kept nor read.
 */
const DRAFT_PLACE_SHAPE = /^(compose|chat|dm):\S/;
/**
 * ⭐ How many drafts a home keeps — the newest, by when each was last kept.
 * 50 covers every channel, conversation and open reply a person plausibly
 * leaves half-written, and bounds a home's drafts at 50 × the body cap
 * (about 2 MB) whatever a client sends.
 */
const DRAFTS_KEPT = 50;
/** The longest body a draft keeps — a draft past it is not kept, the composer still holds it. */
const DRAFT_BODY_MAX = 40_000;
/** The longest title or flair a draft keeps. */
const DRAFT_LINE_MAX = 300;

/** The kind a follow is kept as (`content/kinds/follow.yaml`). */
const FOLLOW_KIND = 'follow';
/** Where in a home the follows are kept (`/home/<key>/follows/<leaf>`). */
const FOLLOWS_FOLDER = 'follows';

/** A place's draft (or follow) leaf: one path segment, whatever the place's key holds. */
function draftLeaf(place: string): string {
  return createHash('sha256').update(place).digest('hex').slice(0, 24);
}

/** Is `place` a key a composer makes (see {@link DRAFT_PLACE_SHAPE})? */
function isDraftPlace(place: string): boolean {
  return place.length <= DRAFT_PLACE_MAX && DRAFT_PLACE_SHAPE.test(place);
}

/** Where `holder`'s draft for `place` is kept, or null for someone with no home (a guest). */
function draftPathOf(holder: Stuff, place: string): { home: string; path: string } | null {
  const home = ParcelApi.homePathFor(holder.getIdentityPath());
  if (home === null) return null;
  return { home, path: `${home}/${DRAFTS_FOLDER}/${draftLeaf(place)}` };
}

/**
 * SubjectLogic — the hot-reloadable logic singleton behind {@link SubjectApi}
 * (the floor build, D18–D23).
 *
 * A subject is a `subject` document at a path. Making one is a write in the
 * maker's own frame — the store's title gate IS *anyone with the pen there*;
 * who reads it is the path's readers (`AccessApi.mayRead`). Every decision a
 * `subject`, `forum` or `chat` command needs about a subject is taken here:
 * naming one by path or leaf among those the actor may read, the pen for
 * `make` / `forum on` / `chat on` / `children` / `close`, the children rule
 * for a fork, a closed subject refusing a post. Controllers only word the
 * answer (P5).
 *
 * Lives at `/platform/idea/api/subject` (a stateless `Stuff` singleton).
 * Every helper is a module function, so no method calls another through the
 * gate.
 *
 * @internal
 */
@Unshadowable
export class SubjectLogic extends ApiLogic {
  /**
   * ⭐ The draft `holder` keeps for `place` (forums D12), or null — read by
   * its owner alone (the gate), kept under their home by this logic alone
   * (the kind's keeper).
   */
  @CallSecurity(DraftOwnerCallers)
  public async draftAt(holder: Stuff, place: string): Promise<DraftRecord | null> {
    if (!isDraftPlace(place)) return null;
    const where = draftPathOf(holder, place);
    if (where === null) return null;
    const doc = await DocumentApi.readKept(DRAFT_KIND, where.path);
    if (doc === null) return null;
    const data = doc.getData();
    // The leaf is a hash: a record for another place is no draft of this one.
    if (data.place !== place || typeof data.body !== 'string' || typeof data.at !== 'number') return null;
    return {
      place,
      body: data.body,
      at: data.at,
      ...(typeof data.title === 'string' ? { title: data.title } : {}),
      ...(typeof data.flair === 'string' ? { flair: data.flair } : {}),
    };
  }

  /**
   * ⭐ Keep `holder`'s draft for `place`, or drop it (`null`) — forums D12.
   * A guest has no home: nothing is kept, and the composer holds the text.
   * A draft too long to keep is not kept (the composer still holds it).
   */
  @CallSecurity(DraftOwnerCallers)
  public async keepDraft(
    holder: Stuff,
    place: string,
    draft: { body: string; title?: string; flair?: string } | null,
  ): Promise<void> {
    if (!isDraftPlace(place)) return;
    const where = draftPathOf(holder, place);
    if (where === null) return;
    if (draft === null || (draft.body.trim() === '' && !draft.title?.trim())) {
      await DocumentApi.deleteKept(DRAFT_KIND, where.path);
      return;
    }
    if (draft.body.length > DRAFT_BODY_MAX) return;
    const line = (v: string | undefined): string | undefined =>
      v !== undefined && v.trim() !== '' ? v.slice(0, DRAFT_LINE_MAX) : undefined;
    const title = line(draft.title);
    const flair = line(draft.flair);
    // In the home's turn: a draft filing prunes the folder beside it.
    await DocumentApi.keptTurns(DRAFT_KIND).run(where.home, async () => {
      const fresh = (await DocumentApi.readKept(DRAFT_KIND, where.path)) === null;
      await DocumentApi.fileKept(
        DRAFT_KIND,
        `${where.home}/${DRAFTS_FOLDER}`,
        {
          place,
          body: draft.body,
          ...(title !== undefined ? { title } : {}),
          ...(flair !== undefined ? { flair } : {}),
          at: Date.now(),
          wipedWithAccounts: true,
        },
        { leaf: draftLeaf(place) },
      );
      // ⭐ Only a NEW place can carry the folder past its bound, so only it
      // lists the folder — at most DRAFTS_KEPT + 1 records, never more.
      if (fresh) await pruneDrafts(where.home);
    });
  }

  /** See {@link SubjectApi.subjectAt}. */
  @CallSecurity(SubjectApiCallers)
  public async subjectAt(path: string): Promise<Subject | null> {
    return subjectAtImpl(path);
  }

  /** See {@link SubjectApi.resolve}. */
  @CallSecurity(SubjectActorCallers)
  public async resolve(actor: Stuff, word: string): Promise<SubjectNamed> {
    return resolveImpl(actor, word);
  }

  /** See {@link SubjectApi.nameFor}. */
  @CallSecurity(SubjectActorCallers)
  public async nameFor(actor: Stuff, path: string): Promise<string> {
    return nameForImpl(actor, path);
  }

  /** See {@link SubjectApi.readableBy}. */
  @CallSecurity(SubjectActorCallers)
  public async readableBy(actor: Stuff): Promise<Subject[]> {
    AccessApi.requireActor(actor);
    return readableImpl();
  }

  /** See {@link SubjectApi.readableFor}. */
  @CallSecurity(SubjectApiCallers)
  public async readableFor(person: Stuff): Promise<Subject[]> {
    return readableImpl(person);
  }

  /** See {@link SubjectApi.childrenOf}. */
  @CallSecurity(SubjectApiCallers)
  public async childrenOf(path: string): Promise<Subject[]> {
    const under = await readableImpl();
    return under.filter((s) => s.getParentPath() === path);
  }

  /**
   * See {@link SubjectApi.mayPost}.
   * @nothing they may post: there is nothing to refuse.
   */
  @CallSecurity(SubjectApiCallers)
  public async mayPost(actor: Stuff, subject: Subject, on: SubjectSurface): Promise<Refusal | null> {
    AccessApi.requireActor(actor);
    const path = subject.getPath();
    if (!(await AccessApi.mayRead(path))) return new Refusal('not-board-member', { path });
    const closed = closedRefusal(subject);
    if (closed !== null) return closed;
    // ⭐ Its chat may be its holder's alone to post on (the inbox build, D19);
    // a board on the same subject is unaffected.
    if (on === 'open-chat' && subject.isReadOnly() && !(await DocumentApi.mayWrite(actor, path))) {
      return new Refusal('chat-read-only', { channel: subject.getLeaf() });
    }
    return null;
  }

  /** See {@link SubjectApi.audienceOf}. */
  @CallSecurity(SubjectApiCallers)
  public async audienceOf(subject: Subject, candidates: readonly Stuff[]): Promise<Stuff[]> {
    const readers = await AccessApi.readersOf(subject.getPath());
    if (readers.mode === 'public') return [...candidates];
    const out: Stuff[] = [];
    for (const c of candidates) {
      if (await AccessApi.mayReadAs(c, subject.getPath())) out.push(c);
    }
    return out;
  }

  /** See {@link SubjectApi.readersWord}. */
  @CallSecurity(SubjectApiCallers)
  public async readersWord(path: string): Promise<SubjectReaders> {
    return (await AccessApi.readersOf(path)).mode;
  }

  /** See {@link SubjectApi.make}. */
  @CallSecurity(SubjectApiCallers)
  public async make(actor: Stuff, nameOrPath: string): Promise<SubjectAnswer> {
    AccessApi.requireActor(actor);
    const path = pathFor(actor, nameOrPath);
    if (path === null) {
      // A bare name files in your home; a guest has none (owner, paths review).
      const typed = nameOrPath.trim();
      if (typed !== '' && !typed.startsWith('/')) return refused('subject-no-home', {});
      return refused('subject-no-pen', { path: nameOrPath });
    }
    const leaf = leafOf(path);
    if ((await requireCatalogue()).reservedNames().has(leaf.toLowerCase())) {
      return refused('subject-reserved', { word: leaf });
    }
    // ⭐ A board in a commons (forums D21): anyone may start one directly
    // under a `children: grant` subject, and is granted its title.
    const commons = await commonsAbove(path);
    if (commons !== null) return makeInCommons(actor, path, leaf);
    if (!(await DocumentApi.mayWrite(actor, path))) return refused('subject-no-pen', { path });
    if ((await subjectAtImpl(path)) !== null) return refused('subject-exists', { path });
    // The name is read by everyone who reads the path: the host's filter (D12).
    const filtered = ModerationApi.hostFilterRefusal(leaf);
    if (filtered !== null) return { ok: false, reason: filtered.reason, facts: filtered.facts ?? {} };
    await DocumentApi.save(path, SUBJECT_KIND, { title: leaf, surfaces: {} });
    const reason = await madeReason(actor, path);
    // ⭐ Your home's subject as you read it — `~/stargazers` (paths W3's transcript).
    const home = MixinApi.isWorkspace(actor) ? actor.getHomePath() : null;
    const shown = reason === 'subject-made-home' && home !== null ? `~${path.slice(home.length)}` : path;
    return { ok: true, reason, facts: { path: shown }, path };
  }

  /** See {@link SubjectApi.light}. */
  @CallSecurity(SubjectApiCallers)
  public async light(
    actor: Stuff,
    word: string,
    surface: SubjectSurface,
    settings: SubjectSurfaceSettings,
  ): Promise<SubjectAnswer> {
    const named = await resolveImpl(actor, word);
    if (!named.ok) return named;
    const subject = named.subject;
    const path = subject.getPath();
    if (!(await DocumentApi.mayWrite(actor, path))) return refused('subject-no-pen', { path });
    await writeAsHolder(subject.withSurface(surface, settings));
    return { ok: true, reason: 'subject-lit', facts: { path, surface }, path };
  }

  /** See {@link SubjectApi.setChildren}. */
  @CallSecurity(SubjectApiCallers)
  public async setChildren(actor: Stuff, word: string, who: string): Promise<SubjectAnswer> {
    const named = await resolveImpl(actor, word);
    if (!named.ok) return named;
    const subject = named.subject;
    const path = subject.getPath();
    if (who !== 'anyone' && who !== 'holder') return refused('subject-children-say', {});
    if (!(await DocumentApi.mayWrite(actor, path))) {
      return refused('subject-children-not-holder', { path });
    }
    await writeAsHolder(subject.withChildren(who as SubjectChildren));
    return {
      ok: true,
      reason: who === 'holder' ? 'subject-children-holder' : 'subject-children-anyone',
      facts: { path },
      path,
    };
  }

  /** See {@link SubjectApi.close}. */
  @CallSecurity(SubjectApiCallers)
  public async close(actor: Stuff, word: string, continuesAt: string | null): Promise<SubjectAnswer> {
    const named = await resolveImpl(actor, word);
    if (!named.ok) return named;
    const subject = named.subject;
    const path = subject.getPath();
    if (!(await DocumentApi.mayWrite(actor, path))) {
      return refused('subject-close-not-holder', { path });
    }
    if (subject.isClosed()) return refused('subject-already-closed', { path });
    let pointer: string | null = null;
    if (continuesAt !== null && continuesAt.trim() !== '') {
      const typed = continuesAt.trim();
      if (typed.startsWith('/')) {
        pointer = typed;
      } else {
        const named = await resolveImpl(actor, typed);
        if (!named.ok) return named;
        pointer = named.subject.getPath();
      }
    }
    await writeAsHolder(subject.withClosed(pointer));
    return pointer !== null
      ? { ok: true, reason: 'subject-closed-to', facts: { path, pointer }, path }
      : { ok: true, reason: 'subject-closed', facts: { path }, path };
  }

  /** See {@link SubjectApi.fork}. */
  @CallSecurity(SubjectApiCallers)
  public async fork(actor: Stuff, parentPath: string, name: string): Promise<SubjectAnswer> {
    AccessApi.requireActor(actor);
    const parent = await subjectAtImpl(parentPath);
    if (parent === null || !(await AccessApi.mayRead(parentPath))) {
      return refused('subject-not-found', { word: parentPath });
    }
    const closed = closedRefusal(parent);
    if (closed !== null) return { ok: false, reason: closed.reason, facts: closed.facts ?? {} };
    const leaf = name.trim();
    if (!leaf || leaf.includes('/')) return refused('subject-no-pen', { path: `${parentPath}/${leaf}` });
    if ((await requireCatalogue()).reservedNames().has(leaf.toLowerCase())) {
      return refused('subject-reserved', { word: leaf });
    }
    const holdsParent = await DocumentApi.mayWrite(actor, parentPath);
    if (parent.getChildren() === 'holder' && !holdsParent) {
      return refused('subject-children-holder-only', { path: parentPath });
    }
    const path = `${parentPath}/${leaf}`;
    if ((await subjectAtImpl(path)) !== null) return refused('subject-exists', { path });
    const data: SubjectData = { title: leaf, surfaces: {} };
    // ⭐ A reader without the pen forks through this logic's own write (D23):
    // the child is kept by whoever holds the path, as every subject is.
    if (await DocumentApi.mayWrite(actor, path)) await DocumentApi.save(path, SUBJECT_KIND, data);
    else await DocumentApi.saveSubjectFor(path, data);
    return { ok: true, reason: 'subject-promoted', facts: { path }, path };
  }

  /** See {@link SubjectApi.makeFor}. */
  @CallSecurity(SubjectApiCallers)
  public async makeFor(
    path: string,
    data: SubjectData,
    readers?: { mode: SubjectReaders; allow?: readonly string[] },
  ): Promise<Subject> {
    // Refuse a malformed subject before anything is written.
    const subject = (await requireCatalogue()).parse(data, path);
    await DocumentApi.saveSubjectFor(path, subject.toData());
    if (readers !== undefined) {
      await AccessApi.setReadersFor(path, { mode: readers.mode });
      for (const who of readers.allow ?? []) await AccessApi.setReadersFor(path, { allow: who });
    }
    return subject;
  }

  /** See {@link SubjectApi.allowReader}. */
  @CallSecurity(SubjectApiCallers)
  public async allowReader(actor: Stuff, path: string, who: string): Promise<boolean> {
    AccessApi.requireActor(actor);
    const answer = await AccessApi.setReaders(path, { allow: who });
    return !(answer instanceof Refusal);
  }

  /** See {@link SubjectApi.closeFor}. */
  @CallSecurity(SubjectApiCallers)
  public async closeFor(path: string): Promise<void> {
    const subject = await subjectAtImpl(path);
    if (subject === null || subject.isClosed()) return;
    await DocumentApi.saveSubjectFor(path, subject.withClosed(null).toData());
  }

  /** See {@link SubjectApi.setChatPins}. */
  @CallSecurity(SubjectApiCallers)
  public async setChatPins(path: string, pins: readonly ChatPin[]): Promise<void> {
    const subject = await subjectAtImpl(path);
    if (subject === null) return;
    await DocumentApi.saveSubjectFor(path, subject.withChatPins(pins).toData());
  }

  /** See {@link SubjectApi.reservedNames}. */
  @CallSecurity(SubjectApiCallers)
  public async reservedNames(): Promise<ReadonlySet<string>> {
    return (await requireCatalogue()).reservedNames();
  }

  /** See {@link SubjectApi.subscriptionOf}. */
  @CallSecurity(SubjectActorCallers)
  public async getSubscription(avatar: Avatar, path: string): Promise<SubjectSubscription> {
    return (await requireCatalogue()).getSubscription(avatar, path, await followedByDefault(avatar, path));
  }

  /**
   * The policy update of a person's subscription to `path` — ⭐ THE write of
   * a follow (`subject follow`, `forum follow`, `chat join` / `leave` /
   * `mute`): the person's stored bit and the follower record move together
   * ({@link keepFollowRecord}).
   */
  @CallSecurity(SubjectActorCallers)
  public async setSubscription(
    avatar: Avatar,
    path: string,
    next: Partial<SubjectSubscription>,
  ): Promise<SubjectSubscription> {
    const merged = (await requireCatalogue()).setSubscription(avatar, path, next, await followedByDefault(avatar, path));
    await keepFollowRecord(avatar, path);
    return merged;
  }

  /** Follow / unfollow `path` (see {@link setSubscription}). */
  @CallSecurity(SubjectActorCallers)
  public async follow(avatar: Avatar, path: string, followed: boolean): Promise<SubjectSubscription> {
    const merged = (await requireCatalogue()).follow(avatar, path, followed);
    await keepFollowRecord(avatar, path);
    return merged;
  }

  /** Mute / unmute one surface of `path` (see {@link setSubscription}). */
  @CallSecurity(SubjectActorCallers)
  public async mute(
    avatar: Avatar,
    path: string,
    surface: SubjectSurface,
    muted: boolean,
  ): Promise<SubjectSubscription> {
    const merged = (await requireCatalogue()).mute(avatar, path, surface, muted, await followedByDefault(avatar, path));
    await keepFollowRecord(avatar, path);
    return merged;
  }

  /** See {@link SubjectApi.followersOf}. */
  @CallSecurity(SubjectApiCallers)
  public async followersOf(path: string, forwarding: boolean): Promise<string[]> {
    const everyone = (await AccessApi.readersOf(path)).mode === 'public';
    const out: string[] = [];
    for (const doc of await DocumentApi.findKept(FOLLOW_KIND, 'place', { eq: path })) {
      const { follower: who, forward } = doc.getData();
      if (typeof who !== 'string' || who === '' || out.includes(who) || (forwarding && forward !== true)) continue;
      if (!everyone && !(await readsNow(who, path))) continue;
      out.push(who);
    }
    return out;
  }

  /** See {@link SubjectApi.catalogue}. */
  @CallSecurity(SubjectApiCallers)
  public async catalogue(): Promise<SubjectCatalogue> {
    return requireCatalogue();
  }
}

// ---------------------------------------------------------------------------
// Helpers (module-private, off-class, not part of the public surface).
// ---------------------------------------------------------------------------

/** Does `avatar`, when they never chose, follow the subject at `path`? One that is gone says yes, as it always did. */
async function followedByDefault(avatar: Avatar, path: string): Promise<boolean> {
  // Chosen: nobody asks the subject.
  if (avatar.getSubjectSubscription(path) !== undefined) return true;
  return (await subjectAtImpl(path))?.isFollowedByDefault() ?? true;
}

/** Is `path` followed by `avatar`'s STORED choice (Home's bit, forums W9) — never the default? */
function storedFollow(avatar: Avatar, path: string): boolean {
  return avatar.getSubjectSubscription(path)?.followed === true;
}

/** Keep a home's newest {@link DRAFTS_KEPT} drafts; the oldest go. Run in the home's turn. */
async function pruneDrafts(home: string): Promise<void> {
  const drafts = await DocumentApi.listKept(DRAFT_KIND, `${home}/${DRAFTS_FOLDER}`);
  if (drafts.length <= DRAFTS_KEPT) return;
  const at = (d: { getData(): Record<string, unknown> }): number => {
    const v = d.getData().at;
    return typeof v === 'number' ? v : 0;
  };
  const oldestFirst = [...drafts].sort((a, b) => at(a) - at(b));
  for (const d of oldestFirst.slice(0, drafts.length - DRAFTS_KEPT)) {
    await DocumentApi.deleteKept(DRAFT_KIND, d.getPath());
  }
}

/**
 * ⭐⭐ **The follower record** (forums audit fix wave) — who follows `path`
 * is a record written where the choice is made, never a walk of whoever is
 * loaded. The record holds the STORED choice (Home is what you chose — the
 * default follow of a channel you never touched is no record), kept under
 * the follower's own home at `/home/<key>/follows/<leaf>` with the subject
 * path on its card, so a subject's followers are one indexed read
 * ({@link SubjectLogic.followersOf}) and an offline follower is told.
 * ⭐ DERIVED from the stored bit AFTER the write, in the home's turn (the
 * /finalize audit): filed when it is followed, struck when it is not — so
 * two follows and unfollows at once leave the record saying what the bit
 * says, whichever wrote last. A guest has no home and keeps no record.
 */
async function keepFollowRecord(avatar: Avatar, path: string): Promise<void> {
  const who = avatar.getIdentityPath();
  const home = ParcelApi.homePathFor(who);
  if (home === null || who === null) return;
  const leaf = draftLeaf(path);
  await DocumentApi.keptTurns(FOLLOW_KIND).run(home, async () => {
    const at = `${home}/${FOLLOWS_FOLDER}/${leaf}`;
    // Read inside the turn: the bit as it stands after every earlier write.
    if (!storedFollow(avatar, path)) {
      await DocumentApi.deleteKept(FOLLOW_KIND, at);
      return;
    }
    // ⭐ What a feed's poster reads for somebody away: whether its lines also
    // go to their inbox (the inbox build, D2).
    const forward = avatar.getSubjectSubscription(path)?.forward === true;
    const kept = (await DocumentApi.readKept(FOLLOW_KIND, at))?.getData();
    if (kept !== undefined && (kept.forward === true) === forward) return;
    await DocumentApi.fileKept(
      FOLLOW_KIND,
      `${home}/${FOLLOWS_FOLDER}`,
      { place: path, follower: who, ...(forward ? { forward } : {}), at: kept?.at ?? Date.now(), wipedWithAccounts: true },
      { leaf },
    );
  });
}

/**
 * ⭐ May the follower at `who` read the private `path` NOW? Asked of their
 * body when it is in the world. ⚠ An offline follower of a PRIVATE subject
 * fails closed: whether an identity reads a private path with nobody to
 * ask is the person handle's (person-targeting-slate § 3) — a notice never
 * names a thread to somebody the holder has since shut out.
 */
async function readsNow(who: string, path: string): Promise<boolean> {
  const body = StuffApi.findByIdentityPath(who).find((s) => PlayerApi.isAvatarStuff(s)) ?? null;
  return body !== null && (await AccessApi.mayReadAs(body, path));
}

/** No module-level memo: a memo would pin a stale catalogue across an HMR reseed. */
async function requireCatalogue(): Promise<SubjectCatalogue> {
  return StuffApi.singleton<SubjectCatalogue>(CATALOGUE_PATH);
}

/** A worded refusal. */
function refused(reason: string, facts: Record<string, unknown>): SubjectAnswer {
  return { ok: false, reason, facts };
}

function leafOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/**
 * The subject at `path`, or null. ⭐ A subject is a catalogued kind, so the
 * store serves its document to anyone who names the exact path; when no
 * document of the kind is there the read is the path's readers', and a
 * refusal then means *no subject there* (the store never says what a
 * private branch holds).
 */
async function subjectAtImpl(path: string): Promise<Subject | null> {
  if (!path.startsWith('/')) return null;
  const catalogue = await requireCatalogue();
  const resident = catalogue.peek(path);
  if (resident !== null) return resident;
  let doc;
  try {
    doc = await DocumentApi.read(path);
  } catch (err) {
    // @quiet a refused read of an empty private path is "no subject there".
    if (err instanceof Refusal && err.reason === 'document-read-denied') return null;
    throw err;
  }
  if (doc === null || doc.getKind() !== SUBJECT_KIND) return null;
  return catalogue.remember(path, catalogue.parse(doc.getData(), path));
}

/** Every subject whoever is acting may read — or `person`, when named. */
async function readableImpl(person?: Stuff): Promise<Subject[]> {
  const catalogue = await requireCatalogue();
  const out: Subject[] = [];
  for (const place of await placesFor(person)) {
    for (const { path, data } of await catalogue.listedAt(place)) {
      const may = person !== undefined ? await AccessApi.mayReadAs(person, path) : await AccessApi.mayRead(path);
      if (!may) continue;
      out.push(catalogue.peek(path) ?? catalogue.remember(path, catalogue.parse(data, path)));
    }
  }
  return out.sort((a, b) => a.getPath().localeCompare(b.getPath()));
}

/**
 * ⭐ Where a reader's subjects can lie (sweep-2 K18): on nobody's home
 * ground, and in the homes they may read something of (`homesOpenTo`). Any
 * other home is its member's alone, so none of its subjects is asked about —
 * ⚠ except for the system, and for somebody who may be inspecting any home:
 * they are asked about every subject there is.
 */
async function placesFor(person?: Stuff): Promise<string[]> {
  if (person === undefined && ExecutionContextApi.actingSystem() !== null) return [EVERY_SUBJECT];
  const acting: unknown = person ?? ExecutionContextApi.getActor();
  const homes = await AccessApi.homesOpenTo(acting instanceof Stuff ? acting : null);
  return homes === null ? [EVERY_SUBJECT] : [NO_HOME, ...homes];
}

/**
 * ⭐ A subject named in a command (G3): a word starting `/` is a path; else
 * its last word, when that names one subject the actor may read.
 */
async function resolveImpl(actor: Stuff, word: string): Promise<SubjectNamed> {
  AccessApi.requireActor(actor);
  const typed = word.trim();
  if (typed.startsWith('/')) {
    const path = typed.length > 1 ? typed.replace(/\/+$/, '') : typed;
    const subject = await subjectAtImpl(path);
    if (subject !== null && (await AccessApi.mayRead(path))) return { ok: true, subject };
    return { ok: false, reason: 'subject-not-found', facts: { word: typed } };
  }
  // ⭐ D154 (G-B8): a trailing part of a path — `moderators/bill-3` — is
  // found by its last segment, as a single word is, and named among the
  // readable by the path rule. A single word keeps the one naming rule
  // exactly as it was (its leaf, through `nameAmong`).
  const segments = typed.replace(/\/+$/, '').split('/').filter((s) => s.length > 0);
  const leaf = segments.at(-1) ?? typed;
  const readable = await readableByLeaf(leaf);
  if (segments.length > 1) {
    const byPath = new Map(readable.map((s) => [s.getPath(), s]));
    const named = GrammarApi.pathAmong(typed, [...byPath.keys()]);
    if (named.kind === 'one') return { ok: true, subject: byPath.get(named.one)! };
    if (named.kind === 'none') return { ok: false, reason: 'subject-not-found', facts: { word: typed } };
    return { ok: false, reason: 'subject-ambiguous', facts: { word: typed, paths: [...named.tie].sort().join(', ') } };
  }
  const answer = GrammarApi.nameAmong(
    typed,
    readable.map((s) => ({ value: s, keywords: [s.getLeaf().toLowerCase()], title: s.getPath() })),
  );
  if (answer.kind === 'one') return { ok: true, subject: answer.one };
  if (answer.kind === 'none') return { ok: false, reason: 'subject-not-found', facts: { word: typed } };
  return {
    ok: false,
    reason: 'subject-ambiguous',
    facts: { word: typed, paths: answer.tie.map((s) => s.getPath()).sort().join(', ') },
  };
}

/**
 * The subjects whoever is acting may read whose card carries `word` (the
 * leaf, the title's words) — the candidates a name is chosen among.
 */
async function readableByLeaf(word: string): Promise<Subject[]> {
  const catalogue = await requireCatalogue();
  const docs = await DocumentApi.findByKey(SUBJECT_KIND, 'word', { eq: word.toLowerCase() });
  const readable: Subject[] = [];
  for (const doc of docs) {
    if (!(await AccessApi.mayRead(doc.getPath()))) continue;
    readable.push(catalogue.peek(doc.getPath()) ?? catalogue.remember(doc.getPath(), catalogue.parse(doc.getData(), doc.getPath())));
  }
  return readable;
}

/**
 * ⭐ How `actor` names the subject at `path` (D155): the shortest trailing
 * part of it no other subject they may read ends with — among those that
 * share its leaf. Asked in the actor's own frame, every time.
 */
async function nameForImpl(actor: Stuff, path: string): Promise<string> {
  AccessApi.requireActor(actor);
  const leaf = path.replace(/\/+$/, '').split('/').pop() ?? path;
  const among = (await readableByLeaf(leaf)).map((s) => s.getPath()).filter((p) => p.split('/').pop() === leaf);
  return GrammarApi.shortestSuffix(path, among);
}

/**
 * A closed subject refuses a post and a new child, showing where it continues.
 * @nothing an open subject: no refusal.
 */
function closedRefusal(subject: Subject): Refusal | null {
  if (!subject.isClosed()) return null;
  const pointer = subject.continuesAt();
  return new Refusal('subject-is-closed', {
    path: subject.getPath(),
    ...(pointer !== null ? { pointer } : {}),
  });
}

/**
 * Where `subject make <name | path>` makes it: a path as typed; `~/…` and a
 * bare name in the maker's home (forums D21: `~/subjects/notes`).
 */
function pathFor(actor: Stuff, nameOrPath: string): string | null {
  const typed = nameOrPath.trim();
  if (!typed) return null;
  if (typed.startsWith('/')) return typed.length > 1 ? typed.replace(/\/+$/, '') : null;
  const home = MixinApi.isWorkspace(actor) ? actor.getHomePath() : null;
  if (home === null) return null;
  const rest = (typed === '~' ? '' : typed.startsWith('~/') ? typed.slice(2) : typed).replace(/\/+$/, '');
  return rest === '' || rest.startsWith('/') ? null : `${home}/${rest}`;
}

/**
 * ⭐ The commons `path` is a board of, or null (forums D21, P29): its
 * parent is a subject whose `children` is `grant` AND a parcel row sits
 * exactly at the parent's path — read now, at `make`, never trusted from
 * when the document was saved. Only a DIRECT child: a board's own
 * children are its holder's business.
 */
async function commonsAbove(path: string): Promise<Subject | null> {
  const at = path.lastIndexOf('/');
  if (at <= 0) return null;
  const parentPath = path.slice(0, at);
  const parent = await subjectAtImpl(parentPath);
  if (parent === null || parent.getChildren() !== 'grant') return null;
  const parcel = await ParcelApi.coveringParcelOf(parentPath);
  return parcel !== null && parcel.getExtent() === parentPath ? parent : null;
}

/**
 * Start a board in a commons (forums D21): the maker is granted the title
 * at `path` (a child parcel of the commons'), its readers are set public at
 * its own path BEFORE anything is written there — so a readers setting on
 * the commons never inherits into it (P23, P33) — and the subject is saved
 * in the maker's own frame, its open forum and chat lit, wiped with the
 * accounts each night as the maker's account is.
 */
async function makeInCommons(actor: Stuff, path: string, leaf: string): Promise<SubjectAnswer> {
  const maker = actor.getIdentityPath();
  if (maker === null || !PlayerApi.isAvatarIdentityPath(maker)) return refused('subject-no-pen', { path });
  if ((await subjectAtImpl(path)) !== null) return refused('subject-exists', { path });
  // The name is read by everyone who reads the path: the host's filter (D12).
  const filtered = ModerationApi.hostFilterRefusal(leaf);
  if (filtered !== null) return { ok: false, reason: filtered.reason, facts: filtered.facts ?? {} };
  const parentPath = path.slice(0, path.lastIndexOf('/'));
  await ParcelApi.subdivide(path, parentPath, { kind: 'player', templatePath: maker });
  await AccessApi.setReadersFor(path, { mode: 'public' });
  const data: SubjectData = {
    title: leaf,
    surfaces: { 'open-forum': {}, 'open-chat': {} },
    wipedWithAccounts: true,
  };
  await DocumentApi.save(path, SUBJECT_KIND, data);
  return { ok: true, reason: 'subject-made-commons', facts: { path }, path };
}

/** The reply `make` words: in your home, in a private branch, or public. */
async function madeReason(actor: Stuff, path: string): Promise<string> {
  const home = MixinApi.isWorkspace(actor) ? actor.getHomePath() : null;
  if (home !== null && path.startsWith(`${home}/`)) return 'subject-made-home';
  const readers = await AccessApi.readersOf(path);
  return readers.mode === 'public' ? 'subject-made-public' : 'subject-made-private';
}

/** A holder's change to their subject — the plain save, in their own frame. */
async function writeAsHolder(subject: Subject): Promise<void> {
  await DocumentApi.save(subject.getPath(), SUBJECT_KIND, subject.toData());
}
