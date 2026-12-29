/**
 * The follower record (forums D8, the audit fix wave) — who follows a
 * subject is a record written where the follow is chosen, never a walk of
 * whoever is loaded:
 *
 *   - a follow files `follow` under the follower's home, the subject's path
 *     on its card; an unfollow (or a chat leave) strikes it;
 *   - only the STORED choice is a record (Home is what you chose): a
 *     subject never touched is none; a mute stores the bit, and so files;
 *   - `followersOf` is the record — an offline follower of a public subject
 *     is among them; one of a private subject is asked of their body, and
 *     an absent one fails closed (the person handle's);
 *   - a guest has no home and keeps no record.
 *
 * The logic is driven unwrapped over the kept transport's in-memory fake.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { SubjectLogic } from '../SubjectLogic';
import { ProxyApi } from '../../../../api/proxy';
import { ParcelApi } from '../../../../api/parcel';
import { AccessApi, type ReadersAnswer } from '../../../../api/access';
import { StuffApi } from '../../../../api/stuff';
import { SubscriptionApi } from '../../../../api/subscription';
import { PlayerApi } from '../../../../api/player';
import { Idea } from '../../../../lib/stuff/Idea';
import { PropertiedMixin } from '../../../../lib/stuff/Propertied';
import { SensorMixin } from '../../../../lib/message/Sensor';
import { SubjectSubscriberMixin } from '../../../../lib/forum/SubjectSubscriber';
import Subject from '../../../../lib/forum/Subject';
import { DocumentApi } from '../../../../api/document';
import SubjectCatalogue from '../../catalogue/SubjectCatalogue';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { installKeptFake, type KeptFake } from '../../../../lib/document/__tests__/kept-fake';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type Avatar from '../../../../lib/character/Avatar';

class Person extends SubjectSubscriberMixin(SensorMixin(PropertiedMixin(Idea))) {
  constructor(private readonly id: string) {
    super();
  }
  override getIdentityPath(): string {
    return this.id;
  }
}

const AVA = '/platform/agent/Avatar/ava';
const BO = '/platform/agent/Avatar/bo';
const BOARD = '/forum/tavern-talk';

let logic: SubjectLogic;
let kept: KeptFake;
let privatePaths: Set<string>;
let loaded: Stuff[];

function person(id: string): Avatar {
  return makeStuff(() => new Person(id)) as unknown as Avatar;
}

/** The follow records, by path. */
function follows(): Map<string, Record<string, unknown>> {
  return new Map([...kept.docs].filter(([, d]) => d.kind === 'follow').map(([p, d]) => [p, d.data]));
}

beforeEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  kept = installKeptFake();
  privatePaths = new Set();
  loaded = [];
  vi.spyOn(ParcelApi, 'homePathFor').mockImplementation((p) =>
    typeof p === 'string' && p.startsWith('/platform/agent/Avatar/') ? `/home/${p.slice(p.lastIndexOf('/') + 1)}` : null,
  );
  vi.spyOn(SubscriptionApi, 'poke').mockImplementation(() => undefined);
  vi.spyOn(AccessApi, 'readersOf').mockImplementation(
    async (path: string) => ({ mode: privatePaths.has(path) ? 'private' : 'public' }) as unknown as ReadersAnswer,
  );
  vi.spyOn(AccessApi, 'mayReadAs').mockResolvedValue(true);
  vi.spyOn(StuffApi, 'findByIdentityPath').mockImplementation((p) => loaded.filter((s) => s.getIdentityPath() === p));
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation((s: unknown): s is Avatar => s instanceof Person);
  makeStuffAtPath(() => new SubjectCatalogue(), '/platform/idea/catalogue/SubjectCatalogue').forget();
  vi.spyOn(DocumentApi, 'read').mockResolvedValue(null);
  logic = ProxyApi.unwrap(makeStuff(() => new SubjectLogic()) as unknown as Stuff) as unknown as SubjectLogic;
});

describe('⭐ a channel only its holder posts on, and one heard only by joining it (the inbox build, D19, D21)', () => {
  const at = (chat: Record<string, unknown>): Subject => new Subject(BOARD, { title: 'Tavern talk', surfaces: { 'open-chat': chat, 'open-forum': {} } });
  let pen: boolean;

  beforeEach(() => {
    pen = false;
    vi.spyOn(AccessApi, 'requireActor').mockReturnValue(undefined as never);
    vi.spyOn(AccessApi, 'mayRead').mockResolvedValue(true);
    vi.spyOn(DocumentApi, 'mayWrite').mockImplementation(async () => pen);
  });

  it('its chat refuses everybody but its holder, by name; its board is as open as ever', async () => {
    const ava = person(AVA) as unknown as Stuff;
    const feed = at({ posting: 'holder' });
    expect(await logic.mayPost(ava, feed, 'open-chat')).toMatchObject({ reason: 'chat-read-only', facts: { channel: 'tavern-talk' } });
    expect(await logic.mayPost(ava, feed, 'open-forum')).toBeNull();
    pen = true;
    expect(await logic.mayPost(ava, feed, 'open-chat')).toBeNull();
    pen = false;
    for (const open of [{}, { posting: 'open' }]) expect(await logic.mayPost(ava, at(open), 'open-chat')).toBeNull();
  });

  it('⭐ who hears it before they choose is a fact of its own: turned read-only, a channel keeps its followers', async () => {
    const ava = person(AVA);
    const subjects = StuffApi.findByTemplatePath<SubjectCatalogue>('/platform/idea/catalogue/SubjectCatalogue')!;
    const found = vi.spyOn(subjects, 'peek');
    found.mockReturnValue(at({ posting: 'holder' }));
    expect((await logic.getSubscription(ava, BOARD)).followed).toBe(true);
    found.mockReturnValue(at({ posting: 'holder', follow: 'joined' }));
    expect((await logic.getSubscription(ava, BOARD)).followed).toBe(false);
    // A mute is no join; a join holds, whatever the channel's default.
    await logic.mute(ava, BOARD, 'open-chat', true);
    expect((await logic.getSubscription(ava, BOARD)).followed).toBe(false);
    expect(follows().size).toBe(0);
    await logic.setSubscription(ava, BOARD, { followed: true });
    expect((await logic.getSubscription(ava, BOARD)).followed).toBe(true);
    expect(follows().size).toBe(1);
  });

  it('a subject is refused a follow or a posting that is no such word, or on a surface that has none', () => {
    const subjects = StuffApi.findByTemplatePath<SubjectCatalogue>('/platform/idea/catalogue/SubjectCatalogue')!;
    const read = (surfaces: Record<string, unknown>): Subject => subjects.parse({ title: 't', surfaces }, BOARD);
    expect(read({ 'open-chat': { posting: 'holder', follow: 'joined' } }).isFollowedByDefault()).toBe(false);
    expect(() => read({ 'open-chat': { follow: 'some' } })).toThrow(/everyone or joined/);
    expect(() => read({ 'open-forum': { follow: 'joined' } })).toThrow(/everyone or joined/);
  });
});

describe('a follow is a record, written where it is chosen', () => {
  it('a follow files one record under the follower’s home, the subject’s path on its card; an unfollow strikes it', async () => {
    const ava = person(AVA);
    await logic.follow(ava, BOARD, true);
    const [path, data] = [...follows()][0]!;
    expect(path).toMatch(/^\/home\/ava\/follows\/[0-9a-f]{24}$/);
    expect(data).toMatchObject({ place: BOARD, follower: AVA, wipedWithAccounts: true });
    // Following again writes nothing new.
    await logic.follow(ava, BOARD, true);
    expect(follows().size).toBe(1);
    await logic.follow(ava, BOARD, false);
    expect(follows().size).toBe(0);
  });

  it('only the STORED choice is a record: an untouched subject is none; a mute stores the bit, a leave strikes it', async () => {
    const ava = person(AVA);
    expect(follows().size).toBe(0);
    await logic.mute(ava, BOARD, 'open-chat', true);
    expect([...follows().values()].map((d) => d.place)).toEqual([BOARD]);
    await logic.setSubscription(ava, BOARD, { followed: false });
    expect(follows().size).toBe(0);
  });

  it('⭐ a follow and an unfollow at once leave the record saying what the stored bit says (the /finalize audit)', async () => {
    const ava = person(AVA);
    await Promise.all([logic.follow(ava, BOARD, true), logic.follow(ava, BOARD, false)]);
    expect(follows().size).toBe(0);
    await Promise.all([logic.follow(ava, BOARD, false), logic.follow(ava, BOARD, true)]);
    expect(follows().size).toBe(1);
    // A record that went missing is filed again by the next write that leaves the bit set.
    kept.docs.clear();
    await logic.mute(ava, BOARD, 'open-chat', true);
    expect(follows().size).toBe(1);
  });

  it('⭐ forwarding a feed is on the record, where somebody away is found by it, and off it again (the inbox build, D2)', async () => {
    const ava = person(AVA);
    await logic.setSubscription(ava, BOARD, { followed: true, forward: true, level: 'quiet' });
    const at = [...follows().keys()][0]!;
    expect(follows().get(at)).toMatchObject({ place: BOARD, forward: true });
    // A mute and a level leave the forwarding, and the level, as they were.
    const merged = await logic.mute(ava, BOARD, 'open-chat', true);
    expect(merged).toMatchObject({ level: 'quiet', forward: true });
    await logic.setSubscription(ava, BOARD, { forward: false });
    expect(follows().get(at)).not.toHaveProperty('forward');
    expect(follows().size).toBe(1);
  });

  it('a guest has no home and keeps no record', async () => {
    await logic.follow(person('/platform/agent/Guest/g1'), BOARD, true);
    expect(follows().size).toBe(0);
  });
});

describe('followersOf reads the record', () => {
  it('⭐ an offline follower of a public subject is among them — no body is needed', async () => {
    await logic.follow(person(AVA), BOARD, true);
    await logic.follow(person(BO), BOARD, true);
    await logic.follow(person(BO), '/forum/other', true);
    expect((await logic.followersOf(BOARD, false)).sort()).toEqual([AVA, BO]);
  });

  it('a private subject’s followers are asked of their body; an absent one fails closed', async () => {
    const ava = person(AVA);
    const bo = person(BO);
    await logic.follow(ava, BOARD, true);
    await logic.follow(bo, BOARD, true);
    privatePaths.add(BOARD);
    loaded.push(ava);
    expect(await logic.followersOf(BOARD, false)).toEqual([AVA]);
    vi.mocked(AccessApi.mayReadAs).mockResolvedValue(false);
    expect(await logic.followersOf(BOARD, false)).toEqual([]);
  });
});
