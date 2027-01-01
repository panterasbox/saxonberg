/**
 * ⭐⭐⭐ A carcass REDUCES — a side can be worked to order.
 *
 * Take the loin to sell and leave the rest hanging, which is how a shop
 * behaves. It also gives partial breakdown and trimming with **no second
 * verb**, and makes the lens-4 choice real: prime to the inn, or keep it.
 *
 * ⚠ Two lists, because the two things differ: a MUSCLE is gone from the
 * animal, while a hide or the offal is a LINE that has been taken.
 */

import '../../../../test-bootstrap';
import { beforeEach, describe, it, expect, afterEach } from 'vitest';
import Corpse from '../Corpse';
import { StuffApi } from '../../../api/stuff';
import { Quantity } from '../../../lib/quantity';
import { makeStuff } from '../../../lib/security/__tests__/test-setup';
import { standMaterials, TEST_TISSUES } from '../../../lib/material/__tests__/materials';

beforeEach(() => {
  standMaterials(TEST_TISSUES); // body-plan tissues (load-on-use W8)
});

afterEach(() => StuffApi.clearAll());

const LOIN = '/nature/idea/material/tissue/muscles/loin';
const SHANK = '/nature/idea/material/tissue/muscles/shank';
const HIDE = '/trade/ranching/thing/hide';

describe('Corpse — the reducing carcass', () => {
  it('⭐ starts whole', () => {
    const body = makeStuff(() => new Corpse());
    expect(body.hasTissue(LOIN)).toBe(true);
    expect(body.hasLine(HIDE)).toBe(true);
    expect(body.getTakenTissues()).toEqual([]);
  });

  it('⭐⭐ a taken muscle cannot be taken again', () => {
    const body = makeStuff(() => new Corpse());
    body.markTissuesTaken([LOIN]);
    expect(body.hasTissue(LOIN)).toBe(false);
    // ⭐ And the rest of the animal is untouched — that is the point.
    expect(body.hasTissue(SHANK)).toBe(true);
  });

  it('a taken line cannot be taken again, and lines are separate from tissues', () => {
    const body = makeStuff(() => new Corpse());
    body.markLineTaken(HIDE);
    expect(body.hasLine(HIDE)).toBe(false);
    expect(body.hasTissue(HIDE)).toBe(true); // a different question
  });

  it('marking is idempotent — butchering twice does not double the list', () => {
    const body = makeStuff(() => new Corpse());
    body.markTissuesTaken([LOIN, LOIN]);
    body.markTissuesTaken([LOIN]);
    body.markLineTaken(HIDE);
    body.markLineTaken(HIDE);
    expect(body.getTakenTissues()).toEqual([LOIN]);
    expect(body.getTakenLines()).toEqual([HIDE]);
  });

  it('⭐ the carcass shrinks as the cuts come off, and its whole stays recoverable', async () => {
    const body = makeStuff(() => new Corpse());
    body.setMass(Quantity.of(500, 'kg'));
    const ledger = (await body.butcherPlanFor(body, [])).facts;
    expect(ledger.takenKg).toBe(0);
    ledger.take({ cut: HIDE, tissues: [] }, 40);
    ledger.take({ cut: '/x/loin', tissues: [LOIN] }, 25);
    expect(body.getMass().rawValue()).toBe(435);
    // The next butchering sees what is off, so the body's shares stay of the whole.
    const next = (await body.butcherPlanFor(body, [])).facts;
    expect(next.takenKg + body.getMass().rawValue()).toBe(500);
    // A carcass never weighs less than nothing.
    next.take({ cut: '/x/rest', tissues: [SHANK] }, 9_999);
    expect(body.getMass().rawValue()).toBe(0);
  });
});
