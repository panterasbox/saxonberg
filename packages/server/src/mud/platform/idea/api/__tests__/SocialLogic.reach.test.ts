/**
 * `notify` over what (the inbox build, D12, D13) — the one name resolver and
 * its outcomes, the three stores each choice is kept in, and what a level does
 * to a line as it arrives. Over the shipped `news`, app and reason rows, so
 * every sentence here is the one a player reads.
 *
 *   - ⭐ one hit acts; two are refused and both named; none is said; the log
 *     and security have answers of their own;
 *   - a kind's level is on the person's policy, an app's on the app, a feed's
 *     on their follow of it, and nowhere else;
 *   - ⭐ only the `notify` verb raises one: an app in its person's command does
 *     not;
 *   - another body of theirs has their choices.
 */

import '../../../../../test-bootstrap';
import { readFileSync, readdirSync } from 'fs';
import { join } from 'path';
import { parse as parseYaml } from 'yaml';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import InboxRegistry from '../../registry/InboxRegistry';
import { SocialLogic } from '../SocialLogic';
import App from '../../App';
import NotifyListController from '../../cmd/social/people/notify/NotifyListController';
import { NotifyPolicyMixin } from '../../../../lib/social/NotifyPolicy';
import { SubjectSubscriberMixin, type SubjectSubscription } from '../../../../lib/forum/SubjectSubscriber';
import Subject from '../../../../lib/forum/Subject';
import { AetherHostMixin } from '../../../../lib/augmentation/AetherHost';
import { HasInteractiveMixin } from '../../../../lib/connection/HasInteractive';
import { SensorMixin } from '../../../../lib/message/Sensor';
import { ForkableMixin } from '../../../../lib/persistence/Forkable';
import Good from '../../../../lib/stuff/Good';
import type { Stuff } from '../../../../lib/stuff/Stuff';
import type { StoredDocument } from '../../../../lib/document/StoredDocument';
import { CommandApi, type CommandContext } from '../../../../api/command';
import { DocumentApi } from '../../../../api/document';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { MessageApi } from '../../../../api/message';
import { Mml } from '../../../../api/mml';
import { ModuleApi } from '../../../../api/module';
import { ParcelApi } from '../../../../api/parcel';
import { PlayerApi } from '../../../../api/player';
import { SandboxApi } from '../../../../api/sandbox';
import { StuffApi } from '../../../../api/stuff';
import { SubscriptionApi } from '../../../../api/subscription';
import { AccessApi } from '../../../../api/access';
import { TestHarnessApi } from '../../../../api/test-harness';
import { ForumsLogic } from '../ForumsLogic';
import { ProxyApi } from '../../../../api/proxy';
import { asModule, makeStuff, stampTemplatePathForTest } from '../../../../lib/security/__tests__/test-setup';
import { installKeptFake } from '../../../../lib/document/__tests__/kept-fake';

const CONTENT = join(process.cwd(), '../content/platform/content');
const AVA = '/platform/agent/Avatar/ava';
const VERDICTS = '/compact/court/verdicts';

function rows(dir: string): Map<string, Record<string, unknown>> {
  const out = new Map<string, Record<string, unknown>>();
  for (const file of readdirSync(join(CONTENT, dir), { recursive: true }) as string[]) {
    if (file.endsWith('.yaml')) out.set(file.slice(0, -5).split('/').pop()!, parseYaml(readFileSync(join(CONTENT, dir, file), 'utf8')) as Record<string, unknown>);
  }
  return out;
}
const NEWS = rows('news');
const REASONS = rows('reasons/notify');

class Person extends NotifyPolicyMixin(SubjectSubscriberMixin(AetherHostMixin(HasInteractiveMixin(SensorMixin(ForkableMixin(Good)))))) {
  override getIdentityPath(): string {
    return AVA;
  }
  override isAttended(): boolean {
    return true;
  }
  override async visibleChannels(): Promise<never> {
    return { persistent: channels, adHoc: [] } as never;
  }
  /** The store alone: the policy merge is SubjectCatalogue's. */
  override async subjectSubscription(path: string): Promise<SubjectSubscription> {
    return this.getSubjectSubscription(path) ?? { followed: true, mutedSurfaces: [] };
  }
  override async updateSubjectSubscription(path: string, next: Partial<SubjectSubscription>): Promise<SubjectSubscription> {
    const merged = { ...(await this.subjectSubscription(path)), ...next };
    this.setSubjectSubscription(path, merged);
    return merged;
  }
  app(key: string): App {
    return this.getHostedApps().find((a) => a.getTemplatePath()!.endsWith(`/${key}`)) as App;
  }
}

let channels: Subject[];
let ava: Person;
let said: { line: string; tags: string[] }[];

const feed = (path: string): Subject => new Subject(path, { title: path, surfaces: { 'open-chat': { posting: 'holder' } } });
const open = (path: string): Subject => new Subject(path, { title: path, surfaces: { 'open-chat': {} } });

/** `notify level <name> <level>`, as it reads. */
async function level(name: string, to?: string): Promise<string> {
  const answer = await TestHarnessApi.actAs(ava, () =>
    ExecutionContextApi.run(null, new Verb(), 'execute', undefined, async () => ava.chooseReach(name, to ?? '')),
  );
  return word(answer);
}
async function forward(name: string, on: boolean | null): Promise<string> {
  const answer = await TestHarnessApi.actAs(ava, () =>
    ExecutionContextApi.run(null, new Verb(), 'execute', undefined, async () => ava.forwardToInbox(name, on === null ? null : on ? 'on' : 'off')),
  );
  return word(answer);
}
async function word(answer: { reason: string; facts: object }): Promise<string> {
  const w = await CommandApi.wordReason(answer.reason, answer.facts as Record<string, unknown>);
  return Mml.stripTags(w!.line.toString()).replace(/&lt;/g, '<').replace(/&gt;/g, '>');
}
/** The verb's controller, by its module. */
class Verb {}
class Trader {}

beforeEach(async () => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  ModuleApi._stampForTest(SocialLogic, '/platform/idea/api/SocialLogic#SocialLogic');
  ModuleApi._stampForTest(ForumsLogic, '/platform/idea/api/ForumsLogic#ForumsLogic');
  ModuleApi._stampForTest(Verb, '/platform/idea/cmd/social/people/notify/NotifyLevelController');
  ModuleApi._stampForTest(Trader, '/trade/farming/idea/PlotApp');
  installKeptFake();
  said = [];
  channels = [feed(VERDICTS), open('/forum/general')];
  vi.spyOn(StuffApi, 'clone').mockImplementation((async (path: string) => {
    const app = makeStuff(() => new App());
    stampTemplatePathForTest(app, path);
    const key = path.slice(path.lastIndexOf('/') + 1);
    app.appName = `${key.charAt(0).toUpperCase()}${key.slice(1)}`;
    if (key !== 'wallet') {
      const root = path.slice(0, path.indexOf('/idea/app/'));
      app.notifications = { any: { reason: root === '/platform' ? 'message-said' : `${root}/reasons/any` } };
    }
    if (key === 'messages') app.notifyDefault = 'toast';
    return app;
  }) as never);
  vi.spyOn(DocumentApi, 'shippedOfKind').mockImplementation(async (_kind, at) =>
    [...NEWS]
      .map(([name, data]) => ({ path: `/platform/news/${name}`, data }))
      .filter((r) => at === undefined || r.path === at)
      .map((r) => ({ getPath: () => r.path, getData: () => r.data }) as unknown as StoredDocument),
  );
  const reasons = CommandApi.reasons();
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => {
    const row = REASONS.get(code);
    if (row === undefined) return null;
    const reason = reasons.parse(row, `/platform/reasons/notify/${code}`);
    expect(reason.mismatch(facts)).toBeNull();
    return { line: reason.say(facts), topic: reason.getTopic() };
  });
  vi.spyOn(MessageApi, 'scene').mockImplementation((() => {
    const at = { line: '', tags: [] as string[] };
    const b: Record<string, unknown> = {};
    b.topic = () => b;
    b.tags = (t: string[]) => ((at.tags = [...t]), b);
    b.toSelf = (line: Mml) => ((at.line = Mml.stripTags(line.toString())), b);
    b.payload = () => b;
    b.send = () => void said.push(at);
    return b;
  }) as never);
  vi.spyOn(SubscriptionApi, 'poke').mockImplementation(() => undefined);
  vi.spyOn(ParcelApi, 'homePathFor').mockReturnValue('/home/ava');
  vi.spyOn(SandboxApi, 'activeBodyFor').mockReturnValue(null as never);
  ava = makeStuff(() => new Person()) as unknown as Person;
  await ava.setInstalledApps(['/platform/idea/app/messages', '/platform/idea/app/calendar', '/platform/idea/app/wallet']);
});
afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐ `notify level` finds what a word names (D12)', () => {
  it('a kind, an app and a feed: each level, in its approved words, kept where that thing keeps it', async () => {
    expect(await level('bills', 'quiet')).toBe('bills waits in your inbox now.');
    expect(await level('bills', 'line')).toBe('bills prints a line now.');
    expect(await level('bills', 'toast')).toBe('bills prints a line and pops up now.');
    expect(await level('calendar', 'quiet')).toBe('calendar waits in your notifications now.');
    expect(await level('verdicts', 'quiet')).toBe('verdicts stays in its channel now.');
    expect(ava._newsLevels).toEqual({ '/platform/news/bills': 'toast' });
    expect(ava.app('calendar').getNotifyLevel()).toBe('quiet');
    expect(ava.app('messages').getNotifyLevel()).toBe('toast');
    expect(ava.getSubjectSubscription(VERDICTS)).toMatchObject({ level: 'quiet' });
  });

  it('⭐ every refusal, word for word', async () => {
    expect(await level('security', 'quiet')).toBe('Security alerts always reach you.');
    expect(await level('weather', 'quiet')).toBe('Nothing called weather reaches you. `notify` lists what does.');
    expect(await level('bills', 'loud')).toBe('Pick toast, line or quiet.');
    expect(await level('bills')).toBe('Pick toast, line or quiet.');
    expect(await level('log', 'loud')).toBe('Pick a log level: trace, debug, info, warn, error or fatal.');
    // An app that has nothing to say, and a channel anyone may post on, are no names here.
    expect(await level('wallet', 'quiet')).toBe('Nothing called wallet reaches you. `notify` lists what does.');
    expect(await level('general', 'quiet')).toBe('Nothing called general reaches you. `notify` lists what does.');
    expect(ava._newsLevels).toEqual({});
  });

  it('⭐ the name left out: a usage line; the level left out: the choices', async () => {
    const usage = 'Level of what? notify level <name> toast|line|quiet';
    expect(await level('')).toBe(usage);
    expect(await level('quiet')).toBe(usage);
    expect(await level('bills')).toBe('Pick toast, line or quiet.');
    expect(await level('log')).toBe('Pick a log level: trace, debug, info, warn, error or fatal.');
    expect(await level('weather')).toBe('Nothing called weather reaches you. `notify` lists what does.');
    expect(ava._newsLevels).toEqual({});
  });

  it('the log keeps its own level', async () => {
    expect(await level('log', 'error')).toBe('Your log prints error and above now. `log` still shows the rest.');
    expect(ava.logLevel()).toBe('error');
  });

  it('⭐ a word that names two things is refused and lists both; its path names one', async () => {
    channels.push(feed('/test/feeds/calendar'));
    expect(await level('calendar', 'quiet')).toBe(
      'calendar could be the app or the channel /test/feeds/calendar. Name the channel by its path.',
    );
    expect(ava.app('calendar').getNotifyLevel()).toBe('line');
    expect(await level('/test/feeds/calendar', 'quiet')).toBe('calendar stays in its channel now.');
    channels.push(feed('/guild/moderators/verdicts'));
    expect(await level('verdicts', 'line')).toBe(
      'verdicts could be the channel /compact/court/verdicts or the channel /guild/moderators/verdicts. Name the channel by its path.',
    );
  });

  it('a feed they left is no name', async () => {
    ava.setSubjectSubscription(VERDICTS, { followed: false, mutedSurfaces: [] });
    expect(await level('verdicts', 'quiet')).toMatch(/^Nothing called verdicts/);
  });
});

describe('⭐ `notify forward`', () => {
  it('an app’s and a feed’s, on and off; a kind is there already; the log stays', async () => {
    expect(await forward('messages', true)).toBe('messages also goes to your inbox now.');
    expect(ava.app('messages').isForwarded()).toBe(true);
    expect(await forward('messages', false)).toBe('messages no longer goes to your inbox.');
    expect(ava.app('messages').isForwarded()).toBe(false);
    expect(await forward('verdicts', true)).toBe('verdicts also goes to your inbox now.');
    // A stored choice, so whoever posts can find them while they are away.
    expect(ava.getSubjectSubscription(VERDICTS)).toMatchObject({ followed: true, forward: true });
    expect(await forward('verdicts', false)).toBe('verdicts no longer goes to your inbox.');
    expect(await forward('bills', true)).toBe('bills is in your inbox already.');
    expect(await forward('log', true)).toBe('The log stays in the log. `log save <name>` keeps a copy.');
  });
});

describe('⭐ `notify forward` with a word left out', () => {
  it('a usage line, and nothing is forwarded', async () => {
    const usage = 'Forward what? notify forward <app or feed> on|off';
    expect(await forward('', null)).toBe(usage);
    expect(await forward('messages', null)).toBe(usage);
    expect(await forward('on', null)).toBe(usage);
    expect(ava.app('messages').isForwarded()).toBe(false);
  });
});

describe('⭐ who may raise one', () => {
  it('an app in its person’s own command does not: only the verb', async () => {
    await expect(
      TestHarnessApi.actAs(ava, () =>
        ExecutionContextApi.run(null, new Trader(), 'onPersonActed', undefined, async () => ava.chooseReach('messages', 'toast')),
      ),
    ).rejects.toThrow(/denied/);
    await expect(
      TestHarnessApi.actAs(ava, () => ExecutionContextApi.run(null, new Trader(), 'x', undefined, async () => ava.setNewsLevel('/platform/news/bills', 'toast'))),
    ).rejects.toThrow(/denied/);
  });
});

describe('⭐ whose settings they are', () => {
  it('nobody else reads what reaches a person, though they hold the body', async () => {
    await expect(asModule('/test/somebody/idea/Script#Script', async () => ava.reachSettings())).rejects.toThrow(/reachSettings/);
    expect((await TestHarnessApi.actAs(ava, () => ava.reachSettings())).log).toBe('warn');
  });
});

describe('bare `notify`', () => {
  it('⭐ five groups, as the requirements print them; one with nothing in it is left out', async () => {
    await forward('verdicts', true);
    said = [];
    const list = makeStuff(() => new NotifyListController());
    const run = (): Promise<void> =>
      TestHarnessApi.actAs(ava, () => list.execute({} as never, { commandGiver: ava, note: () => undefined } as unknown as CommandContext));
    await run();
    const text = said[0]!.line;
    expect(text).toMatch(/^\nPeople {4}Your notify rules \(top = highest precedence\):\n {12}/);
    expect(text).toContain(
      [
        'Game      mentions toast · replies toast · followed quiet · court toast · bills toast',
        '          standing toast · headlines line · security toast (always)',
        'Apps      messages toast · calendar line',
        'Feeds     verdicts line, also to your inbox',
        'Log       warn and above',
      ].join('\n'),
    );
    channels = [];
    said = [];
    await run();
    expect(said[0]!.line).not.toContain('Feeds');
  });
});

describe('⭐ delivery obeys the level (D13)', () => {
  beforeEach(() => {
    vi.spyOn(PlayerApi, 'isAvatarIdentityPath').mockReturnValue(true);
    vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(false);
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(ava as never);
    vi.spyOn(StuffApi, 'findByIdentityPath').mockReturnValue([]);
    vi.spyOn(AccessApi, 'readersOf').mockResolvedValue({ mode: 'public' } as never);
  });

  it('a kind they made quiet prints nothing and is in the inbox; a line does not pop up', async () => {
    const logic = ProxyApi.unwrap(makeStuff(() => new SocialLogic()) as unknown as Stuff) as unknown as SocialLogic;
    // Its memory, unwrapped with it: these ask what it does, not who may call it.
    const memory = ProxyApi.unwrap(makeStuff(() => new InboxRegistry()) as unknown as Stuff);
    const single = StuffApi.singletonSync.bind(StuffApi);
    vi.spyOn(StuffApi, 'singletonSync').mockImplementation(((path: string, mint: () => Stuff) =>
      path === '/platform/idea/registry/InboxRegistry' ? memory : single(path, mint)) as never);
    const told = (): Promise<void> =>
      logic.notice(AVA, { kind: '/platform/news/replies', reason: 'notify-replied', facts: { who: 'Bo', where: '#floor' } }, ForumsLogic);
    await level('replies', 'quiet');
    said = [];
    await told();
    expect(said).toEqual([]);
    expect(await ava.inboxState()).toMatchObject({ unread: 1 });
    await level('replies', 'line');
    said = [];
    await told();
    expect(said.map((s) => s.tags)).toEqual([['privacy:private']]);
  });
});

describe('⭐ another body of theirs', () => {
  it('has their rules, their levels, their feeds and their log’s level', async () => {
    await level('bills', 'quiet');
    await level('verdicts', 'quiet');
    await level('log', 'fatal');
    const shade = makeStuff(() => new Person()) as unknown as Person;
    await shade.applyForkedState(ava.collectForkSlices());
    expect(shade.newsLevel('/platform/news/bills')).toBe('quiet');
    expect(shade.getSubjectSubscription(VERDICTS)).toMatchObject({ level: 'quiet' });
    expect(shade.logLevel()).toBe('fatal');
    // Their lists and their credentials ride in it: nobody else asks for them.
    const theirs = [
      () => ava.collectForkSlices(), () => ava.forkSlice_NotifyPolicy(), () => ava.forkSlice_SubjectSubscriber(), () => ava.app('messages').forkSlice_Notify(),
    ];
    for (const read of theirs) expect(() => asModule('/test/somebody/idea/Script#Script', read)).toThrow(/denied/i);
  });
});
