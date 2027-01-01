/**
 * ⭐ Three folders in every pack, driven (the pack-folders build, requirements
 * § The drive). A pack's file is a row, a document or code by where it is and
 * what its name says, its folder is its address, and what is wrong stops the
 * pack by name. Nothing a player reaches by an address moved.
 *
 *   4   what a player reaches by an address still answers: a row, a command's
 *       view and its help, a wiki page, a script, an emote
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
import { PLAZA, SERVER_URL, Session, TESTBED, declareFile, expectOk, plain, standIn } from '../src/harness';
import type { CommandResult } from '../src/harness';

declareFile({
  file: 'pack-folders.dirty.wire.test.ts',
  packs: ['platform', 'test-fixtures', 'wiki-starter', 'expression'],
  dirtyReason: 'syncs edited files of test-fixtures into the world (put back after) and leaves one text a person wrote',
});

const PACK = fileURLToPath(new URL('../../content/test-fixtures/', import.meta.url));
const RUN = Date.now().toString(36);
/** The test pack's own ground, as its manifest says it. */
const ROOT = /^root: *(\S+)/m.exec(readFileSync(join(PACK, 'pack.yaml'), 'utf8'))![1]!;
const PLAZA_FILE = join(PACK, 'elsewhere/world/content/testbed/place/plaza.yaml');

const said = async (r: CommandResult): Promise<string> => plain(await r.said()).replace(/\s+/g, ' ');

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
beforeAll(async () => {
  w = await standIn(PLAZA, 'pf', { wizard: true, committees: [TESTBED] });
}, 300_000);
afterAll(async () => {
  putBack();
  await w.close();
});

const sync = (): Promise<CommandResult> => w.cmd('pack sync test-fixtures');

suite('step 4 — what a player reaches by an address is where it was', () => {
  it('the place, a verb and its help, a wiki page and an emote', async () => {
    expectOk(await w.cmd('look'));
    expect(await said(await w.cmd('help look'))).toMatch(/look/i);
    expectOk(await w.cmd('wiki guide:being-asked'));
    expectOk(await w.cmd(';smile'));
  });

  it('a script\'s file is YAML, and the script in it comes out as it was written', async () => {
    put(`documents/msh/hello-${RUN}.msh.yaml`, 'source: |\n  # Hello.\n  def hello {\n    look\n  }\n');
    expectOk(await sync());
    const script = await editor(w).read('document', `${ROOT}/msh/hello-${RUN}`);
    expect([script.status, script.body.body]).toEqual([200, '# Hello.\ndef hello {\n  look\n}\n']);
  });
});

suite('step 5 — an edited file goes live from its new place', () => {
  it('a row', async () => {
    const line = `Somebody has chalked ${RUN} on the flags.`;
    const was = readFileSync(PLAZA_FILE, 'utf8');
    put('elsewhere/world/content/testbed/place/plaza.yaml', was.replace('    A small paved square.', `    A small paved square. ${line}`));
    expect(readFileSync(PLAZA_FILE, 'utf8'), 'the row was edited').toContain(line);
    expectOk(await sync());
    expect(await said(await w.cmd('look'))).toContain(line);
  });

  it('a document', async () => {
    const title = `Low water ${RUN}`;
    const was = readFileSync(join(PACK, 'documents/texts/low-water.text.yaml'), 'utf8');
    put('documents/texts/low-water.text.yaml', was.replace(/^title:.*$/m, `title: ${title}`));
    expectOk(await sync());
    const now = await editor(w).read('document', `${ROOT}/texts/low-water`);
    expect(JSON.parse(String(now.body.body))).toMatchObject({ title });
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
    expectOk(await sync());
  });
});

suite('step 6b — the folder is the author’s, the kind is said', () => {
  it('a recipe in a folder of its author’s own is a recipe, at that address', async () => {
    const some = readFileSync(join(PACK, 'documents/recipes/lantern.recipe.yaml'), 'utf8')
      .replace(/^name:.*$/m, `name: Tart ${RUN}`)
      .replace(/^keywords:.*$/m, `keywords: [tart-${RUN}]`);
    put(`documents/desserts/summer/tart-${RUN}.recipe.yaml`, some);
    expectOk(await sync());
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
