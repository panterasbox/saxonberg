/**
 * ChannelCatalogue — a channel is a SUBJECT with its chat lit (the floor
 * build, D21–D22):
 *
 *   - the audience is the subject's readers (`SubjectApi.audienceOf`, the
 *     path's readers asked per person) who are tuned in and not muted —
 *     taking a reader away drops them from the audience;
 *   - the chat subscription reads/writes map onto the per-subject store,
 *     keyed by the subject's PATH;
 *   - a post's frames carry the path as the channel id and tag, and the
 *     title as the line's name; a private subject's lines are private.
 *
 * The subject logic (its readers, its pen) is `SubjectApi`'s and is faked
 * here at that seam; what is proved is the catalogue's own work over it.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../lib/stuff/Idea';
import { PropertiedMixin } from '../../lib/stuff/Propertied';
import { SensorMixin } from '../../lib/message/Sensor';
import { SubjectSubscriberMixin } from '../../lib/forum/SubjectSubscriber';
import Subject from '../../lib/forum/Subject';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { StuffApi } from '../../api/stuff';
import { PlayerApi } from '../../api/player';
import { SubjectApi } from '../../api/subject';
import { installChannelWorld, type ChannelWorld } from './channel-world';
import { TestHarnessApi } from '../../api/test-harness';
import { EventApi } from '../../api/event';
import { Events } from '../../lib/events';
import type { Stuff } from '../../lib/stuff/Stuff';
import type Avatar from '../../lib/character/Avatar';
import type { MessageFrame } from '@saxonberg/types';

class FakeAvatar extends SubjectSubscriberMixin(SensorMixin(PropertiedMixin(Idea))) {
  public frames: MessageFrame[] = [];
  private _playerId: string;
  constructor(playerId = 'p-anon') {
    super();
    this._playerId = playerId;
  }
  getPlayerId(): string {
    return this._playerId;
  }
  override getIdentityPath(): string {
    return `/platform/agent/Avatar/${this._playerId}`;
  }
  override onMessage(frame: MessageFrame): void {
    this.frames.push(frame);
  }
}

/** People in the world — on the suite's roster, and signed in as a session signs them in. */
async function seen(...people: Avatar[]): Promise<void> {
  everyone.push(...people);
  await world.signIn(...people);
}

function makeAvatar(playerId: string): Avatar & FakeAvatar {
  return makeStuff(() => new FakeAvatar(playerId)) as unknown as Avatar & FakeAvatar;
}

const GOSSIP = new Subject('/home/p1/gossip', { title: 'gossip', surfaces: { 'open-chat': {} } });

let everyone: Avatar[];
let world: ChannelWorld;
let readers: Set<string>;

beforeEach(async () => {
  StuffApi.clearAll();
  everyone = [];
  readers = new Set();
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation((s: unknown): s is Avatar => s instanceof FakeAvatar);
  world = await installChannelWorld(() => everyone);
  vi.spyOn(SubjectApi, 'audienceOf').mockImplementation(async (_s: Subject, candidates: readonly Stuff[]) =>
    candidates.filter((c) => readers.has(c.getIdentityPath() ?? '')),
  );
  vi.spyOn(SubjectApi, 'mayPost').mockResolvedValue(null);
  vi.spyOn(SubjectApi, 'readersWord').mockResolvedValue('private');
});

afterEach(() => {
  world.close();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('ChannelCatalogue.audienceFor — the subject’s readers (D22)', () => {
  it('is everyone in the world who may read the path, and drops one whose reading is taken away', async () => {
    const channels = await world.catalogue();
    const owner = makeAvatar('p1');
    const member = makeAvatar('p2');
    const stranger = makeAvatar('p3');
    await seen(owner, member, stranger);
    readers = new Set([owner.getIdentityPath()!, member.getIdentityPath()!]);

    let audience = await channels.audienceFor(GOSSIP);
    expect(audience).toEqual([owner, member]);

    readers.delete(member.getIdentityPath()!);
    audience = await channels.audienceFor(GOSSIP);
    expect(audience).toEqual([owner]);
  });

  it('⭐ a reader let in later joins once the readers setting or the subject changes (the /finalize audit)', async () => {
    const settle = async (): Promise<void> => {
      for (let i = 0; i < 5; i++) await new Promise((r) => setImmediate(r));
    };
    const channels = await world.catalogue();
    const owner = makeAvatar('p1');
    const member = makeAvatar('p2');
    const later = makeAvatar('p3');
    await seen(owner, member, later);
    readers = new Set([owner.getIdentityPath()!]);
    expect(await channels.audienceFor(GOSSIP)).toEqual([owner]);
    // Let in with no event: the live record does not know them yet.
    readers.add(member.getIdentityPath()!);
    expect(await channels.audienceFor(GOSSIP)).toEqual([owner]);
    // A setting at the folder above: the record is built again from who is in the world.
    EventApi.emit(Events.ReadersChanged, { path: '/home/p1' });
    await settle();
    expect(await channels.audienceFor(GOSSIP)).toEqual([owner, member]);
    // A setting elsewhere leaves it; a subject write (a title, a close, a delete) drops it.
    readers.add(later.getIdentityPath()!);
    EventApi.emit(Events.ReadersChanged, { path: '/home/p11' });
    await settle();
    expect(await channels.audienceFor(GOSSIP)).toEqual([owner, member]);
    EventApi.emit(Events.SubjectChanged, { paths: [GOSSIP.getPath()] });
    await settle();
    expect(await channels.audienceFor(GOSSIP)).toEqual([owner, member, later]);
  });

  it('leaves out a reader who is muted or tuned out', async () => {
    const channels = await world.catalogue();
    const a = makeAvatar('p1');
    const b = makeAvatar('p2');
    await seen(a, b);
    readers = new Set([a.getIdentityPath()!, b.getIdentityPath()!]);
    await channels.setSubscription(b, GOSSIP, { muted: true });
    expect(await channels.audienceFor(GOSSIP)).toEqual([a]);
    await channels.setSubscription(b, GOSSIP, { muted: false, tunedIn: false });
    expect(await channels.audienceFor(GOSSIP)).toEqual([a]);
  });
});

describe('ChannelCatalogue subscription (per-subject mapping, by path)', () => {
  it('maps tunedIn/muted onto the per-subject store, keyed by the subject’s path', async () => {
    const channels = await world.catalogue();
    const av = makeAvatar('p2');

    expect(channels.getSubscription(av, GOSSIP)).toEqual({ tunedIn: true, muted: false });
    await channels.setSubscription(av, GOSSIP, { muted: true });
    expect(channels.getSubscription(av, GOSSIP)).toEqual({ tunedIn: true, muted: true });
    expect(av.getSubjectSubscription('/home/p1/gossip')).toEqual({ followed: true, mutedSurfaces: ['open-chat'] });
    await channels.setSubscription(av, GOSSIP, { tunedIn: false });
    expect(channels.getSubscription(av, GOSSIP).tunedIn).toBe(false);
  });
});

describe('ChannelCatalogue.postToChannel — a subject’s chat on the wire', () => {
  it('names the channel by its path, shows its title, and marks a private subject’s lines private', async () => {
    const channels = await world.catalogue();
    const speaker = makeAvatar('p1');
    const listener = makeAvatar('p2');
    await seen(speaker, listener);
    readers = new Set([speaker.getIdentityPath()!, listener.getIdentityPath()!]);

    await channels.postToChannel(speaker, GOSSIP, 'hello');

    const heard = listener.frames.find((f) => f.topic === 'speech.channel');
    expect(heard?.meta?.channelId).toBe('/home/p1/gossip');
    expect(heard?.tags).toContain('channel:/home/p1/gossip');
    expect(heard?.tags).toContain('privacy:private');
    expect(heard?.body).toContain('[gossip]');
    expect((heard?.payload as { channelName?: string }).channelName).toBe('gossip');
  });

  it('⭐ a line is stamped under the spoiler policy: no typed markup reaches a reader as markup but <spoiler> (#263, forums W1)', async () => {
    const channels = await world.catalogue();
    const speaker = makeAvatar('p1');
    const listener = makeAvatar('p2');
    await seen(speaker, listener);
    readers = new Set([speaker.getIdentityPath()!, listener.getIdentityPath()!]);

    await channels.postToChannel(speaker, GOSSIP, 'a <strong>b</strong> [x](mudcmd:look) <spoiler>s</spoiler>');

    const heard = listener.frames.find((f) => f.topic === 'speech.channel');
    expect(heard?.body).toContain('&lt;strong&gt;');
    expect(heard?.body).not.toContain('<strong>');
    expect(heard?.body).not.toContain('mudcmd');
    expect(heard?.body).toContain('<spoiler>s</spoiler>');
  });

  it('⭐ the ring keeps a line as another reader sees it — never the speaker’s "You:" (W12b)', async () => {
    const channels = await world.catalogue();
    const speaker = makeAvatar('p1');
    const listener = makeAvatar('p2');
    await seen(speaker, listener);
    readers = new Set([speaker.getIdentityPath()!, listener.getIdentityPath()!]);
    await channels.postToChannel(speaker, GOSSIP, 'ring line');
    vi.spyOn(SubjectApi, 'resolve').mockResolvedValue({ ok: true, subject: GOSSIP });
    const ring = await TestHarnessApi.actAs(listener, () => channels.historyFor(listener, '/home/p1/gossip'));
    expect(ring.ok).toBe(true);
    const line = ring.ok ? ring.frames[0] : undefined;
    expect(line?.body).toContain('[gossip]');
    expect(line?.body).toContain('ring line');
    expect(line?.body).not.toContain('You:');
    expect(line?.tags).toContain('channel:/home/p1/gossip');
  });

  it('refuses a post the subject refuses (a closed subject, a non-reader) before any line goes out', async () => {
    const channels = await world.catalogue();
    const speaker = makeAvatar('p1');
    const listener = makeAvatar('p2');
    await seen(speaker, listener);
    readers = new Set([speaker.getIdentityPath()!, listener.getIdentityPath()!]);
    const closed = new Error('subject-is-closed');
    vi.mocked(SubjectApi.mayPost).mockResolvedValue(closed as never);

    await expect(channels.postToChannel(speaker, GOSSIP, 'hello')).rejects.toBe(closed);
    expect(listener.frames).toHaveLength(0);
    const ring = await (async () => {
      vi.spyOn(SubjectApi, 'resolve').mockResolvedValue({ ok: true, subject: GOSSIP });
      return TestHarnessApi.actAs(speaker, () => channels.historyFor(speaker, '/home/p1/gossip'));
    })();
    expect(ring.ok && ring.frames).toEqual([]);
  });
});
