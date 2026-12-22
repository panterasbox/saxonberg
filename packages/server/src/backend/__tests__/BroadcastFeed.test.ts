/**
 * BroadcastFeed — one feed per streamer (broadcast-ready D5, D7, D11).
 *
 * Two streamers' overlays never move each other; a socket whose streamer
 * is not resident gets NO snapshot (fail closed); chat reaches the overlay
 * of the streamer whose own channel it is; a crawl pass reaches only the
 * socket that asked (broadcast D6); the build stamp is AppApi.version()-or-null; each streamer's channel reads
 * open on THEIR 0→1 edge. Mocked Backend socket and StreamApi reads.
 *
 * The court (D11, G5): a verdict is no longer fanned out by the feed (it
 * rides each on-air host's crawl, broadcast D6); Court Day
 * is pulled at connect and re-pulled on its poke; a poll's poke re-pushes
 * only its host's overlays, a jury's only those of hosts in the jury pool.
 */

import "../../test-bootstrap";
import {
  describe,
  it,
  expect,
  beforeEach,
  afterEach,
  vi,
  type MockInstance,
} from 'vitest';
import { BroadcastFeed } from '../BroadcastFeed';
import { Backend } from '../Backend';
import EventRegistry from '../../mud/platform/idea/registry/EventRegistry';
import { EventApi } from '../../mud/api/event';
import { Events } from '../../mud/lib/events';
import StreamRelay from '../../mud/platform/idea/StreamRelay';
import { ExecutionContextApi } from '../../mud/api/execution-context';
import { StreamApi } from '../../mud/api/stream';
import { StuffApi } from '../../mud/api/stuff';
import { ShadowApi } from '../../mud/api/shadow';
import { PlayerApi } from '../../mud/api/player';
import { MixinApi } from '../../mud/api/mixin';
import { Stuff } from '../../mud/lib/stuff/Stuff';
import { CourtApi } from '../../mud/api/court';
import { VoteApi } from '../../mud/api/vote';
import { AppApi } from '../../mud/api/app';
import { BuildVersion } from '../../mud/lib/update/BuildVersion';
import { CompactApi } from '../../mud/api/compact';
import { CourtLogic } from '../../mud/platform/idea/api/CourtLogic';
import { CompactLogic } from '../../mud/platform/idea/api/CompactLogic';
import { VoteLogic } from '../../mud/platform/idea/api/VoteLogic';
import { StreamLogic } from '../../mud/platform/idea/api/StreamLogic';
import type { Envelope, RelaySpeaker, StreamCourtDay, StreamMetrics, StreamPoll, StreamShowCore } from '@saxonberg/types';

async function makeRegistry(): Promise<void> {
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
}

async function flush(): Promise<void> {
  for (let i = 0; i < 4; i++) await Promise.resolve();
}

const speaker: RelaySpeaker = { kind: 'external', service: 'twitch', externalName: 'viewer' };

function show(phase: StreamShowCore['phase']): StreamShowCore {
  return {
    phase,
    reason: null,
    startsAt: null,
    awayUntil: null,
    endsAt: null,
    topic: null,
    agenda: [],
    current: -1,
    client: null,
    rotation: { pinned: null, skip: [] },
  };
}


/** Only the relay emits `RelayRetracted` (moderation D25): emit as one. */
function asRelay(fn: () => void): void {
  const relay = Object.create(StreamRelay.prototype) as object;
  ExecutionContextApi.runRoot(relay, 'retractRelayed', fn, { acting: { system: 'test' } });
}

/**
 * A show change as a Rodney emits it — its OWN person's (broadcast D61):
 * the emit gate admits a broadcast host naming its own streamer only.
 */
function showChanged(payload: { playerId: string; show: StreamShowCore; factsMoved?: true }): void {
  const rodney = { getStreamerId: () => payload.playerId };
  ExecutionContextApi.runRoot(rodney, 'changed', () => EventApi.emit(Events.StreamShowChanged, payload), { acting: { system: 'test' } });
}

/** Only the court's logic emits its events, and only the poll's logic a poll's (court P17): emit as one. */
function asLogic(proto: object, fn: () => void): void {
  const logic = Object.create(proto) as object;
  ExecutionContextApi.runRoot(logic, 'test', fn, { acting: { system: 'test' } });
}

describe('BroadcastFeed — one feed per streamer', () => {
  let sent: Array<{ socketId: string; envelope: Envelope }>;
  let courtDay: StreamCourtDay | null;
  let onAir: Record<string, StreamPoll[]>;
  let jury: Set<string>;
  let goals: Record<string, StreamMetrics>;
  let overlaySpy: MockInstance<typeof StreamApi.setOverlayReading>;
  const channels: Record<string, Record<string, string>> = {};
  const resident: Record<string, StreamShowCore> = {};

  /** A resident person whose line runs a Rodney showing `resident[pid]` (broadcast W7). */
  function residentBody(pid: string): never {
    if (!resident[pid]) return undefined as never;
    const rodney = { show: () => resident[pid] };
    return { pid, getHostedApp: () => rodney } as never;
  }

  beforeEach(async () => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    await makeRegistry();
    BroadcastFeed._resetForTesting();
    sent = [];
    for (const k of Object.keys(channels)) delete channels[k];
    for (const k of Object.keys(resident)) delete resident[k];
    vi.spyOn(Backend, 'get').mockReturnValue({
      sendEnvelopeToSocket: (socketId: string, envelope: Envelope) =>
        sent.push({ socketId, envelope }),
    } as unknown as Backend);
    overlaySpy = vi.spyOn(StreamApi, 'setOverlayReading').mockResolvedValue(undefined);
    vi.spyOn(StreamApi, 'refreshOverlayReading').mockResolvedValue(undefined);
    vi.spyOn(StreamApi, 'channelsFor').mockImplementation((pid) => ({ ...(channels[pid] ?? {}) }));
    vi.spyOn(StreamApi, 'lowerThirdPanels').mockResolvedValue([
      { key: 'join', weight: 3, seconds: 20, when: 'always' },
    ]);
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((pid: string) => residentBody(pid));
    // The stream is the person's Rodney's (broadcast W7): the body hosts it.
    vi.spyOn(MixinApi, 'isAetherHost').mockReturnValue(true);
    vi.spyOn(MixinApi, 'isBroadcastHost').mockReturnValue(true);
    courtDay = null;
    onAir = {};
    jury = new Set();
    vi.spyOn(CourtApi, 'courtDay').mockImplementation(async (pid) => (jury.has(pid) ? courtDay : null));
    vi.spyOn(VoteApi, 'onAir').mockImplementation(async (pid) => onAir[pid] ?? []);
    goals = {};
    vi.spyOn(StreamApi, 'goalMetrics').mockImplementation(async (pid) => goals[pid] ?? {});
    vi.spyOn(CompactApi, 'inJuryPool').mockImplementation(async (body) => jury.has((body as unknown as { pid: string }).pid));
    vi.mocked(PlayerApi.findAvatarByPlayerId).mockImplementation((pid: string) => residentBody(pid));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  const of = (socketId: string, type: string) =>
    sent.filter((s) => s.socketId === socketId && s.envelope.type === type);

  it("opens each streamer's channel reads on THEIR 0→1 edge and closes on 1→0", async () => {
    const feed = BroadcastFeed.get();
    await feed.addConnection('a1', 'pa');
    expect(overlaySpy).toHaveBeenCalledWith('pa', true);
    await feed.addConnection('a2', 'pa');
    await feed.addConnection('b1', 'pb');
    expect(overlaySpy).toHaveBeenCalledWith('pb', true);
    expect(overlaySpy).toHaveBeenCalledTimes(2);
    feed.removeConnection('a1');
    expect(overlaySpy).toHaveBeenCalledTimes(2);
    feed.removeConnection('a2');
    expect(overlaySpy).toHaveBeenCalledWith('pa', false);
  });

  it('sends a resident streamer a snapshot on connect, with the panels and the player count', async () => {
    resident.pa = show('standby');
    await BroadcastFeed.get().addConnection('a1', 'pa');
    const states = of('a1', 'stream-state');
    // The snapshot goes first (no rows listed yet), then the listed rows.
    expect(states.length).toBe(2);
    const firstState = (states[0]!.envelope as Extract<Envelope, { type: 'stream-state' }>).state;
    expect(firstState.phase).toBe('standby');
    const state = (states[1]!.envelope as Extract<Envelope, { type: 'stream-state' }>).state;
    expect(state.phase).toBe('standby');
    expect(state.panels.map((p) => p.key)).toEqual(['join']);
    expect(typeof state.playersOnline).toBe('number');
    expect(state.build).toBeNull();
  });

  it('withholds the snapshot for a streamer who is not resident — never a synthesized live', async () => {
    await BroadcastFeed.get().addConnection('a1', 'pa');
    expect(of('a1', 'stream-state')).toHaveLength(0);
  });

  it("routes a streamer's show to their own sockets only — two streamers never cross", async () => {
    const feed = BroadcastFeed.get();
    await feed.addConnection('a1', 'pa');
    await feed.addConnection('b1', 'pb');
    showChanged({ playerId: 'pb', show: show('standby') });
    await flush();
    expect(of('b1', 'stream-state')).toHaveLength(1);
    expect(of('a1', 'stream-state')).toHaveLength(0);
  });

  it("⛔ a show change is its own Rodney's — an emit from nowhere, or naming another streamer, is refused (D61)", () => {
    expect(() => EventApi.emit(Events.StreamShowChanged, { playerId: 'pb', show: show('live') })).toThrow();
    const rodney = { getStreamerId: () => 'pa' };
    expect(() =>
      ExecutionContextApi.runRoot(rodney, 'changed', () => EventApi.emit(Events.StreamShowChanged, { playerId: 'pb', show: show('live') }), {
        acting: { system: 'test' },
      }),
    ).toThrow();
  });

  it("forwards a line to the overlay whose streamer owns that channel, and to no other", async () => {
    const feed = BroadcastFeed.get();
    channels.pa = { twitch: 'Owner' };
    channels.pb = { twitch: 'second' };
    await feed.addConnection('a1', 'pa');
    await feed.addConnection('b1', 'pb');
    EventApi.emit(Events.RelayMessage, {
      service: 'twitch',
      channelKey: 'k1',
      channelHandle: 'owner',
      speaker,
      text: 'hi',
      relayId: 'twitch:m-1',
    });
    EventApi.emit(Events.RelayMessage, {
      service: 'twitch',
      channelKey: 'k9',
      channelHandle: 'someone-else',
      speaker,
      text: 'not on any overlay',
    });
    await flush();
    expect(of('a1', 'relay-chat')).toHaveLength(1);
    // The platform id rides along, so a later retraction can name the line (D10).
    expect(of('a1', 'relay-chat')[0]).toMatchObject({ envelope: { relayId: 'twitch:m-1' } });
    expect(of('b1', 'relay-chat')).toHaveLength(0);
  });

  it("⭐ retracts a relayed line on the owning channel's overlays only, one envelope per line (D24)", async () => {
    const feed = BroadcastFeed.get();
    channels.pa = { twitch: 'Owner' };
    channels.pb = { twitch: 'second' };
    await feed.addConnection('a1', 'pa');
    await feed.addConnection('b1', 'pb');
    asRelay(() => EventApi.emit(Events.RelayRetracted, {
      service: 'twitch',
      channelKey: 'k1',
      channelHandle: 'owner',
      relayIds: ['twitch:m-1', 'twitch:m-2'],
      body: '<em>removed by a moderator</em>',
    }));
    // The same handle on another service is a different channel.
    asRelay(() => EventApi.emit(Events.RelayRetracted, {
      service: 'youtube',
      channelKey: 'y1',
      channelHandle: 'owner',
      relayIds: ['youtube:x'],
      body: '<em>removed by a moderator</em>',
    }));
    await flush();
    expect(of('a1', 'line-retracted').map((s) => s.envelope)).toEqual([
      expect.objectContaining({ type: 'line-retracted', relayId: 'twitch:m-1', body: '<em>removed by a moderator</em>' }),
      expect.objectContaining({ type: 'line-retracted', relayId: 'twitch:m-2' }),
    ]);
    expect(of('a1', 'line-retracted')[0]!.envelope).not.toHaveProperty('commandId');
    expect(of('b1', 'line-retracted')).toHaveLength(0);
  });

  it('⭐ sends a crawl pass to the ONE socket that asked (broadcast D6), never fanned out', async () => {
    const feed = BroadcastFeed.get();
    await feed.addConnection('a1', 'pa');
    await feed.addConnection('a2', 'pa');
    await feed.addConnection('b1', 'pb');
    const lines = [{ source: 'door' as const, text: 'panterasbox.com — sign in and you arrive in the lounge' }];
    feed.sendCrawlPass('a1', lines);
    expect(of('a1', 'stream-event').map((e) => e.envelope)).toEqual([
      expect.objectContaining({ type: 'stream-event', kind: 'crawl', lines }),
    ]);
    expect(of('a2', 'stream-event')).toHaveLength(0);
    expect(of('b1', 'stream-event')).toHaveLength(0);
    // A socket that is not an overlay is sent nothing.
    feed.sendCrawlPass('nobody', lines);
    expect(sent.filter((x) => x.socketId === 'nobody')).toHaveLength(0);
  });

  it('sends a waiting overlay its snapshot when the streamer logs in', async () => {
    const feed = BroadcastFeed.get();
    await feed.addConnection('a1', 'pa');
    expect(of('a1', 'stream-state')).toHaveLength(0);
    resident.pa = show('standby');
    EventApi.emit(Events.PlayerLoggedIn, { playerId: 'pa', userId: 'u' });
    await flush();
    expect(of('a1', 'stream-state')).toHaveLength(1);
  });

  it('stamps the running build from AppApi.version(), and none on the null build', async () => {
    resident.pa = show('live');
    await BroadcastFeed.get().addConnection('a0', 'pa');
    const none = (of('a0', 'stream-state').at(-1)!.envelope as Extract<Envelope, { type: 'stream-state' }>).state;
    expect(none.build).toBeNull();

    vi.spyOn(AppApi, 'version').mockReturnValue(
      new BuildVersion({ sha: 'abc1234def', at: '2026-11-08T12:00:00Z', phase: 'alpha', restartsThisWeek: 0 }),
    );
    await BroadcastFeed.get().addConnection('a1', 'pa');
    const state = (of('a1', 'stream-state').at(-1)!.envelope as Extract<Envelope, { type: 'stream-state' }>).state;
    expect(state.build).toEqual({ sha: 'abc1234def', at: '2026-11-08T12:00:00Z', version: '2026.45 · alpha' });
  });

  const lastState = (socketId: string) =>
    (of(socketId, 'stream-state').at(-1)?.envelope as Extract<Envelope, { type: 'stream-state' }> | undefined)?.state;

  it('a court verdict is not fanned out to the overlays — it rides each on-air crawl instead (broadcast D6)', async () => {
    const feed = BroadcastFeed.get();
    await feed.addConnection('a1', 'pa');
    const line = 'COURT · case 7 · Bea · mute in help varied to 7 days';
    asLogic(CourtLogic.prototype, () => EventApi.emit(Events.CourtVerdict, { line }));
    await flush();
    expect(of('a1', 'stream-event')).toHaveLength(0);
  });

  it("⭐ an alert reaches its own streamer's overlay sockets only — another streamer's get nothing (broadcast D9, P17)", async () => {
    const feed = BroadcastFeed.get();
    await feed.addConnection('a1', 'pa');
    await feed.addConnection('a2', 'pa');
    await feed.addConnection('b1', 'pb');
    feed.addControl('ac', 'pa');
    sent = [];
    const alert = {
      id: 'x1', alert: 'sub' as const, brand: 'panteras-box' as const, animation: 'hex' as const, linked: true,
      words: 'The Capital House records that Rehearsal is entered among the show\'s subscribers.',
      sound: 'sound/enrolled.ogg', seconds: 7, rehearsal: true,
    };
    asLogic(StreamLogic.prototype, () => EventApi.emit(Events.StreamAlert, { playerId: 'pa', alert }));
    await flush();
    expect(of('a1', 'stream-event').map((s) => s.envelope)).toEqual([
      expect.objectContaining({ type: 'stream-event', kind: 'alert', id: 'x1', words: alert.words }),
    ]);
    expect(of('a2', 'stream-event')).toHaveLength(1);
    expect(of('b1', 'stream-event')).toHaveLength(0);
    expect(of('ac', 'stream-event')).toHaveLength(0);
  });

  it('⛔ only the stream logic emits an alert (P17)', () => {
    const alert = { id: 'f', alert: 'sub', brand: 'saxonberg', animation: 'seal', linked: true, words: 'forged', sound: 's', seconds: 7, rehearsal: false } as const;
    expect(() => EventApi.emit(Events.StreamAlert, { playerId: 'pa', alert })).toThrow();
    expect(() => asLogic(CourtLogic.prototype, () => EventApi.emit(Events.StreamAlert, { playerId: 'pa', alert }))).toThrow();
  });

  it('an office changing hands is not fanned out to the overlays — it rides each on-air crawl instead (archive D37, broadcast D6)', async () => {
    const feed = BroadcastFeed.get();
    await feed.addConnection('a1', 'pa');
    const line = 'The Prime Minister appointed Wren as Archivist.';
    asLogic(CompactLogic.prototype, () =>
      EventApi.emit(Events.OfficeChanged, { office: '/compact/offices/archivist', holderPlayerId: 'wren', line, at: 1 }),
    );
    await flush();
    expect(of('a1', 'stream-event')).toHaveLength(0);
  });

  it('⛔ only the Compact emits an office change (P17)', () => {
    const forged = { office: '/compact/offices/archivist', holderPlayerId: null, line: 'forged', at: 0 };
    expect(() => EventApi.emit(Events.OfficeChanged, forged)).toThrow();
    expect(() => asLogic(CourtLogic.prototype, () => EventApi.emit(Events.OfficeChanged, forged))).toThrow();
  });

  it('⛔ only the court emits a verdict (P17)', () => {
    expect(() => EventApi.emit(Events.CourtVerdict, { line: 'forged' })).toThrow();
    expect(() => asLogic(VoteLogic.prototype, () => EventApi.emit(Events.CourtVerdict, { line: 'forged' }))).toThrow();
  });

  /** A host re-publishing its show because a poll it asked or the court it holds moved. */
  const republish = (pid: string): void =>
    showChanged({ playerId: pid, show: resident[pid]!, factsMoved: true });

  it('⭐ Court Day: pulled per host at connect, re-pulled when THAT host re-publishes; absent when nothing is contested', async () => {
    resident.pa = show('live');
    resident.pb = show('live');
    const contested: StreamCourtDay = {
      cases: [{ case: 7, who: 'Bea', rule: 'rule 1', statement: 'I was quoting the bill back at him.', advice: null }],
    };
    // The court decides who holds it (CourtApi.courtDay answers null for a host outside the jury pool).
    jury.add('pa');
    courtDay = contested;
    const feed = BroadcastFeed.get();
    await feed.addConnection('a1', 'pa');
    expect(lastState('a1')?.court).toEqual(contested);
    await feed.addConnection('b1', 'pb');
    expect(lastState('b1')?.court).toBeNull();
    // The verdict: nothing is contested now; the court tells the host who holds it.
    courtDay = null;
    const bBefore = of('b1', 'stream-state').length;
    republish('pa');
    await flush();
    expect(lastState('a1')?.court).toBeNull();
    expect(of('b1', 'stream-state'), 'another host is never re-read or re-pushed').toHaveLength(bBefore);
    // A re-publish that moves nothing pushes only the show itself, once.
    const count = of('a1', 'stream-state').length;
    republish('pa');
    await flush();
    expect(of('a1', 'stream-state')).toHaveLength(count + 1);
  });

  it("⭐ G5: a host's re-publish re-reads only that host's polls; an ordinary show change re-reads nothing", async () => {
    resident.pa = show('live');
    resident.pb = show('live');
    const feed = BroadcastFeed.get();
    await feed.addConnection('a1', 'pa');
    await feed.addConnection('b1', 'pb');
    expect(lastState('a1')?.polls).toEqual([]);
    const own: StreamPoll = { poll: 4, question: 'What should we build next week?', jury: false, tally: 'harbor 1 · mill 0' };
    onAir.pb = [own];
    const aBefore = of('a1', 'stream-state').length;
    vi.mocked(VoteApi.onAir).mockClear();
    republish('pb');
    await flush();
    expect(lastState('b1')?.polls).toEqual([own]);
    expect(of('a1', 'stream-state')).toHaveLength(aBefore);
    expect(vi.mocked(VoteApi.onAir).mock.calls.map((c) => c[0])).toEqual(['pb']);

    // A show change with nothing beside it moved (a phase, a verb) reads no poll and no court.
    vi.mocked(VoteApi.onAir).mockClear();
    vi.mocked(CourtApi.courtDay).mockClear();
    showChanged({ playerId: 'pb', show: resident.pb });
    await flush();
    expect(VoteApi.onAir).not.toHaveBeenCalled();
    expect(CourtApi.courtDay).not.toHaveBeenCalled();
  });

  it('⭐ D8: the goal metrics ride the show once read — absent until then, re-read when the host re-publishes', async () => {
    resident.pa = show('live');
    resident.pb = show('live');
    const feed = BroadcastFeed.get();
    await feed.addConnection('a1', 'pa');
    expect(lastState('a1')).not.toHaveProperty('metrics.stream-arrivals-month');
    goals.pb = { 'stream-arrivals-month': { value: 12, period: '2026-12' } };
    await feed.addConnection('b1', 'pb');
    expect(lastState('b1')?.metrics).toEqual({ 'stream-arrivals-month': { value: 12, period: '2026-12' } });
    // A new arrival by the door: the stream logic re-publishes each host; the feed re-reads that host's month.
    goals.pb = { 'stream-arrivals-month': { value: 13, period: '2026-12' } };
    republish('pb');
    await flush();
    expect(lastState('b1')?.metrics?.['stream-arrivals-month']?.value).toBe(13);
  });

  it('⭐ D58: a second overlay on the same token gets the goal in its FIRST frame — the snapshot, with nothing moved after it', async () => {
    resident.pb = show('live');
    const feed = BroadcastFeed.get();
    goals.pb = { 'stream-arrivals-month': { value: 3, period: '2026-12' } };
    await feed.addConnection('b1', 'pb');
    goals.pb = { 'stream-arrivals-month': { value: 4, period: '2026-12' } };
    republish('pb');
    await flush();
    await feed.addConnection('b2', 'pb');
    // Nothing moved since the first overlay's read, so the snapshot is the
    // ONLY frame: a client that drops its first frame never sees the goal.
    const states = of('b2', 'stream-state');
    expect(states.length).toBe(1);
    const first = (states[0]!.envelope as Extract<Envelope, { type: 'stream-state' }>).state;
    expect(first.metrics).toEqual({ 'stream-arrivals-month': { value: 4, period: '2026-12' } });
  });

  it('⭐ D38: an overlay open across the month turn shows the new month on its next crawl pass', async () => {
    resident.pb = show('live');
    const feed = BroadcastFeed.get();
    goals.pb = { 'stream-arrivals-month': { value: 12, period: '2026-11' } };
    await feed.addConnection('b1', 'pb');
    const pushes = () => of('b1', 'stream-state').length;
    const before = pushes();
    // A pass with nothing moved re-pushes nothing.
    feed.sendCrawlPass('b1', []);
    await flush();
    expect(pushes()).toBe(before);
    // The wall clock turns the month; the next pass carries it.
    goals.pb = { 'stream-arrivals-month': { value: 0, period: '2026-12' } };
    feed.sendCrawlPass('b1', []);
    await flush();
    expect(lastState('b1')?.metrics?.['stream-arrivals-month']).toEqual({ value: 0, period: '2026-12' });
  });

  it('remembers control sockets apart from overlays and echoes their results', () => {
    const feed = BroadcastFeed.get();
    feed.addControl('c1', 'pa');
    expect(feed.controlPlayerOf('c1')).toBe('pa');
    expect(feed.getConnectionCount()).toBe(0);
    feed.sendControlResult('c1', 'rodney back', false, 'error');
    expect(of('c1', 'control-result')[0]!.envelope).toMatchObject({ ok: false, reason: 'error' });
    feed.removeConnection('c1');
    expect(feed.controlPlayerOf('c1')).toBeNull();
  });
});
