/**
 * What a watch reads of the body it is on: its wearer's figures to its wearer,
 * nothing in the hand, on somebody else or dead, and a pulse by touch.
 */

import '../../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BodyReading from '../BodyReading';
import Smartwatch from '../../../thing/Smartwatch';
import { withRow } from './row';
import { driveAnalyze, driveMeasure } from './drive';
import { Character } from '../../../../lib/character/Character';
import { CommandGiverMixin } from '../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../lib/message/Sensor';
import Fauna from '../../../../lib/species/Fauna';
import Species from '../../../../lib/species/Species';
import BodyPlan from '../../species/BodyPlan';
import Place from '../../../../lib/stuff/Place';
import { CommandDefinition } from '../../../../lib/command/CommandDefinition';
import { Quantity } from '../../../../lib/quantity';
import { setFlatParts } from '../../../../lib/species/__tests__/flat-body';
import { installV1QuantityMarshallers } from '../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../../../lib/security/__tests__/test-setup';
import { ContainmentApi } from '../../../../api/containment';
import { StuffApi } from '../../../../api/stuff';
import { WorldClockApi } from '../../../../api/worldclock';
import { CommandApi, type CommandContext } from '../../../../api/command';
import WorldClockRegistry from '../../registry/WorldClockRegistry';
import { EquanimityMixin } from '../../../../lib/mind/Equanimity';
import { TemplatePaths } from '../../../../lib/paths';

class Person extends SensorMixin(CommandGiverMixin(EquanimityMixin(Character))) {
  public heard: string[] = [];
  protected override handleMessage(m: { body?: unknown }): void {
    this.heard.push(String(m.body ?? '').replace(/<[^>]+>/g, ''));
  }
}

let nowS = 0;
let n = 0;
let place: Place;
let people: Fauna;

beforeEach(() => {
  installV1QuantityMarshallers();
  WorldClockApi._resetForTesting();
  if (!StuffApi.findByTemplatePath(TemplatePaths.worldClockRegistry)) {
    makeStuffAtPath(() => new WorldClockRegistry(), TemplatePaths.worldClockRegistry);
  }
  nowS = 40 * 86_400 + 50_400;
  WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(nowS) * 1000);
  const plan = makeStuff(() => new BodyPlan());
  plan.setName('wristed');
  plan.setSlots([
    { name: 'wrist:left', accepts: 'WearableMixin', capacity: 3 },
    { name: 'wrist:right', accepts: 'WearableMixin', capacity: 3 },
    { name: 'hand:left', accepts: 'WieldableMixin', bodyPart: 'body.hand' },
  ]);
  setFlatParts(plan, [
    { key: 'body.torso', parent: null, tissues: [{ tissuePath: '/nature/idea/material/tissue/flesh', share: 0.5 }] },
    { key: 'body.hand', parent: 'body.torso', tissues: [], serves: ['manipulation'] },
  ]);
  stampTemplatePathForTest(plan, '/nature/idea/species/BodyPlan/wristed');
  people = makeStuff(() => new Fauna());
  people.setBodyPlan(plan);
  stampTemplatePathForTest(people, `/nature/idea/species/test/wristed-${++n}`);
  place = makeStuff(() => new Place());
});
afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

function person(name: string, species: Species = people): Person {
  const p = makeStuff(() => new Person());
  p.setSpecies(species);
  p.setLifecycleState('alive');
  p.setShortDescription(name);
  stampTemplatePathForTest(p, `/test/agent/${name}-${++n}`);
  ContainmentApi.move(p, place);
  vi.spyOn(p, 'competenceBandFor').mockResolvedValue('untrained');
  return p;
}
function smartwatch(): Smartwatch {
  const w = makeStuff(() => new Smartwatch());
  w.setShortDescription('smartwatch');
  w.setLongDescription('Dark glass.');
  w.setSlotClaim('/nature/idea/species/BodyPlan/wristed', ['wrist:left']);
  w.setCapabilities(['vitals']);
  w.setCapacityWh(1.2);
  w.standbyW = 0.02;
  return w;
}
function context(giver: Person): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: place as never,
    commandText: 'measure',
    executionId: 't',
    commandId: 'c',
    verb: 'measure',
    command: CommandDefinition.fromYaml('verbs: [measure]\ncontroller: NoopController\ndescription: stub\n', '<test>'),
  });
}
/** What `giver` reads of it, and why not. */
async function read(
  rung: 'measure' | 'analyze',
  channel: string,
  giver: Person,
  opts: { of?: Person; named?: string; with?: Smartwatch[] } = {},
): Promise<{ said: string; refused: string | null }> {
  const ctx = context(giver);
  giver.heard = [];
  const subject = opts.of !== undefined ? { stuff: opts.of, raw: 'them' } : opts.named !== undefined ? { stuff: null, raw: opts.named } : undefined;
  await (rung === 'measure' ? driveMeasure : driveAnalyze)(withRow(makeStuff(() => new BodyReading()), channel), ctx, {
    ...(subject ? { subject: subject as never } : {}),
    tools: opts.with ?? [],
  });
  return { said: giver.heard.join(' | '), refused: ctx.getRefusal()?.reason ?? null };
}

describe('a smartwatch', () => {
  it('⭐ reads its wearer to its wearer', async () => {
    const me = person('ada');
    const w = smartwatch();
    me.seatInSlots(w, ['wrist:left']);
    vi.spyOn(me, 'pulse').mockReturnValue(111.6);
    vi.spyOn(me, 'equanimityLevelPct').mockReturnValue(60.9);
    vi.spyOn(me, 'getBAC').mockReturnValue(Quantity.of(0, 'g/dL') as never);
    vi.spyOn(me, 'walkedTodayM').mockReturnValue(4180);
    vi.spyOn(me, 'sleptLastDayS').mockReturnValue(6 * 3600);
    const short = vi.spyOn(me, 'sleepShortS').mockReturnValue(3700);
    vi.spyOn(me, 'getVitalSign').mockReturnValue(Quantity.of(309.95, 'K') as never);
    expect((await read('measure', 'pulse', me, { with: [w] })).said).toBe('Pulse 112.');
    expect((await read('measure', 'calm', me, { with: [w] })).said).toBe('Calm 61.');
    expect((await read('measure', 'body', me, { with: [w] })).said).toBe(
      'Pulse 112. Temperature 36.8°. Blood alcohol 0.00%. Calm 61.\nAsleep 6 h of the last day; you are short 1 h.\nWalked 4.2 km today.',
    );
    short.mockReturnValue(0);
    expect((await read('measure', 'body', me, { with: [w] })).said).toContain('Asleep 6 h of the last day.\n');
  });

  it('⭐⭐ reads nobody else, for anybody', async () => {
    const [me, iffy] = [person('ada'), person('iffy')];
    const [mine, hers] = [smartwatch(), smartwatch()];
    vi.spyOn(me, 'equanimityLevelPct').mockReturnValue(60);
    iffy.seatInSlots(hers, ['wrist:left']);
    const none = /It wants a watch that reads the body\./;
    // The body says which side it wears a thing on; what another wears, or a hand holds, it does not.
    expect(iffy.sideWearing(hers)).toEqual({ part: 'wrist', side: 'left' });
    expect(me.sideWearing(hers)).toBeNull();
    expect((await read('measure', 'body', me)).said, 'none at all').toMatch(none);
    expect((await read('measure', 'body', me, { with: [hers] })).said, 'on her').toMatch(none);
    me.seatInSlots(mine, ['hand:left']);
    expect((await read('measure', 'body', me, { with: [mine] })).said, 'in the hand').toMatch(none);
    expect(me.sideWearing(mine)).toBeNull();
    me.seatInSlots(mine, ['wrist:right']);
    for (const channel of ['pulse', 'calm', 'body']) {
      const r = await read('measure', channel, me, { of: iffy, with: [hers, mine] });
      expect(r.refused, channel).toBe('readings-are-the-wearers');
      expect(r.said, channel).not.toMatch(/\d/);
      expect((await read('measure', channel, me, { with: [hers, mine] })).said, `${channel}, her own beside it`).toMatch(/\d/);
    }
    expect((await read('measure', 'pulse', me, { named: 'iffie', with: [mine] })).said).toBe("You don't see any 'iffie' here.");
    // By eye, calm is nobody's to read off her.
    expect((await read('analyze', 'calm', me, { of: iffy })).said).not.toMatch(/\d/);
  });

  it('⭐ runs down on the wrist; dead, it is a dark screen that reads nothing and shows no line', async () => {
    const me = person('ada');
    const w = smartwatch();
    me.seatInSlots(w, ['wrist:left']);
    expect(w.getLong()).toBe('Dark glass. Its screen shows 14:00.');
    expect([w.confers(), w.lineRefusalFor(me, null)]).toEqual([['AetherMixin'], null]);
    for (let h = 0; h < 59; h++) {
      nowS += 3600;
      w.confers();
    }
    expect(w.chargeFraction(nowS)).toBeCloseTo(1 / 60, 3);
    expect(w.getLong()).toMatch(/Its screen shows/);
    nowS += 3700;
    expect(w.getLong()).toBe('Dark glass. Its screen is dark.');
    expect([w.confers(), w.conferralRefusal(), w.lineRefusalFor(me, null), w.currentReading()]).toEqual([[], 'dead', 'dead', null]);
    expect((await read('measure', 'body', me, { with: [w] })).said).toMatch(/It wants a watch that reads the body\./);
  });

  it('in the hand it tells the time and nothing more', () => {
    const me = person('ada');
    const w = smartwatch();
    me.seatInSlots(w, ['hand:left']);
    expect(w.getLong()).toMatch(/Its screen shows 14:00\./);
    expect([w.confers(), w.conferralRefusal()]).toEqual([[], 'not-borne']);
  });
});

describe('a pulse by touch', () => {
  it('⭐ in a word and a round number, rounder the less you know; and they feel it taken', async () => {
    const [me, iffy] = [person('ada'), person('iffy')];
    const beat = vi.spyOn(iffy, 'pulse');
    const band = vi.mocked(me.competenceBandFor);
    const at = async (bpm: number): Promise<string> => {
      beat.mockReturnValue(bpm);
      iffy.heard = [];
      return (await read('analyze', 'pulse', me, { of: iffy })).said;
    };
    expect(await at(112)).toMatch(/pulse is quick — somewhere over a hundred\.$/);
    expect(iffy.heard.join()).toMatch(/puts two fingers on your wrist\./);
    expect(iffy.heard.join(), 'and is not told what was counted').not.toMatch(/quick|hundred/);
    expect(await at(72)).toMatch(/steady — somewhere over fifty\.$/);
    expect(await at(40)).toMatch(/slow — somewhere under fifty\.$/);
    expect(await at(178)).toMatch(/racing — somewhere over a hundred and fifty\.$/);
    band.mockResolvedValue('expert');
    expect(await at(178)).toMatch(/racing — somewhere over a hundred and seventy\.$/);
    expect(await at(72)).toMatch(/steady — somewhere over seventy\.$/);
  });

  it('nobody has one through a wall, and a made body has none at all', async () => {
    const me = person('ada');
    const far = person('iffy');
    ContainmentApi.move(far, makeStuff(() => new Place()));
    expect((await read('analyze', 'pulse', me, { of: far })).said).not.toMatch(/pulse is/);
    const kind = makeStuff(() => new Species());
    kind.setBodyPlan(people.getBodyPlan()!);
    stampTemplatePathForTest(kind, `/nature/idea/species/test/made-${++n}`);
    const made = person('golem', kind);
    expect(made.pulse()).toBeNull();
    expect((await read('analyze', 'pulse', me, { of: made })).said).toMatch(/There is nothing to read in/);
  });

  it('⭐ a heart answers for the work it is doing, and settles', () => {
    const me = person('ada');
    const rest = me.pulse()!;
    expect(rest).toBe(me.getVitalBand('heartRate').baseline);
    me.exert({ durationS: 60, powerW: 600 });
    const hard = me.pulse()!;
    expect(hard).toBeGreaterThan(rest * 1.5);
    expect(hard).toBeLessThanOrEqual(me.getVitalBand('heartRate').survivableMax);
    nowS += 15;
    const half = me.pulse()!;
    expect(half).toBeLessThan(hard);
    expect(half).toBeGreaterThan(rest);
    nowS += 30;
    expect(me.pulse()).toBe(rest);
  });
});
