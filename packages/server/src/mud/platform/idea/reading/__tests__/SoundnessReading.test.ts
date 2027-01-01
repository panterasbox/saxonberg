/**
 * SoundnessReading — `analyze soundness` (decomposition W2, D16), and the
 * decay cause `analyze condition` now says.
 *
 * ⭐ The eye cannot tell punky from soft; a blade can. With no blade bound
 * the reading names the route; on a thing with nothing that rots it says
 * so; below competent it reads *sound* or *soft*, from competent the
 * depth. Things are minted by the REAL applier from a `decay:` row.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { withRow } from './row';
import { driveAnalyze, instrumentWith } from './drive';
import SoundnessReading from '../SoundnessReading';
import ConditionReading from '../ConditionReading';
import Location from '../../../../lib/place/Location';
import Tool from '../../../thing/Tool';
import Assembly from '../../../thing/Assembly';
import Metal from '../../../../lib/material/Metal';
import Wood from '../../material/Wood';
import TemplateApplier from '../../TemplateApplier';
import { CommandGiverMixin } from '../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../lib/message/Sensor';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { ContainerMixin } from '../../../../lib/spatial/Container';
import { NamedMixin } from '../../../../lib/description/Named';
import { MobileMixin } from '../../../../lib/spatial/Mobile';
import { CommandDefinition } from '../../../../lib/command/CommandDefinition';
import { Idea } from '../../../../lib/stuff/Idea';
import { Template } from '../../../../lib/stuff/Template';
import { StuffApi } from '../../../../api/stuff';
import { AppApi } from '../../../../api/app';
import { ContainmentApi } from '../../../../api/containment';
import { Quantity } from '../../../../lib/quantity';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { rememberShippedJoints } from '../../../../lib/craft/__tests__/joint-fixtures';
import { CommandApi, type CommandContext } from '../../../../api/command';
import type Interactive from '../../Interactive';
import type { CompetenceBandName } from '../../../../lib/advancement/CompetenceBand';
import type { Stuff } from '../../../../lib/stuff/Stuff';

const FakeAvatarBase = CommandGiverMixin(
  NamedMixin(MobileMixin(ContainerMixin(SensorMixin(ContainableMixin(Idea))))),
);
class FakeAvatar extends FakeAvatarBase {
  received: unknown[] = [];
  protected override handleMessage(msg: unknown): void {
    this.received.push(msg);
  }
}

class BandedSoundness extends SoundnessReading {
  public band: CompetenceBandName = 'untrained';
  protected override async bandOf(_actor: Stuff): Promise<CompetenceBandName> {
    return this.band;
  }
}
class BandedCondition extends ConditionReading {
  public band: CompetenceBandName = 'untrained';
  protected override async bandOf(_actor: Stuff): Promise<CompetenceBandName> {
    return this.band;
  }
}

const IRON = '/nature/idea/material/_test/sr-iron';
const ASH = '/nature/idea/material/_test/sr-ash';
const BILL = {
  parts: [
    { part: 'head', template: '/x/thing/head', count: 1, role: 'structural', material: IRON },
    { part: 'haft', template: '/x/thing/haft', count: 1, role: 'structural', material: ASH },
  ],
  joints: [{ key: 'hafting', method: '/platform/joints/wedged', members: ['head', 'haft'] }],
};

function ctx(avatar: FakeAvatar, room: Location): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: avatar as unknown as CommandContext['commandGiver'],
    interactive: {} as Interactive,
    location: room,
    commandText: 'analyze soundness pick',
    executionId: 't',
    commandId: 'c',
    verb: 'analyze',
    command: CommandDefinition.fromYaml('verbs: [analyze]\ncontroller: NoopController\ndescription: stub\n', '<test>'),
  });
}

describe('analyze soundness (D16)', () => {
  let room: Location;
  let avatar: FakeAvatar;
  const applier = (): TemplateApplier => makeStuff(() => new TemplateApplier());

  beforeEach(() => {
    StuffApi.clearAll();
    rememberShippedJoints();
    vi.spyOn(AppApi, 'setting').mockReturnValue('');
    vi.spyOn(StuffApi, 'ensureConstituent').mockResolvedValue(true);
    vi.spyOn(Template, 'findByPath').mockResolvedValue(null as never);
    makeStuffAtPath(() => {
      const m = new Metal();
      m.setName('iron');
      m.setDegradation({ corrosion: { perYear: 0.04, product: 'rust' } });
      return m;
    }, IRON);
    makeStuffAtPath(() => {
      const w = new Wood();
      w.setName('ash');
      w.setDegradation({ rot: { perYear: 0.06 }, mold: { perYear: 0.06 } });
      return w;
    }, ASH);
    room = makeStuff(() => new Location());
    avatar = makeStuff(() => new FakeAvatar());
    avatar.setName('Alice');
    ContainmentApi.move(avatar, room);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  async function pick(decay: unknown, path: string): Promise<Tool> {
    const t = makeStuffAtPath(() => new Tool(), path);
    t.setMass(Quantity.of(2.6, 'kg'));
    t.setMaterial(StuffApi.findByTemplatePath(IRON) as never);
    t.setShortDescription('pick');
    await applier().apply(t, { bill: BILL, ...(decay === undefined ? {} : { decay }) }, { mode: 'mint' });
    ContainmentApi.move(t, room);
    return t;
  }

  async function soundness(thing: Stuff, band: CompetenceBandName, blade: boolean): Promise<string> {
    const reading = withRow(await StuffApi.create(() => new BandedSoundness()), 'soundness');
    reading.band = band;
    avatar.received = [];
    const tools = blade ? [await instrumentWith('cutting')] : [];
    await driveAnalyze(reading, ctx(avatar, room), { subject: { stuff: thing, raw: 'pick' } as never, tools });
    return avatar.received.map((f) => (f as { body: string }).body).join('\n');
  }

  it('⭐ no blade bound: it names the route', async () => {
    const body = await soundness(await pick({ haft: { rot: 'punky' } }, '/x/thing/sr-1'), 'expert', false);
    expect(body).toMatch(/Press a blade into it/);
    expect(body).not.toMatch(/punky/);
  });

  it('a blade that is not a cutting tool does not bind', async () => {
    const reading = withRow(await StuffApi.create(() => new BandedSoundness()), 'soundness');
    avatar.received = [];
    await driveAnalyze(reading, ctx(avatar, room), {
      subject: { stuff: await pick({ haft: { rot: 'punky' } }, '/x/thing/sr-2'), raw: 'pick' } as never,
      tools: [await instrumentWith('striking')],
    });
    expect(avatar.received.map((f) => (f as { body: string }).body).join('\n')).toMatch(/Press a blade/);
  });

  it('⭐ a novice reads soft; a competent hand reads punky — sound outside, rotten within', async () => {
    const p = await pick({ haft: { rot: 'punky' } }, '/x/thing/sr-3');
    const novice = await soundness(p, 'novice', true);
    expect(novice).toMatch(/The haft is soft\./);
    expect(novice).not.toMatch(/punky/);
    const competent = await soundness(p, 'competent', true);
    expect(competent).toMatch(/The haft is punky: sound outside, rotten within\./);
  });

  it('soft at the surface is told apart from punky at competent', async () => {
    const p = await pick({ haft: { rot: 'soft' } }, '/x/thing/sr-4');
    expect(await soundness(p, 'competent', true)).toMatch(/The haft is soft at the surface\./);
  });

  it('a sound haft reads sound; the iron head is not pressed', async () => {
    const body = await soundness(await pick(undefined, '/x/thing/sr-5'), 'competent', true);
    expect(body).toMatch(/The haft is sound\./);
    expect(body).not.toMatch(/The head/);
  });

  it('nothing in it rots: it says so', async () => {
    const bar = makeStuffAtPath(() => new Assembly(), '/x/thing/sr-bar');
    bar.setMaterial(StuffApi.findByTemplatePath(IRON) as never);
    ContainmentApi.move(bar, room);
    expect(await soundness(bar, 'expert', true)).toMatch(/nothing in it a blade would tell you about/);
  });

  it('truth(): the worst rot, as its rung on the ladder', async () => {
    const reading = withRow(await StuffApi.create(() => new SoundnessReading()), 'soundness');
    expect(await reading.truth(await pick({ haft: { rot: 'punky' } }, '/x/thing/sr-6'))).toBe(2);
    expect(await reading.truth(await pick(undefined, '/x/thing/sr-7'))).toBe(0);
  });

  describe('analyze condition says the cause (D16)', () => {
    async function condition(thing: Stuff, band: CompetenceBandName): Promise<string> {
      const reading = withRow(await StuffApi.create(() => new BandedCondition()), 'condition');
      reading.band = band;
      avatar.received = [];
      await driveAnalyze(reading, ctx(avatar, room), { subject: { stuff: thing, raw: 'bar' } as never });
      return avatar.received.map((f) => (f as { body: string }).body).join('\n');
    }

    it('untrained: the whole’s decay is the word’s cause', async () => {
      const bar = makeStuffAtPath(() => new Assembly(), '/x/thing/sr-bar2');
      bar.setMass(Quantity.of(10, 'kg'));
      bar.setMaterial(StuffApi.findByTemplatePath(IRON) as never);
      await applier().apply(bar, { decay: { whole: { corrosion: 'pitted' } } }, { mode: 'mint' });
      ContainmentApi.move(bar, room);
      expect(await condition(bar, 'untrained')).toMatch(/It is badly worn — pitted with rust\./);
    });

    it('proficient: part by part, with the mechanism', async () => {
      const p = await pick({ haft: { rot: 'punky' } }, '/x/thing/sr-8');
      expect(await condition(p, 'proficient')).toMatch(/The haft is badly worn with rot/);
    });
  });
});
