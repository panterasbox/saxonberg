/**
 * A channel's live members are a RECORD (the forums audit fix wave) — kept
 * by the events that change it, never a walk of every loaded body:
 *
 *   - signing in is noted, and asks nothing of any channel (#399); each live
 *     channel record a person is tuned in to and may read lists them when it
 *     is next read; signing out strikes them; a dropped line (linkdead) is still in the world;
 *   - a leave takes them off, a join puts them back;
 *   - the read rule is asked of the record's members only;
 *   - ⭐ `@channel` reaches every member: the ones in the world at once, and
 *     a follower who is away through their inbox (the follower record).
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi, type MockInstance } from 'vitest';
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
import { CommandApi } from '../../api/command';
import { DiagnosticApi } from '../../api/diagnostics';
import { MixinApi } from '../../api/mixin';
import { Mml } from '../../api/mml';
import { DocumentApi } from '../../api/document';
import { AccessApi, type ReadersAnswer } from '../../api/access';
import { EventApi } from '../../api/event';
import { Events } from '../../lib/events';
import { installChannelWorld, type ChannelWorld } from './channel-world';
import type { Stuff } from '../../lib/stuff/Stuff';
import type Avatar from '../../lib/character/Avatar';
import type SubjectCatalogue from '../idea/catalogue/SubjectCatalogue';
import type ChannelCatalogue from '../idea/catalogue/ChannelCatalogue';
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
  /** Whether their line can show them something now, as `HasLine` answers it. */
  reached = true;
  canBeShown(): boolean {
    return this.reached;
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
  it('⭐ a sign-in lists them at the next read; a sign-out strikes them', async () => {
    const channels = await world.catalogue();
    const ava = member('ava');
    const bo = member('bo');
    await world.signIn(ava);
    expect(await listed(channels)).toEqual([ava.getIdentityPath()]);

    await world.signIn(bo);
    expect(await listed(channels)).toEqual(ids([ava, bo]));

    // A dropped line is still in the world until it signs out.
    EventApi.emit(Events.PlayerDisconnected, { playerId: 'bo' });
    await world.signIn();
    expect(await listed(channels)).toEqual(ids([ava, bo]));

    await world.signOut(bo);
    expect(await listed(channels)).toEqual([ava.getIdentityPath()]);
  });

  it('⭐⭐ signing in asks nothing of any channel, however many are live (#399)', async () => {
    const channels = await world.catalogue();
    const ava = member('ava');
    const bo = member('bo');
    await world.signIn(ava);
    const live = Array.from({ length: 30 }, (_, i) => new Subject(`/compact/room-${i}`, { title: `Room ${i}`, surfaces: { 'open-chat': {} } }));
    for (const c of live) await channels.audienceFor(c);
    const asked = vi.mocked(SubjectApi.audienceOf);
    asked.mockClear();
    const follows = vi.spyOn(bo, 'getSubjectSubscription');
    await world.signIn(bo);
    expect(asked).not.toHaveBeenCalled();
    expect(follows).not.toHaveBeenCalled();
    // Read next, a channel asks the read rule of the one who came, then of its own.
    expect(ids(await channels.audienceFor(live[7]!))).toEqual(ids([ava, bo]));
    expect(asked.mock.calls.map(([, c]) => ids(c))).toEqual([[bo.getIdentityPath()], ids([ava, bo])]);
    // …and only once.
    asked.mockClear();
    await channels.audienceFor(live[7]!);
    expect(asked).toHaveBeenCalledTimes(1);
  });

  it('⭐ somebody who came and went before a channel was read is not on it, and one gone from every record is built from who is here', async () => {
    const channels = await world.catalogue();
    const ava = member('ava');
    const bo = member('bo');
    const cal = member('cal');
    await world.signIn(ava);
    expect(await listed(channels)).toEqual([ava.getIdentityPath()]);
    await world.signIn(bo, cal);
    await world.signOut(bo);
    expect(await listed(channels)).toEqual(ids([ava, cal]));
    // More sign-ins than are kept: the record is built again, and is right.
    await world.signIn(bo, ...Array.from({ length: 600 }, () => cal));
    expect(await listed(channels)).toEqual(ids([ava, bo, cal]));
  });

  it('⭐ two people on one channel are known to share it right after one of them signs in', async () => {
    const channels = await world.catalogue();
    const ava = member('ava');
    const bo = member('bo');
    const cal = member('cal');
    await world.signIn(ava);
    await listed(channels);
    await world.signIn(bo, cal);
    const asked = vi.mocked(SubjectApi.audienceOf);
    asked.mockClear();
    const shares = (a: string, b: string): Promise<boolean> =>
      asModule('/platform/idea/api/ProfileLogic#ProfileLogic', () => channels.sharesChannel(a, b));
    expect(await shares('ava', 'bo')).toBe(true);
    // Of the two asked about, and nobody else.
    expect(asked.mock.calls.map(([, c]) => ids(c))).toEqual([[bo.getIdentityPath()]]);
    expect(await listed(channels)).toEqual(ids([ava, bo, cal]));
    await channels.setSubscription(bo, FLOOR, { tunedIn: false });
    expect(await shares('ava', 'bo')).toBe(false);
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

describe('⭐ a feed (the inbox build, D19 to D21)', () => {
  const FEED = new Subject('/compact/court/verdicts', {
    title: 'Verdicts',
    surfaces: { 'open-chat': { posting: 'holder', follow: 'joined' } },
  });
  const COURT = { path: '/compact/court', name: "the Compact's court" };
  const VERDICT = { case: 7, who: 'Bea', what: 'mute in help', verdict: 'lifted' };
  const speak = (channels: { announce: ChannelCatalogue['announce'] }, at: string, by = COURT, key = 'verdict:12'): Promise<void> =>
    asModule('/platform/idea/api/ChatLogic#ChatLogic', () => channels.announce(by, at, key, 'court-verdict-ticker', VERDICT));
  let forwarded: MockInstance<typeof SocialApi.forwarded>;

  const heard = (who: Avatar): MessageFrame[] => (who as unknown as Member).frames;

  beforeEach(() => {
    vi.spyOn(MixinApi, 'isHasInteractive').mockImplementation(((s: unknown) => s instanceof Member) as never);
    vi.spyOn(MixinApi, 'isHasLine').mockImplementation(((s: unknown) => s instanceof Member) as never);
    vi.spyOn(StuffApi.findByTemplatePath<SubjectCatalogue>('/platform/idea/catalogue/SubjectCatalogue')!, 'peek').mockImplementation((p) =>
      p === FEED.getPath() ? FEED : null,
    );
    vi.spyOn(SubjectApi, 'subjectAt').mockImplementation(async (p) => (p === FEED.getPath() ? FEED : p === FLOOR.getPath() ? FLOOR : null));
    vi.spyOn(CommandApi, 'wordReason').mockResolvedValue({ line: Mml.compose`COURT · case 7 · Bea · mute in help lifted`, topic: 'system' });
    vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
    forwarded = vi.spyOn(SocialApi, 'forwarded').mockResolvedValue(undefined);
  });

  it('⭐ reaches those who joined it alone, signed by the office, with nobody named in the frame', async () => {
    const channels = await world.catalogue();
    const ava = member('ava');
    const bo = member('bo');
    await world.signIn(ava, bo);
    expect(channels.getSubscription(bo, FEED).tunedIn).toBe(false);
    await channels.setSubscription(ava, FEED, { tunedIn: true });
    await speak(channels, FEED.getPath());
    expect(heard(bo)).toEqual([]);
    const [line] = heard(ava);
    expect(Mml.stripTags(line!.body)).toBe("[Verdicts] The Compact's court: COURT · case 7 · Bea · mute in help lifted");
    expect(line!.payload).toEqual({
      channelId: FEED.getPath(),
      channelName: 'Verdicts',
      text: 'COURT · case 7 · Bea · mute in help lifted',
    });
    expect(line!.meta).not.toHaveProperty('commandId');
    expect(DiagnosticApi.record).not.toHaveBeenCalled();
  });

  it('⭐ goes to the inbox of whoever forwards it, away or not, and says whether they were shown it', async () => {
    const channels = await world.catalogue();
    const ava = member('ava');
    const away = member('away');
    member('joined-only');
    const chosen = { followed: true, forward: true };
    for (const p of [ava, away]) await p.updateSubjectSubscription(FEED.getPath(), chosen);
    await world.signIn(ava);
    await speak(channels, FEED.getPath());
    const line = { via: FEED.getPath(), channel: 'verdicts', text: 'COURT · case 7 · Bea · mute in help lifted', once: `${FEED.getPath()}#verdict:12` };
    expect(forwarded.mock.calls).toEqual(
      expect.arrayContaining([
        [ava.getIdentityPath(), { ...line, shown: true }],
        [away.getIdentityPath(), { ...line, shown: false }],
      ]),
    );
    expect(forwarded).toHaveBeenCalledTimes(2);
    // Kept to its channel, it was not shown them.
    forwarded.mockClear();
    await ava.updateSubjectSubscription(FEED.getPath(), { level: 'quiet' });
    await speak(channels, FEED.getPath(), COURT, 'verdict:13');
    expect(forwarded).toHaveBeenCalledWith(ava.getIdentityPath(), { ...line, once: `${FEED.getPath()}#verdict:13`, shown: false });
    // ⭐ Nor with a phone that is dead or left behind: the line never reached them.
    forwarded.mockClear();
    await ava.updateSubjectSubscription(FEED.getPath(), { level: 'line' });
    (ava as unknown as Member).reached = false;
    await speak(channels, FEED.getPath(), COURT, 'verdict:14');
    expect(forwarded).toHaveBeenCalledWith(ava.getIdentityPath(), { ...line, once: `${FEED.getPath()}#verdict:14`, shown: false });
  });

  it('⭐ what it tells of is told once: posted again under its key, it is not said again nor kept in the ring twice', async () => {
    const channels = await world.catalogue();
    const ava = member('ava');
    await world.signIn(ava);
    await ava.updateSubjectSubscription(FEED.getPath(), { followed: true, forward: true });
    await speak(channels, FEED.getPath());
    await speak(channels, FEED.getPath());
    expect(heard(ava)).toHaveLength(1);
    // Forwarded again at the key it has, for an inbox the first try did not reach.
    expect(forwarded.mock.calls.map(([, l]) => l.once)).toEqual(Array(2).fill(`${FEED.getPath()}#verdict:12`));
    await speak(channels, FEED.getPath(), COURT, 'verdict:13');
    expect(heard(ava)).toHaveLength(2);
  });

  it("⭐ an institution speaks only on a read-only channel under its own path; anything else is kept as a defect, never thrown", async () => {
    const channels = await world.catalogue();
    const ava = member('ava');
    await world.signIn(ava);
    await channels.setSubscription(ava, FEED, { tunedIn: true });
    await speak(channels, FEED.getPath(), { path: '/home/bo/court', name: "Bo's court" });
    // A channel anyone posts on is no feed.
    await speak(channels, FLOOR.getPath(), { path: '/home/p1', name: 'the house' });
    expect(heard(ava)).toEqual([]);
    expect(forwarded).not.toHaveBeenCalled();
    expect(vi.mocked(DiagnosticApi.record).mock.calls.map(([d]) => d.path)).toEqual(['/home/bo/court', '/home/p1']);
    await expect(async () => channels.announce(COURT, FEED.getPath(), 'verdict:12', 'court-verdict-ticker', VERDICT)).rejects.toThrow();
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
