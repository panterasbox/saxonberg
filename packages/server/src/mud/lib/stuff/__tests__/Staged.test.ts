import "../../../../test-bootstrap";
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { EXIT_KIND_TEST_ROWS } from '../../../../mud/lib/security/__tests__/test-setup';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Stuff } from '../Stuff';
import { Idea } from '../Idea';
import { SingletonMixin } from '../Singleton';
import { StagedMixin } from '../Staged';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { PersistenceManager, Collections } from '../../../../backend/PersistenceManager';
import { StuffApi } from '../../../api/stuff';
import { BehavedMixin } from '../../behavior/Behaved';
import { MixinApi } from '../../../api/mixin';
import type { FieldMeta } from '../../mixin';
import { OrganismMixin } from '../../species/Organism';
import { PersistableMixin } from '../../persistence/Persistable';
import { PersistableApi } from '../../../api/persistable';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';

/**
 * StagedMixin tests — exercises the Phase-2 cascade end-to-end via
 * `StuffApi.singleton` against an in-memory Mongo store.
 */
type Doc = Record<string, unknown> & {
  _id?: string;
  path: string;
  class: string;
  data: Record<string, unknown>;
};

function installInMemoryStore(initial: Doc[] = []): Doc[] {
  // ⭐ Every exit is a clone of a kind row and every boundary's anchor
  // pair is a clone too, so a store with no rows cannot build one.
  const store: Doc[] = [...(EXIT_KIND_TEST_ROWS as unknown as Doc[]), ...initial].map(
    (d, i) => ({ ...d, _id: String(i + 1) }),
  );

  const save = vi.fn(async (_c: string, doc: Doc) => {
    const copy = { ...doc };
    if (copy._id) {
      const idx = store.findIndex((d) => d._id === copy._id);
      if (idx >= 0) store[idx] = copy;
      else store.push(copy);
      return copy._id!;
    }
    copy._id = String(store.length + 1);
    store.push(copy);
    return copy._id;
  });

  const find = vi.fn(async (collection: string, query: Record<string, unknown>) => {
    if (collection !== Collections.Content) return [];
    if (typeof query.path === 'string') {
      return store.filter((d) => d.path === query.path);
    }
    return store.slice();
  });

  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    save,
    find,
  }) as unknown as PersistenceManager);

  return store;
}

// Test classes exposed via /test/* paths in the in-memory store so the
// dynamic-import path in StuffApi.loadClassByPath can resolve them. We
// can't actually do that (the import path would be physical), so we
// register the test classes directly via the in-memory store using
// real existing classes — but for class-shape checking we use
// `MixinApi.hasMixin` overload on the test classes via the export
// names below. Since the loadClassByPath dance is exercised by
// existing Apis (and we can't author new `/test/*.js` modules from
// tests), we test StagedMixin against real classes that compose
// the right shapes.

// Container + Singleton (folder-shaped — use ContainableMixin too so
// it's both container and containable, but we'll only use the
// container side here).
const SingletonContainerBase = SingletonMixin(
  ContainableMixin(ContainerMixin(Idea))
);
class SingletonContainerTest extends SingletonContainerBase {
  static fieldMeta: FieldMeta = {};
}

// Non-singleton Container.
const NonSingletonContainerBase = ContainableMixin(ContainerMixin(Idea));

// A Behaved containable — the cast shape (the designation-gate tests).
const BehavedAgentBase = BehavedMixin(ContainableMixin(ContainerMixin(Idea)));
class BehavedAgentTest extends BehavedAgentBase {
  static fieldMeta: FieldMeta = {};
}
class LivingAgentTest extends OrganismMixin(BehavedAgentBase) {
  static fieldMeta: FieldMeta = {};
}
// A Behaved containable that keeps itself — a kept animal's shape.
class PersistableAgentTest extends PersistableMixin(BehavedAgentBase) {
  static fieldMeta: FieldMeta = {};
}
class NonSingletonContainerTest extends NonSingletonContainerBase {
  static fieldMeta: FieldMeta = {};
}

// A populating Container (composes Staged + Container + Containable;
// no Singleton — we control its life cycle by hand).
const StagedHostBase = StagedMixin(
  ContainableMixin(ContainerMixin(Idea))
);
class StagedHostTest extends StagedHostBase {
  static fieldMeta: FieldMeta = {};
}

describe('StagedMixin', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('declares props and cast as instruction fields', () => {
    const fields = MixinApi.getAllInstructionFields(StagedHostTest);
    expect(fields).toContain('props');
    expect(fields).toContain('cast');
  });

  it('declares _mixinName = "StagedMixin"', () => {
    const mixins = MixinApi.queryMixins(StagedHostTest);
    const names = mixins.map((m) => m._mixinName || m.name);
    expect(names).toContain('StagedMixin');
  });

  it('exposes applyProps on instances', async () => {
    installInMemoryStore([
      {
        path: TemplateApplier.templatePath,
        class: '/platform/idea/TemplateApplier',
        data: {},
      },
    ]);
    const host = await StuffApi.create(() => new StagedHostTest());
    expect(typeof (host as unknown as { applyProps: unknown }).applyProps)
      .toBe('function');
  });

  it('handles empty populates array gracefully', async () => {
    installInMemoryStore([
      {
        path: TemplateApplier.templatePath,
        class: '/platform/idea/TemplateApplier',
        data: {},
      },
    ]);
    const host = await StuffApi.create(() => new StagedHostTest());
    await host.applyProps([]);
    expect(host.getContents().length).toBe(0);
  });

  it('skips malformed entries (non-strings, empty strings)', async () => {
    installInMemoryStore([
      {
        path: TemplateApplier.templatePath,
        class: '/platform/idea/TemplateApplier',
        data: {},
      },
    ]);
    const host = await StuffApi.create(() => new StagedHostTest());
    await host.applyProps([
      '',
      null as unknown as string,
      42 as unknown as string,
    ]);
    expect(host.getContents().length).toBe(0);
  });

  it('handles non-array specs as a no-op (defensive)', async () => {
    installInMemoryStore([
      {
        path: TemplateApplier.templatePath,
        class: '/platform/idea/TemplateApplier',
        data: {},
      },
    ]);
    const host = await StuffApi.create(() => new StagedHostTest());
    await host.applyProps(undefined as unknown as string[]);
    expect(host.getContents().length).toBe(0);
  });

  it('throws when a populates entry references a missing template', async () => {
    installInMemoryStore([
      {
        path: TemplateApplier.templatePath,
        class: '/platform/idea/TemplateApplier',
        data: {},
      },
    ]);
    const host = await StuffApi.create(() => new StagedHostTest());
    await expect(
      host.applyProps(['/test/missing'])
    ).rejects.toThrow(/no template at '\/test\/missing'/);
  });

  describe('dispatch by singleton-shape', () => {
    // We can't dynamically author /test/*.js modules from tests, so we
    // verify the dispatch by mocking StuffApi.loadClassByPath to return
    // our local test classes and StuffApi.singleton / clone to capture
    // calls. These tests pin the singleton-vs-clone dispatch and the
    // skip-when-already-placed semantics.

    it('dispatches to singleton() for singleton-shaped source templates', async () => {
      installInMemoryStore([
        {
          path: TemplateApplier.templatePath,
          class: '/platform/idea/TemplateApplier',
          data: {},
        },
        {
          path: '/test/singleton-child',
          class: '/test/SingletonContainerTest',
          data: {},
        },
      ]);

      // Stub the class loader to return our test class.
      vi.spyOn(StuffApi, 'loadClassByPath').mockImplementation(
        async (path: string) => {
          if (path === '/test/SingletonContainerTest') {
            return SingletonContainerTest as unknown as new (
              ...a: unknown[]
            ) => Stuff;
          }
          throw new Error(`unexpected class path: ${path}`);
        }
      );

      // Stub singleton to return a fresh singleton instance (pre-placed nowhere).
      const fakeChild = await StuffApi.create(() => new SingletonContainerTest());
      const singletonSpy = vi
        .spyOn(StuffApi, 'singleton')
        .mockImplementation(async (_path: string) => fakeChild as never);

      const host = await StuffApi.create(() => new StagedHostTest());
      await host.applyProps(['/test/singleton-child']);

      expect(singletonSpy).toHaveBeenCalledWith('/test/singleton-child');
      expect(host.hasContainable(fakeChild)).toBe(true);
    });

    it('dispatches to clone() for non-singleton source templates', async () => {
      installInMemoryStore([
        {
          path: TemplateApplier.templatePath,
          class: '/platform/idea/TemplateApplier',
          data: {},
        },
        {
          path: '/test/non-singleton-child',
          class: '/test/NonSingletonContainerTest',
          data: {},
        },
      ]);

      vi.spyOn(StuffApi, 'loadClassByPath').mockImplementation(
        async (path: string) => {
          if (path === '/test/NonSingletonContainerTest') {
            return NonSingletonContainerTest as unknown as new (
              ...a: unknown[]
            ) => Stuff;
          }
          throw new Error(`unexpected class path: ${path}`);
        }
      );

      const fakeChild = await StuffApi.create(
        () => new NonSingletonContainerTest()
      );
      const cloneSpy = vi
        .spyOn(StuffApi, 'clone')
        .mockImplementation(async (_path: string) => fakeChild as never);

      const host = await StuffApi.create(() => new StagedHostTest());
      await host.applyProps(['/test/non-singleton-child']);

      expect(cloneSpy).toHaveBeenCalledWith('/test/non-singleton-child');
      expect(host.hasContainable(fakeChild)).toBe(true);
    });

    it('skips moving a singleton already placed elsewhere', async () => {
      installInMemoryStore([
        {
          path: TemplateApplier.templatePath,
          class: '/platform/idea/TemplateApplier',
          data: {},
        },
        {
          path: '/test/elsewhere-singleton',
          class: '/test/SingletonContainerTest',
          data: {},
        },
      ]);

      vi.spyOn(StuffApi, 'loadClassByPath').mockImplementation(
        async () =>
          SingletonContainerTest as unknown as new (...a: unknown[]) => Stuff
      );

      const elsewhere = await StuffApi.create(() => new StagedHostTest());
      const child = await StuffApi.create(() => new SingletonContainerTest());
      // Pre-place the child elsewhere.
      const { ContainmentApi } = await import('../../../api/containment');
      ContainmentApi.move(child, elsewhere);
      expect(child.getContainer()).toBe(elsewhere);

      vi.spyOn(StuffApi, 'singleton').mockImplementation(
        async (_path: string) => child as never
      );

      const host = await StuffApi.create(() => new StagedHostTest());
      await host.applyProps(['/test/elsewhere-singleton']);

      // Still elsewhere — skip preserved its placement.
      expect(child.getContainer()).toBe(elsewhere);
      expect(host.hasContainable(child)).toBe(false);
    });

    it('always moves non-singletons even if they had a prior container (fresh clones)', async () => {
      installInMemoryStore([
        {
          path: TemplateApplier.templatePath,
          class: '/platform/idea/TemplateApplier',
          data: {},
        },
        {
          path: '/test/non-singleton-child',
          class: '/test/NonSingletonContainerTest',
          data: {},
        },
      ]);

      vi.spyOn(StuffApi, 'loadClassByPath').mockImplementation(
        async () =>
          NonSingletonContainerTest as unknown as new (
            ...a: unknown[]
          ) => Stuff
      );

      const child = await StuffApi.create(
        () => new NonSingletonContainerTest()
      );
      // Pre-place into something else.
      const { ContainmentApi } = await import('../../../api/containment');
      const elsewhere = await StuffApi.create(() => new StagedHostTest());
      ContainmentApi.move(child, elsewhere);

      vi.spyOn(StuffApi, 'clone').mockImplementation(
        async (_path: string) => child as never
      );

      const host = await StuffApi.create(() => new StagedHostTest());
      await host.applyProps(['/test/non-singleton-child']);

      // Moved into host regardless of prior container.
      expect(child.getContainer()).toBe(host);
      expect(host.hasContainable(child)).toBe(true);
      expect(elsewhere.hasContainable(child)).toBe(false);
    });
  });

  describe('the designation gate (props vs cast)', () => {
    const seedStore = () =>
      installInMemoryStore([
        {
          path: TemplateApplier.templatePath,
          class: '/platform/idea/TemplateApplier',
          data: {},
        },
        { path: '/test/agent-child', class: '/test/BehavedAgentTest', data: {} },
        {
          path: '/test/thing-child',
          class: '/test/NonSingletonContainerTest',
          data: {},
        },
      ]);
    const stubLoader = () =>
      vi.spyOn(StuffApi, 'loadClassByPath').mockImplementation(
        async (path: string) => {
          if (path === '/test/BehavedAgentTest') {
            return BehavedAgentTest as unknown as new (...a: unknown[]) => Stuff;
          }
          if (path === '/test/NonSingletonContainerTest') {
            return NonSingletonContainerTest as unknown as new (
              ...a: unknown[]
            ) => Stuff;
          }
          throw new Error(`unexpected class path: ${path}`);
        }
      );

    it('applyProps THROWS on a Behaved entry — that is cast, not props', async () => {
      seedStore();
      stubLoader();
      const cloneSpy = vi.spyOn(StuffApi, 'clone');
      const host = await StuffApi.create(() => new StagedHostTest());
      await expect(host.applyProps(['/test/agent-child'])).rejects.toThrow(
        /cast, not props/
      );
      // The gate fires BEFORE minting — no half-made NPC left behind.
      expect(cloneSpy).not.toHaveBeenCalled();
      // The once-flag stays clear: a designation error is not "populated".
      expect(host.isStaged()).toBe(false);
    });

    it('applyCast THROWS on a non-Behaved entry — that is a prop, not cast', async () => {
      seedStore();
      stubLoader();
      const cloneSpy = vi.spyOn(StuffApi, 'clone');
      const host = await StuffApi.create(() => new StagedHostTest());
      await expect(host.applyCast(['/test/thing-child'])).rejects.toThrow(
        /prop, not cast/
      );
      expect(cloneSpy).not.toHaveBeenCalled();
      expect(host.isStaged()).toBe(false);
    });

    // A kept animal's pinned record, minted under the line it was staged
    // for (`Bonded.keepSelf`: `cast:<host>/<part>#<uuid>`).
    const keptFrom = (line: string) => ({ scope: '/test/agent-child', key: `cast:${line}#k1` });
    const keptAnimalWorld = () => {
      seedStore();
      vi.spyOn(StuffApi, 'loadClassByPath').mockImplementation(
        async () => PersistableAgentTest as unknown as new (...a: unknown[]) => Stuff,
      );
      vi.spyOn(StuffApi, 'clone').mockImplementation(
        async () => (await StuffApi.create(() => new PersistableAgentTest())) as never,
      );
    };
    const hostAt = (path: string): StagedHostTest => {
      const host = makeStuffAtPath(() => new StagedHostTest(), path);
      return host;
    };

    it('applyCast mints no second stray for a line that became a kept animal', async () => {
      // Found by the organism-sleep drive's restart: the plaza's named cat
      // (pinned, stood up by the pin roll) came back beside a fresh stray.
      keptAnimalWorld();
      vi.spyOn(PersistableApi, 'pinned').mockResolvedValue([keptFrom('/test/plaza/test/agent-child')]);
      const cloneSpy = vi.mocked(StuffApi.clone);
      const host = hostAt('/test/plaza');
      await host.applyCast(['/test/agent-child']);
      expect(cloneSpy).not.toHaveBeenCalled();
      expect(host.getContents().length).toBe(0);
    });

    it('a duplicate line still mints its own: the kept animal stands in for ONE line', async () => {
      keptAnimalWorld();
      const pinned = vi
        .spyOn(PersistableApi, 'pinned')
        .mockResolvedValue([keptFrom('/test/plaza/test/agent-child~2')]);
      const host = hostAt('/test/plaza');
      await host.applyCast(['/test/agent-child', '/test/agent-child', '/test/agent-child']);
      // Lines 1 and 3 mint; line 2 is the kept animal's.
      expect(host.getContents().length).toBe(2);
      const lines = host.getContents().map((c) => (c as unknown as PersistableAgentTest).getCastLine());
      expect(lines).toEqual(['/test/plaza/test/agent-child', '/test/plaza/test/agent-child~3']);
      // ⭐ One read of the pinned set for the whole pass, not one a line.
      expect(pinned).toHaveBeenCalledTimes(1);
    });

    it('⭐ every living copy is minted with the line it was staged for — two copies, two births', async () => {
      seedStore();
      vi.spyOn(StuffApi, 'loadClassByPath').mockImplementation(
        async () => LivingAgentTest as unknown as new (...a: unknown[]) => Stuff,
      );
      const cloned = vi.spyOn(StuffApi, 'clone').mockImplementation(
        async () => (await StuffApi.create(() => new LivingAgentTest())) as never,
      );
      await hostAt('/test/plaza').applyCast(['/test/agent-child', '/test/agent-child']);
      expect(cloned.mock.calls.map((c) => c[2])).toEqual([
        { dataOverlay: { bornLine: '/test/plaza/test/agent-child' } },
        { dataOverlay: { bornLine: '/test/plaza/test/agent-child~2' } },
      ]);
    });

    it('the same row cast in another place still mints — the pin is the plaza line’s', async () => {
      keptAnimalWorld();
      vi.spyOn(PersistableApi, 'pinned').mockResolvedValue([keptFrom('/test/plaza/test/agent-child')]);
      const market = hostAt('/test/market');
      await market.applyCast(['/test/agent-child']);
      expect(market.getContents().length).toBe(1);
    });

    it('a pinned record of the row that names no line suppresses nothing', async () => {
      keptAnimalWorld();
      vi.spyOn(PersistableApi, 'pinned').mockResolvedValue([{ scope: '/test/agent-child', key: 'k1' }]);
      const host = hostAt('/test/plaza');
      await host.applyCast(['/test/agent-child']);
      expect(host.getContents().length).toBe(1);
    });

    it('applyCast mints a Behaved entry into the host', async () => {
      seedStore();
      stubLoader();
      const npc = await StuffApi.create(() => new BehavedAgentTest());
      vi.spyOn(StuffApi, 'clone').mockImplementation(
        async (_path: string) => npc as never
      );
      const host = await StuffApi.create(() => new StagedHostTest());
      await host.applyCast(['/test/agent-child']);
      expect(host.hasContainable(npc)).toBe(true);
      // Each list guards its own once-flag: cast laid, props still open.
      expect(host.isStaged()).toBe(true);
      await host.applyCast(['/test/agent-child']); // no-op — laid once
      expect(host.getContents().length).toBe(1);
    });
  });
});
