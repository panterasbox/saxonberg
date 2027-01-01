/**
 * Tips — the tip jar end to end (the shared banking harness). Cash tips move
 * physical coin patron→jar with no account touched; the on-shift bartender
 * `collect`s the lot; an off-shift actor can't; the EFT route transfers to
 * the on-shift server's account. Drives the controllers as the dispatcher
 * would (actor derived from context, never the wire).
 */

import "../../../../../../test-bootstrap";
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import TipController from '../TipController';
import CollectController from '../CollectController';
import TipJar from '../../../../thing/TipJar';
import Coin from '../../../../thing/Coin';
import { EmploymentApi, type BusinessStuff } from '../../../../../api/employment';
import { BankingApi } from '../../../../../api/banking';
import { EmployedMixin } from '../../../../../lib/employment/Employed';
import { ContainerMixin } from '../../../../../lib/spatial/Container';
import type { Container } from '../../../../../lib/spatial/Container';
import { ContainableMixin } from '../../../../../lib/spatial/Containable';
import { CommandGiverMixin } from '../../../../../lib/command/CommandGiver';
import { SensorMixin } from '../../../../../lib/message/Sensor';
import { Idea } from '../../../../../lib/stuff/Idea';
import Place from '../../../../../lib/stuff/Place';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { CommandApi, type CommandContext } from '../../../../../api/command';
import { StuffApi } from '../../../../../api/stuff';
import { ContainmentApi } from '../../../../../api/containment';
import { ExecutionContextApi } from '../../../../../api/execution-context';
import { MessageApi } from '../../../../../api/message';
import { Quantity } from '../../../../../lib/quantity';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
  asSystem,
} from '../../../../../lib/security/__tests__/test-setup';
import { installV1QuantityMarshallers } from '../../../../../lib/persistence/__tests__/quantity-marshaller-test-helpers';
import {
  installBankingHarness,
  teardownBankingHarness,
} from '../../../../../lib/banking/__tests__/banking-test-harness';
import { Currency } from "../../../../../lib/banking/Currency";
import { TestHarnessApi } from '../../../../../api/test-harness';

const PATRON = '/platform/agent/Avatar/patron';
const TOLLA = '/world/lounge/agent/tolla';

// A patron: a command giver that holds coin.
class Patron extends SensorMixin(
  CommandGiverMixin(ContainerMixin(ContainableMixin(Idea))),
) {
  static _mixinName = 'Patron';
}
// The on-shift bartender: stands in for a fulfilling holder, plus a
// command giver that can hold the collected coin.
class Bartender extends EmployedMixin(
  SensorMixin(CommandGiverMixin(ContainerMixin(ContainableMixin(Idea)))),
) {
  static _mixinName = 'Bartender';
  // ⭐ Stands in for an on-shift holder of a `fulfills` seat. The real
  // read is three conditions (on shift · the seat marks `fulfills` · the
  // house operates where you stand) and is proved as a truth table in
  // `lib/employment/__tests__/conferral.test.ts`; here the fulfiller is
  // scenery, so the seam is stubbed exactly as the old `MakerMixin`
  // conferral was.
  isFulfilling(): boolean {
    return true;
  }
  // ⭐ On shift for the bar's house only (the jar's gate, C45).
  onShiftAt = '/test/house/bar';
  isOnShiftFor(organizationPath: string): boolean {
    return organizationPath === this.onShiftAt;
  }
}

/** The house that keeps the jar — what `TipJar.houseOf` derives. */
const BAR_HOUSE = { getIdentityPath: () => '/test/house/bar' } as unknown as BusinessStuff;

function makeContext(giver: Stuff, location: Place, verb: string): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: location as never,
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

async function asGiver<T>(giver: Stuff, fn: () => Promise<T>): Promise<T> {
  return withRootContext(null, 'tips.test', () => {
    ExecutionContextApi.tagActingAuthor(giver);
    return fn();
  });
}

/** Total coin held directly by `holder`, in whole zorkmids (one coin = a hundredth). */
function coinIn(holder: Stuff): number {
  let n = 0;
  for (const c of (holder as Stuff & Container).getContents()) {
    if (c instanceof Coin) n += c.getValueMinor();
  }
  return n / 100;
}

/** Stub clone so partial coin-stack splits work without a domain collection. */
function stubCoinClone(): void {
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    const c = makeStuffAtPath(() => {
    const coin = new Coin();
    coin._stampForTesting({ currency: "zorkmid" });
    return coin;
  }, path);
    c.setMass(Quantity.of(0.01, 'kg'));
    return c;
  }) as unknown as typeof StuffApi.clone);
}

describe('tips — the tip jar', () => {
  beforeEach(() => {
    installV1QuantityMarshallers();
    installBankingHarness();
    stubCoinClone();
    vi.spyOn(EmploymentApi, 'operatorsAt').mockImplementation((here) =>
      here instanceof Place ? [BAR_HOUSE] : [],
    );
  });
  afterEach(() => {
    vi.restoreAllMocks();
    teardownBankingHarness();
  });

  function scene(): {
    loc: Place;
    patron: Patron;
    bartender: Bartender;
    jar: TipJar;
  } {
    const loc = makeStuff(() => new Place());
    const patron = makeStuffAtPath(() => new Patron(), PATRON);
    const bartender = makeStuffAtPath(() => new Bartender(), TOLLA);
    const jar = makeStuff(() => new TipJar());
    ContainmentApi.move(patron, loc);
    ContainmentApi.move(bartender, loc);
    ContainmentApi.move(jar, loc);
    return { loc, patron, bartender, jar };
  }

  function giveCoin(holder: Stuff, qty: number): void {
    // At `/platform/thing/issued/Coin` so StackableApi.split can clone a sibling stack.
    const coins = makeStuffAtPath(() => {
    const coin = new Coin();
    coin._stampForTesting({ currency: "zorkmid" });
    return coin;
  }, '/platform/thing/issued/Coin');
    coins.setMass(Quantity.of(0.01, 'kg'));
    // Raw fixture state: `setQuantity` on a Coin is gated (only the stack
    // mechanics and the cash faucet may resize a money stack), so a test
    // building a starting stack writes the field, it does not mint.
    coins._stampForTesting({ quantity: qty * 100 }); // `qty` zorkmids, in hundredth pieces
    ContainmentApi.move(coins, holder as never);
  }

  it('resolves the on-shift server as the tip recipient', () => {
    const { patron, bartender } = scene();
    expect(EmploymentApi.tipRecipientFor(patron)?.stuffId).toBe(
      bartender.stuffId,
    );
  });

  it('cash tip moves coin patron→jar, touching no account', async () => {
    const { loc, patron, jar } = scene();
    giveCoin(patron, 100);
    const supplyBefore = BankingApi.moneySupply(BankingApi.compactCurrency()).minor;

    await asGiver(patron, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new TipController()).execute({ amount: '5' } as never, ctx$)))(makeContext(patron, loc, 'tip')),
    );

    expect(coinIn(jar)).toBe(5);
    expect(coinIn(patron)).toBe(95);
    // Off every ledger — no account created for the server, no ledger
    // movement (cash is off the governed supply).
    expect(await BankingApi.primaryAccountIdOf(TOLLA)).toBeNull();
    expect(BankingApi.moneySupply(BankingApi.compactCurrency()).minor).toBe(supplyBefore);
  });

  it('the on-shift bartender collects the whole jar', async () => {
    const { loc, patron, bartender, jar } = scene();
    giveCoin(patron, 100);
    // A tip lands in the jar first.
    await asGiver(patron, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new TipController()).execute({ amount: '7' } as never, ctx$)))(makeContext(patron, loc, 'tip')),
    );
    expect(coinIn(jar)).toBe(7);

    await asGiver(bartender, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new CollectController()).execute({} as never, ctx$)))(makeContext(bartender, loc, 'collect')),
    );

    expect(coinIn(jar)).toBe(0);
    expect(coinIn(bartender)).toBe(7);
  });

  it('⭐ #278: the collect line counts VALUE — the message matches the coin taken', async () => {
    const { loc, patron, bartender, jar } = scene();
    giveCoin(patron, 100);
    await asGiver(patron, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new TipController()).execute({ amount: '7' } as never, ctx$)))(makeContext(patron, loc, 'tip')),
    );
    const said: string[] = [];
    vi.spyOn(MessageApi, 'scene').mockImplementation((() => {
      const b: Record<string, unknown> = {};
      b.topic = () => b;
      b.toSelf = (m: unknown) => (said.push(String(m)), b);
      b.toPeers = () => b;
      b.send = () => undefined;
      return b;
    }) as never);
    await asGiver(bartender, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new CollectController()).execute({} as never, ctx$)))(makeContext(bartender, loc, 'collect')),
    );
    expect(coinIn(jar)).toBe(0);
    expect(coinIn(bartender)).toBe(7);
    expect(said.join('\n')).toMatch(/You scoop 7 zorkmids out of the tip jar\./);
  });

  it('an off-shift actor cannot collect', async () => {
    const { loc, patron, jar } = scene();
    giveCoin(patron, 20);
    await asGiver(patron, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new TipController()).execute({ amount: '4' } as never, ctx$)))(makeContext(patron, loc, 'tip')),
    );

    // The patron is not an active maker → collect is refused, jar untouched.
    const ctx = makeContext(patron, loc, 'collect');
    await asGiver(patron, () =>
      TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new CollectController()).execute({} as never, ctx)),
    );
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({
        kind: 'controller-rejected',
        reason: 'not-on-shift',
      }),
    );
    expect(coinIn(jar)).toBe(4);
  });

  it('⭐ D9: the JAR refuses a hand on shift for another house — called direct', async () => {
    const { bartender, jar } = scene();
    giveCoin(jar, 6);
    bartender.onShiftAt = '/test/house/smithy';
    expect(TestHarnessApi.actAs(bartender, () => jar.collectBy(bartender))).toEqual({ ok: false, reason: 'not-on-shift' });
    expect(coinIn(jar)).toBe(6);
    bartender.onShiftAt = '/test/house/bar';
    expect(TestHarnessApi.actAs(bartender, () => jar.collectBy(bartender))).toEqual({ ok: true, facts: { took: 600 } });
  });

  it('⭐ a jar no house keeps is nobody\'s to empty (fail closed)', async () => {
    const { bartender, jar } = scene();
    vi.mocked(EmploymentApi.operatorsAt).mockReturnValue([]);
    expect(jar.houseOf()).toBeNull();
    expect(TestHarnessApi.actAs(bartender, () => jar.collectBy(bartender))).toEqual({ ok: false, reason: 'no-house' });
  });

  it('the jar is a container that shows what it holds', async () => {
    const { loc, patron, jar } = scene();
    giveCoin(patron, 10);
    await asGiver(patron, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new TipController()).execute({ amount: '3' } as never, ctx$)))(makeContext(patron, loc, 'tip')),
    );
    const contents = [...(jar as Stuff & Container).getContents()];
    expect(contents.some((c) => c instanceof Coin)).toBe(true);
  });

  it('the EFT route tips the on-shift server’s account (recorded)', async () => {
    const { loc, patron, bartender } = scene();
    // Both hold accounts; the patron funds theirs with cash.
    const patronAcct = await asGiver(patron, () =>
      BankingApi.openAccount('goodkin', '', BankingApi.compactCurrency()),
    );
    await asGiver(bartender, () => BankingApi.openAccount('goodkin', '', BankingApi.compactCurrency()));
    giveCoin(patron, 50);
    // Deposit isn't wired here; float the patron's account directly.
    await BankingApi.mint(patronAcct, BankingApi.money(50), "harness");

    await asGiver(patron, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new TipController()).execute({ amount: '9', eft: true } as never, ctx$)))(makeContext(patron, loc, 'tip')),
    );

    const maraAcct = await BankingApi.primaryAccountIdOf(TOLLA);
    expect(maraAcct).not.toBeNull();
    expect(asSystem(() => BankingApi.balanceOf(maraAcct!)).minor).toBe(900);
  });

  it('⭐ C46: short of coin, and only then, the tip falls through to the account transfer', async () => {
    const { loc, patron, bartender, jar } = scene();
    const patronAcct = await asGiver(patron, () =>
      BankingApi.openAccount('goodkin', '', BankingApi.compactCurrency()),
    );
    await asGiver(bartender, () => BankingApi.openAccount('goodkin', '', BankingApi.compactCurrency()));
    await BankingApi.mint(patronAcct, BankingApi.money(50), "harness");
    giveCoin(patron, 2);

    await asGiver(patron, () =>
      ((ctx$) => TestHarnessApi.actAs(ctx$.commandGiver, () => makeStuff(() => new TipController()).execute({ amount: '7' } as never, ctx$)))(makeContext(patron, loc, 'tip')),
    );

    expect(coinIn(jar)).toBe(0);
    expect(coinIn(patron)).toBe(2);
    const maraAcct = await BankingApi.primaryAccountIdOf(TOLLA);
    expect(asSystem(() => BankingApi.balanceOf(maraAcct!)).minor).toBe(700);
  });
});
