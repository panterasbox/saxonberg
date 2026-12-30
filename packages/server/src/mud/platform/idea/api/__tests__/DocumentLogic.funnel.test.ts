/**
 * The store's one write funnel (naming overhaul A1): a kind nobody declares
 * is refused (never written and wiped at the next reset), a document the
 * kind's `fields:` refuses is refused, and a save goes live through the
 * kind's service — the recipe, archetype, help-concept, blueprint and
 * name-bank edits that never reached their readers before (defect 1).
 */

import '../../../../../test-bootstrap';
import { withSaveMany } from '../../../../lib/persistence/__tests__/pm-fake';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DocumentApi } from '../../../../api/document';
import { TrackedApi } from '../../../../api/tracked';
import { AccessApi } from '../../../../api/access';
import { StuffApi } from '../../../../api/stuff';
import { CultureApi } from '../../../../api/culture';
import { ProvenanceApi } from '../../../../api/provenance';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { PersistenceManager } from '../../../../../backend/PersistenceManager';
import { Idea } from '../../../../lib/stuff/Idea';
import { Stuff } from '../../../../lib/stuff/Stuff';
import { Refusal } from '../../../../lib/errors';
import { StoredDocument } from '../../../../lib/document/StoredDocument';
import { asModule, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import { ModuleApi } from '../../../../api/module';
import { ParcelApi } from '../../../../api/parcel';
import { RegistrarMixin, type Registrar } from '../../../../lib/document/Registrar';

let rows: Record<string, unknown>[];
let actor: Stuff;

function runAs<T>(fn: () => T | Promise<T>): Promise<T> {
  return ExecutionContextApi.runRoot(Stuff, 'test', () => {
    ExecutionContextApi.tagActingAuthor(actor);
    return fn();
  }, { acting: { boundary: 'test' } }) as Promise<T>;
}

async function refusalOf(p: Promise<unknown>): Promise<Refusal> {
  try {
    await p;
  } catch (err) {
    if (err instanceof Refusal) return err;
    throw err;
  }
  throw new Error('expected a refusal');
}

beforeEach(() => {
  rows = [];
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    isConnected: () => true,
    find: vi.fn(async (col: string, q: Record<string, unknown>) =>
      col === 'documents'
        ? rows.filter((d) =>
            Object.entries(q).every(([k, v]) =>
              v !== null && typeof v === 'object' && '$in' in (v as object)
                ? ((v as { $in: unknown[] }).$in).includes(d[k] ?? null)
                : d[k] === v,
            ),
          )
        : [],
    ),
    save: vi.fn(async (_c: string, doc: Record<string, unknown>) => {
      const i = rows.findIndex((r) => r._id === doc._id);
      if (i >= 0) rows[i] = { ...rows[i], ...doc };
      else rows.push({ ...doc, _id: String(rows.length + 1) });
      return String(doc._id ?? rows.length);
    }),
    findById: vi.fn(),
    delete: vi.fn(),
  }) as unknown as PersistenceManager);
  vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
  vi.spyOn(ProvenanceApi, 'recordAuthoring').mockResolvedValue(undefined as never);
  actor = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/ann') as unknown as Stuff;
});
afterEach(() => vi.restoreAllMocks());

describe('the write funnel', () => {
  it('⭐ every write and every delete of a document says its kind, the two transports\' own deletes too (sweep-2 D215)', async () => {
    const said = vi.spyOn(TrackedApi, 'kindWritten').mockImplementation(() => undefined);
    const hash = 'a'.repeat(64);
    rows = [
      { _id: 's', kind: 'stream-token', path: `/platform/stream-tokens/${hash}`, owner: '/platform/stream-tokens', data: {}, keys: {} },
      { _id: 'r', kind: 'readers', path: '/platform/readers/home/ann', owner: '/home/ann', data: { mode: 'private', allow: [] }, keys: {} },
    ];
    expect(await asModule('/platform/idea/api/StreamLogic#StreamLogic', () => DocumentApi.deleteStreamToken(hash))).toBe(true);
    expect(await asModule('/platform/idea/registry/AccessRegistry', () => DocumentApi.deleteReaders('/home/ann'))).toBe(true);
    expect(said.mock.calls.map(([kind]) => kind)).toEqual(['stream-token', 'readers']);
  });

  it('refuses a kind nobody declares', async () => {
    const r = await refusalOf(runAs(() => DocumentApi.save('/home/ann/x', 'sonnet', { lines: [] })));
    expect(r.reason).toBe('document-kind-undeclared');
    expect(rows).toHaveLength(0);
  });

  it("refuses a document its kind's fields refuse", async () => {
    const r = await refusalOf(runAs(() => DocumentApi.save('/home/ann/topics/x', 'topic', {})));
    expect(r.reason).toBe('invalid-document');
    expect(rows).toHaveLength(0);
  });

  it('⭐ a text that points at no language, or at a document its mapping does not read, is refused by name', async () => {
    const save = (data: Record<string, unknown>): Promise<unknown> => runAs(() => DocumentApi.save('/studio/texts/t', 'text', { title: 'T', ...data }));
    rows.push({ _id: 'src', path: '/studio/src', kind: 'text', owner: '', data: { title: 'S', lines: ['a'] } });
    const why = async (data: Record<string, unknown>): Promise<string> => String((await refusalOf(save(data))).facts.why);
    expect(await why({ lines: ['a'], language: '/nope' })).toMatch(/language '\/nope' is no language/);
    expect(await why({ lines: ['a'], language: '/studio/src' })).toMatch(/is no language/);
    const mapping = { parts: 'articles', id: 'id', title: 'title', lines: 'lines', lineId: 'id', lineText: 'text' };
    expect(await why({ presents: { path: '/studio/none', ...mapping } })).toMatch(/presents '\/studio\/none', which is not there to be read/);
    expect(await why({ presents: { path: '/studio/src', ...mapping } })).toMatch(/lists no 'articles'/);
    expect(await why({ presents: { path: '/home/bob/diary', ...mapping } })).toMatch(/not there to be read/);
    expect(rows).toHaveLength(1);
    await save({ presents: { path: '/studio/src', ...mapping, parts: 'chapters' } }).catch(() => undefined);
    rows[0]!.data = { title: 'S', articles: [{ id: 'I', lines: [{ id: 'I.1', text: 'a' }] }] };
    await save({ presents: { path: '/studio/src', ...mapping } });
    expect(rows).toHaveLength(2);
  });

  it('writes the card from the declaration', async () => {
    await runAs(() => DocumentApi.save('/home/ann/concepts/tides', 'help-concept', { title: 'The Tides' }));
    expect(rows[0]).toMatchObject({ kind: 'help-concept', keys: { word: ['tides', 'the tides'] } });
  });

  it("refuses a document its kind's service refuses (an emote with no grammar)", async () => {
    const r = await refusalOf(runAs(() => DocumentApi.save('/home/ann/emotes/wave', 'emote', { searchTerms: [] })));
    expect(r.reason).toBe('invalid-document');
  });
});

describe("an edit goes live through the kind's service (defect 1)", () => {
  it('a name bank is forgotten, so the next suggest reads the edit', async () => {
    const banks = CultureApi.nameBanks();
    const bank = (name: string) => ({ culture: '/home/ann/cultures/x', given: { common: [name] } });
    banks.remember('/home/ann/name-banks/x', banks.parse(bank('Old'), '/home/ann/name-banks/x'));
    await runAs(() => DocumentApi.save('/home/ann/name-banks/x', 'name-bank', bank('New')));
    expect(banks.peek('/home/ann/name-banks/x')).toBeNull();
  });

  for (const [kind, by] of [
    ['recipe', '/platform/idea/catalogue/RecipeCatalogue'],
    ['archetype', '/platform/idea/catalogue/ArchetypeCatalogue'],
    ['help-concept', '/platform/idea/catalogue/HelpCatalogue'],
    ['blueprint', '/platform/idea/catalogue/BlueprintCatalogue'],
  ] as const) {
    it(`a ${kind} save calls its resident catalogue's forget`, async () => {
      const forget = vi.fn(async () => undefined);
      const parse = vi.fn(() => undefined);
      const real = StuffApi.findByTemplatePath;
      vi.spyOn(StuffApi, 'findByTemplatePath').mockImplementation(((p: string) =>
        p === by ? ({ forget, parse } as unknown as Stuff) : real.call(StuffApi, p)) as typeof StuffApi.findByTemplatePath);
      const data = kind === 'help-concept' ? { title: 'T' } : { name: 'n' };
      await runAs(() => DocumentApi.save(`/home/ann/${kind}s/x`, kind, data));
      expect(parse).toHaveBeenCalled();
      expect(forget).toHaveBeenCalledWith([`/home/ann/${kind}s/x`]);
    });
  }
});

describe('a house rule goes live (sanitation R1, risk 2)', () => {
  const RULES = {
    title: 'House Rules of the Test',
    instrument: 'prohibition',
    status: 'draft',
    version: 'v0',
    enactment: { process: 'proprietary', body: 'ann' },
    articles: [{ id: '1', provisions: [{ id: '1.1', text: 'Keep it tidy.', enforcement: 'norm', norm: { upkeep: 'clean' } }] }],
  };

  it("⭐ a law saved outside the Compact's root is forgotten by the one reader of law, so its norms are read again", async () => {
    const { default: LawCatalogue } = await import('../../catalogue/LawCatalogue');
    const laws = StuffApi.singletonSync('/platform/idea/catalogue/LawCatalogue', () => new LawCatalogue());
    const forget = vi.spyOn(laws, 'forget');
    await runAs(() => DocumentApi.save('/test/x/law/house-rules', 'law', RULES));
    expect(forget).toHaveBeenCalledWith(['/test/x/law/house-rules']);
    forget.mockClear();
    await runAs(() => DocumentApi.delete('/test/x/law/house-rules'));
    expect(forget).toHaveBeenCalledWith(['/test/x/law/house-rules']);
  });
});

describe('filed records, ledgers and secret kinds (A2)', () => {
  it('a plain save over a filed kind refuses, naming its transport', async () => {
    const r = await refusalOf(runAs(() => DocumentApi.save('/trade/ranching/herds/h1', 'herd', { name: 'Bess' })));
    expect(r.reason).toBe('document-filed');
    expect(r.facts).toMatchObject({ kind: 'herd', transport: 'register' });
  });

  it("a bore log only grows: an append lands, a rewrite refuses", async () => {
    const register = makeStuffAtPath(() => new (RegistrarMixin(Idea))(), '/trade/drilling/idea/BoreRegistry') as unknown as Stuff & Registrar;
    (register as unknown as { setRegisterPrefix(v: string): void }).setRegisterPrefix('/trade/drilling/bores');
    (register as unknown as { setRegisterOwner(v: string): void }).setRegisterOwner('/trade/drilling');
    (register as unknown as { setRegisterKind(v: string): void }).setRegisterKind('bore');
    const path = '/trade/drilling/bores/b1';
    const call = (lines: unknown[]): Promise<void> =>
      ExecutionContextApi.runRoot(register as unknown as Stuff, 'test', () =>
        DocumentApi.saveToRegister(register, path, { wellhead: 'w', claim: 'c', since: 0, lines }), { acting: { boundary: 'test' } },
      ) as Promise<void>;
    await call([{ depthM: 1 }]);
    await call([{ depthM: 1 }, { depthM: 2 }]);
    expect((rows[0]!.data as { lines: unknown[] }).lines).toHaveLength(2);
    const err = await call([{ depthM: 9 }]).then(() => null, (e: unknown) => e);
    expect((err as Refusal).reason).toBe('ledger-altered');
  });

  it('a secret kind is never listed', async () => {
    const doc = (path: string, kind: string): StoredDocument => {
      const d = new StoredDocument();
      d.path = path;
      d.kind = kind;
      return d;
    };
    rows.push({ _id: 't', path: '/platform/stream-tokens/abc', kind: 'stream-token', owner: '/platform/stream-tokens', data: {} });
    // The subtree scan is a range query the fake store does not serve.
    vi.spyOn(StoredDocument, 'find').mockResolvedValueOnce([
      doc('/platform/stream-tokens/abc', 'stream-token'),
      doc('/platform/stream-tokens/note', 'help-concept'),
    ]);
    const listed = await DocumentApi.list('/platform/stream-tokens');
    expect(listed.map((d) => d.getPath())).toEqual(['/platform/stream-tokens/note']);
    expect((await DocumentApi.read('/platform/stream-tokens/abc'))?.getKind()).toBe('stream-token');
  });

  it('turning `unique` on over two documents sharing a word refuses, naming both', async () => {
    rows.push({ _id: 'f1', path: '/a/forms/brick', kind: 'form', owner: '/a', data: {} });
    rows.push({ _id: 'f2', path: '/b/forms/brick', kind: 'form', owner: '/b', data: {} });
    const r = await refusalOf(
      runAs(() => DocumentApi.save('/platform/kinds/shell/form', 'kind', { title: 'Form', traits: { keyworded: { unique: true } } })),
    );
    expect(r.reason).toBe('kind-in-use');
    expect(String(r.facts.why)).toMatch(/\/a\/forms\/brick.*\/b\/forms\/brick/);
  });

  it("a declaration with filed documents of its kind cannot be removed", async () => {
    rows.push({ _id: 'k', path: '/trade/ranching/kinds/herd', kind: 'kind', owner: '/trade/ranching', data: { traits: {} } });
    rows.push({ _id: 'h', path: '/trade/ranching/herds/h1', kind: 'herd', owner: '/trade/ranching', data: {} });
    const r = await refusalOf(runAs(() => DocumentApi.delete('/trade/ranching/kinds/herd')));
    expect(r.reason).toBe('kind-in-use');
  });
});

describe('every document prints (A3)', () => {
  it('an instrument reads as pages over its real fields, history included', async () => {
    rows.push({
      _id: 'i', path: '/home/ann/papers/c1', kind: 'instrument', owner: '/home/ann',
      data: { face: 'A NOTE of 10 crowns.', history: ['Day 1: issued.', 'Day 2: paid 2.'] },
    });
    // A member's paper reads for the machine (privacy-holes D3: a home is private).
    const pages = await ExecutionContextApi.runRoot(Stuff, 'test', () => DocumentApi.pagesOf('/home/ann/papers/c1'), {
      acting: { system: 'test' },
    });
    expect(pages?.pages[0]).toContain('A NOTE of 10 crowns.');
    expect(pages?.pages[0]).toContain('Day 2: paid 2.');
  });

  it('a register entry prints one line: its title and its date in game time', async () => {
    rows.push({
      _id: 's', path: '/platform/ships/hesper', kind: 'ship', owner: '/platform',
      data: { name: 'Hesper', registeredAtS: 86_400 * 31 + 3600 },
    });
    const pages = await DocumentApi.pagesOf('/platform/ships/hesper');
    expect(pages?.title).toBe('Hesper');
    expect(pages?.pages).toEqual(['Hesper — Fourday, 2 Teliminus 1 01:00']);
  });

  it('a release reads with its masthead; a secret kind never prints', async () => {
    rows.push({
      _id: 'r', path: '/compact/executive/organization/press/releases/r1', kind: 'release', owner: '/compact/the-gazette',
      data: { headline: 'Bridge opens', body: 'At dawn.', publishedAtS: 0 },
    });
    const pages = await DocumentApi.pagesOf('/compact/executive/organization/press/releases/r1');
    expect(pages?.pages[0]).toBe('THE GAZETTE\n\nBridge opens\n\nAt dawn.');
    rows.push({ _id: 't', path: '/platform/stream-tokens/x', kind: 'stream-token', owner: '/platform', data: {} });
    expect(await DocumentApi.pagesOf('/platform/stream-tokens/x')).toBeNull();
  });

  it('a unique word is refused for a second document', async () => {
    const other = new StoredDocument();
    other.path = '/a/emotes/wave';
    other.kind = 'emote';
    // The card read is a `keys.word` query the fake store does not serve.
    const real = StoredDocument.find.bind(StoredDocument);
    vi.spyOn(StoredDocument, 'find').mockImplementation((async (q: Record<string, unknown>) =>
      'keys.word' in q ? [other] : real(q)) as typeof StoredDocument.find);
    const r = await refusalOf(
      runAs(() => DocumentApi.save('/home/ann/emotes/wave', 'emote', { grammar: { template: '$n waves.' } })),
    );
    expect(r.reason).toBe('invalid-document');
    expect(String(r.facts.why)).toMatch(/already names \/a\/emotes\/wave/);
  });
});

describe('one line per path, the keepers outside it (sweep-2 review, turns)', () => {
  const asKeeper = <T>(fn: () => T): T => asModule('/platform/idea/api/GroupLogic#GroupLogic', fn);

  it('⭐ a keeper files and strikes a record at the very path whose turn it holds', { timeout: 3000 }, async () => {
    vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue(null);
    const club = '/home/ann/groups/club';
    await asKeeper(() =>
      DocumentApi.keptTurns('group').run(club, () =>
        DocumentApi.fileKept('group', '/home/ann/groups', { members: ['x'] }, { leaf: 'club' }),
      ),
    );
    expect(rows).toMatchObject([{ path: club, data: { members: ['x'] } }]);
    expect(await asKeeper(() => DocumentApi.keptTurns('group').run(club, () => DocumentApi.deleteKept('group', club)))).toBe(true);
  });

  it("⭐ a planned stop waits for a keeper's turn and for what it files", async () => {
    vi.spyOn(ParcelApi, 'ownerOf').mockResolvedValue(null);
    let go!: () => void;
    const held = new Promise<void>((r) => (go = r));
    const turn = asKeeper(() =>
      DocumentApi.keptTurns('group').run('/home/ann/groups', async () => {
        await held;
        await DocumentApi.fileKept('group', '/home/ann/groups', { members: [] }, { leaf: 'late' });
      }),
    );
    let settled = false;
    const draining = ExecutionContextApi.runRoot(null, 'system:stop', () => DocumentApi.settleWrites(), {
      acting: { system: 'stop' },
    }).then(() => (settled = true));
    await new Promise((r) => setTimeout(r, 10));
    expect(settled).toBe(false);
    go();
    await draining;
    expect(rows.map((r) => r.path)).toEqual(['/home/ann/groups/late']);
    await turn;
  });

  it("⭐ two ships making fast at one quay at once are both on its roll, and one leaving takes only herself off", async () => {
    const QUAY = '/test/quay';
    class FakeShip extends Idea {
      berth: string | null = QUAY;
      constructor(private readonly handle: string) {
        super();
      }
      getBerth(): string | null {
        return this.berth;
      }
      getDurableHandle(): string {
        return this.handle;
      }
      write(): Promise<void> {
        return DocumentApi.saveBerth(this as never, QUAY);
      }
    }
    ModuleApi._stampForTest(FakeShip, '/platform/idea/Ship');
    const [hesper, petrel, tern] = ['hesper', 'petrel', 'tern'].map((h) => makeStuffAtPath(() => new FakeShip(h), `/test/ships/${h}`));
    await runAs(() => Promise.all([hesper!.write(), petrel!.write()]));
    expect((rows[0]!.data as { lying: string[] }).lying.sort()).toEqual(['hesper', 'petrel']);
    hesper!.berth = null;
    await runAs(() => Promise.all([hesper!.write(), tern!.write()]));
    expect((rows[0]!.data as { lying: string[] }).lying.sort()).toEqual(['petrel', 'tern']);
  });

  it('⭐⭐ a save of a law landing as a bill enacts it is refused as stale: the enactment stands', async () => {
    const LAW = '/compact/law/tidy-act';
    const law = (text: string, version: string): Record<string, unknown> => ({
      title: 'Tidy Act',
      instrument: 'act',
      status: 'in-force',
      version,
      enactment: { process: 'enacted', body: 'the Floor' },
      articles: [{ id: '1', provisions: [{ id: '1.1', text }] }],
    });
    const { status: _s, version: _v, enactment: _e, ...body } = law('Keep it tidier.', 'v0');
    rows.push(
      { _id: 'law', path: LAW, kind: 'law', owner: '', data: law('Keep it tidy.', 'v1') },
      { _id: 'body', path: '/compact', kind: 'body', owner: '', data: { name: 'Floor', laws: '/compact/law' } },
      {
        _id: 'bill',
        path: '/compact/bills/1',
        kind: 'bill',
        owner: '',
        data: { target: LAW, versions: [{ version: 1, body }], events: [{ kind: 'enacted', version: 1, atS: 5 }] },
      },
    );
    const read = (await StoredDocument.findByPath(LAW))!.getVersion().toString();
    // The save arrives as the enactment is reading the law.
    let saving: Promise<unknown> | null = null;
    const find = StoredDocument.findByPath.bind(StoredDocument);
    vi.spyOn(StoredDocument, 'findByPath').mockImplementation(async (path: string) => {
      const found = await find(path);
      if (path === LAW && saving === null) {
        saving = runAs(() => DocumentApi.save(LAW, 'law', law('Do as you like.', 'v1'), read)).then(
          () => 'saved',
          () => 'refused',
        );
        await new Promise((r) => setTimeout(r, 10));
      }
      return found;
    });
    const enacted = await asModule('/platform/idea/api/FloorLogic#FloorLogic', () => DocumentApi.enactLaw('/compact/bills/1', 'law'));
    expect(enacted).toBe(LAW);
    expect(await saving).toBe('refused');
    expect(rows.find((r) => r._id === 'law')?.data).toMatchObject({ version: 'v2', articles: [{ provisions: [{ text: 'Keep it tidier.' }] }] });
  });
});
