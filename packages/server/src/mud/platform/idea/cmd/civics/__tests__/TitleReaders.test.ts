/**
 * `title readers` (privacy-holes W2): the view binds the command sheet's
 * forms over the shipped `title.yaml` (a path, then the setting word; the
 * three options; no path at all), and every form answers the requirements'
 * transcript line, worded by its `readers-*` row, over the real readers
 * model (`AccessRegistry` + `AccessLogic`) and an in-memory store.
 */

import '../../../../../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import TitleReadersController from '../TitleReadersController';
import AccessRegistry from '../../../AccessRegistry';
import GroupRegistry from '../../../GroupRegistry';
import Avatar from '../../../../agent/PrimaryAvatar';
import { AccessApi } from '../../../../../api/access';
import { ParcelApi } from '../../../../../api/parcel';
import { GroupApi } from '../../../../../api/group';
import { StuffApi } from '../../../../../api/stuff';
import { MixinApi } from '../../../../../api/mixin';
import { PlayerApi } from '../../../../../api/player';
import { MessageApi } from '../../../../../api/message';
import { CommandApi } from '../../../../../api/command';
import { CommandLineApi } from '../../../../../api/command-line';
import { TestHarnessApi } from '../../../../../api/test-harness';
import { CommandDefinition } from '../../../../../lib/command/CommandDefinition';
import { Group } from '../../../../../lib/social/Group';
import type { ParcelOwner } from '../../../../../lib/parcel/ParcelRecord';
import ReasonCatalogue from '../../../ReasonCatalogue';
import { Mml } from '../../../../../api/mml';
import { parse as parseYaml } from 'yaml';
import type { Stuff } from '../../../../../lib/stuff/Stuff';
import type Place from '../../../../../lib/stuff/Place';
import type { CommandGiver } from '../../../../../lib/command/CommandGiver';
import { makeStuff, makeStuffAtPath, seedKernelContentStore } from '../../../../../lib/security/__tests__/test-setup';

const view = CommandDefinition.fromYaml(
  readFileSync(
    fileURLToPath(
      new URL('../../../../../../../../content/platform/content/platform/cmd/civics/title.yaml', import.meta.url),
    ),
    'utf8',
  ),
  'title.yaml',
);

function assemble(text: string): ReturnType<typeof CommandApi.assemble> {
  const parsed = CommandLineApi.parsePipeline(text).commands[0]!;
  return CommandApi.assemble(parsed, view, {
    commandGiver: {} as Stuff & CommandGiver,
    location: {} as Place,
  });
}

function bind(text: string): Record<string, unknown> {
  const r = assemble(text);
  if (!('model' in r)) throw new Error(`bind failed: ${JSON.stringify(r)}`);
  return r.model as Record<string, unknown>;
}

describe('the view binds the sheet', () => {
  it('a path alone', () => {
    const m = bind('title readers /home/9f2c-me');
    expect(m.subcommand).toBe('readers');
    expect(m.path).toBe('/home/9f2c-me');
    expect(m.setting).toBeUndefined();
  });

  it('⭐ a path followed by the setting word — the path is not greedy', () => {
    const m = bind('title readers /home/9f2c-me/journal public');
    expect(m.path).toBe('/home/9f2c-me/journal');
    expect(m.setting).toBe('public');
    expect(bind('title readers /test/general-store/papers PRIVATE').setting).toBe('private');
  });

  it('the three options', () => {
    expect(bind('title readers /x/papers --allow Wren')).toMatchObject({ path: '/x/papers', allow: 'Wren' });
    expect(bind('title readers /x/papers --deny Wren')).toMatchObject({ path: '/x/papers', deny: 'Wren' });
    expect(bind('title readers /x/papers --inherit')).toMatchObject({ path: '/x/papers', inherit: true });
  });

  it('a word that is no setting is refused by the view, naming the set', () => {
    const r = assemble('title readers /x/papers secret');
    expect('model' in r).toBe(false);
    expect(JSON.stringify(r)).toMatch(/private, public/);
  });

  it('⭐ no path at all is answered out loud, never silently', () => {
    const r = assemble('title readers');
    expect('model' in r).toBe(false);
    // The binder's shape error, which the giver tells as "That doesn't match
    // any known command shape: <the verb's usage>." — a visible answer.
    expect(r).toMatchObject({ error: 'shape', missing: 'path' });
  });
});

/* ───────────────────────── the transcript ───────────────────────── */

let said: string[];
let me: Avatar;
let wren: Avatar;
let pat: Avatar;
let olga: Avatar;

function makeAvatar(playerId: string, name: string): Avatar {
  const av = makeStuffAtPath(() => new Avatar(), `/platform/agent/Avatar/${playerId}`);
  av.setPlayerId(playerId);
  av.setName(name);
  PlayerApi.registerAvatar(av);
  return av;
}

/** ⭐ A shipped reason row, worded as the game words it — so the test asserts the transcript's words. */
function wordRow(code: string, facts: Readonly<Record<string, unknown>>): { line: Mml; topic: string } | null {
  const file = fileURLToPath(
    new URL(`../../../../../../../../content/platform/content/reasons/${code}.yaml`, import.meta.url),
  );
  const data = parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>;
  const row = makeStuff(() => new ReasonCatalogue()).parse(data, `/platform/reasons/${code}`);
  expect(row.mismatch(facts)).toBeNull();
  return { line: row.say(facts), topic: row.getTopic() };
}

function capture(): void {
  said = [];
  const chain = {
    topic: () => chain,
    toSelf: (m: unknown) => (said.push(Mml.flatten(String(m)).trim()), chain),
    toPeers: () => chain,
    send: () => undefined,
  };
  vi.spyOn(MessageApi, 'scene').mockReturnValue(chain as never);
}

async function title(giver: Avatar, text: string): Promise<string> {
  const model = bind(text);
  const ctx = CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: null,
    commandText: text,
    executionId: 'x',
    commandId: 'x',
    verb: 'title',
    command: view,
  });
  said = [];
  await TestHarnessApi.actAs(giver, () => makeStuff(() => new TitleReadersController()).execute(model as never, ctx));
  const refused = ctx.getNotes().find((n) => n.kind === 'refused') as { reason?: string; facts?: Record<string, unknown> } | undefined;
  if (refused) {
    const worded = wordRow(refused.reason!, refused.facts ?? {});
    return Mml.flatten(String(worded?.line ?? refused.reason)).trim();
  }
  return said.join('\n');
}

beforeEach(async () => {
  StuffApi.clearAll();
  PlayerApi.clearAll();
  AccessApi._resetRegistryRefForReload();
  seedKernelContentStore();
  const groups = makeStuffAtPath(() => new GroupRegistry(), '/platform/idea/GroupRegistry');
  await groups.onCreate();
  const reg = makeStuffAtPath(() => new AccessRegistry(), '/platform/idea/AccessRegistry');
  await reg.onCreate();
  me = makeAvatar('9f2c-me', 'Ana');
  wren = makeAvatar('wren', 'Wren');
  pat = makeAvatar('pat', 'Pat');
  olga = makeAvatar('olga', 'Olga');
  capture();
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => wordRow(code, facts));

  // The store's branch is the general store's; the guild's records the Lantern Guild's.
  const org = {
    getName: () => 'the general store',
    getPresentation: () => 'the general store',
    hasProprietor: async (a: Stuff) => a === pat,
    opensBooksTo: async (a: Stuff) => a === pat,
  };
  vi.spyOn(ParcelApi, 'ownerOf').mockImplementation(async (path: string): Promise<ParcelOwner | null> =>
    path.startsWith('/test/general-store')
      ? { kind: 'organization', templatePath: '/test/general-store/business' }
      : path.startsWith('/guilds/lantern')
        ? { kind: 'group', name: 'lantern' }
        : null,
  );
  const singleton = StuffApi.singleton.bind(StuffApi);
  vi.spyOn(StuffApi, 'singleton').mockImplementation((async (path: string) =>
    path === '/test/general-store/business' ? org : singleton(path)) as never);
  const isOrganization = MixinApi.isOrganization.bind(MixinApi);
  vi.spyOn(MixinApi, 'isOrganization').mockImplementation(((s: unknown) => s === org || isOrganization(s as never)) as never);
  vi.spyOn(ParcelApi, 'resolveOwnerRef').mockImplementation(async (o) =>
    o.kind === 'group' && o.name === 'lantern' ? 'managed:lantern' : null,
  );
  vi.spyOn(GroupApi, 'roleOf').mockImplementation(async (id: string) => (id === olga.getIdentityPath() ? 'owner' : null));
  vi.spyOn(Group, 'findById').mockImplementation((async (id: string) =>
    id === 'lantern' ? ({ name: 'Lantern Guild' } as Group) : null) as never);
});

afterEach(() => {
  vi.restoreAllMocks();
  AccessApi._resetRegistryRefForReload();
  PlayerApi.clearAll();
  StuffApi.clearAll();
});

describe("the transcript — setting readers on your own branch", () => {
  it('the default for a home, a folder opened, and back', async () => {
    expect(await title(me, 'title readers /home/9f2c-me')).toBe(
      'Readers of /home/9f2c-me: private — you (the default for a home).',
    );
    expect(await title(me, 'title readers /home/9f2c-me/journal public')).toBe(
      '/home/9f2c-me/journal and everything in it can now be read by anyone.',
    );
    expect(await title(me, 'title readers /home/9f2c-me/journal --allow Wren')).toBe(
      '/home/9f2c-me/journal is public, so anyone can already read it.',
    );
    expect(await title(me, 'title readers /home/9f2c-me/journal --inherit')).toBe(
      '/home/9f2c-me/journal now follows /home/9f2c-me: private.',
    );
    // a private path: the name is looked for
    expect(await title(me, 'title readers /home/9f2c-me/journal --allow Nobodyhere')).toBe(
      'There is no person or group called Nobodyhere here.',
    );
    expect(await title(me, 'title readers /home/9f2c-me private')).toBe(
      '/home/9f2c-me and everything in it can now be read only by you.',
    );
  });
});

describe('the transcript — a proprietor closing their books, and letting one outsider in', () => {
  const papers = '/test/general-store/papers';

  it('public by default; private; --allow Wren; shown; --deny Wren', async () => {
    expect(await title(pat, `title readers ${papers}`)).toBe(`Readers of ${papers}: public (the default).`);
    expect(await title(pat, `title readers ${papers} private`)).toBe(
      `${papers} and everything in it can now be read only by the general store's proprietor and staff.`,
    );
    expect(await title(pat, `title readers ${papers} --allow Wren`)).toBe(`Wren can now read ${papers}.`);
    expect(await title(pat, `title readers ${papers}`)).toBe(
      `Readers of ${papers}: private — the general store's proprietor and staff, and Wren.`,
    );
    expect(await title(pat, `title readers ${papers} --deny Wren`)).toBe(`Wren can no longer read ${papers}.`);
  });

  it('someone who holds no title there', async () => {
    expect(await title(wren, `title readers ${papers} public`)).toBe(`You hold no title over ${papers}.`);
  });

  it('⭐ anyone may ask who reads it — the asker is told the holder', async () => {
    await title(pat, `title readers ${papers} private`);
    expect(await title(wren, `title readers ${papers}`)).toBe(
      `Readers of ${papers}: private — the general store's proprietor and staff.`,
    );
  });

  it('an inherited setting names the folder it follows', async () => {
    await title(pat, `title readers ${papers} private`);
    expect(await title(pat, `title readers ${papers}/receipts`)).toBe(
      `Readers of ${papers}/receipts: private — the general store's proprietor and staff (following ${papers}).`,
    );
  });
});

describe("the transcript — a group's branch", () => {
  it("closed to the Lantern Guild's members", async () => {
    expect(await title(olga, 'title readers /guilds/lantern/records private')).toBe(
      "/guilds/lantern/records and everything in it can now be read only by the Lantern Guild's members.",
    );
  });
});

describe('the forms the transcript does not show', () => {
  const papers = '/test/general-store/papers';

  it('⭐ a relative path resolves against the content cwd, as `ls` and `cat` resolve it (D40)', async () => {
    me.setCwd('content', '/home/9f2c-me');
    expect(await title(me, 'title readers journal public')).toBe(
      '/home/9f2c-me/journal and everything in it can now be read by anyone.',
    );
    expect(await title(me, 'title readers journal/../journal')).toBe('Readers of /home/9f2c-me/journal: public.');
  });

  it('--inherit beside a setting clears the folder, then files the setting over what it follows (D42)', async () => {
    await title(pat, `title readers ${papers} private`);
    await title(pat, `title readers ${papers}/receipts --allow Wren`);
    expect(await title(pat, `title readers ${papers}/receipts --inherit public`)).toBe(
      `${papers}/receipts now follows ${papers}: private.\n` +
        `${papers}/receipts and everything in it can now be read by anyone.`,
    );
  });

  it('--deny takes off a reader who has signed out, by their last recorded name', async () => {
    await title(pat, `title readers ${papers} private`);
    await title(pat, `title readers ${papers} --allow Wren`);
    PlayerApi.unregisterAvatar(wren);
    vi.spyOn(PlayerApi, 'storedNameOf').mockImplementation(async (id: string) => (id === 'wren' ? 'Wren' : null));
    expect(await title(pat, `title readers ${papers}`)).toBe(
      `Readers of ${papers}: private — the general store's proprietor and staff, and Wren.`,
    );
    expect(await title(pat, `title readers ${papers} --deny wren`)).toBe(`Wren can no longer read ${papers}.`);
  });

  it('closing a folder that already lets someone in names them too (D44)', async () => {
    await title(pat, `title readers ${papers} private`);
    await title(pat, `title readers ${papers} --allow Wren`);
    expect(await title(pat, `title readers ${papers}/receipts private`)).toBe(
      `${papers}/receipts and everything in it can now be read only by the general store's proprietor and staff, and Wren.`,
    );
  });
});

describe('a home asked about by someone else', () => {
  it('says "its member" — never "you", and never the name the key belongs to (D97)', async () => {
    expect(await title(wren, 'title readers /home/9f2c-me')).toBe(
      'Readers of /home/9f2c-me: private — its member (the default for a home).',
    );
  });
});

describe("the help's examples name a path where they work", () => {
  it("⭐ the store's papers sit under the business's OWN path, so its people hold them (D103)", () => {
    const view = parseYaml(
      readFileSync(
        fileURLToPath(new URL('../../../../../../../../content/platform/content/platform/cmd/civics/title.yaml', import.meta.url)),
        'utf8',
      ),
    ) as { subcommands: { readers: { examples: Array<{ cmd: string }> } } };
    const business = parseYaml(
      readFileSync(
        fileURLToPath(
          new URL('../../../../../../../../content/terminus/content/world/terminus/general-store/business.yaml', import.meta.url),
        ),
        'utf8',
      ),
    ) as { class: string };
    // The holder of a path is the nearest ancestor that is an organization's
    // own row (AccessLogic.holderAt) — the store's room is the town's title.
    expect(business.class).toBe('/platform/idea/Business');
    const paths = view.subcommands.readers.examples.map((e) => e.cmd.split(' ')[2]);
    expect(paths.length).toBeGreaterThan(0);
    for (const path of paths) expect(path).toMatch(/^\/world\/terminus\/general-store\/business\//);
  });
});
