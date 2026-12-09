/**
 * Hitch / Unhitch controllers + the hands-on-cart guard. Exercises the
 * self-haul and harness paths, the already-hitched / hands-full declines,
 * and the wield-while-hauling block.
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import HitchController from '../HitchController';
import UnhitchController from '../UnhitchController';
import EquipController from '../../inventory/wearing/EquipController';
import Place from '../../../../../lib/stuff/Place';
import { Stuff } from '../../../../../lib/stuff/Stuff';
import { StuffApi } from '../../../../../api/stuff';
import { ContainmentApi } from '../../../../../api/containment';
import { CommandApi, type CommandContext } from '../../../../../api/command';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import type { MqlOneResult } from '../../../../../api/mql';
import { installV1QuantityMarshallers } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { makeStuff } from '../../../../../lib/security/__tests__/test-setup';
import {
  cart,
  haulingBearer,
  type HaulingBearer,
} from '../../../../../lib/slot/__tests__/haulage-fixtures';
import {
  heldThing,
  equip,
} from '../../../../../lib/encumbrance/__tests__/encumbrance-fixtures';
import { TestHarnessApi } from '../../../../../api/test-harness';

function one(stuff: Stuff | null, raw: string): MqlOneResult {
  return { stuff, raw } as MqlOneResult;
}

function ctxFor(giver: HaulingBearer, loc: Place, verb: string): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: loc as never,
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

function placedBearer(): { giver: HaulingBearer; loc: Place } {
  const loc = makeStuff(() => new Place());
  const giver = haulingBearer(70);
  ContainmentApi.move(giver, loc);
  return { giver, loc };
}

describe('HitchController', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it('self-haul: giver takes hold of the cart', async () => {
    const { giver, loc } = placedBearer();
    const c = cart();
    ContainmentApi.move(c, loc);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new HitchController()).execute({ target: one(c, 'cart') }, ctx$)))(ctxFor(giver, loc, 'hitch'));
    expect(giver.isHitched()).toBe(true);
    expect(c.getHauledBy()).toBe(giver);
  });

  it('self-haul declined when already hitched', async () => {
    const { giver, loc } = placedBearer();
    const a = cart();
    const b = cart();
    giver.hitch(a);
    const ctx = ctxFor(giver, loc, 'hitch');
    await TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new HitchController()).execute({ target: one(b, 'cart') }, ctx));
    expect(giver.getHauledCart()).toBe(a); // unchanged
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'controller-rejected', reason: 'already-hitched' }),
    );
  });

  it('self-haul declined when hands are full (wielding)', async () => {
    const { giver, loc } = placedBearer();
    const c = cart();
    equip(giver, heldThing(1), 'hand:left'); // occupy a Wieldable slot
    const ctx = ctxFor(giver, loc, 'hitch');
    await TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new HitchController()).execute({ target: one(c, 'cart') }, ctx));
    expect(giver.isHitched()).toBe(false);
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'controller-rejected', reason: 'hands-on-cart' }),
    );
  });

  it('harness: hitches the cart to a draft beast, rider hands stay free', async () => {
    const { giver, loc } = placedBearer();
    const beast = haulingBearer(400); // a strong puller
    ContainmentApi.move(beast, loc);
    const c = cart();
    ContainmentApi.move(c, loc);
    await ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new HitchController()).execute({ target: one(c, 'cart'), mount: one(beast, 'beast') }, ctx$)))(ctxFor(giver, loc, 'hitch'));
    expect(beast.isHitched()).toBe(true);
    expect(c.getHauledBy()).toBe(beast);
    expect(giver.isHitched()).toBe(false); // the rider isn't the hauler
  });
});

describe('UnhitchController', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it('bare unhitch drops the giver own cart', () => {
    const { giver, loc } = placedBearer();
    const c = cart();
    giver.hitch(c);
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new UnhitchController()).execute({}, ctx$)))(ctxFor(giver, loc, 'unhitch'));
    expect(giver.isHitched()).toBe(false);
    expect(c.getHauledBy()).toBeNull();
  });

  it('unhitch <beast> releases the cart the beast pulls', () => {
    const { giver, loc } = placedBearer();
    const beast = haulingBearer(400);
    ContainmentApi.move(beast, loc);
    const c = cart();
    beast.hitch(c);
    ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new UnhitchController()).execute({ target: one(beast, 'beast') }, ctx$)))(ctxFor(giver, loc, 'unhitch'));
    expect(beast.isHitched()).toBe(false);
    expect(c.getHauledBy()).toBeNull();
  });

  it('declines when nothing is hitched', () => {
    const { giver, loc } = placedBearer();
    const ctx = ctxFor(giver, loc, 'unhitch');
    TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new UnhitchController()).execute({}, ctx));
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'controller-rejected', reason: 'not-hitched' }),
    );
  });
});

describe('hands-on-cart guard — wield while hauling', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it('wield is declined while the giver hauls a cart', () => {
    const { giver, loc } = placedBearer();
    const c = cart();
    giver.hitch(c);
    const sword = heldThing(1);
    // On the floor at their feet (the flip, W7: nothing loose on a body).
    ContainmentApi.move(sword, loc);
    const ctx = ctxFor(giver, loc, 'wield');
    TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new EquipController()).execute({ target: one(sword, 'sword') }, ctx));
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'controller-rejected', reason: 'hands-hauling' }),
    );
  });
});
