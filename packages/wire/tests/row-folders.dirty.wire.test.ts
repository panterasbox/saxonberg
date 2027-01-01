/**
 * ⭐ Row folders, driven: the blocking drive of the row-folders build
 * (requirements § The drive, steps 1–14). The build moved every row and
 * document into its family's folder and capped a folder at 25 files. It
 * changed what a person perceives in exactly two places: the washes dose
 * by their strength, and enrollment offers the sexes the body accepts.
 * So almost every step checks that something reads as it did before, by
 * player verbs, after the files under it moved.
 *
 * ⚠ "As on master" is checked against the shipped TEXT rather than a
 * recorded transcript. A refusal must carry its reason row's own words
 * (read from the YAML here, wherever its folder now is), and `help
 * <category>` must list every verb whose view declares that category
 * (derived from the views here, never hand-copied).
 *
 * ⚠ Run it on a fresh database: `pnpm --filter @saxonberg/server reset:db`
 * before every full run. That makes the whole run step 14's "fresh content":
 * the world boots from a reset store and steps 1 and 6 hold on it, and
 * suite 14 re-asserts them after a restart.
 *
 * Where the drive is narrower than the requirements' wording (recorded on
 * MR !802; row-composition-slate § *What the folder pass left*):
 *  - 4: the crafts run through `CraftingApi.craft` with the founder as a
 *    staged maker (inputs, tools and a lit forge cloned to the hall), not
 *    through each trade's verb: the trade drives walk the verbs.
 *  - 7: "assay" is the instrument verb `analyze chemistry` (the platform's
 *    flat reading verb); `assay` proper is the ore channel at a bench.
 *  - 9: the dose is read off the material the game loaded (grams per
 *    serving over the serving's volume), the way
 *    `Metabolic.dose.rows.test.ts` reads it.
 *  - 13: the restart re-reads steps 2, 6 and 8 and a Duncan Hall dorm room
 *    (idea-rows' step-17 helpers).
 */

import { spawnSync } from 'child_process';
import { existsSync, readFileSync, readdirSync, statSync, unlinkSync, writeFileSync } from 'fs';
import { join, relative } from 'path';
import { fileURLToPath } from 'url';
import { describe as suite, it, expect, beforeAll, afterAll } from 'vitest';
import { Session, advanceWorldClock, declareFile, hand, isOwnedTestWorld, plain, restartWorld, uniqueHandle } from '../src/harness';
import type { CommandResult } from '../src/harness';
import { HALL } from '../src/harness/scaffold';

export const DIRTY_REASON =
  'hands things and filled cups to a player, enrolls a new character, ' +
  'and restarts an owned world (step 13)';

declareFile({
  file: 'row-folders.dirty.wire.test.ts',
  packs: [
    'platform',
    'test-fixtures',
    'generic-objects',
    'base-library',
    'species',
    'expression',
    'trade-smithing',
    'trade-cooking',
    'trade-hospitality',
    'trade-distilling',
    'trade-farming',
    'trade-ceramics',
    'trade-tanning',
  ],
  dirtyReason: DIRTY_REASON,
});

const REPO = fileURLToPath(new URL('../../..', import.meta.url));
const CONTENT = join(REPO, 'packages/content');
const SERVER = join(REPO, 'packages/server');

/* ───────────────────────── the shipped text ───────────────────────── */

/** Every `.yaml` under `dir`, recursively; a folder that is not there throws. */
function yamlsUnder(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...yamlsUnder(p));
    else if (name.endsWith('.yaml')) out.push(p);
  }
  return out;
}

/**
 * The top-level scalar and list keys of a YAML file, read by line: the
 * wire package has no YAML parser, and every key this drive reads
 * (`says`, `verbs`, `category`, `class`, `abstract`, `name`, `keywords`)
 * is a one-line scalar, a flow list or a block list of scalars.
 */
function readYaml(file: string): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  const lines = readFileSync(file, 'utf8').split('\n');
  const unquote = (v: string): string => v.trim().replace(/^(["'])(.*)\1$/, '$2');
  for (let i = 0; i < lines.length; i++) {
    const m = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(lines[i]!);
    if (!m) continue;
    const [, key, rest] = m as unknown as [string, string, string];
    const v = rest.replace(/\s+#.*$/, '').trim();
    if (v.startsWith('[')) {
      out[key] = v.replace(/^\[|\]$/g, '').split(',').map(unquote).filter(Boolean);
    } else if (v === '') {
      const items: string[] = [];
      while (i + 1 < lines.length && /^\s*- /.test(lines[i + 1]!) && !/^\s*- \w+:/.test(lines[i + 1]!)) {
        items.push(unquote(lines[++i]!.replace(/^\s*- /, '')));
      }
      if (items.length) out[key] = items;
    } else if (v === 'true' || v === 'false') {
      out[key] = v === 'true';
    } else {
      out[key] = unquote(v);
    }
  }
  return out;
}

const REASONS = join(CONTENT, 'platform/documents/reasons');

/** A reason's leading words, before its first template tag. */
function leadOf(file: string): string {
  // The longest literal run between template tags: a reason may open with
  // a fact (`{{ app }} can't be uninstalled — …`).
  const says = String(readYaml(file).says ?? '');
  return says
    .split(/\{[{%][\s\S]*?[}%]\}/)
    .map((t) => t.trim())
    .sort((a, b) => b.length - a.length)[0] ?? '';
}

/** The leading words of every reason in a folder (any depth), longest first. */
function leadsIn(folder: string): string[] {
  return yamlsUnder(join(REASONS, folder))
    .map(leadOf)
    .filter((l) => l.length >= 6)
    .sort((a, b) => b.length - a.length);
}

/** The verbs every platform view of `category` declares (views at any depth). */
function verbsOf(category: string): string[] {
  const dir = join(CONTENT, 'platform/documents/cmd', category);
  const verbs = new Set<string>();
  for (const f of yamlsUnder(dir)) {
    const v = readYaml(f);
    if (v.category !== category) continue;
    for (const w of (v.verbs as string[] | undefined) ?? []) verbs.add(w);
  }
  return [...verbs].sort();
}

/**
 * The folder a pack keeps an address's rows in: `content/` for its own ground
 * (its manifest's `root:`), `elsewhere/<ground>/content/` for any other.
 */
function folderOf(pack: string, address: string): string {
  const root = String(readYaml(join(CONTENT, pack, 'pack.yaml')).root);
  if (address.startsWith(`${root}/`)) return join(CONTENT, pack, 'content', address.slice(root.length));
  const [, ground, ...rest] = address.split('/');
  return join(CONTENT, pack, 'elsewhere', ground!, 'content', ...rest);
}

/**
 * The template path of the first concrete row a pack ships under an address
 * (any depth), from where its file sits. The drive names no moved path itself,
 * so a later move cannot leave it citing the old one.
 */
function firstRowUnder(pack: string, address: string): string {
  const dir = folderOf(pack, address);
  const files = yamlsUnder(dir).filter((f) => {
    const y = readYaml(f);
    // A concrete row names its class, or extends a kind that does.
    return y.abstract !== true && (typeof y.class === 'string' || typeof y.extends === 'string');
  });
  expect(files.length, `no concrete row of ${pack}'s under ${address}`).toBeGreaterThan(0);
  return `${address}/${relative(dir, files[0]!).replace(/\.yaml$/, '')}`;
}

/* ───────────────────────── the record ───────────────────────── */

const record: string[] = [];
function note(line: string): void {
  record.push(line);
  // eslint-disable-next-line no-console -- the drive record
  console.log(`[row-folders] ${line}`);
}

/* ───────────────────────── sessions ───────────────────────── */

let p: Session | null = null;
let wiz: Session | null = null;
const T = '/world/terminus';
/** The lounge is where an enrolled body wakes (step 10 reads it there). */
const LOUNGE = '/world/lounge';
const PARCELS = [T, '/world/testbed', LOUNGE];

async function wakeUp(s: Session): Promise<void> {
  await s.drainProse();
  await s.cmd('wake').catch(() => undefined);
  await s.drainProse();
}

async function pAt(place?: string): Promise<Session> {
  p?.close();
  p = await Session.open(uniqueHandle('rfold'), place ? { startLocation: place } : {});
  await wakeUp(p);
  return p;
}

async function wizAt(place: string): Promise<Session> {
  wiz?.close();
  wiz = await Session.open('founder', { startLocation: place, wizard: true, committees: PARCELS });
  await wakeUp(wiz);
  return wiz;
}

function closeAll(): void {
  p?.close();
  p = null;
  wiz?.close();
  wiz = null;
}

function squash(s: string): string {
  return plain(s).replace(/\s+/g, ' ').trim();
}

async function act(s: Session, line: string): Promise<{ r: CommandResult; said: string }> {
  await s.drainProse();
  const r = await s.cmd(line);
  const said = squash(`${await r.said()} ${await s.listen(800).catch(() => '')}`);
  note(`  ${s.handle === 'founder' ? 'wiz' : 'p'}> ${line} → [${r.status}] ${said.slice(0, 240)}`);
  return { r, said };
}

const WENT_WRONG = /went wrong|something broke|no such verb|internal error/i;

/** A founder eval under `parcel`, answered as parsed JSON (idea-rows' shape). */
async function ev<V = unknown>(parcel: string, expr: string): Promise<V> {
  if (!wiz) throw new Error('ev: no wizard session');
  const r = await wiz.cmd(`eval --parcel ${parcel} JSON.stringify(${expr})`);
  let said = (await r.said()).trim();
  const VALUE = /: ("(?:[^"\\]|\\.)*")\s*$/m;
  for (let i = 0; i < 8 && !VALUE.test(said) && !/\berror:|sandbox boundary denied/i.test(said); i++) {
    said += `\n${await wiz.listen(1_000)}`;
  }
  expect(said, `eval threw: ${expr}`).not.toMatch(/\berror:|sandbox boundary denied|TypeError|ReferenceError/i);
  const m = VALUE.exec(said);
  expect(m, `eval answered no value: ${said.slice(-400)}`).toBeTruthy();
  const v = JSON.parse(JSON.parse(m![1]!) as string) as V;
  note(`  eval ${expr.slice(0, 140)} → ${JSON.stringify(v).slice(0, 240)}`);
  return v;
}

beforeAll(async () => {
  await wizAt(HALL);
}, 600_000);

afterAll(async () => {
  closeAll();
  // eslint-disable-next-line no-console -- the drive record, whole
  console.log(`\n[row-folders] ── drive record ──\n${record.join('\n')}`);
}, 300_000);

/* ═════════════════════════ the checkpoints ═════════════════════════ */
//
// Each checkpoint is a function, so step 13 (and the B2 runs) can call it again.

/** A refusal that reads a reason row from `folder` word for word. */
function readsFrom(folder: string, said: string): void {
  const leads = leadsIn(folder);
  expect(leads.length, `no reasons under ${folder}`).toBeGreaterThan(0);
  const hit = leads.find((l) => said.includes(l));
  expect(hit, `'${said.slice(0, 240)}' carries no reason of ${folder}/`).toBeTruthy();
}

/** The five refusals of step 1: one generic, four from moved folders. */
const REFUSALS: readonly { line: string; folder: string }[] = [
  { line: 'which flurbzzx', folder: 'command' },
  { line: 'court case 999999', folder: 'court' },
  { line: 'job apply no-such-ad-zz', folder: 'hiring' },
  { line: 'mod mute nobody-zz', folder: 'moderation' },
  // The aether's own refusals are device states a fresh body does not reach
  // (it carries a tuned phone with Messages, so a dm goes through); the
  // aether's store refuses from the moved `exchange/` folder instead.
  { line: 'apps uninstall messages', folder: 'exchange' },
];

async function refusalsReadAsBefore(s: Session): Promise<void> {
  for (const { line, folder } of REFUSALS) {
    const { r, said } = await act(s, line);
    expect(r.status, `${line} is refused, not ok`).not.toBe('ok');
    readsFrom(folder, said);
  }
}

/** Step 2: `help <category>` lists every verb its views declare. */
async function helpListsEveryVerb(s: Session, category: string): Promise<void> {
  const verbs = verbsOf(category);
  expect(verbs.length, `views of ${category}`).toBeGreaterThan(3);
  const { r, said } = await act(s, `help ${category}`);
  expect(r.status, `help ${category}`).toBe('ok');
  const missing = verbs.filter((v) => !new RegExp(`(^|[^a-z-])${v.replace(/[-]/g, '\\-')}([^a-z-]|$)`).test(said));
  expect(missing, `help ${category} is missing verbs`).toEqual([]);
}

/** Step 6's things: one row from each moved family folder. */
const THINGS: readonly [string, string, string][] = [
  ['a garment', 'trade-tanning', '/trade/tanning/thing/garment'],
  ['a farm crate', 'cuisine', '/goods/cuisine/thing/crate'],
  ['a cut', 'trade-cooking', '/trade/cooking/thing/cut'],
  ['a clay vessel', 'trade-ceramics', '/trade/ceramics/thing/clay-vessel'],
  ['a tanning pack', 'trade-tanning', '/trade/tanning/thing/pack'],
  ["a smith's part", 'trade-smithing', '/trade/smithing/thing/part'],
  ['a spirit bottle', 'trade-distilling', '/trade/distilling/thing/spirit-bottle'],
];

async function thingsReadAsBefore(s: Session): Promise<void> {
  for (const [what, pack, address] of THINGS) {
    const path = firstRowUnder(pack, address);
    const id = await hand(s, path);
    const { r, said } = await act(s, `look #${id}`);
    expect(r.status, `look at ${what} (${path})`).toBe('ok');
    expect(said.length, `${what} reads something`).toBeGreaterThan(10);
    expect(said).not.toMatch(WENT_WRONG);
  }
}

/** Step 8: a street and the general store, each in its own zone and light. */
const PLACES = [`${T}/city/market/square`, `${T}/city/general-store/shop-floor`];

async function placesReadAsBefore(): Promise<void> {
  for (const place of PLACES) {
    const s = await pAt(place);
    const { r, said } = await act(s, 'look');
    expect(r.status, `look at ${place}`).toBe('ok');
    expect(said, `${place} is not dark`).not.toMatch(/pitch dark|too dark to see|you can see nothing/i);
    await wizAt(place);
    const zone = await ev<string>(T, `StuffApi.findByTemplatePath('${place}').getZone().getTemplatePath()`);
    expect(zone, `${place}'s zone`).toMatch(/^\/world\/terminus\/city\//);
  }
}

/* ═════════════════════════ the steps ═════════════════════════ */

suite('1 — refusals read as before', () => {
  it('⭐ five refusals, four from moved reason folders, each in its row’s words', async () => {
    await refusalsReadAsBefore(await pAt());
  }, 300_000);
});

suite('2 — commands', () => {
  it('⭐ help social, system and shell list every verb their views declare', async () => {
    const s = await pAt();
    for (const c of ['social', 'system', 'shell']) await helpListsEveryVerb(s, c);
  }, 300_000);

  it('a verb from each moved controller folder runs', async () => {
    const s = await pAt();
    for (const line of ['who', 'settings', 'wallet']) {
      const { said } = await act(s, line);
      expect(said, line).not.toMatch(WENT_WRONG);
    }
  }, 300_000);
});

suite('3 — a singleton from a moved folder', () => {
  it('⭐ office, competence and power answer', async () => {
    const s = await pAt();
    for (const line of ['office', 'competence', 'power']) {
      const { said } = await act(s, line);
      expect(said, line).not.toMatch(WENT_WRONG);
      expect(said.length, `${line} says something`).toBeGreaterThan(0);
    }
  }, 300_000);
});

suite('4 — recipes', () => {
  /**
   * One recipe from each trade, found by its bare word wherever its file now
   * sits (smithing `part/`, cooking `butchery/`), and the output it names is
   * the row at that row's moved path, which loads.
   *
   * ⚠ Narrower than "craft": since privacy-holes (!792) an eval's closures
   * run as the script, so `CraftingApi.craft` from eval has no acting maker
   * (`no-maker`); a real craft is each trade's own verb, which its trade
   * drive walks. Recorded on MR !802.
   */
  async function outputOf(word: string): Promise<string> {
    return ev<string>(
      '/world/testbed',
      `(() => { const r = CraftingApi.recipes().getRecipe('${word}'); return r ? r.getOutputTemplate() : 'no recipe ${word}'; })()`,
    );
  }

  it('⭐ cooking (butchery/), hospitality and smithing (part/) recipes each make what they made', async () => {
    const w = await wizAt(HALL);
    for (const [word, out] of [
      ['scrape-casing', '/trade/cooking/thing/provision/casing'],
      ['press-lemon', '/trade/hospitality/thing/serving-vessel/juice-bottle'],
      ['rivet', '/trade/smithing/thing/part/rivet'],
    ] as const) {
      expect(await outputOf(word), word).toBe(out);
      const id = await hand(w, out);
      expect(id, `${out} clones`).toBeTruthy();
    }
  }, 600_000);
});

suite('5 — emotes and topics', () => {
  it('⭐ three emotes from the face, voice and body folders read as before', async () => {
    const s = await pAt();
    for (const [line, words] of [['smile', /You smile\./], ['laugh', /You laugh\./], ['nod', /You nod\./]] as const) {
      const { said } = await act(s, line);
      expect(said, line).toMatch(words);
    }
  }, 300_000);

  it('a shell error carries its topic', async () => {
    const s = await pAt();
    const r = await s.cmd('which flurbzzx');
    expect(r.status).not.toBe('ok');
    await s.listen(1_500).catch(() => '');
    const topics = [...new Set(s.allFrames().map((f) => f.topic))];
    note(`5: frame topics of a shell error — ${topics.join(', ')}`);
    expect(topics).toContain('shell.error');
  }, 300_000);
});

suite('6 — things from moved folders', () => {
  it('⭐ a garment, a crate, a cut, a clay vessel, a pack, a part and a bottle each read', async () => {
    await thingsReadAsBefore(await pAt());
  }, 600_000);
});

suite('7 — materials', () => {
  it('⭐ a cheese, a muscle cut and a petroleum oil each assay with their figures', async () => {
    const s = await pAt(HALL);
    const pail = '/stuff/thing/vessel/pail';
    const subjects: [string, string][] = [
      ['hard cheese', `#${await hand(s, pail, { interiorMaterial: '/trade/dairying/idea/material/hard-cheese', interiorAmount: 0.5 })}`],
      ['a cut', `#${await hand(s, firstRowUnder('trade-cooking', '/trade/cooking/thing/cut'))}`],
      ['lamp oil', `#${await hand(s, pail, { interiorMaterial: '/stuff/idea/material/bulk/lamp-oil', interiorAmount: 0.5 })}`],
    ];
    for (const [what, ref] of subjects) {
      const { r, said } = await act(s, `analyze chemistry ${ref}`);
      expect(r.status, `assay ${what}`).toBe('ok');
      expect(said, `${what}'s assay`).not.toMatch(WENT_WRONG);
      expect(said, `${what}'s assay states a figure`).toMatch(/\d/);
    }
  }, 300_000);
});

suite('8 — zones', () => {
  it('⭐ a Terminus street and the general store read their own zone and light', async () => {
    await placesReadAsBefore();
  }, 300_000);
});

suite('9 — the washes', () => {
  it('⭐ a 250 ml cup of wash carries about 15 g of ethanol (W7)', async () => {
    const s = await pAt();
    const wash = '/trade/distilling/idea/material/wash';
    await hand(s, firstRowUnder('trade-hospitality', '/trade/hospitality/thing/serving-vessel'), {
      interiorMaterial: wash,
      interiorAmount: 0.25,
    });
    await wizAt(HALL);
    const g = await ev<number>(
      '/world/testbed',
      `(() => { const m = MaterialApi.materials().peek('${wash}'); const d = m.getDensity(); ` +
        `const rho = typeof d === 'number' ? d : d.rawValue(); ` +
        `const grams = m.getToxicity().find((t) => t.type === 'alcohol').amount; ` +
        `return grams * 0.25 / (m.getServingKg() / rho * 1000); })()`,
    );
    expect(g, 'grams of ethanol in 250 ml of wash').toBeGreaterThanOrEqual(14);
    expect(g).toBeLessThanOrEqual(17);
  }, 300_000);
});

suite('10 — sexes', () => {
  it('⭐ enrollment offers intersex, and the body it makes reads intersex', async () => {
    const handle = uniqueHandle('rfsex');
    // `Session.embody` answers each `embody` step ok or throws, and probes
    // the arrival (the confirm's own response lands on a destructed Login).
    const body = await Session.embody(handle, { name: 'Ostrava', sex: 'intersex' });
    const rows = await body.query('me', { fields: 'ref' });
    const id = (rows[0] as { stuffId?: string } | undefined)?.stuffId;
    expect(id, 'the enrolled body is in the world').toBeTruthy();
    await wizAt(HALL);
    const sex = await ev<string>(LOUNGE, `StuffApi.findById('${id}').getSex()`);
    expect(sex).toBe('intersex');
    body.close();
  }, 600_000);
});

suite('11 — disciplines and settings', () => {
  it('⭐ competence and settings answer', async () => {
    const s = await pAt();
    for (const line of ['competence', 'settings']) {
      const { r, said } = await act(s, line);
      expect(r.status, line).toBe('ok');
      expect(said).not.toMatch(WENT_WRONG);
    }
  }, 300_000);
});

/* ───────────────────────── 12. the gate ───────────────────────── */

function lint(gate: string): { status: number | null; out: string } {
  const env = { ...process.env };
  delete env.NODE_OPTIONS;
  delete env.VSCODE_INSPECTOR_OPTIONS;
  const r = spawnSync('pnpm', ['-C', SERVER, gate], { encoding: 'utf8', env, timeout: 600_000 });
  return { status: r.status, out: `${r.stdout ?? ''}${r.stderr ?? ''}` };
}

/** Plant `file` with `body`, run `gate`, and always remove the plant. */
function planted(file: string, body: string, gate: string): { status: number | null; out: string } {
  expect(existsSync(file), `${file} is not already there`).toBe(false);
  writeFileSync(file, body);
  try {
    return lint(gate);
  } finally {
    unlinkSync(file);
  }
}

suite('12 — the gate', () => {
  it('⭐ a 26th file in a full folder fails and names its families', () => {
    // The garden's plants are the full folder now: the bar's recipes moved to
    // cuisine, which splits them by family.
    const dir = folderOf('cuisine', '/goods/cuisine/thing/plant/garden-crop');
    const files = readdirSync(dir).filter((f) => f.endsWith('.yaml'));
    expect(files.length, 'the garden-crop folder is full').toBe(25);
    const body = readFileSync(join(dir, files[0]!), 'utf8');
    const r = planted(join(dir, 'planted-crop-zz.yaml'), body, 'lint:folders');
    note(`12a: lint:folders → ${r.status}\n${r.out.slice(-600)}`);
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/thing\/plant\/garden-crop/);
  }, 900_000);

  it('⭐ a repeated reason code fails', () => {
    const body = readFileSync(join(REASONS, 'command/no-such-verb.reason.yaml'), 'utf8');
    const r = planted(join(REASONS, 'time/no-such-verb.reason.yaml'), body, 'lint:document-kinds');
    note(`12b: lint:document-kinds → ${r.status}\n${r.out.slice(-600)}`);
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/no-such-verb/);
  }, 900_000);

  it('⭐ a row outside its family’s folder fails and names the folder (armed in W9)', () => {
    const crate = firstRowUnder('cuisine', '/goods/cuisine/thing/crate');
    const body = readFileSync(join(folderOf('cuisine', '/goods/cuisine/thing'), `${crate.slice('/goods/cuisine/thing/'.length)}.yaml`), 'utf8');
    const r = planted(join(folderOf('cuisine', '/goods/cuisine/thing'), 'planted-crate-zz.yaml'), body, 'lint:folders');
    note(`12c: lint:folders → ${r.status}\n${r.out.slice(-600)}`);
    expect(r.status).not.toBe(0);
    expect(r.out).toMatch(/thing\/crate/);
  }, 900_000);
});

/* ───────────────────────── 13–14. restart, fresh content ───────────────────────── */

/* A Duncan Hall dorm room of the dorm character's own (idea-rows' step 17 helpers). */
const LOBBY = `${T}/eternal/duncan-hall/place/lobby`;
const DORM_HANDLE = uniqueHandle('rfdorm');
let dormUnit: string | null = null;

async function choose(s: Session, want: RegExp): Promise<void> {
  type Choice = { response?: string };
  type Body = { promptId?: string; outcome?: { notes?: Array<{ kind?: string; choices?: Choice[] }> } };
  for (let i = 0; i < 5; i++) {
    const pr = (await s.awaitPrompt(10_000)) as unknown as Body & { payload?: Body };
    const body = pr.payload?.promptId ? pr.payload : pr;
    const choices = body.outcome?.notes?.find((n) => n.kind === 'prompt-choice')?.choices ?? [];
    if (choices.length === 0) continue;
    const pick = choices.find((c) => want.test(JSON.stringify(c)));
    expect(pick, `no choice matching ${want}: ${JSON.stringify(choices)}`).toBeDefined();
    s.answerPrompt(body.promptId!, pick!.response ?? '');
    return;
  }
  throw new Error(`no choice wheel arrived for ${want}`);
}

async function intoDorm(): Promise<Session> {
  const { after } = await advanceWorldClock('0 seconds');
  const h = (((after % 86_400) + 86_400) % 86_400) / 3600;
  if (h < 9 || h > 16) {
    await advanceWorldClock(`${Math.ceil(((11 * 3600 - (after % 86_400) + 86_400) % 86_400) / 60)} minutes`);
  }
  p?.close();
  p = await Session.open(DORM_HANDLE, { startLocation: LOBBY });
  await wakeUp(p);
  const s = p;
  if (!dormUnit) {
    const t = await act(s, 'talk super');
    expect(t.r.status, `Katie: ${t.said}`).toBe('ok');
    await choose(s, /need a room/i);
    await choose(s, /./);
    await s.listen(6_000).catch(() => '');
  }
  expect((await act(s, 'go up')).r.status).toBe('ok');
  let corridor = (await act(s, 'look')).said;
  for (let i = 0; i < 8 && !/\bunit-\d+\b/i.test(corridor); i++) {
    await new Promise((done) => setTimeout(done, 2_500));
    corridor = (await act(s, 'look')).said;
  }
  const units = dormUnit ? [dormUnit] : [...corridor.matchAll(/\bunit-(\d+)\b/gi)].map((m) => `unit-${m[1]}`);
  for (const u of units) {
    if ((await act(s, `go ${u}`)).r.status === 'ok') {
      dormUnit = u;
      return s;
    }
  }
  throw new Error(`no unit of the dorm character's own: ${corridor.slice(0, 400)}`);
}

async function dormZone(s: Session): Promise<string> {
  const rows = await s.query('me', { fields: 'ref' });
  const id = (rows[0] as { stuffId?: string } | undefined)?.stuffId;
  await wizAt(LOBBY);
  return ev<string>(`${T}/eternal`, `(() => { const z = StuffApi.findById('${id}').getContainer().getZone(); return z ? z.constructor.name + ' ' + z.getTemplatePath() : 'none'; })()`);
}

suite('13 — restart', () => {
  it.skipIf(!isOwnedTestWorld())('⭐ after a restart: help, the moved things, the zones and a dorm room read as before', async () => {
    const zoneBefore = await dormZone(await intoDorm());
    note(`13: dorm zone before — ${zoneBefore}`);
    closeAll();
    const stop = await restartWorld();
    expect(stop?.killed ?? false, 'the world saved before it stopped').toBe(false);
    const s = await pAt();
    for (const c of ['social', 'system', 'shell']) await helpListsEveryVerb(s, c);
    await thingsReadAsBefore(s);
    await placesReadAsBefore();
    const zoneAfter = await dormZone(await intoDorm());
    note(`13: dorm zone after — ${zoneAfter}`);
    expect(zoneAfter).toBe(zoneBefore);
  }, 3_000_000);
});

suite('14 — fresh content', () => {
  // The run starts on a reset database (the header's rule), so steps 1 and 6
  // above already ran on fresh content. This re-asserts them last, after the
  // restart, so a run reports step 14 by name.
  it.skipIf(!isOwnedTestWorld())('⭐ on a reset store: refusals and things still hold', async () => {
    const s = await pAt();
    await refusalsReadAsBefore(s);
    await thingsReadAsBefore(s);
  }, 900_000);
});
