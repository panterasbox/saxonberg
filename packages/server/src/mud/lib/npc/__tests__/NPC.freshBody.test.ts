/** A role's body is another one each shift: what a day of work empties is full in it. */
import '../../../../test-bootstrap';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { NPC } from '../NPC';
import { Quantity } from '../../quantity';
import { StuffApi } from '../../../api/stuff';
import { makeStuff } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';

describe('a fresh body', () => {
  beforeEach(() => installV1QuantityMarshallers());
  afterEach(() => StuffApi.clearAll());

  it('⭐ is fed, watered, rested, and has all its salt', () => {
    const body = makeStuff(() => new NPC());
    const read = (): number[] => ['satiation', 'hydration', 'salt', 'sleep'].map((k) => body.getReserve(k)!.current.rawValue());
    for (const key of ['satiation', 'hydration', 'salt', 'sleep']) body.adjustReserve(key, Quantity.of(-60, '%'));
    expect(read().every((n) => n < 50)).toBe(true);
    body.refreshBody();
    expect(read()).toEqual([100, 100, 100, 100]);
  });
});
