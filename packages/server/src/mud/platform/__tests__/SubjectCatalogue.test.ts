/**
 * Subjects at paths through `SubjectApi` and the `SubjectCatalogue` (the
 * floor build, W2; D18–D23):
 *
 *   - `make`: a bare name lands in the maker's home, a path where they hold
 *     the pen; the reply names the readers (home · public · a private
 *     branch); refused `subject-no-pen`, `subject-exists`,
 *     `subject-reserved`;
 *   - `resolve` (G3): a path, or a last word among the subjects the actor
 *     may read — one resolves, two are `subject-ambiguous`, none (or none
 *     readable) `subject-not-found`;
 *   - `children` and `close` are the holder's (the pen at the path), and a
 *     close's pointer may be a word;
 *   - the subscription store is keyed by PATH: follow toggles, mute
 *     silences one surface without un-following.
 *
 * The store, the readers and the pen are the forum kit's (`forum-kit.ts`).
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../lib/stuff/Idea';
import { PropertiedMixin } from '../../lib/stuff/Propertied';
import { SubjectSubscriberMixin } from '../../lib/forum/SubjectSubscriber';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { StuffApi } from '../../api/stuff';
import { SubjectApi } from '../../api/subject';
import { ModerationApi } from '../../api/moderation';
import { TestHarnessApi } from '../../api/test-harness';
import type Avatar from '../../lib/character/Avatar';
import type { Stuff } from '../../lib/stuff/Stuff';
import { installForumKit, type ForumKit } from '../../lib/forum/__tests__/forum-kit';
import { ExecutionContextApi } from '../../api/execution-context';
import { MixinApi } from '../../api/mixin';
import { ForumsLogic } from '../idea/api/ForumsLogic';
import type Subject from '../../lib/forum/Subject';

/** `SubjectApi.subjectAt`, asked as the forum logic asks it — the read is gated to its callers (D219). */
function subjectAt(path: string): Promise<Subject | null> {
  return ExecutionContextApi.runRoot(makeStuff(() => new ForumsLogic()), 'test', () => SubjectApi.subjectAt(path), {
    acting: { system: 'test' },
  }) as Promise<Subject | null>;
}


/** A body with a home — `getHomePath` is the workspace's (paths review), so `make` asks it of an author. */
class FakeAvatar extends SubjectSubscriberMixin(PropertiedMixin(Idea)) {
  public home: string | null = '';
  public getHomePath(): string | null {
    return this.home;
  }
}

/** A person whose home is `/home/<key>`. */
function person(key: string): Avatar & Stuff {
  const avatar = makeStuffAtPath(() => new FakeAvatar(), `/platform/agent/Avatar/${key}`);
  avatar.home = `/home/${key}`;
  return avatar as unknown as Avatar & Stuff;
}

let kit: ForumKit;

beforeEach(() => {
  StuffApi.clearAll();
  kit = installForumKit();
  // The kit's actors have no workspace; this suite's people do — a bare name lands in a HOME (W0).
  const isWorkspace = MixinApi.isWorkspace.bind(MixinApi);
  vi.spyOn(MixinApi, 'isWorkspace').mockImplementation(((s: Stuff) => s instanceof FakeAvatar || isWorkspace(s)) as never);
  vi.spyOn(ModerationApi, 'hostFilterRefusal').mockReturnValue(null);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

const as = <T>(who: Stuff, fn: () => Promise<T>): Promise<T> => TestHarnessApi.actAs(who, fn);

describe('SubjectApi.make (D18)', () => {
  it('a bare name lands in your home, private like your home', async () => {
    const wren = person('wren');
    kit.makePrivate('/home/wren', wren);
    const answer = await as(wren, () => SubjectApi.make(wren, 'stargazers'));
    expect(answer).toEqual({
      ok: true,
      reason: 'subject-made-home',
      // ⭐ Your home's subject as you read it (paths W3's transcript: "You made the subject ~/stargazers.").
      facts: { path: '~/stargazers' },
      path: '/home/wren/stargazers',
    });
    const made = await subjectAt('/home/wren/stargazers');
    expect(made?.getTitle()).toBe('stargazers');
    expect(made?.getSurfaces()).toEqual([]);
  });

  it('a path where you hold the pen: public outside a home, or private like its branch', async () => {
    const wren = person('wren');
    kit.hold('/test/guild', wren);
    expect(await as(wren, () => SubjectApi.make(wren, '/test/guild/hall'))).toMatchObject({
      ok: true,
      reason: 'subject-made-public',
      path: '/test/guild/hall',
    });
    kit.makePrivate('/test/guild/back', wren);
    expect(await as(wren, () => SubjectApi.make(wren, '/test/guild/back/room'))).toMatchObject({
      ok: true,
      reason: 'subject-made-private',
    });
  });

  it('refuses no pen, a subject already there, and a reserved word', async () => {
    const wren = person('wren');
    const ash = person('ash');
    kit.hold('/test/guild', wren);
    expect(await as(ash, () => SubjectApi.make(ash, '/test/guild/hall'))).toEqual({
      ok: false,
      reason: 'subject-no-pen',
      facts: { path: '/test/guild/hall' },
    });
    kit.subject('/home/ash/gossip', []);
    expect(await as(ash, () => SubjectApi.make(ash, 'gossip'))).toEqual({
      ok: false,
      reason: 'subject-exists',
      facts: { path: '/home/ash/gossip' },
    });
    expect(await as(ash, () => SubjectApi.make(ash, 'close'))).toEqual({
      ok: false,
      reason: 'subject-reserved',
      facts: { word: 'close' },
    });
  });
});

describe('SubjectApi.make — a guest has no home (owner, paths review)', () => {
  it('a bare name is refused in words (the pen under /home/guest-* is AccessRegistry.canAtPath.test\'s)', async () => {
    const guest = person('guest-1');
    (guest as unknown as FakeAvatar).home = null;
    expect(await as(guest, () => SubjectApi.make(guest, 'stargazers'))).toEqual({
      ok: false,
      reason: 'subject-no-home',
      facts: {},
    });
  });
});

describe('SubjectApi.resolve (G3)', () => {
  it('a path, or a last word that names one subject you may read', async () => {
    const wren = person('wren');
    kit.subject('/compact/legislature/floor/standing-act', ['open-forum']);
    const byPath = await as(wren, () => SubjectApi.resolve(wren, '/compact/legislature/floor/standing-act'));
    expect(byPath.ok && byPath.subject.getPath()).toBe('/compact/legislature/floor/standing-act');
    const byLeaf = await as(wren, () => SubjectApi.resolve(wren, 'Standing-Act'));
    expect(byLeaf.ok && byLeaf.subject.getPath()).toBe('/compact/legislature/floor/standing-act');
  });

  it('two readable subjects of one word are ambiguous; an unreadable one does not count', async () => {
    const wren = person('wren');
    const ash = person('ash');
    kit.subject('/test/a/gossip', []);
    kit.subject('/test/b/gossip', []);
    kit.subject('/home/ash/gossip', []);
    kit.makePrivate('/home/ash', ash);
    expect(await as(wren, () => SubjectApi.resolve(wren, 'gossip'))).toEqual({
      ok: false,
      reason: 'subject-ambiguous',
      facts: { word: 'gossip', paths: '/test/a/gossip, /test/b/gossip' },
    });
    // ash reads all three.
    const forAsh = await as(ash, () => SubjectApi.resolve(ash, 'gossip'));
    expect(forAsh.ok).toBe(false);
    expect(!forAsh.ok && forAsh.facts.paths).toBe('/home/ash/gossip, /test/a/gossip, /test/b/gossip');
  });

  it('names nothing it cannot read, by path or by word', async () => {
    const wren = person('wren');
    const ash = person('ash');
    kit.subject('/home/ash/diary', []);
    kit.makePrivate('/home/ash', ash);
    expect(await as(wren, () => SubjectApi.resolve(wren, '/home/ash/diary'))).toEqual({
      ok: false,
      reason: 'subject-not-found',
      facts: { word: '/home/ash/diary' },
    });
    expect(await as(wren, () => SubjectApi.resolve(wren, 'diary'))).toEqual({
      ok: false,
      reason: 'subject-not-found',
      facts: { word: 'diary' },
    });
    expect((await as(wren, () => SubjectApi.readableBy(wren))).map((s) => s.getPath())).toEqual([]);
    expect((await as(ash, () => SubjectApi.readableBy(ash))).map((s) => s.getPath())).toEqual(['/home/ash/diary']);
  });

  it('a trailing part of a path names one of two subjects sharing a leaf (D154, G-B8)', async () => {
    const wren = person('wren');
    kit.subject('/compact/legislature/floor/standing-act/bill-12', ['ordered-forum']);
    kit.subject('/guild/moderators/bill-12', ['ordered-forum']);
    const guild = await as(wren, () => SubjectApi.resolve(wren, 'moderators/bill-12'));
    expect(guild.ok && guild.subject.getPath()).toBe('/guild/moderators/bill-12');
    const compact = await as(wren, () => SubjectApi.resolve(wren, 'standing-act/bill-12'));
    expect(compact.ok && compact.subject.getPath()).toBe('/compact/legislature/floor/standing-act/bill-12');
    // The bare leaf is the ambiguity line, as before.
    expect(await as(wren, () => SubjectApi.resolve(wren, 'bill-12'))).toEqual({
      ok: false,
      reason: 'subject-ambiguous',
      facts: { word: 'bill-12', paths: '/compact/legislature/floor/standing-act/bill-12, /guild/moderators/bill-12' },
    });
    // A part that is not a whole segment names nothing.
    expect(await as(wren, () => SubjectApi.resolve(wren, 'erators/bill-12'))).toEqual({
      ok: false,
      reason: 'subject-not-found',
      facts: { word: 'erators/bill-12' },
    });
  });

  it('a hint is the shortest unambiguous suffix, for its reader (D155)', async () => {
    const wren = person('wren');
    const ash = person('ash');
    kit.subject('/compact/legislature/floor/standing-act/bill-12', []);
    kit.subject('/test/guild/bill-12', []);
    kit.makePrivate('/test/guild', ash);
    const compact = '/compact/legislature/floor/standing-act/bill-12';
    // Wren reads only the Compact's: its leaf alone names it.
    expect(await as(wren, () => SubjectApi.nameFor(wren, compact))).toBe('bill-12');
    // Ash reads both: each is named by one more segment.
    expect(await as(ash, () => SubjectApi.nameFor(ash, compact))).toBe('standing-act/bill-12');
    expect(await as(ash, () => SubjectApi.nameFor(ash, '/test/guild/bill-12'))).toBe('guild/bill-12');
  });
});

describe('the holder’s acts: children and close (D23)', () => {
  it('children: anyone or holder, its holder only, and a word that is neither is refused', async () => {
    const wren = person('wren');
    const ash = person('ash');
    kit.hold('/test/guild', wren);
    kit.subject('/test/guild/hall', []);
    expect(await as(wren, () => SubjectApi.setChildren(wren, 'hall', 'holder'))).toMatchObject({
      ok: true,
      reason: 'subject-children-holder',
    });
    expect((await subjectAt('/test/guild/hall'))?.getChildren()).toBe('holder');
    expect(await as(wren, () => SubjectApi.setChildren(wren, 'hall', 'anyone'))).toMatchObject({
      ok: true,
      reason: 'subject-children-anyone',
    });
    expect(await as(ash, () => SubjectApi.setChildren(ash, 'hall', 'holder'))).toEqual({
      ok: false,
      reason: 'subject-children-not-holder',
      facts: { path: '/test/guild/hall' },
    });
    expect(await as(wren, () => SubjectApi.setChildren(wren, 'hall', 'everyone'))).toEqual({
      ok: false,
      reason: 'subject-children-say',
      facts: {},
    });
  });

  it('close: its holder only, with a pointer named by a word, and only once', async () => {
    const wren = person('wren');
    const ash = person('ash');
    kit.hold('/test/guild', wren);
    kit.subject('/test/guild/hall', ['open-chat']);
    kit.subject('/test/guild/annex', []);
    expect(await as(ash, () => SubjectApi.close(ash, 'hall', null))).toEqual({
      ok: false,
      reason: 'subject-close-not-holder',
      facts: { path: '/test/guild/hall' },
    });
    expect(await as(wren, () => SubjectApi.close(wren, 'hall', 'annex'))).toEqual({
      ok: true,
      reason: 'subject-closed-to',
      facts: { path: '/test/guild/hall', pointer: '/test/guild/annex' },
      path: '/test/guild/hall',
    });
    expect((await subjectAt('/test/guild/hall'))?.continuesAt()).toBe('/test/guild/annex');
    expect(await as(wren, () => SubjectApi.close(wren, 'hall', null))).toEqual({
      ok: false,
      reason: 'subject-already-closed',
      facts: { path: '/test/guild/hall' },
    });
    expect(await as(wren, () => SubjectApi.close(wren, 'annex', null))).toMatchObject({
      ok: true,
      reason: 'subject-closed',
    });
  });

  it('a closed subject still resolves — read-only, not gone', async () => {
    const wren = person('wren');
    kit.subject('/platform/old', ['open-forum'], { closed: {} });
    const named = await as(wren, () => SubjectApi.resolve(wren, 'old'));
    expect(named.ok && named.subject.isClosed()).toBe(true);
  });
});

describe('SubjectCatalogue subscriptions (keyed by path)', () => {
  it('follow toggles, mute silences one surface without un-following', async () => {
    const cat = kit.catalogue;
    const av = person('p2');
    const path = '/test/gossip';

    // Default: what the subject says of whoever never chose, and nothing muted.
    expect(cat.getSubscription(av, path, false)).toEqual({ followed: false, mutedSurfaces: [] });
    expect(cat.getSubscription(av, path, true)).toEqual({ followed: true, mutedSurfaces: [] });

    cat.follow(av, path, false);
    expect(cat.getSubscription(av, path, true).followed).toBe(false);
    expect(av.getSubjectSubscription(path)).toBeDefined();

    cat.follow(av, path, true);
    cat.mute(av, path, 'open-chat', true, true);
    const sub = cat.getSubscription(av, path, true);
    expect(sub.followed).toBe(true);
    expect(sub.mutedSurfaces).toEqual(['open-chat']);

    cat.mute(av, path, 'open-chat', false, true);
    expect(cat.getSubscription(av, path, true).mutedSurfaces).toEqual([]);
  });

  it('reserves every subcommand word of subject, forum and chat', () => {
    const words = kit.catalogue.reservedNames();
    for (const w of ['make', 'children', 'close', 'list', 'on', 'post', 'promote', 'history', 'anonymity']) {
      expect(words.has(w)).toBe(true);
    }
  });
});
