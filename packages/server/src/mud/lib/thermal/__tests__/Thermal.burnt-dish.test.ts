/**
 * What is in a bowl says it is burnt (food-and-drink, drive step 7): a burnt
 * dish tasted *burnt* and looked only *poor*, because the doneness line is a
 * piece's and a dish is a pool.
 */

import '../../../../test-bootstrap';
import { describe, it, expect } from 'vitest';
import Receptacle from '../../../platform/thing/Receptacle';
import SolidFood from '../../../platform/idea/material/SolidFood';
import { Quantity } from '../../quantity';
import { Mml } from '../../../api/mml';
import type { Stuff } from '../../stuff/Stuff';
import { makeStuff, makeStuffAtPath } from '../../security/__tests__/test-setup';

const LINE = 'What is in it is burnt through, black and bitter.';

function bowlOf(payload: Record<string, unknown>): { look: () => string } {
  const path = `/stuff/idea/material/_test/custard-${Math.random().toString(36).slice(2)}`;
  const custard = makeStuffAtPath(() => {
    const m = new SolidFood();
    m.setName('custard');
    m.setTastes([{ type: 'sweet', amount: 40 }]);
    m.setKinetics([
      { key: 'charring', order: 1, rate: [[480, 0], [900, 1000]], flavor: { after: 0.25, gains: [{ taste: 'burnt', amount: 45 }] } },
    ] as never);
    return m;
  }, path);
  const bowl = makeStuff(() => {
    const b = new Receptacle();
    b.setInteriorCapacity(Quantity.of(0.5, 'L'));
    return b;
  });
  bowl.setBulkMaterial('interior', custard as never);
  bowl.setBulkAmount('interior', Quantity.of(0.4, 'L'));
  bowl.getBulk('interior').setPayload({ makeup: [{ materialPath: path, fraction: 1, ...(payload.changes ? { changes: payload.changes as never } : {}) }] });
  return { look: () => Mml.augment('A bowl.', bowl as unknown as Stuff, bowl as unknown as Stuff) };
}

describe('a burnt dish says so to the eye', () => {
  it('blackened by the working, or left on the fire', () => {
    expect(bowlOf({ changes: { charring: 1 } }).look()).toContain(LINE);
  });

  it('and one that was not burnt, or is only colored, says nothing of it', () => {
    expect(bowlOf({}).look()).not.toContain('burnt');
    expect(bowlOf({ changes: { charring: 0.2 } }).look()).not.toContain('burnt');
  });
});
