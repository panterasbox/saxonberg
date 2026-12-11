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
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { StuffApi } from '../../api/stuff';
import { SubjectApi } from '../../api/subject';
import { ModerationApi } from '../../api/moderation';
import { TestHarnessApi } from '../../api/test-harness';
import type Avatar from '../../lib/character/Avatar';
import type { Stuff } from '../../lib/stuff/Stuff';
import { installForumKit, type ForumKit } from '../../lib/forum/__tests__/forum-kit';

class FakeAvatar extends SubjectSubscriberMixin(PropertiedMixin(Idea)) {}

/** A person whose home is `/home/<key>`. */
function person(key: string): Avatar & Stuff {
  return makeStuffAtPath(() => new FakeAvatar(), `/platform/agent/Avatar/${key}`) as unknown as Avatar & Stuff;
}

let kit: ForumKit;

beforeEach(() => {
  StuffApi.clearAll();
  kit = installForumKit();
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
      facts: { path: '/home/wren/stargazers' },
      path: '/home/wren/stargazers',
    });
    const made = await SubjectApi.subjectAt('/home/wren/stargazers');
    expect(made?.getTitle()).toBe('stargazers');
    expect(made?.getSurfaces()).toEqual([]);
  });

  it('a path where you hold the pen: public outside a home, or private like its branch', async () => {
    const wren = person('wren');
    kit.hold('/world/guild', wren);
    expect(await as(wren, () => SubjectApi.make(wren, '/world/guild/hall'))).toMatchObject({
      ok: true,
      reason: 'subject-made-public',
      path: '/world/guild/hall',
    });
    kit.makePrivate('/world/guild/back', wren);
    expect(await as(wren, () => SubjectApi.make(wren, '/world/guild/back/room'))).toMatchObject({
      ok: true,
      reason: 'subject-made-private',
    });
  });

  it('refuses no pen, a subject already there, and a reserved word', async () => {
    const wren = person('wren');
    const ash = person('ash');
    kit.hold('/world/guild', wren);
    expect(await as(ash, () => SubjectApi.make(ash, '/world/guild/hall'))).toEqual({
      ok: false,
      reason: 'subject-no-pen',
      facts: { path: '/world/guild/hall' },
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
    kit.subject('/world/a/gossip', []);
    kit.subject('/world/b/gossip', []);
    kit.subject('/home/ash/gossip', []);
    kit.makePrivate('/home/ash', ash);
    expect(await as(wren, () => SubjectApi.resolve(wren, 'gossip'))).toEqual({
      ok: false,
      reason: 'subject-ambiguous',
      facts: { word: 'gossip', paths: '/world/a/gossip, /world/b/gossip' },
    });
    // ash reads all three.
    const forAsh = await as(ash, () => SubjectApi.resolve(ash, 'gossip'));
    expect(forAsh.ok).toBe(false);
    expect(!forAsh.ok && forAsh.facts.paths).toBe('/home/ash/gossip, /world/a/gossip, /world/b/gossip');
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
});

describe('the holder’s acts: children and close (D23)', () => {
  it('children: anyone or holder, its holder only, and a word that is neither is refused', async () => {
    const wren = person('wren');
    const ash = person('ash');
    kit.hold('/world/guild', wren);
    kit.subject('/world/guild/hall', []);
    expect(await as(wren, () => SubjectApi.setChildren(wren, 'hall', 'holder'))).toMatchObject({
      ok: true,
      reason: 'subject-children-holder',
    });
    expect((await SubjectApi.subjectAt('/world/guild/hall'))?.getChildren()).toBe('holder');
    expect(await as(wren, () => SubjectApi.setChildren(wren, 'hall', 'anyone'))).toMatchObject({
      ok: true,
      reason: 'subject-children-anyone',
    });
    expect(await as(ash, () => SubjectApi.setChildren(ash, 'hall', 'holder'))).toEqual({
      ok: false,
      reason: 'subject-children-not-holder',
      facts: { path: '/world/guild/hall' },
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
    kit.hold('/world/guild', wren);
    kit.subject('/world/guild/hall', ['open-chat']);
    kit.subject('/world/guild/annex', []);
    expect(await as(ash, () => SubjectApi.close(ash, 'hall', null))).toEqual({
      ok: false,
      reason: 'subject-close-not-holder',
      facts: { path: '/world/guild/hall' },
    });
    expect(await as(wren, () => SubjectApi.close(wren, 'hall', 'annex'))).toEqual({
      ok: true,
      reason: 'subject-closed-to',
      facts: { path: '/world/guild/hall', pointer: '/world/guild/annex' },
      path: '/world/guild/hall',
    });
    expect((await SubjectApi.subjectAt('/world/guild/hall'))?.continuesAt()).toBe('/world/guild/annex');
    expect(await as(wren, () => SubjectApi.close(wren, 'hall', null))).toEqual({
      ok: false,
      reason: 'subject-already-closed',
      facts: { path: '/world/guild/hall' },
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
    const path = '/world/gossip';

    // Default: followed, nothing muted.
    expect(cat.getSubscription(av, path)).toEqual({ followed: true, mutedSurfaces: [] });

    cat.follow(av, path, false);
    expect(cat.getSubscription(av, path).followed).toBe(false);
    expect(av.getSubjectSubscription(path)).toBeDefined();

    cat.follow(av, path, true);
    cat.mute(av, path, 'open-chat', true);
    const sub = cat.getSubscription(av, path);
    expect(sub.followed).toBe(true);
    expect(sub.mutedSurfaces).toEqual(['open-chat']);

    cat.mute(av, path, 'open-chat', false);
    expect(cat.getSubscription(av, path).mutedSurfaces).toEqual([]);
  });

  it('reserves every subcommand word of subject, forum and chat', () => {
    const words = kit.catalogue.reservedNames();
    for (const w of ['make', 'children', 'close', 'list', 'on', 'post', 'promote', 'history', 'anonymity']) {
      expect(words.has(w)).toBe(true);
    }
  });
});
