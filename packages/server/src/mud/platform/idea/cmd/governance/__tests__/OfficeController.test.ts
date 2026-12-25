/**
 * Office{Assign,Vacate,List}Controller — the `office` verb wiring, driven as the dispatcher
 * would: a real controller Stuff whose `execute` calls the gated
 * `CompactApi.assign`/`vacate` (the caller frame is the controller, so the
 * narrow-entry `FromModule(OfficeAssignController)` gate passes), over a real
 * `OfficeRegistry` + in-memory store. Proves the MVC mapping (target →
 * playerId, office key resolution) and the assign/replace/vacate
 * behavior end-to-end, and the Compact's refusals (archive D5): an
 * elected seat, a giver who is not the appointer, the two-hands rule. The
 * Prime Minister giver is seated through the deploy credential (a `User` +
 * a Twitch `AccountLink` matching the env handle).
 */

import "../../../../../../test-bootstrap";
import { withSaveMany } from '../../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import OfficeAssignController from '../OfficeAssignController';
import OfficeVacateController from '../OfficeVacateController';
import OfficeListController from '../OfficeListController';
import OfficeRegistry from '../../../registry/OfficeRegistry';
import Avatar from '../../../../agent/PrimaryAvatar';
import { CompactApi } from '../../../../../api/compact';
import { PlayerApi } from '../../../../../api/player';
import { Mml } from '../../../../../api/mml';
import { StuffApi } from '../../../../../api/stuff';
import {
  CommandApi,
  type CommandContext,
  type CommandModel,
} from '../../../../../api/command';
import type { MqlOneResult } from '../../../../../api/mql';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import Place from '../../../../../lib/stuff/Place';
import { Document } from '../../../../../lib/persistence/Document';
import { ExecutionContextApi } from '../../../../../api/execution-context';
import { PersistenceManager } from '../../../../../../backend/PersistenceManager';
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
  asModule,
} from '../../../../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { EventApi } from '../../../../../api/event';
import { Events } from '../../../../../lib/events';
import EventRegistry from '../../../registry/EventRegistry';
import { Stuff } from '../../../../../lib/stuff/Stuff';

interface Doc extends Record<string, unknown> {
  _id?: string;
}

let store: Map<string, Doc[]>;
let idCounter = 0;

function col(collection: string): Doc[] {
  let arr = store.get(collection);
  if (!arr) {
    arr = [];
    store.set(collection, arr);
  }
  return arr;
}

function installStore(): void {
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
  const findById = vi.fn(
    async (collection: string, id: string) =>
      col(collection).find((d) => d._id === id) ?? null,
  );
  const del = vi.fn(async (collection: string, id: string) => {
    const arr = col(collection);
    const idx = arr.findIndex((d) => d._id === id);
    if (idx >= 0) arr.splice(idx, 1);
  });
  const find = vi.fn(
    async (collection: string, query: Record<string, unknown>) => {
      const arr = col(collection);
      if (typeof query.path === 'string') {
        return arr.filter((d) => d.path === query.path);
      }
      if (typeof query.playerIds === 'string') {
        return arr.filter(
          (d) =>
            Array.isArray(d.playerIds) &&
            (d.playerIds as string[]).includes(query.playerIds as string),
        );
      }
      const keys = Object.keys(query);
      if (keys.length === 0) return arr.slice();
      return arr.filter((d) => keys.every((k) => d[k] === query[k]));
    },
  );
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    save,
    find,
    findById,
    delete: del,
    isConnected: () => true,
  }) as unknown as PersistenceManager);
}

function makeAvatar(playerId: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  return av;
}

let idCounter2 = 0;
function seedDoc(collection: string, doc: Doc): string {
  const id = doc._id ?? `seed-${++idCounter2}`;
  col(collection).push({ ...doc, _id: id });
  return id;
}

const FOUNDER_HANDLE = 'FounderHandle';
const FOUNDER_LOGIN = 'founderhandle';
const FOUNDER_PID = 'founder';

/** Seed the founder: a User owning FOUNDER_PID linked to a matching Twitch. */
function seedFounder(): void {
  const uid = seedDoc('users', { playerIds: [FOUNDER_PID] });
  seedDoc('account_links', {
    userId: uid,
    provider: 'twitch',
    externalId: 't-founder',
    handle: FOUNDER_LOGIN,
    displayName: FOUNDER_HANDLE,
    purposes: ['login', 'broadcast'],
  });
}

function stubCommand(verb: string): CommandDefinition {
  return CommandDefinition.fromYaml(
    `verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`,
    '<test>',
  );
}

function makeContext(giver: Avatar): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: makeStuff(() => new Place()) as never,
    commandText: 'office',
    executionId: 'test',
    commandId: 'test',
    verb: 'office',
    command: stubCommand('office'),
  });
}

async function run(
  giver: Avatar,
  model: CommandModel,
  ctx: CommandContext,
): Promise<void> {
  await withRootContext(null, 'office.test', () => {
    ExecutionContextApi.tagActingAuthor(giver);
    // One controller per subcommand (controller-liquidity W7a): the
    // dispatcher picks the stanza's; bare is `list`'s.
    const Ctrl =
      model.subcommand === 'assign'
        ? OfficeAssignController
        : model.subcommand === 'vacate'
          ? OfficeVacateController
          : OfficeListController;
    return TestHarnessApi.actAs(ctx.commandGiver, () => makeStuff(() => new Ctrl()).execute(
      model as never,
      ctx,
    ));
  });
}

const TWITCH_ENV = 'FOUNDER_TWITCH_HANDLE';

describe('office (assign / vacate / list controllers)', () => {
  let prevTwitch: string | undefined;

  beforeEach(async () => {
    prevTwitch = process.env[TWITCH_ENV];
    process.env[TWITCH_ENV] = FOUNDER_HANDLE;
    installStore();
    // AccountLink.find preloads its token marshallers — no-op resolver.
    Document.setMarshallerResolver(
      () => undefined,
      async () => undefined,
    );
    CompactApi._resetOfficeRegistryRefForReload();
    StuffApi.clearAll();
    seedFounder();
    // Every seated player has an account whose Compact character it is
    // (front-page-sources D10: only that character may be seated).
    seedDoc('users', { playerIds: ['alice'] });
    seedDoc('users', { playerIds: ['bob'] });
    const reg = makeStuffAtPath(
      () => new OfficeRegistry(),
      '/platform/idea/registry/OfficeRegistry',
    );
    await reg.onCreate();
    // The ticker rows are content: word them from their transcript here,
    // and catch every announcement (archive D6).
    const real = CommandApi.wordReason.bind(CommandApi);
    vi.spyOn(CommandApi, 'wordReason').mockImplementation((async (code: string, facts: Record<string, unknown>) => {
      if (code === 'office-ticker-appointed') {
        return { line: Mml.text(`The ${facts.appointer} appointed ${facts.name} as ${facts.office}.`), topic: 'system' };
      }
      if (code === 'office-ticker-vacant') return { line: Mml.text(`The ${facts.office}'s seat is vacant.`), topic: 'system' };
      return real(code, facts as never);
    }) as never);
    announced = [];
    vi.spyOn(EventApi, 'emit').mockImplementation(((name: string, payload: unknown) => {
      if (name === Events.OfficeChanged) announced.push(payload as { office: string; holderPlayerId: string | null; line: string });
    }) as never);
  });

  let announced: Array<{ office: string; holderPlayerId: string | null; line: string }> = [];

  afterEach(() => {
    if (prevTwitch === undefined) delete process.env[TWITCH_ENV];
    else process.env[TWITCH_ENV] = prevTwitch;
    vi.restoreAllMocks();
    CompactApi._resetOfficeRegistryRefForReload();
    StuffApi.clearAll();
  });

  /** The Prime Minister giver (seated by the deploy credential). */
  function founderGiver(): Avatar {
    return makeAvatar(FOUNDER_PID);
  }

  function assign(giver: Avatar, who: Avatar, office: string): Promise<CommandContext> {
    const ctx = makeContext(giver);
    return run(
      giver,
      {
        subcommand: 'assign',
        target: { stuff: who, raw: who.getPlayerId() } as MqlOneResult,
        office,
      } as CommandModel,
      ctx,
    ).then(() => ctx);
  }

  function said(composed: { mock: { calls: unknown[][] } }): string {
    return composed.mock.calls.map(([text]) => String(text)).join('\n');
  }

  it('list names a holder who has signed out by the name on their record, never their id', async () => {
    const roster = await CompactApi.officeRoster();
    vi.spyOn(CompactApi, 'officeRoster').mockResolvedValue({
      ...roster,
      offices: roster.offices.map((row) => ({ ...row, dutiesWith: null, dutiesWithName: null, holderPlayerId: 'gone-player' })),
    });
    const stored = vi.spyOn(PlayerApi, 'storedNameOf').mockResolvedValue('Odile Marsh');
    const composed = vi.spyOn(Mml, 'fromMarkup');
    const giver = founderGiver();
    await run(giver, { subcommand: 'list' } as CommandModel, makeContext(giver));
    expect(stored).toHaveBeenCalledWith('gone-player');
    expect(said(composed)).toContain('Odile Marsh');
    expect(said(composed)).not.toContain('gone-player');
  });

  it('assign seats a player (target → playerId, office resolved) and says so', async () => {
    const composed = vi.spyOn(Mml, 'compose');
    const ctx = await assign(founderGiver(), makeAvatar('alice'), 'archivist');
    const held = await CompactApi.officeHolderOf('archivist');
    expect(held.kind === 'seated' && held.holderPlayerId).toBe('alice');
    expect(ctx.getNotes()).not.toContainEqual(expect.objectContaining({ kind: 'refused' }));
    expect(ctx.getNotes()).not.toContainEqual(expect.objectContaining({ kind: 'controller-rejected' }));
    const line = composed.mock.calls.map(([strings, ...vals]) =>
      (strings as TemplateStringsArray).reduce((acc, str, i) => acc + str + (i < vals.length ? String(vals[i]) : ''), ''),
    ).join('\n');
    expect(line).toContain('is now the Archivist, appointed by the Prime Minister.');
  });

  it('⭐ an appointment and a vacancy each announce one line on the bus (D6); a refusal and a no-change announce none', async () => {
    vi.spyOn(PlayerApi, 'storedNameOf').mockImplementation(async (id: string) => (id === 'alice' ? 'Wren' : null));
    // The holder is named in full off the record (forums W12).
    vi.spyOn(PlayerApi, 'nameInFullOf').mockImplementation(async (id: string) => (id === 'alice' ? 'Wren' : null));
    await assign(founderGiver(), makeAvatar('alice'), 'archivist');
    expect(announced).toEqual([
      expect.objectContaining({ office: '/compact/offices/archivist', holderPlayerId: 'alice', line: 'The Prime Minister appointed Wren as Archivist.' }),
    ]);
    await assign(founderGiver(), makeAvatar('alice'), 'archivist'); // already theirs
    await assign(makeAvatar('bob'), makeAvatar('bob'), 'archivist'); // not the appointer
    await assign(founderGiver(), makeAvatar('alice'), 'speaker-capital-house'); // elected
    expect(announced).toHaveLength(1);
    await run(founderGiver(), { subcommand: 'vacate', office: 'archivist' } as CommandModel, makeContext(founderGiver()));
    expect(announced[1]).toEqual(
      expect.objectContaining({ office: '/compact/offices/archivist', holderPlayerId: null, line: "The Archivist's seat is vacant." }),
    );
    // The harness's seats are silent.
    await CompactApi.assignOfficeForTest('bob', 'minister-of-trade');
    await CompactApi.vacateOfficeForTest('minister-of-trade');
    expect(announced).toHaveLength(2);
  });

  it('⭐ finalize #3: a seat on a body of the realm is announced; one on a body a player declared at home is not', async () => {
    vi.spyOn(PlayerApi, 'storedNameOf').mockResolvedValue('Wren');
    const worded = CommandApi.wordReason as unknown as { getMockImplementation(): ((c: string, f: Record<string, unknown>) => unknown) | undefined };
    const before = worded.getMockImplementation();
    vi.mocked(CommandApi.wordReason).mockImplementation((async (code: string, facts: Record<string, unknown>) =>
      code === 'office-ticker-elected'
        ? { line: Mml.text(`${facts.body} elected ${facts.name} ${facts.seat}.`), topic: 'system' }
        : before?.(code, facts)) as never);
    const floor = <T>(fn: () => Promise<T>): Promise<T> => asModule('/platform/idea/api/FloorLogic#FloorLogic', fn);
    await floor(() => CompactApi.seatElected('/home/9f2c-me/club', 'members', 'alice', 'The Club', 'Chair', 'the Chair'));
    expect(announced).toHaveLength(0);
    await floor(() => CompactApi.seatElected('/guild/moderators', 'members', 'alice', "The Moderators' Guild", 'Guild Master', 'the Guild Master'));
    expect(announced).toEqual([expect.objectContaining({ office: '/guild/moderators:members', holderPlayerId: 'alice' })]);
  });

  it("the bus admits CompactLogic's announcement (its emit policy), and nobody else's", async () => {
    vi.mocked(EventApi.emit).mockRestore();
    const reg = await StuffApi.create(() => {
      const r = new EventRegistry();
      Stuff._stampTemplatePath(r, '/platform/idea/registry/EventRegistry');
      return r;
    });
    StuffApi.unregister(reg);
    StuffApi.register(reg);
    EventApi._setRegistryForTesting(reg);
    const heard: unknown[] = [];
    const sub = EventApi.on(Events.OfficeChanged, (p: unknown) => {
      heard.push(p);
    });
    try {
      await assign(founderGiver(), makeAvatar('alice'), 'archivist');
      expect(heard).toHaveLength(1);
      expect(() => EventApi.emit(Events.OfficeChanged, { office: 'x', holderPlayerId: null, line: 'forged', at: 0 })).toThrow();
    } finally {
      sub.unsubscribe();
      EventApi._setRegistryForTesting(null);
    }
  });

  it('a second assign replaces the prior holder', async () => {
    await assign(founderGiver(), makeAvatar('alice'), 'archivist');
    await assign(founderGiver(), makeAvatar('bob'), 'archivist');
    const held = await CompactApi.officeHolderOf('archivist');
    expect(held.kind === 'seated' && held.holderPlayerId).toBe('bob');
    expect(await CompactApi.holdsOffice(makeAvatar('alice'), 'archivist')).toBe(false);
  });

  it('vacate empties the seat; its duties return to the Prime Minister', async () => {
    await assign(founderGiver(), makeAvatar('alice'), 'archivist');
    const composed = vi.spyOn(Mml, 'compose');
    const ctx = makeContext(founderGiver());
    await run(founderGiver(), { subcommand: 'vacate', office: 'archivist' } as CommandModel, ctx);
    expect(await CompactApi.officeHolderOf('archivist')).toEqual({
      kind: 'vacant',
      office: '/compact/offices/archivist',
      dutiesWith: '/compact/offices/prime-minister',
    });
    expect(ctx.getNotes()).not.toContainEqual(expect.objectContaining({ kind: 'refused' }));
    const line = composed.mock.calls.map(([strings, ...vals]) =>
      (strings as TemplateStringsArray).reduce((acc, str, i) => acc + str + (i < vals.length ? String(vals[i]) : ''), ''),
    ).join('\n');
    expect(line).toContain("The Archivist's seat is vacant; its duties return to the Prime Minister.");
  });

  it('vacating a vacant seat is refused: office-already-vacant', async () => {
    const ctx = makeContext(founderGiver());
    await run(founderGiver(), { subcommand: 'vacate', office: 'archivist' } as CommandModel, ctx);
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'office-already-vacant' }),
    );
  });

  it('anyone but the Prime Minister is refused: office-not-appointer', async () => {
    const ctx = await assign(makeAvatar('bob'), makeAvatar('alice'), 'archivist');
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'office-not-appointer' }),
    );
    expect((await CompactApi.officeHolderOf('archivist')).kind).toBe('vacant');
    const vctx = makeContext(makeAvatar('bob'));
    await run(makeAvatar('bob'), { subcommand: 'vacate', office: 'archivist' } as CommandModel, vctx);
    expect(vctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'office-not-appointer' }),
    );
  });

  it('an elected seat is refused: office-elected, for assign and vacate', async () => {
    const ctx = await assign(founderGiver(), makeAvatar('alice'), 'speaker-capital-house');
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'office-elected' }),
    );
    const pm = await assign(founderGiver(), makeAvatar('alice'), 'prime-minister');
    expect(pm.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'office-elected' }),
    );
    const vctx = makeContext(founderGiver());
    await run(founderGiver(), { subcommand: 'vacate', office: 'prime-minister' } as CommandModel, vctx);
    expect(vctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'office-elected' }),
    );
    expect((await CompactApi.officeHolderOf('speaker-capital-house')).kind).toBe('vacant');
  });

  it('the Prime Minister may not seat themself as the Archivist: office-two-hands', async () => {
    const ctx = await assign(founderGiver(), founderGiver(), 'archivist');
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'office-two-hands' }),
    );
    // Another executive seat is fine.
    const ok = await assign(founderGiver(), founderGiver(), 'minister-of-trade');
    expect(ok.getNotes()).not.toContainEqual(expect.objectContaining({ kind: 'refused' }));
  });

  it('a seated Archivist cannot appoint (only the PM seats executive seats)', async () => {
    await assign(founderGiver(), makeAvatar('alice'), 'archivist');
    const ctx = await assign(makeAvatar('alice'), makeAvatar('bob'), 'minister-of-trade');
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'office-not-appointer' }),
    );
  });

  it('assign to an unknown office is rejected with the right reason', async () => {
    const ctx = await assign(founderGiver(), makeAvatar('alice'), 'grand-vizier');
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'no-such-name' }),
    );
  });

  it('assign with no resolved target notes no-target', async () => {
    const giver = founderGiver();
    const ctx = makeContext(giver);
    await run(giver, { subcommand: 'assign', office: 'archivist' } as CommandModel, ctx);
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'controller-rejected', reason: 'no-target' }),
    );
  });

  it('a public list works for anyone', async () => {
    const nonPm = makeAvatar('rando');
    const ctx = makeContext(nonPm);
    await run(nonPm, { subcommand: 'list' } as CommandModel, ctx);
    expect(ctx.getNotes()).not.toContainEqual(expect.objectContaining({ kind: 'controller-rejected' }));
  });

  it("assign refuses a character that is not its account's Compact character, and seats the one that is", async () => {
    seedDoc('users', { playerIds: ['carol', 'carol-alt'] });
    // The rule is the Compact's declaration at /compact (paths D10, the `polity` document).
    seedDoc('documents', { path: '/compact', kind: 'polity', data: { name: 'Compact', holders: 'compact-character', cites: 'offices-act/2.2' }, keys: {} });
    let ctx = await assign(founderGiver(), makeAvatar('carol-alt'), 'archivist');
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'office-needs-compact-character' }),
    );
    expect((await CompactApi.officeHolderOf('archivist')).kind).toBe('vacant');
    ctx = await assign(founderGiver(), makeAvatar('carol'), 'archivist');
    const held = await CompactApi.officeHolderOf('archivist');
    expect(held.kind === 'seated' && held.holderPlayerId).toBe('carol');
  });

  it('⭐ finalize #8: a polity saved below /compact does not loosen the Compact\'s rule', async () => {
    seedDoc('users', { playerIds: ['carol', 'carol-alt'] });
    seedDoc('documents', { path: '/compact', kind: 'polity', data: { name: 'Compact', holders: 'compact-character', cites: 'offices-act/2.2' }, keys: {} });
    // Whoever holds a pen under /compact declares `any` right over the offices.
    seedDoc('documents', { path: '/compact/offices', kind: 'polity', data: { name: 'Loose', holders: 'any', cites: 'none' }, keys: {} });
    const ctx = await assign(founderGiver(), makeAvatar('carol-alt'), 'archivist');
    expect(ctx.getNotes()).toContainEqual(
      expect.objectContaining({ kind: 'refused', reason: 'office-needs-compact-character' }),
    );
    expect((await CompactApi.officeHolderOf('archivist')).kind).toBe('vacant');
  });

  it('list: the PM by character, vacant executive seats with duties, vacant Speakers; never a credential or a founder', async () => {
    vi.spyOn(PlayerApi, 'storedNameOf').mockImplementation(async (id: string) =>
      id === FOUNDER_PID ? 'Odile Marsh' : null,
    );
    const composed = vi.spyOn(Mml, 'fromMarkup');
    const giver = makeAvatar('rando');
    await run(giver, { subcommand: 'list' } as CommandModel, makeContext(giver));
    const text = said(composed);
    expect(text).toContain('  Prime Minister [executive/constituted] — Odile Marsh');
    expect(text).toContain('  Speaker of the Capital House [legislative/constituted] — vacant\n');
    expect(text).toContain('  Archivist [executive/statute] — vacant · duties with the Prime Minister');
    expect(text).toContain('  Governor of the Central Bank [executive/established] — vacant · duties with the Prime Minister');
    expect(text.toLowerCase()).not.toContain('founder');
    expect(text).not.toContain('by default');
    expect(text).not.toContain(FOUNDER_HANDLE);
  });
});
