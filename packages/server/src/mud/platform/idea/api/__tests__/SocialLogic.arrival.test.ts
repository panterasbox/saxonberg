/**
 * The sign-in screen (the inbox build, D10) — one call says what waited, on
 * the connection that arrived, over the kept transport's in-memory fake and
 * the shipped news and reason rows, with a real line and real apps.
 *
 *   - nothing to say prints nothing;
 *   - ⭐ one screen: the news in full, newest first and at most eight, then
 *     the counts, then the phone; a line told in full is read, a count is not;
 *   - ⭐ what an app files as its person comes in is counted, not printed;
 *   - another window is told only what is new since;
 *   - ⭐ a token's connection is told no screen and reads nothing; a
 *     connection that crossed into another body is not told twice;
 *   - ⭐ nobody else asks for it, and nobody else reads or marks the inbox.
 */

import '../../../../../test-bootstrap';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { parse as parseYaml } from 'yaml';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SocialApi } from '../../../../api/social';
import { SocialLogic } from '../SocialLogic';
import App from '../../App';
import MessagesApp from '../../MessagesApp';
import type Interactive from '../../Interactive';
import { HasInteractiveMixin } from '../../../../lib/connection/HasInteractive';
import { SensorMixin } from '../../../../lib/message/Sensor';
import { HasLineMixin } from '../../../../lib/augmentation/HasLine';
import { AetherHostMixin } from '../../../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../../../lib/credential/CredentialWallet';
import { ForkableMixin } from '../../../../lib/persistence/Forkable';
import { SubjectSubscriberMixin } from '../../../../lib/forum/SubjectSubscriber';
import { Template } from '../../../../lib/stuff/Template';
import Good from '../../../../lib/stuff/Good';
import type { StoredDocument } from '../../../../lib/document/StoredDocument';
import { AccessApi } from '../../../../api/access';
import { AppApi } from '../../../../api/app';
import { CommandApi } from '../../../../api/command';
import { ContractApi } from '../../../../api/contract';
import { CourtApi } from '../../../../api/court';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { DocumentApi } from '../../../../api/document';
import { EmploymentApi } from '../../../../api/employment';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { FloorApi } from '../../../../api/floor';
import { MessageApi } from '../../../../api/message';
import { ModuleApi } from '../../../../api/module';
import { Mml } from '../../../../api/mml';
import { ParcelApi } from '../../../../api/parcel';
import { PersistableApi } from '../../../../api/persistable';
import { PlayerApi } from '../../../../api/player';
import { PressApi } from '../../../../api/press';
import { User } from '../../../../lib/identity/User';
import { Release } from '../../../../lib/press/Release';
import { SandboxApi } from '../../../../api/sandbox';
import { StuffApi } from '../../../../api/stuff';
import { SubscriptionApi } from '../../../../api/subscription';
import { makeStuff, stampTemplatePathForTest } from '../../../../lib/security/__tests__/test-setup';
import { installKeptFake } from '../../../../lib/document/__tests__/kept-fake';

const AVA = '/platform/agent/Avatar/ava';
const MESSAGES = '/platform/idea/app/messages';
const HELLO = '/test/pack/idea/app/hello';
const CONTENT = join(process.cwd(), '../content/platform/content');
const yaml = (at: string): Record<string, unknown> => parseYaml(readFileSync(join(CONTENT, at), 'utf8')) as Record<string, unknown>;
const under = (dir: string): Map<string, Record<string, unknown>> =>
  new Map(
    (readdirSync(join(CONTENT, dir), { recursive: true }) as string[])
      .filter((f) => f.endsWith('.yaml'))
      .map((f) => [f.slice(f.lastIndexOf('/') + 1, -5), yaml(`${dir}/${f}`)]),
  );
const NEWS = under('news');
const REASONS = under('reasons').set('hired', { topic: 'system', says: "You've been appointed." });
const APPS: Record<string, Record<string, unknown>> = {
  [MESSAGES]: yaml('platform/idea/app/messages.yaml').data as Record<string, unknown>,
  [HELLO]: { appName: 'Hello', notifications: { hi: { reason: '/test/pack/reasons/hi', when: 'reached' } } },
};

/** The account each person plays from, once a test gives them one. */
const accounts = new Map<object, { _id: string; createdAt: Date }>();

class Person extends SubjectSubscriberMixin(HasLineMixin(AetherHostMixin(CredentialWalletMixin(HasInteractiveMixin(ForkableMixin(Good)))))) {
  identity = '';
  override tunedByNature(): boolean {
    return true;
  }
  override getIdentityPath(): string {
    return this.identity;
  }
  getUser(): { _id: string; createdAt: Date } | undefined {
    return accounts.get(this);
  }
}

class Online extends HasInteractiveMixin(SensorMixin(Good)) {
  identity = '';
  override getIdentityPath(): string {
    return this.identity;
  }
}

interface Window {
  it: Interactive;
  heard: string[];
}

let people: Record<string, Person>;

async function person(id: string, apps: string[] = [MESSAGES]): Promise<Person> {
  const p = makeStuff(() => new Person()) as unknown as Person;
  p.identity = `/platform/agent/Avatar/${id}`;
  people[id] = p;
  await p.setInstalledApps(apps);
  return p;
}

/** A connection `p` plays by; `token` for one an access token opened. */
function connection(p: Person, token = false): Window {
  const heard: string[] = [];
  let arrival = 'ahead';
  const it = {
    getArrival: () => arrival,
    setArrival: (stage: string) => void (arrival = stage),
    isAttended: () => !token,
    isDestroyed: () => false,
    getHolder: () => p,
    getGrant: () => (token ? {} : null),
    sendMessage: (f: { body: string; tags?: string[] }) => {
      expect(f.tags).toContain('privacy:private');
      heard.push(Mml.stripTags(f.body));
    },
  };
  p.addInteractive(it as unknown as Interactive);
  return { it: it as unknown as Interactive, heard };
}

const asSelf = <T>(who: object, act: () => Promise<T>): Promise<T> =>
  ExecutionContextApi.run(null, who as never, 'act', undefined, async () => act()) as Promise<T>;
const arrive = (p: Person, w: Window, since: number | null = null): Promise<number | null> =>
  asSelf(p, () => p.tellArrival(w.it, since));

/** `p` at play in a window of their own. */
function online(p: Person): Person {
  const body = makeStuff(() => new Online()) as unknown as Person & Online;
  body.identity = p.identity;
  body.addInteractive({ isAttended: () => true, getArrival: () => 'told' } as unknown as Interactive);
  return body;
}

class Press {}
class Forums {}
class Floor {}
class Employment {}
const mention = (who = 'Bo'): Promise<void> =>
  asSelf(new Forums(), () =>
    SocialApi.notice(AVA, { kind: '/platform/news/mentions', reason: 'notify-mentioned', facts: { who, where: '#floor' } }),
  );
const law = (n: number): Promise<void> =>
  asSelf(new Floor(), () => SocialApi.notice(AVA, { kind: '/platform/news/bills', reason: 'floor-notice-law', facts: { n } }));
const hired = (): Promise<void> =>
  asSelf(new Employment(), () =>
    SocialApi.message(AVA, { who: "Dave's Bar", reason: 'hired', facts: {} }),
  );
/** File `what` while nobody plays Ava, as her sign-in finds it. */
async function away(...what: (() => Promise<void>)[]): Promise<void> {
  const { ava } = people;
  delete people.ava;
  for (const file of what) {
    clock += 1_000;
    await file();
  }
  if (ava) people.ava = ava;
  clock += 1_000;
}

let clock: number;

beforeEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  ModuleApi._stampForTest(Forums, '/platform/idea/api/ForumsLogic#ForumsLogic');
  ModuleApi._stampForTest(Floor, '/platform/idea/api/FloorLogic#FloorLogic');
  ModuleApi._stampForTest(Employment, '/platform/idea/api/EmploymentLogic#EmploymentLogic');
  ModuleApi._stampForTest(SocialLogic, '/platform/idea/api/SocialLogic#SocialLogic');
  installKeptFake();
  people = {};
  clock = 1_000_000;
  vi.spyOn(Date, 'now').mockImplementation(() => clock);
  vi.spyOn(DocumentApi, 'shippedOfKind').mockImplementation(async (_kind, at) =>
    [...NEWS]
      .map(([name, data]) => ({ getPath: () => `/platform/news/${name}`, getData: () => data }) as unknown as StoredDocument)
      .filter((d) => at === undefined || d.getPath() === at),
  );
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    const app = makeStuff(() => (path === MESSAGES ? new MessagesApp() : new App()));
    stampTemplatePathForTest(app, path);
    Object.assign(app, APPS[path]);
    return app;
  }) as never);
  vi.spyOn(Template, 'findByPath').mockImplementation((async (p: string) => (APPS[p] ? { data: APPS[p] } : null)) as never);
  const reasons = CommandApi.reasons();
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => {
    const row = code === '/test/pack/reasons/hi' ? { topic: 'session.notice', says: 'Good morning.' } : REASONS.get(code);
    if (row === undefined) return null;
    const reason = reasons.parse(row, `/platform/reasons/x/${code.slice(code.lastIndexOf('/') + 1)}`);
    expect(reason.mismatch(facts)).toBeNull();
    return { line: reason.say(facts), topic: reason.getTopic() };
  });
  vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
  vi.spyOn(PlayerApi, 'isAvatarIdentityPath').mockImplementation((p) => typeof p === 'string' && p.startsWith('/platform/agent/Avatar/'));
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(false);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((id) => people[id] as never);
  vi.spyOn(PlayerApi, 'touchEstate').mockResolvedValue({ state: 'active', vacated: [], reclaimedMinor: 0, escheatedMinor: 0 });
  vi.spyOn(SandboxApi, 'activeBodyFor').mockReturnValue(null as never);
  vi.spyOn(ParcelApi, 'homePathFor').mockImplementation((p) =>
    p === '/platform/agent/Avatar/guest' ? null : `/home/${String(p).slice(String(p).lastIndexOf('/') + 1)}`,
  );
  vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
  vi.spyOn(PersistableApi, 'storedField').mockResolvedValue(undefined);
  vi.spyOn(PersistableApi, 'captureHostOf').mockResolvedValue(undefined as never);
  vi.spyOn(SubscriptionApi, 'poke').mockImplementation(() => undefined);
  vi.spyOn(AccessApi, 'readersOf').mockResolvedValue({ mode: 'public' } as Awaited<ReturnType<typeof AccessApi.readersOf>>);
  vi.spyOn(AppApi, 'scheduledReboot').mockReturnValue(null);
  vi.spyOn(EmploymentApi, 'waitingOn').mockResolvedValue([]);
  vi.spyOn(CourtApi, 'waitingOn').mockResolvedValue([]);
  vi.spyOn(FloorApi, 'settleBillsOf').mockResolvedValue(undefined);
  vi.spyOn(ContractApi, 'settleClaimsOf').mockResolvedValue(undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐ headlines and alerts (D4)', () => {
  const EXEC = '/compact/executive/organization/press';
  let up: Release[];
  const release = (id: string, headline: string, over: { kind?: 'security' | 'changelog'; at?: number; body?: string } = {}): Release =>
    Release.of(`${EXEC}/feed/${id}`, EXEC, {
      releaseId: id, kind: over.kind ?? 'changelog', headline, body: over.body ?? '', author: '', publishedAtS: 1, publishedAtMs: 1,
      expiresAtS: 0, pinned: false, retracted: false, visibility: null, source: '', signInSinceMs: over.at ?? clock,
    });
  /** `id`, a character of the account `u1`, made at `since`. */
  async function member(id: string, since = 0): Promise<Person> {
    const p = await person(id);
    accounts.set(p, { _id: 'u1', createdAt: new Date(since) });
    return p;
  }

  beforeEach(() => {
    accounts.clear();
    up = [];
    vi.mocked(PlayerApi.isAvatarStuff).mockReturnValue(true);
    vi.spyOn(PlayerApi, 'avatarsOfUser').mockImplementation(() => Object.values(people) as never);
    vi.spyOn(User, 'findById').mockResolvedValue({ compactCharacterId: () => 'ava' } as never);
    vi.spyOn(PressApi, 'onSignIn').mockImplementation(() => up);
    vi.spyOn(PressApi, 'rowFor').mockImplementation(async (r) => PressApi.toRow(r));
  });

  it('⭐ a headline is shown once to the account: at most three, and not on its second character', async () => {
    const ava = await member('ava');
    up = [4, 3, 2, 1].map((n) => release(`h${n}`, `Week ${n}`, { at: n * 1_000 }));
    const w = connection(ava);
    await arrive(ava, w);
    expect(w.heard[0]).toBe(
      ['While you were away', '', 'Headlines', '  Week 4 (`press`)', '  Week 3 (`press`)', '  Week 2 (`press`)', '  1 more. (`press`)'].join('\n'),
    );
    const bea = await member('bea');
    const again = connection(bea);
    await arrive(bea, again);
    expect(again.heard).toEqual([]);
    expect(DiagnosticApi.record).not.toHaveBeenCalled();
  });

  it('⭐ an alert heads the news and the inbox, by its number, at each sign-in until it is read; then on no character', async () => {
    const ava = await member('ava');
    await away(() => law(7));
    up = [release('s1', 'Change your password.', { kind: 'security', body: 'It was used <b>elsewhere</b>.' })];
    const w = connection(ava);
    await arrive(ava, w);
    expect(w.heard[0]).toBe(
      ['While you were away', '', 'News', '  ! Security: Change your password. (`inbox read 1`)', '  Your bill 7 is law.'].join('\n'),
    );
    const next = connection(ava);
    await arrive(ava, next);
    expect(next.heard[0]).toContain('! Security');
    expect(await asSelf(ava, () => ava.inboxState())).toMatchObject({ unread: 1, total: 1, alerts: 1 });
    expect(await asSelf(ava, () => ava.readInbox('all'))).toEqual({ ok: true, marked: null, alertsLeft: 1 });
    const { entries } = await asSelf(ava, () => ava.inbox());
    expect(entries.map((n) => n.line().toString())).toEqual(['Security: Change your password.', 'Your bill 7 is law.']);
    const read = await asSelf(ava, () => ava.readInbox('1'));
    expect(read).toMatchObject({ ok: true, marked: 1 });
    expect(read.ok && read.full?.text.toString()).toBe('It was used <b>elsewhere</b>.');
    const bea = await member('bea');
    const there = connection(bea);
    await arrive(bea, there);
    expect(there.heard).toEqual([]);
    expect(await asSelf(bea, () => bea.inboxState())).toMatchObject({ alerts: 0 });
  });

  it('⭐ a newcomer is told neither: only what went up since their account was made', async () => {
    const ava = await member('ava', 5_000);
    up = [release('s1', 'Old alert', { kind: 'security', at: 4_000 }), release('h1', 'Old headline', { at: 4_000 })];
    const w = connection(ava);
    await arrive(ava, w);
    expect(w.heard).toEqual([]);
    expect(await asSelf(ava, () => ava.inboxState())).toMatchObject({ alerts: 0, total: 0 });
  });

  it('another window hears only an alert put up since', async () => {
    const ava = await member('ava');
    up = [release('s1', 'First', { kind: 'security' })];
    clock += 1_000;
    const since = await arrive(ava, connection(ava));
    clock += 1_000;
    const second = connection(ava);
    await arrive(ava, second, since);
    expect(second.heard).toEqual([]);
    up = [release('s2', 'Second', { kind: 'security' }), ...up];
    const third = connection(ava);
    await arrive(ava, third, since);
    // The first window still shows First as 1.
    expect(third.heard[0]).toContain('! Security: Second (`inbox read 2`)');
    expect(third.heard[0]).not.toContain('First');
  });

  it('⭐ the numbers it prints open what they were printed beside: two alerts, read by both numbers, are both read', async () => {
    const ava = await member('ava');
    await away(() => law(7));
    up = [release('b', 'B', { kind: 'security', body: 'about b' }), release('a', 'A', { kind: 'security', body: 'about a' })];
    const w = connection(ava);
    await arrive(ava, w);
    expect(w.heard[0]).toContain('! Security: B (`inbox read 1`)');
    expect(w.heard[0]).toContain('! Security: A (`inbox read 2`)');
    const read = async (which: string): Promise<string | undefined> => {
      const answer = await asSelf(ava, () => ava.readInbox(which));
      return answer.ok ? answer.full?.text.toString() : answer.reason;
    };
    expect(await read('1')).toBe('about b');
    // The open card keeps the numbers that are left, and what follows the alerts.
    const card = await asSelf(ava, () => ava.notificationsCard('inbox'));
    expect(card.inbox.entries.map((e) => [e.text, e.reads])).toEqual([
      ['Security: A', 'inbox read 2'],
      ['Your bill 7 is law.', 'inbox read 3'],
    ]);
    expect(await read('2')).toBe('about a');
    expect(await asSelf(ava, () => ava.inboxState())).toMatchObject({ alerts: 0 });
    // Said again if asked again, and nothing else is marked for it.
    expect(await read('1')).toBe('about b');
    // Listed afresh, they are gone and the count starts again.
    expect((await asSelf(ava, () => ava.inbox())).entries.map((n) => n.line().toString())).toEqual(['Your bill 7 is law.']);
    expect(await read('1')).toBeUndefined();
    expect(await read('2')).toBe('inbox-no-entry');
  });

  it('⭐ an alert told as it goes up opens that alert, whatever has gone up since', async () => {
    const ava = await member('ava');
    up = [release('b', 'B', { kind: 'security', body: 'about b' }), release('a', 'A', { kind: 'security', body: 'about a' })];
    const runs: string[] = [];
    const body = online(ava);
    vi.spyOn(PlayerApi, 'connectedAvatars').mockReturnValue([body] as never);
    vi.spyOn(MessageApi, 'scene').mockImplementation((() => {
      const b: Record<string, unknown> = {};
      for (const k of ['topic', 'tags', 'toSelf', 'send']) b[k] = () => b;
      b.payload = (p: { opens: { runs: string } }) => (runs.push(p.opens.runs), b);
      return b;
    }) as never);
    ModuleApi._stampForTest(Press, '/platform/idea/api/PressLogic#PressLogic');
    await asSelf(new Press(), () => SocialApi.onSignInChanged({ path: up[1]!.getPath(), headline: 'A', alert: true }, true));
    expect(runs).toEqual([`inbox read ${up[1]!.getPath()}`]);
    const answer = await asSelf(ava, () => ava.readInbox(runs[0]!.slice('inbox read '.length)));
    expect(answer.ok && answer.full?.text.toString()).toBe('about a');
    expect(await asSelf(ava, () => ava.inboxState())).toMatchObject({ alerts: 1 });
    // Only an alert that is up is named so.
    expect(await asSelf(ava, () => ava.readInbox(`${EXEC}/feed/none`))).toMatchObject({ ok: false, reason: 'inbox-no-entry' });
  });
});

describe('⭐ the sign-in screen (D10)', () => {
  it('with nothing to say, says nothing', async () => {
    const ava = await person('ava');
    const w = connection(ava);
    expect(await arrive(ava, w)).toBe(clock);
    expect(w.heard).toEqual([]);
  });

  it('⭐ one screen: the news in full, the counts, the phone', async () => {
    const ava = await person('ava');
    await away(() => law(7), mention, mention, hired);
    const w = connection(ava);
    await arrive(ava, w);
    expect(w.heard).toEqual([
      [
        'While you were away',
        '',
        'News',
        '  Your bill 7 is law.',
        '  2 mentions. (`inbox`)',
        '  1 new notification on your line: Messages 1. (`notifications`)',
      ].join('\n'),
    ]);
    // Told in full, the bill is read; a count reads nothing.
    expect(await asSelf(ava, () => ava.inboxState())).toEqual({ unread: 2, mentions: 2, phone: 1, total: 3, alerts: 0 });
  });

  it('⭐ at most eight in full, newest first; the rest are counted and stay unread', async () => {
    const ava = await person('ava');
    await away(...Array.from({ length: 13 }, (_, i) => () => law(i + 1)));
    const w = connection(ava);
    await arrive(ava, w);
    const lines = w.heard[0]!.split('\n').slice(3);
    expect(lines[0]).toBe('  Your bill 13 is law.');
    expect(lines[7]).toBe('  Your bill 6 is law.');
    expect(lines.slice(8)).toEqual(['  5 more. (`inbox`)']);
    expect(await asSelf(ava, () => ava.inboxState())).toMatchObject({ unread: 5 });
  });

  it('⭐ what an app files as its person comes in is counted once, unread, and not printed beside the screen', async () => {
    const ava = await person('ava', [MESSAGES, HELLO]);
    const w = connection(ava);
    await arrive(ava, w);
    expect(w.heard).toHaveLength(1);
    expect(w.heard[0]).toContain('1 new notification on your line: Hello 1. (`notifications`)');
    expect(await asSelf(ava, () => ava.inboxState())).toMatchObject({ phone: 1 });
  });

  it('⭐ another window is told only what is new since, on that window', async () => {
    const ava = await person('ava');
    await away(mention);
    const first = connection(ava);
    const since = await arrive(ava, first);
    const second = connection(ava);
    clock += 1_000;
    const then = await arrive(ava, second, since);
    expect(second.heard).toEqual([]);
    await away(mention);
    const third = connection(ava);
    await arrive(ava, third, then);
    expect(third.heard[0]).toContain('  1 mention. (`inbox`)');
    expect(first.heard).toHaveLength(1);
  });

  it('⭐ a token’s connection is told no screen, and nothing it passed over is read', async () => {
    const ava = await person('ava');
    await away(() => law(7));
    const agent = connection(ava, true);
    expect(await arrive(ava, agent)).toBeNull();
    expect(agent.heard).toEqual([]);
    const w = connection(ava);
    await arrive(ava, w);
    expect(w.heard[0]).toContain('Your bill 7 is law.');
  });

  it('a connection that crossed into another body has been told already', async () => {
    const ava = await person('ava');
    const w = connection(ava);
    await arrive(ava, w);
    await away(mention);
    await arrive(ava, w);
    expect(w.heard).toEqual([]);
  });

  it('⭐ what waits on them comes first, at every sign-in and in the inbox, until it is done', async () => {
    const ava = await person('ava');
    await away(() => law(7));
    vi.mocked(EmploymentApi.waitingOn).mockResolvedValue([{ reason: 'hiring-waiting-notice', facts: { count: 3 }, runs: 'house applications' }]);
    vi.mocked(CourtApi.waitingOn).mockResolvedValue([{ reason: 'court-notice-jury', facts: { case: 12 }, runs: 'court case 12' }]);
    const first = connection(ava);
    const since = await arrive(ava, first);
    expect(first.heard[0]).toBe(
      [
        'While you were away',
        '',
        'Waiting on you',
        '  3 applications are waiting for you. (`house applications`)',
        '  Case 12 is contested and awaits the court: `court case 12`.',
        '',
        'News',
        '  Your bill 7 is law.',
      ].join('\n'),
    );
    const again = connection(ava);
    await arrive(ava, again, since);
    expect(again.heard[0]).toContain('3 applications are waiting for you.');
    expect(again.heard[0]).not.toContain('News');
    expect((await asSelf(ava, () => ava.inbox())).waiting).toHaveLength(2);
    vi.mocked(EmploymentApi.waitingOn).mockResolvedValue([]);
    vi.mocked(CourtApi.waitingOn).mockResolvedValue([]);
    const done = connection(ava);
    await arrive(ava, done, since);
    expect(done.heard).toEqual([]);
  });

  it('⭐ what time decided while nobody looked is decided as they arrive, and told with the rest (#410)', async () => {
    const ava = await person('ava');
    vi.mocked(ContractApi.settleClaimsOf).mockImplementation(() => hired());
    vi.mocked(FloorApi.settleBillsOf).mockImplementation(() => law(9));
    const w = connection(ava);
    await arrive(ava, w);
    expect(w.heard).toHaveLength(1);
    expect(w.heard[0]).toContain('Your bill 9 is law.');
    expect(w.heard[0]).toContain('Messages 1');
    expect(ContractApi.settleClaimsOf).toHaveBeenCalledWith(AVA);
  });

  it('one list that cannot be read is kept as a diagnostic, and the rest is told', async () => {
    const ava = await person('ava');
    await away(() => law(7));
    vi.mocked(EmploymentApi.waitingOn).mockRejectedValue(new Error('the store is out'));
    const w = connection(ava);
    await arrive(ava, w);
    expect(w.heard[0]).toContain('Your bill 7 is law.');
    expect(DiagnosticApi.record).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringContaining('the store is out') as string }));
  });

  it('⭐ an estate that passed is said above the screen, and is no news', async () => {
    const ava = await person('ava');
    vi.spyOn(PlayerApi, 'touchEstate').mockResolvedValue({
      state: 'escheated', vacated: [], reclaimedMinor: 37, escheatedMinor: 0, notice: { reason: 'estate-passed', facts: { paid: '37z' } },
    });
    await away(mention);
    const w = connection(ava);
    await arrive(ava, w);
    expect(w.heard[0]).toBe(
      'You were away long enough for your estate to pass to the Compact. The Treasury pays you 37z — held unclaimed, reclaimed on your return.',
    );
    expect(w.heard[1]).toContain('While you were away');
    expect(await asSelf(ava, () => ava.inboxState())).toMatchObject({ unread: 1 });
  });

  it('⭐ the estate is said as it settles, before anything slow: a connection lost after it was told, and one gone before settles nothing', async () => {
    const ava = await person('ava');
    vi.mocked(PlayerApi.touchEstate).mockResolvedValue({
      state: 'escheated', vacated: [], reclaimedMinor: 0, escheatedMinor: 0, notice: { reason: 'estate-passed', facts: {} },
    });
    let here = true;
    const w = connection(ava);
    (w.it as unknown as { isDestroyed: () => boolean }).isDestroyed = () => !here;
    vi.mocked(ContractApi.settleClaimsOf).mockImplementation(async () => void (here = false));
    expect(await arrive(ava, w)).toBeNull();
    expect(w.heard).toHaveLength(1);
    expect(w.heard[0]).toContain('You were away long enough for your estate to pass');

    const gone = connection(ava);
    here = true;
    vi.spyOn(AppApi, 'scheduledReboot').mockImplementation(() => ((here = false), null));
    (gone.it as unknown as { isDestroyed: () => boolean }).isDestroyed = () => !here;
    vi.mocked(PlayerApi.touchEstate).mockClear();
    await arrive(ava, gone);
    expect(PlayerApi.touchEstate).not.toHaveBeenCalled();
    expect(gone.heard).toEqual([]);
  });

  it('a guest is told what is in force, and no news', async () => {
    const guest = await person('guest');
    vi.spyOn(AppApi, 'scheduledReboot').mockReturnValue({ counting: true, zero: null, left: '5 minutes', reason: 'an update' } as never);
    const w = connection(guest);
    expect(await arrive(guest, w)).toBeNull();
    expect(w.heard).toEqual(['The world reboots in 5 minutes — an update.']);
  });
});

describe('⭐ whose inbox it is', () => {
  it('nobody else has a person’s arrival told, by any connection', async () => {
    const ava = await person('ava');
    const bo = await person('bo');
    await expect(asSelf(bo, async () => ava.tellArrival(connection(ava).it, null))).rejects.toThrow(/tellArrival/);
    await expect(asSelf(ava, async () => ava.tellArrival(connection(bo).it, null))).rejects.toThrow(/connection of their own/);
  });

  it('⭐ what an account held at the door is told is asked by the sign-in screen alone', async () => {
    class Login {}
    ModuleApi._stampForTest(Login, '/platform/idea/Login');
    vi.mocked(CourtApi.waitingOn).mockResolvedValue([{ reason: 'court-notice-jury', facts: { case: 12 }, runs: 'court case 12' }]);
    const bo = await person('bo');
    for (const by of [bo, new Employment()]) {
      await expect(asSelf(by, async () => SocialApi.doorNotices('user-ava'))).rejects.toThrow(/doorNotices/);
    }
    expect(CourtApi.waitingOn).not.toHaveBeenCalled();
    vi.spyOn(DocumentApi, 'findKept').mockResolvedValue([]);
    const told = await asSelf(new Login(), () => SocialApi.doorNotices('user-ava'));
    expect(told.map((l) => Mml.stripTags(l.toString()))).toEqual(['Case 12 is contested and awaits the court: `court case 12`.']);
    expect(CourtApi.waitingOn).toHaveBeenCalledWith('account:user-ava', null);
  });

  it('nobody else reads it, marks it or counts it, though they hold the body', async () => {
    const ava = await person('ava');
    const bo = await person('bo');
    await away(mention);
    for (const by of [bo, new Employment()]) {
      await expect(asSelf(by, async () => ava.inbox())).rejects.toThrow(/inbox/);
      await expect(asSelf(by, async () => ava.readInbox('all'))).rejects.toThrow(/readInbox/);
      await expect(asSelf(by, async () => ava.inboxState())).rejects.toThrow(/inboxState/);
    }
    expect((await asSelf(ava, () => ava.inbox())).entries).toHaveLength(1);
    // A command of theirs, whoever's code runs it.
    const theirs = await ExecutionContextApi.runRoot(null, 'typed', () => asSelf(new Employment(), async () => ava.inbox()), {
      acting: { actor: ava },
    });
    expect(theirs.entries).toHaveLength(1);
  });
});
