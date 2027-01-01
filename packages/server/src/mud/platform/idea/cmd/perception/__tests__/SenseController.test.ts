/**
 * SenseController tests — gestalt verb behavior.
 *
 * The auto-on-entry switch (Avatar.enter / Mobile arrival hook)
 * rides `Mobile.autoLookOnArrival` and is gated separately in
 * `Mobile.autoSense.test.ts` (substrate test that asserts the
 * hook forces the `look` verb since client-surface D10).
 */

import "../../../../../../test-bootstrap";
import { setFlatSenses } from '../../../../../lib/species/__tests__/flat-body';
import { describe, it, expect, vi } from 'vitest';
import { PerceptionMixin } from '../../../../../lib/perception/Perception';
import SenseController from '../SenseController';
import type { MqlOneResult } from '../../../../../api/mql';
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
  type ModelData,
} from '../../../../../api/command';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../../../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { NamedMixin } from '../../../../../lib/description/Named';
import { PerceptibleMixin } from '../../../../../lib/description/Perceptible';
import { FocusedMixin } from '../../../../../lib/command/Focused';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { DetailedMixin } from '../../../../../lib/description/Detailed';
import { VisibleMixin } from '../../../../../lib/description/Visible';
import { OrganismMixin } from '../../../../../lib/species/Organism';
import Species from '../../../../../lib/species/Species';
import BodyPlan from '../../../species/BodyPlan';
import type { SenseChannel } from '../../../../../lib/description/Perceiver';
import { Idea } from '../../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../../api/stuff';
import { buildAllModalities } from '../../../../../lib/perception/modalities/__tests__/test-helpers';
import { ContainmentApi } from '../../../../../api/containment';
import type { FieldMeta } from '../../../../../lib/mixin';
import { TestHarnessApi } from '../../../../../api/test-harness';

const Base = OrganismMixin(
  ContainerMixin(
    ContainableMixin(
      SensorMixin(
        FocusedMixin(CommandGiverMixin(NamedMixin(PerceptibleMixin(Idea)))),
      ),
    ),
  ),
);
class ReceivingGiver extends Base {
  static fieldMeta: FieldMeta = {};
  public received: Array<{ topic: string; body: string }> = [];
  protected override handleMessage(msg: unknown): void {
    const frame = msg as { topic: string; body: string };
    this.received.push({ topic: frame.topic, body: frame.body });
  }
}
class TestLocation extends ContainerMixin(
  DetailedMixin(VisibleMixin(NamedMixin(PerceptibleMixin(Idea)))),
) {
  static fieldMeta: FieldMeta = {};
}
function withTemplatePath<T extends Stuff>(obj: T, path: string): T {
  stampTemplatePathForTest(obj, path);
  return obj;
}
function makeFixture(channels: SenseChannel[]): { giver: ReceivingGiver; location: TestLocation } {
  StuffApi.clearAll();
  buildAllModalities();
  const bp = withTemplatePath(
    makeStuff(() => new BodyPlan()),
    `/nature/idea/species/BodyPlan/test-sense-${channels.join('-') || 'sessile'}`,
  );
  setFlatSenses(bp, 
    channels.map((ch) => ({
      modality: ch,
      count: 1,
      position: 'frontal',
    })),
  );
  const sp = withTemplatePath(
    makeStuff(() => new Species()),
    `/nature/idea/species/test/sense-${channels.join('-') || 'sessile'}`,
  );
  sp.setBodyPlan(bp);
  const location = makeStuff(() => new TestLocation()) as TestLocation & {
    setName: (n: string) => void;
  };
  location.setName('Atrium');
  const giver = makeStuff(() => new ReceivingGiver()) as ReceivingGiver & {
    setName: (n: string) => void;
    setSpecies: (s: Species) => void;
  };
  giver.setName('bob');
  giver.setSpecies(sp);
  ContainmentApi.move(
    giver as unknown as Parameters<typeof ContainmentApi.move>[0],
    location as unknown as Parameters<typeof ContainmentApi.move>[1],
  );
  return { giver, location };
}
function stub(): CommandDefinition {
  return CommandDefinition.fromYaml(
    'verbs: [sense]\ncontroller: NoopController\ndescription: stub\n',
    '<test>',
  );
}
function ctxOf(fix: { giver: ReceivingGiver; location: TestLocation }): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: fix.giver as unknown as Parameters<
      typeof CommandApi.createCommandContext
    >[0]['commandGiver'],
    location: fix.location as never,
    commandText: 'sense',
    executionId: 't',
    commandId: 'c',
    verb: 'sense',
    command: stub(),
  });
}
function modelOf(target: MqlOneResult | undefined): CommandModel {
  return { target } as ModelData as CommandModel;
}

/** A body that answers per channel (species D8): its KIND decides a sense. */
class PerceivingGiver extends PerceptionMixin(ReceivingGiver) {}

describe('SenseController', () => {
  it('⭐ species W3 follow-up — the gestalt asks the KIND, not the organs: a construct reads no taste or smell', () => {
    const fix = makeFixture(['vision', 'smell', 'taste']);
    const construct = makeStuff(() => new PerceivingGiver()) as PerceivingGiver & {
      setSpecies: (s: Species) => void;
    };
    construct.setSpecies(fix.giver.getSpecies()!);
    ContainmentApi.move(construct as never, fix.location as never);
    vi.spyOn(construct, 'senseAnswer').mockReturnValue({ ok: false, reason: 'no-taste', facts: {} });
    (fix.location as unknown as { setLongDescription: (s: string) => void }).setLongDescription(
      '<sense channel="vision">A bright hall.</sense>' +
        '<sense channel="smell">Old varnish.</sense>' +
        '<sense channel="taste">Salt on the air.</sense>',
    );
    const target: MqlOneResult = { stuff: fix.location, raw: 'here' };
    const c = makeStuff(() => new SenseController());
    const ctx$ = CommandApi.createCommandContext({
      commandGiver: construct as never,
      location: fix.location as never,
      commandText: 'sense',
      executionId: 't',
      commandId: 'c',
      verb: 'sense',
      command: stub(),
    });
    TestHarnessApi.actAs(ctx$.commandGiver, () => c.execute(modelOf(target), ctx$));
    const f = construct.received.at(-1);
    expect(f?.body).toContain('A bright hall.');
    expect(f?.body).not.toContain('Old varnish.');
    expect(f?.body).not.toContain('Salt on the air.');
  });

  it('bare sense fires sense.survey with viewer-sensorium filter', () => {
    const fix = makeFixture(['vision', 'hearing', 'smell']);
    (fix.location as unknown as {
      setLongDescription: (s: string) => void;
    }).setLongDescription(
      '<sense channel="vision">A bright hall.</sense>' +
        '<sense channel="hearing">Footsteps echo.</sense>' +
        '<sense channel="smell">Old varnish.</sense>' +
        '<sense channel="taste">should be stripped</sense>',
    );
    const target: MqlOneResult = { stuff: fix.location, raw: 'here' };
    const c = makeStuff(() => new SenseController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => c.execute(modelOf(target), ctx$)))(ctxOf(fix));
    const f = fix.giver.received.at(-1);
    // Topic is fixed per the verb-as-topic principle — channel
    // attribution lives in body MML, not in the topic.
    expect(f?.topic).toBe('sense.survey');
    expect(f?.body).toContain('A bright hall.');
    expect(f?.body).toContain('Footsteps echo.');
    expect(f?.body).toContain('Old varnish.');
    // Taste isn't in the viewer's sensorium → stripped from body.
    expect(f?.body).not.toContain('should be stripped');
  });

  it('sense fires same topic regardless of body content (vision-only room)', () => {
    const fix = makeFixture(['vision', 'hearing', 'smell']);
    (fix.location as unknown as {
      setLongDescription: (s: string) => void;
    }).setLongDescription(
      '<sense channel="vision">A bright hall.</sense>',
    );
    const target: MqlOneResult = { stuff: fix.location, raw: 'here' };
    const c = makeStuff(() => new SenseController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => c.execute(modelOf(target), ctx$)))(ctxOf(fix));
    const f = fix.giver.received.at(-1);
    expect(f?.topic).toBe('sense.survey');
  });

  it('sense on untagged-only-prose room fires same topic', () => {
    const fix = makeFixture(['vision', 'hearing']);
    (fix.location as unknown as {
      setLongDescription: (s: string) => void;
    }).setLongDescription('A vast atrium with a glass ceiling.');
    const target: MqlOneResult = { stuff: fix.location, raw: 'here' };
    const c = makeStuff(() => new SenseController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => c.execute(modelOf(target), ctx$)))(ctxOf(fix));
    const f = fix.giver.received.at(-1);
    expect(f?.topic).toBe('sense.survey');
  });

  it('sense <target> mirrors look <target> shape with gestalt filter', () => {
    const fix = makeFixture(['vision', 'hearing']);
    // Author a separate Stuff with multi-sense long.
    const item = makeStuff(() => new TestLocation()) as TestLocation & {
      setName: (n: string) => void;
      setLongDescription: (s: string) => void;
    };
    item.setName('chime');
    item.setLongDescription(
      '<sense channel="vision">A brass chime.</sense>' +
        '<sense channel="hearing">It rings softly.</sense>',
    );
    const target: MqlOneResult = { stuff: item, raw: 'chime' };
    const c = makeStuff(() => new SenseController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => c.execute(modelOf(target), ctx$)))(ctxOf(fix));
    const f = fix.giver.received.at(-1);
    expect(f?.body).toContain('A brass chime.');
    expect(f?.body).toContain('It rings softly.');
  });

  it('sense detail uses vision sense for lookup', () => {
    const fix = makeFixture(['vision', 'hearing']);
    fix.location.setDetail(['plaque'], {
      vision: 'A bronze plaque.',
      hearing: 'should NOT come back through sense detail',
    });
    const target: MqlOneResult = {
      stuff: fix.location,
      raw: 'plaque',
      via: { detailPath: ['plaque'] },
    };
    const c = makeStuff(() => new SenseController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => c.execute(modelOf(target), ctx$)))(ctxOf(fix));
    const f = fix.giver.received.at(-1);
    expect(f?.body).toContain('A bronze plaque.');
    expect(f?.body).not.toContain('should NOT come back');
  });

  it('dark-room substrate: sightless-by-construction viewer sees only hearing region', () => {
    // Sightless-by-construction sensorium.
    const fix = makeFixture(['hearing']);
    (fix.location as unknown as {
      setLongDescription: (s: string) => void;
    }).setLongDescription(
      '<sense channel="vision">A bookcase looms.</sense>' +
        '<sense channel="hearing">Water drips somewhere.</sense>',
    );
    const target: MqlOneResult = { stuff: fix.location, raw: 'here' };
    const c = makeStuff(() => new SenseController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => c.execute(modelOf(target), ctx$)))(ctxOf(fix));
    const f = fix.giver.received.at(-1);
    expect(f?.body).not.toContain('A bookcase looms.');
    expect(f?.body).toContain('Water drips somewhere.');
  });

  it('sighted+hearing viewer sees both vision + hearing regions', () => {
    const fix = makeFixture(['vision', 'hearing']);
    (fix.location as unknown as {
      setLongDescription: (s: string) => void;
    }).setLongDescription(
      '<sense channel="vision">A bookcase looms.</sense>' +
        '<sense channel="hearing">Water drips somewhere.</sense>',
    );
    const target: MqlOneResult = { stuff: fix.location, raw: 'here' };
    const c = makeStuff(() => new SenseController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => c.execute(modelOf(target), ctx$)))(ctxOf(fix));
    const f = fix.giver.received.at(-1);
    expect(f?.body).toContain('A bookcase looms.');
    expect(f?.body).toContain('Water drips somewhere.');
  });

  it('vision-only authored long renders identically for vision-bearing viewer', () => {
    const fix = makeFixture(['vision', 'hearing']);
    // Existing-style legacy long with no <sense> regions.
    (fix.location as unknown as {
      setLongDescription: (s: string) => void;
    }).setLongDescription('A vast atrium with a glass ceiling.');
    const target: MqlOneResult = { stuff: fix.location, raw: 'here' };
    const c = makeStuff(() => new SenseController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => c.execute(modelOf(target), ctx$)))(ctxOf(fix));
    const f = fix.giver.received.at(-1);
    expect(f?.body).toContain('A vast atrium with a glass ceiling.');
  });

  it('null target → polite refusal', () => {
    const fix = makeFixture(['vision']);
    const c = makeStuff(() => new SenseController());
    const ctx = ctxOf(fix);
    const target: MqlOneResult = { stuff: null, raw: 'imaginary-thing' };
    TestHarnessApi.actAs(ctx.commandGiver, () => c.execute(modelOf(target), ctx));
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'empty-result' }),
    );
  });
});
