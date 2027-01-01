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
 * pack with a `source/__tests__/` would have a `source/`, and the headline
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
import { readFileSync } from 'fs';
import YAML from 'yaml';
import type { PackFile } from '@saxonberg/server/pack-roots';
import { rowFile, documentFile, packFiles } from '@saxonberg/server/pack-roots';
import { Archetype } from '@saxonberg/server/mud/lib/archetype/Archetype';

const REJECTION = '/world/terminus/hills/rejection';
// ⭐ Rejection is its own subtree of `test-fixtures` (launch-world-fold W1);
// `venueFiles` reads only what is Rejection's, so a scan never sweeps up the
// rest of the test world.
const SPECIES = '/nature/idea/species/';
const shippedBy = (pack: string): PackFile[] => packFiles().filter((f) => f.pack === pack);

/** Rejection's own rows and documents: its locality subtree and its ecology. */
function venueFiles(): PackFile[] {
  return shippedBy('test-fixtures').filter(
    (f) =>
      f.tree !== 'source' &&
      (f.address === REJECTION ||
        f.address.startsWith(`${REJECTION}/`) ||
        f.address.startsWith(SPECIES) ||
        f.address.startsWith('/nature/idea/biome/')),
  );
}

type Row = { class?: string; extends?: string; data?: Record<string, unknown> };
const parsed = (f: PackFile): Row => YAML.parse(readFileSync(f.file, 'utf8')) as Row;

/** One of the reference world's own rows. */
function row(address: string): Row {
  const f = shippedBy('test-fixtures').find((x) => x.tree === 'content' && x.address === address);
  if (!f) throw new Error(`test-fixtures ships no row at ${address}`);
  return parsed(f);
}

/** A row's class: its own, or the one its parent row gives it. */
function classOf(address: string): string | undefined {
  const r = row(address);
  return r.class ?? (r.extends === undefined ? undefined : classOf(r.extends));
}

describe('⭐⭐ a second mining town needs zero pack code', () => {
  it('the reference venue ships NO TypeScript AT ALL', () => {
    // The whole folded tree, not one folder: no source file under
    // test-fixtures' `source/` sits in a Rejection folder or names a
    // Rejection row — the venue cannot have hidden code anywhere.
    //   grep -rl hills/rejection packages/content/test-fixtures/source  →  tests only
    const code = shippedBy('test-fixtures').filter((f) => f.tree === 'source' && !f.rel.includes('__tests__'));
    expect(code.length).toBeGreaterThan(0);
    const named = code
      .filter((f) => /rejection/i.test(f.rel) || readFileSync(f.file, 'utf8').includes('/hills/rejection'))
      .map((f) => f.rel);
    expect(named).toEqual([]);
  });

  it('every class the venue names belongs to a trade, a system, or the platform', () => {
    const classes = new Set<string>();
    for (const f of venueFiles()) {
      const cls = parsed(f).class;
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
    const warren = row('/world/terminus/hills/rejection/idea/ferrow-warren');
    expect(warren.class).toBe('/trade/mining/idea/MineWarren');
    const rows = warren.data!.typeRows as Record<string, string>;
    expect(Object.keys(rows).sort()).toEqual(['face', 'fall', 'junction', 'stope']);
    for (const path of Object.values(rows)) {
      // Every one is a `/world/terminus/hills/rejection/...` row, so a second mine
      // supplies sandstone galleries or ice caves and the machinery does
      // not care. If these were `/trade/mining/...` every mine's workings
      // in the world would read identically.
      expect(path.startsWith('/world/terminus/hills/rejection/')).toBe(true);
      expect(row(path).class).toBe('/trade/mining/place/MineRoom');
    }
  });

  it('⭐ every type row carries its OWN prose banks — the voice is the locality’s', () => {
    for (const kind of ['face', 'junction', 'stope', 'fall']) {
      const data = row(`/world/terminus/hills/rejection/ferrow/${kind}`).data!;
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
    expect(shippedBy('test-fixtures').filter((f) => f.kind === 'descriptor-bank')).toEqual([]);
    const face = readFileSync(rowFile('/world/terminus/hills/rejection/ferrow/face'), 'utf8');
    expect(face).toMatch(/Green runs across the face/);
  });

  it('⭐⭐ the venue BINDS the archetype’s defaultless light slot — the demonstration', () => {
    const archetype = Archetype.fromData(
      YAML.parse(readFileSync(documentFile('/trade/mining/archetypes/mining'), 'utf8')) as Record<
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
    const fixture = row('/world/terminus/hills/rejection/thing/glowcap-fixture');
    expect(fixture.class).toBe('/platform/thing/ColdLight');
    expect((fixture.data!.emittedIntensity as number)).toBeGreaterThan(0);
    const species = row('/nature/idea/species/fungi/basidiomycota/agaricales/mycenaceae/mycena/lucifera');
    expect((species.data!.commonNames as string[])).toContain('glowcap');
  });

  it('⭐ the deposit is the VENUE’s — the trade ships the class and no ore', () => {
    const deposit = row('/world/terminus/hills/rejection/idea/deposit/ferrow');
    expect(deposit.class).toBe('/system/ground/idea/Deposit');
    // …and there is NO deposit row anywhere in the trade pack.
    const trade = shippedBy('trade-mining').filter((f) => f.tree === 'content').map((f) => f.address);
    expect(trade.length).toBeGreaterThan(0);
    expect(trade.filter((a) => a.startsWith('/trade/mining/idea/deposit'))).toEqual([]);
  });

  it('⚠ the deposit carries NO SEED — rename the mine and its ore moves', () => {
    const data = row('/world/terminus/hills/rejection/idea/deposit/ferrow').data!;
    expect(data).not.toHaveProperty('seed');
    expect(data).not.toHaveProperty('randomSeed');
    // The seed is derived from the covering Locality's claimed address at
    // read time, so no author manages a magic number and no row can drift
    // from the world it describes.
  });

  it('the ecology splits on FUNCTION vs CHARACTER, and the split is visible in the file tree', () => {
    // Functional — a need EVERY mine has — is nature's, and the trade names it.
    const nature = shippedBy('nature').map((f) => f.address);
    const venue = shippedBy('test-fixtures').map((f) => f.address);
    for (const species of [
      `${SPECIES}animalia/chordata/aves/passeriformes/fringillidae/serinus/canaria`,
      `${SPECIES}animalia/chordata/mammalia/perissodactyla/equidae/equus/caballus-pumilus`,
    ]) {
      expect(nature).toContain(species);
      expect(venue).not.toContain(species);
    }
    // Character — THIS place's ecology — ships in the venue, and a second
    // mine is free to have something else in its corners.
    const venueSpecies = venue.filter((a) => a.startsWith(SPECIES));
    expect(venueSpecies.length).toBeGreaterThanOrEqual(4);
    expect(venueSpecies.some((f) => f.includes('lucifera'))).toBe(true);
    expect(venueSpecies.some((f) => f.includes('fodinae'))).toBe(true);
  });

  it('⭐ ALL of it is under /nature/idea/species, and the trade ships none', () => {
    expect(shippedBy('trade-mining').filter((f) => f.address.includes('/idea/species/'))).toEqual([]);
    for (const pack of ['nature', 'test-fixtures']) {
      const species = shippedBy(pack).filter((f) => f.address.includes('/idea/species/') && f.tree === 'content');
      expect(species.filter((f) => f.address.startsWith(SPECIES)), pack).not.toHaveLength(0);
      expect(species.filter((f) => !f.address.startsWith(SPECIES)), pack).toEqual([]);
    }
  });
});

describe('the venue itself', () => {
  it('the SURFACE spine is authored singletons; the UNDERGROUND spine is authored WORKINGS', () => {
    // ⭐ One row IS one place, and the mixin SUBTRACTS, so a second
    // `clone()` is refused: `Locale` out of doors, `Hall` — the room rung's
    // one-particular interior — for the buildings. The four TYPE rows take
    // the permissive class instead, because they are minted many times.
    for (const n of ['pithead-yard', 'adit']) {
      expect(classOf(`/world/terminus/hills/rejection/place/${n}`)).toBe(
        '/platform/place/Locale',
      );
    }
    for (const n of ['claims-office', 'assay-shed', 'provisioning', 'the-dry']) {
      expect(classOf(`/world/terminus/hills/rejection/place/${n}`)).toBe(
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
      expect(classOf(`/world/terminus/hills/rejection/ferrow/${n}`)).toBe(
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
    for (const f of venueFiles()) {
      const text = readFileSync(f.file, 'utf8');
      if (/destination: \/world\/(?!terminus\/hills\/rejection)/.test(text)) seams.push(f.address);
    }
    expect(seams.sort()).toEqual([
      '/world/terminus/hills/rejection/kestrel-road/lower-climb',
      '/world/terminus/hills/rejection/kestrel-road/yard-gate',
    ]);
    // Down the valley: the crossroads on the Delight road, whose far half
    // Terminus authors for itself.
    const climb = row('/world/terminus/hills/rejection/kestrel-road/lower-climb');
    const climbExits = climb.data!.exits as Record<string, { destination: string }>;
    expect(climbExits['east']!.destination).toBe('/world/terminus/country/delight-road/crossroads');
    // ⭐ Past the diggings, the road runs on into uncounted country — the
    // newbie wilds, whose far half that pack authors for itself.
    const gate = row('/world/terminus/hills/rejection/kestrel-road/yard-gate');
    const gateExits = gate.data!.exits as Record<string, { destination: string }>;
    expect(gateExits['north']!.destination).toBe('/world/newbie-wilds/crossroads/hub');
  });

  it('⭐ the region zone carries the deposit, so the SURFACE can be surveyed', () => {
    const region = row('/world/terminus/hills/rejection');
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
    const pithead = row('/world/terminus/hills/rejection/place');
    expect(pithead.data).not.toHaveProperty('deposit');
    const mine = row('/world/terminus/hills/rejection/ferrow');
    expect(mine.data).not.toHaveProperty('deposit');
  });

  it('⭐ the chamber seam is EXPLICIT ON BOTH SIDES, and the pin agrees with the room', () => {
    const mouth = row('/world/terminus/hills/rejection/ferrow/hush-mouth');
    const chamber = row('/world/terminus/hills/rejection/hush/gallery');
    expect((mouth.data!.exits as Record<string, { destination: string }>)['in']!.destination).toBe(
      '/world/terminus/hills/rejection/hush/gallery',
    );
    expect((chamber.data!.exits as Record<string, { destination: string }>)['out']!.destination).toBe(
      '/world/terminus/hills/rejection/ferrow/hush-mouth',
    );
    // ⭐ Cartesian workings, spherical cavern: the grid represents what
    // labor cut, and a cavern was not cut.
    expect(row('/world/terminus/hills/rejection/hush').class).toBe(
      '/platform/idea/zone/SphericalZone',
    );
    expect(row('/world/terminus/hills/rejection/ferrow').class).toBe(
      '/platform/idea/zone/CartesianZone',
    );
    // ⚠ And the deposit's authored pin must sit at the mouth's own cell,
    // in meters. A pin the rooms do not match is a feature nobody can
    // ever reach.
    const coords = mouth.data!.coords as { x: number; y: number; z: number };
    const cellSize = (row('/world/terminus/hills/rejection/ferrow').data!.cellSize as number);
    const key = `${coords.x * cellSize},${coords.y * cellSize},${coords.z * cellSize}`;
    const pins = (
      (row('/world/terminus/hills/rejection/idea/deposit/ferrow').data!.features as {
        pins: Record<string, { feature: string }>;
      })
    ).pins;
    expect(pins[key]!.feature).toBe('hush-mouth');
  });

  it('⚠ ONLY authored chambers — no zone is minted at runtime', () => {
    // A zone is a template row, so a zone minted per procedurally-
    // discovered chamber would be the rowless mint D17 forbids. Seeded
    // pockets that are not authored stay grid cells with their own prose.
    const zones = venueFiles()
      .filter((f) => /\/zone\/(Cartesian|Spherical)Zone/.test(parsed(f).class ?? ''))
      .map((f) => f.address);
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
      '/world/terminus/hills/rejection',
      '/world/terminus/hills/rejection/ferrow',
      '/world/terminus/hills/rejection/hanging-wood',
      '/world/terminus/hills/rejection/hush',
      '/world/terminus/hills/rejection/kestrel-road',
      '/world/terminus/hills/rejection/place',
      '/world/terminus/hills/rejection/put-in',
      '/world/terminus/hills/rejection/quarry',
      '/world/terminus/hills/rejection/sand-pit',
    ]);
  });

  it('⭐ SEVEN businesses, and the smelter buys out of REVENUE — no new money anywhere', () => {
    const businesses = venueFiles().filter((f) => f.address.startsWith(`${REJECTION}/idea/`) && f.address.endsWith('-business'));
    // ⭐ The fifth is the glasshouse (glass W7), and it changes nothing
    // about the invariant below: it buys its sand, its fuel and its flux
    // out of revenue like the smelter does. The sixth is the Hanging Wood
    // ashery (potash W6), on the same terms: it buys nothing it does not
    // pay for out of what it sells. The seventh is the foundry (ceramics
    // W7, the bell pit and the molds), on the same terms again.
    expect(businesses.length).toBe(7);
    for (const f of businesses) {
      const b = parsed(f);
      expect(b.class).toBe('/platform/idea/Business');
      // ⚠ Not one of them carries an endowment, a float or a lending
      // line. The mine makes new MATTER; the CB remains the only mint.
      expect(b.data).not.toHaveProperty('endowment');
      expect(b.data).not.toHaveProperty('floatAmount');
      expect(b.data).not.toHaveProperty('creditLine');
    }
  });

  it('the ore row authors NO grade — `hew` stamps the ground’s own figure', () => {
    const ore = row('/world/terminus/hills/rejection/thing/copper-ore');
    expect(ore.class).toBe('/trade/mining/thing/Ore');
    // A row that authored a grade would be a second source of truth for a
    // number the deposit already knows.
    expect(ore.data!.grade ?? 0).toBe(0); // the engine default
  });
});
