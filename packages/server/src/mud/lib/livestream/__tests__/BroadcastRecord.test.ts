/**
 * BroadcastRecordMixin — the record a broadcast keeps (broadcast D1–D5):
 * the log opens at `rodney start` with *Starting Soon*, chapter 1 at the
 * first `live` (none at `back`), a chapter per `next` and none on the last,
 * marks and cuts on both clocks with the three OBS cases told apart, a
 * signal inside the gap skipped, the log closed at offline and read back
 * by exact path — and the stream-record transport's ADMITTED half: the
 * person's Rodney (broadcast W7) files its own person's log at its own path, the kind and branch pinned, the
 * data fitting the kind's fields; anyone else, or a malformed key, throws.
 */

import "../../../../test-bootstrap";
import { spySaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import RodneyApp from '../../../platform/idea/RodneyApp';
import { AetherHostMixin } from '../../augmentation/AetherHost';
import { BroadcastLog } from '../BroadcastLog';
import { StandbyReason } from '../StandbyReason';
import { HasInteractiveMixin } from '../../connection/HasInteractive';
import { ClientStateMixin } from '../../connection/ClientState';
import { SaxonbergClientMixin } from '../../connection/SaxonbergClient';
import { Idea } from '../../stuff/Idea';
import { StuffApi } from '../../../api/stuff';
import { ShadowApi } from '../../../api/shadow';
import { EventApi } from '../../../api/event';
import { MixinApi } from '../../../api/mixin';
import { AccessApi } from '../../../api/access';
import { StreamApi } from '../../../api/stream';
import { SecurityError } from '../../security/errors';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { makeStuff, stampIdentityPathForTest } from '../../security/__tests__/test-setup';
import { ExecutionContextApi } from '../../../api/execution-context';
import { StreamLogic } from '../../../platform/idea/api/StreamLogic';
import RodneyMarkController from '../../../platform/idea/cmd/stream/rodney/RodneyMarkController';
import RodneyCutController from '../../../platform/idea/cmd/stream/rodney/RodneyCutController';
import { findDocuments } from '../../document/__tests__/document-query';

let playerId = 'p-test';

/** The person whose line runs the Rodney under test. */
class TestPerson extends SaxonbergClientMixin(
  ClientStateMixin(HasInteractiveMixin(AetherHostMixin(Idea))),
) {
  static _mixinName = 'TestPerson';
  public override getPlayerId(): string {
    return playerId;
  }
}

const BATHROOM = StandbyReason.fromData('bathroom', {
  label: 'Bathroom break',
  copy: 'Back in a few.',
  defaultDurationMs: 300_000,
});

const T0 = Date.UTC(2026, 11, 5, 3, 2); // 19:02 in Los Angeles

let store: Map<string, Record<string, unknown>>;

function stored(): Record<string, unknown> | undefined {
  return [...store.values()].find((d) => d.path === `/home/${playerId}/broadcast-log`);
}

/** Let the queued writes land. */
/**
 * The gated writers' real callers (broadcast D61): `rodney mark`, `rodney
 * cut`, and the stream's logic (a signal, a count) — never nobody.
 */
const LOGIC = Object.create(StreamLogic.prototype) as object;
const MARK_VERB = Object.create(RodneyMarkController.prototype) as object;
const CUT_VERB = Object.create(RodneyCutController.prototype) as object;
function as<T>(caller: object, fn: () => T): T {
  return ExecutionContextApi.runRoot(caller, 'test', fn, { acting: { system: 'test' } });
}

/** A fresh person running a fresh Rodney — the same player, as after a restart. */
function freshRodney(): RodneyApp {
  const person = makeStuff(() => new TestPerson());
  stampIdentityPathForTest(person, `/platform/agent/Avatar/${playerId}`);
  vi.spyOn(person, 'pushClientStateUpdate').mockImplementation(() => {});
  const app = makeStuff(() => new RodneyApp());
  person.hostApp(app);
  return app;
}

/**
 * Run `fn` as the app's own person — the log is filed in their home, which
 * the read gate opens to them alone (broadcast D59).
 */
function asStreamer<T>(app: RodneyApp, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(MARK_VERB, 'test', fn, { acting: { actor: app.getHost() } });
}

async function settle(): Promise<void> {
  for (let i = 0; i < 20; i++) await Promise.resolve();
  await new Promise((r) => setImmediate(r));
}

function at(ms: number): void {
  vi.setSystemTime(T0 + ms);
}

describe('BroadcastRecordMixin', () => {
  let s: RodneyApp;

  beforeEach(() => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    playerId = 'p-test';
    vi.useFakeTimers({ toFake: ['Date'] });
    at(0);
    store = new Map();
    const pm = PersistenceManager.get();
    vi.spyOn(pm, 'isConnected').mockReturnValue(true);
    vi.spyOn(pm, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) =>
      (col === 'documents' ? findDocuments(store.values(), query) : []) as never,
    );
    vi.spyOn(pm, 'save').mockImplementation(async (_col: string, doc: Record<string, unknown>) => {
      const id = (doc._id as string | undefined) ?? `id-${store.size}`;
      store.set(id, { ...doc, _id: id });
      return id;
    });
    spySaveMany(pm);
    vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
    s = freshRodney();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('is a broadcast recorder', () => {
    expect(MixinApi.isBroadcastRecorder(s)).toBe(true);
    expect(MixinApi.isBroadcastHost(s)).toBe(true);
  });

  it('⭐ files its own log at its own path, the kind pinned and the data fitting the fields', async () => {
    s.startStream(null);
    await settle();
    const doc = stored();
    expect(doc?.kind).toBe('broadcast-log');
    const log = BroadcastLog.fromData(doc!.data as Record<string, unknown>);
    expect(log.isOpen()).toBe(true);
    expect(log.getEntries()).toEqual([{ kind: 'chapter', at: T0, rec: null, label: 'Starting Soon', n: 0 }]);
    expect(log.getWindow()).toEqual({ backMs: 60_000, forwardMs: 15_000 });
  });

  it('⚠⚠ the transport refuses anyone but the body itself, and a malformed key', async () => {
    const data = BroadcastLog.open({
      title: '', at: T0, rec: null, window: { backMs: 1, forwardMs: 1 }, chapter: 'x',
    }).toData();
    expect(() => StreamApi.fileBroadcastLog('p-test', data)).toThrow(SecurityError);
    playerId = 'not a key!';
    s.startStream(null);
    const answer = as(MARK_VERB, () => s.markMoment('mark', null));
    await expect(answer).rejects.toThrow(/not a broadcast-log key/);
    expect(store.size).toBe(0);
  });

  it('records chapter 1 at the first live, named for the agenda item; `back` records nothing', async () => {
    s.planAgenda(['the week', 'glass', 'paper']);
    s.startStream(null);
    at(270_000);
    const live = s.goLive();
    expect(live).toEqual({ ok: true, chapter: { n: 1, at: '0:04:30', label: 'the week' } });
    s.goStandby(BATHROOM, null);
    expect(s.goLive()).toEqual({ ok: true, chapter: null });
    await settle();
    const answer0 = await s.readBroadcastLog(true);
    const log = answer0.ok ? answer0.log : null;
    expect(log?.getEntries().map((e) => e.label)).toEqual(['Starting Soon', 'the week']);
  });

  it('names chapter 1 "Live" with no agenda', () => {
    s.startStream(null);
    expect(s.goLive()).toEqual({ ok: true, chapter: { n: 1, at: '0:00:00', label: 'Live' } });
  });

  it('records the chapter for the item `next` moves to, and none on the last', () => {
    s.planAgenda(['glass', 'paper']);
    s.startStream(null);
    s.goLive();
    at(2_472_000);
    expect(s.advanceStreamAgenda()).toEqual({
      ok: true, ticked: 'glass', chapter: { n: 2, at: '0:41:12', label: 'paper' }, last: false,
    });
    expect(s.advanceStreamAgenda()).toEqual({ ok: true, ticked: 'paper', chapter: null, last: true });
  });

  it('ticks off air with no chapter (no log runs)', () => {
    s.planAgenda(['glass', 'paper']);
    expect(s.advanceStreamAgenda()).toEqual({ ok: true, ticked: 'glass', chapter: null, last: false });
  });

  it('refuses a mark off air', async () => {
    expect(await as(MARK_VERB, () => s.markMoment('mark', null))).toEqual({ ok: false, reason: 'not-on-air' });
  });

  it('marks on both clocks while OBS records, the window around the press', async () => {
    s.startStream(null);
    s.nameTopic('the glass trade');
    at(4_340_000);
    s.noteObs({ recording: true, recordMs: 4_540_000, streaming: true, streamMs: 4_340_000 });
    at(4_360_000);
    const answer = await as(MARK_VERB, () => s.markMoment('mark', null));
    expect(answer).toEqual({
      ok: true,
      facts: {
        kind: 'mark', at: '1:12:40', rec: '1:16:00', from: '1:11:40', to: '1:12:55',
        label: null, topic: 'the glass trade', obs: 'recording',
      },
    });
    const cut = await as(CUT_VERB, () => s.markMoment('cut', '  the bad bit '));
    expect(cut.ok && cut.facts?.label).toBe('the bad bit');
    const log = BroadcastLog.fromData(stored()!.data as Record<string, unknown>);
    expect(log.getEntries().map((e) => e.kind)).toEqual(['chapter', 'mark', 'cut']);
  });

  it('tells OBS-not-recording from Rodney-not-connected, and a stale report is no report', async () => {
    s.startStream(null);
    at(60_000);
    let answer = await as(MARK_VERB, () => s.markMoment('mark', null));
    expect(answer.ok && answer.facts?.obs).toBe('not-connected');
    s.noteObs({ recording: false, recordMs: null, streaming: true, streamMs: 60_000 });
    answer = await as(MARK_VERB, () => s.markMoment('mark', null));
    expect(answer.ok && answer.facts).toMatchObject({ obs: 'not-recording', rec: null });
    at(91_000);
    answer = await as(MARK_VERB, () => s.markMoment('mark', null));
    expect(answer.ok && answer.facts?.obs).toBe('not-connected');
  });

  it('skips a signal inside the gap of a mark, and keeps one outside it', async () => {
    s.startStream(null);
    at(600_000);
    await as(MARK_VERB, () => s.markMoment('mark', 'a moment'));
    const reading = { source: 'chat' as const, count: 9, ratio: 3, top: null };
    at(660_000);
    expect(await as(LOGIC, () => s.markMoment('signal', null, reading))).toEqual({ ok: true, facts: null });
    at(900_000);
    const kept = await as(LOGIC, () => s.markMoment('signal', null, reading));
    expect(kept.ok && kept.facts?.kind).toBe('signal');
  });

  it('closes the log at offline; it reads back by path, and a new start replaces it', async () => {
    s.startStream(null);
    s.goLive();
    at(120_000);
    s.goOffline();
    await settle();
    expect(await as(MARK_VERB, () => s.markMoment('mark', null))).toEqual({ ok: false, reason: 'not-on-air' });
    const fresh = freshRodney();
    // ⭐ Nobody but the streamer reads it (D59): no one acting is refused.
    await expect(fresh.readBroadcastLog(true)).rejects.toThrow(/document-read-denied/);
    const answer = await asStreamer(fresh, () => fresh.readBroadcastLog(true));
    const read = answer.ok ? answer.log : null;
    expect(read?.isOpen()).toBe(false);
    expect(read?.getEndedAt()).toBe(T0 + 120_000);
    at(500_000);
    fresh.startStream(null);
    await settle();
    expect(await asStreamer(fresh, async () => { const a = await fresh.readBroadcastLog(true); return a.ok ? a.log.getStartedAt() : null; })).toBe(T0 + 500_000);
  });

  it('⛔ only `rodney mark`/`cut` and the stream\'s logic write the log; only the logic counts (D61)', () => {
    expect(() => s.markMoment('mark', null)).toThrow(SecurityError);
    expect(() => as(Object.create(RodneyApp.prototype) as object, () => s.markMoment('mark', null))).toThrow(SecurityError);
    expect(() => s.countForBroadcast('subs', 1)).toThrow(SecurityError);
    expect(() => as(MARK_VERB, () => s.countForBroadcast('subs', 1))).toThrow(SecurityError);
  });

  it('reads the open log back after a restart and keeps marking into it', async () => {
    s.startStream(null);
    await settle();
    const restored = freshRodney();
    restored.streamPhase = 'live';
    at(30_000);
    const answer = await asStreamer(restored, () => restored.markMoment('mark', 'after'));
    expect(answer.ok).toBe(true);
    const log = BroadcastLog.fromData(stored()!.data as Record<string, unknown>);
    expect(log.getEntries().map((e) => e.label)).toEqual(['Starting Soon', 'after']);
  });

  it("takes OBS's own stream start as the stream epoch", async () => {
    s.startStream(null);
    at(10_000);
    s.noteObs({ recording: true, recordMs: 0, streaming: true, streamMs: 50_000 });
    const answer = await as(MARK_VERB, () => s.markMoment('mark', null));
    expect(answer.ok && answer.facts?.at).toBe('0:00:50');
  });

  it('⭐ the opening chapter takes its recording time from the first report (D39); a mark keeps what it was told', async () => {
    s.startStream(null);
    at(2_000);
    const bare = await as(MARK_VERB, () => s.markMoment('mark', null));
    expect(bare.ok && bare.facts?.rec).toBeNull();
    at(5_000);
    // The recording started 3:25 before the report: 3:20 before the log opened.
    s.noteObs({ recording: true, recordMs: 205_000, streaming: true, streamMs: 270_000 });
    await settle();
    const entries = BroadcastLog.fromData(stored()!.data as Record<string, unknown>).getEntries();
    expect(entries[0]).toMatchObject({ kind: 'chapter', label: 'Starting Soon', rec: 200_000 });
    expect(entries[1]).toMatchObject({ kind: 'mark', rec: null });
  });

  it('⚠ a report that is not recording anchors nothing', async () => {
    s.startStream(null);
    at(5_000);
    s.noteObs({ recording: false, recordMs: null, streaming: true, streamMs: 270_000 });
    await settle();
    const entries = BroadcastLog.fromData(stored()!.data as Record<string, unknown>).getEntries();
    expect(entries[0]?.rec).toBeNull();
  });

  it('counts this broadcast in the show', () => {
    expect(s.show().tally).toBeUndefined();
    s.startStream(null);
    as(LOGIC, () => s.countForBroadcast('follows', 3));
    expect(s.show().tally).toEqual({ players: 0, follows: 3, subs: 0 });
  });

  it('reads the zone of the program, UTC with none', () => {
    expect(s.getBroadcastZone()).toBe('UTC');
  });
});
