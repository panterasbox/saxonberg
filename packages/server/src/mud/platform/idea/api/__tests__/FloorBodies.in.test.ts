/**
 * ⭐⭐ Bodies W11 — `--in` and the naming rule, white-box over the raw logic
 * (`ProxyApi.RAW_TARGET`, the sanctioned seam), on the fixture body (D161:
 * the Testbed Assembly — private, one house of heads, no executive):
 *
 * - D122 — a body is named by its path, or by a trailing part of it
 *   (`GrammarApi.pathAmong`); nothing named answers `floor-no-such-body`,
 *   a part two bodies' paths end with `floor-body-ambiguous`, the paths
 *   sorted; no word is the default body;
 * - D138 — the election acts read the house word off the positionals only
 *   for a body of several houses: a body of one takes the statement and the
 *   names as they come, and a missing house in a body of several is the
 *   line not fitting the view (the binder's own answer);
 * - the owner's rulings of 2026-12-12: `bill sign` / `bill veto` in a body
 *   with no executive, `election attest` in one with no attester — each its
 *   row; R2 — `chamber --in` for somebody off the body's readers answers
 *   each house's count and its seat's holder, nothing else; `bill file
 *   --in` naming another body than its draft's is refused (D196).
 */

import '../../../../../test-bootstrap';
import { describe, it, expect, vi, afterEach } from 'vitest';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import { FloorLogic } from '../FloorLogic';
import BodyCatalogue from '../../catalogue/BodyCatalogue';
import { StuffApi } from '../../../../api/stuff';
import { ProxyApi } from '../../../../api/proxy';
import { AccessApi } from '../../../../api/access';
import { DocumentApi } from '../../../../api/document';
import { ExecutionContextApi } from '../../../../api/execution-context';
import { PlayerApi } from '../../../../api/player';
import { SubjectApi } from '../../../../api/subject';
import { Refusal } from '../../../../lib/errors';
import { Body } from '../../../../lib/governance/Body';
import { CompactApi } from '../../../../api/compact';
import { Mml } from '../../../../api/mml';
import ReasonCatalogue from '../../catalogue/ReasonCatalogue';
import { makeStuff, makeStuffAtPath } from '../../../../lib/security/__tests__/test-setup';
import type { StoredDocument } from '../../../../lib/document/StoredDocument';

const FIXTURE_FILE = fileURLToPath(new URL('../../../../../../../content/test-fixtures/elsewhere/world/documents/testbed/assembly.body.yaml', import.meta.url));
const COMPACT_FILE = fileURLToPath(new URL('../../../../../../../content/platform/elsewhere/compact/documents/legislature.body.yaml', import.meta.url));
const WREN = '/platform/agent/Avatar/wren-1';

const parser = (): BodyCatalogue => makeStuff(() => new BodyCatalogue());

const REASONS = fileURLToPath(new URL('../../../../../../../content/platform/content/reasons/floor/', import.meta.url));

/** A floor row, worded with `facts` as the reasons catalogue words it (the golden census's own reading). */
function say(rel: string, facts: Record<string, unknown>): string {
  const row = makeStuff(() => new ReasonCatalogue()).parse(
    parseYaml(readFileSync(`${REASONS}${rel}.yaml`, 'utf8')) as Record<string, unknown>,
    `/platform/reasons/floor/${rel}`,
  );
  expect(row.mismatch(facts)).toBeNull();
  return Mml.flatten(row.say(facts).toString());
}

/** A shipped body file, parsed as the installer parses it — optionally with some of its keys taken away. */
function parsed(file: string, without: readonly string[] = []): Body {
  const { path, ...data } = parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>;
  for (const k of without) delete data[k];
  return parser().parse(data, String(path));
}

/** The raw logic, each method run in a frame rooted at its own proxy (as the facade's forwarding call runs it). */
function logic(): FloorLogic {
  StuffApi.clearAll();
  const proxy = makeStuffAtPath(() => new FloorLogic(), '/platform/idea/api/floor');
  const raw = (proxy as never as Record<symbol, FloorLogic>)[ProxyApi.RAW_TARGET]!;
  return new Proxy(raw, {
    get(target, key) {
      const value = Reflect.get(target, key, target) as unknown;
      if (typeof value !== 'function') return value;
      return (...args: unknown[]) =>
        ExecutionContextApi.runRoot(proxy, 'test', () => (value as (...a: unknown[]) => unknown).apply(target, args), {
          acting: { system: 'test' },
        });
    },
  });
}

const proto = FloorLogic.prototype as unknown as Record<string, unknown>;

/** The logic rigged around `body`: the actor a member or not, a reader of its path or not; the books empty. */
function rig(body: Body, opts: { member: boolean; reader: boolean }): FloorLogic {
  vi.spyOn(proto as never, 'member' as never).mockImplementation((() => ({
    body: { getIdentityPath: () => WREN, getPlayerId: () => 'wren-1' },
    subject: WREN,
    homeKey: 'wren-1',
    compact: true,
    playerIds: ['wren-1'],
    accountKey: 'account:wren',
  })) as never);
  vi.spyOn(proto as never, 'body' as never).mockImplementation((async () => body) as never);
  vi.spyOn(proto as never, 'reconcile' as never).mockImplementation((async () => {}) as never);
  vi.spyOn(proto as never, 'allBills' as never).mockImplementation((async () => []) as never);
  vi.spyOn(proto as never, 'openBills' as never).mockImplementation((async () => []) as never);
  vi.spyOn(proto as never, 'seatRecord' as never).mockImplementation((async () => undefined) as never);
  vi.spyOn(SubjectApi, 'subjectAt').mockResolvedValue(null);
  const roll = opts.member ? [{ accountKey: 'account:wren', subject: WREN, scalar: 1 }] : [];
  vi.spyOn(proto as never, 'rollFor' as never).mockImplementation((async () => roll) as never);
  vi.spyOn(proto as never, 'numberSetting' as never).mockImplementation((() => 1) as never);
  vi.spyOn(AccessApi, 'mayRead').mockResolvedValue(opts.reader);
  return logic();
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('D122 — naming a body: its path, or a trailing part of it', () => {
  const BODIES = ['/compact/legislature', '/guild/moderators', '/test/testbed/assembly', '/test/elsewhere/assembly'];

  /** The store as `body()` reads it: a `body` document at each of BODIES, found by its leaf. */
  function store(): { ensured: string[] } {
    const doc = (path: string) => ({ getPath: () => path, getKind: () => 'body' }) as unknown as StoredDocument;
    vi.spyOn(DocumentApi, 'read').mockImplementation(async (path: string) => (BODIES.includes(path) ? doc(path) : null));
    vi.spyOn(DocumentApi, 'findByKey').mockImplementation(async (_kind: string, _key: string, q: { eq?: unknown } = {}) =>
      BODIES.filter((p) => p.split('/').pop() === q.eq).map(doc),
    );
    const ensured: string[] = [];
    vi.spyOn(StuffApi, 'singleton').mockResolvedValue({
      ensure: async (path: string) => {
        ensured.push(path);
        return { getPath: () => path } as unknown as Body;
      },
    } as never);
    vi.spyOn(proto as never, 'bindTitle' as never).mockImplementation((async () => {}) as never);
    vi.spyOn(proto as never, 'bindMethods' as never).mockImplementation((async () => {}) as never);
    return { ensured };
  }

  const named = async (word?: string): Promise<string> => {
    const raw = logic() as unknown as { body(inBody?: string): Promise<Body> };
    return (await raw.body(word)).getPath();
  };

  it('no word is the default body — the Compact’s legislature', async () => {
    store();
    expect(await named()).toBe('/compact/legislature');
    expect(await named('  ')).toBe('/compact/legislature');
  });

  it('a path names itself; its last word or more names it when that is one body', async () => {
    store();
    expect(await named('/guild/moderators')).toBe('/guild/moderators');
    expect(await named('/guild/moderators/')).toBe('/guild/moderators');
    expect(await named('moderators')).toBe('/guild/moderators');
    expect(await named('guild/moderators')).toBe('/guild/moderators');
    expect(await named('legislature')).toBe('/compact/legislature');
    expect(await named('testbed/assembly')).toBe('/test/testbed/assembly');
  });

  it('nothing named: `There is no body called ‹word›.` — by a word or a path', async () => {
    store();
    await expect(named('nothing')).rejects.toMatchObject({ reason: 'floor-no-such-body', facts: { word: 'nothing' } });
    await expect(named('/nothing')).rejects.toMatchObject({ reason: 'floor-no-such-body', facts: { word: '/nothing' } });
    // A part of a segment is no part of the path.
    await expect(named('erators')).rejects.toMatchObject({ reason: 'floor-no-such-body', facts: { word: 'erators' } });
  });

  it('two bodies’ paths end with it: `‹word› names more than one body: ‹path›, ‹path›. Give the path.`', async () => {
    store();
    await expect(named('assembly')).rejects.toMatchObject({
      reason: 'floor-body-ambiguous',
      facts: { word: 'assembly', paths: '/test/elsewhere/assembly, /test/testbed/assembly' },
    });
    // One more segment names one.
    expect(await named('elsewhere/assembly')).toBe('/test/elsewhere/assembly');
  });

  it('the two rows word the approved lines', async () => {
    expect(say('floor-no-such-body', { word: 'nothing' })).toBe('There is no body called nothing.');
    expect(say('floor-body-ambiguous', { word: 'assembly', paths: '/a/assembly, /b/assembly' })).toBe(
      'assembly names more than one body: /a/assembly, /b/assembly. Give the path.',
    );
  });
});

describe('D138 — the house word, when a body has one house', () => {
  const SHAPE = { ok: false, reason: 'shape-fall-through', facts: {} };

  it('a body of several houses takes the house first; with none the line did not fit; a word that is no house is said', async () => {
    vi.spyOn(CompactApi, 'office').mockResolvedValue({ getDisplayName: () => 'Clerk of the Courts' } as never);
    const raw = rig(parsed(COMPACT_FILE), { member: true, reader: true });
    expect(await raw.closing([], 'close')).toEqual(SHAPE);
    expect(await raw.stand([])).toEqual(SHAPE);
    expect(await raw.withdraw([])).toEqual(SHAPE);
    expect(await raw.ballot([])).toEqual(SHAPE);
    expect(await raw.attest([])).toEqual(SHAPE);
    expect(await raw.closing(['gentry'], 'close')).toEqual({
      ok: false,
      reason: 'floor-no-such-house',
      facts: { word: 'gentry', keys: 'capital, labor and consumer' },
    });
    // A house with no names to rank: the line did not fit, as the parser said when it required them.
    expect(await raw.ballot(['capital'])).toEqual(SHAPE);
  });

  it('a body of one house takes no house word: the statement and the names are the words as typed', async () => {
    const body = parsed(FIXTURE_FILE);
    const raw = rig(body, { member: true, reader: true });
    // `election stand --in assembly "…"`: the statement lands in the house's slot — and is the statement.
    vi.spyOn(proto as never, 'seatHeld' as never).mockImplementation((async () => true) as never);
    expect(await raw.stand(['I will publish every tally'])).toEqual({ ok: false, reason: 'floor-election-seat-held', facts: {} });
    // An extra word where the act takes none is the line not fitting.
    expect(await raw.withdraw(['members'])).toEqual(SHAPE);
    expect(await raw.closing(['extra'], 'keep')).toEqual(SHAPE);
    expect(await raw.ballot([])).toEqual(SHAPE);
  });
});

describe('⭐ the owner’s rulings of 2026-12-12', () => {
  it('`bill sign` and `bill veto` in a body with no executive: its bills pass by its own majority', async () => {
    const raw = rig(parsed(FIXTURE_FILE), { member: true, reader: true });
    const answer = { ok: false, reason: 'floor-no-executive', facts: { body: 'Testbed Assembly' } };
    expect(await raw.sign('1')).toEqual(answer);
    expect(await raw.veto('1', 'not yet')).toEqual(answer);
    expect(say('pm/floor-no-executive', { body: "Moderators' Guild" })).toBe(
      "The Moderators' Guild has no executive. Its bills pass by its own majority.",
    );
  });

  it('`election attest` in a body with no attester: its elections are not attested', async () => {
    const raw = rig(parsed(FIXTURE_FILE, ['attests']), { member: true, reader: true });
    expect(await raw.attest([])).toEqual({ ok: false, reason: 'floor-election-not-attested', facts: { body: 'Testbed Assembly' } });
    expect(say('election/floor-election-not-attested', { body: "Moderators' Guild" })).toBe(
      "The Moderators' Guild's elections are not attested.",
    );
  });

  it('⭐ R2: `chamber --in` off the readers — the count and the seat’s holder, nothing else; a reader the house in full', async () => {
    const body = parsed(FIXTURE_FILE);
    vi.spyOn(proto as never, 'holderOfSeat' as never).mockImplementation((async () => WREN) as never);
    vi.spyOn(PlayerApi, 'storedNameOf').mockResolvedValue('Wren');
    const stranger = rig(body, { member: true, reader: false });
    const counted = await stranger.chambers();
    expect(counted).toEqual({
      counts: [{ key: 'members', house: 'Testbed Assembly', houseName: 'Testbed Assembly', seat: 'Chair', speaker: { name: 'Wren' }, members: 1 }],
    });
    expect(JSON.stringify(counted)).not.toMatch(/quorum|waiting|held|room/);
    expect(say('floor-chamber-count', { houseName: "Moderators' Guild", seat: 'Guild Master', speaker: 'Wren', members: '9' })).toBe(
      "The Moderators' Guild — Guild Master: Wren · members 9",
    );
    expect(say('floor-chamber-count', { houseName: "Moderators' Guild", seat: 'Guild Master', members: '9' })).toBe(
      "The Moderators' Guild — Guild Master: vacant · members 9",
    );
    vi.restoreAllMocks();

    vi.spyOn(proto as never, 'holderOfSeat' as never).mockImplementation((async () => null) as never);
    const reader = rig(body, { member: true, reader: true });
    const full = await reader.chambers();
    expect(Array.isArray(full)).toBe(true);
    expect(full).toMatchObject([{ key: 'members', speaker: null, members: 1, quorum: 0, total: 1, waiting: [], held: [] }]);
  });

  it('⭐ `bill file <draft> --in <body>`: the draft names its body — a matching `--in` is fine, another body is refused (D196)', async () => {
    const assembly = parsed(FIXTURE_FILE);
    const compact = parsed(COMPACT_FILE);
    rig(assembly, { member: true, reader: true });
    vi.spyOn(proto as never, 'body' as never).mockImplementation((async (inBody?: string) =>
      inBody === '/world/testbed/assembly' || inBody === 'assembly' ? assembly : compact) as never);
    vi.spyOn(DocumentApi, 'read').mockResolvedValue({
      getKind: () => 'law',
      getData: () => ({ title: 'Publish every tally', body: '/world/testbed/assembly' }),
    } as unknown as StoredDocument);
    // Past the check, admission is the next thing asked — a sentinel stands for the rest of the filing.
    vi.spyOn(proto as never, 'admission' as never).mockImplementation((async () => ({ ok: false, reason: 'past-the-check', facts: {} })) as never);
    const raw = logic();
    expect(await raw.file('publish-every-tally', 'legislature')).toEqual({
      ok: false,
      reason: 'floor-draft-other-body',
      facts: { name: 'publish-every-tally', body: 'Testbed Assembly' },
    });
    expect(await raw.file('publish-every-tally', 'assembly')).toEqual({ ok: false, reason: 'past-the-check', facts: {} });
    expect(await raw.file('publish-every-tally')).toEqual({ ok: false, reason: 'past-the-check', facts: {} });
    expect(say('bill/floor-draft-other-body', { name: 'publish-every-tally', body: "Moderators' Guild" })).toBe(
      "publish-every-tally is a draft for the Moderators' Guild.",
    );
  });

  it('a non-reader’s one house is still refused with the store’s line (R2 is the bare `chamber`)', async () => {
    const raw = rig(parsed(FIXTURE_FILE), { member: true, reader: false });
    const refused = await raw.chamber('members');
    expect(refused).toBeInstanceOf(Refusal);
    expect((refused as Refusal).reason).toBe('document-read-denied');
  });
});
