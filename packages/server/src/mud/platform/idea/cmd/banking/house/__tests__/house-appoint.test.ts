/**
 * The `appoint` verb (AC 6) — the surface without which **no position can
 * ever be filled by a human**, which is the same defect as the broken
 * `office assign`, and which every downstream wave depends on.
 *
 * Two halves, tested apart because they run in different phases:
 *
 *   - **The gate** — `mustHoldAppointingAuthority`, a *field* validator on
 *     the organization argument, run by the dispatcher before `execute`.
 *     Driven directly here (preload + body), the way validator suites do.
 *   - **The controller** — driven as the dispatcher would, on the
 *     already-authorized path: the position is filled and the `Employment`
 *     carries the right `organizationPath` and `positionKey`.
 */

import "../../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import HouseAppointController from '../HouseAppointController';
import mustHoldAppointingAuthority from '../../../../../../lib/command/validators/mustHoldAppointingAuthority';
import OrganizationRow from '../../../../Organization';
import Avatar from '../../../../../agent/PrimaryAvatar';
import { StuffApi } from '../../../../../../api/stuff';
import { EmploymentApi } from '../../../../../../api/employment';
import { ExecutionContextApi } from '../../../../../../api/execution-context';
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
} from '../../../../../../api/command';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import Place from '../../../../../../lib/stuff/Place';
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from '../../../../../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { PersistenceManager } from '../../../../../../../backend/PersistenceManager';
import { withSaveMany } from '../../../../../../lib/persistence/__tests__/pm-fake';
import { MessageApi } from '../../../../../../api/message';
import { installKeptFake } from '../../../../../../lib/document/__tests__/kept-fake';

class OrganizationEntity extends OrganizationRow {
  static _mixinName = 'OrganizationEntity';
}

const ORG = '/compact/executive/organization/press';
const HOLDER = '/platform/agent/Avatar/dave';
const APPOINTEE = '/platform/agent/Avatar/alice';
const POSITION = 'communications-director';

/** A player, which is both a Sensor (so the controller can speak to it)
 *  and Employed (so it can hold a position). */
function makeAvatar(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  return av;
}

function makeOrg(): OrganizationEntity {
  const org = makeStuffAtPath(() => new OrganizationEntity(), ORG);
  org.appointingAuthority = { kind: 'entity', path: HOLDER };
  org.positions = [
    {
      key: POSITION,
      label: 'speaking for the Compact',
      wageRate: 0,
    },
  ];
  return org;
}

function makeContext(giver: Stuff): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: makeStuff(() => new Place()) as never,
    commandText: 'appoint',
    executionId: 'test',
    commandId: 'test',
    verb: 'appoint',
    command: CommandDefinition.fromYaml(
      'verbs: [appoint]\ncontroller: NoopController\ndescription: stub\n',
      '<test>',
    ),
  });
}

async function run(
  giver: Stuff,
  model: CommandModel,
  ctx: CommandContext,
): Promise<void> {
  await withRootContext(null, 'appoint.test', () => {
    ExecutionContextApi.tagActingAuthor(giver);
    return TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new HouseAppointController()).execute(
      model as never,
      ctx,
    ));
  });
}

/** Run the field validator end to end (preload → sync body). */
async function gate(
  giver: Stuff,
  organizationPath: unknown,
): Promise<string | undefined> {
  const ctx = makeContext(giver);
  const allowed = await mustHoldAppointingAuthority.preload!(
    organizationPath,
    'organization',
    ctx,
  );
  return mustHoldAppointingAuthority(
    organizationPath,
    'organization',
    ctx,
    allowed,
  );
}

describe('mustHoldAppointingAuthority', () => {
  beforeEach(() => {
    StuffApi.clearAll();
  });

  it('admits the holder of the organization’s appointing authority', async () => {
    makeOrg();
    const dave = makeAvatar('dave');
    await expect(gate(dave as unknown as Stuff, ORG)).resolves.toBeUndefined();
  });

  it('refuses somebody who does not hold it', async () => {
    makeOrg();
    const stranger = makeAvatar('stranger');
    await expect(
      gate(stranger as unknown as Stuff, ORG),
    ).resolves.toMatch(/authority/);
  });

  it('fails closed on a path that NAMES something which is not an organization', async () => {
    makeOrg();
    const dave = makeAvatar('dave');
    await expect(
      gate(dave as unknown as Stuff, '/compact/nothing-here'),
    ).resolves.toMatch(/authority/);
  });

  it('⭐⭐ PASSES an absent organization — absent means DERIVE, not ungated', async () => {
    // ⚠ This reverses a previous assertion deliberately (2026-10-09).
    // `appoint`/`dismiss` now allow the house to be omitted, and the
    // controller derives it from the houses operating here, keeping only
    // those whose appointing authority the giver holds — asked of
    // `EmploymentApi.holdsAuthority`, which is the predicate THIS
    // validator calls. So the omitted form is gated by exactly the check
    // the named form is gated by.
    //
    // ⭐ A field validator cannot do that itself: it cannot see the bound
    // model, so it cannot know which house was derived. Refusing an
    // absent value here would not be fail-closed, it would make the
    // derivation unreachable — and the derivation is what lets `hire
    // <person>` work at a rig without typing an organization path.
    //
    // ⚠ What must stay true, and the test above holds it: every house
    // that IS named still fails closed. A stranger naming a house is
    // refused; nobody reaches a house whose authority they lack.
    makeOrg();
    const dave = makeAvatar('dave');
    await expect(gate(dave as unknown as Stuff, '')).resolves.toBeUndefined();
    await expect(
      gate(dave as unknown as Stuff, undefined),
    ).resolves.toBeUndefined();
    // ⭐ And the permission is not person-specific: a STRANGER also
    // passes the field gate with no house named, because the gate is not
    // where that case is decided — the derivation is, and it will find
    // them no house they hold authority over.
    const stranger = makeAvatar('stranger');
    await expect(
      gate(stranger as unknown as Stuff, ''),
    ).resolves.toBeUndefined();
  });

  it('fails closed on an organization with no authored authority', async () => {
    const org = makeStuffAtPath(() => new OrganizationEntity(), ORG);
    org.positions = [
      { key: POSITION, label: 'x', wageRate: 0 },
    ];
    const anyone = makeAvatar('dave');
    await expect(gate(anyone as unknown as Stuff, ORG)).resolves.toMatch(
      /authority/,
    );
  });
});

describe('house appoint', () => {
  /** The rows the store keeps, in memory. */
  let hires: Record<string, unknown>[];
  let said: string[];
  beforeEach(() => {
    StuffApi.clearAll();
    hires = [];
    said = [];
    const eq = (d: Record<string, unknown>, q: Record<string, unknown>) =>
      Object.entries(q).every(([k, v]) => d[k] === v);
    vi.spyOn(PersistenceManager, 'get').mockReturnValue(
      withSaveMany({
        save: vi.fn(async (_c: string, d: Record<string, unknown>) => {
          const id = (d._id as string | undefined) ?? String(hires.length + 1);
          hires = [...hires.filter((r) => r._id !== id), { ...d, _id: id }];
          return id;
        }),
        find: vi.fn(async (_c: string, q: Record<string, unknown>) => hires.filter((r) => eq(r, q))),
        findById: vi.fn(),
        delete: vi.fn(),
        isConnected: () => true,
      }) as unknown as PersistenceManager,
    );
    vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = (line: unknown) => {
        said.push(String(line));
        return b;
      };
      b.send = () => {};
      return b as never;
    });
  });
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('fills the position, with the right organizationPath and positionKey (AC 6)', async () => {
    const kept = installKeptFake();
    const org = makeOrg();
    const dave = makeAvatar('dave');
    const alice = makeAvatar('alice');
    const ctx = makeContext(dave as unknown as Stuff);

    await run(
      dave as unknown as Stuff,
      {
        target: { stuff: alice },
        position: POSITION,
        organization: ORG,
      } as unknown as CommandModel,
      ctx,
    );

    const record = alice.getEmployment(ORG);
    expect(record).toBeDefined();
    expect(record!.organizationPath).toBe(ORG);
    expect(record!.positionKey).toBe(POSITION);
    expect(record!.status).toBe('employed');
    // ...and the chart now answers who holds it.
    expect(org.holdersOf(POSITION)).toEqual([APPOINTEE]);
    expect(ctx.getNotes().some((n) => n.kind === 'controller-rejected')).toBe(
      false,
    );
    // ⭐ hiring W3: the noun and the name, and — a person appoints here, so
    // the seat is reviewed — the direct appointment's row (D1).
    expect(said.join('\n')).toMatch(/is now communications-director at /);
    expect(kept.rows()).toHaveLength(1);
    expect(kept.rows()[0]).toMatchObject({ ad: null, state: 'appointed', applicant: APPOINTEE, position: POSITION });
  });

  it('rejects an unknown position rather than inventing one', async () => {
    makeOrg();
    const dave = makeAvatar('dave');
    const alice = makeAvatar('alice');
    const ctx = makeContext(dave as unknown as Stuff);

    await run(
      dave as unknown as Stuff,
      {
        target: { stuff: alice },
        position: 'chief-astrologer',
        organization: ORG,
      } as unknown as CommandModel,
      ctx,
    );

    expect(alice.getEmployment(ORG)).toBeUndefined();
    expect(
      ctx.getNotes().some((n) => n.kind === 'controller-rejected'),
    ).toBe(true);
  });

  it('rejects an organization that is not standing', async () => {
    const dave = makeAvatar('dave');
    const alice = makeAvatar('alice');
    const ctx = makeContext(dave as unknown as Stuff);

    await run(
      dave as unknown as Stuff,
      {
        target: { stuff: alice },
        position: POSITION,
        organization: '/compact/nothing-here',
      } as unknown as CommandModel,
      ctx,
    );

    expect(
      ctx.getNotes().some((n) => n.kind === 'controller-rejected'),
    ).toBe(true);
  });
});
