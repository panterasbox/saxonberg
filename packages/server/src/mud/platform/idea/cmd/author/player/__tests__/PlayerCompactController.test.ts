/**
 * Choosing the Compact character (front-page-sources D1–D6, D3b) through
 * the two verbs that do it — `player compact` in the game
 * (`PlayerCompactController`) and `play <id> --compact` at character
 * select (`PlayController`) — driven as the dispatcher would: real
 * controller Stuff calling the gated `CompactApi.designateCompactCharacter`,
 * over a real `OfficeRegistry` and an in-memory store. Covers the default,
 * every refusal by its reason, the lock (a handed-off seat; a position held
 * on an open floor vote, and its release when dropped — floor D14), the payload the
 * character-select screen reads, `player show`'s Compact line, and that
 * `play --compact` enters only when the designation stands.
 */

import "../../../../../../../test-bootstrap";
import { withSaveMany } from '../../../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import PlayerCompactController from '../PlayerCompactController';
import PlayerShowController from '../PlayerShowController';
import PlayController from '../../../charactergen/PlayController';
import OfficeRegistry from '../../../../registry/OfficeRegistry';
import Login from '../../../../Login';
import Interactive from '../../../../Interactive';
import Avatar from '../../../../../agent/PrimaryAvatar';
import { CompactApi } from '../../../../../../api/compact';
import { StandingApi } from '../../../../../../api/standing';
import { PlayerApi } from '../../../../../../api/player';
import { MessageApi } from '../../../../../../api/message';
import { StuffApi } from '../../../../../../api/stuff';
import { CommandApi, type CommandContext, type CommandModel } from '../../../../../../api/command';
import { CommandDefinition } from '../../../../../../lib/command/CommandDefinition';
import Place from '../../../../../../lib/stuff/Place';
import { User } from '../../../../../../lib/identity/User';
import { AccountLink } from '../../../../../../lib/identity/AccountLink';
import { OfficeHolder } from '../../../../../../lib/governance/OfficeHolder';
import type { Stuff } from '../../../../../../lib/stuff/Stuff';
import { ExecutionContextApi } from '../../../../../../api/execution-context';
import { PersistenceManager } from '../../../../../../../backend/PersistenceManager';
import {
  makeStuff,
  makeStuffAtPath,
  withRootContext,
} from '../../../../../../lib/security/__tests__/test-setup';
import { TestHarnessApi } from '../../../../../../api/test-harness';
import { installKeptFake } from '../../../../../../lib/document/__tests__/kept-fake';

/** A bill version's vote, where the floor keeps it (paths D8: under the bill). */
const VOTE = '/test/body/bills/1/votes/1';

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
    async (collection: string, id: string) => col(collection).find((d) => d._id === id) ?? null,
  );
  const del = vi.fn(async (collection: string, id: string) => {
    const arr = col(collection);
    const idx = arr.findIndex((d) => d._id === id);
    if (idx >= 0) arr.splice(idx, 1);
  });
  const find = vi.fn(async (collection: string, query: Record<string, unknown>) => {
    const arr = col(collection);
    if (typeof query.playerIds === 'string') {
      return arr.filter(
        (d) => Array.isArray(d.playerIds) && (d.playerIds as string[]).includes(query.playerIds as string),
      );
    }
    const keys = Object.keys(query);
    if (keys.length === 0) return arr.slice();
    return arr.filter((d) => keys.every((k) => d[k] === query[k]));
  });
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(
    withSaveMany({ save, find, findById, delete: del, isConnected: () => true }) as unknown as PersistenceManager,
  );
}

const NAMES: Record<string, string> = { p1: 'Odile Marsh', p2: 'Tamsin Reed', p3: 'Other Person' };

/** A saved account owning `playerIds`. */
async function account(playerIds: string[]): Promise<User> {
  const user = Object.assign(new User(), { playerIds: [...playerIds] });
  await user.save();
  return user;
}

function body(playerId: string, user: User): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  av.setUser(user);
  return av;
}

function loginFor(user: User): Login {
  const interactive = makeStuff(() => new Interactive('sock-1', 'sess-1', user));
  return makeStuff(() => new Login(interactive));
}

function stubCommand(verb: string): CommandDefinition {
  return CommandDefinition.fromYaml(`verbs: [${verb}]\ncontroller: NoopController\ndescription: stub\n`, '<test>');
}

function makeContext(giver: Stuff, verb: string): CommandContext {
  return CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: makeStuff(() => new Place()) as never,
    commandText: verb,
    executionId: 'test',
    commandId: 'test',
    verb,
    command: stubCommand(verb),
  });
}

type Ctor = typeof PlayerCompactController | typeof PlayerShowController | typeof PlayController;

async function runWith(Ctrl: Ctor, verb: string, giver: Stuff, model: CommandModel): Promise<CommandContext> {
  const ctx = makeContext(giver, verb);
  await withRootContext(null, 'compact.test', () => {
    ExecutionContextApi.tagActingAuthor(giver);
    return TestHarnessApi.actAs(giver, () => makeStuff(() => new Ctrl()).execute(model as never, ctx));
  });
  return ctx;
}

/** `player compact`, given by `giver`. */
const playerCompact = (giver: Stuff): Promise<CommandContext> =>
  runWith(PlayerCompactController, 'player', giver, { subcommand: 'compact' } as CommandModel);

/** `player show`, given by `giver`. */
const playerShow = (giver: Stuff): Promise<CommandContext> =>
  runWith(PlayerShowController, 'player', giver, { subcommand: 'show' } as CommandModel);

/** `play <playerId> [--compact]`, given by a `Login`. */
const play = (login: Login, playerId: string, compact = true): Promise<CommandContext> =>
  runWith(PlayController, 'play', login, { playerId, compact } as CommandModel);

function refusedWith(ctx: CommandContext): string | undefined {
  const note = ctx.getNotes().find((n) => n.kind === 'refused') as { reason?: string } | undefined;
  return note?.reason;
}

/** Every payload the controller sent to the giver. */
function payloadsSent(): unknown[] {
  return payloadSpy.mock.calls.map(([p]) => p);
}

/** Every line the controller sent to the giver, as text. */
function textSent(): string {
  return textSpy.mock.calls.map(([m]) => String(m)).join('\n');
}

let payloadSpy: ReturnType<typeof vi.fn>;
let textSpy: ReturnType<typeof vi.fn>;
let entered: ReturnType<typeof vi.fn>;

beforeEach(async () => {
  // No account here has an outside account linked (D31): the ledger's
  // re-answer reads the account's links and finds none.
  vi.spyOn(AccountLink, 'find').mockResolvedValue([]);
  installStore();
  CompactApi._resetOfficeRegistryRefForReload();
  StuffApi.clearAll();
  vi.spyOn(PlayerApi, 'storedNameOf').mockImplementation(async (id: string) => NAMES[id] ?? null);
  // A Compact character is named in full off the record (forums W12).
  vi.spyOn(PlayerApi, 'nameInFullOf').mockImplementation(async (id: string) => NAMES[id] ?? null);
  // The scene builder is the wire; capture what the controller hands it.
  const realScene = MessageApi.scene.bind(MessageApi);
  payloadSpy = vi.fn();
  textSpy = vi.fn();
  vi.spyOn(MessageApi, 'scene').mockImplementation((who) => {
    const scene = realScene(who);
    const realPayload = scene.payload.bind(scene);
    const realToSelf = scene.toSelf.bind(scene);
    scene.payload = (p: Record<string, unknown>) => {
      payloadSpy(p);
      return realPayload(p);
    };
    scene.toSelf = ((m: unknown) => {
      textSpy(m);
      return realToSelf(m as never);
    }) as typeof scene.toSelf;
    return scene;
  });
  // The hand-off itself is Login's (and tested there): here, only whether
  // `play` reached it.
  entered = vi.fn(async () => true);
  vi.spyOn(Login.prototype, 'playCharacter').mockImplementation(entered as never);
  const reg = makeStuffAtPath(() => new OfficeRegistry(), '/platform/idea/registry/OfficeRegistry');
  await reg.onCreate();
});

afterEach(() => {
  vi.restoreAllMocks();
  CompactApi._resetOfficeRegistryRefForReload();
  StuffApi.clearAll();
});

describe('player compact (the Compact character, in the game)', () => {
  it('defaults to the first character', async () => {
    const user = await account(['p1', 'p2']);
    const second = body('p2', user);
    expect(await CompactApi.compactCharacterOf(second)).toEqual({ playerId: 'p1', name: 'Odile Marsh' });
    expect((await CompactApi.compactCharacterOf(second))?.playerId).not.toBe('p2');
  });

  it('makes the character giving it the Compact character, saved, and the payload carries the id', async () => {
    const user = await account(['p1', 'p2']);
    const second = body('p2', user);
    const changed = vi.spyOn(StandingApi, 'accountChanged').mockResolvedValue();
    const ctx = await playerCompact(second);
    expect(refusedWith(ctx)).toBeUndefined();
    expect(user.compactCharacterId()).toBe('p2');
    // The account's capital follows its Compact character (capital-faucet D4).
    expect(changed).toHaveBeenCalledWith(String(user._id));
    expect((await CompactApi.compactCharacterOf(second))?.playerId).toBe('p2');
    expect(payloadsSent()).toContainEqual({ compactPlayerId: 'p2' });
    expect(textSent()).toMatch(/Tamsin Reed is your Compact character now/);
    // Saved to the account's own row.
    const [row] = await User.find<User>({ playerIds: 'p1' });
    expect(row?.compactCharacterId()).toBe('p2');
  });

  it('⭐ a character made while an older body stood in the world can be chosen: that body\'s copy of the account learns it', async () => {
    // The body in the world was signed in when the account had one character.
    const user = await account(['p1', 'p2']);
    const older = Object.assign(new User(), { _id: user._id, playerIds: ['p1'] });
    const first = body('p1', older);
    const login = loginFor(user);
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((id: string) => (id === 'p1' ? first : undefined));
    vi.spyOn(StandingApi, 'accountChanged').mockResolvedValue();
    await play(login, 'p2');
    expect(entered).toHaveBeenCalledTimes(1);
    expect(user.compactCharacterId()).toBe('p2');
    expect(older.compactCharacterId()).toBe('p2');
  });

  it('keeps every live body of the account in agreement (D6)', async () => {
    const user = await account(['p1', 'p2']);
    const first = body('p1', user);
    // A second session's own copy of the same account row.
    const copy = Object.assign(new User(), { _id: user._id, playerIds: ['p1', 'p2'] });
    const second = body('p2', copy);
    vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation((id: string) =>
      id === 'p1' ? first : id === 'p2' ? second : undefined,
    );
    await playerCompact(second);
    expect(user.compactCharacterId()).toBe('p2');
    expect((await CompactApi.compactCharacterOf(first))?.playerId).toBe('p2');
  });

  it('refuses no change', async () => {
    const user = await account(['p1', 'p2']);
    expect(refusedWith(await playerCompact(body('p1', user)))).toBe('compact-unchanged');
  });

  it('refuses a body with no account behind it', async () => {
    const guest = Object.assign(new User(), { anonymous: true, playerIds: [] });
    expect(refusedWith(await playerCompact(body('g1', guest)))).toBe('compact-no-account');
  });

  it('is locked while the Compact character is seated in an appointed office', async () => {
    const user = await account(['p1', 'p2']);
    await CompactApi.assignOfficeForTest('p1', 'archivist');
    const second = body('p2', user);
    let ctx = await playerCompact(second);
    expect(refusedWith(ctx)).toBe('compact-seated');
    expect(user.compactCharacterId()).toBe('p1');

    await CompactApi.vacateOfficeForTest('archivist');
    ctx = await playerCompact(second);
    expect(refusedWith(ctx)).toBeUndefined();
    expect(user.compactCharacterId()).toBe('p2');
  });

  it('is locked while the account holds a position on an open floor vote, and unlocked when it is dropped (floor D14, C-a3)', async () => {
    const user = await account(['p1', 'p2']);
    const second = body('p2', user);
    const voter = `account:${String(user._id)}`;
    // A bill version's vote — kept under its bill (paths D8) — and the account's position on it, as `VoteLogic` stores them.
    installKeptFake().docs.set(VOTE, { kind: 'vote', data: { n: 1, parent: '/test/body/bills/1', open: true, answers: ['support', 'oppose'], secrecy: 'public', counting: 'standing', electorate: 'compact', closedAt: null, totals: null } });
    col('ballots').push({ _id: 'b1', vote: VOTE, voter, subject: '/platform/agent/Avatar/p1', answer: 1, sinceS: 0 });
    expect(refusedWith(await playerCompact(second))).toBe('compact-vote-open');

    // `bill drop` leaves the row answerless (G8): it holds nothing now.
    col('ballots').splice(0, 1, { _id: 'b1', vote: VOTE, voter });
    expect(refusedWith(await playerCompact(second))).toBeUndefined();
  });

  it('a position on a vote that has closed does not lock it', async () => {
    const user = await account(['p1', 'p2']);
    installKeptFake().docs.set(VOTE, { kind: 'vote', data: { n: 1, parent: '/test/body/bills/1', open: false, answers: ['support', 'oppose'], secrecy: 'public', counting: 'standing', closedAt: 5, totals: [1, 0] } });
    col('ballots').push({ _id: 'b1', vote: VOTE, voter: `account:${String(user._id)}`, subject: '/platform/agent/Avatar/p1', answer: 1, sinceS: 0 });
    expect(refusedWith(await playerCompact(body('p2', user)))).toBeUndefined();
  });

  it('the lock is the CURRENT Compact character’s: another character’s seat does not lock it', async () => {
    const user = await account(['p1', 'p2']);
    // A seat held by the account's OTHER character (a row from before the
    // hand-off refusal could seat it) — written directly.
    const row = new OfficeHolder();
    row.path = '/compact/offices/archivist';
    row.holderId = 'p2';
    await row.save();
    expect(refusedWith(await playerCompact(body('p2', user)))).toBeUndefined();
  });

  it("the Prime Minister's seat, an elected seat, does not lock the designation", async () => {
    const user = await account(['p1', 'p2']);
    await CompactApi.assignOfficeForTest('p1', 'prime-minister');
    expect(refusedWith(await playerCompact(body('p2', user)))).toBeUndefined();
    expect(user.compactCharacterId()).toBe('p2');
  });
});

describe('player show (whether this is the Compact character)', () => {
  it('says so on the Compact character, with what it means', async () => {
    const user = await account(['p1', 'p2']);
    await playerShow(body('p1', user));
    expect(textSent()).toMatch(/Compact: +this is your Compact character/);
    expect(textSent()).toMatch(/takes part in the\s+Compact through/);
  });

  it('names the Compact character on any other', async () => {
    const user = await account(['p1', 'p2']);
    await playerShow(body('p2', user));
    expect(textSent()).toMatch(/Compact: +no — Odile Marsh is your Compact character/);
    expect(textSent()).toMatch(/`player compact` makes/);
  });
});

describe('play <id> --compact (the Compact character, at character select)', () => {
  it('designates the character, says so, and enters as it', async () => {
    const user = await account(['p1', 'p2']);
    const ctx = await play(loginFor(user), 'p2');
    expect(refusedWith(ctx)).toBeUndefined();
    expect(user.compactCharacterId()).toBe('p2');
    expect(payloadsSent()).toContainEqual({ compactPlayerId: 'p2' });
    expect(textSent()).toMatch(/Tamsin Reed is your Compact character now/);
    expect(entered).toHaveBeenCalledWith('p2', { watching: null });
  });

  it('enters plainly when the character already is the Compact character', async () => {
    const user = await account(['p1', 'p2']);
    const ctx = await play(loginFor(user), 'p1');
    expect(refusedWith(ctx)).toBeUndefined();
    expect(entered).toHaveBeenCalledWith('p1', { watching: null });
  });

  it('⭐ a refused designation says why and stays at character select', async () => {
    const user = await account(['p1', 'p2']);
    await CompactApi.assignOfficeForTest('p1', 'archivist');
    const ctx = await play(loginFor(user), 'p2');
    expect(refusedWith(ctx)).toBe('compact-seated');
    expect(user.compactCharacterId()).toBe('p1');
    expect(entered).not.toHaveBeenCalled();
  });

  it('refuses a character not on the account, and stays', async () => {
    const user = await account(['p1']);
    await account(['p3']);
    const ctx = await play(loginFor(user), 'p3');
    expect(refusedWith(ctx)).toBe('compact-not-yours');
    expect(entered).not.toHaveBeenCalled();
  });

  it('refuses a session with no account, and stays', async () => {
    const guest = Object.assign(new User(), { anonymous: true, playerIds: [] });
    const ctx = await play(loginFor(guest), 'p1');
    expect(refusedWith(ctx)).toBe('compact-no-account');
    expect(entered).not.toHaveBeenCalled();
  });

  it('without --compact, enters and designates nothing', async () => {
    const user = await account(['p1', 'p2']);
    const ctx = await play(loginFor(user), 'p2', false);
    expect(refusedWith(ctx)).toBeUndefined();
    expect(user.compactCharacterId()).toBe('p1');
    expect(entered).toHaveBeenCalledWith('p2', { watching: null });
  });
});

describe('the views', () => {
  it('player has a compact subcommand, play a --compact option, and there is no compact verb', async () => {
    const verbsOf = (ctor: unknown): string[] =>
      CommandApi.collectContributions(ctor, 'self').flatMap((d) => d.verbs);
    expect(verbsOf(Avatar)).not.toContain('compact');
    expect(verbsOf(Login)).not.toContain('compact');
    expect(verbsOf(Avatar)).toContain('player');
    expect(verbsOf(Login)).toContain('play');
    // The views from the pack on disk, not the in-memory store above.
    vi.restoreAllMocks();
    CommandApi.clearCache();
    const loaded = await CommandApi.preloadAll();
    expect(loaded.failed).toEqual([]);
    expect(CommandApi.getCommand('platform/cmd/governance/compact.yaml')).toBeFalsy();
    const player = CommandApi.getCommand('platform/cmd/author/player.yaml');
    expect(player?.getSubcommand('compact')).toBeTruthy();
    const playView = CommandApi.getCommand('platform/cmd/charactergen/play.yaml');
    expect(JSON.stringify(playView)).toContain('"compact"');
  });
});
