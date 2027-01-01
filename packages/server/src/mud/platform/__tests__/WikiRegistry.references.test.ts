/**
 * The stamp's reference resolver (forums W2, ruling G1): what one `[[…]]`
 * names across wiki pages, laws, boards and help topics; a prefix pins the
 * kind; a path works; two kinds ask which; nothing private is named.
 *
 * The registry's own lookups are pinned at their seams (`resolve`, the
 * subject and help Apis) and the real renderer stamps, so what is asserted
 * is the stored bytes.
 */

import "../../../test-bootstrap";
import { describe, it, expect, beforeEach, vi } from 'vitest';
import WikiRegistry from '../idea/registry/WikiRegistry';
import WikiRenderer from '../idea/WikiRenderer';
import { Idea } from '../../lib/stuff/Idea';
import { AppApi } from '../../api/app';
import { HelpApi } from '../../api/help';
import { SubjectApi } from '../../api/subject';
import { StuffApi } from '../../api/stuff';
import { ExecutionContextApi } from '../../api/execution-context';
import { ProxyApi } from '../../api/proxy';
import type { Stuff } from '../../lib/stuff/Stuff';
import Subject from '../../lib/forum/Subject';
import type { WikiPage } from '../../lib/wiki/WikiPage';
import type { HelpTopic } from '@saxonberg/types';
import { makeStuff } from '../../lib/security/__tests__/test-setup';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import { parse as parseYaml } from 'yaml';
import ReasonCatalogue from '../idea/catalogue/ReasonCatalogue';
import { Mml } from '../../api/mml';
import { DocumentApi } from '../../api/document';
import type { StoredDocument } from '../../lib/document/StoredDocument';

class Principal extends Idea {
  getIdentityPath(): string {
    return '/platform/agent/Avatar/bo';
  }
}

let registry: WikiRegistry;
let actor: Stuff;

function raw(): WikiRegistry {
  return ProxyApi.unwrap(registry as unknown as Stuff) as unknown as WikiRegistry;
}

function subject(path: string, title: string, board = true): Subject {
  return new Subject(path, { title, surfaces: board ? { 'open-forum': {} } : { 'open-chat': {} } });
}

const VOTES_LAW = subject('/compact/legislature/floor/votes-act', 'The Votes Act');
const TAVERN = subject('/forum/tavern-talk', 'Tavern Talk');
const SECRET = subject('/home/bo/subjects/secret', 'Secret Plans');
const BILL = subject('/compact/legislature/floor/votes-act/bill-3', 'Votes Act amendment');

/** Wiki pages by name; help topics by word; who reads what. */
function world(opts: {
  pages?: Record<string, { handle: string; title: string }>;
  topics?: Record<string, { id: string; title: string }>;
  subjects?: Subject[];
  privatePaths?: string[];
}): void {
  vi.spyOn(raw(), 'resolve').mockImplementation(async (ref: string) => {
    const hit = opts.pages?.[ref.trim().toLowerCase()];
    if (!hit) return null;
    const page = { getHandle: () => hit.handle, getTitle: () => hit.title } as unknown as WikiPage;
    return { page, viaAlias: false };
  });
  vi.spyOn(HelpApi, 'resolveTopic').mockImplementation((word: string) => {
    const t = opts.topics?.[word.trim().toLowerCase()];
    return t ? ({ id: t.id, title: t.title } as HelpTopic) : null;
  });
  // The composer's `[[` list reads the boards the writer reads; a stamp
  // never does — it finds one subject by its key (the audit fix wave).
  vi.spyOn(SubjectApi, 'readableBy').mockResolvedValue(opts.subjects ?? []);
  vi.spyOn(SubjectApi, 'resolve').mockImplementation(async (_actor, word: string) => {
    const hit = (opts.subjects ?? []).find((s) => s.getPath() === word);
    return hit ? { ok: true, subject: hit } : { ok: false, reason: 'subject-not-found', facts: { word } };
  });
  vi.spyOn(DocumentApi, 'findByKey').mockImplementation(async (_kind, _key, q) =>
    (opts.subjects ?? [])
      .filter((s) => {
        const title = s.getTitle().toLowerCase();
        return [s.getLeaf(), title, title.replace(/^the /, '')].includes(String(q?.eq ?? ''));
      })
      .map((s) => ({ getPath: () => s.getPath() }) as unknown as StoredDocument),
  );
  vi.spyOn(SubjectApi, 'readersWord').mockImplementation(async (path: string) =>
    opts.privatePaths?.includes(path) ? 'private' : 'public',
  );
}

async function stamp(source: string, policy: 'spoiler' | 'rich' = 'spoiler') {
  return ExecutionContextApi.runRoot(null, 'forum.test', async () => {
    ExecutionContextApi.tagActingAuthor(actor);
    return raw().stamp(source, { policy });
  }, { acting: { boundary: 'test' } });
}

async function body(source: string): Promise<string> {
  const answer = await stamp(source);
  if (!answer.ok) throw new Error(`refused: ${answer.reason}`);
  return answer.body;
}

beforeEach(() => {
  vi.restoreAllMocks();
  vi.spyOn(AppApi, 'setting').mockReturnValue('');
  registry = makeStuff(() => new WikiRegistry());
  actor = makeStuff(() => new Principal()) as unknown as Stuff;
  const renderer = ProxyApi.unwrap(makeStuff(() => new WikiRenderer()) as unknown as Stuff);
  vi.spyOn(StuffApi, 'singleton').mockResolvedValue(renderer as never);
});

describe('[[title]] across the kinds (G1)', () => {
  it('a law is its subject, labeled as typed — the surface’s `see Votes Act`', async () => {
    world({ subjects: [VOTES_LAW, TAVERN] });
    expect(await body('agreed — see [[Votes Act]]')).toBe(
      'agreed — see <ref kind="law" to="/compact/legislature/floor/votes-act">Votes Act</ref>',
    );
    // ⭐ Found by its key — never by reading every board the writer reads.
    expect(SubjectApi.readableBy).not.toHaveBeenCalled();
  });

  it('a board, a wiki page and a help topic each resolve alone', async () => {
    world({
      subjects: [TAVERN],
      pages: { 'market street': { handle: 'main:market-street', title: 'Market Street' } },
      topics: { look: { id: 'command.look', title: 'look' } },
    });
    expect(await body('[[Tavern Talk]] [[Market Street]] [[look]]')).toBe(
      '<ref kind="board" to="/forum/tavern-talk">Tavern Talk</ref> ' +
        '<ref kind="wiki" to="main:market-street">Market Street</ref> ' +
        '<ref kind="help" to="command.look">look</ref>',
    );
  });

  it('one title naming two kinds asks which, in the @Re shape', async () => {
    world({ subjects: [VOTES_LAW], pages: { 'votes act': { handle: 'main:votes-act', title: 'Votes Act' } } });
    expect(await stamp('see [[Votes Act]]')).toEqual({
      ok: false,
      reason: 'reference-ambiguous',
      facts: { title: 'Votes Act', choices: 'the wiki page, the law', writes: '[[wiki:Votes Act]] or [[law:votes-act]]' },
    });
  });

  it('the asking-which line, worded by its row, mirrors the @Re line', async () => {
    world({ subjects: [VOTES_LAW], pages: { 'votes act': { handle: 'main:votes-act', title: 'Votes Act' } } });
    const answer = await stamp('see [[Votes Act]]');
    if (answer.ok) throw new Error('expected a refusal');
    const file = fileURLToPath(
      new URL('../../../../../content/platform/documents/reasons/social/reference-ambiguous.reason.yaml', import.meta.url),
    );
    const row = makeStuff(() => new ReasonCatalogue()).parse(
      parseYaml(readFileSync(file, 'utf8')) as Record<string, unknown>,
      '/platform/reasons/social/reference-ambiguous',
    );
    expect(Mml.flatten(row.say(answer.facts).toString())).toBe(
      'Which Votes Act? the wiki page, the law. Write [[wiki:Votes Act]] or [[law:votes-act]].',
    );
  });

  it('a prefix pins the kind, and an address is labeled with the target’s title', async () => {
    world({
      subjects: [VOTES_LAW, TAVERN],
      pages: { 'votes act': { handle: 'main:votes-act', title: 'Votes Act' } },
      topics: { chat: { id: 'command.chat', title: 'chat' } },
    });
    expect(await body('[[law:votes-act]] [[wiki:Votes Act]] [[board:tavern-talk]] [[help:chat]]')).toBe(
      '<ref kind="law" to="/compact/legislature/floor/votes-act">The Votes Act</ref> ' +
        '<ref kind="wiki" to="main:votes-act">Votes Act</ref> ' +
        '<ref kind="board" to="/forum/tavern-talk">Tavern Talk</ref> ' +
        '<ref kind="help" to="command.chat">chat</ref>',
    );
  });

  it('a path works, and `|label` words it', async () => {
    world({ subjects: [TAVERN] });
    expect(await body('[[/forum/tavern-talk|the tavern]]')).toBe(
      '<ref kind="board" to="/forum/tavern-talk">the tavern</ref>',
    );
  });

  it('a bill’s subject is no law; a subject with no board is no reference', async () => {
    world({ subjects: [BILL, subject('/forum/quiet', 'Quiet', false)] });
    expect(await body('[[board:bill-3]] [[law:bill-3]] [[Quiet]]')).toBe(
      '<ref kind="board" to="/compact/legislature/floor/votes-act/bill-3">Votes Act amendment</ref> [[law:bill-3]] [[Quiet]]',
    );
  });
});

describe('privacy: a reference never names what not everyone may read', () => {
  it('a private board the writer reads stays as typed — its path is never stored', async () => {
    world({ subjects: [SECRET], privatePaths: [SECRET.getPath()] });
    const out = await body('[[Secret Plans]] [[/home/bo/subjects/secret]] [[board:secret]]');
    expect(out).toBe('[[Secret Plans]] [[/home/bo/subjects/secret]] [[board:secret]]');
  });
});

describe('the `[[` list (the composer’s choices)', () => {
  async function choices(word: string) {
    vi.spyOn(HelpApi, 'typeahead').mockReturnValue([]);
    return ExecutionContextApi.runRoot(null, 'forum.test', async () => {
      ExecutionContextApi.tagActingAuthor(actor);
      return raw().composeChoices('reference', word);
    }, { acting: { boundary: 'test' } });
  }

  it('a candidate reads by its own title, never the words typed so far', async () => {
    world({ subjects: [VOTES_LAW, TAVERN] });
    const found = await choices('votes act');
    expect(found.references[0]).toMatchObject({ label: 'The Votes Act', words: 'the law' });
  });

  it('a `[[` already closed offers nothing — the brackets are never a label', async () => {
    world({ subjects: [VOTES_LAW, TAVERN] });
    expect((await choices('Votes Act]] ')).references).toEqual([]);
  });
});
