/**
 * ⭐ A nap — `sleep --for` (one-clock W5, D3): a person's sleep of a chosen
 * length is a bout, and the shipped machinery ends it.
 *
 * - the body wakes itself at the end — the alarm's own callback — and the
 *   sleeper reads the two rows, one line each, never the bare lines;
 * - shaken awake early, the bout is gone: a later bare `sleep` does not
 *   end at once;
 * - the deadline survives capture and materialize, and is armed again;
 * - a deadline already past wakes the sleeper at the body's first read;
 * - sleep pressure is higher after than before (the shipped refill rate);
 * - `--for` standing is refused, exactly as bare `sleep` is (G3);
 * - an NPC's bout is unchanged: the kind's length, and no nap line.
 *
 * Scale-free: every span is game time on a pinned world clock.
 */

import '../../../../test-bootstrap';
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { Creature } from '../../creature/Creature';
import { NPC } from '../../npc/NPC';
import Species from '../../species/Species';
import Fauna from '../../species/Fauna';
import Condition from '../../../platform/idea/Condition';
import ReasonCatalogue from '../../../platform/idea/catalogue/ReasonCatalogue';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import WorldClockRegistry from '../../../platform/idea/registry/WorldClockRegistry';
import { SLEEP_RESERVE_KEY } from '../../reserve/Reserved';
import { PersistableMixin } from '../../persistence/Persistable';
import { Document } from '../../persistence/Document';
import { SensorMixin } from '../../message/Sensor';
import { NamedMixin } from '../../description/Named';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { CommandApi } from '../../../api/command';
import { MessageApi } from '../../../api/message';
import { Mml } from '../../../api/mml';
import { ParcelApi } from '../../../api/parcel';
import { PersistableApi } from '../../../api/persistable';
import { WorldClockApi } from '../../../api/worldclock';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { Quantity } from '../../quantity';
import { TemplatePaths } from '../../paths';
import { Postures } from '../../slot/Postured';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { standShippedConditions } from '../../vitals/__tests__/conditions';
import type { MessageFrame } from '@saxonberg/types';

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;

/** A person's body: its sleep is chosen (as `Character` answers), and it has senses. */
class Sleeper extends SensorMixin(NamedMixin(Creature)) {
  public override sleepsOfItself(): boolean {
    return false;
  }
  protected override handleMessage(_f: MessageFrame): void {}
}

/** The same body, kept on the line across a restart. */
class KeptSleeper extends PersistableMixin(Sleeper) {}

/** A shipped reason row, worded as the game words it. */
function wordRow(code: string, facts: Readonly<Record<string, unknown>>): { line: Mml; topic: string } | null {
  const file = fileURLToPath(new URL(`../../../../../../content/platform/content/reasons/sleep/${code}.yaml`, import.meta.url));
  const data = parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>;
  const row = makeStuff(() => new ReasonCatalogue()).parse(data, `/platform/reasons/sleep/${code}`);
  expect(row.mismatch(facts)).toBeNull();
  return { line: row.say(facts), topic: row.getTopic() };
}

let seq = 0;
let snapshots: Record<string, unknown>[];

describe('a nap — `sleep --for` (one-clock W5)', () => {
  let now: number;
  let toSelf: string[];
  let toPeers: string[];
  let alarms: { atS: number; fire: () => void }[];

  beforeEach(async () => {
    await standShippedConditions();
    installV1QuantityMarshallers();
    if (!StuffApi.findByTemplatePath(TemplatePaths.dormancyAsleep)) {
      const c = makeStuff(() => new Condition());
      c.setSignature([{ kind: 'sleep' }] as never);
      stampTemplatePathForTest(c, TemplatePaths.dormancyAsleep);
    }
    makeStuffAtPath(() => new WorldClockRegistry(), '/platform/idea/registry/WorldClockRegistry');
    // Mid-morning: a person is awake by its kind's rule, and naps by choice.
    now = Math.ceil(WorldClockApi.getNow().rawValue() / DAY) * DAY + DAY + 10 * HOUR;
    vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => Quantity.of(now, 's'));
    vi.spyOn(AppApi, 'setting').mockImplementation(() => '');
    toSelf = [];
    toPeers = [];
    const chain = {
      topic: () => chain,
      meta: () => chain,
      toSelf: (m: unknown) => (toSelf.push(Mml.flatten(String(m))), chain),
      toPeers: (m: unknown) => (toPeers.push(Mml.flatten(String(m))), chain),
      send: () => undefined,
    };
    vi.spyOn(MessageApi, 'scene').mockReturnValue(chain as never);
    vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => wordRow(code, facts));
    // The alarm on the game clock: a world with an event bus holds it; the
    // test keeps the callback and fires it when its moment comes.
    alarms = [];
    const findAll = StuffApi.findAllByTemplatePath.bind(StuffApi);
    vi.spyOn(StuffApi, 'findAllByTemplatePath').mockImplementation(((path: string) =>
      path === '/platform/idea/registry/EventRegistry' ? [{}] : findAll(path)) as never);
    vi.spyOn(WorldClockApi, 'at').mockImplementation(((when: Quantity<'s'>, fire: () => void) => {
      const alarm = { atS: when.rawValue(), fire };
      alarms.push(alarm);
      return { cancel: () => alarms.splice(alarms.indexOf(alarm) >>> 0, 1) };
    }) as never);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  function species(): Species {
    const s = makeStuff(() => new Fauna());
    s.setCircadianBand('diurnal');
    s.setSleepNeed(8);
    s.setSleepBout(8);
    s.setSleepDepth('deep');
    stampTemplatePathForTest(s, `/stuff/idea/species/test/nap-${seq++}`);
    return s;
  }

  function lying<T extends Creature>(body: T): T {
    body.setSpecies(species());
    body.setLifecycleState('alive');
    body.reconcileSleep();
    body.setPosture(Postures.Lie);
    return body;
  }

  const person = (): Sleeper => lying(makeStuff(() => new Sleeper()));
  const level = (c: Creature): number => {
    const r = c.reserves[SLEEP_RESERVE_KEY]!;
    return (r.currentValue / r.capacityValue) * 100;
  };
  const setLevel = (c: Creature, pct: number): void => c.adjustReserve(SLEEP_RESERVE_KEY, Quantity.of(pct - level(c), '%'));
  /** What the sleeper read of its sleep (a bare test body also sweats). */
  const told = (): string[] => toSelf.filter((l) => /^You (wake|fall|lie)/.test(l));
  /** Let the fired-and-caught row land. */
  const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 0));

  it('wakes on its own at the end: the alarm fires, and the sleeper reads the nap row', async () => {
    const c = person();
    const start = now;
    expect(c.fallAsleep(20 * MINUTE)).toEqual({ ok: true });
    expect(c.getConsciousness()).toBe('asleep');
    expect(c.sleepNextAtS).toBe(start + 20 * MINUTE);
    // The body tells only the room: the nap's own row is the verb's.
    expect(told()).toEqual([]);
    expect(toPeers).toHaveLength(1);
    // Before the end it sleeps on.
    now = start + 19 * MINUTE;
    c.reconcileSleep();
    expect(c.isSleeping()).toBe(true);
    // The alarm, armed for the end, wakes it.
    const alarm = alarms.find((a) => a.atS === start + 20 * MINUTE);
    expect(alarm).toBeDefined();
    now = start + 20 * MINUTE;
    alarm!.fire();
    expect(c.getConsciousness()).toBe('conscious');
    expect(c.sleepNextAtS).toBe(0);
    expect(c.sleepBoutS).toBe(0);
    await settle();
    expect(told()).toEqual(['You wake after twenty minutes, a little less tired.']);
    expect(toPeers.at(-1)).toMatch(/wakes\.$/);
  });

  it('the nap row says the length in words, the same line for every length (G6)', () => {
    expect(Mml.flatten(String(wordRow('nap-begins', { span: 'twenty minutes' })!.line))).toBe(
      'You lie down and close your eyes for twenty minutes.',
    );
    expect(Mml.flatten(String(wordRow('nap-ends', { span: 'an hour and a half' })!.line))).toBe(
      'You wake after an hour and a half, a little less tired.',
    );
  });

  it('shaken awake early, the bout is gone: a later bare `sleep` does not end at once', () => {
    const c = person();
    const start = now;
    c.fallAsleep(20 * MINUTE);
    now = start + 5 * MINUTE;
    expect(c.wake('self').ok).toBe(true);
    expect(c.sleepNextAtS).toBe(0);
    expect(c.sleepBoutS).toBe(0);
    expect(alarms).toEqual([]);
    // Asleep again, bare — past where the nap would have ended.
    expect(c.fallAsleep().ok).toBe(true);
    expect(told()).toEqual(['You wake.', 'You fall asleep.']);
    now = start + 3 * HOUR;
    c.reconcileSleep();
    expect(c.isSleeping()).toBe(true);
    expect(c.sleepNextAtS).toBe(0);
  });

  it('a deadline already past wakes the sleeper at the body’s first read', async () => {
    const c = person();
    const start = now;
    c.fallAsleep(45 * MINUTE);
    // Nothing fired (a restart, a held body): the next read is the wake.
    alarms.length = 0;
    now = start + 2 * HOUR;
    c.sleepLevelPct();
    expect(c.isSleeping()).toBe(false);
    await settle();
    expect(told()).toEqual(['You wake after forty-five minutes, a little less tired.']);
  });

  it('sleep pressure is higher after the nap than before', () => {
    const c = person();
    setLevel(c, 40);
    const before = level(c);
    const start = now;
    c.fallAsleep(90 * MINUTE);
    now = start + 90 * MINUTE;
    c.reconcileSleep();
    expect(c.isSleeping()).toBe(false);
    expect(level(c)).toBeGreaterThan(before);
  });

  it('`--for` standing is refused, exactly as bare `sleep` is (G3)', () => {
    const c = person();
    c.setPosture(Postures.Stand);
    expect(c.fallAsleep(20 * MINUTE)).toMatchObject({ ok: false, reason: 'sleep-standing' });
    expect(c.fallAsleep()).toMatchObject({ ok: false, reason: 'sleep-standing' });
    expect(c.sleepNextAtS).toBe(0);
    expect(c.sleepBoutS).toBe(0);
    expect(alarms).toEqual([]);
  });

  it('an NPC’s bout is unchanged: the kind’s length, and it wakes with no nap line', async () => {
    const p = lying(makeStuffAtPath(() => new NPC(), `/test/nap/agent/hand-${seq++}`) as NPC);
    const start = now;
    expect(p.fallAsleep().ok).toBe(true);
    p.beginBout();
    expect(p.sleepNextAtS).toBe(start + 8 * HOUR);
    expect(p.sleepBoutS).toBe(0);
    now = start + 8 * HOUR;
    p.reconcileSleep();
    expect(p.isSleeping()).toBe(false);
    await settle();
    expect(vi.mocked(CommandApi.wordReason)).not.toHaveBeenCalled();
  });

  it('⭐ how long it slept in the last day: every stretch of it, and nothing older than a day', () => {
    const c = person();
    expect(c.sleptLastDayS()).toBe(0);
    const pass = (hours: number, asleep: boolean): void => {
      if (asleep) c.fallAsleep();
      now += hours * HOUR;
      c.reconcileSleep();
      if (asleep) c.wake('self');
    };
    pass(6, true);
    expect(c.sleptLastDayS()).toBe(6 * HOUR);
    pass(4, false);
    pass(2, true);
    expect(c.sleptLastDayS()).toBe(8 * HOUR);
    pass(14, false); // the first two hours of the six are over a day old
    expect(c.sleptLastDayS()).toBe(6 * HOUR);
    pass(24, false);
    expect(c.sleptLastDayS()).toBe(0);
    expect(c.sleepRuns).toEqual([{ asleep: false, lengthS: DAY }]);
  });

  it('⭐ how short of sleep it is: hours in a good bed, against a rested body at that hour', () => {
    const c = person();
    setLevel(c, 100);
    expect(c.sleepShortS(), 'fuller than it need be is short of nothing').toBe(0);
    setLevel(c, 0);
    const all = c.sleepShortS() / HOUR;
    setLevel(c, 12.5);
    // An hour's sleep gives an eighth of it.
    expect(all - c.sleepShortS() / HOUR).toBeCloseTo(1, 6);
    expect(all).toBeGreaterThan(5);
    expect(all).toBeLessThanOrEqual(8);
  });

  it('⭐ who keeps their hours is short of nothing all round the clock; a night awake is a night short', () => {
    const c = person();
    c.wake('self');
    const day = Math.floor(now / DAY) * DAY + DAY;
    now = day + 6 * HOUR;
    c.reconcileSleep();
    setLevel(c, 100);
    for (let h = 7; h <= 22; h++) {
      now = day + h * HOUR;
      expect(Math.round(c.sleepShortS() / HOUR), `at ${h}:00`).toBe(0);
    }
    now = day + 30 * HOUR; // and up until six
    expect(Math.round(c.sleepShortS() / HOUR)).toBe(8);
  });

  describe('across a restart', () => {
    beforeEach(() => {
      snapshots = [];
      const find = vi.fn(async (col: string, q: Record<string, unknown>) =>
        col === 'holder_snapshots' ? snapshots.filter((d) => Object.entries(q).every(([k, v]) => d[k] === v)) : [],
      );
      const save = vi.fn(async (col: string, doc: Record<string, unknown>) => {
        if (col !== 'holder_snapshots') return 'id';
        const i = snapshots.findIndex((d) => d.scope === doc.scope && d.owner === doc.owner);
        if (i >= 0) snapshots[i] = { ...doc, _id: snapshots[i]!._id };
        else snapshots.push({ ...doc, _id: String(snapshots.length + 1) });
        return 'id';
      });
      vi.spyOn(PersistenceManager, 'get').mockReturnValue(
        withSaveMany({ isConnected: () => true, save, find, findById: vi.fn(), delete: vi.fn() }) as unknown as PersistenceManager,
      );
      vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'group', path: '/test/groups/test' });
      makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
      Document.setMarshallerResolver(
        () => undefined,
        async () => undefined,
      );
    });

    it('the deadline survives capture and materialize, and is armed again', async () => {
      const at = `/test/nap/agent/kept-${seq++}`;
      const kind = species();
      const first = makeStuffAtPath(() => new KeptSleeper(), at);
      first.setSpecies(kind);
      first.setLifecycleState('alive');
      first.reconcileSleep();
      first.setPosture(Postures.Lie);
      const start = now;
      first.fallAsleep(20 * MINUTE);
      await PersistableApi.capture(first);
      StuffApi.unregister(first);
      alarms.length = 0;

      now = start + 10 * MINUTE;
      const again = makeStuffAtPath(() => new KeptSleeper(), at);
      again.setSpecies(kind);
      await PersistableApi.materialize(again);
      expect(again.sleepNextAtS).toBe(start + 20 * MINUTE);
      expect(again.sleepBoutS).toBe(20 * MINUTE);
      expect(again.isSleeping()).toBe(true);
      const alarm = alarms.find((a) => a.atS === start + 20 * MINUTE);
      expect(alarm).toBeDefined();

      now = start + 20 * MINUTE;
      alarm!.fire();
      expect(again.isSleeping()).toBe(false);
      await settle();
      expect(told()).toEqual(['You wake after twenty minutes, a little less tired.']);
    });
  });
});
