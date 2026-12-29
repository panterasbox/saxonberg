/**
 * ⭐ A stale reference never bricks a restore (stale-reference boot slate).
 * A record that cites a row since moved or deleted sets that ONE thing
 * aside, says so in one line naming it, and the rest of the record
 * restores — no migration, no throw out of the boot.
 */
import '../../../../test-bootstrap';
import { withSaveMany } from './pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Idea } from '../../stuff/Idea';
import { PersistableMixin } from '../Persistable';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { StuffApi } from '../../../api/stuff';
import { PersistableApi } from '../../../api/persistable';
import { ContainmentApi } from '../../../api/containment';
import { ParcelApi } from '../../../api/parcel';
import { PackApi } from '../../../api/pack';
import { Template } from '../../stuff/Template';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';
import type { FieldMeta } from '../../mixin';

class Room extends PersistableMixin(ContainerMixin(Idea)) {
  static fieldMeta: FieldMeta = {};
}
class Cup extends ContainableMixin(Idea) {
  static fieldMeta: FieldMeta = {};
}

let snapshots: Record<string, unknown>[];

beforeEach(() => {
  StuffApi.clearAll();
  snapshots = [];
  const find = vi.fn(async (col: string, q: Record<string, unknown>) =>
    col === 'holder_snapshots' ? snapshots.filter((d) => Object.entries(q).every(([k, v]) => d[k] === v)) : [],
  );
  const save = vi.fn(async (col: string, doc: Record<string, unknown>) => {
    if (col !== 'holder_snapshots') return 'id';
    const i = snapshots.findIndex((d) => d.scope === doc.scope && d.owner === doc.owner);
    if (i >= 0) snapshots[i] = { ...doc, _id: snapshots[i]!._id };
    else snapshots.push({ ...doc, _id: String(snapshots.length + 1) });
    return 'id';
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ isConnected: () => true, save, find, findById: vi.fn(), delete: vi.fn() }) as unknown as PersistenceManager,
  );
  vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'group', path: '/test/groups/g' });
  makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
});
afterEach(() => vi.restoreAllMocks());

/** A room holding a cup that stays and one whose row is about to go. */
async function roomRecordWithAMovedRow(): Promise<void> {
  const room = makeStuffAtPath(() => new Room(), '/w/room');
  ContainmentApi.move(makeStuffAtPath(() => new Cup(), '/t/cup'), room);
  ContainmentApi.move(makeStuffAtPath(() => new Cup(), '/t/moved'), room);
  await PersistableApi.capture(room);
  StuffApi.clearAll();
  makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
}

describe('⭐ a restore that meets a missing row', () => {
  it('sets the item aside, says so once, and restores the rest', async () => {
    await roomRecordWithAMovedRow();
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      if (path === '/t/moved') throw new Error(`Template not found: ${path}`);
      return makeStuffAtPath(() => new Cup(), path);
    }) as unknown as typeof StuffApi.clone);
    vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);

    const again = makeStuffAtPath(() => new Room(), '/w/room');
    await expect(PersistableApi.materialize(again)).resolves.toBeUndefined();

    expect(again.getContents().map((c) => c.getTemplatePath())).toEqual(['/t/cup']);
    const said = warn.mock.calls.map(([m]) => String(m)).filter((m) => m.includes('restore skipped'));
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("'/t/moved'");
  });

  it('⚠ a missing row under a pack this world did not install THROWS — never sets the goods aside', async () => {
    await roomRecordWithAMovedRow();
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      if (path === '/t/moved') throw new Error(`Template not found: ${path}`);
      return makeStuffAtPath(() => new Cup(), path);
    }) as unknown as typeof StuffApi.clone);
    vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
    vi.spyOn(PackApi, 'uninstalledPackOf').mockImplementation((p) => (p === '/t/moved' ? 'trade-t' : null));

    const again = makeStuffAtPath(() => new Room(), '/w/room');
    await expect(PersistableApi.materialize(again)).rejects.toThrow(/pack 'trade-t'.*did not install it/);
  });

  it('a failure of a row that IS there still throws — only a missing row is set aside', async () => {
    await roomRecordWithAMovedRow();
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
      if (path === '/t/moved') throw new Error('a real defect');
      return makeStuffAtPath(() => new Cup(), path);
    }) as unknown as typeof StuffApi.clone);
    vi.spyOn(Template, 'findByPath').mockResolvedValue({ path: '/t/moved', class: '/platform/thing/Thing' } as unknown as Template);

    const again = makeStuffAtPath(() => new Room(), '/w/room');
    await expect(PersistableApi.materialize(again)).rejects.toThrow('a real defect');
  });
});

describe('PackApi.uninstalledPackOf — which root a missing row lies under', () => {
  const before = process.env.SAXONBERG_PACKS;
  afterEach(() => {
    if (before === undefined) delete process.env.SAXONBERG_PACKS;
    else process.env.SAXONBERG_PACKS = before;
  });

  it('names a shipped pack this world left out; null under an installed root or no pack root', () => {
    process.env.SAXONBERG_PACKS = 'platform';
    expect(PackApi.uninstalledPackOf('/trade/mining/thing/ore')).toBe('trade-mining');
    expect(PackApi.uninstalledPackOf('/platform/thing/Thing')).toBeNull();
    expect(PackApi.uninstalledPackOf('/stuff/thing/cup')).toBeNull();
    delete process.env.SAXONBERG_PACKS;
    expect(PackApi.uninstalledPackOf('/trade/mining/thing/ore')).toBeNull();
  });
});
