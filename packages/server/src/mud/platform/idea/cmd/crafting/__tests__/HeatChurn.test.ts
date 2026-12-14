/**
 * The kitchen's work verbs as one act each (controller-liquidity W7c):
 * `heat` takes a `HeatedMixin` thing to the fire — a build latches, an
 * instrument held in the flame is sterilized — and a plain vessel is no
 * longer set on the fire by it (that is `put … on`, dairy D6's act now);
 * `stir` is a protocol the target answers (matter-model-overlaps D15): a
 * build records its method; an empty churn has nothing to stir — it is
 * `churn`ed, the dairying pack's verb.
 */

import '../../../../../../test-bootstrap';
import { chargeHot } from '../../../../../lib/fire/__tests__/burner-fuel';
import type { Burner } from '../../../../../lib/fire/Burner';
import { ThermalMixin } from '../../../../../lib/thermal/Thermal';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import HeatController from '../HeatController';
import StirController from '../StirController';
import Hearth from '../../../../thing/Hearth';
import Vat from '../../../../thing/Vat';
import Material from '../../../../../lib/material/Material';
import Receptacle from '../../../../thing/Receptacle';
import Good from '../../../../../lib/stuff/Good';
import { Quantity } from '../../../../../lib/quantity';
import { Reserve } from '../../../../../lib/reserve/Reserved';
import { StuffApi } from '../../../../../api/stuff';
import { WorldClockApi } from '../../../../../api/worldclock';
import { SchedulerApi } from '../../../../../api/scheduler';
import { EventApi } from '../../../../../api/event';
import EventRegistry from '../../../registry/EventRegistry';
import Firebox from '../../../../thing/Firebox';
import { Idea } from '../../../../../lib/stuff/Idea';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { EngagedMixin } from '../../../../../lib/activity/Engaged';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { ManualBuildMixin } from '../../../../../lib/craft/ManualBuild';
import { ToolMixin } from '../../../../../lib/craft/Tool';
import { BulkableMixin } from '../../../../../lib/bulk/Bulkable';
import { HandWorkedMixin, type HandWorkFacts } from '../../../../../lib/craft/HandWorked';
import { HeatedMixin } from '../../../../../lib/fire/Heated';
import { SoilableMixin } from '../../../../../lib/cleanliness/Soilable';
import type { ActOutcome } from '../../../../../lib/craft/ActPlan';
import Place from '../../../../../lib/stuff/Place';
import { ContainmentApi } from '../../../../../api/containment';
import { MixinApi } from '../../../../../api/mixin';
import { CommandApi } from '../../../../../api/command';
import type { CommandContext } from '../../../../../api/command';
import type { MqlOneResult } from '../../../../../api/mql';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import {
  makeStuff,
  makeStuffAtPath,
  stampTemplatePathForTest,
} from '../../../../../lib/security/__tests__/test-setup';
import {
  installV1QuantityMarshallers,
  installV1QuantityTagTables,
} from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { TestHarnessApi } from '../../../../../api/test-harness';

class TestActor extends ThermalMixin(
  CommandGiverMixin(
    SensorMixin(EngagedMixin(ContainerMixin(ContainableMixin(Idea)))),
  ),
) {
  protected handleMessage(): void {}
  protected handleEnvelope(): void {}
}

/** A cook pot's shape: a build host + a tool, and NOT bulkable. */
class TestPot extends ManualBuildMixin(ToolMixin(Good)) {}

/** An instrument kept clean — a surgical kit's shape. */
class TestKit extends HeatedMixin(SoilableMixin(ToolMixin(Good))) {}

const heatCmd = CommandDefinition.fromYaml(
  'verbs: [heat]\ncontroller: x\ndescription: d\n',
  '<test>',
);
const stirCmd = CommandDefinition.fromYaml(
  'verbs: [stir]\ncontroller: x\ndescription: d\n',
  '<test>',
);

const ref = (stuff: Stuff | null): MqlOneResult =>
  ({ stuff, raw: 'it' }) as unknown as MqlOneResult;

let actor: TestActor;
let room: Place;
let now = 0;
let seq = 0;

/** A lit hearth (Placing) or a lit forge (not Placing) in the room. */
async function stand(kind: 'hearth' | 'forge' | 'cold-hearth'): Promise<Stuff> {
  room = makeStuff(() => new Place());
  actor = makeStuff(() => new TestActor());
  await ContainmentApi.move(actor as never, room as never);
  const f =
    kind === 'forge'
      ? makeStuff(() => {
          const x = new Firebox();
          x.setBurnTemperatureK(900);
          return x;
        })
      : makeStuff(() => {
          const x = new Hearth();
          x.setBurnTemperatureK(500);
          // A hearth row starts OUT (`lit = false`); a lit one is a fire
          // somebody lit. Construction-time field write, not a light act.
          x.lit = kind !== 'cold-hearth';
          return x;
        });
  if (kind !== 'cold-hearth') chargeHot(f as unknown as Stuff & Burner, 40);
  await ContainmentApi.move(f as never, room as never);
  return f;
}

function vat(): Vat {
  seq += 1;
  const v = makeStuffAtPath(() => {
    const x = new Vat();
    x.setShortDescription('a cheese vat');
    x.setKeywords(['vat']);
    x.setMass(Quantity.of(8, 'kg'));
    (x as unknown as { interiorBulk: boolean }).interiorBulk = true;
    x.setInteriorCapacity(Quantity.of(25, 'L'));
    return x;
  }, `/stuff/thing/vessel/_heatvat-${seq}`) as Vat;
  return v;
}

async function run(
  ctrlMake: () => HeatController | StirController,
  verb: string,
  argName: string,
  target: Stuff | null,
): Promise<CommandContext> {
  const ctx = CommandApi.createCommandContext({
    commandGiver: actor as never,
    location: room as never,
    commandText: `${verb} it`,
    executionId: 't',
    commandId: 't',
    verb,
    command: verb === 'heat' ? heatCmd : stirCmd,
  });
  const ctrl = makeStuff(ctrlMake);
  await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(
    target === null ? ({} as never) : ({ [argName]: ref(target) } as never),
    ctx,
  ));
  now += 60_000;
  WorldClockApi._advanceForTesting(WorldClockApi.toRealSeconds(60_000) * 1000);
  await new Promise<void>((resolve) => setTimeout(resolve, 0));
  return ctx;
}

function refusal(ctx: CommandContext): string | null {
  const found = ctx.getNotes().find((n) => n.kind === 'controller-rejected') as
    | { reason?: string }
    | undefined;
  return found?.reason ?? null;
}

beforeEach(async () => {
  installV1QuantityMarshallers();
  installV1QuantityTagTables();
  SchedulerApi._clearAllForTesting();
  const reg = await StuffApi.create(() => new EventRegistry());
  stampTemplatePathForTest(reg, '/platform/idea/registry/EventRegistry');
  EventApi._setRegistryForTesting(reg);
  WorldClockApi._resetForTesting();
  now = 0;
  WorldClockApi._setNowProviderForTesting(() => WorldClockApi.toRealSeconds(now) * 1000);
});

afterEach(() => {
  vi.restoreAllMocks();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

describe('⭐ heat — one act on what is Heated (W7c)', () => {
  it('a vat is not Heated: refused, and NOT set on the fire (that is `put`)', async () => {
    await stand('hearth');
    const v = vat();
    await ContainmentApi.move(v as never, room as never);
    expect(MixinApi.isHeated(v)).toBe(false);
    const ctx = await run(() => new HeatController(), 'heat', 'target', v);
    expect(refusal(ctx)).toBe('no-vessel');
    expect(v.getPlacement()).toBeNull();
  });

  it('beside a cold hearth a build is refused for want of heat', async () => {
    await stand('cold-hearth');
    seq += 1;
    const pot = makeStuffAtPath(() => new TestPot(), `/stuff/thing/vessel/_heatpot-${seq}`) as TestPot;
    await ContainmentApi.move(pot as never, room as never);
    const ctx = await run(() => new HeatController(), 'heat', 'target', pot);
    expect(refusal(ctx)).toBe('insufficient-heat');
    expect(pot.getHeatedToK()).toBe(0);
  });

  it('an instrument held in the flame takes a dry heat (the kit arm)', async () => {
    await stand('hearth');
    const kit = makeStuff(() => new TestKit());
    await ContainmentApi.move(kit as never, room as never);
    expect(MixinApi.isHeated(kit)).toBe(true);
    const plan = kit.heatPlanFor(actor as unknown as Stuff);
    expect(plan.ok).toBe(true);
    if (plan.ok !== true) return;
    expect(plan.facts.manner).toBe('hold');
    const done = await plan.onComplete();
    expect(done.ok).toBe(true);
    if (done.ok) expect(done.facts.sterile).toBe(true);
    expect(kit.cleanTier()).toBe('sterile');
  });

  it('a build vessel still latches — the build arm is untouched', async () => {
    await stand('hearth');
    seq += 1;
    const pot = makeStuffAtPath(() => {
      const p = new TestPot();
      p.setShortDescription('a cook pot');
      p.setKeywords(['pot']);
      p.setCapabilities(['pot']);
      return p;
    }, `/stuff/thing/vessel/_heatpot-${seq}`) as TestPot;
    await ContainmentApi.move(pot as never, room as never);
    const ctx = await run(() => new HeatController(), 'heat', 'target', pot);
    expect(refusal(ctx)).toBeNull();
    expect(pot.getHeatedToK()).toBeGreaterThan(0);
  });
});

describe('⭐ `stir` asks the target (matter-model-overlaps D15)', () => {
  it('an empty hand-worked churn has nothing to stir — `churn` is its verb', async () => {
    await stand('hearth');
    const calls: string[] = [];
    class TestChurn extends HandWorkedMixin(BulkableMixin(Good)) {
      override workByHand(): ActOutcome<HandWorkFacts> | null {
        calls.push('worked');
        return { ok: true, facts: { result: 'came' } };
      }
    }
    const churn = makeStuff(() => new TestChurn());
    await ContainmentApi.move(churn as never, room as never);
    const ctx = await run(() => new StirController(), 'stir', 'vessel', churn);
    expect(ctx.getRefusal()?.reason).toBe('nothing-to-stir');
    expect(calls).toEqual([]);
  });

  it('an empty vessel that is not a build has nothing to stir (the reason row)', async () => {
    await stand('hearth');
    const v = vat();
    await ContainmentApi.move(v as never, room as never);
    const ctx = await run(() => new StirController(), 'stir', 'vessel', v);
    expect(ctx.getRefusal()?.reason).toBe('nothing-to-stir');
  });
});
