/**
 * ⭐⭐ What is ATTACHED to a place (the scan sweep, 2026-10-14) — derived by
 * the location graph's projection from references the content already
 * authors, pointing AT the place, and read as a map lookup up the place's
 * ancestry. Nothing is written twice (`stands:` retired) and nothing is
 * searched at read time.
 */
import '../../../../../test-bootstrap';
import { withSaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { StuffApi } from '../../../../api/stuff';
import { NavigationApi } from '../../../../api/navigation';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { SecurityError } from '../../../../lib/security/errors';
import { ParcelApi } from '../../../../api/parcel';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import LocationGraphRegistry from '../LocationGraphRegistry';
import { makeStuffAtPath, seedKernelContentStore } from '../../../../lib/security/__tests__/test-setup';

const T = '/test/att';

beforeEach(() => {
  StuffApi.clearAll();
  seedKernelContentStore([
    // ⭐ The district keeps its yard standing. The yard is not IN the zone, so
    // the farm that runs it is attached to the yard, and to no other room here.
    { path: T, class: '/platform/idea/zone/CartesianZone', data: { props: [`${T}/yard`] } },
    // A shop: the house names its COUNTER; the room props the counter.
    { path: `${T}/shop`, class: '/platform/place/Locale', data: { props: [`${T}/counter`] } },
    { path: `${T}/stool`, class: '/platform/thing/Thing', data: {} },
    { path: `${T}/taproom`, class: '/platform/place/Locale', data: { props: [`${T}/stool`] } },
    { path: `${T}/snug`, class: '/platform/place/Locale', data: { props: [`${T}/stool`] } },
    { path: `${T}/counter`, class: '/platform/thing/Thing', data: {} },
    { path: `${T}/idea/house`, class: '/platform/idea/Business', data: { operatingLocations: [`${T}/counter`] } },
    // A yard the house names directly.
    { path: `${T}/yard`, class: '/platform/place/Locale', data: {} },
    { path: `${T}/idea/farm`, class: '/platform/idea/Business', data: { operatingLocations: [`${T}/yard`] } },
    // A tower over the district, a ship on a sea.
    { path: `${T}/tower`, class: '/platform/idea/Structure', data: { extent: T } },
    // ⭐ A building row names the Building twin — a structure, not the Structure twin.
    { path: `${T}/cottage/structure`, class: '/platform/idea/Building', data: { extent: `${T}/cottage` } },
    // ⭐ A holding kind's PLAN is its programme row's own, and the building
    // it names is a kind: neither is served, so neither attaches at its
    // extent (no blueprint row). (A programme
    // is a warren, never a structure; a Business stands in for it here.)
    { path: `${T}/idea/lot-kind`, class: '/platform/idea/Business', data: {
      extent: `${T}/house`, entrance: `${T}/house/yard`, buildings: [`${T}/idea/house-building`],
    } },
    // ⭐ A ship KIND's plan is her own row's: her extent is a plan (her
    // `warren:` mints her rooms), so she attaches nothing there.
    { path: `${T}/idea/smack`, class: '/platform/idea/Ship', data: {
      extent: `${T}/house`, entrance: `${T}/house/yard`, warren: `${T}/idea/smack-warren`,
    } },
    { path: `${T}/idea/house-building`, class: '/platform/idea/Building', data: { extent: `${T}/house/indoors` } },
    { path: `${T}/ship`, class: '/platform/idea/Ship', data: { extent: `${T}/ship`, expanse: '/test/sea', berth: `${T}/quay` } },
    // An institution over an extent.
    { path: `${T}/idea/warren`, class: '/platform/idea/Business', data: { parentExtent: `${T}/lots` } },
    // A travel stop that stands in a warren's main room: the first of its kinds.
    { path: `${T}/lounge`, class: '/platform/place/Locale', data: { warren: `${T}/idea/lounge-warren` } },
    { path: `${T}/side-room`, class: '/platform/place/Locale', data: { warren: `${T}/idea/lounge-warren` } },
    { path: `${T}/idea/lounge-warren`, class: '/platform/idea/Business', data: { roomKinds: [`${T}/lounge`, `${T}/side-room`], props: [`${T}/rack`] } },
    { path: `${T}/rack`, class: '/platform/thing/Thing', data: {} },
    { path: `${T}/console`, class: '/platform/thing/Thing', data: { seatIn: `${T}/idea/lounge-warren` } },
    // A guard cast in the yard, standing for an institution.
    { path: `${T}/guard`, class: '/platform/agent/Extra', data: { institution: `${T}/idea/watch` } },
    { path: `${T}/gate`, class: '/platform/place/Locale', data: { cast: [`${T}/guard`] } },
    // A round: no premises of its own, its hand cast in somebody's shop.
    { path: `${T}/hawker`, class: '/platform/agent/Cast', data: {} },
    { path: `${T}/market`, class: '/platform/place/Locale', data: { cast: [`${T}/hawker`] } },
    { path: `${T}/idea/round`, class: '/platform/idea/Business', data: {
      operatingLocations: [],
      rosterSlots: [{ positionKey: 'hawker', assignee: `${T}/hawker`, station: `${T}/stall` }],
    } },
  ]);
  const real = PersistenceManager.get() as unknown as {
    save(c: string, d: Record<string, unknown>): Promise<string>;
    find(c: string, q: Record<string, unknown>, o?: unknown): Promise<Array<Record<string, unknown>>>;
    findById(c: string, id: string): Promise<unknown>;
    delete(c: string, id: string): Promise<void>;
  };
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    isConnected: () => true,
    save: async (c: string, d: Record<string, unknown>) => (c === 'location_graph' ? 'id' : real.save(c, d)),
    find: async (c: string, q: Record<string, unknown>, o?: unknown) => (c === 'location_graph' ? [] : real.find(c, q, o)),
    findById: async (c: string, id: string) => real.findById(c, id),
    delete: async (c: string, id: string) => (c === 'location_graph' ? undefined : real.delete(c, id)),
  }) as unknown as PersistenceManager);
  vi.spyOn(ParcelApi, 'coveringParcelOfSync').mockReturnValue(null);
  makeStuffAtPath(() => new LocationGraphRegistry(), '/platform/idea/registry/LocationGraphRegistry');
});

afterEach(() => vi.restoreAllMocks());

describe('the location graph attaches what belongs with a place', () => {
  it('⭐ a house is attached to the ROOM its counter stands in — the house named the counter, nobody named the house', async () => {
    expect(await NavigationApi.attachedTo(`${T}/shop`, 'house')).toEqual([`${T}/idea/house`]);
    expect(await NavigationApi.attachedTo(`${T}/yard`, 'house')).toEqual([`${T}/idea/farm`]);
  });

  it('⭐ a ROUND with no premises is attached where its hand is cast, and at every stop it calls at', async () => {
    expect(await NavigationApi.attachedTo(`${T}/market`, 'house')).toEqual([`${T}/idea/round`]);
    // And at its stop, whoever else operates there.
    expect(await NavigationApi.attachedTo(`${T}/stall`, 'house')).toEqual([`${T}/idea/round`]);
  });

  it('⭐ a structure is attached at its extent, so every room under it reads it', async () => {
    expect(await NavigationApi.attachedTo(`${T}/shop`, 'structure')).toContain(`${T}/tower`);
    expect(await NavigationApi.attachedWithin(T, 'structure')).toEqual(
      expect.arrayContaining([`${T}/tower`, `${T}/ship`]),
    );
  });

  it('⭐ a ship authored made fast at a landing is attached to it, so it loads with the landing (harbors P4)', async () => {
    expect(await NavigationApi.attachedTo(`${T}/quay`, 'craft')).toEqual([`${T}/ship`]);
  });

  it('⭐ a BUILDING row is attached at its extent too — the graph reads the structure base, not the twin', async () => {
    expect(await NavigationApi.attachedTo(`${T}/cottage/parlor`, 'structure')).toContain(`${T}/cottage/structure`);
  });

  it('⭐ a plan attaches nothing — the buildings a programme names and a ship kind are kinds, never served', async () => {
    const at = await NavigationApi.attachedTo(`${T}/house/indoors/hall`, 'structure');
    expect(at).not.toContain(`${T}/idea/lot-kind`);
    expect(at).not.toContain(`${T}/idea/house-building`);
    expect(at).not.toContain(`${T}/idea/smack`);
    expect(at).toContain(`${T}/tower`);
  });

  it('a ship is attached to its sea as craft', async () => {
    expect(await NavigationApi.attachedTo('/test/sea', 'craft')).toEqual([`${T}/ship`]);
  });

  it('an institution is attached at its parent extent, read up a key\'s ancestry', async () => {
    expect(await NavigationApi.attachedTo(`${T}/lots/lot-1/yard`, 'institution')).toEqual([`${T}/idea/warren`]);
  });

  it('⭐ a stop that stands in a warren is attached to its main room, and to no other', async () => {
    expect(await NavigationApi.attachedTo(`${T}/lounge`, 'stop')).toEqual([`${T}/console`]);
    expect(await NavigationApi.attachedTo(`${T}/side-room`, 'stop')).toEqual([]);
  });

  it('an agent\'s institution is attached to the room the agent is cast in', async () => {
    expect(await NavigationApi.attachedTo(`${T}/gate`, 'institution')).toEqual([`${T}/idea/watch`]);
  });

  it('⭐ the EMPTY extent is the whole world — every attached house, whatever its anchor (front-page-sources D25)', async () => {
    const all = await NavigationApi.attachedWithin('', 'house');
    expect(all).toEqual(expect.arrayContaining([`${T}/idea/house`, `${T}/idea/farm`, `${T}/idea/round`]));
    expect(all).toHaveLength(3);
  });

  it('a place nothing points at has nothing attached — and the sync read agrees once derived', async () => {
    expect(await NavigationApi.attachedTo('/test/elsewhere')).toEqual([]);
    expect(NavigationApi.attachedNow(`${T}/yard`, 'house')).toEqual([`${T}/idea/farm`]);
  });

  it('⭐ a look inside a circle reads the record; nothing in there writes it (#378)', async () => {
    const reg = StuffApi.findByTemplatePath<LocationGraphRegistry>('/platform/idea/registry/LocationGraphRegistry')!;
    const inCircle = <R>(fn: () => R): R =>
      ExecutionContextApi.runRoot(null, 'look', fn, { acting: { boundary: 'test' }, circleScope: '/home/looker' });
    expect(await inCircle(() => NavigationApi.attachedTo(`${T}/yard`, 'house'))).toEqual([`${T}/idea/farm`]);
    expect(inCircle(() => NavigationApi.attachedNow(`${T}/yard`, 'house'))).toEqual([`${T}/idea/farm`]);
    await inCircle(() => NavigationApi.skylineReady());
    expect(() => inCircle(() => NavigationApi.attachStructure(T, reg as never))).toThrow(SecurityError);
    await expect(inCircle(() => NavigationApi.recordCopy(T, []))).rejects.toThrow(SecurityError);
  });
});

describe('a thing asked for by its path is found in its place (`NavigationApi.standInPlace`)', () => {
  const standing = (path: string): number => StuffApi.findAllByTemplatePath(path).length;
  const at = (thing: unknown): string | null => (thing as { getContainer(): { getTemplatePath(): string } | null }).getContainer()?.getTemplatePath() ?? null;

  it('⭐⭐ its place is stood and it is found there — one of it, now and when somebody walks in', async () => {
    const counter = await NavigationApi.standInPlace(`${T}/counter`);
    expect(at(counter)).toBe(`${T}/shop`);
    await StuffApi.singleton(`${T}/shop`);
    expect(await NavigationApi.standInPlace(`${T}/counter`)).toBe(counter);
    expect(standing(`${T}/counter`)).toBe(1);
  });

  it('its place stands and it is not there any more: null, and none is made', async () => {
    await StuffApi.destruct((await NavigationApi.standInPlace(`${T}/counter`))!);
    expect(await NavigationApi.standInPlace(`${T}/counter`)).toBeNull();
    expect(standing(`${T}/counter`)).toBe(0);
  });

  it('a place itself, which its zone stages, is simply stood', async () => {
    expect((await NavigationApi.standInPlace(`${T}/yard`))?.getTemplatePath()).toBe(`${T}/yard`);
  });

  it('⛔ what two rows write in is a kind: there is no one of it to ask for', async () => {
    await expect(NavigationApi.standInPlace(`${T}/stool`)).rejects.toThrow(/no one place/);
    expect(standing(`${T}/stool`)).toBe(0);
  });

  it('⛔ where a thing is written is nobody else\'s to read', async () => {
    const graph = StuffApi.findByTemplatePath<LocationGraphRegistry>('/platform/idea/registry/LocationGraphRegistry')!;
    await expect((async () => graph.writtenInto(`${T}/counter`))()).rejects.toThrow(SecurityError);
  });
});
