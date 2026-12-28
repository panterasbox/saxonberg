import "../../../../test-bootstrap";
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { Idea } from '../../../lib/stuff/Idea';
import TemplateApplier from '../TemplateApplier';
import { StuffApi } from '../../../api/stuff';
import { PackApi } from '../../../api/pack';
import { Template } from '../../../lib/stuff/Template';
import { makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';
import type { FieldMeta } from '../../../lib/mixin';

/**
 * ⭐ A CONSTITUENT loads with its holder (the scan sweep, 2026-10-14).
 * What a thing is made of is read synchronously, so the applier stands
 * the cited rows up in phase 1, before the field's setter runs — on mint,
 * go-live AND restore — and nothing has to be booted to make that true.
 */
class Holder extends Idea {
  static fieldMeta: FieldMeta = {
    speciesPath: { persistent: true, ref: 'identity:constituent' },
    _parts: { persistent: true, ref: 'identity:constituent' },
    _bySlot: { persistent: true, ref: 'identity:constituent' },
    proprietor: { persistent: true, ref: 'identity:relation' },
  };
  public speciesPath: string | null = null;
  public _parts: string[] = [];
  public _bySlot: Record<string, string> = {};
  public proprietor: string | null = null;
  public seenResident: boolean | null = null;
  public setSpeciesPath(v: string): void {
    this.speciesPath = v;
    this.seenResident = StuffApi.findByTemplatePath(v) !== null;
  }
}

const applier = (): TemplateApplier => makeStuff(() => new TemplateApplier());

describe('the constituent step', () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => vi.restoreAllMocks());

  for (const mode of ['mint', 'go-live', 'restore'] as const) {
    it(`loads every cited path before the setter, on ${mode}`, async () => {
      const ensure = vi.spyOn(StuffApi, 'ensureConstituent').mockResolvedValue(true);
      const h = makeStuff(() => new Holder());
      await applier().apply(
        h,
        {
          speciesPath: '/s/collie',
          _parts: ['/m/wool', '/m/bone'],
          _bySlot: { wall: '/m/glass' },
          proprietor: '/w/house',
        },
        { mode },
      );
      expect(ensure.mock.calls.map((c) => c[0])).toEqual([
        '/s/collie', '/m/wool', '/m/bone', '/m/glass',
      ]);
    });
  }

  it('⭐ a relation is NOT loaded at hydration', async () => {
    const ensure = vi.spyOn(StuffApi, 'ensureConstituent').mockResolvedValue(true);
    const single = vi.spyOn(StuffApi, 'singleton');
    await applier().apply(makeStuff(() => new Holder()), { proprietor: '/w/house' }, { mode: 'mint' });
    expect(ensure).not.toHaveBeenCalled();
    expect(single).not.toHaveBeenCalled();
  });

  it('an aroma and a sensation a flavor change names are documents, never rows to stand up', async () => {
    const ensure = vi.spyOn(StuffApi, 'ensureConstituent').mockResolvedValue(true);
    const flavor = { fades: ['smells', '/base-library/aromas/living/cut-leaves/mint', '/base-library/sensations/cool'] };
    await applier().apply(
      makeStuff(() => new Holder()),
      { _parts: [{ key: 'curing', flavor, ladder: [{ becomes: '/m/vanilla' }] }] },
      { mode: 'mint' },
    );
    expect(ensure.mock.calls.map((c) => c[0])).toEqual(['/m/vanilla']);
  });

  it('the setter sees the constituent resident', async () => {
    vi.spyOn(StuffApi, 'ensureConstituent').mockImplementation(async (p) => {
      makeStuffAtPath(() => new Holder(), p);
      return true;
    });
    const h = makeStuff(() => new Holder());
    await applier().apply(h, { speciesPath: '/s/collie' }, { mode: 'restore' });
    expect(h.seenResident).toBe(true);
  });
});

describe('⭐ a stale reference on restore (stale-reference boot)', () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => vi.restoreAllMocks());

  it('a field citing a row no longer there is set aside and said; the rest restores', async () => {
    vi.spyOn(StuffApi, 'ensureConstituent').mockImplementation(async (p) => p !== '/m/gone');
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const h = makeStuff(() => new Holder());
    await applier().apply(
      h,
      { speciesPath: '/s/collie', _parts: ['/m/wool', '/m/gone'], proprietor: '/w/house' },
      { mode: 'restore' },
    );
    expect(h.speciesPath).toBe('/s/collie');
    expect(h.proprietor).toBe('/w/house');
    expect(h._parts).toEqual([]);
    const said = warn.mock.calls.map(([m]) => String(m)).filter((m) => m.includes('restore skipped'));
    expect(said).toHaveLength(1);
    expect(said[0]).toContain("'_parts'");
    expect(said[0]).toContain("'/m/gone'");
  });

  it('⚠ a cited row under a pack this world did not install THROWS — a deploy missing a pack, not a stale record', async () => {
    vi.spyOn(StuffApi, 'ensureConstituent').mockImplementation(async (p) => p !== '/trade/x/m/gone');
    vi.spyOn(PackApi, 'uninstalledPackOf').mockImplementation((p) => (p.startsWith('/trade/x/') ? 'trade-x' : null));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const h = makeStuff(() => new Holder());
    await expect(
      applier().apply(h, { _parts: ['/m/wool', '/trade/x/m/gone'] }, { mode: 'restore' }),
    ).rejects.toThrow(/pack 'trade-x'.*did not install it/);
  });

  it('mint keeps the degraded holder — the field is set', async () => {
    vi.spyOn(StuffApi, 'ensureConstituent').mockResolvedValue(false);
    const h = makeStuff(() => new Holder());
    await applier().apply(h, { _parts: ['/m/gone'] }, { mode: 'mint' });
    expect(h._parts).toEqual(['/m/gone']);
  });
});

describe('StuffApi.ensureConstituent', () => {
  beforeEach(() => StuffApi.clearAll());
  afterEach(() => vi.restoreAllMocks());

  it('a live row costs nothing', async () => {
    makeStuffAtPath(() => new Holder(), '/s/live');
    const find = vi.spyOn(Template, 'findByPath');
    await StuffApi.ensureConstituent('/s/live');
    expect(find).not.toHaveBeenCalled();
  });

  it('walks the extends chain first, then the row', async () => {
    const order: string[] = [];
    vi.spyOn(Template, 'findByPath').mockImplementation(async (p: string) =>
      ({ path: p, extends: p === '/b/child' ? '/b/parent' : undefined, isAbstract: () => false }) as unknown as Template,
    );
    vi.spyOn(StuffApi, 'singleton').mockImplementation(async (p: string) => {
      order.push(p);
      return makeStuffAtPath(() => new Holder(), p);
    });
    await StuffApi.ensureConstituent('/b/child');
    expect(order).toEqual(['/b/parent', '/b/child']);
  });

  it('⭐ an ABSTRACT ancestor is walked through, never stood up (#299: the wort kind warned under every wash)', async () => {
    const order: string[] = [];
    vi.spyOn(Template, 'findByPath').mockImplementation(async (p: string) =>
      ({ path: p, extends: p === '/b/child' ? '/b/kind' : undefined, isAbstract: () => p === '/b/kind' }) as unknown as Template,
    );
    vi.spyOn(StuffApi, 'singleton').mockImplementation(async (p: string) => {
      order.push(p);
      return makeStuffAtPath(() => new Holder(), p);
    });
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await StuffApi.ensureConstituent('/b/child');
    expect(order).toEqual(['/b/child']);
    expect(warn).not.toHaveBeenCalled();
  });

  it('⭐ a CLONE waits for a row already loading; a row loading does not (size and carrying W8)', async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    vi.spyOn(StuffApi, 'clone').mockImplementation(async (p: string) => {
      await gate;
      return makeStuffAtPath(() => new Holder(), p) as never;
    });
    // Another body's load of the species is in flight…
    const first = StuffApi.singleton('/s/mule');
    let cloneDone = false;
    let rowDone = false;
    // …a clone holder (its own path not loading) waits for it;
    const asClone = StuffApi.ensureConstituent('/s/mule', '/w/yard/mule').then(() => (cloneDone = true));
    // a row that is itself loading (the cycle case) returns at once.
    const asRow = StuffApi.ensureConstituent('/s/mule', '/s/mule').then(() => (rowDone = true));
    await asRow;
    expect(rowDone).toBe(true);
    expect(cloneDone).toBe(false);
    release();
    await first;
    await asClone;
    expect(cloneDone).toBe(true);
    expect(StuffApi.findByTemplatePath('/s/mule')).not.toBeNull();
  });

  it('a bad citation warns and never throws — a degraded holder, not a failed clone', async () => {
    vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await expect(StuffApi.ensureConstituent('/no/such')).resolves.toBe(false);
    expect(warn).toHaveBeenCalled();
  });
});
