/**
 * ⭐⭐ **The cold-box walk (AC 27).** One test, the whole chain, on the
 * database a fresh deploy actually has:
 *
 *   founder logs in            → holds the Prime Minister's seat (the
 *                                deploy credential's one rule)
 *   is seated on the committee → a real group row (wizard-axis D18: the
 *                                founder sits on NO committee by default —
 *                                the Art. XI pool-of-one backstop was a
 *                                misreading of the jury rule, and is gone)
 *   appoints THEMSELVES        → isCommitteeMember passes as a member
 *                              → the appointment verb fills the position
 *   publishes                  → requiresPublisher admits (holds it now)
 *                              → mayPublishAs admits
 *                              → the release lands in the tree, owned by
 *                                the publisher, realm derived, public
 *   an anonymous browser reads → the front-page filter passes
 *
 * ⚠ **The `core` group is EMPTY, and that is the whole point.**
 * `seedCoreGroup()` creates it empty; `WIZARD_PLAYER_IDS` seeds `wizards`,
 * not `core`; the only path that adds anyone is a dev/test provisioning
 * helper. So **nobody is an author on a fresh box, the founder included**,
 * and the two things that made this chain work — the committee appointing
 * authority and the `requiresPublisher` swap — are both invisible to any
 * test that stubs an author or a group membership.
 *
 * This suite therefore stubs `GroupApi.isMember` to **false for everyone**
 * but the one seat AC 27 writes — the founder on the committee over
 * `/compact` — so the only thing that can carry the founder through is a
 * seat, never a credential.
 *
 * Both breaks this build fixed were invisible to tests that passed in
 * isolation. That is what this file exists for.
 *
 * AC 28 is the negative: the same walk for somebody who is not the
 * founder, sits on no committee, holds no office and holds no position —
 * refused at the appointment step, and nothing downstream of it runs.
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express, { type Express } from 'express';
import request from 'supertest';
import HouseAppointController from '../../platform/idea/cmd/banking/house/HouseAppointController';
import mustHoldAppointingAuthority from '../../lib/command/validators/mustHoldAppointingAuthority';
import requiresPublisher from '../../lib/command/validators/requiresPublisher';
import OrganizationEntity from '../../platform/idea/Organization';
import PressBoard from '../../platform/idea/PressBoard';
import OfficeRegistry from '../../platform/idea/registry/OfficeRegistry';
import Avatar from '../../platform/agent/PrimaryAvatar';
import Place from '../../lib/stuff/Place';
import { PressRoutes } from '../../../backend/PressRoutes';
import { PressApi } from '../press';
import { AppApi } from '../app';
import { AccessApi } from '../access';
import { GroupApi } from '../group';
import { ParcelApi } from '../parcel';
import { CompactApi } from '../compact';
import { StuffApi } from '../stuff';
import { ShadowApi } from '../shadow';
import { EmploymentApi } from '../employment';
import { ExecutionContextApi } from '../execution-context';
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
} from '../command';
import { CommandDefinition } from '../../lib/command/CommandDefinition';
import { AppSettingKeys } from '../../lib/config/AppSettings';
import { Document } from '../../lib/persistence/Document';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from '../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../lib/stuff/Stuff';
import type { ParcelOwner } from '../../lib/parcel/ParcelRecord';
import { TestHarnessApi } from '../test-harness';
import { installKeptFake } from '../../lib/document/__tests__/kept-fake';

/* ── the box ─────────────────────────────────────────────────────── */

const PRESS = '/compact/executive/organization/press';
const PRESS_FEED = '/compact/executive/organization/press/feed';
const DIRECTOR = 'communications-director';
const CORE_GROUP = '/test/groups/compact-holders';
const FOUNDER_EMAIL = 'founder@example.com';

interface Doc extends Record<string, unknown> {
  _id?: string;
}

let store: Map<string, Doc[]>;
let idCounter = 0;

function col(collection: string): Doc[] {
  let arr = store.get(collection);
  if (!arr) {
    arr = [];
    store.set(collection, arr);
  }
  return arr;
}

function seedDoc(collection: string, doc: Doc): string {
  const id = doc._id ?? String(++idCounter);
  col(collection).push({ ...doc, _id: id });
  return id;
}

function installStore(): void {
  store = new Map();
  idCounter = 0;
  const save = vi.fn(async (collection: string, doc: Doc) => {
    const arr = col(collection);
    if (doc._id) {
      const idx = arr.findIndex((d) => d._id === doc._id);
      if (idx >= 0) arr[idx] = { ...doc };
      else arr.push({ ...doc });
      return doc._id;
    }
    const id = String(++idCounter);
    arr.push({ ...doc, _id: id });
    return id;
  });
  const findById = vi.fn(
    async (collection: string, id: string) =>
      col(collection).find((d) => d._id === id) ?? null,
  );
  const del = vi.fn(async (collection: string, id: string) => {
    const arr = col(collection);
    const idx = arr.findIndex((d) => d._id === id);
    if (idx >= 0) arr.splice(idx, 1);
  });
  const find = vi.fn(
    async (collection: string, query: Record<string, unknown>) => {
      const arr = col(collection);
      if (typeof query.playerIds === 'string') {
        return arr.filter(
          (d) =>
            Array.isArray(d.playerIds) &&
            (d.playerIds as string[]).includes(query.playerIds as string),
        );
      }
      const keys = Object.keys(query);
      if (keys.length === 0) return arr.slice();
      // An array field holds a scalar query's value as Mongo matches it
      // (a link's `emails`).
      return arr.filter((d) =>
        keys.every((k) => (Array.isArray(d[k]) && !Array.isArray(query[k]) ? (d[k] as unknown[]).includes(query[k]) : d[k] === query[k])),
      );
    },
  );
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    save,
    find,
    findById,
    delete: del,
    isConnected: () => true,
  }) as unknown as PersistenceManager);
  Document.setMarshallerResolver(
    () => undefined,
    async () => undefined,
  );
}

/**
 * ⚠ An EMPTY group holds title over `/compact`. `isMember` is false for
 * everybody, always — a cold box's honest shape.
 */
function installEmptyCoreTitle(): void {
  vi.spyOn(ParcelApi, 'ownerOf').mockImplementation(
    async (): Promise<ParcelOwner> => ({
      kind: 'group',
      path: CORE_GROUP,
    }),
  );
  vi.spyOn(ParcelApi, 'coveringParcelOf').mockResolvedValue(null);
  vi.spyOn(GroupApi, 'isMember').mockResolvedValue(false);
}

/** The Compact press office, exactly as its seed ships it: UNFILLED. */
function installPressOffice(): OrganizationEntity {
  const org = makeStuffAtPath(() => new OrganizationEntity(), PRESS);
  org.appointingAuthority = { kind: 'committee', parcel: '/compact' };
  org.name = 'the Compact';
  org.realm = 'ooc';
  org.visibility = 'public';
  org.feedPath = PRESS_FEED;
  org.positions = [
    { key: DIRECTOR, label: 'speaking for the Compact', wageRate: 0 },
  ];
  org.rosterSlots = [];
  org.publishingPositions = [DIRECTOR];
  return org;
}

function makeAvatar(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  return av;
}

function seedGoogleUser(playerId: string, email: string): void {
  const uid = seedDoc('users', { playerIds: [playerId] });
  seedDoc('account_links', {
    userId: uid,
    provider: 'google',
    externalId: `g-${playerId}`,
    handle: email,
    emails: [email],
    purposes: ['login'],
  });
}

function contextFor(giver: Stuff, verb: string): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: makeStuff(() => new Place()) as never,
    commandText: verb,
    executionId: 'test',
    commandId: 'test',
    verb,
    command: CommandDefinition.fromYaml(
      `verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`,
      '<test>',
    ),
  });
}

/** The `appoint` verb's field gate, exactly as the dispatcher runs it. */
async function appointmentGate(
  giver: Stuff,
  organization: string,
): Promise<string | undefined> {
  const ctx = contextFor(giver, 'appoint');
  const allowed = await mustHoldAppointingAuthority.preload!(
    organization,
    'organization',
    ctx,
  );
  return mustHoldAppointingAuthority(organization, 'organization', ctx, allowed);
}

/** The `press` verb's affordance gate, exactly as the dispatcher runs it. */
async function pressGate(giver: Stuff): Promise<string | undefined> {
  const ctx = contextFor(giver, 'press');
  const allowed = await requiresPublisher.preload!(ctx);
  return requiresPublisher(ctx, allowed);
}

async function runAppoint(
  giver: Stuff,
  model: CommandModel,
): Promise<CommandContext> {
  const ctx = contextFor(giver, 'appoint');
  await withRootContext(null, 'cold-box', () => {
    ExecutionContextApi.tagActingAuthor(giver);
    return TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new HouseAppointController()).execute(
      model as never,
      ctx,
    ));
  });
  return ctx;
}

function pressApp(): Express {
  const app = express();
  PressRoutes.setup(app);
  return app;
}

/* ── the walk ────────────────────────────────────────────────────── */

describe('⭐⭐ the cold-box walk', () => {
  let prevGoogle: string | undefined;

  beforeEach(async () => {
    // A direct appointment files a hire (paths D7): kept in memory, its readers recorded.
    installKeptFake();
    prevGoogle = process.env.FOUNDER_GOOGLE_EMAIL;
    process.env.FOUNDER_GOOGLE_EMAIL = FOUNDER_EMAIL;
    installStore();
    StuffApi.clearAll();
    ShadowApi._clearAllForTesting();
    CompactApi._resetOfficeRegistryRefForReload();
    installEmptyCoreTitle();
    vi.spyOn(AppApi, 'setting').mockImplementation((key: string) =>
      key === AppSettingKeys.pressFrontPage ? PRESS : '',
    );
    void makeStuffAtPath(() => new PressBoard(), '/platform/idea/PressBoard');
    const reg = makeStuffAtPath(() => new OfficeRegistry(), '/platform/idea/registry/OfficeRegistry');
    await reg.onCreate();
    CompactApi._resetOfficeRegistryRefForReload();
  });

  afterEach(() => {
    if (prevGoogle === undefined) delete process.env.FOUNDER_GOOGLE_EMAIL;
    else process.env.FOUNDER_GOOGLE_EMAIL = prevGoogle;
    vi.restoreAllMocks();
    CompactApi._resetOfficeRegistryRefForReload();
    StuffApi.clearAll();
  });

  it('AC 27 — founder appoints themselves, publishes, and a stranger reads it', async () => {
    seedGoogleUser('founder', FOUNDER_EMAIL);
    const founder = makeAvatar('founder');
    const org = installPressOffice();

    // ── The box really is cold ────────────────────────────────────
    await expect(CompactApi.holdsOffice(founder, 'prime-minister')).resolves.toBe(true);
    await expect(GroupApi.isMember('founder', CORE_GROUP)).resolves.toBe(
      false,
    );
    // Nobody holds the position, so nobody can publish yet — which is the
    // designed empty state, not a fault.
    expect(org.holdersOf(DIRECTOR)).toEqual([]);
    expect(org.allowsPublishingBy(founder)).toBe(false);
    await expect(pressGate(founder)).resolves.toMatch(
      /no publishing position/,
    );

    // ── The founder is seated on the committee — a group row, exactly
    //    as a content author is seated. The founder default seats
    //    OFFICES, never a committee (wizard-axis D18). ───────────────
    await expect(appointmentGate(founder, PRESS)).resolves.toMatch(/.+/);
    const seat = founder.getIdentityPath();
    vi.spyOn(GroupApi, 'isMember').mockImplementation(async (key: string) => key === seat);
    await expect(appointmentGate(founder, PRESS)).resolves.toBeUndefined();
    const ctx = await runAppoint(founder, {
      target: { stuff: founder },
      position: DIRECTOR,
      organization: PRESS,
    } as unknown as CommandModel);
    expect(ctx.getNotes().some((n) => n.kind === 'controller-rejected')).toBe(
      false,
    );
    expect(org.holdersOf(DIRECTOR)).toEqual([
      '/platform/agent/Avatar/founder',
    ]);

    // ── Publishing: earned by holding the position, not by being the
    //    authority ───────────────────────────────────────────────────
    await expect(pressGate(founder)).resolves.toBeUndefined();
    expect(org.allowsPublishingBy(founder)).toBe(true);

    const release = await withRootContext(null, 'cold-box', () => {
      ExecutionContextApi.tagActingAuthor(founder);
      return PressApi.publish({
        publisher: PRESS,
        headline: 'Saxonberg is open',
        body: 'Come in.',
      });
    });
    expect(release.getOwner()).toBe(PRESS);
    expect(release.getRealm()).toBe('ooc'); // derived from the publisher
    expect(release.getVisibility()).toBe('public');

    // ── And a browser that has never authenticated reads it ─────────
    const res = await request(pressApp()).get('/api/press/releases');
    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].headline).toBe('Saxonberg is open');
    expect(res.body[0].publisherLabel).toBe('the Compact');
    expect(res.body[0].author).toBeUndefined();
  });

  it('AC 28 — a non-founder with no committee, office or position is refused at the APPOINTMENT step', async () => {
    seedGoogleUser('founder', FOUNDER_EMAIL);
    seedGoogleUser('nobody', 'nobody@example.com');
    const stranger = makeAvatar('nobody');
    const org = installPressOffice();

    await expect(CompactApi.holdsOffice(stranger, 'prime-minister')).resolves.toBe(false);
    await expect(appointmentGate(stranger, PRESS)).resolves.toMatch(
      /authority/,
    );

    // Nothing downstream of the refusal happened: no position filled, no
    // publishing right, no release, nothing on the front page.
    expect(org.holdersOf(DIRECTOR)).toEqual([]);
    expect(org.allowsPublishingBy(stranger)).toBe(false);
    await expect(pressGate(stranger)).resolves.toMatch(
      /no publishing position/,
    );
    await expect(
      withRootContext(null, 'cold-box', () => {
        ExecutionContextApi.tagActingAuthor(stranger);
        return PressApi.publish({ publisher: PRESS, headline: 'let me in' });
      }),
    ).rejects.toThrow(/no publishing position/);

    const res = await request(pressApp()).get('/api/press/releases');
    expect(res.body).toEqual([]);
  });
});
