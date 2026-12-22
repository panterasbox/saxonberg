/**
 * ⭐ **Every shipped Business, ported to the appointing authority.**
 *
 * The build shipped with all eight Businesses still authoring the legacy
 * `proprietorPath`, working via the bare-string normalization. That was
 * fine and it was also untested against the real files — and, more to the
 * point, it meant content spoke two spellings and the substrate had never
 * been asked *"who appoints here?"* about anything but a fixture.
 *
 * Porting them is the generalization test. Answering the question eight
 * times over real content produced three answers, and the third is the
 * valuable one:
 *
 *   - **`entity`** — somebody owns it (Dave's Bar, the general store,
 *     Hearthworks). The proprietor edge, under its own name.
 *   - **`committee`** — a city department, staffed by whoever holds title
 *     over its ground (the Registry, the transit operator, the TPA desk).
 *     This is the case the substrate was built for.
 *   - ⚠ **nothing fits** — the Goodkin branch. See below. A negative
 *     result, deliberately preserved rather than papered over.
 *
 * Seed-shape rather than runtime on purpose: these are authored facts and
 * a seed edit is what should turn this red.
 */

import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { Authority } from '../../lib/employment/Authority';

// Every shipped pack: the venues are their own packs now (the lounge since
// content-packs wave 4b, the hearthworks with it), so the sweep walks every
// content root and merges every manifest's title claims.
const PACKS = fileURLToPath(new URL('../../../../../content/', import.meta.url));
const PACK_DIRS = readdirSync(PACKS)
  .map((d) => join(PACKS, d))
  .filter((d) => statSync(d).isDirectory() && existsSync(join(d, 'pack.yaml')));

interface Seed {
  abstract?: boolean;
  extends?: string;
  class?: string;
  data?: Record<string, unknown>;
}

/** Every `.yaml` under a content root, recursively. */
function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else if (entry.endsWith('.yaml')) out.push(full);
  }
  return out;
}

/** Every pack row, keyed by the path it installs at. */
const seeds = new Map(
  PACK_DIRS.flatMap((pack) => {
    const root = join(pack, 'content');
    if (!existsSync(root)) return [];
    return walk(root).map((path) => {
      const rel = path.slice(root.length);
      return [rel.replace(/\.yaml$/, ''), { rel, seed: parse(readFileSync(path, 'utf8')) as Seed }] as const;
    });
  }),
);

/**
 * ⭐ A row's EFFECTIVE class and data — its `extends:` chain merged, as
 * `Template._materialize` does (idea-rows W7: the crown houses state their
 * authority on the `crown-outfit` kind, not on the row).
 */
function effective(seed: Seed): { class?: string; data: Record<string, unknown> } {
  const parent = seed.extends ? seeds.get(seed.extends)?.seed : undefined;
  const base = parent ? effective(parent) : { data: {} };
  return { class: seed.class ?? base.class, data: { ...base.data, ...(seed.data ?? {}) } };
}

/**
 * The concrete Business class and the pack classes that extend it. ⭐ The
 * Teleport Authority's row names the tpa pack's own `TeleportAuthority`
 * (alpha-places W11 — a Business that also keeps the agencies), so a filter
 * on the kernel class alone would silently drop it from every check here.
 */
const BUSINESS_CLASSES = new Set([
  '/platform/idea/Business',
  '/system/tpa/idea/TeleportAuthority',
]);

/** Every pack row whose effective class is a concrete Business (kinds skipped). */
const businesses = [...seeds.values()]
  .filter((e) => e.seed && e.seed.abstract !== true)
  .map((e) => ({ rel: e.rel, eff: effective(e.seed) }))
  .filter((e) => e.eff.class !== undefined && BUSINESS_CLASSES.has(e.eff.class))
  // ⭐ A SEED a verb mints from is not a shipped business: the rented
  // stall's row (economic bootstrap D15) authors no authority, no bank
  // and no premises because every one is the renter's, overlaid at
  // `stall rent`. It is never stood up as itself. ⚠ It lives in
  // `trade-shopkeeping` since the trades-and-labor split — the shop is
  // the shopkeeper's, and so is the seed a shop is minted from.
  .filter((e) => !e.rel.endsWith('/idea/business/stall.yaml'))
  .map((e) => ({ rel: e.rel, data: e.eff.data }));

/** Every pack's claims as `{extent, owner: {name}}` rows — the shape the seeder's file had. */
const parcels = PACK_DIRS.flatMap((pack) => {
  const manifest = parse(readFileSync(join(pack, 'pack.yaml'), 'utf8')) as {
    requires?: { title?: Array<{ extent: string; holder?: { group?: string } }> };
  };
  return (manifest.requires?.title ?? []).map((t) => ({ extent: t.extent, owner: { name: t.holder?.group } }));
});

/** The claimed title covering `path` by longest prefix, or undefined. */
function coveringTitle(path: string): { extent: string; owner?: { name?: string } } | undefined {
  return parcels
    .filter((p) => path === p.extent || path.startsWith(`${p.extent}/`))
    .sort((a, b) => b.extent.length - a.extent.length)[0];
}

const byPath = (fragment: string) =>
  businesses.find((b) => b.rel.includes(fragment))!;

describe('the shipped Business seeds', () => {
  it('finds them all — the sweep is not silently empty', () => {
    // A walk that matches nothing would make every assertion below vacuous.
    expect(businesses.length).toBeGreaterThanOrEqual(8);
  });

  it('⭐ NONE still authors the legacy `proprietorPath`', () => {
    for (const { rel, data } of businesses) {
      expect(data.proprietorPath, `${rel} still authors proprietorPath`)
        .toBeUndefined();
    }
  });

  it('every authored authority resolves', () => {
    for (const { rel, data } of businesses) {
      if (data.appointingAuthority === undefined) continue;
      expect(Authority.fromData(data.appointingAuthority), rel).not.toBeNull();
    }
  });

  it('keeps the trading half on every Business', () => {
    // `banksAt` is a Business concern, not an organization one — it stayed
    // put through the split, and a Business without it cannot open an
    // operating account.
    for (const { rel, data } of businesses) {
      expect(typeof data.banksAt, rel).toBe('string');
      expect((data.banksAt as string).length, rel).toBeGreaterThan(0);
    }
  });
});

describe('`entity` — somebody owns it', () => {
  it.each([
    ['lounge', '/world/lounge/agent/dave'],
    ['general-store', '/world/terminus/city/general-store/agent/keeper'],
    ['hearthworks', '/world/terminus/city/hearthworks/agent/smith'],
  ])('%s names its proprietor', (fragment, path) => {
    expect(byPath(fragment).data.appointingAuthority).toEqual({
      kind: 'entity',
      path,
    });
  });

  it('⚠ the unpaid-cover rule still reads it', () => {
    // `settleShiftWage` skips `getProprietor()`, which is the `entity` case
    // of the authority. Porting the spelling must not quietly make Dave's
    // own cover shift a paid one.
    const daves = byPath('lounge').data.appointingAuthority as {
      kind: string;
      path: string;
    };
    expect(daves.kind).toBe('entity');
    expect(Authority.fromData(daves)).toEqual({
      kind: 'entity',
      path: '/world/lounge/agent/dave',
    });
  });
});

describe('⭐ `committee` — a city department', () => {
  // ⚠ `terminal/idea/tpa` is GONE from this list, and that is the
  // decision rather than an omission: the Teleport Authority governs
  // ITSELF now (`{kind: committee, parcel: /system/tpa}`) and its row
  // ships inside the `tpa` capability pack. The network crosses every
  // locality it serves, so a network one of its stops appoints to is
  // that stop's network and the others are guests on it. Terminus
  // staffs Terminus's institutions; the Authority is not one.
  it.each([
    ['terminus/city/registry', '/world/terminus/city/registry'],
    ['terminus/idea/budget', '/world/terminus/city/terminal'],
  ])('%s is staffed by the committee over %s', (fragment, parcel) => {
    expect(byPath(fragment).data.appointingAuthority).toEqual({
      kind: 'committee',
      parcel,
    });
  });

  it('⚠ each named parcel actually has a CLAIMED title', () => {
    // A committee authority over unclaimed ground falls through to the
    // state default (`core`) — which would silently mean "the operator
    // staffs the city", the exact wrong answer. The parcel has to be
    // somebody's, and that somebody has to be the city.
    for (const fragment of ['terminus/city/registry', 'terminus/idea/budget']) {
      const ref = byPath(fragment).data.appointingAuthority as {
        parcel: string;
      };
      const title = coveringTitle(ref.parcel);
      expect(title, `${ref.parcel} has no claimed title`).toBeDefined();
      expect(title!.owner?.name, ref.parcel).toBe('/world/terminus/groups/terminus'); // a group is named by its path (paths W3)
    }
  });

  it('⭐ AC21 — the Teleport Authority is appointed by its OWN committee', () => {
    // The positive half of the exclusion noted above, asserted rather
    // than left to a comment. A network that crosses every locality it
    // serves cannot be staffed by any one of them, so the Authority's
    // authority is the committee over its own pack root — and that root
    // has to be genuinely titled, or the `committee` kind falls through
    // to the state default and the OPERATOR silently staffs it.
    const tpa = byPath('tpa/idea/teleport-authority');
    expect(tpa.data.appointingAuthority).toEqual({
      kind: 'committee',
      parcel: '/system/tpa',
    });
    const title = coveringTitle('/system/tpa');
    expect(title, '/system/tpa has no claimed title').toBeDefined();

    // …and NEGATIVELY (AC21's second half): no Terminus authority names
    // it. A committee over a Terminus parcel would put the city in the
    // Authority's appointment chain by the back door.
    const ref = tpa.data.appointingAuthority as { parcel: string };
    expect(ref.parcel.startsWith('/world/')).toBe(false);
  });

  it('⚠ the Registry stays a BUSINESS — it sells land titles', () => {
    // `TitleBuyController` settles land purchases into its operating account
    // via `ensureOperatorAt` → `operatingAccountOf`. A registry that takes
    // money trades, so the trading half is load-bearing here and the
    // tempting reclassification to `/platform/idea/Organization` would break `title
    // buy`.
    const registry = byPath('terminus/city/registry');
    expect(registry.data.banksAt).toBe('goodkin');
    expect(registry.data.operatingLocations).toEqual([
      '/world/terminus/city/registry/office',
    ]);
  });
});

describe('⭐ the corpo case, resolved', () => {
  it('the Goodkin branch is appointed by GOODKIN’s committee', () => {
    // This shipped UNAUTHORED one commit ago, because neither `committee`
    // nor `entity` could name a corpo-run counter: the city holds title
    // over the district, and `entity` matches the principal's own
    // templatePath, which a mark can never be.
    //
    // Giving each corpo its own `/corpo/<key>` branch and board group
    // closed it **with no new authority kind** — the gap wanted a corpo to
    // own some ground, not a fifth `PrincipalRef`. See corpo.md.
    const goodkin = byPath('counting-houses');
    expect(goodkin.data.appointingAuthority).toEqual({
      kind: 'committee',
      parcel: '/corpo/goodkin',
    });
    expect(goodkin.data.parentOrganization).toBe('/corpo/goodkin/organization');
    // ...and it does have positions, so the authority has work to do.
    expect((goodkin.data.positions as unknown[]).length).toBeGreaterThan(0);
  });

  it('⚠ the newbie-wilds account stays unauthored — it has NO positions', () => {
    // The one remaining case, and for a different reason worth keeping
    // distinct from Goodkin's: there is nothing here to appoint anyone to,
    // so an authority would be structure without a consumer.
    const wilds = byPath('newbie-wilds');
    expect(wilds.data.appointingAuthority).toBeUndefined();
    expect(wilds.data.positions ?? []).toEqual([]); // the class's empty list (idea-rows W1)
  });
});

describe('⭐ `office` — a crown house (idea-rows D14)', () => {
  it('a crown house states no authority and extends the kind, which is the prime minister’s', () => {
    const pantry = seeds.get('/world/terminus/city/goods-yards/pantry/idea/outfit')!.seed;
    expect(pantry.data?.appointingAuthority).toBeUndefined();
    expect(pantry.extends).toBe('/world/terminus/idea/crown-outfit');
    expect(byPath('goods-yards/pantry/idea/outfit').data.appointingAuthority).toEqual({
      kind: 'office',
      office: 'prime-minister',
    });
  });

  it('the kind itself is no business', () => {
    expect(businesses.some((b) => b.rel.endsWith('/idea/crown-outfit.yaml'))).toBe(false);
  });
});
