/**
 * Commission, draft, approve, spend (images plan W2, D6–D12, D16): only the
 * Prime Minister's seat commissions or approves, asked at the act; a
 * commission files its drafts at once and draws them in the background on
 * placeholders; a refused name is re-drawn once from the pen's words and
 * reads `derived`; approving hangs a draft, keeps the one it replaced in the
 * history, wakes whoever sees the subject and records an authoring event;
 * the spend line counts what the engine drew. The provider is never called.
 */

import '../../../test-bootstrap';
import { KERNEL_CONTENT_ROWS } from '../../../test-bootstrap';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import IllustrationCatalogue from '../idea/catalogue/IllustrationCatalogue';
import PenCatalogue from '../idea/catalogue/PenCatalogue';
import { StuffApi } from '../../api/stuff';
import { IllustrationApi, type CommissionAnswer, type CommissionOptions } from '../../api/illustration';
import { CompactApi } from '../../api/compact';
import { AccessApi } from '../../api/access';
import { ProvenanceApi } from '../../api/provenance';
import { MessageApi } from '../../api/message';
import { ExecutionContextApi } from '../../api/execution-context';
import { SubscriptionApi } from '../../api/subscription';
import { ContainmentApi } from '../../api/containment';
import { ScheduleApi } from '../../api/schedule';
import { TemplateApi } from '../../api/template';
import { GrammarApi } from '../../api/grammar';
import { Template } from '../../lib/stuff/Template';
import { Idea } from '../../lib/stuff/Idea';
import Thing from '../thing/Thing';
import { KeptAnimal } from '../agent/KeptAnimal';
import { Extra } from '../agent/Extra';
import { Cast } from '../agent/Cast';
import Good from '../thing/Good';
import Location from '../place/Location';
import { Creature } from '../../lib/creature/Creature';
import { ImageRecipe } from '../../lib/media/ImageRecipe';
import { SecurityError } from '../../lib/security/errors';
import { PersistenceManager } from '../../../backend/PersistenceManager';
import { ImageClient } from '../../../backend/ImageClient';
import { spySaveMany } from '../../lib/persistence/__tests__/pm-fake';
import { findDocuments } from '../../lib/document/__tests__/document-query';
import { asModule, makeStuffAtPath } from '../../lib/security/__tests__/test-setup';
import type { Stuff } from '../../lib/stuff/Stuff';
import { readFileSync } from 'node:fs';
import express from 'express';
import request from 'supertest';
import { ModuleApi } from '../../api/module';
import { PlayerApi } from '../../api/player';
import { AccessToken, type AccessTokenRecord, type TokenScope } from '../../lib/identity/AccessToken';
import { User } from '../../lib/identity/User';
import { ModerationApi } from '../../api/moderation';
import { Refusal } from '../../lib/errors';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { Backend } from '../../../backend/Backend';
import { IllustrationRoutes } from '../../../backend/IllustrationRoutes';
import { documentFile } from '../../../../scripts/pack-roots';

const images = (): IllustrationCatalogue =>
  StuffApi.singletonSync('/platform/idea/catalogue/IllustrationCatalogue', () => new IllustrationCatalogue());
const pens = (): PenCatalogue =>
  StuffApi.singletonSync('/platform/idea/catalogue/PenCatalogue', () => new PenCatalogue());

const COMMISSION = '/platform/idea/cmd/author/illustrate/IllustrateCommissionController';
const APPROVE = '/platform/idea/cmd/author/illustrate/IllustrateApproveController';
const STOOL = '/test/thing/barstool';
const PILOT = '/test/agent/pilot';
const LAMBRET = '/test/species/lambret';
const SIZES = { wide: '1536x1024', tall: '1024x1536', square: '1024x1024' };

const PEN = (over: Record<string, unknown>): Record<string, unknown> => ({
  model: 'gpt-image-2.6-sunburst',
  sizes: SIZES,
  quality: 'high',
  rules: ['No text.'],
  ...over,
});
const PENS: Record<string, Record<string, unknown>> = {
  plain: PEN({ name: 'plain', grade: 'original', style: 'A plain illustration.', statement: 'Plainly.', draws: 'everything', defaultFor: [{ under: '/' }] }),
  poster: PEN({
    name: 'Art Deco (poster)',
    grade: 'school of',
    author: 'Art Deco',
    style: 'Art Deco poster.',
    statement: 'The bar is Deco.',
    draws: 'people',
    defaultFor: [{ under: '/test/agent', kind: 'agent' }],
  }),
  audubon: PEN({
    name: 'Audubon',
    grade: 'after',
    author: 'John James Audubon',
    style: "A naturalist's field-guide plate.",
    statement: 'A kind is a plate.',
    draws: 'animal species',
    defaultFor: [{ under: '/test/species' }],
  }),
};

const PLATE = {
  title: 'lambret',
  key: 'species/lambret.png',
  depicts: LAMBRET,
  draft: 1,
  status: 'ready',
  pen: 'audubon',
  grade: 'after',
  author: 'John James Audubon',
  model: 'gpt-image-2.6-sunburst',
  commissioner: { name: 'Bobalu Smallberries', office: 'Prime Minister' },
  at: Date.UTC(2026, 11, 13, 12),
  hangings: [{ at: Date.UTC(2026, 11, 13, 12)}],
};

/** The documents store the catalogue reads and the transport writes. */
let store: Map<string, Record<string, unknown>>;
let pm: Stuff;
let notices: string[];

/** Run `fn` as the verb's controller, with `actor` acting (as a command does). */
function as<T>(module: string, actor: Stuff, fn: () => Promise<T>): Promise<T> {
  return asModule(module, () => {
    ExecutionContextApi.tagActingAuthor(actor);
    return fn();
  });
}

const commission = (path: string, opts: CommissionOptions = {}, actor = pm): Promise<CommissionAnswer> =>
  as(COMMISSION, actor, () => IllustrationApi.commission(path, opts));
const approve = (path: string, draft: number, actor = pm) => as(APPROVE, actor, () => IllustrationApi.approve(path, draft));

/** Wait until the background job has filed every draft of `path` as drawn or failed. */
async function drawn(path: string, count: number): Promise<void> {
  for (let i = 0; i < 200; i++) {
    await images().ensureAll();
    const ds = images().depicting(path);
    if (ds.length >= count && ds.every((d) => d.getStatus() !== 'pending')) return;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error(`drafts of ${path} were never drawn`);
}

beforeEach(async () => {
  StuffApi.clearAll();
  store = new Map();
  notices = [];
  let n = 0;
  const db = PersistenceManager.get();
  vi.spyOn(db, 'isConnected').mockReturnValue(true);
  vi.spyOn(db, 'find').mockImplementation(async (col: string, query: Record<string, unknown>) =>
    (col === 'documents' ? findDocuments(store.values(), query) : []) as never,
  );
  vi.spyOn(db, 'save').mockImplementation(async (col: string, doc: Record<string, unknown>) => {
    if (col !== 'documents') return 'x';
    const existing = [...store.values()].find((d) => d.path === doc.path);
    const id = (doc._id as string | undefined) ?? (existing?._id as string | undefined) ?? `id-${++n}`;
    store.set(id, { ...doc, _id: id });
    return id;
  });
  spySaveMany(db);
  vi.spyOn(AccessApi, 'canAtPath').mockResolvedValue(true);
  vi.spyOn(ProvenanceApi, 'recordAuthoring').mockResolvedValue(undefined);
  vi.spyOn(TemplateApi, 'presentationOf').mockImplementation(async (p: string) =>
    p === PILOT ? GrammarApi.properPhrase('Pilot') : null,
  );
  vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const scene = {
      topic: () => scene,
      toSelf: (m: { toString(): string }) => {
        notices.push(m.toString());
        return scene;
      },
      send: () => undefined,
    };
    return scene as never;
  });
  pm = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/pm');
  vi.spyOn(CompactApi, 'holdsOffice').mockImplementation(async (who) => who === pm);
  vi.spyOn(CompactApi, 'publicFaceOfOffice').mockResolvedValue({ name: 'Bobalu Smallberries', seat: 'Prime Minister' });
  for (const [key, data] of Object.entries(PENS)) pens().remember(`/test/pens/${key}`, pens().parse(data, `/test/pens/${key}`));
  store.set('plate', { _id: 'plate', path: '/test/illustrations/lambret', kind: 'illustration', owner: '/test', data: PLATE });
  images().forget();
  await images().ensureAll();
  ImageClient.configure({});
  const stool = makeStuffAtPath(() => new Thing(), STOOL);
  stool.setShortDescription('barstool');
  stool.setLongDescription('A tall stool, its leather worn pale.');
});

afterEach(() => {
  images().forget();
  pens().forget();
  vi.restoreAllMocks();
});

describe('⭐ who may (D16) — asked at the act, never in the controller', () => {
  it('refuses anyone not in the seat, filing nothing', async () => {
    const other = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/ann');
    expect(await commission(STOOL, {}, other)).toEqual({ ok: false, reason: 'not-prime-minister' });
    expect(await approve(STOOL, 1, other)).toEqual({ ok: false, reason: 'not-prime-minister' });
    expect([...store.values()].filter((d) => String(d.path).startsWith('/platform/illustrations/'))).toEqual([]);
  });

  it('⚠⚠ is gated to the two verbs — a direct call is refused', () => {
    expect(() => IllustrationApi.commission(STOOL)).toThrow(SecurityError);
    expect(() => IllustrationApi.approve(STOOL, 1)).toThrow(SecurityError);
  });

  it('R6 — refuses from inside a sandbox circle: no provider, nothing filed in the field', async () => {
    const answer = await asModule(COMMISSION, () => {
      ExecutionContextApi.tagActingAuthor(pm);
      ExecutionContextApi.establishCircleScope('/home/pm');
      return IllustrationApi.commission(STOOL);
    });
    expect(answer).toEqual({ ok: false, reason: 'illustrate-in-circle' });
    expect([...store.values()].filter((d) => String(d.path).startsWith('/platform/illustrations/'))).toEqual([]);
  });
});

describe('the commission (D6, D10, D11)', () => {
  it('refuses more than four, fewer than one and an unknown pen', async () => {
    expect(await commission(STOOL, { count: 6 })).toEqual({ ok: false, reason: 'too-many-drafts' });
    expect(await commission(STOOL, { count: 0 })).toEqual({ ok: false, reason: 'too-few-drafts' });
    expect(await commission(STOOL, { pen: 'kinkade' })).toEqual({ ok: false, reason: 'no-such-pen', facts: { name: 'kinkade' } });
  });

  it('files the drafts at once, draws them on placeholders, and tells the commissioner', async () => {
    const answer = await commission(STOOL, { count: 2 });
    expect(answer).toEqual({ ok: true, drafts: [1, 2], lines: ['Commissioned 2 drafts of barstool — plain. About a minute.'] });
    await drawn(STOOL, 2);
    const [one, two] = images().depicting(STOOL);
    expect(one!.getStatus()).toBe('ready');
    expect(one!.getKey()).toMatch(/^local\/[a-z0-9-]+\.svg$/);
    expect(one!.getCostUsd()).toBe(0);
    expect(one!.medium()).toBe('placeholder — no image is drawn on this box');
    expect(one!.getCommissioner()).toEqual({ name: 'Bobalu Smallberries', office: 'Prime Minister' });
    expect(two!.getDraft()).toBe(2);
    expect(IllustrationApi.lineOf(one!.getKey())?.line).toBe('original · placeholder — no image is drawn on this box');
    await vi.waitFor(() => expect(notices).toContain('Drafts 1 and 2 of barstool are ready. illustrate barstool to see them.'));
    // Not hung until approved.
    expect(IllustrationApi.hungKey(STOOL)).toBeNull();
  });

  it('⭐ an individual is drawn FROM its kind\'s plate, in its home\'s pen, and the line says so (D11)', async () => {
    const pilot = makeStuffAtPath(() => new KeptAnimal(), PILOT);
    pilot.setName('Pilot');
    pilot.setLongDescription('Sleek and long-bodied.');
    pilot.setIllustrationMarks(['a notch in the left ear']);
    (pilot as unknown as { _speciesPath: string })._speciesPath = LAMBRET;
    const answer = await commission(PILOT, { count: 2, statement: "The bar's own animal." });
    expect(answer).toMatchObject({
      ok: true,
      lines: ['Commissioned 2 drafts of Pilot — school of Art Deco (poster), from the lambret plate (after Audubon). About a minute.'],
    });
    await drawn(PILOT, 2);
    const draft = images().depicting(PILOT)[0]!;
    expect(draft.getRecipeParent()).toBe('species/lambret.png');
    expect(draft.getRecipe()?.references).toEqual(['species/lambret.png']);
    expect(draft.getRecipe()?.marks).toEqual(['a notch in the left ear']);
    expect(draft.getPen()).toBe('poster');
    expect(draft.getStatement()).toBe("The bar's own animal.");
    expect(draft.getPrompt()).toContain('Its own marks: a notch in the left ear.');
    const label = await IllustrationApi.labelOf(PILOT);
    expect(label.lines).toContain('Recipe: the lambret plate ▸ Pilot — marks: a notch in the left ear; pen: Art Deco (poster); description: Sleek and long-bodied.');
    await vi.waitFor(() => expect(notices).toContain('Drafts 1 and 2 of Pilot are ready. illustrate pilot to see them.'));
  });

  it('a role and a player have no portrait to commission — the subject says why (P11)', async () => {
    const porter = makeStuffAtPath(() => new Extra(), '/test/agent/porter');
    porter.setShortDescription('porter');
    porter.setRegister('definite');
    const answer = await commission('/test/agent/porter');
    expect(answer).toMatchObject({ ok: false, reason: 'portrait-of-a-role', facts: { name: 'the porter' } });
  });
});

describe('⭐ a refused name (D9)', () => {
  it('is re-drawn once from the pen\'s words, and the draft reads derived', async () => {
    ImageClient.configure({ IMAGE_PLACEHOLDER_REFUSES: 'John James Audubon' });
    const lambret = makeStuffAtPath(() => new Thing(), LAMBRET);
    lambret.setShortDescription('lambret');
    await commission(LAMBRET);
    await drawn(LAMBRET, 2);
    const redrawn = images().depicting(LAMBRET).find((d) => d.getDraft() === 2)!;
    expect(redrawn.getStatus()).toBe('ready');
    expect(redrawn.getGrade()).toBe('derived');
    expect(redrawn.attribution()).toBe('John James Audubon (derived)');
    expect(redrawn.getPrompt()).not.toContain('John James Audubon');
  });

  it('a second refusal fails the draft, uncharged, and the commissioner is told', async () => {
    ImageClient.configure({ IMAGE_PLACEHOLDER_REFUSES: 'John James Audubon|field-guide' });
    const lambret = makeStuffAtPath(() => new Thing(), LAMBRET);
    lambret.setShortDescription('lambret');
    await commission(LAMBRET);
    await drawn(LAMBRET, 2);
    const failed = images().depicting(LAMBRET).find((d) => d.getDraft() === 2)!;
    expect(failed.getStatus()).toBe('failed');
    expect(failed.getCostUsd()).toBeNull();
    await vi.waitFor(() =>
      expect(notices).toContain(
        'Draft 2 of lambret failed: the provider refused it (no charge). illustrate commission lambret to try again.',
      ),
    );
    expect(await approve(LAMBRET, 2)).toEqual({ ok: false, reason: 'draft-failed', facts: { name: 'lambret', draft: 2 } });
  });
});

describe('⭐ approval — the image everyone sees, and the history (D2, G9)', () => {
  it('two approvals: two hangings, the right image hung, the replaced one in the history', async () => {
    await commission(STOOL, { count: 2 });
    await drawn(STOOL, 2);
    const [one, two] = images().depicting(STOOL);
    expect(await approve(STOOL, 2)).toEqual({ ok: true, lines: ["Barstool's image is now draft 2."] });
    expect(IllustrationApi.hungKey(STOOL)).toBe(two!.getKey());
    expect(await approve(STOOL, 1)).toEqual({
      ok: true,
      lines: ["Barstool's image is now draft 1. Draft 2 is kept in its history."],
    });
    expect(IllustrationApi.hungKey(STOOL)).toBe(one!.getKey());
    const label = await IllustrationApi.labelOf(STOOL);
    expect(label.history).toMatch(/^draft 1 hung \d{4}-\d{2}-\d{2}; draft 2 hung \d{4}-\d{2}-\d{2}\.$/);
    // ⭐ A hanging is only its time: who acted is the authorship ledger's (by account).
    expect(images().depicting(STOOL)[0]!.getHangings()).toEqual([{ at: expect.any(Number) }]);
    // ⭐ G9 — each hanging is an authoring act, on the image's record.
    expect(ProvenanceApi.recordAuthoring).toHaveBeenCalledTimes(2);
  });

  it('refuses a draft it does not have, one still drawing — and wakes whoever sees the subject', async () => {
    expect(await approve(STOOL, 7)).toEqual({ ok: false, reason: 'no-such-draft', facts: { name: 'barstool', draft: 7, drafts: '' } });
    await commission(STOOL, { count: 3 });
    expect(await approve(STOOL, 3)).toEqual({ ok: false, reason: 'draft-drawing', facts: { name: 'barstool', draft: 3 } });
    await drawn(STOOL, 3);
    expect(await approve(STOOL, 7)).toEqual({ ok: false, reason: 'no-such-draft', facts: { name: 'barstool', draft: 7, drafts: '1–3' } });
    const fired = vi.spyOn(SubscriptionApi, 'fireFieldChange');
    await approve(STOOL, 1);
    expect(fired).toHaveBeenCalledWith(expect.anything(), 'illustration', null, images().depicting(STOOL)[0]!.getKey());
  });

  it('⭐ staged — approved while the subject is unloaded, it shows the approved image when loaded', async () => {
    await commission(STOOL);
    await drawn(STOOL, 1);
    const key = images().depicting(STOOL)[0]!.getKey();
    for (const s of StuffApi.findAllByTemplatePath<Stuff>(STOOL)) StuffApi.unregister(s);
    expect(StuffApi.findByTemplatePath(STOOL)).toBeUndefined();
    vi.spyOn(Template, 'findByPath').mockResolvedValue(null);
    expect(await approve(STOOL, 1)).toMatchObject({ ok: true });
    const loaded = makeStuffAtPath(() => new Thing(), STOOL);
    expect(loaded.getIllustration()).toBe(key);
  });

  it('a shipped image hangs again by its number — the engine files its copy, the pack\'s is never written (D5, D18)', async () => {
    const lambret = makeStuffAtPath(() => new Thing(), LAMBRET);
    lambret.setShortDescription('lambret');
    await commission(LAMBRET);
    await drawn(LAMBRET, 2);
    await approve(LAMBRET, 2);
    expect(IllustrationApi.hungKey(LAMBRET)).not.toBe('species/lambret.png');
    expect(await approve(LAMBRET, 1)).toMatchObject({ ok: true });
    expect(IllustrationApi.hungKey(LAMBRET)).toBe('species/lambret.png');
    expect(store.get('plate')!.data).toEqual(PLATE);
    expect(images().depicting(LAMBRET).map((d) => d.getDraft())).toEqual([1, 2]);
  });
});

describe('the spend line — the state\'s books, public', () => {
  it('says nothing was commissioned in a fresh world (a shipped image cost nothing here)', async () => {
    expect(await IllustrationApi.spend()).toMatchObject({
      ok: true,
      spend: { lines: ["Images — the state's budget line", '  Nothing commissioned yet.'] },
    });
  });

  it('counts the engine\'s drafts by month and pen; a failed one was not charged', async () => {
    await commission(STOOL, { count: 2 });
    await drawn(STOOL, 2);
    const answer = await IllustrationApi.spend();
    expect(answer).toMatchObject({
      ok: true,
      spend: {
        count: 2,
        lines: ["Images — the state's budget line", '  This month: $0.00 (2 images)   All time: $0.00', '  By pen: plain $0.00'],
      },
    });
    const today = new Date().toISOString().slice(0, 10);
    expect(await IllustrationApi.spend(today)).toMatchObject({
      ok: true,
      spend: { lines: [`Images — the state's budget line, since ${today}`, '  $0.00 (2 images)', '  By pen: plain $0.00'] },
    });
    expect(await IllustrationApi.spend('2026-02-30')).toEqual({ ok: false, reason: 'bad-date', facts: { value: '2026-02-30' } });
  });
});

describe('ImageRecipe.compose — the one prompt composer', () => {
  it('is deterministic for one chain and pen, and names the author only when it may', () => {
    const audubon = pens().byKey('audubon')!;
    const recipe = new ImageRecipe({ subjectFacts: { description: 'A lambret.' }, references: ['species/lambret.png'] });
    const named = recipe.compose(audubon, { describeAuthor: false });
    expect(named).toBe(recipe.compose(audubon, { describeAuthor: false }));
    expect(named.startsWith("After John James Audubon: A naturalist's field-guide plate.")).toBe(true);
    expect(named).toContain('description: A lambret.');
    expect(recipe.compose(audubon, { describeAuthor: true })).not.toContain('John James Audubon');
  });
});

describe('who has a portrait of its own (F1, F2)', () => {
  it('a body is a member of its kind; a named kept animal is somebody', () => {
    const wolf = makeStuffAtPath(() => new Creature(), '/test/agent/wolf');
    expect(wolf.illustrationSubject().ok).toBe(false);
    const cat = makeStuffAtPath(() => new KeptAnimal(), '/test/agent/cat');
    cat.setShortDescription('cat');
    expect(cat.illustrationSubject().ok).toBe(false);
    cat.setName('Whiskers');
    expect(cat.illustrationSubject()).toMatchObject({ ok: true, title: 'Whiskers' });
  });
});

describe('R1 — the throwaway specimen (D12): a row with no live instance', () => {
  const ROWS = [
    {
      path: '/test/agent/pilot-row',
      class: '/platform/agent/KeptAnimal',
      data: { name: 'Pilot', _speciesPath: LAMBRET, longDescription: 'Sleek and long-bodied.' },
    },
    { path: '/test/agent/dave', class: '/platform/agent/Cast', data: { name: 'Dave', longDescription: 'A barman.' } },
  ];

  it.each(ROWS.map((r) => [r.path, r.class]))('%s (%s) is drawn from a clone made into nowhere, which leaves no trace', async (path) => {
    vi.mocked(Template.findByPath).mockRestore();
    const db = PersistenceManager.get();
    vi.mocked(db.find).mockImplementation(async (col: string, query: Record<string, unknown>) => {
      if (col === 'documents') return findDocuments(store.values(), query) as never;
      if (col === 'content') return [...(KERNEL_CONTENT_ROWS as unknown as typeof ROWS), ...ROWS].filter((r) => typeof query.path !== 'string' || r.path === query.path).map((r, i) => ({ ...r, _id: `row-${i}` })) as never;
      return [] as never;
    });
    const moved = vi.spyOn(ContainmentApi, 'move');
    const recurring = vi.spyOn(ScheduleApi, 'recurring');
    const before = new Set(StuffApi.getAllObjects());
    const answer = await commission(path);
    expect(answer).toMatchObject({ ok: true, drafts: [1] });
    await drawn(path, 1);
    // Nothing was placed, nothing ticks, and the specimen is gone.
    expect(moved).not.toHaveBeenCalled();
    expect(recurring).not.toHaveBeenCalled();
    expect(StuffApi.findAllByTemplatePath(path)).toEqual([]);
    // What stood up on the way was the engine's own singletons, loaded on
    // use (and the test's caller) — nothing of the world.
    const left = StuffApi.getAllObjects()
      .filter((o) => !before.has(o))
      .map((o) => o.getTemplatePath())
      .filter((p) => p !== null && !p.startsWith('/platform/idea/'));
    expect(left).toEqual([]);
    expect(images().depicting(path)[0]!.getRecipe()?.subjectFacts?.description).toBeTruthy();
  });
});

/* ───────────── W4 — the illustrate scope and the MCP's routes (D15, D16) ───────────── */

/**
 * A token of `scopes` held by the PM's character, FILED in the documents
 * store as `token issue` files one — the drawing a commission schedules is
 * work the token began, and it re-reads the token at its step (cms D9).
 */
function tokenOf(scopes: TokenScope[], extent: string | null = null): AccessToken {
  const id = 'f'.repeat(64);
  const record: AccessTokenRecord = {
    playerId: 'pm',
    userId: 'u-pm',
    name: 'laptop',
    scopes,
    extent,
    issuedAt: 0,
    expiresAt: Number.MAX_SAFE_INTEGER,
    lastUsedAt: null,
    revokedAt: null,
  };
  const { lastUsedAt: _l, revokedAt: _r, extent: _e, ...data } = record;
  store.set(`token-${id}`, {
    _id: `token-${id}`,
    path: `/platform/access-tokens/${id}`,
    kind: 'access-token',
    owner: '/platform/access-tokens',
    data: { ...data, ...(extent === null ? {} : { extent }) },
  });
  // The account behind it is there and not barred — what the door asks.
  vi.spyOn(User, 'findById').mockResolvedValue({ playerIds: ['pm'] } as unknown as User);
  vi.spyOn(ModerationApi, 'entryRefusal').mockResolvedValue(null);
  return new AccessToken(id, record);
}

/** As the verb's controller, typed through a token's `run` (the root carries its mark). */
function viaRun<T>(module: string, token: AccessToken, fn: () => Promise<T>, actor: Stuff = pm): Promise<T> {
  class ModuleCaller extends Idea {}
  ModuleApi._stampForTest(ModuleCaller, module);
  return ExecutionContextApi.runRoot(
    makeStuff(() => new ModuleCaller()),
    'test',
    () => {
      ExecutionContextApi.tagActingAuthor(actor);
      return fn();
    },
    { acting: { actor, agent: token.toMark() } },
  );
}

/** A reason row's words, read off the platform pack — what `Backend.wordRefusal` says. */
function rowWords(r: Refusal): string {
  const family = r.reason.startsWith('token-') ? 'token' : 'illustrate';
  const file = documentFile(`/platform/reasons/${family}/${r.reason}`);
  const line = /^says:\s*(.*)$/m.exec(readFileSync(file, 'utf8'))?.[1]?.trim() ?? '';
  return line.slice(1, -1);
}

const SECRET = 'sbg_' + 'x'.repeat(43);

/** The routes, with the door admitting `token` for the PM's loaded character. */
function routesFor(token: AccessToken): express.Express {
  vi.spyOn(Backend, 'admitAccessToken').mockResolvedValue(token);
  vi.spyOn(PlayerApi, 'findAvatarByPlayerId').mockImplementation(((id: string) => (id === 'pm' ? pm : undefined)) as never);
  vi.spyOn(Backend, 'wordRefusal').mockImplementation(async (r: Refusal) => rowWords(r));
  const app = express();
  app.use(express.json());
  IllustrationRoutes.setup(app);
  return app;
}

describe('⭐ the illustrate scope (W4, D15) — a token is asked first, by run and by REST alike', () => {
  const NO_SCOPE = "This token cannot commission images: it lacks the illustrate scope.";

  it('by run: a token without the scope is refused at commission and approve, filing nothing', async () => {
    const token = tokenOf(['read', 'run']);
    expect(await viaRun(COMMISSION, token, () => IllustrationApi.commission(STOOL))).toEqual({
      ok: false,
      reason: 'token-scope-illustrate',
      facts: {},
    });
    expect(await viaRun(APPROVE, token, () => IllustrationApi.approve(STOOL, 1))).toMatchObject({
      ok: false,
      reason: 'token-scope-illustrate',
    });
    expect([...store.values()].filter((d) => String(d.path).startsWith('/platform/illustrations/'))).toEqual([]);
  });

  it('by run: a PM token with the scope commissions; outside its extent it is refused', async () => {
    expect(await viaRun(COMMISSION, tokenOf(['run', 'illustrate']), () => IllustrationApi.commission(STOOL))).toMatchObject({
      ok: true,
      drafts: [1],
    });
    await drawn(STOOL, 1);
    expect(
      await viaRun(COMMISSION, tokenOf(['run', 'illustrate'], '/test/lot-7'), () => IllustrationApi.commission(STOOL)),
    ).toMatchObject({ ok: false, reason: 'token-extent-path' });
  });

  it('⭐ D16 — a token keeps the scope after its holder leaves the seat, and is refused at the act', async () => {
    const other = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/ann');
    expect(await viaRun(COMMISSION, tokenOf(['run', 'illustrate']), () => IllustrationApi.commission(STOOL), other)).toEqual({
      ok: false,
      reason: 'not-prime-minister',
    });
  });

  it('by REST: a token without the scope is refused at commission, in the row\'s words, and nothing runs', async () => {
    const res = await request(routesFor(tokenOf(['read'])))
      .post('/api/illustration/commission')
      .set('Authorization', `Bearer ${SECRET}`)
      .send({ path: STOOL });
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'denied', reason: 'token-scope-illustrate', message: NO_SCOPE });
    expect([...store.values()].filter((d) => String(d.path).startsWith('/platform/illustrations/'))).toEqual([]);
  });

  it('by REST: a PM token commissions (a placeholder), reads the label, the pens, the spend and the set', async () => {
    const app = routesFor(tokenOf(['read', 'illustrate']));
    const bearer = `Bearer ${SECRET}`;
    const made = await request(app).post('/api/illustration/commission').set('Authorization', bearer).send({ path: STOOL, count: 2 });
    expect(made.status).toBe(200);
    expect(made.body).toEqual({ drafts: [1, 2], lines: ['Commissioned 2 drafts of barstool — plain. About a minute.'] });
    await drawn(STOOL, 2);
    const label = await request(app).get(`/api/illustration/label?path=${encodeURIComponent(STOOL)}`).set('Authorization', bearer);
    expect(label.status).toBe(200);
    expect((label.body as { lines: string[] }).lines).toContain('  1  original · placeholder · ' + new Date().toISOString().slice(0, 10) + ' · $0.00');
    const hung = await request(app).post('/api/illustration/approve').set('Authorization', bearer).send({ path: STOOL, draft: 1 });
    expect(hung.status).toBe(200);
    expect(IllustrationApi.hungKey(STOOL)).toBe(images().depicting(STOOL)[0]!.getKey());
    const after = await request(app).get(`/api/illustration/label?path=${encodeURIComponent(STOOL)}`).set('Authorization', bearer);
    expect((after.body as { lines: string[] }).lines.join('\n')).toContain('placeholder — no image is drawn on this box');
    for (const route of ['pens', 'spend', `set?path=${encodeURIComponent('/test/thing')}`]) {
      const r = await request(app).get(`/api/illustration/${route}`).set('Authorization', bearer);
      expect(r.status).toBe(200);
      expect(Array.isArray((r.body as { lines: unknown }).lines)).toBe(true);
    }
  });

  it('by REST: a non-PM\'s act is refused in the seat\'s words; a draft it does not have, in its own', async () => {
    vi.mocked(CompactApi.holdsOffice).mockResolvedValue(false);
    const app = routesFor(tokenOf(['read', 'illustrate']));
    const res = await request(app).post('/api/illustration/approve').set('Authorization', `Bearer ${SECRET}`).send({ path: STOOL, draft: 9 });
    expect(res.status).toBe(403);
    expect(res.body).toMatchObject({ reason: 'not-prime-minister', message: rowWords(new Refusal('not-prime-minister')) });
    const bad = await request(app).post('/api/illustration/approve').set('Authorization', `Bearer ${SECRET}`).send({ path: STOOL });
    expect(bad.status).toBe(400);
  });

  it('a session act without the CMS CSRF header is refused before anything runs', async () => {
    const app = express();
    app.use(express.json());
    app.use((req, _res, next) => {
      (req as unknown as { isAuthenticated: () => boolean }).isAuthenticated = () => true;
      (req as unknown as { session: Record<string, unknown> }).session = { cmsCsrf: 'c' };
      next();
    });
    IllustrationRoutes.setup(app);
    const commissioned = vi.spyOn(IllustrationApi, 'commission');
    const res = await request(app).post('/api/illustration/commission').send({ path: STOOL });
    expect(res.status).toBe(403);
    expect(commissioned).not.toHaveBeenCalled();
  });
});

/* ───────────── finalize: what a label and a prompt may tell ───────────── */

/** Answer the template reads from `rows` (the store's `content`), as the R1 specimen does. */
function rowsAre(rows: ReadonlyArray<{ path: string; class: string; data: Record<string, unknown> }>): void {
  vi.mocked(Template.findByPath).mockRestore();
  const db = PersistenceManager.get();
  vi.mocked(db.find).mockImplementation(async (col: string, query: Record<string, unknown>) => {
    if (col === 'documents') return findDocuments(store.values(), query) as never;
    if (col === 'content') {
      return [...(KERNEL_CONTENT_ROWS as unknown as typeof rows), ...rows]
        .filter((r) => typeof query.path !== 'string' || r.path === query.path)
        .map((r, i) => ({ ...r, _id: `row-${i}` })) as never;
    }
    return [] as never;
  });
}

/** Hang an image of `depicts` (a shipped one), so its label lists where it is exhibited. */
async function hangOn(depicts: string, title: string): Promise<void> {
  store.set(`img-${title}`, {
    _id: `img-${title}`,
    path: `/test/illustrations/${title.toLowerCase()}`,
    kind: 'illustration',
    owner: '/test',
    data: { ...PLATE, title, key: `agent/${title.toLowerCase()}.png`, depicts },
  });
  images().forget();
  await images().ensureAll();
}

describe('⭐ a place is drawn from what is part of it — never what somebody set down', () => {
  it('only fixed, unconcealed things that are not people enter its facts', async () => {
    const room = makeStuffAtPath(() => new Location(), '/test/place/snug');
    room.setShortDescription('the snug');
    const counter = makeStuffAtPath(() => new Thing(), '/test/thing/counter');
    counter.setShortDescription('a zinc counter');
    const rail = makeStuffAtPath(() => new Good(), '/test/thing/rail');
    rail.setShortDescription('a brass rail');
    rail.setFixedInPlace(true);
    const satchel = makeStuffAtPath(() => new Good(), '/test/thing/satchel');
    satchel.setShortDescription('a dropped satchel');
    const safe = makeStuffAtPath(() => new Good(), '/test/thing/safe');
    safe.setShortDescription('a wall safe');
    safe.setFixedInPlace(true);
    safe.setConcealment('hidden');
    const porter = makeStuffAtPath(() => new Extra(), '/test/agent/snug-porter');
    porter.setShortDescription('porter');
    for (const item of [counter, rail, satchel, safe, porter]) await ContainmentApi.move(item, room);
    const subject = room.illustrationSubject();
    expect(subject.ok).toBe(true);
    const contents = subject.ok ? (subject.facts.contents ?? '') : '';
    expect(contents).toContain('zinc counter');
    expect(contents).toContain('brass rail');
    expect(contents).not.toContain('satchel');
    expect(contents).not.toContain('safe');
    expect(contents).not.toContain('porter');
  });
});

describe('⭐ exhibited at — an authored placement, never where somebody is now', () => {
  it("lists a place only when the place's row casts the subject; a body standing elsewhere is never told", async () => {
    const DAVE = '/test/agent/dave';
    const SNEAK = '/test/agent/sneak';
    rowsAre([{ path: '/test/place/taproom', class: '/platform/place/Location', data: { cast: [DAVE] } }]);
    const taproom = makeStuffAtPath(() => new Location(), '/test/place/taproom');
    taproom.setShortDescription('the taproom');
    const dave = makeStuffAtPath(() => new Cast(), DAVE);
    dave.setShortDescription('Dave');
    const sneak = makeStuffAtPath(() => new Cast(), SNEAK);
    sneak.setShortDescription('Sneak');
    await ContainmentApi.move(dave, taproom);
    await ContainmentApi.move(sneak, taproom);
    await hangOn(DAVE, 'Dave');
    await hangOn(SNEAK, 'Sneak');
    const places = async (path: string): Promise<string[]> =>
      (await IllustrationApi.labelOf(path)).exhibited.filter((e) => e.where === 'place').map((e) => e.name);
    expect(await places(DAVE)).toEqual([taproom.getPresentation()]);
    expect(await places(SNEAK)).toEqual([]);
  });
});

describe('⭐ a disguise is not seen through by a label', () => {
  it('a disguised body is not shown as its true kind', async () => {
    const WOLF = '/test/agent/stranger';
    const body = makeStuffAtPath(() => new Creature(), WOLF);
    body.setShortDescription('stranger');
    (body as unknown as { _speciesPath: string })._speciesPath = LAMBRET;
    expect((await IllustrationApi.labelOf(WOLF)).shownAs?.node).toBe(LAMBRET);
    body.setDisguise({ appearsAs: 'hooded figure', covers: ['face'], masksIdentity: true });
    const label = await IllustrationApi.labelOf(WOLF);
    expect(label.shownAs).toBeNull();
    expect(label.lines.join('\n')).not.toContain('lambret');
    expect(label.lines[0]).toBe('A hooded figure has no image, and nothing it comes from has one.');
  });
});

describe('⭐ a person is named by identity, and nothing is minted to ask', () => {
  it("a player's identity with no body loaded is the player refusal — nothing cloned", async () => {
    const cloned = vi.spyOn(StuffApi, 'clone');
    expect(await commission('/platform/agent/Avatar/nobody-here')).toEqual({ ok: false, reason: 'portrait-of-a-player' });
    expect(cloned).not.toHaveBeenCalled();
  });

  it("a row whose class is a player's body is the player refusal too (REST) — nothing cloned", async () => {
    rowsAre([{ path: '/test/agent/a-body', class: '/platform/agent/PrimaryAvatar', data: {} }]);
    const cloned = vi.spyOn(StuffApi, 'clone');
    expect(await commission('/test/agent/a-body')).toEqual({ ok: false, reason: 'portrait-of-a-player' });
    expect(cloned).not.toHaveBeenCalled();
  });

  it("a live subject's own name titles its label, with no row to read it from", async () => {
    const cat = makeStuffAtPath(() => new KeptAnimal(), '/test/agent/tabby');
    cat.setShortDescription('cat');
    cat.setName('Whiskers');
    expect((await IllustrationApi.labelOf('/test/agent/tabby')).title).toBe('Whiskers');
  });

  it("an approval's pronoun is a live subject's, else 'its' — never a body minted to ask", async () => {
    await commission(STOOL, { count: 2 });
    await drawn(STOOL, 2);
    await approve(STOOL, 1);
    for (const s of StuffApi.findAllByTemplatePath<Stuff>(STOOL)) StuffApi.unregister(s);
    rowsAre([{ path: STOOL, class: '/platform/thing/Thing', data: { shortDescription: 'barstool' } }]);
    const cloned = vi.spyOn(StuffApi, 'clone');
    expect(await approve(STOOL, 2)).toMatchObject({ ok: true, lines: [expect.stringMatching(/Draft 1 is kept in its history\.$/)] });
    expect(cloned).not.toHaveBeenCalled();
  });
});
