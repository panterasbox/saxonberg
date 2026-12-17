/**
 * ⭐⭐ live-ops D13 — a sync never destroys what somebody keeps.
 *
 * A row the pack drops is deleted only when no instance of it is in
 * somebody's keeping: live and `isKept()` (a good in a kept room, carried
 * by a body that keeps itself, in a locker standing in a plain room), or
 * in the record of a host that is not loaded (a player who is not here).
 * Otherwise the delete waits as a `deleted-vs-kept` conflict with the
 * count — the row and its baseline stay, the kept instances stay, and the
 * unkept live instances go as before. `pack resolve … --take-pack` is the
 * content reset and takes them all.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { rmSync } from 'fs';
import { join } from 'path';
import { PackApi } from '../../../../api/pack';
import { StuffApi } from '../../../../api/stuff';
import { PersistableApi } from '../../../../api/persistable';
import { ContainmentApi } from '../../../../api/containment';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { Idea } from '../../../../lib/stuff/Idea';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { ContainerMixin } from '../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../lib/spatial/Containable';
import { PersistableMixin } from '../../../../lib/persistence/Persistable';
import type { FieldMeta } from '../../../../lib/mixin';
import TemplateApplier from '../../TemplateApplier';
import Avatar from '../../../agent/PrimaryAvatar';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import {
  store,
  stubPersist,
  stubClassResolution,
  quietConsole,
  contentRows,
  recordOf,
  writePack,
  cleanupPacks,
} from './pack-harness';

/** A room that keeps its contents. */
class KeptRoom extends PersistableMixin(ContainerMixin(Idea)) {
  static fieldMeta: FieldMeta = {};
}
/** A place that keeps nothing (a street, a plaza). */
class PlainHall extends ContainerMixin(Idea) {
  static fieldMeta: FieldMeta = {};
}
/** A kept container that can stand anywhere — a locker. */
class Locker extends PersistableMixin(ContainerMixin(ContainableMixin(Idea))) {
  static fieldMeta: FieldMeta = {};
}
/** The good whose row the pack drops. */
class Cup extends ContainableMixin(Idea) {
  static fieldMeta: FieldMeta = {};
}

const CUP_REL = 'stuff/thing/cup.yaml';
const CUP = '/stuff/thing/cup';

beforeEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  stubPersist();
  stubClassResolution();
  quietConsole();
  vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
  makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
});
afterEach(() => {
  vi.restoreAllMocks();
  cleanupPacks();
});

/** Install a pack shipping the cup row, then drop its file: the next sync wants to delete it. */
async function installThenDrop(): Promise<string> {
  const root = writePack('p', [{ rel: CUP_REL, data: { name: 'cup' } }]);
  await PackApi.install([root]);
  rmSync(join(root, 'content', CUP_REL));
  return root;
}

function cupIn(container: Stuff): Cup {
  const cup = makeStuffAtPath(() => new Cup(), CUP);
  ContainmentApi.move(cup, container as never);
  return cup;
}

async function keptRoom(path: string): Promise<KeptRoom> {
  const room = makeStuffAtPath(() => new KeptRoom(), path);
  await PersistableApi.capture(room);
  return room;
}

const conflict = (): { reason: string; kept?: number } | undefined =>
  recordOf('p')!.conflicts.find((c) => c.path === CUP);

describe('⭐ D13 — a dropped row waits while somebody keeps an instance', () => {
  it('a good in a kept room: the row, its baseline and the good stay; the delete waits with the count', async () => {
    const root = await installThenDrop();
    const room = await keptRoom('/w/room');
    const cup = cupIn(room);
    // The room's own record cites the cup too — a loaded host's record is not counted twice.
    await PersistableApi.capture(room);

    const r = await PackApi.sync('p', root);

    expect(r.deleted).toEqual([]);
    expect(r.conflicts).toEqual([CUP]);
    expect(conflict()).toMatchObject({ reason: 'deleted-vs-kept', kept: 1 });
    expect(contentRows().map((row) => row.path)).toEqual([CUP]);
    expect(recordOf('p')!.rows[CUP]).toBeDefined();
    expect(cup.isDestroyed()).toBe(false);
  });

  it("a carried good: a player's body keeps itself, so what it carries is kept", async () => {
    const root = await installThenDrop();
    // A played body keeps itself once its record is established (what its
    // first save does) — `Creature.isKept`.
    const bea = makeStuffAtPath(() => new Avatar(), '/platform/agent/Avatar/bea');
    expect(bea.isKept()).toBe(false);
    bea.setPersistenceKey('/platform/agent/Avatar/bea');
    expect(bea.isKept()).toBe(true);
    // Carrying needs hands and a body plan this harness has none of: the
    // carrier is a host that keeps itself the same way, and what it holds
    // is asked of it.
    const carrier = makeStuffAtPath(() => new Locker(), '/platform/agent/Avatar/cai');
    carrier.setPersistenceKey('/platform/agent/Avatar/cai');
    const cup = cupIn(carrier);

    await PackApi.sync('p', root);

    expect(conflict()).toMatchObject({ reason: 'deleted-vs-kept', kept: 1 });
    expect(cup.isDestroyed()).toBe(false);
  });

  it('a locker standing in a plain room keeps what is in it; the room itself keeps nothing', async () => {
    const root = await installThenDrop();
    const hall = makeStuffAtPath(() => new PlainHall(), '/w/hall');
    const locker = makeStuffAtPath(() => new Locker(), '/t/locker');
    ContainmentApi.move(locker, hall as never);
    await PersistableApi.capture(locker, '/w/hall/lockers');
    const inLocker = cupIn(locker);
    const onFloor = cupIn(hall);

    await PackApi.sync('p', root);

    expect(conflict()).toMatchObject({ reason: 'deleted-vs-kept', kept: 1 });
    expect(inLocker.isDestroyed()).toBe(false);
    // Nobody keeps the one on the floor: it goes, as a deleted row's would.
    expect(onFloor.isDestroyed()).toBe(true);
  });

  it("an unloaded player's record keeps it: nothing live, the delete still waits", async () => {
    const root = await installThenDrop();
    store.rows.push({
      __col: 'holder_snapshots',
      _id: 'rec-gone',
      scope: '/platform/agent/Avatar/gone',
      owner: '/platform/agent/Avatar/gone',
      writtenAt: 1,
      state: {
        ContainerMixin: {
          contents: [
            { templatePath: CUP, state: {}, placement: { on: null } },
            // A satchel carried, the cup inside it: still theirs.
            { templatePath: '/t/satchel', state: { ContainerMixin: { contents: [{ templatePath: CUP, state: {}, placement: {} }] } }, placement: {} },
          ],
        },
      },
    });

    const r = await PackApi.sync('p', root);

    expect(r.deleted).toEqual([]);
    expect(conflict()).toMatchObject({ reason: 'deleted-vs-kept', kept: 2 });
    expect(contentRows().map((row) => row.path)).toEqual([CUP]);
  });

  it('nobody keeps it: the row is deleted and the live instance goes, as before', async () => {
    const root = await installThenDrop();
    const hall = makeStuffAtPath(() => new PlainHall(), '/w/hall');
    const cup = cupIn(hall);

    const r = await PackApi.sync('p', root);

    expect(r.deleted).toEqual([CUP]);
    expect(conflict()).toBeUndefined();
    expect(contentRows()).toEqual([]);
    expect(cup.isDestroyed()).toBe(true);
  });

  it('once nobody keeps it any more, the next sync deletes it', async () => {
    const root = await installThenDrop();
    const room = await keptRoom('/w/room');
    const cup = cupIn(room);
    await PackApi.sync('p', root);
    expect(conflict()).toMatchObject({ reason: 'deleted-vs-kept' });

    ContainmentApi.move(cup, makeStuffAtPath(() => new PlainHall(), '/w/hall') as never);
    await PersistableApi.capture(room);
    const r = await PackApi.sync('p', root);

    expect(r.deleted).toEqual([CUP]);
    expect(conflict()).toBeUndefined();
    expect(cup.isDestroyed()).toBe(true);
  });

  it('`pack resolve … --take-pack` is the content reset: the row goes, and the kept instances with it', async () => {
    const root = await installThenDrop();
    const room = await keptRoom('/w/room');
    const cup = cupIn(room);
    await PackApi.sync('p', root);

    const r = await PackApi.resolve('p', CUP, 'take-pack', root);

    expect(r!.deleted).toEqual([CUP]);
    expect(contentRows()).toEqual([]);
    expect(conflict()).toBeUndefined();
    expect(cup.isDestroyed()).toBe(true);
  });
});
