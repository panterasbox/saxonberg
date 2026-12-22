/**
 * ⭐ A person on stage answers needing to go (sanitation D28): the band by
 * the urge (*need* wanted, *now* pressing, idle for a body that makes no
 * waste), and the errand as the body's own answer says — at a toilet,
 * `relieve`; in a restroom outside its stalls, `go <stall>`, `relieve`,
 * `go out`; an elsewhere that points at a place, the post sees it *step away*.
 *
 * The verbs are stubbed (`forceCommand` records the line), so what this file
 * proves is the CHOICE — the verbs themselves are the drive's.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { NPC } from '../NPC';
import Animal from '../../../platform/idea/species/Animal';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { makeStuff, makeStuffAtPath, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../persistence/__tests__/quantity-marshaller-test-helpers';
import { Quantity } from '../../quantity';
import type { ExcretionPlan, ExcretionRefusal } from '../../metabolism/Elimination';

let seq = 0;

describe('a person on stage answers needing to go', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    vi.spyOn(AppApi, 'setting').mockImplementation(() => '');
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  function person(makesWaste = true): { p: NPC; lines: string[] } {
    const s = makeStuff(() => new Animal());
    stampTemplatePathForTest(s, `/stuff/idea/species/test/npc-relief-${seq++}`);
    const p = makeStuffAtPath(() => new NPC(), `/test/npc-relief/agent/hand-${seq++}`) as NPC;
    if (makesWaste) p.setSpecies(s);
    p.setMass(Quantity.of(70, 'kg'));
    p.setLifecycleState('alive');
    const lines: string[] = [];
    vi.spyOn(p, 'forceCommand').mockImplementation(async (line: string) => {
      lines.push(line);
      return { ok: true } as never;
    });
    return { p, lines };
  }

  it('the band by the urge: need is wanted, now pressing; nothing due is idle', () => {
    const { p } = person();
    expect(p.discomfort('relief').band).toBe('idle');
    p.setBladderL(0.36);
    expect(p.discomfort('relief').band).toBe('wanted');
    p.setBladderL(0.48);
    expect(p.discomfort('relief').band).toBe('pressing');
    // ⭐ Nothing said: the post sees it step away, not why.
    expect(p.discomfort('relief').because).toBe('');
  });

  it('a body that makes no waste never needs to go (a construct, a shade)', () => {
    const { p } = person(false);
    expect(p.discomfort('relief').band).toBe('idle');
  });

  it('at a toilet it relieves itself, by the verb', async () => {
    const { p, lines } = person();
    p.setBladderL(0.48);
    vi.spyOn(p, 'excretionPlanFor').mockResolvedValue({ ok: true } as unknown as ExcretionPlan);
    expect(await p.seeTo('relief')).toBe(true);
    expect(lines).toEqual(['relieve']);
  });

  it('⭐ in a restroom outside the stalls it goes into one, relieves itself and comes out', async () => {
    const { p, lines } = person();
    p.setBladderL(0.48);
    vi.spyOn(p, 'excretionPlanFor').mockResolvedValue({
      ok: false,
      reason: 'relief-use-stall',
      facts: { stall: 'stall' },
    } as ExcretionRefusal);
    expect(await p.seeTo('relief')).toBe(true);
    expect(lines).toEqual(['go stall', 'relieve', 'go out']);
  });

  it('an elsewhere with no place to point at leaves the need standing', async () => {
    const { p, lines } = person();
    p.setBladderL(0.48);
    vi.spyOn(p, 'excretionPlanFor').mockResolvedValue({
      ok: false,
      reason: 'relief-elsewhere',
      facts: { words: 'The restroom is downstairs.' },
    } as ExcretionRefusal);
    expect(await p.seeTo('relief')).toBe(false);
    expect(lines).toEqual([]);
  });
});
