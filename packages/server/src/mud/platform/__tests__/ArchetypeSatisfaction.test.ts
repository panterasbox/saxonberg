/**
 * `Archetype.satisfies` — the third derived read, and the one a person
 * asks (residences D15).
 *
 * Three things are being pinned, and the third is the design:
 *
 *   1. **The read is the CAPABILITY, never the furniture.** A studio
 *      corner with a hotplate, a board and a cold box reads as a
 *      kitchen, and the report names the hotplate. Nothing in the
 *      checker knows what a range is — the volcano-vent rule, domestic.
 *   2. **A holding answers as a whole.** Satisfaction unions the rooms,
 *      so a bed in one room and two chairs in another are one home.
 *   3. **Nothing consumes it.** An unrecognized room provisions,
 *      persists and functions identically, and no code anywhere reads a
 *      satisfaction to decide anything — asserted by a source walk, the
 *      same shape `PersistentLocation`'s room-designation field uses,
 *      because a habit is not a guarantee.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { DocumentApi } from '../../api/document';
import { StuffApi } from '../../api/stuff';
import { ContainmentApi } from '../../api/containment';
import { MixinApi } from '../../api/mixin';
import {
  makeStuff,
  makeStuffAtPath,
} from '../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { standMaterials } from '../../lib/material/__tests__/materials';
import ArchetypeCatalogue from '../idea/catalogue/ArchetypeCatalogue';
import { Archetype } from '../../lib/archetype/Archetype';
import Vat from '../thing/Vat';
import YAML from 'yaml';
import Locale from '../place/Locale';
import Furniture from '../thing/Furniture';
import Oven from '../thing/Oven';
import Good from '../thing/Thing';
import UnboundedReceptacle from '../thing/UnboundedReceptacle';
// ⚠ Both Things are in view here: the SUBSTRATE (composed with mixins to
// build the fixtures below) and its concrete twin (what a bare row names).
// Aliasing the base is the convention every other split-the-base class
// uses inside its own file.
import ThingBase from '../../lib/stuff/Good';
import { PlacingMixin } from '../../lib/spatial/Placing';
import { Quantity } from '../../lib/quantity';
import { AdornmentMixin } from '../../lib/boundary/Adornment';
import { ThermalMixin } from '../../lib/thermal/Thermal';
import { SealableMixin } from '../../lib/spatial/Sealable';
import { ContainerMixin } from '../../lib/spatial/Container';
import type { StoredDocument } from '../../lib/document/StoredDocument';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { Container } from '../../lib/spatial/Container';
import type { Containable } from '../../lib/spatial/Containable';

class Board extends PlacingMixin(ThingBase) {}
/** The same surface, made to go on a wall. */
class WallShelf extends AdornmentMixin(PlacingMixin(ThingBase)) {}
/**
 * A cold box: insulated, closable, and a holder of THINGS — the three
 * halves of cold storage. ⚠ It is not cold storage until it is COLD;
 * see the `coldStorage` block below, which is the repair.
 */
class ColdBox extends ThermalMixin(SealableMixin(ContainerMixin(ThingBase))) {}

/** A bottle: insulated and closable, and it holds bulk, not provisions. */
class Flask extends ThermalMixin(SealableMixin(ThingBase)) {}

/**
 * A cold box standing at `k`. The box's own `Thermal` IS its interior
 * (`getContentsTemperature` reads the body), which is the thermos model
 * `CoolboxMixin` builds on.
 */
function coldBoxAt(k: number): ColdBox {
  const box = makeStuff(() => new ColdBox());
  box.setStampedTemperatureK(k);
  return box;
}

/** The four shipped ROOM archetypes, read off the generic-objects pack. */
const ARCHETYPE_DIR = fileURLToPath(
  new URL(
    '../../../../../content/generic-objects/content/archetypes/',
    import.meta.url,
  ),
);

function roomArchetypeDocs(): StoredDocument[] {
  return readdirSync(ARCHETYPE_DIR)
    .filter((f) => f.endsWith('.yaml'))
    .map((f) => {
      const raw = readFileSync(join(ARCHETYPE_DIR, f), 'utf8');
      // Hand-parsed rather than YAML-loaded: these rows are flat, and the
      // point of reading the REAL files is that the shipped archetypes are
      // what is under test, not a fixture that agrees with them.
      return { raw, id: f.slice(0, -'.yaml'.length) };
    })
    .map(({ raw, id }) => parseArchetype(raw, id));
}

/** A deliberately tiny reader for the four flat archetype rows. */
function parseArchetype(raw: string, id: string): StoredDocument {
  const lines = raw.split('\n').filter((l) => !l.trimStart().startsWith('#'));
  const labelLine = lines.find((l) => l.startsWith('label:'))!;
  const capabilities = lines
    .filter((l) => l.trimStart().startsWith('- { key:'))
    .map((l) => {
      const key = /key:\s*([\w-]+)/.exec(l)![1]!;
      const needs = /needs:\s*\{([^}]*)\}/.exec(l)![1]!;
      const [nk, nvRaw] = needs.split(':').map((s) => s.trim());
      const nv =
        nvRaw === 'true'
          ? true
          : Number.isFinite(Number(nvRaw))
            ? Number(nvRaw)
            : nvRaw;
      const dflt = /default:\s*(\/[\w/-]+)/.exec(l)?.[1] ?? null;
      return { key, needs: { [nk!]: nv }, default: dflt };
    });
  const data = {
    label: labelLine.slice('label:'.length).trim(),
    capabilities,
  };
  return {
    getPath: () => `/generic-objects/archetypes/${id}`,
    getData: () => data as Record<string, unknown>,
    getKind: () => 'archetype',
  } as unknown as StoredDocument;
}

let catalogue: ArchetypeCatalogue;

function room(): Locale {
  return makeStuff(() => new Locale());
}
function put(item: Stuff, where: Stuff): void {
  ContainmentApi.move(
    item as Stuff & Containable,
    where as unknown as Stuff & Container,
  );
}
function bed(quality = 2.0): Furniture {
  const b = makeStuff(() => new Furniture());
  b.setStaticSlots([
    { name: 'lie:1', accepts: 'SlottableMixin', capacity: 1, postures: ['lie', 'sit'] },
  ]);
  b.setRestQuality(quality);
  b.setShortDescription('a bed');
  return b;
}
function seat(): Furniture {
  const c = makeStuff(() => new Furniture());
  c.setStaticSlots([
    { name: 'sit:1', accepts: 'SlottableMixin', capacity: 1, postures: ['sit'] },
  ]);
  c.setShortDescription('an armchair');
  return c;
}
function hotplate(k = 500): Oven {
  const o = makeStuff(() => new Oven());
  o.setBurnTemperatureK(k);
  o.setShortDescription('a hotplate');
  return o;
}
function tap(): UnboundedReceptacle {
  const t = makeStuff(() => new UnboundedReceptacle());
  // The two authored bulk flags have no setters — the applier writes
  // them by name off the row (`interiorBulk: true`), which is exactly
  // what this stands in for.
  const authored = t as unknown as {
    interiorBulk: boolean;
    interiorMaterial: string;
  };
  authored.interiorBulk = true;
  authored.interiorMaterial = '/stuff/idea/material/bulk/water';
  // The field is a constituent (`identity:constituent`): the applier loads
  // its material with the row. Writing it by name skips that door, so the
  // material is stood in here.
  standMaterials(['/stuff/idea/material/bulk/water']);
  t.setShortDescription('a cold tap');
  return t;
}
function toilet(): Good {
  const p = makeStuff(() => new Good());
  p.setShortDescription('a toilet');
  p.setPrimaryKeyword('toilet');
  p.setKeywords(['toilet', 'lavatory']);
  return p;
}

function verdict(id: string, spaces: (Stuff & Container)[] | Stuff & Container) {
  return catalogue.getArchetype(id)!.satisfies(spaces as never);
}

describe('archetype satisfaction', () => {
  beforeEach(async () => {
    installV1QuantityMarshallers();
    StuffApi.clearAll();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(DocumentApi, 'listOfKind').mockImplementation(async (kind: string) =>
      kind === 'archetype' ? roomArchetypeDocs() : [],
    );
    catalogue = makeStuffAtPath(
      () => new ArchetypeCatalogue(),
      '/platform/idea/catalogue/ArchetypeCatalogue',
    );
    await catalogue.warm();
  });
  afterEach(async () => {
    // ⚠ A move restamps a Thermal arrival in the background (it awaits the
    // scope's ambient, then reads the tap's water for evaporation). Let it
    // land before the registry — and the water with it — is cleared, or
    // it reads a material this teardown just took away.
    await new Promise((r) => setTimeout(r, 0));
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('ships five ROOM archetypes — industry-less, deriving nothing', () => {
    // The gym joined the four in the nutrition-and-fitness build: a room
    // is a gym when something in it is a load you can lift or a surface
    // you can work on — no industry, no recipe, like the bedroom.
    const ids = catalogue
      .allArchetypes()
      .map((a) => a.getArchetypeId())
      .sort();
    expect(ids).toEqual(['bathroom', 'bedroom', 'gym', 'kitchen', 'living']);
    for (const a of catalogue.allArchetypes()) {
      // The distinguishing fact: no recipe makes a bedroom.
      expect(a.getIndustry()).toBeNull();
      expect(a.describe().rows.every((r) => r.derivedFrom.length === 0)).toBe(true);
    }
  });

  it('a bare room answers none of them, and that is a legal room', () => {
    const r = room();
    for (const id of ['bedroom', 'kitchen', 'bathroom', 'living']) {
      expect(verdict(id, r as unknown as Stuff & Container).satisfied).toBe(false);
    }
    // …and it still works: things go in it and stay in it.
    const t = toilet();
    put(t, r);
    expect((r as unknown as Container).getContents()).toContain(t);
  });

  it('a bed makes a bedroom, and the report names the bed', () => {
    const r = room();
    const b = bed();
    put(b, r);
    const v = verdict('bedroom', r as unknown as Stuff & Container);
    expect(v.satisfied).toBe(true);
    expect(v.rows[0]!.by).toContain('bed');
  });

  it('a bed too poor to sleep on does NOT — the read is the quality, not the furniture', () => {
    const r = room();
    // `rest: 1` is "better than the open floor". A `restQuality` of 1.0
    // IS the open floor, so a pallet at 0.9 is worse than lying down here.
    const pallet = bed(0.9);
    put(pallet, r);
    expect(verdict('bedroom', r as unknown as Stuff & Container).satisfied).toBe(false);
  });

  it('a studio corner reads as a kitchen — whatever objects satisfied it', () => {
    const r = room();
    put(hotplate(), r);
    put(makeStuff(() => new Board()), r);
    put(tap(), r);
    // ⚠ The box has to be COLD now, not merely insulated — which is
    // the repair. An empty box at room temperature satisfies nothing.
    const cold = coldBoxAt(273);
    put(cold, r);

    const v = verdict('kitchen', r as unknown as Stuff & Container);
    expect(v.satisfied).toBe(true);
    const by = new Map(v.rows.map((row) => [row.key, row.by]));
    expect(by.get('heat')).toContain('hotplate');
    expect(by.get('water')).toContain('tap');
    expect(by.get('surface')).not.toBeNull();
    expect(by.get('cold')).not.toBeNull();
  });

  it('names what is MISSING when a room is close but short', () => {
    const r = room();
    put(hotplate(), r);
    put(tap(), r);
    const v = verdict('kitchen', r as unknown as Stuff & Container);
    expect(v.satisfied).toBe(false);
    const short = v.rows.filter((row) => !row.satisfied).map((row) => row.key);
    // ⭐ `surface` used to be short here too. The grain-chain build gave
    // `Oven` a `PlacingMixin` (D28) — a range is a firebox you put a
    // loaf in AND a plate you stand a pot on, which the shipped
    // kitchen-range row's own prose already promised. So the hotplate
    // this fixture stands up now satisfies the work surface, exactly as a
    // real hotplate does, and the only thing this corner still lacks is
    // somewhere cold.
    expect(short.sort()).toEqual(['cold']);
  });

  it('⭐ a hotplate IS a work surface — a range is both (grain-chain D28)', () => {
    const r = room();
    const plate = hotplate();
    put(plate, r);
    const by = new Map(
      verdict('kitchen', r as unknown as Stuff & Container).rows.map((row) => [
        row.key,
        row.by,
      ]),
    );
    expect(by.get('surface')).toContain('hotplate');
    expect(by.get('heat')).toContain('hotplate');
  });

  it('a bathroom needs water AND the fixture everybody looks for', () => {
    const r = room();
    put(tap(), r);
    expect(verdict('bathroom', r as unknown as Stuff & Container).satisfied).toBe(false);
    put(toilet(), r);
    const v = verdict('bathroom', r as unknown as Stuff & Container);
    expect(v.satisfied).toBe(true);
    expect(v.rows.find((row) => row.key === 'relief')!.by).toContain('toilet');
  });

  it('a living room wants TWO seats — one chair is a chair in a room', () => {
    const r = room();
    put(seat(), r);
    expect(verdict('living', r as unknown as Stuff & Container).satisfied).toBe(false);
    put(seat(), r);
    expect(verdict('living', r as unknown as Stuff & Container).satisfied).toBe(true);
  });

  it('a HOLDING answers as a whole — the bed in one room, the seats in another', () => {
    const bedroom = room();
    const parlour = room();
    put(bed(), bedroom);
    put(seat(), parlour);
    put(seat(), parlour);
    const holding = [bedroom, parlour] as unknown as (Stuff & Container)[];

    expect(verdict('bedroom', holding).satisfied).toBe(true);
    expect(verdict('living', holding).satisfied).toBe(true);
    // …and neither room answers both on its own.
    expect(verdict('living', bedroom as unknown as Stuff & Container).satisfied).toBe(false);
    expect(verdict('bedroom', parlour as unknown as Stuff & Container).satisfied).toBe(false);
  });

  it('counts what is HUNG as readily as what is standing (D11)', () => {
    const r = room();
    const hung = makeStuff(() => new WallShelf());
    // A surface bolted to the wall is a surface. Fixtures ride
    // `getFixtures()`, so a checker that walked contents only would
    // silently miss every mounted thing in the game.
    (r as unknown as { addFixture(f: unknown, s?: string): boolean }).addFixture(
      hung as unknown as never,
      'mounted:test',
    );
    const v = verdict('kitchen', r as unknown as Stuff & Container);
    expect(v.rows.find((row) => row.key === 'surface')!.satisfied).toBe(true);
  });

  it('has NO consumer that DECIDES anything — satisfaction is reported, never spent', () => {
    // The D15 grep, as a test. `satisfies` may be called by the value
    // object that defines it, by the one verb that reports it, and by
    // tests — and nowhere else. The moment a multiplier, a gate or a
    // price reads it, this fails and the conversation happens.
    const root = fileURLToPath(new URL('../..', import.meta.url));
    const hits: string[] = [];
    const walk = (dir: string): void => {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const full = join(dir, e.name);
        if (e.isDirectory()) walk(full);
        // Keyed on the RESULT TYPE, not on the method name: `satisfies`
        // is an ordinary English word (and a TypeScript operator), while
        // nothing can consume a satisfaction without naming `Satisfaction`.
        else if (
          e.name.endsWith('.ts') &&
          /\bSatisfaction\b/.test(readFileSync(full, 'utf8'))
        ) {
          hits.push(full.slice(root.length));
        }
      }
    };
    walk(root);
    // `RoomsReading` gathers and words it (`analyze rooms`; the read sat on
    // `Place` from W17 until controller-liquidity W21 moved it off every
    // location); still reported, never spent.
    expect(hits.sort()).toEqual([
      'lib/archetype/Archetype.ts',
      'platform/__tests__/ArchetypeSatisfaction.test.ts',
      'platform/idea/reading/RoomsReading.ts',
    ]);
  });
});

/**
 * The fermentation VENUE archetypes (W8+): the three de-stubbed trades
 * state their needs the hospitality way — and the `vesselKind` need
 * (the vat is capital that is neither a tool nor a bulk source) reads
 * the kernel's own vessel-kind vocabulary (`category`), empty or full.
 */
describe('the fermentation venue archetypes', () => {
  const PACKS = fileURLToPath(new URL('../../../../../content/', import.meta.url));
  const VENUES = [
    ['trade-winemaking', 'winery', '/trade/winemaking/', 'content/trade/winemaking/'],
    ['trade-brewing', 'brewhouse', '/trade/brewing/', 'content/trade/brewing/'],
    ['trade-distilling', 'still-house', '/trade/distilling/', 'content/trade/distilling/'],
  ] as const;

  it('the three archetype files validate, and every default names a shipped row', () => {
    for (const [pack, id, root, contentRel] of VENUES) {
      const raw = YAML.parse(
        readFileSync(join(PACKS, pack, 'content', 'archetypes', `${id}.yaml`), 'utf8'),
      ) as Record<string, unknown>;
      const archetype = Archetype.fromData(raw, `/${pack}/archetypes/${id}`);
      expect(archetype.getArchetypeId()).toBe(id);
      // industry stays null — the shared `fermenting` discipline would
      // cross-derive the sibling trade's tools (the authored-residue rule).
      expect(archetype.getIndustry()).toBeNull();
      for (const slot of archetype.getCapabilities()) {
        if (!slot.default) continue;
        expect(slot.default.startsWith(root), `${id}:${slot.key}`).toBe(true);
        const file = join(PACKS, pack, contentRel, `${slot.default.replace(root, '')}.yaml`);
        expect(readFileSync(file, 'utf8').length, `${id}:${slot.key} → ${slot.default}`).toBeGreaterThan(0);
      }
    }
  });

  it('a vesselKind need reads the vessel kind — an empty vat satisfies it; the wrong kind does not', () => {
    const archetype = Archetype.fromData({
      archetypeId: 'vessel-probe',
      label: 'a probe',
      capabilities: [{ key: 'ferment', needs: { vesselKind: 'vat' } }],
    }, '/test/archetypes/vessel-probe');
    const room = makeStuff(() => new Locale());
    const bare = archetype.satisfies(room);
    expect(bare.satisfied).toBe(false);

    const vat = makeStuff(() => new Vat()); // category defaults 'vat', EMPTY
    ContainmentApi.move(vat as never, room as never);
    const withVat = archetype.satisfies(room);
    expect(withVat.satisfied).toBe(true);
    expect(withVat.rows[0]!.by).not.toBeNull();

    const room2 = makeStuff(() => new Locale());
    const bottle = makeStuff(() => new Vat());
    (bottle as unknown as { category: string }).category = 'wine-bottle';
    ContainmentApi.move(bottle as never, room2 as never);
    expect(archetype.satisfies(room2).satisfied).toBe(false);
  });

  /**
   * ⭐⭐ `coldStorage` — the repair (placement build, D18).
   *
   * Both rungs were wrong until 2026-09-28, in OPPOSITE directions, and
   * both silently. These are the four cases that pin them, run against
   * the real shipped `kitchen` row rather than a fixture archetype,
   * because the defect was never in the row.
   */
  describe('coldStorage — cold is the word that matters', () => {
    it('⚠ a WARM insulated box is not cold storage — the false positive', () => {
      const r = room();
      put(hotplate(), r);
      put(tap(), r);
      // Insulated, closable, a container — every structural test the
      // shipped check made — and 293 K. Before the repair this
      // satisfied `cold`, which is how Dave's Bar reported cold storage
      // MET on an EMPTY ice bin at room temperature.
      put(coldBoxAt(293), r);
      const v = verdict('kitchen', r as unknown as Stuff & Container);
      const short = v.rows.filter((row) => !row.satisfied).map((row) => row.key);
      expect(short).toContain('cold');
    });

    it('⭐ the same box with something cold in it DOES satisfy it', () => {
      const r = room();
      put(hotplate(), r);
      put(tap(), r);
      const box = coldBoxAt(273);
      put(box, r);
      const v = verdict('kitchen', r as unknown as Stuff & Container);
      expect(v.satisfied).toBe(true);
      const by = new Map(v.rows.map((row) => [row.key, row.by]));
      expect(by.get('cold')).not.toBeNull();
    });

    it('⚠ a bottle is never cold storage, however cold — it holds bulk, not things', () => {
      const r = room();
      put(hotplate(), r);
      put(tap(), r);
      const flask = makeStuff(() => new Flask());
      flask.setStampedTemperatureK(250);
      put(flask, r);
      const v = verdict('kitchen', r as unknown as Stuff & Container);
      const short = v.rows.filter((row) => !row.satisfied).map((row) => row.key);
      // Frozen solid and still not a larder: a bag of ice lying on the
      // floor is not what a kitchen means by somewhere cold.
      expect(short).toContain('cold');
    });

    it('⭐⭐ a COLD SPACE satisfies it — the rung that had never once fired', () => {
      const r = room();
      put(hotplate(), r);
      put(tap(), r);
      put(makeStuff(() => new Board()), r);
      // A cellar authored at 279 K. The old rung asked whether the room
      // was `Thermal`; no Location is, so a space authored for exactly
      // this satisfied nothing, forever — and the brewing cold store's
      // own row says `coldStorage` reads the SPACE.
      r.setTemperature(Quantity.of(279, 'K'));
      const v = verdict('kitchen', r as unknown as Stuff & Container);
      expect(v.satisfied).toBe(true);
      const by = new Map(v.rows.map((row) => [row.key, row.by]));
      expect(by.get('cold')).not.toBeNull();
    });

    it('a merely COOL space (285 K, a cellar under a bar) does not', () => {
      const r = room();
      put(hotplate(), r);
      put(tap(), r);
      r.setTemperature(Quantity.of(285, 'K'));
      const v = verdict('kitchen', r as unknown as Stuff & Container);
      const short = v.rows.filter((row) => !row.satisfied).map((row) => row.key);
      expect(short).toContain('cold');
    });
  });
});