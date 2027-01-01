/**
 * ⭐ Three folders in every pack, driven (the pack-folders build, requirements
 * § The drive). A pack's file is a row, a document or code by where it is and
 * what its name says, its folder is its address, and what is wrong stops the
 * pack by name. Nothing a player reaches by an address moved.
 *
 *   4   what a player reaches by an address still answers: a row, a command's
 *       view and its help, a wiki page, a script, an emote; a good left in another
 *       place is found by its name, from the root it is kept under now; a script of
 *       one's own runs (the drink at Dave's Bar is the walk's)
 *   5   a row's file and a document's are edited, `pack sync`, and both are live
 *   6   a document whose name says no kind, and a row in documents/: each stops
 *       the pack, named, and what was installed stands
 *   6b  a recipe in a folder of the author's own is a recipe at that address;
 *       the editor makes a document only when told its kind, in the folder asked
 *
 * Steps 1 to 3 (every address before and after, an old database, an empty one) and
 * 7 (a running world follows the merge) are `tools/pack-folders/`'s: they need the
 * tree as it was. The browser half of 4 and 5 is `e2e/tests/pack-folders-walk`.
 *
 * Run it on a fresh database (`reset:db`).
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { PLAZA, SERVER_URL, Session, TESTBED, YARD, declareFile, expectOk, hand, plain, standIn } from '../src/harness';
import type { CommandResult } from '../src/harness';

declareFile({
  file: 'pack-folders.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'trade-hospitality', 'wiki-starter', 'expression', 'tools'],
  dirtyReason: 'syncs edited files of trade-hospitality into the world (put back after, and synced again) and leaves one text a person wrote',
});

const PACK = fileURLToPath(new URL('../../content/trade-hospitality/', import.meta.url));
const RUN = Date.now().toString(36);
/** ⭐ A pack whose ground the Prime Minister's seat holds: whoever syncs a pack holds what it claims. Its ground, as its manifest says it. */
const ROOT = /^root: *(\S+)/m.exec(readFileSync(join(PACK, 'pack.yaml'), 'utf8'))![1]!;
const SHAKER = 'content/thing/shaker.yaml';

const said = async (r: CommandResult): Promise<string> =>
  plain(await r.said()).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ');

/** Files this drive changed or made, and what was in them: put back whatever happens. */
const before = new Map<string, string | null>();
function put(rel: string, text: string): void {
  const file = join(PACK, rel);
  if (!before.has(file)) {
    let was: string | null = null;
    try {
      was = readFileSync(file, 'utf8');
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    }
    before.set(file, was);
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}
function putBack(): void {
  for (const [file, was] of before) if (was === null) rmSync(file); else writeFileSync(file, was);
  before.clear();
}

/** The editor's own surface, as `s`'s browser speaks it. */
function editor(s: Session) {
  const headers = { cookie: s.cookie };
  const at = (path: string): string => `${SERVER_URL()}${path}`;
  return {
    async read(backend: string, path: string): Promise<{ status: number; body: Record<string, unknown> }> {
      const r = await fetch(at(`/api/cms/read?backend=${backend}&path=${encodeURIComponent(path)}`), { headers });
      return { status: r.status, body: (await r.json()) as Record<string, unknown> };
    },
    async write(fields: Record<string, unknown>): Promise<{ status: number; body: Record<string, unknown> }> {
      const { token } = (await (await fetch(at('/api/cms/csrf'), { headers })).json()) as { token: string };
      const r = await fetch(at('/api/cms/write'), {
        method: 'POST',
        headers: { ...headers, 'content-type': 'application/json', 'X-CMS-CSRF': token },
        body: JSON.stringify(fields),
      });
      return { status: r.status, body: (await r.json()) as Record<string, unknown> };
    },
  };
}

let w: Session;
/** Installing is the executive's work: the founder holds the Prime Minister's seat. */
let pm: Session;
beforeAll(async () => {
  pm = await Session.open('founder', { startLocation: PLAZA });
  w = await standIn(PLAZA, 'pf', { wizard: true, committees: [TESTBED] });
}, 300_000);
afterAll(async () => {
  putBack();
  await synced();
  w.close();
  pm.close();
});

/** A sync reads every pack first: many seconds on a busy machine. */
const sync = (): Promise<CommandResult> => pm.cmd('pack sync trade-hospitality', { timeoutMs: 120_000 });
/** A sync that lands, or what it said. */
async function synced(): Promise<void> {
  const r = await sync();
  expect(r.status, await said(r)).toBe('ok');
}

suite('step 4 — what a player reaches by an address is where it was', () => {
  it('the place, a verb and its help, a wiki page and an emote', async () => {
    expectOk(await w.cmd('look'));
    expect(await said(await w.cmd('help look'))).toMatch(/look/i);
    expectOk(await w.cmd('wiki guide:being-asked'));
    expectOk(await w.cmd(';smile'));
  });

  it('a good left behind is found by its name from another place', async () => {
    await hand(w, '/goods/tools/thing/dotted-slate');
    expectOk(await w.cmd('drop dots'));
    const plaza = await said(await w.cmd('look'));
    expectOk(await w.cmd(`goto ${YARD}`));
    expect(await said(await w.cmd('look')), 'somewhere else').not.toBe(plaza);
    expectOk(await w.cmd('goto dots'));
    expect(await said(await w.cmd('look')), 'back where it lies').toMatch(/slate/i);
  });

  it('a script\'s file is YAML, and the script in it comes out as it was written', async () => {
    put(`documents/msh/hello-${RUN}.msh.yaml`, 'source: |\n  # Hello.\n  def hello {\n    look\n  }\n');
    await synced();
    const script = await editor(w).read('document', `${ROOT}/msh/hello-${RUN}`);
    expect([script.status, script.body.body]).toEqual([200, '# Hello.\ndef hello {\n  look\n}\n']);
  });

  it('a script saved in a person\'s own scripts folder runs by its name', async () => {
    const home = /(\/home\/[^\s/]+)/.exec(await said(await w.cmd('cd ~')))?.[1];
    expect(home, 'a home').toBeDefined();
    const made = await editor(w).write({
      backend: 'document', path: `${home}/scripts/hello${RUN}`, body: `def hello${RUN} {\n  say Hello from ${RUN}.\n}\n`, version: 'new', kind: 'msh',
    });
    expect(made.status, JSON.stringify(made.body)).toBe(200);
    const ran = await w.cmd(`do hello${RUN}`);
    expectOk(ran);
    expect(await said(ran)).toContain(`Hello from ${RUN}.`);
  });
});

suite('step 5 — an edited file goes live from its new place', () => {
  it('a row', async () => {
    const line = `Somebody has scratched ${RUN} on its lid.`;
    const was = readFileSync(join(PACK, SHAKER), 'utf8');
    put(SHAKER, was.replace('cold to the touch.', `cold to the touch. ${line}`));
    expect(readFileSync(join(PACK, SHAKER), 'utf8'), 'the row was edited').toContain(line);
    await synced();
    await hand(w, `${ROOT}/thing/shaker`);
    expect(await said(await w.cmd('look shaker'))).toContain(line);
  });

  it('a document', async () => {
    const rel = 'documents/recipes/press-lemon.recipe.yaml';
    const name = `Pressed lemon ${RUN}`;
    put(rel, readFileSync(join(PACK, rel), 'utf8').replace(/^name:.*$/m, `name: ${name}`));
    await synced();
    const now = await editor(w).read('document', `${ROOT}/recipes/press-lemon`);
    expect(JSON.parse(String(now.body.body))).toMatchObject({ name });
  });
});

suite('step 6 — a file that is wrong stops the pack, by name', () => {
  it.each([
    ['documents/desserts/nameless.yaml', 'name: Nameless\n', 'documents/desserts/nameless.yaml does not say its kind. Name it nameless.<kind>.yaml.'],
    ['documents/thing/stool.yaml', 'class: /platform/thing/Thing\ndata: {}\n', 'documents/thing/stool.yaml does not say its kind. Name it stool.<kind>.yaml.'],
  ])('%s', async (rel, text, line) => {
    put(rel, text);
    const r = await sync();
    expect(r.status).not.toBe('ok');
    expect(await said(r)).toContain(line);
    rmSync(join(PACK, rel));
    before.delete(join(PACK, rel));
    // What was installed stands, and the pack syncs again once the file is gone.
    expectOk(await w.cmd('look'));
    await synced();
  });
});

suite('step 6b — the folder is the author’s, the kind is said', () => {
  it('a recipe in a folder of its author’s own is a recipe, at that address', async () => {
    const some = readFileSync(join(PACK, 'documents/recipes/press-lemon.recipe.yaml'), 'utf8')
      .replace(/^name:.*$/m, `name: Tart ${RUN}`)
      .replace(/^keywords:.*$/m, `keywords: [tart-${RUN}]`);
    put(`documents/desserts/summer/tart-${RUN}.recipe.yaml`, some);
    await synced();
    const tart = await editor(w).read('document', `${ROOT}/desserts/summer/tart-${RUN}`);
    expect([tart.status, (tart.body.documentKind as { name: string }).name]).toEqual([200, 'recipe']);
  });

  it('the editor makes a document only when told its kind, in the folder asked', async () => {
    const e = editor(w);
    const path = `${TESTBED}/shelf/notes-${RUN}`;
    const fields = { backend: 'document', path, body: JSON.stringify({ title: 'Notes', lines: ['One.'] }), version: 'new' };
    const untold = await e.write(fields);
    expect(untold.status).not.toBe(200);
    expect(JSON.stringify(untold.body)).toContain('Nothing was saved: say what kind of document it is.');
    expect((await e.read('document', path)).status, 'nothing was kept').toBe(404);

    expect((await e.write({ ...fields, kind: 'text' })).status).toBe(200);
    const made = await e.read('document', path);
    expect([made.status, (made.body.documentKind as { name: string }).name]).toEqual([200, 'text']);
  });
});
