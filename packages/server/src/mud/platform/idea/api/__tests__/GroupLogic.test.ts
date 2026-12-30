/**
 * Groups kept at paths (paths W3, D5): the installer's and the code's seams
 * (`ensureGroup` / `ensureMember` / `dropMember`, gated) and the `group`
 * verb's acts — the pen at the path asked at every act, an admin adding
 * and removing, `owner` refused by its word whoever asks, a roster read by
 * the path's readers and the group's own people, a bare name meaning your
 * own `~/groups/<name>` first, and the axis groups the pen never changes.
 *
 * The kept transport is the in-memory fake (`installKeptFake`); title is a
 * stub of `AccessApi.canAtPath` per test.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import GroupRegistry from '../../registry/GroupRegistry';
import { GroupApi } from '../../../../api/group';
import { StuffApi } from '../../../../api/stuff';
import { AccessApi } from '../../../../api/access';
import { PlayerApi } from '../../../../api/player';
import { DocumentApi } from '../../../../api/document';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { SecurityError } from '../../../../lib/security/errors';
import { ProxyApi } from '../../../../api/proxy';
import { GroupLogic } from '../GroupLogic';
import { ManagedGroupProvider } from '../../../../lib/social/providers/ManagedGroupProvider';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import Thing from '../../../thing/Thing';
import { asModule, makeStuffAtPath, stampIdentityPathForTest } from '../../../../lib/security/__tests__/test-setup';

/** A roll read as the engine reads one (finalize #7: the raw roll reads are gated to their callers). */
const asEngine = <T>(fn: () => T): T => asModule('/platform/idea/api/AccessLogic#AccessLogic', fn);
/** A roll written as the installer writes one — through the proxied logic, whose announcement only it may make (finalize #19). */
const asInstaller = <T>(fn: () => T): T => asModule('/platform/idea/api/PackLogic#PackLogic', fn);
import { installKeptFake, type KeptFake } from '../../../../lib/document/__tests__/kept-fake';

const ALICE = '/platform/agent/Avatar/alice';
const BOB = '/platform/agent/Avatar/bob';
const CAROL = '/platform/agent/Avatar/carol';
const ROLL = '/guild/moderators/members';

let kept: KeptFake;
let acting: Stuff | null;
/** Who holds the pen at which paths (the canAtPath stub). */
let pens: Map<string, Set<string>>;

function person(key: string): Stuff {
  const s = makeStuffAtPath(() => new Thing(), `/test/people/${key.slice(key.lastIndexOf('/') + 1)}`);
  stampIdentityPathForTest(s, key);
  return s;
}

function as(who: Stuff | null): void {
  acting = who;
}

function holds(key: string, path: string): void {
  const set = pens.get(path) ?? new Set<string>();
  set.add(key);
  pens.set(path, set);
}

async function boot(): Promise<GroupRegistry> {
  const reg = makeStuffAtPath(() => new GroupRegistry(), '/platform/idea/registry/GroupRegistry');
  await reg.onCreate();
  return reg;
}

/** The raw (ungated) logic — the installer gate is on the Api (the `WikiRegistry.test` idiom). */
function rawLogic(): GroupLogic {
  const logic = StuffApi.singletonSync('/platform/idea/api/group', () => new GroupLogic());
  return ProxyApi.unwrap(logic as unknown as Stuff) as unknown as GroupLogic;
}

beforeEach(async () => {
  StuffApi.clearAll();
  kept = installKeptFake();
  acting = null;
  pens = new Map();
  vi.spyOn(ExecutionContextApi, 'getActor').mockImplementation(() => acting);
  vi.spyOn(AccessApi, 'canAtPath').mockImplementation(async (who, _action, path) => {
    const key = (who as Stuff | null)?.getIdentityPath() ?? '';
    // A home is its member's (rung 2), as the registry answers it.
    if (path.startsWith(`/home/${key.slice(key.lastIndexOf('/') + 1)}/`)) return true;
    for (const [p, set] of pens) if ((path === p || path.startsWith(`${p}/`)) && set.has(key)) return true;
    return false;
  });
  vi.spyOn(AccessApi, 'mayRead').mockResolvedValue(false);
  vi.spyOn(DocumentApi, 'read').mockImplementation(async (path) => {
    const d = kept.docs.get(path);
    return d ? ({ getPath: () => path, getKind: () => d.kind, getData: () => d.data } as never) : null;
  });
  // A group is kept: it goes by its keeper's `deleteKept` (the fake's), never the plain delete.
  vi.spyOn(DocumentApi, 'delete').mockRejectedValue(new Error('a kept record is not deleted by the pen'));
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(true);
  vi.spyOn(PlayerApi, 'storedNameOf').mockImplementation(async (id) => id.charAt(0).toUpperCase() + id.slice(1));
  await boot();
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('GroupApi.ensureGroup / ensureMember — the installer seams', () => {
  it('files a group once at its path, then finds it unchanged', async () => {
    const logic = rawLogic();
    expect(await logic.ensureGroup(ROLL, { title: "the Moderators' Guild" })).toEqual({ ref: ROLL, created: true });
    expect(await logic.ensureGroup(ROLL, { title: 'something else' })).toEqual({ ref: ROLL, created: false });
    expect(kept.docs.get(ROLL)?.data).toEqual({ members: [], title: "the Moderators' Guild" });
  });

  it('refuses a ref that is not a group path', async () => {
    await expect(rawLogic().ensureGroup('wardens', {})).rejects.toThrow(/not a group's path/);
  });

  it('ensureMember is refused from a caller outside the installer, the access registry and employment', () => {
    expect(() => GroupApi.ensureMember(ROLL, ALICE, 'member')).toThrow(SecurityError);
  });

  it('adds once, announces once, and reads back by path', async () => {
    const logic = rawLogic();
    await logic.ensureGroup(ROLL, {});
    const fire = vi.spyOn(ManagedGroupProvider.prototype, 'fireChange');
    expect(await asInstaller(() => GroupApi.ensureMember(ROLL, ALICE, 'member'))).toBe(true);
    expect(await asInstaller(() => GroupApi.ensureMember(ROLL, ALICE, 'member'))).toBe(false);
    expect(fire).toHaveBeenCalledTimes(1);
    expect(fire).toHaveBeenCalledWith(ROLL);
    expect(await asEngine(() => GroupApi.isMember(ALICE, ROLL))).toBe(true);
    expect(await asEngine(() => GroupApi.roleOf(ALICE, ROLL))).toBe('member');
    expect(await asEngine(() => GroupApi.rollOf(ROLL))).toEqual([ALICE]);
    expect(await asInstaller(() => GroupApi.dropMember(ROLL, ALICE))).toBe(true);
    expect(await asEngine(() => GroupApi.rollOf(ROLL))).toEqual([]);
  });

  it('⭐ finalize #7: the raw roll reads refuse a caller that is not the engine', async () => {
    const logic = rawLogic();
    await logic.ensureGroup(ROLL, {});
    await asInstaller(() => GroupApi.ensureMember(ROLL, ALICE, 'member'));
    expect(() => GroupApi.rollOf(ROLL)).toThrow(SecurityError);
    expect(() => GroupApi.isMember(ALICE, ROLL)).toThrow(SecurityError);
    expect(() => GroupApi.roleOf(ALICE, ROLL)).toThrow(SecurityError);
    expect(() => GroupApi.groupsOf([ALICE])).toThrow(SecurityError);
    expect(() => asModule('/platform/idea/api/MailLogic#MailLogic', () => GroupApi.rollOf(ROLL))).toThrow(SecurityError);
  });

  it('a provider ref is the registry\'s, a path ref never is', async () => {
    const reg = StuffApi.findByTemplatePath<GroupRegistry>('/platform/idea/registry/GroupRegistry')!;
    await expect(reg.membersOf(ROLL)).rejects.toThrow(/read it through GroupApi/);
    expect(GroupApi.parseRef(ROLL)).toEqual({ source: '/', id: ROLL });
    expect(GroupApi.parseRef('mql:species:x')).toEqual({ source: 'mql', id: 'species:x' });
  });
});

describe('the `group` verb — the pen at the path is the owner', () => {
  it('make keeps a bare name at your home, you its first member; a path needs the pen', async () => {
    const alice = person(ALICE);
    as(alice);
    const made = await GroupApi.make('stargazers');
    expect(made).toEqual({ ok: true, facts: { path: '/home/alice/groups/stargazers', shown: '~/groups/stargazers' } });
    expect(kept.docs.get('/home/alice/groups/stargazers')?.data).toEqual({ members: [ALICE] });
    expect(await GroupApi.make('stargazers')).toEqual({ ok: false, reason: 'group-exists', facts: { path: '~/groups/stargazers' } });
    expect(await GroupApi.make('/guild/moderators/members')).toEqual({
      ok: false,
      reason: 'group-no-pen',
      facts: { path: '/guild/moderators/members' },
    });
    expect((await GroupApi.make('Star Gazers')).ok).toBe(false);
  });

  it('a guest has no home: a bare name is refused in words, and /home/guest-* is not theirs', async () => {
    const guest = person('/platform/agent/Avatar/guest-1');
    as(guest);
    expect(await GroupApi.make('stargazers')).toEqual({ ok: false, reason: 'group-no-home', facts: {} });
    expect(kept.docs.size).toBe(0);
  });

  it('two players each make their own stargazers — names are not realm-unique', async () => {
    as(person(ALICE));
    expect((await GroupApi.make('stargazers')).ok).toBe(true);
    as(person(BOB));
    expect((await GroupApi.make('stargazers')).ok).toBe(true);
    expect([...kept.docs.keys()].filter((p) => p.endsWith('/stargazers'))).toEqual([
      '/home/alice/groups/stargazers',
      '/home/bob/groups/stargazers',
    ]);
    // Each names their own by the bare word (the home first), and lists it by path.
    expect(await GroupApi.named('stargazers')).toEqual({ ok: true, facts: { path: '/home/bob/groups/stargazers' } });
    expect((await GroupApi.mine()).map((g) => [g.shown, g.role])).toEqual([['~/groups/stargazers', 'holder']]);
  });

  it('the guild roll: the pen adds, a member is refused naming the pen, owner is refused naming the holder', async () => {
    await rawLogic().ensureGroup(ROLL, { title: "the Moderators' Guild" });
    const wren = person('/platform/agent/Avatar/wren');
    holds('/platform/agent/Avatar/wren', ROLL);
    const alice = person(ALICE);
    const bob = person(BOB);
    as(wren);
    expect(await GroupApi.add(ROLL, alice)).toEqual({
      ok: true,
      facts: { person: 'Alice', group: "the Moderators' Guild" },
    });
    as(alice);
    // Alice names it by a trailing part — it is one of hers now.
    expect(await GroupApi.named('moderators/members')).toEqual({ ok: true, facts: { path: ROLL } });
    expect(await GroupApi.add(ROLL, bob)).toEqual({ ok: false, reason: 'group-no-pen', facts: { path: ROLL } });
    expect(await GroupApi.setRole(ROLL, 'alice', 'owner')).toEqual({
      ok: false,
      reason: 'group-no-owner-role',
      facts: { path: ROLL },
    });
    // Only the pen grants trust; an admin may then add.
    expect((await GroupApi.setRole(ROLL, 'alice', 'admin')).ok).toBe(false);
    as(wren);
    expect((await GroupApi.setRole(ROLL, 'alice', 'admin')).ok).toBe(true);
    as(alice);
    expect((await GroupApi.add(ROLL, bob)).ok).toBe(true);
    expect(await asEngine(() => GroupApi.rollOf(ROLL))).toEqual([ALICE, BOB]);
  });

  it('⭐ a Compact committee names by its leaf to whoever holds its pen — `group add soul …` (culture-language ruling 34)', async () => {
    const SOUL = '/compact/committees/soul';
    await rawLogic().ensureGroup(SOUL, { title: 'the soul committee' });
    const pm = person('/platform/agent/Avatar/pm');
    as(pm);
    expect((await GroupApi.named('soul')).ok).toBe(false);
    holds('/platform/agent/Avatar/pm', SOUL);
    expect(await GroupApi.named('soul')).toEqual({ ok: true, facts: { path: SOUL } });
    // Someone who holds no pen still finds no committee by its leaf.
    as(person(BOB));
    expect((await GroupApi.named('soul')).ok).toBe(false);
  });

  it('a roster shows to the path\'s readers and the group\'s own people — not to a stranger', async () => {
    await rawLogic().ensureGroup(ROLL, {});
    await asInstaller(() => GroupApi.ensureMember(ROLL, ALICE, 'member'));
    as(person(CAROL));
    expect(await GroupApi.roster(ROLL)).toEqual({ ok: false, reason: 'group-roll-private', facts: { path: ROLL } });
    as(person(ALICE));
    const shown = await GroupApi.roster(ROLL);
    expect(shown.ok && shown.facts.members).toEqual(['Alice']);
  });

  it('remove and rename are the pen\'s; a renamed group moves to a sibling path', async () => {
    const alice = person(ALICE);
    as(alice);
    await GroupApi.make('stargazers');
    await GroupApi.add('/home/alice/groups/stargazers', person(BOB));
    expect(await GroupApi.remove('/home/alice/groups/stargazers', 'bob')).toEqual({
      ok: true,
      facts: { person: 'Bob', group: 'stargazers' },
    });
    expect(await GroupApi.rename('/home/alice/groups/stargazers', 'skywatch')).toEqual({
      ok: true,
      facts: { from: '~/groups/stargazers', to: '~/groups/skywatch' },
    });
    expect(kept.docs.has('/home/alice/groups/stargazers')).toBe(false);
    expect(kept.docs.has('/home/alice/groups/skywatch')).toBe(true);
    expect((await GroupApi.disband('/home/alice/groups/skywatch')).ok).toBe(true);
    expect(kept.docs.size).toBe(0);
  });

  it('⭐ two joining at once are both on the roll; one joining as the group is renamed is on the roll that moved, or told', async () => {
    as(person(ALICE));
    await GroupApi.make('stargazers');
    const [bob, carol] = [person(BOB), person(CAROL)];
    const AT = '/home/alice/groups/stargazers';
    const TO = '/home/alice/groups/skywatch';
    await Promise.all([GroupApi.add(AT, bob), GroupApi.add(AT, carol)]);
    expect(kept.docs.get(AT)!.data.members).toEqual([ALICE, BOB, CAROL]);
    await GroupApi.remove(AT, 'bob');
    // Bob is added between the reading of the roll that moves and the moving.
    const read = DocumentApi.read.bind(DocumentApi);
    let joining: ReturnType<typeof GroupApi.add> | null = null;
    vi.spyOn(DocumentApi, 'read').mockImplementation(async (path: string) => {
      if (path === TO && joining === null) {
        joining = GroupApi.add(AT, bob);
        await new Promise((r) => setTimeout(r, 5));
        return null;
      }
      return read(path);
    });
    expect((await GroupApi.rename(AT, 'skywatch')).ok).toBe(true);
    const joined = await joining!;
    const onRoll = (kept.docs.get(TO)!.data.members as string[]).includes(BOB);
    expect(joined.ok).toBe(onRoll);
    if (!joined.ok) expect(joined.reason).toBe('group-not-found');
    expect(kept.docs.has(AT)).toBe(false);
  });

  it('⭐ two groups renamed to one name at once: one takes it, the other is told it is taken, and neither roll is lost', async () => {
    as(person(ALICE));
    await GroupApi.make('one');
    await GroupApi.make('two');
    vi.spyOn(DocumentApi, 'read').mockImplementation(async (path: string) => (kept.docs.has(path) ? ({} as never) : null));
    const moved = await Promise.all([
      GroupApi.rename('/home/alice/groups/one', 'both'),
      GroupApi.rename('/home/alice/groups/two', 'both'),
    ]);
    expect(moved.map((m) => m.ok).sort()).toEqual([false, true]);
    expect(moved.find((m) => !m.ok)).toMatchObject({ reason: 'group-exists' });
    expect(kept.docs.size).toBe(2);
  });

  it('P29 — the axis groups refuse the verb whoever holds their pen', async () => {
    await rawLogic().ensureGroup('/platform/groups/wizards', {});
    const exec = person('/platform/agent/Avatar/exec');
    holds('/platform/agent/Avatar/exec', '/platform');
    as(exec);
    expect(await GroupApi.add('/platform/groups/wizards', exec)).toEqual({
      ok: false,
      reason: 'group-kept-by-code',
      facts: { path: '/platform/groups/wizards' },
    });
    expect(await asEngine(() => GroupApi.rollOf('/platform/groups/wizards'))).toEqual([]);
    // ⭐ finalize #14: the same roll by another spelling, and a rename onto it.
    expect(await GroupApi.add('/platform/groups//wizards/', exec)).toMatchObject({ ok: false, reason: 'group-kept-by-code' });
    await rawLogic().ensureGroup('/platform/groups/sorcerers', {});
    expect(await GroupApi.rename('/platform/groups/sorcerers', 'wizards')).toEqual({
      ok: false,
      reason: 'group-kept-by-code',
      facts: { path: '/platform/groups/wizards' },
    });
  });
});
