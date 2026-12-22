/**
 * ⭐ The wiki's public page (cms D17, W6): anonymous HTML at
 * `/wiki/<ns>/<page>`, rendered for NOBODY through the wiki's one gate.
 *
 * The registry and the renderer are real (the excerpt suite's in-memory
 * store); pages are written through the `wiki create` controller as a
 * player would. Every reveal assertion reads the RESPONSE BYTES, never a
 * tree (render.ts's own rule): what is above level 0 must not be in what
 * leaves the box.
 */

import '../../test-bootstrap';
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import express, { type Express } from 'express';
import request from 'supertest';
import { WikiPublicRoutes } from '../WikiPublicRoutes';
import { wikiControllerFor } from '../../mud/platform/idea/cmd/system/wiki/__tests__/wiki-controllers';
import WikiRegistry from '../../mud/platform/idea/registry/WikiRegistry';
import WikiRenderer from '../../mud/platform/idea/WikiRenderer';
import WikiNamespaceZone from '../../mud/platform/idea/zone/WikiNamespaceZone';
import { Idea } from '../../mud/lib/stuff/Idea';
import { CommandApi, type CommandModel } from '../../mud/api/command';
import type { CommandDefinition } from '../../mud/lib/command/CommandDefinition';
import { MessageApi } from '../../mud/api/message';
import { AccessApi } from '../../mud/api/access';
import { AppApi } from '../../mud/api/app';
import { HelpApi } from '../../mud/api/help';
import { PlayerApi } from '../../mud/api/player';
import { ShellApi } from '../../mud/api/shell';
import { StuffApi } from '../../mud/api/stuff';
import { Mml } from '../../mud/api/mml';
import { WikiApi } from '../../mud/api/wiki';
import { ExecutionContextApi } from '../../mud/api/execution-context';
import { TestHarnessApi } from '../../mud/api/test-harness';
import { TemplatePaths } from '../../mud/lib/paths';
import { installWikiTestDb } from '../../mud/lib/wiki/__tests__/wiki-test-db';
import { makeStuff, makeStuffAtPath } from '../../mud/lib/security/__tests__/test-setup';
import type { Stuff } from '../../mud/lib/stuff/Stuff';

class Principal extends Idea {}

/** The shipped guest line (the `wiki-guest` row's words). */
const GUEST_LINE =
  'The wiki is read-only for guests — an edit has to be attributable to somebody who is still here tomorrow. Make a character and it is yours to write.';

let registry: WikiRegistry;
let renderer: WikiRenderer;
let giver: Stuff;
let app: Express;

/** Write a page as a signed-in player would (`wiki create`). */
async function create(model: Partial<CommandModel>): Promise<void> {
  const ctrl = makeStuff(() => wikiControllerFor('create'));
  const ctx = CommandApi.createCommandContext({
    commandGiver: giver as never,
    location: null,
    commandText: 'wiki',
    executionId: 'e',
    commandId: 'c',
    verb: 'wiki',
    command: { verbs: ['wiki'] } as unknown as CommandDefinition,
  });
  await ExecutionContextApi.runRoot(null, 'wiki.cmd', async () => {
    ExecutionContextApi.tagActingAuthor(giver);
    await TestHarnessApi.actAs(ctx.commandGiver, () => ctrl.execute({ subcommand: 'create', ...model } as never, ctx));
  }, { acting: { boundary: 'test' } });
}

beforeEach(async () => {
  vi.restoreAllMocks();
  installWikiTestDb().reset();
  WikiPublicRoutes.clearCache();

  vi.spyOn(MessageApi, 'scene').mockImplementation(() => {
    const b: Record<string, unknown> = {};
    for (const m of ['topic', 'meta', 'toSelf']) b[m] = () => b;
    b.send = () => {};
    return b as never;
  });
  registry = makeStuffAtPath(() => new WikiRegistry(), TemplatePaths.wikiRegistry);
  renderer = makeStuff(() => new WikiRenderer());
  const zone = makeStuff(() => new WikiNamespaceZone());
  giver = makeStuff(() => new Principal()) as unknown as Stuff;
  vi.spyOn(StuffApi, 'singleton').mockImplementation(
    async (path: string) =>
      (path === TemplatePaths.wikiRegistry
        ? registry
        : path === TemplatePaths.wikiRenderer
          ? renderer
          : zone) as never,
  );
  vi.spyOn(zone, 'lookupField').mockResolvedValue(null); // the `anyone` floor
  vi.spyOn(AppApi, 'setting').mockReturnValue('');
  vi.spyOn(ShellApi, 'resolveSetting').mockReturnValue(3 as unknown as never);
  vi.spyOn(PlayerApi, 'isAvatarStuff').mockReturnValue(true);
  vi.spyOn(AccessApi, 'isWizard').mockResolvedValue(false);
  vi.spyOn(AccessApi, 'can').mockResolvedValue(true);
  vi.spyOn(AccessApi, 'canMutateZone').mockResolvedValue(true);
  vi.spyOn(CommandApi, 'wordReason').mockImplementation(async (code) =>
    code === 'wiki-guest' ? { line: Mml.fromMarkup(Mml.escape(GUEST_LINE)), topic: 'refusal' } : null,
  );
  vi.spyOn(HelpApi, 'referenceUrl').mockImplementation((id) =>
    id === 'mixin.Container' ? 'https://reference.example/mixins/Container.html' : null,
  );

  await create({
    page: 'lambret',
    title: 'Lambret',
    body: [
      '# Lambret {#lambret}',
      '',
      'A small ring-tailed carnivore of cellars and warehouses, kept for the rats it clears. It shares the [[ringtail]]\'s rung.',
      '',
      'Its tail <spoiler level="1">glows in the dark</spoiler> by night.',
      '',
      '<script>alert("x")</script> and <link href="mudcmd:help mixin.Container">Container</link> and <link href="mudcmd:look">a look</link>.',
    ].join('\n'),
  });
  await create({ page: 'ringtail', title: 'Ringtail', body: 'A cousin.' });

  app = express();
  WikiPublicRoutes.setup(app);
});

afterEach(() => {
  vi.restoreAllMocks();
  StuffApi.clearAll();
  WikiPublicRoutes.clearCache();
});

describe('GET /wiki/:ns/:slug — the public page', () => {
  it('answers anonymously: the title, the four og: tags, the footer, the guest line, no edit control', async () => {
    const res = await request(app).get('/wiki/main/lambret');
    expect(res.status).toBe(200);
    expect(res.type).toBe('text/html');
    const html = res.text;
    expect(html).toContain('<title>Lambret — the Saxonberg wiki</title>');
    expect(html).toContain('<meta property="og:title" content="Lambret">');
    expect(html).toContain(
      '<meta property="og:description" content="A small ring-tailed carnivore of cellars and warehouses, kept for the rats it clears.">',
    );
    expect(html).toContain('<meta property="og:site_name" content="Saxonberg">');
    expect(html).toContain('<meta property="og:type" content="article">');
    expect(html).toMatch(/<meta property="og:url" content="http:\/\/127\.0\.0\.1:\d+\/wiki\/main\/lambret">/);
    expect(html).toContain('<footer><a href="/">Read this in the game</a></footer>');
    expect(html).toContain(Mml.toHtml(Mml.escape(GUEST_LINE)));
    expect(html).not.toMatch(/wiki edit|>Edit<|<form|<button|<input|<textarea/i);
    // The title is said once: the article's own opening heading is dropped.
    expect(html.match(/>Lambret</g)).toHaveLength(1);
  });

  it('a level-1 spoiler is ABSENT from the bytes — nobody is reading, so the ceiling is 0', async () => {
    const html = (await request(app).get('/wiki/main/lambret')).text;
    expect(html).not.toContain('glows in the dark');
    expect(html).not.toContain('spoiler');
    expect(html).toContain('Its tail');
  });

  it('links stay on the public site; the reference opens outside; every other mud link is its words', async () => {
    const html = (await request(app).get('/wiki/main/lambret')).text;
    expect(html).toContain('<a href="/wiki/main/ringtail">Ringtail</a>');
    expect(html).toContain(
      '<a href="https://reference.example/mixins/Container.html" target="_blank" rel="noopener noreferrer">Container ↗</a>',
    );
    expect(html).toContain('and a look.');
    expect(html).not.toContain('mudcmd:');
  });

  it('a raw <script> in a page body arrives escaped', async () => {
    const html = (await request(app).get('/wiki/main/lambret')).text;
    expect(html).not.toContain('<script');
    // The wiki's pipeline names the unknown tag; the page escapes the naming.
    expect(html).toContain('&lt;script&gt;');
  });

  it('an unknown page is the 404 page, naming the path asked for', async () => {
    const res = await request(app).get('/wiki/main/lambert');
    expect(res.status).toBe(404);
    expect(res.text).toContain('No wiki page at /wiki/main/lambert.');
    expect(res.text).toContain('Read this in the game');
  });

  it('plants no actor: the render runs with nobody acting', async () => {
    const seen: unknown[] = [];
    const render = renderer.render.bind(renderer);
    vi.spyOn(renderer, 'render').mockImplementation(async (body, opts) => {
      seen.push(ExecutionContextApi.getActingAuthor());
      return render(body, opts);
    });
    expect((await request(app).get('/wiki/main/ringtail')).status).toBe(200);
    expect(seen).toEqual([null]);
  });

  it('two concurrent requests render once, and a fresh page is reused', async () => {
    const spy = vi.spyOn(WikiApi, 'publicPage');
    const [a, b] = await Promise.all([request(app).get('/wiki/main/ringtail'), request(app).get('/wiki/main/ringtail')]);
    expect(a.status).toBe(200);
    expect(b.status).toBe(200);
    expect(b.text).toContain('A cousin.');
    await request(app).get('/wiki/main/ringtail');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('refuses to render for somebody: a reader acting would publish what they may see', async () => {
    await expect(
      ExecutionContextApi.runRoot(WikiPublicRoutes, 'wiki.public', async () => {
        ExecutionContextApi.tagActingAuthor(giver);
        return WikiApi.publicPage('/wiki/main/lambret');
      }, { acting: { boundary: 'test' } }),
    ).rejects.toThrow();
  });
});
