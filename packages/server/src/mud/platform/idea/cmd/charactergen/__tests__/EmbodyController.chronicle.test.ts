/**
 * EmbodyController → chronicle seeding. Drives `commit` UNMOCKED (same
 * orchestration as EmbodyController.commit.test.ts) but with the
 * persistence layer connected to an in-memory store, asserting that a
 * freshly embodied character ends up with a founding `deed` and NO
 * prologue claims — char-gen no longer picks who you were (the
 * aspiration roster was removed; origins are the lineage slate's).
 *
 * `avatar.enter` is stubbed here, so the first-arrival deed (minted
 * inside `enter`) does NOT fire — only the commit-level seedClaims +
 * founding deed do, which is exactly what this test isolates.
 */

import "../../../../../../test-bootstrap";
import { spySaveMany } from '../../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import EmbodyController from '../EmbodyController';
import { CultureApi } from '../../../../../api/culture';
import EmbodyConfirmController from '../EmbodyConfirmController';
import Login from '../../../Login';
import Interactive from '../../../Interactive';
import Avatar from '../../../../../lib/character/Avatar';
import PrimaryAvatar from '../../../../../platform/agent/PrimaryAvatar';
import { PersonaMixin } from '../../../../../lib/character/Persona';

/**
 * A Persona-composed stand-in for the cloned avatar: the real chronicle
 * face over the in-memory PM; commit's other touches are inert no-ops.
 * The commit path grants the onboarding coin to non-guests; the
 * AppApi.setting mock returns a non-numeric stipend, so no mint fires.
 */
class StubAvatar extends PersonaMixin(Idea) {
  setSex(_s: string): void {}
  async wearGarments(_paths: readonly string[]): Promise<void> {}
  async receiveStartingKit(_kit: readonly unknown[]): Promise<void> {}
  async enter(): Promise<void> {}
  async seedSpeciesTemperament(): Promise<void> {}
  getIsGuest(): boolean {
    return false;
  }
}
import Species from '../../../../../lib/species/Species';
import Person from '../../../species/Person';
import { Idea } from '../../../../../lib/stuff/Idea';
import { StuffApi } from '../../../../../api/stuff';
import { AppApi } from '../../../../../api/app';
import { TemplateApi } from '../../../../../api/template';
import { Template } from '../../../../../lib/stuff/Template';
import { ContainmentApi } from '../../../../../api/containment';
import { MessageApi } from '../../../../../api/message';
import { WorldClockApi } from '../../../../../api/worldclock';
import { PersistenceManager } from '../../../../../../backend/PersistenceManager';
import { makeStuff, makeStuffAtPath } from '../../../../../lib/security/__tests__/test-setup';
import type { CommandContext, CommandModel } from '../../../../../api/command';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { readFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';

const TERMINUS_ROW = join(
  dirname(fileURLToPath(import.meta.url)),
  '../../../../../../../../content/cultures/documents/terminus/cultures/terminus.culture.yaml',
);

const SAPIENS =
  '/nature/idea/species/animalia/chordata/mammalia/primates/hominidae/homo/sapiens';

describe('EmbodyController.commit → chronicle seeding', () => {
  let login: Login;
  let ctrl: EmbodyConfirmController;
  let ctx: CommandContext;
  let user: { _id: string; playerIds: string[]; save: ReturnType<typeof vi.fn> };
  let avatarPath: string;
  let store: Map<string, Record<string, unknown>>;
  let idCounter: number;

  beforeEach(() => {
    vi.restoreAllMocks();
    EmbodyController.resetConfigCache();
    // The upbringing's culture — the SHIPPED Terminus row (its name is the
    // line) — and a synthetic bank for it, as the store would serve them.
    const culturePath = EmbodyController.loadConfig().upbringing!.culture;
    const terminus = parseYaml(readFileSync(TERMINUS_ROW, 'utf8')) as Record<string, unknown>;
    CultureApi.cultures().remember(
      culturePath,
      CultureApi.cultures().parse({ ...terminus, naming: { bank: '/test/name-banks/testville' } }, culturePath),
    );
    CultureApi.languages().remember(
      '/platform/languages/trade',
      CultureApi.languages().parse({ name: 'the trade tongue', handle: 'trade', common: true }, '/platform/languages/trade'),
    );
    CultureApi.nameBanks().remember(
      '/test/name-banks/testville',
      CultureApi.nameBanks().parse({ culture: culturePath, given: { common: ['Ada'] }, surname: { common: ['Reed'] } }, '/test/name-banks/testville'),
    );

    // In-memory PM store so chronicle mints actually persist.
    store = new Map();
    idCounter = 0;
    const pm = PersistenceManager.get();
    vi.spyOn(pm, 'isConnected').mockReturnValue(true);
    vi.spyOn(pm, 'find').mockImplementation(
      async (_col: string, query: Record<string, unknown>) =>
        [...store.values()].filter((d) =>
          Object.entries(query).every(([k, v]) => d[k] === v)
        ) as never
    );
    vi.spyOn(pm, 'save').mockImplementation(
      async (_col: string, doc: Record<string, unknown>) => {
        const id = (doc._id as string | undefined) ?? `id-${idCounter++}`;
        store.set(id, { ...doc, _id: id });
        return id;
      }
    );
    spySaveMany(pm);
    WorldClockApi._setNowProviderForTesting(() => 1000);

    vi.spyOn(AppApi, 'setting').mockReturnValue('/world/lounge/idea/warren');

    user = { _id: 'u1', playerIds: [], save: vi.fn().mockResolvedValue(undefined) };
    const interactive = makeStuff(
      () => new Interactive('s', 'sess', user as never)
    );
    login = makeStuff(() => new Login(interactive));
    login.setCharacterDraft({
      speciesKey: 'human',
      speciesPath: SAPIENS,
      speciesCommonName: 'human',
      sex: 'female',
      name: 'Bobalu',
      surname: 'Smallberries',
      pronouns: 'she',
    });
    ctrl = makeStuff(() => new EmbodyConfirmController());

    const species = makeStuff(() => new Person());
    species.setSexDeterminationSystem('dioecious');
    species.setCommonNames(['human']);
    species.setLongDescription('an ordinary-looking person');
    vi.spyOn(StuffApi, 'singleton').mockImplementation(async (p: string) =>
      p === SAPIENS ? (species as never) : (undefined as never)
    );
    vi.spyOn(species, 'getBodyPlanPath').mockReturnValue(null as never);

    vi.spyOn(Template, 'findByPath').mockResolvedValue({
      path: PrimaryAvatar.ROW_TEMPLATE_PATH,
      class: '/platform/agent/PrimaryAvatar',
      data: { startLocation: '/world/lounge/idea/warren' },
    } as never);
    vi.spyOn(TemplateApi, 'saveTemplate').mockImplementation(
      async (path: string) => path
    );

    // The cloned avatar — a REAL Persona-composed stub (the chronicle
    // owner face lives ON the mixin since the OO sweep), path-stamped
    // so the durable owner key resolves; enter is a no-op (so the
    // first-arrival deed does not fire from here).
    avatarPath = '';
    // ⚠ Matches the ROW, not the identity namespace. This read
    // `startsWith('/platform/agent/Avatar/')` until 2026-10-01, which
    // caught the row AND every identity because the row was parked
    // inside the identity namespace as `.../Avatar/seed`. The row lives
    // at `/platform/agent/PrimaryAvatar` now, so the two are finally
    // distinguishable.
    vi.spyOn(StuffApi, 'clone').mockImplementation(async (path: string) => {
      if (path === PrimaryAvatar.ROW_TEMPLATE_PATH) {
        avatarPath = path;
        return makeStuffAtPath(() => new StubAvatar(), path) as never;
      }
      return makeStuff(() => new Idea()) as never;
    });
    vi.spyOn(ContainmentApi, 'move').mockReturnValue(undefined as never);
    
    vi.spyOn(interactive, 'transferTo').mockReturnValue(undefined as never);
    vi.spyOn(StuffApi, 'destruct').mockReturnValue(undefined as never);
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = () => b;
      b.payload = () => b;
      b.send = () => {};
      return b as never;
    });

    ctx = {
      commandGiver: login as never,
      interactive,
      note: vi.fn(),
    } as unknown as CommandContext;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    WorldClockApi._resetForTesting();
    StuffApi.clearAll();
  });

  it('a freshly embodied character has one founding deed and no claims', async () => {
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute(
      { rest: 'confirm' } as CommandModel & { rest?: string },
      ctx
    ));

    const mine = [...store.values()].filter((d) => d.owner === avatarPath);
    const claims = mine.filter((d) => d.kind === 'claim');
    const deeds = mine.filter((d) => d.kind === 'deed');

    expect(claims).toHaveLength(0);
    expect(deeds.length).toBeGreaterThanOrEqual(1);

    // The founding deed is tagged and ProseApi-rendered with the name.
    const founding = deeds.find((d) =>
      (d.tags as string[] | undefined)?.includes('embody')
    );
    expect(founding).toBeDefined();
    expect(String(founding!.text)).toBe('Embodied as Bobalu.');
  });

  it('⭐ a new player is raised in Terminus: one deed, dated first, the place recorded (culture-language D3)', async () => {
    const confirm = () =>
      TestHarnessApi.actAs(ctx.commandGiver, () =>
        ctrl.execute({ rest: 'confirm' } as CommandModel & { rest?: string }, ctx),
      );
    await confirm();
    const deeds = [...store.values()].filter((d) => d.owner === avatarPath && d.kind === 'deed');
    const raised = deeds.filter((d) => d.key === 'upbringing');
    expect(raised).toHaveLength(1);
    expect(raised[0]).toMatchObject({
      text: 'Raised in Terminus.',
      where: '/address/terminus',
      when: 0,
      tags: ['upbringing', 'culture:/culture/terminus/cultures/terminus'],
    });
    // Dated before every other deed, so the chronicle lists it first.
    expect(Math.min(...deeds.map((d) => Number(d.when)))).toBe(0);
  });
});
