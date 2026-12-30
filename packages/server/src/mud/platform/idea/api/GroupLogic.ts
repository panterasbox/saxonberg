// GroupLogic — the hot-reloadable logic singleton behind GroupApi.
// (Doc comment on the class below so @internal lands on the reflection.)

import { ApiLogic } from '../../../lib/stuff/ApiLogic';
import { CallSecurity, Unshadowable } from '../../../lib/security/decorators';
import { SecurityPolicies } from '../../../lib/security/SecurityPolicies';
import { StuffApi } from '../../../api/stuff';
import { TemplatePaths } from '../../../lib/paths';
import { Stuff } from '../../../lib/stuff/Stuff';
import type {
  GroupRef,
  GroupRole,
  GroupChangeHandle,
  GroupChangeListener,
} from '../../../lib/social/GroupProvider';
import type GroupRegistry from '../registry/GroupRegistry';
import type { StoredDocument } from '../../../lib/document/StoredDocument';
import type { AnyActRefusal } from '../../../lib/craft/ActPlan';
import { MixinApi } from '../../../api/mixin';
import { DocumentApi } from '../../../api/document';
import { AccessApi } from '../../../api/access';
import { ParcelApi } from '../../../api/parcel';
import { PlayerApi } from '../../../api/player';
import { GrammarApi } from '../../../api/grammar';
import { ModerationApi } from '../../../api/moderation';
import { ExecutionContextApi } from '../../../api/execution-context';

const REGISTRY_PATH = TemplatePaths.groupRegistry;

const GroupApiCallers = SecurityPolicies.FromModule('/api/group#GroupApi');

/** The kind a group is kept as (paths D5). */
const GROUP_KIND = 'group';

/** Where the Compact's committees keep their groups (paths D6). */
const COMMITTEES = '/compact/committees';

/** A group's own leaf — the path segment `group make <name>` types. */
const NAME = /^[a-z0-9][a-z0-9-]*$/;

/**
 * ⭐ P29 — **the rolls code keeps.** The wizard and archwizard axis groups
 * are documents like any group, but who is on them confers code trust, so
 * the pen at their path does not change them: only `wizard grant` /
 * `wizard revoke` (through `AccessRegistry`) does. Checked at every act.
 * The same two paths `AccessRegistry` reads.
 */
const KEPT_BY_CODE: ReadonlySet<string> = new Set(['/platform/groups/wizards', '/platform/groups/archwizards']);

/**
 * Is `path` one of the rolls code keeps? Compared as a path, not a string
 * (finalize #14): a doubled or trailing slash names the same roll.
 */
function keptByCode(path: string): boolean {
  return KEPT_BY_CODE.has(path.replace(/\/{2,}/g, '/').replace(/(.)\/+$/, '$1'));
}

/** A group as kept: who is on it, who may add and remove, what a line calls it. */
export interface GroupData {
  members: string[];
  admins?: string[];
  title?: string;
  purpose?: string;
}

/** One group a person is on (or holds at their home), as a list shows it. */
export interface GroupHeld {
  path: string;
  /** The path as the asker reads it — `~/…` under their own home. */
  shown: string;
  /** What a line calls it: its title, else its leaf. */
  name: string;
  /** `holder` (the pen is theirs), `admin` or `member`. */
  role: 'holder' | 'admin' | 'member';
}

/** A group whose roster lists one of the keys (see {@link GroupLogic.groupsOf}). */
export interface GroupListing {
  path: string;
  name: string;
  members: readonly string[];
}

/** An act on a group done, or refused by its row. */
export type GroupAct<F> = { ok: true; facts: F } | AnyActRefusal;

/** A refusal from its row's code and facts. */
function refused(reason: string, facts: Record<string, unknown>): AnyActRefusal {
  return { ok: false, reason, facts };
}

/**
 * Resolve the pinned `GroupRegistry` singleton (the provider table + the
 * listeners), warming it lazily through the async `singleton()` clone path
 * when bootstrap hasn't seeded it yet (test contexts).
 */
let registryRef: GroupRegistry | null = null;
async function requireRegistry(): Promise<GroupRegistry> {
  if (registryRef) return registryRef;
  registryRef = await StuffApi.singleton<GroupRegistry>(REGISTRY_PATH);
  return registryRef;
}

/**
 * Run `step` in the group's turn at `path` ({@link DocumentApi.keptTurns}): a
 * read-change-write never interleaves. The turn is the group's OWN path, never
 * its folder's: a roll lies under an organization or a body whose path is
 * another keeper's turn, and an appointment writes the roll.
 */
function inGroup<T>(path: string, step: () => Promise<T>): Promise<T> {
  return DocumentApi.keptTurns(GROUP_KIND).run(path, step);
}

/** The stored group at `path`, as data — null when none (or another kind). */
async function readGroup(path: string): Promise<GroupData | null> {
  const doc = await DocumentApi.readKept(GROUP_KIND, path);
  return doc === null ? null : dataOf(doc);
}

/** A stored group document's data, typed. */
function dataOf(doc: StoredDocument): GroupData {
  const raw = doc.getData();
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);
  const out: GroupData = { members: list(raw.members) };
  if (Array.isArray(raw.admins)) out.admins = list(raw.admins);
  if (typeof raw.title === 'string' && raw.title !== '') out.title = raw.title;
  if (typeof raw.purpose === 'string' && raw.purpose !== '') out.purpose = raw.purpose;
  return out;
}

/** File the group at `path` — its parent folder, its leaf. */
async function writeGroup(path: string, data: GroupData): Promise<void> {
  const cut = path.lastIndexOf('/');
  const record: Record<string, unknown> = { members: data.members };
  if (data.admins !== undefined && data.admins.length > 0) record.admins = data.admins;
  if (data.title !== undefined) record.title = data.title;
  if (data.purpose !== undefined) record.purpose = data.purpose;
  await DocumentApi.fileKept(GROUP_KIND, path.slice(0, cut), record, { leaf: path.slice(cut + 1) });
}

/** The leaf of a path. */
function leafOf(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

/** What a line calls a group: its title, else its leaf. */
function nameOf(path: string, data: GroupData): string {
  return data.title ?? leafOf(path);
}

/** The acting person, or null (a guest, the system). */
function actor(): Stuff | null {
  const a = ExecutionContextApi.getActor();
  return a instanceof Stuff ? a : null;
}

/** The acting person's identity path ('' for none). */
function actorKey(): string {
  return actor()?.getIdentityPath() ?? '';
}

/** The acting person's home, or null. */
function homeOfActor(): string | null {
  return ParcelApi.homePathFor(actorKey());
}

/** A path as the asker reads it: `~/…` under their own home, else whole. */
function shownFor(path: string): string {
  const home = homeOfActor();
  if (home === null) return path;
  if (path === home) return '~';
  return path.startsWith(`${home}/`) ? `~${path.slice(home.length)}` : path;
}

/** A typed path with its `~` expanded against the asker's home, or null when `~` has no home. */
function expandTyped(typed: string): string | null {
  const t = typed.trim().replace(/(.)\/+$/, '$1');
  if (t === '~' || t.startsWith('~/')) {
    const home = homeOfActor();
    return home === null ? null : `${home}${t.slice(1)}`;
  }
  return t;
}

/**
 * Does the acting person hold the pen at `path`? (D5 — asked at every act,
 * never stored.) The store's own write gate — the one rule for whose pen it
 * is, your own home included (a bare title read refused `~/groups/<name>` to
 * its own maker: the paths drive, step 8).
 */
async function holdsPen(path: string): Promise<boolean> {
  const a = actor();
  return a !== null && (await DocumentApi.mayWrite(a, path));
}

/**
 * A member key a person TYPED, matched against the roster (`Group.memberByName`
 * before it): the key itself; a key whose last segment is it (a player id); a
 * player member whose stored name is it. Null when none.
 */
async function memberByName(keys: readonly string[], typed: string): Promise<string | null> {
  const want = typed.trim();
  if (want === '') return null;
  if (keys.includes(want)) return want;
  const bySegment = keys.find((id) => id.endsWith(`/${want}`));
  if (bySegment !== undefined) return bySegment;
  const entries: Array<{ value: string; keywords: string[]; title: string }> = [];
  for (const id of keys) {
    if (!PlayerApi.isAvatarIdentityPath(id)) continue;
    const name = await PlayerApi.storedNameOf(id.slice(id.lastIndexOf('/') + 1));
    if (name !== null) entries.push({ value: id, keywords: [name.toLowerCase()], title: name });
  }
  const answer = GrammarApi.nameAmong(want, entries);
  return answer.kind === 'one' ? answer.one : null;
}

/** A person by identity path, as a line names them — their name when known, else their key's leaf. */
async function personWords(key: string): Promise<string> {
  if (PlayerApi.isAvatarIdentityPath(key)) {
    const id = leafOf(key);
    const here = PlayerApi.findAvatarByPlayerId(id);
    if (here) return here.getName() || here.getPresentation();
    return (await PlayerApi.storedNameOf(id)) ?? id;
  }
  return StuffApi.findByTemplatePath(key)?.getPresentation() ?? leafOf(key);
}

/**
 * GroupLogic — the hot-reloadable logic singleton behind
 * {@link GroupApi}, and the **keeper of the `group` kind** (paths D5): a
 * group is a document at a path, read and written here alone through the
 * kept transport. The pen at its path is its owner — asked at every act,
 * never stored; an `admins` entry may add and remove members, nothing else.
 *
 * A ref that starts `/` is a group at that path; any other ref is a
 * provider's (`mql:` · `contacts:` · `party:`), dispatched by the pinned
 * `/platform/idea/registry/GroupRegistry`.
 *
 * Lives at `/platform/idea/api/group`. Each method is gated
 * `FromModule('/api/group#GroupApi')`.
 *
 * @internal
 */
@Unshadowable
export class GroupLogic extends ApiLogic {
  /* ───────────── reads (any ref) ───────────── */

  /** See {@link GroupApi.membersOf}. */
  @CallSecurity(GroupApiCallers)
  public async membersOf(ref: GroupRef): Promise<Stuff[]> {
    if (!ref.startsWith('/')) return (await requireRegistry()).membersOf(ref);
    const data = await readGroup(ref);
    if (data === null) return [];
    const out: Stuff[] = [];
    for (const key of data.members) {
      const member = StuffApi.findByTemplatePath(key);
      if (member) out.push(member);
    }
    return out;
  }

  /** See {@link GroupApi.rollOf}. */
  @CallSecurity(GroupApiCallers)
  public async rollOf(path: string): Promise<string[]> {
    return [...((await readGroup(path))?.members ?? [])];
  }

  /** See {@link GroupApi.roleOf}. */
  @CallSecurity(GroupApiCallers)
  public async roleOf(memberKey: string, ref: GroupRef): Promise<GroupRole | null> {
    if (!ref.startsWith('/')) return (await requireRegistry()).roleOf(memberKey, ref);
    const data = await readGroup(ref);
    if (data === null) return null;
    if (data.admins?.includes(memberKey)) return 'admin';
    return data.members.includes(memberKey) ? 'member' : null;
  }

  /** See {@link GroupApi.isMember}. */
  @CallSecurity(GroupApiCallers)
  public async isMember(memberKey: string, ref: GroupRef): Promise<boolean> {
    if (!ref.startsWith('/')) return (await requireRegistry()).isMember(memberKey, ref);
    return (await readGroup(ref))?.members.includes(memberKey) ?? false;
  }

  /** See {@link GroupApi.nameOf}. */
  @CallSecurity(GroupApiCallers)
  public async nameOf(path: string): Promise<string> {
    const data = await readGroup(path);
    return data === null ? leafOf(path) : nameOf(path, data);
  }

  /** See {@link GroupApi.groupsOf}. */
  @CallSecurity(GroupApiCallers)
  public async groupsOf(keys: readonly string[]): Promise<GroupListing[]> {
    const seen = new Map<string, GroupListing>();
    for (const key of keys) {
      if (key === '') continue;
      for (const doc of await DocumentApi.findKept(GROUP_KIND, 'members', { eq: key })) {
        const path = doc.getPath();
        if (seen.has(path)) continue;
        const data = dataOf(doc);
        seen.set(path, { path, name: nameOf(path, data), members: data.members });
      }
    }
    return [...seen.values()].sort((a, b) => a.path.localeCompare(b.path));
  }

  /** See {@link GroupApi.onMembershipChange}. */
  @CallSecurity(GroupApiCallers)
  public async onMembershipChange(ref: GroupRef, cb: GroupChangeListener): Promise<GroupChangeHandle> {
    return (await requireRegistry()).onMembershipChange(ref, cb);
  }

  /** See {@link GroupApi.parseRef}. */
  @CallSecurity(GroupApiCallers)
  public parseRef(ref: GroupRef): { source: string; id: string } {
    if (ref.startsWith('/')) return { source: '/', id: ref };
    const idx = ref.indexOf(':');
    if (idx < 0) {
      throw new Error(`GroupApi.parseRef: malformed ref '${ref}' — expected a path or 'source:id'`);
    }
    return { source: ref.slice(0, idx), id: ref.slice(idx + 1) };
  }

  /** See {@link GroupApi.registry}. */
  @CallSecurity(GroupApiCallers)
  public async registry(): Promise<GroupRegistry> {
    return requireRegistry();
  }

  /* ───────────── the installer's and the code's writes ───────────── */

  /** See {@link GroupApi.ensureGroup}. */
  @CallSecurity(GroupApiCallers)
  public async ensureGroup(
    path: string,
    init: { title?: string; purpose?: string } = {},
  ): Promise<{ ref: GroupRef; created: boolean }> {
    if (!path.startsWith('/') || !NAME.test(leafOf(path))) {
      throw new Error(`GroupApi.ensureGroup: '${path}' is not a group's path`);
    }
    return inGroup(path, async () => {
      if ((await readGroup(path)) !== null) return { ref: path, created: false };
      await writeGroup(path, { members: [], ...init });
      return { ref: path, created: true };
    });
  }

  /** See {@link GroupApi.ensureMember}. */
  @CallSecurity(GroupApiCallers)
  public async ensureMember(path: string, memberKey: string, role: 'admin' | 'member'): Promise<boolean> {
    const changed = await inGroup(path, async () => {
      const data = await readGroup(path);
      if (data === null) return false;
      let changedHere = false;
      if (!data.members.includes(memberKey)) {
        data.members.push(memberKey);
        changedHere = true;
      }
      if (role === 'admin' && !(data.admins ?? []).includes(memberKey)) {
        data.admins = [...(data.admins ?? []), memberKey];
        changedHere = true;
      }
      if (changedHere) await writeGroup(path, data);
      return changedHere;
    });
    if (changed) await this.announce(path, [memberKey]);
    return changed;
  }

  /** See {@link GroupApi.dropMember}. */
  @CallSecurity(GroupApiCallers)
  public async dropMember(path: string, memberKey: string): Promise<boolean> {
    const changed = await inGroup(path, async () => {
      const data = await readGroup(path);
      if (data === null || !data.members.includes(memberKey)) return false;
      data.members = data.members.filter((k) => k !== memberKey);
      if (data.admins !== undefined) data.admins = data.admins.filter((k) => k !== memberKey);
      await writeGroup(path, data);
      return true;
    });
    if (changed) await this.announce(path, [memberKey]);
    return changed;
  }

  /* ───────────── the `group` verb's acts (the actor from the context) ───────────── */

  /** See {@link GroupApi.named}. */
  @CallSecurity(GroupApiCallers)
  public async named(typed: string): Promise<GroupAct<{ path: string }>> {
    const word = typed.trim();
    const expanded = expandTyped(word);
    if (expanded === null || expanded === '') return refused('group-not-found', { word });
    if (expanded.startsWith('/')) {
      return (await readGroup(expanded)) !== null
        ? { ok: true, facts: { path: expanded } }
        : refused('group-not-found', { word });
    }
    // ⭐ Your own home first: `stargazers` is `~/groups/stargazers` when you have one.
    const home = homeOfActor();
    if (home !== null && NAME.test(expanded) && (await readGroup(`${home}/groups/${expanded}`)) !== null) {
      return { ok: true, facts: { path: `${home}/groups/${expanded}` } };
    }
    const paths = (await this.heldBy()).map((g) => g.path);
    // ⭐ And a Compact committee whose PEN you hold names by its leaf too —
    // the soul committee is the Minister of Culture's, the Prime Minister's
    // while the seat is vacant: `group add soul <player>` (culture-language
    // ruling 34; drive step 15 found it refused as *no group of yours*).
    // ⭐ A committee is kept at `/compact/committees/<name>`, so the word's
    // last segment IS the record to read, and one pen is asked (P36).
    const committee = `${COMMITTEES}/${leafOf(expanded).toLowerCase()}`;
    if (
      !paths.includes(committee) &&
      GrammarApi.pathAmong(expanded, [committee]).kind !== 'none' &&
      (await readGroup(committee)) !== null &&
      (await holdsPen(committee))
    ) {
      paths.push(committee);
    }
    const answer = GrammarApi.pathAmong(expanded, paths);
    if (answer.kind === 'one') return { ok: true, facts: { path: answer.one } };
    if (answer.kind === 'tie') {
      return refused('group-ambiguous', { word, paths: GrammarApi.joinList(answer.tie.map(shownFor)) });
    }
    return refused('group-not-found', { word });
  }

  /** See {@link GroupApi.make}. */
  @CallSecurity(GroupApiCallers)
  public async make(typed: string): Promise<GroupAct<{ path: string; shown: string }>> {
    const word = typed.trim();
    const expanded = expandTyped(word);
    const home = homeOfActor();
    let path: string;
    if (expanded !== null && expanded.startsWith('/')) {
      path = expanded;
    } else if (home !== null && expanded !== null) {
      path = `${home}/groups/${expanded}`;
    } else {
      return refused('group-no-home', {});
    }
    const leaf = leafOf(path);
    if (!NAME.test(leaf)) return refused('group-bad-name', { name: leaf });
    // A group's name is the host filter's too (D12).
    const filtered = ModerationApi.hostFilterRefusal(leaf);
    if (filtered !== null) return { ok: false, reason: filtered.reason, facts: filtered.facts };
    if (keptByCode(path) || !(await holdsPen(path))) return refused('group-no-pen', { path: shownFor(path) });
    const made = await inGroup(path, async () => {
      if ((await DocumentApi.read(path)) !== null) return false;
      // ⭐ Its maker is its first member (what a circle is for — the
      // `~stargazers` relation, renown within it): holding the pen is a
      // different thing, and stays with the path.
      const maker = actorKey();
      await writeGroup(path, { members: PlayerApi.isAvatarIdentityPath(maker) ? [maker] : [] });
      return true;
    });
    if (!made) return refused('group-exists', { path: shownFor(path) });
    return { ok: true, facts: { path, shown: shownFor(path) } };
  }

  /** See {@link GroupApi.add}. */
  @CallSecurity(GroupApiCallers)
  public async add(path: string, person: Stuff): Promise<GroupAct<{ person: string; group: string }>> {
    const gate = await this.mayChangeMembers(path);
    if (gate !== null) return gate;
    // Players only (paths requirements § Who carries it): an NPC is never a member who votes.
    const key = person.getIdentityPath() ?? '';
    if (!PlayerApi.isAvatarStuff(person) || !PlayerApi.isAvatarIdentityPath(key)) {
      return refused('group-players-only', { person: person.getPresentation() });
    }
    const data = await inGroup(path, async () => {
      const now = await readGroup(path);
      if (now === null) return 'gone' as const; // renamed or disbanded this moment
      if (now.members.includes(key)) return null;
      now.members.push(key);
      await writeGroup(path, now);
      return now;
    });
    if (data === 'gone') return refused('group-not-found', { word: shownFor(path) });
    const words = await personWords(key);
    if (data === null) return refused('group-already-member', { person: words, group: shownFor(path) });
    await this.announce(path, [key]);
    return { ok: true, facts: { person: words, group: nameOf(path, data) } };
  }

  /** See {@link GroupApi.remove}. */
  @CallSecurity(GroupApiCallers)
  public async remove(path: string, typedMember: string): Promise<GroupAct<{ person: string; group: string }>> {
    const gate = await this.mayChangeMembers(path);
    if (gate !== null) return gate;
    const done = await inGroup(path, async () => {
      const data = await readGroup(path);
      if (data === null) return null;
      const key = await memberByName(data.members, typedMember);
      if (key === null) return null;
      data.members = data.members.filter((k) => k !== key);
      if (data.admins !== undefined) data.admins = data.admins.filter((k) => k !== key);
      await writeGroup(path, data);
      return { key, data };
    });
    if (done === null) return refused('group-not-a-member', { person: typedMember.trim(), group: shownFor(path) });
    await this.announce(path, [done.key]);
    return { ok: true, facts: { person: await personWords(done.key), group: nameOf(path, done.data) } };
  }

  /** See {@link GroupApi.setRole}. */
  @CallSecurity(GroupApiCallers)
  public async setRole(
    path: string,
    typedMember: string,
    role: string,
  ): Promise<GroupAct<{ person: string; group: string; role: string }>> {
    // ⭐ The word first: `owner` is retired, and saying so is the answer
    // whoever asks (the requirements' transcript).
    if (role === 'owner') return refused('group-no-owner-role', { path: shownFor(path) });
    if (role !== 'admin' && role !== 'member') return refused('group-role-unknown', { role });
    if (keptByCode(path)) return refused('group-kept-by-code', { path });
    // Trust is granted only by the pen (D5): an admin adds and removes, nothing else.
    if (!(await holdsPen(path))) return refused('group-no-pen', { path: shownFor(path) });
    const done = await inGroup(path, async () => {
      const data = await readGroup(path);
      if (data === null) return null;
      const key = await memberByName(data.members, typedMember);
      if (key === null) return null;
      const admins = (data.admins ?? []).filter((k) => k !== key);
      if (role === 'admin') admins.push(key);
      data.admins = admins;
      await writeGroup(path, data);
      return { key, data };
    });
    if (done === null) return refused('group-not-a-member', { person: typedMember.trim(), group: shownFor(path) });
    await this.announce(path, [done.key]);
    return { ok: true, facts: { person: await personWords(done.key), group: nameOf(path, done.data), role } };
  }

  /** See {@link GroupApi.roster}. */
  @CallSecurity(GroupApiCallers)
  public async roster(
    path: string,
  ): Promise<GroupAct<{ shown: string; name: string; members: string[]; admins: string[] }>> {
    const data = await readGroup(path);
    if (data === null) return refused('group-not-found', { word: shownFor(path) });
    // ⭐ A roster shows to the path's readers — and to the group's own people.
    const key = actorKey();
    const own = key !== '' && (data.members.includes(key) || (data.admins ?? []).includes(key));
    if (!own && !(await AccessApi.mayRead(path))) return refused('group-roll-private', { path: shownFor(path) });
    const members: string[] = [];
    for (const k of data.members) members.push(await personWords(k));
    const admins: string[] = [];
    for (const k of data.admins ?? []) admins.push(await personWords(k));
    return { ok: true, facts: { shown: shownFor(path), name: nameOf(path, data), members, admins } };
  }

  /** See {@link GroupApi.disband}. */
  @CallSecurity(GroupApiCallers)
  public async disband(path: string): Promise<GroupAct<{ shown: string }>> {
    if (keptByCode(path)) return refused('group-kept-by-code', { path });
    if (!(await holdsPen(path))) return refused('group-no-pen', { path: shownFor(path) });
    const before = await readGroup(path);
    if (before === null) return refused('group-not-found', { word: shownFor(path) });
    await inGroup(path, () => DocumentApi.deleteKept(GROUP_KIND, path));
    await this.announce(path, before.members);
    return { ok: true, facts: { shown: shownFor(path) } };
  }

  /** See {@link GroupApi.rename}. */
  @CallSecurity(GroupApiCallers)
  public async rename(path: string, newName: string): Promise<GroupAct<{ from: string; to: string }>> {
    const name = newName.trim();
    if (!NAME.test(name)) return refused('group-bad-name', { name });
    const filtered = ModerationApi.hostFilterRefusal(name);
    if (filtered !== null) return { ok: false, reason: filtered.reason, facts: filtered.facts };
    if (keptByCode(path)) return refused('group-kept-by-code', { path });
    // ⭐ The group moves to a sibling path; both ends are the pen's. Nothing
    // that named the old path follows it (requirements § Nothing retargets).
    const to = `${path.slice(0, path.lastIndexOf('/'))}/${name}`;
    // …and neither end is a roll code keeps (finalize #14).
    if (keptByCode(to)) return refused('group-kept-by-code', { path: to });
    if (!(await holdsPen(path)) || !(await holdsPen(to))) return refused('group-no-pen', { path: shownFor(path) });
    // ⭐ Both ends' turns together, in path order so two renames never wait on
    // each other: whoever joins or leaves meanwhile is on the roll that moves,
    // and two groups never take one name.
    const [first, second] = path < to ? [path, to] : [to, path];
    const move = async (): Promise<GroupAct<GroupData>> => {
      const data = await readGroup(path);
      if (data === null) return refused('group-not-found', { word: shownFor(path) });
      if ((await DocumentApi.read(to)) !== null) return refused('group-exists', { path: shownFor(to) });
      await writeGroup(to, data);
      await DocumentApi.deleteKept(GROUP_KIND, path);
      return { ok: true, facts: data };
    };
    // The same name: one path, one turn, and `group-exists` as ever.
    const moved = await inGroup(first, () => (first === second ? move() : inGroup(second, move)));
    if (!moved.ok) return moved;
    await this.announce(path, moved.facts.members);
    return { ok: true, facts: { from: shownFor(path), to: shownFor(to) } };
  }

  /** See {@link GroupApi.mine}. */
  @CallSecurity(GroupApiCallers)
  public async mine(): Promise<GroupHeld[]> {
    return this.heldBy();
  }

  /* ───────────── internals ───────────── */

  /**
   * The groups the acting person is on, an admin of, or holds at their
   * home, each once, by path — the candidates a suffix is named among.
   */
  private async heldBy(): Promise<GroupHeld[]> {
    const a = actor();
    if (a === null) return [];
    const key = a.getIdentityPath() ?? '';
    const out = new Map<string, GroupHeld>();
    const home = ParcelApi.homePathFor(key);
    if (home !== null) {
      for (const doc of await DocumentApi.listKept(GROUP_KIND, `${home}/groups`)) {
        const path = doc.getPath();
        out.set(path, { path, shown: shownFor(path), name: nameOf(path, dataOf(doc)), role: 'holder' });
      }
    }
    for (const field of ['admins', 'members'] as const) {
      for (const doc of await DocumentApi.findKept(GROUP_KIND, field, { eq: key })) {
        const path = doc.getPath();
        if (out.has(path)) continue;
        out.set(path, {
          path,
          shown: shownFor(path),
          name: nameOf(path, dataOf(doc)),
          role: field === 'admins' ? 'admin' : 'member',
        });
      }
    }
    return [...out.values()].sort((x, y) => x.path.localeCompare(y.path));
  }

  /**
   * Why the acting person may not add or remove members at `path`.
   *
   * @nothing they may: they hold the pen, or are the group's admin.
   */
  private async mayChangeMembers(path: string): Promise<AnyActRefusal | null> {
    if (keptByCode(path)) return refused('group-kept-by-code', { path });
    if (await holdsPen(path)) return null;
    const data = await readGroup(path);
    if (data === null) return refused('group-not-found', { word: shownFor(path) });
    const key = actorKey();
    if (key !== '' && (data.admins ?? []).includes(key)) return null;
    return refused('group-no-pen', { path: shownFor(path) });
  }

  /**
   * Tell the group's listeners it changed, and refresh the resident groups
   * of each member it touched whose body is in the world — they were not
   * listening to it yet (naming overhaul D-B11).
   */
  private async announce(path: string, keys: readonly string[]): Promise<void> {
    (await requireRegistry()).fireChange(path);
    for (const key of keys) {
      for (const body of StuffApi.findByIdentityPath(key)) {
        if (MixinApi.isContacts(body)) await body.refreshGroups();
      }
    }
  }
}

