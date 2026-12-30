/**
 * ⭐ Somebody inside a circle is told, and what they say reaches those outside
 * (the inbox build's second audit, 1), over a real crossing: the vessel, the
 * parked body and the boundary between them are the game's own. A stand-in that
 * says nobody is in a circle hid the whole of it.
 *
 *   - a security alert while somebody is inside is told to everybody, them too;
 *   - a house's message, a `dm` and a mention to them are shown and kept;
 *   - a mention and a `dm` from inside reach whoever is outside, and are kept;
 *   - a channel's line from inside goes to every reader;
 *   - a line at a log level reaches those inside and out;
 *   - their open card is read again when something is filed from outside;
 *   - ⭐ one person who cannot be asked never stops the others being told.
 */

import '../../../../../test-bootstrap';
import { readFileSync } from 'fs';
import { join } from 'path';
import { parse as parseYaml } from 'yaml';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MessageFrame } from '@saxonberg/types';
import PrimaryAvatar from '../../../agent/PrimaryAvatar';
import type Avatar from '../../../../lib/character/Avatar';
import Interactive from '../../Interactive';
import EventRegistry from '../../registry/EventRegistry';
import ChannelCatalogue from '../../catalogue/ChannelCatalogue';
import NotificationsSource from '../../source/NotificationsSource';
import { ForumsLogic } from '../ForumsLogic';
import { FloorLogic } from '../FloorLogic';
import { AccessApi } from '../../../../api/access';
import { CommandApi } from '../../../../api/command';
import { CourtApi } from '../../../../api/court';
import { DiagnosticApi } from '../../../../api/diagnostics';
import { DocumentApi } from '../../../../api/document';
import { EmploymentApi } from '../../../../api/employment';
import { EventApi } from '../../../../api/event';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { MixinApi } from '../../../../api/mixin';
import { Mml } from '../../../../api/mml';
import { ModuleApi } from '../../../../api/module';
import { MudlogApi } from '../../../../api/mudlog';
import { ParcelApi } from '../../../../api/parcel';
import { PlayerApi } from '../../../../api/player';
import { PressApi } from '../../../../api/press';
import { RecordApi } from '../../../../api/record';
import { SandboxApi } from '../../../../api/sandbox';
import { ShadowApi } from '../../../../api/shadow';
import { SocialApi } from '../../../../api/social';
import { StuffApi } from '../../../../api/stuff';
import { WikiApi } from '../../../../api/wiki';
import { User } from '../../../../lib/identity/User';
import { Document } from '../../../../lib/persistence/Document';
import { Stuff } from '../../../../lib/stuff/Stuff';
import { asModule, makeStuff, seedKernelContentStore } from '../../../../lib/security/__tests__/test-setup';
import { installKeptFake, type KeptFake } from '../../../../lib/document/__tests__/kept-fake';

// Each test crosses for real: the vessel's whole session ceremony.
vi.setConfig({ testTimeout: 30_000 });

const CONTENT = join(process.cwd(), '../content/platform/content');
const yaml = (at: string): Record<string, unknown> => parseYaml(readFileSync(join(CONTENT, at), 'utf8')) as Record<string, unknown>;
const WORDS: Record<string, string> = {
  'security-alert': 'reasons/notify/security-alert.yaml',
  'message-said': 'reasons/notify/message-said.yaml',
  'notify-mentioned': 'reasons/notify/notify-mentioned.yaml',
  'floor-notice-law': 'reasons/floor/told/floor-notice-law.yaml',
};

const INA = PrimaryAvatar.getTemplatePath('ina');
const BEA = PrimaryAvatar.getTemplatePath('bea');
const SCOPE = '/home/ina';
const CLEAR = { ok: () => true, needsEyes: () => false, refusal: () => null, mostFixable: () => null, nameOf: () => 'phone', through: [], byNature: true };

class Employment {}
class Press {}

let ina: PrimaryAvatar;
let bea: PrimaryAvatar;
let kept: KeptFake;
let heard: { ina: MessageFrame[]; bea: MessageFrame[] };
let broke: string[];
let socks = 0;

/** A person at a screen: their frames land in `into`. */
async function person(id: string, name: string, into: MessageFrame[]): Promise<PrimaryAvatar> {
  const avatar = await StuffApi.create(() => new PrimaryAvatar(), { playerId: id });
  Stuff._stampTemplatePath(avatar, PrimaryAvatar.getTemplatePath(id));
  // Filed under who they are, as a login files them.
  StuffApi.unregister(avatar);
  StuffApi.register(avatar);
  avatar.setName(name);
  const line = await StuffApi.create(() => new Interactive(`sock-${++socks}`, `sess-${socks}`, Object.assign(new User(), { _id: `u-${id}` })));
  vi.spyOn(line, 'sendMessage').mockImplementation(((f: MessageFrame) => void into.push(f)) as never);
  line.transferTo(avatar);
  line.markWelcomed();
  return avatar;
}

/** `who`'s own act, wherever they stand. */
const acts = <T>(who: Stuff, act: () => Promise<T>): Promise<T> =>
  ExecutionContextApi.runRoot(who, 'act', () => {
    ExecutionContextApi.tagActingAuthor(who);
    return act();
  }, { acting: { actor: who }, circleScope: who.getCircleScope() ?? undefined });
const by = (caller: object, act: () => Promise<void>): Promise<void> =>
  ExecutionContextApi.run(null, caller, 'act', undefined, async () => act()) as Promise<void>;

const alert = (): Promise<void> => by(new Press(), () => SocialApi.onSignInChanged({ path: '/compact/x', headline: 'Change your password', alert: true }, true));
const hired = (who: string): Promise<void> => by(new Employment(), () => SocialApi.message(who, { who: "Dave's Bar", reason: 'message-said', facts: { text: 'You start Monday.' } }));
const lines = (frames: MessageFrame[]): string[] => frames.map((f) => Mml.stripTags(String(f.body)));
const entries = (folder: string): Record<string, unknown>[] => [...kept.docs].filter(([p]) => p.startsWith(`${folder}/`)).map(([, d]) => d.data);

/** Ina steps into her own circle; the body she wears in there. */
async function goIn(): Promise<Avatar> {
  await SandboxApi.enter(ina);
  heard.ina.length = 0;
  heard.bea.length = 0;
  broke.length = 0;
  return SandboxApi.activeBodyFor('ina')!;
}

beforeEach(async () => {
  seedKernelContentStore([
    { path: '/platform/place/sandbox/CircleFloor', class: '/platform/place/sandbox/CircleFloor', data: {} },
    { path: '/platform/agent/sandbox/SandboxAvatar', class: '/platform/agent/sandbox/SandboxAvatar', data: { playerId: '' } },
    { ...(yaml('platform/idea/app/messages.yaml') as { class: string; data: Record<string, unknown> }), path: '/platform/idea/app/messages' },
  ]);
  Document.setMarshallerResolver(() => undefined, async () => undefined);
  StuffApi.clearAll();
  ShadowApi._clearAllForTesting();
  EventApi._clearAllForTesting();
  ExecutionContextApi._clearForTesting();
  const reg = await StuffApi.create(() => {
    const r = new EventRegistry();
    Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
    return r;
  });
  StuffApi.unregister(reg);
  StuffApi.register(reg);
  EventApi._setRegistryForTesting(reg);
  ModuleApi._stampForTest(Employment, '/platform/idea/api/EmploymentLogic#EmploymentLogic');
  ModuleApi._stampForTest(Press, '/platform/idea/api/PressLogic#PressLogic');

  heard = { ina: [], bea: [] };
  broke = [];
  kept = installKeptFake();
  vi.spyOn(RecordApi, 'record').mockImplementation(() => undefined);
  vi.spyOn(DiagnosticApi, 'record').mockImplementation(async (d) => void broke.push(d.message));
  const rowed = CommandApi.reasons();
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => {
    const at = WORDS[code];
    if (at === undefined) return null;
    const reason = rowed.parse(yaml(at), `/platform/${at.slice(0, -5)}`);
    return { line: reason.say(facts), topic: reason.getTopic() };
  });
  const news = ['security', 'mentions', 'bills'].map((k) => ({ getPath: () => `/platform/news/${k}`, getData: () => yaml(`news/${k}.yaml`) }));
  vi.spyOn(DocumentApi, 'shippedOfKind').mockImplementation((async (_kind: string, at?: string) => news.filter((n) => at === undefined || n.getPath() === at)) as never);
  vi.spyOn(AccessApi, 'readersOf').mockResolvedValue({ mode: 'public' } as never);
  vi.spyOn(ParcelApi, 'homePathFor').mockImplementation((p) => (p == null ? null : `/home/${p.slice(p.lastIndexOf('/') + 1)}`));
  vi.spyOn(PlayerApi, 'nameInFullOf').mockImplementation(async (id: string) => (id === 'bea' ? 'Bea' : 'Ina'));
  vi.spyOn(PressApi, 'onSignIn').mockReturnValue([]);
  vi.spyOn(EmploymentApi, 'waitingOn').mockResolvedValue([]);
  vi.spyOn(CourtApi, 'waitingOn').mockResolvedValue([]);
  vi.spyOn(WikiApi, 'stamp').mockImplementation((async (text: string) => ({ ok: true, body: Mml.escape(text), mentions: /@Bea/.test(text) ? [BEA] : /@Ina/.test(text) ? [INA] : [], mass: null })) as never);
  // Whether a carrier reaches is another file's question; that the boundary lets it be asked is this one's.
  vi.spyOn(PrimaryAvatar.prototype, 'lineReach').mockReturnValue(CLEAR as never);
  vi.spyOn(PrimaryAvatar.prototype, 'receptionRefusal').mockReturnValue(null);
  vi.spyOn(PrimaryAvatar.prototype, 'missesFrame').mockReturnValue(false);
  const isActive = MixinApi.isActive.bind(MixinApi);
  vi.spyOn(MixinApi, 'isActive').mockImplementation(((o: Stuff, m: string) => m === 'AetherMixin' || isActive(o, m as never)) as never);

  ina = await person('ina', 'Ina', heard.ina);
  bea = await person('bea', 'Bea', heard.bea);
  vi.spyOn(PlayerApi, 'connectedAvatars').mockReturnValue([ina, bea] as never);
  for (const a of [ina, bea]) await acts(a, () => a.setInstalledApps(['/platform/idea/app/messages']) as Promise<void>);
});

afterEach(async () => {
  if (SandboxApi.sessionForScope(SCOPE)) await SandboxApi.closeSession(SCOPE);
  ExecutionContextApi._clearForTesting();
  vi.restoreAllMocks();
});

describe('⭐ told from outside, with somebody inside a circle', () => {
  it('a security alert reaches everybody online, and them', async () => {
    await goIn();
    await alert();
    expect(broke).toEqual([]);
    expect(lines(heard.bea)).toEqual([expect.stringMatching(/Change your password/)]);
    expect(lines(heard.ina)).toEqual([expect.stringMatching(/Change your password/)]);
  });

  it('⭐ one person who cannot be asked does not stop the others, and it is kept as a diagnostic', async () => {
    const isAttended = PrimaryAvatar.prototype.isAttended;
    vi.spyOn(PrimaryAvatar.prototype, 'isAttended').mockImplementation(function (this: Avatar) {
      if (this.getPlayerId() === 'ina') throw new Error('no answer');
      return isAttended.call(this);
    });
    await alert();
    expect(lines(heard.bea)).toEqual([expect.stringMatching(/Change your password/)]);
    expect(broke).toEqual([expect.stringMatching(/no answer/)]);
  });

  it('a house’s message is shown to them and kept', async () => {
    await goIn();
    await hired(INA);
    expect(broke).toEqual([]);
    expect(entries('/home/ina/phone')).toEqual([expect.objectContaining({ who: "Dave's Bar", readAt: expect.any(Number) })]);
    expect(lines(heard.ina)).toEqual(["Message from Dave's Bar: You start Monday."]);
  });

  it('a mention, and a `dm`, are told and kept; the `dm` can be answered from in there', async () => {
    const worn = await goIn();
    await acts(bea, () => bea.tell(ina, 'hello @Ina'));
    expect(broke).toEqual([]);
    expect(lines(heard.ina)[0]).toMatch(/ → you: hello @Ina$/);
    expect(entries('/home/ina/phone')).toEqual([expect.objectContaining({ from: BEA })]);
    expect(entries('/home/ina/inbox')).toEqual([expect.objectContaining({ kind: '/platform/news/mentions' })]);
    expect(await acts(worn, () => worn.whoToAnswer(false))).toEqual({ here: [bea], away: [], count: 1 });
  });

  it('a line at a log level reaches both, whichever body each is on', async () => {
    const worn = await goIn();
    MudlogApi.fatal(Mml.compose`The world goes down.`, { to: [worn, bea] });
    expect(lines(heard.bea)).toEqual(['The world goes down.']);
    expect(lines(heard.ina)).toEqual(['The world goes down.']);
  });

  it('their open card is read again', async () => {
    const worn = await goIn();
    const source = makeStuff(() => new NotificationsSource());
    const pushed: unknown[] = [];
    const sub = { holder: () => worn, isOpen: () => true, noteCause: () => undefined, push: (d: unknown) => pushed.push(d), state: undefined };
    const registry = <T>(fn: () => T): T => asModule('/platform/idea/registry/SubscriptionRegistry', fn);
    await acts(worn, async () => registry(() => source.openSubscription(sub as never, { shows: 'phone' })));
    await hired(INA);
    registry(() => source.pokeSubscriptions(worn));
    await vi.waitFor(() => expect(pushed).toHaveLength(1));
    expect(JSON.stringify(pushed)).toContain('You start Monday.');
    expect(broke).toEqual([]);
  });
});

describe('⭐ somebody whose own handling fails', () => {
  /** Bea's handling of any line throws. */
  const deafen = (): void => {
    const handle = (PrimaryAvatar.prototype as unknown as { handleMessage(f: MessageFrame): void }).handleMessage;
    vi.spyOn(PrimaryAvatar.prototype as unknown as { handleMessage(f: MessageFrame): void }, 'handleMessage').mockImplementation(function (this: Avatar, f) {
      if (this.getPlayerId() === 'bea') throw new Error('out of order');
      handle.call(this, f);
    });
  };
  const unread = (folder: string): void => {
    expect(entries(folder)).toHaveLength(1);
    expect(entries(folder)[0]!.readAt ?? null).toBeNull();
  };

  it('⭐ a broadcast waits among their messages, and the failure is kept with whose it was', async () => {
    deafen();
    const kept = vi.mocked(DiagnosticApi.record);
    kept.mockClear();
    await acts(ina, () => ina.announce([bea], 'the well is dry', '/test'));
    unread('/home/bea/phone');
    expect(kept.mock.calls.map(([d]) => [d.path, d.message])).toContainEqual([BEA, 'a broadcast was not shown to them: out of order']);
  });

  it('⭐ news told as it comes, and a house’s message, are not filed as read', async () => {
    deafen();
    await by(FloorLogic as never, () => SocialApi.notice(BEA, { kind: '/platform/news/bills', reason: 'floor-notice-law', facts: { n: 7 } }));
    unread('/home/bea/inbox');
    await hired(BEA);
    unread('/home/bea/phone');
    expect(broke).toEqual([expect.stringMatching(/news was not told as it came: out of order/), expect.stringMatching(/not shown as it came: out of order/)]);
  });

  it('⭐ `reply` never answers somebody they ignore, whose line they never saw', async () => {
    await acts(ina, () => ina.tell(bea, 'first'));
    expect((await acts(bea, () => bea.whoToAnswer(false))).here).toEqual([ina]);
    const moss = await person('moss', 'Moss', []);
    bea.addContact({ kind: 'avatar', playerId: 'moss', label: 'ignored', source: 'self', addedAt: 0 });
    await acts(moss, () => moss.tell(bea, 'me again'));
    expect((await acts(bea, () => bea.whoToAnswer(false))).here).toEqual([ina]);
  });
});

describe('⭐ said from inside a circle', () => {
  it('a mention reaches somebody outside, and is kept', async () => {
    const worn = await goIn();
    await acts(worn, () =>
      by(ForumsLogic, () =>
        SocialApi.notice(BEA, { kind: '/platform/news/mentions', reason: 'notify-mentioned', facts: { who: 'Ina', where: '#floor' }, from: INA, place: '/test/floor' })));
    expect(broke).toEqual([]);
    expect(entries('/home/bea/inbox')).toEqual([expect.objectContaining({ from: INA })]);
    expect(lines(heard.bea)).toHaveLength(1);
  });

  it('a `dm` reaches a contact outside, is kept, and can be answered', async () => {
    const worn = await goIn();
    // She keeps a list of whom she ignores, so whose the line is has to be asked of somebody inside.
    bea.addContact({ kind: 'avatar', playerId: 'moss', label: 'ignored', source: 'self', addedAt: 0 });
    await acts(worn, async () => {
      worn.addContact({ kind: 'avatar', playerId: 'bea', label: 'friends', source: 'self', addedAt: 0 });
      const to = await worn.addressees([], 'bea');
      expect(to).toEqual({ here: [bea], away: [], count: 1 });
      await worn.tell(to.here, 'hello out there');
    });
    expect(broke).toEqual([]);
    expect(lines(heard.bea)).toEqual([expect.stringMatching(/ → you: hello out there$/)]);
    expect(entries('/home/bea/phone')).toEqual([expect.objectContaining({ from: INA, readAt: expect.any(Number) })]);
    expect((await acts(bea, () => bea.whoToAnswer(false))).count).toBe(1);
  });

  it('a channel’s line goes to every reader, even past one who cannot be asked', async () => {
    const worn = await goIn();
    const channels = makeStuff(() => new ChannelCatalogue()) as unknown as {
      sendLine(c: unknown, r: readonly Stuff[], b: Mml, f: unknown): Promise<Set<string>>;
    };
    const feed = { isReadOnly: () => true, getPath: () => '/test/news', isFollowedByDefault: () => false };
    vi.spyOn(PrimaryAvatar.prototype, 'subjectSubscription').mockResolvedValue({ followed: true, mutedSurfaces: [] });
    const shown = await acts(worn, () => channels.sendLine(feed, [bea], Mml.compose`hi`, { tags: [], meta: { timestamp: 1 }, payload: () => ({}) }));
    expect(broke).toEqual([]);
    expect([...shown]).toEqual([BEA]);
    expect(lines(heard.bea)).toEqual(['hi']);
    vi.spyOn(PrimaryAvatar.prototype, 'canBeShown').mockImplementation(function (this: Avatar) {
      if (this.getPlayerId() === 'ina') throw new Error('no answer');
      return true;
    });
    heard.bea.length = 0;
    await acts(bea, () => channels.sendLine(feed, [ina, bea], Mml.compose`again`, { tags: [], meta: { timestamp: 1 }, payload: () => ({}) }));
    expect(lines(heard.bea)).toEqual(['again']);
    expect(broke).toEqual([expect.stringMatching(/no answer/)]);
  });
});
