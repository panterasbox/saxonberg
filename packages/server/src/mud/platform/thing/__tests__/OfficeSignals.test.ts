/**
 * ⭐ The office's signals (alpha-places W4 — D20, D20b): a flagstaff that
 * reports whether an office's holder is in a named place, and a bell that
 * reaches the holder wherever they are — or keeps the ring for their next
 * sign-in. Words are the shipped rows' (so a test asserts the transcript's).
 */

import '../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { ContainmentApi } from '../../../api/containment';
import { StuffApi } from '../../../api/stuff';
import { CompactApi } from '../../../api/compact';
import { PlayerApi } from '../../../api/player';
import { CommandApi } from '../../../api/command';
import { WorldClockApi } from '../../../api/worldclock';
import { Mml } from '../../../api/mml';
import { Quantity } from '../../../lib/quantity';
import { makeStuff, makeStuffAtPath } from '../../../lib/security/__tests__/test-setup';
import { DocumentApi } from '../../../api/document';
import { TemplatePaths } from '../../../lib/paths';
import OfficeBook from '../../idea/registry/OfficeBook';
import OfficeRegistry from '../../idea/registry/OfficeRegistry';
import { CitizenMixin } from '../../../lib/governance/Citizen';
import { ExecutionContextApi } from '../../../api/execution-context';
import Location from '../../../lib/place/Location';
import { Idea } from '../../../lib/stuff/Idea';
import { SensorMixin } from '../../../lib/message/Sensor';
import { ContainableMixin } from '../../../lib/spatial/Containable';
import { NamedMixin } from '../../../lib/description/Named';
import ReasonCatalogue from '../../idea/catalogue/ReasonCatalogue';
import OfficeFlagstaff from '../OfficeFlagstaff';
import OfficeBell from '../OfficeBell';
import type { Stuff } from '../../../lib/stuff/Stuff';

const OFFICE = '/world/test/place/prime-ministers-office';

class Person extends SensorMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = 'OfficeSignalsPerson';
  heard: string[] = [];
  protected override handleMessage(msg: unknown): void {
    const body = (msg as { body?: unknown }).body ?? msg;
    this.heard.push(Mml.flatten(String(body)));
  }
}

/** A Compact character signing in — the caller the read admits. */
class Character extends CitizenMixin(ContainableMixin(NamedMixin(Idea))) {
  static _mixinName = 'OfficeSignalsCharacter';
  playerId = '';
  public override getPlayerId(): string {
    return this.playerId;
  }
}

let office: Location;
let street: Location;
let pm: Person;
let holder: string | null;
let online: Stuff[];

beforeEach(() => {
  office = makeStuffAtPath(() => new Location(), OFFICE);
  street = makeStuff(() => new Location());
  pm = makeStuff(() => new Person());
  pm.setName('Bobalu');
  ContainmentApi.move(pm, street);
  holder = 'pm1';
  online = [pm];
  vi.spyOn(CompactApi, 'officeHolderOf').mockImplementation((async (office: string) =>
    holder === null
      ? { kind: 'vacant', officeKey: office, dutiesWith: null }
      : { kind: 'seated', officeKey: office, holderPlayerId: holder }) as never);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(((id: string) => (id === 'pm1' ? pm : undefined)) as never);
  vi.spyOn(PlayerApi, 'connectedAvatars').mockImplementation((() => online) as never);
  vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (code: string, facts: Record<string, unknown>) => {
    const dir = fileURLToPath(new URL('../../../../../../content/platform/content/reasons/', import.meta.url));
    const rel = (readdirSync(dir, { recursive: true }) as string[]).find((r) => r === `${code}.yaml` || r.endsWith(`/${code}.yaml`));
    if (!rel) return null;
    const data = parseYaml(readFileSync(`${dir}${rel}`, 'utf8')) as Record<string, unknown>;
    const row = makeStuff(() => new ReasonCatalogue()).parse(data, `/platform/reasons/${rel.slice(0, -5)}`);
    return { line: row.say(facts), topic: 'session.notice' };
  }) as never);
  // 14:02 on the game clock.
  vi.spyOn(WorldClockApi, 'getNow').mockReturnValue(Quantity.of(3 * 86_400 + 14 * 3_600 + 2 * 60, 's'));
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('OfficeFlagstaff — the flag flies while the holder is in the office (D20)', () => {
  async function staff(): Promise<OfficeFlagstaff> {
    const s = makeStuff(() => new OfficeFlagstaff());
    s.setReports({ office: 'prime-minister', place: OFFICE });
    s.setShortDescription('flagstaff over the Residence');
    s.setRegister('definite');
    await s.onCreate();
    return s;
  }

  it('⭐ flies with the holder in the office, and is bare when they leave', async () => {
    const s = await staff();
    expect(s.getLong()).toMatch(/The flagstaff over the Residence is bare\.$/);
    ContainmentApi.move(pm, office);
    expect(s.flyingFor()).toBe(true);
    expect(s.getLong()).toMatch(/The flag flies over the Residence\.$/);
    ContainmentApi.move(pm, street);
    expect(s.getLong()).toMatch(/is bare\.$/);
  });

  it('bare while the seat is vacant — and one read late after a handover (the cache, D20)', async () => {
    const s = await staff();
    ContainmentApi.move(pm, office);
    holder = null;
    // The read that asks again sees the cached holder…
    expect(s.flyingFor()).toBe(true);
    s.getLong();
    await vi.waitFor(() => expect(s.flyingFor()).toBe(false));
  });

  it('takes no flag, and a row must say what it reports', async () => {
    const s = await staff();
    expect(s.canPlace(pm as never, 'on')).toEqual({ ok: false, reason: 'only-a-flag' });
    expect(() => s.setReports({ office: 'prime-minister' })).toThrow(TypeError);
    expect(() => s.setReports({ office: 'prime-minister', place: OFFICE, flag: 'x' })).toThrow(TypeError);
  });
});

describe('OfficeBell — a ring reaches the office (D20b)', () => {
  /** The document store, as durable as the database: it outlives a restart. */
  const filed = new Map<string, Record<string, unknown>>();

  function standBook(): OfficeBook {
    const book = makeStuffAtPath(() => new OfficeBook(), TemplatePaths.officeBook);
    book.setRegisterOwner('/platform');
    book.setRegisterPrefix('/platform/offices');
    book.setRegisterKind('office-rings');
    return book;
  }
  function bell(): OfficeBell {
    const b = makeStuff(() => new OfficeBell());
    b.setAnswersTo({ office: 'prime-minister' });
    return b;
  }
  function wren(): Person {
    const w = makeStuff(() => new Person());
    w.setName('Wren');
    ContainmentApi.move(w, office);
    return w;
  }
  /** Who holds which seats, as the office registry answers. */
  function seats(byPlayer: Record<string, string[]>): void {
    vi.spyOn(OfficeRegistry.prototype, 'officesOf').mockImplementation(async (id: string) => byPlayer[id] ?? []);
  }
  /** The sign-in's read (`Avatar.enter` → `CompactApi.owedOfficeNotices`), as the body signing in. */
  async function signIn(playerId: string): Promise<string[]> {
    const body = makeStuff(() => new Character());
    body.playerId = playerId;
    const lines = await ExecutionContextApi.runRoot(body, 'test', () => CompactApi.owedOfficeNotices(playerId), {
      acting: { actor: body },
    });
    return lines.map((m) => Mml.flatten(String(m)));
  }

  beforeEach(() => {
    filed.clear();
    vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string) =>
      StuffApi.findByTemplatePath(path) ?? standBook()) as never);
    vi.spyOn(DocumentApi, 'read').mockImplementation((async (path: string) => {
      const data = filed.get(path);
      return data ? { getData: () => data } : null;
    }) as never);
    vi.spyOn(DocumentApi, 'saveToRegister').mockImplementation((async (_reg: unknown, path: string, data: Record<string, unknown>) => {
      filed.set(path, JSON.parse(JSON.stringify(data)) as Record<string, unknown>);
    }) as never);
    makeStuffAtPath(() => new OfficeRegistry(), TemplatePaths.officeRegistry);
    standBook();
  });

  it('⭐ reaches the holder wherever they are, and nobody else', async () => {
    const b = bell();
    const ringer = wren();
    b.struck(ringer);
    await vi.waitFor(() => expect(pm.heard).toContain('Someone rang at your office — Wren, at 14:02.'));
    expect(ringer.heard).toEqual([]);
    expect(filed.size).toBe(0);
  });

  it('⭐⭐ signed out: filed for the SEAT, kept across a restart, told at sign-in once', async () => {
    const b = bell();
    online = [];
    b.struck(wren());
    await vi.waitFor(() => expect(filed.get('/platform/offices/prime-minister')).toBeDefined());
    expect(pm.heard).toEqual([]);

    // A restart: every live object gone, the filed book reloaded.
    StuffApi.clearAll();
    makeStuffAtPath(() => new OfficeRegistry(), TemplatePaths.officeRegistry);
    standBook();
    seats({ pm1: ['prime-minister'] });

    // Somebody who does not hold the seat is owed nothing — and takes nothing.
    expect(await signIn('someone-else')).toEqual([]);
    expect(await signIn('pm1')).toEqual(['Someone rang at your office — Wren, at 14:02.']);
    // Told once.
    expect(await signIn('pm1')).toEqual([]);
  });

  it('a vacant seat has nobody to tell — the ring is heard, not kept', async () => {
    const b = bell();
    holder = null;
    b.struck(wren());
    await new Promise((r) => setImmediate(r));
    await new Promise((r) => setImmediate(r));
    expect(filed.size).toBe(0);
    expect(pm.heard).toEqual([]);
  });

  it('a row must say which office', () => {
    const b = makeStuff(() => new OfficeBell());
    expect(() => b.setAnswersTo({})).toThrow(TypeError);
    expect(() => b.setAnswersTo({ office: 'prime-minister', person: 'x' })).toThrow(TypeError);
  });
});
