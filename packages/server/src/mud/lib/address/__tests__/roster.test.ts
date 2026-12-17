/**
 * Roster test — the slim demonstrative addressing inventory.
 *
 * Like Biome's 8-template roster, the address seed set is deliberately
 * small — just enough to prove the substrate (root Region, nested
 * longest-prefix winner, sibling discrimination) without committing to
 * a content map of the world. Each leaf earns its place; the
 * templatePath of every Locality deliberately diverges from its
 * claimed address, pinning namespace independence.
 *
 *   /obj/Locality/                 FolderZone  ← admin root
 *   /stuff/idea/Locality/narnia           Locality    ← root Region (fallback)
 *   /stuff/idea/Locality/cair-paravel     Locality    ← nested, longest-prefix
 *   /stuff/idea/Locality/lantern-waste    Locality    ← sibling discrimination
 *
 * The transit build adds three board-destination Localities (the first
 * non-demonstrative address content) — the TPA departures board names each
 * destination by its covering Locality (see fasttravel.md § destination
 * naming):
 *
 *   /platform/idea/Locality/terminus            Locality  ← the transit hub
 *   /stuff/idea/Locality/the-lounge          Locality  ← the social hub
 *   /stuff/idea/Locality/last-counted-mile   Locality  ← the frontier crossroads
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync, readdirSync, statSync } from 'fs';
import { fileURLToPath } from 'url';
import { dirname, join, relative } from 'path';
import YAML from 'yaml';

const __filename = fileURLToPath(import.meta.url);
// The Locality rows: the realm + city are test-fixtures' (at their
// /platform paths — idea-rows D16: a world without the pack has no
// Terminus), the lounge's the lounge pack's, the rest test-fixtures'.
// Every root is searched; the
// /platform/idea/Locality folder row itself stays the platform pack's.
const PLATFORM_DIR = join(dirname(__filename), '../../../../../../content/platform/content/platform/idea/Locality');
const TERMINUS_DIR = join(dirname(__filename), '../../../../../../content/test-fixtures/content/platform/idea/Locality');
const SEEDS_DIR = join(dirname(__filename), '../../../../../../content/test-fixtures/content/stuff/idea/Locality');
const LOUNGE_DIR = join(dirname(__filename), '../../../../../../content/panterasbox-lounge/content/stuff/idea/Locality');
const ROOTS = [SEEDS_DIR, LOUNGE_DIR, TERMINUS_DIR];

interface AddressSeed {
  class: string;
  data?: Record<string, unknown>;
}

function loadSeed(relativePath: string): AddressSeed {
  const path = ROOTS.map((r) => join(r, relativePath)).find((p) => existsSync(p));
  expect(path, `seed missing: ${relativePath}`).toBeDefined();
  return YAML.parse(readFileSync(path!, 'utf-8')) as AddressSeed;
}

function listYamlsRelative(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) {
      out.push(...listYamlsRelative(full));
    } else if (entry.endsWith('.yaml')) {
      out.push(relative(ROOTS.find((r) => full.startsWith(r))!, full));
    }
  }
  return out;
}

describe('Address roster — slim demonstrative inventory', () => {
  it('the /platform/idea/Locality folder template is a FolderZone', () => {
    const seed = YAML.parse(
      readFileSync(join(PLATFORM_DIR, '../Locality.yaml'), 'utf-8'),
    ) as AddressSeed;
    expect(seed.class).toBe('/platform/idea/zone/FolderZone');
  });

  it('narnia is the root Region claiming the shortest prefix', () => {
    const seed = loadSeed('narnia.yaml');
    expect(seed.class).toBe('/platform/idea/Locality');
    expect(seed.data?._address).toBe('narnia');
  });

  it('cair-paravel is a nested Locality (longest-prefix winner)', () => {
    const seed = loadSeed('cair-paravel.yaml');
    expect(seed.class).toBe('/platform/idea/Locality');
    expect(seed.data?._address).toBe('narnia/castle');
  });

  it('lantern-waste is a sibling under the root', () => {
    const seed = loadSeed('lantern-waste.yaml');
    expect(seed.class).toBe('/platform/idea/Locality');
    expect(seed.data?._address).toBe('narnia/wild');
  });

  it('templatePath need not match the claimed address (namespace independence)', () => {
    // The two nested Localities prove path != address: their file names
    // bear no relation to their claimed prefixes. (The root coincidence
    // narnia.yaml -> 'narnia' is allowed — there is simply no required
    // correspondence either way.)
    expect(loadSeed('cair-paravel.yaml').data?._address).toBe('narnia/castle');
    expect(loadSeed('lantern-waste.yaml').data?._address).toBe('narnia/wild');
  });

  it('the three transit-hub Localities name the TPA board destinations', () => {
    expect(loadSeed('terminus.yaml').data?._address).toBe('terminus');
    expect(loadSeed('the-lounge.yaml').data?._address).toBe('lounge');
    expect(loadSeed('last-counted-mile.yaml').data?._address).toBe(
      'last-counted-mile',
    );
    for (const f of ['terminus.yaml', 'the-lounge.yaml', 'last-counted-mile.yaml']) {
      expect(loadSeed(f).class).toBe('/platform/idea/Locality');
    }
  });

  it('no other address seeds have crept in (slim roster discipline)', () => {
    const expected = new Set([
      // The demonstrative substrate roster.
      'narnia.yaml',
      'cair-paravel.yaml',
      'lantern-waste.yaml',
      // The transit board-destination Localities.
      'terminus.yaml',
      'the-lounge.yaml',
      'last-counted-mile.yaml',
      // The University Avenue crossing locality (Phase 3).
      'university-avenue.yaml',
      // The Terminus Counting-Houses financial-quarter locality.
      'counting-houses.yaml',
      // The Weeping Moor — the storms-and-wetness demonstrator (weather
      // Wave 2): a Locality carrying an authored alive-storm weather pin.
      'moor.yaml',
      // The three-tier government chain (the civics build): terminus is
      // the realm ROOT (re-purposed, still the board label); the city and
      // campus tiers nest under it and each declares its government.
      'terminus-city.yaml',
      'eternal-campus.yaml',
      // Hinkley Hills (living-world phase 2) — a SIBLING of the city, not
      // a child of it: `terminus/hinkley-hills`, with a government of its
      // own. Two jurisdictions a short walk apart is the point.
      'hinkley-hills.yaml',
      // Rejection (the metal chain) — the mining town, a SIBLING of the
      // city like Hinkley: `terminus/rejection`. ⚠ It shipped with no
      // Locality at all, which left `Working.getGroundSeed()` resolving
      // none and seeding the orebody off the EMPTY STRING — a constant,
      // under a doc comment promising an address-derived one.
      'rejection.yaml',
      // ⭐ Heart's Delight (the grain chain) — the valley that feeds the
      // city, and a SIBLING of the city like Hinkley and Rejection:
      // `terminus/hearts-delight`.
      //
      // ⚠⚠ It lived in `world-seed` (now `test-fixtures`) rather than in its own pack, and
      // that is the whole reason it is in this roster at all.
      // `AddressRegistry.onCreate` walks
      // `TemplatePathRosters.locality`, so a Locality row anywhere else
      // is SILENTLY ABSENT — `resolveLocalityFor` answers null for every
      // room in the valley, and the ground seed, the reach and the
      // address walk all quietly read from nothing.
      'hearts-delight.yaml',
      // ⭐ The climate build's places (W10): each one is a Locality
      // because a Locality is where a place's weather pin and its
      // precipitation AMOUNT live — the north and its snowfield (wet
      // cold) and plateau (dry cold), the Circle and its snow-free twin,
      // the south station, and the wet coast / dry basin pair.
      'north.yaml',
      'north-snowfield.yaml',
      'north-plateau.yaml',
      'circle.yaml',
      'circle-bare.yaml',
      'south.yaml',
      'pair-wet.yaml',
      'pair-arid.yaml',
      // The testbed's own two (launch-world-fold W1: they share the folded
      // Locality folder with the rest of the test world).
      'testbed.yaml',
      'testbed-annex.yaml',
      // Three that shipped in their own packs and share the folder since
      // launch-world-fold W2: Wharfside (terminus), the mere and the island.
      'wharfside.yaml',
      'hollow-mere.yaml',
      'waponi-woo.yaml',
    ]);
    const actual = new Set(ROOTS.flatMap((r) => listYamlsRelative(r)));
    expect(actual).toEqual(expected);
  });
});
