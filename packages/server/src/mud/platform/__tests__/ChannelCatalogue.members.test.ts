/**
 * A channel's live members are a RECORD (the forums audit fix wave) — kept
 * by the events that change it, never a walk of every loaded body:
 *
 *   - signing in lists a person on each live channel record they are tuned
 *     in to and may read, and wakes that channel's member lists; signing
 *     out strikes them; a dropped line (linkdead) is still in the world;
 *   - a leave takes them off, a join puts them back;
 *   - the read rule is asked of the record's members only;
 *   - ⭐ `@channel` reaches every member: the ones in the world at once, and
 *     a follower who is away through their inbox (the follower record).
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../lib/stuff/Idea';
import { PropertiedMixin } from '../../lib/stuff/Propertied';
import { SensorMixin } from '../../lib/message/Sensor';
import { SubjectSubscriberMixin } from '../../lib/forum/SubjectSubscriber';
import Subject from '../../lib/forum/Subject';
import { makeStuff, asModule } from '../../lib/security/__tests__/test-setup';
import { StuffApi } from '../../api/stuff';
import { PlayerApi } from '../../api/player';
import { SubjectApi } from '../../api/subject';
import { SocialApi } from '../../api/social';
import { SubscriptionApi } from '../../api/subscription';
import { DocumentApi } from '../../api/document';
import { AccessApi, type ReadersAnswer } from '../../api/access';
import { EventApi } from '../../api/event';
import { Events } from '../../lib/events';
import { installChannelWorld, type ChannelWorld } from './channel-world';
import type { Stuff } from '../../lib/stuff/Stuff';
import type Avatar from '../../lib/character/Avatar';
import type { MessageFrame } from '@saxonberg/types';

class Member extends SubjectSubscriberMixin(SensorMixin(PropertiedMixin(Idea))) {
  public frames: MessageFrame[] = [];
  constructor(private readonly playerId: string) {
    super();
  }
  getPlayerId(): string {
    return this.playerId;
  }
  override getIdentityPath(): string {
    return `/platform/agent/Avatar/${this.playerId}`;
  }
  isConnected(): boolean {
    return true;
  }
  override onMessage(frame: MessageFrame): void {
    this.frames.push(frame);
  }
}

const FLOOR = new Subject('/home/p1/floor', { title: 'floor', surfaces: { 'open-chat': {} } });

let everyone: Avatar[];
let readers: Set<string>;
let world: ChannelWorld;

function member(playerId: string): Avatar {
  const m = makeStuff(() => new Member(playerId)) as unknown as Avatar;
  everyone.push(m);
  readers.add(m.getIdentityPath()!);
  return m;
}

const ids = (people: readonly Stuff[]): string[] => people.map((p) => p.getIdentityPath()!).sort();

/** Chat mode's member list, as the forum source reads it. */
async function listed(channels: { membersFor(c: Subject): Promise<Avatar[]> }): Promise<string[]> {
  return ids(await asModule('/platform/idea/registry/ForumSubscriptionRegistry', () => channels.membersFor(FLOOR)));
}

beforeEach(async () => {
  StuffApi.clearAll();
  everyone = [];
  readers = new Set();
  world = await installChannelWorld(() => everyone);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation((s: unknown): s is Avatar => s instanceof Member);
  vi.spyOn(SubjectApi, 'audienceOf').mockImplementation(async (_s: Subject, candidates: readonly Stuff[]) =>
    candidates.filter((c) => readers.has(c.getIdentityPath() ?? '')),
  );
  vi.spyOn(SubjectApi, 'mayPost').mockResolvedValue(null);
  vi.spyOn(SubjectApi, 'readersWord').mockResolvedValue('public');
  vi.spyOn(AccessApi, 'readersOf').mockResolvedValue({ mode: 'public' } as unknown as ReadersAnswer);
});

afterEach(() => {
  world.close();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('a channel’s live members are kept by the presence events', () => {
  it('⭐ a sign-in lists them and wakes the member list; a sign-out strikes them', async () => {
    const channels = await world.catalogue();
    const ava = member('ava');
    const bo = member('bo');
    await world.signIn(ava);
    expect(await listed(channels)).toEqual([ava.getIdentityPath()]);

    const poke = vi.spyOn(SubscriptionApi, 'poke');
    await world.signIn(bo);
    expect(await listed(channels)).toEqual(ids([ava, bo]));
    expect(poke).toHaveBeenCalledWith(expect.anything(), bo, { channel: FLOOR.getPath() });

    // A dropped line is still in the world until it signs out.
    EventApi.emit(Events.PlayerDisconnected, { playerId: 'bo' });
    await world.signIn();
    expect(await listed(channels)).toEqual(ids([ava, bo]));

    await world.signOut(bo);
    expect(await listed(channels)).toEqual([ava.getIdentityPath()]);
  });

  it('⭐ a body destroyed without signing out is struck at the next read, listed or not', async () => {
    const channels = await world.catalogue();
    const ava = member('ava');
    const bo = member('bo');
    const cal = member('cal');
    await world.signIn(ava, bo, cal);
    // Closed before the channel was ever read, and after.
    StuffApi.destruct(cal as unknown as Stuff);
    expect(await listed(channels)).toEqual(ids([ava, bo]));
    StuffApi.destruct(bo as unknown as Stuff);
    expect(await listed(channels)).toEqual([ava.getIdentityPath()]);
  });

  it('a leave takes them off the record and a join puts them back', async () => {
    const channels = await world.catalogue();
    const ava = member('ava');
    const bo = member('bo');
    await world.signIn(ava, bo);
    expect(await listed(channels)).toEqual(ids([ava, bo]));
    await channels.setSubscription(bo, FLOOR, { tunedIn: false });
    expect(await listed(channels)).toEqual([ava.getIdentityPath()]);
    await channels.setSubscription(bo, FLOOR, { tunedIn: true });
    expect(await listed(channels)).toEqual(ids([ava, bo]));
  });

  it('never walks every loaded body: the read rule is asked of the record’s members only', async () => {
    const channels = await world.catalogue();
    const ava = member('ava');
    member('away'); // loaded, never signed in
    const all = vi.spyOn(PlayerApi, 'getAllAvatars');
    await world.signIn(ava);
    await listed(channels);
    const asked = vi.mocked(SubjectApi.audienceOf);
    asked.mockClear();
    await channels.audienceFor(FLOOR);
    expect(all).not.toHaveBeenCalled();
    expect(asked.mock.calls.map(([, c]) => ids(c))).toEqual([[ava.getIdentityPath()]]);
  });
});

describe('⭐ @channel reaches every member', () => {
  it('those in the world are told at once, and a follower who is away files to their inbox', async () => {
    const channels = await world.catalogue();
    const holder = member('p1');
    const ava = member('ava');
    const away = member('away');
    // The away member chose to follow it — the follower record — and is gone.
    await away.followSubject(FLOOR.getPath(), true);
    await world.signIn(holder, ava);
    vi.spyOn(DocumentApi, 'mayWrite').mockResolvedValue(true);
    const notice = vi.spyOn(SocialApi, 'notice').mockResolvedValue(undefined);

    await channels.postToChannel(holder, FLOOR, '@channel the vote opens at noon');

    const told = notice.mock.calls.map(([who, spec]) => [who, spec.kind, spec.keep]);
    expect(told).toContainEqual([ava.getIdentityPath(), '/platform/news/mentions', true]);
    expect(told).toContainEqual([away.getIdentityPath(), '/platform/news/mentions', true]);
    // Told once each.
    expect(told.filter(([who]) => who === away.getIdentityPath())).toHaveLength(1);
  });
});
