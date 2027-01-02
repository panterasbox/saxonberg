/**
 * OfficeRegistry — the government-office substrate: the authored
 * apparatus, the vacancy rule (an appointed seat's duties rest with its
 * appointer; an elected seat's with nobody), the one rule that seats the
 * Prime Minister by the deploy credential, and sparse handoff persistence.
 *
 * Harness: a collection-aware in-memory PersistenceManager standing up
 * the identity collections the founder resolution needs (`users`,
 * `account_links`) plus `office_holders`, a
 * hand-stamped Registry at `/platform/idea/registry/OfficeRegistry`, and real `Avatar`
 * instances. Handoffs are driven by writing/deleting `OfficeHolder` rows
 * directly (the mechanism — the gated `assign`/`vacate` happy path is
 * exercised end-to-end through the controller in OfficeController.test);
 * occupancy is read through the ungated `CompactApi` surface.
 */

import "../../../test-bootstrap";
import { withSaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import OfficeRegistry from '../idea/registry/OfficeRegistry';
import Avatar from '../agent/PrimaryAvatar';
import { CompactApi } from '../../api/compact';
import { PlayerApi } from '../../api/player';
import { StuffApi } from '../../api/stuff';
import { Document } from '../../lib/persistence/Document';
import { OfficeHolder } from '../../lib/governance/OfficeHolder';
import type { Office } from '../../lib/governance/Office';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { User } from '../../lib/identity/User';
import { AccountLink } from '../../lib/identity/AccountLink';
import { makeStuffAtPath } from '../../lib/security/__tests__/test-setup';

interface Doc extends Record<string, unknown> {
  _id?: string;
}

type Store = Map<string, Doc[]>;

let store: Store;
let idCounter = 0;

function col(collection: string): Doc[] {
  let arr = store.get(collection);
  if (!arr) {
    arr = [];
    store.set(collection, arr);
  }
  return arr;
}

/** Push a plain doc into a collection; returns its assigned _id. */
function seedDoc(collection: string, doc: Doc): string {
  const id = doc._id ?? String(++idCounter);
  col(collection).push({ ...doc, _id: id });
  return id;
}

function installInMemoryStore(): void {
  store = new Map();
  idCounter = 0;
  const save = vi.fn(async (collection: string, doc: Doc) => {
    const arr = col(collection);
    if (doc._id) {
      const idx = arr.findIndex((d) => d._id === doc._id);
      if (idx >= 0) arr[idx] = { ...doc };
      else arr.push({ ...doc });
      return doc._id;
    }
    const id = String(++idCounter);
    arr.push({ ...doc, _id: id });
    return id;
  });
  const findById = vi.fn(async (collection: string, id: string) => {
    return col(collection).find((d) => d._id === id) ?? null;
  });
  const del = vi.fn(async (collection: string, id: string) => {
    const arr = col(collection);
    const idx = arr.findIndex((d) => d._id === id);
    if (idx >= 0) arr.splice(idx, 1);
  });
  const find = vi.fn(
    async (collection: string, query: Record<string, unknown>) => {
      const arr = col(collection);
      // {playerIds: id} — Mongo array-contains.
      if (typeof query.playerIds === 'string') {
        return arr.filter(
          (d) =>
            Array.isArray(d.playerIds) &&
            (d.playerIds as string[]).includes(query.playerIds as string),
        );
      }
      if (typeof query.path === 'string') {
        return arr.filter((d) => d.path === query.path);
      }
      // Scalar-equality fallthrough.
      const keys = Object.keys(query);
      if (keys.length === 0) return arr.slice();
      // An array field holds a scalar query's value (a link's `emails`).
      return arr.filter((d) =>
        keys.every((k) => (Array.isArray(d[k]) && !Array.isArray(query[k]) ? (d[k] as unknown[]).includes(query[k]) : d[k] === query[k])),
      );
    },
  );
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    save,
    find,
    findById,
    delete: del,
    isConnected: () => true,
  }) as unknown as PersistenceManager);
  // AccountLink declares field marshallers; `find`/`findById` preload
  // them. Wire a no-op resolver so the preload doesn't throw (our stub
  // account_links docs carry no token fields, so the marshaller is
  // never actually invoked).
  Document.setMarshallerResolver(
    () => undefined,
    async () => undefined,
  );
}

async function bootRegistry(): Promise<OfficeRegistry> {
  const reg = makeStuffAtPath(
    () => new OfficeRegistry(),
    '/platform/idea/registry/OfficeRegistry',
  );
  await reg.onCreate();
  return reg;
}

function makeAvatar(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  return av;
}

/** Seed a User owning `playerId`, with a Google link whose verified email is `email`. */
function seedGoogleUser(playerId: string, email: string): void {
  const uid = seedDoc('users', { playerIds: [playerId] });
  seedDoc('account_links', {
    userId: uid,
    provider: 'google',
    externalId: `g-${playerId}`,
    handle: email,
    emails: [email],
    purposes: ['login'],
  });
}

/** Seed a User owning `playerId`, with a Twitch link whose login is `login`. */
function seedTwitchUser(playerId: string, login: string): void {
  const uid = seedDoc('users', { playerIds: [playerId] });
  seedDoc('account_links', {
    userId: uid,
    provider: 'twitch',
    externalId: `t-${playerId}`,
    handle: login.toLowerCase(),
    displayName: login,
    purposes: ['login', 'broadcast'],
  });
}

const GOOGLE_ENV = 'FOUNDER_GOOGLE_EMAIL';
const TWITCH_ENV = 'FOUNDER_TWITCH_HANDLE';

describe('OfficeRegistry', () => {
  let prevGoogle: string | undefined;
  let prevTwitch: string | undefined;

  beforeEach(() => {
    prevGoogle = process.env[GOOGLE_ENV];
    prevTwitch = process.env[TWITCH_ENV];
    delete process.env[GOOGLE_ENV];
    delete process.env[TWITCH_ENV];
    CompactApi._resetOfficeRegistryRefForReload();
    StuffApi.clearAll();
  });

  afterEach(() => {
    if (prevGoogle === undefined) delete process.env[GOOGLE_ENV];
    else process.env[GOOGLE_ENV] = prevGoogle;
    if (prevTwitch === undefined) delete process.env[TWITCH_ENV];
    else process.env[TWITCH_ENV] = prevTwitch;
    vi.restoreAllMocks();
    CompactApi._resetOfficeRegistryRefForReload();
    StuffApi.clearAll();
  });

  it('the twelve office rows — the Compact\'s own seats — in the roster order, with branch, origin, appointer and the law that creates each', async () => {
    installInMemoryStore();
    await bootRegistry();
    const offices = await CompactApi.offices();
    const byKey = new Map<string, Office>(offices.map((o) => [o.getKey(), o]));
    const office = (key: string): Office => byKey.get(key)!;
    expect(offices.map((o) => o.getKey())).toEqual([
      'prime-minister',
      'speaker-capital-house',
      'speaker-consumer-house',
      'speaker-labor-house',
      'archivist',
      'central-bank-governor',
      'clerk-of-the-courts',
      'comptroller',
      'high-constable',
      'minister-of-culture',
      'minister-of-engineering',
      'minister-of-finance',
      'minister-of-trade',
      'receiver-general',
      'registrar-of-corporations',
      'sergeant-at-arms',
      'surveyor-general',
    ]);
    // ⭐ Every office cites the provision that creates it (archive D50).
    for (const o of offices) expect(o.getCreatedBy(), o.getKey()).toMatch(/^[a-z-]+\/[A-Z0-9.]+$/);
    expect(office('prime-minister').getCreatedBy()).toBe('constitution/IV.3');
    expect(office('archivist').getCreatedBy()).toBe('constitution/VI.5');
    // The Receiver-General speaks for real dollars until incorporation (capital-faucet ruling 13).
    expect(office('receiver-general').getCreatedBy()).toBe('offices-act/S.8');
    expect(office('surveyor-general').getCreatedBy()).toBe('offices-act/S.11');
    // ⭐ The Minister of Culture (Offices Act S.12; culture-language D9).
    expect(office('minister-of-culture').getCreatedBy()).toBe('offices-act/S.12');
    for (const key of [
      'central-bank-governor',
      'minister-of-finance',
      'minister-of-trade',
      'registrar-of-corporations',
      'high-constable',
      'receiver-general',
      'minister-of-engineering',
      'minister-of-culture',
      // ⭐ The Surveyor General (Offices Act S.11; paths W11): the PM's to seat.
      'surveyor-general',
    ]) {
      expect(office(key).getBranch(), key).toBe('executive');
      expect(office(key).getOrigin(), key).toBe('established');
      expect(office(key).getAppointedBy(), key).toEqual(['prime-minister']);
      expect(office(key).isElected(), key).toBe(false);
    }
    // The Archivist: a statute office the PM appoints (archive D4).
    expect(office('archivist').toRosterRow()).toEqual({
      key: 'archivist',
      path: '/compact/offices/archivist',
      displayName: 'Archivist',
      branch: 'executive',
      origin: 'statute',
      appointedBy: ['prime-minister'],
    });
    // ⭐ The Comptroller heads the Land Bank: the PM's to seat, and the PM's to do meanwhile (alpha-money W9).
    expect(office('comptroller').toRosterRow()).toMatchObject({ branch: 'executive', origin: 'statute', appointedBy: ['prime-minister'] });
    // The Clerk of the Courts: the courts' officer, constitutional, seated by the PM until the chambers sit.
    expect(office('clerk-of-the-courts').getBranch()).toBe('judicial');
    expect(office('clerk-of-the-courts').getOrigin()).toBe('constituted');
    expect(office('clerk-of-the-courts').getAppointedBy()).toEqual(['prime-minister']);
    expect(office('clerk-of-the-courts').getCreatedBy()).toBe('constitution/V.5');
    // The four elected seats: nobody appoints them.
    for (const key of ['prime-minister', 'speaker-labor-house', 'speaker-capital-house', 'speaker-consumer-house']) {
      expect(office(key).getOrigin(), key).toBe('constituted');
      expect(office(key).getAppointedBy(), key).toEqual([]);
      expect(office(key).isElected(), key).toBe(true);
    }
    expect(office('prime-minister').getBranch()).toBe('executive');
    expect(office('speaker-labor-house').getBranch()).toBe('legislative');
    // The law's owed rename (floor Q6): the Labor House, key and name.
    expect(office('speaker-labor-house').getDisplayName()).toBe('Speaker of the Labor House');
    // ⭐ The Sergeant at Arms (Offices Act S.10; standing R-G1): the
    // legislature's officer, seated by the Speakers.
    expect(office('sergeant-at-arms').getBranch()).toBe('legislative');
    expect(office('sergeant-at-arms').getCreatedBy()).toBe('offices-act/S.10');
    expect(office('sergeant-at-arms').getAppointedBy()).toEqual([
      'speaker-capital-house',
      'speaker-labor-house',
      'speaker-consumer-house',
    ]);
    // No judiciary branch / jury office exists — the judge is the jury pool.
    expect(offices.some((o) => o.getKey().includes('jury') || o.getKey().includes('judic'))).toBe(false);
    // The value-object carries no cardinality / mustBeFilled.
    const pm = office('prime-minister') as unknown as Record<string, unknown>;
    expect('cardinality' in pm).toBe(false);
    expect('mustBeFilled' in pm).toBe(false);
  });

  it("the deploy credential's account holds the Prime Minister's seat (Google, case-insensitive)", async () => {
    process.env[GOOGLE_ENV] = 'Bobalu@Panterasbox.com';
    installInMemoryStore();
    seedGoogleUser('founder', 'bobalu@panterasbox.com');
    seedGoogleUser('rando', 'someone@example.com');
    await bootRegistry();

    expect(await CompactApi.officeHolderOf('prime-minister')).toEqual({
      kind: 'seated',
      office: '/compact/offices/prime-minister',
      holderPlayerId: 'founder',
      // ⭐ No hand-off row: the founder default, held acting (front-page W7).
      byDefault: true,
    });
    expect(await CompactApi.holdsOffice(makeAvatar('founder'), 'prime-minister')).toBe(true);
    expect(await CompactApi.holdsOffice(makeAvatar('rando'), 'prime-minister')).toBe(false);
  });

  it("the deploy credential's account holds the Prime Minister's seat (Twitch, case-insensitive login)", async () => {
    process.env[TWITCH_ENV] = 'Bobalu_Smallberries';
    installInMemoryStore();
    seedTwitchUser('founder', 'bobalu_smallberries');
    await bootRegistry();
    expect(await CompactApi.holdsOffice(makeAvatar('founder'), 'prime-minister')).toBe(true);
  });

  it("with no matching account the Prime Minister's seat is vacant, with no duties", async () => {
    process.env[TWITCH_ENV] = 'Bobalu_Smallberries';
    installInMemoryStore();
    await bootRegistry();
    expect(await CompactApi.officeHolderOf('prime-minister')).toEqual({
      kind: 'vacant',
      office: '/compact/offices/prime-minister',
      dutiesWith: null,
    });
    expect(await CompactApi.holdsOffice(makeAvatar('founder'), 'prime-minister')).toBe(false);
  });

  it("no other seat is anyone's by default: executive seats are vacant with duties with the PM, elected ones vacant", async () => {
    process.env[TWITCH_ENV] = 'Bobalu_Smallberries';
    installInMemoryStore();
    seedTwitchUser('founder', 'bobalu_smallberries');
    await bootRegistry();

    const pm = makeAvatar('founder');
    for (const office of await CompactApi.offices()) {
      if (office.getKey() === 'prime-minister') continue;
      const held = await CompactApi.officeHolderOf(office.getKey());
      expect(held, office.getKey()).toEqual({
        kind: 'vacant',
        office: office.getPath(),
        // An executive seat's duties are the PM's; the Sergeant's too, while
        // there are no Speakers (the vacant-office rule — R-G1).
        dutiesWith: office.isElected() ? null : '/compact/offices/prime-minister',
      });
      // A vacant executive seat's duties are the PM's; a vacant Speaker's
      // are nobody's.
      expect(await CompactApi.holdsOffice(pm, office.getKey()), office.getKey()).toBe(!office.isElected());
      expect(JSON.stringify(held)).not.toContain('Bobalu_Smallberries');
    }
    // officesOf lists seats held, never duties.
    expect(await CompactApi.officesOf(pm)).toEqual(['/compact/offices/prime-minister']);
    expect(await CompactApi.officesOf(makeAvatar('nobody'))).toEqual([]);
  });

  it('a seated holder holds that seat; the PM no longer carries its duties', async () => {
    process.env[TWITCH_ENV] = 'Bobalu_Smallberries';
    installInMemoryStore();
    seedTwitchUser('founder', 'bobalu_smallberries');
    await bootRegistry();
    seedDoc('office_holders', { path: '/compact/offices/central-bank-governor', holderId: 'alice' });

    expect(await CompactApi.officeHolderOf('central-bank-governor')).toEqual({
      kind: 'seated',
      office: '/compact/offices/central-bank-governor',
      holderPlayerId: 'alice',
    });
    expect(await CompactApi.holdsOffice(makeAvatar('alice'), 'central-bank-governor')).toBe(true);
    expect(await CompactApi.holdsOffice(makeAvatar('founder'), 'central-bank-governor')).toBe(false);
    expect(await CompactApi.officesOf(makeAvatar('alice'))).toEqual(['/compact/offices/central-bank-governor']);
  });

  it("a certified row for the PM's seat comes before the rule", async () => {
    process.env[TWITCH_ENV] = 'Bobalu_Smallberries';
    installInMemoryStore();
    seedTwitchUser('founder', 'bobalu_smallberries');
    await bootRegistry();
    seedDoc('office_holders', { path: '/compact/offices/prime-minister', holderId: 'alice' });

    expect(await CompactApi.holdsOffice(makeAvatar('alice'), 'prime-minister')).toBe(true);
    expect(await CompactApi.holdsOffice(makeAvatar('founder'), 'prime-minister')).toBe(false);
    // Alice now carries the vacant executive seats' duties.
    expect(await CompactApi.holdsOffice(makeAvatar('alice'), 'minister-of-trade')).toBe(true);
    expect(await CompactApi.holdsOffice(makeAvatar('founder'), 'minister-of-trade')).toBe(false);
  });

  it("⭐ the Sergeant at Arms is seated by the Speakers — the PM while there are none (R-G1)", async () => {
    process.env[TWITCH_ENV] = 'Bobalu_Smallberries';
    installInMemoryStore();
    seedTwitchUser('founder', 'bobalu_smallberries');
    await bootRegistry();
    const founder = makeAvatar('founder');
    // No Speaker sits: the vacant-office rule puts the duties with the PM.
    expect(await CompactApi.holdsOffice(founder, 'sergeant-at-arms')).toBe(true);
    // A Speaker sits — her body's kept seat (paths D9): the duties are hers, and the PM's are gone.
    const speakers = new Map<string, string>();
    const proto = OfficeRegistry.prototype as unknown as { seatedHolder(o: Office): Promise<string | null> };
    const original = proto.seatedHolder;
    vi.spyOn(proto, 'seatedHolder').mockImplementation(async function (this: unknown, o: Office) {
      return speakers.get(o.getKey()) ?? original.call(this, o);
    });
    speakers.set('speaker-labor-house', 'lia');
    expect(await CompactApi.officeHolderOf('sergeant-at-arms')).toEqual({
      kind: 'vacant',
      office: '/compact/offices/sergeant-at-arms',
      dutiesWith: '/compact/offices/speaker-labor-house',
    });
    expect(await CompactApi.holdsOffice(makeAvatar('lia'), 'sergeant-at-arms')).toBe(true);
    expect(await CompactApi.holdsOffice(founder, 'sergeant-at-arms')).toBe(false);
    // A second Speaker may too — any of them seats it.
    speakers.set('speaker-capital-house', 'cass');
    expect(await CompactApi.holdsOffice(makeAvatar('cass'), 'sergeant-at-arms')).toBe(true);
    expect(await CompactApi.holdsOffice(makeAvatar('lia'), 'sergeant-at-arms')).toBe(true);
    // Seated, the seat is the holder's alone.
    seedDoc('office_holders', { path: '/compact/offices/sergeant-at-arms', holderId: 'sam' });
    expect(await CompactApi.holdsOffice(makeAvatar('sam'), 'sergeant-at-arms')).toBe(true);
    expect(await CompactApi.holdsOffice(makeAvatar('lia'), 'sergeant-at-arms')).toBe(false);
  });

  it('roster lists every office with branch, origin, holder, or vacant and its duties', async () => {
    process.env[TWITCH_ENV] = 'Bobalu_Smallberries';
    installInMemoryStore();
    seedTwitchUser('founder', 'bobalu_smallberries');
    await bootRegistry();
    seedDoc('office_holders', { path: '/compact/offices/archivist', holderId: 'alice' });

    const roster = (await CompactApi.officeRoster()).offices;
    expect(roster.length).toBe((await CompactApi.offices()).length);
    const pm = roster.find((r) => r.key === 'prime-minister')!;
    expect(pm).toMatchObject({ branch: 'executive', origin: 'constituted', holderPlayerId: 'founder', dutiesWith: null });
    expect(roster.find((r) => r.key === 'archivist')).toMatchObject({ holderPlayerId: 'alice', dutiesWith: null });
    expect(roster.find((r) => r.key === 'central-bank-governor')).toMatchObject({
      holderPlayerId: null,
      dutiesWith: '/compact/offices/prime-minister',
    });
    expect(roster.find((r) => r.key === 'speaker-capital-house')).toMatchObject({
      holderPlayerId: null,
      dutiesWith: null,
    });
    expect(JSON.stringify(roster)).not.toContain('Bobalu_Smallberries');
  });

  it('a seat persists across a registry reload (nothing to clobber)', async () => {
    installInMemoryStore();
    await bootRegistry();
    seedDoc('office_holders', { path: '/compact/offices/archivist', holderId: 'alice' });
    CompactApi._resetOfficeRegistryRefForReload();
    StuffApi.clearAll();
    await bootRegistry();
    const held = await CompactApi.officeHolderOf('archivist');
    expect(held.kind === 'seated' && held.holderPlayerId).toBe('alice');
  });

  it('holderOf reports unknown for a non-apparatus office key', async () => {
    installInMemoryStore();
    await bootRegistry();
    const held = await CompactApi.officeHolderOf('grand-vizier');
    expect(held.kind).toBe('unknown');
  });

  it('deleting the row leaves the seat vacant', async () => {
    installInMemoryStore();
    await bootRegistry();
    seedDoc('office_holders', { path: '/compact/offices/archivist', holderId: 'alice' });
    const row = await OfficeHolder.findByPath('/compact/offices/archivist');
    await row!.delete();
    expect(await CompactApi.officeHolderOf('archivist')).toEqual({
      kind: 'vacant',
      office: '/compact/offices/archivist',
      dutiesWith: '/compact/offices/prime-minister',
    });
  });

  describe("the Prime Minister's seat goes to a CHARACTER (front-page-sources D7–D8)", () => {
    /** The deploy credential's account with two characters, linked by Twitch. */
    function seedFounderWithTwo(compact?: string): void {
      const uid = seedDoc('users', {
        playerIds: ['founder', 'founder-alt'],
        ...(compact ? { compactPlayerId: compact } : {}),
      });
      seedDoc('account_links', {
        userId: uid,
        provider: 'twitch',
        externalId: 't-founder',
        handle: 'bobalu_smallberries',
        displayName: 'Bobalu_Smallberries',
        purposes: ['login', 'broadcast'],
      });
    }

    it("the account's Compact character holds the PM's seat; its other character does not", async () => {
      process.env[TWITCH_ENV] = 'Bobalu_Smallberries';
      installInMemoryStore();
      seedFounderWithTwo();
      await bootRegistry();
      expect(await CompactApi.holdsOffice(makeAvatar('founder'), 'prime-minister')).toBe(true);
      expect(await CompactApi.holdsOffice(makeAvatar('founder-alt'), 'prime-minister')).toBe(false);
      expect(await CompactApi.holdsOffice(makeAvatar('founder-alt'), 'minister-of-trade')).toBe(false);
      expect(await CompactApi.officesOf(makeAvatar('founder-alt'))).toEqual([]);
    });

    it('a designation change moves the seat, with no write to the seats', async () => {
      process.env[TWITCH_ENV] = 'Bobalu_Smallberries';
      installInMemoryStore();
      seedFounderWithTwo('founder-alt');
      await bootRegistry();
      expect(await CompactApi.officeHolderOf('prime-minister')).toEqual({
        kind: 'seated',
        office: '/compact/offices/prime-minister',
        holderPlayerId: 'founder-alt',
        byDefault: true,
      });
      expect(await CompactApi.holdsOffice(makeAvatar('founder-alt'), 'prime-minister')).toBe(true);
      expect(await CompactApi.holdsOffice(makeAvatar('founder'), 'prime-minister')).toBe(false);
      expect(col('office_holders')).toEqual([]);
    });

    it("the account is looked up once; its designation is still read on every check", async () => {
      process.env[TWITCH_ENV] = 'Bobalu_Smallberries';
      installInMemoryStore();
      seedFounderWithTwo();
      await bootRegistry();
      const profiles = vi.spyOn(AccountLink, 'find');
      const rows = vi.spyOn(User, 'findById');
      for (let i = 0; i < 5; i++) {
        expect(await CompactApi.holdsOffice(makeAvatar('founder'), 'prime-minister')).toBe(true);
      }
      expect(profiles).toHaveBeenCalledTimes(1);
      const row = col('users').find((d) => Array.isArray(d.playerIds) && (d.playerIds as string[]).includes('founder'))!;
      row.compactPlayerId = 'founder-alt';
      expect(await CompactApi.holdsOffice(makeAvatar('founder-alt'), 'prime-minister')).toBe(true);
      expect(profiles).toHaveBeenCalledTimes(1);
      const live = Object.assign(new User(), { _id: row._id, playerIds: ['founder', 'founder-alt'], compactPlayerId: 'founder' });
      const body = makeAvatar('founder');
      body.setUser(live);
      vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((id: string) => (id === 'founder' ? body : undefined));
      rows.mockClear();
      expect(await CompactApi.holdsOffice(body, 'prime-minister')).toBe(true);
      expect(rows).not.toHaveBeenCalled();
      expect(profiles).toHaveBeenCalledTimes(1);
    });

    it('a lookup that finds nobody is not remembered: a later sign-in seats the PM', async () => {
      process.env[TWITCH_ENV] = 'Bobalu_Smallberries';
      installInMemoryStore();
      await bootRegistry();
      expect(await CompactApi.holdsOffice(makeAvatar('founder'), 'prime-minister')).toBe(false);
      seedFounderWithTwo();
      expect(await CompactApi.holdsOffice(makeAvatar('founder'), 'prime-minister')).toBe(true);
    });

    it('publicFaceOf answers the name only; publicFaceOfOffice carries the seat, *acting* only on the founder default', async () => {
      process.env[TWITCH_ENV] = 'Bobalu_Smallberries';
      installInMemoryStore();
      seedFounderWithTwo();
      await bootRegistry();
      const names = async (id: string): Promise<string> =>
        id === 'founder' ? 'Odile Marsh' : id === 'alice' ? 'Alice Fenn' : 'Alt Body';
      vi.spyOn(PlayerApi, 'storedNameOf').mockImplementation(names);
      // A public face names its character in full (forums W12).
      vi.spyOn(PlayerApi, 'nameInFullOf').mockImplementation(names);
      expect(await CompactApi.publicFaceOf('founder-alt')).toEqual({ name: 'Odile Marsh' });
      const face = await CompactApi.publicFaceOfOffice('prime-minister');
      // ⭐ The founder default, no hand-off: the masthead's *Acting* (front-page W7).
      expect(face).toMatchObject({ name: 'Odile Marsh', seat: 'Prime Minister', acting: true });
      seedDoc('users', { playerIds: ['alice'] });
      seedDoc('office_holders', { path: '/compact/offices/prime-minister', holderId: 'alice' });
      const handed = await CompactApi.publicFaceOfOffice('prime-minister');
      expect(handed).toMatchObject({ name: 'Alice Fenn', seat: 'Prime Minister' });
      // A hand-off is held, not acting.
      expect(handed).not.toHaveProperty('acting');
      // A vacant seat has no face.
      expect(await CompactApi.publicFaceOfOffice('archivist')).toBeNull();
      expect(await CompactApi.publicFaceOf('nobody')).toBeNull();
    });
  });
});
