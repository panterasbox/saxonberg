/**
 * ⭐⭐ **`apply` and `clock`** — the two acts that make a labor market a
 * thing a player can walk into (trades-and-labor D12/D15).
 *
 * `apply` — the player moves first, and **every refusal names the number
 * and what lifts it**. A refusal you cannot answer is not a rule, it is
 * a wall (`docs/antipatterns.md § A bare COUNT as a permanent gate`).
 *
 * `clock` — a shift is something you CHOOSE to start. Being taken on
 * puts you on the chart, not on the clock; the wage settles at
 * `clock off` for the game-hours actually stood.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import JobApplyController from '../../work/JobApplyController';
import ClockController from '../ClockController';
import { Lock } from '../../../../../lib/lock/Lock';
import BusinessEntity from '../../../Business';
import { ContractApi } from '../../../../../api/contract';
import { EmploymentApi } from '../../../../../api/employment';
import { DocumentApi } from '../../../../../api/document';
import { StuffApi } from '../../../../../api/stuff';
import { ContainmentApi } from '../../../../../api/containment';
import { ExecutionContextApi } from '../../../../../api/execution-context';
import { MessageApi } from '../../../../../api/message';
import { WorldClockApi } from '../../../../../api/worldclock';
import { CommandApi, type CommandContext } from '../../../../../api/command';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import type { Mml } from '../../../../../api/mml';
import { Idea } from '../../../../../lib/stuff/Idea';
import Place from '../../../../../lib/stuff/Place';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { NamedMixin } from '../../../../../lib/description/Named';
import { EmployedMixin } from '../../../../../lib/employment/Employed';
import { AdvancementMixin } from '../../../../../lib/advancement/Advancement';
import type { CompetenceBandName } from '../../../../../lib/advancement/CompetenceBand';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from '../../../../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { BankingApi } from '../../../../../api/banking';
import { PlayerApi } from '../../../../../api/player';
import { MixinApi } from '../../../../../api/mixin';
import Coin from '../../../../thing/Coin';
import { installV1QuantityMarshallers } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import { installBankingHarness, teardownBankingHarness } from '../../../../../lib/banking/__tests__/banking-test-harness';
import Location from '../../../../../lib/place/Location';
import Furniture from '../../../../thing/Furniture';
import { NarrativeLogic } from '../../../api/NarrativeLogic';
import type { BeatOccurrence } from '../../../../../lib/narrative/Beat';
import { DirtKinds } from '../../../../../lib/cleanliness/DirtKind';
import { installDirtKinds } from '../../../../../lib/cleanliness/__tests__/soil-fixtures';
import { ParcelApi } from '../../../../../api/parcel';
import LawCatalogue from '../../../catalogue/LawCatalogue';
import type { StoredDocument } from '../../../../../lib/document/StoredDocument';
import type { ParcelRecord } from '../../../../../lib/parcel/ParcelRecord';

/** ⭐ Run `fn` as `who` — a write naming its doer is made by the doer (finalize audit). */
const as = <T,>(who: unknown, fn: () => T): T => withRootContext(who, 'test', fn);

const SHOP = '/stuff/test/apply/place/shop';
const YARD = '/stuff/test/apply/place/yard';
const BIZ = '/stuff/test/apply/idea/business';
const ALICE = '/platform/agent/Avatar/alice';

class Room extends NamedMixin(ContainerMixin(Place)) {
  static _mixinName = 'ApplyRoom';
}
class Person extends AdvancementMixin(
  EmployedMixin(
    SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(NamedMixin(Idea))))),
  ),
) {
  static _mixinName = 'ApplyPerson';
  private band: CompetenceBandName = 'untrained';
  setBand(b: CompetenceBandName): void {
    this.band = b;
  }
  async competenceBandFor(): Promise<CompetenceBandName> {
    return this.band;
  }
}

let shop: Room;
let yard: Room;
let biz: BusinessEntity;
let alice: Person;
let said: string;

function capture(): void {
  said = '';
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.toSelf = (body: Mml) => {
      said += `${body.toString()}\n`;
      return b;
    };
    b.toPeers = () => b;
    b.send = () => {};
    return b as never;
  });
}

function ctx(room: Room, text: string): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: alice as never,
    location: room as never,
    commandText: text,
    executionId: 't',
    commandId: 't',
    verb: text.split(' ')[0]!,
    command: CommandDefinition.fromYaml(
      `verbs: [${text.split(' ')[0]!}]\ncontroller: NoopController\ndescription: stub\n`,
      '<test>',
    ),
  });
}

function reasons(c: CommandContext): string[] {
  return (c.getNotes?.() ?? [])
    .filter((n) => n.kind === 'controller-rejected')
    .map((n) => (n as { reason?: string }).reason ?? '');
}

async function apply(
  model: Record<string, unknown> = {},
  room: Room = shop,
): Promise<CommandContext> {
  const c = ctx(room, 'apply');
  await withRootContext(null, 'apply.test', () => {
    ExecutionContextApi.tagActingAuthor(alice as never);
    return TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new JobApplyController()).execute(model as never, c));
  });
  return c;
}

async function clock(
  sub: string,
  room: Room = shop,
): Promise<CommandContext> {
  const c = ctx(room, `clock ${sub}`);
  await withRootContext(null, 'clock.test', () => {
    ExecutionContextApi.tagActingAuthor(alice as never);
    return TestHarnessApi.actAs(c.commandGiver, () => makeStuff(() => new ClockController()).execute(
      { subcommand: sub } as never,
      c,
    ));
  });
  return c;
}

function seat(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    key: 'hand',
    noun: 'hand',
    label: 'hauling and shelving',
    wageRate: 4,
    headcount: 1,
    ...over,
  };
}

beforeEach(() => buildWorld());

function buildWorld(): void {
  // A named seat may also be one that hires from a guild anywhere (hiring
  // W2): that read finds no out-of-fiction ad in this suite's world.
  vi.spyOn(DocumentApi, 'findByKey').mockResolvedValue([]);
  StuffApi.clearAll();
  capture();
  shop = makeStuffAtPath(() => {
    const r = new Room();
    r.setName('the shop');
    return r;
  }, SHOP);
  yard = makeStuffAtPath(() => {
    const r = new Room();
    r.setName('the yard');
    return r;
  }, YARD);
  biz = makeStuffAtPath(() => new BusinessEntity(), BIZ);
  biz.setName("Tolley's yard");
  // A company: what coffers set aside for a shift is ShiftWage.test's.
  biz.banksAt = 'goodkin';
  biz.positions = [seat()] as never;
  biz.operatingLocations = [SHOP];
  alice = makeStuffAtPath(() => {
    const a = new Person();
    a.setName('alice');
    return a;
  }, ALICE);
  ContainmentApi.move(alice as never, shop as never);
}

afterEach(() => vi.restoreAllMocks());

describe('⭐ apply — the player moves first', () => {
  it('takes the one opening going here, and says the job is not yet the shift', async () => {
    const c = await apply();
    expect(reasons(c)).toEqual([]);
    expect(said).toMatch(/taken on as hand/);
    expect(said).toMatch(/clock on/);
    // ⭐ By its NAME, never its path (the browser walk: the campus farm's
    // hand was "taken on as laborer at" its template path — a business is
    // a publisher too, and a publisher's label falls back to its path).
    expect(said).not.toMatch(new RegExp(BIZ));
    expect(said).toMatch(/taken on as hand at Tolley's yard/);
    expect(biz.holdersOf('hand')).toContain(ALICE);
    expect(biz.openingsFor('hand')).toBe(0);
  });

  it('⭐ a seat the coffers cannot pay is offered to nobody (alpha-money D9)', async () => {
    biz.banksAt = '';
    const c = await apply();
    expect(reasons(c)).toEqual(['no-opening']);
    expect(said).toBe('Not hiring: the coffers are empty.\n');
    expect(biz.holdersOf('hand')).toEqual([]);
  });

  it('refuses where nothing is going, and says so plainly', async () => {
    const c = await apply({}, yard);
    expect(reasons(c)).toEqual(['no-opening']);
    expect(said).toMatch(/no work going here/i);
  });

  it('⚠ names what IS going when the seat asked for is not', async () => {
    const c = await apply({ position: 'tailor' });
    expect(reasons(c)).toEqual(['no-opening']);
    expect(said).toMatch(/Going: hand/);
  });

  it('refuses ambiguously and names both openings with what each asks', async () => {
    biz.positions = [
      seat(),
      seat({ key: 'clerk', noun: 'clerk', requires: { gigs: 1 } }),
    ] as never;
    const c = await apply();
    expect(reasons(c)).toEqual(['ambiguous-opening']);
    expect(said).toMatch(/hand — no prerequisite/);
    expect(said).toMatch(/clerk — one completed gig/);
  });

  it('⭐⭐ a gigs refusal names BOTH numbers and the shortfall', async () => {
    biz.positions = [seat({ requires: { gigs: 2 } })] as never;
    vi.spyOn(ContractApi, 'settledGigsBy').mockResolvedValue(0);
    const c = await apply();
    expect(reasons(c)).toEqual(['gigs']);
    expect(said).toMatch(/ask for 2 completed gigs; you have 0/);
    expect(said).toMatch(/Finish 2 more/);
    expect(biz.holdersOf('hand')).toEqual([]);
  });

  it('⭐ D9: `Organization.apply` called direct cannot hire past the criteria', async () => {
    biz.positions = [seat({ requires: { gigs: 2 } })] as never;
    vi.spyOn(ContractApi, 'settledGigsBy').mockResolvedValue(0);
    const verdict = await TestHarnessApi.actAs(alice as never, () => biz.apply(alice as never, 'hand'));
    expect(verdict).toMatchObject({ ok: false, kind: 'gigs' });
    expect(biz.holdersOf('hand')).toEqual([]);
  });

  it('⭐⭐ a band refusal names the discipline, both bands, and the lift', async () => {
    biz.positions = [
      seat({ key: 'tailor', noun: 'tailor', requires: { discipline: 'tailoring', band: 'competent' } }),
    ] as never;
    const c = await apply();
    expect(reasons(c)).toEqual(['band']);
    expect(said).toMatch(/competent hand at tailoring; you are untrained/);
    expect(said).toMatch(/Practicing lifts it/);
  });

  it('…and doing the thing LIFTS it — the same act, taken', async () => {
    biz.positions = [
      seat({ key: 'tailor', noun: 'tailor', requires: { discipline: 'tailoring', band: 'competent' } }),
    ] as never;
    alice.setBand('competent');
    const c = await apply();
    expect(reasons(c)).toEqual([]);
    expect(biz.holdersOf('tailor')).toContain(ALICE);
  });
});

describe('⭐⭐ clock — a shift is something you choose to start', () => {
  beforeEach(async () => {
    await apply();
    said = '';
  });

  it('being taken on does NOT put you on shift', () => {
    expect(alice.isOnShift()).toBe(false);
  });

  it('clock on starts it, names the rate, and clock off ends it', async () => {
    const on = await clock('on');
    expect(reasons(on)).toEqual([]);
    expect(alice.isOnShift()).toBe(true);
    expect(said).toMatch(/clock on at/);
    said = '';
    const off = await clock('off');
    expect(reasons(off)).toEqual([]);
    expect(alice.isOnShift()).toBe(false);
    expect(said).toMatch(/clock off at/);
  });

  it('⭐ a `fulfills` seat says what the shift GRANTS — or a player never learns it', async () => {
    biz.positions = [seat({ fulfills: ['bartending'] })] as never;
    await clock('on');
    expect(said).toMatch(/an order here is served by/);
    expect(alice.isFulfilling()).toBe(true);
  });

  it('⭐ a seat that carries keys hands them over at clock on — once (water-supply D19)', async () => {
    biz.positions = [
      seat({ keys: [{ keyway: 'terminus-works', technology: 'pin-tumbler' }] }),
    ] as never;
    let held = false;
    vi.spyOn(Lock.prototype, 'opensFor').mockImplementation(() => held);
    const issue = vi
      .spyOn(Lock.prototype, 'issueKeyTo')
      .mockImplementation(async () => {
        held = true;
      });
    await clock('on');
    expect(issue).toHaveBeenCalledTimes(1);
    expect(said).toMatch(/handed the key that goes with it/);
    await clock('off');
    said = '';
    await clock('on');
    // A key already in hand is not cut twice.
    expect(issue).toHaveBeenCalledTimes(1);
    expect(said).not.toMatch(/handed the key/);
  });

  it('⭐ you must be where the house works — employer-bounded', async () => {
    ContainmentApi.move(alice as never, yard as never);
    const c = await clock('on', yard);
    expect(reasons(c)).toEqual(['not-on-premises']);
    expect(said).toMatch(/where they work/);
    // The house by its name, never its path.
    expect(said).toMatch(/You hold a job at Tolley's yard/);
    expect(said).not.toMatch(new RegExp(BIZ));
    expect(alice.isOnShift()).toBe(false);
  });

  it('refuses a double clock-on and a clock-off with no shift', async () => {
    await clock('on');
    said = '';
    expect(reasons(await clock('on'))).toEqual(['already-on-shift']);
    expect(said).toMatch(/already on shift/);
    await clock('off');
    said = '';
    expect(reasons(await clock('off'))).toEqual(['not-on-shift']);
  });

  it('refuses a bare `clock` with the usage', async () => {
    const c = await clock('');
    expect(reasons(c)).toEqual(['unknown-subcommand']);
    expect(said).toMatch(/clock on/);
  });

  it('⚠ the ROSTER tick leaves a clocked-on applicant alone', async () => {
    await clock('on');
    // The tick iterates roster ASSIGNMENTS. An applicant has none, so
    // nothing the clock did can be undone by it.
    expect(biz.getRosterAssignments()).toEqual([]);
    await EmploymentApi.tickRoster();
    expect(alice.isOnShift()).toBe(true);
  });

  it('⭐ the wage settles for the game-hours actually stood — refused, not silent, into the red', async () => {
    // No bank stands in this world, so `clock off` cannot pay. ⭐ What it
    // must NOT do is swallow the shift: the hours stood are real, so the
    // failure has to surface rather than the clock quietly eating it.
    // (The paid path is the wage engine's own suite — the settle here is
    // the same `settleShiftWageImpl` the roster tick runs, reached by a
    // player instead of by a clock.)
    const t0 = WorldClockApi.getNow().rawValue();
    await clock('on');
    vi.spyOn(WorldClockApi, 'getNow').mockReturnValue({
      rawValue: () => t0 + 2 * 3600,
    } as never);
    await expect(clock('off')).rejects.toThrow(/no persistence/);
    expect(alice.isOnShift()).toBe(true); // the shift is NOT lost
  });

  it('⭐⭐ clock off racing the roster tick: the shift ends once — the late one is told it is settled (money-sweep D3, drive 4)', async () => {
    await clock('on');
    const real = StuffApi.singleton.bind(StuffApi);
    // The tick's off-turn lands while `clock off` awaits its house: it ends
    // (and pays) the shift first.
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string) => {
      const got = await real(path);
      if (path === BIZ && alice.isOnShift()) biz.endShift(alice as never);
      return got;
    }) as never);
    // ⭐ No second settlement: no bank stands in this world, so a clock off
    // that reached the wage would throw /no persistence/ instead.
    await expect(clock('off')).rejects.toMatchObject({ reason: 'shift-already-settled' });
    expect(alice.isOnShift()).toBe(false);
  });

  it('⭐⭐ leaving the world ends the shift — a body away is not paid for the absence (the payroll gap)', async () => {
    // Live, before the fix: clocked on, logged out for two game days, back
    // and `clock off` — paid 72 hours for a few minutes in the world.
    const t0 = WorldClockApi.getNow().rawValue();
    await clock('on');
    const now = vi.spyOn(WorldClockApi, 'getNow').mockReturnValue({
      rawValue: () => t0 + 2 * 3600,
    } as never);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    await alice.leaveShifts();
    expect(alice.isOnShift()).toBe(false); // ended even though this house cannot pay
    now.mockReturnValue({ rawValue: () => t0 + 50 * 3600 } as never);
    said = '';
    const off = await clock('off');
    expect(reasons(off)).toEqual(['not-on-shift']); // nothing left open to pay for
  });

  it('⭐ an unloaded body on shift settles on the way out', async () => {
    await clock('on');
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const leave = vi.spyOn(alice, 'leaveShifts');
    alice.onDestruct();
    expect(leave).toHaveBeenCalledTimes(1);
    await vi.waitFor(() => expect(alice.isOnShift()).toBe(false));
  });

  it('⭐⭐ a hand destroyed as it leaves is paid once, however often the leaving is asked (sweep-2 W6b)', async () => {
    const t0 = WorldClockApi.getNow().rawValue();
    await clock('on');
    vi.spyOn(WorldClockApi, 'getNow').mockReturnValue({ rawValue: () => t0 + 2 * 3600 } as never);
    // This house authors no bank, so every settle that reaches the wage warns.
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    // The drop asks, the teardown asks, and the body is gone before the house
    // is found — when a destroyed hand's shift can no longer be claimed.
    const asked = [alice.leaveShifts(), alice.leaveShifts()];
    StuffApi.destruct(alice);
    await Promise.all(asked);
    const settles = warned.mock.calls.filter(([m]) => String(m).includes('the leaving wage'));
    expect(settles).toHaveLength(1);
  });

  it('…and a body off shift leaves nothing to settle', () => {
    const leave = vi.spyOn(alice, 'leaveShifts');
    alice.onDestruct();
    expect(leave).not.toHaveBeenCalled();
  });
});

describe('⭐ clock — a house with no premises clocks on anywhere (hiring D11)', () => {
  const REMOTE = '/stuff/test/apply/idea/remote';
  const OTHER = '/stuff/test/apply/idea/other-remote';
  let remote: BusinessEntity;

  function premisesless(path: string, name: string): BusinessEntity {
    const b = makeStuffAtPath(() => new BusinessEntity(), path);
    b.setName(name);
    b.banksAt = 'goodkin';
    b.positions = [seat({ key: 'crier', noun: 'crier', headcount: 3 })] as never;
    b.operatingLocations = [];
    return b;
  }

  async function hireAt(b: BusinessEntity): Promise<void> {
    const verdict = await TestHarnessApi.actAs(alice as never, () => b.apply(alice as never, 'crier'));
    expect(verdict).toMatchObject({ ok: true });
  }

  async function clockAt(sub: string, room: Room, organization: string): Promise<CommandContext> {
    const c = ctx(room, `clock ${sub} at ${organization}`);
    await withRootContext(null, 'clock.test', () => {
      ExecutionContextApi.tagActingAuthor(alice as never);
      return TestHarnessApi.actAs(c.commandGiver, () =>
        makeStuff(() => new ClockController()).execute({ subcommand: sub, organization } as never, c),
      );
    });
    return c;
  }

  beforeEach(async () => {
    remote = premisesless(REMOTE, 'Remote Productions');
    await hireAt(remote);
    said = '';
  });

  it('one premises-less employer: clock on from a room it does not operate', async () => {
    ContainmentApi.move(alice as never, yard as never);
    const c = await clock('on', yard);
    expect(reasons(c)).toEqual([]);
    expect(alice.isOnShift()).toBe(true);
    expect(said).toMatch(/You clock on at Remote Productions\. 4 zorkmids a game-hour\./);
  });

  it('…beside a house with premises, the room decides: away from the shop only the company is a candidate', async () => {
    await apply();
    said = '';
    ContainmentApi.move(alice as never, yard as never);
    const c = await clock('on', yard);
    expect(reasons(c)).toEqual([]);
    expect(said).toMatch(/clock on at Remote Productions/);
  });

  it('⭐ at a workplace the house there wins — a premises-less seat does not make it ambiguous', async () => {
    await apply(); // the shop's hand, where alice stands
    said = '';
    const here = await clock('on', shop);
    expect(reasons(here)).toEqual([]);
    expect(alice.isOnShift()).toBe(true);
    expect(said).toMatch(/clock on at Tolley's yard/);
    expect(said).not.toMatch(/Remote Productions/);
  });

  it('…and `clock on at <house>` still reaches the premises-less one from the shop floor', async () => {
    await apply();
    said = '';
    const named = await clockAt('on', shop, 'Remote Productions');
    expect(reasons(named)).toEqual([]);
    expect(said).toMatch(/clock on at Remote Productions/);
  });

  it('two premises-less employers are ambiguous anywhere', async () => {
    await hireAt(premisesless(OTHER, 'Other Productions'));
    said = '';
    ContainmentApi.move(alice as never, yard as never);
    const c = await clock('on', yard);
    expect(reasons(c)).toEqual(['ambiguous-house']);
    expect(said).toMatch(/Remote Productions/);
    expect(said).toMatch(/Other Productions/);
  });
});

describe('⭐ Q2 — clock off with no account: the wage is paid in coin, and said so (money-sweep W5, drive 4)', () => {
  beforeEach(async () => {
    installV1QuantityMarshallers();
    installBankingHarness();
    buildWorld();
    vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) =>
      makeStuffAtPath(() => new Coin(), path)) as never);
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(
      ((s: Stuff | null | undefined) => s?.getTemplatePath?.() === ALICE) as never,
    );
    biz.banksAt = BankingApi.defaultCustodianBank();
    await BankingApi.mint(await EmploymentApi.operatingAccountOf(biz), BankingApi.money(100), 'harness');
    await apply();
    said = '';
  });
  afterEach(() => teardownBankingHarness());

  it("You clock off at Tolley's yard. Your wage, ⊙8, is paid to you in coin.", async () => {
    const t0 = WorldClockApi.getNow().rawValue();
    await clock('on');
    vi.spyOn(WorldClockApi, 'getNow').mockReturnValue({ rawValue: () => t0 + 2 * 3600 } as never);
    said = '';
    const off = await clock('off');
    expect(reasons(off)).toEqual([]);
    expect(said.trim()).toBe("You clock off at Tolley's yard. Your wage, ⊙8, is paid to you in coin.");
    const coin = alice.getContents().filter((c) => MixinApi.isCash(c));
    expect(coin.reduce((n, c) => n + (MixinApi.isCash(c) ? c.getValueMinor() : 0), 0)).toBe(800);
  });

  it('…and never says the wage settled when nothing did', async () => {
    biz.positions = [seat({ wageRate: 0 })] as never;
    await clock('on');
    said = '';
    await clock('off');
    expect(said.trim()).toBe("You clock off at Tolley's yard.");
  });
});

/**
 * ⭐⭐ A seat that `keeps` a place is judged at `clock off` (sanitation D17,
 * D21): its kept places against what each expects — one beat, `duty:
 * shift`, the house in the other role. Nothing is written at clock on or
 * during the shift; the tally is the holder's, in memory, and gone at a
 * restart.
 */
describe('⭐ clock off — a seat that keeps a place is judged on it (sanitation D21)', () => {
  const RESTROOM = '/stuff/test/apply/place/restroom';
  let restroom: Location;
  let floor: Furniture;
  let beats: BeatOccurrence[];

  beforeEach(async () => {
    installDirtKinds([{ key: 'urine', adjective: 'urine-stained', form: 'film', answersTo: ['surfactant'], waterLifts: 0.8 }]);
    restroom = makeStuffAtPath(() => new Location(), RESTROOM) as Location;
    restroom.setShortDescription('restroom');
    // ⭐ What it expects is the holder's house rule (sanitation D143).
    houseRule('clean');
    // A fixture of the place (fixed where it stands), so a keeper's clean counts.
    floor = makeStuff(() => new Furniture());
    floor.setFixedInPlace(true);
    ContainmentApi.move(floor as never, restroom as never);
    beats = [];
    vi.spyOn(NarrativeLogic.prototype, 'occurred').mockImplementation(async (occ: readonly BeatOccurrence[]) => {
      beats.push(...occ);
    });
    biz.positions = [seat({ keeps: [RESTROOM] })] as never;
    await apply();
  });

  /** The house rules over the restroom — one provision, or none. */
  function houseRule(upkeep: string | null): void {
    const data = {
      title: 'House Rules of the Yard',
      instrument: 'prohibition',
      status: 'draft',
      version: 'v0',
      enactment: { process: 'proprietary', body: 'the yard' },
      articles: [
        {
          id: '1',
          provisions:
            upkeep === null ? [] : [{ id: '1.1', text: 'Keep it clean.', enforcement: 'norm', norm: { upkeep, at: RESTROOM } }],
        },
      ],
    };
    const rules = { getPath: () => '/stuff/test/apply/law/house-rules', getKind: () => 'law', getData: () => data } as unknown as StoredDocument;
    vi.spyOn(DocumentApi, 'list').mockImplementation(async (prefix: string) =>
      prefix === '/stuff/test/apply/law' ? [rules] : [],
    );
    vi.spyOn(ParcelApi, 'coveringParcelOfSync').mockImplementation((path: string) =>
      path.startsWith('/stuff/test/apply/')
        ? ({ getExtent: () => '/stuff/test/apply', getParentParcel: () => null } as unknown as ParcelRecord)
        : null,
    );
    StuffApi.singletonSync('/platform/idea/catalogue/LawCatalogue', () => new LawCatalogue()).forget();
  }

  const bo = (): Person => makeStuffAtPath(() => new Person(), '/platform/agent/Avatar/bo');
  const judged = (): unknown[] => beats.map((b) => [b.beat, b.roles, b.params]);

  it('kept within its norm through the shift: `tidy`, the place named from the incident', async () => {
    await clock('on');
    await clock('off');
    expect(judged()).toEqual([
      ['tidy', { tidier: ALICE, for: BIZ }, { duty: 'shift', norm: 'clean', place: restroom.getPresentation() }],
    ]);
  });

  it('let run past it: `soil`, with the band it reached', async () => {
    await clock('on');
    floor.soil(DirtKinds.URINE, 0.5);
    await clock('off');
    expect(judged()).toEqual([
      ['soil', { soiler: ALICE, affected: BIZ }, { duty: 'shift', norm: 'clean', band: 'soiled', place: restroom.getPresentation() }],
    ]);
  });

  it('found past it and cleaned by the keeper: kept', async () => {
    floor.soil(DirtKinds.URINE, 0.5);
    await clock('on');
    as(alice, () => floor.removeSoil(DirtKinds.URINE, 1, '', alice as never));
    await clock('off');
    expect(beats.map((b) => b.beat)).toEqual(['tidy']);
  });

  it('found past it and cleaned by somebody else: let go, at the band it was seen at', async () => {
    floor.soil(DirtKinds.URINE, 0.5);
    await clock('on');
    const cleaner = bo();
    as(cleaner, () => floor.removeSoil(DirtKinds.URINE, 1, '', cleaner as never));
    await clock('off');
    expect(judged()).toEqual([
      ['soil', { soiler: ALICE, affected: BIZ }, { duty: 'shift', norm: 'clean', band: 'soiled', place: restroom.getPresentation() }],
    ]);
  });

  it('…and a restart mid-shift loses the tally: judged on what the place reads at clock off', async () => {
    floor.soil(DirtKinds.URINE, 0.5);
    // A seat with nothing kept at clock on opens no tally — the restart's state.
    biz.positions = [seat()] as never;
    await clock('on');
    biz.positions = [seat({ keeps: [RESTROOM] })] as never;
    const cleaner = bo();
    as(cleaner, () => floor.removeSoil(DirtKinds.URINE, 1, '', cleaner as never));
    await clock('off');
    expect(beats.map((b) => b.beat)).toEqual(['tidy']);
  });

  it('⭐ the place a seat keeps is where it works: the keeper clocks on and off there (D111)', async () => {
    ContainmentApi.move(alice as never, restroom as never);
    const on = await clock('on', restroom as never);
    expect(reasons(on)).toEqual([]);
    expect(alice.isOnShift()).toBe(true);
    const off = await clock('off', restroom as never);
    expect(reasons(off)).toEqual([]);
    expect(alice.isOnShift()).toBe(false);
    // …and a seat that does not keep it is still employer-bounded there.
    biz.positions = [seat()] as never;
    const refused = await clock('on', restroom as never);
    expect(reasons(refused)).toEqual(['not-on-premises']);
  });

  it('a place that expects nothing is not judged; a seat that keeps nothing raises nothing', async () => {
    houseRule(null);
    await clock('on');
    await clock('off');
    expect(beats).toEqual([]);
    biz.positions = [seat()] as never;
    await clock('on');
    floor.soil(DirtKinds.URINE, 0.5);
    await clock('off');
    expect(beats).toEqual([]);
  });

  it('⭐ the keeper on shift in their own place is doing the job (`onShift`); off it, or not keeping it, they are not', async () => {
    const leaver = bo();
    as(leaver, () => floor.soil(DirtKinds.URINE, 0.5, leaver as never));
    await clock('on');
    expect(alice.keepsOnShift()).toEqual([RESTROOM]);
    as(alice, () => floor.removeSoil(DirtKinds.URINE, 1, '', alice as never));
    for (let i = 0; i < 20; i++) await new Promise((r) => setTimeout(r, 1));
    expect(beats.find((b) => b.beat === 'tidy')?.params.onShift).toBe(true);
    await clock('off');
    expect(alice.keepsOnShift()).toEqual([]);
  });
});
