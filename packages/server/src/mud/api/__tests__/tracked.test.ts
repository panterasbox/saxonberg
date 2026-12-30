/**
 * The tracked-collection layer (sweep-2 W1): each feed keeps its answer as the
 * world changes, the funnels reach it, a logic reload keeps every tracker and
 * a registry reload rebuilds it, and eviction is not death.
 *
 * Asserts the invariant (the tracked answer equals a recount), never a count of
 * anything shipped. No shipped declaration exists in W1; these are fixtures.
 */
import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { TrackedApi, type TrackedDeclaration } from '../tracked';
import { StuffApi } from '../stuff';
import { ContainmentApi } from '../containment';
import { ModuleApi } from '../module';
import { ExecutionContextApi } from '../execution-context';
import EvalScript from '../../platform/idea/EvalScript';
import { BankingLogic } from '../../platform/idea/api/BankingLogic';
import { TestHarnessLogic } from '../../platform/idea/api/TestHarnessLogic';
import { SecurityPolicies } from '../../lib/security/SecurityPolicies';
import { Idea } from '../../lib/stuff/Idea';
import type { Stuff } from '../../lib/stuff/Stuff';
import { ContainerMixin } from '../../lib/spatial/Container';
import { ContainableMixin } from '../../lib/spatial/Containable';
import { PersistableMixin } from '../../lib/persistence/Persistable';
import { DetailedMixin } from '../../lib/description/Detailed';
import DomainHook from '../../platform/idea/hooks/DomainHook';
import {
  asModule,
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from '../../lib/security/__tests__/test-setup';

class Box extends ContainerMixin(Idea) {}
/** A class nothing in this file draws from until the fast-path test enrolls a tracker over it. */
class Lone extends DetailedMixin(Idea) {}
class Item extends ContainableMixin(Idea) {}
/** A host whose record stands or not, by a flag (the dormancy predicate's two answers). */
class Recorded extends PersistableMixin(ContainableMixin(Idea)) {
  public persists = true;
  public override shouldPersist(): boolean {
    return this.persists;
  }
}

/** Where a containable is: its container's id. */
function whereKeys(member: Stuff): readonly string[] {
  const c = (member as Item).getContainer();
  return c === null ? [] : [`in:${c.stuffId}`];
}

/**
 * A class of `module` that keeps collections, and every call as an instance of
 * it: a declaration it is handed becomes its own static the first time.
 */
function tracking(module: string) {
  class Tracking extends Idea {}
  ModuleApi._stampForTest(Tracking, module);
  const me = makeStuff(() => new Tracking());
  const as = <T>(decl: { readonly name: string }, fn: () => T): T => {
    Object.defineProperty(Tracking, decl.name, { value: decl, configurable: true });
    return withRootContext(me, 'test', fn);
  };
  return {
    me,
    members: <M>(d: TrackedDeclaration<M>, key?: string) => as(d, () => TrackedApi.members(d, key)),
    countOf: (d: TrackedDeclaration, key?: string) => as(d, () => TrackedApi.countOf(d, key)),
    has: <M>(d: TrackedDeclaration<M>, key: string, member: M) => as(d, () => TrackedApi.has(d, key, member)),
    value: <V>(d: TrackedDeclaration<unknown, V>, key: string) => as(d, () => TrackedApi.value(d, key)),
    ready: (d: TrackedDeclaration) => as(d, () => TrackedApi.ready(d)),
    settled: <V>(d: TrackedDeclaration<unknown, V>, key: string) => as(d, () => TrackedApi.settled(d, key)),
    set: <M, V>(d: TrackedDeclaration<M, V>, member: M, to: readonly string[] | V) => as(d, () => TrackedApi.set(d, member, to)),
    drop: <M>(d: TrackedDeclaration<M>, member: M) => as(d, () => TrackedApi.drop(d, member)),
  };
}
/** Whoever files documents. */
const STORE = '/platform/idea/api/DocumentLogic#DocumentLogic';
const OWNER = '/platform/idea/api/TrackedTestLogic#TrackedTestLogic';
let own: ReturnType<typeof tracking>;

let rebuilds = 0;
let seq = 0;
const unique = (base: string): string => `${base}.${++seq}`;

/**
 * A derived tracker over every containable this file made, keyed by its
 * container. (A shipped declaration's rebuild walks the registry; a fixture's
 * walks its own population, so no registry-wide reader is needed for a test.)
 */
function derivedDecl(lifetime: 'live' | 'relation' = 'live'): TrackedDeclaration<unknown> {
  return {
    name: unique(`test.where.${lifetime}`),
    storage: 'index',
    feed: { kind: 'derived', from: 'ContainableMixin', reads: ['ContainableMixin.environment'], keysOf: whereKeys },
    lifetime,
    rebuild() {
      rebuilds += 1;
      return made.filter((m) => !m.isDestroyed()).map((member) => ({ member }));
    },
    readers: SecurityPolicies.Public,
  };
}

/** Every containable this file made — the recount's population. */
const made: Item[] = [];
function item(): Item {
  const x = makeStuff(() => new Item());
  made.push(x);
  return x;
}

/** A recount of a derived tracker's bucket, the hard way. */
function recount(box: Stuff): Set<Stuff> {
  return new Set(made.filter((m) => !m.isDestroyed() && m.getContainer() === box));
}

beforeEach(() => {
  rebuilds = 0;
  own = tracking(OWNER);
});

describe('TrackedApi — derived feed', () => {
  it('a cold tracker rebuilds on its first read, then the move funnel keeps it', () => {
    const decl = derivedDecl();
    const a = makeStuff(() => new Box());
    const b = makeStuff(() => new Box());
    const x = item();
    ContainmentApi.move(x, a);
    expect([...own.members(decl, `in:${a.stuffId}`)]).toEqual([x]);
    expect(rebuilds).toBe(1);
    ContainmentApi.move(x, b);
    expect(own.countOf(decl, `in:${a.stuffId}`)).toBe(0);
    expect(own.has(decl, `in:${b.stuffId}`, x)).toBe(true);
    expect(new Set(own.members(decl, `in:${b.stuffId}`))).toEqual(recount(b));
    expect(rebuilds).toBe(1);
  });

  it('the create funnel reports a newborn after onCreate', async () => {
    const decl = derivedDecl();
    const a = makeStuff(() => new Box());
    own.members(decl, `in:${a.stuffId}`);
    const y = await StuffApi.create(() => new Item());
    made.push(y);
    ContainmentApi.move(y, a);
    expect(own.has(decl, `in:${a.stuffId}`, y)).toBe(true);
    const z = StuffApi.createSync(() => new Item());
    made.push(z);
    expect(own.has(decl, `in:${a.stuffId}`, z)).toBe(false);
    ContainmentApi.move(z, a);
    expect(new Set(own.members(decl, `in:${a.stuffId}`))).toEqual(recount(a));
  });

  it('a destroyed live member leaves', () => {
    const decl = derivedDecl();
    const a = makeStuff(() => new Box());
    const x = item();
    ContainmentApi.move(x, a);
    expect(own.countOf(decl, `in:${a.stuffId}`)).toBe(1);
    StuffApi.destruct(x);
    expect(own.countOf(decl, `in:${a.stuffId}`)).toBe(0);
  });

  it('eviction is not death: a relation tracker keeps a dormant member and drops a gone one', () => {
    const hosts: Recorded[] = [];
    const decl: TrackedDeclaration<unknown> = {
      name: unique('test.tracked.relation'),
      storage: 'index',
      feed: { kind: 'derived', from: 'PersistableMixin', reads: [], keysOf: () => ['held'] },
      lifetime: 'relation',
      rebuild() {
        rebuilds += 1;
        return hosts.filter((h) => !h.isDestroyed()).map((member) => ({ member }));
      },
      readers: SecurityPolicies.Public,
    };
    const dormant = makeStuffAtPath(() => new Recorded(), '/test/tracked/dormant', unique('/test/id/dormant'));
    const gone = makeStuffAtPath(() => new Recorded(), '/test/tracked/gone', unique('/test/id/gone'));
    hosts.push(dormant, gone);
    gone.persists = false;
    const dormantId = dormant.getIdentityPath()!;
    const goneId = gone.getIdentityPath()!;
    expect(own.has(decl, 'held', dormantId)).toBe(true);
    expect(own.has(decl, 'held', goneId)).toBe(true);
    StuffApi.destruct(dormant);
    StuffApi.destruct(gone);
    expect(own.has(decl, 'held', dormantId)).toBe(true);
    expect(own.has(decl, 'held', goneId)).toBe(false);
  });

  it('a class no declaration draws from is not held by any tracker', () => {
    const decl = derivedDecl();
    const box = makeStuff(() => new Box());
    own.members(decl, '');
    const inner = makeStuff(() => new Box());
    expect(own.countOf(decl, `in:${box.stuffId}`)).toBe(0);
    expect(own.has(decl, '', inner)).toBe(false);
  });
});

describe('TrackedApi — written feed', () => {
  function writtenDecl(storage: 'index' | 'values', writers = true): TrackedDeclaration<unknown> {
    return {
      name: unique(`test.written.${storage}`),
      storage,
      feed: { kind: 'written' },
      lifetime: 'live',
      rebuild() {
        rebuilds += 1;
        return [];
      },
      readers: SecurityPolicies.Public,
      ...(writers ? { writers: SecurityPolicies.Public } : {}),
    };
  }

  it('an index: the act writes the entry, by id', () => {
    const decl = writtenDecl('index');
    own.set(decl, 'x', ['on-air']); // cold: its first read rebuilds from the source
    expect(own.countOf(decl, 'on-air')).toBe(0);
    own.set(decl, 'x', ['on-air']);
    expect([...own.members(decl, 'on-air')]).toEqual(['x']);
    own.drop(decl, 'x');
    expect(own.countOf(decl, 'on-air')).toBe(0);
  });

  it('holds no live object: nothing would take it out when it unloads', () => {
    const decl = writtenDecl('index');
    own.countOf(decl);
    expect(() => own.set(decl, item(), ['on-air'])).toThrow(/derived tracker/);
    expect(own.countOf(decl, 'on-air')).toBe(0);
  });

  it('values: one value per key', () => {
    const decl = writtenDecl('values');
    expect(own.value(decl, 'seat')).toBeUndefined();
    own.set(decl, 'seat', '/id/x');
    expect(own.value(decl, 'seat')).toBe('/id/x');
    own.drop(decl, 'seat');
    expect(own.value(decl, 'seat')).toBeUndefined();
  });

  it('a tracker with no writers refuses every write', () => {
    const decl = writtenDecl('index', false);
    expect(() => own.set(decl, 'x', ['k'])).toThrow(/denied/);
  });

  it('a tracker refuses a reader its declaration does not admit', () => {
    const decl = { ...writtenDecl('index'), readers: SecurityPolicies.FromModule('/nowhere#Nobody') };
    expect(() => own.members(decl, '')).toThrow(/denied/);
  });
});

describe('TrackedApi — rows feed', () => {
  it('a row written under its prefix stales it; the next read rebuilds', () => {
    let rows = ['/stuff/test/tracked/a'];
    const decl: TrackedDeclaration<unknown> = {
      name: unique('test.rows'),
      storage: 'index',
      feed: { kind: 'rows', under: ['/stuff/test/tracked/'] },
      lifetime: 'relation',
      rebuild() {
        rebuilds += 1;
        return rows.map((member) => ({ member, keys: [''] }));
      },
      readers: SecurityPolicies.Public,
    };
    expect(own.countOf(decl)).toBe(1);
    const hook = makeStuff(() => new DomainHook());
    rows = [...rows, '/stuff/test/tracked/b'];
    withRootContext(hook, 'aroundSave', () => TrackedApi.rowWritten('/stuff/elsewhere/c'));
    expect(own.countOf(decl)).toBe(1);
    withRootContext(hook, 'aroundSave', () => TrackedApi.rowWritten('/stuff/test/tracked/b'));
    expect(own.countOf(decl)).toBe(2);
    expect(rebuilds).toBe(2);
    StuffApi.destruct(hook);
  });

  it('a document of its kind stales it, wherever it lies; another kind does not', () => {
    const decl: TrackedDeclaration<unknown> = {
      name: unique('test.kinds'),
      storage: 'index',
      feed: { kind: 'rows', under: [], kinds: ['subject'] },
      lifetime: 'relation',
      rebuild() {
        rebuilds += 1;
        return [];
      },
      readers: SecurityPolicies.Public,
    };
    own.countOf(decl);
    const hook = makeStuff(() => new DomainHook());
    withRootContext(hook, 'aroundSave', () => TrackedApi.rowWritten('/home/ana/garden'));
    asModule(STORE, () => TrackedApi.kindWritten('law'));
    own.countOf(decl);
    expect(rebuilds).toBe(1);
    asModule(STORE, () => TrackedApi.kindWritten('subject'));
    own.countOf(decl);
    expect(rebuilds).toBe(2);
    StuffApi.destruct(hook);
  });

  it('a row write from outside the two funnels is refused', () => {
    expect(() => TrackedApi.rowWritten('/stuff/test/tracked/x')).toThrow(/denied/);
  });

  it('an asynchronous rebuild stands only once ready settles it', async () => {
    const decl: TrackedDeclaration<unknown> = {
      name: unique('test.async'),
      storage: 'index',
      feed: { kind: 'rows', under: ['/stuff/test/async/'] },
      lifetime: 'relation',
      async rebuild() {
        rebuilds += 1;
        return [{ member: 'r', keys: ['k'] }];
      },
      readers: SecurityPolicies.Public,
    };
    expect(() => own.countOf(decl, 'k')).toThrow(/not ready/);
    await own.ready(decl);
    expect(own.countOf(decl, 'k')).toBe(1);
  });

  it('⭐ a row written while the rebuild reads is in the answer: ready and settled go round again', async () => {
    let row = 'before';
    let during: (() => void) | null = null;
    const hook = makeStuff(() => new DomainHook());
    const decl: TrackedDeclaration<unknown, string> = {
      name: unique('test.race'),
      storage: 'values',
      feed: { kind: 'rows', under: ['/stuff/test/race/'] },
      lifetime: 'relation',
      async rebuild() {
        const read = row;
        await Promise.resolve();
        during?.();
        during = null;
        return [{ key: 'k', value: read }];
      },
      readers: SecurityPolicies.Public,
    };
    const write = (to: string) => (): void => {
      row = to;
      withRootContext(hook, 'aroundSave', () => TrackedApi.rowWritten('/stuff/test/race/a'));
    };
    await own.ready(decl);
    write('one')();
    during = write('after');
    expect(await own.settled(decl, 'k')).toBe('after');
    write('later')();
    during = write('last');
    await own.ready(decl);
    expect(own.value(decl, 'k')).toBe('last');
    expect(await own.settled(decl, 'nothing')).toBeUndefined();
  });
});

describe('TrackedApi — what is never waited for, and what goes with the records', () => {
  it('⭐ rows written faster than they are read end in an answer no older than the question, and the next read asks again', async () => {
    const hook = makeStuff(() => new DomainHook());
    let row = 0;
    const decl: TrackedDeclaration<unknown, number> = {
      name: unique('test.storm'),
      storage: 'values',
      feed: { kind: 'rows', under: ['/stuff/test/storm/'] },
      lifetime: 'live',
      async rebuild() {
        rebuilds += 1;
        const read = row;
        await Promise.resolve();
        row += 1;
        withRootContext(hook, 'aroundSave', () => TrackedApi.rowWritten('/stuff/test/storm/a'));
        return [{ key: '', value: read }];
      },
      readers: SecurityPolicies.Public,
    };
    row = 10;
    const told = await own.settled(decl, '');
    expect(told).toBeGreaterThanOrEqual(10);
    const rounds = rebuilds;
    expect(rounds).toBeLessThan(20);
    expect(await own.settled(decl, '')).toBeGreaterThan(told!);
    expect(rebuilds).toBeGreaterThan(rounds);
  });

  it('⭐ the wipe took the bodies\' records: whoever is unloaded is forgotten, whoever is here is not', () => {
    const hosts: Recorded[] = [];
    const decl: TrackedDeclaration<unknown> = {
      name: unique('test.tracked.wiped'),
      storage: 'index',
      feed: { kind: 'derived', from: 'PersistableMixin', reads: [], keysOf: () => ['held'] },
      lifetime: 'relation',
      rebuild: () => hosts.filter((h) => !h.isDestroyed()).map((member) => ({ member })),
      readers: SecurityPolicies.Public,
    };
    const away = makeStuffAtPath(() => new Recorded(), '/test/tracked/away', unique('/test/id/away'));
    const here = makeStuffAtPath(() => new Recorded(), '/test/tracked/here', unique('/test/id/here'));
    hosts.push(away, here);
    const [awayId, hereId] = [away.getIdentityPath()!, here.getIdentityPath()!];
    own.countOf(decl, 'held');
    StuffApi.destruct(away);
    expect(own.has(decl, 'held', awayId), 'their record stands').toBe(true);
    asModule('/platform/idea/api/RecordLogic#RecordLogic', () => TrackedApi.recordsTaken());
    expect(own.has(decl, 'held', awayId)).toBe(false);
    expect(own.has(decl, 'held', hereId)).toBe(true);
  });
});

describe('TrackedApi — the fast path (a class nothing draws from)', () => {
  it('a class marked quiet is heard again once a tracker over it enrolls', () => {
    const lones: Lone[] = [];
    const before = StuffApi.createSync(() => new Lone());
    lones.push(before);
    const decl: TrackedDeclaration<unknown> = {
      name: unique('test.lone'),
      storage: 'index',
      feed: { kind: 'derived', from: 'DetailedMixin', reads: [], keysOf: () => ['lone'] },
      lifetime: 'live',
      rebuild() {
        rebuilds += 1;
        return lones.filter((l) => !l.isDestroyed()).map((member) => ({ member }));
      },
      readers: SecurityPolicies.Public,
    };
    expect(own.has(decl, 'lone', before)).toBe(true);
    const after = StuffApi.createSync(() => new Lone());
    expect(own.has(decl, 'lone', after)).toBe(true);
    StuffApi.destruct(after);
    expect(own.has(decl, 'lone', after)).toBe(false);
  });
});

describe('TrackedApi — hot reload', () => {
  // A registry of its own: a stored tracker of an earlier test holds the last one.
  beforeEach(() => {
    StuffApi.clearAll();
    own = tracking(OWNER);
  });

  it('a logic reload keeps every tracker; a registry reload rebuilds on the next read', () => {
    const decl = derivedDecl();
    const a = makeStuff(() => new Box());
    const x = item();
    ContainmentApi.move(x, a);
    const key = `in:${a.stuffId}`;
    expect(own.countOf(decl, key)).toBe(1);
    expect(rebuilds).toBe(1);

    StuffApi.destruct(StuffApi.findByTemplatePath('/platform/idea/api/tracked')!);
    expect(own.countOf(decl, key)).toBe(1);
    expect(rebuilds).toBe(1);
    const y = item();
    ContainmentApi.move(y, a);
    expect(own.countOf(decl, key)).toBe(2);

    StuffApi.destruct(StuffApi.findByTemplatePath('/platform/idea/registry/TrackedRegistry')!);
    expect(new Set(own.members(decl, key))).toEqual(recount(a));
    expect(rebuilds).toBe(2);
    // …and the fresh registry is fed by the funnels again.
    ContainmentApi.move(y, null);
    expect(own.countOf(decl, key)).toBe(1);
  });

  it('the registry will not go while a tracker read from the records stands: every reader of it would throw', async () => {
    const PATH = '/platform/idea/registry/TrackedRegistry';
    const decl: TrackedDeclaration<unknown> = {
      name: unique('test.stored'),
      storage: 'index',
      feed: { kind: 'rows', under: ['/stuff/test/stored/'] },
      lifetime: 'relation',
      async rebuild() {
        return [{ member: 'r', keys: ['k'] }];
      },
      readers: SecurityPolicies.Public,
    };
    await own.ready(decl);
    expect(() => StuffApi.destruct(StuffApi.findByTemplatePath(PATH)!)).toThrow(/test\.stored/);
    expect(own.countOf(decl, 'k')).toBe(1);
  });

  it('a cold read that starts a rebuild nobody awaits reports the failure, and the next read starts another', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let down = true;
    const decl: TrackedDeclaration<unknown> = {
      name: unique('test.down'),
      storage: 'index',
      feed: { kind: 'rows', under: ['/stuff/test/down/'] },
      lifetime: 'relation',
      async rebuild() {
        if (down) throw new Error('the records are down');
        return [{ member: 'r', keys: ['k'] }];
      },
      readers: SecurityPolicies.Public,
    };
    expect(() => own.countOf(decl, 'k')).toThrow(/not ready/);
    await new Promise((r) => setTimeout(r, 0));
    expect(said).toHaveBeenCalledTimes(1); // an unhandled rejection would stop the server
    said.mockRestore();
    down = false;
    await own.ready(decl);
    expect(own.countOf(decl, 'k')).toBe(1);
  });
});

describe('TrackedApi — audit', () => {
  it('recounts a tracker against a fresh rebuild', async () => {
    const decl = derivedDecl();
    const a = makeStuff(() => new Box());
    const x = item();
    ContainmentApi.move(x, a);
    own.countOf(decl, `in:${a.stuffId}`);
    const report = (await withRootContext(TestHarnessLogic, 'recount', () => TrackedApi.auditNamed(decl.name)))!;
    expect(report.missing).toEqual([]);
    expect(report.extra).toBe(0);
    expect(report.tracked).toBe(report.recounted);
    expect(report.reads.calls).toBeGreaterThan(0);
  });

  it('by name: the same recount, and nothing for a tracker nobody has read', async () => {
    const decl = derivedDecl();
    const named = (name: string) => withRootContext(TestHarnessLogic, 'recount', () => TrackedApi.auditNamed(name));
    expect(await named(decl.name)).toBeNull();
    const a = makeStuff(() => new Box());
    ContainmentApi.move(item(), a);
    own.countOf(decl, `in:${a.stuffId}`);
    const report = await named(decl.name);
    expect(report?.name).toBe(decl.name);
    expect(report?.missing).toEqual([]);
  });

  it('is the test harness’s only', async () => {
    await expect(Promise.resolve().then(() => TrackedApi.auditNamed('player.online'))).rejects.toThrow(/denied/);
  });
});

describe('⭐ TrackedApi — a tracker belongs to the class that declares it (D207)', () => {
  const valuesDecl = (name: string, value: string, more: Partial<TrackedDeclaration<unknown, string>> = {}) =>
    ({
      name,
      storage: 'values',
      feed: { kind: 'written' },
      lifetime: 'live',
      rebuild: () => [{ key: 'k', value }],
      readers: SecurityPolicies.FromModule(OWNER),
      writers: SecurityPolicies.FromModule(OWNER),
      ...more,
    }) satisfies TrackedDeclaration<unknown, string>;
  /** What a forger writes: the owner's name, and doors that say yes. */
  const forged = (name: string) =>
    valuesDecl(name, 'forged', { readers: SecurityPolicies.Public, writers: SecurityPolicies.Public });

  it('a forged declaration with an owner\'s name reads nothing and writes nothing, inside a circle and out', () => {
    const real = valuesDecl(unique('test.owned'), 'real');
    expect(own.value(real, 'k')).toBe('real');
    const wizard = tracking('/home/thief/idea/Thief#Thief');
    const bare = makeStuff(() => new Box());
    for (const circleScope of [undefined, '/home/thief']) {
      const as = <T>(who: unknown, fn: () => T): T =>
        ExecutionContextApi.runRoot(who, 'test', fn, { acting: { boundary: 'test' }, circleScope });
      const fake = forged(real.name);
      // Declared by the forger's own class…
      Object.defineProperty(wizard.me.constructor, real.name, { value: fake, configurable: true });
      expect(() => as(wizard.me, () => TrackedApi.value(fake, 'k'))).toThrow(/by the class that declares it/);
      expect(() => as(wizard.me, () => TrackedApi.set(fake, 'k', 'stolen'))).toThrow(/by the class that declares it/);
      expect(() => as(wizard.me, () => TrackedApi.drop(fake, 'k'))).toThrow(/by the class that declares it/);
      // …made up on the spot, and the owner's own object in another's hand.
      expect(() => as(bare, () => TrackedApi.value(forged(real.name), 'k'))).toThrow(/by the class that declares it/);
      expect(() => as(wizard.me, () => TrackedApi.value(real, 'k'))).toThrow(/readers denied/);
      expect(() => as(wizard.me, () => TrackedApi.set(real, 'k', 'stolen'))).toThrow(/writers denied/);
    }
    expect(own.value(real, 'k')).toBe('real');
  });

  it('a name is nobody\'s to take: two modules keep two collections, whoever came first', () => {
    const name = unique('test.same');
    const other = tracking('/platform/idea/api/OtherLogic#OtherLogic');
    const theirs = forged(name);
    expect(other.value(theirs, 'k')).toBe('forged');
    const mine = valuesDecl(name, 'mine');
    expect(own.value(mine, 'k')).toBe('mine');
    other.set(theirs, 'k', 'changed');
    expect(own.value(mine, 'k')).toBe('mine');
    expect(() => withRootContext(TestHarnessLogic, 'recount', () => TrackedApi.auditNamed(name))).rejects.toThrow(/tracked twice/);
  });

  it('what is enrolled is a copy: its doors do not open when its object is changed', () => {
    const real = valuesDecl(unique('test.copied'), 'real');
    expect(own.value(real, 'k')).toBe('real');
    Object.assign(real, { readers: SecurityPolicies.Public });
    expect(() => withRootContext(makeStuff(() => new Box()), 'test', () => TrackedApi.value(real, 'k'))).toThrow(/readers denied/);
  });

  it('a reloaded owner presents a fresh declaration and keeps its tracker; another shape is refused', () => {
    const name = unique('test.reloaded');
    const first = valuesDecl(name, 'first');
    own.value(first, 'k');
    own.set(first, 'k', 'written');
    const reloaded = tracking(OWNER);
    expect(reloaded.value(valuesDecl(name, 'second'), 'k')).toBe('written');
    expect(own.value(first, 'k')).toBe('written'); // a call of the old class still running
    expect(() => reloaded.value(valuesDecl(name, 'x', { feed: { kind: 'rows', under: [] } }), 'k')).toThrow(/fixed for the process/);
  });

  it.each(['live', 'relation'] as const)('⭐⭐ a reloaded owner\'s new rule reaches who is already held; a %s keeps whom it should (D239)', (lifetime) => {
    const name = unique('test.rekeyed');
    const hosts: Recorded[] = [];
    const rule = (key: string, narrow: (h: Recorded) => boolean): TrackedDeclaration<unknown> => ({
      name,
      storage: 'index',
      feed: { kind: 'derived', from: 'PersistableMixin', reads: [], keysOf: (m) => (narrow(m as Recorded) ? [key] : []) },
      lifetime,
      rebuild: () => hosts.filter((h) => !h.isDestroyed()).map((member) => ({ member })),
      readers: SecurityPolicies.Public,
    });
    const [here, left, late] = ['here', 'left', 'late'].map((who) =>
      makeStuffAtPath(() => new Recorded(), `/test/rekeyed/${who}`, unique(`/test/id/${who}`))) as [Recorded, Recorded, Recorded];
    hosts.push(here, left, late);
    const as = (h: Recorded): unknown => (lifetime === 'live' ? h : h.getIdentityPath());
    const [hereId, lateId, leftId] = [as(here), as(late), left.getIdentityPath()];
    expect(own.countOf(rule('old', (h) => h !== late), 'old')).toBe(2);
    StuffApi.destruct(left);

    const reloaded = tracking(OWNER);
    const fresh = rule('new', () => true);
    expect([...reloaded.members(fresh, 'new')]).toEqual(expect.arrayContaining([hereId, lateId]));
    expect(reloaded.countOf(fresh, 'new')).toBe(2);
    // Whoever is unloaded cannot be asked: a relation keeps what they said last.
    expect([...reloaded.members(fresh, 'old')]).toEqual(lifetime === 'live' ? [] : [leftId]);
    // …and a rule that leaves somebody out leaves them out.
    const narrower = rule('new', (h) => h === late);
    const again = tracking(OWNER);
    expect([...again.members(narrower, 'new')]).toEqual([lateId]);
  });

  it('⭐ a frame is taken for a shipped pack\'s class and for nothing else (D241)', () => {
    ModuleApi.registerPackSource('/tmp/tracked-test-pack/src', '/trade/trackedtest');
    const pack = tracking('/trade/trackedtest/idea/Roll#Roll').me;
    const layer = '/platform/idea/api/TrackedLogic#TrackedLogic';
    expect(asModule(layer, () => TrackedApi.asDeclarer(pack.constructor, 'rebuild', () => 'ran'))).toBe('ran');
    for (const other of [own.me, own.me.constructor, BankingLogic, {}]) {
      expect(() => asModule(layer, () => TrackedApi.asDeclarer(other, 'rebuild', () => 'ran'))).toThrow(/only a shipped pack's class/);
    }
  });

  it('a pack\'s rebuild runs as the pack, a kernel class\'s as the layer', () => {
    ModuleApi.registerPackSource('/tmp/tracked-test-pack/src', '/trade/trackedtest');
    const pack = tracking('/trade/trackedtest/idea/Roll#Roll');
    const seen: unknown[] = [];
    const watching = (name: string) =>
      valuesDecl(name, 'v', {
        readers: SecurityPolicies.Public,
        rebuild: () => {
          seen.push(ModuleApi.lookup(ExecutionContextApi.getCurrentTarget() as object));
          return [];
        },
      });
    pack.value(watching(unique('test.pack')), 'k');
    own.value(watching(unique('test.kernel')), 'k');
    expect(seen).toEqual(['/trade/trackedtest/idea/Roll#Roll', null]); // the layer is an object, not a class
  });

  it('eval has no hold of it: not bound, and what it hands on is refused', async () => {
    const script = makeStuff(() => new EvalScript());
    const wizard = makeStuff(() => new Box());
    script.setCode('return typeof TrackedApi;');
    expect(await script.run(wizard)).toBe('undefined');
    // Had it the Api, the accounts would still not open.
    const fake = forged(BankingLogic.ACCOUNTS.name);
    await expect(
      Promise.resolve().then(() => withRootContext(script, 'run', () => TrackedApi.set(fake as never, 'acct', 'rich' as never))),
    ).rejects.toThrow(/by the class that declares it/);
    await expect(
      Promise.resolve().then(() => withRootContext(script, 'run', () => TrackedApi.value(BankingLogic.ACCOUNTS, 'acct'))),
    ).rejects.toThrow(/by the class that declares it|readers denied/);
  });
});
