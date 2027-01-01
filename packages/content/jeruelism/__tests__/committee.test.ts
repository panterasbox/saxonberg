/**
 * ⭐⭐ Who may touch the faith, over the pack's own claims: a committee nobody is on
 * as shipped, whose first member the pack's own team adds, and which no change of
 * Prime Minister touches; and a scribe who writes the book and not who heads the faith.
 *
 * The groups, the access rules and the organization are the real ones; title is the
 * manifest's, read here as the registry reads it (the longest extent that covers).
 */
import '@saxonberg/server/test-bootstrap';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import YAML from 'yaml';
import { rowFile } from '@saxonberg/server/pack-roots';
import OrganizationRow from '@saxonberg/server/mud/platform/idea/Organization';
import AccessRegistry from '@saxonberg/server/mud/platform/idea/registry/AccessRegistry';
import GroupRegistry from '@saxonberg/server/mud/platform/idea/registry/GroupRegistry';
import Avatar from '@saxonberg/server/mud/platform/agent/PrimaryAvatar';
import { AccessApi } from '@saxonberg/server/mud/api/access';
import { CompactApi } from '@saxonberg/server/mud/api/compact';
import { EmploymentApi } from '@saxonberg/server/mud/api/employment';
import { ExecutionContextApi } from '@saxonberg/server/mud/api/execution-context';
import { GroupApi } from '@saxonberg/server/mud/api/group';
import { ParcelApi } from '@saxonberg/server/mud/api/parcel';
import { PlayerApi } from '@saxonberg/server/mud/api/player';
import { StuffApi } from '@saxonberg/server/mud/api/stuff';
import { Authority } from '@saxonberg/server/mud/lib/employment/Authority';
import { asModule, makeStuffAtPath } from '@saxonberg/server/mud/lib/security/__tests__/test-setup';
import { installKeptFake } from '@saxonberg/server/mud/lib/document/__tests__/kept-fake';

const yaml = (file: string): Record<string, unknown> => YAML.parse(readFileSync(file, 'utf8')) as Record<string, unknown>;
type Holder = { office?: string; group?: string; organization?: string };
const { requires } = yaml(join(__dirname, '..', 'pack.yaml')) as {
  requires: { groups: Array<{ path: string; holder?: Holder; members?: unknown }>; title: Array<{ extent: string; holder: Holder }> };
};
const row = yaml(rowFile('/religion/jeruelism')).data as Record<string, unknown>;

const FAITH = '/religion/jeruelism';
const COMMITTEE = `${FAITH}/groups/committee`;
/** The pack's team; the installer gives its roll to the Prime Minister's office, as every pack's. */
const TEAM = '/world/lounge/groups/lounge';
const BOOK = `${FAITH}/texts/jeruel`;
const group = requires.groups.find((g) => g.path === COMMITTEE)!;
let claims: Array<{ extent: string; holder: Holder }> = [];

/** Who holds title over `path`: the longest claim that covers it. */
const holderOf = (path: string): unknown => {
  const at = claims.filter((c) => path === c.extent || path.startsWith(`${c.extent}/`)).sort((a, b) => b.extent.length - a.extent.length)[0];
  if (at === undefined) return null;
  const { office, group: held, organization } = at.holder;
  return office !== undefined ? { kind: 'office', office } : held !== undefined ? { kind: 'group', path: held } : { kind: 'organization', templatePath: organization };
};

let acting: Avatar | null;
/** Who is Prime Minister now. */
let minister: Avatar | null;
let org: OrganizationRow;

function person(id: string): Avatar {
  const a = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${id}`);
  a.setPlayerId(id);
  PlayerApi.registerAvatar(a);
  return a;
}
const add = async (by: Avatar, who: Avatar, to = COMMITTEE): Promise<boolean> => {
  acting = by;
  return (await GroupApi.add(to, who as never)).ok;
};
/** As it is done after a fresh install: the Prime Minister joins the pack's team, and adds the first member. */
const found = async (first: Avatar): Promise<void> => {
  minister = person('pm-1');
  expect(await add(minister, minister, TEAM)).toBe(true);
  expect(await add(minister, first)).toBe(true);
};
const writes = (who: Avatar, path: string): Promise<boolean> => AccessApi.canAtPath(who as never, 'write-document', path);
const heads = (who: Avatar): Promise<boolean> => EmploymentApi.holdsAuthority(who as never, org.getAppointingAuthority());

beforeEach(async () => {
  claims = [...requires.title, { extent: group.path, holder: group.holder! }, { extent: TEAM, holder: { office: 'prime-minister' } }];
  StuffApi.clearAll();
  AccessApi._resetRegistryRefForReload();
  installKeptFake();
  acting = null;
  minister = null;
  vi.spyOn(ExecutionContextApi, 'getActor').mockImplementation(() => acting as never);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation((s: unknown) => s instanceof Avatar);
  vi.spyOn(PlayerApi, 'storedNameOf').mockImplementation(async (id: string) => id);
  vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (who, office) => office === 'prime-minister' && who === (minister as never));
  vi.spyOn(ParcelApi, 'ownerOf').mockImplementation(async (path: string) => holderOf(path) as never);
  await makeStuffAtPath(() => new GroupRegistry(), '/platform/idea/registry/GroupRegistry').onCreate();
  await makeStuffAtPath(() => new AccessRegistry(), '/platform/idea/registry/AccessRegistry').onCreate();
  for (const path of [TEAM, COMMITTEE]) await asModule('/platform/idea/api/PackLogic#PackLogic', () => GroupApi.ensureGroup(path, {}));
  org = makeStuffAtPath(() => new OrganizationRow(), FAITH);
  org.appointingAuthority = Authority.fromData(row.appointingAuthority);
  org.positions = row.positions as never;
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  PlayerApi.clearAll();
  AccessApi._resetRegistryRefForReload();
});

describe('⭐⭐ the committee that heads the faith', () => {
  it('ships naming nobody', () => {
    expect(row.appointingAuthority).toEqual({ kind: 'committee', parcel: FAITH });
    expect(holderOf(FAITH)).toEqual({ kind: 'group', path: COMMITTEE });
    expect(group).not.toHaveProperty('members');
  });

  it('⛔ empty, it admits nobody: no stranger, and no Prime Minister', async () => {
    const stranger = person('stranger-1');
    minister = person('pm-1');
    for (const who of [stranger, minister]) {
      expect(await heads(who)).toBe(false);
      for (const path of [FAITH, BOOK]) expect(await writes(who, path), path).toBe(false);
    }
    expect(await add(stranger, stranger)).toBe(false);
  });

  it('⭐ the first member is added in the game, and a change of Prime Minister takes nobody off nor the pen away', async () => {
    const [kay, next] = [person('kay-1'), person('pm-2')];
    await found(kay);
    for (const pm of [minister, next, null]) {
      minister = pm;
      expect(await heads(kay)).toBe(true);
      for (const path of [BOOK, FAITH]) expect(await writes(kay, path)).toBe(true);
      if (pm !== null) expect([await heads(pm), await writes(pm, BOOK), await writes(pm, FAITH)]).toEqual([false, false, false]);
    }
  });

  it('⚠ until the roll is its own, a member adds nobody, and a Prime Minister who joins the team still may', async () => {
    const [kay, ben, next] = [person('kay-1'), person('ben-1'), person('pm-2')];
    await found(kay);
    minister = next;
    expect([await add(kay, ben), await add(next, ben)]).toEqual([false, false]);
    expect([await add(next, next, TEAM), await add(next, ben)]).toEqual([true, true]);
  });

  it('⭐ given its own roll, the committee adds its members, and no Prime Minister can', async () => {
    const [kay, ben] = [person('kay-1'), person('ben-1')];
    await found(kay);
    // The manifest's `holder:` for the roll, changed from the team to the committee.
    claims.find((c) => c.extent === COMMITTEE)!.holder = { group: COMMITTEE };
    expect([await add(minister!, ben), await add(kay, ben)]).toEqual([false, true]);
  });

  it('⭐ a scribe writes the book, and not who heads the faith, nor the roll', async () => {
    const [kay, scribe] = [person('kay-1'), person('scribe-1')];
    await found(kay);
    expect(await writes(scribe, BOOK)).toBe(false);
    org.rosterSlots = [{ positionKey: 'scribe', assignee: scribe.getIdentityPath()!, schedule: [] }];
    expect(await writes(scribe, `${BOOK}/the-kings/1`)).toBe(true);
    for (const path of [FAITH, `${FAITH}/thing/jeruel`, COMMITTEE]) expect(await writes(scribe, path), path).toBe(false);
    expect(await heads(scribe)).toBe(false);
    expect(await add(scribe, scribe)).toBe(false);
  });
});
