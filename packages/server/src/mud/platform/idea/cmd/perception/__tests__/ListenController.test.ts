/**
 * ListenController smoke — same SingleSenseControllerBase pipeline
 * with `hearing` channel + `sense.survey` topic.
 * Wider coverage lives in SmellController.test.ts.
 */

import "../../../../../../test-bootstrap";
import { setFlatSenses } from '../../../../../lib/species/__tests__/flat-body';
import { describe, it, expect, beforeEach } from 'vitest';
import ListenController from '../ListenController';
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
import { Idea } from '../../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../../api/stuff';
import { buildAllModalities } from '../../../../../lib/perception/modalities/__tests__/test-helpers';
import { ContainmentApi } from '../../../../../api/containment';
import type { FieldMeta } from '../../../../../lib/mixin';
import { TestHarnessApi } from '../../../../../api/test-harness';

const ReceivingGiverBase = OrganismMixin(
  ContainerMixin(
    ContainableMixin(
      SensorMixin(
        FocusedMixin(CommandGiverMixin(NamedMixin(PerceptibleMixin(Idea)))),
      ),
    ),
  ),
);
class ReceivingGiver extends ReceivingGiverBase {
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

function makeFixture(): { giver: ReceivingGiver; location: TestLocation } {
  StuffApi.clearAll();
  buildAllModalities();
  const bp = withTemplatePath(
    makeStuff(() => new BodyPlan()),
    '/nature/idea/species/BodyPlan/test-listen',
  );
  setFlatSenses(bp, [
    { modality: 'hearing', count: 2, position: 'lateral' },
  ]);
  const sp = withTemplatePath(
    makeStuff(() => new Species()),
    '/nature/idea/species/test/hearing-only',
  );
  sp.setBodyPlan(bp);
  const location = makeStuff(() => new TestLocation()) as TestLocation & {
    setName: (n: string) => void;
  };
  location.setName('Quiet Room');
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
    'verbs: [listen]\ncontroller: NoopController\ndescription: stub\n',
    '<test>',
  );
}

function ctxOf(fix: { giver: ReceivingGiver; location: TestLocation }): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: fix.giver as unknown as Parameters<
      typeof CommandApi.createCommandContext
    >[0]['commandGiver'],
    location: fix.location as never,
    commandText: 'listen',
    executionId: 't',
    commandId: 'c',
    verb: 'listen',
    command: stub(),
  });
}
function modelOf(target: MqlOneResult | undefined): CommandModel {
  return { target } as ModelData as CommandModel;
}

describe('ListenController', () => {
  let fix: { giver: ReceivingGiver; location: TestLocation };
  beforeEach(() => {
    fix = makeFixture();
  });

  it('bare listen renders <sense channel="hearing"> region', () => {
    (fix.location as unknown as {
      setLongDescription: (s: string) => void;
    }).setLongDescription(
      '<sense channel="vision">silent</sense>' +
        '<sense channel="hearing">a soft drip in the corner</sense>',
    );
    const target: MqlOneResult = { stuff: fix.location, raw: 'here' };
    const c = makeStuff(() => new ListenController());
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => c.execute(modelOf(target), ctx$)))(ctxOf(fix));
    const f = fix.giver.received.at(-1);
    expect(f?.topic).toBe('sense.survey');
    expect(f?.body).toContain('soft drip');
    expect(f?.body).not.toContain('silent');
  });

  it('targeted listen reads hearing slot from detail', () => {
    fix.location.setDetail(['fountain'], {
      hearing: 'water tinkling on stone',
    });
    const target: MqlOneResult = {
      stuff: fix.location,
      raw: 'fountain',
      via: { detailPath: ['fountain'] },
    };
    const c = makeStuff(() => new ListenController());
    const ctx = ctxOf(fix);
    TestHarnessApi.actAs(ctx.commandGiver, () => c.execute(modelOf(target), ctx));
    expect(ctx.getNotes()).not.toContainEqual(
      expect.objectContaining({ kind: 'controller-rejected' }),
    );
    const f = fix.giver.received.at(-1);
    expect(f?.body).toContain('water tinkling');
  });
});
