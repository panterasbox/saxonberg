/**
 * The phone's list (the inbox build, D2, D7, D8) — what is filed on it, what
 * is shown as it arrives and what waits, over the kept transport's in-memory
 * fake and the shipped app and reason rows, with a real line, real apps and a
 * carrier that can be switched off.
 *
 *   - ⭐ a message is one entry, read once in `notifications` and `messages`;
 *   - an app's line shown in full is filed read; `quiet` only waits;
 *   - ⭐ nothing shown while the line is out, and one line says how many
 *     waited when it is back, once;
 *   - ⭐ an app with rows alone tells whoever has it, and nobody else;
 *     uninstalled, what it said is gone and nobody else's is;
 *   - ⭐ no row raises its own level; a pack's default is a line at most;
 *   - a forwarded app's entries are in the inbox too, the same documents.
 */

import '../../../../../test-bootstrap';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parse as parseYaml } from 'yaml';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SocialApi } from '../../../../api/social';
import { SocialLogic } from '../SocialLogic';
import App from '../../App';
import MessagesApp from '../../MessagesApp';
import TemplateApplier from '../../TemplateApplier';
import { HasLineMixin } from '../../../../lib/augmentation/HasLine';
import { AetherHostMixin } from '../../../../lib/augmentation/AetherHost';
import { CredentialWalletMixin } from '../../../../lib/credential/CredentialWallet';
import { ForkableMixin } from '../../../../lib/persistence/Forkable';
import { SubjectSubscriberMixin } from '../../../../lib/forum/SubjectSubscriber';
import { ContactsMixin } from '../../../../lib/social/Contacts';
import { SensorMixin } from '../../../../lib/message/Sensor';
import { Template } from '../../../../lib/stuff/Template';
import Good from '../../../../lib/stuff/Good';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { Notice } from '../../../../lib/social/Notice';
import { CommandApi } from '../../../../api/command';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { CourtApi } from '../../../../api/court';
import { EmploymentApi } from '../../../../api/employment';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { MessageApi } from '../../../../api/message';
import { ModuleApi } from '../../../../api/module';
import { Mml } from '../../../../api/mml';
import { ParcelApi } from '../../../../api/parcel';
import { PersistableApi } from '../../../../api/persistable';
import { PlayerApi } from '../../../../api/player';
import { SandboxApi } from '../../../../api/sandbox';
import { StuffApi } from '../../../../api/stuff';
import { SubscriptionApi } from '../../../../api/subscription';
import { makeStuff, stampTemplatePathForTest } from '../../../../lib/security/__tests__/test-setup';
import { installKeptFake, type KeptFake } from '../../../../lib/document/__tests__/kept-fake';

const AVA = '/platform/agent/Avatar/ava';
const BO = '/platform/agent/Avatar/bo';
const MESSAGES = '/platform/idea/app/messages';
const NUDGE = '/test/pack/idea/app/nudge';
const CONTENT = join(process.cwd(), '../content');
const yaml = (at: string): Record<string, unknown> => parseYaml(readFileSync(join(CONTENT, at), 'utf8')) as Record<string, unknown>;
const APPS: Record<string, Record<string, unknown>> = {
  [MESSAGES]: yaml('platform/content/idea/app/messages.yaml').data as Record<string, unknown>,
  // An author's app: rows alone, asking to pop up.
  [NUDGE]: {
    appName: 'Nudge',
    notifyDefault: 'toast',
    notifications: { nudged: { reason: '/test/pack/reasons/nudged', runs: 'score', when: { acted: 'score' } } },
  },
};
const REASONS: Record<string, Record<string, unknown>> = {
  hired: { topic: 'system', says: "You've been appointed." },
  'message-said': yaml('platform/documents/reasons/notify/message-said.reason.yaml'),
  'notify-waited': yaml('platform/documents/reasons/notify/notify-waited.reason.yaml'),
  '/test/pack/reasons/nudged': { topic: 'session.notice', says: 'You looked yourself over.' },
};

/** A person with a line, tuned while `reached`. */
class Person extends SubjectSubscriberMixin(ContactsMixin(HasLineMixin(AetherHostMixin(CredentialWalletMixin(ForkableMixin(SensorMixin(Good))))))) {
  reached = true;
  identity = '';
  override tunedByNature(): boolean {
    return this.reached;
  }
  override getIdentityPath(): string {
    return this.identity;
  }
  app(path: string): App {
    return this.getHostedApps().find((a) => a.getTemplatePath() === path) as App;
  }
}

let kept: KeptFake;
let told: { who: Stuff; line: string; tags: string[] }[];
let people: Record<string, Person>;

async function person(id: string, apps: string[] = [MESSAGES]): Promise<Person> {
  const p = makeStuff(() => new Person()) as unknown as Person;
  p.identity = `/platform/agent/Avatar/${id}`;
  people[id] = p;
  await p.setInstalledApps(apps);
  return p;
}

/** Act as `who`: their own command. */
const asSelf = <T>(who: Person, act: () => Promise<T>): Promise<T> =>
  ExecutionContextApi.run(null, who, 'act', undefined, async () => act()) as Promise<T>;

/** The kernel's hiring tells them something, from a house. */
class Employment {}
const hired = (who = AVA): Promise<void> =>
  ExecutionContextApi.run(null, new Employment(), 'act', undefined, async () =>
    SocialApi.message(who, { who: "Dave's Bar", reason: 'hired', facts: {} }),
  ) as Promise<void>;

const listed = async (p: Person, app: App | null = null): Promise<Notice[]> => {
  const read = await asSelf(p, () => p.notifications(app));
  if (!read.ok) throw new Error(read.reason);
  return [...read.entries];
};
const words = (n: Notice): string => Mml.stripTags(n.signedLine().toString());
/** What an app sent without being awaited has landed. */
const settled = (): Promise<void> => new Promise((r) => setTimeout(r, 5));

beforeEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  ModuleApi._stampForTest(Employment, '/platform/idea/api/EmploymentLogic#EmploymentLogic');
  ModuleApi._stampForTest(SocialLogic, '/platform/idea/api/SocialLogic#SocialLogic');
  kept = installKeptFake();
  told = [];
  people = {};
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    const app = makeStuff(() => (path === MESSAGES ? new MessagesApp() : new App()));
    stampTemplatePathForTest(app, path);
    Object.assign(app, APPS[path]);
    return app;
  }) as never);
  vi.spyOn(Template, 'findByPath').mockImplementation((async (p: string) => (APPS[p] ? { data: APPS[p] } : null)) as never);
  const reasons = CommandApi.reasons();
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => {
    const row = REASONS[code];
    if (row === undefined) return null;
    const reason = reasons.parse(row, code.startsWith('/') ? code : `/platform/reasons/notify/${code}`);
    expect(reason.mismatch(facts)).toBeNull();
    return { line: reason.say(facts), topic: reason.getTopic() };
  });
  vi.spyOn(MessageApi, 'scene').mockImplementation(((who: Stuff) => {
    const at = { who, line: '', tags: [] as string[] };
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.tags = (t: string[]) => ((at.tags = [...t]), b);
    b.toSelf = (line: Mml) => ((at.line = Mml.stripTags(line.toString())), b);
    b.payload = () => b;
    b.send = () => void told.push(at);
    return b;
  }) as never);
  vi.spyOn(DiagnosticApi, 'record').mockResolvedValue(undefined);
  vi.spyOn(EmploymentApi, 'waitingOn').mockResolvedValue([]);
  vi.spyOn(CourtApi, 'waitingOn').mockResolvedValue([]);
  vi.spyOn(PlayerApi, 'isAvatarIdentityPath').mockImplementation((p) => typeof p === 'string' && p.startsWith('/platform/agent/Avatar/'));
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(false);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((id) => people[id] as never);
  vi.spyOn(SandboxApi, 'activeBodyFor').mockReturnValue(null as never);
  vi.spyOn(ParcelApi, 'homePathFor').mockImplementation((p) => `/home/${String(p).slice(String(p).lastIndexOf('/') + 1)}`);
  vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
  vi.spyOn(PersistableApi, 'storedField').mockResolvedValue(undefined);
  vi.spyOn(PersistableApi, 'captureHostOf').mockResolvedValue(undefined as never);
  vi.spyOn(SubscriptionApi, 'poke').mockImplementation(() => undefined);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐ filed, shown, and what waits (D8)', () => {
  it('a message somebody away is sent waits unread, and is one thing in both lists', async () => {
    await hired();
    expect(kept.docs.get('/home/ava/phone/1')?.data).toMatchObject({
      list: 'phone', app: MESSAGES, key: 'message', who: "Dave's Bar", facts: { text: "You've been appointed." }, wipedWithAccounts: true,
    });
    const ava = await person('ava');
    expect((await listed(ava)).map(words)).toEqual(["Dave's Bar: You've been appointed."]);
    const read = await asSelf(ava, () => ava.readNotifications('1', ava.app(MESSAGES)));
    expect(read).toMatchObject({ ok: true, marked: 1 });
    expect((await listed(ava))[0]!.isUnread()).toBe(false);
    expect(await asSelf(ava, () => ava.readNotifications('all'))).toEqual({ ok: true, marked: 0, entry: null });
    expect(await asSelf(ava, () => ava.readNotifications('40'))).toMatchObject({ ok: false, reason: 'notification-no-entry' });
    expect(await asSelf(ava, () => ava.readNotifications('40', ava.app(MESSAGES)))).toMatchObject({ ok: false, reason: 'message-no-entry' });
  });

  it('⭐ shown in full as it arrives, it is filed read; a quiet one only waits', async () => {
    const ava = await person('ava');
    await hired();
    expect(told).toEqual([{ who: ava, line: "Message from Dave's Bar: You've been appointed.", tags: ['attention:toast', 'privacy:private'] }]);
    expect((await listed(ava))[0]!.isUnread()).toBe(false);
    ava.app(MESSAGES)._notifyLevel = 'quiet';
    await hired();
    expect(told).toHaveLength(1);
    expect((await listed(ava)).map((n) => n.isUnread())).toEqual([true, false]);
  });

  it('⭐ nothing is shown while the line is out; back, one line says how many waited, once', async () => {
    const ava = await person('ava');
    await hired();
    told = [];
    ava.reached = false;
    await hired();
    await hired();
    expect(told).toEqual([]);
    expect(ava.hasWaitingToSay()).toBe(false);
    // Refused in the words of whichever verb asked.
    expect(await asSelf(ava, () => ava.notifications())).toMatchObject({ ok: false, reason: 'aether-none', facts: { app: 'Notifications' } });
    expect(await asSelf(ava, () => ava.notifications(ava.app(MESSAGES)))).toMatchObject({ ok: false, facts: { app: 'Messages' } });
    ava.reached = true;
    expect(ava.hasWaitingToSay()).toBe(true);
    await asSelf(ava, () => ava.sayWhatWaited());
    await asSelf(ava, () => ava.sayWhatWaited());
    expect(told.map((t) => t.line)).toEqual(['2 notifications waited for you. (`notifications`)']);
    ava.reached = false;
    await hired();
    ava.reached = true;
    await asSelf(ava, () => ava.sayWhatWaited());
    expect(told.at(-1)!.line).toBe('1 notification waited for you. (`notifications`)');
  });

  it('⭐ nobody else reads it: not another person’s act, nor their reference to the body', async () => {
    const ava = await person('ava');
    const bo = await person('bo');
    await hired();
    await expect(asSelf(bo, () => ava.notifications())).rejects.toThrow(/denied/);
    await expect(asSelf(bo, () => ava.readNotifications('all'))).rejects.toThrow(/denied/);
  });

  it('an ignored sender’s message is neither shown nor kept', async () => {
    const ava = await person('ava');
    const bo = await person('bo');
    vi.mocked(StuffApi.findByIdentityPath).mockReturnValue([bo] as never);
    vi.spyOn(Person.prototype, 'ignores').mockReturnValue(true);
    vi.spyOn(Person.prototype, 'blocks').mockReturnValue(false);
    class Talker {
      static _mixinName = 'CommsMixin';
      getIdentityPath(): string {
        return BO;
      }
    }
    await ExecutionContextApi.run(null, new Talker(), 'act', undefined, async () =>
      SocialApi.notification(AVA, { app: MESSAGES, key: 'message', facts: { text: 'hi' }, from: BO, who: 'Bo' }),
    );
    expect(kept.docs.size).toBe(0);
    expect(await listed(ava)).toEqual([]);
  });
});

describe('⭐ an author’s app, rows alone (D7)', () => {
  it('tells whoever has it, at the moment its row names, and nobody else', async () => {
    const ava = await person('ava', [MESSAGES, NUDGE]);
    const bo = await person('bo');
    for (const p of [ava, bo]) {
      p.notifyAppsActed('look');
      p.notifyAppsActed('score');
    }
    await settled();
    expect(told).toEqual([{ who: ava, line: 'Nudge: You looked yourself over.', tags: ['privacy:private'] }]);
    expect((await listed(ava)).map(words)).toEqual(['You looked yourself over.']);
    expect(await listed(bo)).toEqual([]);
  });

  it('⭐ uninstalled, what it said goes, nobody else’s does, and it says no more', async () => {
    const ava = await person('ava', [MESSAGES, NUDGE]);
    ava.notifyAppsActed('score');
    await settled();
    await hired();
    const nudge = ava.app(NUDGE);
    vi.spyOn(ava, 'appNamed').mockResolvedValue({ kind: 'none' } as never);
    await ExecutionContextApi.run(null, ava, 'act', undefined, async () => ava.uninstall(NUDGE));
    expect((await listed(ava)).map((n) => n.getApp())).toEqual([MESSAGES]);
    expect(nudge.isDestroyed()).toBe(true);
    // Filed for it by its old line, it is told nothing: the app is not there.
    await expect(ExecutionContextApi.run(null, nudge, 'act', undefined, async () => ava.takeNotification(nudge, 'nudged', {}))).rejects.toThrow(/denied/);
    expect(await listed(ava)).toHaveLength(1);
  });

  it('⭐ an app files only as itself, only on a line that hosts it, and only what it declares', async () => {
    const ava = await person('ava', [MESSAGES, NUDGE]);
    const bo = await person('bo');
    const nudge = ava.app(NUDGE);
    const as = (caller: Stuff, act: () => Promise<void>): Promise<unknown> =>
      ExecutionContextApi.run(null, caller, 'act', undefined, async () => act()) as Promise<unknown>;
    await expect(as(nudge, () => bo.takeNotification(nudge, 'nudged', {}))).rejects.toThrow(/denied/);
    await expect(as(nudge, () => ava.takeNotification(ava.app(MESSAGES), 'message', { text: 'x' }))).rejects.toThrow(/denied/);
    await expect(as(nudge, () => ava.takeNotification(nudge, 'invented', {}))).rejects.toThrow(/declares no notification/);
    // Nobody sends in an app's name.
    await expect(as(bo, () => nudge.notify('nudged'))).rejects.toThrow(/denied/);
    expect(kept.docs.size).toBe(0);
  });

  it('⭐ a row cannot raise its own level, nor write a choice as if it were theirs: not at install, nor by an edit after', async () => {
    expect(APPS[NUDGE]!.notifyDefault).toBe('toast');
    const ava = await person('ava', [MESSAGES, NUDGE]);
    const nudge = ava.app(NUDGE);
    expect(nudge.getNotifyLevel()).toBe('line');
    expect(ava.app(MESSAGES).getNotifyLevel()).toBe('toast');
    const applier = makeStuff(() => new TemplateApplier());
    const raised = { ...APPS[NUDGE], _notifyLevel: 'toast', _forwardedSince: 1 };
    for (const mode of ['mint', 'go-live'] as const) {
      await applier.apply(nudge, raised, { mode });
      expect(nudge.getNotifyLevel()).toBe('line');
      expect(nudge.isForwarded()).toBe(false);
    }
    // Refused aloud, at the row.
    expect(vi.mocked(DiagnosticApi.record).mock.calls.map(([d]) => d.message)).toEqual(
      expect.arrayContaining([expect.stringContaining("'_notifyLevel' is refused"), expect.stringContaining("'_forwardedSince' is refused")]),
    );
    // What they chose themself comes back with their record.
    await applier.apply(nudge, { _notifyLevel: 'quiet', _forwardedSince: 1 }, { mode: 'restore' });
    expect([nudge.getNotifyLevel(), nudge.isForwarded()]).toEqual(['quiet', true]);
    await expect(
      ExecutionContextApi.run(null, ava.app(NUDGE), 'act', undefined, async () => ava.app(NUDGE).setNotifyLevel('toast')),
    ).rejects.toThrow(/denied/);
  });

  it('⭐ a row whose map does not read says nothing, and its author is told once each time it goes live; no command of theirs fails', async () => {
    const ava = await person('ava', [MESSAGES, NUDGE]);
    const nudge = ava.app(NUDGE);
    const applier = makeStuff(() => new TemplateApplier());
    const said = (): number => vi.mocked(DiagnosticApi.record).mock.calls.filter(([d]) => d.path === NUDGE && /not a moment/.test(d.message)).length;
    const broken = (): Record<string, unknown> => ({
      ...APPS[NUDGE], notifications: { nudged: { reason: '/test/pack/reasons/nudged', when: { act: 'score' } } },
    });
    for (const times of [1, 2]) {
      await applier.apply(nudge, broken(), { mode: 'go-live' });
      for (const verb of ['score', 'look', 'apps']) ava.notifyAppsActed(verb);
      await settled();
      expect(nudge.getNotifications().any()).toBe(false);
      expect(said()).toBe(times);
    }
    expect(told).toEqual([]);
    // Mended, it speaks again.
    await applier.apply(nudge, { ...APPS[NUDGE] }, { mode: 'go-live' });
    ava.notifyAppsActed('score');
    await settled();
    expect(told).toHaveLength(1);
  });

  it('`reached` is sent once each time the line comes back, never at every act', async () => {
    const at = '/test/pack/idea/app/hello';
    APPS[at] = { appName: 'Hello', notifications: { hi: { reason: '/test/pack/reasons/nudged', when: 'reached' } } };
    const ava = await person('ava', [at]);
    ava.notifyAppsReached();
    ava.notifyAppsReached();
    await settled();
    expect(told).toHaveLength(1);
    ava.reached = false;
    ava.notifyAppsReached();
    ava.reached = true;
    ava.notifyAppsReached();
    await settled();
    expect(told).toHaveLength(2);
  });
});

describe('⭐ a spoiler its writer folded', () => {
  it('stays folded in the list and in the line that shows it, and cannot carry markup of its own', async () => {
    const ava = await person('ava');
    ava.app(MESSAGES)._notifyLevel = 'quiet';
    class Talker {
      static _mixinName = 'CommsMixin';
      getIdentityPath(): string {
        return BO;
      }
    }
    const text = Mml.flatten('see <em>this</em>: <spoiler level="2">the <em>boss</em> is a mimic</spoiler> &lt;b&gt;', 'folded');
    await ExecutionContextApi.run(null, new Talker(), 'act', undefined, async () =>
      SocialApi.notification(AVA, { app: MESSAGES, key: 'message', facts: { text }, from: BO, who: 'Bo' }),
    );
    const [entry] = await listed(ava);
    expect(entry!.line().toString()).toBe('see *this*: <spoiler level="2">the *boss* is a mimic</spoiler> &lt;b&gt;');
  });
});

describe('⭐ forwarded to the inbox (D2)', () => {
  it('what an app says from then on is in both lists, the same thing: read in one, read in both', async () => {
    const ava = await person('ava');
    ava.app(MESSAGES)._notifyLevel = 'quiet';
    const now = vi.spyOn(Date, 'now');
    now.mockReturnValue(1_000);
    await hired();
    ava.app(MESSAGES)._forwardedSince = 2_000;
    now.mockReturnValue(3_000);
    await hired();
    const { entries: inbox } = await ava.inbox();
    expect(inbox.map((n) => [n.getApp(), n.getAt()])).toEqual([[MESSAGES, 3_000]]);
    // Three counts over two unread things: the bell says two.
    expect(await ava.inboxState()).toEqual({ unread: 1, mentions: 0, phone: 2, total: 2, alerts: 0 });
    expect(kept.docs.size).toBe(2);
    await ava.readInbox('1');
    expect((await listed(ava)).map((n) => n.isUnread())).toEqual([false, true]);
    // A dead phone hides the phone's list, never what they asked to have in the inbox.
    ava.reached = false;
    expect((await ava.inbox()).entries).toHaveLength(1);
    ava.app(MESSAGES)._forwardedSince = undefined;
    expect((await ava.inbox()).entries).toEqual([]);
  });

  it('⭐ the card: both lists, each row with what reads it and what opens it, and the apps (D26)', async () => {
    vi.spyOn(EmploymentApi, 'waitingOn').mockResolvedValue([{ reason: 'hired', facts: {}, runs: 'house applications' }]);
    const ava = await person('ava', [MESSAGES, NUDGE]);
    ava.app(MESSAGES)._notifyLevel = 'quiet';
    ava.app(MESSAGES).opens = 'messages';
    ava.app(MESSAGES)._forwardedSince = 0;
    await hired();
    const card = await asSelf(ava, () => ava.notificationsCard('phone'));
    const row = { app: 'Messages', text: "Dave's Bar: You've been appointed.", unread: true };
    expect(card.shows).toBe('phone');
    expect(card.inbox).toMatchObject({
      waiting: [{ text: "You've been appointed.", runs: 'house applications' }],
      entries: [{ ...row, n: 1, reads: 'inbox read 1', opens: { runs: 'messages' } }],
      readsAll: 'inbox read all',
    });
    // Reached by nature, there is no screen to name; the apps stand in the order they were installed.
    expect(card.phone.heading).toBeUndefined();
    expect(card.phone.entries).toMatchObject([{ ...row, reads: 'notifications read 1' }]);
    // ⭐ Read by its number it is said whole, so a click runs nothing after it that would say it again.
    expect(card.phone.entries[0]).not.toHaveProperty('opens');
    expect(card.phone.apps).toMatchObject([
      { name: 'Messages', unread: 1, opens: 'messages' },
      { name: 'Nudge', unread: 0, commands: [] },
    ]);
    expect(card.phone.apps[0]!.commands.map((c) => c.verb)).toEqual(expect.arrayContaining(['dm', 'messages']));
    expect(card.phone.apps[1]).not.toHaveProperty('opens');
    // ⭐ With nothing to show it, the reason and nothing else; the inbox still has what they sent there.
    ava.reached = false;
    REASONS['aether-none'] = { topic: 'shell.error', facts: { app: 'text' }, says: "{{ app }} can't reach your line." };
    const dead = await asSelf(ava, () => ava.notificationsCard('phone'));
    expect(dead.phone).toMatchObject({ refusal: "Notifications can't reach your line.", entries: [], apps: [] });
    expect(dead.inbox.entries).toHaveLength(1);
    // Nobody else asks for it.
    const bo = await person('bo');
    await expect(asSelf(bo, () => ava.notificationsCard('inbox'))).rejects.toThrow(/denied/);
    await expect(asSelf(bo, () => ava.homeScreen())).rejects.toThrow(/denied/);
  });

  it('⭐ another body of theirs has their choices', async () => {
    const ava = await person('ava');
    ava.app(MESSAGES)._notifyLevel = 'quiet';
    ava.app(MESSAGES)._forwardedSince = 5;
    const shade = makeStuff(() => new Person()) as unknown as Person;
    await shade.mergeSlice_Line(ava.collectForkSlices().Line);
    expect(shade.app(MESSAGES).getNotifyLevel()).toBe('quiet');
    expect(shade.app(MESSAGES).isForwarded(5)).toBe(true);
  });
});
