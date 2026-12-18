/**
 * Paths — the blocking drive, W10's steps (docs/requirements/paths-requirements.md
 * § The drive, "W10 — the wiki"), driven over the real socket. Written apart
 * from `paths.dirty.wire.test.ts` while W8 edits that file; the lead folds
 * these steps into the main drive.
 *
 * - **37** — `wiki /wiki/main/oak` and `wiki oak` read one page. After `wiki
 *   move oak oak-tree`, `wiki oak` still reads it, marked as a redirect.
 *   (37a, paths D18: a species page answers at its path too — `wiki
 *   /wiki/main/dwarf`.)
 * - **38** — Alice (a member, put on the roll by Wren staged as the Guild
 *   Master): `wiki edit moderators-guild:handbook --summary "the watch rota"`
 *   saves revision 2. Carol (not a member — the transcript's Bob is a member
 *   since W3c) is refused, naming the guild. Anyone reads the page, by its
 *   path; the CMS's document tree lists it under `/wiki/moderators-guild` and
 *   refuses a write to it (G8).
 *
 *   pnpm --filter @saxonberg/server reset:db
 *   WIRE_BOOT=1 WIRE_PORT=2041 WIRE_BOOT_TIMEOUT=1800000 \
 *     pnpm -C packages/wire exec vitest run tests/paths-w10.dirty.wire.test.ts
 */

import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, declareFile, uniqueHandle, plain, expectOk, forceDocument, PLAZA, SERVER_URL } from '../src/harness';
import type { CommandResult } from '../src/harness';

export const DIRTY_REASON =
  "renames the starter wiki's oak page, edits the Moderators' Guild's handbook (a revision) and adds a member to " +
  "the guild's roll";

declareFile({
  file: 'paths-w10.dirty.wire.test.ts',
  // `wiki-starter` the oak page; `species-and-names` the dwarf's page;
  // `saxonberg` the guild, its roll, its namespace and the handbook.
  packs: ['platform', 'wiki-starter', 'species-and-names', 'saxonberg', 'compact-law', 'tpa'],
  dirtyReason: DIRTY_REASON,
});

const GUILD = '/guild/moderators';
const ROLL = '/guild/moderators/members';
const AVATAR = '/platform/agent/Avatar/';
const HANDBOOK = 'moderators-guild:handbook';

const squash = (t: string): string =>
  plain(t)
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .replace(/ ([.,;:!?])/g, '$1')
    .trim();

async function say(s: Session, line: string, ms = 600): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const r = await s.cmd(line);
  const text = squash(`${await r.said()} ${await s.listen(ms).catch(() => '')}`);
  return { r, text };
}

/** Run a command, answering any prompt it raises (the edit's composer) with `answer`. */
async function act(s: Session, text: string, answer: () => unknown): Promise<{ r: CommandResult; text: string }> {
  await s.drainProse();
  s.clearCaptures();
  const pending = s.cmd(text);
  let done = false;
  const settled = pending.then(
    (r) => {
      done = true;
      return r;
    },
    (e: unknown) => {
      done = true;
      throw e;
    },
  );
  while (!done) {
    const p = await s.awaitPrompt(250).catch(() => null);
    if (p === null) continue;
    const id = (p as { promptId?: string }).promptId;
    const asks = (p.outcome?.notes ?? []).some((n) => /^prompt-/.test(n.kind) && !/dismissed|validation-failed/.test(n.kind));
    if (id && asks) s.answerPrompt(id, answer());
  }
  const r = await settled;
  const said = squash(`${await r.said()} ${await s.listen(600).catch(() => '')}`);
  return { r, text: said };
}

function reasonOf(r: CommandResult): string | null {
  for (const n of r.notes as Array<{ kind?: string; reason?: string }>) {
    if (n.kind === 'refused' || n.kind === 'command-rejected' || n.kind === 'controller-rejected' || n.kind === 'validator-failed') {
      return n.reason ?? n.kind ?? null;
    }
  }
  return null;
}

/** One CMS REST call as `s`. */
async function cms(s: Session, method: 'GET' | 'POST', route: string, query: Record<string, string>, body?: unknown): Promise<{ status: number; text: string }> {
  const base = SERVER_URL();
  const headers: Record<string, string> = { cookie: s.cookie };
  if (method === 'POST') {
    const { token } = (await (await fetch(`${base}/api/cms/csrf`, { headers })).json()) as { token: string };
    headers['content-type'] = 'application/json';
    headers['X-CMS-CSRF'] = token;
  }
  const qs = Object.keys(query).length > 0 ? `?${new URLSearchParams(query).toString()}` : '';
  const res = await fetch(`${base}${route}${qs}`, { method, headers, ...(body !== undefined ? { body: JSON.stringify(body) } : {}) });
  return { status: res.status, text: await res.text() };
}

let alice: Session;
let carol: Session;
let wren: Session;
const record: string[] = [];

suite('paths — W10, the wiki by path; the guild handbook (steps 37–38)', () => {
  beforeAll(async () => {
    alice = await Session.open(uniqueHandle('w10-alice'), { startLocation: PLAZA });
    carol = await Session.open(uniqueHandle('w10-carol'), { startLocation: PLAZA });
    wren = await Session.open(uniqueHandle('w10-wren'), { startLocation: PLAZA });
    for (const s of [alice, carol, wren]) expectOk(await s.cmd('introduce'));
    // ⭐ Wren, the Guild Master — staged by a wizard tool, as the main drive
    // stages her (paths W6): the guild house's seating, filed on its election
    // record. Her pen puts Alice on the roll.
    await forceDocument(`${GUILD}/elections/members/1`, 'election', {
      house: 'members',
      n: 1,
      events: [{ kind: 'seated', subject: `${AVATAR}${wren.playerId}`, atS: 0, vote: 0 }],
      wipedWithAccounts: true,
    });
    const added = await say(wren, `group add ${ROLL} ${alice.handle}`);
    expect(added.text.toLowerCase(), added.text).toContain(`${alice.handle.toLowerCase()} is now a member of the moderators' guild.`);
  }, 600_000);

  afterAll(async () => {
    for (const s of [alice, carol, wren]) if (s?.isOpen()) s.close();
    console.log(`\n── paths W10 drive record ──\n${record.join('\n')}\n`);
  }, 120_000);

  it('step 37 [instant · player] — `wiki /wiki/main/oak` and `wiki oak` read one page; after `wiki move oak oak-tree`, `wiki oak` reads it, marked as a redirect', async () => {
    const byPath = await say(carol, 'wiki /wiki/main/oak');
    expectOk(byPath.r);
    const byName = await say(carol, 'wiki oak');
    expectOk(byName.r);
    const head = /Oak \(main:oak, rev (\d+)\)/;
    expect(byPath.text, byPath.text).toMatch(head);
    expect(byName.text, byName.text).toMatch(head);
    expect(head.exec(byPath.text)![1]).toBe(head.exec(byName.text)![1]);

    const moved = await say(carol, 'wiki move oak oak-tree');
    expectOk(moved.r);
    expect(moved.text, moved.text).toContain("Renamed 'oak' to 'oak-tree'. The old name still resolves.");
    const old = await say(carol, 'wiki oak');
    expectOk(old.r);
    expect(old.text, old.text).toMatch(/Oak \(main:oak-tree, rev \d+ — redirected from 'oak'\)/);
    const now = await say(carol, 'wiki /wiki/main/oak-tree');
    expect(now.text, now.text).toMatch(/Oak \(main:oak-tree, rev \d+\)/);
    expect(now.text, now.text).not.toContain('redirected');

    // 37a (paths D18) — a species page answers at its path.
    const dwarf = await say(carol, 'wiki /wiki/main/dwarf');
    expectOk(dwarf.r);
    expect(dwarf.text, dwarf.text).toMatch(/Dwarf \(main:dwarf, rev \d+\)/);
    record.push(
      `37 green: "${byPath.text.slice(0, 60)}" = "${byName.text.slice(0, 60)}" · "${moved.text}" · "${old.text.slice(0, 80)}" · 37a "${dwarf.text.slice(0, 50)}"`,
    );
  }, 180_000);

  it('step 38 [instant · player] — Alice (a member) saves revision 2 of the handbook; Carol is refused naming the guild; anyone reads it, by its path and in the CMS', async () => {
    const saved = await act(alice, `wiki edit ${HANDBOOK} --summary "the watch rota"`, () =>
      "# The Moderators' Handbook\n\n## The watch rota {#the-watch-rota}\n\nTwo members on the floor at every Court Day.\n",
    );
    expectOk(saved.r);
    expect(saved.text, saved.text).toContain(`Saved revision 2 of ${HANDBOOK}.`);

    const refused = await say(carol, `wiki edit ${HANDBOOK}`);
    expect(refused.r.status, refused.text).not.toBe('ok');
    expect(reasonOf(refused.r), refused.text).toBe('wiki-denied');
    expect(refused.text, refused.text).toContain(`Only members of the Moderators' Guild may edit ${HANDBOOK}.`);

    const read = await say(carol, 'wiki /wiki/moderators-guild/handbook');
    expectOk(read.r);
    expect(read.text, read.text).toContain(`The Moderators' Handbook (${HANDBOOK}, rev 2)`);
    expect(read.text, read.text).toContain('Two members on the floor at every Court Day.');

    // The CMS's document tree, by path — read-only (G8).
    const tree = await cms(carol, 'GET', '/api/cms/tree', { backend: 'document', path: '/wiki/moderators-guild' });
    expect(tree.status, tree.text).toBe(200);
    expect(tree.text, tree.text).toContain('/wiki/moderators-guild/handbook');
    const source = await cms(carol, 'GET', '/api/cms/read', { backend: 'document', path: '/wiki/moderators-guild/handbook' });
    expect(source.status, source.text).toBe(200);
    expect(source.text, source.text).toContain('The watch rota');
    const version = (JSON.parse(source.text) as { version?: string }).version ?? 'new';
    const write = await cms(alice, 'POST', '/api/cms/write', {}, {
      backend: 'document',
      path: '/wiki/moderators-guild/handbook',
      body: 'vandal',
      version,
    });
    expect(write.status, write.text).not.toBe(200);
    expect(write.text, write.text).toContain('read-only here');
    record.push(
      `38 green: "${saved.text}" · "${refused.text}" · "${read.text.slice(0, 70)}" · CMS tree ${tree.status}, read ${source.status}, write ${write.status} "${write.text.slice(0, 120)}"`,
    );
  }, 180_000);
});
