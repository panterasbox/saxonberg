/**
 * #366 — only the box's own writers write the box's ledger.
 *
 * `UpdateEventsHook` admits a write made at the process edge (the boot
 * row) or directly under a `boot` / `stop` / `update` root (the stop, the
 * follower), and refuses one made from inside any other frame — a
 * controller, a brain, a pack's `src/` — or under any other system's root.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import UpdateEventsHook from '../UpdateEventsHook';
import { PersistApi } from '../../../../api/persist';
import { StuffApi } from '../../../../api/stuff';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { Collections } from '../../../../lib/persistence/Collections';
import { SecurityError } from '../../../../lib/security/errors';
import UpdateEvent from '../../../../lib/update/UpdateEvent';
import { makeStuff } from '../../../../lib/security/__tests__/test-setup';
import { Idea } from '../../../../lib/stuff/Idea';

let written: Record<string, unknown>[];

const asRoot = <T>(system: string, fn: () => T): T =>
  ExecutionContextApi.runRoot(null, `system:${system}`, fn, { acting: { system } });

/** World code: any Stuff's dispatched frame on the stack. */
class WorldThing extends Idea {}
const asWorld = <T>(fn: () => T): T => {
  const thing = makeStuff(() => new WorldThing());
  return ExecutionContextApi.run(null, thing, 'act', undefined, fn);
};

const row = (): UpdateEvent =>
  new UpdateEvent().fill({ kind: 'boot', at: 1, sha: 'forged', version: 'forged' });

beforeEach(() => {
  StuffApi.clearAll();
  written = [];
  const hook = makeStuff(() => new UpdateEventsHook());
  // The manager's write, with this collection's chain in front of it.
  vi.spyOn(PersistenceManager.get(), 'save').mockImplementation(async (collection, doc) =>
    collection === Collections.UpdateEvents
      ? hook.aroundSave(collection, doc, async (d) => {
          written.push(d);
          return 'id';
        })
      : 'id'
  );
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the box ledger admits its own writers', () => {
  it('the boot row, written at the process edge', async () => {
    // Nothing on the stack — no test root either: `AppBootstrap.run`'s own.
    ExecutionContextApi._clearForTesting();
    await row().save();
    expect(written).toHaveLength(1);
  });

  it.each(['boot', 'stop', 'update'])('a row written directly under the %s root', async (system) => {
    await asRoot(system, () => row().save());
    expect(written).toHaveLength(1);
  });
});

describe('⭐ the box ledger refuses everyone else (#366)', () => {
  it('a Document save from world code', async () => {
    await expect(asWorld(() => row().save())).rejects.toBeInstanceOf(SecurityError);
    expect(written).toEqual([]);
  });

  it('a raw PersistApi.save from world code', async () => {
    await expect(
      asWorld(() => PersistApi.save(Collections.UpdateEvents, { kind: 'stop', at: 2 }))
    ).rejects.toBeInstanceOf(SecurityError);
    expect(written).toEqual([]);
  });

  it('world code running under a writer root', async () => {
    await expect(asRoot('update', () => asWorld(() => row().save()))).rejects.toBeInstanceOf(
      SecurityError
    );
    expect(written).toEqual([]);
  });

  it('a root that is not a system (the test itself acting)', async () => {
    await expect(row().save()).rejects.toBeInstanceOf(SecurityError);
    expect(written).toEqual([]);
  });

  it("another system's root", async () => {
    await expect(asRoot('residency', () => row().save())).rejects.toBeInstanceOf(SecurityError);
    expect(written).toEqual([]);
  });

  it('a delete from world code', async () => {
    const hook = makeStuff(() => new UpdateEventsHook());
    const next = vi.fn(async () => undefined);
    await expect(
      asWorld(() => hook.aroundDelete(Collections.UpdateEvents, 'id', next))
    ).rejects.toBeInstanceOf(SecurityError);
    expect(next).not.toHaveBeenCalled();
  });
});
