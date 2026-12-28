/**
 * ⭐ Who may file news (the inbox build, D6; the P23/P29 fence): the five
 * checks of `SocialApi.notice`, each refusing. Driven through the DECORATED
 * Api, called as each caller by a frame that names it, which is what the
 * Api face reads (plan W0, proof 1: an Api face can name its caller).
 *
 *   1. a module calls: never an eval, a script, a controller, or nobody;
 *   2. a pack shipped the kind: a row somebody saved at a path they hold is
 *      no kind;
 *   3. the row names the caller, and under the row's own root; a mixin's
 *      host (a dm's sender) files only as itself;
 *   4. the reason is one of the row's words;
 *   5. the recipient is of the row's scope.
 */

import '../../../test-bootstrap';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parse as parseYaml } from 'yaml';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { SocialApi, type NoticeSpec } from '../social';
import { ExecutionContextApi } from '../execution-context';
import { ModuleApi } from '../module';
import { ParcelApi } from '../parcel';
import { PlayerApi } from '../player';
import { PersistableApi } from '../persistable';
import { SubscriptionApi } from '../subscription';
import { AccessApi } from '../access';
import { StuffApi } from '../stuff';
import { DocumentApi } from '../document';
import { User } from '../../lib/identity/User';
import { StoredDocument } from '../../lib/document/StoredDocument';
import { SecurityError } from '../../lib/security/errors';
import { CommandController } from '../../lib/command/CommandController';
import EvalScript from '../../platform/idea/EvalScript';
import { installKeptFake, type KeptFake } from '../../lib/document/__tests__/kept-fake';

const AVA = '/platform/agent/Avatar/ava';
const BO = '/platform/agent/Avatar/bo';
const ACCOUNT = 'user-ava';

/** The code that calls: a class the loader stamped with a module id. */
class Forums {}
class Court {}
class PackBrain {}
class Stranger {}
class Unstamped {}
class Typed extends CommandController {
  public override async execute(): Promise<void> {}
}
/** A body that composes the comms: its own class's module, the mixin's marker. */
class Comms {
  static _mixinName = 'CommsMixin';
  constructor(private readonly path: string) {}
  getIdentityPath(): string {
    return this.path;
  }
}
class Body extends Comms {}

interface Row {
  path: string;
  data: Record<string, unknown>;
  sourcePack?: string;
}
let rows: Row[];
let kept: KeptFake;

const platformRow = (name: string): Row => ({
  path: `/platform/news/${name}`,
  data: parseYaml(readFileSync(join(process.cwd(), `../content/platform/content/news/${name}.yaml`), 'utf8')) as Record<string, unknown>,
  sourcePack: 'platform',
});

/** Call as `caller`, by a frame that names it. */
function as(caller: unknown, who: string, spec: NoticeSpec): Promise<void> {
  return ExecutionContextApi.run(null, caller, 'act', undefined, async () => SocialApi.notice(who, spec));
}

const mention: NoticeSpec = {
  kind: '/platform/news/mentions',
  reason: 'notify-mentioned',
  facts: { who: 'Bo', where: '#floor' },
  from: BO,
};
const lapsed: NoticeSpec = { kind: '/platform/news/court', reason: 'court-notice-lapsed', facts: { case: 8 } };

const filed = (): string[] => [...kept.docs.keys()];

beforeEach(() => {
  vi.restoreAllMocks();
  ModuleApi._stampForTest(Forums, '/platform/idea/api/ForumsLogic#ForumsLogic');
  ModuleApi._stampForTest(Court, '/platform/idea/api/CourtLogic#CourtLogic');
  ModuleApi._stampForTest(PackBrain, '/trade/farming/behavior/tend#brain');
  ModuleApi._stampForTest(Stranger, '/trade/fishing/behavior/cast#brain');
  ModuleApi._stampForTest(Typed, '/platform/idea/cmd/social/speech/TypedController');
  ModuleApi._stampForTest(CommandController, '/lib/command/CommandController#CommandController');
  ModuleApi._stampForTest(EvalScript, '/platform/idea/EvalScript');
  ModuleApi._stampForTest(Body, '/platform/agent/PrimaryAvatar');
  kept = installKeptFake();
  rows = [platformRow('mentions'), platformRow('court')];
  // The store, as the shipped read asks it: a kind, a path, a pack's stamp.
  vi.spyOn(StoredDocument, 'find').mockImplementation((async (q: { kind?: string; path?: string; sourcePack?: unknown }) => {
    expect(q.kind).toBe('news');
    expect(q.sourcePack).toBeDefined();
    return rows
      .filter((r) => r.sourcePack !== undefined && r.path === q.path)
      .map((r) => ({ getPath: () => r.path, getKind: () => 'news', getData: () => r.data }));
  }) as never);
  vi.spyOn(DocumentApi.kinds(), 'byName').mockReturnValue(null);
  vi.spyOn(User, 'findById').mockResolvedValue({ compactCharacterId: () => 'ava' } as never);
  vi.spyOn(PlayerApi, 'isAvatarIdentityPath').mockImplementation((p) => typeof p === 'string' && p.startsWith('/platform/agent/Avatar/'));
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(undefined);
  vi.spyOn(PlayerApi, 'avatarsOfUser').mockReturnValue([]);
  vi.spyOn(ParcelApi, 'homePathFor').mockImplementation((p) => `/home/${String(p).slice(String(p).lastIndexOf('/') + 1)}`);
  vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
  vi.spyOn(PersistableApi, 'storedField').mockResolvedValue(undefined);
  vi.spyOn(SubscriptionApi, 'poke').mockImplementation(() => undefined);
  vi.spyOn(AccessApi, 'readersOf').mockResolvedValue({ mode: 'public' } as Awaited<ReturnType<typeof AccessApi.readersOf>>);
});

describe('⭐ who may file news (D6)', () => {
  it('the code its row names files it — a module by its own id, a character’s and an account’s', async () => {
    await as(new Forums(), AVA, mention);
    await as(new Court(), ACCOUNT, lapsed);
    expect(filed()).toEqual(['/home/ava/inbox/1', '/home/ava/inbox/2']);
  });

  it('1 · a caller that is no module is refused: nobody, unstamped code, an eval, a controller', async () => {
    // A row that names them all, so only the first check can refuse.
    rows.push({
      path: '/platform/news/open',
      data: {
        name: 'open', scope: 'character', default: 'line', atArrival: 'line', words: ['notify-mentioned'],
        producers: ['/platform/idea/EvalScript', '/platform/idea/cmd/social/speech/TypedController'],
      },
      sourcePack: 'platform',
    });
    const spec = { ...mention, kind: '/platform/news/open' };
    for (const caller of [null, new Unstamped(), Object.create(EvalScript.prototype), Object.create(Typed.prototype)]) {
      await expect(as(caller, AVA, spec)).rejects.toThrow(/^Policy .* denied SocialApi.notice/);
    }
    expect(filed()).toEqual([]);
  });

  it('2 · a kind no pack shipped is refused, though its row names its caller', async () => {
    rows.push({
      path: '/home/bo/news/forged',
      data: { ...platformRow('mentions').data, producers: ['/home/bo/x#Forger'] },
    });
    class Forger {}
    ModuleApi._stampForTest(Forger, '/home/bo/x#Forger');
    await expect(as(new Forger(), AVA, { ...mention, kind: '/home/bo/news/forged' })).rejects.toThrow(/no pack ships/);
    await expect(as(new Forums(), AVA, { ...mention, kind: '/platform/news/nothing' })).rejects.toThrow(/no pack ships/);
    expect(filed()).toEqual([]);
  });

  it('3 · a module the row does not name is refused', async () => {
    await expect(as(new Court(), AVA, mention)).rejects.toThrow(/does not name its caller/);
    await expect(as(new Stranger(), AVA, mention)).rejects.toThrow(/does not name its caller/);
    expect(filed()).toEqual([]);
  });

  it('3 · a pack’s row files from its own code, and never from somebody else’s it names', async () => {
    const data = { ...platformRow('mentions').data, producers: ['/trade/farming/behavior/tend#brain', '/trade/fishing/behavior/cast#brain', '/platform/idea/api/ForumsLogic#ForumsLogic'] };
    rows.push({ path: '/trade/farming/news/crop', data, sourcePack: 'trade-farming' });
    const spec = { ...mention, kind: '/trade/farming/news/crop' };
    await as(new PackBrain(), AVA, spec);
    expect(filed()).toHaveLength(1);
    await expect(as(new Stranger(), AVA, spec)).rejects.toThrow(/under its own root/);
    await expect(as(new Forums(), AVA, spec)).rejects.toThrow(/under its own root/);
    expect(filed()).toHaveLength(1);
  });

  it('3 · a producer written as a glob is a broken row, not an open door', async () => {
    rows.push({ path: '/trade/farming/news/wide', data: { ...platformRow('mentions').data, producers: ['/trade/farming/**'] }, sourcePack: 'trade-farming' });
    await expect(as(new PackBrain(), AVA, { ...mention, kind: '/trade/farming/news/wide' })).rejects.toThrow(/not a module's own id/);
    expect(filed()).toEqual([]);
  });

  it('3 · a dm’s sender files a mention of their own, and never in somebody else’s name', async () => {
    await as(new Body(BO), AVA, mention);
    expect(filed()).toHaveLength(1);
    await expect(as(new Body('/platform/agent/Avatar/cal'), AVA, mention)).rejects.toThrow(/does not name its caller/);
    const { from: _from, ...unsigned } = mention;
    await expect(as(new Body(BO), AVA, unsigned)).rejects.toThrow(/does not name its caller/);
    expect(filed()).toHaveLength(1);
  });

  it('4 · a reason outside the row’s words is refused', async () => {
    await expect(as(new Forums(), AVA, { ...mention, reason: 'floor-notice-law' })).rejects.toThrow(/not one of the words/);
    expect(filed()).toEqual([]);
  });

  it('5 · a recipient of the wrong scope is refused', async () => {
    await expect(as(new Forums(), ACCOUNT, mention)).rejects.toThrow(/is the character's/);
    await expect(as(new Court(), AVA, lapsed)).rejects.toThrow(/is the account's/);
    await expect(as(new Court(), '', lapsed)).rejects.toThrow(SecurityError);
    expect(filed()).toEqual([]);
  });

  it('a fact that is a live thing is a defect, never stored', async () => {
    await expect(as(new Forums(), AVA, { ...mention, facts: { who: {} as never, where: '#floor' } })).rejects.toThrow(TypeError);
    expect(filed()).toEqual([]);
  });
});
