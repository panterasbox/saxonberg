/**
 * ⭐⭐ The alpha's places pay from coffers (alpha-money W9), read off the packs
 * as they ship: their claims granted to a real register, in the order of their
 * files, and then asked whose coffers each house uses. Every citation is
 * honored: each side says so, and nobody's is told that the other does not.
 */

import '../../../test-bootstrap';
import { readdirSync, readFileSync, existsSync } from 'fs';
import { fileURLToPath } from 'url';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import YAML from 'yaml';
import { effectiveRow, inheritanceIndex } from '../../../../scripts/pack-roots';
import { DiagnosticApi } from '../../api/diagnostics';
import { ParcelApi } from '../../api/parcel';
import { installBankingHarness, teardownBankingHarness } from '../../lib/banking/__tests__/banking-test-harness';
import type { ParcelOwner, TitleClaim } from '../../lib/parcel/ParcelRecord';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import GroupRegistry from '../../platform/idea/registry/GroupRegistry';
import ParcelRegistry from '../../platform/idea/registry/ParcelRegistry';

const PACKS = fileURLToPath(new URL('../../../../../content', import.meta.url));
const BAR = '/world/lounge/idea/business';
const TREASURY = '/compact/executive/organization/treasury';

type Holder = { group: string } | { organization: string } | { office: string };
interface Manifest {
  id: string;
  root?: string;
  testOnly?: boolean;
  maintainers?: string | Holder;
  requires?: { title?: (Omit<TitleClaim, 'holder'> & { holder?: Holder })[] };
}

function ownerOf(m: Manifest, h: Holder | undefined): ParcelOwner {
  const named = h ?? m.maintainers ?? `${m.root ?? `/${m.id}`}/groups/maintainers`;
  if (typeof named === 'string') return { kind: 'group', path: named };
  if ('group' in named) return { kind: 'group', path: named.group };
  return 'office' in named ? { kind: 'office', office: named.office } : { kind: 'organization', templatePath: named.organization };
}

let told: string[];

beforeEach(async () => {
  installBankingHarness();
  told = [];
  vi.spyOn(DiagnosticApi, 'record').mockImplementation((async (d: { message: string }) => void told.push(d.message)) as never);
  ParcelApi._resetRegistryRefForReload();
  await makeStuffAtPath(() => new GroupRegistry(), '/platform/idea/registry/GroupRegistry').onCreate();
  await makeStuffAtPath(() => new ParcelRegistry(), '/platform/idea/registry/ParcelRegistry').onCreate();
  for (const pack of readdirSync(PACKS).sort()) {
    const file = `${PACKS}/${pack}/pack.yaml`;
    const m = existsSync(file) ? (YAML.parse(readFileSync(file, 'utf8')) as Manifest) : null;
    if (m === null || m.testOnly) continue;
    for (const t of m.requires?.title ?? []) await ParcelApi.grant({ ...t, holder: ownerOf(m, t.holder) } as TitleClaim);
  }
});

afterEach(() => {
  ParcelApi._resetRegistryRefForReload();
  teardownBankingHarness();
});

const ROWS = inheritanceIndex();
const banks = (path: string): unknown => effectiveRow(path, ROWS.rows, ROWS.rules).data.banksAt ?? '';
const uses = (path: string): string | null => ParcelApi.coffersOf(path).extent;

describe('⭐⭐ whose coffers each of the alpha’s places uses', () => {
  const STREET = '/world/eternal-city';
  it.each([
    ['Dave’s Bar', BAR, BAR],
    ['the grocer', `${STREET}/grocer/idea/grocer`, BAR],
    ['the greengrocer', `${STREET}/greengrocer/idea/greengrocer`, BAR],
    ['the merchant', `${STREET}/merchant/idea/merchant`, BAR],
    ['restaurant supply', `${STREET}/restaurant-supply/idea/restaurant-supply`, BAR],
    ['the carrier', `${STREET}/trade-court/idea/carrier`, BAR],
    ['the bank’s branch', `${STREET}/goodkin/idea/goodkin`, TREASURY],
    ['the utility on Market Street', `${STREET}/idea/grid/compact-utility`, TREASURY],
    ['the travel network', '/system/tpa/idea/teleport-authority', TREASURY],
    ['the utility in Saxonberg', '/world/saxonberg/idea/grid/saxonberg-power', TREASURY],
    ['the Buttonwood', '/world/saxonberg/buttonwood/idea/buttonwood', TREASURY],
    ['the Post', '/world/saxonberg/post/idea/saxonberg-post', TREASURY],
  ])('%s names no bank, and pays from them', (_who, house, whose) => {
    expect(banks(house)).toBe('');
    expect(uses(house)).toBe(whose);
  });

  it('the rooms stand on the same: the bar, the lounge and the kitchen on the bar’s, and a counter with its shop', () => {
    for (const room of ['place/bar', 'place/lounge', 'place/kitchen', 'thing/bar-counter']) expect(uses(`/world/lounge/${room}`)).toBe(BAR);
    expect(uses(`${STREET}/grocer/thing/grocer-counter`)).toBe(BAR);
    expect(uses(`${STREET}/goodkin/place/goodkin`)).toBe(TREASURY);
  });

  it('⭐ the bar and the lounge have one holder, and the treasury’s is the Minister’s office', async () => {
    const lounge = { kind: 'group', path: '/world/lounge/groups/lounge' };
    expect(await ParcelApi.ownerOf(BAR)).toEqual(lounge);
    expect(await ParcelApi.ownerOf('/world/lounge/place/bar')).toEqual(lounge);
    expect(await ParcelApi.ownerOf(TREASURY)).toEqual({ kind: 'office', office: 'minister-of-finance' });
  });

  it('⛔ and no claim anywhere cites coffers that do not say so back', () => {
    for (const path of ROWS.rows.keys()) uses(path);
    expect(told).toEqual([]);
  });

  it('⚠ two are companies on purpose, and bank where companies do', () => {
    expect(banks('/system/exchange/idea/exchange')).toBe('goodkin');
    expect(banks('/world/saxonberg/studio/idea/panteras-box-studios')).toBe('goodkin');
  });
});

it('the title at the bar’s own row leaves its rooms one premises, with one drain and one bin', () => {
  for (const room of ['bar', 'restroom', 'kitchen']) {
    expect(ParcelApi.coveringParcelOfSync(`/world/lounge/place/${room}`)?.getExtent()).toBe('/world/lounge');
  }
});
