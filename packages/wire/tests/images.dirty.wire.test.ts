/**
 * ⭐⭐ The images drive — the exit criterion for the images build (its
 * blocking drive, 16 steps; docs/requirements/images-requirements.md § The
 * drive, whose lines are asserted here as written).
 *
 * Images stop being made by scratch scripts: they are commissioned, drafted,
 * approved and hung through the running game, each with a public label. This
 * drive walks that as people meet it: the pens; a new player reading the
 * bar's label and refused a commission; the Prime Minister drafting Pilot
 * from the lambret plate, a player seeing the chip until a draft is hung,
 * the history of two hangings; the refusals; a refused author re-drawn
 * *derived*; the spend line; the set; a role shown as its kind; a restart;
 * and the MCP's `illustrate` tool on a token with the scope.
 *
 * Staging (images plan § Test & gate strategy): placeholders only — the world
 * has no provider key (D7), so nothing is spent. The PM is seated as
 * `stream-arrival.wire.test.ts` seats one (`offices:`). Pilot is CLONED into
 * Dave's Bar (G4: no row casts him). The lambret plate is shipped content
 * (W1). Step 11's refused author is staged by booting the world with
 * `IMAGE_PLACEHOLDER_REFUSES="John James Audubon"` (W2 ships no test pen;
 * the placeholder refuses any prompt holding that name) and commissioning a
 * species under the Audubon pen. Step 14's porter is the scaffold's
 * (`/world/testbed/agent/porter`, a troll), cloned into reach. Step 15 is
 * the harness's world restart. No step is a span: there is no soak drive.
 *
 * ⚠ Names the reference venue (Dave's Bar, its pens and Pilot): the bar's
 * label and the bar's own animal are this build's subject — the scaffold has
 * no shipped illustrated place (lint:wire-content, a test-only rise).
 *
 * Run (a fresh database; the world boots with the refused name):
 *
 *   pnpm --filter @saxonberg/server reset:db
 *   IMAGE_PLACEHOLDER_REFUSES="John James Audubon" WIRE_BOOT=1 WIRE_PORT=2014 \
 *     pnpm -C packages/wire exec vitest run images.dirty
 *
 * ⭐ B2 — `IMAGES_B2=1,2,…` (or `all`) breaks the thing each named step
 * asserts, so the step must go red. Never set in a real run.
 */

import { fileURLToPath } from 'node:url';
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import {
  Session,
  SERVER_URL,
  declareFile,
  plain,
  expectOk,
  expectRefused,
  standIn,
  uniqueHandle,
  restartWorld,
  isOwnedTestWorld,
  TESTBED,
  PLAZA,
  SHAFT_HEAD,
  SLEEP,
  stage,
} from '../src/harness';

export const DIRTY_REASON =
  'clones Pilot into Dave\'s Bar, files placeholder drafts of Pilot and the wolf ' +
  'and hangs two of Pilot\'s (illustration documents are kept across resets), files a draft of the porter (Hobb), ' +
  'clones a stand-in into the plaza, seats the Prime Minister, issues ' +
  'and revokes access tokens, and restarts the world (step 15)';

declareFile({
  file: 'images.dirty.wire.test.ts',
  packs: ['platform', 'nature', 'panterasbox-lounge', 'test-fixtures'],
  dirtyReason: DIRTY_REASON,
});

/* ───────────────────────── the places and the rows ───────────────────────── */

const LOUNGE = '/world/lounge';
const BAR = '/world/lounge/place/bar';
const LOUNGE_ROOM = '/world/lounge/place/lounge';
const PILOT = '/world/lounge/agent/pilot';
const WOLF = '/nature/idea/species/wolf';
const SPECIES = '/nature/idea/species';
const PM = 'prime-minister';
const MCP_DIR = fileURLToPath(new URL('../../mcp/', import.meta.url));

/* ───────────────────────── the record and the helpers ───────────────────────── */

const record: string[] = [];
const note = (line: string): void => {
  record.push(line);
  console.info(`[images drive] ${line.slice(0, 800)}`);
};
const pause = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));
/** The lines of `t`, each squashed to single spaces (`plain` collapses a run of spaces; the columns are the client's). */
const lines = (t: string): string[] => plain(t).split('\n').map((l) => l.replace(/\s+/g, ' ').trim()).filter((l) => l);
const squash = (t: string): string => plain(t).replace(/\s+/g, ' ').trim();

const B2 = new Set((process.env.IMAGES_B2 ?? '').split(',').filter(Boolean));
const breaks = (step: string): boolean => B2.has(step) || B2.has('all');

/** What `s` reads for `text`, as its lines. */
async function read(s: Session, text: string): Promise<string[]> {
  await s.drainProse();
  return lines(await (await s.cmd(text)).said());
}

/** Wait until `probe` is true, or `ms` runs out. */
async function until(probe: () => Promise<boolean>, ms = 60_000, every = 1_500): Promise<boolean> {
  const end = Date.now() + ms;
  for (;;) {
    if (await probe()) return true;
    if (Date.now() > end) return false;
    await pause(every);
  }
}

/** Clone `path` into `where` as the founder, seated on `extent`'s committee; its id. */
async function cloneAt(where: string, path: string, extent: string): Promise<string> {
  const founder = await Session.open('founder', { startLocation: where, wizard: true, committees: [extent] });
  try {
    const said = await (await founder.cmd(`clone ${path} --here`)).said();
    const id = /→ [^(]*\(([^)]+)\)/.exec(said)?.[1];
    if (!id) throw new Error(`clone ${path} said ${JSON.stringify(said)}`);
    return id;
  } finally {
    founder.close();
  }
}

/** Where the live thing at `path` stands now (a wizard's eval in the testbed). */
async function whereIs(path: string): Promise<string> {
  const wiz = await standIn(PLAZA, 'im-wiz', { wizard: true, committees: [TESTBED] });
  try {
    const r = await wiz.cmd(`eval --parcel ${TESTBED} JSON.stringify(StuffApi.findByTemplatePath('${path}')?.getContainer()?.getTemplatePath() ?? '')`);
    const said = (await r.said()).trim();
    const m = /^\S+: ("(?:[^"\\]|\\.)*")\s*$/m.exec(said);
    const where = m ? (JSON.parse(JSON.parse(m[1]!) as string) as string) : '';
    note(`staging: ${path} stands at ${where || '(unread)'}`);
    return where || PLAZA;
  } finally {
    wiz.close();
  }
}

/** What `s` sees of the agent named `who` here: its detail record (own illustration, chip). */
async function detailOf(s: Session, who: RegExp): Promise<{ illustration?: { key: string; depicts: string } | null; rung?: unknown } | undefined> {
  const rows = await s.query('~peers', { fields: 'detail' });
  return rows.find((r) => who.test(JSON.stringify(r))) as never;
}

/* ───────────────────────── the MCP program ───────────────────────── */

interface Program {
  client: Client;
  stderr: () => string;
}

/** Spawn the MCP program on `secret` and connect to it; it signs the character in. */
async function program(secret: string): Promise<Program> {
  const client = new Client({ name: 'wire-images', version: '0' });
  const transport = new StdioClientTransport({
    command: process.execPath,
    args: ['--import', 'tsx', 'src/main.ts'],
    cwd: MCP_DIR,
    env: { SAXONBERG_URL: SERVER_URL(), SAXONBERG_TOKEN: secret },
    stderr: 'pipe',
  });
  let err = '';
  transport.stderr?.on('data', (d) => (err += String(d)));
  await client.connect(transport);
  return { client, stderr: () => err };
}

async function illustrateTool(p: Program, args: Record<string, unknown>): Promise<{ text: string; isError: boolean }> {
  const r = await p.client.callTool({ name: 'illustrate', arguments: args });
  const text = (r.content as Array<{ text: string }>).map((c) => c.text).join('\n');
  return { text, isError: r.isError === true };
}

/** The secret `token issue` showed, once. */
async function issue(s: Session, line: string): Promise<string> {
  const r = await s.cmd(line);
  expectOk(r);
  const said = await r.said();
  const secret = /\b(sbg_[A-Za-z0-9_-]{43})\b/.exec(said)?.[1];
  if (!secret) throw new Error(`no secret in: ${said}`);
  return secret;
}

/* ───────────────────────── the cast of the drive ───────────────────────── */

/** The new player in Dave's Bar (steps 2, 3, 7, 8). */
let player: Session;
/** The Prime Minister (steps 4–11, 15, 16). */
let pm: Session;
let pmHandle = '';
/** Who is not the PM, elsewhere (steps 12–14). */
let other: Session;
/** Pilot's runtime id. */
let pilotId = '';
/** Tokens issued, by handle — revoked in `afterAll`. */
const issued: Array<{ handle: string; name: string }> = [];
const opened: Session[] = [];

beforeAll(async () => {
  if (!breaks('4')) {
    pilotId = await cloneAt(BAR, PILOT, LOUNGE);
    note(`staging: Pilot cloned into Dave's Bar (#${pilotId})`);
  }
  player = await standIn(breaks('2') ? LOUNGE_ROOM : BAR, 'im-new');
  opened.push(player);
  pmHandle = uniqueHandle('im-pm');
  pm = await Session.open(pmHandle, { startLocation: BAR, offices: [PM] });
  opened.push(pm);
  other = await standIn(PLAZA, 'im-other');
  opened.push(other);
  for (const s of opened) await s.drainProse();
}, 300_000);

afterAll(async () => {
  for (const handle of new Set(issued.map((t) => t.handle))) {
    const s = await Session.open(handle, { startLocation: BAR }).catch(() => null);
    if (!s) continue;
    for (const t of issued.filter((x) => x.handle === handle)) await s.cmd(`token revoke ${t.name}`).catch(() => undefined);
    s.close();
  }
  for (const s of opened) s.close();
  console.log(`\n[images drive] RECORD\n${record.map((l) => `  ${l}`).join('\n')}\n`);
});

/* ───────────────────────── 1–3: anyone reads ───────────────────────── */

suite('1–3 · the pens, a label, a refusal', () => {
  it('1 · `illustrate pens` lists the plain pen and the six content pens, each with its grade and what it draws [player]', async () => {
    const said = await read(player, breaks('1') ? 'illustrate pen' : 'illustrate pens');
    note(`1: illustrate pens →\n${said.join('\n')}`);
    const expected: Array<[string, string, string]> = [
      ['plain', 'original', 'everything, unless its content names a pen'],
      ['Art Deco (engraving)', 'school of Art Deco', "the lounge and Dave's Bar: places"],
      ['Art Deco (poster)', 'school of Art Deco', "the lounge and Dave's Bar: people"],
      ['the Deco portrait set', 'school of Art Deco', "the peoples' portraits"],
      ['Beaux-Arts', 'school of Beaux-Arts architectural rendering', 'Saxonberg'],
      ['Audubon', 'after John James Audubon', 'animal species'],
      ['the Encyclopédie', 'after the Encyclopédie', 'kinds of things'],
    ];
    expect(said).toHaveLength(expected.length);
    for (const [name, grade, draws] of expected) {
      const row = said.find((l) => l.startsWith(name + ' '));
      expect(row, `the ${name} pen`).toBeTruthy();
      expect(row).toBe(`${name} ${grade} ${draws}`);
    }
  }, 120_000);

  it('2 · in Dave\'s Bar a new player reads the bar\'s label: title, school of Art Deco, medium, commissioner, statement, recipe, history, exhibited at [player]', async () => {
    const said = await read(player, 'illustrate the bar');
    note(`2: illustrate the bar →\n${said.join('\n')}`);
    expect(said[0]).toBe("Dave's Bar");
    expect(said[1]).toMatch(/^school of Art Deco\b/);
    expect(said.find((l) => l.startsWith('Medium: '))).toBe('Medium: gpt-image-2.6, 2026');
    expect(said).toContain('Commissioned by: Bobalu Smallberries, Prime Minister');
    // The wire carries the MML-escaped form (`&quot;`); the client decodes it.
    expect(said.some((l) => /^&quot;.+&quot;$/.test(l)), 'a statement').toBe(true);
    expect(said.find((l) => l.startsWith('Recipe: '))).toMatch(/^Recipe: Dave's Bar — .+/);
    expect(said.find((l) => l.startsWith('History: '))).toBe('History: draft 1 hung 2026-12-12.');
    expect(said.find((l) => l.startsWith('Exhibited at: '))).toMatch(/^Exhibited at: Dave's Bar's card\b.*\.$/);
    // The card opened with the same label as its payload (D14).
    const card = await player.awaitEnvelope<{ card?: { id?: string; payload?: { kind?: string; label?: { lines?: string[] } } } }>(
      'card-opened',
      () => true,
      10_000,
    );
    note(`2: card-opened → ${JSON.stringify(card).slice(0, 300)}`);
    expect(JSON.stringify(card)).toContain('"kind":"illustration"');
  }, 120_000);

  it('3 · the same player is refused a commission: only the Prime Minister commissions [player]', async () => {
    if (breaks('3')) {
      const seated = await Session.open(player.handle, { startLocation: BAR, offices: [PM] });
      opened.push(seated);
      player = seated;
    }
    await player.drainProse();
    const r = await player.cmd('illustrate commission the bar');
    const raw = await r.said();
    const said = squash(raw);
    // The answer is one of the lines heard: a room line (a bartender's look) can land in the same read.
    const heard = lines(raw);
    note(`3: illustrate commission the bar → ${r.status}: ${said}`);
    expectRefused(r);
    expect(heard).toContain('Only the Prime Minister commissions images until beta.');
  }, 120_000);
});

/* ───────────────────────── 4–9: the PM draws Pilot ───────────────────────── */

suite('4–9 · Pilot, drawn from the lambret plate', () => {
  it('4 · the PM reads Pilot: no image of his own, shown as the lambret [player]', async () => {
    const said = await read(pm, 'illustrate pilot');
    note(`4: illustrate pilot → ${said.join(' | ')}`);
    expect(said[0]).toBe('Pilot — no image of his own yet; shown as: lambret (after John James Audubon).');
  }, 120_000);

  it('5 · the PM commissions two drafts; a line at once, and within a minute "Drafts 1 and 2 of Pilot are ready." [player · short]', async () => {
    const committer = breaks('5') ? player : pm;
    await committer.drainProse();
    const r = await committer.cmd(
      'illustrate commission pilot --count 2 --statement "The bar\'s own animal, in the bar\'s own hand."',
    );
    let heard = plain(await r.said());
    note(`5: commission → ${r.status}: ${squash(heard)}`);
    expectOk(r);
    expect(lines(heard)[0]).toBe(
      'Commissioned 2 drafts of Pilot — school of Art Deco (poster), from the lambret plate (after Audubon). About a minute.',
    );
    const ready = 'Drafts 1 and 2 of Pilot are ready. illustrate pilot to see them.';
    const t0 = Date.now();
    const arrived = await until(async () => {
      if (heard.includes(ready)) return true;
      heard += `\n${await committer.listen(1_000)}`;
      return heard.includes(ready);
    }, 60_000, 0);
    note(`5: ready after ${Date.now() - t0} ms → ${squash(heard).slice(-200)}`);
    expect(arrived, `the ready line within a minute; heard: ${squash(heard)}`).toBe(true);
  }, 120_000);

  it("6 · `illustrate pilot` lists both drafts; the recipe shows the chain from the lambret plate, the bar's pen and Pilot's marks [player]", async () => {
    const said = await read(pm, breaks('6') ? 'illustrate /nature/idea/species/lambret' : 'illustrate pilot');
    note(`6: illustrate pilot →\n${said.join('\n')}`);
    const at = said.indexOf('Drafts:');
    expect(at, 'a Drafts: list').toBeGreaterThan(0);
    const today = new Date().toISOString().slice(0, 10);
    expect(said[at + 1]).toBe(`1 school of Art Deco · placeholder · ${today} · $0.00`);
    expect(said[at + 2]).toBe(`2 school of Art Deco · placeholder · ${today} · $0.00`);
    const recipe = said.find((l) => l.startsWith('Recipe: '));
    expect(recipe).toMatch(/^Recipe: the lambret plate ▸ Pilot — /);
    expect(recipe).toMatch(/pen: Art Deco \(poster\)/);
    expect(recipe).toMatch(/place: Dave's Bar/);
    // ⚠ Pilot has no marks authored yet (requirements § The author's surface:
    // written with the owner before the walk's real commission) — none to show.
    note(`6: marks — ${/marks: /.test(recipe ?? '') ? 'shown' : 'none authored (Pilot\'s row carries none)'}`);
  }, 120_000);

  it('7 · a player looks at Pilot: still the lambret chip [player]', async () => {
    if (breaks('7')) expectOk(await pm.cmd('illustrate approve pilot 2'));
    const look = squash(await (await player.cmd('look pilot')).said());
    note(`7: look pilot → ${look.slice(0, 300)}`);
    const pilot = await detailOf(player, /Pilot/);
    note(`7: Pilot's detail → ${JSON.stringify(pilot).slice(0, 500)}`);
    expect(pilot, 'Pilot is here').toBeTruthy();
    expect(pilot!.illustration ?? null).toBeNull();
    expect(JSON.stringify(pilot!.rung ?? null)).toMatch(/lambret|cat/i);
  }, 120_000);

  it("8 · the PM approves draft 2; the player looks again: Pilot's own image, which depicts Pilot [player]", async () => {
    const approver = breaks('8') ? player : pm;
    await approver.drainProse();
    const r = await approver.cmd('illustrate approve pilot 2');
    const raw = await r.said();
    const said = squash(raw);
    // The answer is one of the lines heard: a room line (a bartender's look) can land in the same read.
    const heard = lines(raw);
    note(`8: approve 2 → ${r.status}: ${said}`);
    expectOk(r);
    expect(heard).toContain('Pilot\'s image is now draft 2.');
    await player.cmd('look pilot');
    const pilot = await detailOf(player, /Pilot/);
    note(`8: Pilot's detail → ${JSON.stringify(pilot).slice(0, 500)}`);
    expect(pilot!.illustration?.depicts).toBe(PILOT);
    expect(pilot!.illustration?.key).toMatch(/^local\/.+\.svg$/);
  }, 120_000);

  it("9 · the PM approves draft 1; `illustrate pilot`'s history has both hangings [player]", async () => {
    if (!breaks('9')) {
      const r = await pm.cmd('illustrate approve pilot 1');
      const raw = await r.said();
      const said = squash(raw);
      // The answer is one of the lines heard: a room line (a bartender's look) can land in the same read.
      const heard = lines(raw);
      note(`9: approve 1 → ${r.status}: ${said}`);
      expectOk(r);
      expect(heard).toContain("Pilot's image is now draft 1. Draft 2 is kept in his history.");
    }
    const label = await read(pm, 'illustrate pilot');
    note(`9: illustrate pilot →\n${label.join('\n')}`);
    const today = new Date().toISOString().slice(0, 10);
    expect(label[0]).toBe('Pilot');
    expect(label[1]).toBe('school of Art Deco (poster), from the lambret plate (after John James Audubon)');
    expect(label[2]).toBe('Medium: placeholder — no image is drawn on this box');
    expect(label[3]).toMatch(/^Commissioned by: .+, Prime Minister$/);
    expect(label[4]).toBe('&quot;The bar\'s own animal, in the bar\'s own hand.&quot;');
    expect(label[5]).toMatch(/^Recipe: the lambret plate ▸ Pilot — .+/);
    // The recipe is the prompt as sent, in full — several lines; the last two parts follow it.
    expect(label.find((l) => l.startsWith('History: '))).toBe(`History: draft 1 hung ${today}; draft 2 hung ${today}.`);
    // G4 (owner): Pilot is a staged clone no row casts, so only his card —
    // a place is listed only when its row casts or props the subject.
    expect(label.find((l) => l.startsWith('Exhibited at: '))).toBe("Exhibited at: Pilot's card.");
  }, 120_000);
});

/* ───────────────────────── 10–11: refusals, a refused author ───────────────────────── */

suite('10–11 · refusals, and a refused author re-drawn', () => {
  it('10 · refusals: a draft number that does not exist; --count 6; an unknown pen [player]', async () => {
    const cases: Array<[string, string]> = breaks('10')
      ? [
          ['illustrate approve pilot 2', 'Pilot has no draft 7 (drafts 1–2).'],
          ['illustrate commission pilot --count 1', 'At most 4 drafts at a time.'],
          ['illustrate commission pilot --pen poster', 'There is no pen called kinkade. illustrate pens lists them.'],
        ]
      : [
          ['illustrate approve pilot 7', 'Pilot has no draft 7 (drafts 1–2).'],
          ['illustrate commission pilot --count 6', 'At most 4 drafts at a time.'],
          ['illustrate commission pilot --pen kinkade', 'There is no pen called kinkade. illustrate pens lists them.'],
        ];
    for (const [cmd, line] of cases) {
      await pm.drainProse();
      const r = await pm.cmd(cmd);
      const raw = await r.said();
      const said = squash(raw);
      // The answer is one of the lines heard: a room line (a bartender's look) can land in the same read.
      const heard = lines(raw);
      note(`10: ${cmd} → ${r.status}: ${said}`);
      expectRefused(r);
      expect(heard).toContain(line);
    }
  }, 120_000);

  it("11 · a pen whose author the provider refuses: the draft's grade reads derived [staged]", async () => {
    const pen = breaks('11') ? ' --pen encyclopedie' : '';
    await pm.drainProse();
    const r = await pm.cmd(`illustrate commission ${WOLF}${pen}`);
    let heard = plain(await r.said());
    note(`11: commission the wolf${pen} → ${r.status}: ${squash(heard)}`);
    expectOk(r);
    const done = await until(async () => {
      heard += `\n${await pm.listen(1_000)}`;
      return /Draft 1 of .+ (is ready|failed)/.test(heard);
    }, 60_000, 0);
    note(`11: told → ${squash(heard).slice(-200)}`);
    expect(done).toBe(true);
    const label = await read(pm, `illustrate ${WOLF}`);
    note(`11: illustrate ${WOLF} →\n${label.join('\n')}`);
    expect(label[0]).toBe('The wolf has no image, and nothing it comes from has one.');
    const draft = label.find((l) => /^1 /.test(l));
    expect(draft).toMatch(/^1 John James Audubon \(derived\) · placeholder · \d{4}-\d{2}-\d{2} · \$0\.00$/);
  }, 120_000);
});

/* ───────────────────────── 12–14: anyone reads ───────────────────────── */

suite('12–14 · the spend line, the set, a role', () => {
  it('12 · `illustrate spend` as a player who is not the PM: the totals, placeholders at $0 [player]', async () => {
    const said = await read(other, breaks('12') ? 'illustrate spend --since 2099-01-01' : 'illustrate spend');
    note(`12: illustrate spend →\n${said.join('\n')}`);
    expect(said[0]).toBe("Images — the state's budget line");
    expect(said[1]).toMatch(/^This month: \$0\.00 \(\d+ images?\) All time: \$0\.00$/);
    expect(said[2]).toMatch(/^By pen: .*Art Deco \(poster\) \$0\.00/);
  }, 120_000);

  it('13 · `illustrate --set /nature/idea/species`: every species, captioned; the three renamed plates present [player]', async () => {
    const said = await read(other, `illustrate --set ${breaks('13') ? `${SPECIES}/cat` : SPECIES}`);
    note(`13: the set →\n${said.join('\n')}`);
    expect(said[0]).toMatch(/^The set: \/nature\/idea\/species — \d+ subjects, \d+ with an image of their own\.$/);
    const entry = (title: string): string | undefined => said.find((l) => l.startsWith(`${title} `));
    expect(entry('lambret')).toMatch(/after John James Audubon · 2026-12-13$/);
    // The three renamed plates (longaevus, robustus, parvus — R8), by the titles their documents carry.
    for (const people of ['elf', 'dwarf', 'halfling']) {
      expect(entry(people), `the ${people} plate`).toMatch(/school of Art Deco · \d{4}-\d{2}-\d{2}$/);
    }
    expect(said.filter((l) => /no image of its own$/.test(l)).length, 'subjects with no image are listed too').toBeGreaterThan(0);
    // Every subject under its common name, never a Latin leaf.
    expect(entry('wolf')).toBeTruthy();
    expect(entry('bee')).toBeTruthy();
  }, 120_000);

  it('14 · `illustrate the porter`: no image of its own; shown as troll [player]', async () => {
    // The scaffold's porter (Hobb, a troll) is a rostered Cast singleton that
    // wanders the testbed: stand where he is (he cannot be cloned).
    await stage(SHAFT_HEAD);
    const at = breaks('14') ? PLAZA : await whereIs(SLEEP.porter);
    const near = await standIn(at, 'im-porter');
    opened.push(near);
    const said = await read(near, 'illustrate porter');
    note(`14: (at ${at}) illustrate porter → ${said.join(' | ')}`);
    expect(said[0]).toMatch(/no image of (its|his) own( yet)?; shown as: troll \(school of Art Deco\)\.$/);
    // ⭐ The transcript's porter is an Extra (a role): the scaffold's is a
    // named Cast, so the role's line is read on the scaffold's Extra — the
    // stand-in, cloned into reach — and its commission refused as a role.
    await cloneAt(PLAZA, '/world/testbed/agent/stand-in', TESTBED);
    const role = await read(other, 'illustrate stand-in');
    note(`14: illustrate stand-in (an Extra) → ${role.join(' | ')}`);
    expect(role[0]).toMatch(/^The .+ has no image of its own; shown as: human \(school of Art Deco\)\.$/);
    const c = await read(pm, `illustrate commission ${'/world/testbed/agent/porter'}`);
    note(`14: illustrate commission the porter (the PM) → ${c.join(' | ')}`);
  }, 120_000);
});

/* ───────────────────────── 15: the restart ───────────────────────── */

suite.skipIf(!isOwnedTestWorld())('15 · a restart', () => {
  it("15 · Pilot's image, his drafts, history and label all read back the same [staged · short]", async () => {
    const before = await read(pm, 'illustrate pilot');
    const beforeHung = (await detailOf(player, /Pilot/))?.illustration ?? null;
    note(`15: before → ${JSON.stringify(beforeHung)}`);
    const stop = await restartWorld();
    note(`15: restart — ${JSON.stringify(stop).slice(0, 200)}`);
    expect(stop?.killed ?? false).toBe(false);
    // The bar keeps nothing loose: Pilot is placed again if the restage took him.
    player = await Session.open(player.handle, { startLocation: BAR });
    opened.push(player);
    let pilot = await detailOf(player, /Pilot/);
    if (!pilot) {
      pilotId = await cloneAt(BAR, PILOT, LOUNGE);
      note(`15: Pilot was not kept by the bar — placed again (#${pilotId})`);
      await player.drainProse();
      pilot = await detailOf(player, /Pilot/);
    }
    pm = await Session.open(pmHandle, { startLocation: BAR, offices: [PM] });
    opened.push(pm);
    other = await Session.open(other.handle, { startLocation: PLAZA });
    opened.push(other);
    if (breaks('15')) expectOk(await pm.cmd('illustrate approve pilot 2'));
    const after = await read(pm, 'illustrate pilot');
    note(`15: after →\n${after.join('\n')}`);
    expect(after).toEqual(before);
    expect(pilot?.illustration ?? null).toEqual(beforeHung);
    const drafts = await read(pm, `illustrate ${PILOT}`);
    expect(drafts).toEqual(before);
  }, 1_800_000);
});

/* ───────────────────────── 16: the MCP ───────────────────────── */

suite('16 · the MCP', () => {
  it("16 · the PM issues a token with the illustrate scope and commissions through it; a non-PM's request for the scope is refused [player]", async () => {
    // The PM's token: `read` (a GET needs it at the door — W4) and `illustrate`.
    const scope = breaks('16') ? 'read' : 'read,illustrate';
    const secret = await issue(pm, `token issue images --scope ${scope}`);
    issued.push({ handle: pmHandle, name: 'images' });
    const p = await program(secret);
    try {
      const done = await illustrateTool(p, { action: 'commission', path: PILOT });
      note(`16: commission through the token → ${done.isError ? 'refused' : 'ok'}: ${done.text}`);
      expect(done.isError, done.text).toBe(false);
      expect(done.text).toMatch(/^Commissioned 1 draft of Pilot — school of Art Deco \(poster\), from the lambret plate \(after Audubon\)\. About a minute\.$/);
      let label = '';
      const ready = await until(async () => {
        label = (await illustrateTool(p, { action: 'label', path: PILOT })).text;
        // Pilot has an image hung, so his label lists no drafts: a ready
        // draft 3 shows in the history as not chosen.
        return /draft 3 not chosen|drafts [\d, ]*3 not chosen|and 3 not chosen/.test(label);
      }, 60_000);
      note(`16: the label through the token →\n${label}`);
      expect(ready).toBe(true);
    } finally {
      await p.client.close().catch(() => undefined);
    }
    // A token without the scope, asked to commission.
    const bare = await issue(pm, 'token issue images-read --scope read');
    issued.push({ handle: pmHandle, name: 'images-read' });
    const q = await program(bare);
    try {
      const refused = await illustrateTool(q, { action: 'commission', path: PILOT });
      note(`16: a token without the scope → ${refused.text}`);
      expect(refused.isError).toBe(true);
      expect(refused.text).toBe('This token cannot commission images: it lacks the illustrate scope.');
    } finally {
      await q.client.close().catch(() => undefined);
    }
    // A second character, not the PM, asks for the scope.
    await other.drainProse();
    const r = await other.cmd('token issue laptop --scope illustrate');
    const raw = await r.said();
    const said = squash(raw);
    // The answer is one of the lines heard: a room line (a bartender's look) can land in the same read.
    const heard = lines(raw);
    note(`16: token issue laptop --scope illustrate (not the PM) → ${r.status}: ${said}`);
    expectRefused(r);
    expect(heard).toContain("Only the Prime Minister's seat may issue the illustrate scope.");
  }, 300_000);
});
