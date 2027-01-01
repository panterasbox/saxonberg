/**
 * BroadcastMixin — the stream a person runs on their Rodney (broadcast-ready
 * D1, D3, D5, D10; broadcast W7): every legal and illegal transition, the
 * timers (only the outro moves the phase), the allowlisted projection, and
 * the change event the feed routes by player. The app is hosted on a person
 * whose client state, player id and filter it reads through `getHost()`.
 */

import "../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import RodneyApp from '../../../platform/idea/RodneyApp';
import { AetherHostMixin } from '../../augmentation/AetherHost';
import { StandbyReason } from '../StandbyReason';
import { HasInteractiveMixin } from '../../connection/HasInteractive';
import { ClientStateMixin } from '../../connection/ClientState';
import { SaxonbergClientMixin } from '../../connection/SaxonbergClient';
import { Idea } from '../../stuff/Idea';
import { Stuff } from '../../stuff/Stuff';
import { StuffApi } from '../../../api/stuff';
import { ShadowApi } from '../../../api/shadow';
import { EventApi } from '../../../api/event';
import { Events } from '../../events';
import { MixinApi } from '../../../api/mixin';
import EventRegistry from '../../../platform/idea/registry/EventRegistry';
import { makeStuff } from '../../security/__tests__/test-setup';
import type { StreamShowCore } from '@saxonberg/types';
import { SecurityError } from '../../security/errors';
import { ExecutionContextApi } from '../../../api/execution-context';
import { CourtLogic } from '../../../platform/idea/api/CourtLogic';
import { VoteLogic } from '../../../platform/idea/api/VoteLogic';
import { StreamApi } from '../../../api/stream';
import type { AlertDraft } from '../AlertPreset';
import { Refusal } from '../../errors';
import { DocumentApi } from '../../../api/document';
import { SourceTreeApi } from '../../../api/source-tree';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { StreamLogic } from '../../../platform/idea/api/StreamLogic';
import RodneyTickerController from '../../../platform/idea/cmd/stream/rodney/RodneyTickerController';
import RodneyAlertController from '../../../platform/idea/cmd/stream/rodney/RodneyAlertController';

/**
 * The gated mutators' real callers (broadcast D61): call as the stream's
 * logic, or as a Rodney verb — never as nobody.
 */
const LOGIC = Object.create(StreamLogic.prototype) as object;
const TICKER_VERB = Object.create(RodneyTickerController.prototype) as object;
const ALERT_VERB = Object.create(RodneyAlertController.prototype) as object;
function as<T>(caller: object, fn: () => T): T {
  return ExecutionContextApi.runRoot(caller, 'test', fn, { acting: { system: 'test' } });
}

/** The person whose line runs the Rodney under test. */
class TestPerson extends SaxonbergClientMixin(
  ClientStateMixin(HasInteractiveMixin(AetherHostMixin(Idea))),
) {
  static _mixinName = 'TestPerson';
  public override getPlayerId(): string {
    return 'p-test';
  }
}

const BATHROOM = StandbyReason.fromData('bathroom', {
  label: 'Bathroom break',
  copy: 'Back in a few.',
  defaultDurationMs: 300_000,
});
const PRIVACY = StandbyReason.fromData('privacy', {
  label: 'Privacy',
  copy: 'Back shortly.',
  privacy: true,
});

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

describe('BroadcastMixin', () => {
  let s: RodneyApp;
  let person: TestPerson;
  let shows: Array<{ playerId: string; show: StreamShowCore }>;

  beforeEach(async () => {
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    EventApi._clearAllForTesting();
    await makeRegistry();
    shows = [];
    EventApi.on<{ playerId: string; show: StreamShowCore }>(Events.StreamShowChanged, (p) => {
      shows.push(p);
    });
    person = makeStuff(() => new TestPerson());
    s = makeStuff(() => new RodneyApp());
    person.hostApp(s);
    vi.spyOn(person, 'pushClientStateUpdate').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  const flush = async () => {
    await Promise.resolve();
    await Promise.resolve();
  };

  it('is a broadcast host that starts offline and off the air — the app, never the person', () => {
    expect(MixinApi.isBroadcastHost(s)).toBe(true);
    expect(MixinApi.isBroadcastHost(person)).toBe(false);
    expect(s.getStreamPhase()).toBe('offline');
    expect(s.isOnAir()).toBe(false);
    expect(s.show().client).toBeNull();
  });

  it('walks a whole show and refuses the illegal moves by name', () => {
    expect(s.goLive()).toEqual({ ok: false, refusal: 'not-streaming' });
    expect(s.endStream()).toEqual({ ok: false, refusal: 'not-streaming' });

    expect(s.startStream(Date.now() + 120_000).ok).toBe(true);
    expect(s.getStreamPhase()).toBe('starting');
    expect(s.isOnAir()).toBe(true);

    expect(s.goLive().ok).toBe(true);
    expect(s.startStream(null)).toEqual({ ok: false, refusal: 'already-on-air' });

    expect(s.goStandby(BATHROOM, 300_000).ok).toBe(true);
    expect(s.getStreamPhase()).toBe('standby');
    expect(s.isOnAir()).toBe(false);

    expect(s.goLive().ok).toBe(true);
    expect(s.endStream().ok).toBe(true);
    expect(s.getStreamPhase()).toBe('ending');
    expect(s.isOnAir()).toBe(true);
    expect(s.goLive()).toEqual({ ok: false, refusal: 'ending' });
    expect(s.goStandby(BATHROOM, null)).toEqual({ ok: false, refusal: 'ending' });
    expect(s.endStream()).toEqual({ ok: false, refusal: 'ending' });

    expect(s.goOffline().ok).toBe(true);
    expect(s.getStreamPhase()).toBe('offline');
  });

  it('keeps the shipped `rodney away 15m` working with no stream started', () => {
    expect(s.goStandby(BATHROOM, 15 * 60_000).ok).toBe(true);
    expect(s.show().awayUntil).toBeGreaterThan(Date.now());
    expect(s.goLive().ok).toBe(true);
  });

  it('gives a privacy reason no countdown', () => {
    s.goStandby(PRIVACY, 600_000);
    const show = s.show();
    expect(show.reason?.privacy).toBe(true);
    expect(show.awayUntil).toBeNull();
  });

  it('changes nothing when an Away countdown runs out (fail closed)', () => {
    vi.useFakeTimers();
    s.startStream(null);
    s.goStandby(BATHROOM, 1_000);
    vi.advanceTimersByTime(60_000);
    expect(s.getStreamPhase()).toBe('standby');
  });

  it('goes offline when the outro finishes', () => {
    vi.useFakeTimers();
    s.startStream(null);
    s.endStream();
    const endsAt = s.show().endsAt!;
    expect(endsAt).toBeGreaterThan(Date.now());
    vi.advanceTimersByTime(endsAt - Date.now() + 10);
    expect(s.getStreamPhase()).toBe('offline');
  });

  it('re-arms an outro after a restore, and goes offline at once when it is overdue', () => {
    vi.useFakeTimers();
    // A restored record with the deadline still ahead…
    s.streamPhase = 'ending';
    s.streamEndsAt = Date.now() + 5_000;
    s.onRestored();
    expect(s.getStreamPhase()).toBe('ending');
    vi.advanceTimersByTime(5_010);
    expect(s.getStreamPhase()).toBe('offline');
    // …and one whose deadline passed while the world was down.
    s.streamPhase = 'ending';
    s.streamEndsAt = Date.now() - 1;
    s.onRestored();
    expect(s.getStreamPhase()).toBe('offline');
  });

  it('re-arms nothing for a standby — the overlay finds it as it was', () => {
    s.streamPhase = 'standby';
    s.streamReason = PRIVACY.toView();
    s.onRestored();
    expect(s.getStreamPhase()).toBe('standby');
    expect(s.show().reason?.key).toBe('privacy');
  });

  it('steps the agenda and refuses past its end', () => {
    expect(s.advanceStreamAgenda()).toEqual({ ok: false, refusal: 'no-agenda' });
    s.planAgenda(['glass', ' paper ', '', 'Q&A']);
    expect(s.show().agenda.map((a) => a.title)).toEqual(['glass', 'paper', 'Q&A']);
    expect(s.show().current).toBe(0);
    s.advanceStreamAgenda();
    expect(s.show().agenda[0]!.done).toBe(true);
    expect(s.show().current).toBe(1);
    s.advanceStreamAgenda();
    s.advanceStreamAgenda();
    expect(s.show().current).toBe(-1);
    expect(s.advanceStreamAgenda()).toEqual({ ok: false, refusal: 'agenda-done' });
  });

  it('carries the verb of the last command — never its arguments — while a stream is up', () => {
    s.onPersonActed('smelt');
    expect(s.show().client).toBeNull(); // offline: nothing recorded
    s.startStream(null);
    s.onPersonActed('Smelt');
    expect(s.show().client?.lastVerb).toBe('smelt');
  });

  it('re-emits when a show-relevant client fact moves, and only while streaming', async () => {
    // The person's `setClientState` tells their Rodney (Avatar's override, D53).
    const fact = (key: string, value: unknown) => {
      person.setClientState(key, value);
      s.onClientFact(key);
    };
    fact('stream.foreground', 'other-tab');
    await flush();
    expect(shows).toHaveLength(0);
    s.startStream(null);
    await flush();
    const before = shows.length;
    fact('stream.foreground', 'other-app');
    await flush();
    expect(shows.length).toBe(before + 1);
    expect(shows.at(-1)!.show.client?.foreground).toBe('other-app');
    expect(() => person.setClientState('stream.foreground', 'my-desktop')).toThrow();
  });

  it('emits the show with its player on every transition', async () => {
    s.startStream(null);
    s.goLive();
    await flush();
    expect(shows.map((e) => e.show.phase)).toEqual(['starting', 'live']);
    expect(shows.every((e) => e.playerId === 'p-test')).toBe(true);
  });

  it('⭐ re-publishes the show for its overlay facts only when the court or the votes ask (P17)', async () => {
    expect(() => s.republishShow()).toThrow(SecurityError);
    for (const logic of [makeStuff(() => new CourtLogic()), makeStuff(() => new VoteLogic())] as Stuff[]) {
      await ExecutionContextApi.runRoot(logic, 'test', async () => s.republishShow(), { acting: { system: 'test' } });
    }
    await flush();
    expect(shows.filter((p) => (p as { factsMoved?: boolean }).factsMoved === true)).toHaveLength(2);
  });

  it('⛔ the alert, crawl and ticker mutators admit only their real callers — nobody reaches `playAlert` around its gate (D61)', () => {
    const draft: AlertDraft = { kind: 'sub', linked: true, rehearsal: false, vars: { name: 'Forged' } };
    const stranger = makeStuff(() => new VoteLogic()) as object;
    expect(() => s.raiseAlert(draft)).toThrow(SecurityError);
    expect(() => as(stranger, () => s.raiseAlert(draft))).toThrow(SecurityError);
    expect(() => as(TICKER_VERB, () => s.raiseAlert(draft))).toThrow(SecurityError);
    expect(() => s.holdAlerts(true)).toThrow(SecurityError);
    expect(() => as(LOGIC, () => s.holdAlerts(true))).toThrow(SecurityError);
    expect(() => s.steerTicker('clear')).toThrow(SecurityError);
    expect(() => as(ALERT_VERB, () => s.steerTicker('clear'))).toThrow(SecurityError);
    expect(() => s.offerCrawlLine({ key: 'x', source: 'arrivals', text: 'x' }, 0)).toThrow(SecurityError);
    expect(() => s.offerCrawlFollow({ key: 'x', name: 'x' }, 0)).toThrow(SecurityError);
    expect(() => as(stranger, () => s.forgetTokens())).toThrow(SecurityError);
    expect(as(ALERT_VERB, () => s.raiseAlert({ ...draft, rehearsal: true }))).toBeUndefined();
  });

  it('projects an allowlist — exactly the declared keys', () => {
    s.startStream(null);
    expect(Object.keys(s.show()).sort()).toEqual(
      // `tally` is the record's (Rodney composes both mixins): the open log's counts.
      ['agenda', 'awayUntil', 'client', 'current', 'endsAt', 'phase', 'reason', 'rotation', 'startsAt', 'tally', 'topic'].sort(),
    );
    expect(Object.keys(s.show().client!).sort()).toEqual(['foreground', 'lastVerb', 'layout', 'mode']);
  });

  it('pushes the controls card its state, extras included, but keeps extras off the feed', async () => {
    s.loadControls({ reasons: [{ key: 'bathroom' }] });
    s.startStream(null);
    await flush();
    const state = person.getClientState<Record<string, unknown>>('stream.state');
    expect(state.phase).toBe('starting');
    expect(state.reasons).toEqual([{ key: 'bathroom' }]);
    expect(shows.at(-1)!.show).not.toHaveProperty('reasons');
  });

  it('steers the rotation', () => {
    expect(s.steerRotation('pin', null)).toEqual({ ok: false, refusal: 'unknown-panel' });
    s.steerRotation('pin', 'money');
    s.steerRotation('skip', 'wiki');
    expect(s.show().rotation).toEqual({ pinned: 'money', skip: ['wiki'] });
    s.steerRotation('clear', null);
    expect(s.show().rotation).toEqual({ pinned: null, skip: [] });
  });

  describe('the ticker and the crawl (broadcast D6, D20)', () => {
    const DOOR = 'panterasbox.com — sign in and you arrive in the lounge';
    const gather = (standing: Array<{ key: string; source: 'people' | 'work'; text: string }> = []) => ({
      standing,
      door: DOOR,
      wordFollows: (names: string[]) => names.join(' and '),
    });

    it('⭐ own and preset lines lead every pass on air; the door closes it', () => {
      s.startStream(null);
      expect(as(TICKER_VERB, () => s.steerTicker('put', { text: '  Free pizza  ' }))).toEqual({ onAir: true, cleared: 0 });
      as(TICKER_VERB, () => s.steerTicker('put', { text: 'Back in a few', preset: 'brb' }));
      const t0 = Date.now();
      const people = { key: 'people', source: 'people' as const, text: '7 people' };
      expect(s.passCrawl(gather([people]), t0)).toEqual([
        { source: 'own', text: 'Free pizza' },
        { source: 'preset', text: 'Back in a few' },
        { source: 'people', text: '7 people' },
        { source: 'door', text: DOOR },
      ]);
      // The people line sits out the window; the own lines and the door ride on.
      expect(s.passCrawl(gather([people]), t0 + 1_000).map((l) => l.source)).toEqual(['own', 'preset', 'door']);
    });

    it('⚠ a typed line is asked of the filter; a preset\'s authored words are not (D40)', () => {
      // A new account's link rule refuses any line carrying a URL.
      const asked: string[] = [];
      vi.spyOn(MixinApi, 'isCitizen').mockReturnValue(true);
      Object.defineProperty(person, 'expressionRefusal', {
        configurable: true,
        value: (e: { text: string }) => {
          asked.push(e.text);
          return /\.com/.test(e.text) ? new Refusal('automod-new-account-link') : null;
        },
      });
      s.startStream(null);
      expect(() => as(TICKER_VERB, () => s.steerTicker('put', { text: 'come to panterasbox.com' }))).toThrow(Refusal);
      expect(as(TICKER_VERB, () => s.steerTicker('put', { text: 'Back in a few — panterasbox.com', preset: 'brb' }))).toEqual({ onAir: true, cleared: 0 });
      expect(asked).toEqual(['come to panterasbox.com']);
      expect(s.getTickerLines()).toEqual([{ text: 'Back in a few — panterasbox.com', preset: 'brb' }]);
      vi.restoreAllMocks();
    });

    it('a line put off air waits for the next broadcast, and survives an off from offline', () => {
      expect(as(TICKER_VERB, () => s.steerTicker('put', { text: 'Free pizza' })).onAir).toBe(false);
      expect(s.passCrawl(gather(), Date.now()).map((l) => l.source)).toEqual(['door']);
      s.goOffline();
      expect(s.getTickerLines()).toEqual([{ text: 'Free pizza' }]);
      s.startStream(null);
      expect(s.passCrawl(gather(), Date.now()).map((l) => l.text)).toEqual(['Free pizza', DOOR]);
    });

    it('the broadcast ending takes the own lines off; a clear counts what it took', () => {
      s.startStream(null);
      as(TICKER_VERB, () => s.steerTicker('put', { text: 'a' }));
      as(TICKER_VERB, () => s.steerTicker('put', { text: 'b' }));
      expect(as(TICKER_VERB, () => s.steerTicker('clear'))).toEqual({ onAir: true, cleared: 2 });
      expect(as(TICKER_VERB, () => s.steerTicker('clear')).cleared).toBe(0);
      as(TICKER_VERB, () => s.steerTicker('put', { text: 'c' }));
      s.goOffline();
      expect(s.getTickerLines()).toEqual([]);
    });

    it('an event line offered shows once, and waits (unaged) until a pass takes it', () => {
      s.startStream(null);
      const t0 = Date.now();
      as(LOGIC, () => s.offerCrawlLine({ key: 'arrival:p1', source: 'arrivals', text: 'Welcome, Iffy!' }, t0));
      expect(s.crawlWaiting(t0).events).toEqual([{ source: 'arrivals', text: 'Welcome, Iffy!' }]);
      expect(s.passCrawl(gather(), t0).map((l) => l.text)).toEqual(['Welcome, Iffy!', DOOR]);
      expect(s.passCrawl(gather(), t0 + 1).map((l) => l.text)).toEqual([DOOR]);
      expect(s.crawlWaiting(t0 + 1).events).toEqual([]);
    });
  });

  describe('alerts — the whole release path, nothing mocked between the body and the event (D41)', () => {
    it('⭐ a raised alert leaves as `Events.StreamAlert` for its own streamer, worded from its preset', async () => {
      // The `sub` row as the platform pack ships it.
      const row = SourceTreeApi.parseYaml(
        readFileSync(fileURLToPath(new URL('../../../../../../content/platform/documents/alert-presets/sub.alert-preset.yaml', import.meta.url)), 'utf8'),
      ) as Record<string, unknown>;
      vi.spyOn(DocumentApi, 'read').mockImplementation(async (path: string) =>
        (path === '/platform/alert-presets/sub' ? { getKind: () => 'alert-preset', getData: () => row } : null) as never,
      );
      const heard: Array<{ playerId: string; alert: { alert: string; words: string; linked: boolean } }> = [];
      EventApi.on<{ playerId: string; alert: { alert: string; words: string; linked: boolean } }>(Events.StreamAlert, (p) => {
        heard.push(p);
      });
      as(LOGIC, () => s.raiseAlert({ kind: 'sub', linked: false, rehearsal: false, vars: { name: 'blueheron_tv', platform: 'Twitch' } }));
      for (let i = 0; i < 50 && heard.length === 0; i++) await new Promise((r) => setImmediate(r));
      expect(heard).toHaveLength(1);
      expect(heard[0]).toMatchObject({
        playerId: 'p-test',
        alert: {
          alert: 'sub',
          linked: false,
          words: "blueheron_tv is entered among the show's subscribers. Link your Twitch at panterasbox.com and the realm will know your name.",
        },
      });
      vi.restoreAllMocks();
    });
  });

  describe('alerts — the hold and the burst (broadcast D9)', () => {
    let played: Array<{ playerId: string; kind: string; name: string; count: number }>;
    const draft = (kind: AlertDraft['kind'], name: string, count?: number): AlertDraft => ({
      kind, linked: true, rehearsal: false, vars: { name }, ...(count !== undefined ? { count } : {}),
    });
    const settle = async () => {
      for (let i = 0; i < 20; i++) await Promise.resolve();
    };

    beforeEach(() => {
      played = [];
      vi.spyOn(StreamApi, 'playAlert').mockImplementation(async (playerId, d, count) => {
        played.push({ playerId, kind: d.kind, name: d.vars.name, count });
      });
    });

    it('plays an alert at once, for its own streamer, in the order raised', async () => {
      as(LOGIC, () => s.raiseAlert(draft('sub', 'BlueHeron')));
      as(LOGIC, () => s.raiseAlert(draft('raid', 'somechannel', 42)));
      await settle();
      expect(played).toEqual([
        { playerId: 'p-test', kind: 'sub', name: 'BlueHeron', count: 1 },
        { playerId: 'p-test', kind: 'raid', name: 'somechannel', count: 1 },
      ]);
    });

    it('⭐ held alerts queue (0 waiting, then 1) and play on resume, which counts them', async () => {
      expect(as(ALERT_VERB, () => s.holdAlerts(true))).toBe(0);
      expect(s.areAlertsHeld()).toBe(true);
      as(LOGIC, () => s.raiseAlert(draft('sub', 'BlueHeron')));
      await settle();
      expect(played).toEqual([]);
      expect(as(ALERT_VERB, () => s.holdAlerts(true))).toBe(1);
      expect(as(ALERT_VERB, () => s.holdAlerts(false))).toBe(1);
      await settle();
      expect(played.map((p) => p.name)).toEqual(['BlueHeron']);
      expect(s.areAlertsHeld()).toBe(false);
    });

    it('the broadcast going off ends the hold and drops what waited', async () => {
      s.startStream(null);
      as(ALERT_VERB, () => s.holdAlerts(true));
      as(LOGIC, () => s.raiseAlert(draft('sub', 'BlueHeron')));
      s.goOffline();
      expect(s.areAlertsHeld()).toBe(false);
      expect(as(ALERT_VERB, () => s.holdAlerts(false))).toBe(0);
      await settle();
      expect(played).toEqual([]);
    });

    it('⭐ gifts from one gifter inside the burst leave as ONE alert with their count, on the schedule', async () => {
      vi.useFakeTimers({ toFake: ['Date', 'setTimeout', 'clearTimeout'] });
      as(LOGIC, () => s.raiseAlert(draft('gift', 'BlueHeron', 1), 'gift:twitch:1'));
      as(LOGIC, () => s.raiseAlert(draft('gift', 'BlueHeron', 1), 'gift:twitch:1'));
      as(LOGIC, () => s.raiseAlert(draft('raid', 'somechannel', 42)));
      await settle();
      // The raid waits behind the open burst: the overlay hears them in order.
      expect(played).toEqual([]);
      vi.advanceTimersByTime(10_000);
      await settle();
      expect(played.map((p) => [p.kind, p.count])).toEqual([['gift', 2], ['raid', 1]]);
    });
  });
});
