/**
 * The pages about the kit (religion W7), as they ship: every page's own source
 * through the real renderer and the real `<trope>` component, over the
 * shipped kit, law and scripture. What somebody sees with spoilers off, with
 * them on, and with no account at all — where a spoiler is not hidden but absent.
 */
import '../../../../test-bootstrap';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import YAML from 'yaml';
import { CONTENT, shippedDocuments } from '../../../../../scripts/pack-roots';
import { withSaveMany } from '../../persistence/__tests__/pm-fake';
import { findDocuments } from '../../document/__tests__/document-query';
import { PersistenceManager } from '../../../../backend/PersistenceManager';
import { makeStuffAtPath } from '../../security/__tests__/test-setup';
import { Idea } from '../../stuff/Idea';
import { Stuff } from '../../stuff/Stuff';
import { Mml } from '../../../api/mml';
import { AccessApi } from '../../../api/access';
import { AppApi } from '../../../api/app';
import { CommandApi } from '../../../api/command';
import { DocumentApi } from '../../../api/document';
import { ExecutionContextApi } from '../../../api/execution-context';
import { PlayerApi } from '../../../api/player';
import { ProxyApi } from '../../../api/proxy';
import { ShellApi } from '../../../api/shell';
import { StuffApi } from '../../../api/stuff';
import AccessRegistry from '../../../platform/idea/registry/AccessRegistry';
import WikiRenderer from '../../../platform/idea/WikiRenderer';
import TextCatalogue from '../../../platform/idea/catalogue/TextCatalogue';
import TropeCatalogue from '../../../platform/idea/catalogue/TropeCatalogue';
import LawCatalogue from '../../../platform/idea/catalogue/LawCatalogue';
import BeatCatalogue from '../../../platform/idea/catalogue/BeatCatalogue';
import { Trope } from '../../narrative/Trope';
import { DetectedEnding } from '../../narrative/Ending';

type Data = Record<string, unknown>;
type Doc = Data & { path: string; kind: string; data: Data };

const PAGES = join(CONTENT, 'morality-commons/content/wiki/main');
const FAITH = join(CONTENT, 'panterasbox-lounge/content/wiki/main');
const KINDS: Record<string, string> = { tropes: 'trope', beats: 'beat', law: 'law', texts: 'text' };
const CATALOGUES = { TextCatalogue, TropeCatalogue, LawCatalogue, BeatCatalogue } as const;

let shipped: Array<{ path: string; kind: string; data: Data }>;
let docs: Doc[];
let ana: Stuff;
let appetite = 0;

const doc = (d: { path: string; kind: string; data: Data }): Doc =>
  ({ _id: d.path, owner: '', ...d, keys: DocumentApi.kinds().byName(d.kind)!.cardOf(d.path, d.data) }) as Doc;
const source = (dir: string, slug: string): string => /^---\n[\s\S]*?\n---\n([\s\S]*)$/.exec(readFileSync(join(dir, `${slug}.md`), 'utf8'))![1]!;
const slugsOf = (dir: string): string[] => readdirSync(dir).map((f) => f.replace(/\.md$/, ''));

/** A page's body as `who` is sent it; null is somebody on the public web. */
async function page(who: Stuff | null, body: string): Promise<string> {
  const renderer = ProxyApi.unwrap(makeStuffAtPath(() => new WikiRenderer(), '/x/renderer') as unknown as Stuff) as unknown as WikiRenderer;
  const out = (await ExecutionContextApi.runRoot(Stuff, 'test', async () => {
    if (who !== null) ExecutionContextApi.tagActingAuthor(who);
    return renderer.render(body);
  }, {
    acting: who === null ? { boundary: 'public-web' } : { actor: who },
  })) as { body: string; diagnostics: string[] };
  expect(out.diagnostics).toEqual([]);
  return out.body;
}
const flat = (mml: string): string => Mml.flatten(mml).replace(/\*\*|\*/g, '').replace(/\s+/g, ' ');

beforeAll(() => {
  shipped = ['morality-commons', 'compact-law', 'panterasbox-lounge'].flatMap((pack) => {
    const root = (YAML.parse(readFileSync(join(CONTENT, pack, 'pack.yaml'), 'utf8')) as { root: string }).root;
    return shippedDocuments({ dir: join(CONTENT, pack), root }).filter((f) => f.file.endsWith('.yaml') && KINDS[f.dir] !== undefined)
      .map((f) => ({ path: f.path, kind: KINDS[f.dir]!, data: YAML.parse(readFileSync(f.file, 'utf8')) as Data }));
  });
});

beforeEach(() => {
  AccessApi._resetRegistryRefForReload();
  appetite = 0;
  docs = shipped.map(doc);
  vi.spyOn(PersistenceManager, 'get').mockReturnValue(withSaveMany({
    isConnected: () => true,
    find: vi.fn(async (c: string, q: Data, o?: { sort?: Record<string, 1 | -1>; limit?: number }) => (c === 'documents' ? findDocuments(docs, q, o) : [])),
    save: vi.fn(async () => 'id'),
    findById: vi.fn(),
    delete: vi.fn(),
  }) as unknown as PersistenceManager);
  makeStuffAtPath(() => new AccessRegistry(), '/platform/idea/registry/AccessRegistry');
  ana = makeStuffAtPath(() => new Idea(), '/platform/agent/Avatar/ana') as unknown as Stuff;
  // An ordinary player, whose ceiling is 1.
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockImplementation(((who: Stuff) => who === ana) as never);
  vi.spyOn(AppApi, 'setting').mockReturnValue('');
  vi.spyOn(ShellApi, 'resolveSetting').mockImplementation((() => appetite) as never);
  for (const [name, Class] of Object.entries(CATALOGUES)) StuffApi.singletonSync(`/platform/idea/catalogue/${name}`, () => new Class() as never as Idea & { forget(): void }).forget();
});
afterEach(() => {
  for (const name of Object.keys(CATALOGUES)) StuffApi.findByTemplatePath<Stuff & { forget(): void }>(`/platform/idea/catalogue/${name}`)?.forget();
  vi.restoreAllMocks();
  StuffApi.clearAll();
});

describe('⭐ The Promise, as a player reads it', () => {
  it('spoilers off: the story and its facts are open, and four folds say what is in them', async () => {
    const sent = await page(ana, source(PAGES, 'the-promise'));
    expect(flat(sent)).toContain('The Promise. Somebody gives their word, someone else relies on it, and then it stops being convenient. People have told it as the Pied Piper, and as the two sons, one of whom says "I will" and does not go.');
    const open = sent.slice(0, sent.indexOf('<spoiler'));
    for (const fact of ['keep or break · stand by or desert', 'somebody who gave their word · somebody who is relying on it', 'the Pied Piper, after the town will not pay him', 'Do it anyway.']) {
      expect(flat(open)).toContain(fact);
    }
    expect([...sent.matchAll(/<spoiler ([^>]*)>/g)].map((m) => m[1])).toEqual([
      'level="1" label="how it can end"',
      'level="1" label="what the game can see, and what it does about it"',
      'level="1" label="where it is told"',
      'level="1" label="writing with it"',
    ]);
  });

  it('⭐ spoilers on: the same page with nothing folded, every fact of it live', async () => {
    appetite = 1;
    const sent = await page(ana, source(PAGES, 'the-promise'));
    expect(sent).not.toContain('<spoiler');
    const said = flat(sent);
    for (const words of [
      'You break it and own up.',
      'someone took on a job — a promise (the contract ledger); then a promise was broken', '[the same contract]',
      'The promiser gave their word to the promisee, and broke it.',
      'the promiser is more Fickle (2); the promisee thinks less of the promiser (15)',
      'The Word Kept pays its promiser 3 each match, at most 15 a week.',
      'The Broken Promise records a debt of 3 against its promiser.',
      'The game cannot see these: You break it and own up. You keep it late. The one you promised lets you off.',
      'Judges 7, in the Book of Jeruel',
      'Two people and something to promise.',
      'Its file is /morality/keep-or-break/tropes/the-promise.',
    ]) expect(said).toContain(words);
    expect(sent).toContain('<link href="mudcmd:read%20jeruel%20the%20judges%207%20--phone">Judges 7</link>');
    // Read as they stand: an edit nobody carried to the page is on it.
    docs = docs.map((d) => (d.path === '/morality/keep-or-break/tropes/the-promise' ? { ...d, data: { ...d.data, choice: 'Think it over.' } } : d));
    StuffApi.findByTemplatePath<Stuff & { forget(p: string[]): void }>('/platform/idea/catalogue/TropeCatalogue')!.forget(['/morality/keep-or-break/tropes/the-promise']);
    expect(flat(await page(ana, source(PAGES, 'the-promise')))).toContain('Think it over.');
  });

  it('⭐ where it is told: a title with anything in it opens, and the list stops at twenty', async () => {
    appetite = 1;
    const tale = (i: number, title: string): Doc => doc({ path: `/studio/texts/t${i}`, kind: 'text', data: { title, tells: ['the-promise'], lines: [{ text: 'a', tells: 'the-promise' }] } });
    docs.push(tale(0, '100% <strong>Wool</strong>'));
    const sent = await page(ana, source(PAGES, 'the-promise'));
    const href = /href="mudcmd:([^"]*Wool[^"]*)"/.exec(sent)![1]!;
    expect(decodeURIComponent(href)).toBe('read "100% <strong>Wool</strong>" 1 --phone');
    expect(sent).toContain(', in 100% &lt;strong&gt;Wool&lt;/strong&gt;');

    vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code, facts) => ({ line: Mml.text(`<${code}> ${String(facts.count)}`), topic: 't' }));
    for (let i = 1; i <= 25; i++) docs.push(tale(i, `Tale ${i}`));
    const many = await page(ana, source(PAGES, 'the-promise'));
    expect([...many.matchAll(/--phone"/g)]).toHaveLength(20);
    // Judges 7, the wool, and twenty-five tales.
    expect(flat(many)).toContain(`<and-more> 7`);
  });

  it('an ending edited since the law adopted it shows no pay', async () => {
    appetite = 1;
    docs = docs.map((d) => (d.path.endsWith('/the-promise')
      ? { ...d, data: { ...d.data, endings: (d.data.endings as Data[]).map((e) => (e.key === 'the-word-kept' ? { ...e, repeat: { window: 60, falloff: 0.5 } } : e)) } }
      : d));
    const said = flat(await page(ana, source(PAGES, 'the-promise')));
    expect(said).toContain('The Word Kept');
    expect(said).not.toContain('pays its promiser');
    expect(said).toContain('records a debt of 3');
  });
});

describe('⭐⭐ on the public web a spoiler is absent, not hidden', () => {
  it.each(slugsOf(PAGES).filter((s) => s !== 'tropes'))('%s: the story is there, and nothing that was folded', async (slug) => {
    const row = shipped.find((d) => d.kind === 'trope' && d.path.endsWith(`/${slug}`))!;
    const s = new Trope(row.data, row.path);
    const sent = await page(null, source(PAGES, slug));
    expect(flat(sent)).toContain(s.happens);
    expect(sent).not.toMatch(/spoiler|Jeruel|\/morality\/|It sees|The law|Your chronicle|How it can end|Writing with it/i);
    // An ending may be the choice said again; every other one is nowhere in it.
    for (const e of s.endings) if (!(e instanceof DetectedEnding)) expect(flat(sent), e.name).not.toContain(e.name);
    // …and the same page says all of it to a player who asked.
    appetite = 1;
    const asked = flat(await page(ana, source(PAGES, slug)));
    for (const e of s.endings) expect(asked).toContain(e.name);
    expect(asked).toContain(row.path);
    expect(asked).toMatch(/in the Book of Jeruel/);
  });

  it('the kit\'s own page lists every one, under both its acts, and folds the manners', async () => {
    const sent = await page(null, source(PAGES, 'tropes'));
    for (const d of shipped.filter((x) => x.kind === 'trope' && x.data.manners !== true)) {
      const link = `<link href="mudcmd:wiki main:${d.path.split('/').at(-1)}">${Mml.escape(d.data.name as string)}</link>`;
      expect(sent.split(link).length - 1, link).toBe(2 + (d.data.involved as string[]).length);
    }
    expect(sent).not.toMatch(/Making an Acquaintance|spoiler/);
    appetite = 1;
    expect(flat(await page(ana, source(PAGES, 'tropes')))).toContain('Making an Acquaintance');
  });

  it.each(slugsOf(FAITH))('the faith\'s %s: what was folded is not in it', async (slug) => {
    const body = source(FAITH, slug);
    const folded = [...body.matchAll(/<spoiler level="1">([\s\S]*?)<\/spoiler>/g)].map((m) => m[1]!);
    const sent = flat(await page(null, body));
    for (const f of folded) {
      for (const line of f.split('\n').map((l) => flat(l.replace(/\*\*|\[\[[^|\]]*\|?|\]\]|^- /g, '')).trim()).filter((l) => l.length > 30)) expect(sent).not.toContain(line);
    }
    expect(body).not.toMatch(/level="?[23]/);
  });
});

describe('what a page cannot find', () => {
  it('says so in its place', async () => {
    expect(await page(ana, '<trope of="nobody"/>')).toContain("[wiki: no trope 'nobody']");
    expect(await page(ana, '<trope/>')).toContain('needs `of`, `file`, or `by`');
    // One that is manners has no page of its own.
    expect(await page(ana, '<trope of="the-courtesy"/>')).toContain("no trope 'the-courtesy'");
  });

  it('⭐ one in somebody\'s home is on nobody\'s page', async () => {
    docs.push(doc({ path: '/home/ben/tropes/the-lie', kind: 'trope', data: { ...shipped.find((d) => d.path.endsWith('/the-promise'))!.data, name: 'The Lie' } }));
    expect(await page(ana, '<trope by="act"/>')).not.toContain('The Lie');
    expect(await page(ana, '<trope of="the-lie"/>')).toContain('no trope');
  });
});
