/**
 * FerryExit — ⭐ a crossing that is a boat (river D31): she must lie at
 * this landing, the river must let her across, the fare is the
 * ferryman's, and the glide lands a hand who knows at the far landing and
 * one who does not downstream of it.
 */
import '@saxonberg/server/test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { MixinApi } from '@saxonberg/server/mud/api/mixin';
import { ContainmentApi } from '@saxonberg/server/mud/api/containment';
import { EmploymentApi } from '@saxonberg/server/mud/api/employment';
import { MessageApi } from '@saxonberg/server/mud/api/message';
import { CommandApi } from '@saxonberg/server/mud/api/command';
import { BankingApi, Money } from '@saxonberg/server/mud/api/banking';
import { makeStuff } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import FerryExit from '../idea/FerryExit';
import { Refusal } from '@saxonberg/server/mud/lib/errors';
import FerryService from '../idea/FerryService';
import type { Stuff } from '@saxonberg/server/mud/lib/stuff/Stuff';

const FERRY = '/system/transport/thing/ferry';

let current = 0.5;
let contents: Stuff[] = [];
const ferry = { getTemplatePath: () => FERRY, stuffId: 'ferry' } as unknown as Stuff;
const landing = { getTemplatePath: () => '/here', getContents: () => contents } as unknown as Stuff;
const far = { getTemplatePath: () => '/there', getFrameSite: () => ({ frame: '/stuff/idea/Watercourse/kestrel', cite: 'confluence+0.4,right' }) } as unknown as Stuff;
const stop = { stuffId: 'stop' } as unknown as Stuff;
const moves: Array<[string, string]> = [];

function exitFor(): FerryExit {
  const e = makeStuff(() => new FerryExit());
  e.setFerry(FERRY);
  e.setHouse('/house');
  e.setFareMinor(2);
  e.setCrossesAt({ frame: '/stuff/idea/Watercourse/kestrel', cite: 'confluence+0.4' });
  vi.spyOn(e, 'getSource').mockReturnValue(landing as never);
  // Nobody has stood the far landing: only the act's own fetch answers.
  vi.spyOn(e, 'getDestination').mockImplementation(() => {
    throw new Error('the far landing does not stand');
  });
  vi.spyOn(e, 'resolveDestination').mockResolvedValue(far as never);
  return e;
}

function person(id: string, band = 'untrained', job: unknown = null): Stuff {
  return {
    stuffId: id,
    getPresentation: () => id,
    competenceBandFor: async () => band,
    getEmployment: () => job,
    // Nowhere in this stub world: the movement lines (W9) have no room to say them in.
    getContainer: () => null,
  } as unknown as Stuff;
}

beforeEach(() => {
  current = 0.5;
  contents = [ferry];
  moves.length = 0;
  vi.spyOn(MixinApi, 'isContainer').mockImplementation(((x: unknown) => x === landing || x === stop) as never);
  vi.spyOn(MixinApi, 'isContainable').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isAdvancing').mockReturnValue(true);
  vi.spyOn(MixinApi, 'isFrameSited').mockImplementation(((x: unknown) => x === far) as never);
  vi.spyOn(MixinApi, 'isEmployed').mockImplementation(((x: { getEmployment?: () => unknown }) => x.getEmployment?.() != null) as never);
  vi.spyOn(ContainmentApi, 'move').mockImplementation(((t: Stuff, to: Stuff) => {
    moves.push([t.stuffId, (to as unknown as { stuffId?: string }).stuffId ?? (to.getTemplatePath?.() ?? '?')]);
  }) as never);
  vi.spyOn(MessageApi, 'scene').mockImplementation((() => {
    const c = { topic: () => c, toSelf: () => c, send: () => undefined };
    return c;
  }) as never);
  // The river frame (the kernel's `LineFrame`): the water at the crossing,
  // where a landing stands, and the shallows a drifting ferry lands in.
  const river = {
    waterAt: async () => ({ currentMps: current, widthM: 90, depthM: 2 }),
    locate: async (cite: string) => ({ course: 'kestrel', km: 8.6, across: cite.endsWith(',right') ? 85 : 0 }),
    shallowsAt: async () => stop,
  };
  vi.spyOn(MixinApi, 'isLineFrame').mockImplementation(((x: unknown) => x === river) as never);
  vi.spyOn(StuffApi, 'singleton').mockImplementation((async (p: string) => {
    if (p === '/stuff/idea/Watercourse/kestrel') return river;
    throw new Error(p);
  }) as never);
});

afterEach(() => vi.restoreAllMocks());

describe('⭐ to the timetable (W12)', () => {
  function timetabled(phase: string, next: number | null): FerryExit {
    const e = exitFor();
    e.setService('/svc');
    const svc = Object.assign(Object.create(FerryService.prototype), {
      isTimetabled: () => phase !== 'on-call',
      boardingAt: (l: string) => phase === `boarding:${l}`,
      nextDepartureFrom: () => next,
      clockWords: () => '07:00',
    });
    vi.spyOn(e, 'liveService').mockResolvedValue(svc);
    return e;
  }

  it('in its hours a passenger boards only when boarding is called here, and is told the next boat', async () => {
    const no = await timetabled('alongside:/there', 25_200).canTraverse(person('me') as never);
    expect(no).toMatchObject({ ok: false, reason: expect.stringMatching(/next boat from here leaves at 07:00/) });
    const none = await timetabled('alongside:/there', null).canTraverse(person('me') as never);
    expect(none).toMatchObject({ ok: false, reason: expect.stringMatching(/no more boats/) });
    const yes = await timetabled('boarding:/here', 25_200).canTraverse(person('me') as never);
    expect(yes.ok).toBe(true);
  });

  it('the house’s ferryman runs it, and is never held to it', async () => {
    const g = await timetabled('alongside:/there', 25_200).canTraverse(
      person('orrin', 'expert', { positionKey: 'ferryman', status: 'on-shift' }) as never,
    );
    expect(g.ok).toBe(true);
  });
});

describe('FerryExit (river D31)', () => {
  it('⭐ a ferry bound with no `conditional` option is conditional — the class says so (idea-rows D13)', () => {
    const e = makeStuff(() => new FerryExit());
    e.setConditional(false); // what `bind` writes from a spec that states nothing
    expect(e.isConditional()).toBe(true);
    expect(FerryExit.conditional).toBe(true);
  });

  it('⭐ only when she lies at this landing — across the water, ring the bell', async () => {
    contents = [];
    const g = await exitFor().canTraverse(person('me') as never);
    expect(g.ok).toBe(false);
    expect(g.reason).toMatch(/Ring the bell/);
  });

  it('⭐ not at this water: the ferryman’s threshold', async () => {
    current = 1.5;
    const g = await exitFor().canTraverse(person('me') as never);
    expect(g.ok).toBe(false);
    expect(g.reason).toMatch(/Not at this water/);
  });

  it('⭐⭐ the ferryman on shift poles: he holds her bow up and she lands at the far landing; the fare is his house’s', async () => {
    const sale = vi.spyOn(EmploymentApi, 'settleSale').mockResolvedValue({ tail: ' (2 zorkmids)', receipt: {} } as never);
    const ferryman = person('nesbit', 'expert', { positionKey: 'ferryman', status: 'on-shift' });
    contents = [ferry, ferryman];
    const me = person('me');
    const handled = await exitFor().applyTraversal(me as never);
    expect(handled).toBe(false); // the ordinary move: the wagon is towed
    expect(sale).toHaveBeenCalledWith('/here', 2, 2, 'a ferry fare', []);
    expect(moves).toContainEqual(['ferry', '/there']);
    expect(moves).toContainEqual(['nesbit', '/there']);
  });

  it('⭐ the far landing stands before the fare is taken: one that cannot be made costs nobody anything', async () => {
    const sale = vi.spyOn(EmploymentApi, 'settleSale').mockResolvedValue({ tail: '', receipt: {} } as never);
    contents = [ferry, person('nesbit', 'expert', { positionKey: 'ferryman', status: 'on-shift' })];
    const e = exitFor();
    vi.spyOn(e, 'resolveDestination').mockRejectedValue(new Error('the landing cannot be made'));
    await expect(e.applyTraversal(person('me') as never)).rejects.toThrow(/cannot be made/);
    expect(sale).not.toHaveBeenCalled();
    expect(moves).toEqual([]);
  });

  it('⭐⭐ #278: a fare that does not settle is no ride — refused in the short-of-cash words, and nobody moves', async () => {
    vi.spyOn(EmploymentApi, 'settleSale').mockRejectedValue(new Refusal('insufficient-coin', { amount: '⊙0.02', have: '⊙0.00' }));
    const said: string[] = [];
    vi.spyOn(MessageApi, 'scene').mockImplementation((() => {
      const c = { topic: () => c, toSelf: (m: unknown) => (said.push(String(m)), c), send: () => undefined };
      return c;
    }) as never);
    // The row words it (the content's `insufficient-coin`, PG4e).
    const worded = vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (_code: string, f: Record<string, string>) =>
      ({ line: `That's ${f.amount} — you have ${f.have}.`, topic: 'act.deed' })) as never);
    const ferryman = person('nesbit', 'expert', { positionKey: 'ferryman', status: 'on-shift' });
    contents = [ferry, ferryman];
    const handled = await exitFor().applyTraversal(person('me') as never);
    expect(handled).toBe(true); // handled: the crossing ends here
    expect(moves).toEqual([]);
    expect(worded).toHaveBeenCalledWith('insufficient-coin', { amount: '⊙0.02', have: '⊙0.00' });
    expect(said).toEqual(["That's ⊙0.02 — you have ⊙0.00."]);
  });

  it('⭐ W8: a settlement REFUSED inside `settleSale` (it answers null) is no ride either — the rider who cannot pay is told', async () => {
    // The real `settleSale` swallows a Refusal into null (a house that takes
    // no payment answers null too): the rider who cannot cover it is the refusal.
    vi.spyOn(EmploymentApi, 'settleSale').mockResolvedValue(null);
    vi.spyOn(BankingApi, 'canSettle').mockResolvedValue(false);
    vi.spyOn(BankingApi, 'cashOnHand').mockReturnValue(Money.of(0, BankingApi.compactCurrency()));
    const said: string[] = [];
    vi.spyOn(MessageApi, 'scene').mockImplementation((() => {
      const c = { topic: () => c, toSelf: (m: unknown) => (said.push(String(m)), c), send: () => undefined };
      return c;
    }) as never);
    vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (_code: string, f: Record<string, string>) =>
      ({ line: `That's ${f.amount} — you have ${f.have}.`, topic: 'act.deed' })) as never);
    contents = [ferry, person('nesbit', 'expert', { positionKey: 'ferryman', status: 'on-shift' })];
    const handled = await exitFor().applyTraversal(person('me') as never);
    expect(handled).toBe(true);
    expect(moves).toEqual([]);
    expect(said).toEqual(["That's ⊙0.02 — you have ⊙0.00."]);
  });

  it('⭐ review: a rider who cannot pay is refused at the GATE — before a timed crossing says "You walk across."', async () => {
    const canPay = vi.spyOn(BankingApi, 'canSettle').mockResolvedValue(false);
    vi.spyOn(BankingApi, 'cashOnHand').mockReturnValue(Money.of(0, BankingApi.compactCurrency()));
    const worded = vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (_code: string, f: Record<string, string>) =>
      ({ line: `That's ${f.amount} — you have ${f.have}.`, topic: 'act.deed' })) as never);
    contents = [ferry, person('nesbit', 'expert', { positionKey: 'ferryman', status: 'on-shift' })];
    const g = await exitFor().canTraverse(person('me') as never);
    expect(g).toMatchObject({ ok: false, gate: 'blocked', reason: "That's ⊙0.02 — you have ⊙0.00." });
    expect(worded).toHaveBeenCalledWith('insufficient-coin', { amount: '⊙0.02', have: '⊙0.00' });
    // Who poles her themselves pays nobody, so nothing is asked.
    contents = [ferry];
    canPay.mockClear();
    expect((await exitFor().canTraverse(person('me') as never)).ok).toBe(true);
    expect(canPay).not.toHaveBeenCalled();
  });

  it('…and a defect in the fare is not swallowed into a free ride', async () => {
    vi.spyOn(EmploymentApi, 'settleSale').mockRejectedValue(new Error('the ledger is down'));
    contents = [ferry, person('nesbit', 'expert', { positionKey: 'ferryman', status: 'on-shift' })];
    await expect(exitFor().applyTraversal(person('me') as never)).rejects.toThrow(/ledger is down/);
    expect(moves).toEqual([]);
  });

  it('⭐ a hand who does not angle her lands downstream of the landing, with the ferry', async () => {
    const sale = vi.spyOn(EmploymentApi, 'settleSale').mockResolvedValue(null);
    current = 1.0;
    const me = person('me', 'untrained');
    const handled = await exitFor().applyTraversal(me as never);
    expect(handled).toBe(true);
    expect(moves).toContainEqual(['me', 'stop']);
    expect(moves).toContainEqual(['ferry', 'stop']);
    // You poled yourself: nobody to pay.
    expect(sale).not.toHaveBeenCalled();
  });

  it('⭐ on a cable the current walks her across: nobody poles, and she lands at the landing', async () => {
    const { default: FerryCable } = await import('../thing/FerryCable');
    const cable = makeStuff(() => new FerryCable());
    vi.spyOn(cable, 'getTemplatePath').mockReturnValue('/cable');
    contents = [ferry, cable as unknown as Stuff];
    const e = exitFor();
    e.setTethered('/cable');
    current = 1.0;
    expect(await e.applyTraversal(person('me') as never)).toBe(false);
    expect(moves).toContainEqual(['ferry', '/there']);
    // Slack water: nothing to drive her.
    current = 0.1;
    const g = await e.canTraverse(person('me') as never);
    expect(g.reason).toMatch(/no current to drive her/);
  });
});
