/**
 * ⭐ The clothes are read once per held rest read (found by the
 * organism-sleep drive): a metabolic reconcile holds one rest read for every
 * slice, and every slice's heat projection read the clothes again — a jump's
 * drain stalled for half an hour waking people who had slept a day.
 */
import '../../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { Creature } from '../../creature/Creature';
import { StuffApi } from '../../../api/stuff';
import { Quantity } from '../../quantity';
import { makeStuff } from '../../security/__tests__/test-setup';
import type { RestRead } from '../../vitals/Vitals';

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the clothes under a held rest read', () => {
  it('are read once per hold, again for the next hold, and live outside one', () => {
    const c = makeStuff(() => new Creature());
    const read = vi.spyOn(c, 'bodyInsulation').mockReturnValue(Quantity.of(1, 'clo') as never);
    const hold = { phrase: 'on the floor', quality: 1 } as unknown as RestRead;
    c.holdRest(hold);
    for (let i = 0; i < 5; i++) c.insulationClo();
    expect(read).toHaveBeenCalledTimes(1);
    c.holdRest(null);
    c.insulationClo();
    c.insulationClo();
    expect(read).toHaveBeenCalledTimes(3);
    c.holdRest({ ...hold } as RestRead);
    c.insulationClo();
    c.insulationClo();
    expect(read).toHaveBeenCalledTimes(4);
  });
});
