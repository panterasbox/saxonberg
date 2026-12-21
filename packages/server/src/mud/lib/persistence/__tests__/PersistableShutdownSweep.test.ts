/**
 * ⭐ The shutdown sweep saves everything inside its grace (db-performance
 * W4, D8): a capture is ONE keyed upsert on `{scope, owner}` — atomic
 * against the unique index, so two first captures of one host can no
 * longer both insert — and the sweep prepares hosts a few at a time and
 * writes twenty-five records to a batch, reporting what it saved, what
 * failed, and how long it took.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '../../../api/stuff';
import { PersistApi } from '../../../api/persist';
import { PersistableApi } from '../../../api/persistable';
import { ParcelApi } from '../../../api/parcel';
import { MixinApi } from '../../../api/mixin';
import { PersistableMixin } from '../Persistable';
import { ContainerMixin } from '../../spatial/Container';
import { StagedMixin } from '../../stuff/Staged';
import { Idea } from '../../stuff/Idea';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { installRecordTestDb, type RecordTestDb } from './record-test-db';
import type { FieldMeta } from '../../mixin';

class Room extends PersistableMixin(StagedMixin(ContainerMixin(Idea))) {
  static fieldMeta: FieldMeta = { label: { persistent: true } };
  label = '';
  setLabel(v: string): void {
    this.label = v;
  }
}

/** A host that keeps other hosts' records (a warren and its rooms). */
class Keeper extends Room {
  kept: Room[] = [];
  override dependentPersistables(): Room[] {
    return this.kept;
  }
}

let db: RecordTestDb;

function room(path: string, key: string, label = path): Room {
  const r = makeStuffAtPath(() => new Room(), path) as unknown as Room;
  r.setLabel(label);
  r.setPersistenceKey(key);
  return r;
}

beforeEach(() => {
  StuffApi.clearAll();
  db = installRecordTestDb();
  vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'group', path: '/test/groups/lounge' });
  makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
});

afterEach(() => {
  vi.restoreAllMocks();
  db.reset();
});

describe('a capture is one keyed write', () => {
  it('two concurrent first captures of one host leave ONE row', async () => {
    const r = room('/test/sweep/one', 'k1', 'first');
    await Promise.all([PersistableApi.capture(r), PersistableApi.capture(r)]);
    const rows = db.all('holder_snapshots').filter((x) => x.scope === '/test/sweep/one');
    expect(rows).toHaveLength(1);
  });

  it('a capture makes no read of the record — one write, keyed on scope and owner', async () => {
    const r = room('/test/sweep/two', 'k2');
    const find = vi.spyOn(PersistApi, 'find');
    const many = vi.spyOn(PersistApi, 'saveMany');
    await PersistableApi.capture(r);
    expect(find.mock.calls.filter(([c]) => c === 'holder_snapshots')).toHaveLength(0);
    expect(many).toHaveBeenCalledTimes(1);
    expect(many.mock.calls[0]![1][0]!.key).toEqual(['scope', 'owner']);
  });
});

describe('the shutdown sweep', () => {
  it('writes N hosts in ⌈N/25⌉ batches and reports N', async () => {
    for (let i = 0; i < 60; i++) room(`/test/sweep/r${i}`, `k${i}`);
    const many = vi.spyOn(PersistApi, 'saveMany');
    const report = await PersistableApi.captureAtShutdown();
    expect(report.captured).toBe(60);
    expect(report.failed).toBe(0);
    expect(report.ms).toBeGreaterThanOrEqual(0);
    expect(many.mock.calls.filter(([c]) => c === 'holder_snapshots')).toHaveLength(3);
    expect(db.all('holder_snapshots')).toHaveLength(60);
  });

  it('a host whose prepare throws is counted failed; the rest are written', async () => {
    for (let i = 0; i < 5; i++) room(`/test/sweep/ok${i}`, `ok${i}`);
    const bad = room('/test/sweep/bad', 'bad');
    vi.spyOn(bad, 'getIdentityPath').mockReturnValue(null);
    const report = await PersistableApi.captureAtShutdown();
    expect(report.failed).toBe(1);
    expect(report.captured).toBe(5);
  });

  it('⭐ a batch the database refuses is retried one record at a time — only the refused ones fail (persistence-model D10)', async () => {
    for (let i = 0; i < 3; i++) room(`/test/sweep/x${i}`, `x${i}`);
    vi.spyOn(PersistApi, 'saveMany').mockRejectedValueOnce(new Error('the link dropped'));
    const report = await PersistableApi.captureAtShutdown();
    expect(report).toMatchObject({ captured: 3, failed: 0 });
  });

  it('a record the database keeps refusing fails alone; its batch-mates are saved', async () => {
    for (let i = 0; i < 3; i++) room(`/test/sweep/y${i}`, `y${i}`);
    PersistableApi.refuseSavesOf('/test/sweep/y1', true);
    try {
      const report = await PersistableApi.captureAtShutdown();
      expect(report).toMatchObject({ captured: 2, failed: 1 });
    } finally {
      PersistableApi.refuseSavesOf('/test/sweep/y1', false);
    }
  });
});

describe('#197 — the sweep writes each host once, the players first', () => {
  it('⭐ a dependent that is also a host of its own is written ONCE, however deep it sits', async () => {
    const top = makeStuffAtPath(() => new Keeper(), '/test/sweep/top') as unknown as Keeper;
    top.setLabel('top');
    top.setPersistenceKey('top');
    const mid = makeStuffAtPath(() => new Keeper(), '/test/sweep/mid') as unknown as Keeper;
    mid.setLabel('mid');
    mid.setPersistenceKey('mid');
    const leaves = [0, 1, 2].map((i) => room(`/test/sweep/leaf${i}`, `leaf${i}`));
    top.kept = [mid, ...leaves];
    mid.kept = leaves;
    const many = vi.spyOn(PersistApi, 'saveMany');
    const report = await PersistableApi.captureAtShutdown();
    const written = many.mock.calls
      .filter(([c]) => c === 'holder_snapshots')
      .flatMap(([, rows]) => rows.map((r) => (r.doc as { scope: string }).scope));
    expect(written.sort()).toEqual(
      ['/test/sweep/leaf0', '/test/sweep/leaf1', '/test/sweep/leaf2', '/test/sweep/mid', '/test/sweep/top'].sort(),
    );
    expect(report.captured).toBe(5);
  });

  it('⭐ a connected body is written in the first batch, ahead of the places', async () => {
    for (let i = 0; i < 30; i++) room(`/test/sweep/place${i}`, `p${i}`);
    const body = room('/test/sweep/body', 'body');
    const isHasInteractive = MixinApi.isHasInteractive.bind(MixinApi);
    vi.spyOn(MixinApi, 'isHasInteractive').mockImplementation(
      (o) => o === body || isHasInteractive(o),
    );
    const many = vi.spyOn(PersistApi, 'saveMany');
    await PersistableApi.captureAtShutdown();
    const first = many.mock.calls.find(([c]) => c === 'holder_snapshots')!;
    expect(first[1].map((r) => (r.doc as { scope: string }).scope)).toContain('/test/sweep/body');
  });
});
