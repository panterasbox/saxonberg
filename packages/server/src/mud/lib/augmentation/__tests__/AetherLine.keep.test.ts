/**
 * The Exchange build W4 — a line is the Exchange's record.
 *
 *  1. ⭐ A person's line files after every change, and a person stood up
 *     again (a new body, a restart) finds their apps, clearance and keychain
 *     exactly as they were — nothing duplicated, the floor always there.
 *  2. A line never filed (a guest) keeps nothing.
 *  3. The works down refuse every app but Messages, which rides the field.
 *  4. No keeper (no exchange pack): a session line, and nothing breaks.
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { Body } from '../../slot/__tests__/carrying-fixture';
import { CommandGiverMixin } from '../../command/CommandGiver';
import { HasLineMixin } from '../HasLine';
import { LineKeeperMixin, type LineRecord } from '../LineKeeper';
import { Idea } from '../../stuff/Idea';
import { Refusal } from '../../errors';
import { StuffApi } from '../../../api/stuff';
import { AppApi } from '../../../api/app';
import { BankingApi } from '../../../api/banking';
import { AppSettingKeys } from '../../config/AppSettings';
import { makeStuff, stampTemplatePathForTest } from '../../security/__tests__/test-setup';
import AetherLine from '../../../platform/idea/AetherLine';
import App from '../../../platform/idea/App';
import MessagesApp from '../../../platform/idea/MessagesApp';

const KEEPER = '/test/exchange/works';
const MESSAGES = '/platform/idea/app/messages';
const WALLET = '/platform/idea/app/wallet';
const CALENDAR = '/platform/idea/app/calendar';

class Person extends HasLineMixin(CommandGiverMixin(Body)) {
  guest = false;
  override lineKey(): string | null {
    return this.guest ? null : super.lineKey();
  }
}

class FakeKeeper extends LineKeeperMixin(Idea) {
  book = new Map<string, LineRecord>();
  up = true;
  override async readLine(key: string): Promise<LineRecord | null> {
    const r = this.book.get(key);
    return r ? JSON.parse(JSON.stringify(r)) : null;
  }
  override async fileLine(key: string, record: LineRecord): Promise<void> {
    this.book.set(key, JSON.parse(JSON.stringify(record)));
  }
  override worksRefusal(app: string): Refusal | null {
    return this.up ? null : new Refusal('works-down', { app });
  }
}

let keeper: FakeKeeper | null;
function person(id: string): Person {
  const p = makeStuff(() => new Person());
  stampTemplatePathForTest(p, `/platform/agent/Avatar/${id}`);
  return p;
}

beforeEach(() => {
  StuffApi.clearAll();
  keeper = makeStuff(() => new FakeKeeper());
  vi.spyOn(AppApi, 'setting').mockImplementation((key: string) =>
    key === AppSettingKeys.exchangeWorksPath && keeper ? KEEPER : '',
  );
  vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string) =>
    path === KEEPER ? keeper : null) as never);
  vi.spyOn(BankingApi, 'accountIdsOf').mockResolvedValue([]);
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    const made = makeStuff(() =>
      path === AetherLine.TEMPLATE_PATH ? new AetherLine() : path === MESSAGES ? new MessagesApp() : new App(),
    );
    stampTemplatePathForTest(made, path);
    if (made instanceof AetherLine) {
      made.floorApps = [MESSAGES, WALLET];
      await made.setInstalledApps([MESSAGES, WALLET, CALENDAR]);
    }
    if (made instanceof MessagesApp) made.ridesField = true;
    return made;
  }) as never);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('a line is the Exchange\'s record', () => {
  it('files on open, and a person stood up again finds apps, clearance and keys as they were', async () => {
    const first = person('p1');
    await first.openLine();
    const line = first.getLine()!;
    expect(keeper!.book.get('p1')?.installedApps).toEqual([MESSAGES, WALLET, CALENDAR]);
    // Change it: uninstall Calendar, register a stop, issue a key.
    expect((await line.uninstall('calendar')).ok).toBe(true);
    line.ensureCredential('travel').register('/world/x/node');
    line.ensureCredential('key').addKey('dorm-12', 'pin-tumbler');
    await line.keep();

    // A new body for the same player (a restart, the next login).
    StuffApi.destruct(first);
    const again = person('p1');
    await again.openLine();
    const back = again.getLine()!;
    expect(back.getInstalledApps()).toEqual([MESSAGES, WALLET]);
    expect(back.getHostedApps()).toHaveLength(2);
    expect(back.getCredential('travel')?.isRegistered('/world/x/node')).toBe(true);
    expect(back.getCredential('key')?.authorize('dorm-12', 'pin-tumbler')).toBe(true);
    expect(back.getCredential('key')?.getKeys()).toHaveLength(1);
  });

  it('the floor comes back whatever the record says', async () => {
    keeper!.book.set('p2', { subscriber: 'p2', installedApps: [CALENDAR], credentials: [] });
    const p = person('p2');
    await p.openLine();
    expect(p.getLine()!.getInstalledApps()).toEqual(expect.arrayContaining([MESSAGES, WALLET, CALENDAR]));
  });

  it('a guest\'s line files nothing', async () => {
    const g = person('g1');
    g.guest = true;
    await g.openLine();
    await g.getLine()!.uninstall('calendar');
    expect(keeper!.book.size).toBe(0);
  });

  it('the works down refuse every app but Messages', async () => {
    const p = person('p3');
    await p.openLine();
    const line = p.getLine()!;
    const app = (key: string) => line.getHostedApps().find((a) => a.getTemplatePath()?.endsWith(key))!;
    keeper!.up = false;
    expect(line.appRefusal(app('calendar'))?.reason).toBe('works-down');
    expect(line.appRefusal(app('calendar'))?.facts.app).toBe('calendar');
    expect(line.appRefusal(app('messages'))).toBeNull();
    keeper!.up = true;
    expect(line.appRefusal(app('calendar'))).toBeNull();
  });

  it('no keeper: a session line, and nothing breaks', async () => {
    keeper = null;
    const p = person('p4');
    await p.openLine();
    expect(p.getLine()!.getKeeper()).toBeNull();
    expect((await p.getLine()!.uninstall('calendar')).ok).toBe(true);
  });

  it('the floor cannot be uninstalled', async () => {
    const p = person('p5');
    await p.openLine();
    const done = await p.getLine()!.uninstall('messages');
    expect(done).toMatchObject({ ok: false, reason: 'app-floor' });
    expect(p.getLine()!.hasApp('messages')).toBe(true);
  });
});
