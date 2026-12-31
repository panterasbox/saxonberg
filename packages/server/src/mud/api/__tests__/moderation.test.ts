/**
 * ModerationApi W0 — the seat and the record, with nothing wired.
 *
 *   - the grant (`ModerationApi.moderates`): an appointed constable, the office holder (ex
 *     officio), a handed-off office, nobody;
 *   - the hold-and-sentence table for the judge and a non-judge, the
 *     two-week clamp, and the refusals;
 *   - act now, cite after (the cite window, on the moderation clock);
 *   - the public read's projection carries no person.
 *
 * ⚠ Paths are synthetic (`/test/**`): a kernel test must not name shipped
 * content (`lint:test-content`). The realm organization is named to the
 * test's by the setting, exactly as the shipped setting names the
 * Constabulary.
 */

import '../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { MobileMixin } from '../../lib/spatial/Mobile';
import { mkdtempSync, writeFileSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { Idea } from '../../lib/stuff/Idea';
import { EmployedMixin } from '../../lib/employment/Employed';
import Organization from '../../platform/idea/Organization';
import { StuffApi } from '../stuff';
import { ProxyApi } from '../proxy';
import { AppApi } from '../app';
import { CompactApi } from '../compact';
import { DocumentApi } from '../document';
import { ExecutionContextApi } from '../execution-context';
import { ModerationApi, type ModerationSubject, type ActDone, type FileDone, type LogRow, type QueueRow } from '../moderation';
import { RecordApi } from '../record';
import { MessageApi } from '../message';
import { Refusal } from '../../lib/errors';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { Document } from '../../lib/persistence/Document';
import { makeStuff, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import { recountTracked } from './tracked-recount';
import { ModerationLogic } from '../../platform/idea/api/ModerationLogic';
import { ModerationNode } from '../../lib/moderation/ModerationNode';
import type { Sanction } from '../../lib/moderation/Sanction';
import type Interactive from '../../platform/idea/Interactive';
import Login from '../../platform/idea/Login';
import ContactsIgnoreController from '../../platform/idea/cmd/social/people/contacts/ContactsIgnoreController';
import type { StoredDocument } from '../../lib/document/StoredDocument';
import type { Stuff } from '../../lib/stuff/Stuff';
import { CitizenMixin } from '../../lib/governance/Citizen';
import { BeliefStoreMixin, RECOGNITION } from '../../lib/belief/BeliefStore';
import ModerationEvent from '../../lib/moderation/ModerationEvent';
import { VocalMixin } from '../../lib/message/Vocal';
import { SensorMixin } from '../../lib/message/Sensor';
import { ContainableMixin } from '../../lib/spatial/Containable';
import { NamedMixin } from '../../lib/description/Named';
import Place from '../../lib/stuff/Place';
import { ContainmentApi } from '../containment';
import { ReactionApi } from '../reaction';
import { CommandApi } from '../command';
import { Mml } from '../mml';
import { ConnectionApi } from '../connection';
import { ChatApi } from '../chat';
import { EventApi } from '../event';
import { Events } from '../../lib/events';
import type { User } from '../../lib/identity/User';
import type { MessageFrame } from '@saxonberg/types';
import { PlayerApi } from '../player';
import type Exit from '../../lib/boundary/Exit';
import * as moderationModule from '../moderation';
import { StreamApi } from '../stream';
import { ParcelApi } from '../parcel';
import { SocialApi } from '../social';
import { StandingApi } from '../standing';
import { SubjectApi } from '../subject';
import StreamRelay from '../../platform/idea/StreamRelay';
import { AccountLink } from '../../lib/identity/AccountLink';
import { User as UserDoc } from '../../lib/identity/User';
import { TwitchClient } from '../../../backend/TwitchClient';
// @ts-expect-error ⛔ No Api returns an address: the row's class is not
// exported from the Api module (moderation-go-live D7). Should it ever be,
// this line stops being an error and the typecheck fails.
import type { AccountAddress } from '../moderation';

const REALM_ORG = '/test/idea/constabulary';
const VENUE_ORG = '/test/idea/venue';
const MIN = 60_000;
const DAY = 24 * 60 * MIN;

/** A seat holder: employed, and a moderated body (an Avatar is both), so it
 *  may ask `ModerationApi.moderates` about itself. */
class Person extends EmployedMixin(CitizenMixin(Idea)) {
  static _mixinName = 'Person';
}

/* ─── an in-memory record with the query shapes the logic uses ─── */

type Doc = Record<string, unknown> & { _id?: string };
let store: Map<string, Doc[]>;
let ids = 0;

function col(name: string): Doc[] {
  let arr = store.get(name);
  if (!arr) {
    arr = [];
    store.set(name, arr);
  }
  return arr;
}

/** A dotted path into a stored row (`state.NamedMixin.fields.name`). */
function at(doc: Doc, key: string): unknown {
  return key.split('.').reduce<unknown>((o, k) => (o && typeof o === 'object' ? (o as Record<string, unknown>)[k] : undefined), doc);
}

function matches(doc: Doc, query: Record<string, unknown>): boolean {
  return Object.entries(query).every(([k, v]) => {
    if (k === '$or') return (v as Array<Record<string, unknown>>).some((q) => matches(doc, q));
    const got = at(doc, k);
    if (v && typeof v === 'object' && '$gte' in (v as object)) {
      const r = v as { $gte: string; $lt: string };
      return typeof got === 'string' && got >= r.$gte && got < r.$lt;
    }
    if (v && typeof v === 'object' && '$in' in (v as object)) {
      return ((v as { $in: unknown[] }).$in).includes(got);
    }
    if (v && typeof v === 'object' && '$lt' in (v as object)) {
      return typeof got === 'number' && got < (v as { $lt: number }).$lt;
    }
    if (v && typeof v === 'object' && '$regex' in (v as object)) {
      const r = v as { $regex: string; $options?: string };
      return typeof got === 'string' && new RegExp(r.$regex, r.$options).test(got);
    }
    if (Array.isArray(got)) return got.includes(v);
    return got === v;
  });
}

function installStore(): void {
  store = new Map();
  ids = 0;
  const save = vi.fn(async (collection: string, doc: Doc) => {
    const arr = col(collection);
    const id = doc._id ?? String(++ids);
    const idx = arr.findIndex((d) => d._id === id);
    if (idx >= 0) arr[idx] = { ...doc, _id: id };
    else arr.push({ ...doc, _id: id });
    return id;
  });
  const find = vi.fn(
    async (
      collection: string,
      query: Record<string, unknown>,
      options?: { sort?: Record<string, 1 | -1>; limit?: number; skip?: number },
    ) => {
      let rows = col(collection).filter((d) => matches(d, query));
      const sort = options?.sort;
      if (sort) {
        const [[key, dir]] = Object.entries(sort) as [[string, 1 | -1]];
        rows = rows.slice().sort((a, b) => (Number(a[key]) - Number(b[key])) * dir);
      }
      const skip = options?.skip ?? 0;
      rows = rows.slice(skip, options?.limit !== undefined ? skip + options.limit : undefined);
      return rows.map((r) => ({ ...r }));
    },
  );
  const findById = vi.fn(async (collection: string, id: string) => col(collection).find((d) => d._id === id) ?? null);
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ save, find, findById, delete: vi.fn(), isConnected: () => true }) as unknown as PersistenceManager,
  );
  Document.setMarshallerResolver(() => undefined, async () => undefined);
}

/* ─── the world ─── */

let founder: Person;
let constable: Person;
let nobody: Person;
let officeHolder: Person | null;

const GRANT = { acts: ['delete', 'mute', 'eject', 'ban'], levels: ['character', 'account', 'network'] };

function standUp(): void {
  const org = makeStuffAtPath(() => new Organization(), REALM_ORG);
  org.appointingAuthority = { kind: 'office', office: 'high-constable' };
  org.positions = [
    { key: 'high-constable', label: 'holding the realm', noun: 'High Constable', wageRate: 0, exOfficio: true, moderates: GRANT as never },
    { key: 'constable', label: 'keeping the peace', noun: 'constable', wageRate: 0, reportsTo: 'high-constable', moderates: GRANT as never },
  ];
  const venue = makeStuffAtPath(() => new Organization(), VENUE_ORG);
  venue.appointingAuthority = { kind: 'entity', path: '/test/agent/owner' };
  venue.positions = [
    { key: 'bouncer', label: 'on the door', noun: 'bouncer', wageRate: 0, moderates: { acts: ['eject'], levels: [] } as never },
  ];
  founder = makeStuffAtPath(() => new Person(), '/test/agent/founder');
  constable = makeStuffAtPath(() => new Person(), '/test/agent/constable');
  nobody = makeStuffAtPath(() => new Person(), '/test/agent/nobody');
  (constable as unknown as { employments: unknown[] }).employments = [
    { organizationPath: REALM_ORG, positionKey: 'constable', status: 'off-shift', hiredAt: 0 },
  ];
  officeHolder = founder;
}

/** The Post's channels — a private seat's reach (standing D41). */
const POST_ORG = '/test/idea/post';
const POST_HELP = '/test/post/channels/help';

/**
 * The Saxonberg Post's shape (standing D41): a moderator seat granted
 * delete, mute and eject at the character level, its organization holding
 * title over its channels. Returns a person seated there.
 */
function standUpPost(): Person {
  const post = makeStuffAtPath(() => new Organization(), POST_ORG);
  post.appointingAuthority = { kind: 'entity', path: '/test/agent/editor' };
  post.positions = [
    { key: 'moderator', label: 'keeping the channels', noun: 'moderator', wageRate: 0, moderates: { acts: ['delete', 'mute', 'eject'], levels: ['character'] } as never },
  ];
  vi.spyOn(ParcelApi, 'extentsOwnedBy').mockImplementation((async (o: { kind: string; templatePath?: string }) =>
    o.kind === 'organization' && o.templatePath === POST_ORG ? ['/test/post/channels'] : []) as never);
  vi.spyOn(SubjectApi, 'subjectAt').mockResolvedValue(null);
  const mod = makeStuffAtPath(() => new Person(), '/test/agent/post-mod');
  (mod as unknown as { employments: unknown[] }).employments = [
    { organizationPath: POST_ORG, positionKey: 'moderator', status: 'off-shift', hiredAt: 0 },
  ];
  return mod;
}

function as<T>(actor: Stuff, fn: () => Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(actor, 'test', fn, { acting: { actor } });
}

/**
 * The acts in force on `key`, asked as the only caller the read admits: a
 * moderated body answering for that account (D25).
 */
function sanctionsOf(key: string): readonly Sanction[] {
  const asker = makeStuff(() => new Body());
  asker.account = key.replace(/^account:/, '');
  return ExecutionContextApi.runRoot(asker, 'test', () => ModerationApi.activeSanctions(key), { acting: { actor: asker } });
}

/** Ask as a player's own list (`contacts ignore`) — the only caller of the who-is-this reads (D25). */
function asList<T>(fn: () => Promise<T> | T, viewer: Stuff = founder): Promise<T> {
  const list = makeStuff(() => new ContactsIgnoreController());
  return Promise.resolve(ExecutionContextApi.runRoot(list, 'test', fn, { acting: { actor: viewer } }));
}

/** Call as the network boundary does: the root `Backend` plants, a class the mud loader never stamped. */
function atBoundary<T>(fn: () => T): T {
  class Backend {}
  return ExecutionContextApi.runRoot(Backend, 'test', fn, { acting: { system: 'auth' } });
}

/** Ask the door as the sign-in screen does, for account `userId`. */
function door(userId: string, playerId: string | null): Promise<Refusal | null> {
  const interactive = { getUser: () => ({ _id: userId }) } as unknown as Interactive;
  const login = makeStuff(() => new Login(interactive));
  return ExecutionContextApi.runRoot(login, 'test', () => login.entryRefusal(playerId), { acting: { system: 'test' } });
}

const conduct = {
  getData: () => ({
    title: 'Test code',
    version: 'v0',
    status: 'test',
    applies: '',
    preamble: '',
    rules: [1, 2, 3, 4, 5, 6, 7, 8].map((number) => ({ number, title: `Rule ${number}.`, text: '' })),
    notCovered: '',
    enforcement: '',
  }),
} as unknown as StoredDocument;

const subject = { key: 'account:iffy', playerId: 'iffy-1', name: 'Iffy' };

beforeEach(async () => {
  installStore();
  standUp();
  vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) =>
    key === 'moderation.realmOrganization' ? REALM_ORG : undefined) as never);
  vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (s, key) => s === officeHolder && key === 'high-constable');
  // The judge is the jury pool — today its founding pool of one (courts-slate).
  vi.spyOn(CompactApi, 'inJuryPool').mockImplementation(async (s) => s === founder);
  vi.spyOn(DocumentApi, 'read').mockImplementation(async () => conduct);
  await ModerationApi.setClockOffsetForTest(0);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('the grant — who holds a seat that may moderate (read by moderation, not by the body)', () => {
  const moderates = (p: Person) => as(p, () => ModerationApi.moderates(p.stuffId));
  const seatOf = async (p: Person): Promise<string> => {
    await as(p, () => ModerationApi.act({ act: 'mute', subject, node: 'realm', rule: 2 }));
    const rows: LogRow[] = await ModerationApi.history('public');
    return rows[0]!.line;
  };

  it('⭐ the office holder holds the head chair ex officio — the log reads *the High Constable*', async () => {
    expect(await moderates(founder)).toBe(true);
    expect(await seatOf(founder)).toMatch(/^the High Constable muted /);
  });

  it('an appointed constable holds the constable seat', async () => {
    expect(await moderates(constable)).toBe(true);
    expect(await seatOf(constable)).toMatch(/^a constable muted /);
  });

  it('a handed-off office moves the chair with it', async () => {
    officeHolder = nobody;
    expect(await moderates(founder)).toBe(false);
    expect(await moderates(nobody)).toBe(true);
  });

  it('nobody holds nothing; an exited seat grants nothing', async () => {
    expect(await moderates(nobody)).toBe(false);
    (constable as unknown as { employments: Array<{ status: string }> }).employments[0]!.status = 'quit';
    expect(await moderates(constable)).toBe(false);
  });

  it('a body may ask only about itself', async () => {
    await expect(as(nobody, async () => ModerationApi.moderates(founder.stuffId))).rejects.toThrow();
  });
});

describe('act — holds and sentences', () => {
  it("⭐ a non-judge's long act is a hold, clamped to the two-week backstop, and says so", async () => {
    const at = ModerationApi.now();
    const done = (await as(constable, () =>
      ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '3w', rule: 2 }),
    )) as ActDone;
    expect(done.ok).toBe(true);
    expect(done.class).toBe('hold');
    expect(done.clamped).toBe(true);
    expect(done.until! - at).toBeGreaterThanOrEqual(14 * DAY);
    expect(done.until! - at).toBeLessThan(14 * DAY + MIN);
    expect(done.seat).toBe('a constable');
  });

  it('a non-judge may not enter a sentence: permanent, account or network', async () => {
    for (const req of [
      { act: 'mute' as const, subject, node: 'realm', duration: 'permanent' },
      { act: 'ban' as const, subject, node: 'realm', level: 'account' as const, duration: '7d' },
      { act: 'ban' as const, subject, node: 'realm', level: 'network' as const },
    ]) {
      const answer = await as(constable, () => ModerationApi.act(req));
      expect(answer).toBeInstanceOf(Refusal);
      expect((answer as Refusal).reason).toBe('moderation-needs-judge');
    }
  });

  it("⭐ the judge's act over a day is a sentence; a short one is a hold", async () => {
    const long = (await as(founder, () =>
      ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '3w' }),
    )) as ActDone;
    expect(long.class).toBe('sentence');
    expect(long.clamped).toBe(false);
    const short = (await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm' }))) as ActDone;
    expect(short.class).toBe('hold');
    expect(short.until! - ModerationApi.now()).toBeLessThanOrEqual(10 * MIN);
    const account = (await as(founder, () =>
      ModerationApi.act({ act: 'ban', subject, node: 'channel:x', level: 'account', duration: '1d' }),
    )) as ActDone;
    expect(account.class).toBe('sentence');
    expect(account.node).toBe('realm');
    const forever = (await as(founder, () =>
      ModerationApi.act({ act: 'ban', subject, node: 'realm', duration: 'permanent' }),
    )) as ActDone;
    expect(forever.until).toBeNull();
  });

  it('an account ban has no default length', async () => {
    const answer = await as(founder, () => ModerationApi.act({ act: 'ban', subject, node: 'realm', level: 'account' }));
    expect((answer as Refusal).reason).toBe('moderation-needs-duration');
  });

  it('refuses the unseated, the out-of-reach, a missing rule and a bad length', async () => {
    const r = async (actor: Stuff, req: Parameters<typeof ModerationApi.act>[0]): Promise<string> =>
      ((await as(actor, () => ModerationApi.act(req))) as Refusal).reason;
    expect(await r(nobody, { act: 'mute', subject, node: 'realm' })).toBe('moderation-not-seated');
    expect(await r(founder, { act: 'mute', subject, node: 'realm', rule: 99 })).toBe('moderation-no-such-rule');
    expect(await r(founder, { act: 'mute', subject, node: 'realm', duration: 'soon' })).toBe('moderation-bad-duration');
    // A bouncer's seat grants eject only, and its organization holds no extent here.
    const bouncer = makeStuffAtPath(() => new Person(), '/test/agent/bouncer');
    (bouncer as unknown as { employments: unknown[] }).employments = [
      { organizationPath: VENUE_ORG, positionKey: 'bouncer', status: 'off-shift', hiredAt: 0 },
    ];
    expect(await r(bouncer, { act: 'mute', subject, node: 'realm' })).toBe('moderation-out-of-reach');
  });

  it("⭐ a seat reaches the channels under its organization's extent, and nothing past it (standing D41)", async () => {
    const mod = standUpPost();
    const r = async (actor: Stuff, req: Parameters<typeof ModerationApi.act>[0]): Promise<unknown> => {
      const answer = await as(actor, () => ModerationApi.act(req));
      return answer instanceof Refusal ? answer.reason : (answer as ActDone).node;
    };
    const help = `channel:${POST_HELP}`;
    expect(await r(mod, { act: 'mute', subject, node: help, duration: '10m' })).toBe(help);
    expect(await r(mod, { act: 'eject', subject, node: help })).toBe(help);
    // Nowhere else: another holder's channel, a channel named by no path, the realm, a relay.
    expect(await r(mod, { act: 'mute', subject, node: 'channel:/compact/legislature/floor' })).toBe('moderation-out-of-reach');
    expect(await r(mod, { act: 'mute', subject, node: 'channel:/test/post/channelsX' })).toBe('moderation-out-of-reach');
    expect(await r(mod, { act: 'mute', subject, node: 'channel:help-id' })).toBe('moderation-out-of-reach');
    expect(await r(mod, { act: 'mute', subject, node: 'realm' })).toBe('moderation-out-of-reach');
    expect(await r(mod, { act: 'mute', subject, node: 'relay:twitch:bobalu' })).toBe('moderation-out-of-reach');
    // Account and network are the Constabulary's: an account ban is realm-wide, out of reach.
    expect(await r(mod, { act: 'ban', subject, node: help, level: 'account', duration: '1d' })).toBe('moderation-out-of-reach');
    // ⭐ A constable still acts everywhere — the Post's channel and a relayed chat included.
    expect(await r(constable, { act: 'mute', subject, node: help, duration: '10m' })).toBe(help);
    expect(await r(constable, { act: 'mute', subject, node: 'relay:twitch:bobalu', duration: '10m' })).toBe('relay:twitch:bobalu');
  });

  it('⚠ an act with nobody acting is a defect, not a refusal', async () => {
    await expect(ModerationApi.act({ act: 'mute', subject, node: 'realm' })).rejects.toThrow(/nobody is acting/);
  });

  it('entries number on from the record', async () => {
    const a = (await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm' }))) as ActDone;
    const b = (await as(founder, () => ModerationApi.act({ act: 'eject', subject, node: 'channel:x' }))) as ActDone;
    expect(b.entry).toBe(a.entry + 1);
  });
});

describe('the record — amendments and the clock', () => {
  it('⭐ a mute lapses on the moderation clock; nothing lifts it', async () => {
    await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'channel:help', rule: 2 }));
    expect(sanctionsOf(subject.key)).toHaveLength(1);
    await ModerationApi.setClockOffsetForTest(11 * MIN);
    expect(sanctionsOf(subject.key)).toHaveLength(0);
  });

  it('act now, cite after — inside the window only', async () => {
    const act = (await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm' }))) as ActDone;
    const cited = (await as(founder, () => ModerationApi.amend(act.entry, { rule: 6 }))) as ActDone;
    expect(cited.ok).toBe(true);
    expect(cited.publicLine).toContain('under rule 6');
    const late = (await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm' }))) as ActDone;
    await ModerationApi.setClockOffsetForTest(11 * MIN);
    const refused = await as(founder, () => ModerationApi.amend(late.entry, { rule: 6 }));
    expect((refused as Refusal).reason).toBe('moderation-cite-window-closed');
  });

  it('a lift is an appended entry that ends the act', async () => {
    const act = (await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm' }))) as ActDone;
    await as(founder, () => ModerationApi.amend(act.entry, { lift: true }));
    expect(sanctionsOf(subject.key)).toHaveLength(0);
    expect(col('moderation_events').map((r) => r.kind)).toEqual(['act', 'amend']);
  });

  it('an unknown entry is a refusal', async () => {
    const answer = await as(founder, () => ModerationApi.amend(404, { lift: true }));
    expect((answer as Refusal).reason).toBe('moderation-no-such-entry');
  });
});

describe('history — the public read', () => {
  it('⭐ carries seat, rule, node, act and length — and no person, ever', async () => {
    await as(founder, () =>
      ModerationApi.act({ act: 'mute', subject, node: 'realm', rule: 2, note: 'a private note' }),
    );
    const rows: LogRow[] = await ModerationApi.history('public');
    expect(rows).toHaveLength(1);
    const forbidden = ['subjectKey', 'playerId', 'actorPlayerId', 'note', 'evidence', 'address'];
    for (const key of forbidden) expect(Object.keys(rows[0]!)).not.toContain(key);
    const text = JSON.stringify(rows);
    for (const leak of ['iffy', 'Iffy', '/test/agent/founder', 'a private note']) expect(text).not.toContain(leak);
    expect(rows[0]!.line).toBe('the High Constable muted someone in the realm under rule 2 for 10 minutes');
  });
});

/* ─────────────────────────── W1 — the gate and `mute` ─────────────── */

/**
 * A player-shaped body: it speaks (Vocal), hears (Sensor), stands
 * somewhere (Containable), and answers for an account (Citizen). The
 * account is the host's to supply, as `Avatar` supplies it.
 */
/** A viewer with a memory of who people are. */
class Viewer extends BeliefStoreMixin(Idea) {
  static _mixinName = 'Viewer';
}

// Mobile: a body is put out by its own teleport (#301).
class Body extends CitizenMixin(VocalMixin(SensorMixin(MobileMixin(ContainableMixin(NamedMixin(Idea)))))) {
  public received: MessageFrame[] = [];
  public account = 'iffy';
  public character = '1';
  /** When the account was made — absent: no record (automod reads it as established). */
  public created: Date | undefined = undefined;
  public getUser(): User | undefined {
    return { _id: this.account, ...(this.created ? { createdAt: this.created } : {}) } as unknown as User;
  }
  public getPlayerId(): string {
    return `${this.account}-${this.character}`;
  }
  protected override handleMessage(frame: unknown): void {
    this.received.push(frame as MessageFrame);
  }
}

const HELP = new ModerationNode('channel:help-id');
const ROOM = '/test/place/room';

async function rows(): Promise<number> {
  return col('moderation_events').length;
}

describe('W1 — the admission question', () => {
  let iffy: Body;
  let bea: Body;
  let room: Place;

  beforeEach(() => {
    room = makeStuffAtPath(() => new Place(), ROOM);
    iffy = makeStuffAtPath(() => new Body(), '/test/agent/iffy-body');
    iffy.setName('Iffy');
    ContainmentApi.move(iffy, room);
    bea = makeStuffAtPath(() => new Body(), '/test/agent/bea-body');
    bea.account = 'bea';
    ContainmentApi.move(bea, room);
  });

  it('⭐ a mute in Help refuses the next line there with the notice — and `say` in a room is free', async () => {
    const done = (await as(founder, () =>
      ModerationApi.act({ act: 'mute', subject, node: HELP.key(), duration: '10m', rule: 2 }),
    )) as ActDone;
    expect(done.ok).toBe(true);
    const refused = iffy.expressionRefusal({ kind: 'speech', node: HELP, where: 'Help', text: 'hi', freeSlots: [], private: false });
    expect(refused).toBeInstanceOf(Refusal);
    expect(refused!.reason).toBe('moderation-muted');
    expect(refused!.facts).toMatchObject({ entry: done.entry, seat: 'the High Constable', rule: 'rule 2', where: 'Help', until: 'for 10 minutes more' });
    // The room is not Help: speech there reaches Bea.
    iffy.say('hello');
    expect(bea.received.map((f) => f.body).join()).toContain('hello');
  });

  it('⭐ a realm mute refuses `say` before a sound is made — nobody receives it', async () => {
    await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '10m' }));
    expect(() => iffy.say('hello')).toThrow(Refusal);
    expect(bea.received).toHaveLength(0);
    expect(iffy.received).toHaveLength(0);
  });

  it('a place mute covers the places beneath it, and nothing else', async () => {
    await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'place:/test/place', duration: '10m' }));
    expect(() => iffy.say('hello')).toThrow(Refusal);
    expect(iffy.expressionRefusal({ kind: 'speech', node: HELP, text: 'hi', freeSlots: [], private: false })).toBeNull();
  });

  it('⭐ the clock moved past the end frees the line, and no entry is written', async () => {
    await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '10m' }));
    const before = await rows();
    await ModerationApi.setClockOffsetForTest(11 * MIN);
    expect(() => iffy.say('hello')).not.toThrow();
    expect(await rows()).toBe(before);
  });

  it('`--extend` and `--lift` each append an entry; the original row is unchanged', async () => {
    const one = (await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '10m' }))) as ActDone;
    const original = { ...col('moderation_events')[0] };
    const extended = (await as(founder, () => ModerationApi.amend(one.entry, { extend: '20m' }))) as ActDone;
    expect(extended.until).toBe(one.until! + 20 * MIN);
    await ModerationApi.setClockOffsetForTest(15 * MIN);
    expect(() => iffy.say('still?')).toThrow(Refusal);
    await as(founder, () => ModerationApi.amend(one.entry, { lift: true }));
    expect(() => iffy.say('free')).not.toThrow();
    expect(await rows()).toBe(3);
    expect(col('moderation_events')[0]).toEqual(original);
  });

  it('emote-only refuses typed words and free slots, never authored bytes', async () => {
    await as(founder, () => ModerationApi.act({ act: 'emote-only', subject, node: 'realm', duration: '1h' }));
    const ask = (text: string | null, freeSlots: string[]) =>
      iffy.expressionRefusal({ kind: 'emote', text, freeSlots, private: false });
    expect(ask(null, [])).toBeNull();
    expect(ask(null, ['manner'])?.reason).toBe('moderation-emote-only');
    expect(ask('waves wildly', [])?.reason).toBe('moderation-emote-only');
    // Bea is under nothing.
    expect(bea.expressionRefusal({ kind: 'emote', text: 'dances', freeSlots: [], private: false })).toBeNull();
  });

  it('⭐ by line: the speaker is the line\'s, and the act holds where it was said', async () => {
    ReactionApi.noteReactableAct({ commandId: 'cmd-line-1', subject: iffy, scope: `location:${room.stuffId}` });
    const done = (await as(founder, () =>
      ModerationApi.act({ act: 'mute', line: { commandId: 'cmd-line-1' }, duration: '10m' }),
    )) as ActDone;
    expect(done.ok).toBe(true);
    expect(done.node).toBe(`place:${ROOM}`);
    expect(() => iffy.say('again')).toThrow(Refusal);
    // An unknown line is a refusal, never a guess.
    const none = await as(founder, () => ModerationApi.act({ act: 'mute', line: { commandId: 'nope' } }));
    expect((none as Refusal).reason).toBe('moderation-no-such-line');
  });

  it('⛔ a player\'s list names a line\'s speaker only as the line told them (D25)', async () => {
    const reason = async (commandId: string, viewer: Stuff = founder) =>
      ((await asList(() => ModerationApi.subjectOfLine(commandId), viewer)) as Refusal).reason;
    // Signed anonymously: nobody can tell who said it.
    ReactionApi.noteReactableAct({ commandId: 'cmd-anon', subject: iffy, scope: 'channel:help-id', form: 'handle' });
    expect(await reason('cmd-anon')).toBe('list-speaker-unknown');
    // Signed by name for everyone: named as the channel named them.
    ReactionApi.noteReactableAct({ commandId: 'cmd-named', subject: iffy, scope: 'channel:help-id', form: 'bare' });
    const named = (await asList(() => ModerationApi.subjectOfLine('cmd-named'))) as ModerationSubject;
    expect(named.name).toBe(iffy.describeFor(founder, 'bare'));
    // Said in a room: a stranger is unknown; someone you know, by the name you know.
    ReactionApi.noteReactableAct({ commandId: 'cmd-room', subject: iffy, scope: `location:${room.stuffId}` });
    const viewer = makeStuff(() => new Viewer());
    expect(await reason('cmd-room', viewer)).toBe('list-speaker-unknown');
    viewer.know(RECOGNITION, iffy.getIdentityPath()!, { knownAs: 'the Iff' });
    const known = (await asList(() => ModerationApi.subjectOfLine('cmd-room'), viewer)) as ModerationSubject;
    expect(known).toMatchObject({ key: 'account:iffy', name: 'the Iff' });
    expect(await reason('nope')).toBe('list-no-such-line');
    // ⛔ And only a player's list may ask.
    expect(() => ModerationApi.subjectOfLine('cmd-room')).toThrow(/denied/);
  });

  it('by name, where must be said (P15); naming nobody is refused', async () => {
    const noNode = await as(founder, () => ModerationApi.act({ act: 'mute', subject }));
    expect((noNode as Refusal).reason).toBe('moderation-needs-node');
    const noOne = await as(founder, () => ModerationApi.act({ act: 'mute', node: 'realm' }));
    expect((noOne as Refusal).reason).toBe('moderation-needs-person');
    // `here` from someone standing nowhere, and a path that is not one.
    const nowhere = await as(founder, () => ModerationApi.act({ act: 'mute', subject, place: 'here' }));
    expect((nowhere as Refusal).reason).toBe('no-such-name');
    const notAPath = await as(founder, () => ModerationApi.act({ act: 'mute', subject, place: 'the bar' }));
    expect((notAPath as Refusal).reason).toBe('no-such-name');
  });

  it('a body is its account: two bodies of one account share every act', async () => {
    const alt = makeStuffAtPath(() => new Body(), '/test/agent/iffy-alt');
    ContainmentApi.move(alt, room);
    expect(alt.moderationSubject().key).toBe(iffy.moderationSubject().key);
    await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '10m' }));
    expect(() => alt.say('evading')).toThrow(Refusal);
  });

  it('owes a notice at the door for every act in force', async () => {
    vi.spyOn(CommandApi, 'wordReason').mockResolvedValue({ line: Mml.text('the notice'), topic: 'shell.error' });
    expect(await iffy.owedNotices()).toHaveLength(0);
    await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '10m' }));
    expect(await iffy.owedNotices()).toHaveLength(1);
  });
});

/* ─────────────────────────── W2 — emote-only and node modes ───────── */

describe('W2 — a node held to emotes, or slowed, for everyone there', () => {
  let iffy: Body;
  let bea: Body;
  let room: Place;

  beforeEach(async () => {
    room = makeStuffAtPath(() => new Place(), ROOM);
    iffy = makeStuffAtPath(() => new Body(), '/test/agent/iffy-body');
    ContainmentApi.move(iffy, room);
    bea = makeStuffAtPath(() => new Body(), '/test/agent/bea-body');
    bea.account = 'bea';
    ContainmentApi.move(bea, room);
    // Load on use: the first warm loads the node modes.
    await as(bea, async () => ModerationApi.warm('account:bea'));
  });

  const typed = (who: Body, node = HELP) =>
    who.expressionRefusal({ kind: 'speech', node, where: 'Help', text: 'hi', freeSlots: [], private: false });
  const authored = (who: Body, node = HELP) =>
    who.expressionRefusal({ kind: 'emote', node, text: null, freeSlots: [], private: false });

  it('⭐ `--everyone --emote-only` holds every speaker there to emotes — and nowhere else', async () => {
    const done = (await as(founder, () =>
      ModerationApi.act({ act: 'emote-only', everyone: true, node: HELP.key(), duration: '30m' }),
    )) as ActDone;
    expect(done.ok).toBe(true);
    expect(done.name).toBeNull();
    const row = col('moderation_events').at(-1)!;
    expect(row).toMatchObject({ kind: 'mode', act: 'emote-only', subjectKey: null, node: HELP.key() });
    for (const who of [iffy, bea]) {
      expect(typed(who)?.reason).toBe('moderation-node-emote-only');
      expect(typed(who)?.facts).toEqual({ where: 'Help' });
      expect(authored(who)).toBeNull();
      expect(who.expressionRefusal({ kind: 'emote', node: HELP, text: null, freeSlots: ['manner'], private: false })?.reason)
        .toBe('moderation-node-emote-only');
    }
    expect(typed(bea, new ModerationNode(`place:${ROOM}`))).toBeNull();
    // The public log carries the mode, never a person.
    const log = await ModerationApi.history('public');
    expect(log[0]!.line).toBe('the High Constable put a channel in emote-only uncited for 30 minutes');
  });

  it('⭐ `--slow` lets each person one line per wait, and says how long is left', async () => {
    await as(founder, () => ModerationApi.act({ act: 'slow', slowSeconds: 30, node: HELP.key(), duration: '10m' }));
    expect(typed(iffy)).toBeNull();
    const second = typed(iffy);
    expect(second?.reason).toBe('moderation-node-slow');
    expect(second?.facts).toEqual({ where: 'Help', seconds: 30 });
    // Each person has their own wait.
    expect(typed(bea)).toBeNull();
    await ModerationApi.setClockOffsetForTest(31_000);
    expect(typed(iffy)).toBeNull();
  });

  it('a mode is lifted by `--entry <#> --lift`, which appends', async () => {
    const done = (await as(founder, () =>
      ModerationApi.act({ act: 'emote-only', everyone: true, node: 'realm', duration: '1h' }),
    )) as ActDone;
    expect(typed(bea, new ModerationNode(`place:${ROOM}`))?.reason).toBe('moderation-node-emote-only');
    const lifted = await as(founder, () => ModerationApi.amend(done.entry, { lift: true }));
    expect((lifted as ActDone).ok).toBe(true);
    expect(typed(bea, new ModerationNode(`place:${ROOM}`))).toBeNull();
  });

  it('lens 2: a node is never muted outright, never names a person, and its wait is 1–3600 seconds', async () => {
    const mute = await as(founder, () => ModerationApi.act({ act: 'mute', everyone: true, node: HELP.key() }));
    expect((mute as Refusal).reason).toBe('moderation-mode-needs-kind');
    const named = await as(founder, () =>
      ModerationApi.act({ act: 'emote-only', everyone: true, who: 'Iffy', node: HELP.key() }),
    );
    expect((named as Refusal).reason).toBe('moderation-mode-not-a-person');
    for (const slowSeconds of [0, 1.5, 3601]) {
      const bad = await as(founder, () => ModerationApi.act({ act: 'slow', slowSeconds, node: HELP.key() }));
      expect((bad as Refusal).reason).toBe('moderation-bad-slow');
    }
    const nowhere = await as(founder, () => ModerationApi.act({ act: 'slow', slowSeconds: 5 }));
    expect((nowhere as Refusal).reason).toBe('moderation-needs-node');
    const unseated = await as(nobody, () => ModerationApi.act({ act: 'slow', slowSeconds: 5, node: HELP.key() }));
    expect((unseated as Refusal).reason).toBe('moderation-not-seated');
  });

  it('a person held to emotes still passes a node mode that admits authored bytes', async () => {
    await as(founder, () => ModerationApi.act({ act: 'emote-only', subject, node: 'realm', duration: '1h' }));
    expect(authored(iffy)).toBeNull();
    expect(typed(iffy)?.reason).toBe('moderation-emote-only');
    expect(typed(bea)).toBeNull();
  });
});

describe('W3 — delete: a line is retracted everywhere it was delivered', () => {
  let iffy: Body;
  let room: Place;
  let sent: unknown[];
  let elsewhere: unknown[];
  let ringRetract: ReturnType<typeof vi.fn>;
  let inboxRetract: unknown;

  beforeEach(() => {
    room = makeStuffAtPath(() => new Place(), ROOM);
    iffy = makeStuffAtPath(() => new Body(), '/test/agent/iffy-body');
    iffy.setName('Iffy');
    ContainmentApi.move(iffy, room);
    sent = [];
    elsewhere = [];
    ringRetract = vi.fn(() => 1);
    // Two holders of the line (Bea with two screens, Cal with one) and Dan,
    // who never heard it — every one of them is online.
    const screen = (into: unknown[]) => ({ sendEnvelope: (e: unknown) => into.push(e) });
    const bodies: Record<string, { getInteractives(): Set<unknown> }> = {
      'bea-1': { getInteractives: () => new Set([screen(sent), screen(sent)]) },
      'cal-1': { getInteractives: () => new Set([screen(sent)]) },
      'dan-1': { getInteractives: () => new Set([screen(elsewhere)]) },
    };
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(((id: string) => bodies[id]) as never);
    vi.spyOn(ConnectionApi, 'getAllInteractives').mockReturnValue([screen(elsewhere)] as never);
    vi.spyOn(ChatApi, 'catalogue').mockResolvedValue({ retractLine: ringRetract } as never);
    inboxRetract = vi.spyOn(SocialApi, 'retractLine').mockResolvedValue(undefined);
    // Two witnesses' stored copies of the line, and one unrelated line.
    col('player_frames').push(
      { _id: 'p1', owner: 'bea-1', seq: 1, id: 'f1', topic: 'speech.vocal', body: "Iffy says, 'zorp'", commandId: 'cmd-del' },
      { _id: 'p2', owner: 'cal-1', seq: 1, id: 'f1', topic: 'speech.vocal', body: "Iffy says, 'zorp'", commandId: 'cmd-del' },
      { _id: 'p3', owner: 'cal-1', seq: 2, id: 'f2', topic: 'speech.vocal', body: "Bea says, 'hi'", commandId: 'cmd-other' },
    );
  });

  it('⭐ every stored copy, every ring and every holder\'s screen reads *removed by a moderator*; the act is logged', async () => {
    ReactionApi.noteReactableAct({ commandId: 'cmd-del', subject: iffy, scope: `location:${room.stuffId}` });
    const emit = vi.spyOn(EventApi, 'emit');
    const done = (await as(founder, () =>
      ModerationApi.act({ act: 'delete', line: { commandId: 'cmd-del' }, rule: 2 }),
    )) as ActDone;
    expect(done.ok).toBe(true);
    expect(done.act).toBe('delete');
    expect(done.node).toBe(`place:${ROOM}`);
    expect(done.publicLine).toMatch(/^the High Constable removed a line in .+, under rule 2$/);
    const frames = col('player_frames');
    expect(frames.filter((r) => r.commandId === 'cmd-del').map((r) => r.body)).toEqual([
      '<em>removed by a moderator</em>',
      '<em>removed by a moderator</em>',
    ]);
    // Replaced, never removed — and nothing else touched; owners intact.
    expect(frames).toHaveLength(3);
    expect(frames.find((r) => r._id === 'p2')?.owner).toBe('cal-1');
    expect(frames.find((r) => r._id === 'p3')?.body).toBe("Bea says, 'hi'");
    expect(ringRetract).toHaveBeenCalledWith('cmd-del', '<em>removed by a moderator</em>');
    // ⭐ And every inbox that quotes it.
    expect(inboxRetract).toHaveBeenCalledWith('cmd-del', '<em>removed by a moderator</em>');
    // ⭐ D24: exactly the holders' screens — three, across two people — and
    // nobody else's; a game line never reaches an overlay, so no event.
    const line = { type: 'line-retracted', commandId: 'cmd-del', body: '<em>removed by a moderator</em>' };
    expect(sent).toEqual([line, line, line]);
    expect(elsewhere).toEqual([]);
    expect(emit).not.toHaveBeenCalledWith(Events.RelayRetracted, expect.anything());
    const log = (await ModerationApi.history('public', 0)) as LogRow[];
    expect(log[0]?.act).toBe('delete');
  });

  it('a delete names a line and nothing else; an unknown or NPC line is refused with nothing retracted', async () => {
    const byName = await as(founder, () => ModerationApi.act({ act: 'delete', who: 'Iffy', place: 'here' }));
    expect((byName as Refusal).reason).toBe('moderation-delete-needs-line');
    const unknown = await as(founder, () => ModerationApi.act({ act: 'delete', line: { commandId: 'nope' } }));
    expect((unknown as Refusal).reason).toBe('moderation-delete-needs-line');
    expect(sent).toEqual([]);
    expect(col('player_frames').every((r) => !String(r.body).includes('removed'))).toBe(true);
  });

  it('a seat with no delete grant may not delete', async () => {
    ReactionApi.noteReactableAct({ commandId: 'cmd-del', subject: iffy, scope: `location:${room.stuffId}` });
    const refused = await as(nobody, () => ModerationApi.act({ act: 'delete', line: { commandId: 'cmd-del' } }));
    expect(refused).toBeInstanceOf(Refusal);
    expect(sent).toEqual([]);
  });
});

/* ─────────────────────── W4 — eject, ban, sessions, addresses ───────── */

describe('W4 — eject and ban: where the body goes, who may come in', () => {
  const LOUNGE = '/test/place/lounge';
  const BUILDING = '/test/place/building';
  const HALL = '/test/place/building/hall';
  let iffy: Body;
  let hall: Place;
  let lounge: Place;
  let ended: Array<{ userId: string }>;

  /** A way into the hall, by its path, never resolved. */
  const wayIntoHall = {
    getDestinationTemplatePath: () => HALL,
    farSideName: () => 'the hall',
  } as unknown as Exit;

  beforeEach(() => {
    hall = makeStuffAtPath(() => new Place(), HALL);
    lounge = makeStuffAtPath(() => new Place(), LOUNGE);
    iffy = makeStuffAtPath(() => new Body(), '/test/agent/iffy-body');
    iffy.setName('Iffy');
    ContainmentApi.move(iffy, hall);
    vi.spyOn(PlayerApi, 'avatarsOfUser').mockImplementation(((id: string) => (id === 'iffy' ? [iffy] : [])) as never);
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(((id: string) => (id === iffy.getPlayerId() ? iffy : undefined)) as never);
    vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) =>
      key === 'moderation.realmOrganization' ? REALM_ORG : key === 'defaultStartLocation' ? LOUNGE : undefined) as never);
    vi.spyOn(ContainmentApi, 'resolveLanding').mockResolvedValue({ container: lounge, warren: null } as never);
    vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (code: string) => ({
      line: Mml.text(`[${code}]`),
      topic: 'shell.error',
    })) as never);
    ended = [];
    vi.spyOn(ConnectionApi, 'endSessions').mockImplementation(async (userId: string) => {
      ended.push({ userId });
      return 1;
    });
  });

  it('⭐ a place ban refuses the walk in at the mover, saying so — and covers every room beneath it', async () => {
    ContainmentApi.move(iffy, lounge);
    const done = (await as(founder, () =>
      ModerationApi.act({ act: 'ban', subject, place: BUILDING, duration: '1h', rule: 2 }),
    )) as ActDone;
    expect(done.ok).toBe(true);
    expect(done.publicLine).toMatch(/banned someone in .+ under rule 2 for 1 hour/);
    const guard = iffy.beforeTraverse(wayIntoHall);
    expect(guard.ok).toBe(false);
    // The hook hands the notice over; the crossing words it by its row (D25).
    expect(guard.refusal?.reason).toBe('moderation-banned-here');
    expect(guard.refusal?.facts).toMatchObject({ where: 'the hall', seat: 'the High Constable', rule: 'rule 2', entry: done.entry });
    expect(String(guard.refusal?.facts.until)).toMatch(/for (59 minutes|60 minutes|1 hour) more/);
  });

  it('a character ban holds that character only; another character of the account walks in', async () => {
    ContainmentApi.move(iffy, lounge);
    await as(founder, () => ModerationApi.act({ act: 'ban', subject, place: BUILDING, duration: '1h' }));
    iffy.character = '2';
    expect(iffy.beforeTraverse(wayIntoHall).ok).toBe(true);
  });

  it('⭐ a place ban puts out a body already inside — never to a place the ban covers', async () => {
    await as(founder, () => ModerationApi.act({ act: 'ban', subject, place: BUILDING, duration: '1h' }));
    expect(iffy.getContainer()).toBe(lounge);
  });

  it('⭐ an eject puts them out, tells them who and why, and records a one-time act they may walk back from', async () => {
    const done = (await as(founder, () =>
      ModerationApi.act({ act: 'eject', subject, place: BUILDING, rule: 2 }),
    )) as ActDone;
    expect(done.ok).toBe(true);
    expect(done.publicLine).toMatch(/^the High Constable ejected someone in .+, under rule 2$/);
    expect(iffy.getContainer()).toBe(lounge);
    // Nothing holds them after: an eject is not a ban.
    expect(iffy.beforeTraverse(wayIntoHall).ok).toBe(true);
    expect(sanctionsOf(subject.key)).toHaveLength(0);
  });

  it('an eject must name someone, and where', async () => {
    const nobodyNamed = await as(founder, () => ModerationApi.act({ act: 'eject', place: BUILDING }));
    expect((nobodyNamed as Refusal).reason).toBe('moderation-needs-person');
    const nowhere = await as(founder, () => ModerationApi.act({ act: 'eject', subject }));
    expect((nowhere as Refusal).reason).toBe('moderation-needs-node');
  });

  it('⭐ arriving where a ban holds — by any way but a walk — puts the body out again', async () => {
    ContainmentApi.move(iffy, lounge);
    await as(founder, () => ModerationApi.act({ act: 'ban', subject, place: BUILDING, duration: '1h' }));
    ContainmentApi.move(iffy, hall); // a teleport, a ride, a restore
    // ⭐ Gated (W5): a body asks about itself, as its own `onMoved` does.
    await as(iffy, () => ModerationApi.enforcePlaceBan(iffy.stuffId));
    expect(iffy.getContainer()).toBe(lounge);
  });

  it('⭐ out of the realm: the session ends', async () => {
    await as(founder, () => ModerationApi.act({ act: 'eject', subject, node: 'realm', rule: 5 }));
    expect(ended).toEqual([{ userId: 'iffy' }]);
  });

  it('⭐ the door: an account ban refuses the account; a character ban refuses that character only', async () => {
    await as(founder, () => ModerationApi.act({ act: 'ban', subject, level: 'account', duration: '3d', rule: 2 }));
    expect(ended).toEqual([{ userId: 'iffy' }]);
    const refused = await door('iffy', null);
    expect(refused?.reason).toBe('moderation-banned');
    expect(refused?.facts).toMatchObject({ seat: 'the High Constable', rule: 'rule 2' });

    const bea = { key: 'account:bea', playerId: 'bea-1', name: 'Bea' };
    await as(founder, () => ModerationApi.act({ act: 'ban', subject: bea, node: 'realm', duration: '1d' }));
    expect(await door('bea', null)).toBeNull();
    expect((await door('bea', 'bea-1'))?.reason).toBe('moderation-banned');
    expect(await door('bea', 'bea-2')).toBeNull();
    // ⛔ Nobody else may ask the door (D25).
    expect(() => ModerationApi.entryRefusal('account:bea', 'bea-1')).toThrow(/denied/);
  });

  it('⭐ the evidence comes before a sentence — and a non-judge is refused before any is shown', async () => {
    col('users').push({ _id: 'iffy', playerIds: ['iffy-1'], createdAt: new Date(Date.now() - 3 * DAY) });
    await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '10m' }));
    const shown = await as(founder, () => ModerationApi.evidence({ act: 'ban', subject, level: 'account', duration: '3d' }));
    expect(shown).toMatchObject({ name: 'Iffy', accountAge: '3 days', priorEntries: 1, priorActs: ['mute ×1'] });
    expect(JSON.stringify(shown)).not.toMatch(/address|\d+\.\d+\.\d+\.\d+/);
    const refused = await as(constable, () => ModerationApi.evidence({ act: 'ban', subject, level: 'account', duration: '3d' }));
    expect((refused as Refusal).reason).toBe('moderation-needs-judge');
  });

  it('⭐ a network ban refuses a NEW account from the address it holds, while it lasts — and nothing returns an address', async () => {
    await atBoundary(() => ModerationApi.noteAddress('iffy', 'signup', '203.0.113.7'));
    await atBoundary(() => ModerationApi.noteAddress('iffy', 'signin', '203.0.113.7'));
    await atBoundary(() => ModerationApi.noteAddress('iffy', 'signin', '203.0.113.8')); // the last sign-in replaces the first
    expect(col('account_addresses').filter((r) => r.kind === 'signin')).toHaveLength(1);
    const done = (await as(founder, () => ModerationApi.act({ act: 'ban', subject, level: 'network' }))) as ActDone;
    expect(done.class).toBe('sentence');
    expect(done.until! - ModerationApi.now()).toBeGreaterThan(6 * DAY); // the 7-day default
    expect(JSON.stringify(done)).not.toContain('203.0.113');
    expect(col('account_addresses').filter((r) => r.kind === 'ban').map((r) => [r.address, r.entry])).toEqual([
      ['203.0.113.7', done.entry],
      ['203.0.113.8', done.entry],
    ]);
    expect((await atBoundary(() => ModerationApi.signupRefusal('203.0.113.7')))?.reason).toBe('moderation-signup-refused');
    expect(await atBoundary(() => ModerationApi.signupRefusal('198.51.100.1'))).toBeNull();
    expect(await atBoundary(() => ModerationApi.signupRefusal(undefined))).toBeNull();
    await as(founder, () => ModerationApi.amend(done.entry, { lift: true }));
    expect(await atBoundary(() => ModerationApi.signupRefusal('203.0.113.7'))).toBeNull();
    // ⛔ The Api module exports nothing that is a row of addresses.
    expect(Object.keys(moderationModule)).toEqual(['ModerationApi']);
  });

  it('⭐ a character not in the world is found by name off their stored record; two of one name are refused', async () => {
    col('holder_snapshots').push({ scope: '/platform/agent/Avatar/off-1', owner: 'x', state: { NamedMixin: { fields: { name: 'Quill' } } } });
    col('users').push({ _id: 'quill-account', playerIds: ['off-1'] });
    const found = await asList(() => ModerationApi.resolveSubject('quill'));
    expect(found).toEqual({ key: 'account:quill-account', playerId: 'off-1', name: 'quill' });
    col('holder_snapshots').push({ scope: '/platform/agent/Avatar/off-2', owner: 'x', state: { NamedMixin: { fields: { name: 'Quill' } } } });
    expect(((await asList(() => ModerationApi.resolveSubject('Quill'))) as Refusal).reason).toBe('moderation-ambiguous-name');
    expect(((await asList(() => ModerationApi.resolveSubject('nobody-at-all'))) as Refusal).reason).toBe('moderation-no-such-person');
  });

  it('⛔ who a name names is a player list\'s question only, and never by a stream login (D25)', async () => {
    col('holder_snapshots').push({ scope: '/platform/agent/Avatar/off-1', owner: 'x', state: { NamedMixin: { fields: { name: 'Quill' } } } });
    col('users').push({ _id: 'quill-account', playerIds: ['off-1'] });
    expect(() => ModerationApi.resolveSubject('quill')).toThrow(/denied/);
    await expect(as(founder, async () => ModerationApi.resolveSubject('quill'))).rejects.toThrow(/denied/);
    expect(((await asList(() => ModerationApi.resolveSubject('twitch:someone'))) as Refusal).reason).toBe('list-no-platform-login');
    expect(((await asList(() => ModerationApi.resolveSubject('kick:someone'))) as Refusal).reason).toBe('list-no-platform-login');
  });
});


describe('W5 — report, the queue, appeal, and the gated doors', () => {
  let iffy: Body;
  let bea: Body;
  let room: Place;

  /** Bea's own delivered frames, oldest first — what `RecordApi.recent` derives from who is acting. */
  const beaFrames = [
    { id: 'a', seq: 1, at: 1, topic: 'speech.vocal', body: "Cal says, 'in the room'", commandId: 'cmd-room' },
    { id: 'b', seq: 2, at: 2, topic: 'speech.channel', tags: ['channel:Help'], body: '[Help] Iffy: first', commandId: 'cmd-1' },
    { id: 'c', seq: 3, at: 3, topic: 'speech.channel', tags: ['channel:Help'], body: '[Help] Iffy: zorp you', commandId: 'cmd-r' },
    { id: 'd', seq: 4, at: 4, topic: 'speech.channel', tags: ['channel:Help'], body: '[Help] Bea: after', commandId: 'cmd-after' },
  ];

  beforeEach(() => {
    room = makeStuffAtPath(() => new Place(), ROOM);
    iffy = makeStuffAtPath(() => new Body(), '/test/agent/iffy-body');
    iffy.setName('Iffy');
    ContainmentApi.move(iffy, room);
    bea = makeStuffAtPath(() => new Body(), '/test/agent/bea-body');
    bea.account = 'bea';
    bea.setName('Bea');
    ContainmentApi.move(bea, room);
    vi.spyOn(RecordApi, 'recent').mockResolvedValue(beaFrames as never);
    vi.spyOn(MessageApi, 'isCommunicative').mockImplementation((t: string) => t.startsWith('speech.'));
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(((id: string) =>
      id === iffy.getPlayerId() ? iffy : id === bea.getPlayerId() ? bea : undefined) as never);
    ReactionApi.noteReactableAct({ commandId: 'cmd-r', subject: iffy, scope: 'channel:help-id' });
  });

  async function beaReports(): Promise<FileDone> {
    return (await as(bea, () =>
      ModerationApi.report({ line: { commandId: 'cmd-r' }, rule: 2, note: 'not okay' }),
    )) as FileDone;
  }

  it('⭐ a report copies the lines its reporter was delivered, ending at the reported one, where it landed', async () => {
    const filed = await beaReports();
    expect(filed).toMatchObject({ ok: true, evidence: 2 });
    const row = col('moderation_events').find((r) => r.n === filed.entry)!;
    expect(row).toMatchObject({ kind: 'report', subjectKey: 'account:iffy', node: 'channel:help-id', actorPlayerId: '/test/agent/bea-body', rule: 2 });
    // The Help lines up to the reported one — not the room's, not the later one.
    expect((row.evidence as Array<{ body: string }>).map((e) => e.body)).toEqual(['[Help] Iffy: first', '[Help] Iffy: zorp you']);
  });

  it('⛔ by line, a third party\'s private line is not the reporter\'s to disclose (D25)', async () => {
    const cal = makeStuffAtPath(() => new Body(), '/test/agent/cal-body');
    cal.account = 'cal';
    const den = ['channel:Den', MessageApi.Tags.Privacy.Private];
    vi.mocked(RecordApi.recent).mockResolvedValue([
      { id: 'p1', seq: 1, at: 1, topic: 'speech.channel', tags: den, body: '[Den] Cal: between us', commandId: 'cmd-cal' },
      { id: 'p2', seq: 2, at: 2, topic: 'speech.channel', tags: den, body: '[Den] Bea: hm', commandId: 'cmd-bea' },
      { id: 'p3', seq: 3, at: 3, topic: 'speech.channel', tags: den, body: '[Den] Iffy: warming up', commandId: 'cmd-iffy' },
      { id: 'p4', seq: 4, at: 4, topic: 'speech.channel', tags: den, body: '[Den] Iffy: zorp you', commandId: 'cmd-den' },
    ] as never);
    for (const [commandId, who] of [['cmd-cal', cal], ['cmd-bea', bea], ['cmd-iffy', iffy], ['cmd-den', iffy]] as const) {
      ReactionApi.noteReactableAct({ commandId, subject: who, scope: 'channel:den-id' });
    }
    const filed = (await as(bea, () => ModerationApi.report({ line: { commandId: 'cmd-den' } }))) as FileDone;
    const row = col('moderation_events').find((r) => r.n === filed.entry)!;
    expect((row.evidence as Array<{ body: string }>).map((e) => e.body)).toEqual([
      '[Den] Bea: hm',
      '[Den] Iffy: warming up',
      '[Den] Iffy: zorp you',
    ]);
  });

  it('⛔ by name, only the reported person\'s own public lines are copied — never a DM (D25, the owner)', async () => {
    const cal = makeStuffAtPath(() => new Body(), '/test/agent/cal-body');
    cal.account = 'cal';
    vi.spyOn(PlayerApi, 'findAvatarByName').mockImplementation(((n: string) => (n.toLowerCase() === 'iffy' ? iffy : undefined)) as never);
    vi.mocked(RecordApi.recent).mockResolvedValue([
      { id: 'n1', seq: 1, at: 1, topic: 'speech.tell', tags: [MessageApi.Tags.Privacy.Private], body: 'Cal tells you, "secret"', commandId: 'cmd-cal' },
      { id: 'n2', seq: 2, at: 2, topic: 'speech.tell', tags: [MessageApi.Tags.Privacy.Private], body: 'Iffy tells you, "zorp"', commandId: 'cmd-iffy' },
      { id: 'n3', seq: 3, at: 3, topic: 'speech.channel', tags: ['channel:Help'], body: '[Help] Cal: hi', commandId: 'cmd-cal2' },
      { id: 'n4', seq: 4, at: 4, topic: 'speech.channel', tags: ['channel:Help'], body: '[Help] someone: ?', commandId: 'cmd-gone' },
      { id: 'n5', seq: 5, at: 5, topic: 'speech.channel', tags: ['channel:Help'], body: '[Help] Iffy: zorp all', commandId: 'cmd-iffy2' },
    ] as never);
    ReactionApi.noteReactableAct({ commandId: 'cmd-cal', subject: cal, scope: 'channel:x' });
    ReactionApi.noteReactableAct({ commandId: 'cmd-iffy', subject: iffy, scope: 'channel:x' });
    ReactionApi.noteReactableAct({ commandId: 'cmd-cal2', subject: cal, scope: 'channel:help-id' });
    ReactionApi.noteReactableAct({ commandId: 'cmd-iffy2', subject: iffy, scope: 'channel:help-id' });
    const filed = (await as(bea, () => ModerationApi.report({ who: 'Iffy' }))) as FileDone;
    const row = col('moderation_events').find((r) => r.n === filed.entry)!;
    // Iffy's DM to Bea is reported by its line, never swept in by name.
    expect((row.evidence as Array<{ body: string }>).map((e) => e.body)).toEqual(['[Help] Iffy: zorp all']);
  });

  it('⭐ the queue shows it, with the line attached — and never who filed it; the reported person sees nothing of it', async () => {
    const filed = await beaReports();
    const queue = (await as(founder, () => ModerationApi.queue())) as QueueRow[];
    expect(queue.map((q) => [q.entry, q.kind, q.about, q.where, q.rule, q.open])).toEqual([
      [filed.entry, 'report', 'Iffy', 'a channel', 2, true],
    ]);
    expect(queue[0]!.evidence.map((e) => e.body)).toContain('[Help] Iffy: zorp you');
    expect(JSON.stringify(queue)).not.toMatch(/bea-1|account:bea|bea-body/);
    expect(await as(iffy, () => ModerationApi.history('mine'))).toEqual([]);
    const refused = await as(nobody, () => ModerationApi.queue());
    expect((refused as Refusal).reason).toBe('moderation-not-seated');
  });

  it('⭐ the open queue is tracked as the record is written: what is open is what the whole record says is open', async () => {
    const asked = async (): Promise<number[]> => ((await as(founder, () => ModerationApi.queue())) as QueueRow[]).map((q) => q.entry);
    /** The walk it replaced: every report and flag ever filed, less every one an act or a resolution refers to. */
    const walked = (): number[] => {
      const rows = col('moderation_events');
      const answered = new Set(
        rows.filter((r) => r.kind === 'act' || (r.kind === 'resolve' && r.resolution !== 'release')).map((r) => r.refers),
      );
      return rows.filter((r) => (r.kind === 'report' || r.kind === 'flag') && !answered.has(r.n)).map((r) => r.n as number).sort((a, b) => b - a);
    };
    // Asked once first: what follows is TRACKED, never found by the first read.
    expect(await asked()).toEqual([]);
    const filed: number[] = [];
    for (let i = 0; i < 4; i++) {
      filed.push((await beaReports()).entry);
      expect((await asked()).sort()).toEqual(walked().sort());
    }
    await as(founder, () => ModerationApi.resolve(filed[0]!, 'dismiss'));
    expect((await asked()).sort()).toEqual(walked().sort());
    await as(founder, () => ModerationApi.act({ act: 'mute', report: filed[2]!, duration: '10m' }));
    expect((await asked()).sort()).toEqual(walked().sort());
    expect((await asked()).sort()).toEqual([filed[1], filed[3]].sort());
    const audit = await recountTracked(ModerationLogic, ModerationLogic.OPEN);
    expect([audit.tracked, audit.missing, audit.extra]).toEqual([2, [], 0]);
  });

  it('⭐ the log inside a seat\'s reach is paged by the store: the pages the whole log, filtered, would have', async () => {
    const mod = standUpPost();
    const filed = await beaReports();
    await as(founder, () => ModerationApi.act({ act: 'mute', report: filed.entry, duration: '10m' }));
    const like = col('moderation_events').find((r) => r.kind === 'act')!;
    const nodes = [`channel:${POST_HELP}`, 'realm', 'channels:/test/post/channels', 'channel:/test/post/channelsish', 'place:/test/post/channels'];
    for (let i = 0; i < 160; i++) {
      col('moderation_events').push({ ...like, _id: `row-${i}`, n: 1000 + i, at: Number(like.at) + 1000 + i, node: nodes[i % nodes.length] });
    }
    // What it holds title over: the place, and the channels at and beneath it.
    const reaches = ['channels:/test/post/channels', 'place:/test/post/channels'].map((k) => new ModerationNode(k));
    const whole = col('moderation_events')
      .filter((r) => r.kind === 'act' && reaches.some((x) => x.covers(new ModerationNode(String(r.node)))))
      .sort((a, b) => Number(b.at) - Number(a.at))
      .map((r) => r.n);
    expect(whole.length).toBe(96);
    const page = async (n: number): Promise<number[]> => (await as(mod, () => ModerationApi.history('reach', n))).map((r: LogRow) => r.entry);
    expect(await page(0)).toEqual(whole.slice(0, 50));
    expect(await page(1)).toEqual(whole.slice(50));
    expect(await page(2)).toEqual([]);
    // The realm's seat reaches every node there is.
    expect((await as(founder, () => ModerationApi.history('reach', 0))).map((r: LogRow) => r.entry)).toHaveLength(50);
  });

  it('a report names someone, and cites a rule that exists', async () => {
    expect(((await as(bea, () => ModerationApi.report({}))) as Refusal).reason).toBe('moderation-needs-person');
    const bad = await as(bea, () => ModerationApi.report({ line: { commandId: 'cmd-r' }, rule: 99 }));
    expect((bad as Refusal).reason).toBe('moderation-no-such-rule');
  });

  it('⭐ mute --report: the person and the node are the report\'s, and the report leaves the queue', async () => {
    const filed = await beaReports();
    const done = (await as(founder, () =>
      ModerationApi.act({ act: 'mute', report: filed.entry, duration: '10m', rule: 2 }),
    )) as ActDone;
    expect(done.ok).toBe(true);
    expect(done.node).toBe('channel:help-id');
    expect(col('moderation_events').find((r) => r.n === done.entry)).toMatchObject({ subjectKey: 'account:iffy', refers: filed.entry });
    expect(await as(founder, () => ModerationApi.queue())).toEqual([]);
    // The one entry still reads, answered.
    const one = (await as(founder, () => ModerationApi.queue({ entry: filed.entry }))) as QueueRow[];
    expect(one[0]!.open).toBe(false);
    const notAReport = await as(founder, () => ModerationApi.act({ act: 'mute', report: done.entry }));
    expect((notAReport as Refusal).reason).toBe('moderation-no-such-entry');
  });

  it('⭐ a report pays its resolver once: a second act citing it, or a report the resolver filed, tells the ledger nothing', async () => {
    vi.spyOn(ConnectionApi, 'getAllInteractives').mockReturnValue([]);
    vi.spyOn(ChatApi, 'catalogue').mockResolvedValue({ retractLine: vi.fn(() => 0) } as never);
    const fact = vi.spyOn(StandingApi, 'fact').mockResolvedValue(0);
    const filed = await beaReports();
    await as(founder, () => ModerationApi.act({ act: 'mute', report: filed.entry, duration: '10m', rule: 2 }));
    expect(fact).toHaveBeenCalledTimes(1);
    await as(founder, () => ModerationApi.act({ act: 'delete', report: filed.entry }));
    expect(fact).toHaveBeenCalledTimes(1);
    // A report the founder filed, answered by the founder: no pay.
    const acted = col('moderation_events').find((r) => r.kind === 'act' && r.refers === filed.entry)!;
    const reported = col('moderation_events').find((r) => r.n === filed.entry)!;
    col('moderation_events').push({ ...reported, _id: 'own-report', n: 9000, actorPlayerId: acted.actorPlayerId });
    expect(await as(founder, () => ModerationApi.resolve(9000, 'dismiss'))).toMatchObject({ ok: true, refers: 9000 });
    expect(fact).toHaveBeenCalledTimes(1);
  });

  it('delete --report removes the line the report names', async () => {
    vi.spyOn(ConnectionApi, 'getAllInteractives').mockReturnValue([]);
    vi.spyOn(ChatApi, 'catalogue').mockResolvedValue({ retractLine: vi.fn(() => 0) } as never);
    const filed = await beaReports();
    const done = (await as(founder, () => ModerationApi.act({ act: 'delete', report: filed.entry }))) as ActDone;
    expect(done).toMatchObject({ ok: true, act: 'delete', node: 'channel:help-id' });
    expect(col('moderation_events').find((r) => r.n === done.entry)?.line).toEqual({ commandId: 'cmd-r' });
  });

  it("⭐ drive 8's Post half: a Post moderator resolves a Help report from the Post's seat — the beat names the Post's seat (Play, never Make)", async () => {
    const mod = standUpPost();
    vi.mocked(RecordApi.recent).mockResolvedValue([
      { id: 'p', seq: 5, at: 5, topic: 'speech.channel', tags: ['channel:Help'], body: '[Help] Iffy: zorp', commandId: 'cmd-help' },
    ] as never);
    ReactionApi.noteReactableAct({ commandId: 'cmd-help', subject: iffy, scope: `channel:${POST_HELP}` });
    const fact = vi.spyOn(StandingApi, 'fact').mockResolvedValue(0);
    const filed = (await as(bea, () => ModerationApi.report({ line: { commandId: 'cmd-help' }, rule: 2 }))) as FileDone;
    expect(col('moderation_events').find((r) => r.n === filed.entry)).toMatchObject({ kind: 'report', node: `channel:${POST_HELP}` });
    // In reach: the Post's queue holds it, and the seat dismisses it.
    expect(((await as(mod, () => ModerationApi.queue())) as QueueRow[]).map((q) => q.entry)).toContain(filed.entry);
    const closed = await as(mod, () => ModerationApi.resolve(filed.entry, 'dismiss'));
    expect(closed).toMatchObject({ ok: true, refers: filed.entry, resolution: 'dismiss' });
    // ⭐ The ledger is told from the Post's seat — Standing Act B.1 names
    // only the state's bodies, so it pays no Make and pledges nothing
    // (standing.pledge.test); the row's own beat is what *Keeping the Peace*
    // pays Play on (standing.play.test).
    expect(fact).toHaveBeenCalledWith(expect.objectContaining({ kind: 'report-resolved', seat: POST_ORG, final: true }));
    const row = col('moderation_events').find((r) => r.kind === 'resolve' && r.refers === filed.entry)!;
    const beats = Object.assign(new ModerationEvent(), row).occurrences();
    expect(beats).toHaveLength(1);
    expect(beats[0]).toMatchObject({ beat: 'resolve', params: { entry: row.n, seat: POST_ORG, node: `channel:${POST_HELP}` } });
    // A report in a channel the Post does not hold is out of its reach.
    const other = (await as(bea, () => ModerationApi.report({ line: { commandId: 'cmd-r' }, rule: 2 }))) as FileDone;
    expect(((await as(mod, () => ModerationApi.resolve(other.entry, 'dismiss'))) as Refusal).reason).toBe('moderation-out-of-reach');
  });

  it('⭐ reports dismiss closes a report', async () => {
    const filed = await beaReports();
    const closed = await as(founder, () => ModerationApi.resolve(filed.entry, 'dismiss'));
    expect(closed).toMatchObject({ ok: true, refers: filed.entry, resolution: 'dismiss' });
    expect(await as(founder, () => ModerationApi.queue())).toEqual([]);
    expect(((await as(founder, () => ModerationApi.resolve(filed.entry, 'dismiss'))) as Refusal).reason).toBe('moderation-no-such-entry');
  });

  it('⭐ the appeal retired into the court (C2): an old appeal row is never queued, and nothing reads it', async () => {
    const act = (await as(founder, () =>
      ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '1h', rule: 2 }),
    )) as ActDone;
    // A row an earlier build wrote — nothing writes one now.
    col('moderation_events').push({ n: 9000, at: Date.now(), kind: 'appeal', refers: act.entry, subjectKey: 'account:iffy', node: 'realm', note: 'a quote' });
    expect(await as(founder, () => ModerationApi.queue())).toEqual([]);
    expect(((await as(founder, () => ModerationApi.queue({ entry: 9000 }))) as Refusal).reason).toBe('moderation-no-such-entry');
    expect(((await as(founder, () => ModerationApi.resolve(9000, 'dismiss'))) as Refusal).reason).toBe('moderation-no-such-entry');
  });

  it('the public log pages by entry number, newest first', async () => {
    const a = (await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '1h' }))) as ActDone;
    const b = (await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '2h' }))) as ActDone;
    expect((await ModerationApi.history('public', 0, b.entry)).map((r) => r.entry)).toEqual([a.entry]);
  });

  it('⛔ the address write and the guest door are the network boundary\'s; a body asks the place ban only about itself', async () => {
    await expect(as(founder, async () => ModerationApi.noteAddress('iffy', 'signin', '203.0.113.9'))).rejects.toThrow();
    await expect(as(founder, async () => ModerationApi.signupRefusal('203.0.113.9'))).rejects.toThrow();
    await expect(as(bea, async () => ModerationApi.enforcePlaceBan(iffy.stuffId))).rejects.toThrow();
    // ⛔ Not a null-target root (a test's, a relay reader's, a fork's collect)…
    expect(() => ModerationApi.noteAddress('iffy', 'signin', '203.0.113.9')).toThrow(/denied/);
    // …nor a root a body plants (D25).
    await expect(atBoundary(() => as(founder, async () => ModerationApi.noteAddress('iffy', 'signin', '203.0.113.9')))).rejects.toThrow(/denied/);
    // The boundary itself may.
    await expect(atBoundary(() => ModerationApi.noteAddress('iffy', 'signin', '203.0.113.9'))).resolves.toBeUndefined();
    // …and the root frame `Backend` plants: a class the mud loader never stamped.
    class Backend {}
    await expect(
      ExecutionContextApi.runRoot(Backend, 'findOrCreateUserFromProvider', () => ModerationApi.signupRefusal('203.0.113.9'), { acting: { system: 'auth' } }),
    ).resolves.toBeNull();
    await expect(as(iffy, () => ModerationApi.enforcePlaceBan(iffy.stuffId))).resolves.toBeUndefined();
  });
});

/* ─────────────────────────── W6 — the host's filter and automod ───── */

describe('W6 — the host\'s filter and automod', () => {
  let iffy: Body;
  let bea: Body;
  let room: Place;
  let dir: string;
  const settings = new Map<string, string>();

  /**
   * ⭐ Let the fire-and-forget trip writes land (#351). A fixed count of
   * ticks raced the write (its appends and the subject's refresh) on a
   * loaded box, so the hold was read half-written; this waits for the
   * registry's in-flight trips to END, which is the event itself. The raw
   * read is the white-box seam: `pending` is the registry's own set,
   * gated to the logic singleton.
   */
  const settle = async (): Promise<void> => {
    const reg = StuffApi.findByTemplatePath('/platform/idea/registry/ModerationRegistry');
    const pending = (): number =>
      reg === undefined || reg === null
        ? 0
        : (reg as never as Record<symbol, { pending: Set<string> }>)[ProxyApi.RAW_TARGET]!.pending.size;
    await vi.waitFor(() => expect(pending()).toBe(0), { timeout: 30_000, interval: 2 });
    for (let i = 0; i < 3; i++) await new Promise((r) => setTimeout(r, 0));
  };
  const typed = (who: Body, text: string, node = HELP) =>
    who.expressionRefusal({ kind: 'speech', node, where: 'Help', text, freeSlots: [], private: false });
  const kinds = () => col('moderation_events').map((r) => `${r.kind}:${String(r.act ?? r.resolution ?? '')}`);

  beforeEach(async () => {
    // ⛔ Invented tokens only — no real slur is ever committed (D12).
    dir = mkdtempSync(join(tmpdir(), 'host-filter-'));
    writeFileSync(join(dir, 'list.txt'), '# invented\nzorp\nblicket\n');
    process.env.HOST_FILTER_FILE = join(dir, 'list.txt');
    settings.clear();
    settings.set('moderation.realmOrganization', REALM_ORG);
    settings.set(
      'moderation.automod.bounds',
      JSON.stringify({ 'moderation.automod.flood.burst': [1, 50], 'moderation.automod.breaker.nodePerMinute': [2, 1000] }),
    );
    vi.spyOn(AppApi, 'setting').mockImplementation(((key: string) => settings.get(key)) as never);
    room = makeStuffAtPath(() => new Place(), ROOM);
    iffy = makeStuffAtPath(() => new Body(), '/test/agent/iffy-body');
    iffy.setName('Iffy');
    ContainmentApi.move(iffy, room);
    bea = makeStuffAtPath(() => new Body(), '/test/agent/bea-body');
    bea.account = 'bea';
    bea.setName('Bea');
    ContainmentApi.move(bea, room);
    await as(iffy, async () => ModerationApi.warm('account:iffy'));
  });

  afterEach(() => {
    delete process.env.HOST_FILTER_FILE;
    rmSync(dir, { recursive: true, force: true });
  });

  it("⭐ a listed word is refused with the plain reason and nobody receives it; a word containing it passes", () => {
    expect(() => iffy.say('you zorp')).toThrow(Refusal);
    expect(bea.received).toHaveLength(0);
    expect(typed(iffy, 'you zorp')?.reason).toBe('host-filter');
    expect(typed(iffy, 'z o r p')?.reason).toBe('host-filter');
    expect(typed(iffy, 'zоrp')?.reason).toBe('host-filter'); // a Cyrillic о
    expect(typed(iffy, 'the road to Scunzorpe')).toBeNull();
    iffy.say('the road to Scunzorpe');
    expect(bea.received.map((f) => f.body).join()).toContain('Scunzorpe');
  });

  it('⭐ a one-to-one DM is exempt; a group DM is not', () => {
    const ask = (priv: boolean) =>
      iffy.expressionRefusal({ kind: 'speech', node: new ModerationNode('realm'), text: 'zorp', freeSlots: [], private: priv });
    expect(ask(true)).toBeNull();
    expect(ask(false)?.reason).toBe('host-filter');
  });

  it("an emote's free fill is read too — a filtered word cannot surface in a manner (the W2 test)", () => {
    const r = iffy.expressionRefusal({ kind: 'emote', node: HELP, text: null, freeSlots: ['manner'], fills: ['zorpishly blicket'], private: false });
    expect(r?.reason).toBe('host-filter');
    // A name is refused at its site by the same pure question.
    expect(ModerationApi.hostFilterRefusal('Blicket')?.reason).toBe('host-filter');
    expect(ModerationApi.hostFilterRefusal('Blicketson')).toBeNull();
  });

  it('⭐ three refusals inside the window write a flag (never the words) — and the pure check counts nothing', async () => {
    ModerationApi.hostFilterRefusal('zorp');
    ModerationApi.hostFilterRefusal('zorp');
    ModerationApi.hostFilterRefusal('zorp');
    await settle();
    expect(col('moderation_events')).toHaveLength(0);
    for (let i = 0; i < 3; i++) typed(iffy, 'zorp');
    await settle();
    const flags = col('moderation_events').filter((r) => r.kind === 'flag');
    expect(flags).toHaveLength(1);
    expect(flags[0]).toMatchObject({ subjectKey: 'account:iffy', seat: { automod: 'host-filter' } });
    expect(JSON.stringify(flags[0])).not.toContain('zorp');
    const queue = (await as(founder, () => ModerationApi.queue())) as QueueRow[];
    expect(queue.map((q) => q.kind)).toEqual(['flag']);
  });

  it("⛔ nobody may run up another person's automod count", async () => {
    await expect(as(bea, async () => ModerationApi.automodRefusal(HELP.key(), iffy.moderationSubject(), { text: 'x', accountCreatedAt: null }))).rejects.toThrow();
  });

  it('⭐ a burst is slowed and told why; a hold is written with a flag keeping the line; it ends itself', async () => {
    for (let i = 0; i < 5; i++) expect(typed(iffy, `line ${i}`)).toBeNull();
    const slowed = typed(iffy, 'line 5');
    expect(slowed?.reason).toBe('automod-slow');
    expect(slowed?.facts).toMatchObject({ where: 'Help', seconds: 60 });
    await settle();
    expect(kinds()).toEqual(['act:slow', 'flag:']);
    const [hold, flag] = col('moderation_events');
    expect(hold).toMatchObject({ seat: { automod: 'flood' }, class: 'hold', node: HELP.key(), subjectKey: 'account:iffy' });
    expect(flag).toMatchObject({ refers: hold!.n, seat: { automod: 'flood' } });
    // The hold refuses at its node only — the room is free.
    expect(typed(iffy, 'again')?.reason).toBe('automod-slow');
    expect(typed(iffy, 'in the room', new ModerationNode(`place:${ROOM}`))).toBeNull();
    // Bea is not slowed by Iffy's burst.
    expect(typed(bea, 'hi')).toBeNull();
    // It ends itself: nothing lifts it.
    await ModerationApi.setClockOffsetForTest(61_000);
    expect(typed(iffy, 'later')).toBeNull();
  });

  it('the same line again and again is slowed too', async () => {
    for (let i = 0; i < 3; i++) expect(typed(iffy, 'BUY NOW!!')).toBeNull();
    expect(typed(iffy, 'buy now')?.reason).toBe('automod-slow');
    await settle();
    expect(col('moderation_events').find((r) => r.kind === 'act')).toMatchObject({ act: 'slow', note: 'the same line, again and again' });
  });

  it('⭐ a first-hour account may not post a link and has the smaller bucket; an older one may', async () => {
    iffy.created = new Date();
    bea.created = new Date(Date.now() - 2 * 60 * MIN);
    expect(typed(iffy, 'see https://example.test/x')?.reason).toBe('automod-new-account-link');
    expect(typed(iffy, 'see www.example.com')?.reason).toBe('automod-new-account-link');
    expect(typed(bea, 'see https://example.test/x')).toBeNull();
    for (let i = 0; i < 3; i++) expect(typed(iffy, `plain ${i}`)).toBeNull();
    expect(typed(iffy, 'plain 3')?.reason).toBe('automod-slow');
    await settle();
  });

  it('⭐ a seat releases a held line (it runs again as its speaker) and marks the slowdown a false positive — both in the log', async () => {
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(((id: string) =>
      id === iffy.getPlayerId() ? iffy : undefined) as never);
    for (let i = 0; i < 6; i++) typed(iffy, `burst ${i}`);
    await settle();
    const flag = col('moderation_events').find((r) => r.kind === 'flag')!;
    // A unit world has no command context: the flag holds no line, so there is nothing to release.
    const nothing = await as(founder, () => ModerationApi.resolve(flag.n as number, 'release'));
    expect((nothing as Refusal).reason).toBe('moderation-nothing-held');
    flag.held = { commandText: 'chat help burst 5' };
    const released = await as(founder, () => ModerationApi.resolve(flag.n as number, 'release'));
    expect(released).toMatchObject({ ok: true, resolution: 'release', rerun: true });
    expect(iffy.received.map((f) => String(f.body)).join()).toContain('released the line automod held');
    // A held line runs again once.
    const again = await as(founder, () => ModerationApi.resolve(flag.n as number, 'release'));
    expect((again as Refusal).reason).toBe('moderation-already-released');
    // A release answers the LINE, not the flag: it is still open, and the
    // same slowdown is then marked a false positive, which closes it.
    const open = (await as(founder, () => ModerationApi.queue())) as QueueRow[];
    expect(open.map((q) => q.entry)).toContain(flag.n);
    const fp = await as(founder, () => ModerationApi.resolve(flag.n as number, 'false-positive'));
    expect(fp).toMatchObject({ ok: true, resolution: 'false-positive' });
    const closed = (await as(founder, () => ModerationApi.queue())) as QueueRow[];
    expect(closed.map((q) => q.entry)).not.toContain(flag.n);
    const log = (await ModerationApi.history('public')).map((r) => r.line);
    expect(log).toContain('the High Constable released a line automod held in a channel');
    expect(log).toContain('the High Constable marked an automod slowdown in a channel a false positive');
    expect(log.join()).not.toContain('Iffy');
  });

  it('⭐ `mute --entry <#> --lift` ends an automod hold early', async () => {
    for (let i = 0; i < 6; i++) typed(iffy, `burst ${i}`);
    await settle();
    const hold = col('moderation_events').find((r) => r.kind === 'act')!;
    expect(typed(iffy, 'still?')?.reason).toBe('automod-slow');
    const lifted = await as(founder, () => ModerationApi.amend(hold.n as number, { lift: true }));
    expect((lifted as ActDone).ok).toBe(true);
    // The bucket is still empty for a moment after a burst — so ask past it.
    await ModerationApi.setClockOffsetForTest(10_000);
    expect(typed(iffy, 'free')).toBeNull();
  });

  it("⭐ a spike trips the node's circuit breaker into slow mode, with a flag; a seat ends it", async () => {
    settings.set('moderation.automod.breaker.nodePerMinute', '4');
    const speakers = [0, 1, 2, 3, 4].map((i) => {
      const b = makeStuffAtPath(() => new Body(), `/test/agent/crowd-${i}`);
      b.account = `crowd-${i}`;
      ContainmentApi.move(b, room);
      return b;
    });
    for (const b of speakers) expect(typed(b, 'hey')).toBeNull();
    await settle();
    const mode = col('moderation_events').find((r) => r.kind === 'mode')!;
    expect(mode).toMatchObject({ act: 'slow', node: HELP.key(), seat: { automod: 'breaker' }, slowSeconds: 5 });
    expect(col('moderation_events').find((r) => r.kind === 'flag')).toMatchObject({ refers: mode.n });
    // Everyone there now waits between lines — the first line passes, the next waits.
    expect(typed(bea, 'one')).toBeNull();
    expect(typed(bea, 'two')?.reason).toBe('moderation-node-slow');
    await as(founder, () => ModerationApi.amend(mode.n as number, { lift: true }));
    expect(typed(bea, 'three')).toBeNull();
    // A breaker never narrows the realm.
    settings.set('moderation.automod.breaker.nodePerMinute', '1');
    const before = kinds().length;
    for (const b of speakers) b.expressionRefusal({ kind: 'speech', node: new ModerationNode('realm'), text: 'dm', freeSlots: [], private: true });
    await settle();
    expect(kinds().length).toBe(before);
  });

  it('⭐ a first-hour crowd trips the breaker too (configured so, emote-only)', async () => {
    settings.set('moderation.automod.breaker.newAccountsPerMinute', '2');
    settings.set('moderation.automod.breaker.mode', 'emote-only');
    for (let i = 0; i < 3; i++) {
      const b = makeStuffAtPath(() => new Body(), `/test/agent/new-${i}`);
      b.account = `new-${i}`;
      b.created = new Date();
      ContainmentApi.move(b, room);
      expect(typed(b, 'hello')).toBeNull();
    }
    await settle();
    expect(col('moderation_events').find((r) => r.kind === 'mode')).toMatchObject({ act: 'emote-only', seat: { automod: 'breaker' } });
    expect(typed(bea, 'words')?.reason).toBe('moderation-node-emote-only');
  });

  it('⭐ a seat tunes a dial inside its bounds — logged, read over the setting, handed back with `setting`', async () => {
    const r = async (actor: Stuff, key: string, value: string): Promise<string> =>
      ((await as(actor, () => ModerationApi.tune(key, value))) as Refusal).reason;
    expect(await r(founder, 'flood.burst', '99')).toBe('moderation-tune-out-of-bounds');
    expect(await r(founder, 'slowHold', '5')).toBe('moderation-tune-unknown');
    expect(await r(nobody, 'flood.burst', '8')).toBe('moderation-not-seated');
    const done = await as(founder, () => ModerationApi.tune('flood.burst', '2'));
    expect(done).toMatchObject({ ok: true, key: 'flood.burst', from: '5', to: '2', toSetting: false });
    expect(typed(iffy, 'a')).toBeNull();
    expect(typed(iffy, 'b')).toBeNull();
    expect(typed(iffy, 'c')?.reason).toBe('automod-slow');
    const back = await as(founder, () => ModerationApi.tune('moderation.automod.flood.burst', 'setting'));
    expect(back).toMatchObject({ ok: true, to: '5', toSetting: true });
    const log = (await ModerationApi.history('public')).map((x) => x.line);
    expect(log).toContain("the High Constable tuned automod's flood.burst from 5 to 2");
    expect(log).toContain("the High Constable tuned automod's flood.burst from 2 back to its setting");
  });
});

// Keep the type-only import above load-bearing for the reader.
export type { AccountAddress };

describe('W8 — the relay: external chatters, platform retractions, also on Twitch', () => {
  const CHAN = 'relay:twitch:b-1';

  it('⭐ the intake asks for a chatter with no body: a mute on their Twitch id, a linked account\'s mute — a refused line reaches nobody', async () => {
    // One relay for the whole intake story: StreamLogic keeps the one it resolves.
    const relay = makeStuffAtPath(() => new StreamRelay(), '/platform/idea/StreamRelay');
    relay.addTuned('bea-1', 'twitch', 'b-1', 'bobalu');
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockReturnValue(undefined);
    // `c-linked`'s Twitch link names the account `iffy` (D31).
    vi.spyOn(AccountLink, 'of').mockImplementation(async (provider: string, id: string) =>
      (provider === 'twitch' && id === 'c-linked' ? Object.assign(new AccountLink(), { userId: 'iffy' }) : null));
    const findUser = UserDoc.findById.bind(UserDoc);
    vi.spyOn(UserDoc, 'findById').mockImplementation((async (id: string) =>
      (id === 'iffy' ? { _id: 'iffy' } : findUser(id))) as never);
    const say = (id: string, login: string, text: string, messageId: string) =>
      StreamApi.dispatchInbound('twitch', { channelKey: 'b-1', senderUserId: id, senderLogin: login, senderDisplay: login, text, messageId });
    const said = () => relay.historyFor('twitch', 'b-1').map((f) => (f.payload as { text?: string } | undefined)?.text);

    await say('c-anon', 'spamlord', 'hello', 'm-1');
    expect(said()).toEqual(['hello']);
    // The line's platform id and the chatter's ride the frame (N17).
    const first = relay.historyFor('twitch', 'b-1')[0]!;
    expect(first.meta?.relayId).toBe('twitch:m-1');
    expect((first.payload as { speaker: { externalId?: string } }).speaker.externalId).toBe('c-anon');

    // ⭐ A heard chatter is named by login and muted at the relay chat.
    const done = (await as(founder, () =>
      ModerationApi.act({ act: 'mute', who: 'twitch:spamlord', node: CHAN, duration: '10m', rule: 2 }),
    )) as ActDone;
    expect(done.ok).toBe(true);
    await say('c-anon', 'spamlord', 'still here', 'm-2');
    expect(said()).toEqual(['hello']);
    // Someone else in the same chat is free.
    await say('c-other', 'kindly', 'hi all', 'm-3');
    expect(said()).toEqual(['hello', 'hi all']);

    // ⭐ A linked chatter answers for their account: a realm mute on it holds their relayed lines too.
    await as(founder, () => ModerationApi.act({ act: 'mute', subject, node: 'realm', duration: '10m' }));
    await say('c-linked', 'iffy_tv', 'from twitch', 'm-4');
    expect(said()).toEqual(['hello', 'hi all']);
  });

  it('an unheard, unlinked login names nobody', async () => {
    vi.spyOn(AccountLink, 'find').mockResolvedValue([] as never);
    const r = await as(founder, () => ModerationApi.act({ act: 'mute', who: 'twitch:neverseen', node: CHAN, duration: '10m' }));
    expect(r).toBeInstanceOf(Refusal);
    expect((r as Refusal).reason).toBe('moderation-no-such-person');
  });

  it('⭐ a platform retraction rewrites every stored copy; the relay tells its tuned screens and its channel — and writes no entry', async () => {
    const sent: unknown[] = [];
    const elsewhere: unknown[] = [];
    // Bea is tuned to the channel; Cal holds an old copy but is not tuned now.
    const screen = (into: unknown[]) => ({ sendEnvelope: (e: unknown) => into.push(e) });
    const holders: Record<string, { getInteractives(): Set<unknown> }> = {
      'bea-1': { getInteractives: () => new Set([screen(sent)]) },
      'cal-1': { getInteractives: () => new Set([screen(elsewhere)]) },
    };
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(((id: string) => holders[id]) as never);
    vi.spyOn(ConnectionApi, 'getAllInteractives').mockReturnValue([screen(elsewhere)] as never);
    const emitted: unknown[] = [];
    vi.spyOn(EventApi, 'emit').mockImplementation(((name: string, p: unknown) => {
      if (name === Events.RelayRetracted) emitted.push(p);
    }) as never);
    col('player_frames').push(
      { _id: 'r1', owner: 'bea-1', seq: 1, id: 'f1', topic: 'speech.relay', body: 'zorp', relayId: 'twitch:m-1' },
      { _id: 'r2', owner: 'cal-1', seq: 1, id: 'f1', topic: 'speech.relay', body: 'zorp', relayId: 'twitch:m-1' },
      { _id: 'r3', owner: 'cal-1', seq: 2, id: 'f2', topic: 'speech.relay', body: 'kept', relayId: 'twitch:m-2' },
    );
    // Only the relay's intake may ask (StreamLogic), so it is driven through it.
    const relay = makeStuffAtPath(() => new StreamRelay(), '/platform/idea/StreamRelay');
    relay.addTuned('bea-1', 'twitch', 'b-1', 'bobalu');
    const n = await StreamApi.retractInbound('twitch', { kind: 'message', channelKey: 'b-1', messageId: 'm-1' });
    expect(n).toBe(2);
    const bodies = col('player_frames').map((r) => r.body);
    expect(bodies.filter((b) => String(b).includes('removed by a moderator'))).toHaveLength(2);
    expect(bodies).toContain('kept');
    expect(sent).toEqual([{ type: 'line-retracted', relayId: 'twitch:m-1', body: '<em>removed by a moderator</em>' }]);
    expect(elsewhere).toEqual([]);
    expect(emitted).toEqual([
      {
        service: 'twitch',
        channelKey: 'b-1',
        channelHandle: 'bobalu',
        relayIds: ['twitch:m-1'],
        body: '<em>removed by a moderator</em>',
      },
    ]);
    expect(col('moderation_events')).toHaveLength(0);
  });

  it('⛔ only the relay\'s intake may admit or retract an external line', async () => {
    expect(() =>
      ModerationApi.admitExternal({
        service: 'twitch', externalId: 'c', login: 'c', display: 'c', subjectKey: 'twitch:c', node: CHAN, where: 'x', text: 'hi',
      }),
    ).toThrow(/denied/);
    expect(() => ModerationApi.retractRelayed(['twitch:m-1'])).toThrow(/denied/);
  });

  describe('also on Twitch', () => {
    let bans: Array<Record<string, unknown>>;
    let mod: string | false | null;

    beforeEach(() => {
      bans = [];
      mod = 'bobalu';
      vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((s: unknown) => s === founder) as never);
      // ⭐ The body's copy of the account predates the link (W10's drive):
      // the seat's Twitch is read from the STORE — the link that names the
      // account (D31).
      (founder as unknown as { getUser: () => unknown }).getUser = () => ({ _id: 'u-founder' });
      vi.spyOn(AccountLink, 'find').mockImplementation((async (q: Record<string, unknown>) =>
        q.provider === 'twitch' && typeof q.userId === 'string'
          ? [Object.assign(new AccountLink(), { userId: q.userId, provider: 'twitch', externalId: 'mod-1' })]
          : []) as never);
      vi.spyOn(TwitchClient, 'get').mockReturnValue({
        tokenFor: async () => 'mod-tok',
        moderates: async () => mod,
        banUser: async (o: Record<string, unknown>) => {
          bans.push(o);
          return { ok: true, status: 200 };
        },
      } as never);
    });

    const chatter = { key: 'twitch:c-anon', playerId: null, name: 'twitch:spamlord' };

    it('⭐ offered to a seat Twitch says moderates the channel; the timeout is entered and recorded', async () => {
      const offer = await as(founder, () => ModerationApi.twitchOffer({ act: 'mute', subject: chatter, node: CHAN, duration: '10m' }));
      expect(offer).toEqual({ channel: 'bobalu', as: 'timeout' });
      const done = (await as(founder, () =>
        ModerationApi.act({ act: 'mute', subject: chatter, node: CHAN, duration: '10m', rule: 2, twitch: true }),
      )) as ActDone;
      expect(done.twitch).toEqual({ called: true, ok: true });
      expect(bans).toEqual([
        expect.objectContaining({ broadcasterId: 'b-1', moderatorId: 'mod-1', userId: 'c-anon', durationS: 600, token: 'mod-tok' }),
      ]);
      expect(col('moderation_events').at(-1)).toMatchObject({ twitch: { called: true, ok: true } });
    });

    it('⭐ not offered — and `--twitch` refused — when Twitch says no, or will not say, or the person has no Twitch id', async () => {
      mod = false;
      expect(await as(founder, () => ModerationApi.twitchOffer({ act: 'mute', subject: chatter, node: CHAN }))).toBeNull();
      const refused = await as(founder, () => ModerationApi.act({ act: 'mute', subject: chatter, node: CHAN, twitch: true }));
      expect((refused as Refusal).reason).toBe('moderation-not-twitch-mod');
      expect(col('moderation_events')).toHaveLength(0);
      mod = null;
      expect(await as(founder, () => ModerationApi.twitchOffer({ act: 'mute', subject: chatter, node: 'relay:twitch:b-2' }))).toBeNull();
      mod = 'bobalu';
      // An account with no linked Twitch has no Twitch id.
      vi.spyOn(AccountLink, 'find').mockResolvedValue([] as never);
      expect(await as(founder, () => ModerationApi.twitchOffer({ act: 'mute', subject, node: CHAN }))).toBeNull();
      // A seat with no linked Twitch is never offered.
      expect(await as(constable, () => ModerationApi.twitchOffer({ act: 'mute', subject: chatter, node: CHAN }))).toBeNull();
      expect(bans).toHaveLength(0);
    });

    it('a permanent ban is a Twitch ban, with no duration', async () => {
      const offer = await as(founder, () => ModerationApi.twitchOffer({ act: 'ban', subject: chatter, node: CHAN, duration: 'permanent' }));
      expect(offer).toEqual({ channel: 'bobalu', as: 'ban' });
      await as(founder, () => ModerationApi.act({ act: 'ban', subject: chatter, node: CHAN, duration: 'permanent', twitch: true }));
      expect(bans[0]).not.toHaveProperty('durationS');
    });
  });
});
