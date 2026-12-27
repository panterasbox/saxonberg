/**
 * The kept-collection layer (sweep-2 W1): each feed keeps its answer as the
 * world changes, the funnels reach it, a logic reload keeps every keeper and
 * a registry reload rebuilds it, and eviction is not death.
 *
 * Asserts the invariant (the kept answer equals a recount), never a count of
 * anything shipped. No shipped declaration exists in W1; these are fixtures.
 */
import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { KeptApi, type KeptDeclaration } from '../kept';
import { StuffApi } from '../stuff';
import { ContainmentApi } from '../containment';
import { TestHarnessApi } from '../test-harness';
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
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from '../../lib/security/__tests__/test-setup';

class Box extends ContainerMixin(Idea) {}
/** A class nothing in this file draws from until the fast-path test enrolls a keeper over it. */
class Lone extends DetailedMixin(Idea) {}
class Item extends ContainableMixin(Idea) {}
/** A host whose record stands or not, by a flag (the dormancy predicate's two answers). */
class Kept extends PersistableMixin(ContainableMixin(Idea)) {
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

let rebuilds = 0;
let seq = 0;
const unique = (base: string): string => `${base}.${++seq}`;

/**
 * A derived keeper over every containable this file made, keyed by its
 * container. (A shipped declaration's rebuild walks the registry; a fixture's
 * walks its own population, so no registry-wide reader is needed for a test.)
 */
function derivedDecl(lifetime: 'live' | 'relation' = 'live'): KeptDeclaration<unknown> {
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

/** A recount of a derived keeper's bucket, the hard way. */
function recount(box: Stuff): Set<Stuff> {
  return new Set(made.filter((m) => !m.isDestroyed() && m.getContainer() === box));
}

beforeEach(() => {
  rebuilds = 0;
});

describe('KeptApi — derived feed', () => {
  it('a cold keeper rebuilds on its first read, then the move funnel keeps it', () => {
    const decl = derivedDecl();
    const a = makeStuff(() => new Box());
    const b = makeStuff(() => new Box());
    const x = item();
    ContainmentApi.move(x, a);
    expect([...KeptApi.members(decl, `in:${a.stuffId}`)]).toEqual([x]);
    expect(rebuilds).toBe(1);
    ContainmentApi.move(x, b);
    expect(KeptApi.countOf(decl, `in:${a.stuffId}`)).toBe(0);
    expect(KeptApi.has(decl, `in:${b.stuffId}`, x)).toBe(true);
    expect(new Set(KeptApi.members(decl, `in:${b.stuffId}`))).toEqual(recount(b));
    expect(rebuilds).toBe(1);
  });

  it('the create funnel reports a newborn after onCreate', async () => {
    const decl = derivedDecl();
    const a = makeStuff(() => new Box());
    KeptApi.members(decl, `in:${a.stuffId}`);
    const y = await StuffApi.create(() => new Item());
    made.push(y);
    ContainmentApi.move(y, a);
    expect(KeptApi.has(decl, `in:${a.stuffId}`, y)).toBe(true);
    const z = StuffApi.createSync(() => new Item());
    made.push(z);
    expect(KeptApi.has(decl, `in:${a.stuffId}`, z)).toBe(false);
    ContainmentApi.move(z, a);
    expect(new Set(KeptApi.members(decl, `in:${a.stuffId}`))).toEqual(recount(a));
  });

  it('a destroyed live member leaves', () => {
    const decl = derivedDecl();
    const a = makeStuff(() => new Box());
    const x = item();
    ContainmentApi.move(x, a);
    expect(KeptApi.countOf(decl, `in:${a.stuffId}`)).toBe(1);
    StuffApi.destruct(x);
    expect(KeptApi.countOf(decl, `in:${a.stuffId}`)).toBe(0);
  });

  it('eviction is not death: a relation keeper keeps a dormant member and drops a gone one', () => {
    const hosts: Kept[] = [];
    const decl: KeptDeclaration<unknown> = {
      name: unique('test.kept.relation'),
      storage: 'index',
      feed: { kind: 'derived', from: 'PersistableMixin', reads: [], keysOf: () => ['kept'] },
      lifetime: 'relation',
      rebuild() {
        rebuilds += 1;
        return hosts.filter((h) => !h.isDestroyed()).map((member) => ({ member }));
      },
      readers: SecurityPolicies.Public,
    };
    const dormant = makeStuffAtPath(() => new Kept(), '/test/kept/dormant', unique('/test/id/dormant'));
    const gone = makeStuffAtPath(() => new Kept(), '/test/kept/gone', unique('/test/id/gone'));
    hosts.push(dormant, gone);
    gone.persists = false;
    const dormantId = dormant.getIdentityPath()!;
    const goneId = gone.getIdentityPath()!;
    expect(KeptApi.has(decl, 'kept', dormantId)).toBe(true);
    expect(KeptApi.has(decl, 'kept', goneId)).toBe(true);
    StuffApi.destruct(dormant);
    StuffApi.destruct(gone);
    expect(KeptApi.has(decl, 'kept', dormantId)).toBe(true);
    expect(KeptApi.has(decl, 'kept', goneId)).toBe(false);
  });

  it('a class no declaration draws from is not held by any keeper', () => {
    const decl = derivedDecl();
    const box = makeStuff(() => new Box());
    KeptApi.members(decl, '');
    const inner = makeStuff(() => new Box());
    expect(KeptApi.countOf(decl, `in:${box.stuffId}`)).toBe(0);
    expect(KeptApi.has(decl, '', inner)).toBe(false);
  });
});

describe('KeptApi — written feed', () => {
  function writtenDecl(storage: 'index' | 'values', writers = true): KeptDeclaration<unknown> {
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

  it('an index: the act writes the entry, a destroyed member leaves', () => {
    const decl = writtenDecl('index');
    const x = item();
    KeptApi.set(decl, x, ['on-air']); // cold: its first read rebuilds from the source
    expect(KeptApi.countOf(decl, 'on-air')).toBe(0);
    KeptApi.set(decl, x, ['on-air']);
    expect([...KeptApi.members(decl, 'on-air')]).toEqual([x]);
    StuffApi.destruct(x);
    expect(KeptApi.countOf(decl, 'on-air')).toBe(0);
  });

  it('values: one value per key', () => {
    const decl = writtenDecl('values');
    expect(KeptApi.value(decl, 'seat')).toBeUndefined();
    KeptApi.set(decl, 'seat', '/id/x');
    expect(KeptApi.value(decl, 'seat')).toBe('/id/x');
    KeptApi.drop(decl, 'seat');
    expect(KeptApi.value(decl, 'seat')).toBeUndefined();
  });

  it('a keeper with no writers refuses every write', () => {
    const decl = writtenDecl('index', false);
    expect(() => KeptApi.set(decl, 'x', ['k'])).toThrow(/denied/);
  });

  it('a keeper refuses a reader its declaration does not admit', () => {
    const decl = { ...writtenDecl('index'), readers: SecurityPolicies.FromModule('/nowhere#Nobody') };
    expect(() => KeptApi.members(decl, '')).toThrow(/denied/);
  });
});

describe('KeptApi — rows feed', () => {
  it('a row written under its prefix stales it; the next read rebuilds', () => {
    let rows = ['/stuff/test/kept/a'];
    const decl: KeptDeclaration<unknown> = {
      name: unique('test.rows'),
      storage: 'index',
      feed: { kind: 'rows', under: ['/stuff/test/kept/'] },
      lifetime: 'relation',
      rebuild() {
        rebuilds += 1;
        return rows.map((member) => ({ member, keys: [''] }));
      },
      readers: SecurityPolicies.Public,
    };
    expect(KeptApi.countOf(decl)).toBe(1);
    const hook = makeStuff(() => new DomainHook());
    rows = [...rows, '/stuff/test/kept/b'];
    withRootContext(hook, 'aroundSave', () => KeptApi.rowWritten('/stuff/elsewhere/c'));
    expect(KeptApi.countOf(decl)).toBe(1);
    withRootContext(hook, 'aroundSave', () => KeptApi.rowWritten('/stuff/test/kept/b'));
    expect(KeptApi.countOf(decl)).toBe(2);
    expect(rebuilds).toBe(2);
    StuffApi.destruct(hook);
  });

  it('a document of its kind stales it, wherever it lies; another kind does not', () => {
    const decl: KeptDeclaration<unknown> = {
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
    KeptApi.countOf(decl);
    const hook = makeStuff(() => new DomainHook());
    withRootContext(hook, 'aroundSave', () => KeptApi.rowWritten('/home/ana/garden'));
    withRootContext(hook, 'aroundSave', () => KeptApi.kindWritten('law'));
    KeptApi.countOf(decl);
    expect(rebuilds).toBe(1);
    withRootContext(hook, 'aroundSave', () => KeptApi.kindWritten('subject'));
    KeptApi.countOf(decl);
    expect(rebuilds).toBe(2);
    StuffApi.destruct(hook);
  });

  it('a row write from outside the two funnels is refused', () => {
    expect(() => KeptApi.rowWritten('/stuff/test/kept/x')).toThrow(/denied/);
  });

  it('an asynchronous rebuild stands only once ready settles it', async () => {
    const decl: KeptDeclaration<unknown> = {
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
    expect(() => KeptApi.countOf(decl, 'k')).toThrow(/not ready/);
    await KeptApi.ready(decl);
    expect(KeptApi.countOf(decl, 'k')).toBe(1);
  });

  it('⭐ a row written while the rebuild reads is in the answer: ready and settled go round again', async () => {
    let row = 'before';
    let during: (() => void) | null = null;
    const hook = makeStuff(() => new DomainHook());
    const decl: KeptDeclaration<unknown, string> = {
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
      withRootContext(hook, 'aroundSave', () => KeptApi.rowWritten('/stuff/test/race/a'));
    };
    await KeptApi.ready(decl);
    write('one')();
    during = write('after');
    expect(await KeptApi.settled(decl, 'k')).toBe('after');
    write('later')();
    during = write('last');
    await KeptApi.ready(decl);
    expect(KeptApi.value(decl, 'k')).toBe('last');
    expect(await KeptApi.settled(decl, 'nothing')).toBeUndefined();
  });
});

describe('KeptApi — the fast path (a class nothing draws from)', () => {
  it('a class marked quiet is heard again once a keeper over it enrolls', () => {
    const lones: Lone[] = [];
    const before = StuffApi.createSync(() => new Lone());
    lones.push(before);
    const decl: KeptDeclaration<unknown> = {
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
    expect(KeptApi.has(decl, 'lone', before)).toBe(true);
    const after = StuffApi.createSync(() => new Lone());
    expect(KeptApi.has(decl, 'lone', after)).toBe(true);
    StuffApi.destruct(after);
    expect(KeptApi.has(decl, 'lone', after)).toBe(false);
  });
});

describe('KeptApi — hot reload', () => {
  // A registry of its own: a stored keeper of an earlier test holds the last one.
  beforeEach(() => StuffApi.clearAll());

  it('a logic reload keeps every keeper; a registry reload rebuilds on the next read', () => {
    const decl = derivedDecl();
    const a = makeStuff(() => new Box());
    const x = item();
    ContainmentApi.move(x, a);
    const key = `in:${a.stuffId}`;
    expect(KeptApi.countOf(decl, key)).toBe(1);
    expect(rebuilds).toBe(1);

    StuffApi.destruct(StuffApi.findByTemplatePath('/platform/idea/api/kept')!);
    expect(KeptApi.countOf(decl, key)).toBe(1);
    expect(rebuilds).toBe(1);
    const y = item();
    ContainmentApi.move(y, a);
    expect(KeptApi.countOf(decl, key)).toBe(2);

    StuffApi.destruct(StuffApi.findByTemplatePath('/platform/idea/registry/KeptRegistry')!);
    expect(new Set(KeptApi.members(decl, key))).toEqual(recount(a));
    expect(rebuilds).toBe(2);
    // …and the fresh registry is fed by the funnels again.
    ContainmentApi.move(y, null);
    expect(KeptApi.countOf(decl, key)).toBe(1);
  });

  it('the registry will not go while a keeper read from the records stands: every reader of it would throw', async () => {
    const PATH = '/platform/idea/registry/KeptRegistry';
    const decl: KeptDeclaration<unknown> = {
      name: unique('test.stored'),
      storage: 'index',
      feed: { kind: 'rows', under: ['/stuff/test/stored/'] },
      lifetime: 'relation',
      async rebuild() {
        return [{ member: 'r', keys: ['k'] }];
      },
      readers: SecurityPolicies.Public,
    };
    await KeptApi.ready(decl);
    expect(() => StuffApi.destruct(StuffApi.findByTemplatePath(PATH)!)).toThrow(/test\.stored/);
    expect(KeptApi.countOf(decl, 'k')).toBe(1);
  });

  it('a cold read that starts a rebuild nobody awaits reports the failure, and the next read starts another', async () => {
    const said = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let down = true;
    const decl: KeptDeclaration<unknown> = {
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
    expect(() => KeptApi.countOf(decl, 'k')).toThrow(/not ready/);
    await new Promise((r) => setTimeout(r, 0));
    expect(said).toHaveBeenCalledTimes(1); // an unhandled rejection would stop the server
    said.mockRestore();
    down = false;
    await KeptApi.ready(decl);
    expect(KeptApi.countOf(decl, 'k')).toBe(1);
  });
});

describe('KeptApi — audit', () => {
  it('recounts a keeper against a fresh rebuild', async () => {
    const decl = derivedDecl();
    const a = makeStuff(() => new Box());
    const x = item();
    ContainmentApi.move(x, a);
    KeptApi.countOf(decl, `in:${a.stuffId}`);
    const report = await withRootContext(TestHarnessApi, 'audit', () => KeptApi.audit(decl));
    expect(report.missing).toEqual([]);
    expect(report.extra).toBe(0);
    expect(report.kept).toBe(report.recounted);
    expect(report.reads.calls).toBeGreaterThan(0);
  });

  it('by name: the same recount, and nothing for a keeper nobody has read', async () => {
    const decl = derivedDecl();
    const named = (name: string) => withRootContext(TestHarnessLogic, 'recount', () => KeptApi.auditNamed(name));
    expect(await named(decl.name)).toBeNull();
    const a = makeStuff(() => new Box());
    ContainmentApi.move(item(), a);
    KeptApi.countOf(decl, `in:${a.stuffId}`);
    const report = await named(decl.name);
    expect(report?.name).toBe(decl.name);
    expect(report?.missing).toEqual([]);
  });

  it('is the test harness’s only', async () => {
    await expect(Promise.resolve().then(() => KeptApi.audit(derivedDecl()))).rejects.toThrow(/denied/);
    await expect(Promise.resolve().then(() => KeptApi.auditNamed('player.online'))).rejects.toThrow(/denied/);
  });
});
