/**
 * The Exchange build W5 — installing is buying.
 *
 *  1. ⭐ Every refusal comes before any money moves: an unaffordable app and
 *     a priced app with no Exchange sell nothing and install nothing.
 *  2. An owned app is bought once: uninstalling keeps the license, so
 *     reinstalling is free.
 *  3. ⭐ A subscription past its term renews ONCE at first use when the
 *     account covers it, and lapses (installed, refusing) when it does not —
 *     one attempt per term, never a double charge across a boundary.
 *  4. `apps install` on a lapsed subscription is the renewal.
 *  5. ⭐ A shade cannot spend (R8): a priced install is refused before any
 *     money moves, and its renewals are not attempted.
 *
 * W9: the line is the character's — the person holds the apps and the
 * licenses itself; there is no separate line object.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Body } from '../../slot/__tests__/carrying-fixture';
import { CommandGiverMixin } from '../../command/CommandGiver';
import { HasLineMixin } from '../HasLine';
import { AetherHostMixin } from '../AetherHost';
import { CredentialWalletMixin } from '../../credential/CredentialWallet';
import { AppWorksMixin, type AppSale } from '../AppWorks';
import { PersistableApi } from '../../../api/persistable';
import { ExecutionContextApi } from '../../../api/execution-context';
import { Idea } from '../../stuff/Idea';
import { Refusal } from '../../errors';
import { StuffApi } from '../../../api/stuff';
import { SocialApi } from '../../../api/social';
import { AppApi } from '../../../api/app';
import { BankingApi } from '../../../api/banking';
import { TemplateApi } from '../../../api/template';
import { WorldClockApi } from '../../../api/worldclock';
import { MixinApi } from '../../../api/mixin';
import { AppSettingKeys } from '../../config/AppSettings';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import App from '../../../platform/idea/App';
import type { StoreApp } from '../../../platform/idea/AppStore';
import type { SettlementReceipt } from '../../banking/Charge';

const KEEPER = '/test/exchange/works';
const NOTES = '/test/exchange/app/notes';
const PLUS = '/test/exchange/app/plus';
const PRO = '/test/exchange/app/pro';
const DAY = 86_400;

const STORE: StoreApp[] = [
  { key: 'testbed-notes', listing: '/test/apps/testbed-notes', path: NOTES, price: 10, license: 'owned', termDays: 0, publisher: '/test/exchange/publisher' },
  { key: 'testbed-plus', listing: '/test/apps/testbed-plus', path: PLUS, price: 10, license: 'subscription', termDays: 30, publisher: '/test/exchange/publisher' },
  { key: 'testbed-pro', listing: '/test/apps/testbed-pro', path: PRO, price: 10, license: 'subscription', termDays: 30, publisher: '/test/exchange/publisher' },
];

class Person extends HasLineMixin(AetherHostMixin(CredentialWalletMixin(CommandGiverMixin(Body)))) {
  /** Reach is LineReach.test's subject: this person is tuned by nature. */
  override tunedByNature(): boolean {
    return true;
  }
}

class Exchange extends AppWorksMixin(Idea) {
  sales: AppSale[] = [];
  balance = 10000; // minor — 100 zorkmids
  /** Set: the settlement posts, then this throws (a creditor's record that fails). */
  failAfterPosting = false;
  override async sell(sale: AppSale): Promise<SettlementReceipt> {
    if (this.balance < sale.price.minor) throw new Refusal('insufficient-funds', {});
    // A real settlement awaits the ledger: let overlapping callers interleave.
    await new Promise((r) => setTimeout(r, 1));
    this.balance -= sale.price.minor;
    this.sales.push(sale);
    if (this.failAfterPosting) throw new Error('recordRepayment failed');
    return { method: 'credential' };
  }
}

let exchange: Exchange | null;
let now = 1_000_000;
/** Who is acting: the settlement charges the ACTOR, so a person buys by their own act. */
let actor: Person | null = null;

async function person(id: string): Promise<{ me: Person; line: Person }> {
  const me = makeStuff(() => new Person());
  stampTemplatePathForTest(me, `/platform/agent/Avatar/${id}`);
  actor = me;
  await me.openLine();
  return { me, line: me };
}

beforeEach(() => {
  StuffApi.clearAll();
  actor = null;
  vi.spyOn(ExecutionContextApi, 'getActor').mockImplementation((() => actor) as never);
  now = 1_000_000;
  exchange = makeStuff(() => new Exchange());
  vi.spyOn(WorldClockApi, 'getNow').mockImplementation(() => ({ value: now }) as never);
  vi.spyOn(AppApi, 'setting').mockImplementation((key: string) =>
    key === AppSettingKeys.exchangeWorksPath && exchange ? KEEPER : '',
  );
  vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string) =>
    path === KEEPER ? exchange : null) as never);
  vi.spyOn(BankingApi, 'accountIdsOf').mockResolvedValue([]);
  vi.spyOn(BankingApi, 'compactCurrency').mockReturnValue('zorkmid' as never);
  vi.spyOn(BankingApi, 'canSettle').mockImplementation(async (m) => (exchange?.balance ?? 0) >= m.minor);
  vi.spyOn(PersistableApi, 'captureHostOf').mockResolvedValue(undefined as never);
  vi.spyOn(SocialApi, 'clearApp').mockResolvedValue(undefined);
  vi.spyOn(TemplateApi, 'appStore').mockReturnValue({
    published: async () => STORE,
    lookup: async (typed: string) => {
      const found = STORE.find((a) => a.key === typed || a.listing === typed);
      return found ? { kind: 'one', one: found } : { kind: 'none', offered: [] };
    },
  } as never);
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    const made = makeStuff(() => new App());
    stampTemplatePathForTest(made, path);
    return made;
  }) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('installing is buying', () => {
  it('quotes the price, and the install pays it once', async () => {
    const { line } = await person('a');
    const quote = await line.quoteInstall(NOTES);
    expect(quote).toMatchObject({ ok: true, already: false, renewal: false });
    expect(quote.ok && quote.due?.minor).toBe(1000);
    expect((await line.install(NOTES)).ok).toBe(true);
    expect(exchange!.sales).toHaveLength(1);
    expect(exchange!.sales[0]).toMatchObject({ listing: 'testbed-notes', publisher: STORE[0]!.publisher });
    expect(line.hasApp('notes')).toBe(true);
  });

  it('⭐ two packs listing a `clock`: two licenses, by path; the store prints each by its shortest suffix (paths W4)', async () => {
    const CLOCK_A = '/test/exchange/app/clock';
    const CLOCK_B = '/test/ice/app/clock';
    STORE.push(
      { key: 'clock', listing: '/platform/apps/clock', path: CLOCK_A, price: 10, license: 'owned', termDays: 0, publisher: '/test/exchange/publisher' },
      { key: 'clock', listing: '/trade/ice/apps/clock', path: CLOCK_B, price: 10, license: 'owned', termDays: 0, publisher: '/test/exchange/publisher' },
    );
    try {
      const { line } = await person('clock');
      expect((await line.install(CLOCK_B)).ok).toBe(true);
      expect(exchange!.sales[0]).toMatchObject({ listing: 'ice/apps/clock' });
      // The other clock is still for sale: buying one licensed only itself.
      const other = await line.quoteInstall(CLOCK_A);
      expect(other.ok && other.due?.minor).toBe(1000);
      expect(line.licenseStates().map((l) => l.listing)).toEqual(['ice/apps/clock']);
      expect((await line.offered()).map((o) => o.key)).toContain('platform/apps/clock');
    } finally {
      STORE.splice(3);
    }
  });

  it('⭐ unaffordable: refused before any money moves, and nothing installs', async () => {
    exchange!.balance = 300;
    const { line } = await person('b');
    const done = await line.install(NOTES);
    expect(done).toMatchObject({ ok: false, reason: 'app-unaffordable' });
    expect(exchange!.sales).toHaveLength(0);
    expect(exchange!.balance).toBe(300);
    expect(line.hasApp('notes')).toBe(false);
  });

  it('a priced app with no Exchange sells nothing', async () => {
    exchange = null;
    const { line } = await person('c');
    expect(await line.install(NOTES)).toMatchObject({ ok: false, reason: 'no-exchange' });
    expect(line.hasApp('notes')).toBe(false);
  });

  it('owned: uninstall keeps the license, so reinstalling is free', async () => {
    const { line } = await person('d');
    await line.install(NOTES);
    expect((await line.uninstall(line.getInstalledApps().find((at) => at.endsWith('/notes'))!)).ok).toBe(true);
    const quote = await line.quoteInstall(NOTES);
    expect(quote.ok && quote.due).toBeNull();
    expect((await line.install(NOTES)).ok).toBe(true);
    expect(exchange!.sales).toHaveLength(1);
  });
});

describe('a subscription', () => {
  it('⭐ funded past its term: renews once at first use, through now + term', async () => {
    const { line } = await person('e');
    await line.install(PLUS);
    expect(exchange!.sales).toHaveLength(1);
    now += 31 * DAY;
    expect(line.hasRenewalDue()).toBe(true);
    await line.renewDue();
    await line.renewDue(); // a second read across the same boundary
    expect(exchange!.sales).toHaveLength(2);
    expect(line.getCredential('license')?.get('/test/apps/testbed-plus')?.paidThroughS).toBe(now + 30 * DAY);
    expect(line.hasRenewalDue()).toBe(false);
  });

  it('⭐ unfunded past its term: one attempt, then installed and refusing', async () => {
    const { line } = await person('f');
    await line.install(PLUS);
    exchange!.balance = 0;
    now += 31 * DAY;
    await line.renewDue();
    await line.renewDue();
    expect(exchange!.sales).toHaveLength(1);
    expect(line.hasApp('plus')).toBe(true);
    const app = line.getHostedApps().find((a) => a.getTemplatePath() === PLUS)!;
    expect(line.appRefusal(app)?.reason).toBe('license-lapsed');
    expect(line.hasRenewalDue()).toBe(false);
  });

  it('`apps install` on a lapsed subscription is the renewal', async () => {
    const { line } = await person('g');
    await line.install(PLUS);
    exchange!.balance = 0;
    expect(await line.setLicenseTerm('testbed-plus', now - 1)).toBe(true);
    await line.renewDue();
    exchange!.balance = 5000;
    const quote = await line.quoteInstall(PLUS);
    expect(quote).toMatchObject({ ok: true, renewal: true });
    expect((await line.install(PLUS)).ok).toBe(true);
    expect(exchange!.sales).toHaveLength(2);
    const app = line.getHostedApps().find((a) => a.getTemplatePath() === PLUS)!;
    expect(line.appRefusal(app)).toBeNull();
  });

  it('the royalty goes to the makers of the carriers the line reached through', async () => {
    const { me, line } = await person('h');
    vi.spyOn(me, 'lineReach').mockReturnValue({ ok: () => true, makers: () => ['hollis'] } as never);
    await line.install(NOTES);
    expect(exchange!.sales[0]!.makers).toEqual(['hollis']);
  });
});

describe('⭐ a shade cannot spend (R8)', () => {
  it('a priced install is refused before any money moves', async () => {
    const { me } = await person('s1');
    vi.spyOn(MixinApi, 'isIncorporeal').mockImplementation(((o: unknown) => o === me) as never);
    expect(await me.install(NOTES)).toMatchObject({ ok: false, reason: 'shade-cannot-spend' });
    expect(exchange!.sales).toHaveLength(0);
    expect(me.hasApp('notes')).toBe(false);
  });

  it('its renewals are not attempted: the subscription reads lapsed until it has a body', async () => {
    const { me } = await person('s2');
    await me.install(PLUS);
    now += 31 * DAY;
    vi.spyOn(MixinApi, 'isIncorporeal').mockImplementation(((o: unknown) => o === me) as never);
    await me.renewDue();
    expect(exchange!.sales).toHaveLength(1);
    const app = me.getHostedApps().find((a) => a.getTemplatePath() === PLUS)!;
    expect(me.appRefusal(app)?.reason).toBe('license-lapsed');
    // Back in a body, the renewal is attempted.
    vi.mocked(MixinApi.isIncorporeal).mockReturnValue(false);
    await me.renewDue();
    expect(exchange!.sales).toHaveLength(2);
  });
});

describe('⭐ money moves only by the buyer\'s own act, and is never misreported', () => {
  it('another person\'s act cannot charge this line', async () => {
    const { me } = await person('m1');
    const { me: other } = await person('m2');
    actor = other;
    expect(await me.install(NOTES)).toMatchObject({ ok: false, reason: 'app-unaffordable' });
    expect(exchange!.sales).toHaveLength(0);
  });

  it('a renewal is not attempted at login (no act of the person): it waits for their next command', async () => {
    const { me } = await person('m3');
    await me.install(PLUS);
    now += 31 * DAY;
    actor = null;
    await me.renewDue();
    expect(exchange!.sales).toHaveLength(1);
    expect(me.hasRenewalDue()).toBe(true);
    actor = me;
    await me.renewDue();
    expect(exchange!.sales).toHaveLength(2);
  });

  it('⭐ an error after the money moved is never reported as "nothing was charged"', async () => {
    const { me } = await person('m4');
    exchange!.failAfterPosting = true;
    await expect(me.install(NOTES)).rejects.toThrow(/recordRepayment failed/);
    expect(exchange!.sales).toHaveLength(1);
  });

  it('⭐ two overlapping renewals buy each term once', async () => {
    const { me } = await person('m5');
    await me.install(PLUS);
    await me.install(PRO);
    now += 31 * DAY;
    await Promise.all([me.renewDue(), me.renewDue()]);
    expect(exchange!.sales).toHaveLength(4);
  });
});

describe('⭐ #191 — the line answers to its own', () => {
  it("another Stuff holding a reference cannot change a person's apps or line", async () => {
    const { line } = await person('g1');
    const stranger = makeStuff(() => new Exchange());
    const asStranger = <T>(fn: () => T): T =>
      ExecutionContextApi.runRoot(stranger, 'hasline.test', fn, { acting: { system: 'test' } });
    expect(() => asStranger(() => line.install(NOTES))).toThrow(/denied install/);
    expect(() => asStranger(() => line.installApp(NOTES))).toThrow(/denied installApp/);
    expect(() => asStranger(() => line.setInstalledApps([]))).toThrow(/denied setInstalledApps/);
    expect(() => asStranger(() => line.uninstallApp(NOTES))).toThrow(/denied uninstallApp/);
    expect(() => asStranger(() => line.renewDue())).toThrow(/denied renewDue/);
    expect(line.hasApp('notes')).toBe(false);
  });

  it('uninstall names the app by its FULL path — a leaf two roots share is two apps', async () => {
    const { line } = await person('g2');
    const other = '/test/elsewhere/app/notes';
    await line.installApp(NOTES);
    await line.installApp(other);
    expect((await line.uninstall(other)).ok).toBe(true);
    expect(line.getInstalledApps()).toEqual([NOTES]);
  });

  it('the price said yes to is the price paid: moved since the prompt, nothing is bought and the new quote comes back', async () => {
    const { line } = await person('g3');
    const asked = await line.quoteInstall(NOTES);
    if (!asked.ok) throw new Error('no quote');
    STORE[0] = { ...STORE[0]!, price: 15 };
    try {
      const moved = await line.install(NOTES, asked.due);
      expect(moved).toMatchObject({ ok: false, moved: { ok: true } });
      expect(exchange!.sales).toHaveLength(0);
      expect(line.hasApp('notes')).toBe(false);
      const again = moved.ok ? null : moved.moved;
      expect(again?.due?.minor).toBe(1500);
      expect((await line.install(NOTES, BankingApi.money(15))).ok).toBe(true);
      expect(exchange!.sales[0]?.price.minor).toBe(1500);
    } finally {
      STORE[0] = { ...STORE[0]!, price: 10 };
    }
  });

  it('the works are found again where money moves — a replaced Exchange is the one that sells', async () => {
    const { line } = await person('g4');
    const replaced = makeStuff(() => new Exchange());
    exchange = replaced;
    expect((await line.install(NOTES)).ok).toBe(true);
    expect(replaced.sales).toHaveLength(1);
  });
});
