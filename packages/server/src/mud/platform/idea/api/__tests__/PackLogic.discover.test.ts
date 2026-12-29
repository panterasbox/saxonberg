/**
 * Discovery (content-packs wave 3, D10): `SAXONBERG_PACKS` filters the
 * install set after ordering; an id no shipped pack provides throws at
 * boot; `platform` sorts first regardless of input order.
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { PackApi } from '../../../../api/pack';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { stubPersist, stubClassResolution, quietConsole, writePack, cleanupPacks } from './pack-harness';

let prior: string | undefined;

beforeEach(() => {
  vi.restoreAllMocks();
  stubPersist();
  stubClassResolution();
  quietConsole();
  vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
  prior = process.env.SAXONBERG_PACKS;
});
afterEach(() => {
  if (prior === undefined) delete process.env.SAXONBERG_PACKS;
  else process.env.SAXONBERG_PACKS = prior;
  vi.restoreAllMocks();
  cleanupPacks();
});

const ROW = (rel: string) => ({ rel, data: { name: rel } });

describe('discovery', () => {
  it('platform sorts first regardless of input order (then dependsOn order)', async () => {
    const a = writePack('a', [ROW('obj/a.yaml')]);
    const b = writePack('b', [ROW('obj/b.yaml')], { dependsOn: ['a'] });
    const platform = writePack('platform', [ROW('obj/p.yaml')]);
    const results = await PackApi.install([b, a, platform]);
    expect(results.map((r) => r.packId)).toEqual(['platform', 'a', 'b']);
  });

  it('SAXONBERG_PACKS filters the install set; unset means every pack', async () => {
    const a = writePack('a', [ROW('obj/a.yaml')]);
    const platform = writePack('platform', [ROW('obj/p.yaml')]);
    process.env.SAXONBERG_PACKS = 'platform';
    expect((await PackApi.install([a, platform])).map((r) => r.packId)).toEqual(['platform']);
    process.env.SAXONBERG_PACKS = ' platform , a ';
    expect((await PackApi.install([a, platform])).map((r) => r.packId)).toEqual(['platform', 'a']);
    delete process.env.SAXONBERG_PACKS;
    expect((await PackApi.install([a, platform])).map((r) => r.packId)).toEqual(['platform', 'a']);
  });

  it('an id no shipped pack provides throws at boot', async () => {
    const platform = writePack('platform', [ROW('obj/p.yaml')]);
    process.env.SAXONBERG_PACKS = 'platform,nope';
    await expect(PackApi.install([platform])).rejects.toThrow(/SAXONBERG_PACKS names 'nope', which no shipped pack provides/);
  });
});

describe('the shipped packs (real discovery, no install)', () => {
  it('fifty-one ship; the trade packs order after generic-objects (wave 4a); the venues after their trades (wave 4b); the localities after residence (residences D18); every consigner after distribution (fermentation D10); the localities after water (watershed W9); the metal chain after ITS trades; every locality with a terminal after tpa (the TPA reform); ranching after farming (farmstead P9 — pasture is a field); the lanes and the haulier after transport (logistics); the textile chain after farming; the city after every trade whose premises it hosts (economic bootstrap D6)', () => {
    const ids = PackApi.contentRoots().map((root) => root.split('/').slice(-2)[0]!);
    // ⭐ 43 → 46: the grain chain adds `trade-milling`, `trade-baking`
    // and `hearts-delight`; 46 → 47: forestry adds `trade-forestry`;
    // 47 → 48: fishing adds `trade-fishing`; 48 → 50: TWO builds landed a
    // pack in the same window — `trade-shopkeeping` (trades-and-labor) and
    // `ground` (the system pack the column and the surface character moved
    // OUT of two trades into); 50 → 51: extraction adds `trade-quarrying`;
    // 51 → 52: apiculture adds `trade-apiculture`; 52 → 53: energy adds
    // `energy` (the `/system/energy` pack — the feeder grid, the parcel meter,
    // the oil store), installed after the kernel and before the localities that
    // migrate their street lighting onto it. ⚠ energy and apiculture both
    // landed `52` independently off `51`; the real total is 53 — the exact
    // merge hazard this comment block documents. ⭐ 53 → 55: the carcass
    // chain adds `trade-tanning` and, in its own wave, `trade-chandlery`.
    // Two packs rather than one deliberately: tanning and
    // chandlery share a supplier and a LULU zone and nothing else, and
    // 18 of 19 trade packs ship exactly one Discipline. Installed after
    // ranching, whose hide row names tanning's class; chandlery after
    // apiculture and cooking, whose wax and tallow it dips.
    // 55 → 56: the whiskey build adds `trade-malting` (see the note at the
    // length assertion). ⭐ 56 → 57: the glass build adds `trade-glass`
    // (the batch, the hot-work window, the first windows), ordered after
    // generic-objects and its leftover-suppliers (quarrying, fuel) — this
    // very hazard arriving a FOURTH time: three branches each counted
    // correctly off 53 and only the sum (57) is right.
    //
    // ⚠⚠ Worth knowing: each of those builds wrote `49` independently, and
    // git merged the two comment blocks as a CONFLICT while merging the
    // assertion line CLEANLY — so the number would have stayed 49 and gone
    // red on master with nothing in the diff to explain it. A count is the
    // one assertion a three-way merge cannot reconcile. A
    // count, not a claim — what the claims below check is the ORDER,
    // which is where a pack graph actually breaks.
    // ⭐ And `trade-malting` off the whiskey build makes 56, then
    // `trade-glass` makes 57 — ⭐⭐ this very comment block's point arriving
    // for the FOURTH time: three branches each counted correctly off 53
    // (55 carcass, 56 whiskey, 54 glass) and only the sum is right. ⚠ Each
    // pack had to be added to the REPO ROOT's `package.json` to be
    // discovered at all, because `PackLogic.discover` reads the shipped set
    // out of `contentDepsOf(deploymentRoot/package.json)`. A pack's own
    // deps drive install ORDER, not whether it ships.
    //
    // ⭐⭐ **57 → 58: the drilling build adds `trade-drilling`** — and
    // this is the FIFTH arrival of the hazard the block above describes.
    // The glass branch counted 57 correctly off 56 and the drilling
    // branch counted 57 correctly off 56, and only the sum (58) is
    // right. ⚠ The merge was CLEAN: both branches touched the same
    // assertion line in a way git reconciled without a conflict, and the
    // number went red on the full suite with nothing in the diff to
    // explain it. *A count is the one assertion a three-way merge cannot
    // reconcile* — which is why the claims below check ORDER, and the
    // count is bookkeeping.
    // ⭐ 58 → 60: the assembly build adds `trade-carpentry` and
    // `trade-coopering`; 60 → 61: the dairy build adds `trade-dairying`
    // (⚠ the hazard above: a sibling branch adding a pack merges clean and
    // lands red — this one merged with a conflict instead).
    // ⭐ 61 → 64: the storage-and-ice build adds `trade-ice` and its venue
    // `hollow-mere`, and the rubber build `trade-rubber` (built in
    // parallel; whoever lands second recounts — the sum, whatever git says).
    // ⭐ 64 → 66: the silk build adds `trade-sericulture` and the underwater
    // build `trade-diving` — both branches wrote 65 and git merged the line
    // CLEAN; the sum is 66 (the hazard above, a sixth time).
    // ⭐ 66 → 70: the ceramics build adds `trade-ceramics`, the potash
    // build `trade-potash`, and the sugar build `trade-sugar` and its venue
    // `waponi-woo` (built in parallel; the sum, whatever git says).
    // ⭐ 70 → 71: the cordage build adds `trade-cordage`.
    // ⭐ 71 → 72: the paint build adds `trade-painting`.
    // ⭐ 72 → 74: the paper build adds `trade-papermaking` and `trade-printing`.
    // ⭐ 74 → 75: the water-supply build adds `trade-plumbing`.
    // ⭐ 75 → 76: test-world-lifecycle adds `test-fixtures` (test-only —
    // discovered here because a unit test is a test environment).
    // ⭐ 76 → 77: tropes adds `morality-commons` (the optional roster — content only).
    // ⭐ 77 → 78: the Exchange build adds `exchange` (the register of lines and the works).
    // ⭐ 78 → 79: the Compact's law adds `compact-law` (the law kind + the constitution — content only).
    // ⭐ 79 → 76: launch-world-fold W1 folds `world-seed`, `newbie-wilds` and
    // `rejection` into `test-fixtures`; 76 → 69: W2 folds `terminus`,
    // `eternal-university`, `hearthworks`, `hearts-delight`, `hinkley-hills`,
    // `hollow-mere` and `waponi-woo` into it too.
    // ⭐ 69 → 70: eternal-city adds `eternal-city` (Market Street, live).
    // ⭐ 70 → 71: alpha-places adds `saxonberg` (the capital).
    // ⭐ 71 → 72: culture-language adds `cultures` (the canonical cultures —
    // rows only; test-fixtures' Terminus localities nest under its realm row).
    // ⭐ 72 → 73: religion adds `religion-jeruelism` (the first faith — content only).
    expect(ids).toHaveLength(73);
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf('cultures'));
    // ⭐ The lounge buys at Market Street and rides there, and the street
    // stands on the trades it imports from.
    expect(ids.indexOf('panterasbox-lounge')).toBeGreaterThan(ids.indexOf('eternal-city'));
    // The faith seats its book on the lounge's shelf (religion W9).
    expect(ids.indexOf('religion-jeruelism')).toBeGreaterThan(ids.indexOf('panterasbox-lounge'));
    expect(ids.indexOf('eternal-city')).toBeGreaterThan(ids.indexOf('trade-shopkeeping'));
    expect(ids.indexOf('eternal-city')).toBeGreaterThan(ids.indexOf('tpa'));
    // A house's plumbing names the trade's runs and lengths.
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf('trade-plumbing'));
    // The colorman's trade orders after the trades whose oil, lime and
    // glue stock it buys.
    expect(ids.indexOf('trade-painting')).toBeGreaterThan(ids.indexOf('trade-chandlery'));
    expect(ids.indexOf('trade-painting')).toBeGreaterThan(ids.indexOf('trade-farming'));
    // The ropewalk's rows name the textile chain's yarn class.
    expect(ids.indexOf('trade-cordage')).toBeGreaterThan(ids.indexOf('trade-textiles'));
    // The island orders after the trade whose cane and train it rows, the
    // realm it hangs off, and the water whose sea reaches it.
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf('trade-sugar'));
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf('water'));
    // ⭐ The sugar trade buys its lime off the quarry's shelf, and the
    // sugar house in Terminus is built from its rows.
    expect(ids.indexOf('trade-sugar')).toBeGreaterThan(ids.indexOf('trade-quarrying'));
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf('trade-sugar'));
    expect(ids[0]).toBe('platform');
    // ⭐ The venue orders after its trade and the water system its pool
    // and its sheet are.
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf('trade-ice'));
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf('water'));
    // ⭐ The glass pack orders after generic-objects and the trades whose
    // leftovers it consumes (quarrying's sand/lime, fuel's ash).
    expect(ids.indexOf('trade-glass')).toBeGreaterThan(ids.indexOf('generic-objects'));
    expect(ids.indexOf('trade-glass')).toBeGreaterThan(ids.indexOf('trade-quarrying'));
    expect(ids.indexOf('trade-glass')).toBeGreaterThan(ids.indexOf('trade-fuel'));
    // ⭐ The drilling pack orders after generic-objects and after the
    // `ground` system, whose `Deposit` holds the fluid bodies it reads.
    // ⚠ Deliberately NOT after trade-mining or trade-quarrying: a bore
    // is not a cut, and depending on either would have made the trade
    // claim a chain it does not belong to.
    expect(ids.indexOf('trade-drilling')).toBeGreaterThan(ids.indexOf('generic-objects'));
    expect(ids.indexOf('trade-drilling')).toBeGreaterThan(ids.indexOf('ground'));
    for (const trade of ['trade-smithing', 'trade-cooking', 'trade-hospitality', 'trade-distilling']) {
      expect(ids.indexOf(trade)).toBeGreaterThan(ids.indexOf('generic-objects'));
    }
    for (const trade of ['trade-smithing', 'trade-cooking']) {
      expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf(trade));
    }
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf('corpo-goodkin'));
    // The residences cut: the three locality packs depend on the
    // residence capability pack (and hinkley-hills on terminus).
    for (const locality of ['test-fixtures']) {
      expect(ids.indexOf(locality)).toBeGreaterThan(ids.indexOf('residence'));
    }
    // ⭐ The shopkeeping cut (trades-and-labor): every pack whose rows
    // name the counter or the shelf orders after the trade that ships
    // them — the general store, the market stalls, the pithead store,
    // the bale store, the farm shelf.
    for (const namer of ['test-fixtures', 'trade-textiles']) {
      expect(ids.indexOf(namer)).toBeGreaterThan(ids.indexOf('trade-shopkeeping'));
    }
    // ⭐ The quarrying cut (extraction): the trade reads `/system/ground`'s
    // column, and the venue's quarry rows name the trade's own classes. ⚠ It
    // does NOT order after `trade-mining` — that is the claim: a QUARRY does
    // not depend on a mine, which is the whole reason the column left the
    // mining trade in the first place.
    expect(ids.indexOf('trade-quarrying')).toBeGreaterThan(ids.indexOf('ground'));
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf('trade-quarrying'));
    // ⭐ …and TERMINUS too, because the saltings' pans and the salt house's
    // brine hearth are rows on the trade's classes. Salt has three sources in
    // three different places and one trade behind all of them.
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf('trade-quarrying'));
    // ⭐ …and WORLD-SEED, whose turf bank is a row on the trade's `Turbary`.
    // ⚠ Three localities now name this one trade's classes, in three different
    // landscapes, which is the second-instance claim holding: a quarry, a
    // saltern and a peat moss are the same mechanism on different columns.
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(
      ids.indexOf('trade-quarrying'),
    );
    // The metal chain: three capability packs, one venue over all three.
    // ⭐ `rejection` ships no `src/` at all — the exemplar claim is that a
    // second mining town is a locality pack over the same trades, and the
    // ordering here is what makes that installable.
    // (forestry: the wood above the yard is rows on forestry's classes,
    // so the venue orders after that trade too — and the fuel trade does
    // NOT, a customer of wood being installable without a forester.)
    for (const trade of ['trade-mining', 'trade-fuel', 'trade-smelting', 'trade-forestry']) {
      expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf(trade));
    }
    // ⭐ The ground cut (ground build): `Deposit` and `GroundCharacter` are
    // `/system/ground`'s now, not two trades'. Everything that names either
    // class — the two trades, and the three localities whose rows do —
    // orders after it. This is the order that makes the claim installable:
    // a QUARRY can read the column without depending on a mine, and a WOOD
    // can read its own dirt without depending on a farm.
    for (const consumer of ['trade-mining', 'trade-farming', 'test-fixtures']) {
      expect(ids.indexOf(consumer)).toBeGreaterThan(ids.indexOf('ground'));
    }
    expect(ids.indexOf('trade-smelting')).toBeGreaterThan(ids.indexOf('trade-mining'));
    expect(ids.indexOf('trade-smelting')).toBeGreaterThan(ids.indexOf('trade-fuel'));
    // The D10 decoupling: every trade that consigns (and every venue
    // that buys) orders after distribution, and no producing sibling
    // depends on trade-distilling any more.
    for (const consigner of ['trade-brewing', 'trade-winemaking', 'trade-bottling', 'trade-farming', 'trade-cooking', 'trade-distilling', 'test-fixtures', 'panterasbox-lounge']) {
      expect(ids.indexOf(consigner)).toBeGreaterThan(ids.indexOf('distribution'));
    }
    // ⭐ The textile chain. `trade-textiles` names farming's flax-straw
    // material in its retting profile and the distributor's counter, so
    // it orders after both. (It USED to order after terminus too, for
    // the mill — the mill's premises are terminus's now, below.)
    for (const upstream of ['trade-farming', 'distribution']) {
      expect(ids.indexOf('trade-textiles')).toBeGreaterThan(ids.indexOf(upstream));
    }
    // Dyeing consumes farming's dyestuff materials and colours
    // textiles' cloth, so it orders after both.
    for (const upstream of ['trade-farming', 'trade-textiles']) {
      expect(ids.indexOf('trade-dyeing')).toBeGreaterThan(ids.indexOf(upstream));
    }
    // Tailoring cuts textiles' cloth.
    for (const upstream of ['trade-textiles']) {
      expect(ids.indexOf('trade-tailoring')).toBeGreaterThan(ids.indexOf(upstream));
    }
    // ⭐ Economic bootstrap D6: the trade PREMISES sit in the city, so the
    // dependency runs terminus → every trade whose floor it hosts, never
    // the other way (a trade is placeless).
    for (const trade of ['trade-textiles', 'trade-dyeing', 'trade-tailoring', 'trade-cooking', 'trade-bottling', 'trade-distilling', 'trade-brewing', 'trade-farming', 'trade-winemaking', 'distribution']) {
      expect(ids.indexOf('test-fixtures'), trade).toBeGreaterThan(ids.indexOf(trade));
    }

    // ⭐ The fishing cut: the trade reads the water pack's register by
    // path and ships nothing the water pack names, so it orders after
    // water; Terminus casts the fisher with the trade's rod and brains,
    // so it orders after the trade. The moor's mere is a WATER class in
    // world-seed — no edge to the trade at all.
    expect(ids.indexOf('trade-fishing')).toBeGreaterThan(ids.indexOf('water'));
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf('trade-fishing'));
    // ⭐ The diving cut (underwater C1): the trade sells to the fishery's
    // buyers by drawing from the trade's reach, and Wharfside casts its
    // tender and dive master with the trade's gear.
    expect(ids.indexOf('trade-diving')).toBeGreaterThan(ids.indexOf('trade-fishing'));
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf('trade-diving'));

    // The watershed cut: the three packs whose content names the water
    // pack's classes (`/system/water/thing/Conduit`, `StorageNode`) or its
    // `Watercourse` rows must install after it.
    for (const namer of ['test-fixtures']) {
      expect(ids.indexOf(namer)).toBeGreaterThan(ids.indexOf('water'));
    }
    // ⭐ The TPA cut: every locality whose rows name
    // `/system/tpa/thing/TpaTerminal` installs after the pack that ships
    // the class — and `tpa` itself after `arcana`, whose
    // `ManaPoweredMixin` its terminal composes. The mechanism is the
    // system's; a terminal is the realm's.
    for (const namer of ['test-fixtures', 'panterasbox-lounge']) {
      expect(ids.indexOf(namer)).toBeGreaterThan(ids.indexOf('tpa'));
    }
    // ⭐⭐ The farmstead cut, and it is the design's own claim made
    // installable: **pasture is a field.** The ground an animal stands
    // on is farming's, so ranching depends on farming and installs after
    // it — the metal chain's shape (mining → fuel → smelting) reached
    // from the other direction, and declared in the manifest rather than
    // assumed.
    expect(ids.indexOf('trade-ranching')).toBeGreaterThan(
      ids.indexOf('trade-farming'),
    );
    expect(ids.indexOf('tpa')).toBeGreaterThan(ids.indexOf('arcana'));
    // ⭐ The logistics cut: the realm's lanes and service routes are rows
    // in the COMMONS (world-seed), and Terminus's ford names the
    // transport system's `FordExit` — so both install after the pack
    // that ships the classes. The mechanism is the system's; a road up
    // somebody's valley is the realm's.
    for (const namer of ['test-fixtures', 'trade-haulage']) {
      expect(ids.indexOf(namer)).toBeGreaterThan(ids.indexOf('transport'));
    }
    // …and the depot's rows are the trade's while the QUAY is the
    // locality's, so Terminus installs after the trade whose counter and
    // shed it stands.
    expect(ids.indexOf('test-fixtures')).toBeGreaterThan(ids.indexOf('trade-haulage'));
    // ⭐ The energy cut: the `/system/energy` pack ships the feeder grid, the
    // parcel meter and the oil store (the `FuelStore`, `LineAccess`,
    // `GridCatalogue` classes). Terminus migrated its street lighting onto
    // the grid and props the poles;
    // world-seed ships the feeder rows; hearts-delight is oil-lit from a
    // store — so each names the energy pack's classes and installs after it.
    // The mechanism is the system's; a town's lamps are the realm's.
    for (const namer of ['test-fixtures']) {
      expect(ids.indexOf(namer)).toBeGreaterThan(ids.indexOf('energy'));
    }
  });
});
