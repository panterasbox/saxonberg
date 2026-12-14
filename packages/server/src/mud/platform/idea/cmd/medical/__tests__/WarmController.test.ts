/**
 * ⭐ `warm` — frostbite wants warmth, not fluid; warming it applies its
 * treatment (D4/D5). The fire must actually be BURNING.
 */

import '../../../../../../test-bootstrap';
import { chargeHot } from '../../../../../lib/fire/__tests__/burner-fuel';
import type { Burner } from '../../../../../lib/fire/Burner';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import WarmController from '../WarmController';
import { Creature } from '../../../../../lib/creature/Creature';
import Place from '../../../../../lib/stuff/Place';
import Material from '../../../../../lib/material/Material';
import Wood from '../../../material/Wood';
import Good from '../../../../../lib/stuff/Good';
import { CombustibleMixin } from '../../../../../lib/fire/Combustible';
import { WetMixin } from '../../../../../lib/wetness/Wet';
import { ThermalMixin } from '../../../../../lib/thermal/Thermal';
import { ReservedMixin, Reserve } from '../../../../../lib/reserve/Reserved';
import { ContainmentApi } from '../../../../../api/containment';
import { Quantity } from '../../../../../lib/quantity';
import { makeStuffAtPath, makeStuff } from '../../../../../lib/security/__tests__/test-setup';
import { MessageApi } from '../../../../../api/message';
import { StuffApi } from '../../../../../api/stuff';
import { installV1QuantityMarshallers } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import type { CommandContext } from '../../../../../api/command';
import type { MqlManyResult } from '../../../../../api/mql';
import { MixinApi } from '../../../../../api/mixin';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import type { Trauma } from '../../../Condition';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { CommandApi } from '../../../../../api/command';
import { Mml } from '../../../../../api/mml';
import { WorldClockApi } from '../../../../../api/worldclock';
import '../../../registry/WorldClockRegistry';
import ReasonCatalogue from '../../../catalogue/ReasonCatalogue';
import { TemplatePaths } from '../../../../../lib/paths';
import { standShippedConditions } from '../../../../../lib/vitals/__tests__/conditions';
import { installCorpseMintStub } from '../../../../../lib/mortality/__tests__/corpse-mint-test-helpers';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';

class Firewood extends CombustibleMixin(
  WetMixin(ThermalMixin(ReservedMixin(Good))),
) {
  static _mixinName = 'Firewood';
}

let note: ReturnType<typeof vi.fn>;
let woodSeq = 0;

function silence(): void {
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = () => b;
    b.toPeers = () => b;
    b.send = () => {};
    return b as never;
  });
}

const ctxFor = (actor: unknown): CommandContext =>
  ({ commandGiver: actor, location: null, note } as unknown as CommandContext);

/** A burning log (auto-ignited past its autoignition point). */
function burningLog(): Firewood {
  woodSeq += 1;
  const mat = makeStuffAtPath(() => {
    const m = new Wood();
    m.setName(`test-wood-${woodSeq}`);
    m.setAutoignitionTemperature(Quantity.of(570, 'K'));
    m.setHeatOfCombustion(Quantity.of(16, 'MJ/kg'));
    m.setSpecificHeat(Quantity.of(2000, 'J/(kg·K)'));
    m.setThermalConductivity(Quantity.of(0.17, 'W/(m·K)'));
    m.setWaterAbsorptionCapacity(Quantity.of(28, '%'));
    return m;
  }, `/stuff/idea/material/_test/warmwood-${woodSeq}`) as unknown as Material;
  const log = makeStuff(() => {
    const w = new Firewood();
    w.setMass(Quantity.of(2, 'kg'));
    w.setMaterial(mat);
    w.setStampedTemperatureK(600); // > 570 K → auto-ignites
    w.setLastAmbientK(295);
    // ⚠ A `Firewood` is a COMBUSTIBLE, not a Burner: the object IS the
    // fuel, so its own `%` reserve stays (fire plan D16). Only an
    // appliance that HOLDS a fire got a fuel bed.
    w.setReserve(
      new Reserve('fuel', Quantity.of(100, '%'), Quantity.of(100, '%'), 'combustion', null),
    );
    return w;
  });
  log.tryAutoignite();
  return log;
}

function reachable(c: Creature): MqlManyResult {
  const out: Stuff[] = [];
  const self = c as unknown as Stuff;
  if (MixinApi.isContainable(self)) {
    const loc = self.getContainer();
    if (loc && MixinApi.isContainer(loc)) out.push(...loc.getContents());
  }
  return { stuff: out, raw: '' } as unknown as MqlManyResult;
}

/** A frostbitten body in a room with a burning log. */
function frostbitten(withFire = true): { me: Creature; frost: Trauma } {
  const room = makeStuff(() => new Place());
  const me = makeStuff(() => new Creature());
  ContainmentApi.move(me, room);
  if (withFire) ContainmentApi.move(burningLog(), room);
  const frost: Trauma = {
    kind: 'trauma',
    type: 'frostbite',
    site: 'body.arm.left.hand',
    severity: 2,
  };
  me.afflict(frost);
  return { me, frost };
}

beforeEach(() => {
  installV1QuantityMarshallers();
  note = vi.fn();
  silence();
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('WarmController', () => {
  it('⭐⭐ warming frostbite treats it — it reads as rewarmed', async () => {
    const { me, frost } = frostbitten();
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new WarmController()).execute({ source: reachable(me) }, ctx$)))(ctxFor(me));
    expect(frost.dressed).toBe(true);
    expect(frost.careQuality).toBeGreaterThan(0);
  });

  it('⚠ needs a BURNING fire', async () => {
    const { me } = frostbitten(false); // no fire in the room
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new WarmController()).execute({ source: reachable(me) }, ctx$)))(ctxFor(me));
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'no-fire' }),
    );
  });

  it('⚠ refuses a body with nothing warmth would help', async () => {
    const room = makeStuff(() => new Place());
    const me = makeStuff(() => new Creature());
    ContainmentApi.move(me, room);
    ContainmentApi.move(burningLog(), room);
    me.afflict({ kind: 'trauma', type: 'burn', site: 'body.arm.left', severity: 2 });
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new WarmController()).execute({ source: reachable(me) }, ctx$)))(ctxFor(me));
    expect(note).toHaveBeenCalledWith(
      expect.objectContaining({ reason: 'nothing-to-warm' }),
    );
  });

  it('⭐ warms a body DYING of cold out of its window, in the row\'s words (one-clock D2)', async () => {
    await standShippedConditions();
    installCorpseMintStub();
    WorldClockApi._setNowProviderForTesting(() => 100_000);
    const said: string[] = [];
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = (m: unknown) => {
        said.push(Mml.flatten(String(m)));
        return b;
      };
      b.toPeers = () => b;
      b.send = () => {};
      return b as never;
    });
    vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => {
      const file = fileURLToPath(new URL(`../../../../../../../../content/platform/content/reasons/medicine/${code}.yaml`, import.meta.url));
      const row = makeStuff(() => new ReasonCatalogue()).parse(
        parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>,
        `/platform/reasons/medicine/${code}`,
      );
      expect(row.mismatch(facts)).toBeNull();
      return { line: row.say(facts), topic: row.getTopic() };
    });
    const room = makeStuff(() => new Place());
    const me = makeStuff(() => new Creature());
    const augie = makeStuff(() => new Creature());
    augie.setLifecycleState('alive');
    ContainmentApi.move(me, room);
    ContainmentApi.move(augie, room);
    ContainmentApi.move(burningLog(), room);
    augie.afflict({ kind: 'affliction', templatePath: TemplatePaths.thermalHypothermia, stage: 0, elapsed: 0 });
    augie.beginDying('hypothermia', 1800);
    expect(augie.isDying()).toBe(true);
    await ((ctx$) =>
      TestHarnessApi.actAs(ctx$.commandGiver, () =>
        makeStuff(() => new WarmController()).execute({ source: reachable(me), patient: { stuff: augie } } as never, ctx$),
      ))(ctxFor(me));
    expect(augie.isDying()).toBe(false);
    expect(said.at(-1)).toBe(`You wrap ${augie.getPresentation()} close by the fire. It stops shivering toward the end.`);
  });
});
