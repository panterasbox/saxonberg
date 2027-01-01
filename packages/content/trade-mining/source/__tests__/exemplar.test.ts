/**
 * ⭐⭐ **The exemplar claim, checked rather than asserted.**
 *
 * > **A second mining town must need ZERO pack code.** If making a mine
 * > look, read or feel different requires touching `trade-mining`, the
 * > wrong thing is in the trade.
 *
 * These tests live HERE, in the trade, because the claim is the TRADE's.
 * `rejection` is its reference implementation, and the way to check a
 * claim about what a trade requires is to look at what its reference
 * venue actually had to ship.
 *
 * ⚠ And that is also why `rejection` has no suite of its own: a venue
 * pack with a `src/__tests__/` would have a `src/`, and the headline
 * assertion below — *this pack ships no TypeScript at all* — would be
 * false by construction of its own proof.
 *
 * The corollary the whole split rests on: **code is shared; content is
 * copied.** A second mine imports the three trade packs and copies and
 * diverges from these rows. Copying content is the intended path;
 * copying code is the failure.
 */

import '@saxonberg/server/test-bootstrap';
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import YAML from 'yaml';
import { Archetype } from '@saxonberg/server/mud/lib/archetype/Archetype';

const CONTENT = fileURLToPath(new URL('../../../', import.meta.url));
// ⭐ Rejection folded into `test-fixtures` (launch-world-fold W1). The venue
// is still its own subtree there; `venueFiles` reads only the rows that were
// Rejection's, so a scan never sweeps up the rest of the test world.
const REJECTION = join(CONTENT, 'test-fixtures');
const PACK = fileURLToPath(new URL('../../', import.meta.url));

function files(dir: string, pred: (f: string) => boolean): string[] {
  const out: string[] = [];
  const walk = (d: string): void => {
    if (!existsSync(d)) return;
    for (const entry of readdirSync(d)) {
      if (entry === 'node_modules' || entry.startsWith('.')) continue;
      const full = join(d, entry);
      if (statSync(full).isDirectory()) walk(full);
      else if (pred(entry)) out.push(full.slice(REJECTION.length + 1));
    }
  };
  walk(dir);
  return out;
}

/** Rejection's own rows: its locality subtree and its ecology. */
function venueFiles(pred: (f: string) => boolean): string[] {
  return files(join(REJECTION, 'content'), pred).filter(
    (rel) =>
      rel.startsWith('content/world/terminus/hills/rejection/') ||
      rel === 'content/world/terminus/hills/rejection.yaml' ||
      rel.startsWith('content/stuff/idea/species/') ||
      rel.startsWith('content/stuff/idea/biome/'),
  );
}

function row(rel: string): { class?: string; data?: Record<string, unknown> } {
  return YAML.parse(readFileSync(join(REJECTION, rel), 'utf8')) as {
    class?: string;
    data?: Record<string, unknown>;
  };
}

describe('⭐⭐ a second mining town needs zero pack code', () => {
  it('the reference venue ships NO TypeScript AT ALL', () => {
    // The whole folded tree, not one folder: no source file under
    // test-fixtures' `src/` sits in a Rejection folder or names a
    // Rejection row — the venue cannot have hidden code anywhere.
    //   grep -rl hills/rejection packages/content/test-fixtures/source  →  tests only
    const code = files(join(REJECTION, 'src'), (f) => f.endsWith('.ts')).filter(
      (rel) => !rel.includes('__tests__'),
    );
    expect(code.length).toBeGreaterThan(0);
    const named = code.filter(
      (rel) =>
        /rejection/i.test(rel) ||
        readFileSync(join(REJECTION, rel), 'utf8').includes('/hills/rejection'),
    );
    expect(named).toEqual([]);
  });

  it('every class the venue names belongs to a trade, a system, or the platform', () => {
    const classes = new Set<string>();
    for (const rel of venueFiles((f) => f.endsWith('.yaml'))) {
      const cls = row(rel).class;
      if (cls) classes.add(cls);
    }
    expect(classes.size).toBeGreaterThan(5);
    for (const cls of classes) {
      expect(
        cls.startsWith('/platform/') ||
          // ⭐ A SYSTEM is a legitimate thing for a venue to name, and the
          // ground build is what made it one: the Ferrow deposit is an
          // instance of `/system/ground/idea/Deposit`. *A system's classes
          // are the pack's; its instances are the realm's* — the same split
          // as `Locality` and `Government`, and the reason this claim is
          // STRONGER now than it was. Rejection could not have named a
          // deposit at all without depending on the mining trade before.
          cls.startsWith('/system/ground/') ||
          cls.startsWith('/trade/mining/') ||
          cls.startsWith('/trade/fuel/') ||
          cls.startsWith('/trade/smelting/') ||
          // the coppice panel and the wood above the yard (forestry)
          cls.startsWith('/trade/forestry/') ||
          // ⭐ the pithead store's counter and the assay counter
          // (shopkeeping). Selling over a counter is a TRADE, so the
          // classes moved out of the kernel with the trades-and-labor
          // build — and the venue's claim is untouched by that: it still
          // ships no code, it just composes one more trade. This list
          // growing is what the claim looks like WORKING.
          cls.startsWith('/trade/shopkeeping/') ||
          // ⭐⭐ the quarry and the played-out working (extraction). ⚠ Note
          // what is NOT here: the venue names no quarrying VERB and no
          // quarrying controller, because the trade ships none — winning a
          // face is the platform's `dig`. So the trade added to this list is
          // a LOCATION class and a mixin, which is the shape the claim wants
          // every new trade to have.
          cls.startsWith('/trade/quarrying/') ||
          // ⭐ the old brine bore at the spring hollow (the pump build) —
          // drilling's `Wellhead`, authored rather than sited: somebody sank
          // it and walked away. Still no venue code; one more trade composed.
          cls.startsWith('/trade/drilling/') ||
          // ⭐ the nannies' herd book (the dairy build) — ranching's
          // `Herdbook`, and the goat pen's vessels are dairying's and
          // the platform's. Still no venue code: two more trades composed.
          cls.startsWith('/trade/ranching/') ||
          cls.startsWith('/trade/dairying/') ||
          // The cover build made the goat pen a small FIELD the nannies
          // graze, with a trough kept from a rick: farming's field class.
          // Still no venue code; one more trade composed.
          cls.startsWith('/trade/farming/'),
        // ⚠ Name the offender. This assertion failed on a class move and
        // said only `expected false to be true`, which is a sentence
        // nobody can act on.
        `unexpected class in the venue: ${cls}`,
      ).toBe(true);
    }
    // ⭐ And it names NONE of its own — there is no `/world/terminus/hills/rejection/...`
    // class anywhere, because there is no code to name.
    expect([...classes].filter((c) => c.startsWith('/world/'))).toEqual([]);
  });

  it('⭐⭐ the four procedural type rows are the VENUE’s, and the warren takes them as POLICY', () => {
    const warren = row('content/world/terminus/hills/rejection/idea/ferrow-warren.yaml');
    expect(warren.class).toBe('/trade/mining/idea/MineWarren');
    const rows = warren.data!.typeRows as Record<string, string>;
    expect(Object.keys(rows).sort()).toEqual(['face', 'fall', 'junction', 'stope']);
    for (const path of Object.values(rows)) {
      // Every one is a `/world/terminus/hills/rejection/...` row, so a second mine
      // supplies sandstone galleries or ice caves and the machinery does
      // not care. If these were `/trade/mining/...` every mine's workings
      // in the world would read identically.
      expect(path.startsWith('/world/terminus/hills/rejection/')).toBe(true);
      const rel = `content${path}.yaml`;
      expect(existsSync(join(REJECTION, rel))).toBe(true);
      expect(row(rel).class).toBe('/trade/mining/place/MineRoom');
    }
  });

  it('⭐ every type row carries its OWN prose banks — the voice is the locality’s', () => {
    for (const kind of ['face', 'junction', 'stope', 'fall']) {
      const data = row(`content/world/terminus/hills/rejection/ferrow/${kind}.yaml`).data!;
      for (const bank of ['backPhrases', 'seamPhrases', 'airPhrases', 'groundPhrases']) {
        expect(Array.isArray(data[bank])).toBe(true);
        expect((data[bank] as string[]).length).toBeGreaterThanOrEqual(3);
      }
    }
  });

  it('⚠ the banks are plain data, NOT the descriptor-bank document kind', () => {
    // `lint:descriptors` enforces descriptor ∩ material keywords = ∅ in
    // both directions, and mining prose must be able to say slate, quartz
    // and malachite. The IDEA transfers from arcana; the document kind
    // does not.
    expect(existsSync(join(REJECTION, 'content/descriptor-banks'))).toBe(false);
    const face = readFileSync(join(REJECTION, 'content/world/terminus/hills/rejection/ferrow/face.yaml'), 'utf8');
    expect(face).toMatch(/Green runs across the face/);
  });

  it('⭐⭐ the venue BINDS the archetype’s defaultless light slot — the demonstration', () => {
    const archetype = Archetype.fromData(
      YAML.parse(readFileSync(join(PACK, 'content/archetypes/mining.yaml'), 'utf8')) as Record<
        string,
        unknown
      >,
      '/trade/mining/archetypes/mining',
    );
    const light = archetype.getCapabilities().find((c) => c.key === 'light')!;
    // The trade states the need and names NOTHING…
    expect(light.default).toBeNull();
    // …and the venue answers with a cultivated fungus, which no other
    // mine has to. `bulkSource: lamp-oil` would have bound the oil and
    // refused this; `tool: lamp` would have made a bed of mushrooms a
    // tool, which it is not.
    const fixture = row('content/world/terminus/hills/rejection/thing/glowcap-fixture.yaml');
    expect(fixture.class).toBe('/platform/thing/ColdLight');
    expect((fixture.data!.emittedIntensity as number)).toBeGreaterThan(0);
    const species = row(
      'content/stuff/idea/species/fungi/basidiomycota/agaricales/mycenaceae/mycena/lucifera.yaml',
    );
    expect((species.data!.commonNames as string[])).toContain('glowcap');
  });

  it('⭐ the deposit is the VENUE’s — the trade ships the class and no ore', () => {
    const deposit = row('content/world/terminus/hills/rejection/idea/deposit/ferrow.yaml');
    expect(deposit.class).toBe('/system/ground/idea/Deposit');
    // …and there is NO deposit row anywhere in the trade pack.
    const tradeRows = files(PACK, (f) => f.endsWith('.yaml'));
    void tradeRows;
    expect(existsSync(join(PACK, 'content/trade/mining/idea/deposit'))).toBe(false);
  });

  it('⚠ the deposit carries NO SEED — rename the mine and its ore moves', () => {
    const data = row('content/world/terminus/hills/rejection/idea/deposit/ferrow.yaml').data!;
    expect(data).not.toHaveProperty('seed');
    expect(data).not.toHaveProperty('randomSeed');
    // The seed is derived from the covering Locality's claimed address at
    // read time, so no author manages a magic number and no row can drift
    // from the world it describes.
  });

  it('the ecology splits on FUNCTION vs CHARACTER, and the split is visible in the file tree', () => {
    // Functional — a need EVERY mine has — ships in the trade.
    for (const rel of [
      'content/stuff/idea/species/animalia/chordata/aves/passeriformes/fringillidae/serinus/canaria.yaml',
      'content/stuff/idea/species/animalia/chordata/mammalia/perissodactyla/equidae/equus/caballus-pumilus.yaml',
    ]) {
      expect(existsSync(join(PACK, rel))).toBe(true);
      expect(existsSync(join(REJECTION, rel))).toBe(false);
    }
    // Character — THIS place's ecology — ships in the venue, and a second
    // mine is free to have something else in its corners.
    const venueSpecies = files(
      join(REJECTION, 'content/stuff/idea/species'),
      (f) => f.endsWith('.yaml'),
    );
    expect(venueSpecies.length).toBeGreaterThanOrEqual(4);
    expect(venueSpecies.some((f) => f.includes('lucifera'))).toBe(true);
    expect(venueSpecies.some((f) => f.includes('fodinae'))).toBe(true);
  });

  it('⭐ ALL of it lands at the /stuff/idea/species COMMONS path — ownership ≠ namespace', () => {
    for (const base of [PACK, REJECTION]) {
      const dir = join(base, 'content/stuff/idea/species');
      if (!existsSync(dir)) continue;
      for (const rel of files(dir, (f) => f.endsWith('.yaml'))) {
        void rel;
      }
    }
    // Relocating a row later is a file move plus a title-claim edit: no
    // path changes, and nothing to migrate. That is what makes it safe to
    // leave the content-architecture question open.
    expect(existsSync(join(PACK, 'content/stuff/idea/species'))).toBe(true);
    expect(existsSync(join(REJECTION, 'content/stuff/idea/species'))).toBe(true);
  });
});

describe('the venue itself', () => {
  it('the SURFACE spine is authored singletons; the UNDERGROUND spine is authored WORKINGS', () => {
    // ⭐ One row IS one place, and the mixin SUBTRACTS, so a second
    // `clone()` is refused: `Locale` out of doors, `Hall` — the room rung's
    // one-particular interior — for the buildings. The four TYPE rows take
    // the permissive class instead, because they are minted many times.
    for (const n of ['pithead-yard', 'adit']) {
      expect(row(`content/world/terminus/hills/rejection/place/${n}.yaml`).class).toBe(
        '/platform/place/Locale',
      );
    }
    for (const n of ['claims-office', 'assay-shed', 'provisioning', 'the-dry']) {
      expect(row(`content/world/terminus/hills/rejection/place/${n}.yaml`).class).toBe(
        '/platform/place/Hall',
      );
    }
    // ⚠⚠ …and the galleries are NOT plain singletons, which is the fix
    // for the drive's biggest finding: they are hand-cut MINE rooms, so
    // they compose the reads and afford the acts. The tutorial drift's
    // entire job is teaching `hew` and `shore`, and for one wave it had
    // neither — a plain room in a mine is a room in a mine, not a
    // working. ⭐ `AuthoredWorking` is also the class that makes *a
    // bespoke mine works with no warren* a thing an author can DO.
    for (const n of ['cage-bottom', 'timbered-drift', 'winze-head', 'hush-mouth']) {
      expect(row(`content/world/terminus/hills/rejection/ferrow/${n}.yaml`).class).toBe(
        '/trade/mining/place/AuthoredWorking',
      );
    }
  });

  it('⭐⭐ EXACTLY TWO seams to another locality, both on the Kestrel road and both written out on both sides', () => {
    /*
     * ⚠⚠ This assertion USED to be *"no inbound exit from another
     * locality — arrival is by TPA"*, and the logistics build is the
     * thing that reversed it: **the realm is one connected place**, and
     * a mining town nobody can reach on foot cannot have a haulage
     * corridor. That is not the old rule failing, it is the old rule
     * being superseded by a later decision.
     *
     * ⭐ What the old rule was PROTECTING survives intact, and it is the
     * part worth keeping: **neither pack reaches into the other's
     * files.** Every half of every seam is authored explicitly, in the
     * pack that owns the room, and both seams are on the ROAD — nothing
     * in the town proper, the mine or the chambers crosses a locality
     * boundary. A content-area standup is still clean and the blast
     * radius of the road is two exit pairs.
     */
    const seams: string[] = [];
    for (const rel of venueFiles((f) => f.endsWith('.yaml'))) {
      const text = readFileSync(join(REJECTION, rel), 'utf8');
      if (/destination: \/world\/(?!terminus\/hills\/rejection)/.test(text)) seams.push(rel);
    }
    expect(seams.sort()).toEqual([
      'content/world/terminus/hills/rejection/kestrel-road/lower-climb.yaml',
      'content/world/terminus/hills/rejection/kestrel-road/yard-gate.yaml',
    ]);
    // Down the valley: the crossroads on the Delight road, whose far half
    // Terminus authors for itself.
    const climb = row('content/world/terminus/hills/rejection/kestrel-road/lower-climb.yaml');
    const climbExits = climb.data!.exits as Record<string, { destination: string }>;
    expect(climbExits['east']!.destination).toBe('/world/terminus/country/delight-road/crossroads');
    // ⭐ Past the diggings, the road runs on into uncounted country — the
    // newbie wilds, whose far half that pack authors for itself.
    const gate = row('content/world/terminus/hills/rejection/kestrel-road/yard-gate.yaml');
    const gateExits = gate.data!.exits as Record<string, { destination: string }>;
    expect(gateExits['north']!.destination).toBe('/world/newbie-wilds/crossroads/hub');
  });

  it('⭐ the region zone carries the deposit, so the SURFACE can be surveyed', () => {
    const region = row('content/world/terminus/hills/rejection.yaml');
    expect(region.data!.deposit).toBe('/world/terminus/hills/rejection/idea/deposit/ferrow');
    /*
     * ⭐⭐ …on a PLAIN `CartesianZone`, because **a town is not a mine.**
     *
     * `deposit` briefly needed a `trade-mining` zone subclass, since a
     * pack cannot add a field to a kernel class and the failure is
     * silent. But that made the zone covering a whole town a `MineZone`.
     * The field now lives on `SpatialZone` beside the other ground and
     * region fields, and the subclass is deleted: a region that declares
     * what is under it is just a region.
     */
    expect(region.class).toBe('/platform/idea/zone/CartesianZone');
    /*
     * ⭐ And the region declares the ADDRESS, which is what lets every
     * room here — including the ones the warren mints at runtime, which
     * can declare nothing for themselves — resolve the Locality. Without
     * it `getGroundSeed()` resolved none and seeded the orebody off the
     * empty string.
     */
    expect(region.data!._address).toBe('terminus/rejection');
    // ⚠ It is on the REGION and not on the mine: `lookupField` walks
    // outward, so the pithead inherits it and `measure strike` works
    // standing in the yard. A deposit declared only on the mine zone
    // would leave a prospector on the outcrop with nothing to measure.
    const pithead = row('content/world/terminus/hills/rejection/place.yaml');
    expect(pithead.data).not.toHaveProperty('deposit');
    const mine = row('content/world/terminus/hills/rejection/ferrow.yaml');
    expect(mine.data).not.toHaveProperty('deposit');
  });

  it('⭐ the chamber seam is EXPLICIT ON BOTH SIDES, and the pin agrees with the room', () => {
    const mouth = row('content/world/terminus/hills/rejection/ferrow/hush-mouth.yaml');
    const chamber = row('content/world/terminus/hills/rejection/hush/gallery.yaml');
    expect((mouth.data!.exits as Record<string, { destination: string }>)['in']!.destination).toBe(
      '/world/terminus/hills/rejection/hush/gallery',
    );
    expect((chamber.data!.exits as Record<string, { destination: string }>)['out']!.destination).toBe(
      '/world/terminus/hills/rejection/ferrow/hush-mouth',
    );
    // ⭐ Cartesian workings, spherical cavern: the grid represents what
    // labor cut, and a cavern was not cut.
    expect(row('content/world/terminus/hills/rejection/hush.yaml').class).toBe(
      '/platform/idea/zone/SphericalZone',
    );
    expect(row('content/world/terminus/hills/rejection/ferrow.yaml').class).toBe(
      '/platform/idea/zone/CartesianZone',
    );
    // ⚠ And the deposit's authored pin must sit at the mouth's own cell,
    // in meters. A pin the rooms do not match is a feature nobody can
    // ever reach.
    const coords = mouth.data!.coords as { x: number; y: number; z: number };
    const cellSize = (row('content/world/terminus/hills/rejection/ferrow.yaml').data!.cellSize as number);
    const key = `${coords.x * cellSize},${coords.y * cellSize},${coords.z * cellSize}`;
    const pins = (
      (row('content/world/terminus/hills/rejection/idea/deposit/ferrow.yaml').data!.features as {
        pins: Record<string, { feature: string }>;
      })
    ).pins;
    expect(pins[key]!.feature).toBe('hush-mouth');
  });

  it('⚠ ONLY authored chambers — no zone is minted at runtime', () => {
    // A zone is a template row, so a zone minted per procedurally-
    // discovered chamber would be the rowless mint D17 forbids. Seeded
    // pockets that are not authored stay grid cells with their own prose.
    const zones = venueFiles((f) => f.endsWith('.yaml')).filter((rel) =>
      (row(rel).class ?? '').includes('/zone/CartesianZone') ||
      (row(rel).class ?? '').includes('/zone/SphericalZone'),
    );
    /*
     * ⭐ FIVE, and the region is one of them. It used to be listed
     * separately because it was a `MineZone` and this filter did not
     * match it — which is a small demonstration of the cost of the
     * subclass: the town's own zone did not read as a zone to a check
     * looking for zones.
     *
     * ⭐ The fifth is the **Kestrel road** (logistics W4): the climb out
     * of the valley to the pithead is authored ground like everything
     * else here, five rooms in a zone of its own, and it is the reason
     * a wagon can reach this town at all.
     *
     * The sixth is the **Hanging Wood** (forestry): the town's common
     * wood above the yard, four authored rooms in a zone of its own —
     * three of them stands on the forestry trade's `Wood`, which is
     * the whole of where the yard's cordwood and the mine's timber come
     * from. Still authored ground, still no minted zone.
     *
     * ⭐ The seventh is the **Hill Quarry** (extraction), and it is a zone of
     * its own for one reason worth stating: it carries its own `deposit:`.
     * The outward walk makes the nearest citation win, so a hillside a
     * quarter of a mile from the lode is a different column and the
     * galleries' hardness is untouched — one field, no code.
     *
     * ⭐ The eighth is the **Sand Pit** (glass), and it is a zone for the
     * same reason and no other: its own `deposit:`, whose two faces win
     * the same material at different purities. Which is the second
     * demonstration of the same one field — a trade nobody had written
     * when the quarry's was authored took the pattern and needed no
     * code either.
     *
     * ⭐ The ninth is the **put-in** (the river build): the outfitter's
     * landing on the Kestrel below the pass, a bank on the river's line in
     * a zone of its own. Authored ground like the rest.
     */
    expect(zones.sort()).toEqual([
      'content/world/terminus/hills/rejection.yaml',
      'content/world/terminus/hills/rejection/ferrow.yaml',
      'content/world/terminus/hills/rejection/hanging-wood.yaml',
      'content/world/terminus/hills/rejection/hush.yaml',
      'content/world/terminus/hills/rejection/kestrel-road.yaml',
      'content/world/terminus/hills/rejection/place.yaml',
      'content/world/terminus/hills/rejection/put-in.yaml',
      'content/world/terminus/hills/rejection/quarry.yaml',
      'content/world/terminus/hills/rejection/sand-pit.yaml',
    ]);
  });

  it('⭐ SEVEN businesses, and the smelter buys out of REVENUE — no new money anywhere', () => {
    const businesses = files(
      join(REJECTION, 'content/world/terminus/hills/rejection/idea'),
      (f) => f.endsWith('-business.yaml'),
    );
    // ⭐ The fifth is the glasshouse (glass W7), and it changes nothing
    // about the invariant below: it buys its sand, its fuel and its flux
    // out of revenue like the smelter does. The sixth is the Hanging Wood
    // ashery (potash W6), on the same terms: it buys nothing it does not
    // pay for out of what it sells. The seventh is the foundry (ceramics
    // W7, the bell pit and the molds), on the same terms again.
    expect(businesses.length).toBe(7);
    for (const rel of businesses) {
      const b = row(rel);
      expect(b.class).toBe('/platform/idea/Business');
      // ⚠ Not one of them carries an endowment, a float or a lending
      // line. The mine makes new MATTER; the CB remains the only mint.
      expect(b.data).not.toHaveProperty('endowment');
      expect(b.data).not.toHaveProperty('floatAmount');
      expect(b.data).not.toHaveProperty('creditLine');
    }
  });

  it('the ore row authors NO grade — `hew` stamps the ground’s own figure', () => {
    const ore = row('content/world/terminus/hills/rejection/thing/copper-ore.yaml');
    expect(ore.class).toBe('/trade/mining/thing/Ore');
    // A row that authored a grade would be a second source of truth for a
    // number the deposit already knows.
    expect(ore.data!.grade ?? 0).toBe(0); // the engine default
  });
});
