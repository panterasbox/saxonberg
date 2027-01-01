/**
 * Roster test — the slim demonstrative addressing inventory, as the
 * locality tree (paths W11, D15).
 *
 * Every Locality row sits at `/address/<its address>`, whichever pack
 * ships it, and its address IS that path: no row authors `_address`. The
 * root is the platform's FolderZone; the localities nest where the ground
 * does (Cair Paravel under Narnia, the city under the realm).
 *
 *   /address                        FolderZone  ← the root (the Surveyor General's)
 *   /address/narnia                 Locality    ← root Region (fallback)
 *   /address/narnia/castle          Locality    ← nested, longest-prefix
 *   /address/narnia/wild            Locality    ← sibling discrimination
 *   /address/terminus, /lounge, /last-counted-mile — the TPA board's hubs
 */

import { describe, it, expect } from 'vitest';
import { readFileSync } from 'fs';
import YAML from 'yaml';
import { rowFile, packFiles } from '../../../../../scripts/pack-roots';

/** Every row under `/address`, by its address there, whichever pack ships it. */
const ROWS = new Map(
  packFiles()
    .filter((f) => f.tree === 'content' && f.address.startsWith('/address/'))
    .map((f) => [f.address.slice('/address/'.length), f.file]),
);

interface AddressSeed {
  class?: string;
  extends?: string;
  data?: Record<string, unknown>;
}

function loadSeed(address: string): AddressSeed {
  const path = ROWS.get(address);
  expect(path, `no locality row at /address/${address}`).toBeDefined();
  return YAML.parse(readFileSync(path!, 'utf-8')) as AddressSeed;
}

describe('Address roster — the locality tree under /address', () => {
  it('the /address root is a FolderZone the platform ships', () => {
    const seed = YAML.parse(readFileSync(rowFile('/address'), 'utf-8')) as AddressSeed;
    expect(seed.class).toBe('/platform/idea/zone/FolderZone');
  });

  it('narnia, its castle and its wild nest under one another', () => {
    for (const a of ['narnia', 'narnia/castle', 'narnia/wild']) {
      expect(loadSeed(a).class).toBe('/platform/idea/Locality');
    }
  });

  it('no locality row authors an address — the path is the address', () => {
    expect(ROWS.size).toBeGreaterThan(0);
    for (const a of ROWS.keys()) {
      expect(loadSeed(a).data?._address, `/address/${a}`).toBeUndefined();
    }
  });

  it('the three transit-hub Localities name the TPA board destinations', () => {
    for (const a of ['terminus', 'lounge', 'last-counted-mile']) {
      expect(loadSeed(a).class).toBe('/platform/idea/Locality');
    }
  });

  it('no other address seeds have crept in (slim roster discipline)', () => {
    const expected = new Set([
      // The demonstrative substrate roster.
      'narnia',
      'narnia/castle',
      'narnia/wild',
      // The transit board-destination Localities.
      'terminus',
      'lounge',
      'last-counted-mile',
      // The University Avenue crossing locality (Phase 3).
      'terminus/city/university-avenue',
      // The Terminus Counting-Houses financial-quarter locality.
      'terminus/city/counting-houses',
      // The Weeping Moor — the storms-and-wetness demonstrator.
      'moor',
      // The three-tier government chain (the civics build).
      'terminus/city',
      'terminus/city/campus',
      // Hinkley Hills, Rejection and Heart's Delight — SIBLINGS of the city.
      'terminus/hinkley-hills',
      'terminus/rejection',
      'terminus/hearts-delight',
      // The climate build's places (W10).
      'north',
      'north/snowfield',
      'north/plateau',
      'circle',
      'circle/bare',
      'south',
      'pair/wet',
      'pair/arid',
      // The testbed's own two.
      'testbed',
      'testbed/annex',
      // Wharfside, the mere and the island.
      'terminus/city/wharfside',
      'terminus/hollow-mere',
      'terminus/waponi-woo',
      // The launch world's: Market Street and Saxonberg.
      'market-street',
      'saxonberg',
      // The cultures pack's homelands (culture-language): the hold's, empty — a bounty.
      'ninefold-hold',
    ]);
    const actual = new Set(ROWS.keys());
    expect(actual).toEqual(expected);
  });
});
