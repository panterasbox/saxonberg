/**
 * ⭐ The channel gates, asked with the actor (controller-liquidity D9) — now
 * through the subject a channel IS (the floor build, D21–D23):
 *
 *   - naming a channel is naming a subject the actor may read, with its chat
 *     lit; a subject with no chat is `no-such-channel`;
 *   - `chat on` and `chat anonymity` are the subject's holder's acts — the
 *     pen at the path, asked by `SubjectApi.light` with the actor, never by
 *     the catalogue or the controller; a refusal passes through untouched;
 *   - a history read is the subject's readers' (its naming), or an ad-hoc
 *     handle's members — by the PERSON, never the lineage (D11);
 *   - `chat promote` makes the subject in the promoter's home, lights its
 *     chat, lets each other member read it, and moves the history.
 *
 * `SubjectApi` is faked at its seam: its own rules are its suite's.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import ChannelCatalogue from '../idea/catalogue/ChannelCatalogue';
import { Idea } from '../../lib/stuff/Idea';
import { PropertiedMixin } from '../../lib/stuff/Propertied';
import { SubjectSubscriberMixin } from '../../lib/forum/SubjectSubscriber';
import Subject from '../../lib/forum/Subject';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { StuffApi } from '../../api/stuff';
import { PlayerApi } from '../../api/player';
import { SubjectApi, type SubjectAnswer } from '../../api/subject';
import { TestHarnessApi } from '../../api/test-harness';
import { AccessApi } from '../../api/access';
import type Avatar from '../../lib/character/Avatar';

class FakeAvatar extends SubjectSubscriberMixin(PropertiedMixin(Idea)) {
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
}

function makeAvatar(playerId: string): Avatar {
  return makeStuff(() => new FakeAvatar(playerId)) as unknown as Avatar;
}

const GOSSIP = new Subject('/home/p1/gossip', { title: 'gossip', surfaces: { 'open-chat': {} } });
const QUIET = new Subject('/home/p1/quiet', { title: 'quiet', surfaces: { 'open-forum': {} } });
const NO_PEN: SubjectAnswer = { ok: false, reason: 'subject-no-pen', facts: { path: '/home/p1/gossip' } };

beforeEach(() => {
  StuffApi.clearAll();
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation((s: unknown): s is Avatar => s instanceof FakeAvatar);
  vi.spyOn(PlayerApi, 'getAllAvatars').mockReturnValue([]);
  vi.spyOn(SubjectApi, 'resolve').mockImplementation(async (_actor, word: string) => {
    if (word === 'gossip' || word === '/home/p1/gossip') return { ok: true, subject: GOSSIP };
    if (word === 'quiet') return { ok: true, subject: QUIET };
    return { ok: false, reason: 'subject-not-found', facts: { word } };
  });
  vi.spyOn(SubjectApi, 'light').mockResolvedValue(NO_PEN);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('ChannelCatalogue — naming a channel names a subject (G3, D21)', () => {
  it('resolves a readable subject with its chat lit, and refuses one without a chat or none at all', async () => {
    const channels = makeStuff(() => new ChannelCatalogue());
    const me = makeAvatar('p1');
    const found = await channels.resolveFor(me, 'gossip');
    expect(found.ok && found.channel.getPath()).toBe('/home/p1/gossip');
    expect(await channels.resolveFor(me, 'quiet')).toEqual({
      ok: false,
      reason: 'no-such-channel',
      facts: { name: 'quiet' },
    });
    expect(await channels.resolveFor(me, 'nowhere')).toEqual({
      ok: false,
      reason: 'subject-not-found',
      facts: { word: 'nowhere' },
    });
  });
});

describe("ChannelCatalogue — the holder's acts are the subject's (D9, D21)", () => {
  it('lights the chat through the subject, with the actor, and passes a refusal through', async () => {
    const channels = makeStuff(() => new ChannelCatalogue());
    const other = makeAvatar('p2');
    expect(await channels.attachChat(other, 'gossip')).toEqual(NO_PEN);
    expect(SubjectApi.light).toHaveBeenCalledWith(other, 'gossip', 'open-chat');
  });

  it('sets anonymity on the open chat through the subject, with the actor', async () => {
    const channels = makeStuff(() => new ChannelCatalogue());
    const other = makeAvatar('p2');
    expect(await channels.setAnonymity(other, 'gossip', 'forbidden')).toEqual(NO_PEN);
    expect(SubjectApi.light).toHaveBeenCalledWith(other, '/home/p1/gossip', 'open-chat', { anonymity: 'forbidden' });
  });

  it('refuses anonymity on a subject with no chat, asking nothing of the subject', async () => {
    const channels = makeStuff(() => new ChannelCatalogue());
    const owner = makeAvatar('p1');
    expect((await channels.setAnonymity(owner, 'quiet', 'forbidden')).reason).toBe('no-such-channel');
    expect(SubjectApi.light).not.toHaveBeenCalled();
  });
});

describe("ChannelCatalogue — history is its readers'", () => {
  it("reads a subject's ring by its path, and fails closed on a name nobody may read", async () => {
    const channels = makeStuff(() => new ChannelCatalogue());
    const owner = makeAvatar('p1');
    channels.appendToHistory('/home/p1/gossip', { body: 'hello' } as never);
    const mine = await TestHarnessApi.actAs(owner, () => channels.historyFor(owner, 'gossip'));
    expect(mine.ok && mine.frames.length).toBe(1);
    expect(await TestHarnessApi.actAs(owner, () => channels.historyFor(owner, 'nowhere'))).toEqual({
      ok: false,
      reason: 'subject-not-found',
      facts: { word: 'nowhere' },
    });
  });

  it('keys ad-hoc membership on the person, not the lineage (D11)', async () => {
    const channels = makeStuff(() => new ChannelCatalogue());
    const a = makeAvatar('p1');
    const b = makeAvatar('p2');
    const stranger = makeAvatar('p9');
    const ad = channels.openAdHoc(a, [a, b]);
    channels.appendToHistory(ad.handle, { body: 'psst' } as never);
    // Same row, another person: refused (a lineage key admitted everyone).
    expect(await TestHarnessApi.actAs(stranger, () => channels.historyFor(stranger, ad.handle))).toEqual({
      ok: false,
      reason: 'not-channel-member',
      facts: { name: ad.handle },
    });
    // The same person stood back up (a new body, one identity): admitted.
    const aAgain = makeAvatar('p1');
    const res = await TestHarnessApi.actAs(aAgain, () => channels.historyFor(aAgain, ad.handle));
    expect(res.ok && res.frames.length).toBe(1);
    vi.spyOn(SubjectApi, 'readableBy').mockResolvedValue([]);
    const visible = await TestHarnessApi.actAs(stranger, () => channels.visibleChannels(stranger));
    expect(visible.adHoc).toHaveLength(0);
  });
});

describe('ChannelCatalogue.promoteAdHoc — `chat promote` (D23)', () => {
  // The promoter is the acting body in the live path; these unit tests call the catalogue directly.
  beforeEach(() => { vi.spyOn(AccessApi, 'requireActor').mockImplementation(() => {}); });
  afterEach(() => { vi.restoreAllMocks(); });
  it('makes the subject in the home, lights its chat, lets each other member read it, and moves the history', async () => {
    const channels = makeStuff(() => new ChannelCatalogue());
    const a = makeAvatar('p1');
    const b = makeAvatar('p2');
    const c = makeAvatar('p3');
    const ad = channels.openAdHoc(a, [a, b, c]);
    channels.appendToHistory(ad.handle, { body: 'psst' } as never);
    const made = '/home/p1/finals-cram';
    vi.spyOn(SubjectApi, 'make').mockResolvedValue({ ok: true, reason: 'subject-made-home', facts: { path: made }, path: made });
    vi.mocked(SubjectApi.light).mockResolvedValue({ ok: true, reason: 'subject-lit', facts: { path: made }, path: made });
    const allow = vi.spyOn(SubjectApi, 'allowReader').mockResolvedValue(true);
    vi.spyOn(SubjectApi, 'subjectAt').mockResolvedValue(null);

    const answer = await channels.promoteAdHoc(ad.handle, 'finals-cram', a);
    expect(answer).toEqual({ ok: true, reason: 'subject-chat-promoted', facts: { path: made }, path: made });
    expect(SubjectApi.make).toHaveBeenCalledWith(a, 'finals-cram');
    expect(SubjectApi.light).toHaveBeenCalledWith(a, made, 'open-chat');
    expect(allow.mock.calls.map((call) => call[2]).sort()).toEqual([
      '/platform/agent/Avatar/p2',
      '/platform/agent/Avatar/p3',
    ]);
    expect(channels.resolveHandle(ad.handle)).toBeNull();
    vi.mocked(SubjectApi.resolve).mockResolvedValue({
      ok: true,
      subject: new Subject(made, { title: 'finals-cram', surfaces: { 'open-chat': {} } }),
    });
    const moved = await TestHarnessApi.actAs(a, () => channels.historyFor(a, 'finals-cram'));
    expect(moved.ok && moved.frames.length).toBe(1);
  });

  it('refuses a stranger to the conversation, and passes a make refusal through', async () => {
    const channels = makeStuff(() => new ChannelCatalogue());
    const a = makeAvatar('p1');
    const stranger = makeAvatar('p9');
    const ad = channels.openAdHoc(a, [a]);
    expect((await channels.promoteAdHoc(ad.handle, 'x', stranger)).reason).toBe('not-channel-member');
    const exists: SubjectAnswer = { ok: false, reason: 'subject-exists', facts: { path: '/home/p1/x' } };
    vi.spyOn(SubjectApi, 'make').mockResolvedValue(exists);
    expect(await channels.promoteAdHoc(ad.handle, 'x', a)).toEqual(exists);
    expect(channels.resolveHandle(ad.handle)).not.toBeNull();
  });
});
