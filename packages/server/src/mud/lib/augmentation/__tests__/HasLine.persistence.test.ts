/**
 * The Exchange build W9 — the line is the character's.
 *
 *  1. ⭐ Apps and credentials are the body's own persistent state: captured
 *     into its snapshot and materialized back on the next body exactly as
 *     they were — the apps running again, nothing duplicated.
 *  2. ⭐ Another body of the same character (a shade, a circle's wire body)
 *     gets them through the fork slice `Line`; nothing it does merges back.
 *  3. The works down refuse every app but Messages, which rides the field.
 *  4. No works (no exchange pack): the free apps still install and
 *     uninstall, and nothing breaks.
 *  5. A floor app cannot be uninstalled.
 */

import '../../../../test-bootstrap';
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { HasLineMixin } from '../HasLine';
import { AetherHostMixin } from '../AetherHost';
import { CredentialWalletMixin } from '../../credential/CredentialWallet';
import { AppWorksMixin, type AppSale } from '../AppWorks';
import { PersistableMixin } from '../../persistence/Persistable';
import { ForkableMixin } from '../../persistence/Forkable';
import { HasInteractiveMixin } from '../../connection/HasInteractive';
import { ContainerMixin } from '../../spatial/Container';
import { ContainableMixin } from '../../spatial/Containable';
import { Idea } from '../../stuff/Idea';
import type { Stuff } from '../../stuff/Stuff';
import { Refusal } from '../../errors';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { BankingApi } from '../../../api/banking';
import { ParcelApi } from '../../../api/parcel';
import { PersistableApi } from '../../../api/persistable';
import { AppSettingKeys } from '../../config/AppSettings';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import TemplateApplier from '../../../platform/idea/TemplateApplier';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';
import App from '../../../platform/idea/App';
import MessagesApp from '../../../platform/idea/MessagesApp';
import type { SettlementReceipt } from '../../banking/Charge';

const WORKS = '/test/exchange/works';
const MESSAGES = '/platform/idea/app/messages';
const WALLET = '/platform/idea/app/wallet';
const CALENDAR = '/platform/idea/app/calendar';
const ME = '/platform/agent/Avatar/p1';

class Person extends HasLineMixin(
  AetherHostMixin(
    CredentialWalletMixin(
      ForkableMixin(PersistableMixin(HasInteractiveMixin(ContainerMixin(ContainableMixin(Idea))))),
    ),
  ),
) {
  /** Reach is LineReach.test's subject: this person is tuned by nature. */
  override tunedByNature(): boolean {
    return true;
  }
}

class Works extends AppWorksMixin(Idea) {
  up = true;
  override worksRefusal(app: string): Refusal | null {
    return this.up ? null : new Refusal('works-down', { app });
  }
  override async sell(_sale: AppSale): Promise<SettlementReceipt> {
    return { method: 'credential' };
  }
}

let works: Works | null;
let snapshots: Record<string, unknown>[];

function mintApp(path: string): Stuff {
  return makeStuffAtPath(() => {
    const app = path === MESSAGES ? new MessagesApp() : new App();
    if (app instanceof App) app.floor = path === MESSAGES || path === WALLET;
    if (app instanceof MessagesApp) app.ridesField = true;
    return app;
  }, path);
}

async function person(at = ME): Promise<Person> {
  const p = makeStuffAtPath(() => new Person(), at);
  await p.openLine();
  return p;
}

beforeEach(() => {
  StuffApi.clearAll();
  snapshots = [];
  works = makeStuffAtPath(() => new Works(), WORKS);
  vi.spyOn(AppApi, 'setting').mockImplementation((key: string) =>
    key === AppSettingKeys.exchangeWorksPath && works ? WORKS : '',
  );
  const singleton = StuffApi.singleton.bind(StuffApi);
  vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string) =>
    path === WORKS ? works : singleton(path)) as never);
  vi.spyOn(BankingApi, 'accountIdsOf').mockResolvedValue([]);
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => mintApp(path)) as never);
  vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue({ kind: 'group', path: '/test/groups/lounge' });
  const find = vi.fn(async (col: string, q: Record<string, unknown>) =>
    col === 'holder_snapshots' ? snapshots.filter((d) => Object.entries(q).every(([k, v]) => d[k] === v)) : [],
  );
  const save = vi.fn(async (col: string, doc: Record<string, unknown>) => {
    if (col !== 'holder_snapshots') return 'id';
    const i = snapshots.findIndex((d) => d.scope === doc.scope && d.owner === doc.owner);
    if (i >= 0) snapshots[i] = { ...doc, _id: snapshots[i]!._id };
    else snapshots.push({ ...doc, _id: String(snapshots.length + 1) });
    return 'id';
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ isConnected: () => true, save, find, findById: vi.fn(), delete: vi.fn() }) as unknown as PersistenceManager,
  );
  makeStuffAtPath(() => new TemplateApplier(), TemplateApplier.templatePath);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐ the line rides the body\'s snapshot', () => {
  it('apps, clearance and keys come back on the next body exactly as they were', async () => {
    const first = await person();
    await first.setInstalledApps([MESSAGES, WALLET, CALENDAR]);
    expect((await first.uninstall(first.getInstalledApps().find((at) => at.endsWith('/calendar'))!)).ok).toBe(true);
    first.ensureCredential('travel').register('/test/x/node');
    first.ensureCredential('key').addKey('dorm-12', 'pin-tumbler');
    await PersistableApi.capture(first);

    // A new body for the same character (a restart, the next login).
    StuffApi.unregister(first);
    const again = makeStuffAtPath(() => new Person(), ME);
    await PersistableApi.materialize(again);
    expect(again.getInstalledApps()).toEqual([MESSAGES, WALLET]);
    expect(again.getHostedApps()).toHaveLength(2);
    expect(again.getCredential('travel')?.isRegistered('/test/x/node')).toBe(true);
    expect(again.getCredential('key')?.authorize('dorm-12', 'pin-tumbler')).toBe(true);
    expect(again.getCredential('key')?.getKeys()).toHaveLength(1);
  });
});

describe('⭐ another body gets the line through the fork', () => {
  it('a shade or a wire body runs the same apps and holds the same credentials', async () => {
    const body = await person();
    await body.setInstalledApps([MESSAGES, WALLET, CALENDAR]);
    body.ensureCredential('key').addKey('dorm-12', 'pin-tumbler');
    const shade = makeStuffAtPath(() => new Person(), '/platform/agent/ShadeAvatar/p1');
    await PersistableApi.forkRuntimeState(body, shade);
    expect(shade.getInstalledApps()).toEqual([MESSAGES, WALLET, CALENDAR]);
    expect(shade.getHostedApps()).toHaveLength(3);
    expect(shade.getCredential('key')?.authorize('dorm-12', 'pin-tumbler')).toBe(true);
  });

  it('nothing the other body does merges back', async () => {
    const body = await person();
    await body.setInstalledApps([MESSAGES, WALLET, CALENDAR]);
    const shade = makeStuffAtPath(() => new Person(), '/platform/agent/ShadeAvatar/p1');
    await PersistableApi.forkRuntimeState(body, shade);
    await shade.uninstall(shade.getInstalledApps().find((at) => at.endsWith('/calendar'))!);
    shade.ensureCredential('key').addKey('vault', 'pin-tumbler');
    expect(body.hasApp('calendar')).toBe(true);
    expect(body.getCredential('key')?.authorize('vault', 'pin-tumbler') ?? false).toBe(false);
  });
});

describe('the works', () => {
  it('down: every app is refused but Messages, which rides the field', async () => {
    const p = await person();
    await p.setInstalledApps([MESSAGES, WALLET, CALENDAR]);
    const app = (key: string) => p.getHostedApps().find((a) => a.getTemplatePath()?.endsWith(key))!;
    works!.up = false;
    expect(p.appRefusal(app('calendar'))?.reason).toBe('works-down');
    expect(p.appRefusal(app('calendar'))?.facts.app).toBe('calendar');
    expect(p.appRefusal(app('messages'))).toBeNull();
    works!.up = true;
    expect(p.appRefusal(app('calendar'))).toBeNull();
  });

  it('⭐ a reloaded works is the one asked — nothing kept from the login (#191)', async () => {
    const p = await person();
    await p.setInstalledApps([MESSAGES, WALLET, CALENDAR]);
    const app = (key: string) => p.getHostedApps().find((a) => a.getTemplatePath()?.endsWith(key))!;
    const before = works!;
    // The Exchange is reloaded after this body opened its line: the old
    // works go, a new one stands at the same path, and it is down.
    StuffApi.unregister(before);
    works = makeStuffAtPath(() => new Works(), WORKS);
    works.up = false;
    expect(p.getWorks()).toBe(works);
    expect(p.appRefusal(app('calendar'))?.reason).toBe('works-down');
  });

  it('none (no exchange pack): free apps still uninstall, and nothing breaks', async () => {
    works = null;
    const p = await person();
    await p.setInstalledApps([MESSAGES, CALENDAR]);
    expect(p.getWorks()).toBeNull();
    expect((await p.uninstall(p.getInstalledApps().find((at) => at.endsWith('/calendar'))!)).ok).toBe(true);
  });
});

describe('the floor', () => {
  it('a floor app cannot be uninstalled', async () => {
    const p = await person();
    await p.setInstalledApps([MESSAGES, WALLET]);
    expect(await p.uninstall(p.getInstalledApps().find((at) => at.endsWith('/messages'))!)).toMatchObject({ ok: false, reason: 'app-floor' });
    expect(p.hasApp('messages')).toBe(true);
  });
});
