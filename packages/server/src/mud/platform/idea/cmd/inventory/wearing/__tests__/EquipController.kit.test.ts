/**
 * ⭐⭐ `equip` — the whole kit, in the right order, over time.
 *
 * The three claims the verb exists for, which the per-item layer suite
 * beside this one does not reach:
 *
 *   1. **Bare `equip` dresses you inside-out.** The covering ladder is
 *      engine knowledge; a player was rediscovering it one refusal at a
 *      time. Here a shirt and a cuirass go on in the wrong order and
 *      come out right.
 *   2. **Layers CHAIN.** Each is an engagement occupying `hands`, so
 *      firing them in a loop earns `engagement-conflict` and dresses you
 *      in exactly one garment. (Measured — it did, before the chain.)
 *   3. **`--from` reaches into a container**, which is the only
 *      genuinely new capability: `wear` was `scope: inventory`, so
 *      getting dressed out of a wardrobe was six `get`s first.
 *
 * Plus `unequip`, which peels outermost-first for the same reason.
 */

import '../../../../../../../test-bootstrap';
import { beforeEach, describe, it, expect, afterEach, vi } from 'vitest';
import { MessageApi } from '../../../../../../api/message';
import EquipController from '../EquipController';
import UnequipController from '../UnequipController';
import RemoveController from '../RemoveController';
import WearController from '../WearController';
import WieldController from '../WieldController';
import { WearableMixin } from '../../../../../../lib/slot/Wearable';
import { WieldableMixin } from '../../../../../../lib/slot/Wieldable';
import { SlottableMixin } from '../../../../../../lib/slot/Slottable';
import { WardrobeMixin } from '../../../../../../lib/slot/Wardrobe';
import { ConstructedMixin } from '../../../../../../lib/material/Constructed';
import { ContainableMixin } from '../../../../../../lib/spatial/Containable';
import { ContainerMixin } from '../../../../../../lib/spatial/Container';
import { CommandGiverMixin } from '../../../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../../../lib/message/Sensor';
import Good from '../../../../../../lib/stuff/Good';
import Place from '../../../../../../lib/stuff/Place';
import { Character } from '../../../../../../lib/character/Character';
import Species from '../../../../../../lib/species/Species';
import BodyPlan from '../../../../species/BodyPlan';
import { Construction } from '../../../../../../lib/material/Construction';
import { StuffApi } from '../../../../../../api/stuff';
import { ContainmentApi } from '../../../../../../api/containment';
import { WorldClockApi } from '../../../../../../api/worldclock';
import { SchedulerApi } from '../../../../../../api/scheduler';
import { EventApi } from '../../../../../../api/event';
import EventRegistry from '../../../../registry/EventRegistry';
import { CommandApi, type CommandContext } from '../../../../../../api/command';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import {
  makeStuff,
  stampTemplatePathForTest,
} from '../../../../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { rememberFabric, forgetFabrics, fabricPath } from '../../../../../../lib/material/__tests__/fabrics';
import { standMaterials, TEST_TISSUES } from '../../../../../../lib/material/__tests__/materials';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { setFlatParts } from '../../../../../../lib/species/__tests__/flat-body';

beforeEach(() => {
  standMaterials(TEST_TISSUES); // body-plan tissues (load-on-use W8)
});

class Garment extends WearableMixin(
  SlottableMixin(ConstructedMixin(ContainableMixin(Good))),
) {
  static _mixinName = 'Garment';
}

class Wearer extends WardrobeMixin(
  SensorMixin(CommandGiverMixin(ContainerMixin(Character))),
) {
  static _mixinName = 'Wearer';
}

/**
 * ⭐ Wearable AND wieldable — a gauntlet, a bracer, a buckler on a
 * strap. The only object for which the invoked VERB is real input.
 */
class Gauntlet extends WieldableMixin(
  WearableMixin(SlottableMixin(ConstructedMixin(ContainableMixin(Good)))),
) {
  static _mixinName = 'Gauntlet';
}

/** A plain box to dress out of — the wardrobe stand-in. */
class Chest extends ContainerMixin(ContainableMixin(Good)) {
  static _mixinName = 'Chest';
}

let seq = 0;
let clockNow = 1000;

function standUp(): { body: Wearer; loc: Place; plan: string } {
  installV1QuantityMarshallers();
  WorldClockApi._resetForTesting();
  WorldClockApi._setNowProviderForTesting(() => clockNow);
  WorldClockApi.setScale(1);
  SchedulerApi._clearAllForTesting();
  const reg = makeStuff(() => new EventRegistry());
  stampTemplatePathForTest(reg as never, '/platform/idea/registry/EventRegistry');
  EventApi._setRegistryForTesting(reg as never);

  // ⚠ Only `woven` is registered: `plate` is already a KERNEL covering
  // form (the closed `as const`), and re-registering it throws. The
  // pack-supplied fabric and the kernel form together are exactly the
  // two-source shape the ladder reads.
  rememberFabric({
    key: 'woven',
    layerBand: 0,
    loft: 0.1,
    weaveDensity: 0.7,
    drape: 0.5,
  });

  // ⚠ The fixture shape the layer suite already proves out: the plan and
  // the species are STAMPED rather than created-at-path, and the plan
  // needs `bodyParts` for the covering reads.
  const n = (seq += 1);
  const plan = makeStuff(() => new BodyPlan());
  plan.setName(`kit-${n}`);
  plan.setSlots([
    { name: 'torso', accepts: 'WearableMixin', capacity: 4, covers: ['body.torso'] },
  ]);
  setFlatParts(plan, [
    {
      key: 'body.torso',
      parent: null,
      tissues: [{ tissuePath: '/stuff/idea/material/tissue/flesh', share: 1.0 }],
    },
  ]);
  const planPath = `/stuff/idea/species/BodyPlan/kit-${n}`;
  stampTemplatePathForTest(plan, planPath);

  const species = makeStuff(() => new Species());
  species.setBodyPlan(plan);
  stampTemplatePathForTest(species, `/stuff/idea/species/test/kit-${n}`);

  const body = makeStuff(() => new Wearer());
  body.setSpecies(species);

  const loc = makeStuff(() => new Place());
  ContainmentApi.move(body as never, loc as never);
  return { body, loc, plan: planPath };
}

function garment(plan: string, fabric: string, keyword: string): Garment {
  const g = makeStuff(() => new Garment());
  g.setPrimaryKeyword(keyword);
  g.setKeywords([keyword]);
  g.setShortDescription(`a ${keyword}`);
  g.setConstructionForm(fabric);
  g.setSlotClaims({ [plan]: ['torso'] });
  stampTemplatePathForTest(g, `/stuff/thing/kit-${(seq += 1)}-${keyword}`);
  return g;
}

function ctx(body: Wearer, loc: Place, verb = 'equip'): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: body as never,
    location: loc as never,
    commandSource: body as never,
    commandText: verb,
    executionId: 't',
    commandId: 't',
    verb,
    command: CommandDefinition.fromYaml(
      `verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`,
      '<test>',
    ),
  });
}

/** Let a whole CHAIN of dressing steps unwind. */
async function settle(): Promise<void> {
  for (let i = 0; i < 10; i++) {
    clockNow += 10 * 60_000;
    WorldClockApi._advanceForTesting(10 * 60_000);
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

function worn(body: Wearer): string[] {
  return [...body.wornStack()].map(
    (g) => (g as unknown as Garment).getPrimaryKeyword() ?? '',
  );
}

afterEach(() => {
  forgetFabrics();
  SchedulerApi._clearAllForTesting();
  WorldClockApi._resetForTesting();
  StuffApi.clearAll();
});

describe('bare `equip` — the whole kit', () => {
  it('⭐⭐ dresses INSIDE-OUT however the pieces are ordered in the pack', async () => {
    const { body, loc, plan } = standUp();
    // Deliberately the wrong way round in the inventory: the plate is
    // picked up first, so a naive walk would try it first and then
    // refuse the shirt for ever.
    const cuirass = garment(plan, 'plate', 'cuirass');
    const shirt = garment(plan, fabricPath('woven'), 'shirt');
    ContainmentApi.move(cuirass as never, body as never);
    ContainmentApi.move(shirt as never, body as never);

    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new EquipController()).execute({} as never, ctx$)))(ctx(body, loc));
    await settle();

    // `wornStack()` is outermost-first, so the plate on top and the
    // shirt underneath is the correct answer.
    expect(worn(body)).toEqual(['cuirass', 'shirt']);
  });

  it('⚠⚠ puts on EVERY layer — the chain, not a loop', async () => {
    /*
     * Each layer occupies `hands`. An earlier draft fired them back to
     * back and the second earned `engagement-conflict`: you ended up in
     * one garment and were told your hands were full of the rest. Three
     * pieces landing is the regression guard for that.
     */
    const { body, loc, plan } = standUp();
    for (const kw of ['shirt', 'jerkin', 'cloak']) {
      ContainmentApi.move(garment(plan, fabricPath('woven'), kw) as never, body as never);
    }
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new EquipController()).execute({} as never, ctx$)))(ctx(body, loc));
    await settle();
    expect(worn(body).sort()).toEqual(['cloak', 'jerkin', 'shirt']);
  });

  it('⭐ C44: what is already on is not pooled — no "nowhere left to put it" for your own coat', async () => {
    const { body, loc, plan } = standUp();
    const shirt = garment(plan, fabricPath('woven'), 'shirt');
    ContainmentApi.move(shirt as never, body as never);
    body.occupyAll(shirt as never, ['torso']);
    const cloak = garment(plan, fabricPath('woven'), 'cloak');
    ContainmentApi.move(cloak as never, body as never);
    const lines: string[] = [];
    const spy = vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = (m: unknown) => {
        lines.push(String(m));
        return b;
      };
      b.toPeers = () => b;
      b.send = () => {};
      return b as never;
    });
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new EquipController()).execute({} as never, ctx$)))(ctx(body, loc));
    await settle();
    spy.mockRestore();
    expect(worn(body).sort()).toEqual(['cloak', 'shirt']);
    expect(lines.join(' ')).not.toMatch(/leave/);
  });

  it('⭐ C43: `wear` of a thing already on says so', async () => {
    const { body, loc, plan } = standUp();
    const shirt = garment(plan, fabricPath('woven'), 'shirt');
    ContainmentApi.move(shirt as never, body as never);
    body.occupyAll(shirt as never, ['torso']);
    const c = ctx(body, loc, 'wear');
    await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new WearController()).execute(
      { target: { stuff: shirt as never, raw: 'shirt' } } as never,
      c,
    ));
    expect(
      c.getNotes().some((n) => (n as { reason?: string }).reason === 'already-worn'),
    ).toBe(true);
  });

  it('says so when there is nothing to put on', async () => {
    const { body, loc } = standUp();
    const c = ctx(body, loc);
    await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new EquipController()).execute({} as never, c));
    await settle();
    expect(
      c.getNotes().some(
        (n) => (n as { reason?: string }).reason === 'nothing-to-equip',
      ),
    ).toBe(true);
  });
});

describe('⭐ `--from` — dressing out of a container', () => {
  it('reaches into a chest, which `wear` could never do', async () => {
    const { body, loc, plan } = standUp();
    const chest = makeStuff(() => new Chest());
    ContainmentApi.move(chest as never, loc as never);
    const shirt = garment(plan, fabricPath('woven'), 'shirt');
    ContainmentApi.move(shirt as never, chest as never);
    // It starts in the CHEST, not in the hands — the old verb's
    // `mustBeInInventory` would have refused this outright.
    expect(shirt.getContainer()).toBe(chest);

    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new EquipController()).execute({ from: { stuff: chest as never, raw: 'chest' } } as never, ctx$)))(ctx(body, loc));
    await settle();
    expect(worn(body)).toEqual(['shirt']);
  });

  it('⭐ C42: a piece the body refuses STAYS in the chest — refused before it moves', async () => {
    const { body, loc } = standUp();
    const chest = makeStuff(() => new Chest());
    ContainmentApi.move(chest as never, loc as never);
    // Cut for a body plan this one does not have: no slot for it.
    const odd = garment('/stuff/idea/bodyplan/_test/elsewhere', fabricPath('woven'), 'tabard');
    ContainmentApi.move(odd as never, chest as never);
    const c = ctx(body, loc);
    await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new EquipController()).execute(
      {
        target: { stuff: odd as never, raw: 'tabard' },
        from: { stuff: chest as never, raw: 'chest' },
      } as never,
      c,
    ));
    await settle();
    expect(odd.getContainer()).toBe(chest);
    expect(c.getNotes().map((n) => (n as { reason?: string }).reason)).toEqual(['wrong-fit']);
  });
});

describe('`unequip`', () => {
  it('⭐ C53: the strip CHAINS — each layer takes its own time', async () => {
    const { body, loc, plan } = standUp();
    for (const kw of ['shirt', 'jerkin', 'cloak']) {
      const g = garment(plan, fabricPath('woven'), kw);
      ContainmentApi.move(g as never, body as never);
      body.occupyAll(g as never, ['torso']);
    }
    expect(worn(body)).toHaveLength(3);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new UnequipController()).execute({} as never, ctx$)))(ctx(body, loc));
    // One layer is coming off; the other two wait their turn.
    expect(worn(body)).toHaveLength(2);
    await settle();
    expect(worn(body)).toEqual([]);
  });

  it('⭐ peels OUTERMOST-first — you cannot pull a shirt out from under plate', async () => {
    const { body, loc, plan } = standUp();
    const shirt = garment(plan, fabricPath('woven'), 'shirt');
    const cuirass = garment(plan, 'plate', 'cuirass');
    ContainmentApi.move(shirt as never, body as never);
    ContainmentApi.move(cuirass as never, body as never);
    body.occupyAll(shirt as never, ['torso']);
    body.occupyAll(cuirass as never, ['torso']);
    expect(worn(body)).toEqual(['cuirass', 'shirt']);

    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new UnequipController()).execute({} as never, ctx$)))(ctx(body, loc));
    await settle();
    expect(worn(body)).toEqual([]);
  });

  it('⭐⭐ `wear` lands after the controller is gone (the dispatcher destructs it)', async () => {
    const { body, loc, plan } = standUp();
    const shirt = garment(plan, fabricPath('woven'), 'shirt');
    ContainmentApi.move(shirt as never, body as never);
    const ctrl = makeStuff(() => new WearController());
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => ctrl.execute({ target: { stuff: shirt as never, raw: 'shirt' } } as never, ctx$)))(ctx(body, loc, 'wear'));
    // ⚠ What `_executeOne` does in its `finally`, before any dressing
    // step can complete: a completion that called back into the
    // controller ran on a dead proxy and nothing went on.
    StuffApi.destruct(ctrl);
    await settle();
    expect(worn(body)).toEqual(['shirt']);
  });

  it('⚠ `remove apron` with no apron on is a refusal, never a strip (the drive)', async () => {
    const { body, loc, plan } = standUp();
    const shirt = garment(plan, fabricPath('woven'), 'shirt');
    ContainmentApi.move(shirt as never, body as never);
    body.occupyAll(shirt as never, ['torso']);
    const c = ctx(body, loc, 'remove');
    await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new UnequipController()).execute({ manner: 'apron' } as never, c));
    await settle();
    expect(worn(body)).toEqual(['shirt']);
    expect(
      c.getNotes().some((n) => (n as { reason?: string }).reason === 'not-worn'),
    ).toBe(true);
  });

  it('⚠ `remove shirt` naming nothing you have is a refusal, never a strip (the drive)', async () => {
    const { body, loc, plan } = standUp();
    const shirt = garment(plan, fabricPath('woven'), 'shirt');
    ContainmentApi.move(shirt as never, body as never);
    body.occupyAll(shirt as never, ['torso']);
    const c = ctx(body, loc, 'remove');
    // The binder's shape for a named word that matched nothing.
    await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new RemoveController()).execute(
      { target: { raw: 'coat', stuff: null } } as never,
      c,
    ));
    await settle();
    expect(worn(body)).toEqual(['shirt']);
    expect(
      c.getNotes().some((n) => (n as { reason?: string }).reason === 'not-worn'),
    ).toBe(true);
  });

  it('refuses readably with nothing on', async () => {
    const { body, loc } = standUp();
    const c = ctx(body, loc);
    await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new UnequipController()).execute({} as never, c));
    expect(
      c.getNotes().some(
        (n) => (n as { reason?: string }).reason === 'nothing-worn',
      ),
    ).toBe(true);
  });
});

describe('⭐⭐ the VERB is real input — `wear` vs `wield` on one object', () => {
  /*
   * The behavioural half of "keep the verbs distinct". A gauntlet is
   * `Wearable` and `Wieldable` both, and only the word the player typed
   * says which they meant. The gates follow the READING: fit and the
   * covering ladder belong to the worn one, and a thing taken up in the
   * hand is not covering anything, so neither has a vote.
   *
   * ⚠ Had the verbs been collapsed into `equip` as aliases, there would
   * be no word to read — one arg spanning both mixins gives the
   * controller no way to tell the two intentions apart.
   */
  function armoured(): { body: Wearer; loc: Place; gauntlet: Gauntlet } {
    const { body, loc, plan } = standUp();
    // Plate on the torso first: band 3, so nothing woven goes over it.
    const cuirass = garment(plan, 'plate', 'cuirass');
    ContainmentApi.move(cuirass as never, body as never);
    body.occupyAll(cuirass as never, ['torso']);

    const gauntlet = makeStuff(() => new Gauntlet());
    gauntlet.setPrimaryKeyword('gauntlet');
    gauntlet.setKeywords(['gauntlet']);
    gauntlet.setShortDescription('a gauntlet');
    gauntlet.setConstructionForm(fabricPath('woven'));
    gauntlet.setSlotClaims({ [plan]: ['torso'] });
    stampTemplatePathForTest(gauntlet, `/stuff/thing/kit-${(seq += 1)}-gaunt`);
    ContainmentApi.move(gauntlet as never, body as never);
    return { body, loc, gauntlet };
  }

  it('⚠ `wear` runs the covering ladder and refuses under the plate', async () => {
    const { body, loc, gauntlet } = armoured();
    const c = ctx(body, loc, 'wear');
    await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new WearController()).execute(
      { target: { stuff: gauntlet as never, raw: 'gauntlet' } } as never,
      c,
    ));
    await settle();
    expect(
      c.getNotes().some(
        (n) => (n as { reason?: string }).reason === 'layer-order',
      ),
    ).toBe(true);
    expect(worn(body)).toEqual(['cuirass']);
  });

  it('⭐ `wield` skips it — a thing in your hand covers nothing', async () => {
    const { body, loc, gauntlet } = armoured();
    const c = ctx(body, loc, 'wield');
    await TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new WieldController()).execute(
      { target: { stuff: gauntlet as never, raw: 'gauntlet' } } as never,
      c,
    ));
    await settle();
    expect(
      c.getNotes().some(
        (n) => (n as { reason?: string }).reason === 'layer-order',
      ),
    ).toBe(false);
    expect(worn(body).sort()).toEqual(['cuirass', 'gauntlet']);
  });
});
