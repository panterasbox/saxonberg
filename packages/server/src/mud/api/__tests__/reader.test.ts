/**
 * ⭐⭐ The floor and the mechanism (privacy-holes W0): who READS data —
 * `AccessApi.isReader` / `requireReader` (the system, or an owner, and
 * nothing else); the explicit elevation `AccessApi.asWorld` (the Api tier
 * and the logic singletons only); `PersistApi` closed to `eval`; and
 * `Organization.opensBooksTo`, the one copy of the house verbs' admission.
 */

import '../../../test-bootstrap';
import { describe, it, expect, afterEach, vi } from 'vitest';
import { ExecutionContextApi, FrameKind } from '../execution-context';
import { AccessApi } from '../access';
import { PersistApi } from '../persist';
import { BankingApi } from '../banking';
import { StuffApi } from '../stuff';
import { Refusal } from '../../lib/errors';
import { SecurityError } from '../../lib/security/errors';
import { Idea } from '../../lib/stuff/Idea';
import type { Stuff } from '../../lib/stuff/Stuff';
import { OrganizationMixin } from '../../lib/employment/Organization';
import EvalScript from '../../platform/idea/EvalScript';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../test-harness';
import { EventApi } from '../event';

class Person extends Idea {}
class Probe extends Idea {}
class OrganizationEntity extends OrganizationMixin(Idea) {}

const person = (key: string): Stuff =>
  makeStuffAtPath(() => new Person(), `/platform/agent/Avatar/${key}`, `/platform/agent/Avatar/${key}`);

/** A frame whose target is `target` — the caller every static call inside sees. */
const from = <T>(target: unknown, fn: () => T): T =>
  ExecutionContextApi.run(null, target, 'probe', undefined, fn);

/** A Command frame for `giver`, as `CommandGiverMixin.executeCommand` tags one. */
function asCommand<T>(giver: Stuff, fn: () => T): T {
  return ExecutionContextApi.runRoot(
    giver,
    'executeCommand',
    () =>
      ExecutionContextApi.run(
        giver,
        giver,
        'executeCommand',
        { kind: FrameKind.Command, metadata: { commandContext: { commandGiver: giver } } },
        fn,
      ),
    { acting: { boundary: 'test' } },
  );
}

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('isReader / requireReader — the system, or an owner', () => {
  const RYN = '/platform/agent/Avatar/ryn';

  it('the system reads anything', () => {
    ExecutionContextApi.runAsSystem('payroll', () => {
      expect(AccessApi.isReader([RYN])).toBe(true);
      expect(AccessApi.isReader([])).toBe(true);
    });
  });

  it('the owner reads their own, by identity path', () => {
    const ryn = person('ryn');
    asCommand(ryn, () => {
      expect(AccessApi.isReader([RYN])).toBe(true);
      expect(() => AccessApi.requireReader([RYN], 'accounts-not-yours')).not.toThrow();
    });
  });

  it('a stranger is no reader, and is refused with the reason and facts given', () => {
    const wren = person('wren');
    asCommand(wren, () => {
      expect(AccessApi.isReader([RYN])).toBe(false);
      let caught: unknown = null;
      try {
        AccessApi.requireReader([RYN], 'accounts-not-yours', { account: 'a1' });
      } catch (err) {
        caught = err;
      }
      expect(caught).toBeInstanceOf(Refusal);
      expect((caught as Refusal).reason).toBe('accounts-not-yours');
      expect((caught as Refusal).facts).toEqual({ account: 'a1' });
    });
  });

  it('nobody acting is not the system — refused', () => {
    ExecutionContextApi.runRoot(null, 'nobody', () => {
      expect(ExecutionContextApi.getActor()).toBeNull();
      expect(AccessApi.isReader([RYN])).toBe(false);
      expect(() => AccessApi.requireReader([RYN], 'accounts-not-yours')).toThrow(Refusal);
    }, { acting: { boundary: 'test' } });
    // …and outside any frame at all.
    expect(AccessApi.isReader([RYN])).toBe(false);
  });
});

describe('asWorld — the explicit elevation, from the logic tier only', () => {
  const read = (): string | null => ExecutionContextApi.actingSystem();

  it('a logic singleton runs the read as the named system', () => {
    const logic = makeStuffAtPath(() => new Probe(), '/platform/idea/api/probe');
    expect(from(logic, () => AccessApi.asWorld('tally', read))).toBe('tally');
  });

  it('an Api runs it too', () => {
    expect(from(BankingApi, () => AccessApi.asWorld('payroll', read))).toBe('payroll');
  });

  it('a controller is refused', () => {
    const ctl = makeStuffAtPath(() => new Probe(), '/platform/idea/cmd/banking/ProbeController');
    expect(() => from(ctl, () => AccessApi.asWorld('tally', read))).toThrow(SecurityError);
  });

  it('a thing is refused', () => {
    const thing = makeStuffAtPath(() => new Probe(), '/stuff/thing/probe');
    expect(() => from(thing, () => AccessApi.asWorld('tally', read))).toThrow(SecurityError);
  });

  it('a pack class is refused', () => {
    const pack = makeStuffAtPath(() => new Probe(), '/trade/probe/idea/Probe');
    expect(() => from(pack, () => AccessApi.asWorld('tally', read))).toThrow(SecurityError);
  });

  it('an EvalScript frame is refused — eval\'d code, really run', async () => {
    const script = makeStuff(() => new EvalScript());
    const receiver = makeStuff(() => new Probe());
    script.setCode("AccessApi.asWorld('tally', () => 1)");
    await expect(script.run(receiver)).rejects.toThrow(/Policy ApiOnly denied/);
    // The frame alone, without the sandbox, is refused the same.
    expect(() => from(script, () => AccessApi.asWorld('tally', read))).toThrow(SecurityError);
  });
});

describe('PersistApi — closed to eval (D1)', () => {
  it('eval\'d code is refused a read', async () => {
    const script = makeStuff(() => new EvalScript());
    const receiver = makeStuff(() => new Probe());
    script.setCode("PersistApi.find('bank_ledger', {})");
    await expect(script.run(receiver)).rejects.toThrow(/denied PersistApi\.find/);
  });

  it('eval\'d code is refused a write', async () => {
    const script = makeStuff(() => new EvalScript());
    const receiver = makeStuff(() => new Probe());
    script.setCode("PersistApi.save('bank_ledger', { amount: 1 })");
    await expect(script.run(receiver)).rejects.toThrow(/denied PersistApi\.save/);
  });

  it('an EvalScript frame is refused even a harmless read', () => {
    const script = makeStuff(() => new EvalScript());
    expect(() => from(script, () => PersistApi.isConnected())).toThrow(SecurityError);
  });

  it('an Api, a logic singleton, a Stuff and no frame at all are admitted', () => {
    const logic = makeStuffAtPath(() => new Probe(), '/platform/idea/api/probe');
    const thing = makeStuff(() => new Probe());
    expect(typeof from(BankingApi, () => PersistApi.isConnected())).toBe('boolean');
    expect(typeof from(logic, () => PersistApi.isConnected())).toBe('boolean');
    expect(typeof from(thing, () => PersistApi.isConnected())).toBe('boolean');
    expect(typeof PersistApi.isConnected()).toBe('boolean');
  });
});

describe('opensBooksTo — exactly what the house verbs admitted', () => {
  it('is employs || hasProprietor, for every combination', async () => {
    const org = makeStuffAtPath(() => new OrganizationEntity(), '/platform/idea/Organization/probe');
    const actor = person('ryn');
    for (const employs of [false, true]) {
      for (const proprietor of [false, true]) {
        vi.spyOn(OrganizationEntity.prototype, 'employs').mockReturnValue(employs);
        vi.spyOn(OrganizationEntity.prototype, 'hasProprietor').mockResolvedValue(proprietor);
        const old = org.employs(actor) || (await org.hasProprietor(actor));
        expect(await org.opensBooksTo(actor)).toBe(old);
        expect(old).toBe(employs || proprietor);
        vi.restoreAllMocks();
      }
    }
  });
});

describe('W0b — a closure eval hands to an Api still runs as the script', () => {
  class Recorder extends Idea {
    public seen: string[] = [];
  }

  /** Run `code` as eval'd code acting for a person, then let timers fire. */
  async function evalAndSettle(code: string): Promise<string[]> {
    const script = makeStuff(() => new EvalScript());
    const receiver = makeStuff(() => new Recorder());
    script.setCode(code);
    await TestHarnessApi.actAs(person('wiz'), () => script.run(receiver));
    await new Promise((r) => setTimeout(r, 30));
    return [...receiver.seen];
  }

  const probe = (call: string): string =>
    `try { ${call}; self.seen.push('admitted') } catch (e) { self.seen.push(String(e.message)) }`;

  it("ScheduleApi.schedule's callback is refused PersistApi", async () => {
    const seen = await evalAndSettle(
      `ScheduleApi.schedule(0, () => { ${probe("PersistApi.find('bank_ledger', {})")} }); 1`,
    );
    expect(seen).toHaveLength(1);
    expect(seen[0]).toMatch(/denied PersistApi\.find/);
  });

  it("ScheduleApi.recurring's callback is refused asWorld", async () => {
    const seen = await evalAndSettle(
      `const h = ScheduleApi.recurring(5, () => { ScheduleApi.cancel(h); ${probe("AccessApi.asWorld('x', () => 1)")} }); 1`,
    );
    expect(seen[0]).toMatch(/Policy ApiOnly denied/);
  });

  it('a callback run synchronously by an Api is refused too', async () => {
    const seen = await evalAndSettle(
      `StuffApi.outsideCloneTree(() => { ${probe("PersistApi.find('bank_ledger', {})")} }); 1`,
    );
    expect(seen[0]).toMatch(/denied PersistApi\.find/);
  });

  it("SandboxApi.runGoverned's fresh root (a null caller) is refused too", async () => {
    const seen = await evalAndSettle(
      `SandboxApi.runGoverned('/home/wiz', () => { ${probe("PersistApi.find('bank_ledger', {})")} }); 1`,
    );
    expect(seen[0]).toMatch(/denied PersistApi\.find/);
  });

  it('a function inside an options bag is refused too', async () => {
    // An Api that invokes `opts.filter` from its own frame (as the event
    // subscriptions do), staged so the test needs no event registry.
    vi.spyOn(EventApi, 'on').mockImplementation(((_n: string, _l: unknown, opts: { filter: () => unknown }) =>
      from(BankingApi, () => opts.filter())) as never);
    const seen = await evalAndSettle(
      `EventApi.on('w0b.probe', () => {}, { filter: () => { ${probe("PersistApi.find('bank_ledger', {})")}; return false } }); 1`,
    );
    expect(seen[0]).toMatch(/denied PersistApi\.find/);
  });

  /** An Api that digs a function out of its third argument and calls it from its own frame. */
  function stageDig(dig: (opts: never) => () => unknown): void {
    vi.spyOn(EventApi, 'on').mockImplementation(((_n: string, _l: unknown, opts: never) =>
      from(BankingApi, () => dig(opts)())) as never);
  }
  const body = `() => { ${probe("PersistApi.find('bank_ledger', {})")}; return false }`;

  it.each([
    ['in an array', `[0, ${body}]`, (o: { 1: () => unknown }) => o[1]],
    ['nested two levels down', `{ a: { b: { filter: ${body} } } }`, (o: { a: { b: { filter: () => unknown } } }) => o.a.b.filter],
    [
      'under a non-enumerable key',
      `Object.defineProperty({}, 'filter', { value: ${body}, enumerable: false })`,
      (o: { filter: () => unknown }) => o.filter,
    ],
    ['on the prototype', `{ __proto__: { filter: ${body} } }`, (o: { filter: () => unknown }) => o.filter],
    ['behind a getter', `{ get filter() { return ${body} } }`, (o: { filter: () => unknown }) => o.filter],
    [
      'on an instance of a class the code wrote',
      `new (class { filter() { return (${body})() } })()`,
      (o: { filter: () => unknown }) => () => o.filter(),
    ],
    ['in a Map', `new Map([['filter', ${body}]])`, (o: Map<string, () => unknown>) => o.get('filter')!],
  ])('a function %s is refused too (D90)', async (_shape, opts, dig) => {
    stageDig(dig as never);
    const seen = await evalAndSettle(`EventApi.on('w0b.probe', () => {}, ${opts}); 1`);
    expect(seen[0]).toMatch(/denied PersistApi\.find/);
  });

  it('a getter cannot swap a function in after it is handed over — the Api holds a copy (D90)', async () => {
    let held: { filter: () => unknown } | null = null;
    vi.spyOn(EventApi, 'on').mockImplementation(((_n: string, _l: unknown, opts: { filter: () => unknown }) => {
      held = opts;
    }) as never);
    await evalAndSettle(
      `const o = { filter: ${body} }; EventApi.on('w0b.probe', () => {}, o); o.filter = () => 'swapped'; 1`,
    );
    expect(held!.filter).not.toBe(undefined);
    expect(from(BankingApi, () => held!.filter())).toBe(false);
  });

  it('the code has no Proxy to lie with (D90)', async () => {
    const seen = await evalAndSettle(`self.seen.push(typeof Proxy); 1`);
    expect(seen).toEqual(['undefined']);
  });

  it('one wrapper per function, so a listener handed to on is the one handed to off (D90)', async () => {
    const got: unknown[] = [];
    vi.spyOn(EventApi, 'on').mockImplementation(((_n: string, l: unknown) => {
      got.push(l);
    }) as never);
    await evalAndSettle(`const l = () => 1; EventApi.on('a', l); EventApi.on('b', l); 1`);
    expect(got).toHaveLength(2);
    expect(got[0]).toBe(got[1]);
  });

  it("a thenable reaches the Api as a host promise whose then runs as the script (D90)", async () => {
    let awaited: Promise<unknown> | null = null;
    vi.spyOn(EventApi, 'on').mockImplementation(((_n: string, _l: unknown, p: Promise<unknown>) => {
      awaited = from(BankingApi, async () => p);
    }) as never);
    const seen = await evalAndSettle(
      `EventApi.on('t', () => {}, { then(res) { ${probe("PersistApi.find('bank_ledger', {})")}; res(1) } }); 1`,
    );
    expect(await awaited).toBe(1);
    expect(seen[0]).toMatch(/denied PersistApi\.find/);
  });
});
