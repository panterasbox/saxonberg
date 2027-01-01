/**
 * ⭐ **Each corpo is an organization that holds its own branch.**
 *
 * A `Corpo` is a **mark** — a key, a sector, an ethos, a set of rivals —
 * and a mark cannot hold a position or hire anyone. So `corpo.md` could
 * not answer *"who runs Veshko?"*, and the Goodkin branch had no
 * expressible appointer: the committee over its **ground** is the city's,
 * and `entity` matches the principal's own templatePath, which a mark can
 * never be.
 *
 * Content-packs wave 3 closed that with the `organization` title kind;
 * economic bootstrap D7 moved the claim to the committee group, and paths
 * W5 moved the row to `/corpo/<key>/organization` (`/corpo/<key>` is the
 * firm's folder, its marks at `/corpo/<key>/brands/<mark>`), so `committeeOf('/corpo/<key>')` resolves to the organization —
 * its staff and its head — and a subsidiary's `{kind: committee, parcel:
 * /corpo/<key>}` means "the company", never the municipality. The wave-2
 * board groups are retired (a title one still holds migrates).
 *
 * The chart's OWN appointing authority is the Prime Minister's office
 * until a corpo has a seat of its own: an organization's authority can
 * never be the committee over its own extent, because that committee IS
 * the organization (the resolution would recurse).
 *
 * The load-bearing assertion is the negative one — Goodkin's committee
 * **refuses the municipality**.
 *
 * A32.2 scaffolding: a kernel-adjacent test reading shipped content by
 * path (the corpo packs and one terminus-pack row).
 */

import "../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import OrganizationEntity from '../../../idea/Organization';
import BusinessEntity from '../../../idea/Business';
import Avatar from '../../../agent/PrimaryAvatar';
import { EmploymentApi } from '../../../../api/employment';
import { CompactApi } from '../../../../api/compact';
import { ParcelApi } from '../../../../api/parcel';
import { GroupApi } from '../../../../api/group';
import { StuffApi } from '../../../../api/stuff';
import { ShadowApi } from '../../../../api/shadow';
import type { ParcelOwner } from '../../../../lib/parcel/ParcelRecord';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import { makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { installRecordTestDb } from '../../../../lib/persistence/__tests__/record-test-db';
import { installKeptFake } from '../../../../lib/document/__tests__/kept-fake';

const SEEDS = fileURLToPath(new URL('../../../../../../../content/test-fixtures/content/', import.meta.url));
const CONTENT = fileURLToPath(new URL('../../../../../../../content/', import.meta.url));

const KEYS = ['aevex', 'goodkin', 'hollis', 'veshko', 'vionne'] as const;
const BRANCH = '/world/terminus/city/counting-houses/business';

interface Seed {
  class?: string;
  extends?: string;
  data?: Record<string, unknown>;
}

interface Manifest {
  root: string;
  maintainers?: unknown;
  requires?: {
    title?: Array<Record<string, unknown>>;
    groups?: Array<{ path: string; holder?: unknown; members?: unknown[] }>;
  };
  boot?: Array<{ template: string; role: string }>;
}

/**
 * A seed row as the template layer sees it — with its `extends:` parent's
 * data under its own (the branch extends Goodkin's branch kind; every
 * field read here merges `replace`). Only the one hop the branch uses.
 */
const readSeed = (rel: string): Seed => {
  const row = parse(readFileSync(join(SEEDS, rel), 'utf8')) as Seed;
  if (!row.extends?.startsWith('/corpo/goodkin/')) return row;
  const parent = parse(
    readFileSync(join(CONTENT, `corpo-goodkin/content${row.extends}.yaml`), 'utf8'),
  ) as Seed;
  return { class: row.class ?? parent.class, data: { ...parent.data, ...row.data } };
};
const readChart = (key: string): Seed =>
  parse(readFileSync(join(CONTENT, `corpo-${key}/content/corpo/${key}/organization.yaml`), 'utf8')) as Seed;
/** The firm's organization row (paths W5): `/corpo/<firm>` is its folder. */
const ORG = (key: string): string => `/corpo/${key}/organization`;
const readManifest = (key: string): Manifest =>
  parse(readFileSync(join(CONTENT, `corpo-${key}/pack.yaml`), 'utf8')) as Manifest;

/* ───────────────────────── the packs ───────────────────────── */

describe('the five corpo organizations, as authored', () => {
  it('⭐ there is one per corpo mark — none missing, none invented', () => {
    const marks = readdirSync(CONTENT)
      .filter((d) => d.startsWith('corpo-'))
      .flatMap((d) => readdirSync(join(CONTENT, d, 'content/stuff/idea/corpo/Corpo')))
      .filter((f) => f.endsWith('.yaml'))
      .map((f) => f.replace('.yaml', ''))
      .sort();
    const orgs = readdirSync(CONTENT)
      .filter((d) => d.startsWith('corpo-'))
      .flatMap((d) =>
        readdirSync(join(CONTENT, d, 'content/corpo')).filter((f) =>
          existsSync(join(CONTENT, d, 'content/corpo', f, 'organization.yaml')),
        ),
      )
      .sort();
    // ⭐ `/corpo/<key>` is a FOLDER (paths W5): no row sits at it.
    for (const d of readdirSync(CONTENT).filter((x) => x.startsWith('corpo-'))) {
      expect(readdirSync(join(CONTENT, d, 'content/corpo')).filter((f) => f.endsWith('.yaml')), d).toEqual([]);
    }
    expect(orgs).toEqual(marks);
    expect(orgs).toEqual([...KEYS]);
  });

  it.each(KEYS)('%s is an Organization whose chart its COMMITTEE fills — a group the Registrar seats, never the org itself', (key) => {
    const org = readChart(key);
    expect(org.class).toBe('/platform/idea/Organization');
    // ⭐ Economic bootstrap D7: the concept gets an officer (the Registrar
    // of Corporations), the instance gets a committee. The authority is
    // the committee over /corpo/<key> — and that committee is a GROUP
    // (below), so this is not the organization appointing itself.
    expect(org.data?.appointingAuthority).toEqual({
      kind: 'committee',
      parcel: `/corpo/${key}`,
    });
  });

  it.each(KEYS)('%s: the committee group at /corpo/<key>/groups/committee holds the branch, its pen the Registrar\'s; the org is the show', (key) => {
    const m = readManifest(key);
    expect(m.root).toBe(`/corpo/${key}`);
    // The pack's own chart still maintains the PACK (diagnostics).
    expect(m.maintainers).toEqual({ organization: ORG(key) });
    const group = m.requires?.groups?.find((g) => g.path === `/corpo/${key}/groups/committee`);
    expect(group, `/corpo/${key}/groups/committee is not declared`).toBeDefined();
    expect(group!.holder).toEqual({ office: 'registrar-of-corporations' });
    // ⚠ Players only: a title-holding group enrolls no NPC row.
    expect(group!.members ?? []).toEqual([]);
    const claim = m.requires?.title?.find((t) => t.extent === `/corpo/${key}`);
    expect(claim, `/corpo/${key} is not claimed`).toBeDefined();
    expect(claim!.holder).toEqual({ group: `/corpo/${key}/groups/committee` });
    // ⭐ NOT booted (the scan sweep): appoint, title checks and the chain
    // walk resolve the organization at the act — a relation, not a resident.
    expect(m.boot?.some((b) => b.template === ORG(key)) ?? false).toBe(false);
  });

  it.each(KEYS)('⭐ %s: its marks live under the firm, at /corpo/<key>/brands/<mark> — Brand rows naming no owner (the folder says whose), inside the committee\'s claim', (key) => {
    const dir = join(CONTENT, `corpo-${key}/content/corpo/${key}/brands`);
    const marks = readdirSync(dir).filter((f) => f.endsWith('.yaml'));
    expect(marks.length, key).toBeGreaterThan(0);
    for (const f of marks) {
      const row = parse(readFileSync(join(dir, f), 'utf8')) as Seed;
      expect(row.class, f).toBe('/platform/idea/corpo/Brand');
      expect(row.data?.owner, f).toBeUndefined();
      expect(row.data?.key, f).toBeUndefined();
    }
    // The pen over every mark is the claim on the firm's folder, and no
    // other claim in the pack cuts a mark out of it.
    const claims = readManifest(key).requires?.title ?? [];
    const covering = claims.filter((t) => `/corpo/${key}/brands/x`.startsWith(`${String(t.extent)}/`));
    expect(covering.map((t) => t.extent)).toEqual([`/corpo/${key}`]);
    expect(existsSync(join(CONTENT, `corpo-${key}/content/stuff/idea/corpo/Brand`)), key).toBe(false);
  });

  it('⚠ declares no landUse — a corpo is not ground', () => {
    for (const key of KEYS) {
      const claim = readManifest(key).requires!.title!.find((t) => t.extent === `/corpo/${key}`)!;
      expect(Object.hasOwn(claim, 'landUse'), key).toBe(false);
      expect(Object.hasOwn(claim, 'areaM2'), key).toBe(false);
    }
  });

  it('⭐ answers "who runs it?" with a position — shipped unfilled', () => {
    for (const key of KEYS) {
      const org = readChart(key);
      const positions = org.data?.positions as Array<{ key: string }>;
      expect(positions.map((p) => p.key), key).toEqual(['chief-executive']);
      // Nobody runs it yet. That is a fact about the company, not a gap.
      expect(org.data?.rosterSlots ?? [], key).toEqual([]); // the class's empty list
    }
  });

  it('⚠ a corpo is NOT a Business — the holding company banks nothing', () => {
    for (const key of KEYS) {
      const org = readChart(key);
      expect(org.data?.banksAt, key).toBeUndefined();
      expect(org.data?.operatingLocations, key).toBeUndefined();
    }
  });
});

describe('the Goodkin branch, now that its parent exists', () => {
  it('⭐ is appointed by GOODKIN’s committee, not the city’s', () => {
    const branch = readSeed('world/terminus/city/counting-houses/business.yaml');
    expect(branch.data?.appointingAuthority).toEqual({
      kind: 'committee',
      parcel: '/corpo/goodkin',
    });
  });

  it('⭐ names the corpo as its parent — the first content use of nesting', () => {
    const branch = readSeed('world/terminus/city/counting-houses/business.yaml');
    expect(branch.data?.parentOrganization).toBe(ORG('goodkin'));
  });

  it('stays a Business — the branch is what actually trades', () => {
    const branch = readSeed('world/terminus/city/counting-houses/business.yaml');
    expect(branch.class).toBe('/platform/idea/Business');
    expect(branch.data?.banksAt).toBe('goodkin');
  });
});

/* ───────────────────────── at runtime ───────────────────────── */

const TERMINUS_REF = '/test/groups/terminus';

const GOODKIN_COMMITTEE_REF = '/test/groups/goodkin-committee';

/**
 * Title fixture mirroring the pack manifests for the two branches. ⭐
 * `/corpo/goodkin` is held by the `goodkin-committee` GROUP (economic
 * bootstrap D7): the concept gets an officer (the Registrar of
 * Corporations owns the group), the instance gets a committee, and the
 * organization is the show.
 */
function stubTitle(): void {
  vi.spyOn(ParcelApi, 'ownerOf').mockImplementation(
    async (path: string): Promise<ParcelOwner | null> => {
      if (path.startsWith('/corpo/goodkin')) {
        return { kind: 'group', path: GOODKIN_COMMITTEE_REF };
      }
      if (path.startsWith('/world/terminus')) {
        return { kind: 'group', path: TERMINUS_REF };
      }
      return null;
    },
  );
  vi.spyOn(ParcelApi, 'coveringParcelOf').mockResolvedValue(null);
}

function makeAvatar(id: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${id}`);
  av.setPlayerId(id);
  return av;
}

/** Stand up an entity from its authored data, as the hydrator would. */
function stand<T extends Stuff>(make: () => T, path: string, seed: Seed): T {
  const inst = makeStuffAtPath(make, path) as T;
  Object.assign(inst, seed.data);
  return inst;
}

describe('⭐ the authority actually separates the company from the city', () => {
  beforeEach(() => {
    installKeptFake(); // an appointment files a hire (paths D7)
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    CompactApi._resetOfficeRegistryRefForReload();
    stubTitle();
    // ⭐ A person appoints a chief executive, so the appointment keeps a
    // hiring record (hiring W3, D1) — in memory here.
    installRecordTestDb();
  });
  afterEach(() => {
    vi.restoreAllMocks();
    StuffApi.clearAll();
  });

  it('⭐ admits a member of the goodkin-committee GROUP; REFUSES the chief executive AND a city staffer', async () => {
    const goodkin = stand(() => new OrganizationEntity(), ORG('goodkin'), readChart('goodkin'));
    const branch = stand(
      () => new BusinessEntity(),
      BRANCH,
      readSeed('world/terminus/city/counting-houses/business.yaml'),
    );
    // Members are keyed by IDENTITY PATH — what `group add` writes.
    vi.spyOn(GroupApi, 'isMember').mockImplementation(
      async (memberKey: string, ref: string) =>
        (ref === TERMINUS_REF && memberKey === '/platform/agent/Avatar/odile') ||
        (ref === GOODKIN_COMMITTEE_REF && memberKey === '/platform/agent/Avatar/seated'),
    );
    const banker = makeAvatar('banker');
    const cityStaff = makeAvatar('odile');
    const seated = makeAvatar('seated');
    const authority = branch.getAppointingAuthority();
    // The committee is the GROUP the Registrar seats — its member holds
    // the authority over the branch.
    await expect(EmploymentApi.holdsAuthority(seated, authority)).resolves.toBe(true);
    // ⭐ Doctrine 2: a committee assignment is governance, a position is a
    // job. Running Goodkin (the chief executive) confers NO seat on the
    // committee — being hired never makes you an author of the bank.
    await expect(EmploymentApi.holdsAuthority(banker, authority)).resolves.toBe(false);
    await goodkin.appoint(banker as never, 'chief-executive');
    await expect(EmploymentApi.holdsAuthority(banker, authority)).resolves.toBe(false);
    // ⚠ THE assertion. The city owns the ground this counter stands on,
    // and that buys it nothing here — which is the whole reason the corpo
    // needed a branch of its own.
    await expect(EmploymentApi.holdsAuthority(cityStaff, authority)).resolves.toBe(false);
  });

  it('an organization-held extent whose authority is its own committee fails CLOSED, never loops', async () => {
    // The pre-bootstrap shape (the org held its own branch, and its
    // authority named the committee over it) asked the head question of
    // itself forever once the covering parcel was sparse. Only staff count.
    vi.spyOn(ParcelApi, 'ownerOf').mockImplementation(
      async (path: string): Promise<ParcelOwner | null> =>
        path.startsWith('/corpo/goodkin')
          ? { kind: 'organization', templatePath: ORG('goodkin') }
          : null,
    );
    const goodkin = stand(() => new OrganizationEntity(), ORG('goodkin'), readChart('goodkin'));
    const banker = makeAvatar('banker');
    const authority = goodkin.getAppointingAuthority();
    await expect(EmploymentApi.holdsAuthority(banker, authority)).resolves.toBe(false);
    await goodkin.appoint(banker as never, 'chief-executive');
    await expect(EmploymentApi.holdsAuthority(banker, authority)).resolves.toBe(true);
  });

  it('⭐ answers "who runs Veshko?" — empty now, a name once appointed', async () => {
    const veshko = stand(() => new OrganizationEntity(), ORG('veshko'), readChart('veshko'));
    expect(veshko.holdersOf('chief-executive')).toEqual([]);

    const boss = makeAvatar('boss');
    await veshko.appoint(boss as never, 'chief-executive');
    expect(veshko.holdersOf('chief-executive')).toEqual([
      '/platform/agent/Avatar/boss',
    ]);
  });

  it('⭐ walks the branch up to its parent company', async () => {
    stand(() => new OrganizationEntity(), ORG('goodkin'), readChart('goodkin'));
    const branch = stand(
      () => new BusinessEntity(),
      BRANCH,
      readSeed('world/terminus/city/counting-houses/business.yaml'),
    );
    expect(
      (await branch.organizationChain()).map((o) => o.getTemplatePath()),
    ).toEqual([ORG('goodkin')]);
  });
});
