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
    stampTemplatePathForTest(s, `/nature/idea/species/test/npc-relief-${seq++}`);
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

  it('⭐ in a restroom outside the stalls it goes into one, relieves itself and comes out — one act a beat (finalize audit)', async () => {
    const { p, lines } = person();
    p.setBladderL(0.48);
    const plan = vi.spyOn(p, 'excretionPlanFor').mockResolvedValue({
      ok: false,
      reason: 'relief-use-stall',
      facts: { stall: 'stall' },
    } as ExcretionRefusal);
    // Beat 1: into the stall, and nothing typed behind it.
    expect(await p.seeTo('relief')).toBe(true);
    expect(lines).toEqual(['go stall']);
    // Beat 2: at the toilet now — `relieve`, never cut short by a `go out`.
    plan.mockResolvedValue({ ok: true } as unknown as ExcretionPlan);
    expect(await p.seeTo('relief')).toBe(true);
    expect(lines).toEqual(['go stall', 'relieve']);
    // The errand is not done until it is out: the way back presses.
    expect(p.isAwayForRelief()).toBe(true);
    // Beat 3: out of the stall.
    expect(await p.returnFromFending()).toBe(true);
    expect(lines).toEqual(['go stall', 'relieve', 'go out']);
    // Beat 4: no wash asked for here, and nowhere it came from — done.
    await p.returnFromFending();
    expect(lines).toEqual(['go stall', 'relieve', 'go out']);
    expect(p.isAwayForRelief()).toBe(false);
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

  it('⭐ a restroom errand ends when it is done: cold or not, it goes back to its post (W10)', async () => {
    const { p } = person();
    const { default: Location } = await import('../../place/Location');
    const { ContainmentApi } = await import('../../../api/containment');
    const { Urgency } = await import('../../behavior/Urgency');
    const { brain } = await import('../../behavior/fends');
    const post = makeStuffAtPath(() => new Location(), '/test/npc-relief/place/office');
    ContainmentApi.move(p as never, post as never);
    p.setBladderL(0.48);
    vi.spyOn(p, 'excretionPlanFor').mockResolvedValue({
      ok: false,
      reason: 'relief-through-door',
      facts: { way: 'restroom' },
    } as ExcretionRefusal);
    expect(await p.seeTo('relief')).toBe(true);
    // Through the door (the verb is stubbed: the body is put where it went).
    expect(p.isAwayForRelief()).toBe(false);
    const restroom = makeStuffAtPath(() => new Location(), '/test/npc-relief/place/restroom');
    ContainmentApi.move(p as never, restroom as never);
    expect(p.isAwayForRelief()).toBe(true);
    // Gone: only the cold of the place it stands in presses now.
    vi.spyOn(p, 'worstDiscomfort').mockReturnValue({ kind: 'cold', urgency: new Urgency('wanted') });
    const back = vi.spyOn(p, 'returnFromFending').mockResolvedValue(true);
    const seeTo = vi.spyOn(p, 'seeTo');
    const ctx = { host: p } as never;
    expect(brain.urgency(ctx).because).toBe('goes back to work');
    await brain.act(ctx);
    expect(back).toHaveBeenCalledTimes(1);
    expect(seeTo).not.toHaveBeenCalled();
  });

  it('⭐ it washes when its WORK says staff wash, though its post does not (Dave keeps the office; the bar says it) (W10)', async () => {
    const { p, lines } = person();
    p.setBladderL(0.48);
    vi.spyOn(p, 'excretionPlanFor').mockResolvedValue({ ok: true } as unknown as ExcretionPlan);
    vi.spyOn(p, 'washesForWork').mockResolvedValue(true);
    expect(await p.seeTo('relief')).toBe(true);
    expect(lines).toEqual(['relieve']);
    // The wash is the next beat's (one act a beat, finalize audit).
    expect(await p.returnFromFending()).toBe(true);
    expect(lines).toEqual(['relieve', 'wash']);
  });
});
